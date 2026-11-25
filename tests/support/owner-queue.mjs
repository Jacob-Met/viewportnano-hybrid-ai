import { installFixtureLocks } from './fixture-locks.mjs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const root = resolve(import.meta.dir, '../..'),
  path = (s) => resolve(root, 'src', s);
const { ledger } = await import(path('ai/ledger.ts')),
  { DEFAULT_PARAMS } = await import(path('contracts.ts'));
const raw = new Map();
let writesBlocked = false;
const manager = installFixtureLocks();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    get length() {
      return raw.size;
    },
    key(i) {
      return [...raw.keys()][i] ?? null;
    },
    getItem(k) {
      return raw.get(k) ?? null;
    },
    setItem(k, v) {
      if (writesBlocked) throw new DOMException('quota', 'QuotaExceededError');
      raw.set(k, v);
    },
    removeItem(k) {
      raw.delete(k);
    },
  },
});
const state = { scene: 'lab', params: DEFAULT_PARAMS, shader: null };
const telemetry = {
  backend: 'local',
  label: 'Local Hybrid Demo',
  latencyMs: 1,
  inputTokens: null,
  outputTokens: null,
  costUSD: 0,
  offline: true,
  speculative: false,
};
const prefix = (p) => 'viewportnano.revisions.v3.' + encodeURIComponent(p) + '.',
  rows = (p) => [...raw].filter(([k]) => k.startsWith(prefix(p))).map(([, v]) => JSON.parse(v));
const first = ledger('p'),
  append = (l, p) => l.append(state, p, telemetry, true);
append(first, 'race');
const second = ledger('p'),
  race = await Promise.all([first.claimNext('alice'), second.claimNext('bob')]);
assert.equal(race.filter(Boolean).length, 1);
const [winner, loser] = race[0] ? ['alice', 'bob'] : ['bob', 'alice'];
const id = race.find(Boolean).id;
assert.equal(rows('p')[0].ownerUid, winner);
assert.equal(await second.synced(id, loser), false);
const afterReload = ledger('p');
assert.equal(await afterReload.claimNext(loser), undefined);
append(afterReload, 'other account');
const other = await afterReload.claimNext(loser);
assert.equal(other.prompt, 'other account');
assert.equal(await afterReload.synced(other.id, loser), true);
assert.equal((await afterReload.claimNext(winner)).id, id);
assert.equal(await afterReload.synced(id, winner), true);
const l = ledger('many');
for (let i = 0; i < 52; i++) append(l, 'many ' + i);
for (let i = 0; i < 9; i++) l.append(state, 'historical ' + i, telemetry, false);
const reread = ledger('many');
assert.equal(rows('many').filter((e) => e.pending).length, 52);
const sent = new Set();
while (reread.next()) {
  const entry = await reread.claimNext(winner);
  assert.ok(entry);
  sent.add(entry.id);
  assert.equal(await reread.synced(entry.id, winner), true);
}
assert.equal(sent.size, 52);
assert.equal(rows('many').length, 40);
assert.ok(rows('many').every((e) => !e.pending));
const v2 = 'viewportnano.revisions.v2';
const legacy = Array.from({ length: 55 }, (_, i) => ({
  id: 'legacy-id-' + String(i).padStart(3, '0'),
  time: i,
  state,
  prompt: 'p',
  telemetry,
  pending: true,
}));
raw.set(v2, JSON.stringify([...legacy, { ...legacy[0], id: 'bad-owner-id', ownerUid: null }]));
const migrated = ledger('migrated');
await migrated.ready;
assert.equal(rows('migrated').length, 55);
assert.equal(JSON.parse(raw.get(v2)).length, 1);
assert.equal((await migrated.claimNext(winner)).id, 'legacy-id-000');
// Untrusted malformed owner must neither become unbound nor be acknowledged.
const invalid = ledger('invalid');
append(invalid, 'bad');
const bad = invalid.next();
raw.set(prefix('invalid') + bad.id, JSON.stringify({ ...bad, ownerUid: null }));
assert.equal(await invalid.claimNext(winner), undefined);
assert.equal(await invalid.synced(bad.id, winner), false);
const quota = ledger('quota');
append(quota, 'first');
writesBlocked = true;
assert.equal(await quota.claimNext(winner), undefined);
assert.equal(rows('quota')[0].ownerUid, undefined);
append(quota, 'memory-only');
assert.equal(rows('quota').length, 1);
writesBlocked = false;
navigator.locks = undefined;
assert.equal(await quota.claimNext(winner), undefined);
assert.equal(rows('quota')[0].ownerUid, undefined);
navigator.locks = manager;
const durable = await quota.claimNext(winner);
writesBlocked = true;
assert.equal(await quota.synced(durable.id, winner), false);
assert.ok(rows('quota').find((e) => e.id === durable.id).pending);
writesBlocked = false;
assert.equal(await quota.synced(durable.id, winner), true);
const remaining = await quota.claimNext(winner);
assert.notEqual(remaining.id, durable.id);
assert.ok(rows('quota').some((e) => e.id === remaining.id && e.ownerUid === winner));
for (const l of [first, second, afterReload, reread, migrated, invalid, quota]) l.dispose();
console.log(
  'Ledger: racing A/B claims, fresh owner checks, ack/reload, 52 pending / 40 acknowledged, all 55 legacy, malformed owner, missing lock and quota retry.'
);
