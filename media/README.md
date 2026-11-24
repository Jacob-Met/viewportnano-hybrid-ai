# v1.3.0 verification evidence

The five scene PNG files are actual Chromium 158 captures of build **8b077bdef393**. The lead inspected every desktop 1920 × 1080 capture and the mobile 390 × 844 capture, plus the genuine full-resolution `studio-1920x1080.png` export. Lossless recompression preserves every decoded image byte. The separately named `v1.2-mobile-glsl-error-390x844.png` retains the preceding release's shader selection evidence. Earlier release reports remain in Git history.

Strict TypeScript passed with zero errors, and Bun passed **17 tests / 41 assertions**. `verification.json` records all four scenes, exact mesh picking, wireframe, selection clearing, offline edits, history, comparison, GLSL rollback and shortcuts, precision rails, cancellation, saved-state recovery and all three exports. Real reloads preserved Airplane Mode and the Cloud preference; malformed routing restored Auto online. Zero page/console/WebGL errors and no external requests occurred in the unconfigured demo. Firebase adapter checks used the actual SDK with controlled provider responses; live credentials and resident Nano inference remain unverified.

## Actual browser timing

The renderer was **ANGLE/Vulkan SwiftShader**, running in a shared Linux container. Each timing sample contains 30 actual RAF intervals. The settled sample follows 30 consecutive frames with unchanged drawing-buffer dimensions. Cold and settled measurements remain separate, including startup/adaptation work. These measurements do not establish 60 FPS on real hardware and are not controlled comparisons with earlier release timings.

| Measurement | Desktop | Mobile |
| --- | --- | --- |
| Uncovered viewport | 90.60% | 85.32% |
| Cold software RAF FPS | 1.35 | 2.97 |
| Cold software RAF p95 | 2416.57 ms | 1033.30 ms |
| Settled software RAF FPS | 2.13 | 5.83 |
| Settled software RAF p95 | 949.96 ms | 483.31 ms |
| Settled sampled JavaScript frame CPU | 0.145 ms | 0.125 ms |
| Actual screenshot drawing buffer | 672 × 378 | 224 × 485 |

The screenshot file dimensions describe the browser viewport, not native-resolution GPU output. The renderer enforces a dimension-aware software quality floor; the mobile result includes that cost. Core JS/CSS and the bootstrap pages are **44,938 bytes gzip**, with **796,292 bytes** across all uncompressed build assets. Firebase chunks are lazy. `build-meta.json` identifies every asset.

## Comparison renderer

`renderer-comparison-v1.3.json` measures the exact adopted renderer against v1.2 at a fixed **481 × 273** buffer. Four scene pairs ran in both execution orders, with eight observations per order. The table averages each scene/order median. A synchronous readback drained each frame; full-frame hashes were checked outside the timer at two animation times. All 16 timing comparisons improved and all 16 image checks matched, with zero GL errors.

| Previous revision's share | v1.2 render/readback | Adopted renderer | Reduction |
| --- | --- | --- | --- |
| 50% | 416.64 ms | 285.21 ms | 31.55% |
| 82% | 511.29 ms | 291.37 ms | 43.01% |

These controlled software measurements concern comparison rendering. The whole-application RAF measurements above are separate. The implementation restricts geometry and grading to each visible pane while preserving full camera projection and shared bloom. A separate zero-bloom shader experiment increased measured cost and was rejected.

## Lifetime and restoration

A synthetic persisted pagehide/pageshow cycle preserved the same canvas, WebGL context, camera, scene and revision. It observed zero draws while suspended and ten after resuming. Natural browser back-forward cache admission remains unverified. Unit fixtures also check that unchanged routing does not cancel work or reopen cloud transport, late inference cannot update a disposed view, and Firebase frame cleanup closes its services once.

The actual Firebase browser-target SDK fixture bounds repeated device calls through public model reuse. After success, JSON repair, cancellation and timeout it observed 14 native sessions created, 13 explicitly destroyed by the SDK and one warm session retained. Peak live sessions were two during handoff. Owner abort delivery was verified; an uncooperative native implementation's physical release timing remains unverified.

## Local edit latency

The full verification run recorded **44.90 ms** for its offline deterministic edit, with **$0** inference cost. The backend was Local Hybrid Demo. This is neither a Nano inference measurement nor a universal sub-150 ms guarantee. v1.1 recorded 167.82 ms in its full run; its separate nine-edit diagnostic remains explicitly labeled `v1.1-local-latency-diagnostic.json`. Full older reports remain in Git history.

## Exports and environment

The browser downloaded a **178,540-byte GLB** with 90 nodes / 16 meshes, including one standard perspective camera and 89 mesh nodes. The camera preserved the edited orbit, a 16:9 aspect and a 0.8815017-radian vertical field of view. A **1920 × 1080 PNG** and a **49,371-byte standalone HTML** scene also exported. The HTML preserved the current camera and rendered with networking disabled. The saved manual loop shader survived a full reload; invalid persisted GLSL reverted to the default and corrected stored state.

The first attempt timed out during full-resolution PNG export while host command responses also slowed. Its failed report is retained as `verification-first-attempt-v1.3.json`. The runner now bounds PNG click and download waits at 180 seconds and handles both promise rejections. The same application build then completed the full suite. The timeout change is a test-environment allowance, not a claim about export latency.

Full system Chromium was blocked by the profile-socket policy. A dedicated headless binary ran under normal permissions. GitHub Actions did not allocate a runner in the observed attempts; no successful CI or remote tag is inferred from that. Local tags and GitHub publication are tracked separately from the browser verification result.
