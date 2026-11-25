import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import {
  artifacts,
  combine,
  desktopShots,
  fingerprint,
  mobileShots,
  phases,
  readJSON,
  validateReceipt,
  writeJSON,
} from './support/phase-receipts.mjs';
import { identity, supervise } from './support/phase-watchdog.mjs';

const options = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const flag = process.argv[i],
    value = process.argv[i + 1];
  assert.ok(
    ['--phase', '--run', '--resume'].includes(flag) &&
      value &&
      !value.startsWith('--') &&
      !(flag in options),
    'Use --phase NAME, --run NEW_DIRECTORY or --resume EXISTING_DIRECTORY',
  );
  options[flag] = value;
}
const selected = options['--phase'],
  resume = options['--resume'];
assert.ok(!selected || phases.includes(selected), 'Unknown phase');
assert.ok(!(resume && options['--run']), 'Choose one run directory');
const project = resolve(process.env.VIEWPORTNANO_PROJECT || join(import.meta.dir, '..'));
const binary = process.env.CHROMIUM_PATH || '/usr/bin/chromium';
let runDir;
if (resume || options['--run']) {
  runDir = resolve(resume || options['--run']);
  if (!resume) {
    await mkdir(dirname(runDir), { recursive: true });
    await mkdir(runDir);
  }
} else runDir = await mkdtemp(join(tmpdir(), 'viewportnano-run-'));
console.log('Verification run directory', runDir);
const lock = join(runDir, 'active.json');
try {
  await writeFile(lock, JSON.stringify(identity(process.pid)), { flag: 'wx' });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  throw Error(
    'Run lock exists: ' +
      lock +
      '. For manual recovery, first confirm in the owning PID namespace that the supervisor, its worker and browser have terminated. Then remove that run lock.',
  );
}
const manifestPath = join(runDir, 'run.json');
let run;
try {
  const key = await fingerprint(project, import.meta.dir, binary);
  const git = Bun.spawnSync(['git', 'rev-parse', 'HEAD'], { cwd: project });
  const head = git.exitCode === 0 ? git.stdout.toString().trim() : null;
  if (resume) {
    run = await readJSON(manifestPath);
    assert.equal(run.version, 1);
    assert.deepEqual(
      run.key,
      key,
      'Run fingerprint differs from this build, QA, browser or launch environment',
    );
  } else {
    run = {
      version: 1,
      id: randomUUID(),
      startedAt: new Date().toISOString(),
      source: head,
      key,
      completed: {},
      attempts: [],
      verified: false,
    };
    await writeJSON(manifestPath, run);
  }
  const requested = selected ? [selected] : phases;
  for (const phase of requested) {
    if (run.completed[phase]) {
      assert.ok(
        run.completed[phase].startsWith(phase + '-') &&
          /^[0-9a-f-]{36}$/.test(run.completed[phase].slice(phase.length + 1)),
        'Invalid phase attempt path',
      );
      assert.ok(
        run.attempts.some((a) => a.phase === phase && a.attempt === run.completed[phase]),
        'Unregistered attempt',
      );
      await validateReceipt(join(runDir, run.completed[phase]), phase, key, run.id);
      console.log('Reusing completed phase', phase, run.completed[phase]);
      continue;
    }
    const attempt = phase + '-' + randomUUID(),
      dir = join(runDir, attempt);
    const scratch = join(dir, 'tmp');
    await mkdir(scratch, { recursive: true });
    const start = new Date().toISOString();
    const record = {
      runId: run.id,
      phase,
      attempt,
      fingerprint: key.id,
      source: head,
      startedAt: start,
      status: 'running',
    };
    run.attempts.push({ phase, attempt });
    await writeJSON(manifestPath, run);
    await writeJSON(join(dir, 'receipt.json'), record);
    console.log('Starting verification phase', phase, attempt, start);
    try {
      const native = await supervise(
        process.execPath,
        [join(import.meta.dir, 'verify-worker.mjs'), phase, dir],
        {
          env: {
            ...process.env,
            VIEWPORTNANO_PROJECT: project,
            TMPDIR: scratch,
            DEBUG: 'pw:browser',
            CHROMIUM_PATH: binary,
          },
          dir,
          phaseMs: phase === 'desktop' ? 30 * 60000 : 10 * 60000,
        },
      );
      assert.deepEqual(
        await fingerprint(project, import.meta.dir, binary),
        key,
        'Inputs changed during phase ' + phase,
      );
      const files = await artifacts(dir, phase);
      const receipt = {
        ...record,
        ...native,
        status: 'complete',
        endedAt: new Date().toISOString(),
        files,
      };
      await writeJSON(join(dir, 'receipt.json'), receipt);
      await validateReceipt(dir, phase, key, run.id);
      run.completed[phase] = attempt;
      await writeJSON(manifestPath, run);
      console.log('Completed verification phase', phase, attempt, receipt.endedAt);
    } catch (error) {
      await writeJSON(join(dir, 'receipt.json'), {
        ...record,
        status: 'failed',
        endedAt: new Date().toISOString(),
        failure: String(error),
      });
      throw error;
    }
  }
  if (selected) {
    console.log('Phase passed', selected, 'Full gate requires all phases.');
  } else {
    assert.equal(
      (await fingerprint(project, import.meta.dir, binary)).id,
      key.id,
      'Inputs changed during verification',
    );
    const parts = {};
    for (const phase of phases) {
      const dir = join(runDir, run.completed[phase]);
      parts[phase] = await validateReceipt(dir, phase, key, run.id);
    }
    const report = combine(parts);
    report.provenance = { runId: run.id, fingerprint: key, source: head, attempts: [] };
    for (const phase of phases) {
      const receipt = await readJSON(join(runDir, run.completed[phase], 'receipt.json'));
      report.provenance.attempts.push({
        phase,
        attempt: receipt.attempt,
        source: receipt.source,
        startedAt: receipt.startedAt,
        endedAt: receipt.endedAt,
        files: receipt.files,
      });
    }
    const media = join(project, 'media');
    await mkdir(media, { recursive: true });
    for (const [phase, names] of [
      ['desktop', desktopShots],
      ['mobile', mobileShots],
    ]) {
      for (const name of names)
        await copyFile(join(runDir, run.completed[phase], name), join(media, name));
    }
    if (process.env.VIEWPORTNANO_EXPORT_DIR) {
      const exports = resolve(process.env.VIEWPORTNANO_EXPORT_DIR);
      await mkdir(exports, { recursive: true });
      for (const ext of ['glb', 'html', 'png'])
        await copyFile(
          join(runDir, run.completed.desktop, 'scene.' + ext),
          join(exports, 'scene.' + ext),
        );
    }
    await writeJSON(join(runDir, 'verification.json'), report);
    await writeJSON(join(media, 'verification.json'), report);
    run.verified = true;
    await writeJSON(manifestPath, run);
    console.log('Full browser verification passed', run.id);
  }
} finally {
  await rm(lock, { force: true });
}
