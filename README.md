# ViewportNano

An offline-ready 3D look development instrument. Orbit procedural scenes, scrub light and materials, describe changes, compare revisions, edit GLSL safely, and export the result. Pure TypeScript, native CSS, raw WebGL2, and Bun.

![ViewportNano shrine workspace](media/desktop-1920x1080.png)

Browser verification and measured limitations are recorded in [media/README.md](media/README.md).

The editor combines exact mesh selection with a depth-tested outline, two-finger viewport zoom, reliable manual shader restoration, relative material instructions, and intent-aware hybrid routing. Cached comparison reflections and resident instance buffers reduce redundant rendering work. Software-rendered phone viewports retain a minimum 224-pixel short edge instead of sacrificing scene legibility to the FPS readout.

Material Lab now uses a darker studio environment with shaped highlights so surface differences remain legible. Parameter rails scrub relative to their starting value, support fine adjustment, and keep each drag in one undo step. The shader editor compiles from the keyboard and selects reported error lines. HTML exports retain the current orbit and zoom; GLB exports include a standard perspective camera with the chosen framing.

Airplane Mode and the selected inference route survive reloads. The transport gate is restored before any queued cloud synchronization starts. Repeated device edits reuse a Firebase model within the owning router's lifetime; a canceled native operation cannot start overlapping work while it is still finishing.

Comparison rendering shades only each revision's visible pane while keeping bloom continuous across the divider. Cached page suspension preserves the workspace and camera, and selecting an already active route leaves the current edit intact. The evidence includes a controlled renderer comparison and an actual full-HD studio export.

Select one of Material Lab's five specimens to edit its own roughness and metalness. The inspector identifies the target, preserves the surrounding scene, and resets each factor to its authored default. Try **“make this rougher”** or **“reduce selected metalness by 20%”**; supported Auto and device-only commands compile locally before any model probe. Before-pane specimens remain read-only. Undo, reload, GLB and offline HTML retain independent specimen factors, including exact zero values.

Authored GLSL that uses the public animation clock now refreshes reflected materials as time changes. Default and static materials retain their cached reflections. Exports capture the committed revision after canceling an unfinished preview, and graphics-context loss invalidates pending scene edits.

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

For precise directions, try **“reduce fog and bloom by 20%”** or **“set exposure to 1.3 and preserve roughness”**. These edits preserve existing authored geometry and shaders.

For a focused material study, choose **4 · Material Lab**, click a specimen, and scrub its roughness or metalness. **Scene controls** returns the rails to global tuning. A specimen's displayed factors are its authored base values; scene-wide tuning still affects the rendered result. Double-click resets a selected factor to that specimen's original value.

| Control | Action |
| --- | --- |
| 1–4 | Select a scene |
| O / W | Airplane mode / wireframe |
| Space | Compare revisions |
| Ctrl or Cmd + Z / Shift + Z | Undo / redo |
| Double-click a rail | Reset parameter |
| Arrow keys on a rail | Fine adjustment |
| Shift + drag / arrow key | Tenth-speed scrub / 0.001 step |
| Ctrl or Cmd + Enter in GLSL | Compile the current draft |
| F8 / Shift + F8 in GLSL | Next / previous reported error |
| Escape | Close panel |

## Verify

```sh
bunx tsc --noEmit
bun test
bun run build
bun run verify
```

`CHROMIUM_PATH` overrides `/usr/bin/chromium`. The runner captures all four scenes, mobile layout, and selected-specimen inspectors at both sizes. It measures actual RAF timing, checks WebGL errors, exercises offline edits/undo/rollback, and validates material identity and factors through exports and reload. Evidence goes under `media/`. Bundle measurements are in `dist/build-meta.json`.

Software-renderer timing does not establish the real-GPU 60 FPS target. Local Hybrid Demo is a deterministic compiler, not Nano. Live Firebase and resident-model inference require their configured environments; adapter fixtures do not establish those claims.

See [FIREBASE_SETUP.md](FIREBASE_SETUP.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DEVPOST_SUBMISSION.md](DEVPOST_SUBMISSION.md), and the preserved [SPEC.md](SPEC.md).

Licensed under [Apache-2.0](LICENSE).
