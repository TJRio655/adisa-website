/* ==========================================================================
   ADISA - lightweight content protection (deterrent layer)
   Discourages casual image saving, drag-copying & source snooping.
   Text stays selectable so visitors can still copy phone numbers & emails.
   ========================================================================== */
(function () {
  'use strict';
  var doc = document;

  function targetIn(e, selector) {
    var t = e.target;
    if (t && t.nodeType !== 1) t = t.parentElement;
    return !!(t && t.closest && t.closest(selector));
  }

  // 1. No right-click / save-image menu on photography, illustrations & media
  doc.addEventListener('contextmenu', function (e) {
    if (targetIn(e, 'img, picture, svg, canvas, video, .gallery-item, .lightbox__img, .media-frame, .news-card__media, .program-card__media')) {
      e.preventDefault();
    }
  }, true);

  // 2. No drag-and-drop copying of images or links
  doc.addEventListener('dragstart', function (e) {
    if (targetIn(e, 'img, picture, svg, canvas, video, a')) e.preventDefault();
  }, true);

  // 3. Block the easy "view source / save page / devtools" shortcuts
  doc.addEventListener('keydown', function (e) {
    var k = String(e.key || '').toLowerCase();
    var mod = e.ctrlKey || e.metaKey;
    if (e.key === 'F12') { e.preventDefault(); return; }
    if (mod && e.shiftKey && (k === 'i' || k === 'j' || k === 'c')) { e.preventDefault(); return; }
    if (mod && !e.shiftKey && !e.altKey && (k === 'u' || k === 's')) { e.preventDefault(); return; }
  }, true);

  // 4. Copying a selected image silently becomes a credit + link instead of the file
  doc.addEventListener('copy', function (e) {
    var sel = window.getSelection ? window.getSelection() : null;
    if (!sel || !sel.rangeCount) return;
    var node = sel.getRangeAt(0).cloneContents();
    var hasImg = node.querySelector && node.querySelector('img');
    var anchor = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
    var inInput = anchor && anchor.closest && anchor.closest('input, textarea, [contenteditable]');
    if (inInput) return;
    if (hasImg) {
      e.preventDefault();
      if (e.clipboardData) {
        e.clipboardData.setData('text/plain', 'ADISA - Africa Dream International Sports Academy | https://adisa-website.pages.dev');
      }
    }
  });

  // 5. Friendly notice for anyone peeking at the console
  try {
    console.log('%cADISA - Africa Dream International Sports Academy', 'font:800 18px/1.3 Georgia,serif;color:#E63100;');
    console.log('%cCopyright ' + String.fromCharCode(169) + ' 2026 ADISA. All rights reserved.\nThis website\'s design, code, photography, copy & data are protected.\nUnauthorised copying, cloning, scraping or redistribution is prohibited.\nLicensing or press use: info@africadreamisa.com', 'font:600 12px/1.6 system-ui,sans-serif;color:#111936;');
  } catch (err) {}
})();
