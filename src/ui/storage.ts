/**
 * T198: on Android, `malpaco:*` records live in a native app-private snapshot as well as the
 * WebView store. The native snapshot is authoritative on startup; existing WebView data is
 * imported once and never overwritten by an empty or malformed store. The web build keeps using
 * localStorage directly. Values stay opaque strings: only the outer envelope is parsed.
 */
export const SNAPSHOT_KEY_PREFIX = 'malpaco:';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface WebStorage extends KeyValueStorage {
  readonly length: number;
  key(index: number): string | null;
}

export interface SnapshotBridge {
  read(): string;
  write(snapshot: string): string;
}

export interface SnapshotEnvelope {
  readonly version: 1;
  readonly entries: Readonly<Record<string, string>>;
}

type NativeRead =
  | { readonly status: 'ok'; readonly snapshot: string; readonly recovered: boolean }
  | { readonly status: 'missing' }
  | { readonly status: 'failed'; readonly error: string };

type NativeWrite = { readonly ok: true } | { readonly ok: false; readonly error: string };

export const STORAGE_MESSAGES = {
  restored: 'Saved data was restored from this device’s previous copy.',
  readFailed: (error: string) => `Could not read saved data on this device (${error}). Existing saved data is kept.`,
  importFailed: (error: string) => `Could not copy saved data into device storage (${error}). Existing saved data is kept.`,
  writeFailed: (error: string) => `Could not save on this device (${error}). The last saved record is kept.`,
  webFailed: 'Could not restore saved data in this browser view. The last saved record is kept.',
} as const;

const browserStorage: KeyValueStorage = {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: key => localStorage.removeItem(key),
};

let active: KeyValueStorage = browserStorage;

/** The storage every UI module uses; on Android it also commits the native snapshot. */
export const storage: KeyValueStorage = {
  getItem: key => active.getItem(key),
  setItem: (key, value) => active.setItem(key, value),
  removeItem: key => active.removeItem(key),
};

/** Tests and startup use this to return to the ordinary browser backend. */
export function useBrowserStorage(): void {
  active = browserStorage;
}

/** Strict outer-envelope check; individual record strings are never parsed or rewritten. */
export function parseSnapshotEnvelope(text: string): SnapshotEnvelope | null {
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const outer = value as Record<string, unknown>;
    if (Object.keys(outer).some(key => key !== 'version' && key !== 'entries')) return null;
    if (outer['version'] !== 1) return null;
    const source = outer['entries'];
    if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
    const entries: Record<string, string> = {};
    for (const [key, entry] of Object.entries(source as Record<string, unknown>)) {
      if (!key.startsWith(SNAPSHOT_KEY_PREFIX) || typeof entry !== 'string') return null;
      entries[key] = entry;
    }
    return { version: 1, entries };
  } catch {
    return null;
  }
}

export function serializeSnapshot(entries: Readonly<Record<string, string>>): string {
  const sorted: Record<string, string> = {};
  for (const key of Object.keys(entries).sort()) {
    if (key.startsWith(SNAPSHOT_KEY_PREFIX) && typeof entries[key] === 'string') sorted[key] = entries[key];
  }
  return JSON.stringify({ version: 1, entries: sorted });
}

function webEntries(web: WebStorage): Record<string, string> {
  const entries: Record<string, string> = {};
  const keys: string[] = [];
  for (let index = 0; index < web.length; index++) {
    const key = web.key(index);
    if (key !== null && key.startsWith(SNAPSHOT_KEY_PREFIX)) keys.push(key);
  }
  for (const key of keys) {
    const value = web.getItem(key);
    if (typeof value === 'string') entries[key] = value;
  }
  return entries;
}

function parseNativeRead(raw: string): NativeRead {
  try {
    const value = JSON.parse(raw) as Record<string, unknown> | null;
    if (!value || typeof value !== 'object') return { status: 'failed', error: 'INVALID' };
    if (value['status'] === 'missing' && typeof value['snapshot'] === 'undefined') return { status: 'missing' };
    if (value['status'] === 'ok' && typeof value['snapshot'] === 'string' && typeof value['recovered'] === 'boolean') {
      return { status: 'ok', snapshot: value['snapshot'], recovered: value['recovered'] };
    }
    if (value['status'] === 'failed' && typeof value['error'] === 'string') {
      return { status: 'failed', error: value['error'] };
    }
  } catch {
    /* malformed bridge response */
  }
  return { status: 'failed', error: 'INVALID' };
}

function parseNativeWrite(raw: string): NativeWrite {
  try {
    const value = JSON.parse(raw) as Record<string, unknown> | null;
    if (value && value['ok'] === true) return { ok: true };
    if (value && value['ok'] === false && typeof value['error'] === 'string') return { ok: false, error: value['error'] };
  } catch {
    /* malformed bridge response */
  }
  return { ok: false, error: 'INVALID' };
}

function bridgeRead(bridge: SnapshotBridge): NativeRead {
  try {
    const raw = bridge.read();
    return typeof raw === 'string' ? parseNativeRead(raw) : { status: 'failed', error: 'INVALID' };
  } catch {
    return { status: 'failed', error: 'IO' };
  }
}

function bridgeWrite(bridge: SnapshotBridge, snapshot: string): NativeWrite {
  try {
    const raw = bridge.write(snapshot);
    return typeof raw === 'string' ? parseNativeWrite(raw) : { ok: false, error: 'INVALID' };
  } catch {
    return { ok: false, error: 'IO' };
  }
}

export interface InstallNativeStorageOptions {
  readonly bridge: SnapshotBridge;
  readonly web: WebStorage;
  readonly report?: (message: string) => void;
}

/**
 * Hydrates WebView storage from the native snapshot and installs the dual-write adapter.
 * Returns whether the native backend was installed. Must run before the game mounts.
 */
export function installNativeStorage(options: InstallNativeStorageOptions): boolean {
  const { bridge, web } = options;
  const report = options.report ?? (() => {});
  const existing = webEntries(web);
  const read = bridgeRead(bridge);
  let entries: Record<string, string> | null = null;
  let importNeeded = false;

  if (read.status === 'ok') {
    const envelope = parseSnapshotEnvelope(read.snapshot);
    if (!envelope) {
      report(STORAGE_MESSAGES.readFailed('INVALID'));
    } else if (Object.keys(envelope.entries).length === 0) {
      if (Object.keys(existing).length > 0) {
        // An empty snapshot must never clear data that an earlier install kept in WebView storage.
        entries = existing;
        importNeeded = true;
      } else {
        entries = {};
      }
    } else {
      // Snapshot is authoritative; restore the exact namespaced image before the game starts.
      entries = { ...envelope.entries };
      try {
        for (const key of Object.keys(existing)) if (!(key in entries)) web.removeItem(key);
        for (const [key, value] of Object.entries(entries)) web.setItem(key, value);
      } catch {
        report(STORAGE_MESSAGES.webFailed);
      }
      if (read.recovered) report(STORAGE_MESSAGES.restored);
    }
  } else if (read.status === 'missing') {
    if (Object.keys(existing).length > 0) {
      entries = existing;
      importNeeded = true;
    } else {
      entries = {};
    }
  } else {
    report(STORAGE_MESSAGES.readFailed(read.error));
  }

  if (importNeeded) {
    const result = bridgeWrite(bridge, serializeSnapshot(entries!));
    if (!result.ok) report(STORAGE_MESSAGES.importFailed(result.error));
  }

  const nativeBackend: KeyValueStorage = {
    getItem: key => web.getItem(key),
    setItem: (key, value) => {
      if (!key.startsWith(SNAPSHOT_KEY_PREFIX)) {
        web.setItem(key, value);
        return;
      }
      const next = webEntries(web);
      next[key] = value;
      const result = bridgeWrite(bridge, serializeSnapshot(next));
      if (!result.ok) {
        report(STORAGE_MESSAGES.writeFailed(result.error));
        throw Error(`Native storage write failed: ${result.error}`);
      }
      try {
        web.setItem(key, value);
      } catch {
        report(STORAGE_MESSAGES.webFailed);
        throw Error('Browser storage write failed after the native commit');
      }
    },
    removeItem: key => {
      if (!key.startsWith(SNAPSHOT_KEY_PREFIX)) {
        web.removeItem(key);
        return;
      }
      const next = webEntries(web);
      delete next[key];
      const result = bridgeWrite(bridge, serializeSnapshot(next));
      if (!result.ok) {
        report(STORAGE_MESSAGES.writeFailed(result.error));
        throw Error(`Native storage write failed: ${result.error}`);
      }
      web.removeItem(key);
    },
  };

  active = nativeBackend;
  return true;
}

interface WindowStorageHost extends Partial<SnapshotBridge> {}

/** On Android the activity exposes MalpacoStorage; other hosts have no such bridge. */
export function windowSnapshotBridge(): SnapshotBridge | null {
  if (typeof window === 'undefined') return null;
  const host = Reflect.get(window, 'MalpacoStorage') as WindowStorageHost | undefined;
  if (!host || typeof host.read !== 'function' || typeof host.write !== 'function') return null;
  return { read: () => host.read!(), write: snapshot => host.write!(snapshot) };
}

/** Installs the Android backend when its bridge is present; returns false on the web build. */
export function connectNativeStorage(report?: (message: string) => void): boolean {
  const bridge = windowSnapshotBridge();
  if (!bridge || typeof localStorage === 'undefined') return false;
  return installNativeStorage({ bridge, web: localStorage, ...(report ? { report } : {}) });
}
