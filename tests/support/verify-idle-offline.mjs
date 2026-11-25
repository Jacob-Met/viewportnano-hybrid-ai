import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { idleShots } from './phase-receipts.mjs';
import { createHash } from 'node:crypto';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { validateViewportOpacity } from './viewport-opacity.mjs';
async function idle(page) {
  await page.waitForFunction(() => window.__VIEWPORTNANO__.getMetrics().activity === 'idle');
  return page.evaluate(() => window.__VIEWPORTNANO__.getMetrics().submittedFrames);
}
function regionDigest(bytes, rect) {
  const image = PNG.sync.read(bytes),
    hash = createHash('sha256');
  const left = Math.ceil(rect.x) + 4,
    right = Math.floor(rect.x + rect.width) - 4;
  const top = Math.ceil(rect.y) + 4,
    bottom = Math.floor(rect.y + rect.height) - 4;
  assert.ok(
    left >= 0 && right <= image.width && bottom <= image.height && right > left && bottom > top
  );
  for (let y = top; y < bottom; y++)
    hash.update(image.data.subarray(4 * (y * image.width + left), 4 * (y * image.width + right)));
  return hash.digest('hex');
}
export async function verifyIdleUncover(page, boundary, attemptDirectory) {
  // Observe natural presentation, without an engine pause, forced frame or GPU readback.
  const inspector = page.locator('.panel'),
    toggle = page.locator('[data-act="inspector"]');
  assert.equal(await inspector.isVisible(), false);
  const initial = await idle(page);
  const captures = [];
  async function capture(name) {
    boundary({ step: 'capture-start', name });
    let cdp;
    try {
      cdp = await page.context().newCDPSession(page);
      const { data } = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        fromSurface: false,
        captureBeyondViewport: false,
        optimizeForSpeed: true,
      });
      const bytes = Buffer.from(data, 'base64');
      await writeFile(join(attemptDirectory, name), bytes);
      captures.push({ file: name, opacity: validateViewportOpacity(bytes, name) });
      return bytes;
    } finally {
      if (cdp) await cdp.detach();
      boundary({ step: 'capture-end', name });
    }
  }
  const before = await capture(idleShots[0]);
  await toggle.click();
  assert.equal(await inspector.isVisible(), true);
  const bounds = await inspector.boundingBox();
  assert.ok(bounds);
  await page.waitForFunction(()=>document.querySelector('.metric').textContent.startsWith('IDLE') &&
    document.querySelector('[data-stat="submitted"]').textContent===window.__VIEWPORTNANO__.getMetrics().submittedFrames.toLocaleString('en-US'));
  const opened = await idle(page);
  assert.equal(opened, initial);
  await toggle.click();
  await inspector.waitFor({ state: 'hidden' });
  await page.evaluate(async () => {
    for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
  });
  const restored = await capture(idleShots[1]);
  const final = await idle(page);
  assert.equal(final, initial, 'DOM interaction submitted a WebGL frame');
  const initialHash = regionDigest(before, bounds),
    finalHash = regionDigest(restored, bounds);
  assert.equal(finalHash, initialHash, 'Newly uncovered Lab pixels changed while idle');
  return { activity: 'idle', initial, opened, final, captures, region: bounds, initialHash, finalHash };
}
export async function verifyOfflineReload(page, context, version) {
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  const scope = await page.evaluate(async (version) => {
    const registration = await navigator.serviceWorker.ready,
      cache = 'viewportnano-' + version;
    if (!(await caches.has(cache))) throw Error('Installed service-worker cache missing: ' + cache);
    return { cache, script: registration.active.scriptURL, scope: registration.scope };
  }, version);
  const current = await page.evaluate(() => {
    const qa = window.__VIEWPORTNANO__;
    qa.setScene('lab');
    qa.setOffline(true);
    window.__qaPriorRealm = true;
    return { state: qa.getState(), mode: qa.mode() };
  });
  const cdp = await context.newCDPSession(page);
  try {
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await context.setOffline(true);
    const navigation = await page.reload({ waitUntil: 'load' });
    assert.ok(
      navigation?.ok() && navigation.fromServiceWorker(),
      'Offline reload missed the service worker'
    );
    await page.waitForFunction(
      () => window.__VIEWPORTNANO__?.ready && window.__VIEWPORTNANO__.getMetrics().drawCalls > 0
    );
    const after = await page.evaluate(() => {
      const q = window.__VIEWPORTNANO__;
      return {
        state: q.getState(),
        mode: q.mode(),
        offline: q.offline(),
        oldRealm: !!window.__qaPriorRealm,
        gl: q.getMetrics().glError,
      };
    });
    assert.deepEqual(after.state, current.state);
    assert.equal(after.mode, current.mode);
    assert.equal(after.offline, true);
    assert.equal(after.oldRealm, false);
    assert.equal(after.gl, 0);
    const revision = await page.evaluate(() => window.__VIEWPORTNANO__.currentRevision());
    await page.getByRole('textbox', { name: 'Scene prompt' }).fill('warmer light and wetter stone');
    await page.getByRole('button', { name: 'Apply scene prompt' }).click();
    await page.waitForFunction(
      (old) => window.__VIEWPORTNANO__.currentRevision() !== old,
      revision
    );
    const edited = await page.evaluate(() => ({
      state: window.__VIEWPORTNANO__.getState(),
      telemetry: window.__VIEWPORTNANO__.getAI(),
    }));
    assert.ok(
      edited.state.params.lightWarmth > after.state.params.lightWarmth &&
        edited.state.params.wetness > after.state.params.wetness
    );
    assert.equal(edited.telemetry.backend, 'local');
    assert.equal(edited.telemetry.offline, true);
    const query = await page.goto(new URL('/?diagnostics=1', page.url()).href, {
      waitUntil: 'load',
    });
    assert.ok(
      query?.ok() && query.fromServiceWorker(),
      'Offline diagnostic navigation missed the active worker'
    );
    await page.waitForFunction(() => window.__VIEWPORTNANO__?.ready);
    assert.deepEqual(await page.evaluate(() => window.__VIEWPORTNANO__.getState()), edited.state);
    return {
      ...scope,
      fromServiceWorker: true,
      queryFromServiceWorker: true,
      freshRealm: true,
      backend: edited.telemetry.backend,
      scene: edited.state.scene,
    };
  } finally {
    await context.setOffline(false);
    await cdp.detach();
  }
}

export async function verifyHistoryRestore(page) {
  // Count only a trusted persisted pageshow in the same JS realm as real BFCache use.
  const record = () =>
    window.addEventListener(
      'pageshow',
      (event) => {
        window.__qaHistoryShow = { persisted: event.persisted, trusted: event.isTrusted };
      },
      { once: true }
    );
  await page.addInitScript(record);
  await page.evaluate(record);
  const token = await page.evaluate(() => {
    window.__VIEWPORTNANO__.setPaused(true);
    window.__qaHistoryToken = crypto.randomUUID();
    return window.__qaHistoryToken;
  });
  await page.goto(new URL('/favicon.svg', page.url()).href, { waitUntil: 'load' });
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForFunction(() => window.__VIEWPORTNANO__?.ready && !!window.__qaHistoryShow);
  try {
    const observation = await page.evaluate(async () => {
      const q = window.__VIEWPORTNANO__,
        before = q.getMetrics().submittedFrames;
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      const { submittedFrames, activity } = q.getMetrics();
      return {
        event: window.__qaHistoryShow,
        token: window.__qaHistoryToken ?? null,
        before,
        after: submittedFrames,
        activity,
        navigationType: performance.getEntriesByType('navigation')[0]?.type ?? null,
      };
    });
    assert.equal(observation.event.trusted, true);
    if (!observation.event.persisted) {
      assert.notEqual(observation.token, token);
      return {
        available: false,
        reason: 'History navigation created a fresh document; no persisted pageshow observed',
        event: observation.event,
        navigationType: observation.navigationType,
      };
    }
    assert.equal(observation.token, token);
    assert.equal(observation.activity, 'paused');
    assert.equal(observation.before, observation.after);
    return {
      available: true,
      retainedExplicitPause: true,
      initial: observation.before,
      final: observation.after,
      event: observation.event,
    };
  } finally {
    await page.evaluate(() => window.__VIEWPORTNANO__.setPaused(false));
  }
}

export async function verifyDemandActivity(page) {
  const controls = page.locator('[data-act="inspector"]'),
    rotate = page.locator('[data-act="rotate"]');
  const initial = await idle(page);
  await controls.click();
  await rotate.click();
  const start = await page.evaluate(() => window.__VIEWPORTNANO__.getMetrics().submittedFrames);
  await page.waitForFunction(
    (n) => window.__VIEWPORTNANO__.getMetrics().submittedFrames >= n + 3,
    start
  );
  assert.equal(await page.evaluate(() => window.__VIEWPORTNANO__.getMetrics().activity), 'active');
  await rotate.click();
  await controls.click();
  const end = await idle(page),
    box = await page.locator('canvas.stage').boundingBox();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.43, box.y + box.height * 0.37, { steps: 3 });
  await page.mouse.up();
  await page.waitForFunction((n) => window.__VIEWPORTNANO__.getMetrics().submittedFrames > n, end);
  const afterOrbit = await idle(page);
  return { scene: 'lab', initial, autoRotateSubmitted: end - start, afterOrbit };
}
