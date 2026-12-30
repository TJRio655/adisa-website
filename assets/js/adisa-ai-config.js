/* --------------------------------------------------------------------------
   ADISA AI - front-end configuration
   --------------------------------------------------------------------------
   endpoint : path to the AI proxy (Cloudflare Pages Function -> /api/chat).
              Leave as 'api/chat' for Cloudflare Pages / the local test proxy.
              The proxy uses OpenRouter by default (env: AI_PROVIDER=openrouter,
              AI_BASE_URL=https://openrouter.ai/api/v1, AI_API_KEY, AI_MODEL=openrouter/free).
   mode     : 'auto'   -> ask the proxy; if it is unavailable, answer from the
                         built-in ADISA knowledge guide.
              'offline'-> never call the network (built-in guide only).
   direct*  : optional OpenAI-compatible endpoint used ONLY when you host on a
              purely static host (no serverless function). Do not put a secret
              key here on a public site - use the proxy instead.
   -------------------------------------------------------------------------- */
window.ADISA_AI_CONFIG = {
  endpoint: 'api/chat',
  mode: 'auto',
  maxHistory: 10,
  directUrl: '',
  directKey: '',
  directModel: ''
};
