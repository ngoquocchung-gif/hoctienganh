/* Nạp đầu tiên trong mọi trang WebApp (iframe) của app:
 * - window.AppWebView: thông tin người học trên máy + các hàm giao diện (đóng trang, mở link…),
 * - fetch('/api/…') -> máy chủ Python chạy ngay trong app,
 * - đọc văn bản / nhận dạng giọng nói bằng dịch vụ native của Android.
 */
(function () {
  'use strict';
  const host = (function () { try { return window.parent && window.parent !== window ? window.parent.AppHost : null; } catch (_) { return null; } })();
  const name = (host && host.userName()) || 'Bạn';
  const uid = (host && host.userId) || 1000001;
  const user = { id: uid, first_name: name, language_code: 'vi', is_premium: false };
  // Mã phiên cục bộ: các trang gửi kèm trong header X-App-Session (máy chủ trong app không cần xác thực).
  const initData = 'app-local&user=' + encodeURIComponent(JSON.stringify(user));

  // The 6000-word Mindmap keeps progress in the on-device bot DB (same as "Đồng ý đồng bộ").
  try { if (localStorage.getItem('v6_consent') === null) localStorage.setItem('v6_consent', 'true'); } catch (_) {}

  const noop = () => {};
  const btn = () => { const b = { isVisible: false, text: '', show() { b.isVisible = true; return b; }, hide() { b.isVisible = false; return b; }, onClick: noop, offClick: noop, setText(t) { b.text = t; return b; }, enable: noop, disable: noop, showProgress: noop, hideProgress: noop, setParams: noop }; return b; };
  // 07/12/2026: nút Back của Android. Vỏ app gọi window.AppBack.handle() TRƯỚC khi đóng trang: trang tự lùi về màn trước
  // (đóng bảng trượt, thoát bài làm, về màn cha…) và trả true; trả false = đang ở màn đầu → vỏ app lùi về trang trước
  // trong khung (nếu có) hoặc đóng hẳn. Trang đăng ký bằng AppWebView.onBack(fn) – fn trả true nếu đã xử lý.
  // Hàm đăng ký sau được hỏi trước (lớp trên cùng). Giữ tương thích BackButton kiểu Telegram (show + onClick).
  const backHandlers = [];
  const tgBack = btn(); const tgBackFns = [];
  tgBack.onClick = (fn) => { if (typeof fn === 'function' && !tgBackFns.includes(fn)) tgBackFns.push(fn); return tgBack; };
  tgBack.offClick = (fn) => { const i = tgBackFns.indexOf(fn); if (i >= 0) tgBackFns.splice(i, 1); return tgBack; };
  const shown = (el) => { if (!el || el.hidden) return false; if (el.closest('[hidden], .hide')) return false; const r = el.getClientRects(); return !!(r && r.length); };
  window.AppBack = {
    handle() {
      for (let i = backHandlers.length - 1; i >= 0; i--) { try { if (backHandlers[i]() === true) return true; } catch (e) { console.warn('[back]', e); } }
      if (tgBack.isVisible && tgBackFns.length) { tgBackFns.slice().forEach((f) => { try { f(); } catch (_) {} }); return true; }
      return false;
    },
    // Bấm phần tử đầu tiên đang hiển thị trong danh sách selector (nút ‹ / ✕ của chính trang). Trả true nếu đã bấm.
    click(...selectors) { for (const s of selectors) { const el = typeof s === 'string' ? document.querySelector(s) : s; if (shown(el)) { el.click(); return true; } } return false; },
    shown,
  };
  // 07/12/2026 (đợt 17): chế độ Sáng/Tối/Tự động của app (localStorage 'app_theme', xem src/theme.js) áp cho MỌI trang WebApp:
  // <html data-theme="light|dark"> (tokens.css đổi màu theo đó). Đổi ở Cá nhân → Giao diện thì trang đổi ngay (storage / __appApplyTheme).
  const THEME_KEY = 'app_theme';
  const themeMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const themeMode = () => { try { const v = JSON.parse(localStorage.getItem(THEME_KEY) || '"auto"'); return v === 'light' || v === 'dark' ? v : 'auto'; } catch (_) { return 'auto'; } };
  const themeResolved = () => { const m = themeMode(); return m === 'auto' ? (themeMq && themeMq.matches ? 'dark' : 'light') : m; };
  function applyTheme() {
    const r = themeResolved(); const el = document.documentElement;
    if (el.dataset.theme !== r) el.dataset.theme = r;
    el.style.colorScheme = r;
    if (window.AppWebView) { window.AppWebView.colorScheme = r; window.AppWebView.themeParams = THEME_PARAMS[r]; }
    try { window.dispatchEvent(new CustomEvent('app-theme', { detail: { theme: r, mode: themeMode() } })); } catch (_) {}
    return r;
  }
  const THEME_PARAMS = {
    dark: { bg_color: '#0c0f1d', text_color: '#eceefa', hint_color: '#a0a7c2', link_color: '#a5b4fc', button_color: '#5b5bd6', button_text_color: '#ffffff', secondary_bg_color: '#161a2e' },
    light: { bg_color: '#f5f6fb', text_color: '#141a2e', hint_color: '#5b6378', link_color: '#4f46e5', button_color: '#4f46e5', button_text_color: '#ffffff', secondary_bg_color: '#ffffff' },
  };
  const dark = themeResolved() === 'dark';
  applyTheme();
  window.__appApplyTheme = applyTheme;   // vỏ app gọi ngay khi người học đổi Giao diện
  window.addEventListener('storage', (e) => { if (!e.key || e.key === THEME_KEY) applyTheme(); });
  if (themeMq) { const f = () => { if (themeMode() === 'auto') applyTheme(); }; if (themeMq.addEventListener) themeMq.addEventListener('change', f); else if (themeMq.addListener) themeMq.addListener(f); }
  window.AppWebView = {
    initData, user,
    version: '8.0', platform: 'android', colorScheme: dark ? 'dark' : 'light', isExpanded: true,
    viewportHeight: window.innerHeight, viewportStableHeight: window.innerHeight,
    themeParams: THEME_PARAMS[dark ? 'dark' : 'light'],
    // 07/12/2026 (đợt 17): chế độ màu của app – mode(): auto|light|dark, resolved(): light|dark, set(m): đổi cho cả app
    theme: {
      mode: themeMode, resolved: themeResolved,
      set(m) { try { if (host && host.setTheme) { host.setTheme(m); return; } } catch (_) {} try { localStorage.setItem(THEME_KEY, JSON.stringify(m)); } catch (_) {} applyTheme(); },
    },
    ready: noop, expand: noop, close() { host && host.closeWebApp(); },
    BackButton: tgBack, MainButton: btn(), SecondaryButton: btn(), SettingsButton: btn(),
    HapticFeedback: { impactOccurred: noop, notificationOccurred: noop, selectionChanged: noop },
    CloudStorage: { setItem: (k, v, cb) => { try { localStorage.setItem('tgcs_' + k, v); cb && cb(null, true); } catch (e) { cb && cb(e); } }, getItem: (k, cb) => cb && cb(null, localStorage.getItem('tgcs_' + k) || ''), removeItem: (k, cb) => { localStorage.removeItem('tgcs_' + k); cb && cb(null, true); } },
    onEvent: noop, offEvent: noop, sendData: noop, setHeaderColor: noop, setBackgroundColor: noop, setBottomBarColor: noop,
    enableClosingConfirmation: noop, disableClosingConfirmation: noop, enableVerticalSwipes: noop, disableVerticalSwipes: noop,
    requestFullscreen: noop, exitFullscreen: noop, lockOrientation: noop, unlockOrientation: noop,
    // GĐ9: dùng sheet của app nếu có (đẹp, không chặn luồng JS); không có thì alert/confirm của WebView như cũ.
    showAlert(msg, cb) { if (host && host.dialog) { host.dialog.alert(String(msg == null ? '' : msg)).then(() => cb && cb()); return; } alert(msg); cb && cb(); },
    showConfirm(msg, cb) { if (host && host.dialog) { host.dialog.confirm(String(msg == null ? '' : msg)).then((r) => cb && cb(r)); return; } const r = confirm(msg); cb && cb(r); },
    showPopup(p, cb) { p = p || {}; if (host && host.dialog) { host.dialog.popup(p).then((id) => cb && cb(id)); return; } const r = confirm((p.title ? p.title + '\n\n' : '') + (p.message || '')); cb && cb(r ? ((p.buttons && p.buttons[0] && p.buttons[0].id) || 'ok') : 'cancel'); },
    // GĐ9: lỗi Gemini (status, body) → câu tiếng Việt có hướng dẫn (bảng lỗi chung của app)
    friendlyError(status, body) { return host && host.friendlyGeminiError ? host.friendlyGeminiError(status, body) : ('Lỗi AI HTTP ' + (status || 'mạng')); },
    openLink(url) { host ? host.openExternal(url) : window.open(url, '_blank'); },
    // 07/12/2026 (đợt 16): mở bảng trượt Quản lý API key của app ngay trên trang (không rời trang). Trả true nếu app đã mở;
    // false = chạy ngoài app → trang tự chuyển sang /webapp/api-key.html như cũ. Nạp key xong, đóng bảng → app tải lại trang.
    openKeys(from) { try { if (host && host.openKeys) return host.openKeys({ from: String(from || '') }) !== false; } catch (_) {} return false; },
    isVersionAtLeast: () => true,
    onBack(fn) { if (typeof fn === 'function') backHandlers.push(fn); return () => { const i = backHandlers.indexOf(fn); if (i >= 0) backHandlers.splice(i, 1); }; },
  };

  // Bộ chọn model Gemini của app (model_registry qua vỏ app). pick(loại, hồ sơ) → mảng ID mới nhất trước, hoặc null khi
  // trang chạy ngoài app/chưa sẵn sàng → trang tự dùng danh sách cũ. report(model, ok, status, loại) báo lỗi model.
  window.AppWebView.models = {
    pick(category, profile) { try { return host && host.models ? host.models.pick(category, profile) : null; } catch (_) { return null; } },
    first(category, profile, fallback) { const l = this.pick(category, profile); return (l && l[0]) || fallback || null; },
    info(model) { try { return host && host.models ? host.models.info(model) : null; } catch (_) { return null; } },
    report(model, ok, status, category, message) { try { host && host.models && host.models.report(model, ok, status, category, message); } catch (_) {} },
    ready() { try { return !!(host && host.models && host.models.ready()); } catch (_) { return false; } },
  };
  // Số API key trên máy (chỉ đếm, không lộ key). Trong app hỏi vỏ app; chạy ngoài app thì đọc localStorage như các trang.
  window.AppWebView.keys = {
    count() {
      try { if (host && host.keyCount) return Number(host.keyCount()) || 0; } catch (_) {}
      const set = new Set();
      try { const a = JSON.parse(localStorage.getItem('english_coach_gemini_keys') || '[]'); if (Array.isArray(a)) a.forEach((k) => { k = String(k || '').trim(); if (k) set.add(k); }); } catch (_) {}
      try { const one = (localStorage.getItem('english_coach_gemini_key') || '').trim(); if (one) set.add(one); } catch (_) {}
      return set.size;
    },
    has() { return this.count() > 0; },
  };
  // Đếm lượt gọi Gemini trực tiếp từ WebApp (chỉ số đếm theo ngày/tính năng/model; không có nội dung, không có key) — GĐ6
  window.AppWebView.usage = {
    count(feature, model, ok) { try { host && host.usage && host.usage.count(feature, model, ok); } catch (_) {} },
  };

  // ------------------------------------------------------------ giáo viên & giọng đọc (07/12/2026 – đợt 18)
  // Người học chọn Cô Lily (14 giọng nữ) hoặc Thầy Leo (16 giọng nam) ở Gặp giáo viên. Lựa chọn lưu localStorage
  // 'english_coach_teacher' = {t:'lily'|'leo', v:{lily:'Aoede', leo:'Charon'}} (dùng chung với vỏ app src/app.js).
  // Giọng là giọng dựng sẵn của Gemini Live / TTS; mô tả tiếng Việt theo mô tả phong cách của Google.
  const TEACHER_KEY = 'english_coach_teacher';
  const TEACHERS = {
    lily: { id: 'lily', name: 'Lily', title: 'Cô Lily', lower: 'cô Lily', self: 'cô', gender: 'female', defVoice: 'Aoede',
      img: { still: 'lily_avatar.webp', idle: 'lily_idle.webp', talk: 'lily_talk.webp' } },
    leo: { id: 'leo', name: 'Leo', title: 'Thầy Leo', lower: 'thầy Leo', self: 'thầy', gender: 'male', defVoice: 'Charon',
      img: { still: 'leo_avatar.webp', idle: 'leo_idle.webp', talk: 'leo_talk.webp' } },
  };
  const TEACHER_VOICES = {
    lily: [['Aoede', 'Thoải mái, tự nhiên'], ['Achernar', 'Nhẹ nhàng'], ['Autonoe', 'Trong sáng'], ['Callirrhoe', 'Dễ chịu'], ['Despina', 'Mượt mà'],
      ['Erinome', 'Rõ ràng'], ['Gacrux', 'Chín chắn'], ['Kore', 'Chắc, dứt khoát'], ['Laomedeia', 'Vui tươi'], ['Leda', 'Trẻ trung'],
      ['Pulcherrima', 'Mạnh dạn'], ['Sulafat', 'Ấm áp'], ['Vindemiatrix', 'Dịu dàng'], ['Zephyr', 'Tươi sáng']],
    leo: [['Charon', 'Chững chạc, giảng giải'], ['Achird', 'Thân thiện'], ['Algenib', 'Trầm, hơi khàn'], ['Algieba', 'Mượt mà'], ['Alnilam', 'Chắc chắn'],
      ['Enceladus', 'Nhẹ, có hơi thở'], ['Fenrir', 'Hào hứng'], ['Iapetus', 'Rõ ràng'], ['Orus', 'Vững vàng'], ['Puck', 'Vui vẻ, năng động'],
      ['Rasalgethi', 'Truyền cảm'], ['Sadachbia', 'Sôi nổi'], ['Sadaltager', 'Hiểu biết'], ['Schedar', 'Đều đặn'], ['Umbriel', 'Dễ chịu'],
      ['Zubenelgenubi', 'Thoải mái']],
  };
  function teacherState() {
    let s = null; try { s = JSON.parse(localStorage.getItem(TEACHER_KEY) || 'null'); } catch (_) { s = null; }
    s = s && typeof s === 'object' ? s : {};
    const id = TEACHERS[s.t] ? s.t : 'lily';
    const v = (s.v && typeof s.v === 'object') ? s.v : {};
    return { id, v };
  }
  const voiceOk = (id, name) => TEACHER_VOICES[id].some((x) => x[0] === name);
  const teacherApi = {
    TEACHERS, VOICES: TEACHER_VOICES,
    get() {
      const st = teacherState(), P = TEACHERS[st.id];
      const voice = voiceOk(st.id, st.v[st.id]) ? st.v[st.id] : P.defVoice;
      const vi = (TEACHER_VOICES[st.id].find((x) => x[0] === voice) || [voice, ''])[1];
      return Object.assign({}, P, { voice, voiceVi: vi });
    },
    voiceOf(id) { const st = teacherState(); return voiceOk(id, st.v[id]) ? st.v[id] : TEACHERS[id].defVoice; },
    save(id, voice) {
      if (!TEACHERS[id]) return;
      const st = teacherState(); st.v[id] = voiceOk(id, voice) ? voice : (voiceOk(id, st.v[id]) ? st.v[id] : TEACHERS[id].defVoice);
      try { localStorage.setItem(TEACHER_KEY, JSON.stringify({ t: id, v: st.v })); } catch (_) {}
      try { if (host && host.teacherChanged) host.teacherChanged(); } catch (_) {}
      try { window.dispatchEvent(new CustomEvent('app-teacher', { detail: teacherApi.get() })); } catch (_) {}
    },
  };
  window.AppWebView.teacher = teacherApi;
  // 07/12/2026 (đợt 22): gói PRO của vỏ app (src/premium.js) cho trang WebApp – Luyện thi IELTS & SAT chỉ dành cho PRO, không dùng thử.
  // locked('exam') = true khi trang phải khóa; ngoài app (không có vỏ / AppPro) luôn false để trang chạy bình thường.
  window.AppWebView.pro = {
    available() { try { return !!(host && window.parent.AppPro); } catch (_) { return false; } },
    isPro() { try { return !!(window.parent.AppPro && window.parent.AppPro.isPro()); } catch (_) { return false; } },
    locked(feature) { try { const P = window.parent.AppPro; return !!(host && P && P.isLocked && P.isLocked(String(feature || ''))); } catch (_) { return false; } },
    status() { try { const P = window.parent.AppPro; return host && P && P.status ? P.status() : null; } catch (_) { return null; } },
    openPaywall(ctx) { try { const P = window.parent.AppPro; if (P) { P.openPaywall(Object.assign({ source: 'page' }, ctx || {})); return true; } } catch (_) {} return false; },
    onChange(fn) { try { const P = window.parent.AppPro; if (P && P.onChange && typeof fn === 'function') return P.onChange(fn); } catch (_) {} return () => {}; },
  };
  // Đang chọn Thầy Leo: đổi chữ "Cô Lily / cô Lily / Lily" thành "Thầy Leo / thầy Leo / Leo" trong trang (chữ tĩnh của trang,
  // lời AI soạn sẵn, gợi ý ô nhập). Chỉ đổi nút chữ hiển thị và placeholder/title/aria-label, không đụng ảnh hay dữ liệu.
  const SWAP_ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  function swapName(s) {
    return teacherState().id === 'leo' && /Lily/.test(s) ? s.replace(/(C|c)ô Lily/g, (m, c) => (c === 'C' ? 'Thầy' : 'thầy') + ' Leo').replace(/Lily/g, 'Leo') : s;
  }
  // Vùng có [data-no-swap] (vd. bảng chọn giáo viên – phải hiện đúng cả "Cô Lily" lẫn "Thầy Leo") không bị đổi chữ.
  const noSwap = (n) => { const el = n && (n.nodeType === 1 ? n : n.parentElement); return !!(el && el.closest && el.closest('[data-no-swap]')); };
  function swapTree(root) {
    if (teacherState().id !== 'leo' || !root || noSwap(root)) return;
    if (root.nodeType === 3) { if (/Lily/.test(root.nodeValue)) root.nodeValue = swapName(root.nodeValue); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && (/^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentElement.tagName) || noSwap(n)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    let n; while ((n = w.nextNode())) if (/Lily/.test(n.nodeValue)) n.nodeValue = swapName(n.nodeValue);
    const els = root.nodeType === 1 ? [root, ...root.querySelectorAll('[placeholder],[title],[aria-label],[alt]')] : root.querySelectorAll('[placeholder],[title],[aria-label],[alt]');
    for (const el of els) if (!noSwap(el)) for (const a of SWAP_ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v && /Lily/.test(v)) el.setAttribute(a, swapName(v)); }
  }
  window.AppWebView.teacher.swapTree = swapTree;
  if (typeof document !== 'undefined') {
    const startSwap = () => {
      if (teacherState().id !== 'leo') return;
      swapTree(document.body); if (document.title) document.title = swapName(document.title);
      new MutationObserver((list) => {
        for (const m of list) {
          if (noSwap(m.target)) continue;
          if (m.type === 'characterData') { if (/Lily/.test(m.target.nodeValue)) m.target.nodeValue = swapName(m.target.nodeValue); }
          else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName); if (v && /Lily/.test(v)) m.target.setAttribute(m.attributeName, swapName(v)); }
          else for (const node of m.addedNodes) swapTree(node);
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: SWAP_ATTRS });
    };
    if (document.body) startSwap(); else document.addEventListener('DOMContentLoaded', startSwap);
  }

  // ------------------------------------------------------------ local /api
  const isApi =(u) => { try { const x = new URL(u, location.href); return x.origin === location.origin && x.pathname.startsWith('/api/'); } catch (_) { return false; } };
  const realFetch = window.fetch.bind(window);
  async function localFetch(url, init) {
    init = init || {};
    const headers = {};
    const h = init.headers instanceof Headers ? init.headers : new Headers(init.headers || {});
    h.forEach((v, k) => { headers[k] = v; });
    // đợt 18: giáo viên + giọng đang chọn → máy chủ trong app (live_webapp._with_teacher) dùng cho Live và bài học chữ
    if (!headers['x-app-teacher']) { try { const P = teacherApi.get(); headers['x-app-teacher'] = P.id + ':' + P.voice; } catch (_) {} }
    let bodyText = null; let bodyBytes = null;
    const b = init.body;
    if (typeof b === 'string') bodyText = b;
    else if (b instanceof URLSearchParams) { bodyText = b.toString(); headers['content-type'] = headers['content-type'] || 'application/x-www-form-urlencoded'; }
    else if (b instanceof Blob) bodyBytes = new Uint8Array(await b.arrayBuffer());
    else if (b instanceof ArrayBuffer) bodyBytes = new Uint8Array(b);
    else if (ArrayBuffer.isView(b)) bodyBytes = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    // Chưa trang nào gửi file qua FormData tới /api/ (kiểm tra 05/12/2026) → giữ hành vi cũ cho trường chuỗi, gặp Blob thì cảnh báo.
    else if (b instanceof FormData) { const o = {}; b.forEach((v, k) => { if (typeof v !== 'string') console.warn('[AppWebView] FormData có file "' + k + '" — bản app chưa gửi file qua /api/, trường này bị bỏ trống'); o[k] = typeof v === 'string' ? v : ''; }); bodyText = JSON.stringify(o); headers['content-type'] = 'application/json'; }
    if (init.signal && init.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const abs = new URL(url, location.href);
    const p = host.apiFetch({ method: (init.method || 'GET').toUpperCase(), url: abs.pathname + abs.search, headers, bodyText, bodyBytes });
    const res = init.signal ? await Promise.race([p, new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new DOMException('Aborted', 'AbortError')), { once: true }))]) : await p;
    return new Response(res.status === 204 ? null : res.body, { status: res.status, headers: res.headers });
  }
  if (host) {
    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || String(input);
      if (isApi(url)) {
        if (input instanceof Request && !init) {
          return input.clone().arrayBuffer().then((ab) => localFetch(url, { method: input.method, headers: input.headers, body: ab.byteLength ? new Uint8Array(ab) : null }));
        }
        return localFetch(url, init);
      }
      return realFetch(input, init);
    };
    // <img src="/api/..."> / new Audio('/api/...'): fetch locally and swap in a blob URL.
    const swap = (el, url) => { localFetch(url).then((r) => r.blob()).then((blob) => { origSrc.set.call(el, URL.createObjectURL(blob)); }).catch(() => {}); };
    const patchSrc = (proto) => {
      const d = Object.getOwnPropertyDescriptor(proto, 'src');
      if (!d || !d.set) return null;
      Object.defineProperty(proto, 'src', { configurable: true, enumerable: d.enumerable, get() { return d.get.call(this); }, set(v) { if (typeof v === 'string' && isApi(v)) swap(this, v); else d.set.call(this, v); } });
      return d;
    };
    const origSrc = patchSrc(HTMLMediaElement.prototype) || Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
    const imgSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, get() { return imgSrc.get.call(this); }, set(v) { if (typeof v === 'string' && isApi(v)) localFetch(v).then((r) => r.blob()).then((bl) => imgSrc.set.call(this, URL.createObjectURL(bl))).catch(() => {}); else imgSrc.set.call(this, v); } });
    new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        const els = [n, ...n.querySelectorAll('img[src],audio[src],source[src],video[src]')];
        for (const el of els) { const s = el.getAttribute && el.getAttribute('src'); if (s && isApi(s)) { el.removeAttribute('src'); el.src = s; } }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  // ------------------------------------------- native speech on Android
  const TTS = host && host.isNative ? host.plugin('TextToSpeech') : null;
  const STT = host && host.isNative ? host.plugin('SpeechRecognition') : null;
  if (TTS) {
    // Android WebView has no usable speechSynthesis: route Web Speech calls to native TTS.
    const voices = [
      { name: 'Android English (US)', lang: 'en-US', localService: true, default: true, voiceURI: 'android-en-US' },
      { name: 'Android English (UK)', lang: 'en-GB', localService: true, default: false, voiceURI: 'android-en-GB' },
      { name: 'Android Tiếng Việt', lang: 'vi-VN', localService: true, default: false, voiceURI: 'android-vi-VN' },
    ];
    const queue = []; let speaking = false; let current = null;
    const fire = (u, type, extra) => { const ev = Object.assign(new Event(type), { utterance: u, charIndex: 0, elapsedTime: 0 }, extra || {}); try { u['on' + type] && u['on' + type](ev); } catch (_) {} try { u.dispatchEvent && u.dispatchEvent(ev); } catch (_) {} };
    const next = async () => {
      if (speaking || !queue.length) return;
      const u = queue.shift(); current = u; speaking = true;
      fire(u, 'start');
      try {
        await TTS.speak({ text: u.text || '', lang: (u.voice && u.voice.lang) || u.lang || 'en-US', rate: Math.max(0.1, Math.min(2, u.rate || 1)), pitch: u.pitch || 1, volume: u.volume == null ? 1 : u.volume, category: 'playback', queueStrategy: 0 });
        fire(u, 'end', { charIndex: (u.text || '').length });
      } catch (e) { fire(u, 'error', { error: String(e && e.message || e) }); }
      speaking = false; current = null; next();
    };
    class Utter extends EventTarget {
      constructor(text) { super(); this.text = text || ''; this.lang = ''; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null; }
    }
    const synth = {
      get speaking() { return speaking; }, get pending() { return queue.length > 0; }, paused: false,
      getVoices: () => voices.slice(), speak(u) { queue.push(u); next(); },
      cancel() { queue.length = 0; if (speaking) { TTS.stop().catch(() => {}); if (current) fire(current, 'end'); speaking = false; current = null; } },
      pause: noop, resume: noop, onvoiceschanged: null, addEventListener: noop, removeEventListener: noop,
    };
    try { Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth }); } catch (_) { window.speechSynthesis = synth; }
    window.SpeechSynthesisUtterance = Utter;
    setTimeout(() => { try { synth.onvoiceschanged && synth.onvoiceschanged(new Event('voiceschanged')); } catch (_) {} }, 50);
  }
  if (STT) {
    class Rec extends EventTarget {
      constructor() { super(); this.lang = 'en-US'; this.interimResults = false; this.maxAlternatives = 1; this.continuous = false; this._on = false; }
      _fire(type, extra) { const ev = Object.assign(new Event(type), extra || {}); try { this['on' + type] && this['on' + type](ev); } catch (_) {} this.dispatchEvent(ev); }
      async start() {
        if (this._on) return; this._on = true;
        try {
          const p = await STT.checkPermissions(); if (p.speechRecognition !== 'granted') { const q = await STT.requestPermissions(); if (q.speechRecognition !== 'granted') throw new Error('not-allowed'); }
          this._fire('start'); this._fire('audiostart');
          const res = await STT.start({ language: this.lang || 'en-US', maxResults: Math.max(1, this.maxAlternatives || 1), partialResults: false, popup: false });
          const alts = ((res && res.matches) || []).map((t, i) => ({ transcript: t, confidence: i === 0 ? 0.9 : 0.5 }));
          if (alts.length) {
            const result = Object.assign(alts.slice(), { isFinal: true, length: alts.length, item: (i) => alts[i] });
            const results = Object.assign([result], { length: 1, item: () => result });
            this._fire('result', { results, resultIndex: 0 });
          } else this._fire('nomatch');
        } catch (e) { this._fire('error', { error: /not-allowed|denied/i.test(String(e && e.message || e)) ? 'not-allowed' : 'no-speech', message: String(e && e.message || e) }); }
        this._on = false; this._fire('audioend'); this._fire('end');
      }
      stop() { STT.stop().catch(() => {}); }
      abort() { STT.stop().catch(() => {}); }
    }
    window.SpeechRecognition = Rec; window.webkitSpeechRecognition = Rec;
  }

  // External links open in the system browser; WebApp-to-WebApp links stay in the frame.
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (/^https?:/i.test(href) && !href.startsWith(location.origin)) { e.preventDefault(); host ? host.openExternal(href) : window.open(href, '_blank'); }
  }, true);

  // ---------------------------------------------------- chưa có API key
  // (06/12/2026) Trang dùng AI mà máy chưa có key: hiện thông báo ngay đầu trang + 3 bước lấy key và nạp vào app.
  // Nút "Nhập API key" mở trang api-key ngay trong khung này (?back=<trang hiện tại>) để nạp xong quay lại đúng chỗ.
  // Có key rồi (trang api-key/Cài đặt ghi localStorage) → banner đổi thành "Đã có key · Tải lại trang".
  (function keyBanner() {
    const AISTUDIO = 'https://aistudio.google.com/apikey';
    const path = String(location.pathname || '');
    let cfg = null;
    if (/\/vip\.html$/.test(path)) {
      const q = new URLSearchParams(location.search);
      cfg = (q.get('teacher') === '1' || q.get('mode') === 'teacher')
        ? { name: 'Gặp giáo viên', desc: 'Trò chuyện với cô Lily theo chủ đề, Học ngữ pháp với cô Lily và Buổi học 1–1 đều cần key để giáo viên nghe, trả lời và chấm bài của bạn.' }
        : { name: 'Luyện thi IELTS & SAT', desc: 'Tạo đề, chấm bài và chữa bài IELTS/SAT đều do AI làm nên cần key.' };
    } else if (/\/exam\.html$/.test(path)) cfg = { name: 'Luyện thi IELTS & SAT', desc: 'Tạo đề, chấm bài và chữa bài IELTS/SAT đều do AI làm nên cần key (nên nạp đủ 3 key).' };
    else if (/\/grammar\.html$/.test(path)) cfg = { name: 'Ngữ pháp', desc: 'Bài học, luyện tập và ôn tập vẫn dùng bình thường. Phần luyện sâu với AI và AI sửa câu cần key.', compact: true, closable: true };
    else if (/\/voice\.html$/.test(path)) cfg = { name: 'Hội thoại Live', desc: 'Hội thoại Live cần key để giáo viên AI nghe, trả lời bằng giọng nói và tổng kết buổi học.' };
    else if (/\/translator\.html$/.test(path)) cfg = { name: 'Phiên dịch Live', desc: 'Phiên dịch Live cần key để nghe và dịch giọng nói hai chiều.', compact: true };
    else if (/\/hoc_homnay\.html$/.test(path)) cfg = { name: 'Bài học AI', desc: 'Tạo bài mới bằng AI cần key. Bài trong Kho bài và Bài của tôi vẫn mở được.', compact: true };
    else if (/\/taobai\.html$/.test(path)) cfg = { name: 'Xưởng tạo bài', desc: 'Xưởng tạo bài dùng AI để viết bài và đọc audio nên cần key.' };
    else if (/\/vocab6000\/(index\.html)?$/.test(path)) cfg = { name: 'Học 6000 từ', desc: 'Học từ, ôn tập và Mindmap vẫn dùng bình thường. Các phần dùng AI (hội thoại luyện từ, đặt câu được chấm, chấm phát âm, giải thích thêm) cần key.', compact: true, closable: true };
    if (!cfg || typeof document === 'undefined') return;
    const keys = window.AppWebView.keys;
    const DISMISS = 'app_keyban_hide';
    try { if (cfg.closable && sessionStorage.getItem(DISMISS) === '1') return; } catch (_) {}

    const css = document.createElement('style');
    css.textContent = [
      '.app-keyban{all:initial;display:block;box-sizing:border-box;width:auto;max-height:70vh;overflow:auto;flex:none;margin:10px 12px 12px;padding:14px;border-radius:18px;font:14.5px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#3b2a05;background:#fff6e0;border:1px solid #f3c66a;box-shadow:0 6px 18px rgba(0,0,0,.08);position:relative;z-index:5}',
      'main>.app-keyban{margin:0 0 14px}',
      '.app-keyban :is(div,span,b,details,summary,ol,li){all:revert;box-sizing:border-box}',
      '.app-keyban .kb-h{display:flex;gap:12px;align-items:flex-start}',
      '.app-keyban .kb-i{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-size:20px;background:rgba(245,158,11,.22)}',
      '.app-keyban .kb-t{flex:1;min-width:0}',
      '.app-keyban .kb-t b{display:block;font-size:15.5px;line-height:1.3;font-weight:800}',
      '.app-keyban .kb-t span{display:block;margin-top:3px;font-size:13.5px;line-height:1.45;color:#6b5317}',
      '.app-keyban .kb-x{all:unset;flex:none;cursor:pointer;width:32px;height:32px;display:grid;place-items:center;border-radius:10px;font-size:18px;color:inherit;opacity:.7}',
      '.app-keyban details{margin-top:10px}',
      '.app-keyban summary{cursor:pointer;font-weight:800;font-size:13.5px;color:#a15c00;list-style:revert;padding:2px 0}',
      '.app-keyban ol{margin:6px 0 0;padding:0 0 0 22px}',
      '.app-keyban li{margin:3px 0;font-size:14px;line-height:1.5}',
      '.app-keyban li b{font-weight:800}',
      '.app-keyban .kb-a{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}',
      '.app-keyban .kb-a button{all:unset;box-sizing:border-box;flex:1 1 150px;min-height:42px;padding:9px 12px;border-radius:12px;text-align:center;font:700 14.5px/1.3 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;white-space:normal}',
      '.app-keyban .kb-a .p{background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff}',
      '.app-keyban .kb-a .s{background:#fff;color:#3730a3;border:1px solid #d9dcf5}',
      '.app-keyban .kb-g{all:unset;display:block;margin-top:8px;padding:6px 0;cursor:pointer;font-weight:700;font-size:13.5px;color:#4338ca}',
      '.app-keyban.ok{background:#e8f7ee;border-color:#8fd3a8;color:#0f3d22}.app-keyban.ok .kb-t span{color:#2d5c40}.app-keyban.ok .kb-i{background:rgba(22,163,74,.18)}',
      '.app-keyban.dk{color:#fde9b8;background:linear-gradient(160deg,rgba(245,158,11,.20),rgba(23,27,47,.96) 75%);border-color:rgba(251,191,36,.45);box-shadow:0 8px 22px rgba(0,0,0,.35)}',
      '.app-keyban.dk .kb-t span{color:#e9d6a6}.app-keyban.dk summary{color:#fbbf24}.app-keyban.dk .kb-a .s{background:rgba(255,255,255,.08);color:#fff;border-color:rgba(255,255,255,.18)}.app-keyban.dk .kb-g{color:#a5b4fc}',
      '.app-keyban.dk.ok{background:linear-gradient(160deg,rgba(34,197,94,.22),rgba(23,27,47,.96) 75%);border-color:rgba(74,222,128,.45);color:#dcfce7}.app-keyban.dk.ok .kb-t span{color:#bbf7d0}',
      'html[data-theme=dark] .app-keyban.auto{color:#fde9b8;background:#2b2210;border-color:rgba(251,191,36,.45)}html[data-theme=dark] .app-keyban.auto .kb-t span{color:#e9d6a6}html[data-theme=dark] .app-keyban.auto summary{color:#fbbf24}html[data-theme=dark] .app-keyban.auto .kb-a .s{background:rgba(255,255,255,.08);color:#fff;border-color:rgba(255,255,255,.18)}html[data-theme=dark] .app-keyban.auto .kb-g{color:#a5b4fc}html[data-theme=dark] .app-keyban.auto.ok{background:#12301e;border-color:rgba(74,222,128,.45);color:#dcfce7}html[data-theme=dark] .app-keyban.auto.ok .kb-t span{color:#bbf7d0}',
    ].join('\n');
    const esc = (t) => String(t).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
    let box = null; let mode = '';
    const here = () => location.pathname + location.search + location.hash;
    function html() {
      return '<div class="kb-h"><span class="kb-i" aria-hidden="true">🔑</span><div class="kb-t"><b>Chưa có API key</b><span>' + esc(cfg.desc) + '</span></div>'
        + (cfg.closable ? '<button type="button" class="kb-x" data-k="x" aria-label="Ẩn thông báo">✕</button>' : '') + '</div>'
        + '<details' + (cfg.compact ? '' : ' open') + '><summary>Cách lấy key và nạp vào app (khoảng 3 phút)</summary><ol>'
        + '<li>Bấm <b>Mở Google AI Studio</b>, đăng nhập bằng Gmail cá nhân (lần đầu tích đồng ý điều khoản rồi bấm <b>Continue</b>).</li>'
        + '<li>Bấm <b>Create API key</b>, rồi bấm nút sao chép ⧉ cạnh key (chuỗi bắt đầu bằng <b>AIza…</b> hoặc <b>AQ.</b>).</li>'
        + '<li>Quay lại app, bấm <b>Nhập API key</b> và dán key vào. App tự kiểm tra, lưu rồi đưa bạn về lại ' + esc(cfg.name) + '.</li>'
        + '</ol><p style="margin:6px 0 0;font-size:13px">💡 Nạp đủ <b>3 key</b>, mỗi key từ một Gmail khác: 🔴 1 key hay phải chờ · 🟡 2 key khá mượt · 🟢 3 key mượt nhất.</p></details>'
        + '<div class="kb-a"><button type="button" class="p" data-k="enter">🔑 Nhập API key</button><button type="button" class="s" data-k="studio">🌐 Mở Google AI Studio</button></div>'
        + '<button type="button" class="kb-g" data-k="guide">📖 Xem hướng dẫn chi tiết có hình</button>';
    }
    function okHtml() {
      return '<div class="kb-h"><span class="kb-i" aria-hidden="true">✅</span><div class="kb-t"><b>Đã có API key</b><span>Tải lại trang để ' + esc(cfg.name) + ' dùng key mới.</span></div></div>'
        + '<div class="kb-a"><button type="button" class="p" data-k="reload">↻ Tải lại trang</button></div>';
    }
    function onClick(e) {
      const b = e.target && e.target.closest && e.target.closest('[data-k]'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      const k = b.dataset.k;
      if (k === 'enter') { if (!window.AppWebView.openKeys(cfg.name)) location.href = '/webapp/api-key.html?back=' + encodeURIComponent(here()) + '&from=' + encodeURIComponent(cfg.name); }
      else if (k === 'studio') { if (host) host.openExternal(AISTUDIO); else window.open(AISTUDIO, '_blank'); }
      else if (k === 'guide') { try { window.parent.AppGuide('key'); } catch (_) { location.href = '/webapp/api-key.html?back=' + encodeURIComponent(here()) + '&from=' + encodeURIComponent(cfg.name); } }
      else if (k === 'reload') location.reload();
      else if (k === 'x') { try { sessionStorage.setItem(DISMISS, '1'); } catch (_) {} if (box) box.remove(); box = null; mode = 'off'; }
    }
    function mount() {
      if (!box || mode === 'off' || !document.body) return;
      if (box.isConnected) return;
      const target = document.querySelector('body > main') || document.body;
      target.insertBefore(box, target.firstChild);
    }
    function render() {
      if (mode === 'off') return;
      const has = keys.has();
      if (has && !box) return; // có key ngay từ đầu: không hiện gì
      const want = has ? 'ok' : 'need';
      if (!box) {
        if (!css.isConnected) (document.head || document.documentElement).appendChild(css);
        box = document.createElement('section');
        box.className = 'app-keyban auto';   // đợt 17: mọi trang theo chế độ màu của app
        box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Chưa có API key');
        box.addEventListener('click', onClick);
      }
      if (want !== mode) { mode = want; box.classList.toggle('ok', has); box.innerHTML = has ? okHtml() : html(); }
      mount();
    }
    const start = () => {
      render();
      // Trang tự vẽ lại toàn bộ body (vd. 6000 từ dùng replaceChildren): gắn lại banner nếu bị gỡ.
      new MutationObserver(() => { if (box && mode !== 'off' && !box.isConnected) mount(); }).observe(document.body, { childList: true });
      window.addEventListener('storage', render);
      window.addEventListener('focus', () => setTimeout(render, 150));
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(); });
    };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  })();

  // Lỗi "chưa bật ảnh minh họa (Cloudflare)" trong Tạo bài / Học hôm nay: thêm 2 nút dẫn tới Hướng dẫn và Cài đặt.
  (function cloudflareHelpButtons() {
    if (!host || !host.cloudflareHelp) return;
    const RX = /Cloudflare/i, NEED = /(chưa|cần thêm|thiếu|token|Account ID)/i;
    const css = document.createElement('style');
    css.textContent = '.app-cfhelp{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 4px;width:100%;box-sizing:border-box;flex:1 0 100%}.app-cfhelp button{flex:1 1 150px;min-width:0;min-height:42px;white-space:normal;line-height:1.3;border-radius:12px;border:0;font:600 14.5px system-ui,sans-serif;cursor:pointer;padding:9px 12px}.app-cfhelp .g{background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff}.app-cfhelp .s{background:#eceffa;color:#1f2547}@media (prefers-color-scheme:dark){.app-cfhelp .s{background:#262b45;color:#dfe2ff}}';
    const scan = () => {
      if (!document.body) return;
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const seen = new Set();
      while (w.nextNode()) {
        const t = w.currentNode.nodeValue;
        if (!t || !RX.test(t) || !NEED.test(t)) continue;
        const el = w.currentNode.parentElement && w.currentNode.parentElement.closest('div,li,p,section,span');
        if (!el || seen.has(el) || el.closest('.app-cfhelp') || el.closest('button,script,style,textarea')) continue;
        seen.add(el);
        const box = el.closest('li,.step,.status,.heroEmpty,.banner,.card,div') || el;
        if (box.querySelector(':scope > .app-cfhelp') || (box.nextElementSibling && box.nextElementSibling.classList.contains('app-cfhelp'))) continue;
        if (!css.isConnected) document.head.appendChild(css);
        const bar = document.createElement('div'); bar.className = 'app-cfhelp';
        bar.innerHTML = '<button type="button" class="g">📖 Cách bật ảnh minh họa</button><button type="button" class="s">⚙️ Nhập Cloudflare token</button>';
        bar.children[0].onclick = (e) => { e.preventDefault(); e.stopPropagation(); host.cloudflareHelp('guide'); };
        bar.children[1].onclick = (e) => { e.preventDefault(); e.stopPropagation(); host.cloudflareHelp('settings'); };
        // Hộp cha dạng flex (vd. dòng bước 5 trong Xưởng tạo bài): cho thanh nút xuống một hàng riêng, không bóp chữ thành cột hẹp.
        try { const cs = getComputedStyle(box); if (/flex/.test(cs.display) && !/column/.test(cs.flexDirection)) box.style.flexWrap = 'wrap'; } catch (_) {}
        box.appendChild(bar);
      }
    };
    let t = null;
    const kick = () => { clearTimeout(t); t = setTimeout(scan, 250); };
    const start = () => { scan(); new MutationObserver(kick).observe(document.body, { childList: true, subtree: true, characterData: true }); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  })();
})();
