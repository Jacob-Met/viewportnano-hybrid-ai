# v1.0.0 verification evidence

The five PNG files are actual Chromium 158 captures of build **acd64de32878**. They were inspected at desktop 1920 × 1080 and mobile 390 × 844. Lossless recompression preserves every decoded image byte.

`verification.json` records all scenes, offline edits, history, comparison, GLSL rollback, cancellation, persistence, GLB, full-HD PNG and offline HTML. Zero console/WebGL errors and no external requests occurred in the unconfigured cold demo. Firebase adapter checks used controlled responses; live credentials and resident Nano inference remain unverified.

| Measurement | Desktop | Mobile |
| --- | --- | --- |
| Uncovered viewport | 90.60% | 85.32% |
| Software RAF FPS | 3.01 | 4.71 |
| Software RAF p95 | 1483.27 ms | 733.31 ms |
| Sampled JavaScript frame CPU | 0.130 ms | 0.135 ms |

The renderer was ANGLE/Vulkan SwiftShader. These timings do not establish 60 FPS on real hardware. Adaptive buffer sizes are recorded separately. Core JS/CSS is **37,731 bytes gzip**; Firebase chunks are lazy. The offline deterministic edit took **52.31 ms**.

Full system Chromium was blocked by the profile-socket policy. A dedicated headless binary ran under normal permissions. GitHub Actions did not allocate a runner in two attempts; no successful CI or remote tag is inferred from that.
