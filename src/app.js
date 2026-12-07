/* English AI Tutor – Android shell.
 * The bot runs in worker.js (Python). This file renders the bot as an app:
 * home dashboard + tiles, lesson screen (cards + big buttons), library of past lessons,
 * settings, voice recording, WebApp host and the local /api server for the WebApps.
 */
'use strict';
(function () {
  const BUILD = '__BUILD__';
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  // GĐ8: che API key/token trước khi in log [py] hoặc đưa vào báo cáo (URL WebSocket Live có ?key=, Cloudflare dùng "Bearer …").
  const redactSecrets = (t) => String(t == null ? '' : t)
    .replace(/(AIza[0-9A-Za-z_\-]{8,}|AQ\.[0-9A-Za-z_\-.]{8,})/g, '[API key]')
    .replace(/([?&](?:key|access_token|token)=)[^&\s"']+/gi, '$1[API key]')
    .replace(/(Bearer\s+)[0-9A-Za-z_\-.]{8,}/gi, '$1[hidden]');
  const Cap = window.Capacitor;
  const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const plugin = (name) => { try { return (Cap && Cap.Plugins && Cap.Plugins[name]) || (Cap && Cap.registerPlugin ? Cap.registerPlugin(name) : null); } catch (_) { return null; } };

  // ------------------------------------------------------------------ toast
  let toastTimer = null;
  function toast(text, ms = 2600) {
    const t = $('toast'); t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }
  let dlgPending = null; // GĐ9: hộp thoại đang chờ; sheet bị đóng/thay thế → trả 'cancel' để callback của WebApp không treo
  function settleDialog() { if (dlgPending) { const f = dlgPending; dlgPending = null; f(); } }
  // Bảng trượt dùng chung. 07/12/2026 (đợt 16): opts.cls ('tall' = bảng cao gần full màn), opts.kind (tên bảng, đọc ở
  // $('sheetCard').dataset.kind), opts.onClose (gọi một lần khi bảng đóng hoặc bị bảng khác thay). Nút [data-sheet-close] tự đóng.
  let sheetOnClose = null;
  function runSheetOnClose() { const f = sheetOnClose; sheetOnClose = null; if (f) { try { f(); } catch (e) { console.warn('[sheet]', e); } } }
  function sheet(html, onMount, opts) {
    settleDialog(); runSheetOnClose();
    opts = opts || {};
    const s = $('sheet'), card = $('sheetCard');
    card.className = 'sheet-card' + (opts.cls ? ' ' + opts.cls : ''); card.dataset.kind = opts.kind || '';
    card.innerHTML = html; s.hidden = false; card.scrollTop = 0;
    if (window.Ads) window.Ads.block('sheet', true);
    s.onclick = (e) => { if (e.target === s) closeSheet(); };
    card.querySelectorAll('[data-sheet-close]').forEach((b) => { b.onclick = () => closeSheet(); });
    sheetOnClose = opts.onClose || null;
    if (onMount) onMount(card);
  }
  function closeSheet() {
    settleDialog(); $('sheet').hidden = true; $('sheetCard').innerHTML = ''; $('sheetCard').className = 'sheet-card'; $('sheetCard').dataset.kind = '';
    if (window.Ads) window.Ads.block('sheet', false);
    runSheetOnClose();
  }
  // Đầu bảng trượt thống nhất: biểu tượng màu + tiêu đề + dòng phụ + nút ✕ (dùng cho các bảng thay trang web, đợt 16).
  const sheetHead = (icon, k, title, sub) => `<div class="vh-head sh-head"><span class="ri lg" style="--k:${k}"><svg class="ic"><use href="#${icon}"/></svg></span><span class="rt"><h2>${title}</h2>${sub ? `<small>${sub}</small>` : ''}</span><button class="icon sh-x" type="button" data-sheet-close aria-label="Đóng"><svg class="ic"><use href="#i-close"/></svg></button></div>`;
  function alertBox(text) {
    sheet(`<div class="body" style="white-space:pre-wrap;font-size:16px;margin:6px 0 14px">${esc(text)}</div><button class="btn pri" id="okBtn">OK</button>`, (c) => { c.querySelector('#okBtn').onclick = closeSheet; });
  }
  // GĐ9: hộp thoại dùng sheet của app (WebApp gọi qua AppWebView.showAlert/showConfirm/showPopup). Trả Promise<id nút>.
  function dialog(p) {
    p = p || {};
    return new Promise((resolve) => {
      const btns = (Array.isArray(p.buttons) && p.buttons.length ? p.buttons : [{ id: 'ok', type: 'ok' }]).slice(0, 3);
      const label = (b) => b.text || ({ ok: 'OK', close: 'Đóng', cancel: 'Hủy', destructive: 'Xóa' }[b.type] || 'OK');
      const idOf = (b) => (b.id != null && b.id !== '' ? String(b.id) : (b.type === 'cancel' || b.type === 'close' ? 'cancel' : 'ok'));
      const cls = (b) => (b.type === 'destructive' ? 'btn danger' : b.type === 'cancel' || b.type === 'close' ? 'btn' : 'btn pri');
      let done = false;
      const finish = (id) => { if (done) return; done = true; dlgPending = null; closeSheet(); resolve(id); };
      sheet(`${p.title ? `<h2>${esc(p.title)}</h2>` : ''}<div class="body" style="white-space:pre-wrap;font-size:16px;margin:6px 0 14px">${esc(p.message || '')}</div>
        <div class="btnrow">${btns.map((b, i) => `<button class="${cls(b)}" data-dlg="${i}">${esc(label(b))}</button>`).join('')}</div>`, (c) => {
        c.querySelectorAll('[data-dlg]').forEach((el) => { el.onclick = () => finish(idOf(btns[Number(el.dataset.dlg)])); });
        $('sheet').onclick = (e) => { if (e.target === $('sheet')) finish(p.dismiss || 'cancel'); };
      });
      dlgPending = () => finish(p.dismiss || 'cancel');
    });
  }
  // GĐ9: lỗi Gemini (HTTP + body) → câu tiếng Việt có hướng dẫn. Dùng chung cho vỏ app và WebApp (AppWebView.friendlyError).
  // Chỉ để HIỂN THỊ: không thay chuỗi lỗi mà logic/test đang so khớp.
  function friendlyGeminiError(status, body) {
    let msg = '', st = '', reasons = '';
    try {
      const d = typeof body === 'string' ? (/^\s*\{/.test(body) ? JSON.parse(body) : { error: { message: body } }) : (body || {});
      const e = (d && d.error) || d || {};
      msg = String(e.message || ''); st = String(e.status || '');
      reasons = (Array.isArray(e.details) ? e.details : []).map((x) => (x && x.reason) || '').join(' ');
    } catch (_) { msg = String(body || ''); }
    const all = msg + ' ' + st + ' ' + reasons, s = Number(status) || 0;
    if (!s) return navigator.onLine === false ? '📴 Bạn đang offline. Bật Wi-Fi hoặc 4G rồi thử lại.' : '🌐 Không kết nối được máy chủ AI của Google (mạng chập chờn hoặc bị chặn). Kiểm tra mạng rồi thử lại.';
    if (/API_KEY_INVALID|API key not valid|API key expired|invalid api key/i.test(all)) {
      return /expired/i.test(all) ? '🔑 API key đã hết hạn. Tạo key mới trong Google AI Studio rồi nhập lại (Cá nhân → Dịch vụ AI).'
        : '🔑 API key không đúng. Kiểm tra lại key (bắt đầu bằng AIza…) trong Cá nhân → Dịch vụ AI, chú ý không thừa dấu cách.';
    }
    if (/location is not supported|User location|unsupported_location/i.test(all)) return '🌍 AI của Google chưa hỗ trợ khu vực mạng hiện tại cho key này (bị chặn vùng). Thử mạng khác hoặc tắt VPN.';
    if (s === 401) return '🔑 Key không có quyền dùng AI của Google (HTTP 401). Kiểm tra lại key trong Cá nhân → Dịch vụ AI.';
    if (s === 403) {
      if (/SERVICE_DISABLED|has not been used|is disabled|not been enabled/i.test(all)) return '⛔ Project của key chưa bật Generative Language API. Tạo key mới trong Google AI Studio (tự bật sẵn).';
      if (/suspend|CONSUMER_SUSPENDED/i.test(all)) return '⛔ Key hoặc project đã bị Google tạm khóa. Hãy dùng key khác.';
      if (/BLOCKED|referer|restrict|not authorized/i.test(all)) return '⛔ Key đang bị giới hạn (chặn theo ứng dụng/IP/API). Bỏ giới hạn của key trong Google Cloud hoặc tạo key mới.';
      return '⛔ Google từ chối quyền truy cập (HTTP 403). Thử tạo key mới trong Google AI Studio.';
    }
    if (s === 404) return '🔎 Model này không còn được cung cấp (HTTP 404). App sẽ tự chọn model khác — bấm "Kiểm tra model mới ngay" nếu lỗi lặp lại.';
    if (s === 429) return '⏳ Key đang chạm giới hạn tốc độ (HTTP 429). Đợi ít phút, hoặc nạp đủ 3 key (mỗi key từ một Gmail khác) trong Cá nhân → Dịch vụ AI để app luân phiên, ít bị gián đoạn.';
    if (s >= 500 && s <= 504) return '🛠️ Máy chủ AI của Google đang quá tải hoặc lỗi tạm thời (HTTP ' + s + '). Thử lại sau ít phút.';
    if (s === 400) return '⚠️ Yêu cầu gửi tới AI không hợp lệ (HTTP 400)' + (msg ? ': ' + redactSecrets(msg).slice(0, 160) : '.');
    return '⚠️ Lỗi AI HTTP ' + s + (msg ? ': ' + redactSecrets(msg).slice(0, 160) : '.');
  }
  // GĐ9: thao tác AI ở vỏ app khi mất mạng → báo ngay, không gọi.
  function blockOffline(what) {
    if (navigator.onLine !== false) return false;
    alertBox('📴 Bạn đang offline. ' + what + ' cần mạng để gọi AI. Bật Wi-Fi hoặc 4G rồi thử lại.');
    return true;
  }
  // GĐ9: kiểm tra key không tốn token: GET models?pageSize=1 (key đi trong header, không nằm trên URL).
  async function checkGeminiKey(key, timeoutMs = 15000) {
    if (navigator.onLine === false) return { ok: false, status: 0, message: friendlyGeminiError(0, '') };
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': key }, signal: ctl.signal });
      if (r.ok) return { ok: true, status: r.status, message: 'Dùng được' };
      return { ok: false, status: r.status, message: friendlyGeminiError(r.status, await r.text().catch(() => '')) };
    } catch (e) { return { ok: false, status: 0, message: friendlyGeminiError(0, String((e && e.message) || e)) }; }
    finally { clearTimeout(timer); }
  }
  const fmtBytes = (n) => { n = Number(n) || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B'; };

  // ------------------------------------------------------------------- keys
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
  };
  function appKeys() {
    let gemini = [];
    try { gemini = JSON.parse(localStorage.getItem('english_coach_gemini_keys') || '[]'); } catch (_) {}
    if (!Array.isArray(gemini)) gemini = [];
    const single = localStorage.getItem('english_coach_gemini_key');
    if (single && !gemini.includes(single)) gemini.push(single);
    gemini = gemini.slice(0, 3); // app dùng tối đa 3 key (07/12/2026) – trang api-key.html cảnh báo nếu lưu thừa
    return { gemini, groq: LS.get('app_groq_keys', []), cloudflare: LS.get('app_cloudflare', []), first_name: LS.get('app_name', 'Bạn') };
  }
  // Chưa có API key → thông báo đầu màn + 3 bước lấy/nạp key (06/12/2026). Vẽ vào mọi [data-keyban] của vỏ app
  // (Trang chủ, Học tập, Gia sư AI, màn bài học); tự ẩn khi đã có key. Các trang WebApp có banner riêng trong inpage.js.
  const AISTUDIO_URL = 'https://aistudio.google.com/apikey';
  const KEY_BANNER_TEXT = {
    home: 'Bài học, chat, luyện nói, giáo viên AI… đều cần key để hoạt động.',
    learn: 'Bài học theo trình độ, luyện kỹ năng và Bài học AI cần key để soạn và chấm bài. Học 6000 từ và Kho bài đã học vẫn dùng được.',
    tutor: 'Gặp giáo viên (gồm Hỏi gia sư, Tình huống, Chat), Hội thoại Live, Phiên dịch và Luyện thi đều cần key để hoạt động.',
    lesson: 'Phần này dùng AI để soạn bài, trả lời và chấm bài nên sẽ chưa chạy được cho tới khi bạn nạp key.',
  };
  function keyBannerHtml(scope) {
    return `<div class="kb-head"><span class="kb-ico"><svg class="ic"><use href="#i-key"/></svg></span>
      <span class="kb-tx"><b>Chưa có API key</b><small>${esc(KEY_BANNER_TEXT[scope] || KEY_BANNER_TEXT.home)}</small></span></div>
      <div class="kb-how">Cách lấy và nạp key · khoảng 3 phút</div>
      <ol class="kb-steps">
        <li>Bấm <b>Mở Google AI Studio</b>, đăng nhập bằng Gmail cá nhân.</li>
        <li>Bấm <b>Create API key</b>, rồi sao chép key (chuỗi bắt đầu bằng <b>AIza…</b> hoặc <b>AQ.</b>).</li>
        <li>Quay lại app, bấm <b>Nhập API key</b> và dán key vào. App tự kiểm tra và lưu.</li>
      </ol>
      <div class="kb-tip">💡 <b>Nạp đủ 3 key để có trải nghiệm tốt nhất:</b> 🔴 1 key dùng được nhưng hay phải chờ · 🟡 2 key khá mượt · 🟢 3 key mượt nhất (tối đa). Mỗi key tạo từ một tài khoản Gmail khác nhau.</div>
      <div class="kb-act"><button class="btn btn-primary btn-sm" type="button" data-kb="enter"><svg class="ic sm"><use href="#i-key"/></svg><span>Nhập API key</span></button><button class="btn btn-soft btn-sm" type="button" data-kb="studio"><svg class="ic sm"><use href="#i-globe"/></svg><span>Mở Google AI Studio</span></button></div>
      <button class="link kb-more" type="button" data-kb="guide">📖 Xem hướng dẫn chi tiết có hình</button>`;
  }
  function renderKeyBanners() {
    const none = !appKeys().gemini.length;
    document.querySelectorAll('[data-keyban]').forEach((el) => {
      el.hidden = !none;
      if (!none || el.dataset.kbDone) return;
      el.innerHTML = keyBannerHtml(el.dataset.keyban); el.dataset.kbDone = '1';
      el.querySelectorAll('[data-kb]').forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const k = b.dataset.kb;
          if (k === 'enter') KeySheet.open();
          else if (k === 'studio') openExternal(AISTUDIO_URL);
          else openGuide('key');
        };
      });
    });
  }
  window.addEventListener('storage', () => renderKeyBanners());

  let lastKeysJson = '';
  // Gửi key xuống worker khi đổi: lưu Cài đặt, onboarding, sự kiện storage (trang api-key trong iframe sửa localStorage),
  // resume, đóng WebApp. Interval 30 s chỉ là lưới an toàn (trước đây thăm dò mỗi 3 s).
  function pushKeys(force) {
    try { renderKeyBanners(); } catch (_) {}
    if (!Server.worker) return;
    const k = appKeys(); const j = JSON.stringify(k);
    if (!force && j === lastKeysJson) return;
    lastKeysJson = j; Server.send({ type: 'keys', keys: k });
  }
  window.addEventListener('storage', () => pushKeys());
  setInterval(() => pushKeys(), 30000);

  // ----------------------------------------------------------------- server
  // Timeout RPC theo loại (ms). API tạo bài/AI (đường dẫn khớp HTTP_LONG) được 300 giây.
  const RPC_TIMEOUT = { call: 60000, http: 180000, update: 300000 };
  const CALL_TIMEOUT = { import_db: 180000, export_db: 120000, models_refresh: 120000, test_image: 180000 };
  const HTTP_LONG = /\/api\/(?:vip\/|v6\/s\/(?:chat\/turn|elaborate|sentence|pron|placement)|v6\/word\/[^/]+\/enrich|lesson|writing|speaking|listening|teacher|voice|translat|transcri|tts|ai\b|image|generate|create|grade|analy)/i;
  function httpTimeout(req) { return HTTP_LONG.test(String((req && (req.path || req.url)) || '')) ? 300000 : 0; }
  const Server = {
    worker: null, ready: false, seq: 0, waits: new Map(),
    start() {
      this.worker = new Worker('worker.js?v=' + BUILD);
      this.worker.onmessage = (e) => this.onMessage(e.data);
      this.worker.onerror = (e) => { if (this.ready) this.crashed('Worker: ' + (e.message || e)); else bootError('Worker: ' + (e.message || e)); };
      const tz = -new Date().getTimezoneOffset() / 60;
      this.send({ type: 'boot', build: BUILD, keys: appKeys(), tz_offset: LS.get('app_tz_offset', 7) ?? tz });
      lastKeysJson = JSON.stringify(appKeys());
    },
    send(msg, transfer) { if (!this.worker) throw new Error('Gia sư đang dừng. Bấm "Khởi động lại".'); this.worker.postMessage(msg, transfer || []); },
    // Hết giờ: reject bằng lỗi tiếng Việt và xóa khỏi waits (worker trả muộn thì bỏ qua). timeoutMs truyền riêng được.
    rpc(type, payload, transfer, timeoutMs) {
      const id = ++this.seq; payload.type = type; payload.id = id;
      const ms = Math.max(1000, Number(timeoutMs) || RPC_TIMEOUT[type] || 180000);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          if (!this.waits.delete(id)) return;
          reject(new Error(`Gia sư chưa trả lời sau ${Math.round(ms / 1000)} giây. Kiểm tra mạng rồi thử lại.`));
        }, ms);
        const done = (fn) => (v) => { clearTimeout(timer); fn(v); };
        this.waits.set(id, { resolve: done(resolve), reject: done(reject) });
        try { this.send(payload, transfer); } catch (e) { this.waits.delete(id); clearTimeout(timer); reject(e); }
      });
    },
    update(update, bytes, timeoutMs) { return this.rpc('update', { update, bytes: bytes || null }, bytes ? [bytes.buffer] : [], timeoutMs); },
    http(req, body, timeoutMs) { return this.rpc('http', { req, body: body || null }, body ? [body.buffer] : [], timeoutMs || httpTimeout(req)); },
    call(fn, bytes, arg, timeoutMs) { return this.rpc('call', { fn, bytes: bytes || null, arg: arg || null }, bytes ? [bytes.buffer] : [], timeoutMs || CALL_TIMEOUT[fn]); },
    // Worker chết sau khi đã chạy: hủy mọi lời gọi đang chờ, tự khởi động lại tối đa 2 lần/10 phút, quá thì hỏi người dùng.
    crashes: [],
    crashed(why) {
      console.error('[worker] crashed:', why);
      const err = new Error('Gia sư gặp lỗi và đang khởi động lại. Hãy thử lại sau giây lát.');
      for (const w of this.waits.values()) { try { w.reject(err); } catch (e) { /* bỏ qua */ } }
      this.waits.clear();
      this.ready = false;
      try { this.worker && this.worker.terminate(); } catch (e) { /* bỏ qua */ }
      this.worker = null;
      const now = Date.now();
      this.crashes = this.crashes.filter((t) => now - t < 10 * 60 * 1000);
      if (this.crashes.length < 2) {
        this.crashes.push(now);
        UI.status('đang khởi động lại gia sư…'); toast('Gia sư gặp lỗi, đang khởi động lại…');
        this.start();
        return;
      }
      UI.status('gia sư đang dừng');
      sheet(`<h2>Gia sư gặp lỗi — Khởi động lại</h2>
        <div class="note">Phần xử lý của gia sư đã dừng nhiều lần trong vài phút. Dữ liệu đã lưu trước đó vẫn còn.</div>
        <div class="note" style="opacity:.7;font-size:12px">${esc(String(why || '').slice(0, 300))}</div>
        <button class="btn pri" id="wRestart" style="width:100%;margin-top:10px">🔄 Khởi động lại</button>`, (c) => {
        c.querySelector('#wRestart').onclick = () => { closeSheet(); UI.status('đang khởi động lại gia sư…'); this.start(); };
      });
    },
    onMessage(m) {
      if (m.type === 'progress') { if (m.ms != null) console.log(`[boot] step ${m.step}: ${m.ms} ms`); $('bootBar').style.width = (m.step * 18) + '%'; $('bootText').textContent = m.text; if (!Server.ready) UI.status(m.text.toLowerCase()); return; }
      if (m.type === 'ready') { console.log(`[boot] ready: ${m.ms} ms`); this.ready = true; onReady(m); return; }
      if (m.type === 'fatal') { if (this.ready) this.crashed(m.error); else bootError(m.error); return; }
      if (m.type === 'log') {
        const text = redactSecrets(m.text);
        (m.level === 'error' ? console.error : console.log)('[py]', text);
        const e = text.match(/ - (?:ERROR|CRITICAL) - (.+)$/);
        if (e) Chat.noteError(e[1]);
        return;
      }
      if (m.type === 'chat') { Chat.fromBot(m); return; }
      if (m.type === 'models') { Models.set(m.snapshot); return; }
      if (m.type === 'dirty') return;
      if (m.type === 'bridge') { Bridge.handle(m); return; }
      const w = this.waits.get(m.id);
      if (!w) return;
      this.waits.delete(m.id);
      if (m.error) w.reject(new Error(m.error));
      else if (m.type === 'http_res') w.resolve({ meta: m.meta, body: m.body });
      else if (m.type === 'call_res') w.resolve({ result: m.result, bytes: m.bytes });
      else w.resolve(m.result);
    },
  };

  // ------------------------------------------------- bộ chọn model Gemini (bản sao từ worker / model_registry)
  // Dữ liệu: Server.call('models') lúc ready + message 'models' mỗi khi registry đổi. WebApp đọc qua AppHost.models
  // (inpage.js → window.AppWebView.models). Không chứa API key.
  const Models = {
    snap: LS.get('app_models_snapshot', null),
    okSeen: new Set(),
    set(s) {
      if (!s || !s.categories) return;
      this.snap = s; LS.set('app_models_snapshot', s);
    },
    pick(cat, profile) {
      const c = this.snap && this.snap.categories && this.snap.categories[cat];
      if (!c) return null;
      const l = c[profile] || c[c.default] || c.newest;
      return Array.isArray(l) && l.length ? l.slice() : null;
    },
    info(m) { return (this.snap && this.snap.info && this.snap.info[m]) || null; },
    report(model, ok, status, category, message) {
      if (!model || !Server.ready) return;
      if (ok) { if (this.okSeen.has(model)) return; this.okSeen.add(model); }
      Server.call('models_report', null, { model: String(model), ok: !!ok, status: Number(status) || 0, category: category || '', message: String(message || '').slice(0, 300) }).catch(() => {});
    },
    async refresh() { const r = await Server.call('models_refresh'); if (r && r.result) this.set(r.result); return r && r.result; },
  };

  // ------------------------------------------- bộ đếm lượt gọi AI của WebApp (localStorage app_ai_usage_js) — GĐ6
  // { 'YYYY-MM-DD': { 'tính năng|model': [ok, fail] } }, giữ 14 ngày. Python tự đếm vào bảng app_ai_usage.
  const AIUsageJS = {
    KEY: 'app_ai_usage_js',
    day(ts) { const d = new Date(ts || Date.now()); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); },
    count(feature, model, ok) {
      try {
        const all = LS.get(this.KEY, {}) || {}; const day = this.day();
        const k = String(feature || 'webapp').slice(0, 40) + '|' + String(model || '-').slice(0, 80);
        const row = (all[day] = all[day] || {}); const v = row[k] || [0, 0]; v[ok ? 0 : 1]++; row[k] = v;
        const keep = Object.keys(all).sort().slice(-14); const out = {}; keep.forEach((d) => { out[d] = all[d]; });
        LS.set(this.KEY, out);
      } catch (e) { /* bỏ qua */ }
    },
    rows(days = 7) {
      const all = LS.get(this.KEY, {}) || {}; const since = this.day(Date.now() - (days - 1) * 86400000); const out = [];
      for (const [day, row] of Object.entries(all)) if (day >= since) for (const [k, v] of Object.entries(row)) { const [feature, model] = k.split('|'); out.push({ day, feature, model, ok: v[0] || 0, fail: v[1] || 0, src: 'webapp' }); }
      return out;
    },
  };

  function bootError(err) {
    $('boot').hidden = false; $('bootErr').hidden = false; $('bootErr').textContent = String(err);
    $('bootText').textContent = 'Không khởi động được. Hãy đóng hẳn ứng dụng rồi mở lại.';
  }

  // ----------------------------------------------------------------- store
  const Store = {
    db: null,
    open() {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open('english_ai_tutor_chat', 1);
        req.onupgradeneeded = () => { const s = req.result.createObjectStore('msgs', { keyPath: 'id' }); s.createIndex('date', 'date'); };
        req.onsuccess = () => { this.db = req.result; resolve(); };
        req.onerror = () => reject(req.error);
      });
    },
    put(m) { return new Promise((res) => { const tx = this.db.transaction('msgs', 'readwrite'); tx.objectStore('msgs').put(m); tx.oncomplete = res; tx.onerror = res; }); },
    del(id) { return new Promise((res) => { const tx = this.db.transaction('msgs', 'readwrite'); tx.objectStore('msgs').delete(id); tx.oncomplete = res; tx.onerror = res; }); },
    get(id) { return new Promise((res) => { const r = this.db.transaction('msgs').objectStore('msgs').get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); },
    all() { return new Promise((res) => { const r = this.db.transaction('msgs').objectStore('msgs').index('date').getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); }); },
  };

  // ------------------------------------------------------------- formatting
  const ALLOWED = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', INS: 'u', S: 's', STRIKE: 's', DEL: 's', CODE: 'code', PRE: 'pre', A: 'a', BLOCKQUOTE: 'blockquote', SPAN: 'span', BR: 'br' };
  function sanitizeHtml(src) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(src).replace(/\r/g, '');
    const walk = (node, out) => {
      for (const ch of Array.from(node.childNodes)) {
        if (ch.nodeType === 3) { out.appendChild(document.createTextNode(ch.nodeValue)); continue; }
        if (ch.nodeType !== 1) continue;
        const tag = ALLOWED[ch.tagName];
        if (!tag) { walk(ch, out); continue; }
        const el = document.createElement(tag);
        if (tag === 'a') { const href = ch.getAttribute('href') || ''; if (/^(https?:|mailto:)/i.test(href)) { el.href = href; el.target = '_blank'; el.rel = 'noopener'; } }
        walk(ch, el); out.appendChild(el);
      }
    };
    const frag = document.createDocumentFragment(); walk(tpl.content, frag);
    const div = document.createElement('div'); div.appendChild(frag); return div.innerHTML;
  }
  function markdown(src) {
    // Markdown đơn giản của tin nhắn gia sư (*đậm*, **đậm**, _nghiêng_, `code`, [link](url)).
    let s = esc(src);
    const blocks = [];
    s = s.replace(/```(?:[a-z]*\n)?([\s\S]*?)```/g, (_, c) => { blocks.push('<pre>' + c + '</pre>'); return '\u0000' + (blocks.length - 1) + '\u0000'; });
    s = s.replace(/`([^`\n]+)`/g, (_, c) => { blocks.push('<code>' + c + '</code>'); return '\u0000' + (blocks.length - 1) + '\u0000'; });
    s = s.replace(/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/\*\*([^*\n][^*]*?)\*\*/g, '<b>$1</b>');
    s = s.replace(/\*([^*\n]+)\*/g, '<b>$1</b>');
    s = s.replace(/(^|[\s(>])_([^_\n]+)_(?=[\s.,!?:;)<]|$)/gm, '$1<i>$2</i>');
    s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]);
    return s;
  }
  function formatMsg(text, mode) {
    if (text == null) return '';
    const m = String(mode || '').toLowerCase();
    if (m === 'html') return sanitizeHtml(text);
    if (m === 'markdown' || m === 'markdownv2') return markdown(m === 'markdownv2' ? String(text).replace(/\\([_*\[\]()~`>#+\-=|{}.!])/g, '$1') : text);
    return esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  }
  const timeOf = (d) => new Date((d || Date.now() / 1000) * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const dayOf = (d) => new Date((d || Date.now() / 1000) * 1000).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });

  // -------------------------------------------------------------- audio
  let currentAudio = null;
  function player(blob, opts = {}) {
    const wrap = document.createElement('div'); wrap.className = 'aplayer' + (opts.mini ? ' mini' : '');
    const url = URL.createObjectURL(blob);
    const a = new Audio(); a.preload = 'metadata'; a.src = url;
    const rates = [1, 0.75, 1.25, 1.5];
    let ri = 0;
    const N = opts.mini ? 18 : 34; let seed = (blob.size || 7) % 9973;
    const bars = Array.from({ length: N }, (_, i) => { seed = (seed * 9301 + 49297) % 233280; const r = seed / 233280; return Math.round(22 + 70 * Math.abs(Math.sin(i * 0.55 + r * 3)) * (0.55 + r * 0.45)); });
    wrap.innerHTML = `${opts.title ? `<div class="atitle"><span>🎧</span>${esc(opts.title)}</div>` : ''}<div class="arow"><button class="pb" aria-label="Phát">▶</button><div class="wave">${bars.map((h) => `<i style="height:${h}%"></i>`).join('')}</div><div class="aside"><span class="t">0:00</span>${opts.mini ? '' : '<button class="spd">1x</button>'}</div></div>`;
    const pb = wrap.querySelector('.pb'), wave = wrap.querySelector('.wave'), ticks = [...wave.children], t = wrap.querySelector('.t'), spd = wrap.querySelector('.spd');
    const fmt = (x) => isFinite(x) ? `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}` : '0:00';
    const upd = () => { const p = a.duration ? a.currentTime / a.duration : 0; const k = Math.round(p * N); ticks.forEach((x, i) => x.classList.toggle('on', i < k)); t.textContent = a.currentTime ? fmt(a.currentTime) : fmt(a.duration); };
    a.onloadedmetadata = upd; a.ontimeupdate = upd;
    a.onplay = () => { pb.textContent = '❚❚'; wrap.classList.add('playing'); }; a.onpause = () => { pb.textContent = '▶'; wrap.classList.remove('playing'); };
    a.onended = () => { pb.textContent = '▶'; wrap.classList.remove('playing'); a.currentTime = 0; upd(); };
    pb.onclick = () => { if (a.paused) { if (currentAudio && currentAudio !== a) currentAudio.pause(); currentAudio = a; a.play().catch((e) => toast('Không phát được audio: ' + e.message)); } else a.pause(); };
    if (spd) spd.onclick = () => { ri = (ri + 1) % rates.length; a.playbackRate = rates[ri]; spd.textContent = rates[ri] + 'x'; };
    wave.onclick = (e) => { const r = wave.getBoundingClientRect(); if (a.duration) a.currentTime = ((e.clientX - r.left) / r.width) * a.duration; };
    return wrap;
  }

  // Buttons that are part of an ongoing activity (answers, audio, flashcard grading):
  // an interstitial must never interrupt them.
  // "Học hôm nay" mở thẳng Bài học AI (trước đây phải qua màn trung gian 👑 VIP).
  const LESSON_URL = '/webapp/hoc-homnay?tab=today';
  // 07/12/2026 (đợt 24): bốn kỹ năng mở TRANG RIÊNG (WebApp) thay vì menu chat → nút Back lùi từng bước đúng mục trước.
  // Mọi đường vào (thẻ Học tập, Trang chủ, kế hoạch hôm nay `tile:menu:*`, nút trong tin cũ ở Kho bài) đều đi qua Chat.tile / Chat.press / AppHost.openTile.
  const SKILL_PAGES = { 'menu:speaking': ['/webapp/speaking', '🎤 Luyện nói'], 'menu:listening': ['/webapp/listening', '🎧 Luyện nghe'],
    'menu:writing': ['/webapp/writing', '✍️ Luyện viết'], 'menu:quiz': ['/webapp/quiz', '📝 Kiểm tra'],
    // Đã bỏ mục "Chat với gia sư" và "Đóng vai" riêng: "Gặp giáo viên" có sẵn tab Hỏi gia sư / Tình huống / Chat → lối cũ dẫn về đó
    'menu:chat': ['/webapp/vip?teacher=1&tab=chat', '👩‍🏫 Gặp giáo viên'], 'menu:roleplay': ['/webapp/vip?teacher=1&tab=roleplay', '👩‍🏫 Gặp giáo viên'] };
  const IN_ACTIVITY = /^(quizanswer:|listening:(ans|question|replay|transcript):|rv:(show|ok|hint|no):|vocab:(answer|audio):|grammar:(answer|audio):|v6:(g|show|audio|listaudio|pt|pc)\b|speak:(retry|voicehelp)|chat:tts)/;
  const ads = () => window.Ads;

  // ------------------------------------------------------------- model/feed
  // Every bot message is kept (IndexedDB) for the library. The "Bài học" screen shows the
  // current activity: the messages produced since the learner's last navigation.
  const isMainMenu = (m) => {
    const kb = m && m.reply_markup && m.reply_markup.inline_keyboard; if (!kb) return false;
    const cbs = kb.flat().map((b) => b.callback_data || '');
    return ['menu:vocab', 'menu:grammar', 'menu:listening', 'menu:quiz'].every((c) => cbs.includes(c));
  };
  const plainText = (m) => String((m.kind === 'text' ? m.text : m.caption) || '').replace(/<[^>]+>/g, '').replace(/\*\*|[*_`]/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const niceTitle = (m) => {
    const raw = (m.kind === 'text' ? m.text : m.caption) || '';
    const first = formatMsg(raw, m.parse_mode).split('\n').find((x) => Pretty.text(x).trim());
    if (!first) return { emo: { audio: '🎧', voice: '🔊', photo: '🖼️', document: '📎' }[m.kind] || '📄', title: titleOf(m) };
    const T = Pretty.parseTitle(first);
    return { emo: T.emo, title: (T.title || titleOf(m)) + (T.sub ? ' · ' + T.sub : '') };
  };
  const titleOf = (m) => {
    const t = (plainText(m).split('\n').find((x) => x.trim()) || '').trim();
    if (t) return t.slice(0, 90);
    return { audio: '🎧 Audio bài học', voice: '🔊 Giọng đọc', photo: '🖼️ Hình ảnh', document: '📎 Tệp' }[m.kind] || 'Tin nhắn';
  };

  const Chat = {
    msgs: [], byId: new Map(), screen: [], awaiting: 0, cbWait: new Map(), unseen: [], edited: new Set(), seq: 0, outputs: 0, errs: [], lastUpdate: null,
    noteError(text) {
      if (!this.awaiting) return;
      this.errs.push(String(text).replace(/^\[[^\]]+\]\s*/, '').replace(/^[\w -]*(callback )?failed[^:]*:\s*/i, ''));
    },
    async load() {
      this.msgs = await Store.all();
      this.msgs.sort((a, b) => (a.date - b.date) || (String(a.id) < String(b.id) ? -1 : 1));
      for (const m of this.msgs) this.byId.set(m.id, m);
      this.screen = LS.get('app_screen', []).filter((id) => this.byId.has(id));
      this.unseen = LS.get('app_unseen', []).filter((id) => this.byId.has(id));
    },
    save() { LS.set('app_screen', this.screen.slice(-40)); LS.set('app_unseen', this.unseen.slice(-10)); },
    async add(m) { this.msgs.push(m); this.byId.set(m.id, m); await Store.put(m); },
    place(msg) {
      if (this.awaiting && (msg.kind === 'audio' || msg.kind === 'voice') && Pretty.isCaptionOnly(msg)) Lesson.autoplay = msg.id;
      if (this.awaiting) {
        if (!this.screen.includes(msg.id)) this.screen.push(msg.id);
        this.save(); Lesson.render(msg.id);
        if (UI.view !== 'lesson' && !WebApp.isOpen()) UI.show('lesson');
      } else if (UI.view === 'lesson' && !WebApp.isOpen()) {
        if (!this.screen.includes(msg.id)) this.screen.push(msg.id);
        this.save(); Lesson.render(msg.id);
      } else {
        // Sent by the bot on its own (daily 6000-word list, review reminder…): goes to the inbox.
        if (!this.unseen.includes(msg.id)) this.unseen.push(msg.id);
        this.save(); $('lessonDot').hidden = false; Home.renderInbox();
      }
    },
    async fromBot(ev) {
      if (ev.op === 'send' || ev.op === 'edit') { this.outputs++; Lesson.error = null; }
      if (ev.op === 'send' || (ev.op === 'edit' && !this.byId.has(ev.msg.id))) {
        const msg = { ...ev.msg, from: 'bot', run: this.awaiting ? this.seq : undefined };
        if (ev.bytes && ev.bytes.length) msg.blob = new Blob([ev.bytes], { type: ev.msg.mime || 'application/octet-stream' });
        await this.add(msg);
        if (ads()) ads().observe(msg);
        if (isMainMenu(msg)) { this.toHome(); return; }
        this.place(msg);
      } else if (ev.op === 'edit') {
        const old = this.byId.get(ev.msg.id) || {};
        const msg = { ...old, ...ev.msg, from: 'bot', blob: old.blob, run: this.awaiting ? this.seq : old.run };
        this.edited.add(msg.id);
        this.byId.set(msg.id, msg); const i = this.msgs.findIndex((x) => x.id === msg.id); if (i >= 0) this.msgs[i] = msg;
        await Store.put(msg);
        if (ads()) ads().observe(msg);
        if (isMainMenu(msg)) { this.screen = this.screen.filter((x) => x !== msg.id); this.save(); this.toHome(); return; }
        if (this.screen.includes(msg.id)) Lesson.replace(msg);
        else this.place(msg);
      } else if (ev.op === 'delete') {
        this.byId.delete(ev.id); this.msgs = this.msgs.filter((x) => x.id !== ev.id); await Store.del(ev.id);
        this.screen = this.screen.filter((x) => x !== ev.id); this.unseen = this.unseen.filter((x) => x !== ev.id); this.save();
        const el = document.querySelector(`[data-id="${ev.id}"]`); if (el) el.remove();
      } else if (ev.op === 'cb_answer') {
        const btn = this.cbWait.get(ev.cb_id); if (btn) btn.classList.remove('busy');
        if (ev.alert && ev.text) this.outputs++;
        if (ev.text) { (window.__cbTexts = window.__cbTexts || []).push(ev.text); if (ev.alert) alertBox(ev.text); else UI.flash(ev.text); }
      }
    },
    toHome() { if (this.awaiting || UI.view === 'lesson') UI.show('home'); Home.refresh(); },
    async run(update, opts = {}) {
      if (!this.awaiting) { this.seq++; this.outputs = 0; this.errs = []; }
      this.lastUpdate = { update, bytes: opts.bytes ? opts.bytes.slice() : null };
      Lesson.error = null;
      this.awaiting++; Lesson.render(); UI.status('Gia sư đang soạn bài…');
      try {
        const r = await Server.update(update, opts.bytes);
        window.__lastRun = r;
        if (r && r.ok === false) this.errs.push(r.error || 'Lỗi xử lý');
      } catch (e) { this.errs.push(e.message || String(e)); }
      finally {
        this.awaiting = Math.max(0, this.awaiting - 1);
        if (!this.awaiting) {
          UI.status('');
          // Gia sư gặp lỗi mà không trả lời gì: hiện thẻ lỗi dễ hiểu + nút Thử lại
          if (!this.outputs && this.errs.length) { Lesson.error = { text: this.errs[this.errs.length - 1], last: this.lastUpdate }; if (UI.view !== 'lesson') UI.show('lesson'); }
          else if (!this.outputs && (update.kind === 'message' || update.kind === 'voice') && !String(update.text || '').startsWith('/')) Lesson.error = { info: true, voice: update.kind === 'voice' };
          if (/lichtu|guitu|v6:p|notif/.test(update.data || update.text || '')) Notify.refresh();
        }
        Lesson.render();
      }
    },
    retry(last) {
      if (!last) return;
      const u = { ...last.update };
      if (u.cb_id) u.cb_id = 'cb' + Date.now();
      return this.run(u, { bytes: last.bytes });
    },
    /** Home tile = the bot's main-menu button. */
    async tile(data) {
      if (ads()) await ads().beforeAction('nav');
      if (data === 'menu:lesson') { WebApp.open(LESSON_URL, '📚 Bài học AI'); return; }
      if (SKILL_PAGES[data]) { WebApp.open(SKILL_PAGES[data][0], SKILL_PAGES[data][1]); return; }
      this.screen = []; this.save(); UI.show('lesson');
      await this.run({ kind: 'tile', data, cb_id: 'cb' + Date.now() });
    },
    async command(cmd) {
      if (ads()) await ads().beforeAction('nav');
      this.screen = []; this.save(); UI.show('lesson');
      await this.run({ kind: 'message', text: cmd });
    },
    async press(m, b, btn) {
      if (b.url) { openExternal(b.url); return; }
      if (b.web_app) { if (ads()) await ads().beforeAction('nav'); WebApp.open(b.web_app, b.text); return; }
      if (b.callback_data == null) return;
      if (ads()) await ads().beforeAction(IN_ACTIVITY.test(b.callback_data) ? 'answer' : 'nav');
      if (b.callback_data === 'menu:lesson') { WebApp.open(LESSON_URL, '📚 Bài học AI'); return; }
      if (SKILL_PAGES[b.callback_data]) { WebApp.open(SKILL_PAGES[b.callback_data][0], SKILL_PAGES[b.callback_data][1]); return; }
      if (b.callback_data === 'menu:home') { UI.show('home'); }
      else {
        const at = this.screen.indexOf(m.id);
        this.screen = at >= 0 ? this.screen.slice(at) : [m.id];
        this.save(); if (UI.view !== 'lesson') UI.show('lesson');
      }
      const cb = 'cb' + Date.now() + Math.random().toString(36).slice(2, 6);
      const nav = !IN_ACTIVITY.test(b.callback_data);
      this.edited.delete(m.id);
      btn.classList.add('busy'); this.cbWait.set(cb, btn);
      await this.run({ kind: 'callback', data: b.callback_data, message_id: m.id, cb_id: cb });
      btn.classList.remove('busy'); this.cbWait.delete(cb);
      // Chuyển sang màn khác: bỏ màn cũ khỏi trang (vẫn còn trong Kho bài)
      if (nav && !this.edited.has(m.id) && this.screen.length > 1 && this.screen[this.screen.length - 1] !== m.id) {
        this.screen = this.screen.filter((x) => x !== m.id); this.save(); Lesson.render();
      }
    },
    async sendText(text) {
      text = String(text || '').trim(); if (!text) return;
      if (ads()) await ads().beforeAction(text.startsWith('/') ? 'nav' : 'answer');
      if (text.startsWith('/')) { await this.command(text); return; }
      const m = { id: 'u' + Date.now(), from: 'me', kind: 'text', text, date: Date.now() / 1000 };
      await this.add(m); this.screen.push(m.id); this.save(); UI.show('lesson'); Lesson.render(m.id);
      await this.run({ kind: 'message', text });
    },
    async sendVoice(wav, seconds) {
      Answer.open = false;
      const m = { id: 'u' + Date.now(), from: 'me', kind: 'voice', blob: new Blob([wav], { type: 'audio/wav' }), date: Date.now() / 1000, duration: seconds };
      await this.add(m); this.screen.push(m.id); this.save(); UI.show('lesson'); Lesson.render(m.id);
      UI.status('Gia sư đang nghe bạn nói…');
      await this.run({ kind: 'voice', duration: Math.round(seconds) }, { bytes: new Uint8Array(wav) });
    },
    openMessage(id) {
      this.screen = [id]; this.unseen = this.unseen.filter((x) => x !== id); this.save();
      $('lessonDot').hidden = !this.unseen.length;
      UI.show('lesson'); Lesson.render(); $('vLesson').scrollTop = 0;
    },
  };

  // --------------------------------------------------------------- lesson view
  // Không hiển thị dạng chat: tin mới nhất của bot thành một màn học (Pretty.full);
  // phần trước thu gọn thành một dòng, audio thành trình phát, câu trả lời của bạn thành nhãn nhỏ.
  const TIPS = ['Mẹo: nói to câu ví dụ giúp nhớ từ lâu hơn.', 'Mẹo: ôn lại đúng lúc sắp quên là cách nhớ nhanh nhất.', 'Mẹo: đừng sợ sai – gia sư sẽ sửa cho bạn.',
    'Mẹo: học 15 phút mỗi ngày tốt hơn 2 giờ mỗi tuần.', 'Mẹo: nghe lại bài 2–3 lần trước khi xem transcript.'];
  const Lesson = {
    ctx: null, wants: false, quiet: false, autoplay: null,
    context() {
      return this.ctx || (this.ctx = { format: formatMsg, press: (m, b, el) => Chat.press(m, b, el), player: (blob, title) => player(blob, { title }), zoom });
    },
    meChip(m) {
      const d = document.createElement('div'); d.className = 'mine'; d.dataset.id = m.id;
      if (m.kind === 'voice' && m.blob) { d.innerHTML = '<span class="ml">🎤 Bạn đã nói</span>'; const p = player(m.blob, { mini: true }); d.appendChild(p); }
      else d.innerHTML = `<span class="ml">Bạn trả lời</span><span class="mt">${esc(m.text)}</span>`;
      return d;
    },
    audioCard(m) {
      const d = document.createElement('div'); d.className = 'pcard-audio'; d.dataset.id = m.id;
      d.appendChild(player(m.blob, { title: Pretty.audioTitle(m) || (m.kind === 'voice' ? 'Nghe mẫu' : 'Audio bài học') }));
      return d;
    },
    collapsed(m) {
      const d = document.createElement('div'); d.className = 'pold'; d.dataset.id = m.id;
      const s = Pretty.summary(m, this.context());
      s.onclick = () => { const f = Pretty.full(m, this.context()); f.el.classList.add('expanded'); d.replaceWith(f.el); f.el.dataset.id = m.id; };
      d.appendChild(s);
      if (m.blob && (m.kind === 'audio' || m.kind === 'voice')) d.appendChild(player(m.blob, { title: Pretty.audioTitle(m) || 'Audio bài học' }));
      return d;
    },
    render(focusId) {
      const box = $('screen'); box.innerHTML = '';
      const items = Chat.screen.map((id) => Chat.byId.get(id)).filter(Boolean);
      let focus = -1;
      items.forEach((m, i) => { if (m.from !== 'me' && !Pretty.isCaptionOnly(m) && ((m.kind === 'text' ? m.text : m.caption) || m.kind === 'photo')) focus = i; });
      let info = null;
      const lastBot = [...items].reverse().find((m) => m.from !== 'me');
      const curRun = lastBot && lastBot.run;
      let title = '';
      items.forEach((m, i) => {
        let node;
        if (i > focus && info && m.from !== 'me' && Pretty.isCaptionOnly(m) && m.blob) {
          // Âm thanh vừa tạo cho màn hiện tại: đặt ngay trong màn, trước các nút
          const a = this.audioCard(m); const at = info.el.querySelector('.choices,.segs,.pacts,.pgrid,.pnav');
          if (at) at.before(a); else info.el.appendChild(a);
          if (this.autoplay === m.id) { this.autoplay = null; const pb = a.querySelector('.pb'); setTimeout(() => pb && pb.click(), 120); }
          return;
        }
        if (m.from === 'me') node = this.meChip(m);
        else if (i === focus) { info = Pretty.full(m, this.context()); node = info.el; node.dataset.id = m.id; node.classList.add('focus'); if (info.title) title = info.title; }
        else if (curRun != null && m.run === curRun && !Pretty.isCaptionOnly(m)) {
          // Cùng một lượt trả lời của gia sư (vd. nội dung bài + câu tự kiểm tra): hiện đầy đủ, không thu gọn
          const f = Pretty.full(m, this.context()); node = f.el; node.dataset.id = m.id; if (f.title) title = f.title;
        }
        else if (Pretty.isCaptionOnly(m) && m.blob) node = this.audioCard(m);
        else node = this.collapsed(m);
        box.appendChild(node);
      });
      if (this.error && !Chat.awaiting) box.appendChild(this.errorCard(this.error));
      if (info && !Chat.awaiting) {
        const rl = document.createElement('button'); rl.className = 'repline'; rl.textContent = '🚩 Báo cáo nội dung AI không phù hợp';
        rl.onclick = () => Report.open('lesson'); box.appendChild(rl);
      }
      if (Chat.awaiting) {
        const sk = document.createElement('div'); sk.className = 'thinking';
        sk.innerHTML = `<div class="orb"><i></i><i></i><i></i></div><b>${esc($('status').textContent || 'Gia sư đang chuẩn bị…')}</b><span class="muted">${esc(TIPS[Math.floor(Date.now() / 7000) % TIPS.length])}</span>`;
        box.appendChild(sk);
      }
      $('empty').hidden = !!(items.length || Chat.awaiting || this.error);
      if (UI.view === 'lesson') {
        $('viewTitle').textContent = title || (this.error ? (this.error.info ? 'Bài học' : 'Chưa làm được') : 'Bài học');
        const pr = $('topProg'); pr.hidden = !(info && info.prog);
        if (info && info.prog) pr.firstElementChild.style.width = Math.round(info.prog.cur / Math.max(1, info.prog.total) * 100) + '%';
      }
      this.wants = !!(info && info.wantsInput) || (!info && !Chat.awaiting && items.length > 0);
      this.quiet = !!(info && (info.menu || info.choices));
      Answer.sync();
      const target = focusId != null ? box.querySelector(`[data-id="${CSS.escape(String(focusId))}"]`) : null;
      const errEl = box.querySelector('.perr');
      const goal = errEl || (info && info.el) || target;
      if (Chat.awaiting && !focusId) requestAnimationFrame(() => { const v = $('vLesson'); v.scrollTo({ top: v.scrollHeight, behavior: 'smooth' }); });
      else if (goal) requestAnimationFrame(() => { const v = $('vLesson'); v.scrollTo({ top: Math.max(0, goal.offsetTop - 8), behavior: 'smooth' }); });
    },
    replace(m) { this.render(m.id); },
    error: null,
    infoCard(err) {
      // Bước hiện tại không nhận câu trả lời gõ/nói: giải thích và chỉ đường
      const focus = document.querySelector('#screen .pscreen.focus');
      const speak = focus && focus.dataset.theme === 'pink';
      const d = document.createElement('div'); d.className = 'perr info';
      d.innerHTML = `<div class="pe-ico">💡</div><b>Gia sư không chấm câu trả lời ở bước này</b>
        <p>${speak && !err.voice ? 'Bài nói được chấm bằng giọng: bấm ✍️ rồi giữ nút 🎙️ để ghi âm câu trả lời.' : 'Hãy chọn một nút trong bài. Muốn trò chuyện tự do bằng tiếng Anh, mở Gặp giáo viên hoặc Hội thoại Live.'}</p>
        <div class="pe-act"><button class="pbtn primary pe-chat"><span class="bi">💬</span><span>Gặp giáo viên</span></button><button class="pbtn pe-live"><span class="bi">🎙️</span><span class="bl">Hội thoại Live</span></button></div>`;
      d.querySelector('.pe-chat').onclick = () => { this.error = null; WebApp.open(SKILL_PAGES['menu:chat'][0], SKILL_PAGES['menu:chat'][1]); };
      d.querySelector('.pe-live').onclick = () => { this.error = null; WebApp.open('/webapp/voice', 'Hội thoại Live'); };
      return d;
    },
    errorCard(err) {
      if (err.info) return this.infoCard(err);
      const t = String(err.text || '').replace(/(AIza[0-9A-Za-z_\-]{8,}|AQ\.[0-9A-Za-z_\-.]{8,})/g, '[API key]').replace(/([?&]key=)[^&\s"']+/g, '$1[API key]');
      let why = 'Gia sư gặp lỗi khi xử lý. Bấm Thử lại; nếu vẫn lỗi, hãy chụp màn hình này gửi người phát triển.';
      let key = false;
      if (/429|quota|RESOURCE_EXHAUSTED|rate.?limit|hết lượt/i.test(t)) why = 'API key đang chạm giới hạn sử dụng. Nếu vừa dùng liên tục: đợi khoảng 1 phút rồi thử lại. Nếu đã dùng nhiều trong ngày: lượt được làm mới vào khoảng 14–15 giờ (giờ Việt Nam). Thêm key chỉ có tác dụng khi key đó được tạo ở một dự án (project) khác.';
      else if (/quá tải|overloaded|503|UNAVAILABLE|high demand/i.test(t)) why = 'Máy chủ AI của Google đang quá tải (lỗi phía Google, không phải do key). App đã tự chuyển sang model khác nhưng vẫn chưa được, đợi 1–2 phút rồi bấm Thử lại.';
      else if (/api.?key|API_KEY|401|403|PERMISSION|not valid|invalid.*key|chưa có key|thiếu key/i.test(t)) { why = 'API key chưa đúng hoặc chưa được nhập.'; key = true; }
      else if (/fetch|network|mạng|timed? ?out|timeout|ECONN|offline|connection/i.test(t)) why = 'Không kết nối được tới Google. Kiểm tra Internet rồi thử lại.';
      else if (/không tìm được|no unique|unique|empty|rỗng|json|parse|trùng/i.test(t)) why = 'AI trả về nội dung chưa dùng được (có thể trùng bài cũ). Bấm Thử lại để tạo bài khác.';
      const d = document.createElement('div'); d.className = 'perr';
      d.innerHTML = `<div class="pe-ico">😕</div><b>Chưa làm được việc này</b><p>${esc(why)}</p><details><summary>Chi tiết lỗi</summary><code>${esc(t.slice(0, 400))}</code></details>
        <div class="pe-act"><button class="pbtn primary pe-retry"><span class="bi">↻</span><span>Thử lại</span></button>${key ? '<button class="pbtn pe-key"><span class="bi">🔑</span><span class="bl">Nhập API key</span></button><button class="pbtn pe-how"><span class="bi">📖</span><span class="bl">Cách lấy key</span></button>' : ''}</div>`;
      d.querySelector('.pe-retry').onclick = () => { this.error = null; Chat.retry(err.last); };
      const k = d.querySelector('.pe-key'); if (k) k.onclick = () => KeySheet.open();
      const h = d.querySelector('.pe-how'); if (h) h.onclick = () => openGuide('key');
      return d;
    },
  };

  // Ô trả lời: không có thanh chat cố định. Tự mở khi bài cần bạn viết/nói; còn lại là nút nổi.
  const Answer = {
    open: false,
    sync() {
      const inLesson = UI.view === 'lesson';
      const show = inLesson && (this.open || Lesson.wants) && !Chat.awaiting;
      $('composer').hidden = !show;
      $('fab').hidden = !inLesson || show || Chat.awaiting || Lesson.quiet;
      document.body.classList.toggle('answering', show);
      const f = document.querySelector('#screen .pscreen.focus');
      const speak = !!(f && f.dataset.theme === 'pink');
      $('ansLabel').textContent = Lesson.wants ? (speak ? 'Đến lượt bạn nói: giữ 🎙️ để ghi âm câu trả lời' : 'Đến lượt bạn: viết hoặc giữ 🎙️ để nói') : 'Trả lời gia sư, hoặc gõ lệnh như /quiz';
      $('composer').classList.toggle('speak', speak && Lesson.wants);
    },
    show() { this.open = true; this.sync(); setTimeout(() => $('input').focus(), 50); },
    hide() { this.open = false; Lesson.wants = false; $('input').blur(); this.sync(); },
  };

  // ----------------------------------------------------------------- home view
  // Số liệu thật từ CSDL trên máy (Server.call('dashboard') + Server.call('insights')), giữ bản gần nhất cho các màn khác.
  const Data = {
    dash: null, ins: null,
    async load() {
      if (!Server.ready) return this;
      const [d, i] = await Promise.all([Server.call('dashboard').then((r) => r.result).catch(() => null), Server.call('insights').then((r) => r.result).catch(() => null)]);
      if (d) this.dash = d; if (i) this.ins = i;
      return this;
    },
  };
  const nf = (n) => (Number(n) || 0).toLocaleString('vi-VN');
  const firstLetter = (s) => (String(s || 'B').trim()[0] || 'B').toUpperCase();

  const Home = {
    async refresh() {
      const name = appKeys().first_name || 'bạn';
      const h = new Date().getHours();
      $('hello').textContent = `${h < 11 ? 'Chào buổi sáng' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'}, ${name}`;
      $('avatarInitial').textContent = firstLetter(name);
      $('today').textContent = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' });
      this.renderInbox(); this.renderResume();
      renderKeyBanners();
      if (!Server.ready) return;
      try {
        await Data.load();
        const d = Data.dash; if (!d) return;
        const lvl = d.level || 'A1', tgt = d.target_level || 'B1';
        $('levelBadge').textContent = `${lvl} → ${tgt}`;
        $('stStreak').textContent = d.streak || 0;
        const v6 = d.v6 || {};
        $('stWords').textContent = nf((d.vocab_count || 0) + (v6.started || 0));
        const rv = (d.due && d.due.total) || 0;
        $('ctaReview').hidden = !rv; $('reviewTitle').textContent = `Ôn tập ngay · ${rv} mục đến hạn`;
        // Nút chính đổi chữ theo bài học hôm nay (lesson_history): chưa học / đang học dở / đã xong.
        const tl = Data.ins && Data.ins.today_lesson;
        $('ctaToday').querySelector('span').textContent = !tl ? 'BẮT ĐẦU HỌC' : tl.status === 'completed' ? 'HỌC THÊM' : 'TIẾP TỤC HỌC';
      } catch (e) { console.warn('dashboard', e); }
      LearnHub.refreshEntries().catch((e) => console.warn('learning hub', e));   // CTA theo Kế hoạch hôm nay + ôn tập tổng hợp
    },
    renderInbox() {
      const box = $('inbox');
      const items = Chat.unseen.map((id) => Chat.byId.get(id)).filter(Boolean).slice(-3).reverse();
      $('lessonDot').hidden = !Chat.unseen.length;
      if (!items.length) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="inbox"><h4>🔔 Gia sư vừa gửi cho bạn</h4></div>';
      for (const m of items) {
        const it = document.createElement('div'); it.className = 'it';
        const T = niceTitle(m);
        it.innerHTML = `<span>${esc((T.emo ? T.emo + ' ' : '') + T.title)}</span><small class="muted">${esc(timeOf(m.date))}</small>`;
        it.onclick = () => Chat.openMessage(m.id);
        box.firstChild.appendChild(it);
      }
    },
    renderResume() {
      const cards = Chat.screen.map((id) => Chat.byId.get(id)).filter((m) => m && m.from !== 'me');
      const head = cards.find((m) => m.kind === 'text') || cards[0];
      const t = head ? niceTitle(head) : null;
      for (const [btn, sub] of [['ctaResume', 'resumeSub'], ['learnResume', 'learnResumeSub']]) {
        $(btn).hidden = !head;
        if (t) $(sub).textContent = (t.emo ? t.emo + ' ' : '') + t.title;
      }
    },
  };

  // -------------------------------------------------------------- hubs
  const Hubs = {
    async refreshLearn() {
      Home.renderResume();
      const n = Library.items({ limit: 9999 }).length;
      $('libCountSub').textContent = n ? `${nf(n)} màn học đã lưu · tìm, lọc theo kỹ năng và ngày` : 'Mọi màn học đã qua sẽ được lưu ở đây để học lại';
      if (window.AppPro) window.AppPro.paintBadges();
    },
    // Số liệu Từ vựng cho bảng Từ vựng (mở từ Trang chủ → Luyện nhanh → Từ vựng).
    // 07/12/2026 (đợt 23): Học tập không còn thẻ "Từ vựng mỗi ngày" / "Lộ trình mỗi ngày".
    vocabStat(v6) {
      const quota = v6.quota || v6.goal || 20, learned = Math.min(v6.learned_today || 0, quota), due = v6.due || 0, day = v6.plan_day || 1;
      return { quota, learned, due, day, done: learned >= quota };
    },
    // Bảng "Từ vựng": một chỗ cho mọi thứ về từ vựng (thay thẻ 6000 từ + ô Từ vựng ở Luyện kỹ năng + ô Từ vựng ở Trang chủ).
    async vocabSheet() {
      if (Server.ready && !Data.dash) { try { await Data.load(); } catch (_) {} }
      const s = this.vocabStat((Data.dash && Data.dash.v6) || {});
      const step = (n, act, icon, k, title, sub, badge) => `<button class="vh-step" ${act}><span class="vh-no">${n}</span><span class="ri" style="--k:${k}">${ico(icon)}</span><span class="rt"><b>${title}</b><small>${sub}</small></span>${badge ? `<span class="vh-badge">${badge}</span>` : `<svg class="ic chev"><use href="#i-chev"/></svg>`}</button>`;
      const tool = (act, icon, label) => `<button class="chip-btn" ${act}>${ico(icon, 'sm')}${label}</button>`;
      sheet(`<div class="vh-head"><span class="ri lg" style="--k:var(--k-vocab)">${ico('i-brain')}</span><span class="rt"><h2>Từ vựng</h2><small>Lộ trình 6000 từ giao tiếp · ngày ${s.day}/300</small></span></div>
        <div class="vh-stats"><div><b>${s.learned}/${s.quota}</b><span>từ mới hôm nay</span></div><div><b>${nf(s.due)}</b><span>từ cần ôn</span></div><div><b>${s.day}</b><span>ngày / 300</span></div></div>
        <div class="vh-cap">Mỗi ngày đi đủ 3 bước để nhớ lâu</div>
        <div class="vh-steps">
          ${step(1, 'data-vh="review"', 'i-review', 'var(--c-warning)', 'Ôn từ đến hạn', s.due ? 'Ôn đúng lúc sắp quên, chỉ vài phút' : 'Chưa có từ đến hạn – tuyệt!', s.due ? nf(s.due) : '')}
          ${step(2, 'data-vh="learn"', 'i-play', 'var(--k-vocab)', 'Học từ mới', s.done ? 'Đã đủ từ mới hôm nay · có thể học trước' : `Còn ${s.quota - s.learned} từ theo chủ đề, có Mindmap`, '')}
          ${step(3, 'data-vh="tutor"', 'i-chat', 'var(--k-ai)', 'Dùng từ cùng gia sư', 'Gia sư chọn từ theo tình huống, bạn đặt câu và được sửa', '')}
        </div>
        <div class="vh-cap">Công cụ</div>
        <div class="vh-tools">
          ${tool('data-vh="mindmap"', 'i-map', 'Mindmap')}${tool('data-vh="topics"', 'i-book-ab', '30 chủ đề')}
          ${tool('data-vh="more"', 'i-sliders', 'Công cụ luyện')}${tool('data-vh="list"', 'i-calendar', 'Từ hôm nay')}
        </div>
        <button class="btn wide" id="vhClose">Đóng</button>`, (c) => {
        const URL6 = { review: '#/review', learn: '#/learn', mindmap: '#/mindmap', topics: '#/topics', more: '#/more' };
        c.querySelector('#vhClose').onclick = closeSheet;
        c.querySelectorAll('[data-vh]').forEach((b) => { b.onclick = async () => {
          const k = b.dataset.vh; closeSheet();
          if (k === 'tutor') Chat.tile('menu:vocab');
          else if (k === 'list') Chat.command('/tumoi');
          else { if (ads()) await ads().beforeAction('nav'); WebApp.open('/webapp/tu6000/' + URL6[k]); }
        }; });
      });
    },
  };

  // -------------------------------------------------------------- progress view (dữ liệu thật, không tự chế điểm)
  const SKILLS = [['speaking', 'Nói', 'i-mic', '--k-speak'], ['listening', 'Nghe', 'i-headphones', '--k-listen'], ['grammar', 'Ngữ pháp', 'i-grammar', '--k-grammar'],
    ['vocabulary', 'Từ vựng', 'i-brain', '--k-vocab'], ['writing', 'Viết', 'i-pen', '--k-write']];
  const ACT_LABEL = { lessons: 'Bài học', vocabulary: 'Lượt ôn từ vựng', grammar: 'Lượt ôn ngữ pháp', listening: 'Bài nghe hoàn thành', speaking: 'Lượt nói được chấm', writing: 'Bài viết được chấm', mistakes: 'Lỗi mới ghi nhận' };
  const SKILL_VI = { grammar: 'Ngữ pháp', grammar_accuracy: 'Ngữ pháp', vocabulary: 'Từ vựng', pronunciation: 'Phát âm', listening: 'Nghe', speaking: 'Nói', fluency: 'Lưu loát', writing: 'Viết', spelling: 'Chính tả', other: 'Khác' };
  const ico = (id, cls) => `<svg class="ic${cls ? ' ' + cls : ''}"><use href="#${id}"/></svg>`;
  const Progress = {
    async render() {
      const box = $('progressBody');
      if (!Server.ready) { box.innerHTML = `<div class="empty"><div class="empty-ico">${ico('i-progress')}</div><b>Đang khởi động gia sư…</b><div class="muted">Số liệu sẽ hiện sau vài giây.</div></div>`; setTimeout(() => { if (UI.view === 'progress') this.render(); }, 1500); return; }
      await Data.load();
      const d = Data.dash || {}; const ins = Data.ins || {}; const v6 = d.v6 || {};
      const due = ((d.due && d.due.total) || 0) + (v6.due || 0);
      const words = (d.vocab_count || 0) + (v6.started || 0);
      // A. Tổng quan: khối nổi bật với 3 chỉ số chính + trình độ → mục tiêu; các chỉ số phụ ở thẻ dưới
      let html = `<section class="pg-card pg-hero"><h3>${ico('i-trend')}Tổng quan</h3>
        <div class="pg-kpi">
          <div><b>${nf(d.streak)}</b><span>ngày học liên tiếp</span></div>
          <div><b>${nf(words)}</b><span>từ vựng đã học</span></div>
          <div><b>${nf(due)}</b><span>mục cần ôn</span></div>
        </div>
        <div class="lvl-line"><span class="muted small">Trình độ</span><span class="lv">${esc(d.level || 'A1')}</span><span class="arrow"></span><span class="muted small">Mục tiêu</span><span class="lv">${esc(d.target_level || 'B1')}</span></div>
      </section>
      <section class="pg-card"><div class="pg-grid">
          <div><b>${nf(d.sessions)}</b><span>buổi học</span></div>
          <div><b>${nf(ins.week && ins.week.active_days)}</b><span>ngày học / 7 ngày</span></div>
          <div><b>${nf(d.mistakes)}</b><span>lỗi AI ghi nhớ</span></div>
        </div></section>
      <div id="pgHub" class="pg-hub" aria-live="polite"><section class="pg-card"><div class="pg-empty">${ico('i-clock')}<span>Đang tải kế hoạch, ôn tập và hồ sơ năng lực…</span></div></section></div>`;
      // B. Năng lực theo kỹ năng (thang 0–10 của gia sư)
      const scored = SKILLS.filter(([k]) => Number(d[k]) > 0);
      let skHtml = `<section class="pg-card"><h3>${ico('i-target')}Năng lực theo kỹ năng</h3>`;
      if (scored.length) {
        skHtml += SKILLS.map(([k, label, ic, kv]) => { const v = Math.max(0, Math.min(10, Number(d[k]) || 0)); return `<div class="skbar" style="--k:var(${kv})"><span class="nm">${ico(ic)}${label}</span><span class="tr"><i style="width:${v * 10}%"></i></span><span class="vl">${v ? v.toFixed(1) : '–'}</span></div>`; }).join('');
        skHtml += `<p class="pg-note">Điểm trên thang 10 do gia sư chấm sau các bài nói, nghe, viết, quiz. Kỹ năng có dấu – chưa có bài nào được chấm.</p>`;
      } else skHtml += `<div class="pg-empty">${ico('i-info')}<span>Chưa có điểm kỹ năng. Làm một bài Luyện nói, Luyện nghe hoặc Luyện viết để gia sư bắt đầu đánh giá.</span></div>`;
      skHtml += `</section>`;
      // C. Báo cáo tuần (đếm hoạt động thật: 7 ngày qua so với 7 ngày trước đó)
      const acts = (ins.week && ins.week.activity) || {};
      const rows = Object.entries(ACT_LABEL).filter(([k]) => acts[k] && (acts[k].this || acts[k].last));
      html += `<section class="pg-card"><h3>${ico('i-calendar')}7 ngày qua</h3>`;
      if (rows.length) {
        html += rows.map(([k, label]) => { const a = acts[k]; const diff = a.this - a.last; const bad = k === 'mistakes'; const cls = !diff ? '' : ((diff > 0) !== bad ? 'up' : 'down');
          return `<div class="wk-row"><span class="nm">${label}</span><b>${nf(a.this)}</b><span class="delta ${cls}" title="So với 7 ngày trước">${diff > 0 ? '+' : ''}${diff || '='}</span></div>`; }).join('');
        const up = rows.filter(([k]) => k !== 'mistakes' && acts[k].this > acts[k].last).map(([k]) => ACT_LABEL[k].toLowerCase());
        const low = SKILLS.filter(([k]) => Number(d[k]) > 0).sort((a, b) => d[a[0]] - d[b[0]])[0];
        html += `<p class="pg-note">${up.length ? `Tăng so với tuần trước: ${esc(up.join(', '))}. ` : ''}${low ? `Kỹ năng điểm thấp nhất: <b>${low[1]}</b> – nên ưu tiên tuần tới.` : ''}</p>`;
      } else html += `<div class="pg-empty">${ico('i-info')}<span>Chưa có hoạt động nào được ghi nhận trong 7 ngày qua. Học một bài, ôn từ, nghe, nói hoặc viết để bắt đầu thống kê.</span></div>`;
      html += `<div class="pg-acts"><button class="btn" data-cmd="/tuan">${ico('i-calendar', 'sm')}Báo cáo tuần chi tiết</button><button class="btn" data-tile="menu:progress">${ico('i-progress', 'sm')}Tiến độ của gia sư</button></div></section>`;
      html += skHtml;
      // D. Tiến độ 6000 từ
      let v6Html = '';
      if (!v6.error) {
        const quota = v6.quota || v6.goal || 20;
        v6Html = `<section class="pg-card"><h3>${ico('i-map')}Lộ trình 6000 từ</h3>
          <div class="pg-grid"><div><b>${nf(v6.plan_day || 1)}</b><span>ngày / 300</span></div><div><b>${nf(v6.started)}</b><span>từ đã bắt đầu</span></div><div><b>${nf(v6.learned_today)}/${nf(quota)}</b><span>từ mới hôm nay</span></div></div>
          <div class="pg-acts"><button class="btn btn-soft" data-webapp="/webapp/tu6000/#/analytics">Thống kê chuyên sâu 6000 từ</button></div></section>`;
      }
      // E. Điểm yếu (chỉ hiện khi thật sự có dữ liệu)
      const wk = ins.weak || {};
      const parts = [];
      if ((wk.patterns || []).length) parts.push(`<h4 class="eyebrow" style="margin:4px 0 2px">Lỗi hay lặp lại</h4>` + wk.patterns.map((p) => `<div class="weak-item"><b>${esc(p.label)}</b><span class="tagx">${esc(SKILL_VI[p.skill] || SKILL_VI[p.error_type] || p.skill || '')}</span><span class="tagx">${nf(p.occurrences)} lần</span>${p.example_wrong ? `<span class="ex"><s>${esc(p.example_wrong)}</s> → <ins>${esc(p.example_correct || '')}</ins></span>` : ''}</div>`).join(''));
      if ((wk.vocab || []).length) parts.push(`<h4 class="eyebrow" style="margin:12px 0 2px">Từ hay quên</h4>` + wk.vocab.map((v) => `<div class="weak-item"><b>${esc(v.word)}</b> <span class="wv">${esc(v.meaning || '')}</span><span class="tagx">sai ${nf(v.wrong)} · đúng ${nf(v.correct)}</span></div>`).join(''));
      if ((wk.grammar || []).length) parts.push(`<h4 class="eyebrow" style="margin:12px 0 2px">Ngữ pháp thường sai</h4>` + wk.grammar.map((g) => `<div class="weak-item"><b>${esc(g.title)}</b><span class="tagx">sai ${nf(g.wrong)} · đúng ${nf(g.correct)}</span></div>`).join(''));
      if (!(wk.patterns || []).length && (wk.mistake_categories || []).length) parts.push(`<h4 class="eyebrow" style="margin:12px 0 2px">Nhóm lỗi đã ghi nhận</h4>` + wk.mistake_categories.map((m) => `<div class="weak-item"><b>${esc(SKILL_VI[m.category] || m.category)}</b><span class="tagx">${nf(m.n)} lỗi</span></div>`).join(''));
      html += `<section class="pg-card"><h3>${ico('i-alert')}Điểm cần cải thiện</h3>${parts.length ? parts.join('') + `<div class="pg-acts"><button class="btn btn-primary" data-cmd="/ontap">${ico('i-review', 'sm')}Ôn lỗi và từ đến hạn</button></div>` : `<div class="pg-empty">${ico('i-check')}<span>Chưa có điểm yếu nào được ghi nhận. Gia sư sẽ ghi lại khi bạn làm bài nói, viết, quiz và ôn từ.</span></div>`}</section>`;
      html += v6Html;
      box.innerHTML = html;
      LearnHub.fillProgress($('pgHub'));   // AI Learning Brain: lỗi ở đây không làm trắng màn Tiến độ (phần cũ đã vẽ xong)
    },
  };

  // -------------------------------------------------------------- AI Learning Brain (07/12/2026)
  // Kế hoạch hôm nay · Ôn tập tổng hợp · Hồ sơ năng lực · Báo cáo tuần/tháng. Dữ liệu từ Learning Hub (bot/system/learning_hub.py)
  // qua route /api/learning/* (Server.http, không đổi protocol worker). Không gọi AI để tính toán; chỉ nút "Vì sao…" tùy chọn.
  const LH_MODULE = { review: 'Ôn với gia sư', vocab6000: '6000 từ', grammar: 'Ngữ pháp', grammar_chat: 'Ngữ pháp (chat)', teacher_live: 'Giáo viên Live',
    lesson: 'Bài học', exam_ielts: 'IELTS', exam_sat: 'SAT', vocabulary: 'Từ vựng (chat)', listening: 'Luyện nghe', speaking: 'Luyện nói', writing: 'Luyện viết' };
  const LH_REASON = { due: 'Đến hạn', weak_area: 'Cần cải thiện', recent_error: 'Sai gần đây', recommended: 'Đề xuất' };
  const LH_STATUS = { pending: 'Chưa làm', in_progress: 'Đang học', completed: 'Đã xong', skipped: 'Bỏ qua' };
  const LH_CONF = { insufficient: 'Chưa đủ dữ liệu', low: 'Tin cậy thấp', medium: 'Tin cậy vừa', high: 'Tin cậy cao' };
  const LH_FILTERS = [['all', 'Tất cả'], ['vocabulary', 'Từ vựng'], ['grammar', 'Ngữ pháp'], ['listening', 'Nghe'], ['speaking', 'Nói'], ['writing', 'Viết'], ['mistakes', 'Lỗi sai'], ['exam', 'Luyện thi']];
  const LH_GROUPS = [['due', 'Đến hạn'], ['improve', 'Cần cải thiện'], ['recommended', 'Đề xuất']];
  const LH_SKILL_ICON = { vocabulary: 'i-brain', grammar: 'i-grammar', listening: 'i-headphones', speaking: 'i-mic', pronunciation: 'i-mic', writing: 'i-pen', reading: 'i-book-ab', general: 'i-sparkle', math: 'i-quiz' };
  const LearnHub = {
    plan: null, review: null, overview: null, explain: {}, filter: 'all', lastGrammarSync: '',
    async api(method, url, body) {
      await waitReady();
      const res = await Server.http({ method, url, headers: { 'content-type': 'application/json', accept: 'application/json' } }, body ? new TextEncoder().encode(JSON.stringify(body)) : null);
      let j = null;
      try { j = JSON.parse(new TextDecoder().decode(res.body instanceof ArrayBuffer ? new Uint8Array(res.body) : res.body)); } catch (_) { /* không phải JSON */ }
      if (!res.meta || res.meta.status !== 200 || !j || j.ok === false) throw new Error((j && j.message) || `Lỗi ${res.meta ? res.meta.status : ''}`);
      return j;
    },
    // Ngữ pháp WebApp lưu tiến độ ở localStorage (cùng origin với vỏ app) → gửi ảnh chụp để Python biết chủ điểm đến hạn.
    async syncGrammar() {
      let raw = ''; try { raw = localStorage.getItem('grammar_progress_v1') || ''; } catch (_) { return; }
      const cfgRaw = (() => { try { return localStorage.getItem('grammar_cfg_v1') || ''; } catch (_) { return ''; } })();
      if (!raw || raw + cfgRaw === this.lastGrammarSync) return;
      let P = {}, cfg = {}; try { P = JSON.parse(raw) || {}; cfg = JSON.parse(cfgRaw || '{}') || {}; } catch (_) { return; }
      const sec = (v) => (Number(v) > 0 ? Math.round(Number(v) / 1000) : null);
      const G = await this.grammarMeta();   // tên chủ điểm (cùng nguồn với trang Ngữ pháp) để danh sách ôn dễ đọc
      const byId = {}; ((G && G.topics) || []).forEach((t) => { byId[t.id] = t; });
      const items = Object.keys(P).slice(0, 200).map((id) => ({ id, title: (byId[id] && byId[id].vi) || '', level: (byId[id] && byId[id].lv) || '', m: Number(P[id] && P[id].m) || 0, next: sec(P[id] && P[id].next), last: sec(P[id] && P[id].last), n: Number(P[id] && P[id].n) || 0 }));
      await this.api('POST', '/api/learning/state', Object.assign({ module: 'grammar', items, cfg: { level: cfg.level || '', placed: !!cfg.placed } }, G && G.topics ? { total: G.topics.length } : {}));
      this.lastGrammarSync = raw + cfgRaw;
    },
    grammarMeta() {
      if (window.TEACHER_GRAMMAR) return Promise.resolve(window.TEACHER_GRAMMAR);
      if (!this._gm) this._gm = new Promise((res) => { const sc = document.createElement('script'); sc.src = 'webapp/teacher_grammar.js?v=' + BUILD; sc.onload = () => res(window.TEACHER_GRAMMAR || null); sc.onerror = () => { this._gm = null; res(null); }; document.head.appendChild(sc); });
      return this._gm;
    },
    async ensurePlan(extra) {
      try { await this.syncGrammar(); } catch (e) { console.warn('grammar sync', e); }
      this.plan = await this.api('POST', '/api/learning/plan', Object.assign({ action: 'ensure' }, extra || {}));
      return this.plan;
    },
    async loadReview() { try { await this.syncGrammar(); } catch (_) {} this.review = await this.api('GET', '/api/learning/review?limit=80'); return this.review; },
    async loadOverview() { this.overview = await this.api('GET', '/api/learning/overview?days=7'); return this.overview; },
    open(link, label) {
      if (!link) return;
      if (link.startsWith('cmd:')) Chat.command(link.slice(4));
      else if (link.startsWith('tile:')) Chat.tile(link.slice(5));
      else if (link.startsWith('/webapp/')) { if (examBlocked(link)) return; (async () => { if (ads()) await ads().beforeAction('nav'); WebApp.open(link, label); })(); }
    },
    // Bắt đầu task: mở đúng module và chỉ đánh dấu "đang học" – hoàn thành do module gốc xác nhận (event/dữ liệu thật).
    startTask(t) {
      if (!t) return;
      if (t.status === 'pending') this.api('POST', '/api/learning/plan/task', { task_id: t.id, status: 'in_progress' }).catch(() => {});
      closeSheet(); this.open(t.deep_link, t.title);
    },
    taskRow(t, actions) {
      const done = t.status === 'completed', skip = t.status === 'skipped';
      return `<div class="lp-task ${t.status}"><span class="ri" style="--k:${done ? 'var(--c-success)' : 'var(--c-primary)'}">${ico(done ? 'i-check' : (LH_SKILL_ICON[t.skill] || 'i-sparkle'))}</span>
        <span class="rt"><b>${esc(t.title)}</b><small>${esc(LH_STATUS[t.status] || t.status)} · ~${nf(t.estimated_minutes)} phút${t.target && t.target.why ? ' · ' + esc(t.target.why) : ''}</small></span>
        ${actions && !done ? `<span class="lp-acts">${skip ? `<button class="btn btn-sm" data-lpt="pending" data-id="${t.id}">Làm lại</button>` : `<button class="btn btn-sm btn-primary" data-lpt="start" data-id="${t.id}">Bắt đầu</button><button class="link lp-more" data-lpt="menu" data-id="${t.id}" aria-label="Tùy chọn">⋯</button>`}</span>` : ''}</div>`;
    },
    planHead(p) {
      const tot = p.totals || {};
      const pct = tot.minutes ? Math.round(tot.completed_minutes / tot.minutes * 100) : 0;
      return `<div class="lp-prog"><span><b>${nf(tot.completed)}/${nf(tot.tasks)}</b> hoạt động xong · <b>${nf(tot.completed_minutes)}/${nf(tot.minutes)}</b> phút</span><i class="prog" aria-hidden="true"><i style="width:${pct}%"></i></i></div>`;
    },
    async planSheet() {
      sheet(`<div class="vh-head"><span class="ri lg" style="--k:var(--k-ai)">${ico('i-calendar')}</span><span class="rt"><h2>Kế hoạch hôm nay</h2><small>Đang lập kế hoạch…</small></span></div><div class="pg-empty">${ico('i-clock')}<span>Đang đọc dữ liệu học của bạn…</span></div>`);
      let p;
      try { p = await this.ensurePlan(); } catch (e) { return this.errorSheet('Chưa lập được kế hoạch hôm nay', e, () => this.planSheet()); }
      this.renderPlanSheet(p);
    },
    renderPlanSheet(p) {
      const tasks = p.tasks || [];
      const mins = (p.settings && p.settings.daily_minutes) || 20;
      const choices = (p.settings && p.settings.choices) || [10, 15, 20, 30, 45, 60];
      const ex = this.explain[p.plan && p.plan.id];
      sheet(`<div class="vh-head"><span class="ri lg" style="--k:var(--k-ai)">${ico('i-calendar')}</span><span class="rt"><h2>Kế hoạch hôm nay</h2><small>${esc(new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' }))}${p.provisional ? ' · kế hoạch tạm thời' : ''}</small></span></div>
        ${this.planHead(p)}
        <p class="lp-sum">${esc((p.plan && p.plan.summary) || '')}</p>
        ${(p.missing_due || []).length ? `<p class="pg-note">${ico('i-info', 'sm')} Mới đến hạn nhưng kế hoạch đã đủ thời lượng: ${esc(p.missing_due.join(', '))}. Bấm “Tạo lại” để cập nhật (hoạt động đã xong được giữ).</p>` : ''}
        <div class="lp-list">${tasks.length ? tasks.map((t) => this.taskRow(t, true)).join('') : `<div class="pg-empty">${ico('i-check')}<span>Hôm nay chưa có hoạt động nào cần làm. Tăng thời lượng hoặc học tự do.</span></div>`}</div>
        <div class="lp-why">${ex ? `<p><b>${ex.source === 'ai' ? 'Lời khuyên của AI' : 'Vì sao kế hoạch này'}:</b> ${esc(ex.text)}</p>` : `<button class="link" id="lpWhy">${ico('i-help', 'sm')} Vì sao kế hoạch này?</button>`}</div>
        <div class="vh-cap">Thời lượng mỗi ngày</div>
        <div class="chips lp-min">${choices.map((m) => `<button data-lpm="${m}" class="${m === mins ? 'on' : ''}" aria-pressed="${m === mins}">${m} phút</button>`).join('')}</div>
        <p class="pg-note">Kế hoạch được lập bằng quy tắc cố định từ dữ liệu học thật (đến hạn ôn → điểm yếu có bằng chứng → mục tiêu), không cần API key. Hoạt động chỉ được tính xong khi module gốc ghi nhận kết quả, hoặc khi bạn tự đánh dấu.</p>
        <div class="btnrow"><button class="btn" id="lpRebuild">${ico('i-reload', 'sm')} Tạo lại</button><button class="btn pri" id="lpClose">Đóng</button></div>`, (c) => {
        c.querySelector('#lpClose').onclick = closeSheet;
        const byId = (id) => tasks.find((t) => String(t.id) === String(id));
        c.querySelectorAll('[data-lpt]').forEach((b) => { b.onclick = async () => {
          const t = byId(b.dataset.id); if (!t) return;
          if (b.dataset.lpt === 'start') return this.startTask(t);
          if (b.dataset.lpt === 'pending') { await this.setTask(t, 'pending'); return; }
          const id = await dialog({ title: t.title, message: 'Đánh dấu hoạt động này?', buttons: [{ id: 'completed', text: '✓ Đã làm xong' }, { id: 'skipped', text: 'Bỏ qua hôm nay', type: 'cancel' }, { id: 'cancel', type: 'close' }] });
          if (id === 'completed' || id === 'skipped') await this.setTask(t, id); else this.renderPlanSheet(this.plan || p);
        }; });
        c.querySelectorAll('[data-lpm]').forEach((b) => { b.onclick = async () => {
          const m = Number(b.dataset.lpm); if (m === mins) return;
          try { this.renderPlanSheet(await this.ensurePlan({ daily_minutes: m })); toast(`Đã đổi thành ${m} phút/ngày · hoạt động đã xong được giữ nguyên`); } catch (e) { toast('Chưa đổi được: ' + e.message); }
        }; });
        c.querySelector('#lpRebuild').onclick = async () => {
          const ok = await dialog({ title: 'Tạo lại kế hoạch?', message: 'Các hoạt động chưa làm sẽ được chọn lại từ dữ liệu mới nhất. Hoạt động đã xong hoặc đã bỏ qua được giữ nguyên.', buttons: [{ id: 'cancel', type: 'cancel' }, { id: 'ok', text: 'Tạo lại' }] });
          if (ok !== 'ok') { this.renderPlanSheet(this.plan || p); return; }
          try { this.renderPlanSheet(await this.ensurePlan({ action: 'rebuild' })); } catch (e) { this.errorSheet('Chưa tạo lại được kế hoạch', e, () => this.planSheet()); }
        };
        const why = c.querySelector('#lpWhy');
        if (why) why.onclick = async () => {
          why.disabled = true; why.textContent = 'Đang soạn…';
          try { const r = await this.api('POST', '/api/learning/plan/explain', {}); if (p.plan) this.explain[p.plan.id] = r; } catch (_) { if (p.plan) this.explain[p.plan.id] = { source: 'template', text: (p.plan.summary || '') }; }
          this.renderPlanSheet(this.plan || p);
        };
      });
    },
    async setTask(t, status) {
      try { await this.api('POST', '/api/learning/plan/task', { task_id: t.id, status }); this.plan = await this.api('GET', '/api/learning/plan'); this.renderPlanSheet(this.plan); this.refreshEntries(); }
      catch (e) { toast('Chưa cập nhật được: ' + e.message); }
    },
    async reviewSheet() {
      sheet(`<div class="vh-head"><span class="ri lg" style="--k:var(--c-warning)">${ico('i-review')}</span><span class="rt"><h2>Ôn tập tổng hợp</h2><small>Đang gom nội dung cần ôn…</small></span></div><div class="pg-empty">${ico('i-clock')}<span>Đang đọc lịch ôn của từng phần học…</span></div>`);
      try { await this.loadReview(); } catch (e) { return this.errorSheet('Chưa đọc được danh sách ôn tập', e, () => this.reviewSheet()); }
      this.renderReviewSheet();
    },
    renderReviewSheet() {
      const q = this.review || { items: [] };
      const f = this.filter;
      const items = q.items.filter((i) => f === 'all' || i.category === f || (f === 'speaking' && i.skill === 'pronunciation'));
      const bad = Object.keys(q.errors || {});
      const groups = LH_GROUPS.map(([g, label]) => {
        const list = items.filter((i) => i.group === g); if (!list.length) return '';
        return `<div class="vh-cap">${label} · ${nf(list.length)}</div><div class="lp-list">${list.map((i) => `<div class="lp-item"><span class="ri" style="--k:${g === 'due' ? 'var(--c-warning)' : g === 'improve' ? 'var(--c-danger)' : 'var(--c-primary)'}">${ico(LH_SKILL_ICON[i.skill] || 'i-review')}</span>
          <span class="rt"><b>${esc(i.title)}</b><small>${esc(LH_REASON[i.reason] || i.reason)} · ${esc(LH_MODULE[i.source_module] || i.source_module)}${i.estimated_minutes ? ' · ~' + nf(i.estimated_minutes) + ' phút' : ''}</small>${i.subtitle ? `<small class="lp-sub">${esc(i.subtitle)}</small>` : ''}</span>
          ${i.deep_link ? `<button class="btn btn-sm btn-primary" data-lri="${esc(i.item_id)}">Bắt đầu</button>` : ''}</div>`).join('')}</div>`;
      }).join('');
      sheet(`<div class="vh-head"><span class="ri lg" style="--k:var(--c-warning)">${ico('i-review')}</span><span class="rt"><h2>Ôn tập tổng hợp</h2><small>${q.total_due ? `${nf(q.total_due)} mục đến hạn từ mọi phần học` : 'Không có mục nào đến hạn'}</small></span></div>
        <div class="chips lp-filter" role="tablist">${LH_FILTERS.map(([k, l]) => `<button data-lrf="${k}" class="${k === f ? 'on' : ''}" aria-pressed="${k === f}">${l}${k !== 'all' && (q.by_category || {})[k] ? ' · ' + nf(q.by_category[k]) : ''}</button>`).join('')}</div>
        ${groups || `<div class="pg-empty">${ico('i-check')}<span>${f === 'all' ? 'Chưa có nội dung cần ôn. Học thêm bài mới, app sẽ nhắc bạn ôn đúng lúc.' : 'Không có mục nào trong nhóm này.'}</span></div>`}
        ${bad.length ? `<p class="pg-note">${ico('i-info', 'sm')} Chưa đọc được: ${esc(bad.join(', '))}. Các phần khác vẫn hiển thị bình thường.</p>` : ''}
        <p class="pg-note">Mỗi mục mở đúng phần học gốc; lịch ôn vẫn do phần đó quản lý. Mở mục không có nghĩa là đã thuộc.</p>
        <button class="btn wide" id="lrClose">Đóng</button>`, (c) => {
        c.querySelector('#lrClose').onclick = closeSheet;
        c.querySelectorAll('[data-lrf]').forEach((b) => { b.onclick = () => { this.filter = b.dataset.lrf; this.renderReviewSheet(); }; });
        c.querySelectorAll('[data-lri]').forEach((b) => { b.onclick = () => { const it = q.items.find((x) => x.item_id === b.dataset.lri); if (it) { closeSheet(); this.open(it.deep_link, it.title); } }; });
      });
    },
    async reportSheet(days) {
      days = days === 30 ? 30 : 7;
      sheet(`<div class="vh-head"><span class="ri lg" style="--k:var(--k-ai)">${ico('i-trend')}</span><span class="rt"><h2>Báo cáo ${days === 30 ? '30 ngày' : '7 ngày'}</h2><small>Đang tổng hợp…</small></span></div>`);
      let r; try { r = await this.api('GET', `/api/learning/report?days=${days}`); } catch (e) { return this.errorSheet('Chưa tạo được báo cáo', e, () => this.reportSheet(days)); }
      const a = r.activity || {}; const prev = r.previous_by_module || {};
      const mods = Object.entries(a.by_module || {}).sort((x, y) => y[1] - x[1]);
      const trendTx = { up: 'tăng', down: 'giảm', flat: 'ổn định' };
      sheet(`<div class="vh-head"><span class="ri lg" style="--k:var(--k-ai)">${ico('i-trend')}</span><span class="rt"><h2>Báo cáo học tập</h2><small>Số liệu thật trên máy · không suy đoán</small></span></div>
        <div class="chips">${[7, 30].map((d) => `<button data-lrd="${d}" class="${d === days ? 'on' : ''}" aria-pressed="${d === days}">${d} ngày</button>`).join('')}</div>
        <div class="vh-stats"><div><b>${nf(a.active_days)}</b><span>ngày có học / ${days}</span></div><div><b>${nf(r.reviews && r.reviews.done_in_period)}</b><span>lượt ôn đã làm</span></div><div><b>${nf(r.reviews && r.reviews.due_now)}</b><span>mục đang đến hạn</span></div></div>
        <div class="vh-cap">Hoạt động theo phần học (so với kỳ trước)</div>
        ${mods.length ? mods.map(([m, n]) => { const d = n - (prev[m] || 0); return `<div class="wk-row"><span class="nm">${esc(LH_MODULE[m] || m)}</span><b>${nf(n)}</b><span class="delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '+' : ''}${d || '='}</span></div>`; }).join('') : `<div class="pg-empty">${ico('i-info')}<span>Chưa có hoạt động nào trong kỳ này.</span></div>`}
        ${a.tracked_minutes ? `<p class="pg-note">Thời lượng ghi nhận được: <b>${nf(a.tracked_minutes)} phút</b> (chỉ từ ${esc((a.tracked_minutes_sources || []).map((m) => LH_MODULE[m] || m).join(', '))}).</p>` : `<p class="pg-note">${esc(r.tracked_minutes_note || '')}</p>`}
        <div class="vh-cap">Tiến bộ (cần ≥ 2 mốc cùng thang đo)</div>
        ${(r.progress || []).length ? r.progress.map((p) => `<div class="wk-row"><span class="nm">${esc(p.label)}<small class="muted"> · ${esc(p.scale)}</small></span><b>${esc(String(p.previous))} → ${esc(String(p.current))}</b><span class="delta ${p.trend === 'up' ? 'up' : p.trend === 'down' ? 'down' : ''}">${trendTx[p.trend] || ''}</span></div>`).join('') : `<div class="pg-empty">${ico('i-info')}<span>Chưa đủ dữ liệu để so sánh tiến bộ. Cần ít nhất 2 lần đánh giá cùng loại ở mỗi kỳ.</span></div>`}
        ${(r.recurring_mistakes || []).length ? `<div class="vh-cap">Lỗi hay lặp lại</div>` + r.recurring_mistakes.map((m) => `<div class="weak-item"><b>${esc(m.label || m.pattern || '')}</b><span class="tagx">${nf(m.occurrences)} lần</span></div>`).join('') : ''}
        ${(r.recently_mastered || []).length ? `<p class="pg-note">Đã khắc phục gần đây: ${esc(r.recently_mastered.map((m) => m.label || m.pattern || '').filter(Boolean).join(', '))}.</p>` : ''}
        <div class="vh-cap">Kế hoạch học</div>
        <p class="pg-note" style="margin-top:0">${r.plans && r.plans.tasks ? `${nf(r.plans.completed)}/${nf(r.plans.tasks)} hoạt động đã xong · ${nf(r.plans.skipped)} bỏ qua · ${nf(r.plans.plans)} ngày có kế hoạch` : 'Chưa có kế hoạch nào trong kỳ này.'}</p>
        ${(r.next_steps || []).length ? `<div class="vh-cap">Gợi ý kỳ tới</div><ul class="lp-next">${r.next_steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        <button class="btn wide" id="lrpClose">Đóng</button>`, (c) => {
        c.querySelector('#lrpClose').onclick = closeSheet;
        c.querySelectorAll('[data-lrd]').forEach((b) => { b.onclick = () => this.reportSheet(Number(b.dataset.lrd)); });
      });
    },
    errorSheet(title, e, retry) {
      sheet(`<h2>${esc(title)}</h2><div class="note">${esc((e && e.message) || 'Gia sư chưa sẵn sàng.')}</div><div class="note muted">Dữ liệu học của bạn vẫn an toàn. Thử lại sau giây lát.</div>
        <div class="btnrow"><button class="btn" id="lhErrClose">Đóng</button><button class="btn pri" id="lhErrRetry">Thử lại</button></div>`, (c) => {
        c.querySelector('#lhErrClose').onclick = closeSheet; c.querySelector('#lhErrRetry').onclick = retry;
      });
    },
    // Nút chính Trang chủ (#ctaToday): bắt đầu hoạt động đầu tiên chưa làm của kế hoạch; không có kế hoạch → hành vi cũ (bài học).
    paintHomeCta(p) {
      const btn = $('ctaToday'); if (!btn) return;
      const nxt = p && p.next_task;
      ['tile', 'cmd', 'webapp', 'lpTask'].forEach((k) => delete btn.dataset[k]);
      if (nxt && nxt.deep_link) {
        btn.dataset.lpTask = String(nxt.id);
        btn.querySelector('span').textContent = `HỌC THEO KẾ HOẠCH · ${(p.totals && p.totals.completed) || 0}/${(p.totals && p.totals.tasks) || 0}`;
        btn.setAttribute('aria-label', 'Bắt đầu: ' + nxt.title);
      } else { btn.dataset.tile = 'menu:lesson'; btn.removeAttribute('aria-label'); }
      return !!(nxt && nxt.deep_link);
    },
    async refreshEntries() {
      let p = null, q = null;
      try { p = await this.ensurePlan(); } catch (e) { console.warn('plan', e); }
      try { q = await this.api('GET', '/api/learning/review?limit=5'); } catch (e) { console.warn('review', e); }
      const rv = $('ctaReview');
      if (rv && q) { rv.hidden = !q.total_due; delete rv.dataset.cmd; rv.dataset.lp = 'review'; $('reviewTitle').textContent = `Ôn tập ngay · ${nf(q.total_due)} mục đến hạn`; }
      if (p) this.paintHomeCta(p);
      return { p, q };
    },
    async fillProgress(box) {
      if (!box) return;
      let p = null, ov = null, err = null;
      [p, ov] = await Promise.all([this.ensurePlan().catch((e) => { err = e; return null; }), this.loadOverview().catch((e) => { err = err || e; return null; })]);
      if (!document.body.contains(box)) return;
      if (!ov && !p) { box.innerHTML = `<section class="pg-card"><div class="pg-empty">${ico('i-alert')}<span>Chưa tải được kế hoạch và hồ sơ năng lực (${esc((err && err.message) || 'lỗi')}). Các số liệu khác vẫn đúng.</span></div><div class="pg-acts"><button class="btn" id="pgHubRetry">${ico('i-reload', 'sm')}Thử lại</button></div></section>`; const r = $('pgHubRetry'); if (r) r.onclick = () => this.fillProgress(box); return; }
      let html = '';
      // 1. Kế hoạch hôm nay
      const tasks = (p && p.tasks) || [];
      html += `<section class="pg-card"><h3>${ico('i-calendar')}Kế hoạch hôm nay${p && p.provisional ? '<span class="tagx">tạm thời</span>' : ''}</h3>`;
      if (p) {
        html += tasks.length ? this.planHead(p) + `<div class="lp-list">${tasks.slice(0, 5).map((t) => this.taskRow(t, false)).join('')}</div>` : `<div class="pg-empty">${ico('i-check')}<span>Hôm nay chưa có hoạt động nào cần làm.</span></div>`;
        html += `<div class="pg-acts">${p.next_task ? `<button class="btn btn-primary" data-lp-task="${p.next_task.id}">${ico('i-play', 'sm')}Học tiếp</button>` : ''}<button class="btn" data-lp="plan">${ico('i-calendar', 'sm')}Xem & chỉnh kế hoạch</button></div>`;
      } else html += `<div class="pg-empty">${ico('i-alert')}<span>Chưa lập được kế hoạch. <button class="link" data-lp="plan">Thử lại</button></span></div>`;
      html += '</section>';
      if (ov) {
        // 2. Ôn tập tổng hợp
        const rv = ov.review || {}; const bm = Object.entries(rv.by_module || {});
        html += `<section class="pg-card"><h3>${ico('i-review')}Ôn tập tổng hợp</h3>${rv.total_due ? `<div class="lp-chips">${bm.map(([m, n]) => `<span class="tagx">${esc(LH_MODULE[m] || m)} · ${nf(n)}</span>`).join('')}</div><p class="pg-note">${nf(rv.total_due)} mục đến hạn từ ${nf(bm.length)} phần học, ưu tiên mục quá hạn lâu và lỗi lặp lại.</p>` : `<div class="pg-empty">${ico('i-check')}<span>Không có mục nào đến hạn ôn.${(rv.groups && rv.groups.improve) ? ` Có ${nf(rv.groups.improve)} mục nên củng cố.` : ''}</span></div>`}
          <div class="pg-acts"><button class="btn${rv.total_due ? ' btn-primary' : ''}" data-lp="review">${ico('i-review', 'sm')}Mở Ôn tập tổng hợp</button></div></section>`;
        // 3. Hồ sơ năng lực theo bằng chứng (skill_profile – không phải CEFR)
        const sk = Object.entries(ov.skills || {});
        html += `<section class="pg-card"><h3>${ico('i-target')}Hồ sơ năng lực (theo bằng chứng)</h3>`;
        if (sk.length) {
          html += sk.map(([k, s]) => `<div class="lp-skill"><span class="nm">${esc(s.label)}</span><span class="vl">${s.score == null ? '<span class="muted">chưa đủ dữ liệu</span>' : `<b>${nf(s.score)}</b><small>/100</small>`}</span>
            <small class="lp-meta">${esc(LH_CONF[s.confidence] || s.confidence)} · ${nf(s.scored_count)} lần chấm · ${nf(s.active_days)} ngày${s.sources && s.sources.length ? ' · ' + esc(s.sources.join(', ')) : ''}${s.updated_at ? ' · ' + esc(new Date(s.updated_at * 1000).toLocaleDateString('vi-VN')) : ''}${s.estimated_level ? ' · ước lượng ' + esc(s.estimated_level) : ''}</small></div>`).join('');
          html += `<p class="pg-note">Điểm 0–100 tổng hợp từ các lần gia sư/giáo viên chấm (độc lập · có gợi ý · còn khó). Đây là ước lượng nội bộ, không phải chứng chỉ CEFR/IELTS. Độ tin cậy: ${esc(ov.confidence_rule || '')}.</p>`;
        } else html += `<div class="pg-empty">${ico('i-info')}<span>Chưa có bằng chứng kỹ năng. Học với giáo viên Live, Luyện nói/viết hoặc trang Ngữ pháp để hệ thống bắt đầu ghi nhận.</span></div>`;
        const pf = ov.profile || {};
        html += `<p class="pg-note">Trình độ bạn chọn: <b>${esc(pf.current_level || '–')}</b> → mục tiêu <b>${esc(pf.target_level || '–')}</b>${(pf.assessments || []).map((a) => ` · ${esc(a.source)}: <b>${esc(a.level)}</b> (${esc(a.note)})`).join('')}.</p>`;
        html += `<div class="pg-acts"><button class="btn" data-lp="report">${ico('i-trend', 'sm')}Báo cáo tuần / tháng</button></div></section>`;
      }
      box.innerHTML = html;
    },
  };
  // Nút có data-lp / data-lp-task ở mọi màn (Trang chủ, Tiến độ). Listener riêng: không đụng bộ delegation chính.
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-lp-task]');
    if (t && t.closest('#views')) {
      e.preventDefault(); e.stopPropagation();
      const id = t.dataset.lpTask;
      (async () => {
        let p = LearnHub.plan; if (!p) { try { p = await LearnHub.ensurePlan(); } catch (_) { Chat.tile('menu:lesson'); return; } }
        const task = (p.tasks || []).find((x) => String(x.id) === String(id));
        if (task) LearnHub.startTask(task); else Chat.tile('menu:lesson');
      })();
      return;
    }
    const b = e.target.closest('[data-lp]');
    if (!b || !b.closest('#views')) return;
    e.preventDefault(); e.stopPropagation();
    const k = b.dataset.lp;
    if (k === 'plan') LearnHub.planSheet(); else if (k === 'review') LearnHub.reviewSheet(); else if (k === 'report') LearnHub.reportSheet(7);
  }, true);

  // -------------------------------------------------------------- library view
  const CHIPS = [
    ['all', 'Tất cả', null], ['v6', '🗺️ 6000 từ', /#tu6000|6000 tu|tu vung hom nay|mindmap/], ['vocab', '🧠 Từ vựng', /tu vung|tu moi|vocabulary/],
    ['grammar', '📖 Ngữ pháp', /ngu phap|grammar/], ['listen', '🎧 Nghe', /\bnghe\b|listening/], ['speak', '🎤 Nói', /speaking|luyen noi|phat am/],
    ['write', '✍️ Viết', /bai viet|luyen viet|writing/], ['review', '🔁 Ôn tập', /on tap|review/], ['quiz', '📝 Quiz', /quiz/], ['lesson', '📚 Bài học', /hoc hom nay|bai hoc/],
  ];
  const DAYS = [['all', 'Mọi lúc', 0], ['today', 'Hôm nay', 1], ['7', '7 ngày', 7], ['30', '30 ngày', 30]];
  const Library = {
    chip: 'all', days: 'all',
    setup() {
      const box = $('libChips');
      box.innerHTML = CHIPS.map(([k, label]) => `<button data-k="${k}" class="${k === 'all' ? 'on' : ''}" aria-pressed="${k === 'all'}">${esc(label)}</button>`).join('');
      box.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; this.chip = b.dataset.k; box.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); this.render(); };
      const dbox = $('libDays');
      dbox.innerHTML = DAYS.map(([k, label]) => `<button data-k="${k}" class="${k === 'all' ? 'on' : ''}" aria-pressed="${k === 'all'}">${esc(label)}</button>`).join('');
      dbox.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; this.days = b.dataset.k; dbox.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); this.render(); };
      let t = null; $('libSearch').oninput = () => { clearTimeout(t); t = setTimeout(() => this.render(), 160); };
    },
    /** Các bài đã lưu (mới nhất trước), lọc theo chữ / kỹ năng / số ngày. */
    items({ q = '', chip = 'all', days = 'all', limit = 300 } = {}) {
      const rx = (CHIPS.find((c) => c[0] === chip) || [])[2];
      const nDays = (DAYS.find((d) => d[0] === days) || [])[2] || 0;
      const since = nDays ? (new Date().setHours(0, 0, 0, 0) - (nDays - 1) * 86400000) / 1000 : 0;
      const out = [];
      for (let i = Chat.msgs.length - 1; i >= 0 && out.length < limit; i--) {
        const m = Chat.msgs[i];
        if (m.from === 'me' || isMainMenu(m)) continue;
        if (since && (m.date || 0) < since) continue;
        const plain = plainText(m); const f = fold(plain);
        if (!m.blob && plain.trim().length < 30) continue;
        if (rx && !rx.test(f)) continue;
        if (q && !f.includes(q)) continue;
        out.push({ m, plain, f });
      }
      return out;
    },
    row({ m, plain, f }, q = '') {
      const cat = CHIPS.slice(1).find((c) => c[2].test(f));
      const T = niceTitle(m);
      const icon = T.emo || { audio: '🎧', voice: '🔊', photo: '🖼️', document: '📎' }[m.kind] || (cat ? cat[1].split(' ')[0] : '📄');
      const lines = plain.split('\n').filter((x) => x.trim() && !/^[━─═—_=\-]{4,}$|^(#\S+\s*)+$/.test(x.trim())).map((x) => x.replace(/^(?:\p{Extended_Pictographic}️?\s*)+/u, '').trim());
      let snip = lines.slice(1).join(' · ').slice(0, 220);
      if (q) { const at = fold(snip).indexOf(q); snip = esc(snip).replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'i'), '<mark>$1</mark>'); if (at < 0) snip = esc(lines.slice(1).join(' · ').slice(0, 220)); }
      else snip = esc(snip);
      const el = document.createElement('div'); el.className = 'li'; el.setAttribute('role', 'button'); el.tabIndex = 0;
      el.innerHTML = `<div class="ic-b" aria-hidden="true">${icon}</div><div class="tx"><b>${esc(T.title)}</b><span>${snip}</span><small>${esc(dayShort(m.date))} · ${esc(timeOf(m.date))}</small></div>`;
      el.onclick = () => Chat.openMessage(m.id);
      el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } };
      return el;
    },
    render() {
      const q = fold($('libSearch').value.trim());
      const list = $('libList'); list.innerHTML = '';
      const items = this.items({ q, chip: this.chip, days: this.days });
      let lastDay = '';
      for (const it of items) {
        const d = dayOf(it.m.date); if (d !== lastDay) { const h = document.createElement('div'); h.className = 'day'; h.textContent = d; list.appendChild(h); lastDay = d; }
        list.appendChild(this.row(it, q));
      }
      if (!items.length) list.innerHTML = `<div class="empty"><div class="empty-ico"><svg class="ic"><use href="#i-archive"/></svg></div><b>${Chat.msgs.length ? 'Chưa có bài phù hợp' : 'Kho bài đang trống'}</b><div class="muted">${Chat.msgs.length ? 'Thử bỏ bớt bộ lọc hoặc tìm bằng từ khác.' : 'Mọi bài gia sư gửi đều được lưu ở đây để học lại.'}</div></div>`;
    },
  };

  // ------------------------------------------------------------------ views
  // 5 khu vực trên thanh tab + 3 màn con. Màn con nhớ tab đã mở nó (nút ← và nút Back Android quay về đó).
  const TITLES = { home: 'English AI Tutor', learn: 'Học tập', tutor: 'Gia sư AI', progress: 'Tiến độ', settings: 'Cá nhân',
    lesson: 'Bài học', library: 'Kho bài đã học', guide: 'Hướng dẫn sử dụng' };
  const VIEW_IDS = { home: 'vHome', learn: 'vLearn', tutor: 'vTutor', progress: 'vProgress', settings: 'vSettings', lesson: 'vLesson', library: 'vLibrary', guide: 'vGuide' };
  const ROOTS = ['home', 'learn', 'tutor', 'progress', 'settings'];
  const SUB_OF = { lesson: 'learn', library: 'learn', guide: 'settings' };
  const UI = {
    view: 'home', backTo: 'home',
    isRoot(v) { return ROOTS.includes(v); },
    show(view) {
      if (!VIEW_IDS[view]) view = 'home';
      if (!this.isRoot(view) && this.isRoot(this.view)) this.backTo = this.view;
      if (this.isRoot(view)) this.backTo = view;
      const changed = this.view !== view;
      this.view = view;
      for (const [v, id] of Object.entries(VIEW_IDS)) $(id).hidden = v !== view;
      const tab = this.isRoot(view) ? view : (this.backTo || SUB_OF[view]);
      document.querySelectorAll('#tabbar button').forEach((b) => { const on = b.dataset.view === tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      $('btnBack').hidden = this.isRoot(view);
      $('appLogo').hidden = view !== 'home';
      $('btnProfile').hidden = view !== 'home';
      $('viewTitle').textContent = TITLES[view];
      if (changed) { const el = $(VIEW_IDS[view]); if (view !== 'lesson') el.scrollTop = 0; }
      renderKeyBanners();
      if (window.AppPro) window.AppPro.paintBadges();
      if (view === 'home') Home.refresh();
      if (view === 'learn') Hubs.refreshLearn();
      if (view === 'progress') Progress.render();
      if (view === 'lesson') { Chat.unseen = Chat.unseen.filter((id) => !Chat.screen.includes(id)); Chat.save(); $('lessonDot').hidden = !Chat.unseen.length; Lesson.render(); }
      if (view !== 'lesson') $('topProg').hidden = true;
      Answer.sync();
      if (view === 'library') Library.render();
      if (view === 'settings') { renderSettings(); if (changed && Prof.data) Prof.load().then((ch) => { if (ch && UI.view === 'settings') renderSettings(); }); }
      if (view === 'guide') renderGuide();
      if (ads() && ads().onView) ads().onView(view);
    },
    back() { if (this.isRoot(this.view)) { if (this.view !== 'home') this.show('home'); return; } this.show(this.backTo || SUB_OF[this.view] || 'home'); },
    status(t) { $('status').textContent = t || ''; },
    flash(t) { const s = $('status'); s.textContent = t; s.classList.add('flash'); clearTimeout(this._ft); this._ft = setTimeout(() => { if (s.textContent === t) s.textContent = Chat.awaiting ? 'Gia sư đang soạn bài…' : ''; s.classList.remove('flash'); }, 2800); },
  };
  const dayShort = (d) => new Date((d || Date.now() / 1000) * 1000).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });

  function zoom(src) { const z = document.createElement('div'); z.className = 'zoom'; z.innerHTML = `<img src="${esc(src)}">`; z.onclick = () => z.remove(); document.body.appendChild(z); }
  function openExternal(url) { if (ads() && ads().noteExternal) ads().noteExternal(); try { window.open(url, '_blank'); } catch (_) { location.href = url; } }

  // ------------------------------------------------------------------ guide
  let guideSection = null;
  function openGuide(section) { guideSection = section || null; if (WebApp.isOpen()) WebApp.close(); UI.show('guide'); }
  window.AppGuide = (section) => openGuide(section);
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); toast('Đã chép: ' + t); return; } catch (_) {}
    const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select();
    try { document.execCommand('copy'); toast('Đã chép: ' + t); } catch (_) { toast(t); } a.remove();
  }
  function guideAct(act) {
    const [kind, ...rest] = act.split(':'); const arg = rest.join(':');
    if (kind === 'url') openExternal(arg);
    else if (kind === 'copy') copyText(arg);
    else if (kind === 'keys') KeySheet.open();
    else if (kind === 'tile') Chat.tile(arg);
    else if (kind === 'cmd') Chat.command(arg);
    else if (kind === 'webapp') WebApp.open(arg);
    else if (kind === 'settings') UI.show('settings');
    else if (kind === 'remind') RemindSheet.open();   // 07/12/2026 (đợt 16): bảng chọn giờ thay màn chat /lichtu
  }
  function renderGuide() {
    const open = guideSection; guideSection = null;
    Guide.render($('guideBody'), { open, keyCount: () => appKeys().gemini.length, act: guideAct });
    if (!open) $('vGuide').scrollTop = 0;
  }

  function setupNav() {
    $('tabbar').onclick = (e) => { const b = e.target.closest('button'); if (b) UI.show(b.dataset.view); };
    $('btnBack').onclick = () => UI.back();
    $('btnProfile').onclick = () => UI.show('settings');
    $('emptyHome').onclick = () => UI.show('home');
    // Một bộ event delegation cho mọi màn (Trang chủ, Học tập, Gia sư AI, Tiến độ, Cá nhân…).
    // Nội dung bài học (#screen) do pretty.js vẽ, có handler riêng nên bỏ qua.
    $('views').addEventListener('click', (e) => {
      const el = e.target.closest('[data-tile],[data-cmd],[data-webapp],[data-guide],[data-view],[data-vhub],[data-pro]'); if (!el || el.closest('#screen')) return;
      if (el.dataset.guide !== undefined) { openGuide(el.dataset.guide || null); return; }
      if (el.dataset.vhub) { Hubs.vocabSheet(); return; }
      if (el.dataset.pro) { if (window.AppPro) window.AppPro.openPaywall({ source: el.dataset.pro }); return; }
      if (el.dataset.tile) Chat.tile(el.dataset.tile);
      else if (el.dataset.cmd) Chat.command(el.dataset.cmd);
      else if (el.dataset.webapp) { if (examBlocked(el.dataset.webapp)) return; (async () => { if (ads()) await ads().beforeAction('nav'); WebApp.open(el.dataset.webapp, ((el.querySelector('.rt b, .t-tx b, b, span') || el).textContent || '').trim()); })(); }
      else if (el.dataset.view) UI.show(el.dataset.view);
    });
    // Thanh nhảy mục (Học tập, Cá nhân): chạm → cuộn tới nhóm; khi cuộn → sáng nút của nhóm đang xem
    $('views').addEventListener('click', (e) => {
      const b = e.target.closest('[data-jump]'); if (!b) return;
      const el = document.getElementById(b.dataset.jump); if (!el) return;
      const v = b.closest('.view'); v._jumpLock = Date.now() + 1200; v._jumpCur = b;
      b.parentElement.querySelectorAll('[data-jump]').forEach((x) => x.classList.toggle('on', x === b));
      const bar = b.parentElement; bar.scrollTo({ left: b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    for (const id of ['vLearn', 'vSettings']) {
      const v = $(id); let raf = 0;
      v.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => syncJump(v)); }, { passive: true });
    }
  }
  function syncJump(view) {
    if (view._jumpLock && Date.now() < view._jumpLock) return;
    const btns = [...view.querySelectorAll('.jump [data-jump]')]; if (!btns.length) return;
    const top = view.getBoundingClientRect().top + 90;
    let cur = null;
    for (const b of btns) { const el = document.getElementById(b.dataset.jump); if (el && el.getBoundingClientRect().top <= top) cur = b; }
    if (view.scrollTop + view.clientHeight >= view.scrollHeight - 4) cur = btns[btns.length - 1];
    btns.forEach((b) => b.classList.toggle('on', b === cur));
    if (cur && cur !== view._jumpCur) { view._jumpCur = cur; const bar = cur.parentElement; bar.scrollTo({ left: cur.offsetLeft - (bar.clientWidth - cur.offsetWidth) / 2, behavior: 'smooth' }); }
  }
  window.AppNav = { show: (v) => UI.show(v), back: () => UI.back(), get view() { return UI.view; } };

  // -------------------------------------------------------------- composer
  function setupComposer() {
    const input = $('input');
    const sync = () => { const has = input.value.trim().length > 0; $('btnSend').hidden = !has; $('btnMic').hidden = has; input.style.height = 'auto'; input.style.height = Math.min(140, input.scrollHeight) + 'px'; };
    input.oninput = sync;
    input.addEventListener('focus', () => { document.body.classList.add('typing'); if (ads()) ads().block('typing', true); });
    input.addEventListener('blur', () => setTimeout(() => { document.body.classList.remove('typing'); if (ads()) ads().block('typing', false); }, 250));
    input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !isNative) { e.preventDefault(); send(); } };
    const send = () => { const v = input.value; if (!v.trim()) return; input.value = ''; sync(); input.blur(); Answer.open = false; Chat.sendText(v); };
    $('fab').onclick = () => Answer.show();
    $('ansClose').onclick = () => Answer.hide();
    $('btnSend').onclick = send;
    Recorder.setup();
  }

  // -------------------------------------------------------------- recorder
  async function toWav16k(blob) {
    const buf = await blob.arrayBuffer();
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    let audio;
    try { audio = await ctx.decodeAudioData(buf.slice(0)); } finally { try { ctx.close(); } catch (_) {} }
    const rate = 16000; const len = Math.max(1, Math.ceil(audio.duration * rate));
    const off = new OfflineAudioContext(1, len, rate);
    const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start();
    const out = await off.startRendering();
    const ch = out.getChannelData(0);
    const ab = new ArrayBuffer(44 + ch.length * 2); const v = new DataView(ab);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + ch.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, ch.length * 2, true);
    for (let i = 0; i < ch.length; i++) { const s = Math.max(-1, Math.min(1, ch[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return { wav: new Uint8Array(ab), seconds: audio.duration };
  }
  window.__toWav16k = toWav16k;
  window.__chat = Chat;
  window.__answer = { show: () => Answer.show() };

  const Recorder = {
    rec: null, chunks: [], stream: null, t0: 0, timer: null, cancelled: false,
    setup() {
      const mic = $('btnMic');
      let holdTimer = null; let holding = false;
      mic.addEventListener('pointerdown', (e) => { e.preventDefault(); holding = false; holdTimer = setTimeout(() => { holding = true; this.start(); }, 220); });
      mic.addEventListener('pointerup', () => { clearTimeout(holdTimer); if (holding) this.stop(false); else if (this.rec) this.stop(false); else this.start(); });
      mic.addEventListener('pointerleave', () => { clearTimeout(holdTimer); });
      $('recCancel').onclick = () => this.stop(true);
      $('recSend').onclick = () => this.stop(false);
    },
    async start() {
      if (this.rec) return;
      if (blockOffline('Bài nói')) return;
      try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }); }
      catch (e) { toast('🎙️ Cần cấp quyền micro để gửi giọng nói.'); return; }
      this.chunks = []; this.cancelled = false;
      this.rec = new MediaRecorder(this.stream);
      this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.rec.onstop = () => this.finish();
      this.rec.start(250); this.t0 = Date.now();
      if (ads()) ads().block('recording', true);
      $('btnMic').classList.add('rec'); $('recBar').hidden = false;
      this.timer = setInterval(() => { const s = Math.floor((Date.now() - this.t0) / 1000); $('recTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s >= 300) this.stop(false); }, 250);
    },
    stop(cancel) { if (!this.rec) return; this.cancelled = cancel; try { this.rec.stop(); } catch (_) { this.finish(); } },
    async finish() {
      clearInterval(this.timer); $('btnMic').classList.remove('rec'); $('recBar').hidden = true;
      if (ads()) ads().block('recording', false);
      try { this.stream.getTracks().forEach((t) => t.stop()); } catch (_) {}
      const chunks = this.chunks; const type = (this.rec && this.rec.mimeType) || 'audio/webm';
      this.rec = null;
      if (this.cancelled || !chunks.length) return;
      if (Date.now() - this.t0 < 600) { toast('Giữ nút 🎙️ lâu hơn một chút để ghi âm.'); return; }
      try { const { wav, seconds } = await toWav16k(new Blob(chunks, { type })); Chat.sendVoice(wav, seconds); }
      catch (e) { toast('Không xử lý được bản ghi âm: ' + e.message); }
    },
  };

  // ----------------------------------------------------------------- webapp
  const ROUTES = [
    [/^\/webapp\/api-key\/?$/, '/webapp/api-key.html', '🔑 API Key'],
    [/^\/webapp\/voice\/?$/, '/webapp/voice.html', '🎙️ Hội thoại AI Live'],
    [/^\/webapp\/translator\/?$/, '/webapp/translator.html', '🌐 Phiên dịch giọng nói Live'],
    [/^\/webapp\/taobai\/?$/, '/webapp/taobai.html', '🖼️ Xưởng tạo bài từng bước'],
    [/^\/webapp\/hoc-homnay\/?$/, '/webapp/hoc_homnay.html', '📚 Bài học AI'],
    [/^\/webapp\/exam(\.html)?\/?$/, '/webapp/exam.html', '🎓 Luyện thi IELTS & SAT'],
    [/^\/webapp\/grammar(\.html)?\/?$/, '/webapp/grammar.html', '📖 Ngữ pháp A1 → C2'],
    // 07/12/2026 (đợt 24): Luyện nói / nghe / viết / Kiểm tra là trang riêng (nút Back lùi từng bước trong trang), không còn menu chat
    [/^\/webapp\/speaking(\.html)?\/?$/, '/webapp/speaking.html', '🎤 Luyện nói'],
    [/^\/webapp\/listening(\.html)?\/?$/, '/webapp/listening.html', '🎧 Luyện nghe'],
    [/^\/webapp\/writing(\.html)?\/?$/, '/webapp/writing.html', '✍️ Luyện viết'],
    [/^\/webapp\/quiz(\.html)?\/?$/, '/webapp/quiz.html', '📝 Kiểm tra'],
    [/^\/webapp\/vip(-content)?\/?$/, '/webapp/vip.html', (u) => (u.searchParams.get('teacher') === '1' || u.searchParams.get('mode') === 'teacher') ? '👩‍🏫 Gặp giáo viên' : '🎓 Luyện thi IELTS & SAT'],
    [/^\/webapp\/tu6000\/?(index\.html)?$/, '/webapp/vocab6000/index.html', '📚 Học 6000 từ'],
    [/^\/webapp\/taobai\.html$/, '/webapp/taobai.html', '🖼️ Xưởng tạo bài từng bước'],
    [/^\/webapp\/hoc_homnay\.html$/, '/webapp/hoc_homnay.html', '📚 Bài học AI'],
  ];
  // 07/12/2026 (đợt 22): Luyện thi IELTS & SAT CHỈ DÀNH CHO PRO, không dùng thử – chặn ở MỌI đường mở WebApp (thẻ Luyện thi, liên kết trong chat/bài học/kế hoạch,
  // link cũ /webapp/vip?mode=exam…): không phải PRO → mở trang PRO (AppPro.requirePro) và không mở exam.html. Trang exam.js còn tự khóa lần nữa (tải thẳng vào khung).
  function examBlocked(url) {
    const P = window.AppPro; if (!P || !P.isLocked) return false;
    let src = ''; try { src = mapWebAppUrl(url).src; } catch (_) { return false; }
    return /^\/webapp\/exam\.html/.test(src) && !P.requirePro('exam', { source: 'exam' });
  }
  function mapWebAppUrl(url) {
    let u; try { u = new URL(url, location.href); } catch (_) { return { src: url, title: 'WebApp' }; }
    // 07/12/2026: Luyện thi đã chuyển sang trang riêng exam.html; link cũ /webapp/vip?mode=exam (không phải giáo viên) → exam.html
    if (/^\/webapp\/vip(-content)?(\.html)?\/?$/.test(u.pathname) && !(u.searchParams.get('teacher') === '1' || u.searchParams.get('mode') === 'teacher')) return { src: '/webapp/exam.html' + u.hash, title: '🎓 Luyện thi IELTS & SAT' };
    for (const [rx, file, title] of ROUTES) if (rx.test(u.pathname)) return { src: file + u.search + u.hash, title: typeof title === 'function' ? title(u) : title };
    return { src: u.pathname + u.search + u.hash, title: 'WebApp' };
  }
  // Tiêu đề thanh trên theo trang đang mở trong khung (kể cả khi trang tự chuyển sang trang khác: voice → translator…)
  function frameTitle(href) {
    let u; try { u = new URL(href, location.href); } catch (_) { return ''; }
    for (const [rx, file, title] of ROUTES) if (u.pathname === file || rx.test(u.pathname)) return typeof title === 'function' ? title(u) : title;
    return '';
  }
  const frameKey = (h) => { try { const u = new URL(h, location.href); u.searchParams.delete('v'); return u.pathname + u.search; } catch (_) { return String(h || ''); } };
  const WebApp = {
    // 07/12/2026: nút Back. hist = các trang đã mở trong khung từ lúc mở WebApp (mỗi mục { href, title }); trang chuyển
    // sang trang khác (location.href, AppHost.openWebApp) thì thêm mục, quay lại trang ngay trước thì bỏ mục cuối.
    hist: [], goingBack: false, pendingTitle: '', canReport: true,
    setTitle(waT) {
      // 07/12/2026: trang Gặp giáo viên hiện ảnh cô Lily thay emoji 👩‍🏫 (tiêu đề chữ giữ nguyên)
      if (/^👩‍🏫\s*/u.test(waT)) {
        const img = document.createElement('img');
        img.className = 'wa-ava'; img.src = `webapp/${Teacher.id()}_avatar.webp`; img.alt = ''; img.width = img.height = 26;   // đợt 18: Lily / Leo
        $('waTitle').replaceChildren(img, document.createTextNode(waT.replace(/^👩‍🏫\s*/u, '')));
      } else $('waTitle').textContent = String(waT || '').replace(/^[\p{Extended_Pictographic}\u{FE0F}\u{200D}\s]+/u, '') || waT;
      // 07/12/2026 (đợt 16): bỏ emoji đầu tiêu đề để thanh trên giống thanh tiêu đề của app (Học tập, Cá nhân…)
    },
    open(url, label) {
      if (examBlocked(url)) return;
      if (!this.isOpen()) { this.hist = []; this.goingBack = false; }
      const { src, title } = mapWebAppUrl(url);
      const waT = title !== 'WebApp' ? title : (label || title);
      this.setTitle(waT); this.pendingTitle = waT;
      $('webapp').hidden = false;
      this.canReport = !/privacy|api-key/.test(src); $('waReport').hidden = !this.canReport;
      if (ads()) ads().onWebApp(true);
      // tham số chống cache phải đứng TRƯỚC #hash (vd. /webapp/tu6000/#/learn)
      const hi = src.indexOf('#'); const base = hi >= 0 ? src.slice(0, hi) : src; const hash = hi >= 0 ? src.slice(hi) : '';
      $('waFrame').src = base + (base.includes('?') ? '&' : '?') + 'v=' + BUILD + hash;
    },
    // Khung tải xong một trang: ghi vào hist (hoặc nhận ra đây là quay lại / tải lại)
    onLoad() {
      if (!this.isOpen()) return;
      let w, href; try { w = $('waFrame').contentWindow; href = w.location.href; } catch (_) { return; }
      if (!href || href === 'about:blank') return;
      const H = this.hist, top = H[H.length - 1], k = frameKey(href);
      const title = this.pendingTitle || frameTitle(href) || (top && top.title) || $('waTitle').textContent || 'WebApp';
      if (this.goingBack && top) { top.href = href; this.setTitle(top.title); }
      else if (H.length >= 2 && frameKey(H[H.length - 2].href) === k) { H.pop(); H[H.length - 1].href = href; this.setTitle(H[H.length - 1].title); }
      else if (top && frameKey(top.href) === k) top.href = href;   // tải lại cùng trang
      else { H.push({ href, title }); this.setTitle(title); }
      this.goingBack = false; this.pendingTitle = '';
      this.canReport = !/privacy|api-key/.test(href); $('waReport').hidden = !this.canReport;
      // nhớ cả #hash hiện tại để quay lại đúng màn (vd. exam.html#/sat)
      try { w.addEventListener('hashchange', () => { const cur = this.hist[this.hist.length - 1]; try { if (cur && frameKey(cur.href) === frameKey(w.location.href)) cur.href = w.location.href; } catch (_) {} }); } catch (_) {}
    },
    // Nút Back khi đang mở WebApp: trang tự lùi (AppBack trong inpage.js) → trang trước trong khung → đóng hẳn
    back() {
      try { const w = $('waFrame').contentWindow; if (w && w.AppBack && w.AppBack.handle()) return 'page'; } catch (_) {}
      if (this.hist.length > 1) {
        this.hist.pop(); const prev = this.hist[this.hist.length - 1];
        this.goingBack = true; this.setTitle(prev.title);
        try { $('waFrame').contentWindow.location.replace(prev.href); } catch (_) { $('waFrame').src = prev.href; }
        return 'prev';
      }
      this.close();
      return 'close';
    },
    close() {
      $('webapp').hidden = true; $('waFrame').src = 'about:blank'; this.hist = []; this.goingBack = false; this.pendingTitle = '';
      pushKeys();
      if (ads()) ads().onWebApp(false);
      if (UI.view === 'home') Home.refresh();
      if (UI.view === 'learn') Hubs.refreshLearn();
      if (UI.view === 'progress') Progress.render();
      if (UI.view === 'settings') { pushKeys(); renderSettings(); }
      if (UI.view === 'guide') { pushKeys(); const st = document.querySelector('#guideBody .gstat'); if (st) { const n = appKeys().gemini.length; st.className = 'gstat ' + (n ? 'ok' : 'no'); st.innerHTML = n ? `✅ Bạn đang có <b>${n}</b> key trên máy. Gia sư đã sẵn sàng.` : '⛔ Bạn chưa nhập key nào. Làm theo các bước dưới đây (khoảng 3 phút).'; } }
      Server.call('flush').catch(() => {});
      Notify.refresh();
    },
    isOpen() { return !$('webapp').hidden; },
  };
  // 07/12/2026 (đợt 16): nút ‹ của thanh trên = về lại màn của app (giống ‹ của các màn con Bài học, Kho bài…). Lùi từng bước
  // trong trang dùng nút ‹ riêng của trang hoặc nút Back của Android (WebApp.back(), đợt 15).
  $('waClose').onclick = () => WebApp.close();
  // Nút 🚩 giữ trên thanh (CH Play: báo cáo nội dung AI phải dễ thấy). Nút ⋮: bảng Tùy chọn (tải lại trang, báo cáo, đóng trang) thay nút ⟳.
  $('waReport').onclick = () => Report.open('webapp');
  $('waMore').onclick = () => {
    const row = (act, icon, k, title, sub, cls) => `<button class="set-row${cls || ''}" data-wa="${act}"><span class="ri" style="--k:${k}">${ico(icon)}</span><span class="rt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
    sheet(`<h2>${esc($('waTitle').textContent || 'Trang')}</h2><div class="sh-list">
      ${row('reload', 'i-reload', 'var(--c-info)', 'Tải lại trang', 'Dùng khi trang đứng hoặc hiển thị chưa đúng')}
      ${WebApp.canReport ? row('report', 'i-flag', 'var(--c-warning)', 'Báo cáo nội dung AI', 'Gặp nội dung không phù hợp hoặc sai kiến thức') : ''}
      ${row('close', 'i-back', 'var(--c-muted)', 'Đóng trang', 'Về lại màn của app')}</div>
      <button class="btn wide" data-sheet-close>Hủy</button>`, (c) => {
      c.querySelectorAll('[data-wa]').forEach((b) => { b.onclick = () => {
        const a = b.dataset.wa; closeSheet();
        if (a === 'reload') { try { $('waFrame').contentWindow.location.reload(); } catch (_) {} }
        else if (a === 'report') Report.open('webapp');
        else WebApp.close();
      }; });
    }, { kind: 'wa-more' });
  };
  $('waFrame').addEventListener('load', () => WebApp.onLoad());

  // ----------------------------------------------------- local api for iframes
  function b64ToU8(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function u8ToB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  const AUDIO_FIELDS = ['audio_data', 'audio', 'audio_b64'];
  async function normalizeAudioJson(text) {
    // The bot ran ffmpeg on the server; on device we decode webm/ogg/mp4 with WebAudio -> WAV 16 kHz.
    let data; try { data = JSON.parse(text); } catch (_) { return text; }
    if (!data || typeof data !== 'object') return text;
    let changed = false;
    for (const f of AUDIO_FIELDS) {
      const v = data[f]; if (typeof v !== 'string' || v.length < 64) continue;
      const raw = v.includes(',') && v.startsWith('data:') ? v.split(',', 2)[1] : v;
      let u8; try { u8 = b64ToU8(raw); } catch (_) { continue; }
      const h = String.fromCharCode(...u8.subarray(0, 4));
      if (h === 'RIFF') continue;
      try { const { wav } = await toWav16k(new Blob([u8])); data[f] = u8ToB64(wav); if ('mime' in data || f === 'audio_data') data.mime = 'audio/wav'; changed = true; } catch (_) {}
    }
    return changed ? JSON.stringify(data) : text;
  }
  if (window.AppPro) window.AppPro.onChange(() => { if (UI.view === 'settings' && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#settingsBody input'))) renderSettings(); });
  window.AppHost = {
    build: BUILD,
    userName: () => appKeys().first_name || 'Bạn',
    userId: 1000001,
    // Số API key trên máy (không trả key) – inpage.js dùng để hiện banner "Chưa có API key" trong WebApp
    keyCount: () => appKeys().gemini.length,
    async apiFetch(req) {
      // req: {method,url,headers,bodyText|bodyBytes}
      // Gói PRO (06/12/2026): buổi Live của giáo viên / Hội thoại Live / Phiên dịch Live (đợt 22) đi qua đây → AppPro đếm lượt miễn phí,
      // hết lượt thì trả 402 (WebApp hiện thông báo) và mở trang PRO. Xem src/premium.js.
      const proCtx = {};
      const blocked = window.AppPro ? await window.AppPro.beforeApi(req, proCtx) : null;
      if (blocked) return blocked;
      await waitReady();
      let body = null;
      if (req.bodyText != null) {
        let t = req.bodyText;
        if (/json/i.test((req.headers && (req.headers['content-type'] || req.headers['Content-Type'])) || '') || /^\s*[{[]/.test(t)) t = await normalizeAudioJson(t);
        body = new TextEncoder().encode(t);
      } else if (req.bodyBytes) body = new Uint8Array(req.bodyBytes);
      const res = await Server.http({ method: req.method || 'GET', url: req.url, headers: req.headers || {} }, body);
      const out = { status: res.meta.status, headers: res.meta.headers || {}, body: res.body };
      if (proCtx.proFeature && window.AppPro) { try { window.AppPro.afterApi(req, out, proCtx); } catch (_) {} }
      return out;
    },
    openWebApp: (u, label) => WebApp.open(u, label), closeWebApp: () => WebApp.close(), openExternal, toast,
    // 07/12/2026 (đợt 16): trang WebApp mở bảng trượt Quản lý API key của app (nằm trên trang, không rời trang).
    // opts.from = tên trang (hiện ở lời nhắc); nạp thêm key xong và đóng bảng → tải lại trang để trang dùng key mới.
    openKeys(opts) { KeySheet.open({ from: String((opts && opts.from) || '').slice(0, 40), reload: true }); return true; },
    // 07/12/2026 (đợt 17): trang WebApp đổi chế độ màu của CẢ app (nút 🌙 / Cài đặt của 6000 từ) – auto|light|dark
    setTheme(m) { if (window.AppTheme) window.AppTheme.set(m); },
    // 07/12/2026 (đợt 18): trang vừa đổi giáo viên/giọng (AppWebView.teacher.save) → vỏ app đổi ảnh + tên ngay
    teacherChanged() { Teacher.apply(); },
    theme: () => (window.AppTheme ? { mode: window.AppTheme.mode(), resolved: window.AppTheme.resolved() } : { mode: 'auto', resolved: 'light' }),
    // 07/12/2026: trang WebApp mở một mục chat của gia sư (vd. Ngữ pháp → 'menu:grammar'); chỉ nhận mã menu:<tên>
    openTile(t) {
      if (!/^menu:[a-z_]+$/.test(String(t || ''))) return;
      if (SKILL_PAGES[t]) { WebApp.open(SKILL_PAGES[t][0], SKILL_PAGES[t][1]); return; }   // đợt 24: sang trang kỹ năng khác ngay trong khung (Back quay lại trang trước)
      WebApp.close(); Chat.tile(t);
    },
    // Nút "bật ảnh minh họa" trong trang Tạo bài / Học hôm nay
    cloudflareHelp(where) {
      if (WebApp.isOpen()) WebApp.close();
      if (where === 'settings') {
        UI.show('settings');
        setTimeout(() => { const bx = $('fCfBox'); if (bx) bx.open = true; const t = $('fCfTok'); if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); t.focus({ preventScroll: true }); } }, 350);
        return;
      }
      openGuide('key');
      setTimeout(() => { const h = [...document.querySelectorAll('#g-key .gh')].find((x) => /Cloudflare|ảnh minh họa/i.test(x.textContent)) || [...document.querySelectorAll('#g-key .gh')].pop(); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 450);
    },
    plugin,
    isNative,
    // Bộ chọn model: pick(loại, hồ sơ) → danh sách ID mới nhất trước (null nếu chưa có), report(model, ok, status, loại)
    models: { pick: (c, p) => Models.pick(c, p), info: (m) => Models.info(m), report: (m, ok, st, c, msg) => Models.report(m, ok, st, c, msg), ready: () => !!(Models.snap && Models.snap.categories) },
    usage: { count: (f, m, ok) => AIUsageJS.count(f, m, ok) },
    // GĐ9: hộp thoại bằng sheet của app + bảng lỗi Gemini tiếng Việt dùng chung
    dialog: {
      alert: (msg) => dialog({ message: msg, buttons: [{ id: 'ok', type: 'ok' }], dismiss: 'ok' }),
      confirm: (msg) => dialog({ message: msg, buttons: [{ id: 'cancel', type: 'cancel' }, { id: 'ok', type: 'ok' }] }).then((id) => id === 'ok'),
      popup: (p) => dialog(p),
    },
    friendlyGeminiError,
  };
  let readyResolvers = [];
  function waitReady() { return Server.ready ? Promise.resolve() : new Promise((r) => readyResolvers.push(r)); }

  // ---------------------------------------------------- bridge (worker->main)
  const Bridge = {
    async handle(m) {
      let meta = {}; let bytes = null;
      try {
        if (m.op === 'native_http') meta = await nativeHttp(m.meta);
        else meta = { error: 'unknown bridge op ' + m.op };
      } catch (e) { meta = { error: String(e.message || e) }; }
      Server.send({ type: 'bridge_res', id: m.id, meta, bytes });
    },
  };
  // GĐ8: cầu nối HTTP gốc (vượt CORS) chỉ cho các host thật sự dùng: Cloudflare FLUX (app_runtime.generate_image_async)
  // và Google Form báo cáo. Host khác → trả lỗi, không gửi.
  const NATIVE_HTTP_HOSTS = ['api.cloudflare.com', 'docs.google.com'];
  function nativeHttpAllowed(url) {
    try { const u = new URL(String(url || '')); return u.protocol === 'https:' && NATIVE_HTTP_HOSTS.includes(u.hostname); } catch (_) { return false; }
  }
  async function nativeHttp(r) {
    if (!nativeHttpAllowed(r && r.url)) {
      let host = ''; try { host = new URL(String(r && r.url)).hostname; } catch (_) { host = String(r && r.url).slice(0, 60); }
      console.warn('[native_http] chặn host ngoài danh sách cho phép:', host);
      return { error: 'Host không được phép qua cầu nối HTTP của app: ' + host };
    }
    const Http = plugin('CapacitorHttp');
    if (isNative && Http) {
      const opts = { url: r.url, method: r.method || 'GET', headers: { ...(r.headers || {}) }, connectTimeout: r.timeout_ms || 60000, readTimeout: r.timeout_ms || 60000, responseType: 'text' };
      if (r.multipart) {
        // Capacitor Android chỉ ghi phần thân khi đã có header Content-Type (không có → gửi yêu cầu RỖNG).
        // Đặt "multipart/form-data" không kèm boundary: Capacitor tự sinh boundary và sửa lại header.
        opts.dataType = 'formData';
        opts.headers['Content-Type'] = 'multipart/form-data';
        opts.data = Object.entries(r.multipart).map(([key, value]) => ({ key, value: String(value), type: 'string' }));
      }
      else if (r.json) { opts.data = r.json; opts.headers['Content-Type'] = 'application/json'; }
      const res = await Http.request(opts);
      return { status: res.status, body: typeof res.data === 'string' ? res.data : JSON.stringify(res.data) };
    }
    const init = { method: r.method || 'GET', headers: r.headers || {} };
    if (r.multipart) { const fd = new FormData(); for (const [k, v] of Object.entries(r.multipart)) fd.append(k, v); init.body = fd; }
    else if (r.json) { init.body = JSON.stringify(r.json); init.headers['Content-Type'] = 'application/json'; }
    const res = await fetch(r.url, init);
    return { status: res.status, body: await res.text() };
  }

  // ------------------------------------------- báo cáo nội dung AI (chính sách AI-Generated Content của Google Play)
  // Người học báo cáo nội dung AI xúc phạm / không phù hợp / sai mà KHÔNG phải rời app. Báo cáo luôn được lưu trên máy;
  // nếu bản build có REPORT_FORM_* thì gửi ngay vào Google Form của nhà phát triển (gửi lại khi có mạng).
  const AppCfg = {
    data: null,
    async get() {
      if (this.data) return this.data;
      try { this.data = await (await fetch('app.config.json?v=' + BUILD)).json(); } catch (_) { this.data = {}; }
      return this.data;
    },
  };
  const redact = redactSecrets;
  const Report = {
    REASONS: [['offensive', '🤬 Xúc phạm, thù ghét, quấy rối'], ['sexual', '🔞 Tình dục hoặc không phù hợp'], ['danger', '⚠️ Bạo lực, nguy hiểm, phạm pháp'],
      ['wrong', '❌ Sai kiến thức nghiêm trọng'], ['other', '💬 Lý do khác']],
    list() { return LS.get('app_reports', []); },
    capture(where) {
      let title = '', text = '';
      if (where === 'webapp') {
        title = $('waTitle').textContent;
        try { const d = $('waFrame').contentDocument; text = d && d.body ? d.body.innerText : ''; } catch (_) {}
      } else {
        title = $('viewTitle').textContent;
        const f = $('screen').querySelector('.focus') || $('screen');
        text = f ? f.innerText : '';
      }
      return { title: title.trim().slice(0, 120), excerpt: redact(text).replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500) };
    },
    open(where) {
      const cap = this.capture(where);
      sheet(`<div class="rep"><h2>🚩 Báo cáo nội dung AI</h2>
        <p class="note">Nội dung trong app do AI tạo ra và có thể sai hoặc không phù hợp. Hãy cho chúng tôi biết để cải thiện bộ lọc.</p>
        <div class="rep-reasons">${this.REASONS.map(([k, t], i) => `<label><input type="radio" name="rr" value="${k}"${i ? '' : ' checked'}><span>${esc(t)}</span></label>`).join('')}</div>
        <label class="field"><span>Mô tả thêm (không bắt buộc)</span><textarea id="repNote" rows="3" maxlength="600" placeholder="Ví dụ: câu trả lời có từ ngữ thô tục…"></textarea></label>
        <details class="rep-prev"><summary>Nội dung sẽ được gửi kèm (${esc(cap.title || 'màn hiện tại')})</summary><pre>${esc(cap.excerpt || '(không đọc được nội dung màn hình)')}</pre></details>
        <p class="tiny muted">Không gửi API key, tên hay dữ liệu học tập khác của bạn.</p>
        <div class="rep-act"><button class="btn" id="repCancel">Hủy</button><button class="btn pri" id="repSend">Gửi báo cáo</button></div></div>`, (c) => {
        $('sheet').classList.add('top');
        c.querySelector('#repCancel').onclick = () => { $('sheet').classList.remove('top'); closeSheet(); };
        c.querySelector('#repSend').onclick = async () => {
          const reason = (c.querySelector('input[name=rr]:checked') || {}).value || 'other';
          const rep = { id: Date.now().toString(36), at: new Date().toISOString(), where, reason, note: redact(c.querySelector('#repNote').value.trim()).slice(0, 600), ...cap, build: BUILD, sent: false };
          const all = this.list(); all.unshift(rep); LS.set('app_reports', all.slice(0, 50));
          $('sheet').classList.remove('top'); closeSheet();
          const ok = await this.send(rep);
          const cfg = await AppCfg.get();
          if (ok) toast('✅ Đã gửi báo cáo. Cảm ơn bạn!');
          else if (cfg.reportEmail) sheet(`<h2>🚩 Đã lưu báo cáo</h2><p class="note">Báo cáo đã được ghi lại trong app${cfg.reportForm ? ' và sẽ tự gửi lại khi có mạng' : ''}. Bạn cũng có thể gửi ngay qua email cho nhà phát triển.</p><button class="btn pri" id="repMail">✉️ Gửi qua email</button><button class="btn" id="repOk">Xong</button>`, (c2) => {
            c2.querySelector('#repOk').onclick = closeSheet;
            c2.querySelector('#repMail').onclick = () => { closeSheet(); openExternal(`mailto:${cfg.reportEmail}?subject=${encodeURIComponent('[English AI Tutor] Báo cáo nội dung AI')}&body=${encodeURIComponent(this.format(rep))}`); };
          });
          else toast('✅ Đã ghi nhận báo cáo. Cảm ơn bạn!');
        };
      });
    },
    format(r) {
      const label = (this.REASONS.find(([k]) => k === r.reason) || ['', r.reason])[1];
      return `🚩 Báo cáo nội dung AI\nLý do: ${label}\nMàn: ${r.where} · ${r.title}\nThời gian: ${r.at}\nBản: ${r.build}\n${r.note ? 'Ghi chú: ' + r.note + '\n' : ''}\n--- Nội dung ---\n${r.excerpt}`.slice(0, 3900);
    },
    async send(r) {
      // Gửi vào Google Form của nhà phát triển (địa chỉ gửi công khai, không cần khóa bí mật trong app).
      const cfg = await AppCfg.get(); const f = cfg.reportForm;
      if (!f || !f.id || !f.entry) return false;
      try {
        const body = `${encodeURIComponent(f.entry)}=${encodeURIComponent(this.format(r))}`;
        const url = `https://docs.google.com/forms/d/e/${encodeURIComponent(f.id)}/formResponse`;
        const Http = plugin('CapacitorHttp');
        let status = 0;
        if (isNative && Http) status = (await Http.request({ url, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: body, connectTimeout: 20000, readTimeout: 20000 })).status;
        else { await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body }); status = 200; }
        if (status < 200 || status >= 400) return false;
        const all = this.list(); const it = all.find((x) => x.id === r.id); if (it) { it.sent = true; LS.set('app_reports', all); }
        return true;
      } catch (_) { return false; }
    },
    async retry() { for (const r of this.list().filter((x) => !x.sent).slice(0, 5)) await this.send(r); },
  };
  window.__report = Report;

  // ---------------------------------------------------------- notifications
  const Notify = {
    async refresh() {
      const LN = plugin('LocalNotifications');
      if (!isNative || !LN || !Server.ready) return;
      try {
        const { result: plan } = await Server.call('notification_plan');
        const perm = await LN.checkPermissions();
        if (perm.display !== 'granted') { const p = await LN.requestPermissions(); if (p.display !== 'granted') return; }
        await LN.cancel({ notifications: [{ id: 1001 }, { id: 1002 }] }).catch(() => {});
        const deviceOffset = -new Date().getTimezoneOffset() / 60;
        const toLocal = (h, m, tz) => { let mins = (h * 60 + m) - Math.round((tz - deviceOffset) * 60); mins = ((mins % 1440) + 1440) % 1440; return { hour: Math.floor(mins / 60), minute: mins % 60 }; };
        const list = [];
        if (plan && plan.push && plan.push.time) {
          const [h, mm] = String(plan.push.time).split(':').map(Number);
          list.push({ id: 1001, title: '🗺️ Từ mới hôm nay đã sẵn sàng', body: 'Mở English AI Tutor để nhận danh sách 6000 từ của hôm nay.', schedule: { on: toLocal(h, mm || 0, plan.push.tz_offset ?? 7), allowWhileIdle: true }, isExactNotification: false });
        }
        if (plan && plan.review && plan.review.hour != null) {
          list.push({ id: 1002, title: '🔁 Đến giờ ôn tập', body: 'Các lỗi và từ đang đến hạn ôn chờ bạn. Mở app để ôn nhanh 5 phút.', schedule: { on: toLocal(plan.review.hour, 5, plan.review.tz_offset ?? 7), allowWhileIdle: true }, isExactNotification: false });
        }
        if (list.length) await LN.schedule({ notifications: list });
      } catch (e) { console.warn('notifications', e); }
    },
  };

  // ------------------------------------------------------------- cá nhân (hồ sơ + cài đặt)
  const LANG_VI = { vi: 'Tiếng Việt', en: 'Tiếng Anh', both: 'Song ngữ' };
  const SUPPORT_VI = { support: 'Giải thích bằng tiếng Việt', balanced: 'Cân bằng Việt – Anh', immersion: 'Chỉ tiếng Anh', english: 'Chỉ tiếng Anh', english_only: 'Chỉ tiếng Anh', bilingual: 'Cân bằng Việt – Anh', none: 'Chỉ tiếng Anh' };
  // Lựa chọn hồ sơ học (mã gửi set_profile ↔ giá trị bot lưu trong CSDL ↔ nhãn tiếng Việt hiển thị). Khớp PROFILE_CHOICES (app_runtime.py).
  const LEVELS = [['A1', 'Mới bắt đầu'], ['A2', 'Sơ cấp'], ['B1', 'Trung cấp'], ['B2', 'Trung cao cấp'], ['C1', 'Cao cấp'], ['C2', 'Thành thạo']];
  const PF = {
    level: { title: 'Trình độ hiện tại', opts: LEVELS.map(([v, d]) => [v, v, v, d]) },
    target_level: { title: 'Trình độ mục tiêu', opts: LEVELS.map(([v, d]) => [v, v, v, d]) },
    goal: { title: 'Mục tiêu học', opts: [['conversation', 'Giao tiếp', 'Giao tiếp', 'Nói chuyện hằng ngày'], ['business', 'Công việc', 'Công việc', 'Email, họp, thuyết trình'], ['travel', 'Du lịch', 'Du lịch', 'Sân bay, khách sạn, hỏi đường'], ['exam', 'Thi cử', 'Thi cử', 'IELTS, TOEIC, thi ở trường'], ['fluency', 'Tự tin nói chuyện', 'Tự tin nói chuyện', 'Nói trôi chảy, bớt ngại'], ['general', 'Học toàn diện', 'Học toàn diện', 'Đủ 4 kỹ năng']] },
    teacher: { title: 'Giáo viên AI', opts: [['friendly', 'Friendly Teacher', 'Thân thiện', 'Động viên, giải thích nhẹ nhàng'], ['strict', 'Strict Teacher', 'Nghiêm khắc', 'Yêu cầu cao, sửa từng lỗi'], ['partner', 'Conversation Partner', 'Bạn trò chuyện', 'Nói chuyện tự nhiên như bạn bè'], ['exam', 'IELTS / Exam Coach', 'Luyện thi', 'Theo tiêu chí chấm IELTS'], ['business', 'Business English Coach', 'Tiếng Anh công việc', 'Ngữ cảnh văn phòng']] },
    correction: { title: 'Cách sửa lỗi', opts: [['gentle', 'Nhẹ nhàng', 'Nhẹ nhàng', 'Chỉ sửa lỗi quan trọng'], ['teacher', 'Giáo viên', 'Như giáo viên', 'Sửa và giải thích ngắn'], ['strict', 'Sửa kỹ', 'Sửa kỹ', 'Sửa mọi lỗi, kể cả lỗi nhỏ'], ['conversation', 'Không sửa khi nói', 'Không ngắt khi nói', 'Để bạn nói hết, tổng kết lỗi sau']] },
    support: { title: 'Hỗ trợ tiếng Việt', opts: [['support', 'support', 'Giải thích bằng tiếng Việt', 'Hợp với người mới học'], ['balanced', 'balanced', 'Cân bằng Việt – Anh', 'Giải thích ngắn hai thứ tiếng'], ['immersion', 'immersion', 'Chỉ tiếng Anh', 'Đắm mình hoàn toàn trong tiếng Anh']] },
    daily_goal: { title: 'Mục tiêu mỗi ngày', opts: [1, 2, 3, 5, 10].map((n) => [n, n, n + ' bài/ngày', n === 1 ? 'Nhẹ nhàng, dễ duy trì' : n >= 5 ? 'Cường độ cao' : '']) },
  };
  // Giá trị đang lưu → nhãn tiếng Việt (giá trị cũ/lạ thì hiện nguyên văn)
  const pfLabel = (key, stored) => { if (stored == null || stored === '') return '–'; const o = PF[key].opts.find((x) => String(x[1]) === String(stored) || String(x[0]) === String(stored)); return o ? String(o[2]) : String(key === 'support' ? (SUPPORT_VI[stored] || stored) : stored); };
  const Prof = {
    data: null,
    // 07/12/2026: chép trình độ hồ sơ ra localStorage cho "Lựa chọn trình độ khi nói chuyện" (LiveLevel.USER_KEY trong
    // bot/webapp/live_teacher.js) – mặc định mức nói chuyện với giáo viên = trình độ hiện tại của người dùng.
    mirror(p) { try { const lv = String((p && p.level) || '').toUpperCase().slice(0, 2); if (/^[ABC][12]$/.test(lv)) localStorage.setItem('english_coach_user_level', lv); } catch (_) {} },
    async load() {
      if (!Server.ready) return false;
      try { const { result } = await Server.call('profile_settings'); if (!result || !result.ok) return false; const changed = JSON.stringify(result) !== JSON.stringify(this.data); this.data = result; this.mirror(result.profile); return changed; }
      catch (_) { return false; }
    },
    async set(arg) {
      const { result } = await Server.call('set_profile', null, arg);
      if (result && result.ok) { this.data = { ok: true, profile: result.profile, settings: result.settings }; Data.dash = null; Data.ins = null; this.mirror(result.profile); }
      return result;
    },
  };
  // Bảng chọn ngay trong tab Cá nhân (không chuyển sang màn chat)
  function pickProfile(key, current, ctx) {
    const def = PF[key];
    const cur = def.opts.find((x) => String(x[1]) === String(current) || String(x[0]) === String(current));
    // Trình độ mục tiêu: chỉ các bậc CAO HƠN trình độ hiện tại (A1 → chọn được A2…C2); đang C2 thì giữ C2
    const li = (v) => LEVELS.findIndex((x) => x[0] === v);
    const low = (o) => key === 'target_level' && ctx && li(ctx.level) >= 0 && li(ctx.level) < 5 && li(o[0]) <= li(ctx.level);
    const sub = key === 'target_level' && ctx && ctx.level ? `<div class="small muted" style="margin:-4px 0 10px">Trình độ hiện tại của bạn: <b>${esc(ctx.level)}</b>. Chọn trình độ muốn đạt tới.</div>`
      : key === 'level' ? '<div class="small muted" style="margin:-4px 0 10px">Nếu trình độ mới cao hơn mục tiêu, app tự nâng mục tiêu lên một bậc.</div>' : '';
    sheet(`<h2>${esc(def.title)}</h2>${sub}<div class="choices pf-choices">${def.opts.map((o, i) => low(o) ? '' : `<button class="choice${cur === o ? ' on' : ''}" data-i="${i}" style="--tc:var(--c-primary)"><span class="cl"><b>${esc(String(o[2]))}</b>${o[3] ? `<small>${esc(o[3])}</small>` : ''}</span>${cur === o ? '<span class="pf-ck" aria-label="Đang chọn">✓</span>' : ''}</button>`).join('')}</div>
      <button class="btn" id="pfCancel" style="width:100%">Đóng</button>`, (c) => {
      c.querySelector('#pfCancel').onclick = closeSheet;
      c.querySelectorAll('[data-i]').forEach((b) => { b.onclick = async () => {
        const o = def.opts[Number(b.dataset.i)];
        if (o === cur) { closeSheet(); return; }
        if (!Server.ready) { toast('Gia sư đang khởi động, thử lại sau vài giây.'); return; }
        b.classList.add('busy');
        try { const r = await Prof.set({ [key]: o[0] }); closeSheet(); const bumped = r && r.ok && key === 'level' && (r.changed || []).includes('target_level');
          toast(r && r.ok ? `Đã đổi ${def.title.toLowerCase()}: ${o[2]}${bumped ? ` · mục tiêu tự nâng lên ${r.profile.target_level}` : ''}` : 'Không lưu được, thử lại nhé.'); }
        catch (e) { closeSheet(); toast('Không lưu được: ' + String((e && e.message) || e).slice(0, 100)); }
        if (UI.view === 'settings') renderSettings();
      }; });
    });
  }
  const maskKey = (k) => (k && k.length > 8 ? '•••• ' + k.slice(-4) : '••••');
  const setRow = (id, icon, k, title, sub, extra = '') => `<button class="set-row${extra}" id="${id}"><span class="ri" style="--k:${k}">${ico(icon)}</span><span class="rt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><svg class="ic chev"><use href="#i-chev"/></svg></button>`;
  const helpTile = (id, icon, k, title, sub) => `<button class="help-tile" id="${id}" style="--k:${k}"><span class="ri">${ico(icon)}</span><b>${title}</b><small>${sub}</small></button>`;
  // Thống kê lượt gọi AI 7 ngày: Python (bảng app_ai_usage) + WebApp (localStorage). Chỉ số đếm.
  const USAGE_LABEL = { text: 'Chat/văn bản', json: 'Tạo nội dung (JSON)', speaking_audio: 'Chấm bài nói', tts: 'Đọc (TTS)', tts_fast: 'Đọc nhanh (TTS)', lesson_text: 'Bài học AI', lesson_tts: 'Audio bài học', transcribe: 'Căn thời gian (Transcribe)', webapp_text: 'Trang học (văn bản)', webapp_tts: 'Trang học (giọng đọc)' };
  async function renderUsageBox() {
    const el = $('fUsage'); if (!el) return;
    let py = { rows: [] };
    try { const r = await Server.call('ai_usage', null, { days: 7 }); py = (r && r.result) || py; } catch (e) { /* worker chưa sẵn sàng */ }
    const rows = (py.rows || []).map((r) => ({ ...r, src: 'app' })).concat(AIUsageJS.rows(7));
    if (!rows.length) { el.innerHTML = 'Chưa có lượt gọi AI nào trong 7 ngày qua.'; return; }
    const byDay = {}; const byFeat = {};
    for (const r of rows) { const d = (byDay[r.day] = byDay[r.day] || [0, 0]); d[0] += r.ok; d[1] += r.fail; const f = (byFeat[r.feature] = byFeat[r.feature] || [0, 0]); f[0] += r.ok; f[1] += r.fail; }
    const tot = rows.reduce((a, r) => [a[0] + r.ok, a[1] + r.fail], [0, 0]);
    el.innerHTML = `<div><b>${tot[0]}</b> lượt thành công · <b>${tot[1]}</b> lượt lỗi (gồm cả lượt thử lại)</div>`
      + `<div style="margin-top:6px">${Object.keys(byDay).sort().reverse().map((d) => `${esc(d.slice(8, 10) + '/' + d.slice(5, 7))}: ${byDay[d][0]} ✓ · ${byDay[d][1]} ✗`).join('<br>')}</div>`
      + `<div style="margin-top:6px;opacity:.85">${Object.entries(byFeat).sort((a, b) => (b[1][0] + b[1][1]) - (a[1][0] + a[1][1])).map(([f, v]) => `${esc(USAGE_LABEL[f] || f)}: ${v[0]} ✓ · ${v[1]} ✗`).join('<br>')}</div>`
      + '<div style="margin-top:6px;font-size:12px;opacity:.7">Chỉ đếm số lượt trên máy này, không lưu nội dung hay API key.</div>';
  }

  // Gói PRO (06/12/2026): thẻ trạng thái đầu tab Cá nhân; chạm → trang PRO (src/premium.js, data-pro).
  function proCardHtml() {
    const P = window.AppPro; if (!P) return '';
    const st = P.status();
    if (st.pro) {
      return `<button class="pro-card on" id="fPro" data-pro="settings"><span class="pc-ico">${ico('i-crown')}</span><span class="rt"><b>${esc(st.planName || 'English AI Tutor PRO')}${st.trial ? ' · dùng thử' : ''}</b><small>${esc(st.statusText || 'Đang hoạt động')} · giáo viên, Hội thoại Live, Phiên dịch và Luyện thi không giới hạn</small></span><span class="pc-go">Quản lý</span></button>`;
    }
    const t = st.teacher, v = st.voice, i = st.interp;
    return `<button class="pro-card" id="fPro" data-pro="settings"><span class="pc-ico">${ico('i-crown')}</span><span class="rt"><b>Nâng cấp PRO</b><small>Tháng này còn: giáo viên ${t.left}/${t.limit}, Live ${v.left}/${v.limit}, Phiên dịch ${i.left}/${i.limit} lượt</small></span><span class="pc-go">Xem gói</span></button>`;
  }
  function renderSettings() {
    const k = appKeys();
    const cf = (k.cloudflare && k.cloudflare[0]) || {};
    const A = window.Ads;
    const pd = Prof.data || {};
    const p = pd.profile || (Data.ins && Data.ins.profile) || {};
    const st = pd.settings || {};
    const d = Data.dash || {};
    const lvRaw = p.level || d.level, tgRaw = p.target_level || d.target_level, goalRaw = p.goal || d.goal;
    const lv = esc(lvRaw || '–'), tg = esc(tgRaw || '–');
    const nKeys = k.gemini.length;
    const pfRow = (id, icon, kk, title, value) => `<button class="set-row pf-row" id="${id}"><span class="ri" style="--k:${kk}">${ico(icon)}</span><span class="rt"><small>${title}</small><b>${esc(value)}</b></span><svg class="ic chev"><use href="#i-chev"/></svg></button>`;
    const swRow = (id, icon, kk, title, sub, on, dis) => `<label class="set-row sw-row" for="${id}"><span class="ri" style="--k:${kk}">${ico(icon)}</span><span class="rt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" class="switch" id="${id}"${on ? ' checked' : ''}${dis ? ' disabled' : ''}></label>`;
    // Cá nhân: hồ sơ (khối nổi bật) → thanh nhảy mục → 5 nhóm theo mục đích. Giữ nguyên id các nút/ô nhập (test & AppHost dùng).
    $('settingsBody').innerHTML = `
      <div class="prof-head"><span class="prof-ava" aria-hidden="true">${esc(firstLetter(k.first_name))}</span><span class="tx"><b>${esc(k.first_name || 'Bạn')}</b><small>Trình độ ${lv} → mục tiêu ${tg}</small>
        <span class="prof-pills">${goalRaw ? `<span>${esc(pfLabel('goal', goalRaw))}</span>` : ''}${nKeys ? '<span>AI sẵn sàng</span>' : '<span>Chưa có API key</span>'}</span></span></div>

      ${proCardHtml()}

      <nav class="jump" aria-label="Đi tới nhóm cài đặt">
        <button data-jump="sProfile">${ico('i-user', 'sm')}Hồ sơ</button><button data-jump="sLearn">${ico('i-sliders', 'sm')}Học tập</button>
        <button data-jump="sLook">${ico('i-theme', 'sm')}Giao diện</button><button data-jump="sAi">${ico('i-key', 'sm')}Dịch vụ AI</button><button data-jump="sData">${ico('i-shield', 'sm')}Dữ liệu</button><button data-jump="sHelp">${ico('i-help', 'sm')}Trợ giúp</button>
      </nav>

      <h3 id="sProfile">${ico('i-user')}Hồ sơ học viên</h3>
      <div class="group">
        <div class="name-row"><label class="field"><span>Tên để giáo viên AI gọi bạn</span><input id="fName" value="${esc(k.first_name || '')}" maxlength="40" autocomplete="given-name"></label><button class="btn pri" id="fSave">Lưu tên</button></div>
        <div class="pf-list">
          ${pfRow('pfLevel', 'i-cap', 'var(--k-v6)', 'Trình độ hiện tại', lvRaw || '–')}
          ${pfRow('pfTarget', 'i-target', 'var(--c-success)', 'Trình độ mục tiêu', tgRaw || '–')}
          ${pfRow('pfGoal', 'i-map', 'var(--c-warning)', 'Mục tiêu học', pfLabel('goal', goalRaw))}
          ${pfRow('pfTeacher', 'i-tutor', 'var(--k-ai)', 'Giáo viên AI', pfLabel('teacher', p.teacher_style))}
          ${pfRow('pfCorrection', 'i-pen', 'var(--c-danger)', 'Cách sửa lỗi', pfLabel('correction', p.correction_mode))}
          ${pfRow('pfSupport', 'i-globe', 'var(--c-info)', 'Hỗ trợ tiếng Việt', pfLabel('support', p.language_support || (p.explanation_language === 'en' ? 'immersion' : p.explanation_language ? 'support' : '')))}
        </div>
        <div class="small muted pf-hint">Chạm vào một mục để đổi. Giáo viên AI dùng ngay từ bài tiếp theo.</div>
      </div>

      <h3 id="sLearn">${ico('i-sliders')}Học tập &amp; nhắc học</h3>
      <div class="group">
        ${setRow('fV6Set', 'i-target', 'var(--k-v6)', 'Lộ trình 6000 từ', 'Số từ/ngày, giọng Anh – Mỹ, tốc độ đọc, thuật toán ôn')}
        ${pfRow('pfDaily', 'i-calendar', 'var(--k-ai)', 'Mục tiêu mỗi ngày', st.daily_goal ? st.daily_goal + ' bài/ngày' : '–')}
        ${setRow('fRemind', 'i-clock', 'var(--c-warning)', 'Giờ nhận từ mới mỗi ngày', RemindSheet.label())}
        ${swRow('fReviewRemind', 'i-bell', 'var(--k-listen)', 'Nhắc ôn tập buổi tối', 'Nhắc khi có lỗi hoặc từ đến hạn ôn', st.notifications_enabled !== 0, !pd.ok)}
        ${swRow('fAutoAudio', 'i-play', 'var(--c-success)', 'Tự phát audio', 'Tự đọc to câu mẫu trong bài', !!st.auto_play_audio, !pd.ok)}
        ${swRow('fShowTrans', 'i-learn', 'var(--c-info)', 'Hiện bản dịch tiếng Việt', 'Kèm nghĩa tiếng Việt dưới câu tiếng Anh', !!st.show_translation, !pd.ok)}
        <div class="status-line"><span class="status-dot" id="fNotifDot"></span><span id="fNotif" class="small muted">${isNative ? 'Đang kiểm tra quyền thông báo…' : 'Thông báo hoạt động trong app Android.'}</span></div>
      </div>

      <h3 id="sLook">${ico('i-theme')}Giao diện</h3>
      <div class="group">
        ${setRow('fTheme', 'i-theme', 'var(--k-ai)', 'Chế độ sáng / tối', ThemeSheet.label())}
      </div>

      <h3 id="sAi">${ico('i-key')}Dịch vụ AI</h3>
      <div class="group">
        <div class="ai-status ${nKeys ? 'ok' : 'no'}"><span class="ri" style="--k:${nKeys ? 'var(--c-success)' : 'var(--c-warning)'}">${ico('i-key')}</span>
          <span class="rt"><b>${nKeys ? 'Gia sư AI đã sẵn sàng' : 'Chưa có API key'}</b><small>${nKeys ? `Đang dùng ${nKeys}/3 API key · key 1: ${esc(maskKey(k.gemini[0]))}` : 'Cần API key để giáo viên AI hoạt động · nên nạp đủ 3 key'}${Server.ready ? '' : ' · gia sư đang khởi động…'}</small></span></div>
        <button class="btn pri wide" id="fKeys">${ico('i-key', 'sm')}${nKeys ? 'Quản lý API key' : 'Thêm API key'}</button>
        <div class="btn2"><button class="btn" id="fKeyCheck">🩺 Kiểm tra key</button><button class="btn" id="fKeyHow">Cách lấy key</button></div>
        <div class="small muted key-tip">💡 Nạp đủ <b>3 key</b>, mỗi key từ một Gmail khác nhau: 🔴 1 key hay phải chờ · 🟡 2 key khá mượt · 🟢 3 key mượt nhất (tối đa). ${nKeys < 3 ? `Bạn đang có ${nKeys}/3 key.` : 'Bạn đã nạp đủ 3/3 key ✅'}</div>
        <div id="fKeyRes"></div>
        <details class="subcard cf-box" id="fCfBox"${renderSettings.cfOpen ? ' open' : ''}><summary><span class="ri" style="--k:var(--k-write)">${ico('i-image')}</span><span class="rt"><b>Ảnh minh họa cho bài học</b><small>${cf.token && cf.account ? '✅ Đã bật' : 'Không bắt buộc · miễn phí qua Cloudflare'}</small></span><svg class="ic chev"><use href="#i-chev"/></svg></summary>
          <label class="field"><span>Cloudflare API token</span><input id="fCfTok" type="password" autocomplete="off" spellcheck="false" value="${esc(cf.token || '')}"></label>
          <label class="field"><span>Cloudflare Account ID</span><input id="fCfAcc" autocomplete="off" spellcheck="false" value="${esc(cf.account || '')}"></label>
          <div class="btnrow"><button class="btn" id="fCfTest">🩺 Thử tạo ảnh</button><button class="btn pri" id="fCfSave">Lưu Cloudflare</button><button class="btn btn-soft" id="fCfHow">Cách lấy token</button></div>
          <div id="fCfRes"></div>
        </details>
        <details class="subcard" id="fUsageBox"><summary><span class="ri" style="--k:var(--k-ai)">${ico('i-trend')}</span><span class="rt"><b>Thống kê sử dụng AI</b><small>Số lượt gọi trong 7 ngày trên máy này</small></span><svg class="ic chev"><use href="#i-chev"/></svg></summary>
          <div id="fUsage" class="note">Đang tải…</div>
        </details>
      </div>

      ${A && A.cfg && A.cfg.enabled ? (window.AppPro && window.AppPro.isPro() ? `<h3>${ico('i-megaphone')}Quảng cáo</h3>
      <div class="group"><div class="note">👑 Bạn đang dùng PRO – app không hiện quảng cáo.</div>${A.privacyRequired ? '<div class="btnrow"><button class="btn" id="fPrivacy">Quyền riêng tư quảng cáo</button></div>' : ''}</div>` : `<h3>${ico('i-megaphone')}Quảng cáo</h3>
      <div class="group"><div class="note">Ứng dụng miễn phí nhờ quảng cáo. Không chen vào giữa bài học, khi ghi âm, phiên Live hay phiên dịch. ${esc(A.adFreeLabel())}</div>
      <div class="btnrow"><button class="btn pri" id="fAdFree">🎁 Xem 1 video → tắt quảng cáo ${esc(String(A.cfg.rewardAdFreeHours || 2))} giờ</button>
      <button class="btn" data-pro="settings-ads">👑 Tắt hẳn với PRO</button>
      ${A.privacyRequired ? '<button class="btn" id="fPrivacy">Quyền riêng tư quảng cáo</button>' : ''}</div></div>`) : ''}

      <h3 id="sData">${ico('i-shield')}Dữ liệu &amp; quyền riêng tư</h3>
      <div class="group">
        <details class="subcard" id="fStorageBox"><summary><span class="ri" style="--k:var(--k-grammar)">${ico('i-archive')}</span><span class="rt"><b>Dung lượng &amp; dữ liệu</b><small>Bộ nhớ app đang dùng, dọn audio bài cũ</small></span><svg class="ic chev"><use href="#i-chev"/></svg></summary>
          <div id="fStorage" class="note">Đang đo…</div>
        </details>
        ${setRow('fExport', 'i-download', 'var(--k-grammar)', 'Xuất bản sao lưu', 'Tệp .eatbackup: tiến độ, bài đã lưu, 6000 từ, cài đặt (không chứa API key)')}
        ${setRow('fImport', 'i-upload', 'var(--k-grammar)', 'Khôi phục dữ liệu', 'Chọn tệp .eatbackup hoặc .db đã sao lưu')}
        <input type="file" id="fFile" hidden>
        ${setRow('fReport', 'i-flag', 'var(--c-warning)', 'Báo cáo nội dung AI', `Gặp nội dung không phù hợp? Bấm 🚩 ngay trên màn đó${Report.list().length ? ` · đã gửi ${Report.list().length}` : ''}`)}
        ${setRow('fPolicy', 'i-lock', 'var(--c-muted)', 'Chính sách quyền riêng tư', 'Dữ liệu học nằm trên máy của bạn')}
        ${setRow('fClearChat', 'i-trash', 'var(--c-danger)', 'Xóa kho bài đã lưu', 'Không xóa tiến độ, từ vựng và lịch ôn', ' danger')}
      </div>

      <h3 id="sHelp">${ico('i-help')}Trợ giúp</h3>
      <div class="help-grid">
        ${helpTile('fStart', 'i-play', 'var(--c-success)', 'Bắt đầu trong 5 phút', 'Việc nên làm lần đầu')}
        ${helpTile('fGuide', 'i-learn', 'var(--c-info)', 'Hướng dẫn sử dụng', 'Toàn bộ chức năng')}
        ${helpTile('fKeyGuide', 'i-key', 'var(--c-warning)', 'Lấy API key', '7 bước, 3 phút')}
        ${helpTile('fFaq', 'i-alert', 'var(--c-danger)', 'Lỗi thường gặp', 'Hết lượt, quá tải, ghi âm…')}
      </div>
      <div class="app-info">English AI Tutor ${esc(BUILD)}<br>Gia sư chạy ngay trên máy · dữ liệu học không rời điện thoại</div>`;
    const c = $('settingsBody');
    c.querySelector('#fCfBox').ontoggle = (e) => { renderSettings.cfOpen = e.target.open; };
    const on = (id, fn) => { const el = c.querySelector('#' + id); if (el) el.onclick = fn; };
    c.querySelector('#fUsageBox').ontoggle = (e) => { if (e.target.open) renderUsageBox(); };
    c.querySelector('#fStorageBox').ontoggle = (e) => { if (e.target.open) renderStorageBox(); };
    on('fKeyCheck', async () => {
      const out = c.querySelector('#fKeyRes'), b = c.querySelector('#fKeyCheck'); const keys = appKeys().gemini;
      if (!keys.length) { out.innerHTML = '<div class="cfres no">Bạn chưa nhập API key nào.</div>'; return; }
      if (blockOffline('Kiểm tra key')) return;
      b.disabled = true; b.textContent = '⏳ Đang kiểm tra…'; out.innerHTML = '';
      const res = await Promise.all(keys.map((k) => checkGeminiKey(k)));
      out.innerHTML = res.map((r, i) => `<div class="cfres ${r.ok ? 'ok' : 'no'}">${r.ok ? '✅' : '❌'} Key ${i + 1} (${esc(maskKey(keys[i]))}): ${esc(r.message)}</div>`).join('')
        + '<div class="small muted" style="margin-top:6px">Chỉ hỏi danh sách model (1 yêu cầu/key), không tốn token.</div>';
      b.disabled = false; b.textContent = '🩺 Kiểm tra key';
    });
    on('fKeys', () => KeySheet.open());
    on('fKeyHow', () => openGuide('key'));
    on('fKeyGuide', () => openGuide('key'));
    on('fGuide', () => openGuide(null));
    on('fStart', () => openGuide('start'));
    on('fFaq', () => openGuide('faq'));
    c.querySelector('#fCfHow').onclick = (e) => { e.preventDefault(); e.stopPropagation(); openGuide('key'); setTimeout(() => { const h = [...document.querySelectorAll('#g-key .gh')].pop(); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 450); };
    // Hồ sơ học: đổi ngay trong tab bằng bảng chọn (set_profile), không mở màn chat "Hồ sơ & cài đặt"
    on('pfLevel', () => pickProfile('level', lvRaw));
    on('pfTarget', () => pickProfile('target_level', tgRaw, { level: lvRaw }));
    on('pfGoal', () => pickProfile('goal', goalRaw));
    on('pfTeacher', () => pickProfile('teacher', p.teacher_style));
    on('pfCorrection', () => pickProfile('correction', p.correction_mode));
    on('pfSupport', () => pickProfile('support', p.language_support));
    on('pfDaily', () => pickProfile('daily_goal', st.daily_goal));
    const sw = (id, key, msgOn, msgOff, after) => { const el = c.querySelector('#' + id); if (!el) return; el.onchange = async () => {
      const v = el.checked; el.disabled = true;
      try { const r = await Prof.set({ [key]: v }); if (!r || !r.ok) throw new Error('lỗi lưu'); toast(v ? msgOn : msgOff); if (after) after(); }
      catch (e) { el.checked = !v; toast('Không lưu được, thử lại nhé.'); }
      el.disabled = false;
    }; };
    sw('fReviewRemind', 'notifications', 'Đã bật nhắc ôn tập.', 'Đã tắt nhắc ôn tập.', () => Notify.refresh());
    sw('fAutoAudio', 'auto_play_audio', 'Đã bật tự phát audio.', 'Đã tắt tự phát audio.');
    sw('fShowTrans', 'show_translation', 'Sẽ hiện bản dịch tiếng Việt.', 'Đã ẩn bản dịch tiếng Việt.');
    on('fV6Set', () => V6Sheet.open());          // 07/12/2026 (đợt 16): bảng trượt thay trang 6000 từ #/settings
    on('fRemind', () => RemindSheet.open());     // bảng trượt chọn giờ thay màn chat /lichtu
    const saveCf = () => { const t = c.querySelector('#fCfTok').value.trim(), a = c.querySelector('#fCfAcc').value.trim(); LS.set('app_cloudflare', t && a ? [{ token: t, account: a }] : []); };
    on('fSave', () => { LS.set('app_name', c.querySelector('#fName').value.trim() || 'Bạn'); pushKeys(true); toast('Đã lưu tên.'); renderSettings(); });
    on('fCfSave', () => { saveCf(); pushKeys(true); toast('Đã lưu cấu hình ảnh minh họa.'); });
    c.querySelector('#fCfTest').onclick = async () => {
      const t = c.querySelector('#fCfTok').value.trim(), a = c.querySelector('#fCfAcc').value.trim();
      const out = c.querySelector('#fCfRes'); const btn = c.querySelector('#fCfTest');
      if (!t || !a) { out.innerHTML = '<div class="cfres no">Hãy nhập cả Cloudflare API token và Account ID.</div>'; return; }
      if (blockOffline('Thử tạo ảnh')) return;
      LS.set('app_cloudflare', [{ token: t, account: a }]); pushKeys(true);
      btn.disabled = true; btn.textContent = '⏳ Đang tạo ảnh thử (10–40 giây)…'; out.innerHTML = '';
      try {
        const { result: r } = await Server.call('test_image', null, { token: t, account: a });
        out.innerHTML = r && r.ok
          ? `<div class="cfres ok">✅ Tạo ảnh được (${r.seconds}s${r.size ? `, ${r.size[0]}×${r.size[1]}` : ''}). Đã lưu, bài học mới sẽ có ảnh minh họa.</div>${/^data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+$/.test(String(r.thumb || '')) ? `<img class="cfimg" src="${r.thumb}" alt="Ảnh thử">` : ''}`
          : `<div class="cfres no">❌ ${esc((r && r.error) || 'Không tạo được ảnh.')}</div>`;
      } catch (e) { out.innerHTML = `<div class="cfres no">❌ ${esc(e.message || e)}</div>`; }
      btn.disabled = false; btn.textContent = '🩺 Thử tạo ảnh';
    };
    if (c.querySelector('#fAdFree')) c.querySelector('#fAdFree').onclick = async () => { await A.watchForAdFree(); renderSettings(); };
    if (c.querySelector('#fPrivacy')) c.querySelector('#fPrivacy').onclick = () => A.privacyOptions();
    on('fReport', () => Report.open('lesson'));
    on('fPolicy', () => PrivacySheet.open());
    on('fTheme', () => ThemeSheet.open());
    on('fExport', () => { if (ads() && ads().noteExternal) ads().noteExternal(); exportDb(); });
    on('fImport', () => { if (ads() && ads().noteExternal) ads().noteExternal(); c.querySelector('#fFile').click(); });
    c.querySelector('#fFile').onchange = (e) => importDb(e.target.files[0]);
    on('fClearChat', async () => {
      if (!confirm('Xóa toàn bộ bài đã lưu trong Kho bài? Tiến độ học, từ vựng và lịch ôn vẫn giữ nguyên.')) return;
      const tx = Store.db.transaction('msgs', 'readwrite'); tx.objectStore('msgs').clear();
      tx.oncomplete = () => { Chat.msgs = []; Chat.byId.clear(); Chat.screen = []; Chat.unseen = []; Chat.save(); toast('Đã xóa kho bài.'); };
    });
    // Trạng thái quyền thông báo thật của Android
    const LN = plugin('LocalNotifications');
    if (isNative && LN && LN.checkPermissions) LN.checkPermissions().then((pm) => {
      const ok = pm.display === 'granted'; const el = c.querySelector('#fNotif'); if (!el) return;
      c.querySelector('#fNotifDot').className = 'status-dot ' + (ok ? 'ok' : 'no');
      el.textContent = ok ? 'Thông báo Android: đã bật' : 'Thông báo Android: đang tắt – bật trong Cài đặt điện thoại → Ứng dụng → English AI Tutor → Thông báo';
    }).catch(() => {});
    // Hồ sơ đọc từ CSDL: lần đầu mở màn khi chưa có số liệu thì tải rồi vẽ lại một lần
    if (!Prof.data && Server.ready && !renderSettings._loading) { renderSettings._loading = true; Prof.load().then((ch) => { renderSettings._loading = false; if (ch && UI.view === 'settings') renderSettings(); }); }
  }
  // ============================================ BẢNG TRƯỢT THAY TRANG WEB (07/12/2026 – đợt 16)
  // Quản lý API key · Chính sách quyền riêng tư · Lộ trình 6000 từ · Giờ nhận từ mới mỗi ngày: vẽ bằng giao diện của app
  // (app.css), không mở khung WebApp. Dữ liệu giữ NGUYÊN nơi lưu cũ để trang web cũ và các trang khác vẫn đọc đúng:
  //  - key: localStorage 'english_coach_gemini_keys' (giống bot/webapp/api-key.html – trang đó vẫn giữ làm dự phòng);
  //  - 6000 từ: /api/v6/settings + /api/v6/s/settings (chế độ đồng bộ) hoặc IndexedDB 'vocab6000' → kv 'state'
  //    (người học chọn "Chỉ lưu máy", v6_consent === false); tốc độ đọc: localStorage 'v6_prefs' của trang 6000 từ;
  //  - giờ nhận từ: bảng v6_push qua POST /api/v6/settings {push_enabled, push_time} (giống lệnh /lichtu).
  const KEY_MAX = 3;
  const KEY_RE = /(AIza[0-9A-Za-z_\-]{30,}|AQ\.[0-9A-Za-z_\-.]{20,})/g;
  const KeySheet = {
    verdicts: {}, opts: {}, changed: false, busy: false, away: false, step: 1, msg: null, confirm: '',
    list() {
      let x = []; try { x = JSON.parse(localStorage.getItem('english_coach_gemini_keys') || '[]'); } catch (_) { x = []; }
      return Array.isArray(x) ? [...new Set(x.map((v) => String(v).trim()).filter(Boolean))] : [];
    },
    store(keys) { try { localStorage.setItem('english_coach_gemini_keys', JSON.stringify(keys)); } catch (_) {} this.changed = true; pushKeys(true); },
    isOpen() { return !$('sheet').hidden && $('sheetCard').dataset.kind === 'keys'; },
    open(opts) {
      this.opts = opts || {}; this.changed = false; this.busy = false; this.msg = null; this.confirm = ''; this.away = false; this.step = 1;
      sheet('<div class="ks"></div>', () => this.render(), { cls: 'tall', kind: 'keys', onClose: () => this.closed() });
    },
    closed() {
      this.away = false; this.confirm = '';
      if (!this.changed) return;
      this.changed = false;
      renderKeyBanners();
      if (UI.view === 'settings') renderSettings();
      // Mở từ một trang WebApp (banner "Chưa có API key", nút trong trang) → tải lại trang để dùng key mới (như ?back= cũ)
      if (this.opts.reload && WebApp.isOpen()) { try { $('waFrame').contentWindow.location.reload(); } catch (_) {} }
      else if (UI.view === 'home') Home.refresh();
    },
    extract(text) {
      const t = String(text || '').replace(/\s+/g, ' '); const m = t.match(KEY_RE);
      if (m) return [...new Set(m)];
      return t.split(/[ ,;]+/).map((x) => x.trim().replace(/^["'`]+|["'`]+$/g, '')).filter((x) => x.length >= 30 && /^[0-9A-Za-z_\-.]+$/.test(x));
    },
    // Giống check() của api-key.html: lỗi 429/5xx/mạng = chưa chắc (vẫn lưu), 400/401/403 = key hỏng (không lưu)
    async check(k) {
      const r = await checkGeminiKey(k);
      if (r.ok) return { ok: true, msg: '✅ dùng được' };
      if (!r.status || r.status === 429 || r.status >= 500) return { ok: null, msg: '⚠️ ' + r.message };
      return { ok: false, msg: '❌ ' + r.message };
    },
    say(cls, text) { this.msg = text ? { cls, text } : null; this.render(); const m = $('sheetCard').querySelector('.ks-msg'); if (m) m.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); },
    render() {
      if (!this.isOpen()) return;
      const box = $('sheetCard').querySelector('.ks'); if (!box) return;
      const keys = this.list(), n = keys.length, used = Math.min(n, KEY_MAX), full = n >= KEY_MAX;
      const from = this.opts.from || '';
      const msg = this.msg ? `<div class="cfres ks-msg ${this.msg.cls}" role="status">${esc(this.msg.text)}</div>` : '';
      const stepCls = (i) => (i === this.step ? 'now' : i < this.step ? 'done' : '');
      const done = this.changed && n ? (from ? 'Quay lại ' + esc(from) : '✅ Xong, bắt đầu học') : 'Xong';
      const keyRow = (k, i) => {
        const v = this.verdicts[k] || (i >= KEY_MAX ? 'Không dùng – app chỉ dùng 3 key đầu' : '');
        const act = this.confirm === k
          ? `<button class="btn btn-sm danger" type="button" data-k="del-yes" data-i="${i}">Xóa</button><button class="btn btn-sm" type="button" data-k="del-no">Giữ</button>`
          : `<button class="btn btn-sm" type="button" data-k="del" data-i="${i}">Xóa</button>`;
        return `<div class="ks-key"><span class="ri" style="--k:${i < KEY_MAX ? 'var(--c-success)' : 'var(--c-muted)'}">${ico('i-key')}</span><span class="rt"><b>Key ${i + 1} · ${esc(maskKey(k))}</b>${v ? `<small>${esc(v)}</small>` : ''}</span><span class="ks-act">${act}</span></div>`;
      };
      box.innerHTML = `${sheetHead('i-key', n ? 'var(--c-success)' : 'var(--c-warning)', n ? `Đã có ${n} API key` : 'Chưa có API key',
          !n ? 'Làm theo 3 bước dưới đây để gia sư AI hoạt động' : full ? 'Gia sư AI đã sẵn sàng ở mức tốt nhất' : 'Gia sư AI đã chạy được · nạp đủ 3 key để mượt nhất')}
        ${from ? `<div class="ks-from">${ico('i-info', 'sm')}<span>Nạp key xong, bấm <b>${n && this.changed ? done : 'Xong'}</b> để về lại <b>${esc(from)}</b>.</span></div>` : ''}
        <div class="ks-bar" aria-live="polite"><div class="ks-top"><b>Đã nạp ${used}/${KEY_MAX} key</b><span>${['', '🔴 hay phải chờ', '🟡 khá mượt', '🟢 mượt nhất'][used]}</span></div>
          <div class="ks-track" aria-hidden="true">${[1, 2, 3].map((i) => `<i class="${i <= used ? 'on' : ''}"></i>`).join('')}</div>
          <small>${!n ? 'Nạp đủ 3 key, mỗi key từ một Gmail khác nhau, để AI chạy mượt nhất.' : full ? 'Hoàn tất! App tự luân phiên giữa 3 key để AI luôn phản hồi nhanh.' : `Thêm ${KEY_MAX - n} key nữa để AI chạy mượt nhất.`}</small></div>
        ${full ? `<div class="ks-done"><span>✅</span><b>Hoàn tất! AI đã sẵn sàng ở mức tốt nhất</b><small>Bạn đã nạp đủ 3 key – mức tối đa của app.</small></div>` : `
        <div class="vh-cap">${n ? `Thêm key thứ ${n + 1} · 3 bước` : 'Lấy API key · 3 bước, khoảng 2 phút'}</div>
        <ol class="ks-flow">
          <li class="${stepCls(1)}"><span class="ks-no">1</span><div class="bd"><b>Mở trang lấy key của Google</b><small>Đăng nhập Gmail cá nhân${n ? ' <b>khác</b> với các key đã nạp' : ''}. Lần đầu Google hỏi điều khoản: tích đồng ý rồi bấm <kbd>Continue</kbd>.</small>
            <button class="btn pri wide" type="button" data-k="studio">${ico('i-globe', 'sm')}Mở Google AI Studio</button></div></li>
          <li class="${stepCls(2)}"><span class="ks-no">2</span><div class="bd"><b>Tạo key và sao chép</b><small>Bấm <kbd>Create API key</kbd> (đã có key thì dùng luôn), rồi bấm nút sao chép ⧉ cạnh key.</small>
            <div class="ks-mock" aria-hidden="true"><div><b>API Keys</b><span>Create API key</span></div><div><code>AIzaSyB•••••••••••••••••</code><i>⧉</i></div></div></div></li>
          <li class="${stepCls(3)}"><span class="ks-no">3</span><div class="bd"><b>Quay lại đây và dán</b><small>Bấm nút ◀ Quay lại của điện thoại để về app – bảng này vẫn mở sẵn.</small>
            <button class="btn pri wide" type="button" data-k="paste" id="ksPaste">📋 Dán key vừa sao chép</button>
            <label class="field"><span>Hoặc chạm giữ ô này → Dán (app tự lưu)</span><input id="ksInput" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="AIza… hoặc AQ.…"></label>
            <button class="btn wide" type="button" data-k="add">Lưu key</button>${msg}</div></li>
        </ol>
        <details class="subcard ks-help"><summary><span class="ri" style="--k:var(--c-info)">${ico('i-help')}</span><span class="rt"><b>Gặp khó khăn?</b><small>Không thấy nút, báo không có quyền…</small></span><svg class="ic chev"><use href="#i-chev"/></svg></summary>
          <ul class="note"><li><b>Không thấy nút Create API key:</b> trên điện thoại bấm ☰ ở góc trên, chọn <kbd>Get API key</kbd>.</li>
          <li><b>Báo không có quyền:</b> bạn đang dùng Gmail của trường/công ty. Đăng nhập Gmail cá nhân.</li>
          <li><b>Google yêu cầu từ 18 tuổi trở lên</b> mới tạo được key.</li>
          <li><b>Key bắt đầu bằng AIza… hoặc AQ.</b> đều dùng được. Dán cả chuỗi, không thiếu ký tự.</li></ul>
          <button class="btn btn-soft wide" type="button" data-k="guide">📖 Xem hướng dẫn chi tiết có hình</button></details>`}
        ${n ? `<div class="vh-cap">Key đang lưu trên máy</div>
        <div class="ks-list">${keys.map(keyRow).join('')}</div>
        ${n > KEY_MAX ? `<div class="cfres hint">App dùng tối đa ${KEY_MAX} key và đang dùng ${KEY_MAX} key đầu tiên. Hãy xóa bớt ${n - KEY_MAX} key thừa.</div>` : ''}
        ${full ? msg : ''}
        <div class="btn2"><button class="btn" type="button" data-k="check"${this.busy ? ' disabled' : ''}>🩺 Kiểm tra key</button>${full ? '' : '<button class="btn" type="button" data-k="more">➕ Thêm key từ Gmail khác</button>'}</div>
        ${this.confirm === '*' ? `<div class="ks-confirm"><span>Xóa toàn bộ API key khỏi máy? Gia sư AI sẽ ngừng hoạt động cho tới khi bạn thêm key mới.</span><div class="btnrow"><button class="btn" type="button" data-k="clear-no">Giữ lại</button><button class="btn danger" type="button" data-k="clear-yes">Xóa tất cả</button></div></div>`
          : '<button class="btn wide ks-clear" type="button" data-k="clear">🗑️ Xóa tất cả key</button>'}
        <div class="small muted ks-note">🔒 Key chỉ nằm trên điện thoại này và được gửi thẳng tới Google.</div>` : ''}
        <button class="btn pri wide ks-done-btn" type="button" data-sheet-close>${done}</button>`;
      box.querySelectorAll('[data-sheet-close]').forEach((b) => { b.onclick = () => closeSheet(); });
      box.onclick = (e) => { const b = e.target.closest && e.target.closest('[data-k]'); if (b && box.contains(b)) this.act(b.dataset.k, b); };
      const inp = box.querySelector('#ksInput');
      if (inp) {
        inp.addEventListener('paste', (e) => { const t = (e.clipboardData || window.clipboardData).getData('text'); if (t) { e.preventDefault(); this.addFrom(t); } });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.addFrom(inp.value); } });
      }
    },
    async act(k, b) {
      const keys = this.list();
      if (k === 'studio') { this.away = true; this.step = 2; this.msg = null; this.render(); openExternal(AISTUDIO_URL); }
      else if (k === 'paste') {
        try { if (!navigator.clipboard || !navigator.clipboard.readText) throw new Error('no clipboard'); const t = await navigator.clipboard.readText(); if (!t || !t.trim()) throw new Error('empty'); this.addFrom(t); }
        catch (_) {
          this.say('hint', 'Điện thoại chưa cho đọc bộ nhớ tạm. Chạm và giữ vào ô bên dưới, chọn “Dán” – app tự lưu ngay.');
          const i = $('ksInput'); if (i) { i.focus(); i.classList.add('pulse'); setTimeout(() => i.classList.remove('pulse'), 3600); }
        }
      } else if (k === 'add') { const i = $('ksInput'); this.addFrom(i ? i.value : ''); }
      else if (k === 'guide') { closeSheet(); openGuide('key'); }
      else if (k === 'check') this.checkAll();
      else if (k === 'more') { this.step = 1; this.msg = null; this.render(); const f = $('sheetCard').querySelector('.ks-flow'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      else if (k === 'del') { this.confirm = keys[Number(b.dataset.i)] || ''; this.render(); }
      else if (k === 'del-yes') { const x = keys[Number(b.dataset.i)]; this.confirm = ''; this.msg = null; this.store(keys.filter((y) => y !== x)); this.render(); toast('Đã xóa key.'); }
      else if (k === 'del-no' || k === 'clear-no') { this.confirm = ''; this.render(); }
      else if (k === 'clear') { this.confirm = '*'; this.render(); }
      else if (k === 'clear-yes') { this.confirm = ''; this.msg = null; this.step = 1; this.store([]); this.render(); toast('Đã xóa tất cả API key.'); }
    },
    async addFrom(text) {
      if (this.busy) return;
      const found = this.extract(text); const inp = $('ksInput'); if (inp) inp.value = '';
      if (!found.length) { this.say('no', 'Chưa thấy API key. Key là chuỗi dài bắt đầu bằng AIza… hoặc AQ. – hãy sao chép lại ở bước 2 rồi dán.'); return; }
      let fresh = found.filter((k) => !this.list().includes(k));
      if (!fresh.length) { this.say('ok', 'Key này đã có trong app rồi.'); return; }
      const room = KEY_MAX - this.list().length;
      if (room <= 0) { this.say('hint', `Bạn đã nạp đủ ${KEY_MAX} key – mức tối đa của app. Muốn thay key, hãy xóa một key trong danh sách bên dưới trước.`); return; }
      const skipped = Math.max(0, fresh.length - room); fresh = fresh.slice(0, room);
      this.busy = true; this.say('wait', '⏳ Đang kiểm tra key với Google…');
      const res = await Promise.all(fresh.map((k) => this.check(k)));
      this.busy = false;
      const added = [], bad = [];
      fresh.forEach((k, i) => { this.verdicts[k] = res[i].msg; if (res[i].ok === false) bad.push(maskKey(k) + ': ' + res[i].msg); else added.push(k); });
      if (added.length) { const cur = this.list(); this.store([...cur.filter((k) => !added.includes(k)), ...added]); this.step = 1; }
      const left = KEY_MAX - this.list().length;
      const nextTip = left > 0 ? `\n👉 Thêm ${left} key nữa (Gmail khác) để AI chạy mượt nhất.` : '\n✅ Đã đủ 3 key – AI sẵn sàng ở mức tốt nhất.';
      const skipTip = skipped ? `\n(Bỏ qua ${skipped} key vì app nhận tối đa ${KEY_MAX} key.)` : '';
      if (added.length && !bad.length) {
        const r0 = res[fresh.indexOf(added[0])];
        this.say(r0.ok ? 'ok' : 'hint', (r0.ok ? '🎉 Xong! Key dùng được và đã lưu.' : 'Đã lưu key. ' + r0.msg + '\nBạn vẫn có thể bắt đầu học, app sẽ tự thử lại.') + nextTip + skipTip);
      } else if (added.length) this.say('hint', `Đã lưu ${added.length} key. Có key không dùng được:\n${bad.join('\n')}${nextTip}`);
      else this.say('no', bad.join('\n') + '\n\nKey chưa được lưu. Sao chép lại toàn bộ key ở bước 2 rồi dán.');
    },
    async checkAll() {
      const keys = this.list(); if (!keys.length || this.busy) return;
      if (navigator.onLine === false) { this.say('no', '📴 Bạn đang offline. Bật Wi-Fi hoặc 4G rồi kiểm tra lại.'); return; }
      this.busy = true; this.say('wait', '⏳ Đang kiểm tra key…');
      const r = await Promise.all(keys.map((k) => this.check(k)));
      this.busy = false; keys.forEach((k, i) => { this.verdicts[k] = r[i].msg; });
      this.say(r.every((x) => x.ok) ? 'ok' : 'hint', keys.map((k, i) => `🔑 ${i + 1}. ${maskKey(k)}: ${r[i].msg}`).join('\n') + '\n(Chỉ hỏi danh sách model, không tốn token.)');
    },
    // Quay lại app sau khi mở Google AI Studio → nhảy tới bước 3, nút Dán nhấp nháy
    cameBack() {
      if (!this.away || document.visibilityState === 'hidden' || !this.isOpen()) return;
      this.away = false; this.step = 3;
      this.say('hint', 'Đã sao chép key? Bấm “📋 Dán key vừa sao chép”.');
      const p = $('ksPaste'); if (p) { p.scrollIntoView({ behavior: 'smooth', block: 'center' }); p.classList.add('pulse'); setTimeout(() => p.classList.remove('pulse'), 3600); }
    },
  };
  document.addEventListener('visibilitychange', () => KeySheet.cameBack());
  window.addEventListener('focus', () => setTimeout(() => KeySheet.cameBack(), 150));

  // Chế độ Sáng / Tối / Tự động (07/12/2026 – đợt 17). Lựa chọn giữ ở src/theme.js (window.AppTheme, localStorage 'app_theme');
  // bảng này chỉ là giao diện chọn. Đổi xong: vỏ app đổi màu ngay (tokens.css theo <html data-theme>), trang WebApp đang mở đổi theo.
  const THEME_OPTS = [
    ['auto', 'Tự động theo máy', 'Sáng ban ngày, tối khi điện thoại bật chế độ tối'],
    ['light', 'Sáng', 'Nền sáng, chữ đậm – dễ đọc ngoài trời'],
    ['dark', 'Tối', 'Nền tối, đỡ chói mắt buổi tối'],
  ];
  const ThemeSheet = {
    mode() { return window.AppTheme ? window.AppTheme.mode() : 'auto'; },
    label() { const m = this.mode(), o = THEME_OPTS.find((x) => x[0] === m) || THEME_OPTS[0]; return o[1] + (m === 'auto' && window.AppTheme ? ` · đang ${window.AppTheme.resolved() === 'dark' ? 'tối' : 'sáng'}` : ''); },
    open() {
      const m = this.mode();
      sheet(`${sheetHead('i-theme', 'var(--k-ai)', 'Chế độ sáng / tối', 'Áp dụng cho toàn bộ app và mọi trang học')}
        <div class="th-opts" role="radiogroup" aria-label="Chế độ sáng / tối">${THEME_OPTS.map(([v, t, d]) => `<button type="button" class="th-opt${v === m ? ' on' : ''}" role="radio" aria-checked="${v === m}" data-theme-opt="${v}">
          <span class="th-pv th-pv-${v}" aria-hidden="true"><i></i><i></i><i></i></span><span class="rt"><b>${t}</b><small>${d}</small></span><span class="th-ck" aria-hidden="true">${ico('i-check')}</span></button>`).join('')}</div>
        <button class="btn pri wide" type="button" data-sheet-close>Xong</button>`, (c) => {
        c.querySelectorAll('[data-theme-opt]').forEach((b) => { b.onclick = () => {
          const v = b.dataset.themeOpt; if (window.AppTheme) window.AppTheme.set(v);
          c.querySelectorAll('[data-theme-opt]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
          toast(v === 'auto' ? 'Giao diện tự đổi theo điện thoại' : v === 'dark' ? 'Đã chuyển sang giao diện tối' : 'Đã chuyển sang giao diện sáng');
        }; });
      }, { kind: 'theme', onClose: () => { if (UI.view === 'settings') renderSettings(); } });
    },
  };
  // Đổi chế độ màu (từ bảng này, từ trang 6000 từ, hay điện thoại tự đổi khi "Tự động"): báo trang WebApp đang mở + vẽ lại Cá nhân
  if (window.AppTheme) window.AppTheme.onChange(() => {
    try { const w = $('waFrame').contentWindow; if (w && w.__appApplyTheme) w.__appApplyTheme(); } catch (_) {}
    if (UI.view === 'settings' && $('sheet').hidden) renderSettings();
  });

  // Giáo viên người học chọn (07/12/2026 – đợt 18): Cô Lily hoặc Thầy Leo. Chọn ở Gặp giáo viên (bot/webapp/teacher_room.js,
  // lõi AppWebView.teacher trong src/inpage.js); lưu localStorage 'english_coach_teacher' {t, v}. Vỏ app chỉ đọc để đổi ảnh động
  // thẻ giáo viên (Trang chủ, Gia sư AI), ảnh trên thanh tiêu đề WebApp và chữ "Cô Lily" → "Thầy Leo" trong giao diện.
  const Teacher = {
    id() { try { const s = JSON.parse(localStorage.getItem('english_coach_teacher') || 'null'); return s && s.t === 'leo' ? 'leo' : 'lily'; } catch (_) { return 'lily'; } },
    applied: '',
    toLeo(s) { return s.replace(/(C|c)ô Lily/g, (m, c) => (c === 'C' ? 'Thầy' : 'thầy') + ' Leo').replace(/Lily/g, 'Leo'); },
    toLily(s) { return s.replace(/(T|t)hầy Leo/g, (m, t) => (t === 'T' ? 'Cô' : 'cô') + ' Lily').replace(/\bLeo\b/g, 'Lily'); },
    swap(root, fn, rx) {
      if (!root) return;
      const skip = (n) => { const el = n.nodeType === 1 ? n : n.parentElement; return !!(el && el.closest && el.closest('[data-no-swap]')); };   // vd. Hướng dẫn (nói về cả hai giáo viên)
      if (skip(root)) return;
      if (root.nodeType === 3) { if (rx.test(root.nodeValue)) root.nodeValue = fn(root.nodeValue); return; }
      if (root.nodeType !== 1) return;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && (/^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentElement.tagName) || skip(n)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
      let n; while ((n = w.nextNode())) if (rx.test(n.nodeValue)) n.nodeValue = fn(n.nodeValue);
    },
    apply() {
      const id = this.id();
      document.querySelectorAll('img.t-ava').forEach((el) => { el.src = `webapp/${id}_idle.webp`; });
      document.querySelectorAll('.t-ava-pic source').forEach((el) => { el.srcset = `webapp/${id}_avatar.webp`; });
      document.querySelectorAll('img.wa-ava').forEach((el) => { el.src = `webapp/${id}_avatar.webp`; });   // ảnh trên thanh tiêu đề WebApp
      document.querySelectorAll('img.t-ico').forEach((el) => { el.src = `webapp/${id}_avatar.webp`; });   // đợt 23: ô "Gặp giáo viên" trong menu Luyện nói / Menu chính (pretty.js)
      if (id === 'leo') this.swap(document.body, (s) => this.toLeo(s), /Lily/);
      else if (this.applied === 'leo') this.swap(document.body, (s) => this.toLily(s), /Leo/);
      this.applied = id;
    },
  };
  window.AppTeacher = { id: () => Teacher.id() };   // pretty.js đọc để vẽ ảnh giáo viên ở nút "Gặp giáo viên"
  // chữ mới vẽ ra (thẻ PRO, tin nhắn gia sư, Hướng dẫn…) khi đang chọn Thầy Leo
  new MutationObserver((list) => {
    if (Teacher.applied !== 'leo') return;
    for (const m of list) {
      if (m.type === 'characterData') { const el = m.target.parentElement; if (/Lily/.test(m.target.nodeValue) && !(el && el.closest('[data-no-swap]'))) m.target.nodeValue = Teacher.toLeo(m.target.nodeValue); }
      else for (const node of m.addedNodes) Teacher.swap(node, (s) => Teacher.toLeo(s), /Lily/);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener('storage', (e) => { if (!e.key || e.key === 'english_coach_teacher') Teacher.apply(); });
  Teacher.apply();

  // Chính sách quyền riêng tư: đọc privacy.html (build đã điền tên nhà phát triển, email, dịch vụ) rồi hiện trong bảng.
  // File vẫn giữ nguyên làm trang công khai cho Google Play; lỗi đọc file → nút mở dạng trang như cũ.
  const PrivacySheet = {
    html: '',
    async open() {
      sheet(`${sheetHead('i-lock', 'var(--c-muted)', 'Chính sách quyền riêng tư', 'Dữ liệu học nằm trên máy của bạn')}
        <div class="doc-sheet" id="pvBody"><div class="pg-empty">${ico('i-clock')}<span>Đang mở…</span></div></div>
        <button class="btn wide" type="button" data-sheet-close>Đóng</button>`, (c) => {
        c.querySelector('#pvBody').onclick = (e) => {
          const a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
          const h = a.getAttribute('href') || '';
          if (/^(https?:|mailto:)/i.test(h)) { e.preventDefault(); openExternal(h); }
        };
      }, { cls: 'tall', kind: 'privacy' });
      try {
        if (!this.html) {
          const r = await fetch('privacy.html', { cache: 'no-cache' });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const d = new DOMParser().parseFromString(await r.text(), 'text/html');
          const m = d.querySelector('main') || d.body;
          m.querySelectorAll('script,style,link,meta,iframe,object,embed,form').forEach((x) => x.remove());
          m.querySelectorAll('*').forEach((el) => [...el.attributes].forEach((a) => { if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name); }));
          const h1 = m.querySelector('h1'); if (h1) h1.remove();   // tiêu đề đã có ở đầu bảng
          this.html = m.innerHTML;
        }
        const body = $('pvBody'); if (body && $('sheetCard').dataset.kind === 'privacy') body.innerHTML = this.html;
      } catch (e) {
        const body = $('pvBody'); if (!body) return;
        body.innerHTML = `<div class="cfres no">Không mở được chính sách (${esc(String((e && e.message) || e).slice(0, 80))}).</div><button class="btn wide" type="button" id="pvFrame">Mở dạng trang</button>`;
        body.querySelector('#pvFrame').onclick = () => { closeSheet(); WebApp.open('privacy.html', 'Chính sách quyền riêng tư'); };
      }
    },
  };

  // Giờ nhận từ mới mỗi ngày (thay màn chat /lichtu): bật/tắt + chọn giờ, lưu bảng v6_push, rồi lên lịch thông báo Android.
  const RemindSheet = {
    cache: null,
    label() { const p = this.cache; return !p ? 'Điện thoại báo đúng giờ bạn chọn' : p.enabled ? `Đang bật · ${p.time}` : 'Đang tắt'; },
    async open(opts) {
      opts = opts || {};
      sheet(`${sheetHead('i-clock', 'var(--c-warning)', 'Giờ nhận từ mới mỗi ngày', 'Gia sư chuẩn bị từ mới, điện thoại báo đúng giờ')}
        <div id="rmBody"><div class="pg-empty">${ico('i-clock')}<span>${Server.ready ? 'Đang đọc lịch…' : 'Gia sư đang khởi động…'}</span></div></div>`, null,
      { kind: 'remind', onClose: () => { if (opts.back === 'v6') V6Sheet.open(); else if (UI.view === 'settings') renderSettings(); } });
      let p;
      try { p = ((await LearnHub.api('GET', '/api/v6/settings')).settings || {}); } catch (e) { this.fail(e); return; }
      this.cache = p.push || { enabled: false, time: '20:00' };
      this.goal = p.daily_goal || 20;
      if ($('sheetCard').dataset.kind === 'remind') this.render();
    },
    fail(e) {
      const b = $('rmBody'); if (!b) return;
      b.innerHTML = `<div class="cfres no">Chưa đọc được lịch: ${esc(String((e && e.message) || e).slice(0, 120))}</div><button class="btn wide" type="button" data-sheet-close>Đóng</button>`;
      b.querySelector('[data-sheet-close]').onclick = () => closeSheet();
    },
    render(note) {
      const b = $('rmBody'); if (!b) return;
      const p = this.cache || { enabled: false, time: '20:00' };
      const presets = ['06:30', '12:00', '20:00', '21:30'];
      b.innerHTML = `<div class="sh-group">
          <label class="set-row sw-row" for="rmOn"><span class="ri" style="--k:var(--c-warning)">${ico('i-bell')}</span><span class="rt"><b>Nhận từ mới mỗi ngày</b><small>${esc(String(this.goal || 20))} từ mỗi lần, theo mục tiêu của Lộ trình 6000 từ</small></span><input type="checkbox" class="switch" id="rmOn"${p.enabled ? ' checked' : ''}></label>
          <div class="sh-item${p.enabled ? '' : ' off'}"><b>Giờ nhận</b>
            <div class="segs sh-segs" role="radiogroup">${presets.map((t) => `<button type="button" class="seg${t === p.time ? ' on' : ''}" role="radio" aria-checked="${t === p.time}" data-t="${t}">${t}</button>`).join('')}</div>
            <label class="field rm-time"><span>Hoặc chọn giờ khác</span><input type="time" id="rmTime" value="${esc(p.time || '20:00')}" step="60"></label></div>
        </div>
        ${note ? `<div class="cfres ${note.cls}" role="status">${esc(note.text)}</div>` : ''}
        <div class="small muted sh-foot">Bấm vào thông báo để mở danh sách từ của hôm nay. Thông báo cần quyền "Thông báo" của Android cho English AI Tutor.</div>
        <button class="btn pri wide" type="button" data-sheet-close>Xong</button>`;
      b.querySelector('[data-sheet-close]').onclick = () => closeSheet();
      b.querySelector('#rmOn').onchange = (e) => this.save(e.target.checked, b.querySelector('#rmTime').value || p.time);
      b.querySelector('#rmTime').onchange = (e) => { if (e.target.value) this.save(true, e.target.value); };
      b.querySelectorAll('[data-t]').forEach((x) => { x.onclick = () => this.save(true, x.dataset.t); });
    },
    async save(enabled, time) {
      const b = $('rmBody'); if (b) b.querySelectorAll('input,button.seg').forEach((x) => { x.disabled = true; });
      try {
        const d = await LearnHub.api('POST', '/api/v6/settings', { push_enabled: !!enabled, push_time: time });
        const p = (d.settings && d.settings.push) || { enabled, time };
        this.cache = p;
        Notify.refresh();
        this.render(p.enabled
          ? { cls: 'ok', text: `✅ Gia sư sẽ gửi lúc ${p.time}, lần đầu ${p.first_send === 'today' ? 'hôm nay' : 'ngày mai'}.` }
          : { cls: 'hint', text: 'Đã tắt lịch gửi từ mới mỗi ngày.' });
      } catch (e) { this.render({ cls: 'no', text: 'Không lưu được: ' + String((e && e.message) || e).slice(0, 120) }); }
    },
  };

  // Lộ trình 6000 từ – các cài đặt hay dùng (thay việc tải cả trang 6000 từ chỉ để mở #/settings).
  // Phần ít dùng (giọng trên máy, độ khó, kiểm tra đầu vào, sao lưu .json, nơi lưu tiến độ) vẫn ở "Cài đặt nâng cao" của trang.
  const V6_IDB = 'vocab6000';
  const V6Sheet = {
    st: null,
    serverMode() { return LS.get('v6_consent', null) !== false; },   // inpage.js đặt true khi chưa chọn → mặc định đồng bộ
    idb(op, value) {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open(V6_IDB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore('kv');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('kv', op === 'put' ? 'readwrite' : 'readonly'); const os = tx.objectStore('kv');
          const r = op === 'put' ? os.put(value, 'state') : os.get('state');
          tx.oncomplete = () => { db.close(); resolve(op === 'put' ? true : r.result); };
          tx.onerror = () => { db.close(); reject(tx.error); };
        };
      });
    },
    async load() {
      const prefs = { theme: 'auto', rate: 1, voice_uk: '', voice_us: '', ...(LS.get('v6_prefs', {}) || {}) };
      if (this.serverMode()) {
        const [a, b] = await Promise.all([LearnHub.api('GET', '/api/v6/settings'), LearnHub.api('GET', '/api/v6/s/settings')]);
        if (a.settings && a.settings.push) RemindSheet.cache = a.settings.push;
        return { mode: 'server', settings: a.settings || {}, smart: b.settings || {}, prefs };
      }
      let st = null; try { st = await this.idb('get'); } catch (_) { st = LS.get('v6_state_fallback', null); }
      st = st || {};
      return { mode: 'local', settings: { daily_goal: 20, accent: 'us', ...(st.settings || {}) }, smart: { algorithm: 'sm2', session_minutes: 50, ...(st.smart || {}) }, prefs };
    },
    async save(part, patch) {
      if (part === 'prefs') { const p = { ...this.st.prefs, ...patch }; LS.set('v6_prefs', p); this.st.prefs = p; return; }
      if (this.st.mode === 'server') {
        const d = await LearnHub.api('POST', part === 'smart' ? '/api/v6/s/settings' : '/api/v6/settings', patch);
        Object.assign(this.st[part], d.settings || patch);
        return;
      }
      // Chỉ lưu máy: đọc – gộp – ghi đúng bản ghi 'state' mà trang 6000 từ dùng (Store.loadLocal gộp với mặc định)
      let st = null, viaIdb = true;
      try { st = await this.idb('get'); } catch (_) { viaIdb = false; st = LS.get('v6_state_fallback', null); }
      st = st || {};
      st[part] = { ...(st[part] || {}), ...patch };
      if (viaIdb) await this.idb('put', st); else LS.set('v6_state_fallback', st);
      Object.assign(this.st[part], patch);
    },
    async open() {
      sheet(`${sheetHead('i-target', 'var(--k-v6)', 'Lộ trình 6000 từ', 'Mọi thay đổi được lưu ngay khi bạn chọn')}
        <div id="v6sBody"><div class="pg-empty">${ico('i-clock')}<span>${Server.ready ? 'Đang đọc cài đặt…' : 'Gia sư đang khởi động…'}</span></div></div>`, null,
      { cls: 'tall', kind: 'v6set', onClose: () => { if (UI.view === 'settings') renderSettings(); } });
      try { this.st = await this.load(); } catch (e) {
        const b = $('v6sBody'); if (!b) return;
        b.innerHTML = `<div class="cfres no">Chưa đọc được cài đặt: ${esc(String((e && e.message) || e).slice(0, 120))}</div><button class="btn wide" type="button" id="v6sFull">Mở cài đặt trong trang 6000 từ</button>`;
        b.querySelector('#v6sFull').onclick = () => { closeSheet(); WebApp.open('/webapp/tu6000/#/settings'); };
        return;
      }
      if ($('sheetCard').dataset.kind === 'v6set') this.render();
    },
    render() {
      const b = $('v6sBody'); if (!b || !this.st) return;
      const { settings: set, smart: sm, prefs: pr, mode } = this.st;
      const sess = Number(sm.session_minutes) === 50 ? 45 : Number(sm.session_minutes || 45);
      const segs = (key, opts, cur) => `<div class="segs sh-segs" role="radiogroup">${opts.map(([v, l]) => { const on = String(v) === String(cur); return `<button type="button" class="seg${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-v6="${key}" data-val="${v}">${l}</button>`; }).join('')}</div>`;
      const item = (title, sub, ctl) => `<div class="sh-item"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}${ctl}</div>`;
      const link = (go, icon, k, title, sub) => `<button class="set-row" type="button" data-v6go="${go}"><span class="ri" style="--k:${k}">${ico(icon)}</span><span class="rt"><b>${title}</b><small>${sub}</small></span><svg class="ic chev"><use href="#i-chev"/></svg></button>`;
      b.innerHTML = `<div class="vh-cap">Mục tiêu học</div>
        <div class="sh-group">
          ${item('Từ mới mỗi ngày', 'Hệ thống tự giảm khi bạn còn nhiều từ cần ôn', segs('daily_goal', [10, 15, 20, 25, 30].map((g) => [g, String(g)]), set.daily_goal || 20))}
          ${item('Thời lượng buổi học', 'Dùng cho Buổi học trọn gói', segs('session_minutes', [30, 45, 60].map((m) => [m, m + ' phút']), sess))}
        </div>
        <div class="vh-cap">Giọng đọc</div>
        <div class="sh-group">
          ${item('Giọng mặc định', '', segs('accent', [['us', 'Anh-Mỹ (US)'], ['uk', 'Anh-Anh (UK)']], set.accent === 'uk' ? 'uk' : 'us'))}
          ${item('Tốc độ đọc', '', segs('rate', [0.75, 1, 1.25, 1.5].map((r) => [r, r + '×']), Number(pr.rate || 1)))}
        </div>
        <div class="vh-cap">Ôn tập thông minh</div>
        <div class="sh-group">
          ${item('Thuật toán ôn', 'SM-2 cổ điển · FSRS thích ứng theo độ nhớ từng từ. Đổi qua lại không mất lịch sử.', segs('algorithm', [['sm2', 'SM-2'], ['fsrs', 'FSRS-4.5']], sm.algorithm === 'fsrs' ? 'fsrs' : 'sm2'))}
        </div>
        <div class="sh-group sh-links">
          ${link('remind', 'i-clock', 'var(--c-warning)', 'Giờ nhận từ mới mỗi ngày', esc(RemindSheet.label()))}
          ${link('more', 'i-sliders', 'var(--k-v6)', 'Cài đặt nâng cao', 'Giọng đọc trên máy, độ khó, kiểm tra đầu vào, sao lưu riêng 6000 từ')}
        </div>
        <div class="small muted sh-foot">${mode === 'server' ? 'Tiến độ 6000 từ đang đồng bộ với dữ liệu học trong app.' : 'Tiến độ 6000 từ đang chỉ lưu trên máy này (đổi trong Cài đặt nâng cao).'}</div>
        <button class="btn pri wide" type="button" data-sheet-close>Xong</button>`;
      b.querySelector('[data-sheet-close]').onclick = () => closeSheet();
      b.querySelectorAll('[data-v6go]').forEach((x) => { x.onclick = () => {
        if (x.dataset.v6go === 'remind') RemindSheet.open({ back: 'v6' });
        else { closeSheet(); WebApp.open('/webapp/tu6000/#/settings'); }
      }; });
      b.querySelectorAll('[data-v6]').forEach((x) => { x.onclick = async () => {
        if (x.classList.contains('on')) return;
        const key = x.dataset.v6, raw = x.dataset.val;
        const val = key === 'accent' || key === 'algorithm' ? raw : Number(raw);
        const part = key === 'rate' ? 'prefs' : key === 'algorithm' || key === 'session_minutes' ? 'smart' : 'settings';
        const grp = x.parentElement; grp.querySelectorAll('.seg').forEach((s) => { s.classList.toggle('on', s === x); s.setAttribute('aria-checked', String(s === x)); });
        x.classList.add('busy');
        try { await this.save(part, { [key]: val }); toast('Đã lưu'); }
        catch (e) { toast('Không lưu được: ' + String((e && e.message) || e).slice(0, 100)); }
        this.render();
      }; });
    },
  };

  // ----------------------------------------------------- sao lưu / khôi phục (GĐ2: .eatbackup đầy đủ, vẫn nhận .db cũ)
  const BACKUP_IDB = [
    { name: 'english_ai_tutor_chat' },                       // tin chat + bài đã lưu
    { name: 'english_coach_vip_audio', audioStore: 'audio' }, // bài VIP; store "audio" chỉ khi chọn "kèm audio"
    { name: 'vocab6000' },                                   // 6000 từ
    { name: 'english_coach_exam' },                          // Luyện thi: bài để xem lại (07/12/2026)
  ];
  async function saveBackupFile(name, bytes, title) {
    const FS = plugin('Filesystem'); const Share = plugin('Share');
    if (isNative && FS && Share) {
      // Ghi từng khúc (bội số 3 byte để base64 nối liền) để file lớn có audio không làm tràn bộ nhớ WebView
      const CH = 3 * 1024 * 1024; let w = null;
      for (let i = 0; i < bytes.length || i === 0; i += CH) {
        const part = u8ToB64(bytes.subarray(i, i + CH));
        if (i === 0) w = await FS.writeFile({ path: name, data: part, directory: 'CACHE' });
        else await FS.appendFile({ path: name, data: part, directory: 'CACHE' });
        if (!bytes.length) break;
      }
      await Share.share({ title, url: w.uri, dialogTitle: 'Lưu bản sao lưu' });
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
  }
  // GĐ9: Cá nhân → Dung lượng & dữ liệu. Chỉ đọc kích thước; nút dọn chỉ xóa AUDIO bài AI cũ (xác nhận 2 bước).
  const VIP_IDB = 'english_coach_vip_audio';
  let pruneDays = 60;
  async function renderStorageBox() {
    const box = $('fStorage'); if (!box) return;
    box.textContent = 'Đang đo…';
    const [est, py, vip, chat, v6] = await Promise.all([
      navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().catch(() => null) : null,
      Server.ready ? Server.call('storage_info', null, {}).then((r) => r.result).catch(() => null) : null,
      EatBackup.idbUsage(VIP_IDB).catch(() => null), EatBackup.idbUsage('english_ai_tutor_chat').catch(() => null), EatBackup.idbUsage('vocab6000').catch(() => null)]);
    const st = (u, sn) => (u && u.stores && u.stores[sn]) || { count: 0, bytes: 0 };
    const row = (label, val, sub) => `<div class="weak-item"><b>${esc(label)}</b><span class="tagx">${esc(val)}</span>${sub ? `<small class="muted" style="display:block">${esc(sub)}</small>` : ''}</div>`;
    const rows = [];
    if (est && est.usage != null) rows.push(row('Tổng app đang dùng', fmtBytes(est.usage), est.quota ? 'Trình duyệt cho phép tối đa khoảng ' + fmtBytes(est.quota) : ''));
    if (py) {
      rows.push(row('Cơ sở dữ liệu học tập', fmtBytes(py.db), 'Tiến độ, từ vựng, lịch ôn, hồ sơ'));
      rows.push(row('Bài AI lưu trên máy (gia sư)', fmtBytes(py.vip_lessons)));
      rows.push(row('Bản sao lưu tự động', fmtBytes(py.backups), (py.backup_files || 0) + ' tệp, tự giữ số bản mới nhất'));
      if (py.lesson_assets) rows.push(row('Bài trong kho (ảnh + audio)', fmtBytes(py.lesson_assets)));
    } else rows.push(row('Dữ liệu gia sư', Server.ready ? 'không đọc được' : 'đang khởi động…'));
    const au = st(vip, 'audio'), le = st(vip, 'lessons');
    rows.push(row('Audio bài học AI', fmtBytes(au.bytes), au.count + ' bài có audio'));
    rows.push(row('Nội dung bài học AI', fmtBytes(le.bytes), le.count + ' bài (kèm ảnh)'));
    rows.push(row('Kho bài trò chuyện', fmtBytes(chat ? chat.bytes : 0), (st(chat, 'msgs').count) + ' tin'));
    rows.push(row('Dữ liệu 6000 từ trên máy', fmtBytes(v6 ? v6.bytes : 0)));
    box.innerHTML = rows.join('') + `<div class="btnrow" style="margin-top:10px;align-items:center"><label class="small">Dọn audio bài cũ hơn <select id="fPruneDays">${[30, 60, 90, 180].map((d) => `<option value="${d}"${d === pruneDays ? ' selected' : ''}>${d}</option>`).join('')}</select> ngày</label></div>
      <div class="btnrow"><button class="btn" id="fPrune">🧹 Dọn audio bài cũ</button><button class="btn pri" id="fFullBackup">⬇️ Xuất sao lưu đầy đủ</button></div>
      <div class="small muted">Chỉ xóa file audio của bài AI cũ, giữ nguyên nội dung bài. Mở lại bài có thể bấm "Tạo lại audio" (dùng thêm 1 lượt TTS).</div>`;
    box.querySelector('#fFullBackup').onclick = () => exportFull(true);
    box.querySelector('#fPrune').onclick = async () => {
      const days = Number(box.querySelector('#fPruneDays').value) || 60; pruneDays = days;
      const pv = await EatBackup.previewPruneAudio(VIP_IDB, days).catch(() => ({ count: 0, bytes: 0 }));
      if (!pv.count) { toast('Không có audio bài nào cũ hơn ' + days + ' ngày.'); return; }
      const id = await dialog({ title: 'Dọn audio bài cũ', message: `Xóa audio của ${pv.count} bài tạo cách đây hơn ${days} ngày (khoảng ${fmtBytes(pv.bytes)}).\n\nNội dung bài vẫn còn. Khi mở lại bài, bạn có thể bấm "Tạo lại audio" nếu muốn (dùng thêm lượt TTS).`,
        buttons: [{ id: 'cancel', type: 'cancel', text: 'Giữ lại' }, { id: 'prune', type: 'destructive', text: 'Xóa audio' }] });
      if (id !== 'prune') return;
      const r = await EatBackup.pruneAudio(VIP_IDB, days).catch((e) => ({ error: e }));
      toast(r.error ? 'Không dọn được: ' + String(r.error.message || r.error).slice(0, 100) : `Đã xóa audio của ${r.deleted} bài (${fmtBytes(r.bytes)}).`);
      renderStorageBox();
    };
  }
  function exportDb() {
    sheet(`<h2>Xuất bản sao lưu</h2>
      <div class="note">Bản đầy đủ (.eatbackup) gồm tiến độ học, tin chat và bài đã lưu, 6000 từ, cài đặt. <b>Không chứa API key</b>: khôi phục xong cần dán lại key.</div>
      <label class="field" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="bkAudio"><span>Kèm audio bài học (file lớn hơn nhiều)</span></label>
      <button class="btn pri" id="bkFull" style="width:100%;margin-top:6px">📦 Sao lưu đầy đủ (.eatbackup)</button>
      <button class="btn" id="bkDb" style="width:100%;margin-top:8px">Chỉ tiến độ học (.db, kiểu cũ)</button>`, (c) => {
      c.querySelector('#bkFull').onclick = () => { const audio = c.querySelector('#bkAudio').checked; closeSheet(); exportFull(audio); };
      c.querySelector('#bkDb').onclick = () => { closeSheet(); exportDbOnly(); };
    });
  }
  async function exportDbOnly() {
    try {
      const { bytes } = await Server.call('export_db');
      await saveBackupFile(`english_ai_tutor_${new Date().toISOString().slice(0, 10)}.db`, bytes, 'Sao lưu English AI Tutor');
    } catch (e) { toast('Không xuất được: ' + e.message); }
  }
  async function exportFull(includeAudio) {
    const EB = window.EatBackup;
    if (!EB) { exportDbOnly(); return; }
    try {
      toast('Đang đóng gói bản sao lưu…', 8000);
      await Server.call('flush').catch(() => {});
      const { bytes } = await Server.call('export_db');
      const idb = [];
      for (const d of BACKUP_IDB) {
        try { idb.push(await EB.dumpDb(d.name, { skipStores: d.audioStore && !includeAudio ? [d.audioStore] : [] })); }
        catch (e) { console.warn('backup idb', d.name, e); }
      }
      const out = await EB.pack({ db: bytes, idb, localStorage: EB.filterLocalStorage(localStorage), build: BUILD, includeAudio });
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
      await saveBackupFile(`english_ai_tutor_${stamp}.eatbackup`, out, 'Sao lưu đầy đủ English AI Tutor');
      toast(`Đã tạo bản sao lưu (${(out.length / 1048576).toFixed(1)} MB).`);
    } catch (e) { toast('Không xuất được: ' + e.message); }
  }
  async function importDb(file) {
    if (!file) return;
    const data = new Uint8Array(await file.arrayBuffer());
    const reset = () => { $('fFile') && ($('fFile').value = ''); };
    const EB = window.EatBackup;
    // Android không nhận đuôi .db/.eatbackup trong bộ chọn tệp nên cho chọn mọi tệp, rồi tự nhận dạng nội dung
    if (EB && EB.isZip(data)) { reset(); return importFull(data); }
    if (data.length < 100 || new TextDecoder().decode(data.subarray(0, 15)) !== 'SQLite format 3') { toast('Tệp này không phải bản sao lưu của English AI Tutor (.eatbackup hoặc .db).'); reset(); return; }
    if (!confirm('Khôi phục sẽ thay toàn bộ dữ liệu học tập hiện tại bằng bản sao lưu. Tiếp tục?')) { reset(); return; }
    try { await Server.call('import_db', data); toast('Đã khôi phục. Ứng dụng sẽ khởi động lại.'); setTimeout(() => location.reload(), 1200); }
    catch (e) { toast('Không khôi phục được: ' + e.message, 6000); }
    reset();
  }
  async function importFull(data) {
    const EB = window.EatBackup;
    let pkg;
    try { pkg = await EB.unpack(data); } catch (e) { toast('Không đọc được bản sao lưu: ' + e.message, 6000); return; }
    const m = pkg.manifest; const when = String(m.created_at || '').slice(0, 16).replace('T', ' ');
    if (!confirm(`Khôi phục bản sao lưu ${when}${m.include_audio ? ' (kèm audio)' : ''}?\nTiến độ học sẽ được thay bằng bản sao lưu; tin chat, bài đã lưu, 6000 từ và cài đặt được gộp thêm (không xóa cái đang có).`)) return;
    const warn = [];
    try {
      if (pkg.db) await Server.call('import_db', pkg.db);   // có kiểm tra + tự khôi phục nếu lỗi; lỗi thì dừng, chưa đụng phần khác
      let n = 0;
      for (const d of pkg.idb) {
        try { n += (await EB.restoreDb(d, pkg.getBin)).count; } catch (e) { warn.push(d.name + ': ' + (e.message || e)); }
      }
      if (pkg.localStorage) for (const [k, v] of Object.entries(pkg.localStorage)) { try { if (typeof v === 'string') localStorage.setItem(k, v); } catch (e) { warn.push('localStorage ' + k); } }
      console.log('[backup] restored idb records', n, warn);
      if (warn.length) alertBox('Đã khôi phục, nhưng một vài phần bị bỏ qua:\n• ' + warn.join('\n• ') + '\n\nỨng dụng sẽ khởi động lại khi bạn bấm OK.');
      else toast('Đã khôi phục. Ứng dụng sẽ khởi động lại.');
      const go = () => location.reload();
      if (warn.length) { const ok = document.getElementById('okBtn'); if (ok) ok.addEventListener('click', go); } else setTimeout(go, 1200);
    } catch (e) { toast('Không khôi phục được: ' + e.message, 6000); }
  }

  // ------------------------------------------------------------- onboarding
  function onboarding() {
    if (LS.get('app_onboarded', false)) return false;
    sheet(`<h2>👋 Chào mừng đến English AI Tutor</h2>
      <div class="note">Gia sư tiếng Anh cá nhân chạy hoàn toàn trên điện thoại: bài học hằng ngày, 6000 từ Mindmap, luyện nghe – nói – viết, giáo viên AI nói chuyện trực tiếp. Tiến độ học lưu trên máy của bạn.</div>
      <label class="field"><span>Bạn muốn giáo viên gọi bạn là gì?</span><input id="oName" placeholder="Ví dụ: Chung" maxlength="40"></label>
      <label class="field"><span>API key (miễn phí)</span><textarea id="oKey" rows="2" placeholder="Dán key bắt đầu bằng AQ. hoặc AIza…"></textarea></label>
      <button class="btn" id="oHow" style="width:100%">📖 Chưa có key? Xem cách lấy miễn phí (3 phút)</button>
      <div class="note">Key chỉ lưu trên máy này và gọi thẳng tới Google. Có thể bỏ trống và thêm sau ở tab Cá nhân.</div>
      <button class="btn pri" id="oGo" style="width:100%;margin-top:10px">Bắt đầu học</button>`, (c) => {
      c.querySelector('#oHow').onclick = () => { c.querySelector('#oGo').click(); setTimeout(() => openGuide('key'), 50); };
      c.querySelector('#oGo').onclick = () => {
        const name = c.querySelector('#oName').value.trim(); if (name) LS.set('app_name', name);
        const keys = c.querySelector('#oKey').value.split(/[\s,;]+/).map((x) => x.trim()).filter((x) => x.length >= 20);
        if (keys.length) { const cur = appKeys().gemini; localStorage.setItem('english_coach_gemini_keys', JSON.stringify([...new Set(cur.concat(keys))])); }
        LS.set('app_onboarded', true); pushKeys(true); closeSheet();
        Server.update({ kind: 'message', text: '/start' }).then(() => Home.refresh()).catch(() => {});
        Home.refresh();
      };
    });
    return true;
  }

  // ------------------------------------------------------------------ ready
  let readyOnce = false;
  async function onReady(m) {
    $('boot').hidden = true;
    console.log('runtime ready', m.info, m.ms + 'ms');
    readyResolvers.forEach((r) => r()); readyResolvers = [];
    UI.status('');
    pushKeys(true);
    Server.call('models').then((r) => Models.set(r && r.result)).catch(() => {});
    Home.refresh();
    Notify.refresh();
    if (readyOnce) { console.log('[worker] restarted'); return; }   // khởi động lại sau lỗi: không gắn lại listener/quảng cáo
    readyOnce = true;
    setTimeout(() => Report.retry().catch(() => {}), 8000);
    if (!onboarding() && !Chat.msgs.length) Server.update({ kind: 'message', text: '/start' }).then(() => Home.refresh()).catch(() => {});
    if (window.Ads) window.Ads.start({ toast }).catch((e) => console.warn('ads', e));
    const App = plugin('App');
    // Nút Back của Android (tách hàm 07/12/2026 – test trình duyệt gọi window.__appHardwareBack để giả lập)
    const hardwareBack = () => {
      if (window.AppPro && window.AppPro.paywallOpen) { window.AppPro.closePaywall(); return 'paywall'; } // trang PRO nằm trên cùng
      if (!$('sheet').hidden) { closeSheet(); return 'sheet'; }
      if (!$('recBar').hidden) { Recorder.stop(true); return 'rec'; }
      if (!$('composer').hidden && UI.view === 'lesson' && !WebApp.isOpen()) { Answer.hide(); return 'answer'; }
      if (document.querySelector('.zoom')) { document.querySelector('.zoom').remove(); return 'zoom'; }
      if (WebApp.isOpen()) return 'webapp:' + WebApp.back();   // 07/12/2026: trang tự lùi → trang trước trong khung → mới đóng
      if (UI.view !== 'home') { UI.back(); return 'view'; }
      if (App) App.minimizeApp ? App.minimizeApp() : App.exitApp();
      return 'exit';
    };
    window.__appHardwareBack = hardwareBack;
    if (App && App.addListener) {
      App.addListener('backButton', hardwareBack);
      App.addListener('pause', () => Server.call('flush').catch(() => {}));
      App.addListener('resume', () => { pushKeys(); if (UI.view === 'home') Home.refresh(); else if (UI.view === 'progress') Progress.render(); });
    }
  }

  // ------------------------------------------------------------------- boot
  async function main() {
    setupNav(); setupComposer(); Library.setup();
    const LN = plugin('LocalNotifications');
    if (isNative && LN && LN.addListener) {
      LN.addListener('localNotificationActionPerformed', (a) => {
        const id = a && a.notification && a.notification.id;
        waitReady().then(() => { if (id === 1001) Chat.command('/tumoi'); else if (id === 1002) Chat.command('/ontap'); });
      });
    }
    try { await Store.open(); await Chat.load(); } catch (e) { console.warn('chat store', e); }
    UI.show('home');
    // Returning learner: show the app at once, the Python tutor boots in the background
    // (actions taken meanwhile are queued by the worker).
    if (LS.get('app_onboarded', false)) { $('boot').hidden = true; UI.status('đang khởi động gia sư…'); }
    Server.start();
    window.addEventListener('pagehide', () => Server.call('flush').catch(() => {}));
    document.addEventListener('visibilitychange', () => { if (document.hidden && Server.ready) Server.call('flush').catch(() => {}); });
    // Xin trình duyệt giữ IndexedDB (dữ liệu học, audio bài) không bị dọn khi máy thiếu dung lượng.
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then((ok) => console.log('[storage] persist', ok)).catch(() => {}); } catch (e) { /* bỏ qua */ }
  }
  main();
})();
