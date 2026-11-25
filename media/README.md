# v1.5.0 verification evidence

Build **4f2e025a5f02** passed the complete Chromium 158 browser suite on its first run. The verified source corresponds to commit `a2898116a72053783bd811662aa103a973608162` (local source `da1e0f8`). The lead and QA engineer inspected all seven final screenshots and the actual full-resolution studio export. PNG recompression preserves every decompressed image byte.

`bun install --frozen-lockfile` completed without dependency changes. Strict TypeScript passed with zero errors; Bun passed **18 tests / 42 expect assertions**, plus the assertions inside isolated adapter and controller fixtures. The browser recorded **zero page, console or WebGL errors and zero external requests** in the unconfigured demo. See [verification.json](verification.json).

## Picked material instructions

The real UI submitted **“make it rougher”** with a Lab specimen selected. Direct “it” and “its” instructions retain the captured specimen; spatial references to other objects do not redirect the edit. Explicit named-scene subjects keep scene scope. Requests that mix a picked factor with a separate scene instruction reject before probing or mutation. Held-property clauses remain authoritative, and an absent pick retains existing global-control behavior.

The final authored export targets `lab.v1/specimen/3`: roughness **0.23 → 0.00**, metalness **0.95 → 0.62**. Its four neighbors and scene-wide parameters remained unchanged. Reset, undo, redo, the actual pronoun prompt, read-only Before selection, return to scene controls, reload, GLB and offline HTML all passed. Updating a selected material did not reopen a dismissed inspector. The phone inspector keeps all five specimens visible above its controls.

The deterministic compiler is a bounded command interpreter. In v1.5, comparison phrases resolve scope but do not establish an ordering against another specimen; they are not evidence of comparative reasoning. Forced device and cloud routes now skip the escalation classifier used by Auto. No isolated parser timing is substituted for the complete browser result.

## Actual browser timing

The renderer was **ANGLE/Vulkan SwiftShader** in the shared Linux container. Each cold and settled sample contains 30 actual RAF intervals. Settled sampling follows 30 consecutive frames with unchanged drawing-buffer dimensions. The new regression guard explicitly requires **13 steady desktop shrine draws**.

| Measurement | Desktop | Mobile |
| --- | --- | --- |
| Default uncovered viewport | 90.60% | 85.32% |
| Cold software RAF FPS | 0.85 | 1.46 |
| Cold software RAF p95 | 4033.17 ms | 2833.22 ms |
| Settled software RAF FPS | 1.22 | 1.66 |
| Settled software RAF p95 | 1599.93 ms | 1066.63 ms |
| Settled sampled JavaScript frame CPU | 0.700 ms | 0.155 ms |
| Actual screenshot drawing buffer | 672 × 378 | 224 × 485 |
| Steady shrine draws / submitted triangles | 13 / 136,518 | 13 / 107,964 |

Screenshot dimensions describe the browser viewport, not native-resolution GPU output. The phone retains its 224-pixel minimum short edge. These shared-host software timings do not establish a speedup over earlier releases or the physical-GPU 60 FPS target.

The full-run offline deterministic edit measured **22.23 ms at $0 inference cost**. This observation is below 150 ms, but it is **Local Hybrid Demo**, not Nano inference. The v1.4 full-run result of 474.52 ms remains in that release's history; the new measurement does not erase it or explain its cause.

## Complete bundle accounting

[build-meta.json](build-meta.json) now includes the generated service worker and its own metadata file in the complete distribution count. Asset paths and contents are hashed in sorted order. [build-size-audit-v1.5.json](build-size-audit-v1.5.json) independently checks every file and parses the main entry's transitive static imports.

| Measure | Bytes |
| --- | ---: |
| Initial executable core, gzip | **57,733** |
| Root entry JavaScript/CSS plus worker, gzip | 48,651 |
| Complete distribution | **812,833** |
| Assets excluding metadata | 810,942 |
| Build metadata itself | 1,891 |

The initial executable core includes `main.js`, its two static shared chunks, linked CSS and the service worker. The entry-only measure also includes the cloud iframe entry but excludes shared chunks; through v1.5, that is the narrower definition of `build-meta.json`'s `coreGzipBytes` field. Both are shown explicitly. Gzip counts sum independently compressed assets. The complete directory has 19 files.

Firebase modules execute lazily, while the service worker precaches the complete asset inventory in the background. The initial executable-core number is therefore not a claim about the complete cold network-transfer total. The original Apache-2.0 LICENSE and SPEC.md blobs remain unchanged.

## Rejected rendering experiment

The release retains the v1.4 renderer. Comparison-pane culling was **not adopted**. [renderer-pane-culling-rejected-v1.5.json](renderer-pane-culling-rejected-v1.5.json) preserves its separate native and Chromium evidence, including incomplete attempts. Its exact source is retained on [the experiment branch](https://github.com/Jacob-Met/viewportnano-hybrid-ai/tree/experiment/pane-culling-bb3f5eb).

At 385 × 229, native Mesa matched all **144 framebuffer hashes**, eight shadow-depth hashes and six HDR-reflection hashes. Submitted triangles fell 41.87% at the 50% split and 45.32% at the 82% split. Those correctness and geometry results did not establish a performance benefit.

At 481 × 273, synchronized Chromium render-and-readback measurements showed a repeatable reactor midpoint regression: median cost rose **30.50%** in one order and **12.54%** in the reverse order, with four samples per source in each block. Shrine samples improved, but other results depended on order. Alpine timing was incomplete, and Lab timing was not run. Two bounded attempts exited with code 137. No aggregate speedup or four-scene timing claim is made from this experiment.

## Exports, persistence and lifecycle

The genuine download produced a **178,836-byte GLB** containing 90 nodes, 16 meshes and one standard perspective camera. Its 89 mesh nodes included all five stable specimen identities and exact edited factors. Camera orbit, 16:9 aspect and 0.8815017-radian vertical field of view were preserved. The **51,665-byte standalone HTML** retained the edited factors and camera and rendered with networking disabled. The **1920 × 1080 PNG** downloaded at 2,750,693 bytes; its losslessly recompressed copy here is 1,578,973 bytes.

Real reloads restored Airplane Mode and Cloud routing; malformed preferences restored Auto online. Manually authored loop GLSL survived reload. Invalid saved GLSL recovered to the default material and corrected stored state. A synthetic persisted pagehide/pageshow cycle preserved canvas, context, camera, scene and revision, with zero draws while suspended and ten after resume. Natural back-forward-cache admission remains unverified. The original offline edit observation remains separate from later diagnostic proposals.

## Scope and retained history

Live Firebase credentials, resident Nano inference, physical-GPU 60 FPS and runtime allocation profiling remain unverified. Adapter fixtures exercise controlled providers and real SDK interfaces; they do not establish deployed App Check, a resident model version or actual cloud billing. A source audit found reused frame scratch and visibility buffers in the fixed-size rendering loop; resize and adaptive-quality transitions still allocate render targets, and pinch input still creates a temporary iterator in this release.

Historical v1.4 material-update and shader-clock evidence, v1.3 comparison evidence, interrupted reports, and the v1.2 shader-error image remain labeled with their original versions. The latest inspected v1.4 GitHub Actions job failed before a runner was allocated and executed no steps. Successful remote CI or remote tags are not inferred from local verification. Main publication, local tags, and remote workflow outcomes are checked separately.
