import { mock } from 'bun:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const base = resolve(import.meta.dir, '../..'),
  path = (f) => resolve(base, 'src', f);
const origin = 'https://fixture.invalid',
  scope = new EventTarget(),
  writes = [];
let uid = 'A',
  notifyAuth,
  closed = 0,
  authEvents = 0,
  removed = 0;
mock.module(path('firebase/services.ts'), () => ({
  openCloud(_cfg, _rc, onAuth) {
    notifyAuth = onAuth;
    return {
      app: {},
      async currentUid() {
        return uid;
      },
      async sync(entry) {
        if (uid !== entry.ownerUid) throw Error('wrong owner');
        writes.push([uid, entry.id]);
      },
      async close() {
        closed++;
      },
    };
  },
}));
const message = (source, data, ports = []) => {
  const e = new Event('message');
  Object.assign(e, { source, origin, data, ports });
  queueMicrotask(() => scope.dispatchEvent(e));
};
const parent = { postMessage: (data) => message(scope, data) };
Object.assign(scope, {
  parent,
  postMessage: (data, _origin, ports) => message(parent, data, ports),
});
const frame = {
  contentWindow: scope,
  remove() {
    removed++;
  },
};
Object.assign(globalThis, {
  window: scope,
  location: { origin },
  document: {
    baseURI: origin + '/',
    body: { append() {} },
    createElement() {
      return frame;
    },
  },
  XMLHttpRequest: class {
    send() {}
  },
});
const { createCloudFrame } = await import(path('firebase/frame.ts'));
const cloud = createCloudFrame(
  {},
  () => {},
  () => {},
  () => {
    authEvents++;
  }
);
await import(path('firebase/runtime.ts'));
assert.equal(await cloud.currentUid(), 'A');
await cloud.sync({ id: 'first', ownerUid: 'A' });
uid = 'B';
notifyAuth();
assert.equal(await cloud.currentUid(), 'B');
assert.equal(authEvents, 1);
await assert.rejects(cloud.sync({ id: 'first', ownerUid: 'A' }), /wrong owner/);
await cloud.sync({ id: 'second', ownerUid: 'B' });
assert.deepEqual(writes, [
  ['A', 'first'],
  ['B', 'second'],
]);
await cloud.close();
assert.equal(removed, 1);
assert.equal(closed, 1);
await assert.rejects(cloud.currentUid());
console.log(
  'Real frame↔runtime MessageChannel transports current UID, auth change, bound writes, mismatch errors and synchronous shutdown.'
);
