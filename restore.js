import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import * as Nautilus from './nautilus.js';
import * as Ptyxis from './ptyxis.js';
import {appIdOf, isRestorable} from './snapshot.js';
import {retile} from './tilingAssistant.js';
import {Timers, log, logError} from './util.js';

const LAUNCH_STAGGER_MS = 100;
const MATCH_GRACE_MS = 5000;
const EXTRA_WINDOWS_DELAY_MS = 2000;
const SETTLE_MS = 600;
const FADE_IN_MS = 150;
const TIMEOUT_MS = 60_000;
const SELF_RESTORING = /brave|chrom|firefox|vivaldi|opera|microsoft-edge|^code$|^cursor$|zed/i;

export class Restore {
    constructor(windows, onFinished) {
        this._pending = windows.map(w => ({...w, win: null}));
        this._onFinished = onFinished;
        this._timers = new Timers();
        this._watched = new Map();
        this._followed = new Map();
        this._appsSeen = new Set();
        this._selfRestoring = new Set();
        this._appSystem = Shell.AppSystem.get_default();
        this._startedAt = GLib.get_monotonic_time();
    }

    start() {
        if (Ptyxis.writeSession(this._pending))
            this._selfRestoring.add(Ptyxis.APP_ID);

        for (const win of global.display.list_all_windows())
            this._match(win, {force: true});
        this._createdId = global.display.connect('window-created', (_d, win) => this._watch(win));
        this._timers.add(TIMEOUT_MS, () => this._finish());

        const apps = new Set(this._pending.filter(p => !p.win).map(p => p.appId));
        [...apps].forEach((appId, i) => this._timers.add(i * LAUNCH_STAGGER_MS, () => this._launch(appId)));
        this._checkDone();
    }

    destroy() {
        if (this._destroyed)
            return;
        this._destroyed = true;
        if (this._createdId)
            global.display.disconnect(this._createdId);
        for (const win of [...this._watched.keys()])
            this._unwatch(win);
        for (const win of [...this._followed.keys()])
            this._release(win, false);
        this._timers.clear();
    }

    _launch(appId) {
        if (appId === Nautilus.APP_ID && this._openFolders())
            return;
        const app = this._appSystem.lookup_app(appId);
        if (app?.get_state() !== Shell.AppState.STOPPED)
            return;
        try {
            app.launch(0, -1, Shell.AppLaunchGpu.APP_PREF);
        } catch (e) {
            logError(e, appId);
        }
    }

    _openFolders() {
        const folders = this._pending.filter(p => p.appId === Nautilus.APP_ID && !p.win && p.uri);
        folders.forEach((p, i) => {
            p.launched = true;
            this._timers.add(i * LAUNCH_STAGGER_MS, () => Nautilus.openFolder(p.uri));
        });
        return folders.length > 0;
    }

    _openMissing(appId) {
        const missing = this._pending.filter(p => p.appId === appId && !p.win && !p.launched);
        if (!missing.length || this._selfRestoring.has(appId) || SELF_RESTORING.test(missing[0].wmClass))
            return;
        const app = this._appSystem.lookup_app(appId);
        if (!app?.can_open_new_window())
            return;
        missing.forEach((p, i) => {
            p.launched = true;
            this._timers.add(i * LAUNCH_STAGGER_MS, () => app.open_new_window(-1));
        });
    }

    _watch(win) {
        if (this._match(win, {fresh: true}))
            return;
        const retry = () => {
            if (this._match(win, {fresh: true}))
                this._unwatch(win);
        };
        this._watched.set(win, ['notify::wm-class', 'notify::title', 'shown'].map(s => win.connect(s, retry)));
        this._timers.add(MATCH_GRACE_MS, () => {
            if (!this._watched.has(win))
                return;
            this._match(win, {force: true, fresh: true});
            this._unwatch(win);
        });
    }

    _unwatch(win) {
        const ids = this._watched.get(win);
        if (!ids)
            return;
        this._watched.delete(win);
        ids.forEach(id => win.disconnect(id));
    }

    _match(win, {force = false, fresh = false} = {}) {
        if (!isRestorable(win) || this._pending.some(p => p.win === win))
            return true;
        const appId = appIdOf(win);
        const wmClass = win.get_wm_class();
        const free = this._pending.filter(p =>
            !p.win && ((appId && p.appId === appId) || (wmClass && p.wmClass === wmClass)));
        if (!free.length)
            return force || !!appId;

        const title = win.get_title() ?? '';
        let saved = title && free.find(p => p.title === title);
        if (!saved) {
            if (free.length > 1 && !title && !force)
                return false;
            saved = free[0];
        }

        saved.win = win;
        this._follow(win, saved, fresh && !saved.minimized);
        this._place(win, saved);
        this._timers.add(SETTLE_MS, () => this._place(win, saved));

        if (!this._appsSeen.has(saved.appId)) {
            this._appsSeen.add(saved.appId);
            this._timers.add(EXTRA_WINDOWS_DELAY_MS, () => this._openMissing(saved.appId));
        }
        this._checkDone();
        return true;
    }

    _follow(win, saved, hide) {
        const actor = win.get_compositor_private();
        const hidden = hide && actor && !actor.visible;
        if (hidden) {
            Main.wm.skipNextEffect(actor);
            actor.opacity = 0;
        }

        let shown = false;
        const releaseIfPlaced = () => {
            if (shown && this._isPlaced(win, saved))
                this._release(win);
        };
        const ids = [
            win.connect('shown', () => {
                shown = true;
                this._place(win, saved);
                releaseIfPlaced();
                this._timers.add(SETTLE_MS, () => {
                    this._place(win, saved);
                    this._release(win);
                });
            }),
        ];
        if (hidden)
            ids.push(win.connect('position-changed', releaseIfPlaced), win.connect('size-changed', releaseIfPlaced));
        this._followed.set(win, {ids, hidden});
    }

    _release(win, animate = true) {
        const followed = this._followed.get(win);
        if (!followed)
            return;
        this._followed.delete(win);
        followed.ids.forEach(id => win.disconnect(id));
        const actor = win.get_compositor_private();
        if (!followed.hidden || !actor)
            return;
        if (animate)
            actor.ease({opacity: 255, duration: FADE_IN_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        else
            actor.opacity = 255;
    }

    _isPlaced(win, saved) {
        if (saved.fullscreen)
            return win.is_fullscreen();
        if (saved.maximized)
            return win.is_maximized();
        const r = win.get_frame_rect();
        const t = saved.tiled ?? saved;
        return Math.abs(r.x - t.x) <= 2 && Math.abs(r.y - t.y) <= 2 &&
            Math.abs(r.width - t.width) <= 2 && Math.abs(r.height - t.height) <= 2;
    }

    _place(win, saved) {
        try {
            if (saved.workspace < 0)
                win.stick();
            else if (win.get_workspace()?.index() !== saved.workspace)
                win.change_workspace_by_index(saved.workspace, true);

            if (saved.monitor < global.display.get_n_monitors() && win.get_monitor() !== saved.monitor)
                win.move_to_monitor(saved.monitor);

            if (saved.fullscreen) {
                win.make_fullscreen();
            } else if (saved.maximized) {
                if (!win.is_maximized())
                    win.maximize();
            } else {
                if (win.is_fullscreen())
                    win.unmake_fullscreen();
                if (win.is_maximized())
                    win.unmaximize();
                const {x, y, width, height} = saved.tiled ?? saved;
                win.move_resize_frame(false, x, y, width, height);
            }

            if (saved.minimized)
                win.minimize();
        } catch (e) {
            logError(e, saved.appId);
        }
    }

    _checkDone() {
        if (this._finishing || !this._pending.every(p => p.win))
            return;
        if (this._pending.some(p => !p.win.get_frame_rect().width)) {
            if (!this._recheck) {
                this._recheck = true;
                this._timers.add(100, () => {
                    this._recheck = false;
                    this._checkDone();
                });
            }
            return;
        }
        this._finishing = true;
        this._timers.add(SETTLE_MS + 100, () => this._finish());
    }

    async _finish() {
        if (this._finished)
            return;
        this._finished = true;
        try {
            await retile(this._pending);
        } catch (e) {
            logError(e, 'Tiling Assistant');
        }
        if (this._destroyed)
            return;

        const placed = this._pending.filter(p => p.win);
        placed
            .filter(p => !p.minimized && p.win.get_compositor_private())
            .sort((a, b) => a.stack - b.stack)
            .forEach(p => p.win.raise());

        const seconds = (GLib.get_monotonic_time() - this._startedAt) / 1e6;
        log(`${placed.length}/${this._pending.length} janelas restauradas em ${seconds.toFixed(1)} s`);
        this.destroy();
        this._onFinished();
    }
}
