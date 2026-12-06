import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {logError, readText} from './util.js';

export const APP_ID = 'org.gnome.Ptyxis.desktop';

const SESSION_FILE = GLib.build_filenamev([GLib.get_user_config_dir(), 'org.gnome.Ptyxis', 'session.gvariant']);
const WINDOW_TITLE = /^[^@\s]+@[^:\s]+:\s(.+?)(?:\s—\s.*)?$/;

function childrenOf(pid) {
    const children = [];
    let dir;
    try {
        dir = GLib.Dir.open(`/proc/${pid}/task`, 0);
    } catch {
        return children;
    }
    for (let tid = dir.read_name(); tid; tid = dir.read_name()) {
        const list = readText(`/proc/${pid}/task/${tid}/children`) ?? '';
        children.push(...list.split(/\s+/).filter(Boolean).map(Number));
    }
    dir.close();
    return children;
}

function cwdOf(pid) {
    try {
        return GLib.file_read_link(`/proc/${pid}/cwd`);
    } catch {
        return null;
    }
}

function restoreSessionEnabled() {
    const schema = Gio.SettingsSchemaSource.get_default()?.lookup('org.gnome.Ptyxis', true);
    return !!schema?.has_key('restore-session') &&
        new Gio.Settings({settings_schema: schema}).get_boolean('restore-session');
}

function shellsOf(pids) {
    const shells = [];
    for (const pid of pids) {
        for (const agent of childrenOf(pid)) {
            if (readText(`/proc/${agent}/comm`)?.trim() !== 'ptyxis-agent')
                continue;
            for (const tab of childrenOf(agent)) {
                const cwd = cwdOf(tab);
                if (cwd)
                    shells.push({pid: tab, cwd});
            }
        }
    }
    return shells.sort((a, b) => a.pid - b.pid);
}

export function captureTabs(entries, windows) {
    const indexes = entries.flatMap((e, i) => e.appId === APP_ID ? [i] : []);
    if (!indexes.length)
        return;

    const home = GLib.get_home_dir();
    const shells = shellsOf(new Set(indexes.map(i => windows[i].get_pid()).filter(pid => pid > 0)));
    const used = new Set();
    const byStack = indexes.map(i => entries[i]).sort((a, b) => b.stack - a.stack);

    for (const entry of byStack) {
        entry.tabs = [];
        const match = WINDOW_TITLE.exec(entry.title);
        if (!match)
            continue;
        const cwd = match[1] === '~' ? home : match[1].replace(/^~\//, `${home}/`);
        const shell = shells.find(s => !used.has(s.pid) && s.cwd === cwd);
        if (shell)
            used.add(shell.pid);
        entry.tabs.push({pid: shell?.pid ?? 0, cwd, active: true});
    }

    const top = byStack[0];
    for (const shell of shells.filter(s => !used.has(s.pid)))
        top.tabs.push({pid: shell.pid, cwd: shell.cwd, active: !top.tabs.length});

    for (const entry of byStack) {
        if (!entry.tabs.length)
            entry.tabs.push({pid: 0, cwd: home, active: true});
        entry.tabs.sort((a, b) => a.pid - b.pid);
        entry.tabs.forEach(t => delete t.pid);
    }
}

// O Ptyxis só grava a sessão quando a última janela fecha, não ao sair.
export function writeSession(entries) {
    const windows = entries.filter(e => e.appId === APP_ID && e.tabs?.length).sort((a, b) => a.stack - b.stack);
    if (!windows.length || !restoreSessionEnabled())
        return false;
    if (Shell.AppSystem.get_default().lookup_app(APP_ID)?.get_state() !== Shell.AppState.STOPPED)
        return false;

    const host = GLib.get_host_name();
    const v = (type, value) => new GLib.Variant(type, value);
    const session = v('a{sv}', {
        version: v('u', 1),
        windows: v('aa{sv}', windows.map(w => ({
            maximized: v('b', !!w.maximized),
            tabs: v('aa{sv}', w.tabs.map(t => ({
                cwd: v('s', GLib.filename_to_uri(t.cwd, host)),
                active: v('b', !!t.active),
                pinned: v('b', false),
                ...t.active ? {'window-title': v('s', w.title)} : {},
            }))),
        }))),
    });

    try {
        GLib.mkdir_with_parents(GLib.path_get_dirname(SESSION_FILE), 0o755);
        GLib.file_set_contents(SESSION_FILE, session.get_data_as_bytes().toArray());
        return true;
    } catch (e) {
        logError(e, 'sessão do Ptyxis');
        return false;
    }
}
