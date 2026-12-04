// James Grey — cookie/webfont consent.
// No cookies are set and no analytics run anywhere on the site. The only
// non-essential third-party resource is the Google Fonts stylesheet; it is
// injected only after "Accept". The choice persists in localStorage.
(function initConsent() {
  'use strict';
  var STORAGE_KEY = 'jgcConsent';
  var FONT_CSS = 'https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,400;6..96,500&family=Hanken+Grotesk:wght@400;500;600&display=swap';

  function readChoice() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (error) { return null; }
  }
  function writeChoice(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch (error) { /* private mode: re-ask */ }
  }

  function injectFonts() {
    if (document.querySelector('link[data-jg-fonts]')) return;
    var pre1 = document.createElement('link');
    pre1.rel = 'preconnect';
    pre1.href = 'https://fonts.googleapis.com';
    var pre2 = document.createElement('link');
    pre2.rel = 'preconnect';
    pre2.href = 'https://fonts.gstatic.com';
    pre2.crossOrigin = 'anonymous';
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = FONT_CSS;
    css.setAttribute('data-jg-fonts', 'true');
    document.head.appendChild(pre1);
    document.head.appendChild(pre2);
    document.head.appendChild(css);
  }

  function banner() {
    return document.getElementById('consentBanner');
  }

  function show() {
    var el = banner();
    if (!el || readChoice()) return;
    el.hidden = false;
    var accept = document.getElementById('consentAccept');
    if (accept) accept.focus();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var el = banner();
    if (!el) return;
    if (readChoice() === 'accepted') injectFonts();
    show();

    var accept = document.getElementById('consentAccept');
    var decline = document.getElementById('consentDecline');
    var manage = document.getElementById('consentManage');

    if (accept) accept.addEventListener('click', function () {
      writeChoice('accepted');
      injectFonts();
      el.hidden = true;
    });
    if (decline) decline.addEventListener('click', function () {
      writeChoice('declined');
      el.hidden = true;
    });
    if (manage) manage.addEventListener('click', function () {
      try { localStorage.removeItem(STORAGE_KEY); } catch (error) { /* ignore */ }
      el.hidden = false;
      if (accept) accept.focus();
    });
  });
})();
