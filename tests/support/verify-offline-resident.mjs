import assert from 'node:assert/strict';
import { resolve, posix } from 'node:path';

// Bun may preload static dependencies alongside a dynamic import even when the
// adapter itself never loads. Only absent assets in that precise closure qualify.
export async function optionalStaticModules(dist, meta, adapter) {
  const assets = new Set(meta.assets.map(({ file }) => file));
  const required = new Set(meta.coreAssets);
  const scanner = new Bun.Transpiler({ loader: 'js' });
  const modules = new Set([adapter]);
  for (const file of modules) {
    assert.ok(assets.has(file) && !required.has(file), 'Expected emitted non-core module ' + file);
    const source = await Bun.file(resolve(dist, file)).text();
    for (const item of scanner.scanImports(source)) {
      if (item.kind !== 'import-statement') continue;
      assert.ok(item.path.startsWith('.'), 'Expected bundled relative import ' + item.path);
      const dependency = posix.normalize(posix.join(posix.dirname(file), item.path));
      assert.ok(assets.has(dependency), 'Unknown emitted dependency ' + dependency);
      if (!required.has(dependency)) modules.add(dependency);
    }
  }
  return [...modules].sort();
}

// For tests/support integration: await verifyOfflineResident(browser, project, buildMeta.version).
// The server is owned by this fixture and serves the actual built files. Closing
// its socket before reload prevents a worker from reaching an online origin
// even on Chromium versions where offline emulation is scoped to page targets.
export async function verifyOfflineResident(browser, project, expectedBuild, saveObservation) {
  const dist = resolve(project, 'dist');
  const meta = await Bun.file(resolve(dist, 'build-meta.json')).json();
  assert.equal(typeof expectedBuild, 'string', 'expected pinned build version');
  assert.equal(meta.version, expectedBuild, 'fixture must use supervised build');
  const paths = new Set(meta.assets.map(({ file }) => file));
  const adapters = [...paths].filter((file) => /^chunks\/inference-[\w-]+\.js$/.test(file));
  assert.equal(adapters.length, 1, 'unique emitted Firebase inference adapter');
  const adapter = adapters[0];
  assert.ok(!meta.coreAssets.includes(adapter), 'offline check requires a non-core adapter');
  const scanner = new Bun.Transpiler({ loader: 'js' });
  const importers = [];
  for (const core of meta.coreAssets.filter((path) => path.endsWith('.js') && path !== 'sw.js')) {
    const source = await Bun.file(resolve(dist, core)).text();
    if (
      scanner
        .scanImports(source)
        .some(
          (item) =>
            item.kind === 'dynamic-import' &&
            posix.normalize(posix.join(posix.dirname(core), item.path)) === adapter
        )
    )
      importers.push(core);
  }
  assert.equal(
    importers.length,
    1,
    'expected unique core bundle that dynamically imports the emitted adapter'
  );
  const [importer] = importers;
  const optionalModules = await optionalStaticModules(dist, meta, adapter);
  paths.add('build-meta.json');
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch(req) {
      const pathname = new URL(req.url).pathname;
      const key = pathname === '/' ? 'index.html' : pathname.slice(1);
      if (req.method !== 'GET' || !paths.has(key))
        return new Response('Not found', { status: 404 });
      const file = Bun.file(resolve(dist, key));
      const types = {
        js: 'text/javascript',
        css: 'text/css',
        html: 'text/html',
        json: 'application/json',
        webmanifest: 'application/manifest+json',
        svg: 'image/svg+xml',
      };
      return new Response(file, {
        headers: {
          'Content-Type': types[key.split('.').at(-1)] ?? 'application/octet-stream',
          'Cache-Control': 'no-cache',
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'credentialless',
        },
      });
    },
  });
  const origin = server.url.origin,
    cacheName = 'viewportnano-' + meta.version;
  let context,
    stopped = false;
  const command = 'make the light warmer'; // Supported fallback, outside the exact scene-control grammar.
  const chosenWarmth = 0.731;
  const external = [],
    adapterRequests = [],
    adapterFailures = [],
    runtimeRequests = [],
    pageErrors = [],
    consoleErrors = [],
    failedRequests = [];
  const allowedURLs = new Set(optionalModules.map((file) => new URL('/' + file, origin).href));
  const optionalRequests = [];
  let modulepreloads = [];
  let commandSubmitted = false;
  let subframes = 0;
  const observedOrder = [];
  try {
    context = await browser.newContext({
      serviceWorkers: 'allow',
      viewport: { width: 800, height: 600 },
    });
    context.setDefaultTimeout(60000);
    context.on('request', (request) => {
      const url = new URL(request.url());
      if (/^https?:$/.test(url.protocol) && url.origin !== origin) external.push(url.origin);
      if (url.origin === origin && url.pathname === '/firebase-runtime.html')
        runtimeRequests.push(url.pathname);
    });
    await context.route(
      (url) => /^https?:$/.test(url.protocol) && url.origin !== origin,
      (route) => route.abort()
    );
    await context.addInitScript(
      ({ origin, command, chosenWarmth }) => {
        if (location.origin !== origin || window !== window.top) return;
        // Fixture-only immutable getter keeps the exact shipped shell and JS bytes
        // intact; the shell's ordinary config assignment cannot replace these inert values.
        const config = Object.freeze({
          apiKey: 'fixture',
          appId: 'fixture',
          projectId: 'fixture',
          appCheckSiteKey: 'fixture',
        });
        Object.defineProperty(window, '__FIREBASE_CONFIG__', {
          get: () => config,
          set: () => {},
          configurable: true,
        });
        if (localStorage.getItem('viewportnano.routing.v1') === null) {
          localStorage.setItem(
            'viewportnano.routing.v1',
            JSON.stringify({ mode: 'only_on_device', offline: true })
          );
        }
        const observed = {
          availability: 0,
          creates: 0,
          prompts: 0,
          destroys: 0,
          receivedCommand: false,
        };
        window.__offlineResidentFixture = observed;
        Object.defineProperty(window, 'LanguageModel', {
          configurable: true,
          value: {
            async availability() {
              observed.availability++;
              return 'available';
            },
            async create({ signal }) {
              signal.throwIfAborted();
              observed.creates++;
              await window.__offlineResidentEvent('native-create');
              return {
                async prompt(input, { signal }) {
                  signal.throwIfAborted();
                  observed.prompts++;
                  observed.receivedCommand = input.includes(command);
                  await window.__offlineResidentEvent('native-prompt');
                  return JSON.stringify({
                    summary: 'Controlled native warmth',
                    params: { lightWarmth: chosenWarmth },
                  });
                },
                destroy() {
                  observed.destroys++;
                },
              };
            },
          },
        });
      },
      { origin, command, chosenWarmth }
    );
    const page = await context.newPage();
    await page.exposeBinding('__offlineResidentEvent', ({ frame }, event) => {
      assert.equal(frame, page.mainFrame());
      assert.equal(
        adapterFailures.length,
        1,
        'expected observed adapter failure before native fixture succeeds'
      );
      observedOrder.push(event);
    });
    const adapterURL = new URL('/' + adapter, origin).href;
    const isAdapter = (req) => req.url() === adapterURL;
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error')
        consoleErrors.push({ text: message.text(), location: message.location() });
    });
    page.on('request', (req) => {
      if (allowedURLs.has(req.url())) optionalRequests.push({url: req.url(), duringCommand: commandSubmitted});
      if (isAdapter(req)) {
        adapterRequests.push(req.url());
        observedOrder.push('module-request');
      }
    });
    page.on('requestfailed', (req) => {
      failedRequests.push({ url: req.url(), error: req.failure()?.errorText ?? 'unknown failure', duringCommand: commandSubmitted });
      if (isAdapter(req)) {
        adapterFailures.push(req.failure()?.errorText ?? 'unknown failure');
        observedOrder.push('module-failed');
      }
    });
    page.on('frameattached', (frame) => {
      if (frame.parentFrame()) subframes++;
    });
    const ready = () =>
      page.waitForFunction(
        () =>
          window.__VIEWPORTNANO__?.mode() === 'only_on_device' && window.__VIEWPORTNANO__?.offline()
      );
    const cached = () =>
      page.evaluate(
        async ({ cacheName, adapter }) => {
          if (!(await caches.keys()).includes(cacheName))
            throw Error('Expected active build cache ' + cacheName);
          const cache = await caches.open(cacheName);
          return {
            index: Boolean(await cache.match('/index.html')),
            core: Boolean(await cache.match('/main.js')),
            adapter: Boolean(await cache.match('/' + adapter)),
            frame: Boolean(await cache.match('/firebase-runtime.html')),
          };
        },
        { cacheName, adapter }
      );
    await page.goto(origin + '/?diagnostics=1', { waitUntil: 'load' });
    await ready();
    await page.evaluate(() => window.__VIEWPORTNANO__.setPaused(true));
    await page.waitForFunction(() =>
      Boolean(navigator.serviceWorker.controller?.scriptURL.endsWith('/sw.js'))
    );
    const installed = await cached();
    assert.deepEqual(installed, { index: true, core: true, adapter: false, frame: false });
    assert.equal(adapterRequests.length, 0, 'fresh context must not prewarm adapter');
    const stateBeforeReload = await page.evaluate(() => window.__VIEWPORTNANO__.getState());
    await context.setOffline(true);
    await server.stop(true);
    stopped = true;
    const navigation = await page.reload({ waitUntil: 'load' });
    assert.equal(navigation?.fromServiceWorker(), true, 'actual offline shell navigation');
    await ready();
    await page.evaluate(() => window.__VIEWPORTNANO__.setPaused(true));
    const start = await page.evaluate(() => ({
      revision: window.__VIEWPORTNANO__.currentRevision(),
      state: window.__VIEWPORTNANO__.getState(),
      isControlled: Boolean(navigator.serviceWorker.controller),
      online: navigator.onLine,
      configured: globalThis.__FIREBASE_CONFIG__.projectId,
    }));
    assert.equal(start.configured, 'fixture');
    assert.equal(start.online, false);
    assert.equal(start.isControlled, true);
    assert.deepEqual(start.state, stateBeforeReload);
    assert.deepEqual(await cached(), installed);
    await page.getByRole('textbox', { name: 'Scene prompt' }).fill(command);
    assert.deepEqual(optionalRequests, [], 'No optional module request before the command');
    assert.deepEqual(failedRequests, [], 'No failed request before the command');
    const cachedOptional = await page.evaluate(async ({cacheName, modules}) => {
      const cache = await caches.open(cacheName);
      const found = [];
      for (const file of modules) if (await cache.match('/' + file)) found.push(file);
      return found;
    }, {cacheName, modules: optionalModules});
    assert.deepEqual(cachedOptional, [], 'Offline fixture requires cold optional modules');
    commandSubmitted = true;
    await page.getByRole('button', { name: 'Apply scene prompt' }).click();
    await page.waitForFunction(
      (r) => window.__VIEWPORTNANO__.currentRevision() > r,
      start.revision
    );
    const result = await page.evaluate(() => ({
      revision: window.__VIEWPORTNANO__.currentRevision(),
      state: window.__VIEWPORTNANO__.getState(),
      telemetry: window.__VIEWPORTNANO__.getAI(),
      trace: window.__VIEWPORTNANO__.getAITrace(),
      native: window.__offlineResidentFixture,
      frames: document.querySelectorAll('iframe').length,
    }));
    assert.equal(result.revision, start.revision + 1);
    assert.deepEqual(result.state, {
      ...start.state,
      params: { ...start.state.params, lightWarmth: chosenWarmth },
    });
    assert.equal(result.telemetry.backend, 'browser');
    assert.equal(result.telemetry.offline, true);
    assert.equal(result.telemetry.speculative, false);
    assert.equal(result.telemetry.costUSD, 0);
    assert.equal(result.telemetry.inputTokens, null);
    assert.equal(result.telemetry.outputTokens, null);
    assert.equal(result.trace.backend, 'browser');
    assert.equal(result.trace.resident, true);
    assert.equal(result.trace.elapsedMs, result.telemetry.latencyMs);
    assert.ok(result.trace.phases.some((p) => p.name === 'adapter-request'));
    assert.ok(!result.trace.phases.some((p) => p.name === 'repair-request'));
    assert.equal(result.native.creates, 1);
    assert.equal(result.native.prompts, 1);
    assert.equal(result.native.destroys, 1);
    assert.equal(result.native.receivedCommand, true);
    assert.equal(adapterRequests.length, 1, 'the app actually requested its emitted adapter');
    assert.equal(
      adapterFailures.length,
      1,
      'browser must observe the real missing module request failing'
    );
    assert.deepEqual(observedOrder, [
      'module-request',
      'module-failed',
      'native-create',
      'native-prompt',
    ]);
    assert.equal(subframes, 0);
    assert.equal(result.frames, 0);
    assert.deepEqual(runtimeRequests, []);
    assert.deepEqual(external, []);
    assert.deepEqual(await cached(), installed);
    modulepreloads = await page.locator('link[rel="modulepreload"]').evaluateAll(links => links.map(link => link.href));
    await page.close();
    assert.deepEqual(pageErrors, [], 'Uncaught exception in controlled offline fixture');
    assert.equal(new Set(failedRequests.map(failure => failure.url)).size, failedRequests.length,
      'Expected at most one failed request per cold optional module');
    for (const failure of failedRequests) {
      assert.ok(failure.duringCommand && allowedURLs.has(failure.url),
        'Unexpected failed resource ' + JSON.stringify(failure));
      if (failure.url !== adapterURL)
        assert.ok(modulepreloads.includes(failure.url), 'Missing emitted modulepreload for ' + failure.url);
      assert.match(failure.error, /^net::ERR_[A-Z0-9_]+$/);
    }
    assert.deepEqual(
      consoleErrors.filter((entry) => !failedRequests.some((failure) =>
        failure.url === entry.location.url && entry.text === 'Failed to load resource: ' + failure.error)),
      [],
      'Unexpected console error in controlled offline fixture'
    );
    return {
      fixture: true,
      optionalModules,
      optionalRequests,
      modulepreloads,
      pageErrors,
      consoleErrors,
      failedRequests,
      build: meta.version,
      importer,
      adapter,
      observedOrder,
      installed,
      offlineReloadFromWorker: true,
      originServerStopped: true,
      moduleFailures: adapterFailures,
      command,
      acceptedWarmth: result.state.params.lightWarmth,
      revisionDelta: result.revision - start.revision,
      backend: result.telemetry.backend,
      provider: 'controlled resident LanguageModel fixture',
      native: result.native,
      externalRequests: external.length,
      cloudFrames: subframes,
    };
  } finally {
    try {
      if (!stopped) await server.stop(true);
    } finally {
      try {
        await context?.close();
      } finally {
        await saveObservation?.({ optionalModules, optionalRequests, modulepreloads, pageErrors, consoleErrors, failedRequests, adapterRequests, observedOrder });
      }
    }
  }
}
