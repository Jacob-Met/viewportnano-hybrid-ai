import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile, readdir, realpath, rename, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

export const phases = [
  'desktop',
  'mobile',
  'ordinary-timing',
  'diagnostic-timing',
  'controlled-adapter',
];
export const desktopShots = ['desktop', 'reactor', 'alpine', 'lab', 'selected-material'].map(
  (n) => n + '-1920x1080.png',
);
export const idleShots = ['idle-before-inspector.png', 'idle-after-inspector.png'];
export const mobileShots = ['mobile-390x844.png', 'alpine-390x844.png', 'selected-material-390x844.png'];
export function phaseFiles(phase) {
  if (phase === 'desktop')
    return [...desktopShots, ...idleShots, 'standalone-viewport.png', 'scene.png', 'scene.glb', 'scene.html'];
  if (phase === 'mobile') return mobileShots;
  return [];
}

export const readJSON = async (path) => JSON.parse(await readFile(path, 'utf8'));
export async function writeJSON(path, value) {
  const temp = path + '.tmp';
  await writeFile(temp, JSON.stringify(value, null, 2) + '\n');
  await rename(temp, path);
}
const hash = (value) => createHash('sha256').update(value).digest('hex');
async function fileHash(file) {
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(file)) digest.update(chunk);
  return digest.digest('hex');
}
async function paths(root, sub) {
  const name = join(root, sub);
  if (!(await lstat(name)).isDirectory()) return [sub];
  const list = [];
  for (const child of (await readdir(name)).sort())
    list.push(...(await paths(root, join(sub, child))));
  return list;
}
async function tree(root, inputs, localURL) {
  const entries = [];
  for (const input of inputs) {
    for (const path of await paths(root, input)) {
      const digest = await fileHash(join(root, path));
      if (localURL) {
        const response = await fetch(new URL('/' + path, localURL));
        assert.ok(response.ok, 'Cannot fingerprint served ' + path);
        assert.equal(
          hash(Buffer.from(await response.arrayBuffer())),
          digest,
          'Served file differs: ' + path,
        );
      }
      entries.push([path, digest]);
    }
  }
  return hash(JSON.stringify(entries));
}
export async function fingerprint(project, testDir, binary) {
  const executable = await realpath(binary),
    binDir = dirname(executable);
  const neighbors = await readdir(binDir);
  const browserFiles = [
    basename(executable),
    ...neighbors.filter(
      (name) =>
        ['chrome', 'chrome-headless-shell', 'chromium', 'resources.pak', 'icudtl.dat'].includes(
          name,
        ) && name !== basename(executable),
    ),
  ];
  const graphicsLibs = neighbors
    .filter((name) =>
      /^(lib(EGL|GLESv2|vk_swiftshader|vulkan)\.so([.\d]*)|vk_swiftshader_icd\.json)$/.test(name),
    )
    .sort();
  const knobs = [
    'EGL_PLATFORM',
    'GALLIUM_DRIVER',
    'LIBGL_ALWAYS_SOFTWARE',
    'VK_ICD_FILENAMES',
    'VK_DRIVER_FILES',
    'LD_LIBRARY_PATH',
    'LD_PRELOAD',
    'DISPLAY',
    'WAYLAND_DISPLAY',
    'FONTCONFIG_PATH',
    'LANG',
    'TZ',
    'VIEWPORTNANO_URL',
  ];
  const build = await readJSON(join(project, 'dist/build-meta.json'));
  const descriptor = {
    build: build.version,
    app: await tree(project, ['src', 'scripts', 'package.json', 'bun.lock', 'RELEASE_VERSION']),
    dist: await tree(join(project, 'dist'), ['.'], process.env.VIEWPORTNANO_URL),
    tests: await tree(testDir, ['.']),
    chromium: await tree(binDir, [...browserFiles, ...graphicsLibs]),
    playwright: (await readJSON(join(project, 'node_modules/playwright/package.json'))).version,
    bun: Bun.version,
    platform: process.platform,
    arch: process.arch,
    launchEnvironment: hash(JSON.stringify(knobs.map((k) => [k, process.env[k] ?? null]))),
  };
  return { ...descriptor, id: hash(JSON.stringify(descriptor)) };
}

export async function artifacts(dir, phase) {
  const result = {};
  for (const name of [...phaseFiles(phase), 'checkpoint.json', 'native.log']) {
    const path = join(dir, name),
      info = await lstat(path);
    assert.ok(info.isFile() && info.size > 0, 'Missing regular artifact: ' + name);
    result[name] = { bytes: info.size, sha256: await fileHash(path) };
  }
  return result;
}
export async function validateReceipt(dir, phase, key, runId) {
  const receipt = await readJSON(join(dir, 'receipt.json'));
  assert.equal(receipt.status, 'complete');
  assert.equal(receipt.phase, phase);
  assert.equal(receipt.runId, runId);
  assert.equal(receipt.fingerprint, key.id);
  assert.equal(receipt.attempt, basename(dir));
  assert.deepEqual(receipt.files, await artifacts(dir, phase));
  const part = await readJSON(join(dir, 'checkpoint.json'));
  assert.equal(part.phase, phase);
  assert.equal(part.assertionsPassed, true);
  assert.equal(part.build.version, key.build);
  assert.ok(!part.failure);
  assert.deepEqual(part.errors, []);
  assert.deepEqual(part.externalRequests, []);
  const boundary = part.browserPhases;
  assert.equal(boundary?.length, 1);
  assert.equal(boundary[0].name, phase);
  assert.ok(boundary[0].closedAt);
  assert.equal(receipt.workerExit, 0);
  assert.equal(receipt.nativeExit, 0);
  assert.equal(receipt.cleanClose, true);
  if (phase === 'desktop' || phase === 'mobile') {
    const pictures =
      phase === 'desktop' ? [...desktopShots, 'standalone-html-viewport'] : mobileShots;
    assert.deepEqual(
      part.captureAttempts.map((c) => c.picture),
      pictures,
    );
    assert.ok(
      part.captureAttempts.every(
        (c) => c.phase === 'complete' && c.fromSurface === false && !c.failure,
      ),
    );
    const viewportPixels = phase === 'desktop' ? 1920 * 1080 : 390 * 844;
    for (const capture of part.captureAttempts) {
      assert.deepEqual(capture.opacity, {
        pixelsChecked: viewportPixels,
        nonOpaquePixels: 0,
        fullyTransparentPixels: 0,
      });
    }
    assert.ok(
      part.devices[phase].samples === 30 && part.steadyState[phase].measurement.samples === 30,
    );
  }
  if (phase === 'ordinary-timing') {
    assert.equal(part.localPromptTiming.firstEdit.trace, null);
    assert.equal(part.localPromptTiming.repeatedEdits.length, 4);
    assert.ok(part.localPromptTiming.repeatedEdits.every((edit) => edit.trace === null));
  }
  if (phase === 'diagnostic-timing') assert.ok(part.diagnostic.sample.trace);
  if (phase === 'controlled-adapter') {
    assert.equal(part.firebaseAdapter.fixture,true);
    assert.equal(part.emittedWorker.build,key.build);
    assert.deepEqual(part.emittedWorker.findings,[]);
    assert.equal(part.offlineResident.build,key.build);
    assert.equal(part.offlineResident.offlineReloadFromWorker,true);
    assert.equal(part.offlineResident.originServerStopped,true);
    assert.equal(part.offlineResident.backend,'browser');
    assert.deepEqual(part.offlineResident.observedOrder,['native-create','native-prompt']);
    const { origin, optionalScripts, modulepreloads, native } = part.offlineResident;
    assert.ok(optionalScripts.includes(part.offlineResident.adapter));
    const optionalPaths = new Set(optionalScripts.map(file => '/' + file));
    assert.deepEqual(modulepreloads.map(href => new URL(href)).filter(url =>
      url.origin === origin && optionalPaths.has(url.pathname)), []);
    assert.deepEqual([native.creates, native.prompts, native.destroys], [1, 1, 1]);
    assert.equal(part.offlineResident.externalRequests, 0);
    assert.equal(part.offlineResident.cloudFrames, 0);
    assert.deepEqual(part.offlineResident.optionalRequests,[]);
    assert.deepEqual(part.offlineResident.failedRequests,[]);
    assert.deepEqual(part.offlineResident.consoleErrors,[]);
    assert.deepEqual(part.offlineResident.pageErrors,[]);
  }
  if (phase === 'desktop') {
    assert.deepEqual(part.idleUncover.captures.map((capture) => capture.file), idleShots);
    for (const capture of part.idleUncover.captures) {
      assert.deepEqual(capture.opacity, {
        pixelsChecked: 1920 * 1080, nonOpaquePixels: 0, fullyTransparentPixels: 0,
      });
    }
    assert.equal(part.idleUncover.initial,part.idleUncover.final);
    assert.equal(part.idleUncover.initialHash,part.idleUncover.finalHash);
    assert.equal(part.offlineReload.fromServiceWorker,true);
    assert.equal(part.offlineReload.queryFromServiceWorker,true);
  }
  return part;
}

export function combine(parts) {
  const desktop = parts.desktop,
    mobile = parts.mobile,
    ordinary = parts['ordinary-timing'],
    diagnostic = parts['diagnostic-timing'];
  for (const phase of phases) assert.equal(parts[phase]?.phase, phase);
  const { phase, assertionsPassed, ...result } = desktop;
  return {
    ...result,
    devices: { ...desktop.devices, ...mobile.devices },
    steadyState: { ...desktop.steadyState, ...mobile.steadyState },
    screenshots: { ...desktop.screenshots, ...mobile.screenshots },
    captureAttempts: [...desktop.captureAttempts, ...mobile.captureAttempts],
    browserPhases: phases.map((p, i) => ({
      ...parts[p].browserPhases[0],
      id: i + 1,
      graphics: parts[p].graphics,
    })),
    localPromptTiming: { ...ordinary.localPromptTiming, diagnostic: diagnostic.diagnostic },
    firebaseAdapter: parts['controlled-adapter'].firebaseAdapter,
    emittedWorker: parts['controlled-adapter'].emittedWorker,
    offlineResident: parts['controlled-adapter'].offlineResident,
    verified: true,
  };
}
