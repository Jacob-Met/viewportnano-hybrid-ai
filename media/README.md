# v1.2.0 verification evidence

The five scene PNG files are actual Chromium 158 captures of build **25acb03565ee**. The lead inspected every desktop 1920 × 1080 capture and the mobile 390 × 844 capture. The supplementary `mobile-glsl-error-390x844.png` records the corrected shader diagnostic selection on the same build: its actual foreground and background have a 6.58:1 contrast ratio. Lossless recompression preserves every decoded image byte. Earlier release evidence remains in Git history.

Strict TypeScript passed with zero errors, and Bun passed **15 tests / 39 assertions**. `verification.json` records all four scenes, exact mesh picking, wireframe, selection clearing, offline edits, history, comparison, valid manual GLSL, invalid-shader rollback, speculative cancellation, saved-state recovery, GLB, full-HD PNG and actual offline HTML. It also verifies relative rail movement, a paused drag producing one undo revision, separate drags undoing independently, Shift precision, shader compile shortcuts and error-line navigation. Zero console/WebGL errors and no external requests occurred in the unconfigured demo. Firebase adapter checks used the actual SDK with controlled provider responses; live credentials and resident Nano inference remain unverified.

## Actual browser timing

The renderer was **ANGLE/Vulkan SwiftShader**, running in a shared Linux container. Each timing sample contains 30 actual RAF intervals. The settled sample follows 30 consecutive frames with unchanged drawing-buffer dimensions. Cold and settled measurements remain separate, including startup/adaptation work. These measurements do not establish 60 FPS on real hardware and are not controlled comparisons with earlier release timings.

| Measurement | Desktop | Mobile |
| --- | --- | --- |
| Uncovered viewport | 90.60% | 85.32% |
| Cold software RAF FPS | 3.01 | 3.64 |
| Cold software RAF p95 | 1216.62 ms | 916.63 ms |
| Settled software RAF FPS | 2.88 | 1.59 |
| Settled software RAF p95 | 699.97 ms | 1166.63 ms |
| Settled sampled JavaScript frame CPU | 0.145 ms | 2.805 ms |
| Actual screenshot drawing buffer | 672 × 378 | 224 × 485 |

The screenshot file dimensions describe the browser viewport, not native-resolution GPU output. The renderer enforces a dimension-aware software quality floor; the mobile result includes that cost. Core JS/CSS and the bootstrap pages are **44,448 bytes gzip**, with **794,375 bytes** across all uncompressed build assets. Firebase chunks are lazy. `build-meta.json` identifies every asset.

## Local edit latency

The full verification run recorded **19.65 ms** for its offline deterministic edit, with **$0** inference cost. The backend was Local Hybrid Demo. This is neither a Nano inference measurement nor a universal sub-150 ms guarantee. The preceding release recorded 167.82 ms in its full run; its separate nine-edit diagnostic is retained as `v1.1-local-latency-diagnostic.json`, explicitly labeled with that earlier build. The full older report remains in Git history.

## Exports and environment

The browser downloaded a **178,540-byte GLB** with 90 nodes / 16 meshes, including one standard perspective camera and 89 mesh nodes. The camera preserved the edited orbit, a 16:9 aspect and a 0.8815017-radian vertical field of view. A **1920 × 1080 PNG** and a **49,270-byte standalone HTML** scene also exported. The HTML preserved the current camera and rendered with networking disabled. The saved manual loop shader survived a full reload; invalid persisted GLSL reverted to the default and corrected stored state.

Full system Chromium was blocked by the profile-socket policy. A dedicated headless binary ran under normal permissions. GitHub Actions did not allocate a runner in the observed attempts; no successful CI or remote tag is inferred from that. Local tags and GitHub publication are tracked separately from the browser verification result.
