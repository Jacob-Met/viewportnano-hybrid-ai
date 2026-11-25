# v1.7.0 browser evidence

Build **`1bb13e31169a`** passed the complete five-phase Chromium gate. The tested local source was `b94290eee25f8693a191396368ec5fe94a67398d`; its identical published tree is attached to commit [`89409f9`](https://github.com/Jacob-Met/viewportnano-hybrid-ai/commit/89409f9917f4d4e65c67b670e969b126afcbed61). The evidence commit adds this report and images without changing the tested application, build scripts or QA code.

Strict TypeScript completed with zero errors. Bun passed **37 tests and 70 expect assertions**, with additional assertions inside the invoked fixture groups. The build completed successfully. The full browser command returned **exit 0** for run `5b1e7f7e-e427-42ed-9451-c4158f2b863a`. Desktop, mobile, ordinary timing, diagnostic timing and controlled-adapter phases each completed on their first attempt in that run. All five worker processes and native Chromium processes closed with status zero. No earlier receipt was reused.

Sources: [combined verification](verification.json), [visual review and original phase receipts](visual-review-v1.7.json), [build metadata](build-meta.json), [independent size audit](build-size-audit-v1.7.json), and [preflight record](preflight-v1.7.json).

## Static work rests between changes

The Material Lab now stops submitting frames when its scene, camera and material do not need animation. Opening and closing the Inspector retained **289 → 289 → 289** viewport submissions. The newly uncovered canvas region had the same pixel hash before and after. Selecting a specimen submitted frame **290**. These captures were taken while the scene was naturally idle, without forcing a render or using the explicit pause control.

The footer reports **IDLE** or **PAUSED** instead of presenting the last active FPS as a current measurement. Submitted-frame counts belong to the current graphics context. Timed phases separately count RAF intervals and actual viewport submissions; a context reset during an interval invalidates the sample. Animated scenes, auto-orbit and time-dependent or uncertain custom shaders keep rendering. An animated visible Before pane also prevents an inappropriate idle state.

| Evidence | Image |
| --- | --- |
| Lab before opening the Inspector | [1920 × 1080](idle-before-inspector-1920x1080.png) |
| Lab after closing the Inspector | [1920 × 1080](idle-after-inspector-1920x1080.png) |
| Individual material controls | [Desktop](selected-material-1920x1080.png) · [Phone](selected-material-390x844.png) |

Source inspection and CPU fixtures cover the demand scheduler and reusable scratch storage. They are not a runtime allocation profile.

## Measured rendering

Chromium **158.0.8127.0** used ANGLE's Vulkan **SwiftShader** renderer with GPU compositing and rasterization reported enabled. This is software rendering in the shared container. The measurements do not establish the hardware 60 FPS target.

| Measurement | Desktop 1920 × 1080 | Phone 390 × 844 |
| --- | ---: | ---: |
| Cold RAF FPS | 1.84 | 2.98 |
| Cold RAF p95 interval | 2,316.57 ms | 1,233.28 ms |
| Steady RAF FPS | 1.30 | 2.53 |
| Steady RAF p95 interval | 1,316.62 ms | 949.96 ms |
| Steady WebGL drawing buffer | 672 × 378 | 224 × 485 |
| Uncovered viewport fraction | 90.60% | 85.32% |
| Horizontal overflow | None | None |

Each cold and steady interval included 30 RAF samples and **30 actual viewport submissions**. Both steady intervals began after resolution settled, and neither resized during measurement. Screenshot dimensions describe the browser viewport, not the internal WebGL buffer. Software adaptation is visible in fine scene edges; these images do not demonstrate full-resolution interactive hardware rendering.

The scene checks recorded 13 draw calls / 136,518 triangles for the shrine, 9 / 68,552 for the reactor, 11 / 47,894 for Alpine and 14 / 58,760 for the Lab. Recorded WebGL errors were zero.

## Exact commands and honest latency

Nonempty, supported exact scene edits compile locally before per-request model readiness in Auto and device-only mode. They retain zero-dollar local telemetry. No-op results and other wording continue through the hybrid router. Cloud retains its explicit route. The timing sequence used **“warmer light and wetter stone.”**

| Ordinary submission | Router latency | Submit to observed revision | Submit to next RAF |
| --- | ---: | ---: | ---: |
| First | 5.685 ms | 10.450 ms | 13.370 ms |
| Repeat 1 | 0.295 ms | 3.810 ms | 6.310 ms |
| Repeat 2 | 0.525 ms | 1.530 ms | 500.255 ms |
| Repeat 3 | 0.225 ms | 1.710 ms | 6.520 ms |
| Repeat 4 | 3.650 ms | 6.315 ms | 172.675 ms |

The separate diagnostic page measured 5.530 ms in the local router and recorded readiness as skipped. The original offline workflow edit measured **7.895 ms**, with backend `local`, zero cost and no model token counts. These are deterministic local compiler timings, not Gemini Nano measurements. Observing a revision or the next RAF does not prove when the GPU presented the edited frame; the 500.255 ms and 172.675 ms RAF delays remain in the report.

## Offline installation and fallback

A real service worker served a fresh main-app realm after the browser's HTTP cache was disabled and the context was taken offline. The committed scene and Airplane preference survived. A subsequent edit completed locally. A query navigation to `/?diagnostics=1` also came from the worker's shell fallback.

The required cache contains **nine entries totaling 180,831 decoded response bytes**. Both `/` and `/index.html` store the shell. Optional inference and Firebase-frame assets cache after successful use. Worker registration separately downloads `sw.js`. These decoded-cache counts and independently compressed asset sizes are not measured network-transfer totals.

The emitted-worker fixture verifies required-only atomic installation, required-asset failure, current-version lookup, old-version cleanup, optional lazy caching, offline query navigation, bypasses and cache failures. An uncached Firebase-frame navigation fails as a resource instead of receiving application HTML. A successful network response remains usable when cache reads or writes fail.

A separate controlled test stopped the origin server, reloaded the shipped shell from its installed worker, and submitted **“make the light warmer.”** The non-exact wording deliberately exercised provider routing. The adapter and its optional statically imported dependency had not been cached:

- Chromium recorded two expected `net::ERR_FAILED` resource failures, each with its matching console entry.
- The observed module preload matched the actual emitted adapter dependency graph. No core or unrelated request was accepted as an expected failure.
- After the adapter failed, a controlled resident `LanguageModel` fixture created, prompted and destroyed one session.
- The app accepted exactly one `browser` revision with warmth **0.731**.
- Uncaught page exceptions, external requests and cloud frames were all zero.

This verifies fallback around a controlled provider. It does not demonstrate genuine resident Gemini Nano inference. The two optional-resource console errors are retained explicitly; the normal unconfigured application collectors reported no console/page errors or external requests.

## Interaction, restoration and export

The full gate exercised relative and Shift-fine rails, independent undo groups, keyboard fine steps, mesh selection, wireframe, Before-pane read-only materials, and scene-change selection clearing. Editing a selected Lab specimen preserved its four neighbors and global parameters. Exact zero factors survived reset, undo, redo, reload and export checks. Unsupported picked-material comparisons were rejected before inference, including comparative wording without an explicit pronoun.

GLSL keyboard compilation, diagnostic navigation and rejected-program rollback passed. Saved authored shaders and committed scenes restored; malformed stored content recovered safely. Cancelled speculative preview did not become a committed edit.

Synthetic persisted lifecycle events retained the same canvas, context, revision, camera and scene, with zero draws while suspended. CPU fixtures also verify that an explicit pause survives page suspension and restoration. **Genuine back/forward-cache restoration remains unverified:** actual history navigation produced a trusted `pageshow` with `persisted: false`, and this Playwright launch included its default `--disable-back-forward-cache` flag.

| Export | Verified result |
| --- | --- |
| GLB | 178,836 bytes; 90 nodes, 16 meshes and 89 mesh nodes; orbit and camera aspect preserved |
| PNG | Original export 2,750,580 bytes at 1920 × 1080 |
| Standalone HTML | 53,343 bytes; offline rendering and exported camera preserved |

The separately rendered studio PNG is full HD. The HTML-viewer screenshot is a browser capture of the exported viewer.

## Visual inspection and provenance

The lead and UI peer inspected all eleven original images: four scenes, desktop and phone specimen inspectors, the phone viewport, two natural-idle captures, the studio export and the standalone viewer. Full-image alpha checks found zero nonopaque pixels in every file. The capture method was `Page.captureScreenshot` with `fromSurface: false`; ordinary captures pause and drain rendering, while the two idle checks preserve natural inactivity.

| Scene or output | Image |
| --- | --- |
| Shrine workspace | [1920 × 1080](desktop-1920x1080.png) |
| Reactor | [1920 × 1080](reactor-1920x1080.png) |
| Alpine overlook | [1920 × 1080](alpine-1920x1080.png) |
| Material Lab | [1920 × 1080](lab-1920x1080.png) |
| Phone workspace | [390 × 844](mobile-390x844.png) |
| Studio export | [1920 × 1080](studio-1920x1080.png) |
| Offline HTML viewer | [1920 × 1080](standalone-1920x1080.png) |

Published PNGs use lossless IDAT recompression. Every complete decompressed scanline stream matches its original SHA256; pixels were not retouched. [The review record](visual-review-v1.7.json) includes original and published hashes, opacity results, source paths and phase receipts.

The initial v1.7 full run completed four phases but failed an overly narrow QA assertion that expected only one optional module failure. The shipped loader also preloads its optional static dependency. QA was corrected to derive and validate the precise noncore dependency closure. A controlled-only pilot then passed, but was never called an overall verification. The final release used a new complete run. [Both earlier attempts are retained](verification-v1.7-initial-attempts.json).

The initial executable core is **61,885 bytes gzip**. The complete distribution is **824,818 bytes**, including all Firebase chunks, worker and self-counted metadata. [The independent audit](build-size-audit-v1.7.json) recomputes every file, its gzip size, the static core graph and required cache inventory.

Prior v1.6 evidence remains accessible at [its published commit](https://github.com/Jacob-Met/viewportnano-hybrid-ai/tree/0a4514697be1a14a87bd470e714bc3ab2648ed5b/media). Its rejected compositor capture, interrupted attempts and unmerged renderer experiments remain separately labeled in this directory. [The observed v1.6 remote status](remote-publication-v1.6.json) records an Actions job that failed before a runner was allocated; local verification is not a claim that GitHub CI passed. Real configured Firebase services, actual Nano inference, hardware frame rate and runtime allocation profiling remain unverified in this environment.
