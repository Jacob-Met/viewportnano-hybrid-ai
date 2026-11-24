import assert from 'node:assert/strict';
import { DEFAULT_PARAMS } from '../../src/contracts.ts';
import { compileLocal, validatePatch } from '../../src/ai/index.ts';
const source = 'vec3 shadeMaterial(vec3 color, vec3 normal, vec3 world, float time){return color;}';
const state = {
  scene: 'lab',
  params: { ...DEFAULT_PARAMS },
  structures: [
    {
      shape: 'torus',
      position: [1, 1, 1],
      rotation: [0, 0, 0],
      color: [1, 0.5, 0.2],
      scale: [1, 1, 1],
    },
  ],
  shader: source,
};
const cases = [
  ['raise exposure by 0.2 and reduce bloom by 20%', { exposure: 1.32, bloom: 0.28 }],
  ['set fog to 40%, then lower fog by 10 percentage points', { fog: 0.3 }],
  ['halve roughness and double bloom', { roughness: 0.24, bloom: 0.7 }],
  [
    'make the existing mech slightly warmer, but leave the rings and shader unchanged',
    { lightWarmth: 0.74 },
  ],
  ['increase exposure on the lava shader by .1', { exposure: 1.22 }],
  ['add fog around the rings and lower bloom to .1', { fog: 0.44, bloom: 0.1 }],
  ['lower roughness by .2, then raise roughness by .05', { roughness: 0.33 }],
  ['give the rings 25% less bloom', { bloom: 0.263 }],
  ['reduce fog and bloom by 20%', { fog: 0.192, bloom: 0.28 }],
  ['increase exposure on the wet rings by .1', { exposure: 1.22 }],
  ['make the lighting warmer without changing the rings or shader', { lightWarmth: 0.84 }],
  ["don't add rings, make the steel rings brighter", { exposure: 1.32 }],
  ['set exposure to 9 and remove fog', { exposure: 2.5, fog: 0 }],
  ['set wetness to .8 and keep roughness unchanged', { wetness: 0.8 }],
];
const times = [];
for (let k = 0; k < 100; k++)
  for (const [prompt, want] of cases) {
    const start = performance.now();
    const patch = compileLocal(prompt, state);
    times.push(performance.now() - start);
    assert.deepEqual(patch.params, want, prompt);
    assert.equal(patch.shader, undefined, prompt);
    assert.equal(patch.structures, undefined, prompt);
    assert.deepEqual(validatePatch(patch), patch);
  }
const author = compileLocal(
  'add three bronze rings and create a procedural lava shader and reduce bloom by .1',
  state
);
assert.equal(author.structures.length, 4);
assert.ok(author.shader.includes('float vein'));
assert.equal(author.params.bloom, 0.25);
assert.equal(state.structures.length, 1);
assert.equal(state.shader, source);
times.sort((a, b) => a - b);
console.log({
  directions: cases.length,
  samples: times.length,
  p95Ms: times[Math.floor(times.length * 0.95)],
  compoundAuthorship: true,
});
