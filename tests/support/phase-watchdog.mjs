import { spawn } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';

export function identity(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return null;
  try {
    const stat = readFileSync('/proc/' + pid + '/stat', 'utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    if (fields[0] === 'Z') return null;
    return { pid, parent: Number(fields[1]), group: Number(fields[2]), start: fields[19] };
  } catch {
    return null;
  }
}
function same(record) {
  return record && identity(record.pid)?.start === record.start;
}
function descendant(record, root) {
  let item = record;
  while (item && item.pid !== root.pid && item.parent > 1) item = identity(item.parent);
  return item?.pid === root.pid && item.start === root.start;
}
function signalOwned(records, signal) {
  const groups = new Set();
  for (const item of records) {
    if (!same(item)) continue;
    // Only a known, still-live group leader authorizes a group-wide signal.
    if (item.group === item.pid) groups.add(item.pid);
  }
  // Terminate the verified browser group while its own leader is still present.
  // The worker is recorded first; its group must be signalled last.
  const workerGroup = records[0].group;
  const ordered = [...groups].filter((group) => group !== workerGroup);
  if (groups.has(workerGroup)) ordered.push(workerGroup);
  for (const group of ordered) {
    const leader = records.find((p) => p.pid === group);
    if (same(leader))
      try {
        process.kill(-group, signal);
      } catch (err) {
        if (err.code !== 'ESRCH') throw err;
      }
  }
  for (const p of records)
    if (!groups.has(p.group) && same(p)) {
      try {
        process.kill(p.pid, signal);
      } catch (err) {
        if (err.code !== 'ESRCH') throw err;
      }
    }
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Invoked outside the worker so a stuck CDP detach, browser.close or worker JS
// event loop cannot keep its own watchdog from running.
export async function supervise(
  command,
  args,
  { dir, env, phaseMs, captureMs = 120000, closeMs = 30000, graceMs = 5000, echo = true },
) {
  const proc = spawn(command, args, { env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const ended = new Promise((resolve, reject) => {
    proc.once('error', reject);
    proc.once('close', (code, signal) => resolve({ code, signal }));
  });
  const root = identity(proc.pid);
  if (!root || root.group !== proc.pid) {
    proc.kill('SIGTERM');
    await ended;
    throw Error('Cannot verify isolated worker process identity');
  }
  const records = [root],
    log = join(dir, 'native.log'),
    started = performance.now();
  let browser,
    cleanClose = false,
    nativeExit,
    failure,
    step = 'phase',
    deadline = started + phaseMs;
  let rejectStop;
  const stop = new Promise((_, reject) => {
    rejectStop = reject;
  });
  function fail(message) {
    if (!failure) {
      failure = message;
      rejectStop(Error(message));
    }
  }
  function track(pid) {
    const item = identity(pid);
    if (!item || !descendant(item, root)) return null;
    if (!records.some((p) => p.pid === pid && p.start === item.start)) records.push(item);
    return item;
  }
  function append(text) {
    try {
      appendFileSync(log, text + '\n');
    } catch (error) {
      fail('Cannot write native evidence: ' + String(error));
    }
  }
  function line(text) {
    append(text);
    if (echo) console.log(text);
    const launched = text.match(/pw:browser <launched> pid=(\d+)/);
    if (launched) {
      browser = track(Number(launched[1]));
      if (!browser) fail('Browser process identity could not be verified');
    }
    if (
      /GPU process (?:exited unexpectedly|has crashed)|Exiting GPU process due to errors during initialization/.test(
        text,
      )
    )
      fail('Native GPU failure: ' + text);
    if (browser && text.includes('pw:browser [pid=' + browser.pid + ']')) {
      const exit = text.match(/<process did exit: exitCode=(\w+), signal=([^>]+)>/);
      if (exit) {
        nativeExit = exit[1] === '0' && exit[2] === 'null' ? 0 : exit[1] + '/' + exit[2];
        if (nativeExit !== 0) fail('Unclean native Chromium exit: ' + text);
      }
      if (text.includes('<gracefully close end>')) cleanClose = true;
    }
    if (text.startsWith('VN-QA ')) {
      try {
        const event = JSON.parse(text.slice(6));
        if (event.step === 'children') for (const pid of event.pids) track(pid);
        if (event.step === 'capture-start') {
          step = 'capture ' + event.name;
          deadline = performance.now() + captureMs;
        }
        if (event.step === 'capture-end') {
          step = 'phase';
          deadline = started + phaseMs;
        }
        if (event.step === 'closing') {
          step = 'browser-close';
          deadline = performance.now() + closeMs;
        }
      } catch (e) {
        fail(String(e));
      }
    }
  }
  for (const stream of [proc.stdout, proc.stderr])
    createInterface({ input: stream }).on('line', line);
  const timer = setInterval(
    () => {
      const now = performance.now();
      if (now >= Math.min(deadline, started + phaseMs)) fail('External deadline in ' + step);
    },
    Math.min(250, phaseMs),
  );
  const interrupt = () => fail('Supervisor interrupted');
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);
  let result;
  try {
    result = await Promise.race([ended, stop]);
    if (failure) throw Error(failure);
    if (result.code !== 0) throw Error('Worker exited ' + (result.code ?? result.signal));
    if (!browser || nativeExit !== 0 || !cleanClose)
      throw Error('Missing clean native Chromium exit');
    if (records.some(same)) throw Error('Recorded child still live after worker exit');
    return { workerExit: result.code, nativeExit, cleanClose, children: records };
  } catch (error) {
    append('Supervisor failure: ' + String(error));
    signalOwned(records, 'SIGTERM');
    if (records.some(same)) await Promise.race([ended, sleep(graceMs)]);
    if (records.some(same)) signalOwned(records, 'SIGKILL');
    const limit = performance.now() + graceMs;
    while (records.some(same) && performance.now() < limit) await sleep(40);
    const alive = records.filter(same).map((p) => p.pid);
    append('Scoped cleanup ' + JSON.stringify({ step, children: records, stillLive: alive }));
    if (alive.length)
      throw Error(String(error) + '; recorded children still live: ' + alive.join(','));
    throw error;
  } finally {
    clearInterval(timer);
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
  }
}
