// Run in a fresh Bun process so these adapters cannot affect other unit tests.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mock } from 'bun:test';
import { validatePatch } from '../../src/ai/patch';

const project = resolve(import.meta.dir, '../..');
const store = new Map();
const routingEvents = [];
store.set('viewportnano.routing.v1', JSON.stringify({ mode: 'only_in_cloud', offline: true }));
const noop = () => {};
globalThis.window = globalThis;
globalThis.document = { getElementById: () => ({}) };
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
};
const telemetry = {
  backend: 'local',
  label: 'Local Hybrid Demo',
  latencyMs: 1,
  inputTokens: null,
  outputTokens: null,
  costUSD: 0,
  offline: false,
  speculative: true,
};
const defaultShader =
  'vec3 shadeMaterial(vec3 color, vec3 normal, vec3 world, float time) { return color; }';
let shader = defaultShader,
  displayed,
  rendered,
  comparison,
  actions,
  release;
let cancels = 0,
  disposed = false,
  lateUpdates = 0;
let enginePaused=false;
const engine = {
  setPaused(value){ enginePaused=value; },
  select: () => 'BRDF sample 3',
  getSelectedMaterial: () => 'lab.v1/specimen/3',
  getShader: () => shader,
  compileShader: (value) => {
    shader = value;
    return { ok: true, log: '' };
  },
  setState: (state) => {
    if (disposed) lateUpdates++;
    rendered = structuredClone(state);
    shader = state.shader ?? defaultShader;
  },
  exportGLB: () => new Blob([JSON.stringify(rendered)]),
  setComparison: (before) => {
    comparison = before;
  },
  getMetrics: () => ({ quality: 'Studio', renderer: 'Test adapter', drawCalls: 1, width: 501 }),
  dispose: noop,
};
const view = {
  canvas: new EventTarget(),
  setRouting: (mode, offline) => routingEvents.push(['view', mode, offline]),
  setShader: noop,
  setStatus: () => {
    if (disposed) lateUpdates++;
  },
  setCapabilities: noop,
  setSelection: noop,
  updateTelemetry: noop,
  dispose: () => {
    disposed = true;
  },
  updateState: (state) => {
    if (disposed) lateUpdates++;
    displayed = structuredClone(state);
  },
};
const router = {
  capabilities: async () => {
    routingEvents.push(['capabilities']);
    return {};
  },
  setOffline: (value) => routingEvents.push(['offline', value]),
  setMode: (value) => routingEvents.push(['mode', value]),
  cancel: () => {
    cancels++;
  },
  persistRevision: async () => {},
  dispose: noop,
  async run(_text, _state, _mode, onPreview) {
    onPreview({ patch: { summary: 'Preview', params: { lightWarmth: 0.23 } }, telemetry });
    await new Promise((resolve) => {
      release = resolve;
    });
    return { patch: { summary: 'Late result', params: { fog: 0.95 } }, telemetry };
  },
};
mock.module(resolve(project, 'src/engine/index.ts'), () => ({ createEngine: () => engine }));
mock.module(resolve(project, 'src/ai/index.ts'), () => ({
  createAIRouter: () => router,
  validatePatch,
}));
mock.module(resolve(project, 'src/ui/index.ts'), () => ({
  createUI: (_root, handlers) => {
    actions = handlers;
    return view;
  },
}));

await import('../../src/main.ts');
const qa = globalThis.__VIEWPORTNANO__;
assert.deepEqual(routingEvents, [
  ['offline', true],
  ['mode', 'only_on_device'],
  ['view', 'only_on_device', true],
  ['capabilities'],
]);
assert.deepEqual(JSON.parse(store.get('viewportnano.routing.v1')), {
  mode: 'only_on_device',
  offline: true,
});
actions.mode('only_in_cloud');
assert.equal(qa.mode(), 'only_on_device');
assert.equal(qa.offline(), true);
actions.offline(false);
actions.mode('only_on_device');
const initial = qa.getState(),
  revision = qa.currentRevision();
const task = qa.runPrompt('build an articulated mech with blue glow');
assert.equal(displayed.params.lightWarmth, 0.23, 'preview did not render through the view');
const activeCancels = cancels;
const transportCalls = () =>
  routingEvents.filter(([action]) => ['offline', 'mode'].includes(action));
const activeTransports = transportCalls();
actions.offline(false);
actions.mode('only_on_device');
assert.equal(qa.mode(), 'only_on_device');
assert.equal(cancels, activeCancels, 'Selecting the active route cancelled pending inference');
assert.deepEqual(transportCalls(), activeTransports, 'Idempotent routing reopened a transport');
assert.equal(displayed.params.lightWarmth, 0.23);
actions.offline(true);
release();
await task;
assert.deepEqual(qa.getState(), initial, 'a cancelled preview entered the canonical scene');
assert.deepEqual(displayed, initial, 'the cancelled preview remained visible');
assert.equal(qa.currentRevision(), revision);
assert.equal(qa.getAI(), null, 'a cancelled preview replaced committed telemetry');

const gestureRevision = qa.currentRevision();
actions.param('roughness', 0.52, 1001);
await Bun.sleep(475);
actions.param('roughness', 0.6, 1001);
assert.equal(
  qa.currentRevision(),
  gestureRevision + 1,
  'A paused drag split into multiple revisions'
);
actions.param('roughness', 0.72, 1002);
assert.equal(
  qa.currentRevision(),
  gestureRevision + 2,
  'A separate quick drag merged with the previous gesture'
);
actions.undo();
assert.equal(qa.getState().params.roughness, 0.6);
actions.undo();
assert.equal(qa.getState().params.roughness, initial.params.roughness);
actions.param('roughness', 0.65);
const shaderRevision = defaultShader.replace('return color;', 'return color * 0.8;');
actions.shader(shaderRevision);
const compiled = qa.getState(),
  compiledRevision = qa.currentRevision();
actions.param('roughness', 0.7);
assert.equal(
  qa.currentRevision(),
  compiledRevision + 1,
  'new rail edit coalesced across shader commit'
);
actions.compare(true);
assert.deepEqual(comparison, compiled, 'comparison does not reference the prior complete revision');
actions.undo();
assert.deepEqual(qa.getState(), compiled, 'undo discarded the previous shader revision');
actions.redo();
assert.equal(qa.getState().params.roughness, 0.7);
assert.equal(qa.getState().shader, shaderRevision);
assert.deepEqual(JSON.parse(store.get('viewportnano.scene.v1')), qa.getState());
actions.scene('lab');
actions.compare(false);
actions.select(0.5, 0.36);
const specimen = 'lab.v1/specimen/3';
assert.deepEqual(qa.getSelection(), { id: specimen, side: 'after' });
const originalLab = qa.getState();
const editRevision = qa.currentRevision();
actions.material('lab.v1/specimen/4', 'roughness', 0.8, 2001);
assert.equal(qa.currentRevision(), editRevision, 'An unselected specimen accepted a rail edit');
actions.material(specimen, 'roughness', 0.16, 2001);
actions.material(specimen, 'roughness', 0, 2001);
assert.equal(qa.currentRevision(), editRevision + 1);
actions.compare(true);
assert.deepEqual(comparison, originalLab, 'Before retained an in-progress specimen edit');
actions.material(specimen, 'metalness', 0.62, 2002);
assert.deepEqual(comparison.materialOverrides, [{ id: specimen, roughness: 0 }]);
assert.deepEqual(qa.getState().materialOverrides, [
  { id: specimen, roughness: 0, metalness: 0.62 },
]);
assert.deepEqual(qa.getState().params, originalLab.params);
actions.select(0.49, 0.36);
assert.deepEqual(qa.getSelection(), { id: null, side: 'before' });
actions.material(specimen, 'roughness', 0.8, 2003);
assert.equal(qa.currentRevision(), editRevision + 2);
actions.clearSelection();
assert.deepEqual(qa.getSelection(), { id: null, side: null });
for (const interruption of ['export', 'context loss']) {
  const committed = qa.getState(),
    committedRevision = qa.currentRevision();
  const request = qa.runPrompt('build an articulated mech with blue glow');
  assert.equal(rendered.params.lightWarmth, 0.23, 'Expected a speculative renderer state');
  assert.notDeepEqual(rendered, committed);
  if (interruption === 'export') {
    const capture = await qa.exportBlob('glb');
    assert.deepEqual(
      JSON.parse(await capture.text()),
      committed,
      'Export captured a speculative preview'
    );
  } else {
    view.canvas.dispatchEvent(new Event('webglcontextlost'));
  }
  assert.deepEqual(rendered, committed);
  assert.deepEqual(displayed, committed);
  release();
  await request;
  assert.deepEqual(qa.getState(), committed, 'Late inference committed after ' + interruption);
  assert.equal(qa.currentRevision(), committedRevision);
}
const transition=(name)=>window.dispatchEvent(Object.assign(new Event(name),{persisted:true}));
qa.setPaused(true);
transition('pagehide');transition('pageshow');
assert.equal(enginePaused,true,'Explicit renderer pause must survive persisted restoration');
transition('pagehide');qa.setPaused(false);
assert.equal(enginePaused,true,'An explicit resume cannot wake a lifecycle-suspended renderer');
transition('pageshow');
assert.equal(enginePaused,false,'Renderer should resume after both pause owners release');
const beforeClose = qa.getState(),
  beforeCloseRevision = qa.currentRevision();
const late = qa.runPrompt('build an articulated mech with blue glow');
window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: false }));
assert.equal(disposed, true);
release();
await late;
assert.equal(lateUpdates, 0, 'Late inference touched a disposed scene or view');
assert.deepEqual(qa.getState(), beforeClose);
assert.equal(qa.currentRevision(), beforeCloseRevision);
process.exit(0);
