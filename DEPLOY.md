# Deploy ADISA for free + ADISA AI with OpenRouter

The website is a static site (HTML/CSS/JS) plus one serverless function for **ADISA AI** (`functions/api/chat.js`).
**Recommended host: Cloudflare Pages (free)** — free hosting, CDN, HTTPS, custom domain and free serverless functions so your OpenRouter API key stays secret on the server.

---

## 1. Put the site online (free, ~5 minutes)

1. Create a free **GitHub** account/repository: https://github.com/new → name it e.g. `adisa-website` (empty repo, no README).
2. In this folder run:
   ```powershell
   git remote add origin https://github.com/<your-username>/adisa-website.git
   git branch -M main
   git push -u origin main
   ```
3. Create a free **Cloudflare** account: https://dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git** → choose `adisa-website`.
4. Build settings:
   - Framework preset: **None**
   - Build command: *(leave empty)*
   - Build output directory: `/`
5. Click **Deploy**. The site goes live at `https://<project>.pages.dev`.
6. Optional custom domain: **Custom domains → Set up a domain** (e.g. `africadreamisa.com`) — free on Cloudflare Pages.

---

## 2. Make ADISA AI work with OpenRouter (free models)

ADISA AI calls a serverless proxy (`/api/chat`) which forwards to OpenRouter. Your key never appears in the website code.

### a) Get an OpenRouter API key
1. Sign up free at https://openrouter.ai and open **Keys**: https://openrouter.ai/keys
2. Click **Create Key**, copy it (`sk-or-v1-...`).
3. Free models are free of charge. Free-tier limits (OpenRouter): **20 requests/minute**, **50 requests/day** (accounts that have purchased less than 10 credits) or **1000 requests/day** (accounts with at least 10 credits purchased all-time).
4. If OpenRouter blocks a free model with a data-policy/privacy message, open **Settings → Privacy** on OpenRouter and enable free endpoints (free models may log or publish prompts — do not send confidential data to free models).

### b) Add the variables in Cloudflare Pages
Cloudflare Dashboard → your Pages project → **Settings → Variables and Secrets** → add for **Production** (and Preview if you like):

| Variable | Type | Value |
| --- | --- | --- |
| `AI_PROVIDER` | Text | `openrouter` |
| `AI_BASE_URL` | Text | `https://openrouter.ai/api/v1` |
| `AI_API_KEY` | **Secret** | `sk-or-v1-...` (your OpenRouter key) |
| `AI_MODEL` | Text | `openrouter/free` |
| `AI_MODELS` *(optional)* | Text | fallback list, e.g. `openrouter/free,z-ai/glm-5.3:free,nvidia/nemotron-3.5-lightning:free,google/gemma-4-31b-it:free` |
| `SITE_URL` *(optional)* | Text | `https://www.africadreamisa.com` |

- `openrouter/free` is OpenRouter's **Free Models Router** — it automatically picks an available free model for each request and only falls back to other free models (never bills paid models).
- With `AI_MODELS`, the proxy tries each model in order if one is rate-limited or unavailable (up to 4 attempts), then the widget falls back to its built-in ADISA guide so visitors always get an answer.
- After saving variables, **redeploy** (Deployments → Retry deployment, or push any commit).

### c) Test
Open your live site → click **ADISA AI** (bottom-right, above the call/WhatsApp/Ask us dock) → ask “Who are you?”. It should answer as **ADISA AI** belonging to **ADISA** (Africa Dream International Sports Academy) — never mentioning OpenRouter or any model/provider.

---

## How ADISA AI works

- Widget: `assets/js/adisa-ai.js` + `assets/js/adisa-ai-config.js` + `assets/css/ai.css` + `src/partials/ai.html` (included on all 30 pages).
- Proxy: `functions/api/chat.js` (Cloudflare Pages Function, route `POST /api/chat`).
  - Adds the server-side ADISA AI identity system prompt (it belongs to ADISA, never names any provider/model).
  - Strips any client-supplied `system` messages (prompt-injection protection), limits history to 10 messages × 1500 chars, `max_tokens: 520`.
  - Sends OpenRouter's recommended `HTTP-Referer` + `X-Title` headers.
- Offline fallback: if OpenRouter is unconfigured/down/rate-limited, the widget answers from a 16-topic built-in ADISA knowledge guide.
- No payments/bookings are taken; the assistant directs joining/orders to `contact.html` or WhatsApp +237 690 110 552.

### Other providers (same env vars)
| Provider | `AI_PROVIDER` | `AI_BASE_URL` | Example `AI_MODEL` |
| --- | --- | --- | --- |
| OpenRouter (recommended free) | `openrouter` | `https://openrouter.ai/api/v1` | `openrouter/free` |
| OpenCode Console (paid/Go) | `opencode` | `https://opencode.ai/inference/openai/v1` | `deepseek-v4.1-flash-fast` |
| FreeLLMAPI (your local OpenCode provider) | `freellmapi` | `http://127.0.0.1:3001/v1` (or tunnel URL) | `free-router` |
| Google Gemini (free tier) | `gemini` | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` |
| Groq (free tier) | `groq` | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |

Note: OpenCode's free-tier chat models only work inside OpenCode itself (other clients receive HTTP 403), so OpenRouter is the best free option for a public website.

---

## Local preview

```powershell
# Static site + ADISA AI built-in guide:
powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1

# Live AI through OpenRouter (same env vars as Cloudflare):
powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -UpstreamBase https://openrouter.ai/api/v1 -ApiKey sk-or-v1-... -Model "openrouter/free,z-ai/glm-5.3:free"

# Or any other OpenAI-compatible provider, e.g. your local FreeLLMAPI:
powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -UpstreamBase http://127.0.0.1:3001/v1 -ApiKey <key> -Model free-router

# Offline widget test without any upstream:
powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -Mock
```
Open http://127.0.0.1:8787/

## Alternatives (all free)
- **Netlify Drop**: drag this folder to https://app.netlify.com/drop for instant static hosting (AI uses the built-in guide on static-only hosts).
- **GitHub Pages**: repo → Settings → Pages → deploy from `main` (static hosting; AI uses the built-in guide unless you add a proxy/direct endpoint).
- **Vercel**: static hosting + port `functions/api/chat.js` to a Vercel function.

## Rebuilding after edits
```powershell
powershell -ExecutionPolicy Bypass -File tools\build.ps1
```
