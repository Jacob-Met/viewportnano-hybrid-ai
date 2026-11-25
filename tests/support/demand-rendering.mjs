import assert from 'node:assert/strict';
import { createEngine } from '../../src/engine/index.ts';
import { DEFAULT_PARAMS } from '../../src/contracts.ts';
const frames = new Map(),
  density = [],
  observers = [],
  delays = [],
  checks = [];
let ticket = 0,
  now = 1000,
  lost = false,
  passes = 0;
globalThis.requestAnimationFrame = (f) => {
  const id = ++ticket;
  frames.set(id, f);
  if (frames.size > 1) throw Error('Multiple pending RAF');
  return id;
};
globalThis.cancelAnimationFrame = (id) => frames.delete(id);
globalThis.window = Object.assign(new EventTarget(), {
  devicePixelRatio: 1,
  matchMedia: (query) => {
    const m = Object.assign(new EventTarget(), { media: query });
    density.push(m);
    return m;
  },
});
globalThis.document = Object.assign(new EventTarget(), {
  hidden: false,
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => ({ drawImage() {} }),
    toBlob: (cb) => cb(new Blob(['fixture'])),
  }),
});
globalThis.ResizeObserver = class {
  constructor(callback) {
    this.callback = callback;
    this.disconnected = false;
    observers.push(this);
  }
  observe() {}
  disconnect() {
    this.disconnected = true;
  }
};
let next = 100,
  names = new Map(),
  gl,
  glCalls = 0,
  errorReads = 0,
  errorCode = 0,
  failCompile = false;
let current = null,
  unbindings = 0,
  deleting = false,
  deletions = 0;
gl = new Proxy(
  {},
  {
    get(_, key) {
      if (key === 'useProgram')
        return (program) => {
          if (program === null) {
            assert.equal(lost, false);
            unbindings++;
          }
          current = program;
        };
      if (key === 'deleteProgram')
        return (program) => {
          if (deleting) {
            assert.equal(current, null, 'program deleted before unbinding');
            deletions++;
          }
        };
      if (typeof key !== 'string') return undefined;
      if (/^[A-Z][A-Z_0-9]+$/.test(key)) {
        if (!names.has(key)) names.set(key, next++);
        return names.get(key);
      }
      if (key === 'isContextLost') return () => lost;
      if (key === 'getError')
        return () => {
          errorReads++;
          const code = errorCode;
          errorCode = 0;
          return code;
        };
      if (key === 'getExtension') return () => null;
      if (key === 'getParameter') return () => 'CPU scheduling double';
      if (key === 'getProgramParameter')
        return (p, param) => (param === gl.ACTIVE_UNIFORMS ? 0 : true);
      if (key === 'getShaderParameter') return () => !failCompile;
      if (key === 'getShaderInfoLog') return () => 'ERROR: 0:2: invalid token';
      if (key === 'checkFramebufferStatus') return () => gl.FRAMEBUFFER_COMPLETE;
      if (key.startsWith('create')) return () => ({});
      if (key === 'drawArrays' || key === 'drawElementsInstanced' || key === 'drawElements')
        return () => {
          passes++;
        };
      return () => {};
    },
  }
);
gl = new Proxy(gl, {
  get(target, key) {
    const member = target[key];
    return typeof member === 'function'
      ? function (...args) {
          glCalls++;
          return member(...args);
        }
      : member;
  },
});
const canvas = Object.assign(new EventTarget(), {
  width: 300,
  height: 150,
  clientWidth: 481,
  clientHeight: 273,
  getContext: () => gl,
});
const state = (s = 'lab', shader = null) => ({ scene: s, params: { ...DEFAULT_PARAMS }, shader }),
  lab = state(),
  torii = state('torii'),
  reactor = state('reactor');
const e = createEngine(canvas, lab),
  m = () => e.getMetrics(),
  pending = (n) => assert.equal(frames.size, n),
  record = (s) => checks.push(s);
function step(dt = 16) {
  assert.equal(frames.size, 1, 'Missing scheduled frame');
  const [id, cb] = frames.entries().next().value;
  frames.delete(id);
  now += dt;
  cb(now);
}
function idle() {
  pending(0);
  assert.equal(m().activity, 'idle');
}
function wake(fn) {
  const prev = m().submittedFrames;
  fn();
  pending(1);
  step();
  idle();
  assert.equal(m().submittedFrames, prev + 1);
}
pending(1);
const ctor = errorReads;
m();
assert.equal(errorReads, ctor + 1);
m();
assert.equal(errorReads, ctor + 1);
step();
idle();
assert.equal(errorReads, ctor + 2);
assert.equal(m().submittedFrames, 1);
record('static first presentation then idle');
const mark = passes,
  afterDrain = glCalls;
for (let i = 0; i < 100; i++) m();
assert.equal(glCalls, afterDrain);
assert.equal(passes, mark);
idle();
record('telemetry does not wake');
record('100 idle metric reads after first drain issue zero graphics calls');
wake(() => {
  e.orbit(3, 2);
  e.zoom(7);
  e.setWireframe(true);
  e.setState({ ...lab, params: { ...lab.params, roughness: 0.3 } });
});
record('state/camera/wireframe coalesced');
wake(() => {
  e.setState({ ...lab, materialOverrides: [{ id: 'lab.v1/specimen/3', roughness: 0 }] });
});
record('material-only wake');
wake(() => e.setState(lab));
let pos;
for (let y = 0.22; y < 0.7 && !pos; y += 0.03)
  for (let x = 0.4; x < 0.65 && !pos; x += 0.02)
    if (e.select(x, y) === 'BRDF sample 3') pos = [x, y];
assert.ok(pos);
pending(1);
step();
idle();
wake(() => e.clearSelection());
record('pick/clear wake');
wake(() => e.setComparison(lab, 0.5));
wake(() => e.setComparison(lab, 0.7));
e.setComparison(lab, 0.7);
idle();
record('same revision split wakes only on change');
e.setComparison(torii, 0);
step();
idle();
e.setComparison(torii, 0.1);
step();
pending(1);
step();
assert.equal(m().activity, 'active');
e.setComparison(torii, 0);
step();
idle();
record('only visible animated Before requires continuous');
e.setState(reactor);
e.setComparison(lab, 1);
step();
idle();
e.setComparison(lab, 0.7);
step();
pending(1);
e.setState(lab);
e.setComparison(null, 0.5);
step();
idle();
record('collapsed animated After can sleep');
const dynamic = 'vec3 shadeMaterial(vec3 c,vec3 n,vec3 w,float phase){return c*sin(phase);}';
e.compileShader(dynamic);
step();
pending(1);
e.setState(lab);
step();
idle();
e.compileShader('#define FX 1.0\nvec3 shadeMaterial(vec3 c,vec3 n,vec3 w,float t){return c*FX;}');
step();
pending(1);
e.setState(lab);
step();
idle();
record('dynamic and uncertain shaders continuous');
e.setAutoRotate(true);
step();
step();
pending(1);
e.setAutoRotate(false);
step();
idle();
record('auto-orbit continuous until off');
e.setContinuousRendering(true);
step(180000);
assert.equal(m().frameMs, 0);
step(16);
assert.equal(m().frameMs, 16);
assert.equal(m().p95FrameMs, 16);
e.setContinuousRendering(false);
step();
idle();
record('forced submitted cadence excludes 180s idle gap');
e.setPaused(true);
assert.equal(m().activity, 'paused');
e.orbit(2, 3);
e.setContinuousRendering(true);
pending(0);
e.setPaused(false);
step();
pending(1);
e.setContinuousRendering(false);
step();
idle();
record('pause takes precedence over force and dirty');
canvas.clientWidth = 550;
observers.at(-1).callback();
step();
idle();
assert.equal(m().width, 550);
observers.at(-1).callback();
idle();
window.devicePixelRatio = 1.25;
density.at(-1).dispatchEvent(new Event('change'));
step();
idle();
assert.equal(m().width, 688);
record('CSS and media-query DPR wake without redundant callback');
document.hidden = true;
document.dispatchEvent(new Event('visibilitychange'));
assert.equal(m().activity, 'paused');
e.orbit(2, 3);
pending(0);
document.hidden = false;
document.dispatchEvent(new Event('visibilitychange'));
step();
idle();
record('visibility hide/wake');
const frameCount = m().submittedFrames,
  buffer = [canvas.width, canvas.height],
  draws = passes;
await e.exportPNG();
assert.deepEqual([canvas.width, canvas.height], buffer);
assert.ok(passes > draws);
assert.equal(m().submittedFrames, frameCount);
idle();
record('PNG renders and restores without viewport submission');
const createCopy = document.createElement,
  statsBefore = [m().drawCalls, m().triangles, m().submittedFrames];
document.createElement = () => ({
  width: 0,
  height: 0,
  getContext: () => ({
    drawImage() {
      throw Error('copy failure');
    },
  }),
});
assert.throws(() => e.exportPNG(), /copy failure/);
document.createElement = createCopy;
assert.deepEqual([canvas.width, canvas.height], buffer);
assert.deepEqual([m().drawCalls, m().triangles, m().submittedFrames], statsBefore);
idle();
record('PNG copy failure restores buffer and last viewport metrics');

const preLossUnbinds = unbindings;
lost = true;
canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
assert.ok(observers.at(-1).disconnected);
pending(0);
assert.equal(m().activity, 'paused');
e.setContinuousRendering(true);
assert.equal(unbindings, preLossUnbinds);
record('lost-context disposal skips unbinding');
lost = false;
canvas.dispatchEvent(new Event('webglcontextrestored'));
step();
pending(1);
assert.equal(m().submittedFrames, 1);
e.setContinuousRendering(false);
step();
idle();
record('context restore preserves force and resets context-scoped count');
function assertDrain(action, label) {
  m();
  const previous = errorReads;
  action();
  m();
  assert.equal(
    errorReads,
    previous + 1,
    label + ' did not make an error observation eligible immediately'
  );
  m();
  assert.equal(errorReads, previous + 1);
  record(label);
}
assertDrain(
  () => e.setState({ ...lab, materialOverrides: [{ id: 'lab.v1/specimen/3', roughness: 0.75 }] }),
  'material sub-buffer upload re-arms one observation'
);
step();
idle();
assertDrain(() => e.setComparison(lab, 0.5), 'comparison allocation re-arms one observation');
step();
idle();
assertDrain(() => e.setComparison(null, 0.5), 'comparison disposal re-arms one observation');
step();
idle();
const tint = 'vec3 shadeMaterial(vec3 c,vec3 n,vec3 w,float t){return c*.8;}';
assertDrain(() => e.compileShader(tint), 'successful shader link re-arms observation');
step();
idle();
failCompile = true;
assertDrain(
  () => assert.equal(e.compileShader('int broken;').ok, false),
  'failed shader compile re-arms observation'
);
failCompile = false;
idle();
assertDrain(() => e.setPaused(true), 'explicit GL flush re-arms observation');
e.setPaused(false);
step();
idle();
assertDrain(() => {
  void e.exportPNG();
}, 'offscreen PNG rendering re-arms observation');
idle();
const n = errorReads;
errorCode = 0x0502;
e.orbit(1, 1);
step();
assert.equal(m().glError, 0x0502);
assert.equal(errorReads, n + 1);
errorCode = 0x0500;
e.setPaused(true);
m();
assert.equal(m().glError, 0x0502);
assert.equal(errorReads, n + 1);
record('first error remains sticky after later GL mutations');
assert.ok(current, 'a render program must still be current');
const preDisposeUnbinds = unbindings;
deleting = true;
e.dispose();
assert.equal(unbindings, preDisposeUnbinds + 1);
assert.ok(deletions > 0);
record('normal disposal unbinds before deleting programs');
assert.ok(observers.at(-1).disconnected);
pending(0);
window.dispatchEvent(new Event('resize'));
pending(0);
record('dispose stops observers and callbacks');
console.log(checks.length + ' CPU-only scheduler checks passed');
