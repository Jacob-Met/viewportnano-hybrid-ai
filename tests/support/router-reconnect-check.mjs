import { installFixtureLocks } from './fixture-locks.mjs';
import assert from 'node:assert/strict';
import { mock } from 'bun:test';
import { DEFAULT_PARAMS } from '../../src/contracts.ts';
const map = new Map();
installFixtureLocks();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  },
});
globalThis.__FIREBASE_CONFIG__ = {
  apiKey: 'fixture',
  appId: 'fixture',
  projectId: 'scope',
  appCheckSiteKey: 'fixture',
};
const trace = [];
const firstSync = Promise.withResolvers(),
  secondSync = Promise.withResolvers(),
  held = Promise.withResolvers();
let frames = 0;
mock.module('../../src/firebase/frame.ts', () => ({
  createCloudFrame: (_config, _threshold, onClosed) => {
    const id = ++frames;
    trace.push('open ' + id);
    return {
      async close() {
        trace.push('close ' + id);
        onClosed();
      },
      async currentUid() { return 'fixture-owner'; },
      async sync(entry) {
        assert.equal(entry.ownerUid, 'fixture-owner');
        trace.push('sync ' + id + ' ' + entry.id);
        if (id === 1) {
          firstSync.resolve();
          await held.promise;
        }
        if (id === 2) secondSync.resolve();
      },
    };
  },
}));
const { createAIRouter } = await import('../../src/ai/index.ts');
const router = createAIRouter();
const state = { scene: 'torii', params: DEFAULT_PARAMS, shader: null };
const telemetry = {
  backend: 'local',
  label: 'Local Hybrid Demo',
  latencyMs: 2,
  inputTokens: null,
  outputTokens: null,
  costUSD: 0,
  offline: true,
  speculative: false,
};
await router.persistRevision(state, 'wetter', telemetry);
await firstSync.promise;
router.setMode('only_on_device');
assert.equal(trace.at(-1), 'close 1');
router.setMode('prefer_on_device');
held.reject(new Error('closed'));
await secondSync.promise;
const first = trace.find((t) => t.startsWith('sync 1')),
  second = trace.find((t) => t.startsWith('sync 2'));
assert.equal(first.split(' ')[2], second.split(' ')[2]);
assert.equal(frames, 2);
router.dispose();
console.log(
  'A mode-only switch synchronously tore down the active frame and fast reconnect retried the original ID.'
);
