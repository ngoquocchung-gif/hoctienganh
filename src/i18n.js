'use strict';
(function () {
  const KEY = 'app_lang';
  const here = (document.currentScript && document.currentScript.src) || location.href;
  const BASE = new URL('i18n/', here).href;
  let REG = { default: 'en', target: 'en', locales: [] };
  const BY = new Map();
  const CAT = new Map();
  const NS = new Set(['app']);
  const subs = new Set();
  let cur = { ui: 'en', support: 'en', native: null };

  const readPref = () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (v && typeof v === 'object') { const p = { ui: v.ui || 'auto', support: v.support || 'auto', v: 1, seen: v.seen || 0 }; if (typeof v.native === 'string') p.native = v.native; return p; }
    } catch (_) {}
    return null;
  };
  const writePref = (p) => {
    try {
      const o = { ui: p.ui || 'auto', support: p.support || 'auto', v: 1, seen: p.seen || 0 };
      if (typeof p.native === 'string') o.native = p.native;
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch (_) {}
  };
  const info = (code) => BY.get(code) || null;
  const norm = (tag) => String(tag || '').replace(/_/g, '-').trim();

  function match(tag) {
    tag = norm(tag); if (!tag) return null;
    if (BY.has(tag)) return tag;
    const low = tag.toLowerCase();
    for (const l of REG.locales) {
      if (l.code.toLowerCase() === low) return l.code;
      if ((l.aliases || []).some((a) => a.toLowerCase() === low)) return l.code;
    }
    const parts = tag.split('-');
    if (parts[0].toLowerCase() === 'zh') {
      const rest = parts.slice(1).map((x) => x.toLowerCase());
      if (rest.includes('hant') || rest.some((x) => ['tw', 'hk', 'mo'].includes(x))) return BY.has('zh-Hant') ? 'zh-Hant' : null;
      return BY.has('zh-Hans') ? 'zh-Hans' : null;
    }
    for (let n = parts.length - 1; n >= 1; n--) {
      const sub = parts.slice(0, n).join('-').toLowerCase();
      for (const l of REG.locales) {
        if (l.code.toLowerCase() === sub) return l.code;
        if ((l.aliases || []).some((a) => a.toLowerCase() === sub)) return l.code;
      }
    }
    return null;
  }

  function device() {
    const list = [];
    try { if (Array.isArray(navigator.languages)) list.push(...navigator.languages); } catch (_) {}
    try { if (navigator.language) list.push(navigator.language); } catch (_) {}
    for (const t of list) { const m = match(t); if (m) return m; }
    return REG.default || 'en';
  }

  function normLang(v) {
    const s = norm(v); if (!s) return null;
    const m = match(s); if (m) return m;
    const low = s.toLowerCase();
    for (const l of REG.locales) if ([l.english, l.native].some((x) => String(x || '').toLowerCase() === low)) return l.code;
    return null;
  }
  function nativeOf(p) {
    if (!p) return null;
    if (typeof p.native === 'string') return p.native ? normLang(p.native) : null;
    if (p.support && p.support !== 'auto') { const c = normLang(p.support); if (c) return c; }
    if (p.ui && p.ui !== 'auto') { const c = normLang(p.ui); if (c) return c; }
    return null;
  }

  function resolve(p) {
    p = p || readPref() || { ui: 'auto', support: 'auto' };
    const ui = p.ui && p.ui !== 'auto' && BY.has(p.ui) ? p.ui : device();
    const support = p.support && p.support !== 'auto' && BY.has(p.support) ? p.support : ui;
    return { ui, support, native: nativeOf(p) };
  }

  function chain(code) {
    const out = [];
    const add = (c) => { if (c && BY.has(c) && !out.includes(c)) out.push(c); };
    add(code);
    const l = info(code);
    (l && l.fallback || []).forEach(add);
    add(REG.default || 'en');
    return out;
  }

  async function fetchJson(url) {
    try { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) return null; return await r.json(); } catch (_) { return null; }
  }
  async function loadOne(code, ns) {
    const k = code + '/' + ns;
    if (CAT.has(k)) return CAT.get(k);
    const p = fetchJson(BASE + code + '/' + ns + '.json').then((d) => (d && typeof d === 'object' ? d : {}));
    CAT.set(k, p);
    const d = await p; CAT.set(k, d); return d;
  }
  async function load(ns) {
    NS.add(ns);
    await Promise.all(chain(cur.ui).map((c) => loadOne(c, ns)));
  }
  const loadAll = () => Promise.all([...NS].map((ns) => load(ns)));

  function lookup(key) {
    const ns = key.indexOf(':') > 0 ? key.slice(0, key.indexOf(':')) : null;
    const k = ns ? key.slice(ns.length + 1) : key;
    for (const c of chain(cur.ui)) {
      const spaces = ns ? [ns] : [...NS];
      for (const s of spaces) {
        const d = CAT.get(c + '/' + s);
        if (d && typeof d === 'object' && !(d instanceof Promise) && Object.prototype.hasOwnProperty.call(d, k)) return { v: d[k], c };
      }
    }
    return null;
  }
  const prCache = new Map();
  function pluralCat(n, code) {
    const loc = intl(code);
    try { if (!prCache.has(loc)) prCache.set(loc, new Intl.PluralRules(loc)); return prCache.get(loc).select(Number(n) || 0); } catch (_) { return Number(n) === 1 ? 'one' : 'other'; }
  }
  function fill(s, vars) {
    return String(s).replace(/\{(\w+)\}/g, (m, k) => {
      if (vars && Object.prototype.hasOwnProperty.call(vars, k) && vars[k] != null) return String(vars[k]);
      if (k === 'support_lang') return nameOf(cur.support);
      if (k === 'ui_lang') return nameOf(cur.ui);
      return m;
    });
  }
  function t(key, vars) {
    const hit = lookup(String(key));
    if (!hit) { if (window.console) console.warn('[i18n] missing', key); return String(key).split(':').pop(); }
    let v = hit.v;
    if (v && typeof v === 'object') {
      const n = vars && (vars.n != null ? vars.n : vars.count);
      v = v[pluralCat(n, hit.c)] || v.other || Object.values(v)[0] || '';
    }
    return fill(v, vars);
  }
  const has = (key) => !!lookup(String(key));

  function intl(code) {
    code = code || cur.ui;
    const map = { 'zh-Hans': 'zh-Hans-CN', 'zh-Hant': 'zh-Hant-TW', no: 'nb-NO', fil: 'fil-PH' };
    return map[code] || code;
  }
  const dfCache = new Map();
  const nfCache = new Map();
  function df(o) { const k = cur.ui + JSON.stringify(o || {}); if (!dfCache.has(k)) { try { dfCache.set(k, new Intl.DateTimeFormat(intl(), o)); } catch (_) { dfCache.set(k, new Intl.DateTimeFormat('en', o)); } } return dfCache.get(k); }
  function nf(o) { const k = cur.ui + JSON.stringify(o || {}); if (!nfCache.has(k)) { try { nfCache.set(k, new Intl.NumberFormat(intl(), o)); } catch (_) { nfCache.set(k, new Intl.NumberFormat('en', o)); } } return nfCache.get(k); }
  const toDate = (d) => (d instanceof Date ? d : new Date(typeof d === 'number' && d < 1e11 ? d * 1000 : d == null ? Date.now() : d));
  const fmt = {
    date: (d, o) => df(o || { day: 'numeric', month: 'numeric', year: 'numeric' }).format(toDate(d)),
    time: (d, o) => df(o || { hour: '2-digit', minute: '2-digit' }).format(toDate(d)),
    number: (n, o) => nf(o).format(Number(n) || 0),
    percent: (n, o) => nf(Object.assign({ style: 'percent', maximumFractionDigits: 0 }, o || {})).format(Number(n) || 0),
    list: (arr, o) => { try { return new Intl.ListFormat(intl(), Object.assign({ style: 'long', type: 'conjunction' }, o || {})).format(arr.map(String)); } catch (_) { return arr.join(', '); } },
    relative: (v, unit, o) => { try { return new Intl.RelativeTimeFormat(intl(), Object.assign({ numeric: 'auto' }, o || {})).format(v, unit); } catch (_) { return String(v) + ' ' + unit; } },
  };

  const MARK = /^(\s*)@@([\w.\-]+)(\{[\s\S]*\})?(\s*)$/;
  let live = false;
  function unmark(v) {
    if (!live || typeof v !== 'string' || v.indexOf('@@') < 0) return v;
    const m = MARK.exec(v); if (!m) return v;
    let vars = null; if (m[3]) { try { vars = JSON.parse(m[3]); } catch (_) {} }
    return m[1] + t(m[2], vars) + m[4];
  }
  const PX = new WeakMap();
  function lazy(o) {
    if (!o || typeof o !== 'object') return o;
    const proto = Object.getPrototypeOf(o);
    if (!(Array.isArray(o) || proto === null || Object.getPrototypeOf(proto) === null)) return o;
    if (PX.has(o)) return PX.get(o);
    const p = new Proxy(o, {
      get(target, k, r) {
        const v = Reflect.get(target, k, r);
        if (typeof v === 'string') return unmark(v);
        if (v && typeof v === 'object') return lazy(v);
        return v;
      },
    });
    PX.set(o, p);
    return p;
  }

  function apply(root) {
    root = root || document;
    if (root === document) {
      const l = info(cur.ui);
      document.documentElement.lang = cur.ui;
      document.documentElement.dir = (l && l.dir) || 'ltr';
    }
    root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    root.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    root.querySelectorAll('[data-i18n-attr]').forEach((el) => {
      el.dataset.i18nAttr.split(';').forEach((pair) => {
        const i = pair.indexOf(':'); if (i < 1) return;
        el.setAttribute(pair.slice(0, i).trim(), t(pair.slice(i + 1).trim()));
      });
    });
  }

  function emit() {
    const detail = { ui: cur.ui, support: cur.support, native: cur.native, dir: dir() };
    subs.forEach((f) => { try { f(detail); } catch (e) { console.warn('[i18n]', e); } });
    try { window.dispatchEvent(new CustomEvent('app-lang', { detail })); } catch (_) {}
  }
  async function refresh(p) {
    const next = resolve(p);
    const changed = next.ui !== cur.ui || next.support !== cur.support || next.native !== cur.native;
    cur = next;
    await loadAll();
    apply(document);
    if (changed) emit();
    return cur;
  }
  function set(field, code) {
    const p = readPref() || { ui: 'auto', support: 'auto' };
    p[field] = code === 'auto' || BY.has(code) ? code : 'auto';
    writePref(p);
    return refresh(p);
  }
  function setNative(code) {
    const p = readPref() || { ui: 'auto', support: 'auto' };
    p.native = normLang(code) || '';
    writePref(p);
    return refresh(p);
  }
  function migrateNative() {
    const p = readPref();
    if (!p || typeof p.native === 'string') return;
    p.native = nativeOf(p) || '';
    writePref(p);
  }
  const dir = (code) => { const l = info(code || cur.ui); return (l && l.dir) || 'ltr'; };
  function nameOf(code, inCode) {
    const l = info(code);
    try { const n = new Intl.DisplayNames([intl(inCode || cur.ui)], { type: 'language' }).of(code); if (n && n !== code) return n.charAt(0).toLocaleUpperCase(intl(inCode || cur.ui)) + n.slice(1); } catch (_) {}
    return l ? l.english : code;
  }

  const ready = (async () => {
    const r = await fetchJson(BASE + 'registry.json');
    if (r && Array.isArray(r.locales)) REG = r;
    BY.clear(); REG.locales.forEach((l) => BY.set(l.code, l));
    migrateNative();
    cur = resolve();
    await loadAll();
    live = true;
    apply(document);
    return cur;
  })();

  window.addEventListener('storage', (e) => { if (e.key === KEY) refresh(); });

  window.AppI18n = {
    ready, t, has, fmt, apply, load, match, chain, info, dir, intl, lazy, unmark, nameOf,
    locales: () => REG.locales.slice(),
    ui: () => cur.ui,
    support: () => cur.support,
    native: () => cur.native || null,
    normLang,
    device,
    pref: () => readPref() || { ui: 'auto', support: 'auto', v: 1, seen: 0 },
    isFresh: () => readPref() === null,
    markSeen: () => { const p = readPref() || { ui: 'auto', support: 'auto' }; p.seen = 1; writePref(p); },
    setUi: (code) => set('ui', code),
    setSupport: (code) => set('support', code),
    setNative,
    reset: () => { const p = readPref() || {}; const n = { ui: 'auto', support: 'auto', seen: p.seen || 1 }; if (typeof p.native === 'string') n.native = p.native; writePref(n); return refresh(); },
    onChange: (fn) => { subs.add(fn); return () => subs.delete(fn); },
    plural: pluralCat,
  };
})();
