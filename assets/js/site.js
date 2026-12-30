/* ADISA — site interactions (vanilla JS, no dependencies) */
(function () {
  'use strict';

  window.__adisaReady = true;

  const doc = document;
  const root = doc.documentElement;
  const $ = (sel, ctx) => (ctx || doc).querySelector(sel);
  const $$ = (sel, ctx) => Array.prototype.slice.call((ctx || doc).querySelectorAll(sel));
  const on = (el, evt, fn, opts) => { if (el) el.addEventListener(evt, fn, opts); };
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const finePointer = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  const safe = (name, fn) => { try { fn(); } catch (err) { if (window.console && console.warn) console.warn('[ADISA] ' + name + ':', err); } };

  /* ------------------------------------------------------------------
     Header, reading progress & gentle parallax
  ------------------------------------------------------------------ */
  safe('scroll-ui', function () {
    const header = $('#siteHeader');
    const progress = $('#scrollProgress');
    const parallaxEls = $$('[data-parallax]');
    const driftEls = $$('[data-drift]');
    let ticking = false;

    function updateParallax() {
      if (reduceMotion) return;
      const vh = window.innerHeight || root.clientHeight;
      parallaxEls.forEach(function (el) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > vh + 120) return;
        const speed = parseFloat(el.getAttribute('data-parallax')) || 0.05;
        const offset = (rect.top + rect.height / 2 - vh / 2) * -speed;
        const clamped = Math.max(-64, Math.min(64, offset));
        el.style.transform = 'translate3d(0,' + clamped.toFixed(1) + 'px,0)';
      });
    }

    // Horizontal scroll drift for the photo collage (and any [data-drift] element)
    function updateDrift() {
      if (reduceMotion || !driftEls.length) return;
      const vh = window.innerHeight || root.clientHeight;
      driftEls.forEach(function (el) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -180 || rect.top > vh + 180) return;
        const speed = parseFloat(el.getAttribute('data-drift')) || 0.05;
        const offset = (rect.top + rect.height / 2 - vh / 2) * -speed;
        const clamped = Math.max(-26, Math.min(26, offset));
        el.style.setProperty('--dx', clamped.toFixed(1) + 'px');
      });
    }

    function update() {
      const y = window.pageYOffset || root.scrollTop || 0;
      if (header) header.classList.toggle('is-scrolled', y > 10);
      if (progress) {
        const max = root.scrollHeight - window.innerHeight;
        const value = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
        progress.style.transform = 'scaleX(' + value.toFixed(4) + ')';
      }
      updateParallax();
      updateDrift();
      ticking = false;
    }

    function requestTick() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }

    on(window, 'scroll', requestTick, { passive: true });
    on(window, 'resize', requestTick);
    update();
  });

  /* ------------------------------------------------------------------
     Mobile drawer + accordion groups
  ------------------------------------------------------------------ */
  safe('drawer', function () {
    const drawer = $('#mobileDrawer');
    const backdrop = $('#drawerBackdrop');
    const openBtn = $('#menuOpen');
    const closeBtn = $('#menuClose');
    if (!drawer || !backdrop || !openBtn) return;
    let lastFocus = null;

    function setOpen(open) {
      drawer.classList.toggle('is-open', open);
      backdrop.classList.toggle('is-open', open);
      doc.body.classList.toggle('drawer-open', open);
      openBtn.setAttribute('aria-expanded', String(open));
      drawer.setAttribute('aria-hidden', String(!open));
      if (open) {
        lastFocus = doc.activeElement;
        backdrop.hidden = false;
        window.setTimeout(function () { backdrop.classList.add('is-open'); }, 10);
        window.setTimeout(function () { if (closeBtn) closeBtn.focus(); }, 80);
      } else {
        window.setTimeout(function () { if (!drawer.classList.contains('is-open')) backdrop.hidden = true; }, 320);
        if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
      }
    }

    on(openBtn, 'click', function () { setOpen(true); });
    on(closeBtn, 'click', function () { setOpen(false); });
    on(backdrop, 'click', function () { setOpen(false); });

    $$('.d-link[href]', drawer).forEach(function (link) {
      on(link, 'click', function () { setOpen(false); });
    });

    $$('.d-toggle', drawer).forEach(function (btn) {
      on(btn, 'click', function () {
        const isOpen = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!isOpen));
        const sub = btn.nextElementSibling;
        if (sub) sub.hidden = isOpen;
      });
    });

    on(doc, 'keydown', function (e) {
      if (!drawer.classList.contains('is-open')) return;
      if (e.key === 'Escape') { setOpen(false); return; }
      if (e.key !== 'Tab') return;
      const focusables = $$('a[href], button:not([disabled])', drawer).filter(function (el) {
        return el.offsetParent !== null;
      });
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    // Bring the active link into view in every horizontally scrolling mobile nav
    [$('.mobile-strip__inner'), $('.mobile-inline')].forEach(function (strip) {
      if (!strip) return;
      const active = $('.m-link.is-active', strip);
      if (!active) return;
      const sr = strip.getBoundingClientRect();
      const ar = active.getBoundingClientRect();
      if (sr.width > 0) strip.scrollLeft = Math.max(0, strip.scrollLeft + (ar.left - sr.left) - 16);
    });
  });

  /* ------------------------------------------------------------------
     Scroll reveals (AOS-style, IntersectionObserver)
  ------------------------------------------------------------------ */
  safe('reveal', function () {
    // Stagger grids whose children are not animated individually yet
    $$('.next-grid, .hub-picker, .news-list, .program-grid, .project-grid, .info-grid, .pillars-grid, .standards-grid, .step-grid, .breed-grid, .rtc-grid, .news-grid').forEach(function (grid) {
      const kids = Array.prototype.slice.call(grid.children).filter(function (el) { return el.nodeType === 1 && !el.hasAttribute('data-aos'); });
      if (!kids.length) return;
      if (grid.hasAttribute('data-aos')) { grid.removeAttribute('data-aos'); grid.classList.remove('aos-animate'); }
      kids.forEach(function (el, i) {
        const directional = grid.classList.contains('next-grid') || grid.classList.contains('news-grid');
        el.setAttribute('data-aos', directional ? (i % 2 === 0 ? 'fade-right' : 'fade-left') : 'fade-up');
        el.style.setProperty('--delay', (i * 70) + 'ms');
      });
    });
    const els = $$('[data-aos]');
    if (!els.length) return;
    if (reduceMotion || !('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('aos-animate'); });
      return;
    }
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('aos-animate');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (el) { io.observe(el); });
  });

  /* ------------------------------------------------------------------
     Animated number counters
  ------------------------------------------------------------------ */
  safe('counters', function () {
    const els = $$('[data-count]');
    if (!els.length) return;
    function setVal(el, val) {
      const prefix = el.getAttribute('data-prefix') || '';
      const suffix = el.getAttribute('data-suffix') || '';
      el.textContent = prefix + Math.round(val).toLocaleString('en-US') + suffix;
    }
    if (reduceMotion || !('IntersectionObserver' in window)) {
      els.forEach(function (el) { setVal(el, parseFloat(el.getAttribute('data-count')) || 0); });
      return;
    }
    els.forEach(function (el) { setVal(el, 0); });
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        io.unobserve(el);
        const target = parseFloat(el.getAttribute('data-count')) || 0;
        const duration = parseInt(el.getAttribute('data-duration') || '1500', 10);
        const start = performance.now();
        function step(now) {
          const p = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - p, 3);
          setVal(el, target * eased);
          if (p < 1) window.requestAnimationFrame(step); else setVal(el, target);
        }
        window.requestAnimationFrame(step);
      });
    }, { threshold: 0.35 });
    els.forEach(function (el) { io.observe(el); });
  });

  /* ------------------------------------------------------------------
     Hero slideshow + typewriter
  ------------------------------------------------------------------ */
  safe('hero', function () {
    const hero = $('.hero');
    if (!hero) return;
    const slides = $$('.hero-slide', hero);
    if (!slides.length) return;
    const dots = $$('.hero__dot', hero);
    const chapters = $$('.hero__chapter', hero);
    const prevBtn = $('.hero__arrow--prev', hero);
    const nextBtn = $('.hero__arrow--next', hero);
    const currentEl = $('.hero__current', hero);
    const totalEl = $('.hero__total', hero);
    const progressEl = $('.hero__progress-fill', hero);

    let index = slides.findIndex(function (s) { return s.classList.contains('is-active'); });
    if (index < 0) index = 0;
    let timer = null;
    let typeTimer = null;

    if (totalEl) totalEl.textContent = String(slides.length).padStart(2, '0');
    if (reduceMotion) hero.classList.add('is-static');

    // Autoplay runs on its own for as long as the tab is visible
    function canAuto() {
      return !reduceMotion && !doc.hidden;
    }

    function stopTyping() {
      if (typeTimer) { window.clearTimeout(typeTimer); typeTimer = null; }
    }

    function startTyping(el) {
      stopTyping();
      if (!el) return;
      const words = (el.getAttribute('data-words') || '').split('|').filter(Boolean);
      if (!words.length) return;
      if (reduceMotion) { el.textContent = words[0]; return; }
      let wordIndex = 0;
      let charIndex = 0;
      let deleting = false;
      el.textContent = '';
      function tick() {
        const word = words[wordIndex];
        if (!deleting) {
          charIndex += 1;
          el.textContent = word.slice(0, charIndex);
          if (charIndex >= word.length) {
            deleting = true;
            typeTimer = window.setTimeout(tick, 1900);
            return;
          }
          typeTimer = window.setTimeout(tick, 68 + Math.random() * 55);
        } else {
          charIndex -= 1;
          el.textContent = word.slice(0, Math.max(0, charIndex));
          if (charIndex <= 0) {
            deleting = false;
            wordIndex = (wordIndex + 1) % words.length;
            typeTimer = window.setTimeout(tick, 320);
            return;
          }
          typeTimer = window.setTimeout(tick, 40);
        }
      }
      typeTimer = window.setTimeout(tick, 550);
    }

    function restartProgress() {
      if (!progressEl) return;
      progressEl.classList.remove('is-running');
      // Force reflow so the CSS animation restarts
      void progressEl.offsetWidth;
      if (canAuto()) progressEl.classList.add('is-running');
    }

    function schedule() {
      if (timer) { window.clearTimeout(timer); timer = null; }
      if (canAuto()) {
        timer = window.setTimeout(function () { go(index + 1); }, 8200);
      }
      restartProgress();
    }

    function render() {
      const activeSlide = slides[index];
      slides.forEach(function (slide, i) {
        const active = i === index;
        slide.classList.toggle('is-active', active);
        slide.setAttribute('aria-hidden', String(!active));
        // Remove focusability from links in inactive slides
        $$('a, button', slide).forEach(function (el) {
          if (active) el.removeAttribute('tabindex'); else el.setAttribute('tabindex', '-1');
        });
      });
      dots.forEach(function (dot, i) {
        const active = i === index;
        dot.classList.toggle('is-active', active);
        dot.setAttribute('aria-current', active ? 'true' : 'false');
      });
      chapters.forEach(function (ch, i) {
        const active = i === index;
        ch.classList.toggle('is-active', active);
        ch.setAttribute('aria-current', active ? 'true' : 'false');
      });
      if (activeSlide) {
        const accent = window.getComputedStyle(activeSlide).getPropertyValue('--accent');
        if (accent && accent.trim()) hero.style.setProperty('--hero-accent', accent.trim());
      }
      if (currentEl) currentEl.textContent = String(index + 1).padStart(2, '0');
      startTyping($('.typewrite', activeSlide));
      schedule();
    }

    function go(next) {
      index = (next + slides.length) % slides.length;
      render();
    }

    dots.forEach(function (dot, i) { on(dot, 'click', function () { go(i); }); });
    chapters.forEach(function (ch, i) { on(ch, 'click', function () { go(i); }); });
    on(prevBtn, 'click', function () { go(index - 1); });
    on(nextBtn, 'click', function () { go(index + 1); });

    on(hero, 'keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
    });

    // Touch swipe
    let touchX = 0;
    let touchY = 0;
    let tracking = false;
    on(hero, 'touchstart', function (e) {
      const t = e.changedTouches[0];
      touchX = t.clientX; touchY = t.clientY; tracking = true;
    }, { passive: true });
    on(hero, 'touchend', function (e) {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - touchX;
      const dy = t.clientY - touchY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        go(index + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });

    // Only the hidden-tab state pauses the reel; manual controls simply restart it
    on(doc, 'visibilitychange', function () {
      if (doc.hidden && timer) { window.clearTimeout(timer); timer = null; }
      schedule();
    });

    render();
  });

  /* ------------------------------------------------------------------
     Seamless marquees: clone each track once (clones are hidden from AT
     and removed from the tab order). CSS animates only .is-ready tracks.
  ------------------------------------------------------------------ */
  safe('marquees', function () {
    $$('.marquee__track, .ticker__track').forEach(function (track) {
      if (track.classList.contains('is-ready')) return;
      const originals = Array.prototype.slice.call(track.children);
      originals.forEach(function (node) {
        const clone = node.cloneNode(true);
        clone.classList.add('is-clone');
        clone.setAttribute('aria-hidden', 'true');
        if (clone.matches && clone.matches('a, button')) clone.setAttribute('tabindex', '-1');
        $$('a, button', clone).forEach(function (el) { el.setAttribute('tabindex', '-1'); });
        track.appendChild(clone);
      });
      track.classList.add('is-ready');
    });
  });

  /* ------------------------------------------------------------------
     Marquee / ticker pause controls (WCAG 2.2.2)
  ------------------------------------------------------------------ */
  safe('motion-toggles', function () {
    $$('[data-motion-toggle]').forEach(function (btn) {
      const target = doc.getElementById(btn.getAttribute('data-motion-toggle'));
      if (!target) return;
      on(btn, 'click', function () {
        const paused = target.classList.toggle('motion-paused');
        btn.classList.toggle('is-paused', paused);
        btn.setAttribute('aria-pressed', String(paused));
        btn.setAttribute('aria-label', paused ? 'Resume scrolling content' : 'Pause scrolling content');
        const label = $('[data-motion-label]', btn);
        if (label) label.textContent = paused ? 'Play motion' : 'Pause motion';
        const use = $('use', btn);
        if (use) use.setAttribute('href', paused ? '#i-play' : '#i-pause');
      });
    });
  });

  /* ------------------------------------------------------------------
     RTC hubs map + hub list
  ------------------------------------------------------------------ */
  safe('hubs', function () {
    const hubs = $$('.hub');
    const pins = $$('.map-pin');
    if (!hubs.length) return;
    function select(id) {
      hubs.forEach(function (hub) {
        const active = hub.getAttribute('data-hub') === id;
        hub.classList.toggle('is-active', active);
        hub.setAttribute('aria-pressed', String(active));
        if (active && hub.getAttribute('data-title')) {
          const fImg = $('#hubFeatureImg'), fTitle = $('#hubFeatureTitle'), fRegion = $('#hubFeatureRegion'), fText = $('#hubFeatureText');
          if (fImg && hub.getAttribute('data-img')) {
            fImg.src = hub.getAttribute('data-img');
            fImg.alt = hub.getAttribute('data-alt') || '';
          }
          if (fTitle) fTitle.textContent = hub.getAttribute('data-title');
          if (fRegion) fRegion.innerHTML = hub.getAttribute('data-region') || '';
          if (fText) fText.innerHTML = hub.getAttribute('data-text') || '';
        }
      });
      pins.forEach(function (pin) {
        pin.classList.toggle('is-active', pin.getAttribute('data-hub') === id);
      });
    }
    hubs.forEach(function (hub) {
      on(hub, 'click', function () { select(hub.getAttribute('data-hub')); });
    });
    pins.forEach(function (pin) {
      on(pin, 'click', function () { select(pin.getAttribute('data-hub')); });
      on(pin, 'keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          select(pin.getAttribute('data-hub'));
        }
      });
    });
  });

  /* ------------------------------------------------------------------
     Subtle pointer tilt for livestock cards (fine pointers only)
  ------------------------------------------------------------------ */
  safe('tilt', function () {
    if (!finePointer || reduceMotion) return;
    $$('[data-tilt]').forEach(function (card) {
      const strength = parseFloat(card.getAttribute('data-tilt')) || 5;
      on(card, 'pointermove', function (e) {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty('--ry', (px * strength).toFixed(2) + 'deg');
        card.style.setProperty('--rx', (-py * strength).toFixed(2) + 'deg');
        card.classList.add('is-tilting');
      });
      on(card, 'pointerleave', function () {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
        card.classList.remove('is-tilting');
      });
    });
  });

  /* ------------------------------------------------------------------
     Gallery filter + accessible lightbox
  ------------------------------------------------------------------ */
  safe('gallery', function () {
    const grid = $('#galleryGrid');
    if (!grid) return;
    const items = $$('.gallery-item', grid);
    const filters = $$('.filter-btn');
    const countEl = $('#galleryCount');
    const emptyEl = $('#galleryEmpty');
    const moreWrap = $('#galleryMoreWrap');
    const moreBtn = $('#galleryMore');
    const moreNote = $('#galleryMoreNote');
    const sentinel = $('#gallerySentinel');
    const BATCH = parseInt(grid.getAttribute('data-batch') || '12', 10);
    let visible = items.slice();
    let loaded = 0;

    // Blocks fade/slide in as they scroll into view
    const revealIO = ('IntersectionObserver' in window) ? new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          revealIO.unobserve(entry.target);
        }
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -4% 0px' }) : null;

    function revealItem(item) {
      if (!revealIO || reduceMotion) { item.classList.add('is-in'); return; }
      revealIO.observe(item);
    }

    function updateCount() {
      const shown = Math.min(loaded, visible.length);
      if (countEl) countEl.textContent = 'Showing ' + shown + ' of ' + visible.length + ' moments';
      if (emptyEl) emptyEl.hidden = visible.length > 0;
      const remaining = visible.length - shown;
      if (moreWrap) moreWrap.hidden = remaining <= 0;
      if (moreBtn) moreBtn.disabled = remaining <= 0;
      if (moreNote) moreNote.textContent = remaining > 0 ? (remaining + ' more moment' + (remaining === 1 ? '' : 's') + ' to discover as you scroll') : '';
    }

    function loadMore() {
      const next = visible.slice(loaded, loaded + BATCH);
      if (!next.length) { updateCount(); return 0; }
      next.forEach(function (item) { item.classList.remove('is-pending'); revealItem(item); });
      loaded += next.length;
      updateCount();
      return next.length;
    }

    function autoFill() {
      if (!sentinel || loaded >= visible.length) return;
      const r = sentinel.getBoundingClientRect();
      if (r.top < (window.innerHeight || 800) + 420) {
        loadMore();
        window.setTimeout(autoFill, 280);
      }
    }

    function applyFilter(filter) {
      filters.forEach(function (btn) {
        const active = btn.getAttribute('data-filter') === filter;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      visible = items.filter(function (item) { return filter === 'all' || item.getAttribute('data-category') === filter; });
      items.forEach(function (item) {
        const show = visible.indexOf(item) !== -1;
        item.classList.toggle('is-hidden', !show);
        item.classList.remove('is-in', 'is-pending');
        if (show) item.classList.add('is-pending');
      });
      loaded = 0;
      loadMore();
      window.setTimeout(autoFill, 120);
    }

    filters.forEach(function (btn) {
      on(btn, 'click', function () { applyFilter(btn.getAttribute('data-filter')); });
    });
    if (moreBtn) on(moreBtn, 'click', function () { loadMore(); });
    if (sentinel && 'IntersectionObserver' in window) {
      const sentinelIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) { if (entry.isIntersecting) loadMore(); });
      }, { rootMargin: '0px 0px 520px 0px', threshold: 0 });
      sentinelIO.observe(sentinel);
    }
    // Honour ?filter= links from other pages (with friendly aliases)
    var queryFilter = '';
    try { queryFilter = (new URLSearchParams(window.location.search).get('filter') || '').toLowerCase(); } catch (err) { queryFilter = ''; }
    var filterAliases = { football: 'sport', athletics: 'sport', teams: 'sport', sport: 'sport', farm: 'farm', farms: 'farm', agriculture: 'farm', food: 'farm', community: 'community', csd: 'community', learning: 'community' };
    var startFilter = filterAliases[queryFilter] || queryFilter || 'all';
    if (!filters.some(function (b) { return b.getAttribute('data-filter') === startFilter; })) startFilter = 'all';
    applyFilter(startFilter);

    const lb = $('#lightbox');
    if (!lb) return;
    const lbImg = $('.lightbox__img', lb);
    const lbTitle = $('.lightbox__title', lb);
    const lbCap = $('.lightbox__caption', lb);
    const lbCount = $('.lightbox__count', lb);
    const closeBtn = $('.lightbox__close', lb);
    let current = 0;
    let lastFocus = null;

    function show(i) {
      if (!visible.length) return;
      current = (i + visible.length) % visible.length;
      const item = visible[current];
      const img = $('img', item);
      if (!img || !lbImg) return;
      lbImg.src = item.getAttribute('data-full') || img.currentSrc || img.src;
      lbImg.alt = img.alt;
      if (lbTitle) lbTitle.textContent = item.getAttribute('data-title') || img.alt;
      if (lbCap) lbCap.textContent = item.getAttribute('data-caption') || '';
      if (lbCount) lbCount.textContent = String(current + 1).padStart(2, '0') + ' / ' + String(visible.length).padStart(2, '0');
    }

    function openLightbox(item, trigger) {
      lastFocus = trigger || null;
      show(visible.indexOf(item));
      lb.hidden = false;
      lb.setAttribute('aria-hidden', 'false');
      window.requestAnimationFrame(function () { lb.classList.add('is-open'); });
      doc.body.classList.add('lightbox-open');
      window.setTimeout(function () { if (closeBtn) closeBtn.focus(); }, 60);
    }

    function closeLightbox() {
      lb.classList.remove('is-open');
      lb.setAttribute('aria-hidden', 'true');
      doc.body.classList.remove('lightbox-open');
      window.setTimeout(function () { if (!lb.classList.contains('is-open')) lb.hidden = true; }, 260);
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    }

    items.forEach(function (item) {
      on(item, 'click', function () { openLightbox(item, item); });
    });
    on(closeBtn, 'click', closeLightbox);
    on($('.lightbox__prev', lb), 'click', function () { show(current - 1); });
    on($('.lightbox__next', lb), 'click', function () { show(current + 1); });
    on(lb, 'click', function (e) { if (e.target === lb) closeLightbox(); });
    on(doc, 'keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') show(current - 1);
      else if (e.key === 'ArrowRight') show(current + 1);
    });

    let sx = 0;
    on(lb, 'touchstart', function (e) { sx = e.changedTouches[0].clientX; }, { passive: true });
    on(lb, 'touchend', function (e) {
      const dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
    }, { passive: true });

    // Deep link: gallery.html#lightbox-gallery opens the lightbox at the first item
    if (location.hash === '#lightbox-gallery' && items.length) {
      openLightbox(items[0], items[0]);
    }
  });

  /* ------------------------------------------------------------------
     Accordions / FAQs
  ------------------------------------------------------------------ */
  safe('accordions', function () {
    const heads = $$('.acc-head');
    if (!heads.length) return;
    heads.forEach(function (head) {
      on(head, 'click', function () {
        const item = head.closest('.acc-item');
        const body = item ? $('.acc-body', item) : null;
        if (!body) return;
        const open = head.getAttribute('aria-expanded') === 'true';
        head.setAttribute('aria-expanded', String(!open));
        body.hidden = open;
        if (item) item.classList.toggle('is-open', !open);
      });
    });
  });

  /* ------------------------------------------------------------------
     Enquiry desk chat → WhatsApp / email handoff
  ------------------------------------------------------------------ */
  /* ------------------------------------------------------------------
     "A day at ADISA" timeline tabs (manual, keyboard accessible)
  ------------------------------------------------------------------ */
  safe('dayline', function () {
    const tabs = $$('.dayline__tab');
    const panels = $$('.dayline__panel');
    const section = $('#a-day');
    const bar = $('.dayline__progress i');
    if (!tabs.length || tabs.length !== panels.length) return;
    const DURATION = 5600;
    let current = Math.max(0, tabs.findIndex(function (t) { return t.classList.contains('is-active'); }));
    let timer = null;
    let inView = true;

    function canAuto() { return !reduceMotion && !doc.hidden && inView; }

    function restartBar() {
      if (!bar) return;
      bar.classList.remove('is-running');
      void bar.offsetWidth;
      if (canAuto()) bar.classList.add('is-running');
    }

    function schedule() {
      if (timer) { window.clearTimeout(timer); timer = null; }
      if (canAuto()) {
        timer = window.setTimeout(function () { select((current + 1) % tabs.length, false); }, DURATION);
      }
      restartBar();
    }

    // Shuffle the three photos of a moment between the scattered slots so the
    // order changes every time a step becomes active.
    const baseAngles = [-3, 2.4, -1.5];
    const jitter = [0, 1.2, -0.8, 0.6, -0.9, 0.7];
    function arrange(panel) {
      if (!panel) return;
      const shots = $$('.dayline__shot', panel);
      if (shots.length !== 3) return;
      const imgs = shots.map(function (s) { return $('img', s); });
      const shift = current % 3;
      shots.forEach(function (shot, k) {
        const moving = imgs[(k + shift) % 3];
        if (moving && moving.parentNode !== shot) shot.appendChild(moving);
        const rot = baseAngles[k] + jitter[(current + k) % jitter.length];
        shot.style.setProperty('--r', rot.toFixed(2) + 'deg');
      });
    }

    function select(i, moveFocus) {
      current = (i + tabs.length) % tabs.length;
      tabs.forEach(function (tab, n) {
        const active = n === current;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.tabIndex = active ? 0 : -1;
        panels[n].classList.toggle('is-active', active);
        panels[n].setAttribute('aria-hidden', active ? 'false' : 'true');
      });
      arrange(panels[current]);
      if (moveFocus) tabs[current].focus();
      schedule();
    }

    tabs.forEach(function (tab, i) {
      on(tab, 'click', function () { select(i, false); });
      on(tab, 'keydown', function (e) {
        let next = -1;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next >= 0) { e.preventDefault(); select(next, true); }
      });
    });

    if (section && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(function (entries) {
        inView = entries[0].isIntersecting;
        schedule();
      }, { threshold: 0.18 });
      io.observe(section);
    }
    on(doc, 'visibilitychange', schedule);
    arrange(panels[current]);
    schedule();
  });

  safe('chat', function () {
    const fab = $('#chatFab');
    const panel = $('#chatPanel');
    if (!fab || !panel) return;
    const closeBtn = $('#chatClose');
    const draft = $('#chatDraft');
    const waBtn = $('#chatWhatsApp');
    const mailBtn = $('#chatEmail');
    const topics = $$('.chat-topic', panel);
    const phone = '237690110552';
    let activeTopic = '';

    function buildText() {
      const raw = draft ? draft.value.trim() : '';
      return raw || "Hello ADISA, I'd like to know more about your programmes, farms and how to get involved.";
    }

    function updateLinks() {
      const text = buildText();
      const subject = 'ADISA enquiry' + (activeTopic ? ' — ' + activeTopic : '');
      if (waBtn) waBtn.href = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(text);
      if (mailBtn) mailBtn.href = 'mailto:info@africadreamisa.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text);
    }

    function setOpen(open) {
      panel.classList.toggle('is-open', open);
      panel.setAttribute('aria-hidden', String(!open));
      fab.setAttribute('aria-expanded', String(open));
      fab.classList.toggle('is-active', open);
      if (open) {
        updateLinks();
        window.setTimeout(function () { if (draft) draft.focus({ preventScroll: true }); }, 280);
      }
    }

    on(fab, 'click', function () {
      setOpen(!panel.classList.contains('is-open'));
    });
    on(closeBtn, 'click', function () { setOpen(false); fab.focus(); });
    on(draft, 'input', updateLinks);

    topics.forEach(function (btn) {
      on(btn, 'click', function () {
        topics.forEach(function (b) { b.classList.remove('is-active'); b.setAttribute('aria-pressed', 'false'); });
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
        activeTopic = btn.getAttribute('data-topic') || '';
        if (draft) {
          draft.value = btn.getAttribute('data-message') || '';
          draft.focus({ preventScroll: true });
          draft.setSelectionRange(draft.value.length, draft.value.length);
        }
        updateLinks();
      });
    });

    on(doc, 'keydown', function (e) {
      if (e.key === 'Escape' && panel.classList.contains('is-open')) { setOpen(false); fab.focus(); }
    });
    on(doc, 'click', function (e) {
      if (!panel.classList.contains('is-open')) return;
      if (panel.contains(e.target) || fab.contains(e.target)) return;
      setOpen(false);
    });

    updateLinks();
  });

  /* ------------------------------------------------------------------
     Contact form → validated WhatsApp / email handoff
  ------------------------------------------------------------------ */
  safe('contact-form', function () {
    const form = $('#contactForm');
    if (!form) return;
    const status = $('#formStatus');
    const nameEl = $('#cfName');
    const emailEl = $('#cfEmail');
    const phoneEl = $('#cfPhone');
    const interestEl = $('#cfInterest');
    const messageEl = $('#cfMessage');
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    const hashMap = {
      '#join': 'Join as an athlete',
      '#partner': 'Partnership / sponsorship',
      '#farms': 'Good Food, Good Performance (farms)',
      '#volunteer': 'Volunteer'
    };
    function prefillInterest() {
      if (!interestEl) return;
      const wanted = [];
      if (hashMap[(location.hash || '').toLowerCase()]) wanted.push(hashMap[(location.hash || '').toLowerCase()]);
      const params = new URLSearchParams(location.search);
      const q = params.get('interest');
      if (q) wanted.push(q);
      for (let i = 0; i < wanted.length; i++) {
        const options = Array.prototype.slice.call(interestEl.options);
        const match = options.find(function (o) { return o.value.toLowerCase() === wanted[i].toLowerCase(); });
        if (match) { interestEl.value = match.value; break; }
      }
    }
    prefillInterest();

    function mark(el, bad) {
      if (!el) return;
      el.classList.toggle('is-invalid', bad);
      if (bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    }

    function validate() {
      let firstBad = null;
      mark(nameEl, false); mark(emailEl, false); mark(messageEl, false);
      if (!nameEl || nameEl.value.trim().length < 2) { mark(nameEl, true); firstBad = firstBad || nameEl; }
      if (!emailEl || !emailRe.test(emailEl.value.trim())) { mark(emailEl, true); firstBad = firstBad || emailEl; }
      if (!messageEl || messageEl.value.trim().length < 10) { mark(messageEl, true); firstBad = firstBad || messageEl; }
      return firstBad;
    }

    function showStatus(kind, message, linkHref, linkLabel) {
      if (!status) return;
      status.className = 'form-status is-' + kind;
      status.textContent = '';
      const span = doc.createElement('span');
      span.textContent = message + ' ';
      status.appendChild(span);
      if (linkHref) {
        const a = doc.createElement('a');
        a.href = linkHref;
        if (kind === 'ok-wa') { a.target = '_blank'; a.rel = 'noopener'; }
        a.textContent = linkLabel || 'Open link';
        status.appendChild(a);
      }
      status.hidden = false;
    }

    function buildMessage() {
      const lines = [
        'Hello ADISA,',
        '',
        'Name: ' + nameEl.value.trim(),
        'Email: ' + emailEl.value.trim()
      ];
      if (phoneEl && phoneEl.value.trim()) lines.push('Phone: ' + phoneEl.value.trim());
      if (interestEl) lines.push('I am interested in: ' + interestEl.value);
      lines.push('', 'Message:', messageEl.value.trim(), '', 'Sent from the ADISA website.');
      return lines.join('\n');
    }

    function validateAndBuild() {
      const bad = validate();
      if (bad) {
        showStatus('error', 'Please check the highlighted fields and try again.');
        bad.focus();
        return null;
      }
      const text = buildMessage();
      const subject = 'ADISA enquiry — ' + (interestEl ? interestEl.value : 'General');
      return {
        text: text,
        wa: 'https://wa.me/237690110552?text=' + encodeURIComponent(text),
        mail: 'mailto:info@africadreamisa.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text)
      };
    }

    $$('[data-send]', form).forEach(function (btn) {
      on(btn, 'click', function (e) {
        e.preventDefault();
        const data = validateAndBuild();
        if (!data) return;
        if (btn.getAttribute('data-send') === 'email') {
          window.location.href = data.mail;
          showStatus('ok-mail', 'Your email app should now open with your message ready to send. If nothing happens, use the link:', data.mail, 'Open email app');
        } else {
          const win = window.open(data.wa, '_blank', 'noopener');
          if (!win) window.location.href = data.wa;
          showStatus('ok-wa', 'WhatsApp should open in a new tab with your message ready to send. If it was blocked, use the link:', data.wa, 'Open WhatsApp');
        }
      });
    });

    on(form, 'submit', function (e) {
      e.preventDefault();
      const waBtn = $('[data-send="whatsapp"]', form);
      if (waBtn) waBtn.click();
    });

    [nameEl, emailEl, messageEl].forEach(function (el) {
      on(el, 'input', function () { mark(el, false); });
    });
  });
})();
