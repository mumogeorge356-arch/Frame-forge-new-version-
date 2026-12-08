# FrameForge Studio — implementation and design plan

## Product scope and architecture

Keep the existing three-page FrameForge Studio experience and browser-based editor intact. The Home task composer, Tasks page and Edit Video workspace remain usable without AI. The deployed runtime must not call Manus services or require Manus runtime credentials. Firebase Authentication/Firestore remain a separate application identity and sync layer; local task/editor use remains available without sign-in, while API features require a verified Firebase user.

AI calls are routed through a modular server-side provider interface. No provider is selected by default. OpenAI, generic OpenAI-compatible services and Agnes AI are optional choices; each uses its own server-side key and model/base URL settings. An AI provider must not depend on Manus, Agnes, Pixabay or another provider. The assistant uses only chat completions and does not call tools.

Pixabay photo and video search is a separate service and authenticated API route. It works with AI disabled, uses its own `PIXABAY_API_KEY`, performs safe searches, returns existing stock media and source links, and applies bounded results, caching and URL validation. Pixabay is not an AI model or image/video generation engine.

The Node backend serves narrowly scoped `/api/ai/run`, `/api/story/generate` and `/api/pixabay/search` routes plus `/api/health`. AI task/story requests and Pixabay searches require verified Firebase ID tokens; the server derives the UID from the token, never from caller-supplied data. Local tasks/editor data remain usable when signed out or when external APIs are unavailable.

The static browser app keeps the existing three page routes, local attachment behavior and browser-based editor. Attachments remain local and are excluded from AI requests. Public-page retrieval remains bounded to explicitly supplied safe public links; excerpts may be sent to the selected AI provider and are treated as untrusted source material.

## Provider and deployment configuration

- `FRAMEFORGE_AI_PROVIDER=none` is the default. Supported explicit values are `openai`, `openai-compatible` and `agnes`.
- OpenAI uses `OPENAI_API_KEY`, `OPENAI_MODEL` and optional `OPENAI_BASE_URL`.
- Generic compatible providers use `FRAMEFORGE_AI_BASE_URL`, `FRAMEFORGE_AI_API_KEY` and `FRAMEFORGE_AI_MODEL`.
- Optional Agnes uses `AGNES_API_KEY`, optional `AGNES_MODEL` (default `agnes-2.5-flash`) and `AGNES_API_BASE_URL` (default `https://apihub.agnes-ai.com/v1`). See the [official API overview](https://wiki.agnes-ai.com/en/docs/overview) and [official Agnes AI skills/model catalog](https://github.com/AgnesAI-Labs/skills).
- Pixabay independently uses `PIXABAY_API_KEY`.

All secrets stay in the server environment and are never bundled into static files. No configured provider is mandatory for another. The linked Vercel project's production branch is `main`; pushing the authorized changes to that branch continues its Git-based deployment workflow. Verify the Vercel build and `/api/health` after the push. Live provider checks require the project owner to configure keys and may incur provider usage.

## Feature modules

- `server.js`: static serving, health, Firebase token verification, throttled/limited API routes and safe public-page retrieval.
- `providers/`: provider registry and OpenAI-compatible chat adapter; AI disabled by default.
- `pixabay.js`: standalone safe-search adapter for Pixabay photo/video endpoints, independent of AI providers.
- `index.html`, `app.js`, `app.css`: preserve the task/story composer and add direct, accessible Home photo/video search and validated results.
- `firebase.js`, `firestore.rules`: preserve Firebase sign-in and owner-scoped sync; do not make identity a Manus dependency.
- `scripts/build-static.sh`, `Dockerfile`, Vercel configuration: use the same maintained static asset list and retain the existing same-origin API deployment shape.
- `README.md`, `TODO.md` and this plan document provider setup, data boundaries and test steps.

## Design

- **Design Movement:** restrained cinematic editing console, inspired by broadcast control-room hardware softened with FrameForge’s established dark editorial styling.
- **Core Principles:** tools are grouped by intent; media preview remains visually dominant; every active setting has immediate feedback; provider/model limits are stated honestly.
- **Color Philosophy:** near-black graphite makes media the brightest surface, while restrained orchid marks selection and active generation; muted gray separates secondary controls.
- **Layout Paradigm:** preserve the current Home and editor compositions; show task responses inline in the corresponding task card and Home story choices below their input.
- **Signature Elements:** orchid active-task edge; compact labeled controls; unobtrusive response status.
- **Interaction Philosophy:** submit a task for a bounded assistant response, or explicitly ask the signed-in AI to draft three varied stories from an idea; let the user review/edit a draft before sending it. Keep local task saving available when services fail.
- **Animation:** brief 120–180 ms state transitions; no decorative motion during generation/playback; honor reduced-motion preferences.
- **Typography System:** retain DM Sans for controls/body and Space Grotesk for headings; keep labels compact but legible.
- **Brand Essence:** a focused task workspace with an independent task assistant, stock-media search and creative editor; precise, calm, resourceful.
- **Brand Voice:** direct, useful, and explicit about state. Example lines: “Your task is saved; the assistant is working on it.” “Your story drafts are ready to review.”
- **Wordmark & Logo:** preserve the existing FrameForge wordmark and local logo assets.
- **Signature Brand Color:** soft orchid `#b69cff`.

## Smart Navigation Drawer roadmap

The shared navigation drawer remains a separate product improvement. It should overlay rather than reserve workspace width, provide Home, New task, Tasks and Edit Video destinations only, and preserve Settings and account controls. Recent activity and search must reuse current local/cloud task and editor records without inventing conversation or generation histories. Support keyboard/touch access, Escape and outside dismissal, screen readers, light/dark settings, reduced motion and the existing Capacitor/static asset pipeline.
