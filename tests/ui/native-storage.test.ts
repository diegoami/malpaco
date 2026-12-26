import {afterEach, describe, expect, test} from 'vitest';
import {
  SNAPSHOT_KEY_PREFIX,
  STORAGE_MESSAGES,
  installNativeStorage,
  parseSnapshotEnvelope,
  serializeSnapshot,
  storage,
  useBrowserStorage,
  type SnapshotBridge,
  type WebStorage,
} from '../../src/ui/storage';

class MemoryWeb implements WebStorage {
  private readonly data = new Map<string, string>();
  constructor(initial: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(initial)) this.data.set(key, value);
  }
  get length() {return this.data.size;}
  key(index: number) {return [...this.data.keys()][index] ?? null;}
  getItem(key: string) {return this.data.get(key) ?? null;}
  setItem(key: string, value: string) {this.data.set(key, value);}
  removeItem(key: string) {this.data.delete(key);}
  snapshot(): Record<string, string> {return Object.fromEntries(this.data);}
}

class FakeBridge implements SnapshotBridge {
  writes: string[] = [];
  failNext: string | null = null;
  nextWriteError: string | null = null;
  constructor(private state: string | null, private recovered = false) {}
  read(): string {
    if (this.nextWriteError === 'READ_INVALID') return 'not json';
    if (this.state === null) return JSON.stringify({status: 'missing'});
    return JSON.stringify({status: 'ok', snapshot: this.state, recovered: this.recovered});
  }
  write(snapshot: string): string {
    this.writes.push(snapshot);
    if (this.nextWriteError) return JSON.stringify({ok: false, error: this.nextWriteError});
    if (this.failNext) {const error = this.failNext; this.failNext = null; return JSON.stringify({ok: false, error});}
    if (!parseSnapshotEnvelope(snapshot)) return JSON.stringify({ok: false, error: 'INVALID'});
    this.state = snapshot;
    return JSON.stringify({ok: true});
  }
}

afterEach(() => useBrowserStorage());

describe('snapshot envelope', () => {
  test('round-trips opaque namespaced strings and sorts keys', () => {
    const entries = {'malpaco:scoreboard': '{broken', 'malpaco:current-game': 'Åland\n\0\ud800', 'malpaco:next-game-settings': '{"version":7}'};
    const text = serializeSnapshot(entries);
    expect(parseSnapshotEnvelope(text)).toEqual({version: 1, entries: {...entries}});
    expect(text).toContain('"malpaco:current-game":"Åland\\n\\u0000\\ud800"');
  });
  test('rejects non-malpaco keys, non-string values, extra outer fields and other versions', () => {
    for (const raw of [
      '{"version":1,"entries":{"other":"x"}}',
      '{"version":1,"entries":{"malpaco:x":1}}',
      '{"version":1,"entries":[]}',
      '{"version":2,"entries":{}}',
      '{"version":1,"entries":{},"extra":true}',
      'not json',
    ]) expect(parseSnapshotEnvelope(raw), raw).toBeNull();
  });
});

describe('Android storage startup and writes', () => {
  test('missing native snapshot imports existing WebView data before start and mirrors later writes', () => {
    const web = new MemoryWeb({'malpaco:current-game': 'saved game', 'malpaco:scoreboard': 'scores', 'unrelated': 'keep'});
    const bridge = new FakeBridge(null);
    const reported: string[] = [];
    expect(installNativeStorage({bridge, web, report: m => reported.push(m)})).toBe(true);
    expect(reported).toEqual([]);
    expect(bridge.writes).toHaveLength(1);
    expect(parseSnapshotEnvelope(bridge.writes[0]!)?.entries).toEqual({'malpaco:current-game': 'saved game', 'malpaco:scoreboard': 'scores'});
    expect(web.snapshot()).toEqual({'malpaco:current-game': 'saved game', 'malpaco:scoreboard': 'scores', 'unrelated': 'keep'});

    storage.setItem('malpaco:next-game-settings', '{"version":7}');
    expect(web.getItem('malpaco:next-game-settings')).toBe('{"version":7}');
    expect(parseSnapshotEnvelope(bridge.writes.at(-1)!)?.entries).toMatchObject({'malpaco:next-game-settings': '{"version":7}'});
    storage.removeItem('malpaco:scoreboard');
    expect(web.getItem('malpaco:scoreboard')).toBeNull();
    expect(parseSnapshotEnvelope(bridge.writes.at(-1)!)?.entries).not.toHaveProperty('malpaco:scoreboard');
    storage.setItem('not-ours', 'web only');
    expect(web.getItem('not-ours')).toBe('web only');
    expect(parseSnapshotEnvelope(bridge.writes.at(-1)!)?.entries).not.toHaveProperty('not-ours');
  });

  test('an existing snapshot hydrates WebView storage exactly before the game starts', () => {
    const saved = {'malpaco:current-game': 'restored match', 'malpaco:current-game-meta': '{"id":"g1","paused":false}', 'malpaco:scoreboard': 'restored scores'};
    const web = new MemoryWeb({'malpaco:current-game': 'stale', 'malpaco:stale': 'remove me', 'other': 'keep'});
    const bridge = new FakeBridge(serializeSnapshot(saved));
    installNativeStorage({bridge, web});
    expect(web.snapshot()).toEqual({...saved, other: 'keep'});
    expect(storage.getItem('malpaco:current-game')).toBe('restored match');
  });

  test('an empty native store never overwrites existing WebView data and is repaired by import', () => {
    const web = new MemoryWeb({'malpaco:scoreboard': 'legacy scores', 'malpaco:next-game-settings': '{"version":7}'});
    const bridge = new FakeBridge(serializeSnapshot({}));
    installNativeStorage({bridge, web});
    expect(web.snapshot()).toEqual({'malpaco:scoreboard': 'legacy scores', 'malpaco:next-game-settings': '{"version":7}'});
    expect(parseSnapshotEnvelope(bridge.writes.at(-1)!)?.entries).toEqual({'malpaco:scoreboard': 'legacy scores', 'malpaco:next-game-settings': '{"version":7}'});
  });

  test('a malformed native record is reported and never overwritten by an empty WebView', () => {
    const web = new MemoryWeb({'malpaco:scoreboard': 'keep me'});
    const bridge = new FakeBridge('{not a snapshot');
    const reported: string[] = [];
    installNativeStorage({bridge, web, report: m => reported.push(m)});
    expect(bridge.writes).toEqual([]);
    expect(web.snapshot()).toEqual({'malpaco:scoreboard': 'keep me'});
    expect(reported).toEqual([STORAGE_MESSAGES.readFailed('INVALID')]);
  });

  test('an unsupported native envelope blocks replacement and keeps WebView data visible', () => {
    const future = '{"version":2,"entries":{"malpaco:current-game":"future"}}';
    const web = new MemoryWeb({'malpaco:current-game': 'web copy'});
    const bridge: SnapshotBridge = {read: () => JSON.stringify({status: 'failed', error: 'UNSUPPORTED'}), write: () => JSON.stringify({ok: false, error: 'UNSUPPORTED'})};
    const reported: string[] = [];
    installNativeStorage({bridge, web, report: m => reported.push(m)});
    expect(web.getItem('malpaco:current-game')).toBe('web copy');
    expect(reported).toEqual([STORAGE_MESSAGES.readFailed('UNSUPPORTED')]);
    expect(() => storage.setItem('malpaco:current-game', 'new')).toThrow(/UNSUPPORTED/);
    expect(web.getItem('malpaco:current-game')).toBe('web copy');
    expect(reported.at(-1)).toBe(STORAGE_MESSAGES.writeFailed('UNSUPPORTED'));
  });

  test('a failed write keeps the last good record and reports it while the match continues', () => {
    const good = {'malpaco:current-game': 'last good match', 'malpaco:scoreboard': 'scores'};
    const web = new MemoryWeb(good);
    const bridge = new FakeBridge(serializeSnapshot(good));
    const reported: string[] = [];
    installNativeStorage({bridge, web, report: m => reported.push(m)});
    bridge.failNext = 'IO';
    expect(() => storage.setItem('malpaco:current-game', 'uncommitted action')).toThrow(/IO/);
    expect(web.getItem('malpaco:current-game')).toBe('last good match');
    expect(parseSnapshotEnvelope(bridge.writes.at(-1)!)?.entries['malpaco:current-game']).toBe('uncommitted action');
    // The failing write was rejected by the fake bridge; its stored good image is unchanged.
    const state = (bridge as unknown as {state: string}).state;
    expect(parseSnapshotEnvelope(state)?.entries['malpaco:current-game']).toBe('last good match');
    expect(reported).toEqual([STORAGE_MESSAGES.writeFailed('IO')]);

    bridge.nextWriteError = 'IO';
    expect(() => storage.setItem('malpaco:current-game', 'another')).toThrow(/IO/);
    expect(web.getItem('malpaco:current-game')).toBe('last good match');
    expect(reported).toEqual([STORAGE_MESSAGES.writeFailed('IO'), STORAGE_MESSAGES.writeFailed('IO')]);
  });

  test('recovered native images report the restoration and remove the stale view', () => {
    const saved = {'malpaco:current-game': 'recovered match'};
    const web = new MemoryWeb({'malpaco:scoreboard': 'stale'});
    const bridge = new FakeBridge(serializeSnapshot(saved), true);
    const reported: string[] = [];
    installNativeStorage({bridge, web, report: m => reported.push(m)});
    expect(web.snapshot()).toEqual(saved);
    expect(reported).toEqual([STORAGE_MESSAGES.restored]);
  });

  test('a malformed bridge response is reported, not treated as an empty store', () => {
    const web = new MemoryWeb({'malpaco:scoreboard': 'keep'});
    const bridge = new FakeBridge(null);
    bridge.nextWriteError = 'READ_INVALID';
    const reported: string[] = [];
    installNativeStorage({bridge, web, report: m => reported.push(m)});
    expect(bridge.writes).toEqual([]);
    expect(web.snapshot()).toEqual({'malpaco:scoreboard': 'keep'});
    expect(reported).toEqual([STORAGE_MESSAGES.readFailed('INVALID')]);
  });

  test('every malpaco presentation, settings and record key uses the same opaque namespace', () => {
    expect(['malpaco:hand-position', 'malpaco:card-position', 'malpaco:button-labels', 'malpaco:computer-speed',
      'malpaco:seed-game:7', 'malpaco:seed-game-meta:7', 'malpaco:next-game-settings', 'malpaco:scoreboard',
      'malpaco:current-game', 'malpaco:current-game-meta'].every(key => key.startsWith(SNAPSHOT_KEY_PREFIX))).toBe(true);
  });
});
