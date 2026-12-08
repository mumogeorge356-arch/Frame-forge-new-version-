# Provider integration source notes

The official Agnes AI API overview describes Agnes as OpenAI-style compatible and documents `https://apihub.agnes-ai.com/v1` as its international primary base URL. The official AgnesAI-Labs skills repository identifies `agnes-2.5-flash` as a text/VLM model. FrameForge supports Agnes only as an optional user-selected adapter; these defaults are not a required provider configuration.

Sources:
- https://wiki.agnes-ai.com/en/docs/overview
- https://github.com/AgnesAI-Labs/skills

Vercel Git-connected deployments create production deployments when commits are pushed to the configured production branch. This repository's linked deployment workflow uses `main`.

Source:
- https://vercel.com/docs/deployments/git
