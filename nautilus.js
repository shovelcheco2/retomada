import Gio from 'gi://Gio';

import {logError} from './util.js';

export const APP_ID = 'org.gnome.Nautilus.desktop';

export function openFolder(uri) {
    try {
        Gio.Subprocess.new(['nautilus', '--new-window', uri], Gio.SubprocessFlags.NONE);
    } catch (e) {
        logError(e, uri);
    }
}

export class FileManager {
    constructor() {
        this._cancellable = new Gio.Cancellable();
        Gio.DBusProxy.new_for_bus(
            Gio.BusType.SESSION, Gio.DBusProxyFlags.DO_NOT_AUTO_START, null,
            'org.freedesktop.FileManager1', '/org/freedesktop/FileManager1', 'org.freedesktop.FileManager1',
            this._cancellable, (_o, res) => {
                try {
                    this._proxy = Gio.DBusProxy.new_for_bus_finish(res);
                } catch (e) {
                    if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                        logError(e, 'FileManager1');
                }
            });
    }

    destroy() {
        this._cancellable.cancel();
        this._proxy = null;
    }

    captureFolders(entries, windows) {
        const locations = this._proxy?.get_cached_property('OpenWindowsWithLocations')?.deepUnpack();
        if (!locations)
            return;
        const nameOf = uri => decodeURIComponent(uri.replace(/\/+$/, '').split('/').pop() ?? '');
        entries.forEach((entry, i) => {
            if (entry.appId !== APP_ID)
                return;
            const uris = locations[windows[i].get_gtk_window_object_path() ?? ''];
            if (uris?.length)
                entry.uri = uris.find(uri => nameOf(uri) === entry.title) ?? uris[0];
        });
    }
}
