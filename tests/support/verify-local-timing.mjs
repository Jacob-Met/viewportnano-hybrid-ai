import assert from 'node:assert/strict';

const prompt = 'warmer light and wetter stone';
const viewport = { width: 390, height: 844 };

// Playwright serializes this function into the page. Keep its dependencies browser-native.
export function observeRevision(timeoutMs) {
  const qa = window.__VIEWPORTNANO__;
  const form = document.querySelector('.command form');
  let resolve, start, before, frame;
  const result = new Promise((done) => {
    resolve = done;
  });
  function finish(sample) {
    clearTimeout(deadline);
    form.removeEventListener('submit', submitted, true);
    observer.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
    resolve(sample);
  }
  function submitted() {
    start = performance.now();
    before = qa.currentRevision();
    observer.observe(document.querySelector('.revision'), {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }
  const observer = new MutationObserver(() => {
    if (qa.currentRevision() === before) return;
    observer.disconnect();
    const revisionObserved = performance.now();
    const { latencyMs, backend, offline } = qa.getAI();
    const trace = qa.getAITrace();
    frame = requestAnimationFrame(() =>
      finish({
        submitToRevisionObservedMs: revisionObserved - start,
        submitToNextRafMs: performance.now() - start,
        routerLatencyMs: latencyMs,
        backend,
        offline,
        trace,
      })
    );
  });
  const deadline = setTimeout(
    () =>
      finish({
        error:
          start === undefined
            ? 'Timed out waiting for form submission'
            : 'Timed out waiting for revision observation and the following RAF',
      }),
    timeoutMs
  );
  form.addEventListener('submit', submitted, { capture: true, once: true });
  return { result, cancel: () => finish({ error: 'Observation cancelled' }) };
}

async function observeSubmit(page) {
  await page.getByRole('textbox', { name: 'Scene prompt' }).fill(prompt);
  const observation = await page.evaluateHandle(observeRevision, 120000);
  try {
    await page.getByRole('button', { name: 'Apply scene prompt' }).click();
    const sample = await observation.evaluate((observed) => observed.result);
    assert.ok(!sample.error, sample.error);
    assert.ok(sample.submitToNextRafMs >= sample.submitToRevisionObservedMs);
    assert.ok(sample.routerLatencyMs >= 0 && sample.offline);
    return sample;
  } finally {
    await observation.evaluate((observed) => observed.cancel()).catch(() => {});
    await observation.dispose();
  }
}

async function timedPage(browser, base, boot, diagnostics) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  context.setDefaultTimeout(120000);
  try {
    const page = await context.newPage();
    const url = new URL(base);
    if (diagnostics) url.searchParams.set('diagnostics', '1');
    await boot(page, url.href);
    await page.locator('[data-act="offline"]').click();
    await context.setOffline(true);
    const baseline = await page.evaluate(() => window.__VIEWPORTNANO__.getState());
    const nativeModelAPIPresent = await page.evaluate(() => Boolean(globalThis.LanguageModel));
    const samples = [];
    for (let i = 0; i < (diagnostics ? 1 : 5); i++) {
      const sample = await observeSubmit(page);
      const current = await page.evaluate(() => window.__VIEWPORTNANO__.getState());
      assert.ok(
        current.params.lightWarmth > baseline.params.lightWarmth &&
          current.params.wetness > baseline.params.wetness
      );
      assert.equal(sample.backend,'local');
      if (diagnostics) {
        assert.ok(sample.trace);
        assert.equal(sample.trace.elapsedMs, sample.routerLatencyMs);
        assert.equal(sample.trace.backend, sample.backend);
        const detached = await page.evaluate(() => {
          const qa = window.__VIEWPORTNANO__;
          const original = JSON.stringify(qa.getAITrace()),
            copy = qa.getAITrace();
          copy.runId = -1;
          if (copy.phases.length) copy.phases[0].name = 'changed by caller';
          return JSON.stringify(qa.getAITrace()) === original && copy.runId === -1;
        });
        assert.equal(detached, true, 'Diagnostic callers could modify stored trace history');
        assert.equal(sample.trace.readiness,'skipped');
        assert.equal(sample.trace.resident,null);
        assert.deepEqual(sample.trace.phases.map(phase=>phase.name),['selection','local-compile']);
      } else assert.equal(sample.trace, null);
      samples.push(sample);
      await page.getByRole('button', { name: 'Undo edit' }).click();
      assert.deepEqual(await page.evaluate(() => window.__VIEWPORTNANO__.getState()), baseline);
    }
    return { nativeModelAPIPresent, samples };
  } finally {
    await context.close();
  }
}

export async function verifyOrdinaryTiming(browser, base, boot) {
  const ordinary = await timedPage(browser, base, boot, false);
  return {
    viewport,
    prompt,
    firstEdit: ordinary.samples[0],
    repeatedEdits: ordinary.samples.slice(1),
    nativeModelAPIPresent: ordinary.nativeModelAPIPresent,
  };
}

export async function verifyDiagnosticTiming(browser, base, boot) {
  const diagnostic = await timedPage(browser, base, boot, true);
  return { nativeModelAPIPresent: diagnostic.nativeModelAPIPresent, sample: diagnostic.samples[0] };
}
