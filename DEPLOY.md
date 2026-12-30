# Deploy ADISA for free + power ADISA AI

The website is a static site (HTML/CSS/JS, no build step needed on the host) with one optional serverless function for ADISA AI (`functions/api/chat.js`).

## Recommended: Cloudflare Pages (free)

Why: free hosting + CDN + HTTPS, free custom domain, and **free serverless functions** so the ADISA AI API key stays secret on the server (never in the browser).

1. Create a free account at https://dash.cloudflare.com (or log in).
2. Put this folder on GitHub (free): create a new **empty** repository on https://github.com/new (e.g. `adisa-website`), then from this folder:
   ```powershell
   git remote add origin https://github.com/<your-username>/adisa-website.git
   git branch -M main
   git push -u origin main
   ```
3. In Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git** → pick the repository.
4. Build settings:
   - Framework preset: **None**
   - Build command: *(leave empty)*
   - Build output directory: `/`
5. **Settings → Variables and Secrets** → add these for ADISA AI:
   | Variable | Type | Example value |
   | --- | --- | --- |
   | `AI_BASE_URL` | Text | `https://opencode.ai/inference/openai/v1` (OpenCode Console) — or your FreeLLMAPI URL |
   | `AI_API_KEY` | **Secret** | your API key (`oc_sk_...` for OpenCode Console) |
   | `AI_MODEL` | Text | `deepseek-v4.1-flash-fast` (OpenCode Console) / `free-router` (FreeLLMAPI) / `gemini-2.5-flash` |
   | `AI_PROVIDER` *(optional)* | Text | `opencode`, `freellmapi`, `gemini`, `groq`, `openrouter` |
6. Deploy. Your site is live at `https://<project>.pages.dev` — add a custom domain (e.g. `africadreamisa.com`) under **Custom domains** for free.
7. After deploying, redeploy whenever you connect a repo (Cloudflare auto-deploys on every push to `main`).

> If you do not configure the AI variables, ADISA AI still works using its built-in ADISA knowledge guide; it automatically switches to the live AI when the function is configured.

## About the OpenCode free API

- OpenCode Console's **free-tier chat models are only callable from inside OpenCode**; other clients (including websites/serverless functions) receive HTTP `403`, even with an API key. So the public site cannot call OpenCode's free tier directly.
- This project therefore calls an **OpenAI-compatible endpoint** configured on the server (Cloudflare env vars):
  - **OpenCode Console** (paid credit / Go): `AI_BASE_URL=https://opencode.ai/inference/openai/v1`, `AI_API_KEY=oc_sk_...`, `AI_MODEL=deepseek-v4.1-flash-fast` (or any Console model).
  - **FreeLLMAPI** (the free provider configured in OpenCode on this PC): run it locally, or expose it through a free Cloudflare Tunnel, then set `AI_BASE_URL=https://<your-tunnel>/v1`, `AI_MODEL=free-router` (or `deepseek-v4.1-flash-1017`). Works on the public site as long as your PC/tunnel is online.
  - **Other genuinely free tiers** that work from a serverless function: Google AI Studio Gemini (`https://generativelanguage.googleapis.com/v1beta/openai`, `gemini-2.5-flash`), Groq (`https://api.groq.com/openai/v1`, `llama-3.3-70b-versatile`), OpenRouter free models (`https://openrouter.ai/api/v1`, `meta-llama/llama-3.3-70b-instruct:free`).
- ADISA AI's identity is set by the server-side system prompt in `functions/api/chat.js`: it always presents itself as **ADISA AI**, owned by Africa Dream International Sports Academy, and is instructed never to mention the underlying provider or model.

## Local preview (with ADISA AI)

```powershell
# Static site + AI offline guide only:
powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1

# Static site + live AI via your local FreeLLMAPI (OpenCode provider):
powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -UpstreamBase http://127.0.0.1:3001/v1 -ApiKey <your-key> -Model free-router

# Static site + live AI via OpenCode Console (needs Console credit / Go):
powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -UpstreamBase https://opencode.ai/inference/openai/v1 -ApiKey oc_sk_... -Model deepseek-v4.1-flash-fast
```
Then open http://127.0.0.1:8787/ — the ADISA AI button is at the bottom right (above the call/WhatsApp/Ask us dock).

## Alternatives (all free)

- **Netlify Drop**: drag this folder to https://app.netlify.com/drop for instant static hosting (AI runs with the built-in guide; live AI requires Netlify Functions or the direct config).
- **GitHub Pages**: push the repo, Settings → Pages → Deploy from branch `main` (root). Free static hosting with custom domain; ADISA AI uses the built-in guide unless you set `directUrl` in `assets/js/adisa-ai-config.js` (not recommended to expose an API key publicly).
- **Vercel / Render static**: also free; port `functions/api/chat.js` to their function format if needed.

## Rebuilding after edits

```powershell
powershell -ExecutionPolicy Bypass -File tools\build.ps1
```
