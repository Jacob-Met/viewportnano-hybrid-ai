import { mock } from 'bun:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const root = resolve(import.meta.dir, '../..'),
  path = (s) => resolve(root, 'src', s);
const badOperation = process.argv.includes('--failed-operation');
// Logical Airplane Mode remains on while the transport is physically connected.
Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
let nativeCalls = 0,
  imports = 0;
mock.module(path('firebase/inference.ts'), () => {
  imports++;
  if (!badOperation) throw Error('Device SDK module import failed');
  return {
    infer() {
      throw Error('SDK operation failed');
    },
  };
});
globalThis.__FIREBASE_CONFIG__ = {
  projectId: 'local',
  appId: 'local',
  apiKey: 'local',
  appCheckSiteKey: 'local',
};
globalThis.LanguageModel = {
  availability: async () => 'available',
  create: async () => ({
    prompt: async () => {
      nativeCalls++;
      return '{"summary":"Warm","params":{"lightWarmth":0.8}}';
    },
    destroy() {},
  }),
};
const { createAIRouter } = await import(path('ai/index.ts')),
  { DEFAULT_PARAMS } = await import(path('contracts.ts'));
let trace;
const r = createAIRouter({
  onTrace: (t) => {
    trace = t;
  },
});
r.setOffline(true);
const result = await r.run(
  'make the light warmer',
  { scene: 'lab', params: DEFAULT_PARAMS, shader: null },
  'only_on_device'
);
assert.equal(imports, 1);
assert.equal(nativeCalls, badOperation ? 0 : 1);
assert.equal(result.telemetry.backend, badOperation ? 'local' : 'browser');
assert.equal(result.telemetry.costUSD, 0);
assert.equal(trace.backend, result.telemetry.backend);
r.dispose();
console.log({ imports, nativeCalls, backend: trace.backend });
