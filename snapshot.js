import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Ptyxis from './ptyxis.js';
import {logError} from './util.js';

export function isRestorable(win) {
    return win.get_window_type() === Meta.WindowType.NORMAL && !win.is_skip_taskbar() && !win.get_transient_for();
}

export function appIdOf(win) {
    const id = Shell.WindowTracker.get_default().get_window_app(win)?.get_id();
    return id && !id.startsWith('window:') ? id : null;
}

export function capture(fileManager) {
    const display = global.display;
    const entries = [];
    const windows = [];

    display.sort_windows_by_stacking(display.list_all_windows()).forEach((win, stack) => {
        const appId = isRestorable(win) && appIdOf(win);
        if (!appId)
            return;
        const {x, y, width, height} = win.get_frame_rect();
        const tiled = win.isTiled ? win.tiledRect : null;
        entries.push({
            appId,
            title: win.get_title() ?? '',
            wmClass: win.get_wm_class() ?? '',
            x, y, width, height,
            monitor: win.get_monitor(),
            workspace: win.is_on_all_workspaces() ? -1 : win.get_workspace()?.index() ?? 0,
            maximized: win.is_maximized(),
            fullscreen: win.is_fullscreen(),
            minimized: win.minimized,
            tiled: tiled ? {x: tiled.x, y: tiled.y, width: tiled.width, height: tiled.height} : null,
            stack,
        });
        windows.push(win);
    });

    try {
        Ptyxis.captureTabs(entries, windows);
        fileManager.captureFolders(entries, windows);
    } catch (e) {
        logError(e);
    }

    return {version: 1, savedAt: new Date().toISOString(), monitors: display.get_n_monitors(), windows: entries};
}
