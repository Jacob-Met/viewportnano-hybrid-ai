import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const project = process.cwd();
const { DEFAULT_PARAMS } = await import(resolve(project, 'src/contracts.ts'));
const { createAIRouter } = await import(resolve(project, 'src/ai/index.ts'));
const state = { scene: 'lab', params: { ...DEFAULT_PARAMS }, shader: null },
  original = structuredClone(state);
const id = 'lab.v1/specimen/3',
  pick = { id, side: 'after' },
  traces = [];
let probes = 0;
globalThis.LanguageModel = {
  async availability() {
    probes++;
    return 'unavailable';
  },
};
const router = createAIRouter({
  onTrace: (t) => {
    traces.push(t);
  },
});
const unsupportedComparisons = [
  'rougher than the gold specimen',
  'more metallic compared with specimen 4',
  'rougher than the gold specimen and keep selected metalness unchanged',
  'make it rougher than the metallic spheres',
  'make it rougher compared with the other spheres',
  'lower its metalness compared to the other samples',
  'make the selected specimen smoother than before',
  'set its roughness lower than 0.6',
  'make it rougher, compared with the other spheres',
];
for (const command of unsupportedComparisons) {
  for (const mode of ['prefer_on_device', 'only_on_device', 'only_in_cloud']) {
    await assert.rejects(
      router.run(command, state, mode, () => assert.fail('unexpected preview'), pick),
      /Choose a roughness or metalness value/
    );
    const trace = traces.at(-1);
    assert.equal(trace.outcome, 'failed');
    assert.equal(trace.readiness, 'skipped');
    assert.deepEqual(
      trace.phases.map((p) => p.name),
      ['selection']
    );
  }
}
for (const [cmd, fields] of [
  ['make it slightly rougher', { roughness: 0.33 }],
  ['reduce its metalness by 20%', { metalness: 0.76 }],
  ['reduce its metalness near the polished rings by 20%', { metalness: 0.76 }],
  [
    'make it rougher and keep its metalness unchanged compared with the other spheres',
    { roughness: 0.43 },
  ],
]) {
  const result = await router.run(cmd, state, 'prefer_on_device', undefined, pick);
  assert.deepEqual(result.patch.materials, [{ id, ...fields }]);
}
assert.equal(probes, 0);
delete globalThis.LanguageModel;
const global = await router.run(
  'for the reactor, reduce its metalness compared with the other spheres',
  state,
  'only_on_device',
  undefined,
  pick
);
assert.ok(global.patch.params);
assert.equal(global.patch.materials, undefined);
const held = await router.run(
  'set exposure to 1.3 and keep roughness unchanged compared with specimen 4',
  state,
  'only_on_device',
  undefined,
  pick
);
assert.deepEqual(held.patch.params, { exposure: 1.3 });
assert.equal(held.patch.materials, undefined);
assert.deepEqual(state, original);
router.dispose();
console.log(
  unsupportedComparisons.length + ' unresolved comparison commands rejected in all three routes before readiness; ordinary/spatial/held edits passed, named reactor stayed global, and state was preserved.'
);
