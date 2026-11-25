import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { verifyOfflineResident } from './support/verify-offline-resident.mjs';
import { verifyIdleUncover, verifyOfflineReload, verifyHistoryRestore, verifyDemandActivity } from './support/verify-idle-offline.mjs';
import { validateViewportOpacity } from './support/viewport-opacity.mjs';
import { verifyFirebaseFrame } from './support/verify-firebase-frame.mjs';
import { verifyOrdinaryTiming, verifyDiagnosticTiming } from './support/verify-local-timing.mjs';
import {
  verifySpecimenEditor,
  captureMobileSpecimen,
  authoredSpecimen,
  specimenFactors,
} from './support/verify-materials.mjs';

const project = resolve(process.env.VIEWPORTNANO_PROJECT || join(import.meta.dir, '..'));
const [phase, media] = process.argv.slice(2);
if (!phase || !media) throw Error('Run tests/verify.mjs to supervise a verification phase');
await mkdir(media, { recursive: true });
const temp = await mkdtemp(join(tmpdir(), 'viewportnano-qa-'));
const freePort = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: () => new Response() });
const port = freePort.port;
await freePort.stop(true);
const base = process.env.VIEWPORTNANO_URL || 'http://127.0.0.1:' + port;
const server = process.env.VIEWPORTNANO_URL
  ? null
  : Bun.spawn([process.execPath, 'scripts/serve.ts'], {
      cwd: project,
      env: { ...process.env, PORT: String(port) },
      stdout: 'inherit',
      stderr: 'inherit',
    });
const errors = [],
  network = [],
  report = { phase, scenes: [], devices: {}, steadyState: {}, exports: {}, captureAttempts: [], errors, externalRequests: network };
async function saveReport() {
  const tmp = join(media, 'checkpoint.tmp');
  await writeFile(tmp, JSON.stringify(report, null, 2) + '\n');
  await rename(tmp, join(media, 'checkpoint.json'));
}
let browser, activePhase;
const boundary = (event) => console.log('VN-QA ' + JSON.stringify(event));
if (server) boundary({step:'children',pids:[server.pid]});
async function closeBrowserPhase() {
  if (!browser) return;
  boundary({ step: 'closing' });
  await browser.close();
  assert.equal(browser.isConnected(), false);
  activePhase.closedAt = new Date().toISOString();
  console.log('Chromium phase closed', activePhase.id, activePhase.name, activePhase.closedAt);
  browser = undefined;
  await saveReport();
}
async function startBrowserPhase(name) {
  await closeBrowserPhase();
  report.browserPhases ??= [];
  activePhase = { id: ['desktop','mobile','ordinary-timing','diagnostic-timing','controlled-adapter'].indexOf(name) + 1, name, startedAt: new Date().toISOString() };
  report.browserPhases.push(activePhase);
  await saveReport();
  console.log('Launching Chromium phase', activePhase.id, name, activePhase.startedAt);
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--autoplay-policy=no-user-gesture-required',
      '--no-sandbox',
      '--disable-dev-shm-usage',
    ],
  });
  report.chromium = activePhase.version = browser.version();
  const cdp = await browser.newBrowserCDPSession();
  try {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    boundary({step:'children',pids:processInfo.map(info=>info.id)});
    const { gpu } = await cdp.send('SystemInfo.getInfo');
    report.graphics = { gpuCompositing: gpu.featureStatus?.gpu_compositing ?? 'unknown', rasterization: gpu.featureStatus?.rasterization ?? 'unknown' };
  } finally { await cdp.detach(); }
  await saveReport();
}
function observe(page) {
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' || /GL_INVALID_|WebGL: INVALID_|CONTEXT_LOST_WEBGL/.test(msg.text()))
      errors.push(msg.text());
  });
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== new URL(base).origin)
      network.push(req.url());
  });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function boot(page, url = base) {
  observe(page);
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__VIEWPORTNANO__?.ready, undefined, { timeout: 30000 });
  await page.waitForFunction(() => window.__VIEWPORTNANO__.getMetrics()?.drawCalls > 0);
}
async function sample(page) {
  return page.evaluate(async () => {
    const step = () => new Promise((resolve) => requestAnimationFrame(resolve));
    for (let i = 0; i < 5; i++) await step();
    const intervals = [];
    const stageCanvas = document.querySelector('canvas');
    const initialBuffer = [stageCanvas.width, stageCanvas.height];
    let bufferResized = false;
    let previous = await step();
    const gl = stageCanvas.getContext('webgl2');
    const events = new AbortController();
    let contextChanged = false;
    const changed = () => { contextChanged = true; };
    stageCanvas.addEventListener('webglcontextlost', changed, { signal: events.signal });
    stageCanvas.addEventListener('webglcontextrestored', changed, { signal: events.signal });
    let viewportSubmissions;
    try {
      if (gl.isContextLost()) throw Error('Lost WebGL context before frame sample');
      const beforeSubmissions = window.__VIEWPORTNANO__.getMetrics().submittedFrames;
      for (let i = 0; i < 30; i++) {
        const t = await step();
        intervals.push(t - previous);
        bufferResized ||=
          stageCanvas.width !== initialBuffer[0] || stageCanvas.height !== initialBuffer[1];
        previous = t;
      }
      viewportSubmissions = window.__VIEWPORTNANO__.getMetrics().submittedFrames - beforeSubmissions;
      if (contextChanged || gl.isContextLost() || viewportSubmissions < 0)
        throw Error('Discarded frame sample across a WebGL context discontinuity');
    } finally {
      events.abort();
    }
    const seconds = intervals.reduce((a, b) => a + b, 0) / 1000;
    intervals.sort((a, b) => a - b);
    const canvas = stageCanvas;
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = extension
      ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    const stage = canvas.getBoundingClientRect();
    const overlayArea = ['.topbar', 'footer', '.scenes', '.viewtools', '.command form'].reduce(
      (sum, selector) => {
        const rect = document.querySelector(selector).getBoundingClientRect();
        return sum + rect.width * rect.height;
      },
      0
    );
    return {
      renderer,
      glError: gl.getError(),
      samples: intervals.length,
      viewportSubmissions,
      viewportSubmissionsPerSecond: viewportSubmissions / seconds,
      initialBuffer,
      bufferResized,
      rafFPS: +(intervals.length / seconds).toFixed(2),
      rafP95Ms: +intervals[Math.ceil(intervals.length * 0.95) - 1].toFixed(2),
      metrics: window.__VIEWPORTNANO__.getMetrics(),
      canvasCoverage: (stage.width * stage.height) / (innerWidth * innerHeight),
      visibleViewportFraction: 1 - overlayArea / (innerWidth * innerHeight),
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
}
async function sampleSteady(page) {
  const settling = await page.evaluate(async () => {
    const canvas = document.querySelector('canvas');
    let width = canvas.width,
      height = canvas.height,
      stableFrames = 0,
      observedFrames = 0;
    const start = performance.now();
    while (stableFrames < 30 && observedFrames < 180 && performance.now() - start < 60000) {
      await new Promise(requestAnimationFrame);
      observedFrames++;
      if (canvas.width === width && canvas.height === height) stableFrames++;
      else {
        width = canvas.width;
        height = canvas.height;
        stableFrames = 1;
      }
    }
    return {
      stableFrames,
      observedFrames,
      elapsedMs: Math.round(performance.now() - start),
      width,
      height,
    };
  });
  const measurement = await sample(page);
  validateMeasurement(measurement);
  return {
    settling,
    settled:
      settling.stableFrames === 30 &&
      !measurement.bufferResized &&
      settling.width === measurement.initialBuffer[0] &&
      settling.height === measurement.initialBuffer[1],
    measurement,
  };
}
async function picture(page, name) {
  const capture = {
    picture: name || 'standalone-html-viewport',
    browserPhaseId: activePhase.id,
    method: 'Page.captureScreenshot',
    fromSurface: false,
    startedAt: new Date().toISOString(),
    phase: 'pause',
  };
  const start = performance.now();
  report.captureAttempts.push(capture);
  console.log('Starting viewport capture', capture.picture, capture.startedAt);
  boundary({ step: 'capture-start', name: capture.picture });
  await saveReport();
  try {
    return await captureViewport(page, name, capture);
  } catch (error) {
    capture.failure = String(error);
    throw error;
  } finally {
    boundary({ step: 'capture-end', name: capture.picture });
    capture.endedAt = new Date().toISOString();
    capture.elapsedMs = performance.now() - start;
    console.log('Viewport capture finished', JSON.stringify(capture));
    await saveReport();
  }
}
async function captureViewport(page, name, capture) {
  const paused = await page.evaluate(() => {
    if (!window.__VIEWPORTNANO__?.setPaused) return false;
    window.__VIEWPORTNANO__.setPaused(true);
    return true;
  });
  capture.phase = 'attach';
  const cdp = await page.context().newCDPSession(page);
  let data, timer, renderBuffer, captureStart;
  try {
    capture.phase = 'drain-frames';
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    );
    if (name)
      renderBuffer = await page
        .locator('canvas.stage')
        .evaluate((canvas) => ({ width: canvas.width, height: canvas.height }));
    capture.phase = 'capture';
    await saveReport();
    captureStart = performance.now();
    const shot = await Promise.race([
      cdp.send('Page.captureScreenshot', {
        format: 'png',
        fromSurface: capture.fromSurface,
        captureBeyondViewport: false,
        optimizeForSpeed: true,
      }),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Browser screenshot exceeded 120 seconds')),
          120000
        );
      }),
    ]);
    capture.captureMs = performance.now() - captureStart;
    capture.phase = 'write-png';
    data = Buffer.from(shot.data, 'base64');
    const viewport = page.viewportSize();
    assert.equal(data.readUInt32BE(16),viewport.width,'Capture width differs from actual viewport');
    assert.equal(data.readUInt32BE(20),viewport.height,'Capture height differs from actual viewport');
    await writeFile(join(media, name || 'standalone-viewport.png'), data);
  } finally {
    if (captureStart !== undefined) capture.captureMs ??= performance.now() - captureStart;
    clearTimeout(timer);
    await cdp.detach();
    if (paused) await page.evaluate(() => window.__VIEWPORTNANO__.setPaused(false));
  }
  capture.phase = 'validate-pixels';
  capture.opacity = validateViewportOpacity(data, capture.picture);
  const palette = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 72;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(
      img,
      img.width * 0.15,
      img.height * 0.22,
      img.width * 0.7,
      img.height * 0.55,
      0,
      0,
      72,
      48
    );
    const pixels = ctx.getImageData(0, 0, 72, 48).data;
    const colors = new Set();
    for (let i = 0; i < pixels.length; i += 4)
      colors.add((pixels[i] >> 4) * 256 + (pixels[i + 1] >> 4) * 16 + (pixels[i + 2] >> 4));
    return colors.size;
  }, data.toString('base64'));
  assert.ok(palette > 4, 'The central scene region is blank or nearly flat: ' + name);
  if (name) {
    report.screenshots ??= {};
    report.screenshots[name] = {
      width: data.readUInt32BE(16),
      height: data.readUInt32BE(20),
      renderBuffer,
      quantizedColors: palette,
    };
  }
  capture.phase = 'complete';
  return palette;
}
async function getState(page) {
  return page.evaluate(() => window.__VIEWPORTNANO__.getState());
}
async function readCameraMatrix(page) {
  return page.evaluate(async () => {
    const buffer = await (await window.__VIEWPORTNANO__.exportBlob('glb')).arrayBuffer();
    const length = new DataView(buffer).getUint32(12, true);
    const model = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)));
    return model.nodes.find((node) => typeof node.camera === 'number')?.matrix;
  });
}
async function assertRouting(page, mode, offline) {
  const actual = await page.evaluate(() => ({
    mode: window.__VIEWPORTNANO__.mode(),
    offline: window.__VIEWPORTNANO__.offline(),
    airplanePressed: document.querySelector('[data-act="offline"]').getAttribute('aria-pressed'),
    routes: Array.from(document.querySelectorAll('[data-mode]'), (button) => ({
      mode: button.dataset.mode,
      active: button.getAttribute('aria-pressed') === 'true',
      disabled: button.disabled,
    })),
  }));
  assert.equal(actual.mode, mode);
  assert.equal(actual.offline, offline);
  assert.equal(actual.airplanePressed, String(offline));
  assert.deepEqual(
    actual.routes.filter((r) => r.active).map((r) => r.mode),
    [mode]
  );
  for (const route of actual.routes)
    assert.equal(route.disabled, offline && route.mode !== 'only_on_device');
}
function validateMeasurement(m) {
  assert.equal(m.glError, 0);
  assert.equal(m.metrics.glError, 0, 'Engine recorded a WebGL error during rendering');
  assert.ok(m.canvasCoverage >= 0.85);
  assert.ok(m.visibleViewportFraction >= 0.85, 'Opaque controls cover more than 15% of the stage');
  assert.equal(m.horizontalOverflow, false);
  assert.ok(m.rafFPS > 0);
  assert.ok(Number.isInteger(m.viewportSubmissions) && m.viewportSubmissions > 0,'Animated shrine did not submit drawing frames');
  assert.ok(m.metrics.drawCalls > 0);
  assert.ok(m.metrics.triangles > 0);
}
async function saveExport(page, ext) {
  await page.getByRole('button', { name: 'Export', exact: false }).first().click();
  // Rendering a full-size studio image can occupy the software GPU during click dispatch.
  const timeout = ext === 'png' ? 180000 : 60000;
  const [result] = await Promise.all([
    page.waitForEvent('download', { timeout }),
    page.locator('[data-export="' + ext + '"]').click({ timeout }),
  ]);
  const file = join(temp, 'scene.' + ext);
  assert.ok(result.suggestedFilename().endsWith('.' + ext));
  await result.saveAs(file);
  await copyFile(file, join(media, 'scene.' + ext));
  console.log('Downloaded', ext);
  return { file, buffer: await readFile(file) };
}
async function desktopChecks() {
  const desktop = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  // SwiftShader can occupy the host thread for multiple seconds per frame.
  // Allow UI actions to finish under contention while recording raw RAF intervals.
  desktop.setDefaultTimeout(120000);
  const page = await desktop.newPage();
  await boot(page);
  console.log('WebGL2 ready', report.build.version, 'sampling desktop RAF');
  const primary = await sample(page);
  validateMeasurement(primary);
  report.devices.desktop = primary;
  console.log('Desktop cold RAF', primary.rafFPS, 'settling');
  report.steadyState = { desktop: await sampleSteady(page) };
  assert.equal(report.steadyState.desktop.settled, true, 'Desktop shrine buffer did not settle');
  assert.equal(
    report.steadyState.desktop.measurement.metrics.drawCalls,
    13,
    'The stationary default shrine unexpectedly rendered its reflection again'
  );
  console.log('Desktop steady sample', JSON.stringify(report.steadyState.desktop));
  await page.locator('.message').waitFor({ state: 'hidden', timeout: 15000 });
  console.log('Desktop sample complete', JSON.stringify(primary));
  primary.quantizedColors = await picture(page, 'desktop-1920x1080.png');
  console.log('Desktop sampled', JSON.stringify(primary));
  for (const id of ['torii', 'reactor', 'alpine', 'lab']) {
    await page.locator('[data-scene="' + id + '"]').click();
    await page.waitForFunction((id) => window.__VIEWPORTNANO__.getState().scene === id, id);
    const m = await page.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return window.__VIEWPORTNANO__.getMetrics();
    });
    assert.equal(m.glError, 0, 'Engine recorded a WebGL error in ' + id);
    assert.ok(m.drawCalls > 0 && m.triangles > 0);
    let colors = primary.quantizedColors;
    if (id !== 'torii') {
      await page.locator('.message').waitFor({ state: 'hidden', timeout: 15000 });
      colors = await picture(page, id + '-1920x1080.png');
    }
    report.scenes.push({
      scene: id,
      drawCalls: m.drawCalls,
      triangles: m.triangles,
      quantizedColors: colors,
    });
  }
  report.idleUncover = await verifyIdleUncover(page,boundary,media);
  // The central silver sphere is sample 3 in the lab's default camera.
  const stage = page.locator('canvas.stage');
  const box = await stage.boundingBox();
  await stage.click({ position: { x: box.width * 0.495, y: box.height * 0.382 } });
  await page.waitForFunction(n=>window.__VIEWPORTNANO__.getMetrics().submittedFrames>n,report.idleUncover.final);
  report.idleUncover.submissionsAfterSelection=await page.evaluate(()=>window.__VIEWPORTNANO__.getMetrics().submittedFrames);
  const selected = await page.locator('.selection').textContent();
  assert.match(
    selected,
    /BRDF sample 3/,
    'Click on the visible silver sphere selected a different object'
  );
  await page.keyboard.press('Escape');
  await page.keyboard.press('w');
  assert.equal(await page.locator('[data-act="wire"]').getAttribute('aria-pressed'), 'true');
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  );
  assert.equal(await page.evaluate(() => window.__VIEWPORTNANO__.getMetrics().glError), 0);
  await page.keyboard.press('w');
  await page.keyboard.press('2');
  assert.equal((await getState(page)).scene, 'reactor');
  assert.equal(
    await page.locator('.selection').evaluate((el) => el.hidden),
    true,
    'Scene change kept a stale selection'
  );
  await page.keyboard.press('4');
  assert.equal((await getState(page)).scene, 'lab');
  report.viewportTools = { picked: selected, wireframe: true, selectionClearedOnSceneChange: true };
  await page.locator('[data-act="inspector"]').click();
  const rail = page.getByRole('slider', { name: 'Roughness' }),
    initial = Number(await rail.getAttribute('aria-valuenow'));
  const bounds = await rail.boundingBox();
  const startX = bounds.x + bounds.width * 0.12,
    y = bounds.y + bounds.height / 2,
    distance = bounds.width * 0.2;
  const railRevision = await page.evaluate(() => window.__VIEWPORTNANO__.currentRevision());
  await page.mouse.move(startX, y);
  await page.mouse.down();
  assert.equal(
    (await getState(page)).params.roughness,
    initial,
    'Pointer-down jumped to an absolute rail value'
  );
  assert.equal(
    await page.evaluate(() => window.__VIEWPORTNANO__.currentRevision()),
    railRevision,
    'Stationary press created a revision'
  );
  await page.mouse.move(startX + distance / 2, y);
  await wait(500);
  await page.mouse.move(startX + distance, y, { steps: 4 });
  await page.mouse.up();
  const normalDelta = (await getState(page)).params.roughness - initial;
  assert.ok(normalDelta > 0.18 && normalDelta < 0.22);
  assert.equal(
    await page.evaluate(() => window.__VIEWPORTNANO__.currentRevision()),
    railRevision + 1,
    'A pause during the drag split its revision'
  );
  await page.mouse.move(startX, y);
  await page.mouse.down();
  await page.mouse.move(startX + distance / 2, y);
  await page.mouse.up();
  assert.equal(
    await page.evaluate(() => window.__VIEWPORTNANO__.currentRevision()),
    railRevision + 2,
    'Second drag did not create a new revision'
  );
  await page.getByRole('button', { name: 'Undo edit' }).click();
  assert.ok(Math.abs((await getState(page)).params.roughness - initial - normalDelta) < 0.001);
  await page.getByRole('button', { name: 'Undo edit' }).click();
  assert.equal((await getState(page)).params.roughness, initial);
  await rail.dblclick();
  assert.equal((await getState(page)).params.roughness, initial);
  await page.keyboard.down('Shift');
  await page.mouse.move(startX, y);
  await page.mouse.down();
  await page.mouse.move(startX + distance, y, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const fineDelta = (await getState(page)).params.roughness - initial;
  assert.ok(
    Math.abs(fineDelta - normalDelta / 10) < 0.002,
    'Shift drag did not apply fine sensitivity'
  );
  await rail.dblclick();
  await rail.focus();
  await page.keyboard.press('Shift+ArrowRight');
  assert.ok(Math.abs((await getState(page)).params.roughness - initial - 0.001) < 0.00001);
  assert.equal(
    await rail.getAttribute('aria-valuenow'),
    String(Math.round((initial + 0.001) * 1000) / 1000)
  );
  await rail.dblclick();
  await page.keyboard.press('ArrowRight');
  assert.ok(Math.abs((await getState(page)).params.roughness - initial - 0.01) < 0.00001);
  await rail.dblclick();
  assert.equal((await getState(page)).params.roughness, initial);
  report.parameterRail = {
    pressKeptValue: true,
    pausedDragSingleRevision: true,
    separateDragsUndoIndependently: true,
    normalDelta,
    fineDelta,
    keyboardFineStep: 0.001,
  };
  await page.keyboard.press('Escape');
  report.specimen = await verifySpecimenEditor(page, picture);
  console.log('Selected specimen authoring, comparison and snapshot verified');
  await page.locator('[data-act="offline"]').click();
  assert.equal(await page.evaluate(() => window.__VIEWPORTNANO__.offline()), true);
  const before = await getState(page);
  await desktop.setOffline(true);
  await page.getByRole('textbox', { name: 'Scene prompt' }).fill('warmer light and wetter stone');
  await page.getByRole('button', { name: 'Apply scene prompt' }).click();
  await page.waitForFunction(
    (n) => window.__VIEWPORTNANO__.getState().params.lightWarmth > n,
    before.params.lightWarmth
  );
  const after = await getState(page);
  assert.ok(after.params.wetness > before.params.wetness);
  const telemetry = await page.evaluate(() => window.__VIEWPORTNANO__.getAI());
  assert.equal(telemetry?.offline, true);
  assert.equal(telemetry.backend,'local');
  assert.equal(telemetry.speculative,false);
  assert.equal(telemetry.costUSD,0);
  report.offline = telemetry;
  await page.getByRole('button', { name: 'Undo edit' }).click();
  assert.deepEqual(await getState(page), before);
  await page.getByRole('button', { name: 'Redo edit' }).click();
  assert.deepEqual(await getState(page), after);
  await page.locator('[data-act="compare"]').click();
  const divider = page.getByRole('slider', { name: 'Before and after split' });
  await divider.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await divider.getAttribute('aria-valuenow'), '51');
  await page.locator('[data-act="compare"]').click();
  await page.locator('[data-act="shader"]').click();
  const editor = page.getByRole('textbox', { name: 'Shader source' });
  const originalShader = await editor.inputValue();
  assert.ok(originalShader.trim().length);
  const source =
    'vec3 shadeMaterial(vec3 color, vec3 normal, vec3 world, float time) {\n  for (int i=0; i<8; i+=2) { color += vec3(0.002 * float(i)); }\n  return color;\n}';
  assert.notEqual(source, originalShader);
  await editor.fill(source);
  await editor.press('Control+Enter');
  assert.equal(await page.locator('.compile output').textContent(), 'Compiled');
  const revision = await page.evaluate(() => window.__VIEWPORTNANO__.currentRevision());
  const invalid = source.replace('  for (', '  color += missing_material_variable;\n  for (');
  await editor.fill(invalid);
  await editor.press('Meta+Enter');
  assert.equal(await editor.getAttribute('aria-invalid'), 'true');
  assert.match(await page.locator('.compile output').textContent(), /missing_material_variable/);
  const jump = page.getByRole('button', { name: 'Line 2', exact: true });
  assert.equal(await jump.isVisible(), true);
  await editor.press('Home');
  await editor.press('F8');
  const selectedLine = () =>
    editor.evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd).trim());
  assert.equal(await selectedLine(), 'color += missing_material_variable;');
  await editor.press('Home');
  await jump.click();
  assert.equal(await selectedLine(), 'color += missing_material_variable;');
  report.shaderEditor = {
    ctrlEnterCompiled: true,
    metaEnterCompiled: true,
    diagnosticLine: 2,
    f8Navigated: true,
  };
  assert.equal(await page.evaluate(() => window.__VIEWPORTNANO__.getShader()), source);
  assert.equal(await page.evaluate(() => window.__VIEWPORTNANO__.currentRevision()), revision);
  assert.equal(await page.evaluate(() => window.__VIEWPORTNANO__.getMetrics().drawCalls > 0), true);
  await page.keyboard.press('Escape');
  const initialCamera = await readCameraMatrix(page);
  assert.equal(initialCamera?.length, 16);
  await page.mouse.move(930, 560);
  await page.mouse.down();
  await page.mouse.move(1010, 590, { steps: 3 });
  await page.mouse.up();
  await page.mouse.wheel(0, -85);
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  );
  const { buffer: glb } = await saveExport(page, 'glb');
  assert.equal(glb.toString('ascii', 0, 4), 'glTF');
  assert.equal(glb.readUInt32LE(4), 2);
  assert.equal(glb.readUInt32LE(8), glb.length);
  const jsonLength = glb.readUInt32LE(12);
  assert.equal(glb.toString('ascii', 16, 20), 'JSON');
  const manifest = JSON.parse(glb.toString('utf8', 20, 20 + jsonLength));
  assert.ok(manifest.meshes.length && manifest.nodes.length);
  const exportedFactors = specimenFactors(manifest);
  assert.equal(manifest.extras.viewportNano.materialOverrides[0].id, authoredSpecimen.id);
  assert.ok(
    Math.abs(exportedFactors[authoredSpecimen.id].metalness - authoredSpecimen.metalness) < 0.000001
  );
  const cameraNode = manifest.nodes.find((node) => typeof node.camera === 'number');
  assert.ok(cameraNode && cameraNode.mesh === undefined, 'Expected a standalone camera node');
  assert.equal(cameraNode.matrix.length, 16);
  assert.ok(cameraNode.matrix.every(Number.isFinite));
  assert.ok(
    cameraNode.matrix.some((v, i) => Math.abs(v - initialCamera[i]) > 0.01),
    'Export lost the orbit gesture'
  );
  const camera = manifest.cameras[cameraNode.camera],
    projection = camera.perspective;
  assert.equal(camera.type, 'perspective');
  assert.ok(Math.abs(projection.aspectRatio - 1920 / 1080) < 0.015);
  assert.ok(Math.abs(projection.yfov - 2 * Math.atan(1 / 2.12)) < 0.000001);
  assert.ok(projection.znear > 0 && projection.zfar > projection.znear);
  for (const start of [0, 4, 8])
    assert.ok(Math.abs(Math.hypot(...cameraNode.matrix.slice(start, start + 3)) - 1) < 0.000001);
  const beforeHide = await getState(page);
  const lifecycle = await page.evaluate(async () => {
    const qa = window.__VIEWPORTNANO__,
      canvas = document.querySelector('canvas.stage');
    const revision = qa.currentRevision(),
      context = canvas.getContext('webgl2');
    const draw = context.drawArrays,
      own = Object.getOwnPropertyDescriptor(context, 'drawArrays');
    const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    let draws = 0;
    context.drawArrays = function (...args) {
      draws++;
      return draw.apply(this, args);
    };
    try {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      await frames();
      const drawsWhileHidden = draws;
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      await frames();
      return {
        simulation: 'Synthetic persisted pagehide/pageshow',
        sameCanvas: canvas === document.querySelector('canvas.stage'),
        sameContext: canvas.getContext('webgl2') === context,
        sameRevision: revision === qa.currentRevision(),
        drawsWhileHidden,
        drawsAfterResume: draws - drawsWhileHidden,
      };
    } finally {
      if (own) Object.defineProperty(context, 'drawArrays', own);
      else delete context.drawArrays;
    }
  });
  assert.ok(lifecycle.sameCanvas && lifecycle.sameContext && lifecycle.sameRevision);
  assert.equal(lifecycle.drawsWhileHidden, 0);
  assert.ok(lifecycle.drawsAfterResume > 0, 'Renderer did not resume after simulated restoration');
  assert.deepEqual(await getState(page), beforeHide);
  assert.deepEqual(await readCameraMatrix(page), cameraNode.matrix);
  await assertRouting(page, 'only_on_device', true);
  report.pageLifecycle = { ...lifecycle, scenePreserved: true, cameraPreserved: true };

  report.exports.glb = {
    bytes: glb.length,
    nodes: manifest.nodes.length,
    meshes: manifest.meshes.length,
    meshNodes: manifest.nodes.filter((node) => typeof node.mesh === 'number').length,
    camera: {
      aspect: projection.aspectRatio,
      verticalFovRadians: projection.yfov,
      orbitPreserved: true,
    },
  };
  const { buffer: png } = await saveExport(page, 'png');
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  assert.equal(png.readUInt32BE(16), 1920);
  assert.equal(png.readUInt32BE(20), 1080);
  report.exports.png = { bytes: png.length, width: 1920, height: 1080 };
  assert.equal(
    await page.evaluate(() => window.__VIEWPORTNANO__.getMetrics().glError),
    0,
    'WebGL error while comparing, compiling or exporting'
  );
  const { file, buffer: html } = await saveExport(page, 'html');
  assert.ok(html.toString().toLowerCase().includes('<canvas'));
  await page.evaluate(() => window.__VIEWPORTNANO__?.setPaused?.(true));
  const standalone = await desktop.newPage();
  observe(standalone);
  await standalone.goto(pathToFileURL(file).href, { waitUntil: 'load' });
  await standalone.waitForFunction(() => document.querySelector('canvas')?.width > 0);
  await standalone.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  );
  assert.equal(
    await standalone.evaluate(() => !!document.querySelector('canvas').getContext('webgl2')),
    true
  );
  const orbit = await standalone.evaluate(() => window.__VIEWPORTNANO_CAMERA__);
  assert.deepEqual(
    await standalone.evaluate(() => window.__VIEWPORTNANO_SCENE__.materialOverrides),
    [authoredSpecimen]
  );
  assert.equal(orbit.scene, 'lab');
  assert.ok(Number.isFinite(orbit.distance) && orbit.distance > 0);
  assert.ok(Math.abs(orbit.aspect - projection.aspectRatio) < 0.015);
  const backward = [
    Math.sin(orbit.azimuth) * Math.cos(orbit.elevation),
    Math.sin(orbit.elevation),
    Math.cos(orbit.azimuth) * Math.cos(orbit.elevation),
  ];
  backward.forEach((v, i) =>
    assert.ok(
      Math.abs(v - cameraNode.matrix[8 + i]) < 0.000001,
      'Standalone and GLB camera orientations differ'
    )
  );
  report.exports.html = {
    camera: orbit,
    bytes: html.length,
    offline: true,
    quantizedColors: await picture(standalone),
  };
  await standalone.close();
  await page.evaluate(() => window.__VIEWPORTNANO__?.setPaused?.(false));
  await desktop.setOffline(false);
  await page.locator('[data-act="offline"]').click();
  const cancellation = await page.evaluate(async () => {
    const qa = window.__VIEWPORTNANO__;
    const base = qa.getState();
    const revision = qa.currentRevision();
    const telemetry = qa.getAI();
    const saved = localStorage.getItem('viewportnano.scene.v1');
    // A pending test model lets the UI cancel after the speculative pass has rendered.
    let started, finish;
    const modelStarted = new Promise((resolve) => {
      started = resolve;
    });
    const reply = new Promise((resolve) => {
      finish = resolve;
    });
    const original = Object.getOwnPropertyDescriptor(window, 'LanguageModel');
    Object.defineProperty(window, 'LanguageModel', {
      configurable: true,
      value: {
        availability: async () => 'available',
        create: async () => ({
          prompt: async () => {
            started();
            return reply;
          },
          destroy() {},
        }),
      },
    });
    let timeout;
    try {
      const running = qa.runPrompt('build an articulated mech with blue glow');
      await Promise.race([
        modelStarted,
        new Promise((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error('Test model did not receive the in-flight request')),
            10000
          );
        }),
      ]);
      const draftWarmth = Number(
        document.querySelector('[role="slider"][aria-label="Warmth"]').getAttribute('aria-valuenow')
      );
      qa.setOffline(true);
      finish(JSON.stringify({ summary: 'Late edit', params: { fog: 0.95 } }));
      await running;
      return {
        base,
        revision,
        telemetry,
        saved,
        draftWarmth,
        settled: qa.getState(),
        settledRevision: qa.currentRevision(),
        settledTelemetry: qa.getAI(),
        settledSaved: localStorage.getItem('viewportnano.scene.v1'),
      };
    } finally {
      clearTimeout(timeout);
      if (original) Object.defineProperty(window, 'LanguageModel', original);
      else delete window.LanguageModel;
    }
  });
  assert.notEqual(
    cancellation.draftWarmth,
    cancellation.base.params.lightWarmth,
    'Speculative preview never reached the controls'
  );
  assert.deepEqual(
    cancellation.settled,
    cancellation.base,
    'Cancelling retained speculative material changes'
  );
  assert.equal(cancellation.settledRevision, cancellation.revision);
  assert.deepEqual(cancellation.settledTelemetry, cancellation.telemetry);
  assert.equal(cancellation.settledSaved, cancellation.saved);
  report.cancelledPreview = true;
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__VIEWPORTNANO__?.ready);
  assert.deepEqual(
    await getState(page),
    cancellation.base,
    'Reload did not restore the last committed scene'
  );
  await assertRouting(page, 'only_on_device', true);
  assert.equal(await page.locator('iframe[title="Firebase connection"]').count(), 0);
  assert.deepEqual((await getState(page)).materialOverrides, [authoredSpecimen]);
  await page.locator('[data-act="offline"]').click();
  await page.locator('[data-act="inspector"]').click();
  await page.locator('[data-mode="only_in_cloud"]').click();
  await assertRouting(page, 'only_in_cloud', false);
  assert.equal(
    await page.evaluate(() => window.__VIEWPORTNANO__.getShader()),
    source,
    'Reload discarded the manually compiled loop shader'
  );
  await page.evaluate(() => {
    const bad = window.__VIEWPORTNANO__.getState();
    bad.shader =
      'vec3 shadeMaterial(vec3 color, vec3 normal, vec3 world, float time) { return missing_variable; }';
    localStorage.setItem('viewportnano.scene.v1', JSON.stringify(bad));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__VIEWPORTNANO__?.ready);
  assert.equal((await getState(page)).shader, null, 'Invalid stored shader remained canonical');
  await assertRouting(page, 'only_in_cloud', false);
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.getItem('viewportnano.scene.v1')).shader),
    null
  );
  assert.equal(
    await page.evaluate(() => window.__VIEWPORTNANO__.getShader()),
    originalShader,
    'Renderer did not restore the working default shader'
  );
  await page.evaluate(() => {
    localStorage.setItem(
      'viewportnano.routing.v1',
      JSON.stringify({ mode: 'only_in_cloud', offline: 'yes' })
    );
    localStorage.setItem(
      'viewportnano.scene.v1',
      JSON.stringify({
        ...window.__VIEWPORTNANO__.getState(),
        scene: 'alpine',
        structures: false,
      })
    );
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__VIEWPORTNANO__?.ready);
  assert.equal((await getState(page)).scene, 'torii', 'Malformed persistent scene was accepted');
  await assertRouting(page, 'prefer_on_device', false);
  report.routingPersistence = {
    airplaneRestored: true,
    cloudRouteRestored: true,
    malformedPreferenceRejected: true,
  };
  report.persistence = {
    committedSceneRestored: true,
    manualLoopShaderRestored: true,
    invalidSavedShaderRecovered: true,
    malformedSceneRejected: true,
  };
  report.offlineReload = await verifyOfflineReload(page,desktop,report.build.version);
  report.historyNavigation = await verifyHistoryRestore(page);
  report.demandActivity = await verifyDemandActivity(page);
  await desktop.close();
}
async function mobileChecks() {
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  mobile.setDefaultTimeout(120000);
  const phone = await mobile.newPage();
  await boot(phone);
  const small = await sample(phone);
  validateMeasurement(small);
  report.devices.mobile = small;
  console.log('Mobile cold RAF', small.rafFPS, 'settling');
  report.steadyState.mobile = await sampleSteady(phone);
  if (/swiftshader|llvmpipe|software/i.test(small.renderer)) {
    const steady = report.steadyState.mobile;
    assert.ok(steady.settled, 'Software mobile buffer did not settle for the 30-frame measurement');
    assert.ok(
      Math.min(steady.measurement.metrics.width, steady.measurement.metrics.height) >= 220,
      '390×844 software rendering must preserve a shorter buffer edge of at least 220 pixels'
    );
  }
  console.log('Mobile steady sample', JSON.stringify(report.steadyState.mobile));
  await phone.locator('.message').waitFor({ state: 'hidden', timeout: 15000 });
  small.quantizedColors = await picture(phone, 'mobile-390x844.png');
  await phone.locator('[data-scene="alpine"]').tap();
  await phone.waitForFunction(() => window.__VIEWPORTNANO__.getState().scene === 'alpine');
  await phone.locator('.message').waitFor({ state: 'hidden', timeout: 15000 });
  await picture(phone, 'alpine-390x844.png');
  await phone.locator('[data-act="inspector"]').tap();
  assert.equal(await phone.getByRole('slider', { name: 'Roughness' }).isVisible(), true);
  await captureMobileSpecimen(phone, picture);
  console.log('Mobile sampled', JSON.stringify(small));
  await mobile.close();
}
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base)).ok) {
        ready = true;
        break;
      }
    } catch {}
    await wait(100);
  }
  assert.ok(ready, 'Built server never returned its index at ' + base);
  const buildMeta = await (await fetch(new URL('/build-meta.json', base))).json();
  report.build = { version: buildMeta.version, coreGzipBytes: buildMeta.coreGzipBytes };
  await startBrowserPhase(phase);
  const checks = {
    desktop: desktopChecks,
    mobile: mobileChecks,
    'ordinary-timing': async () => { report.localPromptTiming = await verifyOrdinaryTiming(browser, base, boot); },
    'diagnostic-timing': async () => { report.diagnostic = await verifyDiagnosticTiming(browser, base, boot); },
    'controlled-adapter': async () => {
      report.firebaseAdapter = await verifyFirebaseFrame(browser,base,project);
      const fixture = Bun.spawn([process.execPath,join(import.meta.dir,'support/sw-cache-behavior.mjs')], {
        cwd:project, env:{...process.env,VIEWPORT_DIST:join(project,'dist')},stdout:'pipe',stderr:'pipe',
      });
      const [code,text,error]=await Promise.all([fixture.exited,new Response(fixture.stdout).text(),new Response(fixture.stderr).text()]);
      assert.equal(code,0,error||text);
      report.emittedWorker = JSON.parse(text);
      assert.equal(report.emittedWorker.build,report.build.version);
      assert.deepEqual(report.emittedWorker.findings,[]);
      report.offlineResident = await verifyOfflineResident(browser,project,report.build.version, async (observation) => {
        report.offlineResidentObservation = observation;
        await saveReport();
      });
    },
  };
  await checks[phase]();
  assert.deepEqual(errors, [], 'Unexpected console, WebGL or page errors');
  assert.deepEqual(network, [], 'Cold local build requested external network resources');
  report.assertionsPassed = true;
} catch (error) {
  report.failure = String(error);
  throw error;
} finally {
  await closeBrowserPhase();
  if (server) { server.kill(); await server.exited; }
  await rm(temp, { recursive: true, force: true });
  await saveReport();
}
