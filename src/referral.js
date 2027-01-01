'use strict';
(function () {
  const KEY = 'app_pro_ref_v1';
  const STORE_URL = 'https://play.google.com/store/apps/details?id=vn.englishcoach.aitutor';
  const REFRESH_MS = 10 * 60000;
  const WORDS = 10;
  const DAY = 86400000;
  const RESULT = /^\/api\/practice\/(speaking\/evaluate|writing\/submit|quiz\/finish)$/;
  const Cap = window.Capacitor;
  const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const Lx = (k, v) => window.AppI18n.t(k, v);
  let st = { code: '', claim: '', read: false, learned: false, sent: false, buy: false, buyAt: 0, paid: false, words: 0, waiting: 0, joined: 0, bought: 0, bank: 0 };
  try { st = Object.assign(st, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (_) {}
  let lastAt = 0, working = null, toast = () => {};

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (_) {} };
  const enabled = () => isNative && !!(window.AppCommunity && window.AppCommunity.enabled() && window.AppPro);

  async function send(action, extra) {
    const dev = await window.AppPro.device();
    if (!dev) return { ok: false, error: 'device' };
    return window.AppCommunity.referral(Object.assign({ action, device: dev }, extra));
  }

  async function readInvite() {
    if (st.read) return;
    const P = (Cap.Plugins && Cap.Plugins.InstallReferrer) || Cap.registerPlugin('InstallReferrer');
    const r = await P.get();
    if (!r || r.available !== true) return;
    st.read = true;
    const code = new URLSearchParams(String(r.referrer || '')).get('invite') || '';
    if (/^[A-Z2-9]{8}$/.test(code)) st.claim = code;
    save();
  }

  const settled = (r) => r.ok || (r.http >= 400 && r.http < 500 && r.http !== 429);

  async function push() {
    if (st.claim) {
      const r = await send('claim', { code: st.claim });
      if (!settled(r)) return;
      st.invited = r.ok; st.claim = ''; save();
    }
    if (st.invited && st.learned && !st.sent) {
      const r = await send('learned');
      if (!settled(r)) return;
      st.sent = true; save();
      if (r.ok && await refresh(true) && !st.paid) toast(Lx('inv.welcome'), 5000);
    }
    if (st.invited && !st.buy && window.AppPro.isPaid() && Date.now() - st.buyAt > DAY) {
      const customer = await window.AppPro.customerId();
      if (!customer) return;
      const r = await send('bought', { customer });
      if (!settled(r)) return;
      st.buy = !r.ok || r.state !== 'none'; st.buyAt = Date.now(); save();
    }
  }

  async function refresh(force) {
    const paid = window.AppPro.isPaid();
    if (!force && (!st.code || (paid === st.paid && Date.now() - lastAt < REFRESH_MS))) return true;
    const r = await send('status', { paid });
    if (!r.ok) return false;
    lastAt = Date.now();
    const more = Number(r.joined) > st.joined, buys = Number(r.bought) > st.bought, saved = Number(r.bank) > st.bank;
    Object.assign(st, { code: r.code, paid, waiting: r.waiting, joined: r.joined, bought: r.bought, bank: r.bank }); save();
    const gained = window.AppPro.setGift(Number(r.until) - Number(r.now)) || saved;
    if (buys && gained) toast(Lx('inv.got_buy'), 5000);
    else if (more && gained) toast(Lx('inv.got'), 5000);
    return true;
  }

  function run(force) {
    if (working) return force ? working.then(() => run(true)) : working;
    working = (async () => {
      try {
        if (window.AppCommunity) await window.AppCommunity.ready;
        if (!enabled()) return false;
        await readInvite().catch((e) => console.warn('[invite]', e));
        await push();
        return await refresh(force);
      } catch (e) { console.warn('[invite]', e); return false; } finally { working = null; }
    })();
    return working;
  }

  const api = {
    enabled,
    attach(opts) { toast = opts.toast; window.AppPro.onChange(() => { if (window.AppPro.isPaid() !== st.paid) run(false); }); run(false); },
    resume() { run(false); },
    open() { return run(true); },
    state: () => ({ code: st.code, waiting: st.waiting, joined: st.joined, savedDays: Math.ceil(st.bank / DAY) }),
    link: () => STORE_URL + '&referrer=' + encodeURIComponent('invite=' + st.code),
    observe(req, out) {
      if (!isNative || st.learned || !out || out.status !== 200 || String(req.method || 'GET').toUpperCase() !== 'POST') return;
      const path = String(req.url || '').split('?')[0];
      let d = {}; try { d = JSON.parse(req.bodyText) || {}; } catch (_) {}
      let done = RESULT.test(path);
      if (path === '/api/v6/review') { st.words++; done = st.words >= WORDS; }
      else if (path === '/api/vip/teacher/live/end') done = Number(d.learner_turns) >= 4;
      else if (path === '/api/learning/activity') done = /_(complete|submit)$/.test(String(d.activity_type || ''));
      else if (!done) return;
      st.learned = done; save();
      if (done) run(false);
    },
  };
  window.AppReferral = api;
})();
