# Firebase setup

The unconfigured app uses **Local Hybrid Demo** as its deterministic fallback; a successful call to an already resident native model is labeled **Browser LanguageModel**. These steps enable real cloud inference and persistence; local tests alone do not verify a deployed Firebase project.

## Configure

1. Register a Firebase web app. Enable Firebase AI Logic with the Google AI backend.
2. Enable Anonymous Auth, create Firestore, and register App Check with **reCAPTCHA Enterprise**. Authorize the intended domains.
3. Copy `.env.example` to `.env`. Fill in the web app's API key, project ID, app ID, auth domain, bucket, sender ID, and Enterprise site key.
4. Set `FIREBASE_AI_MODEL` to a model available to your project. The default is `gemini-2.5-flash`.
5. Optionally define Remote Config's numeric `complex_prompt_chars` value (30–2000, default 150).

Only explicitly allowlisted public web configuration enters the build. Never add a service-account credential. `.env` is ignored by git.

## Local App Check debug mode

Set `FIREBASE_APPCHECK_DEBUG_TOKEN` to a registered debug token and `FIREBASE_ALLOW_DEBUG_TOKEN=true` only for a local debug build. A debug token is excluded unless the opt-in is exactly `true`. The value `true` requests browser-side token generation; register the generated token in App Check. Remove debug settings and rebuild before production.

## Build and deploy

```sh
bun install --frozen-lockfile
bunx tsc --noEmit
bun test
bun run build
bun run serve
```

After local configured testing, use an authenticated CLI to deploy the intended project:

```sh
bunx firebase-tools deploy --only hosting,firestore:rules --project your-project
```

The provided rules restrict `users/{uid}/...` to that authenticated user. There is no public read/write rule. Anonymous Auth has no account-linking flow; clearing its credentials can create a new user.

Queued revisions keep the owner assigned before their first write. Switching to another user does not move those pending records into the new account; new revisions can synchronize under the new owner, while retries retain their original UID and document ID. The 40-record limit applies to nonpending history, including local-only and cloud-acknowledged records, so an extended offline session does not discard pending revisions merely to keep the history short.

Durable replay requires local storage and a short browser Web Lock. If the browser cannot lock or persist an owner binding, editing continues locally and cloud replay waits. Storage quota remains a limit; edits retained only in memory do not survive a reload. Test a lost acknowledgement and an account change before relying on configured synchronization.

## Verify the live path

Select Cloud and apply a structural prompt. Confirm **Firebase AI · cloud**, `InferenceSource.IN_CLOUD`, valid App Check, and the authenticated user's Firestore revision. Test access isolation with another user. Switch to Airplane Mode during an outstanding request, then restore connectivity and check queued synchronization. Cloud-only mode must refuse an offline request.

For a targeted material check, select an After-pane Lab specimen and request “reduce selected metalness by 20%.” Auto and device-only compile supported specimen factors before inference. Explicit Cloud mode keeps its cloud route and validates its response against the captured specimen, requested factors and resolved numeric values, with one repair attempt. Picking another target or losing the graphics context cancels the pending result. Before-pane or missing selections must leave the scene unchanged.

Reload with Airplane Mode enabled and confirm the badge and device-only route remain selected. Stored routing is applied before pending revisions can synchronize; leaving Airplane Mode restores Auto, which can replay the queue. Choosing the device-only route while online also suspends cloud synchronization.

For device inference, use a compatible browser with an already resident LanguageModel. Check the returned inference source and measured latency. No model download starts automatically. Adapter fixtures do not prove a particular Nano version or real hardware latency.

When the browser reports offline, a device request with confirmed native residency goes directly to the browser provider. This avoids requesting an optional Firebase module during a cold offline visit, even if a previous session happened to cache that module. The chosen provider also handles its one permitted schema repair after a reconnect. Its footer label is **Browser LanguageModel**, with unknown model token counts and zero model API cost.

When the browser reports online, configured requests retain Firebase AI Logic, including application Airplane Mode and explicit device-only mode. A failed optional module import can fall back to the resident browser provider, while a failed SDK inference does not start a second native attempt. A native operation failure uses the existing deterministic fallback when the command is supported. Cancellation prevents a stale revision, but it cannot recall a resource request already issued by preceding work.

If the app remains local, rebuild and check configuration completeness. App Check failures usually require verifying the Enterprise key, domain or debug-token registration. Cloud failures require checking AI Logic, the model ID, quota, and project billing. Do not record live success until these checks pass.
