'use strict';
(function () {
  const KEY = 'app_analytics_on';
  const MAX_QUEUE = 40;
  const NAME = /^[a-z][a-z0-9_]{0,39}$/;
  const VALUE = /^[A-Za-z0-9][A-Za-z0-9_.\-]{0,59}$/;
  const OPT_IN_ZONES = /^(Europe\/|Arctic\/|Atlantic\/(Azores|Canary|Faeroe|Faroe|Madeira|Reykjavik)$|Asia\/(Nicosia|Famagusta)$|Africa\/Ceuta$)/;
  const ACTIVITY_FIELDS = { source_module: 'module', activity_type: 'activity', skill: 'skill', outcome: 'outcome' };

  let P = null, available = false, settled = false, queue = [], lastScreen = '';
  const props = {};

  function optInRegion() {
    try { return OPT_IN_ZONES.test(Intl.DateTimeFormat().resolvedOptions().timeZone || ''); } catch (_) { return true; }
  }
  function enabled() {
    let v = null; try { v = localStorage.getItem(KEY); } catch (_) {}
    return v === null ? !optInRegion() : v === 'true';
  }
  function clean(params) {
    const out = {};
    for (const [k, v] of Object.entries(params || {})) {
      if (!NAME.test(k)) continue;
      if (typeof v === 'number' ? Number.isFinite(v) : (typeof v === 'string' && VALUE.test(v))) out[k] = v;
    }
    return out;
  }
  function call(method, arg) {
    try { return Promise.resolve(P[method](arg)).catch((e) => console.warn('[analytics]', e)); } catch (e) { console.warn('[analytics]', e); return Promise.resolve(); }
  }
  function send(name, params) {
    if (settled) { if (available && enabled()) call('logEvent', { name, params }); return; }
    if (queue.length < MAX_QUEUE) queue.push([name, params]);
  }
  function setProp(name, value) {
    if (!value || props[name] === value) return;
    props[name] = value;
    call('setUserProperty', { name, value });
  }
  function syncProps() {
    if (!available || !enabled()) return;
    const Pro = window.AppPro, I = window.AppI18n;
    if (Pro && Pro.ready) setProp('plan', Pro.isPro() ? 'pro' : 'free');
    if (I) setProp('app_language', I.lang());
  }

  const api = {
    optInRegion,
    async start() {
      const Cap = window.Capacitor;
      try {
        if (Cap && Cap.isNativePlatform && Cap.isNativePlatform()) {
          const plugin = (Cap.Plugins && Cap.Plugins.UsageAnalytics) || Cap.registerPlugin('UsageAnalytics');
          const st = await plugin.getState();
          available = !!(st && st.available === true);
          if (available) P = plugin;
        }
      } catch (e) { console.warn('[analytics]', e); }
      if (available) {
        await call('setEnabled', { enabled: enabled() });
        if (window.AppPro) window.AppPro.onChange(syncProps);
        if (window.AppI18n) window.AppI18n.onChange(syncProps);
        syncProps();
      }
      settled = true;
      const pending = queue; queue = [];
      pending.forEach(([name, params]) => send(name, params));
    },
    available: () => available,
    enabled,
    async set(on) {
      try { localStorage.setItem(KEY, on ? 'true' : 'false'); } catch (_) {}
      if (!available) return;
      await call('setEnabled', { enabled: !!on, reset: !on });
      for (const k of Object.keys(props)) delete props[k];
      lastScreen = '';
      syncProps();
    },
    log(name, params) { if (NAME.test(name)) send(name, clean(params)); },
    screen(name) {
      if (name === lastScreen || !NAME.test(name)) return;
      lastScreen = name;
      send('screen_view', { screen_name: name });
    },
    page(path) {
      const p = String(path || '');
      const m = /\/webapp\/vocab6000\//.test(p) ? 'vocab6000' : (/([^/]+)\.html$/.exec(p) || [])[1];
      if (m) api.screen('web_' + m.toLowerCase().replace(/[^a-z0-9]+/g, '_'));
    },
    activity(bodyText) {
      let d; try { d = JSON.parse(bodyText); } catch (_) { return; }
      const params = {};
      for (const [from, to] of Object.entries(ACTIVITY_FIELDS)) if (d && d[from]) params[to] = d[from];
      api.log('activity_complete', params);
    },
  };
  window.AppAnalytics = api;
})();
