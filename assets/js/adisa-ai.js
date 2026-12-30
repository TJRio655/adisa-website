/* ==========================================================================
   ADISA AI - floating assistant for Africa Dream International Sports Academy
   - Talks to the AI proxy at POST <endpoint> (OpenCode / FreeLLMAPI / any
     OpenAI-compatible upstream configured on the serverless function).
   - Falls back to a built-in ADISA knowledge guide so it always answers.
   ========================================================================== */
(function () {
  'use strict';
  const doc = document;
  const root = doc.getElementById('adisaAi');
  if (!root) return;
  const cfg = Object.assign({ endpoint: 'api/chat', mode: 'auto', maxHistory: 10, directUrl: '', directKey: '', directModel: '' }, window.ADISA_AI_CONFIG || {});

  const $ = function (sel, ctx) { return (ctx || doc).querySelector(sel); };
  const openBtn = doc.getElementById('adisaAiOpen');
  const closeBtn = $('#adisaAiClose', root);
  const clearBtn = $('#adisaAiClear', root);
  const panel = $('#adisaAiPanel', root);
  const msgBox = $('#adisaAiMessages', root);
  const form = $('#adisaAiForm', root);
  const input = $('#adisaAiInput', root);
  const sendBtn = $('#adisaAiSend', root);
  const chips = $('#adisaAiChips', root);
  if (!openBtn || !panel || !msgBox || !form || !input) return;
  openBtn.classList.add('is-ready');

  const STORE_KEY = 'adisa-ai-chat-v1';
  const BOT_SVG = '<svg class="ai-bot" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><line class="ai-bot__antenna" x1="24" y1="11.5" x2="24" y2="6.5"/><circle class="ai-bot__bulb" cx="24" cy="4.6" r="2.5"/><rect class="ai-bot__ear" x="3.2" y="21" width="4.6" height="8.6" rx="2.3"/><rect class="ai-bot__ear" x="40.2" y="21" width="4.6" height="8.6" rx="2.3"/><rect class="ai-bot__head" x="7" y="11" width="34" height="28" rx="11"/><rect class="ai-bot__screen" x="12.5" y="16.5" width="23" height="17" rx="7.5"/><circle class="ai-bot__eye ai-bot__eye--l" cx="19.6" cy="23.4" r="2.3"/><circle class="ai-bot__eye ai-bot__eye--r" cx="28.4" cy="23.4" r="2.3"/><path class="ai-bot__smile" d="M19.4 27.9c1.3 1.8 2.9 2.6 4.6 2.6s3.3-.8 4.6-2.6"/></svg>';
  const GREETING = "Hello! I am **ADISA AI**, the official assistant of **Africa Dream International Sports Academy (ADISA)** in Limbe, Cameroon. Ask me anything about our sport programmes, ADISA Farms, training, nutrition, farming tips or general advice.";
  let messages = [];
  let busy = false;

  /* ---------- storage ---------- */
  function load() {
    try {
      const raw = window.localStorage.getItem(STORE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          messages = arr.filter(function (m) { return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'; }).slice(-24);
        }
      }
    } catch (err) { messages = []; }
    if (!messages.length) messages = [{ role: 'assistant', content: GREETING }];
  }
  function save() {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(messages.slice(-24))); } catch (err) { /* ignore */ }
  }

  /* ---------- safe markdown-lite rendering ---------- */
  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function safeUrl(u) {
    u = String(u || '').trim();
    if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
    if (/^[\w.-]+(\.html|\.png|\.jpg|\.jpeg|\.webp)?(#[\w-]+)?(\?[\w=&%.-]+)?$/i.test(u)) return u;
    return '';
  }
  function format(text) {
    let s = escapeHtml(String(text || '').trim());
    // links [text](url)
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, label, url) {
      const ok = safeUrl(url.replace(/&amp;/g, '&'));
      return ok ? '<a href="' + escapeHtml(ok) + '"' + (/^https?:/i.test(ok) ? ' target="_blank" rel="noopener"' : '') + '>' + label + '</a>' : label;
    });
    // bare urls
    s = s.replace(/(^|\s)((?:https?:\/\/|www\.)[^\s<]+)/g, function (m, pre, url) {
      const href = /^https?:/i.test(url) ? url : 'https://' + url;
      return pre + '<a href="' + href + '" target="_blank" rel="noopener">' + url + '</a>';
    });
    // bold
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // bullet lines
    const lines = s.split(/\r?\n/);
    let html = '';
    let inList = false;
    lines.forEach(function (line) {
      const li = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
      if (li) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += '<li>' + li[1] + '</li>';
      } else {
        if (inList) { html += '</ul>'; inList = false; }
        if (line.trim() !== '') html += '<p>' + line + '</p>';
      }
    });
    if (inList) html += '</ul>';
    return html || '<p></p>';
  }

  /* ---------- rendering ---------- */
  function bubble(msg, extraClass) {
    const wrap = doc.createElement('div');
    wrap.className = 'adisa-ai__msg adisa-ai__msg--' + msg.role + (extraClass ? ' ' + extraClass : '');
    if (msg.role === 'assistant') {
      const av = doc.createElement('span');
      av.className = 'adisa-ai__msg-avatar';
      av.setAttribute('aria-hidden', 'true');
      av.innerHTML = BOT_SVG;
      wrap.appendChild(av);
    }
    const main = doc.createElement('div');
    main.className = 'adisa-ai__msg-main';
    const body = doc.createElement('div');
    body.className = 'adisa-ai__bubble';
    body.innerHTML = format(msg.content);
    main.appendChild(body);
    if (msg.role === 'assistant' && Array.isArray(msg.sources) && msg.sources.length) {
      const src = doc.createElement('div');
      src.className = 'adisa-ai__sources';
      let html = '<span>Live sources</span>';
      msg.sources.slice(0, 5).forEach(function (s) {
        const u = safeUrl(s && s.url);
        if (!u) return;
        const label = (s.source || 'Source') + ' - ' + String(s.title || '').slice(0, 44);
        html += '<a href="' + escapeHtml(u) + '" target="_blank" rel="noopener">' + escapeHtml(label) + '</a>';
      });
      src.innerHTML = html;
      main.appendChild(src);
    }
    wrap.appendChild(main);
    return wrap;
  }
  function render() {
    msgBox.innerHTML = '';
    messages.forEach(function (m) { msgBox.appendChild(bubble(m)); });
    scrollBottom();
  }
  function scrollBottom() { msgBox.scrollTop = msgBox.scrollHeight; }
  function showTyping() {
    const t = doc.createElement('div');
    t.className = 'adisa-ai__msg adisa-ai__msg--assistant adisa-ai__typing';
    t.id = 'adisaAiTyping';
    t.innerHTML = '<span class="adisa-ai__msg-avatar" aria-hidden="true">' + BOT_SVG + '</span><div class="adisa-ai__bubble"><span></span><span></span><span></span></div>';
    msgBox.appendChild(t);
    scrollBottom();
  }
  function hideTyping() { const t = $('#adisaAiTyping', msgBox); if (t) t.remove(); }
  function setBusy(state) {
    busy = state;
    if (sendBtn) sendBtn.disabled = state;
    if (input) input.disabled = false;
    root.classList.toggle('is-busy', state);
  }

  /* ---------- built-in ADISA knowledge guide (offline fallback) ---------- */
  const KB = [
    {
      k: ['who are you', 'your name', 'who owns you', 'who is your owner', 'your owner', 'who made you', 'who created you', 'who built you', 'who developed you', 'are you chatgpt', 'are you openai', 'are you gemini', 'are you claude', 'are you opencode', 'what model', 'what ai are you', 'about yourself', 'introduce yourself', 'are you human', 'are you a bot', 'who do you belong to', 'who do you work for'],
      a: "I am **ADISA AI**, the official virtual assistant of **Africa Dream International Sports Academy (ADISA)**, based in Limbe, Cameroon.\n\nI belong to **ADISA** and I am here to help you with our sport programmes, ADISA Farms, training & nutrition tips, farming advice & general guidance.\n\nI am not ChatGPT, Gemini, Claude, OpenCode or any other assistant - I am ADISA's own AI."
    },
    {
      k: ['hello', 'hi ', 'hi!', 'hey', 'good morning', 'good afternoon', 'good evening', 'bonjour', 'salut', 'how are you'],
      a: "Hello! Welcome to **ADISA** - Africa Dream International Sports Academy. I am ADISA AI.\n\nYou can ask me about:\n- Football & Africa Dream FC\n- Athletics, floorball & our four RTCs\n- Be The Next (girls in sport)\n- ADISA Farms & Good Food, Good Performance\n- Training, nutrition & farming tips"
    },
    {
      k: ['how do i join', 'how to join', 'join adisa', 'register', 'enrol', 'enroll', 'sign up', 'signup', 'become an athlete', 'become a player', 'membership', 'intake', 'admission', 'admissions', 'my child', 'my son', 'my daughter', 'i want to play', 'start football', 'start training'],
      a: "Joining ADISA is simple:\n\n1. Go to our **Contact page** and send an enquiry with the interest **Join as an athlete**.\n2. Tell us the athlete's age, preferred sport (football, athletics or floorball), experience level & nearest town (Limbe, Buea, Tiko or Douala).\n3. Our team will contact you about the next intake & arrangements.\n\nYou can also call or WhatsApp **+237 690 110 552**.\n\n**Good to know:** training runs from **October to July**, and no payments are taken on this website."
    },
    {
      k: ['football', 'africa dream fc', 'adfc', 'soccer', 'u8', 'u10', 'u18', 'dubai', 'super cup', 'striker', 'goalkeeper'],
      a: "**Football & Africa Dream FC** is the heart of ADISA.\n\n- Squads: **U8, U10 & U18** boys\n- Training season: **October to July** across our four RTCs\n- Highlight: our **U14 boys finished as finalists at the Dubai Super Cup 2019** among 114 teams\n- Coaches keep learning - including the **FECAFOOT National Coaching Course 2022**\n\nWant to join? Send an enquiry with **Join as an athlete** on our Contact page, or WhatsApp **+237 690 110 552**.\n\nRead more on our [Football page](football.html)."
    },
    {
      k: ['athletics', 'track', 'sprint', 'sprinter', 'relay', 'running', 'runner', 'field', 'floorball', 'jump', 'championship'],
      a: "**Athletics & Floorball at ADISA:**\n\n- **ADISA Athletics Club** trains sprinters, middle-distance runners & field athletes\n- Relays, club sessions & **annual championships** build speed, stamina & self-belief\n- **Floorball** is a fast, mixed, beginner-friendly team sport growing in **Limbe & Douala**\n\nAsk about joining with an enquiry marked **Join as an athlete**, or explore [Athletics & Floorball](athletics.html)."
    },
    {
      k: ['rtc', 'rtcs', 'where is', 'where are you', 'located', 'location', 'address', 'limbe', 'buea', 'tiko', 'douala', 'kribi', 'centre', 'center', 'nearest', 'map', 'find you'],
      a: "ADISA is headquartered in **Limbe, South-West Region, Cameroon**, with four Recruitment & Training Centres (RTCs):\n\n- **Limbe RTC (HQ)** - since 2014\n- **Buea RTC** - since 2014\n- **Tiko RTC** - since 2014\n- **Douala RTC** - since 2018 (Littoral Region)\n\nScouting also reaches communities such as **Kribi**. The training season runs **October to July**.\n\nFind directions on our [Contact page](contact.html) or explore [Our RTCs](rtcs.html)."
    },
    {
      k: ['girls', 'girl', 'be the next', 'women', 'female', 'gender', 'cheer', 'dance'],
      a: "**Be The Next** is ADISA's girls-in-sport programme - giving girls & young women opportunities in:\n\n- Football & track athletics\n- Photography & journalism\n- Dance, cheer & fan club activities\n\nIt creates a girls-sports-friendly environment where young women can play, lead & tell their own stories.\n\nRegister a girl athlete via the [Contact page](contact.html) (interest: **Be The Next (girls in sport)**) or read more on [Be The Next](be-the-next.html)."
    },
    {
      k: ['farm', 'farms', 'gfgp', 'good food', 'livestock', 'produce', 'order', 'buy food', 'eggs', 'poultry', 'chicken', 'fowls', 'snails', 'pigs', 'pork', 'cattle', 'cows', 'beef', 'milk', 'crops', 'vegetables', 'delivery', 'fresh food'],
      a: "**ADISA Farms - Good Food, Good Performance (GFGP)** is our small-scale animal & plant farming venture.\n\nWhat we raise & grow:\n- **Fowls & poultry** - fresh eggs & poultry meat\n- **Snails** - high-protein, low-fat delicacy\n- **Pigs** - fresh pork & value-added cuts\n- **Cattle** - milk & beef\n- **Crops & vegetables**, plus processing & fresh delivery\n\nTo order or partner, message us on WhatsApp **+237 690 110 552** or use the [Contact page](contact.html) (interest: **Good Food, Good Performance (farms)**). Orders are subject to seasonal availability; nothing is paid on this website.\n\nExplore [ADISA Farms](agriculture.html), [Livestock](livestock.html) or [Crops & Delivery](crops.html)."
    },
    {
      k: ['nutrition', 'diet', 'eat', 'meal', 'food before', 'pre-match', 'pre match', 'hydration', 'water', 'breakfast', 'recovery', 'protein', 'healthy', 'what should i eat', 'snack'],
      a: "**Nutrition tips for young athletes:**\n\n- Eat a balanced meal **2-3 hours before training** - energy foods like plantain, rice, potatoes or bread with vegetables & some protein\n- Stay hydrated: drink **water before, during & after** exercise\n- After training, refuel within about an hour with protein & carbohydrates - eggs, beans, fish, milk or meat with vegetables\n- Eat colourful fruits & vegetables daily for vitamins & minerals\n- Avoid heavy fried food & sugary drinks right before sport\n\nAt ADISA, our farm-to-table food supports our athletes' health & performance. For personal dietary conditions, check with a doctor or qualified nutritionist."
    },
    {
      k: ['training tips', 'training tip', 'improve', 'fitness', 'speed', 'stamina', 'strength', 'drill', 'warm up', 'warm-up', 'stretch', 'injury', 'how to train', 'exercise', 'practice', 'skill', 'ball control', 'dribble', 'passing'],
      a: "**Training tips from ADISA:**\n\n- **Warm up** 10-15 minutes before every session & stretch after\n- Train consistently - short, focused sessions beat occasional long ones\n- Work on both feet & basic skills: first touch, passing, dribbling\n- Build fitness with sprints, relays & steady runs, and progress gradually\n- Rest & sleep well - recovery is part of training\n- Stay disciplined with school & life skills too\n\nPain or injury? Stop & see a qualified health professional. Want structured coaching? Ask about joining at our [Contact page](contact.html)."
    },
    {
      k: ['farming tips', 'farming tip', 'how to farm', 'poultry farming', 'snail farming', 'pig farming', 'piggery', 'cattle farming', 'crop', 'soil', 'plant', 'grow', 'agriculture tips', 'fertilizer', 'manure'],
      a: "**Practical farming tips (Good Food, Good Performance):**\n\n- **Poultry & pigs:** clean housing, fresh water & quality feed prevent disease\n- **Snails:** keep a cool, moist, shaded pen & clean surroundings\n- **Cattle:** steady grazing/feed, clean water & access to shade\n- **Crops:** healthy soil first - organic manure from livestock feeds the gardens\n- Rotate crops, remove weeds & use local know-how to keep soil productive\n- Sell & deliver fresh, and use waste as compost where possible\n\nThis is circular farming: livestock, crops & people help each other grow. Explore [Livestock](livestock.html) & [Crops](crops.html)."
    },
    {
      k: ['conservation', 'wildlife', 'csd', 'environment', 'limbe wildlife', 'climate', 'nature'],
      a: "**Conservation, Sport & Dance (CSD)** is an ADISA project with **Limbe Wildlife Centre**.\n\nWe pass on conservation education to the next generation of Cameroonian youths through **sport & contemporary dance** - young people explore wildlife themes, perform & become ambassadors for Cameroon's wildlife & natural heritage.\n\nWant to support CSD? Send an enquiry on the [Contact page](contact.html) (interest: Partnership / sponsorship) or read about [CSD](csd.html)."
    },
    {
      k: ['research', 'coaching', 'coach', 'fecafoot', 'project', 'projects', 'gfgp project'],
      a: "**ADISA projects** include:\n\n- **Good Food, Good Performance** - our farm-to-table venture\n- **Be The Next** - girls in sport\n- **Conservation, Sport & Dance** - with Limbe Wildlife Centre\n- **Coaching & Competition Exposure** - FECAFOOT 2022, Dubai Super Cup 2019, partner clubs\n- **Sports & Research** - training, nutrition & health insights\n- **Pathways & Community** - grassroots scouting & long-term support\n\nRead more on [Projects & Impact](projects.html)."
    },
    {
      k: ['story', 'stories', 'news', 'update', 'updates', 'gallery', 'photos', 'pictures', 'images'],
      a: "You can explore our latest **stories & updates** on the [Stories page](stories.html) - football, ADISA Farms, Be The Next, coaching, scouting & community projects.\n\nFor photos, visit our [Gallery](gallery.html) - photo stories from sport, farms & community life."
    },
    {
      k: ['contact', 'phone', 'email', 'whatsapp', 'call', 'speak to', 'talk to', 'human', 'hours', 'open', 'reach you', 'number'],
      a: "**Contact ADISA:**\n\n- Phone / WhatsApp: **+237 690 110 552**\n- Emails: **info@africadreamisa.com** & **agenda39@africadreamisa.com**\n- Location: Limbe, South-West Region, Cameroon\n- Office hours: **Monday - Saturday, 8:00 - 18:00** (WhatsApp messages welcome anytime)\n\nUse our [Contact page](contact.html) to send an enquiry - it opens WhatsApp or your email app, ready to send."
    },
    {
      k: ['partner', 'sponsor', 'sponsorship', 'volunteer', 'internship', 'intern', 'support', 'donate', 'collaborate', 'collaboration', 'work with you', 'cooperate'],
      a: "**Partner with ADISA:** we welcome partnerships, sponsorship, volunteers & interns across sport, ADISA Farms, conservation, education & research.\n\nSend an enquiry on the [Contact page](contact.html) with the interest **Partnership / sponsorship**, **Volunteer** or **Internship** - tell us how you would like to help and our team will reply.\n\nYou can also call or WhatsApp **+237 690 110 552**."
    },
    {
      k: ['advice', 'motivation', 'motivate', 'confidence', 'discipline', 'study', 'school', 'life tips', 'goal', 'dream', 'future', 'success', 'leadership', 'respect', 'teamwork'],
      a: "**A little ADISA advice:**\n\n- **Dream big, start small:** choose one goal this week & work at it daily\n- **Discipline beats motivation:** keep a simple routine for training, study & rest\n- **Respect teammates, coaches & opponents** - teamwork lifts everyone\n- **Learn beyond the pitch:** communication, media & life skills open more doors\n- **Eat well & rest well** - your body & mind need fuel to grow\n- Ask for help when you need it; our coaches & community support you\n\nFree to dream - & be all you can be!"
    },
    {
      k: ['adisa', 'about adisa', 'what is adisa', 'academy', 'history', 'founded', 'who is adisa'],
      a: "**Africa Dream International Sports Academy (ADISA)** is a sports academy founded in **Limbe, Cameroon in 2012**.\n\n- **600+ trainees** & four Recruitment & Training Centres (Limbe, Buea, Tiko, Douala)\n- Sport pathways: football, track athletics, floorball, girls in sport, photography, journalism, dance, conservation & research\n- **Good Food, Good Performance** farm producing fresh food for athletes & the community\n- Values: free to dream, discipline, equal opportunity & transforming lives\n\nLearn more on our [About page](about.html)."
    }
  ];

  function answerFromKnowledge(question) {
    const q = ' ' + String(question || '').toLowerCase().replace(/[^\w\s'-]/g, ' ').replace(/\s+/g, ' ') + ' ';
    let best = null, bestScore = 0;
    KB.forEach(function (entry) {
      let score = 0;
      entry.k.forEach(function (kw) {
        const k = kw.toLowerCase().trim();
        if (!k) return;
        if (k.indexOf(' ') >= 0) { if (q.indexOf(k) >= 0) score += 4; }
        else {
          const rx = new RegExp('(?:^|\\s|[^a-z])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:$|\\s|[^a-z])', 'i');
          if (rx.test(q)) score += 1.5;
        }
      });
      if (score > bestScore) { bestScore = score; best = entry; }
    });
    if (best && bestScore >= 1.5) return best.a;
    return "Thanks for your question! I can help with **ADISA** programmes (football, athletics, floorball, Be The Next, RTCs), **ADISA Farms**, training & nutrition tips, farming tips & general advice.\n\nTry asking me something like:\n- \"How do I join ADISA?\"\n- \"Tell me about ADISA Farms\"\n- \"Who are you?\"\n\nFor anything specific, contact our team on WhatsApp **+237 690 110 552** or through the [Contact page](contact.html).";
  }

  /* ---------- AI call ---------- */
  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      const t = window.setTimeout(function () { reject(new Error('timeout')); }, ms);
      promise.then(function (v) { window.clearTimeout(t); resolve(v); }, function (e) { window.clearTimeout(t); reject(e); });
    });
  }

  function endpoint() { return (cfg.endpoint || '').replace(/^\/+/, ''); }

  async function askAI(question) {
    const history = messages.filter(function (m) { return m.role === 'user' || m.role === 'assistant'; }).slice(-Math.max(2, cfg.maxHistory));
    // direct OpenAI-compatible mode (optional, static hosts only)
    if (cfg.directUrl) {
      let url = cfg.directUrl;
      if (!/\/chat\/completions\/?$/i.test(url)) url = url.replace(/\/+$/, '') + '/chat/completions';
      const res = await withTimeout(fetch(url, {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, cfg.directKey ? { Authorization: 'Bearer ' + cfg.directKey } : {}),
        body: JSON.stringify({ model: cfg.directModel || 'adisa-ai', messages: [{ role: 'system', content: SERVER_STYLE_PROMPT }].concat(history), max_tokens: 500, temperature: 0.5 })
      }), 14000);
      if (!res.ok) throw new Error('direct_' + res.status);
      const data = await res.json();
      const reply = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!reply) throw new Error('empty');
      return { reply: String(reply).trim(), sources: [] };
    }
    // serverless proxy mode
    const res = await withTimeout(fetch(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history })
    }), 16000);
    if (!res.ok) throw new Error('proxy_' + res.status);
    const data = await res.json();
    if (!data || typeof data.reply !== 'string' || !data.reply.trim()) throw new Error('empty');
    return { reply: data.reply.trim(), sources: Array.isArray(data.sources) ? data.sources : [] };
  }

  const SERVER_STYLE_PROMPT = "You are ADISA AI, the official assistant of Africa Dream International Sports Academy (ADISA) in Limbe, Cameroon. You belong to ADISA. Help with ADISA programmes, ADISA Farms, sport, training, nutrition, agriculture and general tips.";

  async function ask(question) {
    const q = String(question || '').trim();
    if (!q || busy) return;
    setBusy(true);
    messages.push({ role: 'user', content: q });
    msgBox.appendChild(bubble({ role: 'user', content: q }));
    save();
    scrollBottom();
    showTyping();
    let reply = '';
    let sources = [];
    if (cfg.mode !== 'offline') {
      try {
        const result = await askAI(q);
        if (result && result.reply) { reply = result.reply; sources = result.sources || []; }
      } catch (err) { reply = ''; }
    }
    if (!reply) {
      // small delay so the built-in guide feels considered, then answer
      await new Promise(function (r) { window.setTimeout(r, 420); });
      reply = answerFromKnowledge(q);
      sources = [];
    }
    hideTyping();
    messages.push({ role: 'assistant', content: reply, sources: sources });
    msgBox.appendChild(bubble({ role: 'assistant', content: reply, sources: sources }, 'adisa-ai__msg--new'));
    save();
    scrollBottom();
    setBusy(false);
  }

  /* ---------- open / close / events ---------- */
  function setOpen(open) {
    root.classList.toggle('is-open', open);
    root.setAttribute('data-state', open ? 'open' : 'closed');
    panel.setAttribute('aria-hidden', String(!open));
    openBtn.setAttribute('aria-expanded', String(open));
    openBtn.classList.toggle('is-active', open);
    if (open) {
      window.setTimeout(function () { if (!window.matchMedia || window.innerWidth > 640) { try { input.focus({ preventScroll: true }); } catch (err) { input.focus(); } } }, 80);
      scrollBottom();
    } else if (doc.activeElement && root.contains(doc.activeElement)) {
      try { openBtn.focus(); } catch (err) { /* ignore */ }
    }
  }
  openBtn.addEventListener('click', function () { setOpen(!root.classList.contains('is-open')); });
  if (closeBtn) closeBtn.addEventListener('click', function () { setOpen(false); });
  if (clearBtn) clearBtn.addEventListener('click', function () {
    if (busy) return;
    messages = [{ role: 'assistant', content: GREETING }];
    save(); render();
  });
  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && root.classList.contains('is-open')) setOpen(false);
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    input.value = ''; autoSize();
    ask(q);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true })); }
  });
  function autoSize() {
    input.style.height = 'auto';
    input.style.height = Math.min(110, Math.max(22, input.scrollHeight)) + 'px';
  }
  input.addEventListener('input', autoSize);

  if (chips) {
    chips.addEventListener('click', function (e) {
      const btn = e.target.closest('.adisa-ai__chip');
      if (!btn) return;
      const q = btn.getAttribute('data-q') || btn.textContent;
      ask(q);
    });
  }

  load();
  render();
  autoSize();
  root.classList.add('is-ready');
})();
