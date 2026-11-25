import assert from 'node:assert/strict';
import { mock } from 'bun:test';
import { resolve } from 'node:path';
const path = (part) => resolve(process.cwd(), 'src', part);
const { DEFAULT_PARAMS } = await import(path('contracts.ts'));
const { applyMaterialEdits } = await import(path('materials.ts'));
globalThis.__FIREBASE_CONFIG__ = {
  apiKey: 'fixture',
  appId: 'fixture',
  projectId: 'fixture',
  appCheckSiteKey: 'fixture',
};
let probes = 0,
  frames = 0;
globalThis.LanguageModel = {
  availability: async () => {
    probes++;
    return 'unavailable';
  },
};
const replies = [],
  calls = [];
mock.module(path('firebase/frame.ts'), () => ({
  createCloudFrame: () => {
    frames++;
    return {
      async infer(mode, prompt) {
        calls.push({ mode, prompt });
        return {
          text: JSON.stringify(replies.shift()),
          backend: 'firebase-cloud',
          inputTokens: 10,
          outputTokens: 3,
        };
      },
      async close() {},
    };
  },
}));
const { createAIRouter, readSavedScene, validatePatch } = await import(path('ai/index.ts'));
const a = 'lab.v1/specimen/1',
  b = 'lab.v1/specimen/2';
const shader =
  'vec3 shadeMaterial(vec3 c,vec3 n,vec3 w,float t){for(int i=0;i<8;i+=2){c+=.002;}return c;}';
const initial = {
  scene: 'lab',
  params: { ...DEFAULT_PARAMS },
  shader,
  materialOverrides: [
    { id: a, metalness: 0.8 },
    { id: b, roughness: 0.4 },
  ],
};
const original = structuredClone(initial);
assert.deepEqual(readSavedScene(JSON.parse(JSON.stringify(initial))), initial);
assert.equal(readSavedScene({ ...initial, scene: 'torii' }), null);
for (const bad of [
  [{ id: a }],
  [{ id: a, roughness: null }],
  [{ id: a, color: [1, 0, 0] }],
  [{ id: a, roughness: Infinity }],
  [
    { id: a, roughness: 0 },
    { id: a, metalness: 0.8 },
  ],
  [{ id: 'lab.v1/specimen/6', roughness: 0.4 }],
  new Array(2),
]) {
  assert.equal(readSavedScene({ ...initial, materialOverrides: bad }), null);
}
assert.deepEqual(
  validatePatch({ summary: 'Reset one', materials: [{ id: a, roughness: null }] }).materials,
  [{ id: a, roughness: null }]
);
for (const bad of [
  [],
  [{ id: a }],
  [{ id: a, roughness: 1.1 }],
  [{ id: a, other: 0 }],
  [
    { id: a, roughness: 0 },
    { id: a, metalness: 0.1 },
  ],
  [{ id: 'lab.v1/specimen/7', metalness: 0.2 }],
])
  assert.throws(() => validatePatch({ summary: 'bad', materials: bad }));
const r = createAIRouter(),
  after = { id: b, side: 'after' };
const local = (text, state = initial, selection = after) =>
  r.run(text, state, 'prefer_on_device', undefined, selection);
let p = await local('make this rougher');
assert.equal(p.telemetry.backend, 'local');
assert.equal(p.telemetry.costUSD, 0);
assert.deepEqual(p.patch.materials, [{ id: b, roughness: 0.6 }]);
assert.equal(p.patch.params, undefined);
p = await local('reduce selected metalness by20%');
assert.deepEqual(p.patch.materials, [{ id: b, metalness: 0.104 }]);
p = await local('set this to 0.3 roughness');
assert.deepEqual(p.patch.materials, [{ id: b, roughness: 0.3 }]);
assert.equal(p.patch.params, undefined);
for (const prompt of ['make this brighter', 'make this wetter']) {
  await assert.rejects(local(prompt, initial, { id: b, side: 'before' }));
}
p = await local('reset selected roughness and metalness');
assert.deepEqual(p.patch.materials, [{ id: b, roughness: null, metalness: null }]);
assert.deepEqual(applyMaterialEdits(initial, p.patch.materials), [{ id: a, metalness: 0.8 }]);
p = await local('make this rougher, keep metalness unchanged');
assert.deepEqual(p.patch.materials, [{ id: b, roughness: 0.6 }]);
for (const selection of [
  undefined,
  { id: null, side: 'after' },
  { id: b, side: 'before' },
  { id: 'wrong', side: 'after' },
])
  await assert.rejects(
    r.run('make this rougher', initial, 'prefer_on_device', undefined, selection)
  );
await assert.rejects(local('make this rougher', { ...initial, scene: 'torii' }));
await assert.rejects(local('make the selected specimen brighter'));
await assert.rejects(local('make this rougher but keep roughness unchanged'));
assert.deepEqual([probes, frames, calls.length], [0, 0, 0]);
assert.deepEqual(initial, original);
replies.push(
  { summary: 'Wrong target', materials: [{ id: a, roughness: 0.55 }] },
  { summary: 'Current only', materials: [{ id: b, roughness: 0.6 }] }
);
p = await r.run('make this rougher', initial, 'only_in_cloud', undefined, after);
assert.deepEqual(p.patch.materials, [{ id: b, roughness: 0.6 }]);
assert.equal(p.telemetry.backend, 'firebase-cloud');
assert.equal(p.telemetry.inputTokens, 20);
assert.equal(calls[0].mode, 'only_in_cloud');
assert.ok(calls[0].prompt.includes(b));
assert.ok(!calls[0].prompt.includes(shader));
assert.equal(calls.length, 2);
replies.push(
  { summary: 'Global', params: { roughness: 1 } },
  { summary: 'Excess factor', materials: [{ id: b, roughness: 0.5, metalness: 0.9 }] }
);
await assert.rejects(r.run('make this rougher', initial, 'only_in_cloud', undefined, after));
assert.equal(calls.length, 4);
replies.push(
  { summary: 'Unrequested material', materials: [{ id: a, roughness: 1 }] },
  { summary: 'Global', params: { roughness: 0.5 } }
);
p = await r.run('raise roughness', initial, 'only_in_cloud', undefined, after);
assert.deepEqual(p.patch.params, { roughness: 0.5 });
assert.equal(p.patch.materials, undefined);
const third = { id: 'lab.v1/specimen/3', side: 'after' };
let attempt = calls.length;
replies.push(
  { summary: 'Reversed direction', materials: [{ id: third.id, metalness: 1 }] },
  { summary: 'Reduced by 20%', materials: [{ id: third.id, metalness: 0.76 }] }
);
p = await r.run('reduce selected metalness by 20%', initial, 'only_in_cloud', undefined, third);
assert.deepEqual(p.patch.materials, [{ id: third.id, metalness: 0.76 }]);
assert.equal(calls.length, attempt + 2);
assert.equal(p.telemetry.inputTokens, 20);
assert.equal(p.telemetry.outputTokens, 6);
assert.deepEqual(JSON.parse(calls[attempt].prompt.split('\n').at(-1)).resolvedFactors, {
  metalness: 0.76,
});
attempt = calls.length;
const wrongValue = {
  summary: 'Wrong absolute value',
  materials: [{ id: third.id, roughness: 0.97 }],
};
replies.push(wrongValue, wrongValue);
await assert.rejects(
  r.run('set selected roughness to 0.30', initial, 'only_in_cloud', undefined, third)
);
assert.equal(
  calls.length,
  attempt + 2,
  'A second bad numeric result received an additional repair'
);
attempt = calls.length;
replies.push({
  summary: 'Decimal representation',
  materials: [{ id: third.id, roughness: 0.3000002 }],
});
p = await r.run('set selected roughness to 0.30', initial, 'only_in_cloud', undefined, third);
assert.ok(Math.abs(p.patch.materials[0].roughness - 0.3) <= 0.000001);
assert.equal(calls.length, attempt + 1);
r.dispose();
delete globalThis.__FIREBASE_CONFIG__;
delete globalThis.LanguageModel;
const cold = createAIRouter();
for (const [prompt, factor] of [
  ['make it rougher than the metallic spheres', { roughness: 0.43 }],
  ['reduce its metalness near the polished rings by 20%', { metalness: 0.76 }],
  ['make it smoother beside the mech and keep its metalness', { roughness: 0.03 }],
  ['make it rougher and preserve the reactor', { roughness: 0.43 }],
]) {
  p = await cold.run(prompt, initial, 'prefer_on_device', undefined, third);
  assert.deepEqual(p.patch.materials, [{ id: third.id, ...factor }], prompt);
  assert.equal(p.patch.params, undefined, prompt);
}
for (const selection of [
  { id: third.id, side: 'before' },
  { id: null, side: 'after' },
]) {
  await assert.rejects(
    cold.run('make it rougher', initial, 'prefer_on_device', undefined, selection)
  );
}
p = await cold.run('make it rougher', initial, 'prefer_on_device');
assert.deepEqual(p.patch.params, { roughness: 0.68 });
assert.equal(p.patch.materials, undefined);
for (const mixed of [
  'make it rougher and warm the reactor',
  'reduce its metalness by 20% and increase scene exposure',
]) {
  await assert.rejects(cold.run(mixed, initial, 'prefer_on_device', undefined, third));
  const global = await cold.run(mixed, initial, 'prefer_on_device');
  assert.ok(global.patch.params);
  assert.equal(global.patch.materials, undefined);
}
assert.deepEqual(initial, original);
p = await cold.run(
  'for the reactor, reduce its metalness by 20%',
  initial,
  'prefer_on_device',
  undefined,
  third
);
assert.deepEqual(p.patch.params, { metalness: 0.256 });
assert.equal(p.patch.materials, undefined);
p = await cold.run('make this mech warmer', initial, 'prefer_on_device', undefined, after);
assert.ok(p.patch.params.lightWarmth > initial.params.lightWarmth);
assert.equal(p.patch.materials, undefined);
p = await cold.run('reduce fog in this cathedral', initial, 'prefer_on_device', undefined, after);
assert.deepEqual(p.patch.params, { fog: 0.04 });
assert.equal(p.patch.materials, undefined);
cold.dispose();
console.log(
  'Validated selected material persistence, bounds, targeting, holds, reset, cold locality, cloud-only guard and one-repair scope.'
);
