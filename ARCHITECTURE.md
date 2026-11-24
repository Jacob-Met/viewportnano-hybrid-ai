# ViewportNano architecture

Read SPEC.md first. One product: a fullscreen live 3D instrument, immediate tactile edits, honest hybrid routing, reversible revisions, portable exports. No framework, external fonts, icon library, image network dependency, or landing page.

## Ownership and coordination

Lead owns src/main.ts, src/contracts.ts, build/serve scripts and root documentation/config. p1 owns src/engine/; p2 owns src/ai/ and src/firebase/; p3 owns src/ui/ and tests/. Isolated worktrees /workspace/wt/p1, p2, p3; branches feat/p1-engine, feat/p2-hybrid-ai, feat/p3-ui-qa. No peer edits outside its modules. Ask Lead before altering shared contracts. Use `. /workspace/env.sh` for every shell command. No nested workers. Only GitHub MCP for this repository. Never change SPEC.md or LICENSE.

## Module interface (canonical: src/contracts.ts)

- p1 exports `createEngine(canvas: HTMLCanvasElement, initial: SceneState): Engine` from src/engine/index.ts. Starts its own requestAnimationFrame loop, caches all loop temporaries. Implements 4 procedural scenes and bounded StructurePart geometry. Engine owns orbit camera and rendering; setState only called for changes. Compare renders current and previous state split by scissor; export must reflect current scene. Shader edits must retain last working program on failure. No thrown errors on device/context loss.
- p2 exports `createAIRouter(): AIRouter` from src/ai/index.ts. Optional build configuration is `globalThis.__FIREBASE_CONFIG__` injected by build script; declared in src/env.d.ts. Read SDK types from node_modules, do not guess. Keep SDK modules in lazy imports, no Firebase network activity without complete config. Local deterministic compiler is labeled Local Hybrid Demo, never labeled Gemini. Browser LanguageModel only claimed after capability and actual execution evidence. only_in_cloud refuses local substitution if unavailable; only_on_device never sends cloud requests. cancel invalidates pending work. Validate finite numeric ranges, shape count <=96 and shader size limits before returning patches. Offline set synchronously disables cloud routes and suspends Firebase networking. Persist safely without unhandled rejection.
- p3 exports `createUI(root: HTMLElement, actions: UIActions): UIView` from src/ui/index.ts and imports its own native CSS. Creates canvas and minimal fullscreen shell. Full-bleed canvas, small top toolbar, compact scene index, bottom prompt and numeric telemetry, collapsible parameter panel. Matte dark dividers, vermilion/steel state colors, concise editorial scene title. Default viewport must remain >85% visible. Mobile does not show a permanently open inspector. Custom rails are accessible role=slider with keyboard+pointer support. No native range/select.
- Lead stores scene state, revision before/after and undo/redo, joins every user action to engine/router/UI, rejects stale async completions, and exposes `window.__VIEWPORTNANO__` for QA: ready, getState(), getMetrics(), runPrompt(text), setScene(id), setOffline(bool), compileShader(source), exports through UI.

## Build and QA

`bun install`; `bunx tsc --noEmit`; `bun test`; `bun run build`; `bun run verify`. Browser core JS/CSS gzip budget <180KB excluding lazy Firebase chunks. scripts/build.ts bundles src/main.ts to dist with splitting/minification and generates dist/index.html, offline service worker, and build metrics. scripts/serve.ts is a Bun static server bound to 0.0.0.0:4173, with path traversal protection. tests/verify.mjs starts server if needed, uses system /usr/bin/chromium with SwiftShader flags, records actual renderer, RAF and JS CPU timings, console/WebGL errors and screenshots. Software renderer timing must never be passed off as hardware 60fps. Verify cold boot, all four scenes, mobile, offline prompt, undo, compare, valid and invalid GLSL rollback, GLB header, PNG dimensions, standalone HTML offline load. Meaningful core validator/router tests in tests/*.test.ts.

## Persistence and integrity

Local revision history is bounded and versioned, with parse/schema checks. Firestore data stays under authenticated users/{uid}/ paths. Config absence is normal and visible in the UI. App Check before cloud requests. No secrets in repo. Firebase web configuration is public; debug token only in local .env, never committed or automatically shipped in production. All costly cloud requests require explicit user action in the product. No invented savings, costs, model version or performance readings.

## Rendering and revision invariants

Indexed topology preserves hard normals. Main-view and reflected-view instance lists stay resident and only upload when their visible membership changes. Each comparison scene owns its own shadow, reflection and atmosphere caches; exposure and bloom do not invalidate lighting caches. RAF work reuses typed arrays, including percentile scratch. Dynamic resolution has a perceptual lower bound on software-rendered phone viewports: the shorter drawing-buffer edge stays at least 224 pixels when the CSS viewport permits it. Hardware quality policy remains separate.

Selection refers to the actual ray-picked mesh and comparison pane. Its vermilion silhouette respects depth; selection never alters GLB or PNG content. Replacing selected geometry or removing its comparison revision clears both the engine outline and the UI label. Material-only edits retain the selection.

Speculative results render transiently without mutating the committed revision. Cancellation invalidates the request epoch and immediately restores committed geometry, shader and telemetry. Saved scene parsing preserves valid manually authored GLSL independently of the stricter generated-patch grammar. The real WebGL compiler remains authoritative: rejected source retains the last working program, and rejected cold-start shader text is removed from canonical persisted state. Context restoration retains the compiled source.

UIActions.param accepts an optional gesture token. A pointer drag sends one token across its entire lifetime, including pauses, and creates no revision on pointer-down. The next drag or explicit reset sends a new token. Keyboard edits retain bounded time coalescing. Successful shader compilation synchronizes the active source marker; failed compilation preserves the editable draft and last working material.

Exports capture actual camera state independently of scene revision data. Standalone HTML embeds an engine-local orbit snapshot and keeps the shared touch/pinch controls. GLB adds a standard perspective camera node with world transform, field of view, aspect ratio and clipping planes from the rendered view. Selection and the comparison divider remain editing aids and are excluded from studio exports.

Local direction parsing scopes numeric and relative changes to each material control. Asset references alone do not imply geometry creation or forced cloud escalation. Backend telemetry describes the route actually used; device-preferred Firebase inference may still use cloud when no resident model is available.

Explicit preservation directions filter local, speculative and validated model patches before commit. A local-only heavy request returns one final result without an unnecessary intermediate preview; a request awaiting inference may preview allowed changes. Concurrent resident-model capability checks share their probe without sharing individual callers' cancellation. A first unresolved browser capability probe remains bounded at 1.2 seconds, separate from inference latency targets.

## Evidence policy

Browser QA records a cold sample and a separate sample after drawing-buffer dimensions settle. Both retain real RAF p95, internal resolution and observed JavaScript frame CPU time; adaptation costs are not erased. Screenshots capture the actual viewport after timing and explicitly pause only while draining and capturing compositor output. The report identifies software rendering, fixtures, configured network requests and unverified real-hardware/model targets. Performance results from tiny native fixtures are kept distinct from whole-application browser measurements.
