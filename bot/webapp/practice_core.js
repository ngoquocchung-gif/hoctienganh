/* English AI Tutor – lõi dùng chung của 4 trang Luyện nói · Luyện nghe · Luyện viết · Kiểm tra (07/12/2026 – đợt 24)
 *
 * Nạp SAU exam_core.js (dùng lại EX.esc / toast / sheet / confirm / ring / bar / spark / fmtTime / cleanup) và trước <kỹ năng>.js.
 *  - PX.api(method, path, body)  gọi /api/practice/* (cầu nối của app chuyển tới Python); lỗi → Error có .userMessage tiếng Việt
 *  - PX.screen(tên, tiêu đề, phụ đề)  đổi màn: dọn đồng hồ/âm thanh cũ, hiện nút ‹ khi không ở màn đầu
 *  - PX.onBack(fn)  nút Back của điện thoại: fn() trả true nếu đã tự lùi một bước (xem inpage.js → AppBack)
 *  - PX.recorder / PX.player / PX.say  ghi âm có thanh mức âm, trình phát có tua + tốc độ, đọc mẫu (giọng máy cho từ ngắn, Gemini cho câu dài)
 *  - PX.hero / PX.crit / PX.hist / PX.diff / PX.busy  các khối giao diện lặp lại giữa các trang
 *  - PX.libLoad / libOpen / libReview / libResume / libList / libBind  Kho bài: bài AI đã tạo được giữ lại → Tiếp tục · Làm lại · Xem lại (đợt 24b)
 * Nguyên tắc: mọi chuỗi từ AI/người dùng qua EX.esc trước khi chèn HTML; không lưu audio/transcript vào localStorage.
 */
(function () {
  'use strict';
  const EX = window.EX; if (!EX) { console.error('practice_core: thiếu exam_core.js'); return; }
  const PX = window.PX = window.PX || {};
  const esc = EX.esc;
  PX.skill = document.body.dataset.skill || '';
  PX.view = EX.$('exView');
  PX.busyOn = false;

  // ------------------------------------------------------------------ gọi API
  PX.err = (code, msg, status) => { const e = new Error(msg); e.code = code; e.userMessage = msg; e.status = status || 0; return e; };
  PX.api = async function (method, path, body) {
    let r;
    try {
      r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-App-Session': EX.session }, body: body == null ? undefined : JSON.stringify(body) });
    } catch (_) { throw PX.err('network', 'Không kết nối được. Kiểm tra Internet rồi thử lại.', 0); }
    let j = null; try { j = await r.json(); } catch (_) { /* không phải JSON */ }
    if (!r.ok || !j || j.ok === false) throw PX.err((j && j.error) || 'http', (j && j.message) || ('Có lỗi xảy ra (HTTP ' + r.status + '). Hãy thử lại.'), r.status);
    return j;
  };
  PX.msg = (e) => (e && (e.userMessage || e.message)) || 'Có lỗi xảy ra. Hãy thử lại.';

  // ------------------------------------------------------------------ khung trang + nút Back
  PX.screen = function (name, title, sub) {
    EX.closeSheet(); EX.cleanup(); PX.revokeUrls();
    document.body.dataset.screen = name; PX.cur = name;
    const t = EX.$('exTitle'), s = EX.$('exSub'), b = EX.$('exBack');
    if (t && title) t.textContent = title;
    if (s) s.textContent = sub || '';
    if (b) b.hidden = name === 'home';
    try { window.scrollTo(0, 0); } catch (_) {}
  };
  PX.backFn = null;   // mỗi màn gán: hàm lùi một bước (trả true nếu xử lý)
  PX.onBack = function (fn) {
    PX.backFn = fn;
    const b = EX.$('exBack'); if (b) b.onclick = () => { if (!PX.busyOn) fn(); };
    if (window.AppWebView && AppWebView.onBack && !PX._reg) {
      PX._reg = true;
      AppWebView.onBack(() => {
        if (EX.backSheet()) return true;     // bảng trượt / hộp xác nhận đang mở: đóng nó trước
        if (PX.busyOn) return true;          // đang chờ AI: giữ nguyên để không mất kết quả
        if (PX.cur === 'home' || !PX.backFn) return false;   // ở màn đầu: để vỏ app đóng trang → về Học tập
        return PX.backFn() !== false;
      });
    }
  };
  PX.busy = function (title, steps, note) {
    PX.busyOn = true;
    PX.view.innerHTML = '<div class="ex-load"><div class="ex-spin" aria-hidden="true"></div><b>' + esc(title) + '</b><ol>' + (steps || []).map((x, i) => '<li data-i="' + i + '">' + esc(x) + '</li>').join('') + '</ol><small class="muted">' + esc(note || 'Thường mất 10–40 giây. Đừng đóng trang nhé.') + '</small></div>';
    let i = 0; const lis = EX.qsa('li', PX.view);
    const mark = () => lis.forEach((li, j) => { li.className = j < i ? 'done' : j === i ? 'now' : ''; });
    mark();
    const t = setInterval(() => { if (i < lis.length - 1) { i++; mark(); } }, 5500);
    return { stop() { clearInterval(t); PX.busyOn = false; } };
  };
  PX.fail = function (e, retry, backLabel, back) {
    PX.busyOn = false;
    PX.view.innerHTML = '<div class="ex-err"><b>⚠️ Chưa làm được</b><p>' + esc(PX.msg(e)) + '</p><div class="ex-row">' + (retry ? '<button class="ex-btn pri" data-retry>↻ Thử lại</button>' : '') + '<button class="ex-btn ghost" data-home>' + esc(backLabel || 'Về trang đầu') + '</button></div></div>';
    const r = PX.view.querySelector('[data-retry]'); if (r) r.onclick = retry;
    PX.view.querySelector('[data-home]').onclick = back || (() => PX.backFn && PX.backFn());
    if (e && /key|khóa/i.test(PX.msg(e)) && window.AppWebView && AppWebView.openKeys) { /* người dùng tự bấm nút nhập key ở banner trang chủ */ }
  };
  PX.keyBanner = function () {
    let none = false; try { none = !!(window.AppWebView && AppWebView.keys && AppWebView.keys.count && AppWebView.keys.count() === 0); } catch (_) {}
    return none ? '<div class="ex-warn"><b>🔑 Chưa có API key</b><span>Gia sư cần API key Gemini để soạn đề và chấm bài. Nạp key (miễn phí) rồi quay lại.</span><button class="ex-btn pri sm" data-keys>Nhập API key</button></div>' : '';
  };
  PX.bindKeys = function (root) {
    const b = (root || PX.view).querySelector('[data-keys]'); if (!b) return;
    b.onclick = () => { try { if (window.AppWebView && AppWebView.openKeys && AppWebView.openKeys(document.title.split(' · ')[0])) return; } catch (_) {} EX.toast('Mở Cá nhân → Quản lý API key để nhập key.'); };
  };

  // ------------------------------------------------------------------ định dạng
  PX.date = (ts) => { try { return new Date(Number(ts) * 1000).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (_) { return ''; } };
  PX.cls10 = (v) => (v >= 7 ? 'ok' : v >= 5 ? 'mid' : 'bad');
  PX.cls100 = (v) => (v >= 70 ? 'ok' : v >= 50 ? 'mid' : 'bad');
  PX.num = (v, d) => (typeof v === 'number' && isFinite(v) ? v.toFixed(d == null ? 1 : d).replace(/\.0$/, '') : '–');
  PX.sec = (s) => EX.fmtTime(s);
  PX.delta = function (now, prev, unit) {
    if (prev == null || now == null) return '';
    const d = Math.round((now - prev) * 10) / 10;
    const u = unit || '';
    return d > 0 ? '<span class="px-delta up">▲ +' + PX.num(d) + u + ' so với lần trước (' + PX.num(prev) + ')</span>' : d < 0 ? '<span class="px-delta dn">▼ ' + PX.num(d) + u + ' so với lần trước (' + PX.num(prev) + ')</span>' : '<span class="px-delta eq">= bằng lần trước (' + PX.num(prev) + ')</span>';
  };

  // ------------------------------------------------------------------ khối giao diện
  /** Thẻ đầu trang: vòng điểm + thống kê + biểu đồ. o: {value,max,label,sub,title,text,stats:[[giá trị,nhãn]],spark,sparkMin,sparkMax,emptyTitle,emptyText} */
  PX.hero = function (o) {
    if (!o.has) return '<div class="px-hero empty"><b>' + esc(o.emptyTitle) + '</b><small>' + esc(o.emptyText) + '</small></div>';
    return '<div class="px-hero">' + EX.ring(o.value, o.max, o.label, o.sub, 112) + '<div class="px-hero-r"><b>' + esc(o.title) + '</b>' +
      '<div class="px-stats">' + (o.stats || []).map((s) => '<span><b>' + esc(s[0]) + '</b>' + esc(s[1]) + '</span>').join('') + '</div>' +
      (o.spark && o.spark.length >= 2 ? EX.spark(o.spark, o.sparkMin || 0, o.sparkMax || o.max, 200, 34) : '') + '</div></div>';
  };
  /** Thanh tiêu chí: defs [[khóa, nhãn]], vals {khóa: 0-10} */
  PX.crit = function (vals, defs) {
    const rows = defs.filter((d) => vals && typeof vals[d[0]] === 'number').map((d) => { const v = vals[d[0]]; return '<div class="cr"><span>' + esc(d[1]) + '</span>' + EX.bar(v / 10, PX.cls10(v)) + '<b>' + PX.num(v) + '</b></div>'; });
    return rows.length ? '<div class="px-crit">' + rows.join('') + '</div>' : '';
  };
  /** Danh sách lịch sử. items: [{icon,title,sub,score,cls,text}] */
  PX.hist = function (items, emptyText) {
    if (!items.length) return '<div class="px-empty">' + esc(emptyText) + '</div>';
    return '<div class="px-hist">' + items.map((i) => '<div class="px-hi"><span class="hi">' + i.icon + '</span><span class="ht"><b>' + esc(i.title) + '</b><small>' + esc(i.sub) + '</small></span><span class="hs ' + (i.cls || '') + '">' + esc(i.text) + '</span></div>').join('') + '</div>';
  };
  PX.steps = (labels, at) => '<ol class="px-steps" aria-label="Các bước">' + labels.map((l, i) => '<li class="' + (i < at ? 'done' : i === at ? 'now' : '') + '"><i>' + (i < at ? '✓' : i + 1) + '</i><span>' + esc(l) + '</span></li>').join('') + '</ol>';
  PX.spk = (text, cls) => '<button class="px-spk ' + (cls || '') + '" data-say="' + esc(text) + '" aria-label="Nghe đọc mẫu">🔊</button>';
  PX.bindSay = function (root) { EX.qsa('[data-say]', root || PX.view).forEach((b) => { b.onclick = () => PX.say(b.dataset.say, b); }); };

  /** So sánh từng từ: bản gốc → bản sửa. Trả HTML với <del> (từ bị sửa) và <ins> (từ mới). */
  PX.diff = function (a, b) {
    const A = String(a || '').trim().split(/\s+/).filter(Boolean), B = String(b || '').trim().split(/\s+/).filter(Boolean);
    if (!A.length || !B.length || A.length > 450 || B.length > 450) return esc(b || a || '');
    const n = A.length, m = B.length, L = [];
    for (let i = 0; i <= n; i++) L.push(new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0; const out = [];
    while (i < n && j < m) {
      if (A[i] === B[j]) { out.push(esc(A[i])); i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) { out.push('<del>' + esc(A[i]) + '</del>'); i++; }
      else { out.push('<ins>' + esc(B[j]) + '</ins>'); j++; }
    }
    while (i < n) out.push('<del>' + esc(A[i++]) + '</del>');
    while (j < m) out.push('<ins>' + esc(B[j++]) + '</ins>');
    return out.join(' ').replace(/<\/del> <del>/g, ' ').replace(/<\/ins> <ins>/g, ' ');
  };
  /** Tô đậm các cụm sai trong lời đã nói (transcript). */
  PX.markErrors = function (text, said) {
    let h = esc(text);
    (said || []).filter((s) => s && s.length > 1).sort((x, y) => y.length - x.length).forEach((s) => {
      const e = esc(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      try { h = h.replace(new RegExp('(^|[^\\w])(' + e + ')(?![\\w])', 'i'), (_, p, w) => p + '<mark>' + w + '</mark>'); } catch (_) {}
    });
    return h;
  };
  PX.usedWords = function (text, words) {
    const t = ' ' + EX.norm(text) + ' ';
    return (words || []).filter((w) => { const k = EX.norm(w).replace(/^to /, ''); return k && (t.includes(' ' + k + ' ') || t.includes(' ' + k.replace(/e$/, '')) || (k.length > 4 && t.includes(' ' + k.slice(0, -1)))); });
  };

  // ------------------------------------------------------------------ âm thanh
  const urls = new Set();
  PX.revokeUrls = function () { urls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (_) {} }); urls.clear(); };
  /** keep=true: URL sống qua các lần đổi màn (cache đọc mẫu, âm thanh bài nghe); tự thu hồi bằng PX.freeUrl hoặc khi đóng trang. */
  const kept = new Set();
  PX.b64ToUrl = function (b64, mime, keep) {
    const bin = atob(b64); const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const u = URL.createObjectURL(new Blob([u8], { type: mime || 'audio/wav' })); (keep ? kept : urls).add(u); return u;
  };
  PX.freeUrl = function (u) { if (!u) return; try { URL.revokeObjectURL(u); } catch (_) {} kept.delete(u); urls.delete(u); };
  const sayCache = new Map(); let sayAudio = null;
  /** Đọc mẫu: từ/cụm ngắn → giọng máy (miễn phí, tức thì); câu dài → Gemini TTS (có cache), lỗi → giọng máy. */
  PX.say = async function (text, btn) {
    text = String(text || '').trim(); if (!text) return;
    try { if (sayAudio) { sayAudio.pause(); sayAudio = null; } EX.stopSpeak(); } catch (_) {}
    const setBusy = (on) => { if (btn) btn.classList.toggle('busy', on); };
    if (text.split(/\s+/).length <= 3 && EX.canSpeak()) { setBusy(true); await EX.speak(text, 'en-US'); setBusy(false); return; }
    setBusy(true);
    try {
      let u = sayCache.get(text);
      if (!u) { const j = await PX.api('POST', '/api/practice/tts', { text }); u = PX.b64ToUrl(j.audio_data, j.mime, true); sayCache.set(text, u); }
      sayAudio = new Audio(u); sayAudio.onended = () => setBusy(false); sayAudio.onerror = () => setBusy(false);
      await sayAudio.play();
    } catch (_) {
      setBusy(false);
      if (EX.canSpeak()) { setBusy(true); await EX.speak(text, 'en-US'); setBusy(false); } else EX.toast('Chưa đọc được câu này. Thử lại sau nhé.', 'err');
    }
  };

  /** Ghi âm có thanh mức âm. o: {max (giây), onTick(giây), onLevel(0-1)} → {stop():Promise<{blob,mime,seconds}>, cancel()} */
  PX.recorder = async function (o) {
    o = o || {};
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) throw PX.err('no_mic', 'Thiết bị này chưa hỗ trợ ghi âm trong trang.', 0);
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { throw PX.err('mic_denied', /NotAllowed|Permission|Denied/i.test(String(e && (e.name || e.message))) ? 'Chưa cho phép dùng micro. Vào Cài đặt điện thoại → Ứng dụng → English AI Tutor → Quyền → bật Micro.' : 'Không mở được micro. Kiểm tra micro rồi thử lại.', 0); }
    const rec = new MediaRecorder(stream), chunks = [], t0 = Date.now();
    let ac = null, raf = 0, timer = 0, finished = false;
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    try {
      const AC = window.AudioContext || window.webkitAudioContext; ac = new AC();
      const an = ac.createAnalyser(); an.fftSize = 256; ac.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const loop = () => { an.getByteFrequencyData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i]; o.onLevel && o.onLevel(Math.min(1, s / buf.length / 90)); raf = requestAnimationFrame(loop); };
      loop();
    } catch (_) { /* không có thanh mức âm vẫn ghi được */ }
    const release = () => { cancelAnimationFrame(raf); clearInterval(timer); try { stream.getTracks().forEach((t) => t.stop()); } catch (_) {} try { ac && ac.close(); } catch (_) {} };
    rec.start(1000);
    const stop = () => new Promise((res) => {
      if (finished) return res(null);
      finished = true;
      rec.onstop = () => { release(); const mime = (rec.mimeType || 'audio/webm').split(';')[0]; res({ blob: new Blob(chunks, { type: mime }), mime, seconds: (Date.now() - t0) / 1000 }); };
      try { rec.state !== 'inactive' ? rec.stop() : rec.onstop(); } catch (_) { rec.onstop(); }
    });
    timer = setInterval(() => { const s = (Date.now() - t0) / 1000; o.onTick && o.onTick(s); if (o.max && s >= o.max && !finished) { o.onAuto && o.onAuto(); } }, 250);
    EX.onCleanup(() => { if (!finished) { finished = true; try { rec.onstop = null; rec.state !== 'inactive' && rec.stop(); } catch (_) {} release(); } });
    return { t0, stop, cancel() { if (!finished) { finished = true; try { rec.onstop = null; rec.state !== 'inactive' && rec.stop(); } catch (_) {} release(); } } };
  };

  /** Trình phát có thanh tua, lùi 5 giây, tốc độ 0.75/1/1.25 và đếm số lần nghe trọn bài. */
  PX.player = function (host, src, o) {
    o = o || {};
    host.innerHTML = '<div class="px-player"><div class="pr"><button class="px-play" data-play aria-label="Phát">▶</button><div class="pm"><input type="range" min="0" max="1000" value="0" data-seek aria-label="Tua"><div class="pt"><span data-cur>0:00</span><span data-dur>--:--</span></div></div></div>' +
      '<div class="pb"><button data-back5 aria-label="Lùi 5 giây">⟲ 5s</button><span class="sp"></span><span class="pc">Tốc độ</span>' +
      [0.75, 1, 1.25].map((r) => '<button data-rate="' + r + '" class="' + (r === 1 ? 'on' : '') + '">' + r + '×</button>').join('') + '</div>' +
      '<div class="pc" data-plays>Chưa nghe lần nào</div></div>';
    const a = new Audio(src); a.preload = 'auto'; let plays = 0, seeking = false;
    const q = (s) => host.querySelector(s), tm = (s) => EX.fmtTime(s).replace(/^0/, '');
    const play = q('[data-play]'), seek = q('[data-seek]');
    const sync = () => { if (!seeking && a.duration > 0 && isFinite(a.duration)) seek.value = String(Math.round(a.currentTime / a.duration * 1000)); q('[data-cur]').textContent = tm(a.currentTime); };
    a.addEventListener('loadedmetadata', () => { if (isFinite(a.duration)) q('[data-dur]').textContent = tm(a.duration); });
    a.addEventListener('timeupdate', sync);
    a.addEventListener('play', () => { play.textContent = '⏸'; play.setAttribute('aria-label', 'Tạm dừng'); });
    a.addEventListener('pause', () => { play.textContent = '▶'; play.setAttribute('aria-label', 'Phát'); });
    a.addEventListener('ended', () => { plays++; q('[data-plays]').textContent = 'Đã nghe trọn bài ' + plays + ' lần'; seek.value = '0'; o.onEnded && o.onEnded(plays); });
    play.onclick = () => { if (a.paused) { const p = a.play(); p && p.catch(() => EX.toast('Chưa phát được âm thanh. Bấm lại nhé.', 'err')); o.onPlay && o.onPlay(); } else a.pause(); };
    q('[data-back5]').onclick = () => { a.currentTime = Math.max(0, a.currentTime - 5); };
    seek.oninput = () => { seeking = true; if (a.duration > 0) q('[data-cur]').textContent = tm(a.duration * seek.value / 1000); };
    seek.onchange = () => { if (a.duration > 0) a.currentTime = a.duration * seek.value / 1000; seeking = false; };
    EX.qsa('[data-rate]', host).forEach((b) => { b.onclick = () => { a.playbackRate = Number(b.dataset.rate); EX.qsa('[data-rate]', host).forEach((x) => x.classList.toggle('on', x === b)); }; });
    EX.onCleanup(() => { try { a.pause(); } catch (_) {} });
    return { audio: a, plays: () => plays, play: () => play.click(), pause: () => a.pause(), restart: () => { a.currentTime = 0; const p = a.play(); p && p.catch(() => {}); } };
  };

  // ------------------------------------------------------------------ Kho bài: bài do AI tạo được giữ lại để mở lại (đợt 24b)
  // Máy chủ giữ mọi đề đã tạo (GET /api/practice/library); trang chỉ hiển thị + hỏi người học muốn Tiếp tục / Làm lại / Xem lại.
  // Mở lại KHÔNG gọi AI tạo đề (POST /api/practice/open); xem lại kết quả: GET /api/practice/review.
  /** Tải danh sách bài đã tạo của kỹ năng này. null = không tải được (trang tự dùng lịch sử cũ). */
  PX.libLoad = async function () {
    try { const j = await PX.api('GET', '/api/practice/library?skill=' + encodeURIComponent(PX.skill)); return Array.isArray(j.items) ? j.items : []; } catch (_) { return null; }
  };
  PX.libOpen = (id, mode) => PX.api('POST', '/api/practice/open', { skill: PX.skill, id, mode: mode || 'resume' });
  PX.libReview = (id) => PX.api('GET', '/api/practice/review?skill=' + encodeURIComponent(PX.skill) + '&id=' + encodeURIComponent(id));
  const libScore = (it) => (it.score == null ? '✓' : it.unit === '%' ? Math.round(it.score) + '%' : PX.num(it.score) + '/10');
  const libCls = (it) => (it.score == null ? '' : it.unit === '%' ? PX.cls100(it.score) : PX.cls10(it.score));
  /** Một dòng mô tả ngắn của bài: "B1 · 2 lần · Hôm nay". */
  PX.libMeta = function (it) {
    const bits = [];
    if (it.level) bits.push(it.level);
    if (it.tries > 0) bits.push(it.tries + ' lần làm');
    if (it.at) bits.push(PX.ago(it.at));
    return bits.join(' · ');
  };
  /** Thẻ "Tiếp tục": bài làm dở / đề chưa làm gần nhất. o: {icon(it), line(it), cta(it)} → HTML ('' nếu không có). */
  PX.libResume = function (items, o) {
    const it = (items || []).find((x) => x.state === 'doing' || x.state === 'new');
    if (!it) return '';
    o = o || {};
    return '<div class="px-resume"><span class="ri">' + (o.icon ? o.icon(it) : '▶') + '</span><span class="rt"><small>' + (it.state === 'new' ? 'Đề chưa làm' : 'Đang làm dở') + '</small><b>' + esc(it.title) + '</b>' +
      '<small>' + esc(o.line ? o.line(it) : PX.libMeta(it)) + '</small></span><button class="ex-btn pri sm" data-lib-resume="' + esc(it.id) + '">' + esc(o.cta ? o.cta(it) : 'Tiếp tục') + '</button></div>';
  };
  /** Danh sách bài đã tạo. o: {icon(it), empty, badge(it)} */
  PX.libList = function (items, o) {
    o = o || {};
    if (!items || !items.length) return '<div class="px-empty">' + esc(o.empty || 'Chưa có bài nào.') + '</div>';
    return '<div class="px-lib">' + items.map((it, n) => {
      const chip = it.state === 'done' ? '<span class="hs ' + libCls(it) + '">' + esc(libScore(it)) + '</span>'
        : '<span class="hs doing">' + esc(it.progress && it.progress.n ? it.progress.i + '/' + it.progress.n : it.state === 'new' ? 'Mới' : 'Làm dở') + '</span>';
      const extra = o.badge ? o.badge(it) : '';
      return '<button class="px-hi px-lr" data-lib="' + n + '" aria-label="' + esc(it.title) + '"><span class="hi">' + (o.icon ? o.icon(it) : '📄') + '</span><span class="ht"><b>' + esc(it.title) + '</b><small>' +
        esc(it.sub || '') + '</small><small class="lm">' + esc(PX.libMeta(it)) + (extra ? ' · ' + esc(extra) : '') + '</small></span>' + chip + '<span class="lc" aria-hidden="true">›</span></button>';
    }).join('') + '</div>';
  };
  /** Gắn sự kiện: chạm thẻ "Tiếp tục" → h.resume(it); chạm một dòng → bảng chọn các hành động h.actions(it) = [{label, cls, run}]. */
  PX.libBind = function (root, items, h) {
    root = root || PX.view;
    const rs = root.querySelector('[data-lib-resume]');
    if (rs) rs.onclick = () => { const it = items.find((x) => String(x.id) === rs.dataset.libResume); if (it) h.resume(it); };
    EX.qsa('[data-lib]', root).forEach((b) => {
      b.onclick = () => {
        const it = items[Number(b.dataset.lib)]; if (!it) return;
        const acts = (h.actions(it) || []).filter(Boolean);
        const body = EX.sheet('<p class="px-lib-sub">' + esc(it.sub || '') + '</p><p class="px-lib-meta">' + esc(PX.libMeta(it)) + (it.state === 'done' && it.score != null ? ' · cao nhất ' + esc(libScore(it)) : '') + '</p>' +
          '<div class="px-lib-acts">' + acts.map((a, i) => '<button class="ex-btn ' + (a.cls || 'ghost') + '" data-act="' + i + '">' + esc(a.label) + '</button>').join('') + '</div>', { title: it.title });
        EX.qsa('[data-act]', body).forEach((x) => { x.onclick = () => { EX.closeSheet(); acts[Number(x.dataset.act)].run(it); }; });
      };
    });
  };

  // ------------------------------------------------------------------ bàn phím ảo / tiện ích nhỏ
  PX.ago = function (ts) {
    const d = Math.floor((Date.now() / 1000 - Number(ts)) / 86400);
    return d <= 0 ? 'Hôm nay' : d === 1 ? 'Hôm qua' : d + ' ngày trước';
  };
  PX.openPage = function (url) { try { location.href = url; } catch (_) {} };   // vỏ app ghi nhận → Back quay lại trang này
  window.addEventListener('pagehide', () => { try { PX.revokeUrls(); kept.forEach((u) => URL.revokeObjectURL(u)); } catch (_) {} });
})();
