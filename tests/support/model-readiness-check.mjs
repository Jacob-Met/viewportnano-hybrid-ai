import assert from 'node:assert/strict';
import { browserReady } from '../../src/ai/model.ts';
const first = Promise.withResolvers();
let checks = 0;
globalThis.LanguageModel = {
  availability: () => {
    checks++;
    return first.promise;
  },
};
const observer = new AbortController();
const cancelled = assert.rejects(browserReady(observer.signal));
const other = browserReady();
observer.abort();
await cancelled;
first.resolve('unavailable');
assert.equal(await other, false);
assert.equal(await browserReady(), false);
assert.equal(checks, 1);
globalThis.LanguageModel = {
  availability: async () => {
    checks++;
    return 'available';
  },
};
assert.equal(await browserReady(), true);
assert.equal(checks, 2);
console.log({
  concurrentUnavailableProbes: 1,
  reusedNegative: true,
  replacementRecognized: true,
  independentCancellation: true,
});
