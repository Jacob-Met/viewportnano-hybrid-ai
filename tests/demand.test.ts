import { test, expect } from 'bun:test';
import { join } from 'node:path';

test('Demand renderer coalesces invalidations, sleeps while idle and restores context ownership', async () => {
  const child = Bun.spawn(
    [process.execPath, join(import.meta.dir, 'support/demand-rendering.mjs')],
    { stdout: 'pipe', stderr: 'pipe' }
  );
  const [code, out, err] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  expect(code, out + err).toBe(0);
});
