import { expect, test } from 'bun:test';
import { join } from 'node:path';

const fixtures: Record<string, string | [string, string]> = {
  'Exact scene controls bypass model readiness while nonexact work retains its route': 'exact-scene-controls.mjs',
  'Missed storage events replay durable revisions exactly once and preserve volatile work':
    'missed-storage-event.mjs',
  'Project history binds pending ownership under concurrent claims and storage failures':
    'owner-queue.mjs',
  'Lost acknowledgments replay only for the owner after account changes and reload':
    'auth-owner-replay.mjs',
  'Cloud service writes use the current Firebase identity and owner document path':
    'services-current-identity.mjs',
  'Frame and runtime propagate account changes and reject mismatched writes':
    'frame-owner-protocol.mjs',
  'Airplane Mode uses resident inference if the device SDK cannot import on a connected transport':
    'native-import-fallback.mjs',
  'Physically offline resident inference skips SDK requests and preserves repair, cancellation and retry ownership': 'offline-policy.mjs',
  'An SDK operation failure on a connected transport does not replay inference natively': [
    'native-import-fallback.mjs',
    '--failed-operation',
  ],
  'Submission observers time out and retain the trace paired with each revision':
    'local-observer-check.mjs',
  'Readiness failures stay unknown across shared, cancelled and timed-out probes':
    'readiness-attribution.mjs',
  'Router traces preserve exact totals, readiness and bounded phase ordering':
    'router-trace-check.mjs',
  'Unresolved material comparisons stop before model readiness in every route':
    'comparison-guard.mjs',
  'Selected specimen prompts and stored revisions enforce material scope':
    'selected-material-check.mjs',
  'Firebase device inference bounds native sessions after repair, cancellation and timeout':
    'firebase-device-lifetime-check.mjs',
  'Restored offline restrictions defer pending startup revisions until online routing resumes':
    'startup-routing-gate.mjs',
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
for (const [description, fixture] of Object.entries(fixtures)) {
  test(description, async () => {
    const [filename, ...args] = typeof fixture === 'string' ? [fixture] : fixture;
    const child = Bun.spawn(
      [process.execPath, join(import.meta.dir, 'support', filename), ...args],
      {
        cwd: join(import.meta.dir, '..'),
        stdout: 'pipe',
        stderr: 'pipe',
      }
    );
    const [code, output, errors] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    expect(code, output + errors).toBe(0);
  });
}
