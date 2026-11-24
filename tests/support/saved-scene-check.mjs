import assert from 'node:assert/strict';
import { DEFAULT_PARAMS } from '../../src/contracts.ts';
import { readSavedScene, validatePatch, SAVED_SHADER_MAX_BYTES } from '../../src/ai/index.ts';
import { ledger } from '../../src/ai/ledger.ts';
const manual =
  'vec3 shadeMaterial(vec3 color, vec3 normal, vec3 world, float time) {\n  for (int i = 0; i < 8; i += 2) { color += vec3(0.002 * float(i)); }\n  return color;\n}';
const part = {
  shape: 'sphere',
  position: [0, 1, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  color: [0.3, 0.4, 0.5],
};
const original = {
  scene: 'lab',
  params: { ...DEFAULT_PARAMS },
  shader: manual,
  structures: [part],
};
const saved = readSavedScene(original);
assert.deepEqual(saved, original);
assert.notEqual(saved.structures[0], original.structures[0]);
assert.throws(() => validatePatch({ summary: 'untrusted model', shader: manual }));
for (const bad of [
  false,
  null,
  {},
  { ...original, params: { wetness: 1 } },
  { ...original, scene: false },
  { ...original, params: null },
  { ...original, shader: false },
  { ...original, shader: 'shadeMaterial\0' },
  { ...original, shader: manual + 'x'.repeat(SAVED_SHADER_MAX_BYTES) },
  { ...original, shader: manual + '★'.repeat(SAVED_SHADER_MAX_BYTES / 2) },
  { ...original, structures: false },
  { ...original, structures: null },
  { ...original, structures: new Array(3) },
  { ...original, structures: [{ ...part, position: [0, Infinity, 0] }] },
]) {
  assert.equal(readSavedScene(bad), null);
}
const data = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  },
});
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
const first = ledger('fixture');
first.append(original, 'warmer', telemetry, true);
first.dispose();
const second = ledger('fixture');
assert.deepEqual(second.next().state, original);
second.dispose();
console.log(
  'Manual loop shader roundtrip, strict model grammar and malformed state/geometry checks passed.'
);
