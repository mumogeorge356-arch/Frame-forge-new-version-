# Z-Image Turbo integration

FrameForge Image Studio connects to the public Tongyi-MAI/Z-Image-Turbo Hugging Face Space through Streamable HTTP MCP at `https://tongyi-mai-z-image-turbo.hf.space/gradio_api/mcp/`. The selected engine is optional; FrameForge's own Image Studio remains the user interface and does not require Pixabay, Agnes, or a Manus runtime service.

## Tool contract

The saved discovery response is in [z-image-space-schema.json](z-image-space-schema.json). The tool is `Z_Image_Turbo_generate`. Its JSON Schema does not include a top-level `required` list; the tool description identifies `prompt` as the generation input, and the backend requires it. Supported settings include `resolution` (Space-provided enum), `seed` (integer), `steps` (number), `shift` (number), and `random_seed` (boolean), each of which has a Space-provided default. `gallery_images` is a Gradio UI-only input and is intentionally not sent. FrameForge validates user settings and submits them with the prompt.

## Transport and files

The backend performs MCP `initialize`, `notifications/initialized`, and `tools/call` requests. It accepts JSON or SSE JSON-RPC responses and retains a returned `Mcp-Session-Id`. The current public Space returns Gradio's gallery data as text containing a file URL; the backend accepts only the exact Space origin, fetches the image server-side, checks its MIME type and 8 MB maximum, then returns the binary image with its MIME type and seed to the signed-in user's browser. The browser previews the image and exposes a Save image download. FrameForge does not persist the generated image to its servers.

The shared free Space can be queued, sleeping, busy, rate-limited, or temporarily unavailable. The UI says that generation may take time and preserves prompt/settings for a retry. The backend enforces timeouts and returns retryable messages. No Space token is required for the public endpoint. If a Hugging Face token is configured for an authorized use, set `HF_TOKEN` or `HUGGINGFACE_TOKEN` only as a server-side environment variable; never set it in frontend configuration.

## Live integration test

On 2026-12-08 the implementation invoked the public MCP tool and returned a 1024 × 1024 PNG. The backend MCP client was then exercised against the same public engine and returned another valid 1024 × 1024 PNG with seed `339546`; the resulting image is [z-image-backend-test.png](z-image-backend-test.png). The separate initial direct-MCP sample is [z-image-live-test.png](z-image-live-test.png). Both files were opened and visually verified. A Chromium browser smoke test fed the backend-generated PNG through the Image Studio result flow, confirmed that the preview appeared, downloaded it through the Save image link, and verified that the saved bytes exactly matched the backend result. No page JavaScript errors occurred.

## Official references

- [Gradio MCP server guide](https://www.gradio.app/guides/building-mcp-server-with-gradio) — MCP endpoint, tool schema, Gradio file conversion, progress and authenticated private Space headers.
- [Gradio queue guide](https://www.gradio.app/guides/queuing) — Gradio queues requests when event concurrency is occupied.
- [Gradio API guide](https://www.gradio.app/guides/view-api-page) — generated API/MCP documentation.
- [Hugging Face Space](https://huggingface.co/spaces/Tongyi-MAI/Z-Image-Turbo) — public image-generation Space.
