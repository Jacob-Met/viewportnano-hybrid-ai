import assert from 'node:assert/strict';

const prompt = 'warmer light and wetter stone';
const viewport = { width: 390, height: 844 };

async function observeSubmit(page) {
  await page.getByRole('textbox', { name: 'Scene prompt' }).fill(prompt);
  // Register before Playwright clicks. The application receives the genuine submit event.
  const observation = await page.evaluateHandle(() => {
    const qa = window.__VIEWPORTNANO__;
    return {
      result: new Promise((resolve) => {
        document.querySelector('.command form').addEventListener(
          'submit',
          () => {
            const start = performance.now(),
              before = qa.currentRevision();
            const observer = new MutationObserver(() => {
              if (qa.currentRevision() === before) return;
              observer.disconnect();
              const revisionObserved = performance.now();
              const { latencyMs, backend, offline } = qa.getAI();
              requestAnimationFrame(() => {
                clearTimeout(deadline);
                resolve({
                  submitToRevisionObservedMs: revisionObserved - start,
                  submitToNextRafMs: performance.now() - start,
                  routerLatencyMs: latencyMs,
                  backend,
                  offline,
                  trace: qa.getAITrace(),
                });
              });
            });
            observer.observe(document.querySelector('.revision'), {
              childList: true,
              subtree: true,
              characterData: true,
            });
            const deadline = setTimeout(() => {
              observer.disconnect();
              resolve({ error: 'Timed out waiting for the submitted revision and following RAF' });
            }, 120000);
          },
          { capture: true, once: true }
        );
      }),
    };
  });
  try {
    await page.getByRole('button', { name: 'Apply scene prompt' }).click();
    const sample = await observation.evaluate((observed) => observed.result);
    assert.ok(!sample.error, sample.error);
    assert.ok(sample.submitToNextRafMs >= sample.submitToRevisionObservedMs);
    assert.ok(sample.routerLatencyMs >= 0 && sample.offline);
    return sample;
  } finally {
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
      if (diagnostics) {
        assert.ok(sample.trace);
        assert.equal(sample.trace.elapsedMs, sample.routerLatencyMs);
        assert.equal(sample.trace.backend, sample.backend);
        if (!nativeModelAPIPresent) assert.equal(sample.trace.readiness, 'absent');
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

export async function verifyLocalTiming(browser, base, boot) {
  const ordinary = await timedPage(browser, base, boot, false);
  const diagnostic = await timedPage(browser, base, boot, true);
  return {
    viewport,
    prompt,
    firstEdit: ordinary.samples[0],
    repeatedEdits: ordinary.samples.slice(1),
    nativeModelAPIPresent: ordinary.nativeModelAPIPresent,
    diagnostic: {
      nativeModelAPIPresent: diagnostic.nativeModelAPIPresent,
      sample: diagnostic.samples[0],
    },
  };
}
