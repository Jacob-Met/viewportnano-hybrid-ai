import { installFixtureLocks } from './fixture-locks.mjs';
// Isolated process. Seed a real project-scoped ledger entry before loading
// the router, then restore preferences synchronously as main.ts does.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mock } from 'bun:test';
const project = process.cwd();
const { DEFAULT_PARAMS } = await import(resolve(project, 'src/contracts.ts'));
const config = {
  apiKey: 'fixture',
  appId: 'test-id',
  projectId: 'restore-check',
  appCheckSiteKey: 'fixture',
};
globalThis.__FIREBASE_CONFIG__ = config;
const storage = new Map();
installFixtureLocks();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    get length() {
      return storage.size;
    },
    key: (n) => [...storage.keys()][n] ?? null,
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  },
});
const id = 'queued-for-startup-sync';
const key =
  'viewportnano.revisions.v3.' +
  encodeURIComponent(config.projectId + '/' + config.appId) +
  '.' +
  id;
const seed = {
  id,
  time: 1,
  prompt: 'warmer',
  state: { scene: 'lab', params: DEFAULT_PARAMS, shader: null },
  telemetry: {
    backend: 'local',
    label: 'Local Hybrid Demo',
    latencyMs: 1,
    inputTokens: null,
    outputTokens: null,
    costUSD: 0,
    offline: true,
    speculative: false,
  },
  pending: true,
};
let opens = 0;
const writes = [];
mock.module(resolve(project, 'src/firebase/frame.ts'), () => ({
  createCloudFrame: (_config, _threshold, onClosed) => {
    opens++;
    return {
      async currentUid() { return 'fixture-owner'; },
      async sync(entry) {
        assert.equal(entry.ownerUid, 'fixture-owner');
        writes.push(entry.id);
      },
      async close() {
        onClosed();
      },
    };
  },
}));
const { createAIRouter } = await import(resolve(project, 'src/ai/index.ts'));
for (const [offline, mode, shouldSync] of [
  [true, 'only_on_device', false],
  [false, 'only_on_device', false],
  [false, 'prefer_on_device', true],
  [false, 'only_in_cloud', true],
]) {
  opens = 0;
  writes.length = 0;
  storage.set(key, JSON.stringify(seed));
  const router = createAIRouter();
  router.setOffline(offline);
  router.setMode(mode);
  await router.capabilities();
  await Bun.sleep(10);
  assert.equal(opens, Number(shouldSync), mode);
  assert.deepEqual(writes, shouldSync ? [id] : [], mode);
  assert.equal(JSON.parse(storage.get(key)).pending, !shouldSync, mode);
  if (!shouldSync) {
    router.setOffline(false);
    router.setMode('prefer_on_device');
    await Bun.sleep(10);
    assert.deepEqual(
      writes,
      [id],
      'Previously deferred history should sync exactly once when eligible'
    );
  }
  router.dispose();
}
console.log(
  'Cold pending revisions respect restored Airplane and device-only modes, then replay once on Auto.'
);
