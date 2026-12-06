import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {ExtensionState} from 'resource:///org/gnome/shell/misc/extensionUtils.js';

import {overlaps} from './util.js';

const UUID = 'tiling-assistant@ubuntu.com';

// Mesma URL do Tiling Assistant: o import devolve a instância dele, com os grupos.
async function load() {
    const extension = Main.extensionManager.lookup(UUID);
    if (extension?.state !== ExtensionState.ACTIVE)
        return null;
    const base = `${extension.dir.get_uri()}/src/extension`;
    const [twm, utility] = await Promise.all([
        import(`${base}/tilingWindowManager.js`),
        import(`${base}/utility.js`),
    ]);
    const manager = twm.TilingWindowManager;
    return manager?._tileGroups ? {manager, Rect: utility.Rect} : null;
}

function groupsOf(entries) {
    const groups = [];
    let rest = [...entries].reverse();
    while (rest.length) {
        const group = [];
        const left = [];
        for (const entry of rest) {
            const fits = (!group.length || group[0].monitor === entry.monitor) &&
                !group.some(other => overlaps(other.tiled, entry.tiled));
            (fits ? group : left).push(entry);
        }
        groups.push(group);
        rest = left;
    }
    return groups.reverse();
}

export async function retile(entries) {
    const tiled = entries
        .filter(e => e.win && e.tiled && !e.minimized && !e.maximized && !e.fullscreen)
        .sort((a, b) => a.stack - b.stack);
    if (!tiled.length)
        return;
    const ta = await load();
    if (!ta)
        return;

    for (const {win, tiled: {x, y, width, height}} of tiled)
        await ta.manager.tile(win, new ta.Rect(x, y, width, height), {openTilingPopup: false, skipAnim: true});

    // tile() agrupa até janelas escondidas atrás de outras.
    for (const group of groupsOf(tiled))
        ta.manager.updateTileGroup(group.map(e => e.win));
}
