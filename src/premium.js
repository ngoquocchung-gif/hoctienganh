/* English AI Tutor – Gói PRO (06/12/2026; đợt 22 – 07/12/2026: hạn mức THEO THÁNG, thêm Phiên dịch Live, khóa Luyện thi).
 *
 * Hạn mức miễn phí tính theo THÁNG: mỗi chu kỳ CYCLE_DAYS (30) ngày kể từ lượt dùng đầu tiên, đếm lại từ 0 khi hết chu kỳ:
 *   • teacher – Trò chuyện với giáo viên (cô Lily / thầy Leo, buổi Live kênh "teacher_live": theo chủ đề, ngữ pháp, buổi 1–1…) – 10 lượt/tháng
 *   • voice   – Hội thoại Live (kênh "voice_live", trang /webapp/voice) – 10 lượt/tháng
 *   • interp  – Phiên dịch Live (trang /webapp/translator, POST /api/vip/translator/start) – 2 lượt/tháng
 * Một "lượt" = một buổi Live bắt đầu thành công (POST /api/vip/teacher/live/setup hoặc /api/vip/translator/start trả ok + session_id).
 * Buổi kết thúc trong 60 giây mà người học chưa nói câu nào (lỗi mạng, bấm nhầm) → hoàn lại lượt.
 * Luyện thi IELTS & SAT: KHÓA HẲN cho PRO, không có lượt dùng thử (shell chặn mở exam.html + trang exam.js tự khóa, xem isLocked('exam')).
 *
 * Chặn tại MỘT điểm: AppHost.apiFetch (src/app.js) gọi AppPro.beforeApi()/afterApi() → các WebApp
 * (vip.html, voice.html, translator.html, live_teacher.js) chỉ việc gọi API: hết lượt thì API trả 402 + thông báo, vỏ app mở trang PRO.
 *
 * Thanh toán: Google Play Billing qua RevenueCat (plugin Capacitor "Purchases", gói npm
 * @revenuecat/purchases-capacitor) khi plugin có trong APK VÀ build có REVENUECAT_ANDROID_KEY
 * (tools/build.py → app.config.json → pro.rcKey). Thiếu một trong hai → trang PRO vẫn hiện đầy đủ, nút đăng ký
 * báo "sắp mở", lượt miễn phí vẫn chạy. Quyền PRO = entitlement `pro.entitlement` (mặc định "pro") đang active.
 *
 * Lưu trên máy (localStorage, KHÔNG đưa vào bản sao lưu – backup_pack.js lọc tiền tố app_pro_):
 *   app_pro_quota_v1    {start, used:{teacher, voice, interp}, refunds, lastSeen, syncedAt}
 *   app_pro_state_v1    {active, plan, expires, willRenew, manageUrl, source, checkedAt}
 *   app_pro_pending_v1  lượt dùng/hoàn chưa gửi được lên máy chủ (gửi bù khi có mạng)
 *   app_pro_devid_v1    mã ngẫu nhiên khi không có plugin DeviceIdentity (trình duyệt)
 * Chống lách lượt miễn phí (gỡ/cài lại, xóa dữ liệu, chỉnh giờ, sửa bộ nhớ, buổi kéo dài, hoàn lượt liên tục):
 * xem khối "CHỐNG LÁCH" bên dưới, máy chủ tools/pro-quota-worker và docs/GOI_PRO_DE_XUAT.md mục 6.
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
  // freeTeacherMin = số phút tối đa của MỘT buổi miễn phí với giáo viên (cô Lily / thầy Leo: trò chuyện theo chủ đề, học ngữ pháp, buổi 1–1) – mặc định 4 phút (07/12/2026).
  // freeSessionMin = số phút tối đa của một buổi Hội thoại Live miễn phí – mặc định 4 phút như giáo viên (đợt 22). 0 = không giới hạn. PRO: không giới hạn thời gian, hai bên tự quyết định lúc kết thúc.
  // freeLimit = số lượt miễn phí mỗi THÁNG của giáo viên và của Hội thoại Live (10); freeInterp = của Phiên dịch Live (2); cycleDays = 30 ngày.
  // freeInterpMin = số phút tối đa mỗi buổi Phiên dịch miễn phí (mặc định 0 = không giới hạn thời gian, chỉ giới hạn số lượt).
  // lockExam = Luyện thi IELTS & SAT chỉ dành cho PRO (không dùng thử) – đặt false (PRO_LOCK_EXAM=0 khi build) để mở lại cho mọi người, ví dụ khi chưa nối Google Play.
  const CFG = { freeLimit: 10, freeInterp: 2, cycleDays: 30, entitlement: 'pro', rcKey: '', freeSessionMin: 4, freeTeacherMin: 4, freeInterpMin: 0, lockExam: true, quotaUrl: '', quotaKey: '' };
  const freeMin = (feature) => Math.max(0, Number(feature === 'teacher' ? CFG.freeTeacherMin : feature === 'interp' ? CFG.freeInterpMin : CFG.freeSessionMin) || 0);
  const limitOf = (feature) => Math.max(0, Number(feature === 'interp' ? CFG.freeInterp : CFG.freeLimit) || 0);
  const emptyUsed = () => ({ teacher: 0, voice: 0, interp: 0 });
  const FEATURES = {
    teacher: { name: 'Trò chuyện với giáo viên', short: 'Giáo viên', icon: 'i-mic' },
    voice: { name: 'Hội thoại Live', short: 'Hội thoại Live', icon: 'i-wave' },
    interp: { name: 'Phiên dịch Live', short: 'Phiên dịch Live', icon: 'i-globe' },
  };
  // Tính năng KHÓA HẲN cho PRO (không có lượt dùng thử).
  const LOCKED = { exam: { name: 'Luyện thi IELTS & SAT', short: 'Luyện thi', icon: 'i-cap' } };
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
  // Tên gói thân thiện từ mã sản phẩm Play ("yearly:base", "three_month"…) + dòng trạng thái gia hạn.
  const PRODUCT_NAMES = { monthly: '1 tháng', three_month: '3 tháng', six_month: '6 tháng', yearly: '12 tháng', annual: '12 tháng', dev: 'thử nghiệm' };
  function planLabel(id) {
    const k = String(id || '').split(':')[0].toLowerCase();
    return PRODUCT_NAMES[k] ? 'PRO ' + PRODUCT_NAMES[k] : (k ? 'PRO' : '');
  }
  function fmtWhen(ms) {
    const d = new Date(ms);
    const date = d.toLocaleDateString('vi-VN');
    // Còn dưới 2 ngày (vd. tài khoản thử nghiệm gia hạn sau vài phút) → hiện cả giờ cho rõ.
    return ms - Date.now() < 2 * 86400000 ? d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' ' + date : date;
  }
  function statusLine(st) {
    if (!st.expires) return 'Không giới hạn thời gian';
    const w = fmtWhen(st.expires);
    if (st.trial) return (st.willRenew ? 'Dùng thử miễn phí đến ' + w + ', sau đó tự gia hạn' : 'Dùng thử miễn phí đến ' + w + ' (đã tắt gia hạn)');
    return (st.willRenew ? 'Tự gia hạn lúc ' : 'Hết hạn lúc ') + w;
  }
  const benefits = () => [
    ['i-mic', 'Gọi giọng nói với cô Lily / thầy Leo không giới hạn', '116 chủ đề, 64 chủ điểm ngữ pháp A1–C2, sửa lỗi ngay khi bạn nói, không giới hạn thời gian mỗi buổi'],
    ['i-wave', 'Hội thoại Live không giới hạn', 'Nói trực tiếp, AI trả lời bằng giọng, có phụ đề và tổng kết buổi học'],
    ['i-globe', 'Phiên dịch Live không giới hạn', 'Dịch giọng nói hai chiều, phụ đề song ngữ, có lịch sử'],
    ...(CFG.lockExam ? [['i-cap', 'Luyện thi IELTS & SAT', 'Chỉ dành cho PRO: thi thử IELTS 4 kỹ năng, Digital SAT, phân tích lỗi, theo dõi Band/điểm']] : []),
    ['i-brain', 'Giáo viên nhớ điểm yếu của bạn', 'Lỗi hay lặp được ghi lại và đưa vào các buổi sau'],
    ['i-shield', 'Không quảng cáo', 'Không banner, không quảng cáo xen giữa các bài'],
  ];

  // ------------------------------------------------------------------ trạng thái
  // CHỐNG LÁCH (06/12/2026) – các mẹo đã chặn, xem docs/GOI_PRO_DE_XUAT.md mục 6:
  //  • Gỡ/cài lại app, "Xóa dữ liệu"  → bộ đếm ở máy chủ theo mã máy (Quota, khi có PRO_QUOTA_URL)
  //  • Chỉnh đồng hồ lùi/tiến         → đồng hồ một chiều (lastSeen) + giờ máy chủ (skew); lùi giờ không còn reset lượt
  //  • Sửa localStorage thành PRO     → trên Android chỉ tin trạng thái PRO do Google Play/RevenueCat xác nhận ≤ 3 ngày
  //  • Mở một buổi rồi nói cả ngày    → buổi miễn phí tối đa freeTeacherMin (giáo viên) / freeSessionMin (Hội thoại Live) = 4 phút (SessionTimer)
  //  • Mở Luyện thi IELTS & SAT không phải PRO → shell chặn (WebApp.open) + trang exam.js tự khóa (isLocked('exam'))
  //  • Bắt đầu/thoát liên tục để được hoàn lượt → tối đa MAX_REFUNDS lần hoàn mỗi chu kỳ
  //  • Chặn tên miền máy chủ (tường lửa) rồi cài lại → chưa đối chiếu được máy chủ thì chưa cho buổi miễn phí;
  //    đã đối chiếu rồi mà mất kết nối → dùng số trên máy tối đa OFFLINE_GRACE, gửi bù sau
  const MAX_REFUNDS = 3;
  const TRUST_DAYS = 3;
  const OFFLINE_GRACE = 2 * DAY; // mất kết nối máy chủ: vẫn cho dùng lượt trên máy tối đa 2 ngày kể từ lần đối chiếu cuối
  const TRUSTED_SRC = ['refresh', 'purchase', 'restore', 'listener'];
  let state = Object.assign({ active: false, plan: '', expires: 0, willRenew: false, trial: false, manageUrl: '', source: '', checkedAt: 0 }, LS.get('app_pro_state_v1', {}));
  let quota = Object.assign({ start: 0, used: emptyUsed(), refunds: 0, lastSeen: 0 }, LS.get('app_pro_quota_v1', {}));
  quota.used = (quota.used && typeof quota.used === 'object') ? Object.assign(emptyUsed(), quota.used) : emptyUsed();
  let skew = 0; // giờ máy chủ − giờ máy (ms), có sau lần gọi máy chủ đầu tiên
  const sessions = new Map(); // session_id → feature (để hoàn lượt khi buổi hỏng)
  const listeners = new Set();
  const saveQuota = () => LS.set('app_pro_quota_v1', quota);
  const saveState = () => LS.set('app_pro_state_v1', state);
  const cycleMs = () => Math.max(1, Number(CFG.cycleDays) || 30) * DAY;
  /** Đồng hồ một chiều: không bao giờ lùi so với lần cao nhất app đã thấy (chặn mẹo chỉnh giờ lùi). */
  function clock() {
    const n = Date.now() + skew;
    if (Quota.synced()) { quota.lastSeen = n; return n; } // vừa đối chiếu máy chủ → giờ máy chủ là chuẩn
    if (n > (quota.lastSeen || 0)) { quota.lastSeen = n; return n; }
    return quota.lastSeen;
  }
  function rollCycle() {
    const now = clock();
    if (quota.start && now - quota.start >= cycleMs()) { quota = { start: 0, used: emptyUsed(), refunds: 0, lastSeen: quota.lastSeen, syncedAt: quota.syncedAt || 0 }; saveQuota(); }
  }
  function isPro() {
    if (!state.active) return false;
    if (state.expires && state.expires <= clock()) return false;
    if (isNative) {
      // Trạng thái PRO lưu trên máy có thể bị sửa tay → chỉ tin khi do Google Play/RevenueCat xác nhận gần đây.
      if (!CFG.rcKey || !TRUSTED_SRC.includes(state.source)) return false;
      if (Math.abs(Date.now() - (state.checkedAt || 0)) > TRUST_DAYS * DAY) return false;
    }
    return true;
  }
  function quotaOf(feature) {
    rollCycle();
    const limit = limitOf(feature);
    const used = Math.min(limit, Number(quota.used[feature]) || 0);
    return { feature, used, limit, left: Math.max(0, limit - used), resetAt: quota.start ? quota.start + cycleMs() : 0 };
  }
  function daysLeft(ts) { return ts ? Math.max(1, Math.ceil((ts - clock()) / DAY)) : 0; }
  function resetText(q) { return q.resetAt ? `làm mới sau ${daysLeft(q.resetAt)} ngày` : (Number(CFG.cycleDays) === 30 ? 'làm mới mỗi tháng' : `làm mới mỗi ${CFG.cycleDays} ngày`); }
  /** Tính năng khóa hẳn cho PRO (không dùng thử): hiện chỉ có 'exam' (Luyện thi IELTS & SAT). */
  function isLocked(feature) { return feature === 'exam' && !!CFG.lockExam && !isPro(); }
  function emit() {
    try { if (window.Ads && window.Ads.setPremium && window.Ads.premium !== isPro()) window.Ads.setPremium(isPro()); } catch (_) {}
    paintBadges();
    listeners.forEach((f) => { try { f(api.status()); } catch (_) {} });
  }
  function consume(feature, sessionId) {
    rollCycle();
    if (!quota.start) quota.start = clock();
    quota.used[feature] = (Number(quota.used[feature]) || 0) + 1; saveQuota();
    if (sessionId) sessions.set(String(sessionId), feature);
    const q = quotaOf(feature);
    const name = FEATURES[feature].short;
    const mins = freeMin(feature);
    const tail = mins ? ` · buổi miễn phí tối đa ${mins} phút` : '';
    if (!q.left) toast(`${name}: đây là lượt miễn phí cuối cùng của tháng (${q.used}/${q.limit})${tail}. Nâng cấp PRO để dùng không giới hạn.`, 4500);
    else if (q.left <= 3) toast(`${name}: còn ${q.left}/${q.limit} lượt miễn phí tháng này · ${resetText(q)}${tail}. PRO = không giới hạn.`, 4000);
    else toast(`${name}: dùng lượt miễn phí ${q.used}/${q.limit} của tháng${tail}`, 2800);
    emit();
  }
  function refund(sessionId) {
    const f = sessions.get(String(sessionId)); if (!f) return false;
    sessions.delete(String(sessionId));
    if ((quota.refunds || 0) >= MAX_REFUNDS) return false; // chặn bấm bắt đầu/thoát liên tục để "nuôi" lượt
    quota.used[f] = Math.max(0, (Number(quota.used[f]) || 0) - 1); quota.refunds = (quota.refunds || 0) + 1; saveQuota();
    toast(`Buổi vừa rồi chưa diễn ra nên không tính lượt (${FEATURES[f].short}).`, 3000);
    emit();
    return true;
  }

  // ------------------------------------------------------------------ bộ đếm ở máy chủ (tools/pro-quota-worker)
  // Mã máy = SHA-256(muối + ANDROID_ID) từ plugin gốc DeviceIdentity (giữ nguyên khi gỡ/cài lại app).
  // Máy chủ là nguồn đúng; mất mạng → dùng số trên máy và gửi bù sau (hàng đợi app_pro_pending_v1).
  const Quota = {
    dev: '', weak: false, last: null, lastAt: 0, inflight: null,
    pending: LS.get('app_pro_pending_v1', []),
    enabled() { return !!CFG.quotaUrl; },
    synced() { return !!(this.lastAt && Math.abs(Date.now() - this.lastAt) < 10 * 60000); },
    /** Đã đối chiếu máy chủ thành công trong OFFLINE_GRACE (lưu qua các lần mở app, mất khi gỡ app/xóa dữ liệu). */
    recentlySynced() { return !!(quota.syncedAt && Math.abs(Date.now() - quota.syncedAt) < OFFLINE_GRACE); },
    savePending() { LS.set('app_pro_pending_v1', this.pending.slice(-50)); },
    async sha256(text) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    },
    async deviceId() {
      if (this.dev) return this.dev;
      let raw = '';
      try {
        if (isNative && Cap.isPluginAvailable && Cap.isPluginAvailable('DeviceIdentity')) {
          const P = (Cap.Plugins && Cap.Plugins.DeviceIdentity) || Cap.registerPlugin('DeviceIdentity');
          raw = String(((await P.getId()) || {}).id || '');
        }
      } catch (_) {}
      if (!raw) { // trình duyệt / thiếu plugin: mã ngẫu nhiên giữ trên máy (mất khi xóa dữ liệu → yếu hơn)
        raw = LS.get('app_pro_devid_v1', '');
        if (!raw) { raw = 'web-' + (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); LS.set('app_pro_devid_v1', raw); }
        this.weak = true;
      }
      this.dev = await this.sha256('eat-pro-v1|' + APP_ID + '|' + raw);
      return this.dev;
    },
    async post(body, timeoutMs) {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const t = ctl ? setTimeout(() => ctl.abort(), timeoutMs || 6000) : 0;
      try {
        const r = await fetch(CFG.quotaUrl + '/v1/quota', {
          method: 'POST', headers: { 'content-type': 'application/json', 'x-app-key': CFG.quotaKey || '' },
          body: JSON.stringify(Object.assign({ device: await this.deviceId() }, body)), signal: ctl ? ctl.signal : undefined,
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) { const e = new Error(d.error || ('HTTP ' + r.status)); e.status = r.status; throw e; }
        return d;
      } finally { if (t) clearTimeout(t); }
    },
    /** Lấy số liệu máy chủ làm chuẩn (+ các lượt trên máy chưa kịp gửi). */
    apply(r) {
      if (!r || !r.used || !Number.isFinite(Number(r.now))) return;
      skew = Number(r.now) - Date.now();
      const pend = (f) => this.pending.filter((x) => x.action === 'consume' && x.feature === f).length;
      quota.start = Number(r.cycleStart) || 0;
      quota.used = { teacher: (Number(r.used.teacher) || 0) + pend('teacher'), voice: (Number(r.used.voice) || 0) + pend('voice'), interp: (Number(r.used.interp) || 0) + pend('interp') };
      if (quota.used.teacher || quota.used.voice || quota.used.interp) { if (!quota.start) quota.start = Number(r.now); }
      quota.refunds = Math.max(0, MAX_REFUNDS - (Number(r.refundsLeft) >= 0 ? Number(r.refundsLeft) : MAX_REFUNDS));
      quota.lastSeen = Number(r.now); // giờ máy chủ thay cho giờ máy (kể cả khi máy đã bị chỉnh giờ tiến)
      quota.syncedAt = Date.now();
      this.last = r; this.lastAt = Date.now(); saveQuota();
      emit();
    },
    async flush() {
      if (!this.pending.length) return;
      const rest = [];
      for (const job of this.pending) {
        try { this.apply(await this.post(job)); } catch (e) { if (!(e.status >= 400 && e.status < 500)) rest.push(job); }
      }
      this.pending = rest; this.savePending();
    },
    async status(force) {
      if (!this.enabled()) return null;
      if (!force && this.last && Date.now() - this.lastAt < 30000) return this.last;
      if (this.inflight) return this.inflight;
      this.inflight = (async () => {
        try { await this.flush(); const r = await this.post({ action: 'status' }, 4000); this.apply(r); return r; }
        finally { this.inflight = null; }
      })();
      return this.inflight;
    },
    async send(job) {
      if (!this.enabled()) return null;
      try { const r = await this.post(job); this.apply(r); return r; }
      catch (e) { if (!(e.status >= 400 && e.status < 500)) { this.pending.push(Object.assign({ at: Date.now() }, job)); this.savePending(); } return null; }
    },
  };

  // ------------------------------------------------------------------ giới hạn thời lượng buổi miễn phí
  // Hết giờ → báo trang Live (live_teacher.js nghe postMessage 'app-pro-timeup' và kết thúc buổi có tổng kết),
  // 20 giây sau vẫn chưa kết thúc → đóng trang. Đếm theo giờ thật nên chạy nền/khóa màn hình không kéo dài được.
  const SessionTimer = {
    cur: null,
    start(session, feature) {
      const mins = freeMin(feature);
      if (!mins || isPro()) return;
      this.stop();
      const endAt = Date.now() + mins * 60000;
      const cur = { session: String(session), feature, mins, endAt, warned: false, fired: false, timers: [] };
      this.cur = cur;
      const warnIn = endAt - 60000 - Date.now();
      if (warnIn > 0) cur.timers.push(setTimeout(() => this.warn(cur), warnIn));
      cur.timers.push(setTimeout(() => this.fire(cur), endAt - Date.now()));
    },
    warn(cur) {
      if (this.cur !== cur || cur.warned || isPro()) return;
      cur.warned = true;
      toast(`⏳ Còn 1 phút của buổi miễn phí (${cur.mins} phút). PRO: nói chuyện không giới hạn thời gian.`, 4500);
    },
    fire(cur) {
      if (this.cur !== cur || cur.fired) return;
      if (isPro()) { this.stop(); return; }
      cur.fired = true;
      try { const f = document.getElementById('waFrame'); if (f && f.contentWindow) f.contentWindow.postMessage({ type: 'app-pro-timeup', session: cur.session }, '*'); } catch (_) {}
      toast(`Buổi miễn phí đã đủ ${cur.mins} phút – giáo viên đang tổng kết. Nâng cấp PRO để nói không giới hạn.`, 5000);
      setTimeout(() => api.openPaywall({ feature: cur.feature, reason: 'time' }), 2500);
      cur.timers.push(setTimeout(() => {
        if (this.cur === cur) { this.stop(); try { window.AppHost.closeWebApp(); } catch (_) {} }
      }, 20000));
    },
    check() { const c = this.cur; if (!c) return; if (!c.warned && Date.now() >= c.endAt - 60000 && Date.now() < c.endAt) this.warn(c); if (Date.now() >= c.endAt) this.fire(c); },
    stop(session) {
      const c = this.cur; if (!c) return;
      if (session && String(session) !== c.session) return;
      c.timers.forEach(clearTimeout); this.cur = null;
    },
  };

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
      trial: /trial/i.test(String((e && e.periodType) || '')),
      manageUrl: ci.managementURL || '', source: source || 'play', checkedAt: Date.now(),
    };
    saveState();
    if (!was && isPro()) toast('🎉 Đã mở khóa PRO! Giáo viên, Hội thoại Live, Phiên dịch Live và Luyện thi IELTS & SAT giờ không giới hạn.', 4600);
    emit();
  }
  const isCancel = (e) => !!(e && (e.userCancelled || String(e.code) === '1' || /cancel/i.test(String(e.message || e))));

  // ------------------------------------------------------------------ chặn tại AppHost.apiFetch
  const SETUP = /^\/api\/vip\/teacher\/live\/setup\/?(\?|$)/;
  const TR_START = /^\/api\/vip\/translator\/start\/?(\?|$)/; // Phiên dịch Live (đợt 22): 1 buổi = 1 lượt 'interp'
  const END = /^\/api\/vip\/(teacher\/live|translator)\/end\/?(\?|$)/;
  const parse = (t) => { try { return JSON.parse(t || '{}') || {}; } catch (_) { return {}; } };
  const bodyText = (req) => (req.bodyText != null ? String(req.bodyText) : req.bodyBytes ? new TextDecoder().decode(req.bodyBytes) : '');
  function json402(feature) {
    const q = quotaOf(feature);
    const msg = `Bạn đã dùng hết ${q.limit}/${q.limit} lượt miễn phí ${FEATURES[feature].name} trong tháng (${resetText(q)}). Nâng cấp PRO để dùng không giới hạn.`;
    return { status: 402, headers: { 'content-type': 'application/json; charset=utf-8' }, body: new TextEncoder().encode(JSON.stringify({ ok: false, pro_required: true, feature, message: msg })) };
  }
  function jsonUnverified() {
    const msg = 'Chưa kiểm tra được lượt miễn phí vì không kết nối được máy chủ của app. Kiểm tra mạng (tắt chặn quảng cáo/tường lửa nếu có) rồi thử lại, hoặc nâng cấp PRO để dùng không giới hạn.';
    toast(msg, 5000);
    return { status: 503, headers: { 'content-type': 'application/json; charset=utf-8' }, body: new TextEncoder().encode(JSON.stringify({ ok: false, pro_unverified: true, message: msg })) };
  }
  /** Trả về (Promise) response chặn 402 hoặc null để request đi tiếp. ctx giữ thông tin cho afterApi. */
  async function beforeApi(req, ctx) {
    const url = String(req.url || ''), method = String(req.method || 'GET').toUpperCase();
    if (method !== 'POST') return null;
    const feature = SETUP.test(url) ? (CHANNEL_FEATURE[parse(bodyText(req)).channel] || 'teacher') : TR_START.test(url) ? 'interp' : '';
    if (feature) {
      if (isPro()) return null;
      // Có máy chủ: lấy số lượt thật trước khi cho bắt đầu (cài lại app vẫn ra đúng số đã dùng).
      // Máy chủ không trả lời (mạng/máy chủ lỗi) → dùng số trên máy, không chặn oan người học.
      if (Quota.enabled()) {
        try { await Quota.status(true); } catch (_) {}
        // Chặn mẹo "chặn tên miền máy chủ rồi cài lại app": chưa từng đối chiếu được máy chủ ở lần cài này,
        // hoặc lần gần nhất đã quá OFFLINE_GRACE → chưa cho bắt đầu buổi miễn phí.
        if (!Quota.synced() && !Quota.recentlySynced()) return jsonUnverified();
      }
      if (quotaOf(feature).left > 0) { ctx.proFeature = feature; return null; }
      setTimeout(() => api.openPaywall({ feature, reason: 'limit' }), 50);
      return json402(feature);
    }
    if (END.test(url)) {
      const b = parse(bodyText(req));
      const sid = b.session_id ? String(b.session_id) : '';
      if (sid) SessionTimer.stop(sid);
      if (sid && sessions.has(sid) && !(Number(b.learner_turns) > 0) && Number(b.duration_sec) < 60) {
        if (refund(sid)) Quota.send({ action: 'refund', session: sid, learner_turns: Number(b.learner_turns) || 0, duration_sec: Number(b.duration_sec) || 0 });
      } else if (sid) sessions.delete(sid);
    }
    return null;
  }
  function afterApi(req, res, ctx) {
    if (!ctx || !ctx.proFeature || !res || res.status !== 200) return;
    let d = {};
    try { d = JSON.parse(new TextDecoder().decode(res.body instanceof Uint8Array ? res.body : new Uint8Array(res.body || []))); } catch (_) {}
    if (!(d && d.ok !== false && d.session_id)) return;
    consume(ctx.proFeature, d.session_id);
    Quota.send({ action: 'consume', feature: ctx.proFeature, session: String(d.session_id) });
    SessionTimer.start(d.session_id, ctx.proFeature);
  }

  // ------------------------------------------------------------------ huy hiệu trên màn hình
  function badgeText(feature) {
    if (feature === 'exam') { // Luyện thi: khóa hẳn cho PRO, không có lượt dùng thử
      if (!CFG.lockExam) return null;
      return isPro() ? { cls: 'on', html: `${ic('i-crown', 'xs')}PRO` } : { cls: 'out', html: `${ic('i-lock', 'xs')}Chỉ dành cho PRO` };
    }
    if (isPro()) return { cls: 'on', html: `${ic('i-crown', 'xs')}PRO` };
    const q = quotaOf(feature);
    return q.left ? { cls: '', html: `${ic('i-crown', 'xs')}Còn ${q.left} lượt miễn phí` } : { cls: 'out', html: `${ic('i-lock', 'xs')}Hết lượt · Mở PRO` };
  }
  function paintBadges() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-pro-badge]').forEach((el) => {
      const b = badgeText(el.dataset.proBadge);
      if (!b) { el.hidden = true; return; }
      el.className = 'pro-badge ' + b.cls; el.innerHTML = b.html; el.hidden = false;
    });
    document.querySelectorAll('[data-pro-strip]').forEach((el) => {
      if (isPro()) { el.hidden = true; return; }
      const t = quotaOf('teacher'), v = quotaOf('voice'), i = quotaOf('interp');
      const any = t.left || v.left || i.left;
      el.hidden = false; el.classList.toggle('out', !any);
      el.innerHTML = `<span class="ps-ico">${ic('i-crown')}</span><span class="ps-tx"><b>Nâng cấp PRO</b><small>${any ? 'Giáo viên, Hội thoại Live &amp; Phiên dịch không giới hạn' + (CFG.lockExam ? ', mở khóa Luyện thi IELTS/SAT' : '') + ', không quảng cáo' : 'Bạn đã dùng hết lượt miễn phí của tháng · mở khóa không giới hạn'}</small></span><span class="ps-go">Xem gói</span>`;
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
      const exam = this.ctx.feature === 'exam';
      const head = this.ctx.reason === 'limit' && f
        ? `<div class="pw-alert">${ic('i-lock', 'sm')}Bạn đã dùng hết lượt miễn phí ${esc(FEATURES[f].name)} trong tháng · ${esc(resetText(quotaOf(f)))}</div>`
        : this.ctx.reason === 'time' ? `<div class="pw-alert">${ic('i-lock', 'sm')}Buổi miễn phí tối đa ${esc(String(freeMin(f || 'teacher') || ''))} phút đã hết · PRO nói chuyện không giới hạn thời gian</div>`
        : exam ? `<div class="pw-alert">${ic('i-lock', 'sm')}${esc(LOCKED.exam.name)} chỉ dành cho gói PRO – không có lượt dùng thử</div>` : '';
      const top = `<button class="pw-x" type="button" data-pw="close" aria-label="Đóng">${ic('i-close')}</button>
        <section class="pw-hero">
          <span class="pw-kicker">${ic('i-crown', 'sm')}ENGLISH AI TUTOR PRO</span>
          <h1 id="pwTitle">${pro ? 'Bạn đang dùng PRO' : exam ? 'Luyện thi IELTS &amp; SAT – dành riêng cho PRO' : 'Nói tiếng Anh mỗi ngày với giáo viên AI – không giới hạn'}</h1>
          <p>${pro ? 'Cảm ơn bạn đã đồng hành! Giáo viên, Hội thoại Live, Phiên dịch Live và Luyện thi đều không giới hạn.' : exam ? 'Thi thử IELTS 4 kỹ năng và Digital SAT kiểu Bluebook, phân tích lỗi, theo dõi Band/điểm. Mở khóa khi nâng cấp PRO.' : 'Mở khóa trọn vẹn: gọi giọng nói với giáo viên AI, Hội thoại Live, Phiên dịch Live' + (CFG.lockExam ? ' và Luyện thi IELTS/SAT.' : '.')}</p>
          ${head}
          ${pro ? '' : `<div class="pw-meters">${this.meter('teacher')}${this.meter('voice')}${this.meter('interp')}<small>Bản miễn phí mỗi tháng: ${limitOf('teacher')} lượt giáo viên, ${limitOf('voice')} lượt Hội thoại Live, ${limitOf('interp')} lượt Phiên dịch Live${freeMin('teacher') ? `; mỗi buổi giáo viên tối đa ${freeMin('teacher')} phút` : ''}${freeMin('voice') ? `, mỗi buổi Hội thoại Live tối đa ${freeMin('voice')} phút` : ''}${CFG.lockExam ? '; Luyện thi IELTS &amp; SAT chỉ dành cho PRO' : ''} · ${esc(resetText(quotaOf('teacher')))}</small></div>`}
        </section>
        <ul class="pw-benefits">${benefits().map(([i, t, s]) => `<li><span class="pb-ico">${ic(i)}</span><span><b>${esc(t)}</b><small>${esc(s)}</small></span></li>`).join('')}</ul>`;
      if (pro) {
        this.el.innerHTML = `<div class="pw-scroll">${top}
          <section class="pw-card pw-status"><b>${ic('i-check', 'sm')}PRO đang hoạt động</b>
            <small>${state.plan ? 'Gói: ' + esc(planLabel(state.plan)) + ' · ' : ''}${esc(statusLine(state))}</small></section>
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
      const per = Number(CFG.cycleDays) === 30 ? 'tháng' : `${CFG.cycleDays} ngày`;
      const rows = [['Trò chuyện với giáo viên (cô Lily / thầy Leo)', `${limitOf('teacher')} lượt / ${per}`, 'Không giới hạn'], ['Hội thoại Live', `${limitOf('voice')} lượt / ${per}`, 'Không giới hạn'],
        ['Phiên dịch Live', `${limitOf('interp')} lượt / ${per}`, 'Không giới hạn'],
        ...(freeMin('teacher') ? [['Mỗi buổi với giáo viên', `Tối đa ${freeMin('teacher')} phút`, 'Không giới hạn – hai bên tự quyết định lúc kết thúc']] : []),
        ...(freeMin('voice') ? [['Mỗi buổi Hội thoại Live', `Tối đa ${freeMin('voice')} phút`, 'Không giới hạn']] : []),
        ...(freeMin('interp') ? [['Mỗi buổi Phiên dịch Live', `Tối đa ${freeMin('interp')} phút`, 'Không giới hạn']] : []),
        ['Luyện thi IELTS & SAT', CFG.lockExam ? '🔒 Khóa – chỉ dành cho PRO' : '✓', '✓'],
        ['Bài học, 6000 từ, luyện kỹ năng, Bài học AI', '✓', '✓'], ['Quảng cáo', 'Có', 'Không']];
      this.el.innerHTML = `<div class="pw-scroll">${top}
        <h2 class="pw-h">Chọn lộ trình của bạn</h2>
        <div class="pw-plans" role="radiogroup" aria-label="Chọn gói PRO">${plans}</div>
        <table class="pw-table"><thead><tr><th></th><th>Miễn phí</th><th>PRO</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td><b>${esc(r[2])}</b></td></tr>`).join('')}</tbody></table>
        <details class="pw-faq"><summary>PRO có thay cho API key không?</summary><p>Không. Trí tuệ nhân tạo vẫn chạy bằng API key Google miễn phí của bạn (Cá nhân → Dịch vụ AI). PRO mở khóa giới hạn lượt của app cho giáo viên, Hội thoại Live và Phiên dịch Live, mở Luyện thi IELTS &amp; SAT (chỉ dành cho PRO) và tắt quảng cáo.</p></details>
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
    FEATURES, LOCKED, PLANS,
    get config() { return Object.assign({}, CFG, { rcKey: CFG.rcKey ? '(set)' : '', quotaKey: CFG.quotaKey ? '(set)' : '' }); },
    syncNow() { return Quota.status(true); },
    isPro, isLocked, quota: quotaOf, beforeApi, afterApi, paintBadges,
    /** Tính năng khóa hẳn cho PRO (vd. 'exam'): không phải PRO → mở trang PRO và trả false; PRO (hoặc không khóa) → true. */
    requirePro(feature, ctx) { if (!isLocked(feature)) return true; api.openPaywall(Object.assign({ feature, reason: 'locked' }, ctx || {})); return false; },
    status() { return { pro: isPro(), plan: state.plan, planName: planLabel(state.plan), trial: !!state.trial, statusText: isPro() ? statusLine(state) : '', expires: state.expires, willRenew: state.willRenew, billing: Billing.ready, server: Quota.enabled(), serverSyncedAt: Quota.lastAt, pending: Quota.pending.length, weakDevice: Quota.weak, sessionMin: Number(CFG.freeSessionMin) || 0, refundsLeft: Math.max(0, MAX_REFUNDS - (quota.refunds || 0)), teacher: quotaOf('teacher'), voice: quotaOf('voice'), interp: quotaOf('interp'), examLocked: isLocked('exam'), cycleDays: Number(CFG.cycleDays) || 30 }; },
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
    devResetQuota() { if (isNative) return false; quota = { start: 0, used: emptyUsed(), refunds: 0, lastSeen: quota.lastSeen, syncedAt: quota.syncedAt || 0 }; saveQuota(); emit(); return true; },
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
      if (Number(p.freeInterp) >= 0 && p.freeInterp !== '' && p.freeInterp != null) CFG.freeInterp = Number(p.freeInterp);
      if (p.freeInterpMin != null && p.freeInterpMin !== '' && Number(p.freeInterpMin) >= 0) CFG.freeInterpMin = Number(p.freeInterpMin);
      if (p.lockExam != null && p.lockExam !== '') CFG.lockExam = !(p.lockExam === false || /^(0|false|no|off)$/i.test(String(p.lockExam)));
      if (Number(p.cycleDays) > 0) CFG.cycleDays = Number(p.cycleDays);
      if (p.freeSessionMin != null && p.freeSessionMin !== '' && Number(p.freeSessionMin) >= 0) CFG.freeSessionMin = Number(p.freeSessionMin);
      if (p.freeTeacherMin != null && p.freeTeacherMin !== '' && Number(p.freeTeacherMin) >= 0) CFG.freeTeacherMin = Number(p.freeTeacherMin);
      if (p.quotaUrl && /^https:\/\//.test(String(p.quotaUrl))) CFG.quotaUrl = String(p.quotaUrl).replace(/\/+$/, '');
      if (p.quotaKey) CFG.quotaKey = String(p.quotaKey);
    } catch (_) {}
    // Gói hết hạn trong bộ nhớ đệm → tắt; Google Play sẽ xác nhận lại khi có mạng.
    if (state.active && state.expires && state.expires < clock()) { state.active = false; saveState(); }
    if (isNative && state.active && state.source === 'dev') { state.active = false; saveState(); } // trạng thái thử nghiệm không có hiệu lực trong app
    emit();
    Billing.init().catch(() => {});
    if (Quota.enabled()) Quota.status(true).catch(() => {}); // cài lại app → lấy lại số lượt đã dùng ngay khi mở
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { saveQuota(); return; } // ghi lại lastSeen của đồng hồ một chiều
    if (Billing.ready) Billing.refresh();
    SessionTimer.check();
    if (Quota.enabled()) Quota.status(false).catch(() => {});
  });
})();
