# v1.6 development candidate

This candidate has **not passed its complete browser release gate**. The last published main release is v1.5.0. The current application build is `6c2ba27bd89e`; the verified source-check and latest incomplete browser run used local commit `8d2a22d` (published source object `1bb92859572230016ff58fe4b9af945f607bb1dd`).

Frozen installation, strict TypeScript, **23 Bun tests / 49 assertions**, and production compilation passed. The candidate adds bounded optional router traces, preserves unknown readiness after failed checks, rejects unresolved specimen comparisons, removes pinch-move iterator allocation, and measures form submissions separately from backend time and subsequent RAF.

Browser work remains incomplete. An earlier attempt passed all four desktop scenes, selected-material authoring, persistence, rollback, three actual exports and the standalone HTML viewport, then lost its GPU process during mobile sampling. A subsequent fresh-process attempt lost the GPU during its first desktop sample. The native logs report exit code 9; its cause has not been established. The local edit observed in the earlier partial run took 466.43 ms, and is retained rather than replaced by an isolated parser measurement.

[The attempt history](verification-v1.6-attempts.json) preserves the failures, one intentional interruption, and a focused alternative viewport-capture observation. A resource-ownership source review found matching allocation/deletion paths after successful operations; it does not prove the cause of a native process exit. No real-GPU 60 FPS, resident Nano version, or live Firebase deployment is claimed.

The other report and images in this branch may be explicitly labeled v1.5 evidence; they are not verification of this candidate. A complete current run, its images and exact metrics must replace this candidate status before v1.6 release promotion.
