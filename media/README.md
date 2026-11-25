# v1.6.0 verification evidence

Build **ae378ed76736** completed all five supervised Chromium 158.0.8127.0 phases in the fresh corrected run **40152a8b-5cf1-4114-8aaa-d824a442b470**. The verified source is local commit `8acdadc1987e9d45addfcf5397c8b537122a0a3a`, preserved as published commit `38a23333d56ee1ea1ab5418c5b0fa2b624f03f9b`. The lead inspected all seven final UI screenshots, the actual full-HD studio export and the offline HTML viewport. Every image is fully opaque; lossless PNG recompression preserves the complete decompressed scanline bytes. [The review and original image hashes](visual-review-v1.6.json) retain exact provenance.

Strict TypeScript passed with zero errors. Bun passed **35 tests / 68 expect assertions**, plus the assertions inside isolated controller and adapter fixtures. Production compilation passed. The unconfigured app pages reported **zero page, console or WebGL errors and zero external requests**. The controlled Firebase adapter phase returned device/cloud attribution and exactly one mocked cloud request; it does not represent live App Check or service verification. Native logs remain separate from the app error collectors. See [verification.json](verification.json).

## What changed

Selected-specimen comparisons that cannot be resolved from an explicit value or change now reject before inference or mutation. Direct “it” and “its” material edits retain the captured specimen; independent scene instructions retain their own scope. Pinch input tracks a replacement contact without allocating an iterator on every movement. Optional router tracing is bounded, immutable and free of prompt, scene, response or error text; unknown readiness remains unknown after a failed check.

Firestore outbox records acquire an immutable owner UID in durable storage before their first write. Short project Web Locks protect claim and acknowledgement without holding a lock across network work. Lost acknowledgements, reload and account changes retain the owner/document pair. Pending records survive the 40-entry nonpending-history limit, while missed storage events are reconciled when replay resumes. CPU fixtures cover concurrent claims, 52 pending rows, 55-row legacy migration, quota/lock failures, real frame protocol messages and A→B→A account changes. These are controlled regression tests, not a deployed Firebase claim. Memory-only records still cannot survive page destruction.

A configured device request whose Firebase adapter **module import** fails can reach an already resident native browser provider. A failed SDK inference operation does not launch a second native attempt. Telemetry names the backend that supplies the accepted patch. The live configured project and an actual resident model remain separate requirements.

## Complete images and retained failures

A prior complete automatic run under software compositing passed its assertions but failed visual review: a large transparent rectangle covered the selected phone viewport, and smaller transparent strips affected the other UI images. Raw WebGL pixels were opaque and the DOM did not contain an occluding editor. Both CDP screenshot methods reproduced the same missing pixels. Ordinary Chromium composition restored intact phone captures. The corrected gate keeps that configuration and rejects **any alpha value below 255** in a captured opaque page, including a single partly transparent border pixel.

The original [rejected image](v16-rejected-selected-material-390x844.png), [full rejected run and diagnostics](verification-v1.6-visual-rejected.json), and [earlier attempts](verification-v1.6-attempts.json) remain available. The earlier history includes six incomplete attempts and five focused infrastructure diagnostics; the visual-rejection record also contains its three focused capture investigations. A [subsequent interrupted run](verification-v1.6-interrupted-opaque.json) completed desktop and mobile with intact images but lost its execution session during ordinary prompt timing. Its unfinished receipt and run lock were preserved. This release's fresh full run reuses none of those receipts. GPU exit code 9, a capture timeout and interrupted cleanup are retained without attributing an unproven cause. Final images were captured directly from the page and were not repaired, flattened or composited from separately rendered layers.

## Actual browser timing

The renderer was **ANGLE/Vulkan SwiftShader**, with ordinary Chromium GPU composition and rasterization reported as enabled. All timing here is shared-host software rendering. Each cold and settled sample uses 30 actual RAF intervals; settled sampling follows 30 consecutive frames with unchanged drawing-buffer dimensions. Adaptation costs remain in the cold sample.

| Measurement | Desktop | Phone |
| --- | ---: | ---: |
| Default uncovered viewport | 90.60% | 85.32% |
| Cold software RAF FPS | 1.68 | 6.25 |
| Cold software RAF p95 | 2916.55 ms | 833.30 ms |
| Settled software RAF FPS | 2.55 | 6.00 |
| Settled software RAF p95 | 816.64 ms | 366.66 ms |
| Settled sampled JavaScript frame CPU | 0.780 ms | 0.170 ms |
| Settled internal drawing buffer | 672 × 378 | 224 × 485 |
| Steady shrine draws / submitted triangles | 13 / 136,518 | 13 / 107,964 |

The 1920 × 1080 and 390 × 844 screenshots describe browser viewports, not full-resolution real-time GPU output. The phone retains a 224-pixel minimum short edge when possible. These timings do not establish a renderer speedup over other compositor configurations or releases, nor the target of 60 FPS on physical GPUs.

The original full-run offline edit measured **66.58 ms** with backend **Local Hybrid Demo** and **$0 inference cost**. Earlier observations of 466.43 ms in an incomplete run and 482.80 ms in the rejected software-compositor run remain in their records. None is resident Nano inference.

## Form submission and router timing

A separate fresh phone context submitted “warmer light and wetter stone” through the actual form. Undo restored the same baseline between repetitions. The submit listener, revision MutationObserver and following RAF are distinct timestamps; that RAF does not prove the GPU presented the new image. “First” means the first form submission in that context, not a guaranteed cold capability probe. These uninstrumented results all used the deterministic local backend.

| Submission | Complete router time | Submit to revision observed | Submit to following RAF |
| --- | ---: | ---: | ---: |
| First form submit | 13.54 | 17.86 | 27.59 |
| Repeat 1 | 53.33 | 54.17 | 61.74 |
| Repeat 2 | 54.20 | 56.92 | 301.68 |
| Repeat 3 | 52.23 | 53.38 | 114.61 |
| Repeat 4 | 52.49 | 54.92 | 186.01 |

All table times are milliseconds. A separate diagnostic context measured **61.66 ms** in the router, **65.00 ms** to revision observation and **66.42 ms** to the following RAF. Native API presence was **true**; the recorded readiness state was **started**, with observed residency **false**. API presence, model residency and successful inference are not interchangeable.

| Diagnostic phase | Observed interval, ms | Outcome |
| --- | ---: | --- |
| selection | 53.63 | completed |
| readiness | 4.02 | completed |
| local-compile | 3.87 | completed |

The trace's complete elapsed value equals the returned telemetry latency. Phase intervals are not substituted for total wall time, and a diagnostic run is not compared as if it were the same uninstrumented submission.

## Complete bundle accounting

[build-meta.json](build-meta.json) counts the initial executable graph and every distribution file. [The independent audit](build-size-audit-v1.6.json) checks every raw and independently compressed gzip size, the transitive static import graph, metadata self-size and complete directory total.

| Measure | Bytes |
| --- | ---: |
| Initial executable core, gzip | **58,544** |
| Initial executable core, raw | 174,631 |
| Complete distribution | **819,098** |
| Assets excluding metadata | 816,949 |
| Build metadata | 2,149 |

The core includes main.js, its transitive static shared chunks, linked CSS and the service worker. The complete distribution has **20 files**. Firebase modules execute lazily, while the current worker still precaches the full inventory in the background. Initial executable size is therefore not complete cold network transfer. The original Apache-2.0 LICENSE and SPEC.md blobs remain unchanged.

## Materials, exports and lifecycle

The full UI workflow edited `lab.v1/specimen/3` from roughness 0.23 to 0.00 and metalness 0.95 to 0.62, leaving its four neighbors and global controls unchanged. Reset, undo, redo, a real pronoun prompt, read-only Before selection, return to scene controls and reload all passed. The phone inspector leaves all five specimens visible above its controls.

The genuine download produced a **178,836-byte GLB** with 90 nodes, 16 meshes and a standard perspective camera; its 89 mesh nodes included all five stable specimen identities and edited factors. Camera orbit, 16:9 aspect and 0.8815017-radian vertical field of view were preserved. The **51,688-byte standalone HTML** rendered with networking disabled and retained the authored material factors and camera. Its [actual viewport](standalone-1920x1080.png) is separate from the [1920 × 1080 studio PNG](studio-1920x1080.png), downloaded at 2,750,942 bytes and recompressed losslessly here to 1,578,897 bytes.

Actual reloads restored route and Airplane preferences, retained authored loop GLSL and recovered rejected saved shaders to the last valid material. Malformed saved state recovered safely. A synthetic persisted pagehide/pageshow cycle retained context, camera, scene and revision, with zero draws while paused and resumed draws afterward. Natural back-forward-cache admission and full main-app offline reload under its service worker remain unverified in this release; the standalone HTML offline load is verified.

## Deferred renderer experiments and remaining limits

[The specialization record](renderer-specialization-deferred-v1.6.json) preserves two unmerged source branches, exact native/browser parity scopes, cold and warm costs and both traversal orders. Full specialization had scene-dependent regressions; the narrowed reactor/alpine version missed its proposed reactor threshold in one order while unchanged control timings moved 9–44%. A uniform-black browser depth fixture is explicitly marked invalid evidence; a later corrected depth encoding yielded four distinct matching ranges. Neither experiment is adopted. Earlier [pane-culling](renderer-pane-culling-rejected-v1.5.json) and [wet-ripple](renderer-wet-ripple-rejected-v1.6.json) decisions remain recorded.

Live Firebase/App Check, a resident Nano version, 60 FPS on physical GPUs and runtime allocation profiling remain unverified. Source reuse of frame scratch buffers and removal of pinch iterators are not an allocation-profile result; resize and adaptive-quality transitions still allocate render targets. The latest inspected pre-publication GitHub Actions run for v1.5 ([45527001309](https://github.com/Jacob-Met/viewportnano-hybrid-ai/actions/runs/45527001309)) failed before a runner was allocated and executed no steps. Its cause is not established. Local verification, remote main publication, local tags and remote tags/CI are separate checks.
