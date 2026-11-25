// This isolated process provides the DOM and scheduler used by the timing observer.
import assert from 'node:assert/strict';
import { observeRevision } from './verify-local-timing.mjs';

let submit,
  observer,
  frame,
  revision = 0,
  runId = 1;
globalThis.window = {
  __VIEWPORTNANO__: {
    currentRevision: () => revision,
    getAI: () => ({ latencyMs: runId, backend: 'local', offline: true }),
    getAITrace: () => ({ runId }),
  },
};
const form = {
  addEventListener(_type, fn) {
    submit = fn;
  },
  removeEventListener(_type, fn) {
    if (submit === fn) submit = undefined;
  },
};
globalThis.document = { querySelector: (selector) => (selector === '.command form' ? form : {}) };
globalThis.MutationObserver = class {
  constructor(callback) {
    this.callback = callback;
  }
  observe() {
    observer = this.callback;
  }
  disconnect() {
    observer = undefined;
  }
};
globalThis.requestAnimationFrame = (callback) => {
  frame = callback;
  return 27;
};
globalThis.cancelAnimationFrame = (id) => {
  assert.equal(id, 27);
  frame = undefined;
};
const clean = () => assert.deepEqual([submit, observer, frame], [undefined, undefined, undefined]);
const missing = observeRevision(5);
assert.match((await missing.result).error, /form submission/);
clean();
const missingFrame = observeRevision(5);
submit();
revision++;
observer();
assert.match((await missingFrame.result).error, /following RAF/);
clean();
const observed = observeRevision(1000);
submit();
revision++;
observer();
runId = 2;
frame();
const sample = await observed.result;
assert.deepEqual([sample.routerLatencyMs, sample.trace.runId], [1, 1]);
assert.ok(sample.submitToNextRafMs >= sample.submitToRevisionObservedMs);
clean();
const cancelled = observeRevision(1000);
submit();
cancelled.cancel();
assert.match((await cancelled.result).error, /cancelled/);
clean();
