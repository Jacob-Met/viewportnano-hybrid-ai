import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('Firebase adapters isolate transport lifetimes, validate frame messages and partition stored revisions', async () => {
  const child = Bun.spawn(
    [process.execPath, join(import.meta.dir, 'support/firebase-adapter-check.mjs')],
    { stdout: 'pipe', stderr: 'pipe' }
  );
  const [code, output, errors] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  expect(code, output + errors).toBe(0);
});
