# Htet Studio — Local + Cloud + Web Bridge (`~/HtetStudioLocal`)

This workspace connects a unified folder on your MacBook with **Htet Studio** (`https://htet.uk/studio`) and Cloudflare (`D1 + R2`), allowing you to store drafts, cloud mirrors, web exports, and local AI models (**SEA-LION v5 Nemotron 4B** from `aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF`) on your MacBook and run them directly inside the live website.

## Folder Layout
- `local/` — Offline drafts, Markdown/DOCX notes, private backups.
- `cloud/` — Mirror snapshots synced from Cloudflare D1 (`articles`, `posts`, `publications`).
- `web/` — Exported public HTML / site bundles ready for web publishing.
- `ai/models/` — Store local `.gguf` files (e.g., `Nemotron-SEA-LION-v5-E4B-Q4_K_M.gguf`) + `Modelfile.sea-lion-v5`.
- `bridge/server.mjs` — Secure loopback server (`http://127.0.0.1:4891`) strictly allowlisting `https://htet.uk`.

## Quick Start on macOS
1. Run setup (already initialized if created):
   ```bash
   bash local-bridge/setup-local.sh
   ```
2. Start the Local Bridge (double-click `~/HtetStudioLocal/Start-Htet-Local.command` or run in Terminal):
   ```bash
   node ~/HtetStudioLocal/bridge/server.mjs
   ```
3. Install **SEA-LION v5 Nemotron 4B** (recommended lightweight Q4_K_M quantization, ~5.33 GB; ensure >= 6.5 GB free disk space):
   ```bash
   ollama pull hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M
   ```
   Or place `Nemotron-SEA-LION-v5-E4B-Q4_K_M.gguf` inside `~/HtetStudioLocal/ai/models/` and click **Setup / Verify Model** inside `https://htet.uk/studio` -> **Local + AI**.
