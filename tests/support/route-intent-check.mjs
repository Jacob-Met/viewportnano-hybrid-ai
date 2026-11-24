import assert from 'node:assert/strict';
import { mock } from 'bun:test';
import { DEFAULT_PARAMS } from '../../src/contracts.ts';
import { needsRefinement } from '../../src/ai/complexity.ts';
const cases = [
  ['Make the existing mech slightly warmer', false],
  ['Reduce fog in this cathedral', false],
  ['Increase exposure on the existing procedural raymarched shader by .1', false],
  ['Add fog around the articulated mech and make the current cathedral a little brighter', false],
  ["Don't rebuild the mech; reduce bloom", false],
  [
    'Make the lighting warmer without changing the cathedral or the mech ' +
      'or the other objects '.repeat(20),
    false,
  ],
  ['Write a custom raymarched cloud-sea shader', true],
  ['Rebuild as an articulated gothic cathedral mech with volumetric shafts', true],
  ['Create a new orbital mech', true],
  ['Transform these rings into an articulated mech', true],
  ['Add three bronze rings', false],
  [
    'Fix GLSL typo in this shader: ' +
      String.fromCharCode(96).repeat(3) +
      'glsl\n' +
      '// large submitted source\n'.repeat(20) +
      String.fromCharCode(96).repeat(3),
    false,
  ],
];
const modes = [];
let previews = 0;
mock.module('../../src/firebase/frame.ts', () => ({
  createCloudFrame: () => ({
    async infer(mode) {
      modes.push(mode);
      return {
        backend: mode === 'only_in_cloud' ? 'firebase-cloud' : 'firebase-device',
        text: '{"summary":"fixture","params":{"fog":0.4}}',
        inputTokens: null,
        outputTokens: null,
      };
    },
    async close() {},
  }),
}));
globalThis.__FIREBASE_CONFIG__ = {
  apiKey: 'test',
  appId: 'test',
  projectId: 'test',
  appCheckSiteKey: 'test',
};
globalThis.LanguageModel = { availability: async () => 'available' };
const { createAIRouter } = await import('../../src/ai/index.ts');
const router = createAIRouter();
const state = { scene: 'torii', params: { ...DEFAULT_PARAMS }, shader: null };
for (const [prompt, heavy] of cases) {
  assert.equal(needsRefinement(prompt, 150), heavy, prompt);
  const before = previews;
  const result = await router.run(prompt, state, 'prefer_on_device', () => previews++);
  assert.equal(modes.at(-1), heavy ? 'only_in_cloud' : 'prefer_on_device', prompt);
  assert.equal(result.telemetry.backend, heavy ? 'firebase-cloud' : 'firebase-device', prompt);
  assert.equal(previews - before, heavy ? 1 : 0, prompt);
}
router.dispose();
delete globalThis.__FIREBASE_CONFIG__;
delete globalThis.LanguageModel;
const local = createAIRouter();
for (const [prompt, heavy] of cases.slice(0, 2)) {
  let previews = 0;
  const r = await local.run(prompt, state, 'prefer_on_device', () => previews++);
  assert.equal(r.telemetry.backend, 'local');
  assert.equal(previews, 0);
}
local.dispose();
console.log({
  adapterCases: cases.length,
  devicePreferred: modes.filter((x) => x === 'prefer_on_device').length,
  cloudOnly: modes.filter((x) => x === 'only_in_cloud').length,
  previews,
  coldLocal: 2,
});
