import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const base = process.cwd();
const { createAIRouter } = await import(resolve(base, 'src/ai/index.ts'));
const { DEFAULT_PARAMS } = await import(resolve(base, 'src/contracts.ts'));
const state = { scene: 'lab', params: DEFAULT_PARAMS, shader: null },
  traceA = [],
  traceB = [];
const a = createAIRouter({
    onTrace: (t) => {
      traceA.push(t);
    },
  }),
  b = createAIRouter({
    onTrace: (t) => {
      traceB.push(t);
    },
  });
const run = (r) => r.run('make the light warmer', state, 'only_on_device');
function check(t, readiness, resident, phase = 'completed', outcome = 'completed') {
  assert.equal(t.readiness, readiness);
  assert.equal(t.resident, resident);
  assert.equal(t.outcome, outcome);
  assert.equal(t.backend, outcome === 'completed' ? 'local' : null);
  assert.equal(
    t.phases.find((p) => p.name === 'readiness')?.outcome,
    phase === 'absent' ? undefined : phase
  );
  assert.ok(Object.isFrozen(t) && Object.isFrozen(t.phases) && t.phases.every(Object.isFrozen));
  assert.throws(() => {
    t.runId = Infinity;
  }, TypeError);
}
let calls = 0;
globalThis.LanguageModel = {
  availability() {
    calls++;
    throw Error('unknown');
  },
};
await run(a);
await run(a);
assert.equal(calls, 2);
check(traceA.at(-1), 'started', null, 'failed');
for (const settle of ['reject', 'timeout']) {
  const gate = Promise.withResolvers();
  calls = 0;
  globalThis.LanguageModel = {
    availability() {
      calls++;
      return gate.promise;
    },
  };
  const runs = [run(a), run(b)];
  assert.equal(calls, 1);
  const wake = setTimeout(() => {}, 3000);
  if (settle === 'reject') gate.reject(Error('offline capability service'));
  try {
    const values = await Promise.all(runs);
    assert.ok(values.every((r) => r.telemetry.backend === 'local'));
  } finally {
    clearTimeout(wake);
  }
  check(traceA.at(-1), 'started', null, 'failed');
  check(traceB.at(-1), 'joined', null, 'failed');
  gate.resolve('available');
}
const gate = Promise.withResolvers();
globalThis.LanguageModel = { availability: () => gate.promise };
const aborted = run(a),
  surviving = run(b);
a.cancel();
await assert.rejects(aborted);
check(traceA.at(-1), 'started', null, 'cancelled', 'cancelled');
gate.resolve('unavailable');
await surviving;
check(traceB.at(-1), 'joined', false);
await run(b);
check(traceB.at(-1), 'cached-unavailable', false);
for (const status of ['downloadable', 'downloading', 'unexpected']) {
  globalThis.LanguageModel = { availability: async () => status };
  await run(a);
  check(
    traceA.at(-1),
    'started',
    status === 'unexpected' ? null : false,
    status === 'unexpected' ? 'failed' : 'completed'
  );
}
delete globalThis.LanguageModel;
await run(a);
check(traceA.at(-1), 'absent', null, 'absent');
a.dispose();
b.dispose();
console.log(
  'Passed readiness attribution for throw, shared rejection, real timeout, shared cancellation, cached/absent, transfer states and immutable snapshots.'
);
