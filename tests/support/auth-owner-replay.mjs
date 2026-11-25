import { installFixtureLocks } from './fixture-locks.mjs';
import { mock } from 'bun:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const root = resolve(import.meta.dir, '../..'),
  path = (f) => resolve(root, 'src', f);
const next = () => new Promise((r) => setTimeout(r, 0));
async function until(f) {
  for (let i = 0; i < 1000 && !f(); i++) await next();
  assert.ok(f());
}
const raw = new Map();
installFixtureLocks();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    get length() {
      return raw.size;
    },
    key(i) {
      return [...raw.keys()][i] ?? null;
    },
    getItem: (k) => raw.get(k) ?? null,
    setItem: (k, v) => raw.set(k, v),
    removeItem: (k) => raw.delete(k),
  },
});
globalThis.__FIREBASE_CONFIG__ = { projectId: 'p', appId: 'a', apiKey: 'k', appCheckSiteKey: 'c' };
let uid = 'alice',
  authChanged,
  writes = [],
  frames = 0,
  acks = [],
  identityCalls = 0,
  blockAck = true;
mock.module(path('firebase/frame.ts'), () => ({
  createCloudFrame(_config, _threshold, closed, changed) {
    frames++;
    authChanged = changed;
    let held;
    return {
      async currentUid() {
        identityCalls++;
        return uid;
      },
      async sync(entry) {
        const disk = JSON.parse([...raw.entries()].find(([k]) => k.endsWith(entry.id))[1]);
        assert.equal(disk.ownerUid, entry.ownerUid);
        assert.ok(disk.pending);
        assert.equal(uid, entry.ownerUid);
        writes.push([entry.ownerUid, entry.id, entry.prompt]);
        if (blockAck) {
          held = Promise.withResolvers();
          await held.promise;
        }
        acks.push(entry.id);
      },
      async close() {
        held?.reject(Error('lost ack'));
        closed();
      },
    };
  },
}));
const { createAIRouter } = await import(path('ai/index.ts')),
  { DEFAULT_PARAMS } = await import(path('contracts.ts'));
const state = { scene: 'lab', params: DEFAULT_PARAMS, shader: null },
  telemetry = {
    backend: 'local',
    label: 'Local Hybrid Demo',
    latencyMs: 1,
    inputTokens: null,
    outputTokens: null,
    costUSD: 0,
    offline: true,
    speculative: false,
  };
const r = createAIRouter();
r.setOffline(true);
await r.persistRevision(state, 'A-revision', telemetry);
await next();
assert.equal(frames, 0);
r.setOffline(false);
await until(() => writes.length === 1);
r.setOffline(true);
r.dispose();
await next();
assert.equal(acks.length, 0);
const aId = writes[0][1];
uid = 'bob';
blockAck = false;
const b = createAIRouter();
await b.persistRevision(state, 'B-revision', telemetry);
await until(() => acks.length === 1);
assert.deepEqual(
  writes.map((x) => x[0]),
  ['alice', 'bob']
);
assert.equal(writes[1][2], 'B-revision');
uid = 'alice';
authChanged();
await until(() => acks.length === 2);
assert.deepEqual(writes[2], ['alice', aId, 'A-revision']);
await until(() => [...raw.values()].every((r) => !JSON.parse(r).pending));
assert.equal(new Set(writes.map((x) => x.slice(0, 2).join('/'))).size, 2);
b.dispose();
const counts = [frames, identityCalls, writes.length];
authChanged();
await next();
assert.deepEqual([frames, identityCalls, writes.length], counts);
console.log(
  'Router: durable Alice tombstone before send, lost ack/reload, new Bob revision syncs, auth transition retries original Alice/id, offline/closed gates.'
);
