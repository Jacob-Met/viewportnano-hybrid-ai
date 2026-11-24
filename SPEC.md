# ViewportNano — Technical, Performance & Visual Craft Specification

**Target:** #BuildHybridAI 2026 (Google / Firebase AI Logic — Nov 30, 2026 @ 2:00 PM PST) + Reusable Gunzu Studio 3D/Shader Core.  
**License:** Apache-2.0 (keep root LICENSE intact).

---

## 1. Core Thesis (Why Hybrid AI Is Essential Here)
Interactive 3D lookdev & shader authoring breaks under cloud-only LLMs:
- **90% of edits are rapid micro-tweaks** ("warmer sunset rim light", "wetter basalt puddles", "crank bloom threshold", "fix GLSL vec3 typo") — waiting 3–8 seconds and burning cloud tokens destroys creative flow.
- **10% of edits are heavy structural leaps** ("rebuild as an articulated gothic cathedral mech with volumetric shafts", "write a custom raymarched cloud-sea shader") — beyond a small on-device model.

**ViewportNano** solves both with one unified **Firebase AI Logic Hybrid Inference** pipeline:
1. **Tier 1 — On-Device (prefer_on_device / only_on_device via Chrome Gemini Nano 4):** <150ms latency, $0.00 cost, works **100% offline / Airplane Mode** for instant scene/material/lighting/camera/GLSL-fix mutations.
2. **Tier 2 — Cloud (only_in_cloud via Firebase AI Logic Gemini):** Heavy multi-object procedural geometry & complex multi-pass GLSL shader synthesis.
3. **Speculative Hybrid Mode:** On complex prompts, On-Device Nano immediately applies a <150ms palette/lighting preview while Cloud Gemini streams the full structural geometry + shader upgrade behind it.

---

## 2. Lean, Optimized Stack (Bun + Pure TypeScript + Raw WebGL2)
- **Toolchain:** **Bun** (un install, un build --minify --target=browser, un test, un dev/static server) — **NO npm, NO Vite, NO webpack, NO React/Tailwind/Three.js bloat, NO Python scripts.**
- **Zero-Framework DOM + CSS:** Hand-crafted modular TypeScript DOM components + clean native CSS custom properties. Target total gzipped JS+CSS bundle < 180 KB (excluding Firebase SDK chunks).
- **Render Loop Discipline:** Locked **60 FPS (p95 < 16.6ms)** at 1920x1080 desktop & 390x844 mobile. Pre-allocated Float32Arrays/matrices, zero per-frame heap allocations, instanced draw batches, dirty-flag uniform uploads, dynamic DPR cap <= 2.0.

---

## 3. Anti-AI-Slop Industrial UI Standard (STRICT — REJECT GENERIC AI UI)
This must look and feel like a **precision Swiss/Japanese hardware & graphics instrument** (DaVinci Resolve × Teenage Engineering × Blender), NEVER like a copy-paste AI SaaS template:
- **HARD BANS:**
  - ZERO purple/indigo/cyan neon gradients or glowy drop-shadows
  - ZERO sparkle/wand emojis or "AI Magic!" marketing fluff
  - ZERO thick frosted glassmorphism blur cards floating randomly over the scene
  - ZERO default ugly browser <input type="range"> or <select> controls
  - ZERO wasted landing-page hero banners — boot **straight into the live 60 FPS 3D viewport (85%+ of the screen)**
- **Visual System:**
  - Matte dark surfaces: #0A0B0D canvas void, #111317 panel chrome, #191C22 elevated control, crisp 1px solid #242830 hairline dividers, tight 2px–4px corner radii.
  - Ink: #EDEAE4 primary, #8C929E secondary, #565C68 muted.
  - Strictly TWO functional signal colors: **Vermilion #E54D2E** (On-Device Nano / active selection / live offline badge) and **Steel #4E8FF7** (Cloud Gemini escalation).
  - Typography: Clean geometric sans for labels + **tabular-nums monospace** for every numeric readout (ms, FPS, draw calls, $0.00 saved, slider values, GLSL line numbers).
  - Custom scrubbable horizontal parameter rails (drag left/right to scrub smoothly, double-click to reset), crisp keyboard shortcuts (1–4 scenes, O Airplane Mode, W wireframe, Space compare Before/After, Cmd/Ctrl+Z undo).
  - **Mandatory Lead Visual Check:** If any screenshot looks like generic AI slop, cramped text, misaligned borders, or low-contrast mud, reject and redesign immediately.

---

## 4. Official Firebase AI Logic Integration (Zero-Stall Design)
Wire the real Firebase JS SDK (irebase/app, irebase/ai, irebase/app-check, irebase/firestore, irebase/auth, irebase/remote-config) via FIREBASE_* build-time/env config (.env.example, irebase.json, FIREBASE_SETUP.md for 30-second live deploy):
- **App Check:** Required by #BuildHybridAI rules; support FIREBASE_APPCHECK_DEBUG_TOKEN.
- **Hybrid Modes:** Live UI switch for Auto Hybrid (prefer_on_device + auto escalation), Airplane / On-Device (only_on_device), and Cloud (only_in_cloud).
- **Firestore + Auth + Remote Config:** Persist revisions, prompt history, telemetry, and routing thresholds (with offline IndexedDB/localStorage cache + auto-sync).
- **Cold-Boot Local/Browser Fallback:** When Firebase config is absent, detect real browser LanguageModel / Chrome Built-in AI first, then fall back cleanly to an honest, clearly badged **Local Hybrid Demo Mode** backed by a real deterministic scene/shader compiler so every interaction, offline toggle, revision diff, and export works cold with zero errors.

---

## 5. 3D Visual Bar, Hero Scenes & Exports
- **Real PBR + Stylized-Realism WebGL2 Pipeline:** Procedural beveled/lofted/articulated geometry (ZERO plain untextured cubes), procedural normal/roughness/AO/puddle maps, directional PCF soft shadow map, hemisphere sky + dynamic flickering point lights, atmospheric fog, Fresnel rim light, HDR ACES Filmic tonemapping + dual-Kawase selective bloom.
- **GLSL Live Editor + Auto-Rollback:** Line-accurate WebGL2 compile error capture + automatic rollback to last good shader on error (never black-screen).
- **4 Cold-Load Hero Scenes:**
  1. *Rain-Slicked Cyber Torii Shrine*
  2. *Orbital Mech-Bay Power Core*
  3. *Alpine Volcanic Touge Overlook*
  4. *Procedural PBR & GLSL Shader Lab*
- **1-Click Exports:** Standalone single-file .html, valid binary .glb (glTF 2.0), and 1920x1080 studio .png.
- **Required Submission Docs:** README.md, FIREBASE_SETUP.md, DEVPOST_SUBMISSION.md (tight 2-min YouTube demo script), and verified 1920x1080 + mobile screenshots in media/.