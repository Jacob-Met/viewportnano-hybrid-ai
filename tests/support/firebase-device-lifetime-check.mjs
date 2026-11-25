import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const build = await Bun.build({
  entrypoints: ['src/ai/index.ts'],
  target: 'browser',
  format: 'esm',
  minify: true,
});
assert.ok(build.success);
const file = join(tmpdir(), 'viewportnano-sdk-session-' + crypto.randomUUID() + '.mjs');
await Bun.write(file, build.outputs[0]);
const descriptor = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout');
const originalTimeout = AbortSignal.timeout.bind(AbortSignal);
let deadline;
Object.defineProperty(AbortSignal, 'timeout', {
  configurable: true,
  value(ms) {
    if (ms !== 30000) return originalTimeout(ms);
    deadline = new AbortController();
    return deadline.signal;
  },
});
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.__FIREBASE_CONFIG__ = {
  apiKey: 'fixture',
  projectId: 'fixture',
  appId: '1:123:web:abc',
  appCheckSiteKey: 'fixture',
};
const state = {
  scene: 'lab',
  params: {
    exposure: 1,
    roughness: 0.5,
    metalness: 0.2,
    wetness: 0.5,
    lightWarmth: 0.4,
    fog: 0.3,
    bloom: 0.2,
  },
  shader: null,
};
const valid = '{"summary":"Fixture edit","params":{"lightWarmth":0.6}}';
let created = 0,
  destroyed = 0,
  live = 0,
  peak = 0,
  badOnce = false,
  hold = false,
  entered,
  stream,
  fetches = 0;
const lifetimeSignals = new Set();
globalThis.fetch = async () => {
  fetches++;
  throw new Error('Offline inference attempted network');
};
globalThis.LanguageModel = {
  availability: async () => 'available',
  create: async (options) => {
    created++;
    live++;
    peak = Math.max(peak, live);
    lifetimeSignals.add(options.signal);
    let released = false;
    return {
      // Model a native engine that does not destroy an established session
      // just because createOptions.signal fires. Count only explicit destroy.
      destroy() {
        if (released) return;
        released = true;
        live--;
        destroyed++;
      },
      promptStreaming() {
        return new ReadableStream({
          start(c) {
            if (hold) {
              stream = c;
              entered.resolve();
              return;
            }
            c.enqueue(badOnce ? 'bad JSON' : valid);
            badOnce = false;
            c.close();
          },
        });
      },
    };
  },
};
try {
  const { createAIRouter } = await import(file);
  const router = createAIRouter();
  router.setOffline(true);
  const request = () => router.run('make the light warmer', state, 'only_on_device');
  for (let i = 0; i < 8; i++) assert.equal((await request()).telemetry.backend, 'firebase-device');
  assert.deepEqual([created, destroyed, live, peak], [8, 7, 1, 2]);
  badOnce = true;
  assert.equal((await request()).telemetry.backend, 'firebase-device');
  assert.deepEqual([created, destroyed, live], [10, 9, 1]);
  for (const cause of ['cancel', 'timeout']) {
    hold = true;
    entered = Promise.withResolvers();
    const result = request();
    await entered.promise;
    if (cause === 'cancel') {
      const rejection = assert.rejects(result);
      router.cancel();
      await rejection;
    } else {
      deadline.abort(new DOMException('Fixture deadline', 'TimeoutError'));
      assert.equal((await result).telemetry.backend, 'local');
    }
    const before = created;
    for (let i = 0; i < 4; i++) assert.equal((await request()).telemetry.backend, 'local');
    assert.equal(created, before, 'An unfinished native call must not start additional sessions');
    hold = false;
    stream.enqueue(valid);
    stream.close();
    await Bun.sleep(10);
    assert.equal(
      (await request()).telemetry.backend,
      'firebase-device',
      'Device should resume once the actual operation settles'
    );
    assert.equal(live, 1);
  }
  router.dispose();
  assert.equal(lifetimeSignals.size, 1);
  assert.equal([...lifetimeSignals][0].aborted, true);
  assert.equal(fetches, 0);
  console.log({
    created,
    explicitlyDestroyed: destroyed,
    peakDuringSdkHandoff: peak,
    warmAfterEachCall: live,
    ownerSignalClosed: true,
    fetches,
    successRepairCancelTimeout: true,
  });
} finally {
  Object.defineProperty(AbortSignal, 'timeout', descriptor);
  await unlink(file);
}
