import assert from 'node:assert/strict';
import { createAIRouter, compileLocal } from '../../src/ai/index.ts';
import { DEFAULT_PARAMS } from '../../src/contracts.ts';
const state = {
  scene: 'lab',
  params: { ...DEFAULT_PARAMS },
  shader: 'vec3 shadeMaterial(vec3 c,vec3 n,vec3 w,float t){return c;}',
  structures: [],
};
const original = structuredClone(state);
const router = createAIRouter();
let previews = 0;
delete globalThis.LanguageModel;
const heavy = await router.run(
  'rebuild a mech with warmer light',
  state,
  'prefer_on_device',
  () => previews++
);
assert.equal(heavy.telemetry.backend, 'local');
assert.equal(heavy.patch.structures.length, 17);
assert.equal(previews, 0);
const rings = await router.run(
  'add two rings without changing lighting',
  state,
  'prefer_on_device',
  () => previews++
);
assert.equal(rings.patch.structures.length, 2);
assert.equal(rings.patch.params, undefined);
const fog = await router.run('keep the shader and rings and reduce fog', state, 'prefer_on_device');
assert.deepEqual(fog.patch.params, { fog: 0.04 });
assert.equal(fog.patch.structures, undefined);
assert.equal(fog.patch.shader, undefined);
const held = compileLocal('make it wetter without changing roughness', state);
assert.deepEqual(held.params, { wetness: 0.95 });
const clear = compileLocal('rebuild a mech without changing lighting', state, true);
assert.equal(clear, null);
const gate = Promise.withResolvers(),
  started = Promise.withResolvers();
globalThis.LanguageModel = {
  availability: async () => 'available',
  create: async () => ({
    prompt: async () => {
      started.resolve();
      return gate.promise;
    },
    destroy() {},
  }),
};
const pending = router.run(
  'rebuild a mech with more fog without changing lighting or shader',
  state,
  'prefer_on_device',
  (result) => {
    previews++;
    assert.equal(result.telemetry.speculative, true);
    assert.deepEqual(result.patch.params, { fog: 0.44 });
    assert.equal(result.patch.structures, undefined);
    assert.equal(result.patch.shader, undefined);
  }
);
await started.promise;
assert.deepEqual(state, original);
gate.resolve(
  JSON.stringify({
    summary: 'changed fog, shader and lighting',
    shader: state.shader,
    params: { fog: 0.52, lightWarmth: 0, exposure: 0.3, bloom: 0.9 },
    structures: [],
  })
);
const revised = await pending;
assert.deepEqual(revised.patch.params, { fog: 0.52 });
assert.equal(revised.patch.shader, undefined);
assert.equal(revised.telemetry.backend, 'browser');
assert.equal(previews, 1);
assert.deepEqual(state, original);
router.dispose();
console.log({
  noModelHeavyPreview: 0,
  heldLightingPreview: clear,
  safePendingPreviews: previews,
  inputUnchanged: true,
});
