# ViewportNano

An offline-ready 3D look development instrument. Orbit procedural scenes, scrub light and materials, describe changes, compare revisions, edit GLSL safely, and export the result. Pure TypeScript, native CSS, raw WebGL2, and Bun.

![ViewportNano shrine workspace](media/desktop-1920x1080.png)

The v1.0.0 browser verification and measured limitations are recorded in [media/README.md](media/README.md).

## Run

```sh
bun install --frozen-lockfile
bun run build
bun run serve
```

Open **http://localhost:4173**. No credentials are required for Local Hybrid Demo. Run `bun run build` after edits; the server serves the last build.

## First 30 seconds

1. Drag to orbit and scroll to dolly.
2. Apply **“warmer light and wetter stone”**.
3. Press **Space** and drag the before/after divider.
4. Toggle **Airplane mode** and edit again. The footer identifies the actual backend.
5. Export GLB, 1920 × 1080 PNG, or standalone offline HTML.

| Control | Action |
| --- | --- |
| 1–4 | Select a scene |
| O / W | Airplane mode / wireframe |
| Space | Compare revisions |
| Ctrl or Cmd + Z / Shift + Z | Undo / redo |
| Double-click a rail | Reset parameter |
| Arrow keys on a rail | Fine adjustment |
| Escape | Close panel |

## Verify

```sh
bunx tsc --noEmit
bun test
bun run build
bun run verify
```

`CHROMIUM_PATH` overrides `/usr/bin/chromium`. The runner captures all four scenes and mobile layout, measures actual RAF timing, checks WebGL errors, exercises offline edits/undo/rollback and validates exports. Evidence goes under `media/`. Bundle measurements are in `dist/build-meta.json`.

Software-renderer timing does not establish the real-GPU 60 FPS target. Local Hybrid Demo is a deterministic compiler, not Nano. Live Firebase and resident-model inference require their configured environments; adapter fixtures do not establish those claims.

See [FIREBASE_SETUP.md](FIREBASE_SETUP.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DEVPOST_SUBMISSION.md](DEVPOST_SUBMISSION.md), and the preserved [SPEC.md](SPEC.md).

Licensed under [Apache-2.0](LICENSE).
