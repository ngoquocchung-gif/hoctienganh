/* English AI Tutor – Gói PRO (06/12/2026).
 *
 * Khóa hai tính năng cốt lõi, mỗi tính năng có FREE_LIMIT lượt miễn phí trong mỗi chu kỳ CYCLE_DAYS ngày:
 *   • teacher – Trò chuyện với giáo viên (cô Lily, buổi Live kênh "teacher_live": theo chủ đề, ngữ pháp…)
 *   • voice   – Hội thoại Live (kênh "voice_live", trang /webapp/voice)
 * Một "lượt" = một buổi Live bắt đầu thành công (POST /api/vip/teacher/live/setup trả ok + session_id).
 * Buổi kết thúc trong 60 giây mà người học chưa nói câu nào (lỗi mạng, bấm nhầm) → hoàn lại lượt.
 * Chu kỳ bắt đầu từ lượt dùng đầu tiên; hết CYCLE_DAYS ngày → đếm lại từ 0.
 *
 * Chặn tại MỘT điểm: AppHost.apiFetch (src/app.js) gọi AppPro.beforeApi()/afterApi() → các WebApp
 * (vip.html, voice.html, live_teacher.js) không cần sửa: hết lượt thì API trả 402 + thông báo, vỏ app mở trang PRO.
 *
 * Thanh toán: Google Play Billing qua RevenueCat (plugin Capacitor "Purchases", gói npm
 * @revenuecat/purchases-capacitor) khi plugin có trong APK VÀ build có REVENUECAT_ANDROID_KEY
 * (tools/build.py → app.config.json → pro.rcKey). Thiếu một trong hai → trang PRO vẫn hiện đầy đủ, nút đăng ký
 * báo "sắp mở", lượt miễn phí vẫn chạy. Quyền PRO = entitlement `pro.entitlement` (mặc định "pro") đang active.
 *
 * Lưu trên máy (localStorage, KHÔNG đưa vào bản sao lưu – backup_pack.js lọc tiền tố app_pro_):
 *   app_pro_quota_v1  {start, used:{teacher, voice}}
 *   app_pro_state_v1  {active, plan, expires, willRenew, manageUrl, source, checkedAt}
 * Python (billing.py) KHÔNG tham gia: app_runtime vẫn cấp VIP nội bộ như trước; PRO chỉ ở vỏ app.
 */
'use strict';
(function () {
  const Cap = window.Capacitor;
  const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const APP_ID = 'vn.englishcoach.aitutor';
  const DAY = 86400000;
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
  };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const vnd = (n) => Math.round(Number(n) || 0).toLocaleString('vi-VN') + 'đ';
  const ic = (id, cls) => `<svg class="ic${cls ? ' ' + cls : ''}"><use href="#${id}"/></svg>`;
  const toast = (t, ms) => { try { window.AppHost && window.AppHost.toast ? window.AppHost.toast(t, ms) : null; } catch (_) {} };

  // ------------------------------------------------------------------ cấu hình
  const CFG = { freeLimit: 10, cycleDays: 14, entitlement: 'pro', rcKey: '' };
  const FEATURES = {
    teacher: { name: 'Trò chuyện với giáo viên', short: 'Gặp cô Lily', icon: 'i-mic' },
    voice: { name: 'Hội thoại Live', short: 'Hội thoại Live', icon: 'i-wave' },
  };
  const CHANNEL_FEATURE = { teacher_live: 'teacher', voice_live: 'voice' };
  // Lộ trình đóng phí. Giá ở đây chỉ để hiển thị khi chưa nối Google Play; có Play thì dùng giá thật của cửa hàng.
  // rcPackage = mã gói trong Offering "current" của RevenueCat (gói chuẩn của RevenueCat).
  const PLANS = [
    { id: 'm12', months: 12, name: '12 tháng', tag: 'Thành thạo', price: 599000, rcPackage: '$rc_annual', badge: 'Tiết kiệm nhất', trialDays: 7,
      goal: 'Cả năm luyện nói đều đặn, giá mỗi tháng thấp nhất' },
    { id: 'm6', months: 6, name: '6 tháng', tag: 'Bứt phá', price: 349000, rcPackage: '$rc_six_month',
      goal: 'Đủ thời gian tạo thói quen nói tiếng Anh mỗi ngày' },
    { id: 'm3', months: 3, name: '3 tháng', tag: 'Tăng tốc', price: 199000, rcPackage: '$rc_three_month', badge: 'Phổ biến',
      goal: 'Một khóa ngắn để tự tin giao tiếp cơ bản' },
    { id: 'm1', months: 1, name: '1 tháng', tag: 'Khởi động', price: 79000, rcPackage: '$rc_monthly',
      goal: 'Trải nghiệm trọn vẹn, hủy bất cứ lúc nào' },
  ];
  const BENEFITS = [
    ['i-mic', 'Gọi giọng nói với cô Lily không giới hạn', '116 chủ đề, 64 chủ điểm ngữ pháp A1–C2, sửa lỗi ngay khi bạn nói'],
    ['i-wave', 'Hội thoại Live không giới hạn', 'Nói trực tiếp, AI trả lời bằng giọng, có phụ đề và tổng kết buổi học'],
    ['i-brain', 'Giáo viên nhớ điểm yếu của bạn', 'Lỗi hay lặp được ghi lại và đưa vào các buổi sau'],
    ['i-shield', 'Không quảng cáo', 'Không banner, không quảng cáo xen giữa các bài'],
  ];

  // ------------------------------------------------------------------ trạng thái
  let state = Object.assign({ active: false, plan: '', expires: 0, willRenew: false, manageUrl: '', source: '', checkedAt: 0 }, LS.get('app_pro_state_v1', {}));
  let quota = Object.assign({ start: 0, used: { teacher: 0, voice: 0 } }, LS.get('app_pro_quota_v1', {}));
  if (!quota.used || typeof quota.used !== 'object') quota.used = { teacher: 0, voice: 0 };
  const sessions = new Map(); // session_id → feature (để hoàn lượt khi buổi hỏng)
  const listeners = new Set();
  const saveQuota = () => LS.set('app_pro_quota_v1', quota);
  const saveState = () => LS.set('app_pro_state_v1', state);
  const cycleMs = () => Math.max(1, Number(CFG.cycleDays) || 14) * DAY;
  function rollCycle() {
    const now = Date.now();
    if (quota.start && (now - quota.start >= cycleMs() || now < quota.start - DAY)) { quota = { start: 0, used: { teacher: 0, voice: 0 } }; saveQuota(); }
  }
  function isPro() { return !!state.active && (!state.expires || state.expires > Date.now()); }
  function quotaOf(feature) {
    rollCycle();
    const limit = Math.max(0, Number(CFG.freeLimit) || 0);
    const used = Math.min(limit, Number(quota.used[feature]) || 0);
    return { feature, used, limit, left: Math.max(0, limit - used), resetAt: quota.start ? quota.start + cycleMs() : 0 };
  }
  function daysLeft(ts) { return ts ? Math.max(1, Math.ceil((ts - Date.now()) / DAY)) : 0; }
  function resetText(q) { return q.resetAt ? `làm mới sau ${daysLeft(q.resetAt)} ngày` : `làm mới mỗi ${CFG.cycleDays} ngày`; }
  function emit() {
    try { if (window.Ads && window.Ads.setPremium && window.Ads.premium !== isPro()) window.Ads.setPremium(isPro()); } catch (_) {}
    paintBadges();
    listeners.forEach((f) => { try { f(api.status()); } catch (_) {} });
  }
  function consume(feature, sessionId) {
    rollCycle();
    if (!quota.start) quota.start = Date.now();
    quota.used[feature] = (Number(quota.used[feature]) || 0) + 1; saveQuota();
    if (sessionId) sessions.set(String(sessionId), feature);
    const q = quotaOf(feature);
    const name = FEATURES[feature].short;
    if (!q.left) toast(`${name}: đây là lượt miễn phí cuối cùng (${q.used}/${q.limit}). Nâng cấp PRO để dùng không giới hạn.`, 4200);
    else if (q.left <= 3) toast(`${name}: còn ${q.left}/${q.limit} lượt miễn phí · ${resetText(q)}. PRO = không giới hạn.`, 3600);
    else toast(`${name}: dùng lượt miễn phí ${q.used}/${q.limit}`, 2200);
    emit();
  }
  function refund(sessionId) {
    const f = sessions.get(String(sessionId)); if (!f) return;
    sessions.delete(String(sessionId));
    quota.used[f] = Math.max(0, (Number(quota.used[f]) || 0) - 1); saveQuota();
    toast(`Buổi vừa rồi chưa diễn ra nên không tính lượt (${FEATURES[f].short}).`, 3000);
    emit();
  }

  // ------------------------------------------------------------------ Google Play qua RevenueCat
  const Billing = {
    P: null, ready: false, loading: false, error: '', offeringsLoaded: false,
    available() { try { return !!(isNative && Cap.isPluginAvailable && Cap.isPluginAvailable('Purchases')); } catch (_) { return false; } },
    async init() {
      if (this.ready || this.loading || !CFG.rcKey || !this.available()) return this.ready;
      this.loading = true;
      try {
        this.P = (Cap.Plugins && Cap.Plugins.Purchases) || Cap.registerPlugin('Purchases');
        await this.P.configure({ apiKey: CFG.rcKey });
        this.ready = true;
        try { await this.P.addCustomerInfoUpdateListener((ci) => applyCustomerInfo(ci && (ci.customerInfo || ci), 'listener')); } catch (_) {}
        await this.refresh();
        this.loadOfferings();
      } catch (e) { this.error = String((e && e.message) || e); }
      this.loading = false;
      return this.ready;
    },
    async refresh() {
      if (!this.ready) return;
      try { const r = await this.P.getCustomerInfo(); applyCustomerInfo(r && (r.customerInfo || r), 'refresh'); } catch (e) { this.error = String((e && e.message) || e); }
    },
    async loadOfferings() {
      if (!this.ready) return;
      try {
        const o = await this.P.getOfferings();
        const cur = (o && (o.current || (o.all && Object.values(o.all)[0]))) || null;
        const pk = (cur && cur.availablePackages) || [];
        for (const p of PLANS) p.store = pk.find((x) => x && x.identifier === p.rcPackage) || null;
        this.offeringsLoaded = true;
        if (Wall.open) Wall.render();
      } catch (e) { this.error = String((e && e.message) || e); }
    },
    async buy(plan) {
      if (!this.ready) throw new Error('not-ready');
      if (!plan.store) { await this.loadOfferings(); if (!plan.store) throw new Error('Gói này chưa được mở trên Google Play.'); }
      const r = await this.P.purchasePackage({ aPackage: plan.store });
      applyCustomerInfo(r && (r.customerInfo || r), 'purchase');
    },
    async restore() {
      if (!this.ready) throw new Error('not-ready');
      const r = await this.P.restorePurchases();
      applyCustomerInfo(r && (r.customerInfo || r), 'restore');
    },
  };
  function applyCustomerInfo(ci, source) {
    if (!ci) return;
    const act = (ci.entitlements && ci.entitlements.active) || {};
    const e = act[CFG.entitlement] || null;
    const was = isPro();
    state = {
      active: !!(e && e.isActive !== false), plan: (e && e.productIdentifier) || '',
      expires: e && e.expirationDate ? (Date.parse(e.expirationDate) || 0) : 0, willRenew: !!(e && e.willRenew),
      manageUrl: ci.managementURL || '', source: source || 'play', checkedAt: Date.now(),
    };
    saveState();
    if (!was && isPro()) toast('🎉 Đã mở khóa PRO! Cô Lily và Hội thoại Live giờ không giới hạn.', 4200);
    emit();
  }
  const isCancel = (e) => !!(e && (e.userCancelled || String(e.code) === '1' || /cancel/i.test(String(e.message || e))));

  // ------------------------------------------------------------------ chặn tại AppHost.apiFetch
  const SETUP = /^\/api\/vip\/teacher\/live\/setup\/?(\?|$)/;
  const END = /^\/api\/vip\/teacher\/live\/end\/?(\?|$)/;
  const parse = (t) => { try { return JSON.parse(t || '{}') || {}; } catch (_) { return {}; } };
  const bodyText = (req) => (req.bodyText != null ? String(req.bodyText) : req.bodyBytes ? new TextDecoder().decode(req.bodyBytes) : '');
  function json402(feature) {
    const q = quotaOf(feature);
    const msg = `Bạn đã dùng hết ${q.limit}/${q.limit} lượt miễn phí ${FEATURES[feature].name} (${resetText(q)}). Nâng cấp PRO để dùng không giới hạn.`;
    return { status: 402, headers: { 'content-type': 'application/json; charset=utf-8' }, body: new TextEncoder().encode(JSON.stringify({ ok: false, pro_required: true, feature, message: msg })) };
  }
  /** Trả về response chặn (402) hoặc null để cho request đi tiếp. ctx giữ thông tin cho afterApi. */
  function beforeApi(req, ctx) {
    const url = String(req.url || ''), method = String(req.method || 'GET').toUpperCase();
    if (method !== 'POST') return null;
    if (SETUP.test(url)) {
      const feature = CHANNEL_FEATURE[parse(bodyText(req)).channel] || 'teacher';
      if (isPro()) return null;
      if (quotaOf(feature).left > 0) { ctx.proFeature = feature; return null; }
      setTimeout(() => api.openPaywall({ feature, reason: 'limit' }), 50);
      return json402(feature);
    }
    if (END.test(url)) {
      const b = parse(bodyText(req));
      if (b.session_id && sessions.has(String(b.session_id)) && !(Number(b.learner_turns) > 0) && Number(b.duration_sec) < 60) refund(b.session_id);
      else if (b.session_id) sessions.delete(String(b.session_id));
    }
    return null;
  }
  function afterApi(req, res, ctx) {
    if (!ctx || !ctx.proFeature || !res || res.status !== 200) return;
    let d = {};
    try { d = JSON.parse(new TextDecoder().decode(res.body instanceof Uint8Array ? res.body : new Uint8Array(res.body || []))); } catch (_) {}
    if (d && d.ok !== false && d.session_id) consume(ctx.proFeature, d.session_id);
  }

  // ------------------------------------------------------------------ huy hiệu trên màn hình
  function badgeText(feature) {
    if (isPro()) return { cls: 'on', html: `${ic('i-crown', 'xs')}PRO` };
    const q = quotaOf(feature);
    return q.left ? { cls: '', html: `${ic('i-crown', 'xs')}Còn ${q.left} lượt miễn phí` } : { cls: 'out', html: `${ic('i-lock', 'xs')}Hết lượt · Mở PRO` };
  }
  function paintBadges() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-pro-badge]').forEach((el) => {
      const b = badgeText(el.dataset.proBadge); el.className = 'pro-badge ' + b.cls; el.innerHTML = b.html; el.hidden = false;
    });
    document.querySelectorAll('[data-pro-strip]').forEach((el) => {
      if (isPro()) { el.hidden = true; return; }
      const t = quotaOf('teacher'), v = quotaOf('voice');
      el.hidden = false; el.classList.toggle('out', !t.left && !v.left);
      el.innerHTML = `<span class="ps-ico">${ic('i-crown')}</span><span class="ps-tx"><b>Nâng cấp PRO</b><small>${t.left || v.left ? 'Cô Lily &amp; Hội thoại Live không giới hạn, không quảng cáo' : 'Bạn đã dùng hết lượt miễn phí · mở khóa không giới hạn'}</small></span><span class="ps-go">Xem gói</span>`;
    });
  }

  // ------------------------------------------------------------------ trang PRO (toàn màn hình)
  const Wall = {
    open: false, el: null, sel: 'm12', ctx: {}, busy: false,
    priceOf(p) {
      const prod = p.store && p.store.product;
      if (prod && Number(prod.price) > 0) return { total: Number(prod.price), text: prod.priceString || vnd(prod.price), currency: prod.currencyCode || 'VND', store: true };
      return { total: p.price, text: vnd(p.price), currency: 'VND', store: false };
    },
    trialOf(p) {
      const prod = p.store && p.store.product;
      if (!prod) return p.trialDays || 0; // chưa nối Google Play: hiển thị theo cấu hình
      // Google Play: ưu đãi dùng thử nằm ở defaultOption.freePhase; dự phòng introPrice giá 0.
      const days = (unit, n) => { n = Number(n) || 0; unit = String(unit || '').toUpperCase(); return unit.startsWith('DAY') ? n : unit.startsWith('WEEK') ? n * 7 : unit.startsWith('MONTH') ? n * 30 : unit.startsWith('YEAR') ? n * 365 : 0; };
      const fp = prod.defaultOption && prod.defaultOption.freePhase;
      if (fp && fp.billingPeriod) return days(fp.billingPeriod.unit, fp.billingPeriod.value);
      const ip = prod.introPrice;
      if (ip && Number(ip.price) === 0) return days(ip.periodUnit, ip.periodNumberOfUnits) || p.trialDays || 0;
      return 0; // cửa hàng không có ưu đãi dùng thử → không quảng cáo dùng thử
    },
    perMonth(p) {
      const pr = this.priceOf(p); const per = pr.total / p.months;
      if (pr.currency !== 'VND') return `${(Math.round(per * 100) / 100).toLocaleString('vi-VN')} ${pr.currency}/tháng`;
      return '≈ ' + vnd(Math.round(per / 100) * 100) + '/tháng';
    },
    saving(p) {
      const base = PLANS.find((x) => x.months === 1); if (!base || p.months === 1) return 0;
      const b = this.priceOf(base).total, t = this.priceOf(p).total; if (!b || !t) return 0;
      return Math.round((1 - t / (b * p.months)) * 100);
    },
    ensure() {
      if (this.el) return this.el;
      const el = document.createElement('div'); el.id = 'proWall'; el.className = 'pw'; el.hidden = true;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'pwTitle');
      document.body.appendChild(el); this.el = el;
      el.addEventListener('click', (e) => this.onClick(e));
      return el;
    },
    show(ctx) {
      this.ctx = ctx || {}; this.ensure(); this.open = true; this.el.hidden = false;
      try { if (window.Ads) window.Ads.block('paywall', true); } catch (_) {}
      this.render(); this.el.querySelector('.pw-scroll').scrollTop = 0;
      Billing.init().then(() => { if (Billing.ready && !Billing.offeringsLoaded) Billing.loadOfferings(); });
    },
    close() {
      if (!this.el) return; this.open = false; this.el.hidden = true; this.el.innerHTML = '';
      try { if (window.Ads) window.Ads.block('paywall', false); } catch (_) {}
    },
    meter(feature) {
      const q = quotaOf(feature), pct = q.limit ? Math.round(q.used / q.limit * 100) : 100;
      return `<div class="pw-meter${q.left ? '' : ' out'}"><div class="pm-top"><span>${ic(FEATURES[feature].icon, 'sm')}${esc(FEATURES[feature].name)}</span><b>${q.left ? 'đã dùng ' + q.used + '/' + q.limit : 'hết ' + q.limit + '/' + q.limit}</b></div><i class="pm-bar"><i style="width:${pct}%"></i></i></div>`;
    },
    render() {
      if (!this.el) return;
      const sc = this.el.querySelector('.pw-scroll'); const keepTop = sc ? sc.scrollTop : 0;
      this.paint();
      const sc2 = this.el.querySelector('.pw-scroll'); if (sc2) sc2.scrollTop = keepTop;
    },
    paint() {
      const pro = isPro();
      const f = this.ctx.feature && FEATURES[this.ctx.feature] ? this.ctx.feature : '';
      const head = this.ctx.reason === 'limit' && f
        ? `<div class="pw-alert">${ic('i-lock', 'sm')}Bạn đã dùng hết lượt miễn phí ${esc(FEATURES[f].name)} · ${esc(resetText(quotaOf(f)))}</div>` : '';
      const top = `<button class="pw-x" type="button" data-pw="close" aria-label="Đóng">${ic('i-close')}</button>
        <section class="pw-hero">
          <span class="pw-kicker">${ic('i-crown', 'sm')}ENGLISH AI TUTOR PRO</span>
          <h1 id="pwTitle">${pro ? 'Bạn đang dùng PRO' : 'Nói tiếng Anh mỗi ngày với cô Lily – không giới hạn'}</h1>
          <p>${pro ? 'Cảm ơn bạn đã đồng hành! Mọi buổi nói chuyện với giáo viên và Hội thoại Live đều không giới hạn.' : 'Mở khóa trọn vẹn hai tính năng được yêu thích nhất: gọi giọng nói với giáo viên AI và Hội thoại Live.'}</p>
          ${head}
          ${pro ? '' : `<div class="pw-meters">${this.meter('teacher')}${this.meter('voice')}<small>Bản miễn phí: ${CFG.freeLimit} lượt mỗi tính năng, ${esc(resetText(quotaOf('teacher')))}</small></div>`}
        </section>
        <ul class="pw-benefits">${BENEFITS.map(([i, t, s]) => `<li><span class="pb-ico">${ic(i)}</span><span><b>${esc(t)}</b><small>${esc(s)}</small></span></li>`).join('')}</ul>`;
      if (pro) {
        const exp = state.expires ? new Date(state.expires).toLocaleDateString('vi-VN') : '';
        this.el.innerHTML = `<div class="pw-scroll">${top}
          <section class="pw-card pw-status"><b>${ic('i-check', 'sm')}PRO đang hoạt động</b>
            <small>${state.plan ? 'Gói: ' + esc(state.plan) + ' · ' : ''}${exp ? (state.willRenew ? 'Tự gia hạn ngày ' : 'Hết hạn ngày ') + esc(exp) : 'Không giới hạn thời gian'}</small></section>
          <div class="pw-links"><button type="button" data-pw="manage">Quản lý gói trên Google Play</button><button type="button" data-pw="restore">Khôi phục giao dịch</button></div>
          </div><footer class="pw-foot"><button class="pw-cta" type="button" data-pw="close">Tiếp tục học</button></footer>`;
        return;
      }
      const plans = PLANS.map((p) => {
        const pr = this.priceOf(p), sv = this.saving(p), tr = this.trialOf(p), on = p.id === this.sel;
        return `<button type="button" class="pw-plan${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-plan="${p.id}">
          ${p.badge ? `<span class="pp-badge">${esc(p.badge)}${sv ? ' · −' + sv + '%' : ''}</span>` : sv ? `<span class="pp-badge soft">−${sv}%</span>` : ''}
          <span class="pp-radio" aria-hidden="true"></span>
          <span class="pp-main"><b>${esc(p.name)} <em>· ${esc(p.tag)}</em></b><small>${esc(p.goal)}</small>${tr ? `<small class="pp-trial">🎁 ${tr} ngày dùng thử miễn phí</small>` : ''}</span>
          <span class="pp-price"><b>${esc(pr.text)}</b><small>${p.months === 1 ? 'mỗi tháng' : esc(this.perMonth(p))}</small></span></button>`;
      }).join('');
      const cur = PLANS.find((p) => p.id === this.sel) || PLANS[0];
      const cpr = this.priceOf(cur), ctr = this.trialOf(cur);
      const every = cur.months === 1 ? 'mỗi tháng' : cur.months === 12 ? 'mỗi năm' : `mỗi ${cur.months} tháng`;
      const cta = ctr ? `Dùng thử ${ctr} ngày miễn phí` : `Đăng ký ${cur.name} · ${cpr.text}`;
      const legal = ctr
        ? `Miễn phí ${ctr} ngày, sau đó ${cpr.text} ${every}, tự động gia hạn cho tới khi bạn hủy. Hủy trong Google Play trước khi hết thời gian dùng thử để không bị trừ tiền.`
        : `${cpr.text} ${every}, tự động gia hạn cho tới khi bạn hủy. Hủy bất cứ lúc nào trong Google Play → Thanh toán và gói thuê bao.`;
      const rows = [['Trò chuyện với giáo viên (cô Lily)', `${CFG.freeLimit} lượt / ${CFG.cycleDays} ngày`, 'Không giới hạn'], ['Hội thoại Live', `${CFG.freeLimit} lượt / ${CFG.cycleDays} ngày`, 'Không giới hạn'],
        ['Bài học, 6000 từ, luyện kỹ năng, Bài học AI', '✓', '✓'], ['Quảng cáo', 'Có', 'Không']];
      this.el.innerHTML = `<div class="pw-scroll">${top}
        <h2 class="pw-h">Chọn lộ trình của bạn</h2>
        <div class="pw-plans" role="radiogroup" aria-label="Chọn gói PRO">${plans}</div>
        <table class="pw-table"><thead><tr><th></th><th>Miễn phí</th><th>PRO</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td><b>${esc(r[2])}</b></td></tr>`).join('')}</tbody></table>
        <details class="pw-faq"><summary>PRO có thay cho API key không?</summary><p>Không. Trí tuệ nhân tạo vẫn chạy bằng API key Google miễn phí của bạn (Cá nhân → Dịch vụ AI). PRO mở khóa giới hạn lượt của app cho cô Lily và Hội thoại Live, và tắt quảng cáo.</p></details>
        <details class="pw-faq"><summary>Hủy gói thế nào?</summary><p>Mở Google Play → ảnh đại diện → Thanh toán và gói thuê bao → Gói thuê bao → English AI Tutor → Hủy. Bạn vẫn dùng PRO tới hết kỳ đã trả.</p></details>
        <details class="pw-faq"><summary>Đổi điện thoại có mất PRO không?</summary><p>Không. Đăng nhập cùng tài khoản Google Play trên máy mới rồi bấm “Khôi phục giao dịch”.</p></details>
        <div class="pw-links"><button type="button" data-pw="restore">Khôi phục giao dịch</button><button type="button" data-pw="privacy">Quyền riêng tư</button></div>
        </div>
        <footer class="pw-foot">
          <button class="pw-cta" type="button" data-pw="buy"${this.busy ? ' disabled' : ''}>${this.busy ? 'Đang mở Google Play…' : esc(cta)}</button>
          <small class="pw-legal">${esc(legal)}</small>
          <small class="pw-trust">${ic('i-lock', 'xs')} Thanh toán an toàn qua Google Play · Hủy bất cứ lúc nào</small>
        </footer>`;
    },
    async onClick(e) {
      const plan = e.target.closest('[data-plan]');
      if (plan) { this.sel = plan.dataset.plan; this.render(); return; }
      const b = e.target.closest('[data-pw]'); if (!b) return;
      const a = b.dataset.pw;
      if (a === 'close') this.close();
      else if (a === 'privacy') { this.close(); try { window.AppHost.openWebApp('privacy.html', '🔒 Chính sách quyền riêng tư'); } catch (_) {} }
      else if (a === 'manage') api.manage();
      else if (a === 'restore') {
        await Billing.init();
        if (!Billing.ready) { notReady(); return; }
        try { await Billing.restore(); toast(isPro() ? 'Đã khôi phục PRO.' : 'Không tìm thấy gói PRO nào trên tài khoản Google Play này.', 3200); this.render(); }
        catch (err) { toast('Chưa khôi phục được: ' + String((err && err.message) || err).slice(0, 120), 3600); }
      } else if (a === 'buy') {
        if (this.busy) return;
        const p = PLANS.find((x) => x.id === this.sel); if (!p) return;
        await Billing.init();
        if (!Billing.ready) { notReady(); return; }
        this.busy = true; this.render();
        try { await Billing.buy(p); if (isPro()) { this.busy = false; this.render(); return; } }
        catch (err) { if (!isCancel(err)) toast('Chưa hoàn tất thanh toán: ' + String((err && err.message) || err).slice(0, 140), 4200); }
        this.busy = false; this.render();
      }
    },
  };
  function notReady() {
    toast(isNative ? 'Thanh toán qua Google Play sẽ được mở trong bản cập nhật tới. Bạn vẫn dùng được lượt miễn phí.' : 'Thanh toán chỉ có trong app Android cài từ Google Play.', 4200);
  }

  // ------------------------------------------------------------------ API công khai
  const api = {
    FEATURES, PLANS,
    get config() { return Object.assign({}, CFG, { rcKey: CFG.rcKey ? '(set)' : '' }); },
    isPro, quota: quotaOf, beforeApi, afterApi, paintBadges,
    status() { return { pro: isPro(), plan: state.plan, expires: state.expires, willRenew: state.willRenew, billing: Billing.ready, teacher: quotaOf('teacher'), voice: quotaOf('voice') }; },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    openPaywall(ctx) { Wall.show(ctx || {}); },
    closePaywall() { Wall.close(); },
    get paywallOpen() { return Wall.open; },
    manage() {
      const url = state.manageUrl || `https://play.google.com/store/account/subscriptions?package=${APP_ID}`;
      try { window.AppHost.openExternal(url); } catch (_) { try { window.open(url, '_blank'); } catch (__) {} }
    },
    async refresh() { await Billing.init(); await Billing.refresh(); emit(); return api.status(); },
    // Chỉ để thử trên trình duyệt/E2E (không chạy trong app Android).
    devGrant(days) {
      if (isNative) return false;
      state = { active: days !== 0, plan: 'dev', expires: days ? Date.now() + days * DAY : 0, willRenew: false, manageUrl: '', source: 'dev', checkedAt: Date.now() };
      if (days === 0) state.active = false;
      saveState(); emit(); return true;
    },
    devResetQuota() { if (isNative) return false; quota = { start: 0, used: { teacher: 0, voice: 0 } }; saveQuota(); emit(); return true; },
  };
  window.AppPro = api;

  async function init() {
    try {
      const r = await fetch('app.config.json?v=__BUILD__');
      const c = r.ok ? await r.json() : {};
      const p = (c && c.pro) || {};
      if (p.rcKey) CFG.rcKey = String(p.rcKey);
      if (p.entitlement) CFG.entitlement = String(p.entitlement);
      if (Number(p.freeLimit) >= 0 && p.freeLimit !== '' && p.freeLimit != null) CFG.freeLimit = Number(p.freeLimit);
      if (Number(p.cycleDays) > 0) CFG.cycleDays = Number(p.cycleDays);
    } catch (_) {}
    // Gói hết hạn trong bộ nhớ đệm → tắt; Google Play sẽ xác nhận lại khi có mạng.
    if (state.active && state.expires && state.expires < Date.now()) { state.active = false; saveState(); }
    emit();
    Billing.init().catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Billing.ready) Billing.refresh(); });
})();
