import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

// Run after build in the browser verification suite. It uses a fresh browser
// profile and routes every external request to an in-process fixture.
export async function verifyFirebaseFrame(browser, baseURL, project) {
  const origin = new URL(baseURL).origin;
  const filename = (await readdir(join(project, 'dist', 'chunks'))).find((n) =>
    /^frame-[\w-]+\.js$/.test(n)
  );
  assert.ok(filename, 'built Firebase frame adapter');
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const cloudRequests = [];
  const text = JSON.stringify({ summary: 'Controlled fixture', params: { fog: 0.42 } });
  const headers = {
    'access-control-allow-origin': origin,
    'access-control-allow-credentials': 'true',
    'cross-origin-resource-policy': 'cross-origin',
    'access-control-allow-headers': '*',
  };
  try {
    await context.route('**/*', async (route) => {
      const { hostname, pathname, origin: requestOrigin } = new URL(route.request().url());
      if (requestOrigin === origin) {
        if (pathname === '/fixture-host.html')
          return route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><title>Adapter verification</title>',
          });
        return route.continue();
      }
      if (route.request().method() === 'OPTIONS')
        return route.fulfill({
          status: 204,
          headers: {
            ...headers,
            'access-control-allow-methods': 'POST,GET,OPTIONS',
            'access-control-allow-headers':
              route.request().headers()['access-control-request-headers'] ?? '*',
          },
        });
      if (hostname === 'firebaseappcheck.googleapis.com')
        return route.fulfill({ headers, json: { token: 'fixture-attestation', ttl: '3600s' } });
      if (hostname === 'firebaseinstallations.googleapis.com')
        return route.fulfill({
          headers,
          json: {
            fid: 'c123456789012345678901',
            refreshToken: 'fixture',
            authToken: { token: 'fixture', expiresIn: '3600s' },
          },
        });
      if (hostname === 'firebaseremoteconfig.googleapis.com')
        return route.fulfill({
          headers,
          json: { state: 'UPDATE', entries: { complex_prompt_chars: '150' } },
        });
      if (hostname === 'firebasevertexai.googleapis.com') {
        cloudRequests.push(pathname);
        return route.fulfill({
          headers,
          contentType: 'text/event-stream',
          body:
            'data: ' +
            JSON.stringify({
              candidates: [
                { index: 0, content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' },
              ],
              usageMetadata: { promptTokenCount: 19, candidatesTokenCount: 7, totalTokenCount: 26 },
            }) +
            '\n\n',
        });
      }
      return route.abort('blockedbyclient');
    });
    await context.addInitScript(
      ({ text }) => {
        Object.defineProperty(window, 'LanguageModel', {
          configurable: true,
          value: {
            availability: async () => 'available',
            create: async () => ({
              destroy() {},
              promptStreaming: () =>
                new ReadableStream({
                  start(c) {
                    c.enqueue(text);
                    c.close();
                  },
                }),
            }),
          },
        });
      },
      { text }
    );
    const page = await context.newPage();
    await page.goto(origin + '/fixture-host.html');
    const result = await page.evaluate(
      async ({ filename }) => {
        const { createCloudFrame } = await import('/chunks/' + filename);
        const config = {
          apiKey: 'controlled-fixture',
          appId: '1:123456789012:web:1234567890123456789012',
          projectId: 'viewport-fixture',
          appCheckDebugToken: 'fixture-debug-token',
        };
        let closed = 0;
        const frame = createCloudFrame(
          config,
          () => {},
          () => closed++
        );
        try {
          const device = await frame.infer(
            'prefer_on_device',
            'fixture',
            new AbortController().signal
          );
          const cloud = await frame.infer('only_in_cloud', 'fixture', new AbortController().signal);
          await frame.close();
          return { device, cloud, closed, framePresent: !!document.querySelector('iframe') };
        } finally {
          await frame.close();
        }
      },
      { filename }
    );
    assert.equal(result.device.backend, 'firebase-device');
    assert.equal(result.cloud.backend, 'firebase-cloud');
    assert.equal(result.device.text, text);
    assert.equal(result.cloud.text, text);
    assert.equal(result.cloud.inputTokens, 19);
    assert.equal(result.cloud.outputTokens, 7);
    assert.equal(result.closed, 1);
    assert.equal(result.framePresent, false);
    assert.equal(cloudRequests.length, 1);
    return {
      fixture: true,
      device: result.device.backend,
      cloud: result.cloud.backend,
      cloudRequests: cloudRequests.length,
    };
  } finally {
    await context.close();
  }
}
