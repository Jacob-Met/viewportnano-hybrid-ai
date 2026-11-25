import { mock } from 'bun:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const root = resolve(import.meta.dir, '../..');
let starts = 0,
  authListener,
  detached = 0,
  deletes = 0,
  signals = 0,
  start = Promise.withResolvers(),
  release = Promise.withResolvers();
const writes = [];
const auth = { currentUser: null, async authStateReady() {} };
mock.module('firebase/app', () => ({
  initializeApp: () => ({}),
  deleteApp: async () => {
    deletes++;
  },
}));
mock.module('firebase/app-check', () => ({
  initializeAppCheck() {},
  ReCaptchaEnterpriseProvider: class {},
}));
mock.module('firebase/remote-config', () => ({ isSupported: async () => false }));
mock.module('firebase/auth', () => ({
  getAuth: () => auth,
  onAuthStateChanged: (_, fn) => {
    authListener = fn;
    return () => {
      detached++;
    };
  },
  signInAnonymously: async () => {
    starts++;
    start.resolve();
    await release.promise;
    auth.currentUser = { uid: 'alice' };
    authListener(auth.currentUser);
    return { user: auth.currentUser };
  },
}));
mock.module('firebase/firestore', () => ({
  initializeFirestore: () => ({}),
  memoryLocalCache: () => ({}),
  disableNetwork: async () => {},
  doc: (_, users, uid, collection, id) => ({ uid, id }),
  setDoc: async (ref) => {
    assert.equal(auth.currentUser.uid, ref.uid);
    writes.push([ref.uid, ref.id]);
  },
}));
const { openCloud } = await import(resolve(root, 'src/firebase/services.ts'));
const frame = openCloud(
  {},
  () => {},
  () => signals++
);
const first = frame.currentUid(),
  concurrent = frame.currentUid();
await start.promise;
assert.equal(starts, 1);
release.resolve();
assert.deepEqual(await Promise.all([first, concurrent]), ['alice', 'alice']);
assert.equal(signals, 1);
await frame.sync({ id: 'first', ownerUid: 'alice' });
auth.currentUser = { uid: 'bob' };
authListener(auth.currentUser);
assert.equal(signals, 2);
assert.equal(await frame.currentUid(), 'bob');
assert.equal(starts, 1);
await assert.rejects(frame.sync({ id: 'first', ownerUid: 'alice' }), /owner changed/);
await frame.sync({ id: 'second', ownerUid: 'bob' });
assert.deepEqual(writes, [
  ['alice', 'first'],
  ['bob', 'second'],
]);
await frame.close();
assert.equal(detached, 1);
assert.equal(deletes, 1);
await assert.rejects(frame.currentUid());
await assert.rejects(frame.sync({ ownerUid: 'bob', id: 'third' }));
authListener({ uid: 'other' });
assert.equal(signals, 2);
console.log(
  'Services: shared concurrent anonymous sign-in, live current UID, mismatch refusal, authenticated paths, detached listener/closed checks.'
);
