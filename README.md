# ViewportNano

**Shape light and materials in a live 3D scene.** Orbit four procedural studies, edit with a prompt or precision controls, compare revisions, and take the result with you as GLB, PNG or a standalone HTML viewer. Built with TypeScript and WebGL 2.

[Open the live studio](https://hamon-viewportnano.web.app/) · [Architecture](ARCHITECTURE.md) · [Firebase setup](FIREBASE_SETUP.md)

![ViewportNano shrine workspace](media/desktop-1920x1080.png)

## 60-second judge quickstart

1. Drag to orbit the shrine. Enter **“warmer light and wetter stone”** and click **Apply**. In **Auto hybrid**, this exact edit runs through the local compiler, not a model.
2. Press **Space** and move the divider to compare the old and new lighting. Press Space again to return.
3. Open **Inspector → Inference preference → Cloud**. Enter **“Set exposure to 1.3, cool the lighting and keep roughness unchanged”** and click Apply. The Inspector and footer report the actual source for the edit; look for **IN_CLOUD · Firebase AI Logic** on the hosted path.
4. Toggle **Airplane mode** and try **“reduce fog by 20%”**. The edit stays on this device. Use **Export** for the scene, a studio image, or a viewer you can open offline.

## Hybrid architecture

| Path | What runs | Result badge |
| --- | --- | --- |
| Exact edit | A deterministic compiler applies supported numeric/relative commands before model routing. | **Local compiler · no model** |
| Auto hybrid | Exact edits stay local; eligible model edits use Firebase AI Logic `PREFER_ON_DEVICE`. Larger structural requests can route directly to Gemini in the cloud. | **ON_DEVICE** or **IN_CLOUD** for Firebase results; local fallback is labeled separately |
| On-device / Airplane | Use a ready browser model or the local compiler. Airplane mode blocks cloud requests. | **ON_DEVICE**, **On-device · browser model**, or **Local compiler · no model** |
| Cloud | Route to Firebase AI Logic with Enterprise App Check. Validate the scene patch, including properties you asked to preserve, before committing. Failed cloud-only requests leave the scene unchanged. | **IN_CLOUD · Firebase AI Logic** on success |

For a close-up, choose **4 · Lab**, click a specimen, then change its roughness without changing its neighbors. The **GLSL** editor keeps the last working shader if a new draft won't compile. No sign-in is needed to try the studio.

## Run locally

```sh
bun install --frozen-lockfile
bun run build
bun run serve
# Open http://127.0.0.1:4173
```

```sh
bun run typecheck
bun test
```

The local build needs no Firebase settings. A hosted build uses `VIEWPORTNANO_PRODUCTION=1`; see [Firebase setup](FIREBASE_SETUP.md) for configuration and [browser evidence](media/README.md) for verification scope.

Licensed under [Apache-2.0](LICENSE).
