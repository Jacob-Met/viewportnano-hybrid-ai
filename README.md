# ViewportNano

An offline-ready 3D look development instrument. Orbit procedural scenes, scrub light and materials, describe changes, compare revisions, edit GLSL safely, and export the result. Pure TypeScript, native CSS, raw WebGL2, and Bun.

![ViewportNano shrine workspace](media/desktop-1920x1080.png)

Browser verification and measured limitations are recorded in [media/README.md](media/README.md).

## Work in the viewport

| Tool | What it does |
| --- | --- |
| Four procedural studies | Orbit the rain-slicked shrine, reactor bay, alpine overlook and material studio; select the actual mesh under the pointer. Static material studies stop drawing until a change needs a new frame. |
| Precision rails | Scrub relative to the starting value, hold Shift for fine control, and undo each drag as one edit. |
| Individual materials | Select one of the Lab's five specimens to edit its own roughness and metalness while retaining its neighbors and the scene settings. |
| Revision comparison | Inspect Before and After through a movable split, then undo or redo. Before-pane specimens are read-only. |
| GLSL authoring | Compile from the keyboard, jump to error lines, and retain the working material after a rejected compilation. Animated authored materials update their reflections. |
| Portable output | Export a camera-preserving GLB, a standalone offline HTML viewer, or a full-HD studio PNG. |

For an individual surface, select a Lab specimen and try **“make it rougher”** or **“reduce its metalness by 20%”**. Supported Auto and device-only commands compile locally before any model probe. A request such as “make it rougher than the gold specimen” asks for an explicit value or percentage instead of pretending to resolve the comparison. Reset restores the specimen's authored default; undo, reload and exports preserve independent factors, including exact zero. [See a full-resolution studio export](media/studio-1920x1080.png).

Auto, On-device and Cloud controls expose the inference route, and telemetry names the backend that produced the returned patch. Airplane Mode and routing preferences survive reloads. A deterministic local compiler keeps the unconfigured demo usable, while an available resident browser model can handle device inference. Configuring Firebase enables its real AI Logic, App Check, Auth, Firestore and Remote Config integrations. See the evidence report for tested behavior and remaining model and performance limits.

Exact scene commands such as **“warmer light and wetter stone”**, **“set exposure to 1.3”** and **“reduce bloom by 20%”** compile locally before per-request model readiness in Auto and device-only mode when they change a value. Complete numeric directions and explicit preservation clauses keep edits predictable. Other wording and no-op results continue through the hybrid router; Cloud retains its selected inference route.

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

`CHROMIUM_PATH` overrides `/usr/bin/chromium`. The runner captures all four scenes, mobile layout, and selected-specimen inspectors at both sizes. It measures actual RAF timing, checks WebGL errors, exercises offline edits/undo/rollback, and validates material identity and factors through exports and reload. Separate first and repeated form submissions report router time, revision observation and the next RAF without treating that RAF as proof of GPU presentation. An optional `?diagnostics=1` page exposes bounded router phase records without retaining prompt content. Evidence goes under `media/`. Build metadata counts the complete distribution, including SDK chunks, service worker and metadata itself. Its initial executable core includes the main entry's transitive static imports, linked CSS and service worker. Offline installation caches the required shell and static application graph; optional inference and Firebase-frame assets are cached after successful use.

The headless configuration uses ANGLE SwiftShader with ordinary Chromium compositing and records both modes. Captured pages have opaque backgrounds; full-resolution alpha validation rejects missing or partially transparent screenshot pixels while retaining the original file. Five supervised phases preserve their own native logs, screenshots, exports and completion receipts. To keep a named run and explicitly resume it after an interrupted phase:

```sh
bun run verify --run ./tmp/verification-01
bun run verify --resume ./tmp/verification-01
```

Resume requires the same application, built files, QA code, browser and launch configuration. An incomplete phase runs again in full; completed evidence is rechecked before reuse. `--phase desktop`, `mobile`, `ordinary-timing`, `diagnostic-timing` or `controlled-adapter` runs only that phase and never declares an overall pass. All five phases must validate before the runner publishes the combined report and screenshots.

The v1.7 full gate verified natural Lab inactivity while opening and closing the Inspector: the canvas pixels remained intact at 289 submissions, and the next selection submitted frame 290. Main-app offline reload and query navigation came from the installed service worker. The [release evidence](media/README.md) records exact-command timing, all eleven reviewed images, the two expected optional-module failures in the controlled offline fallback, and the unavailable genuine back/forward-cache check.

Software-renderer timing does not establish the real-GPU 60 FPS target. Local Hybrid Demo is a deterministic compiler, not Nano. Live Firebase and resident-model inference require their configured environments; adapter fixtures do not establish those claims.

See [FIREBASE_SETUP.md](FIREBASE_SETUP.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DEVPOST_SUBMISSION.md](DEVPOST_SUBMISSION.md), and the preserved [SPEC.md](SPEC.md).

Licensed under [Apache-2.0](LICENSE).

### Hosted studio edition
The production build targets the `hamon-viewportnano` Hosting site in `hamon-hybridai-2026`. Run `VIEWPORTNANO_PRODUCTION=1 bun run build` and `firebase deploy --only hosting:hamon-viewportnano --project hamon-hybridai-2026`. This command does **not** deploy database rules. Firebase web identifiers and the Enterprise reCAPTCHA site key are public; no server credentials or debug tokens are required in the bundle. For an unconfigured local-only build use `bun run build` without the production flag.

The studio renderer uses world-space procedural relief, roughness variation, planar wet reflections, filtered shadows, an HDR bloom chain and filmic display mapping. The lab shares the studio light rig across specimens so that roughness edits are directly comparable. The inspector reports the backend of the last completed edit, separately from the selected routing preference.
