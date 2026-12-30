/* --------------------------------------------------------------------------
   ADISA AI - front-end configuration
   --------------------------------------------------------------------------
   endpoint : path to the AI proxy (Cloudflare Pages Function -> /api/chat).
              Leave as 'api/chat' for Cloudflare Pages / the local test proxy.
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
