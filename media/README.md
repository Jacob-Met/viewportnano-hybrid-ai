# v1.4.0 verification evidence

Build **9a6823f21925** passed the complete Chromium 158 browser suite. The lead inspected all seven final screenshots: four default desktop scenes, the selected-material desktop inspector, the default phone viewport, and the selected-material phone inspector. The genuine full-resolution `studio-1920x1080.png` export was also inspected. PNG recompression preserves every decoded image byte. Earlier release reports remain in Git history; the separately named v1.2 shader-error image and v1.3 comparison benchmark remain historical evidence.

Strict TypeScript passed with zero errors. Bun passed **18 tests / 42 expect assertions**, with additional assertions inside the adapter and controller fixtures. The browser recorded **zero page, console or WebGL errors and zero external requests** in the unconfigured demo. Live Firebase credentials, resident Nano inference and physical-GPU 60 FPS remain unverified.

## Independent specimen editing

The actual pointer selection targeted `lab.v1/specimen/3`. Its authored roughness changed from **0.23 to 0.00**, and metalness from **0.95 to 0.62**. The other four specimens and all scene-wide parameters retained their values. Double-click reset, undo, redo, a selected-material prompt, read-only Before selection, return to scene controls, reload, GLB and offline HTML all passed. Updating a selected material did not reopen a dismissed inspector. The phone capture keeps the five surfaces visible above the selected-material controls.

`material-edit-v1.4.json` records an isolated Chromium renderer test: the edit made one **eight-byte GPU upload**, allocated no new geometry buffers or framebuffers, and retained nine draw calls. Reset restored the original pixel hash; the offline HTML restored the edited hash. GLB preserved all five stable identities and their factors, including exact zero roughness.

Scoped cloud fixtures reject another specimen, an unrelated property, a wrong absolute value and a reversed relative direction. A numeric mismatch permits one repair; a second mismatch rejects. Returned numbers must match resolved targets within 0.000001, and resets require exact `null`. These controlled fixtures establish routing and validation behavior, not a live cloud-inference result.

## Actual browser timing

The renderer was **ANGLE/Vulkan SwiftShader** in the shared Linux container. Each cold and settled sample contains 30 actual RAF intervals. Settled sampling follows 30 consecutive frames with unchanged drawing-buffer dimensions. These are software-renderer observations, not controlled comparisons with prior releases or evidence of real-hardware 60 FPS.

| Measurement | Desktop | Mobile |
| --- | --- | --- |
| Default uncovered viewport | 90.60% | 85.32% |
| Cold software RAF FPS | 0.98 | 1.32 |
| Cold software RAF p95 | 3449.86 ms | 2799.89 ms |
| Settled software RAF FPS | 0.83 | 2.30 |
| Settled software RAF p95 | 2599.89 ms | 816.63 ms |
| Settled sampled JavaScript frame CPU | 0.185 ms | 0.065 ms |
| Actual screenshot drawing buffer | 672 × 378 | 224 × 485 |

Screenshot dimensions describe the browser viewport, not native-resolution GPU output. The phone keeps the renderer's 224-pixel minimum short edge. The full-run offline deterministic edit measured **474.52 ms at $0 inference cost**. It missed the 150 ms target in this run. Its backend was **Local Hybrid Demo**, not Nano; the earlier faster diagnostic is not substituted for this result.

`build-meta.json` reports **48,037 bytes gzip** for entry JavaScript/CSS and **808,775 uncompressed bytes** in its asset inventory. `build-size-audit-v1.4.json` additionally counts the generated service worker and build metadata: the complete directory is **811,724 bytes**, and core JavaScript/CSS including the worker is **48,642 bytes gzip**. Firebase SDK chunks remain separate from that core measure.

## Authored shader reflections

The initial clock fix passed native Mesa GLES checks but introduced a Chromium regression: ANGLE retained a public `time` location even when the authored function ignored that argument. This invalidated a static shrine reflection every frame, producing 22 draw calls and 261,868 submitted triangles. The partial candidate report preserves that observation.

The corrected shader compiler records a conservative source-level clock dependency once, outside the frame loop. Ordinary static functions retain caching; code using global time or a renamed fourth argument refreshes reflections when time advances. Preprocessing and ambiguous signatures remain conservatively dynamic.

`shader-clock-chromium-v1.4.json` records the exact corrected renderer at **288 × 162**. Five default/static framebuffer checks matched the pre-clock implementation. Default and static tint settled at **13 draws / 136,518 triangles**. Both animated forms matched freshly rendered screen and reflection references, used 22 draws for a changed timestamp, and reused the cache at 13 draws for an identical timestamp, with zero GL errors. The full application independently confirmed 13 steady shrine draws. This verifies correctness and redundant-work removal; the shared-host FPS samples do not establish a speedup.

The earlier native evidence remains `shader-clock-v1.4.json`, explicitly labeled with its renderer and source. The v1.3 pane-scissor comparison remains `renderer-comparison-v1.3.json`; it is not a v1.4 timing claim.

## Exports, persistence and lifecycle

The browser downloaded a **178,836-byte GLB** with 90 nodes, 16 meshes and one standard perspective camera. Its 89 mesh nodes included the five specimen identities. Camera orbit, 16:9 aspect and 0.8815017-radian vertical field of view were preserved. The **51,665-byte standalone HTML** retained the edited factors and camera and rendered with networking disabled. The **1920 × 1080 PNG** downloaded at 2,750,634 bytes; its losslessly recompressed copy here is 1,578,822 bytes.

Real reloads restored Airplane Mode and Cloud routing; malformed preferences restored Auto online. Manually authored loop GLSL survived reload, while invalid saved GLSL recovered to the default material and corrected stored state. A synthetic persisted pagehide/pageshow cycle preserved canvas, WebGL context, camera, scene and revision, with zero draws while suspended and ten after resume. Natural back-forward-cache admission remains unverified. Controller fixtures also prevent a late selected edit from committing after context loss or an export that restores the committed revision.

Firebase adapter fixtures exercise the real SDK with controlled providers and isolate transport lifetimes, scoped repairs and queued synchronization. They do not establish a particular resident model version, live App Check deployment or actual cloud billing.

## Retained failures and environment limits

`verification-interrupted-v1.4.json` records an interrupted attempt with no completed timing result. `verification-candidate-v1.4.json` retains the five-image candidate that later timed out waiting for an input during a period of workspace command stalls; it also contains the 22-draw clock regression. The final corrected run passed. Browser actions allow up to 120 seconds and PNG download/click waits up to 180 seconds; those bounds change neither RAF samples nor measured edit latency.

Full system Chromium was blocked by the profile-socket policy; a dedicated headless binary ran under normal permissions. The latest inspected GitHub Actions job had allocated no runner and executed no steps. No successful remote CI or remote release tag is inferred from local verification. Repository publication and local release tags are tracked separately.
