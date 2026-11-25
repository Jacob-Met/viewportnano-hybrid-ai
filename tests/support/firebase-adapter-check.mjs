import { installFixtureLocks } from './fixture-locks.mjs';
import assert from 'node:assert/strict';
import { mock } from 'bun:test';
import { resolve } from 'node:path';
import { initializeApp, deleteApp } from 'firebase/app';
import { infer } from '../../src/firebase/inference.ts';
import { guardFrameTransport } from '../../src/firebase/transport.ts';
import { createCloudFrame } from '../../src/firebase/frame.ts';
import { FRAME_READY, FRAME_CONNECT, FRAME_STOP } from '../../src/firebase/channel.ts';
import { ledger } from '../../src/ai/ledger.ts';
import { DEFAULT_PARAMS } from '../../src/contracts.ts';

const config = { apiKey: 'fixture', projectId: 'adapter-fixture', appId: '1:123456:web:abc' };
const app = initializeApp(config, 'fixture');
const originalFetch = globalThis.fetch;
let slow = false,
  releaseEntered;
const entered = new Promise((resolve) => {
  releaseEntered = resolve;
});
let cloudCalls = 0,
  cloudAborts = 0;
const payload = {
  candidates: [{ content: { role: 'model', parts: [{ text: 'Fixture' }] } }],
  usageMetadata: { promptTokenCount: 21, candidatesTokenCount: 13, totalTokenCount: 34 },
};
try {
  globalThis.fetch = async (_url, options) => {
    cloudCalls++;
    return new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify(payload) + '\n\n'));
          if (slow) {
            releaseEntered();
            options.signal.addEventListener(
              'abort',
              () => {
                cloudAborts++;
                controller.error(options.signal.reason);
              },
              { once: true }
            );
          } else controller.close();
        },
      }),
      { status: 200, headers: { 'content-type': 'text/event-stream' } }
    );
  };
  const output = await infer(config, app, 'only_in_cloud', 'fixture', new AbortController().signal);
  assert.deepEqual(output, {
    backend: 'firebase-cloud',
    text: 'Fixture',
    inputTokens: 21,
    outputTokens: 13,
  });
  slow = true;
  const controller = new AbortController();
  const cancelled = assert.rejects(
    infer(config, app, 'only_in_cloud', 'fixture', controller.signal)
  );
  await entered;
  controller.abort();
  await cancelled;
  assert.deepEqual([cloudCalls, cloudAborts], [2, 1]);
} finally {
  globalThis.fetch = originalFetch;
  await deleteApp(app);
}

let fetches = 0,
  sends = 0,
  abortedXHR = 0;
const scope = {
  fetch: (_, options) => {
    fetches++;
    return new Promise((_, reject) =>
      options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true })
    );
  },
  XMLHttpRequest: class extends EventTarget {
    send() {
      sends++;
    }
    abort() {
      abortedXHR++;
      this.dispatchEvent(new Event('loadend'));
    }
  },
};
const stop = guardFrameTransport(scope);
const pendingFetch = assert.rejects(scope.fetch('/fixture'));
const xhr = new scope.XMLHttpRequest();
xhr.send();
stop();
await pendingFetch;
await assert.rejects(scope.fetch('/blocked'));
assert.throws(() => new scope.XMLHttpRequest().send());
assert.deepEqual([fetches, sends, abortedXHR], [1, 1, 1]);

// The fixture replaces only DOM delivery. It uses the application's actual
// MessageChannel, handshake, command dispatch, cancellation and cleanup code.
const origin = 'https://fixture.invalid';
const host = new EventTarget();
let frame,
  remote,
  opened = 0,
  stopped = 0,
  removed = 0,
  commands = 0;
Object.assign(globalThis, {
  window: host,
  location: { origin },
  document: {
    createElement() {
      const child = new EventTarget();
      child.postMessage = (message, target, ports) => {
        assert.equal(message.type, FRAME_CONNECT);
        assert.equal(target, origin);
        opened++;
        remote = ports[0];
        remote.onmessage = (e) => {
          commands++;
          if (e.data.prompt === 'respond')
            remote.postMessage({
              type: 'result',
              id: e.data.id,
              output: {
                backend: 'firebase-cloud',
                text: 'ok',
                inputTokens: null,
                outputTokens: null,
              },
            });
        };
        remote.postMessage({ type: 'ready' });
      };
      child.addEventListener(FRAME_STOP, () => {
        stopped++;
        remote.close();
      });
      return (frame = {
        contentWindow: child,
        remove() {
          removed++;
        },
      });
    },
    body: { append() {} },
  },
});
const session = createCloudFrame(
  config,
  () => {},
  () => {}
);
const controller = new AbortController();
const startupCancellation = assert.rejects(
  session.infer('only_in_cloud', 'cancel', controller.signal)
);
controller.abort();
await startupCancellation;
function ready(source, from) {
  const e = new Event('message');
  Object.assign(e, { origin: from, source, data: FRAME_READY });
  host.dispatchEvent(e);
}
ready(frame.contentWindow, 'https://unrelated.invalid');
ready({}, origin);
assert.equal(opened, 0);
ready(frame.contentWindow, origin);
const ok = await session.infer('only_in_cloud', 'respond', new AbortController().signal);
assert.equal(ok.text, 'ok');
const held = assert.rejects(session.infer('only_in_cloud', 'hold', new AbortController().signal));
await Bun.sleep(3);
await session.close();
await held;
assert.deepEqual([opened, stopped, removed, commands], [1, 1, 1, 2]);

const map = new Map();
installFixtureLocks();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  },
});
const state = { scene: 'torii', params: { ...DEFAULT_PARAMS }, shader: null };
const telemetry = {
  backend: 'local',
  label: 'Local Hybrid Demo',
  latencyMs: 3,
  inputTokens: null,
  outputTokens: null,
  costUSD: 0,
  offline: true,
  speculative: false,
};
const old = { id: 'former-queue-id', time: 1, prompt: 'warmer', state, telemetry, pending: true };
map.set(
  'viewportnano.revisions.v2',
  JSON.stringify([old, { ...old, id: 'bad-tokens', telemetry: { ...telemetry, inputTokens: -1 } }])
);
const a = ledger('project-a');
await a.ready;
assert.equal(a.next()?.id, old.id);
assert.equal((await a.claimNext('fixture-owner')).id,old.id);
assert.equal(await a.synced(old.id,'fixture-owner'),true);
assert.equal(a.next(), undefined);
const a2 = ledger('project-a');
a.append(state, 'one', telemetry, true);
a2.append(state, 'two', telemetry, true);
const b = ledger('project-b');
assert.equal(b.next(), undefined);
const reread = ledger('project-a');
const ids = [];
for (let e = await reread.claimNext('fixture-owner'); e; e = await reread.claimNext('fixture-owner')) {
  ids.push(e.id);
  assert.equal(await reread.synced(e.id,'fixture-owner'),true);
}
assert.equal(ids.length, 2);
for (const l of [a, a2, b, reread]) l.dispose();

// The explicit frame shutdown can precede the browser's pagehide event.
let closeCalls = 0;
mock.module(resolve(import.meta.dir, '../../src/firebase/services.ts'), () => ({
  openCloud: () => ({
    close: async () => {
      closeCalls++;
    },
  }),
}));
const frameWindow = new EventTarget();
frameWindow.parent = { postMessage: (message) => assert.equal(message, FRAME_READY) };
Object.assign(globalThis, {
  window: frameWindow,
  document: { baseURI: origin + '/firebase-runtime.html' },
  XMLHttpRequest: class extends EventTarget {
    send() {}
  },
});
await import('../../src/firebase/runtime.ts');
const channel = new MessageChannel();
const connected = new Promise((done) => {
  channel.port1.onmessage = ({ data }) => done(data);
});
frameWindow.dispatchEvent(
  Object.assign(new Event('message'), {
    origin,
    source: frameWindow.parent,
    ports: [channel.port2],
    data: { type: FRAME_CONNECT, config },
  })
);
assert.deepEqual(await connected, { type: 'ready' });
frameWindow.dispatchEvent(new Event(FRAME_STOP));
frameWindow.dispatchEvent(new Event('pagehide'));
assert.equal(closeCalls, 1, 'Frame stop and pagehide closed the same service lifetime twice');
channel.port1.close();
console.log(
  'Firebase SDK fixture, frame transport/handshake and local revision persistence passed.'
);
