# FrameForge Studio

FrameForge Studio is a browser-based personal task workspace and video editor. The Home page captures tasks, local attachments, voice notes and story ideas. Tasks can be tracked as in progress or done. The separate editor arranges local footage and media on a timeline and exports browser-supported WebM or GIF output.

The deployed application does not call Manus services. Manus is used only as the development and editing platform for this repository. The runtime has no `MANUS_API_URL` or `MANUS_API_KEY` dependency.

## Run and test locally

Use Node.js 22 or newer. From the repository root:

```bash
npm test
npm run build
FRAMEFORGE_STATIC_DIR=dist node server.js
```

Then open <http://localhost:3000>. The test suite uses Node's built-in test runner and mocked provider/Pixabay responses; it does not consume external API quota. `/api/health` is an unauthenticated health check.

## Optional AI providers

AI is disabled by default. Task responses and story drafts need an AI provider, but the app itself, local editor, task storage and Pixabay search do not require one. Select exactly one provider with `FRAMEFORGE_AI_PROVIDER`:

- `none` (default) disables AI calls.
- `openai` uses `OPENAI_API_KEY` and `OPENAI_MODEL`. Optionally set `OPENAI_BASE_URL`; it defaults to `https://api.openai.com/v1`.
- `openai-compatible` uses `FRAMEFORGE_AI_BASE_URL`, `FRAMEFORGE_AI_API_KEY` and `FRAMEFORGE_AI_MODEL` for a compatible external service.
- `agnes` is an optional OpenAI-compatible provider. It uses `AGNES_API_KEY`, `AGNES_MODEL` (default `agnes-2.5-flash`) and optionally `AGNES_API_BASE_URL` (default `https://apihub.agnes-ai.com/v1`). The official Agnes documentation describes its OpenAI-style interface and base URL; the official integration repository lists the default text model ([API overview](https://wiki.agnes-ai.com/en/docs/overview), [Agnes AI skills and model catalog](https://github.com/AgnesAI-Labs/skills)).

For example, in a local shell:

```bash
FRAMEFORGE_AI_PROVIDER=openai-compatible \
FRAMEFORGE_AI_BASE_URL=https://api.example.com/v1 \
FRAMEFORGE_AI_API_KEY=your-key \
FRAMEFORGE_AI_MODEL=your-model \
FRAMEFORGE_STATIC_DIR=dist node server.js
```

For Vercel, configure only the keys for the provider you choose as server-side Environment Variables in the project dashboard, then redeploy. Never put provider keys in client files, commit them, or return them to the browser. Provider usage may incur charges or quota limits under that provider's account. No provider is selected or required by default. Agnes, Pixabay and the Manus development platform are not prerequisites for another provider to work.

The generic adapter sends OpenAI-compatible chat-completion messages to the configured provider. It does not make tool calls. AI-generated stories and task answers are distinct from stock-media search. When a task includes public links, bounded excerpts from those links may be included in the request to the selected AI provider; do not include confidential information in links or task text.

## Independent Pixabay search

Home includes a separate Pixabay search control for photos and videos. It calls `/api/pixabay/search` directly and does not route through the AI adapter. Set `PIXABAY_API_KEY` as a server-side environment variable to enable it. The route accepts authenticated searches, uses safe search, returns up to five results with Pixabay source links, and validates returned asset URLs before they reach the browser. Searching Pixabay does not require an AI provider; configuring an AI provider does not require Pixabay.

The Pixabay key has its own account quota and must remain server-side. The browser UI requires a signed-in Firebase account to use the API, but not an AI provider. Image/video search returns existing Pixabay stock media, not generated content. The optional `test-pixabay.js` script can manually exercise the image endpoint with a key in the environment; avoid putting the key in shell history or logs.

## Firebase, identity and local data

Firebase Authentication and Firestore are a separate application identity/sync layer, not Manus runtime authentication. The static client is configured for Firebase project `gjoe-video-editor` in [`firebase.js`](firebase.js). Email/Password Authentication must be enabled in Firebase Console, and the deployed site's domain must be allowed under Authentication's authorized domains. The browser client configuration is intended to be public; it is not a service-account credential. Never put a service-account key or private API secret in the static site.

Signed-in task details, status and attachment metadata sync under `/users/{uid}/tasks/{taskId}`. Editor layer/settings metadata syncs under `/users/{uid}/projects/editor`. Existing browser-local tasks are not automatically imported into an account. Binary task attachments remain in this browser's IndexedDB. Editor media uses temporary object URLs and is not uploaded or saved to Firestore. When unauthenticated or when Firestore is unavailable, local task and editor functionality remains available; API-backed task AI, story generation and Pixabay searches require Firebase sign-in.

[`firestore.rules`](firestore.rules) restricts task/project reads and writes to the authenticated user's UID path and denies other document paths. Publish it from Firebase Console under **Firestore Database → Rules** for the `(default)` database. The project owner previously reported that the database exists in `us-central1`; live rules and authenticated CRUD still need to be confirmed in Firebase Console. Do not broaden the rules to public access.

## Task and story behavior

Sending a text task saves it locally first. With a signed-in user and a configured AI provider, the task text is sent to `/api/ai/run`; if the provider is disabled or fails, the saved task remains available and shows an error. Attachments are not sent to the AI provider. Story generation is a separate explicit action at `/api/story/generate`: a signed-in user can request three titled drafts from an idea of up to 2,000 characters. Choosing a draft places it in the composer for review; it is not automatically submitted or saved as a task.

The server verifies Firebase ID tokens and derives the user identity from the verified token. It applies request size limits, per-user throttling and time budgets. Public link retrieval is limited to up to three explicitly supplied HTTP/HTTPS links. Credential-bearing URLs, redirects, private/local addresses, unsupported content types and oversized/slow pages are rejected. Public excerpts are untrusted input and may be sent to the selected AI provider. Local media binaries are excluded.

## Editor limits

The editor uses browser media decoding, Canvas, `MediaRecorder` and an in-page GIF encoder. WebM export depends on browser encoder support. GIF export is silent and limited to eight seconds at 320 × 180 and 12 frames per second, with a 256-colour palette. Browser codec, file size, memory and CPU constraints apply. Audio capture and mixing vary by browser. Microphone recording requires permission and works on HTTPS or localhost.

Cloud file picking is not connected. Before adding it, configure a Google Drive Web OAuth client and browser-restricted API key, enable the Drive API, and register the final site origin. For OneDrive, configure a Microsoft Entra single-page app and delegated file-read permission.

## Deployment

The repository's `main` branch is connected to the Vercel project `frameforge-new-version`; pushes to that branch continue the Git-based production deployment workflow. Vercel documents production deployments from the configured production branch in its [Git deployment guide](https://vercel.com/docs/deployments/git). Add AI provider and Pixabay keys only through Vercel project Environment Variables. After changing environment variables, redeploy for the server runtime to receive them.
