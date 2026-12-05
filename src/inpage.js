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
  const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  window.AppWebView = {
    initData, user,
    version: '8.0', platform: 'android', colorScheme: dark ? 'dark' : 'light', isExpanded: true,
    viewportHeight: window.innerHeight, viewportStableHeight: window.innerHeight,
    themeParams: dark ? { bg_color: '#17212b', text_color: '#f5f7fa', hint_color: '#8a9aa9', link_color: '#6ab3f3', button_color: '#5eb5f7', button_text_color: '#ffffff', secondary_bg_color: '#0e1621' }
      : { bg_color: '#ffffff', text_color: '#0f1419', hint_color: '#6b7b8a', link_color: '#1b77c5', button_color: '#2a8bd6', button_text_color: '#ffffff', secondary_bg_color: '#f1f4f7' },
    ready: noop, expand: noop, close() { host && host.closeWebApp(); },
    BackButton: btn(), MainButton: btn(), SecondaryButton: btn(), SettingsButton: btn(),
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
    friendlyError(status, body) { return host && host.friendlyGeminiError ? host.friendlyGeminiError(status, body) : ('Lỗi Gemini HTTP ' + (status || 'mạng')); },
    openLink(url) { host ? host.openExternal(url) : window.open(url, '_blank'); },
    isVersionAtLeast: () => true,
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
  // Đếm lượt gọi Gemini trực tiếp từ WebApp (chỉ số đếm theo ngày/tính năng/model; không có nội dung, không có key) — GĐ6
  window.AppWebView.usage = {
    count(feature, model, ok) { try { host && host.usage && host.usage.count(feature, model, ok); } catch (_) {} },
  };

  // ------------------------------------------------------------ local /api
  const isApi = (u) => { try { const x = new URL(u, location.href); return x.origin === location.origin && x.pathname.startsWith('/api/'); } catch (_) { return false; } };
  const realFetch = window.fetch.bind(window);
  async function localFetch(url, init) {
    init = init || {};
    const headers = {};
    const h = init.headers instanceof Headers ? init.headers : new Headers(init.headers || {});
    h.forEach((v, k) => { headers[k] = v; });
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
