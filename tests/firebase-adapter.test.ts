import { expect, test } from 'bun:test';
import { join } from 'node:path';

const fixtures = {
  'Preview and final edits preserve explicitly held scene properties': 'held-preview-check.mjs',
  'Concurrent model readiness checks coalesce without sharing observer cancellation':
    'model-readiness-check.mjs',
  'Existing scene references and structural requests take distinct inference routes':
    'route-intent-check.mjs',
  'Relative material edits respect held parameters and explicit percentage changes':
    'material-direction-check.mjs',
  'Manual shader revision round-trips without relaxing generated shader validation':
    'saved-scene-check.mjs',
  'Firebase adapters isolate transport lifetimes, frame messages and stored revisions':
    'firebase-adapter-check.mjs',
  'Reconnect retries the pending Firestore revision using the same record ID':
    'router-reconnect-check.mjs',
};
for (const [description, filename] of Object.entries(fixtures)) {
  test(description, async () => {
    const child = Bun.spawn([process.execPath, join(import.meta.dir, 'support', filename)], {
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const [code, output, errors] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    expect(code, output + errors).toBe(0);
  });
}
