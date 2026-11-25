import { mock } from 'bun:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const root = resolve(import.meta.dir, '../..'),
  path = (f) => resolve(root, 'src', f);
let calls = 0;
mock.module(path('firebase/frame.ts'), () => ({
  createCloudFrame() {
    return {
      async infer(mode) {
        assert.equal(mode, 'only_in_cloud');
        calls++;
        return {
          backend: 'firebase-cloud',
          text: '{"summary":"Cloud adjustment","params":{"exposure":1.5}}',
          inputTokens: 7,
          outputTokens: 4,
        };
      },
      async close() {},
    };
  },
}));
const { DEFAULT_PARAMS } = await import(path('contracts.ts')),
  { createAIRouter } = await import(path('ai/index.ts')),
  { isExactSceneControl } = await import(path('ai/scene-controls.ts'));
const state = { scene: 'lab', params: { ...DEFAULT_PARAMS }, shader: null },
  traces = [],
  gate = Promise.withResolvers();
let native = 0,
  probes = 0;
globalThis.LanguageModel = {
  availability() {
    probes++;
    return gate.promise;
  },
  create: async () => ({
    prompt: async () => {
      native++;
      return '{"summary":"Native adjustment","params":{"exposure":1.42}}';
    },
    destroy() {},
  }),
};
const router = createAIRouter({
  onTrace: (t) => {
    traces.push(t);
  },
});
const startup = router.capabilities();
assert.equal(probes, 1);
for (const [cmd, want, mode] of [
  [
    'warmer light and wetter stone',
    { lightWarmth: 0.84, wetness: 0.95, roughness: 0.331 },
    'only_on_device',
  ],
  [
    'set fog to 40% and reduce metalness by 20%',
    { fog: 0.4, metalness: 0.256 },
    'prefer_on_device',
  ],
  ['wetter stone without changing roughness', { wetness: 0.95 }, 'prefer_on_device'],
  ['cooler light; keep geometry unchanged', { lightWarmth: 0.44 }, 'only_on_device'],
  ['reduce the exposure by 10%', { exposure: 1.008 }, 'prefer_on_device'],
]) {
  let done = false;
  const job = router.run(cmd, state, mode, () => assert.fail('speculative preview'));
  job.then(() => {
    done = true;
  });
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(done, 'exact command awaited unresolved native availability: ' + cmd);
  const result = await job,
    t = traces.at(-1);
  assert.deepEqual(result.patch.params, want);
  assert.equal(result.telemetry.backend, 'local');
  assert.equal(result.telemetry.costUSD, 0);
  assert.equal(result.telemetry.inputTokens, null);
  assert.equal(result.telemetry.speculative, false);
  assert.equal(t.readiness, 'skipped');
  assert.deepEqual(
    t.phases.map((p) => p.name),
    ['selection', 'local-compile']
  );
  assert.equal(result.telemetry.latencyMs, t.elapsedMs);
}
assert.equal(probes, 1);
assert.equal(native, 0);
for (const cmd of [
  'warmer light and wetter stone, then rebuild a mech',
  'warmer light with a custom GLSL shader',
  'make it warmer',
  'warmer light than the sample',
  'warmer light and',
  'warmer light; warmer light',
  'set fog by 0.4',
  'set fog to 4',
  'increase fog by -0.1',
  'reduce metalness by 200%',
  'keep fog unchanged',
  'wetter stone without changing wetness',
  'warmer light and keep exposure unchanged then add a ring',
  'set fog to 50% garbage',
])
  assert.equal(isExactSceneControl(cmd, state), false, cmd);
await assert.rejects(
  router.run('make this rougher', state, 'prefer_on_device', undefined, {
    id: 'lab.v1/specimen/3',
    side: 'before',
  }),
  /Select a current/
);
let finished = false;
const complex = router
  .run('warmer light and wetter stone, then rebuild a mech', state, 'prefer_on_device')
  .then((out) => {
    finished = true;
    return out;
  });
await new Promise((r) => setTimeout(r, 0));
assert.equal(finished, false);
gate.resolve('available');
await startup;
assert.equal((await complex).telemetry.backend, 'browser');
assert.equal(native, 1);
const saturated = { ...state, params: { ...state.params, lightWarmth: 1 } };
assert.equal(
  (await router.run('warmer light', saturated, 'only_on_device')).telemetry.backend,
  'browser'
);
router.dispose();
globalThis.__FIREBASE_CONFIG__ = {
  apiKey: 'controlled',
  projectId: 'controlled',
  appId: 'controlled',
  appCheckSiteKey: 'controlled',
};
const cloud = createAIRouter();
const result = await cloud.run('warmer light and wetter stone', state, 'only_in_cloud');
assert.equal(result.telemetry.backend, 'firebase-cloud');
assert.equal(calls, 1);
cloud.setOffline(true);
await assert.rejects(
  cloud.run('warmer light and wetter stone', state, 'only_in_cloud'),
  /unavailable/
);
assert.equal(calls, 1);
cloud.dispose();
assert.deepEqual(state.params, DEFAULT_PARAMS);
console.log(
  'Exact scene controls: 5 real-router edits completed before deferred native readiness; hold/coupling and 14 nonmatches, selected precedence, structural model handling, no-op and forced cloud/offline verified with controlled adapters.'
);
