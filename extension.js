import GLib from 'gi://GLib';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as CheckBox from 'resource:///org/gnome/shell/ui/checkBox.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {FileManager} from './nautilus.js';
import {Restore} from './restore.js';
import {capture} from './snapshot.js';
import {Timers, log, logError, readJson, writeJson} from './util.js';

const SAVE_INTERVAL_MS = 10_000;
const MAX_AGE_MS = 30 * 24 * 3600 * 1000;

export default class Retomada extends Extension {
    enable() {
        this._dir = GLib.build_filenamev([GLib.get_user_state_dir(), 'retomada']);
        GLib.mkdir_with_parents(this._dir, 0o700);
        this._config = {reopen: true, ...readJson(this._path('config.json'))};
        this._shellPid = Number(GLib.file_read_link('/proc/self'));
        this._timers = new Timers();
        this._fileManager = new FileManager();
        this._ending = false;
        this._lastSaved = null;

        this._patchDialog();

        if (Main.layoutManager._startingUp) {
            this._startupId = Main.layoutManager.connect('startup-complete', () => {
                Main.layoutManager.disconnect(this._startupId);
                this._startupId = 0;
                this._start();
            });
        } else {
            this._start();
        }
    }

    disable() {
        if (this._startupId) {
            Main.layoutManager.disconnect(this._startupId);
            this._startupId = 0;
        }
        this._restore?.destroy();
        this._restore = null;
        this._timers.clear();
        this._timers = null;
        this._unpatchDialog();
        this._source?.destroy();
        this._source = null;
        this._fileManager.destroy();
        this._fileManager = null;
    }

    _path(name) {
        return GLib.build_filenamev([this._dir, name]);
    }

    _start() {
        const requested = readJson(this._path('restaurar.json'));
        if (requested) {
            GLib.rename(this._path('restaurar.json'), this._path('restaurado.json'));
            this._restoreSnapshot(requested);
        }
        this._checkPreviousSession(!!requested);
        this._save();
        this._timers.every(SAVE_INTERVAL_MS, () => this._save());
    }

    _patchDialog() {
        const dialog = Main.endSessionDialog;
        if (!dialog?._messageDialogContent)
            return;

        this._checkBox = new CheckBox.CheckBox('Reabrir janelas ao entrar novamente');
        this._checkBox.checked = !!this._config.reopen;
        this._checkBox.connect('clicked', () => {
            this._config.reopen = this._checkBox.checked;
            writeJson(this._path('config.json'), this._config);
        });
        dialog._messageDialogContent.add_child(this._checkBox);

        const confirm = dialog._confirm;
        const onConfirm = signal => this._onConfirm(signal);
        dialog._confirm = function (signal) {
            try {
                onConfirm(signal);
            } catch (e) {
                logError(e);
            }
            return confirm.call(this, signal);
        };
        this._dialog = dialog;
    }

    _unpatchDialog() {
        if (!this._dialog)
            return;
        delete this._dialog._confirm;
        this._checkBox.destroy();
        this._checkBox = null;
        this._dialog = null;
    }

    _onConfirm(signal) {
        this._ending = true;
        writeJson(this._path('sessao.json'), {pid: this._shellPid, clean: true});
        if (this._checkBox.checked) {
            const snapshot = capture(this._fileManager);
            writeJson(this._path('restaurar.json'), snapshot);
            log(`${signal}: ${snapshot.windows.length} janelas guardadas`);
        } else {
            GLib.unlink(this._path('restaurar.json'));
        }
    }

    _checkPreviousSession(restoring) {
        const previous = readJson(this._path('sessao.json'));
        if (previous?.pid === this._shellPid)
            return;
        writeJson(this._path('sessao.json'), {pid: this._shellPid, clean: false});
        if (!previous || previous.clean || restoring)
            return;
        const snapshot = readJson(this._path('atual.json'));
        if (snapshot?.windows?.length)
            this._offerRestore(snapshot);
    }

    _offerRestore(snapshot) {
        this._source = new MessageTray.Source({title: 'Retomada', iconName: 'view-restore-symbolic'});
        this._source.connect('destroy', () => {
            this._source = null;
        });
        Main.messageTray.add(this._source);

        const n = snapshot.windows.length;
        const notification = new MessageTray.Notification({
            source: this._source,
            title: 'A sessão anterior terminou de repente',
            body: n === 1 ? 'Reabrir a janela que estava aberta?' : `Reabrir as ${n} janelas que estavam abertas?`,
            urgency: MessageTray.Urgency.CRITICAL,
        });
        notification.addAction('Reabrir janelas', () => this._restoreSnapshot(snapshot));
        this._source.addNotification(notification);
    }

    _restoreSnapshot(snapshot) {
        const age = Date.now() - Date.parse(snapshot.savedAt);
        if (this._restore || !snapshot.windows?.length || !(age < MAX_AGE_MS))
            return;
        this._restore = new Restore(snapshot.windows, () => {
            this._restore = null;
            this._save();
        });
        this._restore.start();
    }

    _save() {
        if (this._ending || this._restore)
            return;
        try {
            const snapshot = capture(this._fileManager);
            const key = JSON.stringify(snapshot.windows);
            if (key === this._lastSaved)
                return;
            writeJson(this._path('atual.json'), snapshot);
            this._lastSaved = key;
        } catch (e) {
            logError(e);
        }
    }
}
