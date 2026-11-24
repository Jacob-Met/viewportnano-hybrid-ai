# v1.1.0 verification evidence

The five PNG files are actual Chromium 158 captures of build **dccd9a4f0c01**. The lead inspected every desktop 1920 × 1080 capture and the mobile 390 × 844 capture. Lossless recompression preserves every decoded image byte. Original v1.0 evidence remains in Git history.

Strict TypeScript passed with zero errors, and Bun passed **13 tests / 37 assertions**. `verification.json` records all four scenes, exact mesh picking, wireframe, selection clearing, offline edits, history, comparison, valid manual GLSL, invalid-shader rollback, speculative cancellation, saved-state recovery, GLB, full-HD PNG and actual offline HTML. Zero console/WebGL errors and no external requests occurred in the unconfigured demo. Firebase adapter checks used controlled responses; live credentials and resident Nano inference remain unverified.

## Actual browser timing

The renderer was **ANGLE/Vulkan SwiftShader**, running in a shared Linux container. Each timing sample contains 30 actual RAF intervals. The settled sample follows 30 consecutive frames with unchanged drawing-buffer dimensions. Cold and settled measurements remain separate, including startup/adaptation work. These measurements do not establish 60 FPS on real hardware and are not controlled comparisons with earlier release timings.

| Measurement | Desktop | Mobile |
| --- | --- | --- |
| Uncovered viewport | 90.60% | 85.32% |
| Cold software RAF FPS | 1.89 | 6.62 |
| Cold software RAF p95 | 3199.87 ms | 616.64 ms |
| Settled software RAF FPS | 3.04 | 6.77 |
| Settled software RAF p95 | 616.64 ms | 433.31 ms |
| Settled sampled JavaScript frame CPU | 0.145 ms | 0.115 ms |
| Actual screenshot drawing buffer | 672 × 378 | 224 × 485 |

The screenshot file dimensions describe the browser viewport, not native-resolution GPU output. The earlier candidate's 137 × 295 mobile buffer was rejected after visual review. The renderer now enforces a dimension-aware software quality floor; the reported mobile result includes that cost. Core JS/CSS is **41,992 bytes gzip**. Firebase chunks are lazy.

## Local edit latency

The full verification run recorded **167.82 ms** for its offline deterministic edit, exceeding the 150 ms target. A separate fresh desktop diagnostic with live rendering and one RAF between nine edits measured **0.50–4.46 ms** of router latency (median **0.77 ms**) and **0.84–5.46 ms** for the complete `runPrompt` call. Both results are retained: `verification.json` and `local-latency-diagnostic.json`. Neither result establishes Nano inference latency or a universal sub-150 ms guarantee. The backend was Local Hybrid Demo with $0 inference cost.

## Exports and environment

The browser downloaded a **177,832-byte GLB** with 89 nodes / 15 meshes, a **1920 × 1080 PNG**, and a **46,594-byte standalone HTML** scene that rendered with networking disabled. The saved manual loop shader survived a full reload; invalid persisted GLSL reverted to the default and corrected stored state.

Full system Chromium was blocked by the profile-socket policy. A dedicated headless binary ran under normal permissions. GitHub Actions previously did not allocate a runner in two attempts; no successful CI or remote tag is inferred from that. Local tags and GitHub publication are tracked separately from the browser verification result.
