'use strict';
(function () {
  const KEY = 'app_review_v1';
  const DAY = 86400000;
  const RULE = { studyDays: 3, gapDays: 60, freshMs: 10 * 60000, afterAdMs: 60000, troubleMs: 10 * 60000, callTurns: 4, callSec: 90, delayMs: 1500 };
  const STORE_URL = 'https://play.google.com/store/apps/details?id=vn.englishcoach.aitutor';
  const DONE = /_(complete|submit)$/;
  const GOOD = new Set(['correct', 'completed']);
  const STUDY = /^\/api\/(practice\/(speaking\/evaluate|listening\/answer|writing\/submit|quiz\/finish)|v6\/review)$/;

  let ready = () => true, plugin = null, good = null, troubleAt = 0, busy = false, timer = 0;

  const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  function read() {
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (_) {}
    s = s && typeof s === 'object' ? s : {};
    return { days: Array.isArray(s.days) ? s.days : [], last: Number(s.last) || 0, plan: String(s.plan || '') };
  }
  function write(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) {} }
  function studied() {
    const s = read(), d = today();
    if (s.days.includes(d) || s.days.length >= RULE.studyDays) return;
    s.days.push(d); write(s);
  }
  function due() {
    const s = read(), gone = Date.now() - s.last;
    return s.days.length >= RULE.studyDays && (!s.last || gone >= RULE.gapDays * DAY || gone < 0);
  }
  function moment(kind) { studied(); good = { kind, at: Date.now() }; }
  function allowed() {
    const now = Date.now(), Ads = window.Ads;
    if (busy || !plugin || !good || now - good.at > RULE.freshMs || !due()) return false;
    if (troubleAt && now - troubleAt < RULE.troubleMs) return false;
    if (Ads && (Ads.fsBusy() || now - Ads.lastFsAt() < RULE.afterAdMs)) return false;
    return document.visibilityState === 'visible' && ready();
  }

  const api = {
    RULE,
    attach(opts) {
      ready = opts.ready;
      const Cap = window.Capacitor;
      try { if (Cap && Cap.isNativePlatform && Cap.isNativePlatform()) plugin = (Cap.Plugins && Cap.Plugins.StoreReview) || Cap.registerPlugin('StoreReview'); } catch (e) { console.warn('[review]', e); }
    },
    observe(req, out) {
      const path = String((req && req.url) || '').split('?')[0], status = out ? out.status : 0;
      if (!out || status >= 500 || status === 429) { troubleAt = Date.now(); good = null; return; }
      if (status !== 200 || String(req.method || 'GET').toUpperCase() !== 'POST') return;
      if (STUDY.test(path)) { studied(); return; }
      const call = path === '/api/vip/teacher/live/end';
      if (!call && path !== '/api/learning/activity') return;
      let d = null; try { d = JSON.parse(req.bodyText); } catch (_) {}
      if (!d) return;
      if (call) {
        if (d.reason !== 'error' && Number(d.learner_turns) >= RULE.callTurns && Number(d.duration_sec) >= RULE.callSec) moment('call');
      } else if (DONE.test(String(d.activity_type || ''))) { if (GOOD.has(d.outcome || 'completed')) moment('lesson'); else studied(); }
    },
    planDone() {
      const s = read(), d = today();
      if (s.plan === d) return;
      s.plan = d; write(s);
      moment('plan'); api.soon();
    },
    soon() { clearTimeout(timer); timer = setTimeout(() => { api.ask(); }, RULE.delayMs); },
    async ask() {
      if (!allowed()) return false;
      busy = true;
      const kind = good.kind, Ads = window.Ads; good = null;
      try {
        if (Ads) Ads.noteExternal();
        const r = await plugin.ask();
        if (!r || r.launched !== true) return false;
        const s = read(); s.last = Date.now(); write(s);
        if (Ads) { Ads.noteExternal(); Ads.noteFsEnd(); }
        if (window.AppAnalytics) window.AppAnalytics.log('review_prompt', { moment: kind });
        return true;
      } catch (e) { console.warn('[review]', e); return false; } finally { busy = false; }
    },
    storeUrl: () => STORE_URL,
  };
  window.AppRating = api;
})();
