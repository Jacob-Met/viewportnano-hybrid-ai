import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
const dist = resolve(process.env.VIEWPORT_DIST ?? resolve(import.meta.dir, '../../dist'));
const meta = await Bun.file(resolve(dist, 'build-meta.json')).json();
const script = await Bun.file(resolve(dist, 'sw.js')).text();
const origin = 'https://studio.local',
  current = 'viewportnano-' + meta.version;
const old = 'viewportnano-111111111111',
  other = 'independent-studio';
const required = JSON.parse(script.match(/const REQUIRED=(\[[^;]*\]);/)[1]);
const listed = [...JSON.parse(script.match(/const ASSETS=new Set\((\[[^;]*\])\)/)[1])];
const optional = '/firebase-runtime.html';
const proof = {
  build: meta.version,
  required,
  optional,
  workerSHA256: createHash('sha256').update(script).digest('hex'),
  checks: [],
  findings: [],
};
const check = (s) => proof.checks.push(s);
const req = (path, mode = 'cors', method = 'GET') => ({
  url: new URL(path, origin).href,
  method,
  mode,
});
const key = (q) => new URL(typeof q === 'string' ? q : q.url, origin).href;
function harness() {
  const stores = new Map([
    [
      other,
      new Map([
        [key('/index.html'), 'other-shell'],
        [key('/main.js'), 'other-js'],
      ]),
    ],
    [old, new Map([[key('/index.html'), 'old-shell']])],
  ]);
  const state = {
    online: true,
    failOpen: false,
    failRead: false,
    failWrite: false,
    unavailable: new Set(),
    installs: [],
    net: [],
    puts: [],
    skipWait: 0,
    claims: 0,
  };
  const events = {};
  const fetch = async (q) => {
    const p = new URL(key(q)).pathname;
    state.net.push(key(q));
    if (!state.online) throw new TypeError('offline');
    return new Response('network:' + key(q), { status: state.unavailable.has(p) ? 404 : 200 });
  };
  const caches = {
    async open(name) {
      if (state.failOpen) throw Error('open failed');
      if (!stores.has(name)) stores.set(name, new Map());
      const data = stores.get(name);
      return {
        async addAll(paths) {
          state.installs.push(Array.from(paths));
          const staged = new Map();
          for (const p of paths) {
            const r = await fetch(p);
            if (!r.ok) throw TypeError('non-ok response');
            staged.set(key(p), await r.text());
          }
          for (const [k, v] of staged) data.set(k, v);
        },
        async match(q) {
          if (state.failRead) throw Error('read failed');
          return data.has(key(q)) ? new Response(data.get(key(q))) : undefined;
        },
        async put(q, r) {
          state.puts.push(key(q));
          if (state.failWrite) throw Error('write failed');
          data.set(key(q), await r.text());
        },
      };
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(k) {
      return stores.delete(k);
    },
    async match(q) {
      for (const data of stores.values())
        if (data.has(key(q))) return new Response(data.get(key(q)));
    },
  };
  const self = {
    location: { origin },
    addEventListener: (name, fn) => {
      events[name] = fn;
    },
    skipWaiting: () => {
      state.skipWait++;
    },
    clients: {
      claim() {
        state.claims++;
      },
    },
  };
  runInNewContext(script, { self, caches, URL, Request, Response, fetch });
  async function life(name) {
    const waits = [];
    events[name]({ waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
  }
  async function request(q) {
    const waits = [];
    let reply;
    events.fetch({
      request: q,
      respondWith: (p) => {
        reply = p;
      },
      waitUntil: (p) => waits.push(p),
    });
    if (!reply) return null;
    const r = await reply;
    await Promise.all(waits);
    return { status: r.status, body: await r.text(), type: r.type };
  }
  return { state, stores, life, request };
}
const h = harness();
h.state.unavailable.add(optional);
await h.life('install');
assert.deepEqual(h.state.installs, [required]);
assert.ok(required.length > 0 && !required.includes(optional) && listed.includes(optional));
assert.equal(h.state.skipWait, 1);
assert.equal(h.state.claims, 0);
assert.equal(h.stores.get(current).size, required.length);
check(
  'One required-only addAll; optional missing; skipWaiting requested (no simulated activation yet)'
);
const bad = harness();
bad.state.unavailable.add('/main.js');
await assert.rejects(bad.life('install'));
assert.equal(bad.state.skipWait, 0);
assert.equal(bad.state.installs.length, 1);
assert.equal(bad.stores.get(current).size, 0);
assert.ok(bad.stores.has(old));
check('Required asset 404 rejects single atomic addAll, no skipWaiting, preceding cache retained');
await h.life('activate');
assert.equal(h.state.claims, 1);
assert.ok(!h.stores.has(old));
assert.ok(h.stores.has(other));
check(
  'Manually dispatched activate requested clients.claim, removed old version, retained unrelated cache'
);
h.state.online = false;
assert.equal((await h.request(req('/main.js'))).body, 'network:' + key('/main.js'));
assert.equal(
  (await h.request(req('/looks/unknown?view=1', 'navigate'))).body,
  'network:' + key('/index.html')
);
check('Offline asset and navigation responses use current version, never unrelated shell');
assert.equal((await h.request(req('/runtime.js'))).type, 'error');
check('Offline uncached listed subresource fails');
const frameOffline = await h.request(req(optional, 'navigate'));
assert.equal(frameOffline.status, 0);
assert.equal(frameOffline.type, 'error');
assert.equal(frameOffline.body, '');
check(
  'Uncached offline frame navigation returns a network error instead of booting the application shell'
);
for (const route of ['/?diagnostics=1', '/index.html?diagnostics=1']) {
  const shell = await h.request(req(route, 'navigate'));
  assert.equal(shell.status, 200);
  assert.equal(shell.body, 'network:' + key('/index.html'));
  check('Offline ' + route + ' navigation returns the active version shell');
}
h.state.online = true;
h.state.unavailable.delete(optional);
await h.request(req(optional, 'navigate'));
assert.ok(h.stores.get(current).has(key(optional)));
h.state.online = false;
assert.equal((await h.request(req(optional, 'navigate'))).body, 'network:' + key(optional));
check('Optional fetched online caches lazily; cached frame served offline');
h.state.online = true;
const beforeNet = h.state.net.length;
for (const [q, label] of [
  [req('/main.js', 'cors', 'POST'), 'nonGET'],
  [req('https://elsewhere.local/main.js'), 'cross-origin'],
  [req('/private-api'), 'unlisted subresource'],
]) {
  assert.equal(await h.request(q), null);
  check(label + ' bypassed worker respondWith');
}
assert.equal(h.state.net.length, beforeNet);
for (const name of ['failOpen', 'failRead', 'failWrite']) {
  const worker = harness();
  worker.state[name] = true;
  const result = await worker.request(req('/runtime.js'));
  assert.equal(result.status, 200);
  assert.equal(result.body, 'network:' + key('/runtime.js'));
  assert.equal(worker.state.net.length, 1);
  check('Online network result survives ' + name);
}
const misses = harness();
misses.state.online = false;
assert.equal((await misses.request(req('/unknown', 'navigate'))).type, 'error');
check('Offline navigation without current shell cannot use unrelated shell');
const noCache = harness();
noCache.state.unavailable.add('/runtime.js');
assert.equal((await noCache.request(req('/runtime.js'))).status, 404);
assert.equal(noCache.state.puts.length, 0);
await noCache.request(req('/runtime.js?probe=1'));
assert.equal(noCache.state.puts.length, 0);
check('Non-OK and query responses not written to version cache');
const hashes = await Promise.all(
  meta.assets
    .filter((a) => a.file !== 'sw.js')
    .map(async (a) => [a.file, await Bun.file(resolve(dist, a.file)).arrayBuffer()])
);
const hash = (template) => {
  const f = createHash('sha256');
  for (const [name, b] of hashes) f.update(name).update('\0').update(Buffer.from(b));
  return f.update('sw.js').update('\0').update(template).digest('hex').slice(0, 12);
};
const template = script.replace(
  'viewportnano-' + meta.version,
  'viewportnano-@VIEWPORTNANO_BUILD@'
);
assert.equal(hash(template), meta.version);
assert.notEqual(hash(template + '\n'), meta.version);
check('Recomputed neutral-template fingerprint matches; worker-only change alters cache version');
console.log(JSON.stringify(proof, null, 2));
