import { test, expect } from 'bun:test';
import { join } from 'node:path';

test('controller rolls back cancelled previews and preserves history across edit types', async () => {
  const child = Bun.spawn(
    [process.execPath, join(import.meta.dir, 'support/controller-check.mjs')],
    { stdout: 'pipe', stderr: 'pipe' }
  );
  const [code, output, errors] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  expect(code, output + errors).toBe(0);
});
