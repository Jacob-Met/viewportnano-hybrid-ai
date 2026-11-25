import { installFixtureLocks } from './fixture-locks.mjs';
import assert from 'node:assert/strict';
import { mock } from 'bun:test';
import { resolve } from 'node:path';
const root = resolve(import.meta.dir, '../..'),
  path = (f) => resolve(root, 'src', f);
const disk = new Map(),
  events = new EventTarget();
let full = false,
  frames = 0;
const turn = () => new Promise((r) => setTimeout(r, 0)),
  writes = [];
const bounded = async (p) => {
  for (let i = 0; i < 500 && !p(); i++) await turn();
  assert.ok(p());
};
const lm = installFixtureLocks();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    get length() {
      return disk.size;
    },
    key: (i) => [...disk.keys()][i],
    getItem: (k) => disk.get(k) ?? null,
    setItem(k, v) {
      if (full) throw new DOMException('full', 'QuotaExceededError');
      disk.set(k, v);
    },
    removeItem: (k) => disk.delete(k),
  },
});
globalThis.addEventListener = events.addEventListener.bind(events);
globalThis.removeEventListener = events.removeEventListener.bind(events);
globalThis.__FIREBASE_CONFIG__ = {
  projectId: 'project',
  appId: 'app',
  apiKey: 'fixture',
  appCheckSiteKey: 'fixture',
};
mock.module(path('firebase/frame.ts'), () => ({
  createCloudFrame(_c, _t, closed) {
    frames++;
    return {
      async currentUid() {
        return 'alice';
      },
      async sync(e) {
        writes.push(e);
      },
      async close() {
        closed();
      },
    };
  },
}));
const { createAIRouter } = await import(path('ai/index.ts')),
  { ledger } = await import(path('ai/ledger.ts')),
  { DEFAULT_PARAMS } = await import(path('contracts.ts'));
const state = { scene: 'lab', params: DEFAULT_PARAMS, shader: null },
  telemetry = {
    backend: 'local',
    label: 'Local',
    inputTokens: null,
    outputTokens: null,
    latencyMs: 1,
    costUSD: 0,
    offline: true,
    speculative: false,
  };
const append = (l, p) => l.append(state, p, telemetry, true);
const restored = createAIRouter();
restored.setOffline(true);
const writer = ledger('project/app');
append(writer, 'while A was suspended');
await turn();
assert.equal(frames, 0);
restored.setOffline(false);
await bounded(() => writes.length === 1 && !writer.next());
assert.equal(writes[0].prompt, 'while A was suspended');
assert.equal(writes[0].ownerUid, 'alice');
restored.setOffline(true);
restored.setOffline(false);
await turn();
assert.equal(frames, 1);
restored.dispose();
const stale = ledger('project/app');
append(writer, 'direct claim without event');
const claimed = await stale.claimNext('bob');
assert.equal(claimed.prompt, 'direct claim without event');
assert.equal(await stale.synced(claimed.id, 'bob'), true);
append(writer, 'A has stale pending hint');
const idle = createAIRouter();
idle.setOffline(true);
const pending = await writer.claimNext('alice');
await writer.synced(pending.id, 'alice');
idle.setOffline(false);
await turn();
assert.equal(frames, 1);
idle.dispose();
// A storage event from another tab clearing its durable view cannot erase a
// pending memory-only revision whose original write was rejected.
full = true;
append(stale, 'memory-only');
disk.clear();
events.dispatchEvent(Object.assign(new Event('storage'), { key: null }));
assert.equal(stale.next().prompt, 'memory-only');
full = false;
const retry = await stale.claimNext('bob');
assert.equal(retry.prompt, 'memory-only');
await stale.synced(retry.id, 'bob');
const legacy = [{ id: 'legacy-001', time: 1, state, prompt: 'legacy', telemetry, pending: true }];
disk.set('viewportnano.revisions.v2', JSON.stringify(legacy));
navigator.locks = undefined;
const noLock = ledger('legacy');
await noLock.ready;
assert.equal(disk.get('viewportnano.revisions.v2'), JSON.stringify(legacy));
assert.equal(await noLock.claimNext('bob'), undefined);
navigator.locks = lm;
const relaunch = ledger('legacy');
await relaunch.ready;
assert.equal((await relaunch.claimNext('bob')).id, 'legacy-001');
for (const l of [writer, stale, noLock, relaunch]) l.dispose();
console.log(
  'Missed-event reconnect synced exactly once; direct claim sees new durable row; remote acknowledgment prevented unnecessary frame; volatile edit and no-lock migration survived.'
);
