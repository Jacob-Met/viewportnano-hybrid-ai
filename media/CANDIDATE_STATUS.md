# v1.6 development candidate

This candidate has **not passed its complete browser release gate**. The last published main release is v1.5.0. The current application build is `6c2ba27bd89e`. Source checks passed at local commit `8d2a22d` (published source object `1bb92859572230016ff58fe4b9af945f607bb1dd`). Subsequent diagnostics used the identical application at documentation checkpoint `b091edb` (published object `3a83f0f5079433cab5cf2a664ccf2197488faaa3`).

Frozen installation, strict TypeScript, **23 Bun tests / 49 assertions**, and production compilation passed. The candidate adds bounded optional router traces, preserves unknown readiness after failed checks, rejects unresolved specimen comparisons, removes pinch-move iterator allocation, and measures form submissions separately from backend time and subsequent RAF.

Browser work remains incomplete. An earlier attempt passed all four desktop scenes, selected-material authoring, persistence, rollback, three actual exports and the standalone HTML viewport, then lost its GPU process during mobile sampling. A subsequent fresh-process attempt lost the GPU during its first desktop sample. The native logs report exit code 9; its cause has not been established. The local edit observed in the earlier partial run took 466.43 ms, and is retained rather than replaced by an isolated parser measurement.

[The attempt history](verification-v1.6-attempts.json) preserves six incomplete attempts and three focused diagnostics. A default desktop baseline completed with other squad host workloads paused: 1.60 FPS cold and 1.54 FPS settled, with zero WebGL errors and a clean native shutdown. Its short GPU-process RSS snapshots rose from 58,152 KiB before navigation to 172,060 KiB after the settled sample; these observations establish neither a leak nor a crash cause.

A subsequent full gate with other squad work still paused measured 0.85 FPS cold and 1.09 FPS settled, then reported GPU exit code 9 during its first screenshot. Capture remained pending for 460 seconds against its 120-second deadline. The owning session was interrupted after its checkpoint was preserved; profile locks were released and the local server stopped accepting connections. No graceful native-exit marker was recorded, and no screenshot completed in that attempt.

One alternate-backend diagnostic tried the same bundled Chromium with the installed surfaceless Mesa software renderer. EGL initialization failed and WebGL2 returned no renderer, so the probe stopped before timing or capture. Its browser closed cleanly. This is an unsupported configuration observation, not a Mesa performance comparison or a change to the official SwiftShader gate.

A resource-ownership source review found matching allocation/deletion paths after successful operations; it does not prove the cause of a native process exit. No real-GPU 60 FPS, resident Nano version, or live Firebase deployment is claimed. The current initial executable core is 57,747 gzip bytes; the complete distribution is 815,717 bytes. These build counts do not imply that browser verification passed.

The other report and images in this branch may be explicitly labeled v1.5 evidence; they are not verification of this candidate. A complete current run, its images and exact metrics must replace this candidate status before v1.6 release promotion.
