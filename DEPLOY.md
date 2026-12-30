# Deploy ADISA for free + ADISA AI with OpenRouter

The site is static (HTML/CSS/JS) + one serverless function for **ADISA AI**. Both **Cloudflare Pages** and **Netlify** are supported out of the box — pick either one. Both are free, give you a free `*.pages.dev` / `*.netlify.app` address with HTTPS, and let you attach your own domain later.

| Host | Free address | AI function file | Free AI setup |
| --- | --- | --- | --- |
| **Cloudflare Pages** | `https://<project>.pages.dev` | `functions/api/chat.js` → `/api/chat` | Env vars in Pages settings |
| **Netlify** | `https://<site>.netlify.app` | `netlify/functions/chat.mjs` → `/api/chat` (route set in `netlify.toml` + `config.path`) | Env vars in Site configuration |

You do **not** have to use Cloudflare — Netlify works just as well. A custom domain like `africadreamisa.com` is not free (domains cost ~$10/year from a registrar such as Cloudflare Registrar or Namecheap); the free `.pages.dev` / `.netlify.app` subdomain works perfectly until you buy one.

---

## Option A — Netlify (free, easiest drag-and-drop for static, Git for AI)

1. Push this folder to a free GitHub repo (or use Netlify Drop for static-only).
   ```powershell
   git remote add origin https://github.com/<your-username>/adisa-website.git
   git branch -M main
   git push -u origin main
   ```
2. Go to https://app.netlify.com → **Add new site → Import an existing project** → GitHub → choose `adisa-website`.
3. Build settings (auto-read from `netlify.toml`): build command empty, publish directory `.`, functions directory `netlify/functions`.
4. **Site configuration → Environment variables → Add a variable** (scope: All):
   | Key | Value |
   | --- | --- |
   | `AI_PROVIDER` | `openrouter` |
   | `AI_BASE_URL` | `https://openrouter.ai/api/v1` |
   | `AI_API_KEY` | `sk-or-v1-...` (mark as secret) |
   | `AI_MODEL` | `openrouter/free` |
   | `AI_MODELS` *(optional)* | `openrouter/free,z-ai/glm-5.3:free,nvidia/nemotron-3.5-lightning:free,google/gemma-4-31b-it:free` |
   | `SITE_URL` *(optional)* | your live URL |
5. **Deploys → Trigger deploy → Deploy site** (needed after adding env vars).
6. Live at `https://<your-site-name>.netlify.app`. Rename under Site configuration → General → Site details → Change site name.
7. Netlify free tier includes 125,000 function invocations + 100 hours runtime per month (check current limits) — plenty for a chat assistant.

> Netlify Drop (https://app.netlify.com/drop) — dragging the folder gives instant static hosting, but drag-and-drop does not deploy the AI function. Use the Git method above for working ADISA AI, or connect the repo afterwards.

---

## Option B — Cloudflare Pages (free)

1. Create an empty GitHub repo and push this folder:
   ```powershell
   git remote add origin https://github.com/<your-username>/adisa-website.git
   git branch -M main
   git push -u origin main
   ```
2. https://dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git** → choose the repo.
3. Framework preset **None**, build command empty, output directory `/`.
4. **Settings → Variables and Secrets** (Production): add the same `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY` (secret), `AI_MODEL`, optional `AI_MODELS`, `SITE_URL`.
5. Deploy → live at `https://<project>.pages.dev` (previews at `<hash>.<project>.pages.dev`).
6. Custom domains: **Custom domains → Set up a domain** (free to attach; you only pay the registrar for the domain itself).

---

## OpenRouter setup (works on both hosts)

1. Sign up free at https://openrouter.ai → **Keys** → **Create Key** → copy `sk-or-v1-...`.
2. Free models cost $0. Free-tier limits: **20 requests/min**, **50 requests/day** (accounts with <10 credits purchased) or **1000/day** (≥10 credits purchased all-time).
3. `openrouter/free` is OpenRouter's **Free Models Router**: it picks an available free model per request and only falls back to other free models (never bills paid models). `AI_MODELS` adds your own fallback list (up to 4 attempts).
4. If OpenRouter rejects a free model with a privacy/data-policy error, open OpenRouter **Settings → Privacy** and enable free endpoints (free models may log/publish prompts — don't send confidential data).

ADISA AI always presents itself as **ADISA AI** owned by **Africa Dream International Sports Academy (ADISA)** — the proxy injects the identity system prompt server-side and strips any client `system` messages. Your OpenRouter key never reaches the browser. If OpenRouter is unavailable or rate-limited, the widget answers from its built-in ADISA knowledge guide.

---

## Live sport news & online info

ADISA AI can answer with **fresh online information** — sport news, updates, results, fixtures and general live facts — using free sources that need no extra API key:

- **Google News RSS** (sport headlines / targeted search over the last 45 days)
- **Wikipedia API** (summary for factual lookups)

How it works:
- When a visitor asks something with online intent (words like *latest, today, news, update, live, current, score, results, fixtures, standings, transfer, online, yesterday, who won, 2026…*), the proxy fetches fresh results **before** calling the AI model and passes them as `LIVE ONLINE INFORMATION`. The model summarises them and cites links.
- The reply shows small **“Live sources”** chips under the message linking to the original articles / Wikipedia page.
- If the AI model is unavailable or rate-limited, the proxy still returns the live results as a headline list with links — so online answers keep working even without the LLM.
- Questions like “Who are you?”, “How do I join ADISA?” or ADISA programmes do **not** trigger a web lookup — they use the ADISA knowledge/LLM path.
- Try it from the **“Sports news today”** quick chip in the ADISA AI panel.
- Works identically on Cloudflare Pages, Netlify and the local proxy (`tools/ai-proxy.ps1`). Online information changes quickly — the assistant is instructed never to invent scores, dates or news and to advise checking official sources.

---

## Other AI providers (same env vars, both hosts)
| Provider | `AI_PROVIDER` | `AI_BASE_URL` | Example `AI_MODEL` |
| --- | --- | --- | --- |
| OpenRouter (recommended free) | `openrouter` | `https://openrouter.ai/api/v1` | `openrouter/free` |
| OpenCode Console (paid/Go) | `opencode` | `https://opencode.ai/inference/openai/v1` | `deepseek-v4.1-flash-fast` |
| FreeLLMAPI (local OpenCode provider) | `freellmapi` | `http://127.0.0.1:3001/v1` (or tunnel URL) | `free-router` |
| Google Gemini (free tier) | `gemini` | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` |
| Groq (free tier) | `groq` | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |

OpenCode's free-tier models only work inside OpenCode itself (other clients get HTTP 403), so OpenRouter is the best free option for a public website.

---

## Local preview

```powershell
# Static site + ADISA AI built-in guide:
powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1

# Live AI through OpenRouter:
powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -UpstreamBase https://openrouter.ai/api/v1 -ApiKey sk-or-v1-... -Model "openrouter/free,z-ai/glm-5.3:free"

# Offline widget test without any upstream:
powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -Mock
```
Open http://127.0.0.1:8787/

## Rebuilding after edits
```powershell
powershell -ExecutionPolicy Bypass -File tools\build.ps1
```
