import { isServer } from './jetz.js';

/**
 * Session-scoped key/value store backed by sessionStorage.
 * Install it with `Jetz.use(session)` to expose it as `$session`,
 * or create a standalone proxy with `sessionOf(data)`.
 *
 * Stores share the `app_session` entry unless given a key of their own.
 */
export class JetzSession {
    session_id = 'app_session';

    dataProxy;
    savedData;

    get(key, def = null) {
        if (this.savedData != null && Object.prototype.hasOwnProperty.call(this.savedData, key))
            return this.savedData[key];
        return this[key] ?? def;
    }
    has(key) {
        return this.savedData != null && Object.prototype.hasOwnProperty.call(this.savedData, key);
    }
    set(key, value) {
        // `__proto__` would re-parent the stored object instead of storing a value
        if (key === '__proto__') return true;
        if (this.savedData == null) this.savedData = {};
        this.savedData[key] = value;
        this.save();
        return true;
    }
    setInitialData(data) {
        // the server has no session: render from the initial data, store nothing
        if (isServer) {
            this.savedData = data;
            return;
        }
        let oldData = null;
        try {
            oldData = sessionStorage.getItem(this.session_id);
        } catch (e) { /* storage unavailable: start from the initial data */ }
        if (oldData) {
            try {
                // stored values win; a default added since then still applies
                this.savedData = { ...data, ...JSON.parse(oldData) };
            } catch (e) {
                // corrupted stored session: fall back to initial data
                this.savedData = data;
                this.save();
            }
        } else {
            this.savedData = data;
            this.save();
        }
    }
    destroy() {
        try {
            if (!isServer) sessionStorage.removeItem(this.session_id);
        } catch (e) { /* storage unavailable */ }
        this.savedData = {};
    }
    save() {
        if (isServer) return;
        try {
            sessionStorage.setItem(this.session_id, JSON.stringify(this.savedData));
        } catch (e) { /* storage unavailable or full */ }
    }

    constructor(data = {}, key = 'app_session') {
        this.session_id = key;
        this.setInitialData(data);
        this.dataProxy = new Proxy(this, {
            get(target, prop) {
                return target.get(prop);
            },
            set(target, prop, value) {
                return target.set(prop, value);
            }
        });
    }

    install(context) {
        context.$session = this.dataProxy;
    }
}

export function sessionOf(data, key) {
    return (new JetzSession(data, key)).dataProxy;
}