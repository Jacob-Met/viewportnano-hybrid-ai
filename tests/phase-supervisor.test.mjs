import { test, expect } from 'bun:test';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { artifacts, validateReceipt, writeJSON } from './support/phase-receipts.mjs';
import { identity, supervise } from './support/phase-watchdog.mjs';

test('resume rejects changed inputs, missing worker completion and altered artifact bytes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vn-receipt-')),
    phase = 'mobile',
    key = { id: 'qa', build: 'build' };
  try {
    const { basename } = await import('node:path');
    const part = {
      phase,
      assertionsPassed: true,
      build: { version: key.build },
      errors: [],
      externalRequests: [],
      browserPhases: [{ name: phase, closedAt: 'closed' }],
    };
    part.captureAttempts = ['mobile-390x844.png', 'selected-material-390x844.png'].map(
      (picture) => ({
        picture,
        phase: 'complete',
        fromSurface: false,
        opacity: { pixelsChecked: 390 * 844, nonOpaquePixels: 0, fullyTransparentPixels: 0 },
      }),
    );
    part.devices = { mobile: { samples: 30 } };
    part.steadyState = { mobile: { measurement: { samples: 30 } } };
    const put = () => writeJSON(join(dir, 'checkpoint.json'), part);
    await put();
    for (const file of ['mobile-390x844.png', 'selected-material-390x844.png', 'native.log'])
      await writeFile(join(dir, file), file);
    const receipt = {
      runId: 'run',
      phase,
      attempt: basename(dir),
      status: 'complete',
      fingerprint: 'qa',
      files: await artifacts(dir, phase),
      workerExit: 0,
      nativeExit: 0,
      cleanClose: true,
    };
    await writeJSON(join(dir, 'receipt.json'), receipt);
    expect((await validateReceipt(dir, phase, key, 'run')).phase).toBe(phase);
    await expect(validateReceipt(dir, phase, { ...key, id: 'changed' }, 'run')).rejects.toThrow();
    await writeFile(join(dir, 'mobile-390x844.png'), 'changed');
    await expect(validateReceipt(dir, phase, key, 'run')).rejects.toThrow();
    delete part.assertionsPassed;
    await put();
    receipt.files = await artifacts(dir, phase);
    await writeJSON(join(dir, 'receipt.json'), receipt);
    await expect(validateReceipt(dir, phase, key, 'run')).rejects.toThrow();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('external capture watchdog reaps a stuck worker and its identified detached child', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vn-watchdog-'));
  try {
    const script = `
      const {spawn}=require('node:child_process');
      process.on('SIGTERM',()=>{});
      const child=spawn(process.execPath,['-e',"process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"],{detached:true,stdio:'ignore'});
      require('node:fs').writeFileSync(process.env.PROOF,JSON.stringify([process.pid,child.pid]));
      console.log('pw:browser <launched> pid='+child.pid);
      console.log('VN-QA '+JSON.stringify({step:'capture-start',name:'fixture'}));
      setInterval(()=>{},1000);
    `;
    await expect(
      supervise(process.execPath, ['-e', script], {
        dir,
        env: { ...process.env, PROOF: join(dir, 'pids.json') },
        phaseMs: 3000,
        captureMs: 400,
        graceMs: 250,
        echo: false,
      }),
    ).rejects.toThrow('External deadline in capture fixture');
    const [worker, child] = JSON.parse(await readFile(join(dir, 'pids.json'), 'utf8'));
    expect(identity(worker)).toBeNull();
    expect(identity(child)).toBeNull();
    expect(await readFile(join(dir, 'native.log'), 'utf8')).toContain('"stillLive":[]');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a zero-exit worker without a native close cannot produce a passing phase', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vn-incomplete-'));
  try {
    await expect(
      supervise(process.execPath, ['-e', 'setTimeout(()=>{},50)'], {
        dir,
        env: process.env,
        phaseMs: 3000,
        echo: false,
      }),
    ).rejects.toThrow('Missing clean native Chromium exit');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
