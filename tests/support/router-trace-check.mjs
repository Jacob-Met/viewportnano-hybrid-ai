import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const base = process.cwd();
const { createAIRouter } = await import(resolve(base, 'src/ai/index.ts'));
const { DEFAULT_PARAMS } = await import(resolve(base, 'src/contracts.ts'));
const state = { scene: 'lab', params: DEFAULT_PARAMS, shader: null },
  id = 'lab.v1/specimen/3';
const traces = [],
  router = createAIRouter({
    onTrace(record) {
      traces.push(record);
      throw Error('observer failure');
    },
  });
const edit = (text = 'make the light warmer') => router.run(text, state, 'only_on_device');
let result = await edit();
const names = (t) => t.phases.map((p) => p.name);
assert.deepEqual(names(traces[0]), ['selection', 'local-compile']);
assert.equal(traces[0].readiness, 'absent');
assert.equal(traces[0].elapsedMs, result.telemetry.latencyMs);
assert.equal(traces[0].backend, 'local');
result = await router.run('make this rougher', state, 'prefer_on_device', undefined, {
  id,
  side: 'after',
});
assert.equal(traces.at(-1).readiness, 'skipped');
assert.deepEqual(names(traces.at(-1)), ['selection', 'selected-patch']);
await assert.rejects(edit(''));
assert.equal(traces.at(-1).outcome, 'failed');
assert.equal(traces.at(-1).backend, null);
let resolveProbe;
globalThis.LanguageModel = { availability: () => new Promise((r) => (resolveProbe = r)) };
const probing = edit();
const otherTraces = [];
const other = createAIRouter({
  onTrace(t) {
    otherTraces.push(t);
    return Promise.reject(Error('async observer'));
  },
});
const joined = other.run('lower fog', state, 'prefer_on_device');
resolveProbe('unavailable');
await Promise.all([probing, joined]);
assert.equal(traces.at(-1).readiness, 'started');
assert.equal(otherTraces[0].readiness, 'joined');
assert.ok(names(otherTraces[0]).includes('classification'));
await edit();
assert.equal(traces.at(-1).readiness, 'cached-unavailable');
let replies = ['bad', '{"summary":"Warm","params":{"lightWarmth":0.8}}'];
globalThis.LanguageModel = {
  availability: async () => 'available',
  create: async () => ({ prompt: async () => replies.shift(), destroy() {} }),
};
result = await edit();
let t = traces.at(-1);
assert.equal(t.backend, 'browser');
assert.equal(t.elapsedMs, result.telemetry.latencyMs);
assert.equal(t.resident, true);
assert.deepEqual(names(t), [
  'selection',
  'readiness',
  'adapter-request',
  'response-validation',
  'repair-request',
  'repair-validation',
  'holds',
]);
assert.equal(t.phases.find((p) => p.name === 'response-validation').outcome, 'failed');
replies = ['bad', 'bad'];
result = await edit();
t = traces.at(-1);
assert.equal(t.backend, 'local');
assert.ok(names(t).includes('fallback-compile'));
assert.equal(t.phases.find((p) => p.name === 'repair-validation').outcome, 'failed');
globalThis.LanguageModel = { availability: () => new Promise((r) => (resolveProbe = r)) };
const pending = edit();
router.cancel();
await assert.rejects(pending);
assert.equal(traces.at(-1).outcome, 'cancelled');
assert.equal(traces.at(-1).phases.at(-1).outcome, 'cancelled');
resolveProbe('unavailable');
const failAndCancel = router.run('warmer light', state, 'only_in_cloud');
router.cancel();
await assert.rejects(failAndCancel);
assert.equal(traces.at(-1).outcome, 'failed');
assert.deepEqual(
  traces.map((t) => t.runId),
  [1, 2, 3, 4, 5, 6, 7, 8, 9]
);
for (const t of [...traces, ...otherTraces]) {
  assert.ok(t.phases.length <= 16);
  let prev = 0;
  for (const p of t.phases) {
    assert.ok(p.startMs >= prev && p.endMs >= p.startMs && p.endMs <= t.elapsedMs);
    prev = p.endMs;
  }
}
delete globalThis.LanguageModel;
other.dispose();
router.dispose();
await new Promise((r) => setTimeout(r, 0));
console.log(
  'Trace fixture passed: absent/skipped/started/joined/cached, deterministic, first/repair/fallback, cancellation, rejected preflight, sync/async observer failure, exact totals and ordered bounded phases.'
);
