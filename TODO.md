# TODO

- [x] Home task composer — Provide task details, voice recording, photo/video capture and local file controls, attachment tray and Send. Sending text or attached media creates a browser-local in-progress task.
- [x] Tasks page — List in-progress and completed items, with controls to complete, reopen or delete.
- [x] Local persistence and migration — Store tasks in this browser, store binary attachments in IndexedDB, and migrate prior story/project drafts into the in-progress list without deleting the original local draft records.
- [x] Separate Edit Video page and toolbox — Preserve a separate editor, accessible navigation and grouped tools.
- [x] Timeline, video layers, groups, text, animation, effects, adjustments, compositing, audio and browser-supported video/GIF export — Implement the existing editor scope and document its browser/media limits.
- [x] Firebase Authentication and Firestore task/editor sync — Keep Firebase as a separate identity and sync layer; retain owner-scoped rules and local fallback. Live Firebase rules publication and cloud CRUD still require verification in Firebase Console.
- [x] Keep media local — Store task attachments in browser IndexedDB and editor source media in temporary object URLs; sync metadata only and do not upload source binaries.
- [ ] Google Drive and OneDrive file pickers — Add authorized access after the required provider app registrations and site origins are configured.
- [x] Optional modular AI provider layer — Remove Manus runtime AI URL/key and authentication dependencies. Default to no AI provider; support OpenAI, generic OpenAI-compatible APIs and optional Agnes through independent server-side keys/model settings. Provider keys stay out of client code. Main task/story AI does not invoke Pixabay tools.
- [x] AI task execution and story drafts — Preserve the authenticated `/api/ai/run` and `/api/story/generate` workflows using only the explicitly selected provider. Tasks save locally before AI work; three story drafts remain review-only until the user chooses one. No Manus credits or runtime credentials are used.
- [x] Independent Pixabay photo/video search — Add a dedicated Home search UI and `/api/pixabay/search` route. Use `PIXABAY_API_KEY` separately from AI, support both image and video results, safe search, result limits, URL validation and Pixabay source links.
- [x] Safe public link retrieval — When a task includes public HTTP/HTTPS links, retrieve bounded text and reject credentials, private/local addresses, redirects, unsupported content, oversized bodies and slow requests. Pin public destinations to mitigate DNS rebinding. Never fetch arbitrary links outside those supplied in a task.
- [x] Deployment asset alignment — Make Docker use the same static build script; exclude the unused Manus route manifest from deployed static output and use a local logo asset.
- [x] Provider and Pixabay unit tests — Add Node built-in tests with mocked network responses to verify optional-provider configuration and independent photo/video search.
- [x] Final validation and deployment — Seven Node tests, JS syntax checks, `git diff --check`, static build, local HTTP health/homepage check and runtime-reference scan passed. Commit `9b73352` was pushed to the connected `main` branch; Vercel marked its production deployment READY, and the live `/api/health` and homepage marker responded successfully.
- [ ] Photorealistic 3D-style image generation — Implement only after a provider/model is selected and verified; clarify that the result is an image, not a 3D mesh.
- [ ] Styled speech generation — Implement only through a verified supported provider/model, with truthful style limitations; do not add voice cloning or recording uploads without separate authorization.
- [ ] Video generation — Implement only through a verified supported provider/model with bounded prompts/duration/request/output and truthful cost/availability messaging.
- [ ] Music and sound-effects generation — Implement only through a verified supported provider/model with bounded prompts and output length.
- [ ] Provider transparency — Document actual selected provider/model, privacy, authentication, usage, quotas and unsupported modes before enabling any additional generation capabilities.

## Smart Navigation Drawer

- [ ] Shared route navigation — Replace prominent page navigation on Home, Tasks and Edit Video with a responsive overlay drawer. Link only to implemented destinations, include New task, close controls and a Settings shortcut, and preserve account controls.
- [ ] Existing-data recent activity — Reuse current task records and saved editor workspace only. Reopen, rename and delete the corresponding existing user-owned records; do not create conversations, projects or history stores.
- [ ] Search and truthful history — Search saved tasks, assistant responses, attachment metadata and implemented tools. Do not imply independent chat or generated-media histories are persisted.
- [ ] Accessible responsive behavior — Support desktop compact state, mobile backdrop/outside dismissal, keyboard/Escape, screen readers, reduced motion, light/dark settings and the existing Capacitor/static build pipeline.
