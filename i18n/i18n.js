/* Язык сайта и всех игр. Один ключ bh_lang на всё: 'ru' | 'en'. Игры внутри не переписаны: перевод подставляется при показе. */
(function () {
  if (window.BHL) return;
  var KEY = 'bh_lang', lang = null, me = document.currentScript, base = me ? me.src.replace(/[^\/]*$/, '') : 'i18n/', opt = (me && me.getAttribute('data-dict') || '').split(' ').filter(Boolean);
  try { lang = localStorage.getItem(KEY); } catch (e) {}
  if (lang !== 'ru' && lang !== 'en') lang = /^(ru|uk|be|kk|ky|uz|tg|tt|hy|az)\b/i.test((navigator.languages && navigator.languages[0]) || navigator.language || 'ru') ? 'ru' : 'en';
  var EN = lang === 'en', CYR = /[а-яёА-ЯЁ]/, LAT = /[A-Za-z]/, D = new Map(), DL = new Map(), TP = [], KEYS = null, IDX = null, cache = new Map(), miss = new Set();
  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }
  function add(o) {
    for (var k in o) {
      var v = o[k].replace(/⏎/g, '\n'), n = norm(k.replace(/⏎/g, '\n'));
      if (/[¤‡]/.test(n)) TP.push([n, v, null]); else { D.set(n, v); var l = n.toLowerCase(); if (!DL.has(l)) DL.set(l, v); }
    }
    KEYS = IDX = null; cache.clear(); LC.clear();
  }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function index() {
    KEYS = Array.from(D.keys()).sort(); IDX = new Map();
    D.forEach(function (v, k) { if (k.length < 2) return; var h = k.slice(0, 2).toLowerCase(), a = IDX.get(h); if (!a) IDX.set(h, a = []); a.push(k); });
    IDX.forEach(function (a) { a.sort(function (x, y) { return y.length - x.length; }); });
    TP.forEach(function (t) { t[2] = new RegExp('^' + t[0].split(/([¤‡])/).map(function (p) { return p === '¤' ? '([\\s\\S]*?)' : p === '‡' ? '(\\d[\\d .,\\u00a0]*?)' : esc(p); }).join('') + '$'); });
  }
  function exact(n) {
    var v = D.get(n); if (v != null) return v;
    v = DL.get(n.toLowerCase()); if (v == null) return null;
    return n === n.toUpperCase() ? v.toUpperCase() : v;
  }
  function frags(s) {   // составные строки: самые длинные известные куски, только по границам слов
    var out = '', i = 0, low = s.toLowerCase();
    while (i < s.length) {
      var hit = null;
      if (!(i && CYR.test(s.charAt(i - 1)) && CYR.test(s.charAt(i)))) {
        var a = IDX.get(low.substr(i, 2));
        if (a) for (var j = 0; j < a.length; j++) { var k = a[j], e = i + k.length; if (low.substr(i, k.length) === k.toLowerCase() && !(CYR.test(s.charAt(e)) && CYR.test(s.charAt(e - 1)))) { hit = k; break; } }
      }
      if (hit) { out += exact(s.substr(i, hit.length)); i += hit.length; } else out += s.charAt(i++);
    }
    return out;
  }
  function prefix(n) {   // печатающаяся строка: её начало есть в словаре — показываем столько же перевода
    var a = 0, b = KEYS.length, m; while (a < b) { m = (a + b) >> 1; if (KEYS[m] < n) a = m + 1; else b = m; }
    var k = KEYS[a]; if (!k || k.indexOf(n) !== 0) return null; var v = D.get(k); return v.slice(0, Math.max(1, Math.round(v.length * n.length / k.length)));
  }
  function core(n, s) {
    var v = exact(n); if (v != null) return v;
    if (!KEYS) index();
    for (var i = 0; i < TP.length; i++) { var m = n.match(TP[i][2]); if (m) { var q = 1; return TP[i][1].replace(/[¤‡]/g, function () { var x = m[q++]; return CYR.test(x) ? T(x) : x; }); } }
    var f = frags(s); if (!CYR.test(f)) return f;
    v = prefix(n); if (v != null) return v;
    if (miss.size < 4000) miss.add(n); return f;
  }
  function T(s) {
    if (typeof s !== 'string') { if (s == null || typeof s === 'number') return s; s = String(s); }
    if (EN ? !CYR.test(s) : !D.size || !LAT.test(s)) return s;
    var c = cache.get(s); if (c !== undefined) return c;
    var a = s.match(/^\s*/)[0], b = s.match(/\s*$/)[0], mid = s.slice(a.length, s.length - b.length), n = norm(mid), r;
    if (EN) r = a + core(n, mid) + b;
    else { r = D.get(n); if (r == null) { if (!IDX) index(); for (var i = 0; r == null && i < TP.length; i++) { var m = n.match(TP[i][2]); if (m) { var q = 1; r = TP[i][1].replace(/[¤‡]/g, function () { var x = m[q++]; return LAT.test(x) ? T(x) : x; }); } } } if (r == null && mid === mid.toUpperCase()) { r = mid.split(/( · | \/ | \/\/ |: )/).map(function (p) { var v = D.get(p); return v == null ? p : v; }).join(''); if (r === mid) r = null; } if (r == null && miss.size < 4000) miss.add(n); r = r == null ? s : a + r + b; }
    if (cache.size > 20000) cache.clear(); cache.set(s, r); return r;
  }
  /* _L — для второй части: точный перевод строки из кода, остальное не трогает */
  var LC = new Map();
  function L(s) {
    if (!EN) return s; var c = LC.get(s); if (c !== undefined) return c;
    var m = /^(.+)\|(\d+)$/.exec(s), r; if (m) r = L(m[1]) + '|' + m[2];
    else { var a = s.match(/^\s*/)[0], b = a.length === s.length ? '' : s.match(/\s*$/)[0], v = D.get(norm(s)); r = v == null ? s : a + v + b; }
    LC.set(s, r); return r;
  }
  var B = window.BHL = { lang: lang, en: EN, T: T, L: L, add: add, miss: miss, has: function (s) { return D.has(norm(s)); }, base: base,
    src: function (n) { var t = n && (n.nodeType === 3 ? n : n.firstChild); return t && t.__ru != null && t.data === t.__en ? t.__ru : n ? n.textContent : ''; },
    set: function (l) { try { localStorage.setItem(KEY, l); } catch (e) {} location.reload(); } };
  window._L = L;
  document.documentElement.lang = lang;
  document.documentElement.setAttribute('data-lang', lang);
  opt.filter(function (d) { return EN ? /^en/.test(d) : /^ru/.test(d); }).forEach(function (d) { document.write('<script src="' + base + d + '.js"><\/script>'); });
  if (!EN && !opt.some(function (d) { return /^ru/.test(d); })) return;

  var ATTR = ['title', 'placeholder', 'alt', 'aria-label', 'data-text', 'data-miss', 'data-k'], SKIP = /^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT)$/;
  function txt(n) { var p = n.parentNode; if (p && SKIP.test(p.nodeName)) return; var o = n.data; if (!o || (n.__en === o)) return; var t = T(o); if (t !== o) { n.__ru = o; n.__en = t; n.data = t; } }
  function att(e) { for (var i = 0; i < ATTR.length; i++) { var o = e.getAttribute(ATTR[i]); if (o) { var t = T(o); if (t !== o) e.setAttribute(ATTR[i], t); } } if (e.nodeName === 'INPUT' && /^(button|submit)$/.test(e.type)) { var v = T(e.value); if (v !== e.value) e.value = v; } }
  function walk(n) {
    if (n.nodeType === 3) return txt(n); if (n.nodeType !== 1 || SKIP.test(n.nodeName)) { if (n.nodeType === 1 && n.nodeName === 'TEXTAREA') att(n); return; }
    att(n); for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
  }
  new MutationObserver(function (L) { for (var i = 0; i < L.length; i++) { var m = L[i]; if (m.type === 'childList') for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]); else if (m.type === 'characterData') txt(m.target); else att(m.target); } })
    .observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
  if (!EN) return;
  [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D].forEach(function (C) { if (C) ['fillText', 'strokeText', 'measureText'].forEach(function (k) { var o = C.prototype[k]; C.prototype[k] = function (s) { if (typeof s === 'string' && CYR.test(s)) arguments[0] = T(s); return o.apply(this, arguments); }; }); });
  ['alert', 'confirm', 'prompt'].forEach(function (k) { var o = window[k]; window[k] = function (s) { return o.call(window, T(s), arguments[1]); }; });
})();
