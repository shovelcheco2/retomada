import GLib from 'gi://GLib';

export const log = msg => console.log(`[retomada] ${msg}`);

export function logError(e, context) {
    console.error(`[retomada] ${context ? `${context}: ` : ''}${e.message}`);
}

export function readText(path) {
    try {
        const [, bytes] = GLib.file_get_contents(path);
        return new TextDecoder().decode(bytes);
    } catch {
        return null;
    }
}

export function readJson(path) {
    try {
        return JSON.parse(readText(path));
    } catch {
        return null;
    }
}

export function writeJson(path, data) {
    GLib.file_set_contents(path, JSON.stringify(data, null, 2));
}

export function overlaps(a, b) {
    return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export class Timers {
    constructor() {
        this._ids = new Set();
    }

    add(ms, fn) {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._ids.delete(id);
            fn();
            return GLib.SOURCE_REMOVE;
        });
        this._ids.add(id);
    }

    every(ms, fn) {
        this._ids.add(GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            fn();
            return GLib.SOURCE_CONTINUE;
        }));
    }

    clear() {
        for (const id of this._ids)
            GLib.source_remove(id);
        this._ids.clear();
    }
}
