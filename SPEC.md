# ViewportNano — Technical & Craft Specification

**Target:** #BuildHybridAI 2026 (Google / Firebase AI Logic — Nov 30, 2026 @ 2:00 PM PST) + Reusable Gunzu Studio 3D/Shader Core.  
**License:** Apache-2.0 (keep root LICENSE intact).

---

## 1. Core Thesis (Why Hybrid AI Is Essential Here)
Interactive 3D lookdev & shader authoring breaks under cloud-only LLMs:
- **90% of edits are rapid micro-tweaks** ("warmer sunset rim light", "wetter basalt puddles", "crank bloom threshold", "fix GLSL vec3 typo") — waiting 3–8 seconds and burning cloud tokens on every tweak destroys creative flow.
- **10% of edits are heavy structural leaps** ("rebuild as an articulated gothic cathedral mech with volumetric light shafts", "write a custom raymarched cloud-sea fragment shader") — too complex for a small on-device model.

**ViewportNano** solves both with one unified **Firebase AI Logic Hybrid Inference** pipeline:
1. **Tier 1 — On-Device (prefer_on_device / only_on_device via Chrome Gemini Nano 4):** <150ms latency, $0.00 cost, works **100% offline / Airplane Mode** for instant scene/material/lighting/camera/GLSL-fix mutations.
2. **Tier 2 — Cloud (only_in_cloud via Firebase AI Logic Gemini):** Heavy multi-object procedural geometry & complex multi-pass GLSL shader synthesis.
3. **Speculative Hybrid Mode:** On complex prompts, On-Device Nano immediately applies a <150ms palette/lighting preview while Cloud Gemini streams the full structural geometry + shader upgrade behind it.

---

## 2. Official Firebase AI Logic Integration (Zero-Stall Design)
Wire the real Firebase JS SDK (irebase/app, irebase/ai, irebase/app-check, irebase/firestore, irebase/auth, irebase/remote-config) cleanly via VITE_FIREBASE_* env vars:
- **App Check:** Required by #BuildHybridAI rules; support VITE_FIREBASE_APPCHECK_DEBUG_TOKEN cleanly.
- **Hybrid Modes:** Expose live UI toggle for Auto Hybrid (prefer_on_device + automatic escalation), Force On-Device / Airplane Mode (only_on_device), and Force Cloud (only_in_cloud).
- **Firestore + Auth:** Persist project revisions, prompt history, and hybrid telemetry (with offline IndexedDB / localStorage cache that syncs automatically on reconnect).
- **Remote Config:** Drive routing thresholds (local_complexity_threshold, speculative_preview_enabled, cloud_model_name).
- **Cold-Boot Local/Browser Fallback:** When VITE_FIREBASE_API_KEY is absent (or Chrome Gemini Nano flag isn't enabled on a judge's machine), detect real browser LanguageModel / window.ai first, then fall back to an honest, clearly badged **Interactive Hybrid Simulation Mode** backed by a real deterministic scene/shader compiler so every button, offline toggle, revision diff, and export works cold with zero crashes.

---

## 3. Hard Performance & Visual Craft Budgets
- **Stack:** Pure **TypeScript + Vite + raw WebGL2** (zero Three.js bloat, zero Python scripts in repo).
- **Frame Rate:** Locked **60 FPS** (p95 < 16.6ms) at 1920x1080 desktop & 390x844 mobile; zero per-frame heap allocations in the render loop; dynamic DPR cap <= 2.0.
- **Visual Bar (Zero Untextured Primitives):**
  - Procedural articulated/beveled/lofted geometry + instanced particles/foliage.
  - Procedural PBR maps (normal, roughness, AO, wet puddles, brushed metal, stone, emissive).
  - Real directional **PCF soft shadow map**, hemisphere sky + flickering dynamic point lights, height/distance fog, Fresnel rim-lighting, **HDR ACES Filmic tonemapping + dual-Kawase selective bloom**.
  - **GLSL Auto-Rollback:** Live shader edits compile cleanly with line-accurate error capture and auto-rollback to last known-good program on compile error (never black-screen the viewport).
- **4 Hero Cold-Load Scenes:**
  1. *Rain-Slicked Cyber Torii Shrine*
  2. *Orbital Mech-Bay Power Core*
  3. *Alpine Volcanic Touge Overlook*
  4. *Procedural PBR & GLSL Shader Lab*
- **1-Click Real Exports:** Standalone single-file .html, valid binary .glb (glTF 2.0), and 1920x1080 studio .png.

---

## 4. Judging Rubric Alignment (What Makes Judges Give 10/10)
1. **Technological Implementation (50%):** Live DevTools/Telemetry HUD showing real per-turn ON-DEVICE NANO (ms, $0.00) vs CLOUD GEMINI routing, working **Airplane Mode toggle** proving offline local inference, App Check + Firestore + Remote Config wired cleanly, zero console/WebGL errors.
2. **Quality of the Idea & Craft (50%):** Feels like a real pro tool (Blender × Linear × Teenage Engineering), not a toy demo. Split-screen Before/After revision slider, click-to-select 3D objects, live GLSL drawer, and stunning 60 FPS visuals on second 1.
3. **Required Deliverables in Repo:**
   - Clean README.md + FIREBASE_SETUP.md (30-second .env + irebase deploy guide)
   - DEVPOST_SUBMISSION.md (tight 2-minute YouTube demo script + Devpost copy)
   - media/ with verified 1920x1080 screenshots (hero scenes, offline mode proof, before/after split, GLSL live edit, mobile view)