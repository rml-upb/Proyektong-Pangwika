(function () {
  var KEY = 'pp_lang';
  var NO_SPACE_LANGS = { ja: 1, ko: 1, 'zh-CN': 1, 'zh-TW': 1 };
  var combo = null;
  var busy = false;

  function saved() {
    try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; }
  }
  function save(lang) {
    try {
      if (lang && lang !== 'tl') localStorage.setItem(KEY, lang); else localStorage.removeItem(KEY);
    } catch (e) {}
  }
  function setCookie(lang) {
    var val = (lang && lang !== 'tl') ? '/tl/' + lang : '';
    var gone = val ? '' : '; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    try {
      document.cookie = 'googtrans=' + val + '; path=/' + gone;
      if (location.hostname && location.hostname.indexOf('.') > -1) {
        document.cookie = 'googtrans=' + val + '; path=/; domain=' + location.hostname + gone;
      }
    } catch (e) {}
  }
  function activeLang() {
    var v = (combo && combo.value) || saved();
    return v === 'tl' ? '' : v;
  }
  function isTranslated() {
    return /translated-(ltr|rtl)/.test(document.documentElement.className);
  }

  var initial = saved();
  if (initial) setCookie(initial);

  function fire(el) {
    var ev;
    if (typeof Event === 'function') ev = new Event('change', { bubbles: true });
    else { ev = document.createEvent('HTMLEvents'); ev.initEvent('change', true, true); }
    el.dispatchEvent(ev);
  }

  function applyLang(lang, done) {
    if (!combo) return;
    busy = true;
    combo.value = lang;
    fire(combo);
    setTimeout(function () { busy = false; if (done) done(); }, 400);
  }

  function retranslate() {
    var lang = activeLang();
    if (!combo || !lang || busy) return;
    busy = true;
    combo.value = '';
    fire(combo);
    setTimeout(function () {
      combo.value = lang;
      fire(combo);
      setTimeout(function () { busy = false; scheduleSpacing(); }, 500);
    }, 350);
  }

  function skipSpacing(node) {
    return !!node.closest('.ref-text, svg, select, script, style, #google_translate_element');
  }
  var OPEN_BEFORE = /[(\[{"'\u2018\u201C\u00AB\/\u2013\u2014-]$/;
  var CLOSE_AFTER = /^[.,;:!?)\]}"'\u2019\u201D\u00BB\/%\u2013\u2014-]/;
  var INLINE_SEL = 'span.notranslate, span[translate="no"], strong, em, b, u, mark, a, i:not([class*="fa-"])';

  function sibling(node, dir) {
    var s = dir < 0 ? node.previousSibling : node.nextSibling;
    while (s && s.nodeType === 3 && s.data === '') s = dir < 0 ? s.previousSibling : s.nextSibling;
    return s;
  }
  function edge(node, dir) {
    var ref = node;
    while (!sibling(ref, dir) && ref.parentNode && ref.parentNode.nodeName === 'FONT') ref = ref.parentNode;
    return ref;
  }

  function pageLang() {
    var l = activeLang() || (document.documentElement.getAttribute('lang') || '').split('-')[0];
    if (l === 'zh') return 'zh-CN';
    return l;
  }
  function needsSpacing() {
    var l = pageLang();
    if (NO_SPACE_LANGS[l]) return false;
    return !!activeLang() || isTranslated();
  }

  function fixSpacing() {
    if (!needsSpacing()) return;
    var list = document.querySelectorAll(INLINE_SEL);
    Array.prototype.forEach.call(list, function (el) {
      if (!el.parentNode || el.nodeName === 'FONT' || skipSpacing(el)) return;
      if (window.getComputedStyle(el).display !== 'inline') return;
      var b = edge(el, -1), prev = sibling(b, -1);
      if (prev) {
        var bt = prev.textContent;
        if (bt.length && !/\s$/.test(bt) && !OPEN_BEFORE.test(bt) && (prev.nodeType === 3 || prev.nodeName === 'FONT' || prev.nodeName === 'SPAN')) {
          b.parentNode.insertBefore(document.createTextNode(' '), b);
        }
      }
      var a = edge(el, 1), next = sibling(a, 1);
      if (next) {
        var at = next.textContent;
        if (at.length && !/^\s/.test(at) && !CLOSE_AFTER.test(at) && (next.nodeType === 3 || next.nodeName === 'FONT' || next.nodeName === 'SPAN')) {
          a.parentNode.insertBefore(document.createTextNode(' '), a.nextSibling);
        }
      }
    });
  }

  var spaceTimer = 0;
  function scheduleSpacing() {
    clearTimeout(spaceTimer);
    spaceTimer = setTimeout(fixSpacing, 150);
  }

  var triedEls = [];
  var checkTimer = 0;
  function hasUntranslated(el) {
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false);
    var n;
    while ((n = walker.nextNode())) {
      var txt = n.data;
      if (!/[A-Za-z\u00C0-\u024F]{3,}/.test(txt)) continue;
      var p = n.parentNode;
      if (!p || p.closest('font, .notranslate, [translate="no"], script, style, svg')) continue;
      return true;
    }
    return false;
  }
  function checkShown(el) {
    if (busy || !activeLang() || !isTranslated()) return;
    if (!el.getClientRects().length || el.closest('.book-wrap')) return;
    if (triedEls.indexOf(el) > -1) return;
    if (hasUntranslated(el)) {
      triedEls.push(el);
      retranslate();
    }
  }

  var pendingEls = [];
  function onVisibilityChange(el) {
    if (pendingEls.indexOf(el) < 0) pendingEls.push(el);
    clearTimeout(checkTimer);
    checkTimer = setTimeout(function () {
      var els = pendingEls; pendingEls = [];
      els.forEach(checkShown);
    }, 700);
  }

  function observe() {
    if (!window.MutationObserver) return;
    new MutationObserver(function (muts) {
      var changedText = false;
      muts.forEach(function (m) {
        if (m.type === 'attributes') {
          var t = m.target;
          if (t === document.documentElement) { changedText = true; return; }
          if (!activeLang()) return;
          if (t.closest('#google_translate_element, svg, .goog-te-banner-frame')) return;
          if (m.attributeName === 'hidden' || m.attributeName === 'class') onVisibilityChange(t);
        } else {
          changedText = true;
        }
      });
      if (changedText) scheduleSpacing();
    }).observe(document.documentElement, {
      subtree: true, childList: true, characterData: true,
      attributes: true, attributeFilter: ['hidden', 'class', 'lang']
    });
  }

  function ensureApplied(want, tries) {
    if (!want || !combo) return;
    if (isTranslated() && combo.value === want) { scheduleSpacing(); return; }
    if (tries > 6) return;
    applyLang(want, function () { ensureApplied(want, tries + 1); });
  }

  window.googleTranslateElementInit = function () {
    new google.translate.TranslateElement({
      pageLanguage: 'tl',
      includedLanguages: 'en,tl,ceb,ilo,es,fr,de,ja,ko,zh-CN,ar',
      layout: google.translate.TranslateElement.InlineLayout.SIMPLE,
      autoDisplay: false
    }, 'google_translate_element');

    var tries = 0;
    var timer = setInterval(function () {
      var c = document.querySelector('select.goog-te-combo');
      if (c && c.options.length > 1) {
        clearInterval(timer);
        combo = c;
        combo.addEventListener('change', function () {
          if (busy) return;
          var v = combo.value;
          save(v);
          setCookie(v);
          triedEls = [];
          scheduleSpacing();
          setTimeout(scheduleSpacing, 800);
        });
        var want = saved();
        if (want) setTimeout(function () { ensureApplied(want, 0); }, 600);
      } else if (++tries > 150) {
        clearInterval(timer);
      }
    }, 100);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observe); else observe();
  window.addEventListener('load', function () { setTimeout(scheduleSpacing, 1500); });

  window.addEventListener('pageshow', function (e) {
    var want = saved();
    if (e.persisted && want && combo) ensureApplied(want, 0);
  });
})();
