/* English AI Tutor – Phòng giáo viên (Gặp giáo viên)
 *
 * Giao diện mới cho panel "Buổi học" của vip.html?teacher=1:
 *   • Trang chính (thiết kế lại 06/12/2026): thẻ Cô Lily + số liệu → "Tiếp tục" (nếu đang dở) → ① Chọn cách học
 *     (Trò chuyện với cô Lily / thầy Leo theo chủ đề · Học ngữ pháp với cô Lily / thầy Leo → Buổi học 1–1; tên nút theo giáo viên đang chọn) → ② Củng cố & đánh giá → ③ Chủ đề gợi ý → ④ Tiến độ & cài đặt
 *   • Buổi học 1–1 (chữ): thanh bước + số liệu buổi, ① nhận xét bài vừa làm → ② bài học → ③ nhiệm vụ + ô trả lời
 *     theo loại bài (chọn / viết / nói). Dữ liệu vẫn do teacherRun() trong vip.html tạo; vip.html gọi onLessonData().
 *   • Bộ chọn chủ đề (teacher_topics.js): tìm kiếm, lọc theo nhóm / trình độ / đóng vai, Yêu thích, Gần đây
 *   • Thẻ chi tiết chủ đề: vai, mục tiêu, mẫu câu (chạm để nghe) → Gọi giáo viên
 *   • Học ngữ pháp A1 → C2 (teacher_grammar.js): chọn trình độ → chủ điểm → giáo viên Live giảng + luyện (kind 'grammar')
 *   • Màn hình cuộc gọi Live: avatar biết nói, khung hội thoại, tắt mic, phụ đề Việt, tổng kết
 *
 * Không thay logic học của trang: vip.html gọi các hàm TeacherRoom.on…() ở đúng chỗ và hỏi
 * TeacherRoom.liveTopic() / liveFocus() khi mở phiên Live để gửi chủ đề lên máy chủ (live_teacher.topic_rule).
 */
(function () {
  'use strict';
  var T = window.TEACHER_TOPICS;
  if (!T || !document.getElementById('panel-teacher')) return;

  // 07/12/2026 (đợt 18): giáo viên do người học chọn (Cô Lily / Thầy Leo – AppWebView.teacher trong src/inpage.js).
  // Đổi giáo viên thì trang tải lại (mọi chữ/ảnh tính một lần lúc tải); đổi giọng thì không cần.
  var TP = (window.AppWebView && window.AppWebView.teacher) || null;
  var PERSONA = TP ? TP.get() : { id: 'lily', title: 'Cô Lily', lower: 'cô Lily', voice: 'Aoede', voiceVi: '', img: { still: 'lily_avatar.webp', idle: 'lily_idle.webp', talk: 'lily_talk.webp' } };
  var TEACHER = PERSONA.title;
  var TEACHER_LOWER = PERSONA.lower || PERSONA.title.charAt(0).toLowerCase() + PERSONA.title.slice(1);   // "cô Lily" / "thầy Leo" – dùng giữa câu
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); };
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var K_FAV = 'tr_fav_v1', K_REC = 'tr_recent_v1', K_CALLS = 'tr_calls_v1', K_NAME = 'tr_name_v1';
  var byId = {}, catById = {};
  T.topics.forEach(function (t) { byId[t.id] = t; });
  T.cats.forEach(function (c) { catById[c.id] = c; });
  var SPECIAL = {};
  T.special.forEach(function (s) { SPECIAL[s.id] = Object.assign({ special: true }, s); });

  /* ---------- avatar: ảnh động cô Lily (sinh từ tools/make_icons.py) ----------
   * 07/12/2026: thay hình vẽ SVG cũ ở mọi chỗ [data-ava] bằng ảnh Lily:
   *   lily_idle.webp – chỉ chớp mắt, miệng yên (đang nghe / đứng chờ)
   *   lily_talk.webp – chớp mắt + mấp máy (đang nói)
   *   data-ava=""     → lily_idle (thẻ Cô Lily, thanh buổi học, lời giáo viên, "đang soạn/đang chấm")
   *   data-ava="live" → màn hình cuộc gọi #trHalo: lily_idle + lily_talk chồng nhau cùng khung; CSS hiện lily_talk khi
   *                     .tr-halo.speaking (setSpeaking()), còn lại là lily_idle
   * Người dùng bật "giảm chuyển động" → ảnh tĩnh lily_avatar.webp. Giữ tên avatarSvg() vì TeacherRoom.avatarSvg là API công khai. */
  // đợt 18: Thầy Leo dùng bộ ảnh cùng kiểu leo_avatar / leo_idle (chỉ chớp mắt) / leo_talk (chớp mắt + mấp máy)
  var AVA = PERSONA.img;
  function reducedMotion() {
    try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function avaImg(src, cls) {
    return '<img class="tr-ava-img' + (cls ? ' ' + cls : '') + '" src="' + src + '" alt="" draggable="false" decoding="async">';
  }
  function avatarSvg(kind) {
    if (reducedMotion()) return avaImg(AVA.still);
    if (kind === 'live') return avaImg(AVA.idle, 'ava-idle') + avaImg(AVA.talk, 'ava-talk');
    return avaImg(AVA.idle);
  }
  function paintAvatars(root) {
    (root || document).querySelectorAll('[data-ava]').forEach(function (el) { if (!el.firstChild) el.innerHTML = avatarSvg(el.getAttribute('data-ava')); });
  }

  /* ---------- tiện ích ---------- */
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd'); }
  var INDEX = {};
  T.topics.forEach(function (t) {
    var c = catById[t.c] || {};
    INDEX[t.id] = norm([t.vi, t.en, t.d, c.vi, c.en, (t.g || []).join(' '), (t.p || []).map(function (x) { return x.join(' '); }).join(' '), t.r ? t.r.t : ''].join(' '));
  });
  function rgba(hex, a) {
    var h = String(hex || '#8b5cf6').replace('#', '');
    if (h.length === 3) h = h.split('').map(function (x) { return x + x; }).join('');
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function colorVars(t) {
    var c = (t && (t.color || (catById[t.c] && catById[t.c].color))) || '#8b5cf6';
    return '--c:' + c + ';--cbg:' + rgba(c, 0.22) + ';--cbd:' + rgba(c, 0.38);
  }
  function lvOf(code) { return T.levels[code] || T.levels.A1; }
  function learnerLevel() {
    var lv = '';
    try { lv = (teacherContext && teacherContext.phase && teacherContext.phase.level) || ''; } catch (e) {}
    try { lv = lv || (profile && profile.level) || ''; } catch (e) {}
    lv = String(lv || 'A1').toUpperCase().slice(0, 2);
    return T.levels[lv] ? lv : 'A1';
  }
  function fits(t) { return lvOf(t.lv).n <= lvOf(learnerLevel()).n + 1; }

  /* ---------- trình độ khi gọi Live (LiveLevel trong live_teacher.js) ---------- */
  // Thanh tỉ lệ tiếng Việt / tiếng Anh của mức đang chọn (A1 85 % → C2 0 %, số liệu trong LiveLevel).
  function mixHtml(L, cur) {
    var info = L.info ? L.info(cur) : null;
    var txt = L.mix ? L.mix(cur) : '';
    if (!txt) return '';
    var bar = info && info.vi != null
      ? '<div class="tr-lvl-bar" aria-hidden="true"><span class="vi" style="width:' + info.vi + '%"></span><span class="en" style="width:' + (100 - info.vi) + '%"></span></div>'
      : '<div class="tr-lvl-steps" aria-hidden="true">' + L.LEVELS.filter(function (x) { return x.vi != null; }).map(function (x) {
        return '<span><i style="height:' + Math.max(4, x.vi) + '%"></i><small>' + esc(x.label) + '</small></span>'; }).join('') + '</div>';
    return bar + '<div class="tr-lvl-mix">' + esc(txt) + '</div>';
  }
  // "Lựa chọn trình độ khi nói chuyện" (A1…C2, mặc định = trình độ của người dùng – 07/12/2026 bỏ "Tự động"):
  // bảng đầy đủ .tr-lvl ở HÀNG ĐẦU trang Chọn chủ đề (#trPicker)
  // và trang Ngữ pháp (#trGrammar); thẻ chủ đề / chủ điểm / chủ đề tự nhập chỉ có dòng nhỏ .tr-lvl-mini + nút "Đổi trình độ".
  var LVL_TITLE = 'Lựa chọn trình độ khi nói chuyện';
  var detailFrom = 'topic';
  function renderLevels() {
    var L = window.LiveLevel; if (!L) return;
    var cur = L.get(), busy = liveActive();
    var info = (L.info ? L.info(cur) : L.LEVELS.filter(function (x) { return x.code === cur; })[0]) || {};
    var named = '<b>' + esc(info.label + ' · ' + (info.name || '')) + '</b>';
    document.querySelectorAll('.tr-lvl').forEach(function (box) {
      box.innerHTML = '<div class="tr-lvl-h">🎯 ' + LVL_TITLE + '</div><div class="tr-lvl-seg" role="radiogroup" aria-label="' + LVL_TITLE + '">'
        + L.LEVELS.map(function (x) {
          return '<button type="button" role="radio" aria-checked="' + (x.code === cur) + '" data-live-lv="' + x.code + '" class="' + (x.code === cur ? 'on' : '') + '"' + (busy ? ' disabled' : '') + ' title="' + esc(x.hint) + '">' + esc(x.label) + '</button>';
        }).join('') + '</div>' + mixHtml(L, cur)
        // 07/12/2026 (đợt 18): bỏ 2 dòng mô tả trình độ (tên mức + "Theo trình độ hiện tại…") cho gọn; thay bằng dòng chọn giáo viên & giọng
        + teacherRowHtml(busy);
    });
    document.querySelectorAll('.tr-lvl-mini').forEach(function (box) {
      box.innerHTML = '<span>🎯 Trình độ khi nói chuyện: ' + named + ' · 🇻🇳 ' + info.vi + '% tiếng Việt' + (L.chosen && !L.chosen() ? ' (trình độ của bạn)' : '') + '</span>'
        + '<button type="button" data-lvl-change>Đổi trình độ</button>';
    });
  }
  // "Đổi trình độ" trong thẻ → đóng thẻ, mở lại danh sách (chủ đề hoặc ngữ pháp) ở đầu trang và nháy khung chọn trình độ.
  function goChangeLevel() {
    closeSheet('trDetail'); closeSheet('trCustom');
    var sheet = detailFrom === 'grammar' ? 'trGrammar' : 'trPicker';
    if (!$(sheet) || $(sheet).hidden) { if (sheet === 'trGrammar') openGrammar(); else openPicker(); }
    var box = $(sheet) && $(sheet).querySelector('.tr-lvl');
    if (box) { box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash'); try { box.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-lvl-change]')) { goChangeLevel(); return; }
    var b = e.target.closest && e.target.closest('[data-live-lv]'); if (!b || b.disabled || !window.LiveLevel) return;
    window.LiveLevel.set(b.dataset.liveLv); renderLevels();
  });
  /* ---------- giáo viên & giọng đọc (07/12/2026 – đợt 18) ----------
   * Dòng .tr-teach trong khung trình độ (thay 2 dòng mô tả cũ) → bảng trượt #trVoiceSheet: chọn Cô Lily / Thầy Leo và một
   * giọng trong danh sách giọng nữ / nam của Gemini Live (AppWebView.teacher.VOICES), chạm ▶ để nghe thử: lời chào 2 thứ tiếng
   * (English + tiếng người học, đợt 19) = CHỈ Gemini Live (LiveTeacherClient.speakPreview), TUYỆT ĐỐI không dùng TTS (giữ nguyên lượt TTS miễn phí của app); có lưu tạm. Lưu ngay khi chọn (AppWebView.teacher.save); đổi giáo viên → đóng bảng
   * thì trang tải lại để tên, ảnh và lời dặn AI đổi theo. Đang gọi Live thì chỉ xem, không đổi được. */
  // Tên hai nút ở "① Chọn cách học" theo giáo viên đang chọn (07/12/2026 – đợt 19): "Trò chuyện với cô Lily theo chủ đề" /
  // "Học ngữ pháp với cô Lily"; chọn Thầy Leo → "thầy Leo". Đặt thẳng từ PERSONA nên đúng cả khi bộ đổi chữ của inpage.js chưa chạy.
  function renderTeacherLabels() {
    var a = document.querySelector('#trOpenTopics > b'); if (a) a.textContent = 'Trò chuyện với ' + TEACHER_LOWER + ' theo chủ đề';
    var g = document.querySelector('#trOpenGrammar > b'); if (g) g.textContent = 'Học ngữ pháp với ' + TEACHER_LOWER;
  }
  function curVoice() { return TP ? TP.voiceOf(PERSONA.id) : PERSONA.voice; }
  function voiceVi(id, v) { var l = (TP && TP.VOICES[id]) || []; for (var i = 0; i < l.length; i++) if (l[i][0] === v) return l[i][1]; return ''; }
  function teacherRowHtml(busy) {
    var v = curVoice();
    return '<button type="button" class="tr-teach" data-teacher-open><span class="tr-teach-ava">' + avaImg(reducedMotion() ? AVA.still : AVA.idle) + '</span>'
      + '<span class="tr-teach-tx"><b>' + esc(TEACHER) + ' · giọng ' + esc(v) + '</b><small>' + esc(voiceVi(PERSONA.id, v))
      + (busy ? ' · đổi được sau cuộc gọi' : ' · đổi giáo viên hoặc giọng đọc') + '</small></span><span class="tr-teach-go">Đổi ›</span></button>';
  }
  var vsWho = PERSONA.id, previewCache = {}, previewAudio = null, previewBusy = '', greetShown = null, greetVia = null;
  /* Lời chào khi nghe thử giọng (07/12/2026 – đợt 19): LUÔN 2 thứ tiếng – tiếng Anh rồi tiếng của người học. App dành cho người học
   * Việt Nam nên tiếng người học = tiếng Việt; muốn thêm ngôn ngữ khác: thêm một mục vào LEARNER_GREET và sửa learnerLangKey().
   * CHỈ dùng Gemini Live (LiveTeacherClient.speakPreview) – 1 phiên ngắn, đúng giọng sẽ nói trong buổi học. TUYỆT ĐỐI KHÔNG dự phòng bằng TTS
   * (nghe thử nhiều giọng sẽ ngốn hết lượt TTS miễn phí của app): Live lỗi thì chỉ báo lý do và cho bấm ▶ thử lại.
   * Cô Lily xưng "cô", Thầy Leo xưng "thầy" – giống lời dặn gửi giáo viên Live (live_teacher.persona). */
  var LEARNER_GREET = {
    vi: { flag: '🇻🇳', say: function (self, nm) { return 'Xin chào bạn! ' + self + ' là ' + nm + ', giáo viên tiếng Anh của bạn. Chúng ta cùng luyện nói tiếng Anh từng bước nhé.'; } }
  };
  function learnerLangKey() { return 'vi'; }
  function greetParts(who) {
    var nm = who === 'leo' ? 'Leo' : 'Lily', self = who === 'leo' ? 'Thầy' : 'Cô', L = LEARNER_GREET[learnerLangKey()] || LEARNER_GREET.vi;
    return [
      { flag: '🇬🇧', text: "Hi! I'm " + nm + ", your English teacher. Let's practise speaking English together, step by step." },
      { flag: L.flag, text: L.say(self, nm) }
    ];
  }
  function greetTipHtml() {
    if (!greetShown) return '💡 Nghe thử là lời chào <b>2 thứ tiếng</b> (English + tiếng Việt) bằng <b>Gemini Live</b> – đúng giọng giáo viên trong buổi học, không dùng lượt TTS của app. Nghe lại cùng giọng thì không tốn thêm.';
    return '🎙️ Giọng Gemini Live' + (greetVia && greetVia.model ? ' (' + esc(greetVia.model) + ')' : '') + ' · lời chào 2 thứ tiếng:'
      + greetShown.map(function (x) { return '<br>' + x.flag + ' ' + esc(x.text); }).join('');
  }
  /* Nghe thử bằng Gemini Live (live_teacher.js → LiveTeacherClient.speakPreview): cùng giọng + cùng cách đọc như lúc học với giáo viên.
   * Chạy ngoài app/không có model Live/Live lỗi → ném lỗi, previewVoice chỉ báo lý do (KHÔNG dùng TTS). Key lấy từ máy người học, không gửi đi đâu ngoài Google. */
  function previewKeys() {
    var set = {}, out = [];
    function add(k) { k = String(k || '').trim(); if (k && !set[k]) { set[k] = 1; out.push(k); } }
    try { var a = JSON.parse(localStorage.getItem('english_coach_gemini_keys') || '[]'); if (Array.isArray(a)) a.forEach(add); } catch (e) {}
    try { add(localStorage.getItem('english_coach_gemini_key')); } catch (e) {}
    return out;
  }
  // Model Live chỉ lấy từ bộ chọn model của app (AppWebView.models → model_registry); KHÔNG ghi tên model cứng ở đây (xem test_model_registry).
  // Chạy ngoài app/chưa có danh sách → rỗng → liveGreeting ném lỗi → previewVoice báo lý do (không có dự phòng TTS).
  function previewLiveModels() {
    var l = null;
    try { var M = window.AppWebView && window.AppWebView.models; l = M && M.pick && (M.pick('live', 'lite') || M.pick('live', 'newest')); } catch (e) {}
    return (Array.isArray(l) ? l : []).filter(function (m) { return !/thinking/i.test(String(m)); }).slice(0, 2);   // bỏ model "thinking": chậm, không cần cho một câu chào
  }
  async function liveGreeting(name, parts) {
    var LT = window.LiveTeacherClient;
    if (!LT || typeof LT.speakPreview !== 'function') throw new Error('Chưa tải được bộ Live.');
    var models = previewLiveModels(), keys = previewKeys();
    if (!keys.length) throw new Error('Chưa có API key – hãy thêm key trong phần quản lý API Key.');
    if (!models.length) throw new Error('Chưa có danh sách model Live của app (mở app rồi thử lại).');
    return LT.speakPreview({ keys: keys, models: models, voice: name, texts: parts.map(function (p) { return p.text; }), timeoutMs: 25000 });
  }
  function ensureVoiceSheet() {
    if ($('trVoiceSheet')) return;
    var el = document.createElement('div');
    el.className = 'tr-sheet bottom'; el.id = 'trVoiceSheet'; el.hidden = true;
    el.setAttribute('data-no-swap', '');   // bảng hiện đúng tên cả hai giáo viên (inpage.js không đổi chữ ở đây)
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Giáo viên và giọng đọc');
    el.innerHTML = '<div class="tr-dsheet" id="trVoiceIn"></div>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) {
      if (e.target === el || (e.target.closest && e.target.closest('[data-close]'))) { closeVoiceSheet(); return; }
      var who = e.target.closest && e.target.closest('[data-who]');
      if (who && !who.disabled) { vsWho = who.dataset.who; greetShown = null; if (TP) TP.save(vsWho, TP.voiceOf(vsWho)); renderVoiceSheet(); return; }
      var play = e.target.closest && e.target.closest('[data-play]');
      if (play) { previewVoice(play.dataset.play, vsWho, play); return; }
      var pk = e.target.closest && e.target.closest('[data-voice]');
      if (pk && !pk.disabled && TP) { greetShown = null; TP.save(vsWho, pk.dataset.voice); renderVoiceSheet(); return; }
    });
  }
  function renderVoiceSheet() {
    var busy = liveActive();
    var T2 = (TP && TP.TEACHERS) || {}, list = (TP && TP.VOICES[vsWho]) || [], cur = TP ? TP.voiceOf(vsWho) : '';
    var who = function (id, sub) {
      var p = T2[id] || {}, on = id === vsWho;
      return '<button type="button" class="tr-who' + (on ? ' on' : '') + '" data-who="' + id + '" role="radio" aria-checked="' + on + '"' + (busy ? ' disabled' : '') + '>'
        + '<span class="tr-who-ava"><img src="' + esc((p.img || {}).idle || '') + '" alt="" draggable="false"></span>'
        + '<span class="tr-who-tx"><b>' + esc(p.title || id) + '</b><small>' + sub + '</small></span><span class="tr-who-ck" aria-hidden="true">✓</span></button>';
    };
    $('trVoiceIn').innerHTML = '<div class="tr-grab" data-close></div>'
      + '<h3>Giáo viên &amp; giọng đọc</h3>'
      + '<p class="tr-d-desc">Chọn người dạy bạn và giọng nói trong cuộc gọi. Áp dụng cho Gặp giáo viên và Hội thoại Live.</p>'
      + (busy ? '<div class="tr-d-tip">⏳ Đang trong cuộc gọi – kết thúc cuộc gọi rồi mới đổi được.</div>' : '')
      + '<div class="tr-whos" role="radiogroup" aria-label="Giáo viên">' + who('lily', (TP ? TP.VOICES.lily.length : 14) + ' giọng nữ') + who('leo', (TP ? TP.VOICES.leo.length : 16) + ' giọng nam') + '</div>'
      + '<div class="tr-d-sec">🎙️ Giọng của ' + esc((T2[vsWho] || {}).title || '') + ' <small>· chạm ▶ để nghe thử</small></div>'
      + '<div class="tr-voices" role="radiogroup" aria-label="Giọng đọc">' + list.map(function (x) {
        var on = x[0] === cur;
        return '<div class="tr-voice' + (on ? ' on' : '') + '"><button type="button" class="tr-v-pick" data-voice="' + esc(x[0]) + '" role="radio" aria-checked="' + on + '"' + (busy ? ' disabled' : '') + '>'
          + '<span class="tr-v-dot" aria-hidden="true"></span><span class="tr-v-tx"><b>' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></span></button>'
          + '<button type="button" class="tr-v-play' + (previewBusy === x[0] ? ' busy' : '') + '" data-play="' + esc(x[0]) + '" aria-label="Nghe thử giọng ' + esc(x[0]) + '">' + (previewBusy === x[0] ? '⏳' : '▶') + '</button></div>';
      }).join('') + '</div>'
      + '<div class="tr-d-tip" id="trVoiceTip">' + greetTipHtml() + '</div>'
      + '<button type="button" class="tr-start" data-close>✓ Xong</button>';
  }
  function openVoiceSheet() { ensureVoiceSheet(); vsWho = TP ? TP.get().id : PERSONA.id; renderVoiceSheet(); openSheet('trVoiceSheet'); $('trVoiceIn').scrollTop = 0; }
  function closeVoiceSheet() {
    try { if (previewAudio) previewAudio.pause(); } catch (e) {}
    closeSheet('trVoiceSheet');
    var now = TP ? TP.get() : PERSONA;
    if (now.id !== PERSONA.id) { try { location.reload(); } catch (e) {} return; }   // đổi giáo viên → tải lại để mọi chữ/ảnh đổi theo
    renderLevels();
  }
  async function previewVoice(name, who, btn) {
    if (previewBusy) return;   // đang tạo lời chào của giọng khác → không dồn thêm phiên Live
    try { if (previewAudio) previewAudio.pause(); } catch (e) {}
    var key = who + ':' + name + ':' + learnerLangKey();
    try {
      var hit = previewCache[key];
      if (!hit) {
        previewBusy = name; renderVoiceSheet();
        var live = await liveGreeting(name, greetParts(who));   // CHỈ Gemini Live – không có đường dự phòng TTS
        hit = { blob: live.blob, model: live.model };
        previewCache[key] = hit;
      }
      greetShown = greetParts(who); greetVia = hit;
      previewBusy = ''; renderVoiceSheet();
      previewAudio = new Audio(URL.createObjectURL(hit.blob));
      await previewAudio.play();
    } catch (err) {
      previewBusy = ''; renderVoiceSheet();
      var t = $('trVoiceTip'); if (t) t.textContent = '⚠️ Chưa nghe thử được bằng Gemini Live: ' + String((err && err.message) || err).replace(/AIza[\w-]+|AQ\.[\w-]+/g, '[key]').slice(0, 160) + ' Bấm ▶ để thử lại.';
    }
  }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-teacher-open]')) openVoiceSheet(); });

  function favs() { return LS.get(K_FAV, []); }
  function isFav(id) { return favs().indexOf(id) >= 0; }
  function toggleFav(id) { var f = favs(), i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else f.unshift(id); LS.set(K_FAV, f.slice(0, 60)); return i < 0; }
  function recents() { return LS.get(K_REC, []).filter(function (id) { return byId[id]; }); }
  function pushRecent(id) { var r = recents().filter(function (x) { return x !== id; }); r.unshift(id); LS.set(K_REC, r.slice(0, 12)); }
  function speak(text) {
    text = String(text || '').replace(/[…↗↘]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) return;
    try {
      var ss = window.speechSynthesis; if (!ss) return;
      ss.cancel();
      var U = window.SpeechSynthesisUtterance;
      var u = U ? new U(text) : { text: text };
      u.lang = 'en-US'; u.rate = 0.9;
      ss.speak(u);
    } catch (e) {}
  }
  function badge(t) { return '<em class="tr-badge lv-' + esc(t.lv) + '">' + esc(t.lv) + '</em>'; }
  function seeded(seed) { return function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }; }

  /* ---------- trạng thái ---------- */
  var view = 'home', returnView = 'home';
  var pendingTopic = null, pendingFocus = '', current = null;
  var callState = 'idle', wasLive = false, timerStart = 0, timerId = 0, lastLevelAt = 0, speakingNow = false;
  var turns = [], partialYou = '', partialTeacher = '';

  function show(v) {
    view = v;
    ['home', 'lesson', 'call'].forEach(function (n) { var el = $('tr' + n.charAt(0).toUpperCase() + n.slice(1)); if (el) el.classList.toggle('hide', n !== v); });
    document.body.classList.toggle('tr-in-call', v === 'call');
    document.body.classList.toggle('tr-in-lesson', v === 'lesson');
    var fb = $('teacherFeedback');
    if (fb) { if (v === 'call') $('trCallFb').appendChild(fb); else if ($('teacherLesson')) $('teacherLesson').before(fb); }
    if (v === 'home') renderHome();
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  /* ---------- trang chính ---------- */
  function greeting() {
    var h = new Date().getHours();
    var g = h < 11 ? 'Chào buổi sáng ☀️' : h < 18 ? 'Chào buổi chiều 🌤️' : 'Chào buổi tối 🌙';
    var name = LS.get(K_NAME, '');
    return name ? g.replace(/ (☀️|🌤️|🌙)$/, ', ' + name + ' $1') : g;
  }
  function suggestions() {
    var out = [], seen = {};
    function add(id, tag) { var t = byId[id]; if (t && !seen[id] && out.length < 8) { seen[id] = 1; out.push({ t: t, tag: tag }); } }
    recents().slice(0, 2).forEach(function (id) { add(id, '🕘 Gần đây'); });
    favs().slice(0, 2).forEach(function (id) { add(id, '★ Yêu thích'); });
    var d = new Date(), rnd = seeded(d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate());
    var pool = T.topics.filter(fits).slice().sort(function () { return rnd() - 0.5; });
    pool.forEach(function (t) { add(t.id, t.t === 'role' ? '🎭 Đóng vai' : '💬 Trò chuyện'); });
    return out;
  }
  function renderHome() {
    renderTeacherLabels();
    if ($('trHello')) $('trHello').textContent = greeting();
    if ($('trStCalls')) $('trStCalls').textContent = String(LS.get(K_CALLS, 0));
    if ($('trStLevel')) $('trStLevel').textContent = learnerLevel();
    renderLevels();
    var nRole = T.topics.filter(function (t) { return t.t === 'role'; }).length;
    if ($('trCtaSub')) $('trCtaSub').textContent = 'Gọi bằng giọng nói · ' + T.topics.length + ' chủ đề · ' + nRole + ' tình huống đóng vai';
    var box = $('trSuggest');
    if (box) {
      box.innerHTML = suggestions().map(function (x) {
        return '<button class="tr-mini" data-id="' + esc(x.t.id) + '" style="' + colorVars(x.t) + '"><span class="tr-mini-ico">' + esc(x.t.i) + '</span>'
          + '<b>' + esc(x.t.vi) + '</b><small>' + esc(x.tag) + '</small>' + badge(x.t) + '</button>';
      }).join('') + '<button class="tr-mini more" data-more="1"><span class="tr-mini-ico">🧭</span><b>Xem tất cả ' + T.topics.length + ' chủ đề</b><small>12 nhóm chủ đề</small></button>';
    }
    var r = $('trResume');
    var l = null;
    try { l = teacherState && teacherState.lesson; } catch (e) {}
    if (r) {
      r.classList.toggle('hide', !l);
      if (l && $('trResumeSub')) $('trResumeSub').textContent = [l.topic, l.english_focus].filter(Boolean).join(' · ').slice(0, 90) || 'Quay lại đúng bước bạn đang làm';
    }
  }
  function onContext(t) {
    t = t || {};
    var mem = t.memory || {};
    var due = Number(mem.due || 0) + ((t.due_reviews || []).length || 0);
    if ($('trStDue')) $('trStDue').textContent = String(due);
    var db = $('trDueBadge');
    if (db) { db.textContent = due + ' cần ôn'; db.classList.toggle('hide', !due); }
    if ($('trStMastered')) $('trStMastered').textContent = String(Number(mem.mastered || 0));
    if ($('trStLevel')) $('trStLevel').textContent = learnerLevel();
  }

  /* ---------- Buổi học 1–1 (chữ) ---------- */
  // teacherRun() trong vip.html gọi AI và lưu teacherState; ở đây chỉ trình bày lại kết quả theo thứ tự học:
  // ① Nhận xét bài vừa làm (#teacherFeedback) → ② Bài học (#teacherLesson) → ③ Nhiệm vụ + ô trả lời (#trTaskBox).
  var SKILL = { vocabulary: '📚 Từ vựng', grammar: '🧩 Ngữ pháp', listening: '🎧 Nghe', speaking: '🎙️ Nói', writing: '✍️ Viết' };
  var TASK = {
    text: ['✍️ Viết câu trả lời', 'Tự làm trước, sai cũng không sao – ' + TEACHER + ' sẽ sửa từng lỗi.'],
    speak: ['🎙️ Nói', 'Bấm 🎙️ để nói trực tiếp với ' + TEACHER + ', hoặc gõ câu trả lời rồi gửi.'],
    choice: ['☑️ Chọn đáp án', 'Chạm vào một đáp án – ' + TEACHER + ' chấm ngay.'],
    repeat: ['🔁 Nhắc lại', 'Đọc to câu mẫu (chạm 🔊 để nghe trước) rồi gõ lại câu đó.'],
    listen: ['🎧 Nghe và trả lời', 'Chạm 🔊 để nghe, rồi viết câu trả lời.']
  };
  var START_KINDS = ['start', 'review', 'reset', 'upgrade'];
  var sess = { steps: 0, answered: 0, good: 0, sum: 0 }, lessonNow = null;
  function scoreCls(n) { return n >= 80 ? 'ok' : n >= 50 ? 'mid' : 'bad'; }
  function skillOf(d) { return SKILL[String((d && d.skill) || '').toLowerCase()] || ''; }
  function renderSessStats() {
    if ($('trLsStep')) $('trLsStep').textContent = 'Bước ' + Math.max(1, sess.steps);
    var box = $('trLsStats'); if (!box) return;
    var avg = sess.answered ? Math.round(sess.sum / sess.answered) : 0;
    box.innerHTML = sess.answered ? '<div class="tr-lst ' + scoreCls(Math.round(100 * sess.good / sess.answered)) + '"><b>' + sess.good + '/' + sess.answered + '</b><small>✅ Đúng</small></div>'
      + '<div class="tr-lst ' + scoreCls(avg) + '"><b>' + avg + '</b><small>📊 Điểm TB</small></div>'
      + '<div class="tr-lst"><b>' + sess.answered + '</b><small>📝 Đã làm</small></div>' : '';
  }
  function feedbackHtml(d, input) {
    var c = d.correction || {};
    var score = Number(d.score);
    var hasScore = isFinite(score) && d.score !== '' && d.score != null;
    if (!d.result && !c.has_error && !hasScore) return '';
    var cls = c.has_error ? (hasScore && score >= 80 ? 'mid' : 'bad') : (hasScore ? scoreCls(score) : 'ok');
    var verdict = c.has_error ? (cls === 'mid' ? 'Gần đúng – xem chỗ cần sửa' : 'Có lỗi cần sửa – xem bên dưới')
      : (hasScore && score < 80 ? 'Chưa chắc lắm – luyện thêm một chút' : 'Làm tốt lắm!');
    var pct = hasScore ? Math.max(0, Math.min(100, Math.round(score))) : 100;
    return '<div class="tr-fb ' + cls + '">'
      + '<div class="tr-fb-h">' + (hasScore ? '<span class="tr-score" data-p="' + pct + '"><b>' + Math.round(score) + '</b><small>/100</small></span>' : '<span class="tr-score ico" data-p="100"><b>' + (c.has_error ? '✏️' : '✓') + '</b></span>')
      + '<span class="tr-fb-t"><b><i class="tr-n">1</i>Nhận xét bài vừa làm</b><small>' + verdict + '</small></span></div>'
      + '<div class="tr-fb-body">'
      + (input ? '<div class="tr-fb-you"><small>Bạn trả lời</small>' + esc(String(input).slice(0, 400)) + '</div>' : '')
      + (d.result ? '<p>' + esc(d.result) + '</p>' : '')
      + (c.has_error ? '<div class="tr-fix"><div class="w"><i>✗</i><span>' + esc(c.wrong || '') + '</span></div><div class="r"><i>✓</i><span>' + esc(c.correct || '') + '</span></div>' + (c.explanation ? '<p>' + esc(c.explanation) + '</p>' : '') + '</div>' : '')
      + '</div></div>';
  }
  function lessonHtml(d, n) {
    var ex = d.examples || [];
    return '<div class="tr-say"><span class="tr-say-ava tr-ava" data-ava></span><div class="tr-bubble"><small>' + TEACHER + '</small>' + esc(d.teacher_message_vi || '') + '</div></div>'
      + ((d.explanation_vi || d.english_focus || ex.length) ? '<div class="tr-blk"><div class="tr-blk-h"><i class="tr-n">' + n + '</i>Bài học' + (skillOf(d) ? '<em>' + esc(skillOf(d)) + '</em>' : '') + '</div>'
        + (d.explanation_vi ? '<p class="tr-expl">' + esc(d.explanation_vi) + '</p>' : '')
        + (d.english_focus ? '<button class="tr-focus" data-lsay="f"><span><small>🇬🇧 TRỌNG TÂM</small><b>' + esc(d.english_focus) + '</b></span><i class="tr-spk">🔊</i></button>' : '')
        + (ex.length ? '<div class="tr-sub-h">📌 Ví dụ <small>· chạm để nghe</small></div>' + ex.map(function (x, i) { return '<button class="tr-phrase" data-lsay="' + i + '"><i class="tr-spk">🔊</i><span><b>' + esc(x) + '</b></span></button>'; }).join('') : '')
        + '</div>' : '');
  }
  function taskHtml(d, n) {
    var tt = TASK[d.task_type] || TASK.text;
    return '<div class="tr-blk-h"><i class="tr-n">' + n + '</i>Nhiệm vụ của bạn<em>' + tt[0] + '</em></div>'
      + '<div class="tr-task-text">' + esc(d.task || '') + '</div><div class="tr-task-hint"><i>💡</i><span>' + esc(tt[1]) + '</span></div>';
  }
  // vòng điểm: đặt --p bằng CSSOM (an toàn với CSP), tô phần trăm theo điểm
  function paintRings(root) {
    (root || document).querySelectorAll('.tr-score[data-p]').forEach(function (el) { el.style.setProperty('--p', el.getAttribute('data-p')); });
  }
  // "Đã lưu vào hồ sơ…" / "➡️ bước tiếp": vip.html nối chuỗi có <br>; tách thành từng dòng cho dễ đọc
  function tidyProgress() {
    var p = $('teacherProgress'); if (!p) return;
    var lines = p.innerHTML.split(/<br\s*\/?>/i).map(function (x) { return x.trim(); }).filter(Boolean);
    p.innerHTML = lines.map(function (x) { return '<span class="tr-pg">' + x + '</span>'; }).join('');
  }
  function applyAnswerUi(d) {
    var choice = d.task_type === 'choice' && (d.choices || []).length;
    ['teacherAnswer', 'teacherAnswerLabel', 'teacherSubmit'].forEach(function (id) { if ($(id)) $(id).classList.toggle('hide', !!choice); });
    var rec = $('teacherRecord');
    if (rec && !rec.classList.contains('hide') && !liveActive()) rec.textContent = '🎙️ Nói với ' + TEACHER;
    var cont = $('teacherContinue');
    if (cont) {
      cont.classList.toggle('primary', !!d.finished);
      cont.classList.toggle('tr-skip', !d.finished);
      cont.textContent = d.finished ? '➡️ Sang bước tiếp theo' : '⏭️ Bỏ qua, sang bước khác';
    }
    var ans = $('teacherAnswer'); if (ans) ans.readOnly = false;
  }
  function renderLesson(d, kind, input) {
    lessonNow = d;
    var answered = kind === 'answer';
    var fbHtml = answered ? feedbackHtml(d, input) : '';
    if ($('teacherFeedback')) $('teacherFeedback').innerHTML = fbHtml;
    var keepAudio = $('teacherLesson').querySelector('audio');
    $('teacherLesson').innerHTML = lessonHtml(d, fbHtml ? '2' : '1');
    if (keepAudio) $('teacherLesson').appendChild(keepAudio);
    $('trTask').innerHTML = taskHtml(d, fbHtml ? '3' : '2');
    $('trTaskBox').classList.remove('hide');
    paintAvatars($('teacherLesson'));
    paintRings($('teacherFeedback'));
    tidyProgress();
    if ($('trLsSub')) $('trLsSub').textContent = [d.topic, skillOf(d).replace(/^\S+\s/, '')].filter(Boolean).join(' · ').slice(0, 80) || (TEACHER + ' dạy · bạn tự làm · sửa ngay');
    applyAnswerUi(d);
    renderSessStats();
  }
  function onLessonData(d, kind, input) {
    if (!d) return;
    if (START_KINDS.indexOf(kind) >= 0) sess = { steps: 0, answered: 0, good: 0, sum: 0 };
    sess.steps++;
    if (kind === 'answer') {
      var sc = Number(d.score) || 0, err = !!(d.correction && d.correction.has_error);
      sess.answered++; sess.sum += sc; if (!err && sc >= 60) sess.good++;
    }
    if (view !== 'lesson') show('lesson');
    renderLesson(d, kind, input);
    try { (kind === 'answer' && $('teacherFeedback').innerHTML ? $('teacherFeedback') : $('trLesson')).scrollIntoView({ block: 'start' }); } catch (e) {}
  }
  function onLessonError(kind) {
    if (kind === 'answer') { var a = $('teacherAnswer'); if (a) a.readOnly = false; return; }
    $('teacherLesson').innerHTML = '<div class="tr-err"><span class="tr-err-ico">😕</span><b>Chưa tải được bước học</b><small>Kiểm tra mạng hoặc API key rồi thử lại.</small><button class="primary" id="trLsRetry">🔄 Thử lại</button></div>';
    $('trLsRetry').onclick = function () { var l = null; try { l = teacherState.lesson; } catch (e) {} $(l ? 'teacherContinue' : 'teacherStart').click(); };
    if (lessonNow) $('trTaskBox').classList.add('hide');
  }
  function resumeLesson() {
    var d = null;
    try { d = teacherState.lesson; } catch (e) {}
    show('lesson');
    if (!d) return;
    if (!sess.steps) sess.steps = 1;
    ['teacherAnswer', 'teacherAnswerLabel', 'teacherSubmit', 'teacherContinue'].forEach(function (id) { $(id).classList.remove('hide'); });
    $('teacherRecord').classList.toggle('hide', d.task_type !== 'speak');
    try { renderTeacherChoices(); } catch (e) {}
    renderLesson(d, 'resume', '');
  }
  function typingHtml(title, sub, skeleton) {
    return '<div class="tr-typing"><span class="tr-mini-ava tr-ava" data-ava></span><span class="tr-typing-t"><b>' + title + '</b><small>' + sub + '</small></span><span class="tr-dots"><i></i><i></i><i></i></span></div>'
      + (skeleton ? '<div class="tr-skel"><i></i><i class="m"></i><i class="s"></i></div>' : '');
  }
  function onLessonStep(kind) {
    if (view !== 'lesson') show('lesson');
    var p = $('teacherProgress'); if (p) p.innerHTML = '';
    if (kind === 'answer') {
      $('teacherFeedback').innerHTML = typingHtml(TEACHER + ' đang chấm bài của bạn', 'Chờ một chút nhé…', false);
      paintAvatars($('teacherFeedback'));
      var a = $('teacherAnswer'); if (a) a.readOnly = true;
      try { $('teacherFeedback').scrollIntoView({ block: 'start' }); } catch (e) {}
      return;
    }
    $('teacherFeedback').innerHTML = '';
    $('trTaskBox').classList.add('hide');
    $('teacherLesson').innerHTML = typingHtml(TEACHER + ' đang soạn bước học cho bạn', 'Chọn bài vừa sức dựa trên trình độ và lỗi cũ của bạn', true);
    paintAvatars($('teacherLesson'));
  }
  function lessonSay(e) {
    var b = e.target.closest && e.target.closest('[data-lsay]'); if (!b || !lessonNow) return;
    var k = b.dataset.lsay;
    speak(k === 'f' ? lessonNow.english_focus : (lessonNow.examples || [])[+k]);
    b.classList.add('said'); setTimeout(function () { b.classList.remove('said'); }, 900);
  }

  /* ---------- bộ chọn chủ đề ---------- */
  var F = { cat: 'all', q: '', fit: false, kind: '' };
  function ensurePicker() {
    if ($('trPicker')) return;
    var nRole = T.topics.filter(function (t) { return t.t === 'role'; }).length;
    var wrap = document.createElement('div');
    wrap.innerHTML =
      '<div class="tr-sheet full" id="trPicker" hidden role="dialog" aria-label="Chọn chủ đề trò chuyện"><div class="tr-sheet-in">'
      + '<header class="tr-ph"><button class="tr-back" data-close aria-label="Đóng">‹</button><div><b>Chọn chủ đề trò chuyện</b><small>' + T.topics.length + ' chủ đề · ' + nRole + ' tình huống đóng vai</small></div></header>'
      + '<div class="tr-lvl tr-lvl-top"></div>'
      + '<label class="tr-search"><span>🔍</span><input id="trQ" type="search" placeholder="Tìm: nhà hàng, phỏng vấn, IELTS, du lịch…" autocomplete="off"><button id="trQx" class="tr-qx" hidden aria-label="Xóa">✕</button></label>'
      + '<div class="tr-cats" id="trCats"></div>'
      + '<div class="tr-filters"><button class="tr-tog" id="trFit"></button><button class="tr-tog" data-kind="role">🎭 Đóng vai</button><button class="tr-tog" data-kind="talk">💬 Trò chuyện</button></div>'
      + '<div class="tr-plist" id="trList"></div>'
      + '</div></div>'
      + '<div class="tr-sheet bottom" id="trDetail" hidden role="dialog"><div class="tr-dsheet" id="trDetailIn"></div></div>'
      + '<div class="tr-sheet bottom" id="trCustom" hidden role="dialog"><div class="tr-dsheet">'
      + '<div class="tr-grab"></div><h3>✍️ Chủ đề của bạn</h3><p class="tr-d-desc">Bạn muốn nói chuyện về điều gì? Viết bằng tiếng Việt hay tiếng Anh đều được.</p>'
      + '<textarea id="trCuText" maxlength="160" placeholder="Ví dụ: chuyến đi Đà Lạt sắp tới, cách nuôi mèo, phỏng vấn vào ngân hàng…"></textarea>'
      + '<label class="tr-check"><input type="checkbox" id="trCuRole"><span>🎭 Muốn ' + TEACHER + ' đóng vai một nhân vật</span></label>'
      + '<div id="trCuRoleBox" class="tr-cu-role" hidden><input id="trCuTeacher" maxlength="120" placeholder="' + TEACHER + ' đóng vai… (vd: nhân viên ngân hàng)"><input id="trCuMe" maxlength="100" placeholder="Bạn là… (vd: khách hàng mở tài khoản)"></div>'
      + '<div class="tr-lvl-mini"></div>'
      + '<button class="tr-start" id="trCuStart">📞 Bắt đầu gọi ' + TEACHER + '</button><div class="tr-d-tip" id="trCuErr"></div>'
      + '</div></div>';
    while (wrap.firstChild) document.body.appendChild(wrap.firstChild);
    renderLevels();

    $('trQ').addEventListener('input', function () { F.q = this.value; $('trQx').hidden = !this.value; renderList(); });
    $('trQx').onclick = function (e) { e.preventDefault(); $('trQ').value = ''; F.q = ''; this.hidden = true; renderList(); };
    $('trFit').onclick = function () { F.fit = !F.fit; renderFilters(); renderList(); };
    document.querySelectorAll('#trPicker [data-kind]').forEach(function (b) {
      b.onclick = function () { F.kind = F.kind === b.dataset.kind ? '' : b.dataset.kind; renderFilters(); renderList(); };
    });
    $('trList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-id]'); if (!b) return;
      pick(b.dataset.id);
    });
    ['trPicker', 'trDetail', 'trCustom'].forEach(function (id) {
      var el = $(id);
      el.addEventListener('click', function (e) { if (e.target === el || e.target.closest('[data-close]')) closeSheet(id); });
    });
    $('trCuRole').onchange = function () { $('trCuRoleBox').hidden = !this.checked; };
    $('trCuStart').onclick = function () {
      var text = $('trCuText').value.trim();
      if (text.length < 2) { $('trCuErr').textContent = '✏️ Hãy viết chủ đề bạn muốn nói (ít nhất vài chữ).'; return; }
      var role = $('trCuRole').checked;
      var t = { id: '__custom', custom: true, i: '✍️', vi: text, en: text, t: role ? 'role' : 'talk', g: [], p: [],
        r: role ? { t: $('trCuTeacher').value.trim() || 'the other person in this situation', l: $('trCuMe').value.trim() || 'themselves', s: text } : null };
      LS.set('tr_custom_last', text);
      startCall(t);
    };
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if ($('trVoiceSheet') && !$('trVoiceSheet').hidden) { closeVoiceSheet(); return; }
      ['trLevelSheet', 'trCustom', 'trDetail', 'trGrammar', 'trPicker'].some(function (id) { if ($(id) && !$(id).hidden) { closeSheet(id); return true; } return false; });
    });
  }
  function openSheet(id) { $(id).hidden = false; document.body.classList.add('tr-noscroll'); }
  function closeSheet(id) {
    if ($(id)) $(id).hidden = true;
    if (!['trPicker', 'trDetail', 'trCustom', 'trGrammar', 'trLevelSheet', 'trVoiceSheet'].some(function (x) { return $(x) && !$(x).hidden; })) document.body.classList.remove('tr-noscroll');
  }
  // 07/12/2026: nút Back của điện thoại (vip.html gọi TeacherRoom.back() trước khi lùi tab) – lùi đúng một bước:
  // bảng trên cùng (giống phím Esc) → cuộc gọi: hỏi trước khi kết thúc / gọi xong thì về màn trước → Buổi học 1–1 → trang chính.
  function back() {
    var panel = $('panel-teacher'); if (!panel || panel.classList.contains('hide')) return false;
    var top = ['trVoiceSheet', 'trLevelSheet', 'trCustom', 'trDetail', 'trGrammar', 'trPicker'].filter(function (id) { return $(id) && !$(id).hidden; })[0];
    if (top === 'trVoiceSheet') { closeVoiceSheet(); return true; }
    if (top) { closeSheet(top); return true; }
    if (view === 'call') {
      if (callState === 'ending') return true;
      if (['connecting', 'live', 'reconnecting'].indexOf(callState) >= 0) {
        var ask = window.AppWebView && AppWebView.showConfirm;
        if (ask) AppWebView.showConfirm('Kết thúc cuộc gọi với ' + TEACHER + '?', function (ok) { if (ok) $('trCtlEnd').click(); });
        else if (window.confirm('Kết thúc cuộc gọi với ' + TEACHER + '?')) $('trCtlEnd').click();
        return true;
      }
      if ($('trCallBack') && !$('trCallBack').classList.contains('hide')) { $('trCallBack').click(); return true; }
      callState = 'idle'; show('home'); return true;
    }
    if (view === 'lesson') { show('home'); return true; }
    return false;
  }
  function closeAllSheets() { ['trCustom', 'trDetail', 'trGrammar', 'trPicker', 'trLevelSheet', 'trVoiceSheet'].forEach(closeSheet); }
  function renderCats() {
    var chips = [['all', '🌈 Tất cả'], ['fav', '★ Yêu thích'], ['recent', '🕘 Gần đây']].concat(T.cats.map(function (c) { return [c.id, c.i + ' ' + c.vi]; }));
    $('trCats').innerHTML = chips.map(function (c) { return '<button class="tr-cat' + (F.cat === c[0] ? ' on' : '') + '" data-cat="' + c[0] + '">' + esc(c[1]) + '</button>'; }).join('');
    $('trCats').querySelectorAll('[data-cat]').forEach(function (b) {
      b.onclick = function () { F.cat = b.dataset.cat; renderCats(); renderList(); try { b.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} };
    });
  }
  function renderFilters() {
    $('trFit').textContent = '🎯 Hợp trình độ ' + learnerLevel();
    $('trFit').classList.toggle('on', F.fit);
    document.querySelectorAll('#trPicker [data-kind]').forEach(function (b) { b.classList.toggle('on', F.kind === b.dataset.kind); });
  }
  function card(t) {
    var c = catById[t.c] || {};
    return '<button class="tr-tcard" data-id="' + esc(t.id) + '" style="' + colorVars(t) + '">'
      + (isFav(t.id) ? '<span class="tr-favmark">★</span>' : '')
      + '<span class="tr-tc-ico">' + esc(t.i) + '</span><b>' + esc(t.vi) + '</b><small>' + esc(t.en) + '</small>'
      + '<span class="tr-tc-meta">' + badge(t) + '<em class="tr-badge">' + (t.t === 'role' ? '🎭 Đóng vai' : '💬 Trò chuyện') + '</em></span>'
      + '<span class="sr-only">' + esc(c.vi || '') + '</span></button>';
  }
  function renderList() {
    var q = norm(F.q).trim();
    var list = T.topics.filter(function (t) {
      if (F.fit && !fits(t)) return false;
      if (F.kind && t.t !== F.kind) return false;
      if (F.cat === 'fav' && !isFav(t.id)) return false;
      if (F.cat !== 'all' && F.cat !== 'fav' && F.cat !== 'recent' && t.c !== F.cat) return false;
      if (q && q.split(/\s+/).some(function (w) { return INDEX[t.id].indexOf(w) < 0; })) return false;
      return true;
    });
    var html = '';
    var plain = !q && F.cat === 'all' && !F.fit && !F.kind;
    if (plain) {
      html += '<div class="tr-specials">' + T.special.map(function (s) {
        return '<button class="tr-spec" data-id="' + esc(s.id) + '"><i>' + esc(s.i) + '</i><span><b>' + esc(s.vi) + '</b><small>' + esc(s.d) + '</small></span></button>';
      }).join('') + '</div>';
    }
    if (F.cat === 'recent') {
      var rec = recents().map(function (id) { return byId[id]; }).filter(function (t) { return list.indexOf(t) >= 0; });
      html += rec.length ? '<div class="tr-grid">' + rec.map(card).join('') + '</div>' : '<div class="tr-empty">🕘 Chưa có chủ đề nào gần đây.<br>Chọn một chủ đề để bắt đầu nhé!</div>';
    } else if (!list.length) {
      html += '<div class="tr-empty">' + (F.cat === 'fav' && !q ? '★ Chưa có chủ đề yêu thích.<br>Mở một chủ đề và bấm ☆ để lưu lại.' : '🔍 Không thấy chủ đề phù hợp.<br>Thử từ khóa khác hoặc <button class="tr-link" data-id="__custom">tự nhập chủ đề ›</button>') + '</div>';
    } else {
      T.cats.forEach(function (c) {
        var items = list.filter(function (t) { return t.c === c.id; });
        if (!items.length) return;
        html += '<div class="tr-group-h" style="--c:' + c.color + '"><span class="tr-gdot"></span>' + esc(c.i + ' ' + c.vi) + ' <small>' + items.length + '</small></div><div class="tr-grid">' + items.map(card).join('') + '</div>';
      });
    }
    $('trList').innerHTML = html;
  }
  function openPicker() {
    ensurePicker();
    renderCats(); renderFilters(); renderList(); renderLevels();
    openSheet('trPicker');
    $('trList').scrollTop = 0;
  }
  function pick(id) {
    if (id === '__custom') { ensurePicker(); detailFrom = 'topic'; renderLevels(); $('trCuText').value = LS.get('tr_custom_last', ''); $('trCuErr').textContent = ''; openSheet('trCustom'); setTimeout(function () { try { $('trCuText').focus(); } catch (e) {} }, 250); return; }
    if (id === '__random') {
      var pool = T.topics.filter(fits); var t = pool[Math.floor(Math.random() * pool.length)] || T.topics[0];
      openDetail(t.id, true); return;
    }
    if (id === '__free' || id === '__review') { startCall(SPECIAL[id]); return; }
    openDetail(id);
  }
  function openDetail(id, surprise) {
    ensurePicker();
    var t = byId[id]; if (!t) return;
    detailFrom = 'topic';
    var c = catById[t.c] || {};
    var lv = lvOf(t.lv);
    var role = t.t === 'role' && t.r;
    var h = '<div class="tr-grab" data-close></div>'
      + '<div class="tr-d-hero" style="' + colorVars(t) + '"><span class="tr-d-ico">' + esc(t.i) + '</span>'
      + (surprise ? '<span class="tr-d-surprise">✨ Chủ đề bất ngờ</span>' : '')
      + '<button class="tr-fav" id="trFavBtn" aria-label="Yêu thích">' + (isFav(t.id) ? '★' : '☆') + '</button></div>'
      + '<div class="tr-d-cat" style="color:' + esc(c.color || '#a78bfa') + '">' + esc((c.i || '') + ' ' + (c.vi || '')) + '</div>'
      + '<h3>' + esc(t.vi) + '</h3><div class="tr-d-en">' + esc(t.en) + '</div>'
      + '<div class="tr-badges"><em class="lv-' + esc(t.lv) + '">' + esc(t.lv + ' · ' + lv.vi) + '</em><em>' + (role ? '🎭 Đóng vai' : '💬 Trò chuyện') + '</em><em>⏱️ 5–15 phút</em></div>'
      + '<p class="tr-d-desc">' + esc(t.d) + '</p>'
      + (role ? '<div class="tr-d-role"><div><small>👩‍🏫 ' + TEACHER + ' đóng vai</small><b>' + esc(role.t) + '</b></div><div><small>🙋 Bạn là</small><b>' + esc(role.l) + '</b></div></div>' : '')
      + ((t.g || []).length ? '<div class="tr-d-sec">🎯 Bạn sẽ luyện</div><ul class="tr-d-goals">' + t.g.map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul>' : '')
      + ((t.p || []).length ? '<div class="tr-d-sec">💬 Mẫu câu hay <small>· chạm để nghe</small></div>' + t.p.map(function (p, i) {
        return '<button class="tr-phrase" data-say="' + i + '"><span><b>' + esc(p[0]) + '</b><small>' + esc(p[1]) + '</small></span><i>🔊</i></button>';
      }).join('') : '')
      + '<div class="tr-d-tip">💡 Cứ nói tự nhiên, sai cũng không sao – ' + TEACHER + ' sẽ gợi ý và sửa nhẹ nhàng. Bạn có thể xin nói chậm hơn hoặc giải thích bằng tiếng Việt bất cứ lúc nào.</div>'
      + '<div class="tr-lvl-mini"></div>'
      + '<button class="tr-start" id="trDetailStart">📞 Bắt đầu gọi ' + TEACHER + '</button>';
    $('trDetailIn').innerHTML = h;
    renderLevels();
    $('trDetailIn').querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { speak(t.p[+b.dataset.say][0]); b.classList.add('said'); setTimeout(function () { b.classList.remove('said'); }, 900); }; });
    $('trFavBtn').onclick = function () { var on = toggleFav(t.id); this.textContent = on ? '★' : '☆'; this.classList.toggle('on', on); if (!$('trPicker').hidden) renderList(); renderHome(); };
    $('trDetailStart').onclick = function () { startCall(t); };
    openSheet('trDetail');
    $('trDetailIn').scrollTop = 0;
  }

  /* ---------- Học ngữ pháp A1 → C2 (teacher_grammar.js) ---------- */
  // Chủ điểm ngữ pháp dùng chung thẻ chi tiết (#trDetail) và màn gọi; payload gửi kind 'grammar' (live_teacher.topic_rule).
  var G = window.TEACHER_GRAMMAR || { levels: [], topics: [] };
  var grById = {}, grLevel = {}, GINDEX = {};
  var K_GREC = 'tr_gram_recent_v1', K_GLV = 'tr_gram_lv_v1';
  var GF = { lv: '', q: '' };
  G.levels.forEach(function (l) { grLevel[l.code] = l; });
  G.topics.forEach(function (t) {
    if (byId[t.id]) return; // không bao giờ đè chủ đề trò chuyện
    t.gram = true; t.t = 'talk'; t.color = (grLevel[t.lv] || {}).color || '#8b5cf6';
    grById[t.id] = t;
    GINDEX[t.id] = norm([t.vi, t.en, t.d, t.f, t.lv, (t.g || []).join(' '), (t.p || []).map(function (x) { return x.join(' '); }).join(' ')].join(' '));
  });
  function grRecents() { return LS.get(K_GREC, []).filter(function (id) { return grById[id]; }); }
  function grPushRecent(id) { var r = grRecents().filter(function (x) { return x !== id; }); r.unshift(id); LS.set(K_GREC, r.slice(0, 8)); }
  function grDefaultLv() {
    var lv = LS.get(K_GLV, '');
    if (!grLevel[lv]) { try { lv = (window.LiveLevel && window.LiveLevel.get()) || ''; } catch (e) { lv = ''; } }
    if (!grLevel[lv]) lv = learnerLevel();
    return grLevel[lv] ? lv : 'A1';
  }
  function ensureGrammar() {
    ensurePicker();
    if ($('trGrammar')) return;
    var wrap = document.createElement('div');
    wrap.innerHTML = '<div class="tr-sheet full" id="trGrammar" hidden role="dialog" aria-label="Học ngữ pháp với ' + TEACHER_LOWER + '"><div class="tr-sheet-in">'
      + '<header class="tr-ph"><button class="tr-back" data-close aria-label="Đóng">‹</button><div><b>📘 Ngữ pháp A1 → C2</b><small>' + G.topics.length + ' chủ điểm · ' + TEACHER + ' giảng chi tiết và luyện nói cùng bạn</small></div></header>'
      + '<div class="tr-lvl tr-lvl-top"></div>'
      + '<label class="tr-search"><span>🔍</span><input id="trGQ" type="search" placeholder="Tìm: hiện tại hoàn thành, bị động, câu điều kiện…" autocomplete="off"><button id="trGQx" class="tr-qx" hidden aria-label="Xóa">✕</button></label>'
      + '<div class="tr-cats" id="trGLv" role="tablist" aria-label="Trình độ ngữ pháp"></div>'
      + '<div class="tr-plist" id="trGList"></div>'
      + '</div></div>';
    // chèn TRƯỚC #trDetail để thẻ chi tiết luôn nổi lên trên danh sách ngữ pháp
    document.body.insertBefore(wrap.firstChild, $('trDetail'));
    var el = $('trGrammar');
    el.addEventListener('click', function (e) { if (e.target === el || e.target.closest('[data-close]')) closeSheet('trGrammar'); });
    $('trGQ').addEventListener('input', function () { GF.q = this.value; $('trGQx').hidden = !this.value; renderGrammar(); });
    $('trGQx').onclick = function (e) { e.preventDefault(); $('trGQ').value = ''; GF.q = ''; this.hidden = true; renderGrammar(); };
    $('trGList').addEventListener('click', function (e) { var b = e.target.closest('[data-gid]'); if (b) openGrammarDetail(b.dataset.gid); });
  }
  function renderGrammarTabs() {
    var tabs = G.levels.map(function (l) { return [l.code, l.code + ' · ' + l.vi]; });
    if (grRecents().length) tabs.unshift(['recent', '🕘 Gần đây']);
    $('trGLv').innerHTML = tabs.map(function (x) {
      var on = GF.lv === x[0];
      return '<button class="tr-cat' + (on ? ' on' : '') + '" role="tab" aria-selected="' + on + '" data-glv="' + x[0] + '">' + esc(x[1]) + '</button>';
    }).join('');
    $('trGLv').querySelectorAll('[data-glv]').forEach(function (b) {
      b.onclick = function () {
        GF.lv = b.dataset.glv; if (GF.lv !== 'recent') LS.set(K_GLV, GF.lv);
        renderGrammarTabs(); renderGrammar(); $('trGList').scrollTop = 0;
      };
    });
    var on = $('trGLv').querySelector('.on'); if (on) { try { on.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
  }
  function grCard(t) {
    return '<button class="tr-tcard tr-gcard" data-gid="' + esc(t.id) + '" style="' + colorVars(t) + '">'
      + '<span class="tr-tc-ico">' + esc(t.i) + '</span><b>' + esc(t.vi) + '</b><small>' + esc(t.en) + '</small>'
      + '<span class="tr-tc-meta">' + badge(t) + '<em class="tr-badge">📘 Ngữ pháp</em></span></button>';
  }
  function renderGrammar() {
    var q = norm(GF.q).trim(), html = '';
    if (q) {
      // ưu tiên khớp nguyên cụm ("bi dong" → câu bị động), không có thì khớp từng từ
      var pool = G.topics.filter(function (t) { return grById[t.id]; });
      var hits = pool.filter(function (t) { return GINDEX[t.id].indexOf(q) >= 0; });
      if (!hits.length) hits = pool.filter(function (t) { return q.split(/\s+/).every(function (w) { return GINDEX[t.id].indexOf(w) >= 0; }); });
      html = hits.length ? '<div class="tr-grid">' + hits.map(grCard).join('') + '</div>'
        : '<div class="tr-empty">🔍 Không thấy chủ điểm phù hợp.<br>Thử từ khóa khác, ví dụ "bị động", "if" hoặc "B1".</div>';
    } else if (GF.lv === 'recent') {
      html = '<div class="tr-grid">' + grRecents().map(function (id) { return grCard(grById[id]); }).join('') + '</div>';
    } else {
      var l = grLevel[GF.lv] || G.levels[0] || { code: 'A1', vi: '', color: '#8b5cf6' };
      var items = G.topics.filter(function (t) { return grById[t.id] && t.lv === l.code; });
      html = '<div class="tr-group-h" style="--c:' + esc(l.color) + '"><span class="tr-gdot"></span>' + esc(l.code + ' · ' + l.vi) + ' <small>' + items.length + ' chủ điểm</small></div>'
        + '<div class="tr-g-note">Chọn một chủ điểm → ' + TEACHER + ' giải thích cách dùng, cấu trúc từng phần, lỗi hay gặp rồi luyện nói với bạn từng câu.</div>'
        + '<div class="tr-grid">' + items.map(grCard).join('') + '</div>';
    }
    $('trGList').innerHTML = html;
  }
  function openGrammar(lv) {
    ensureGrammar();
    GF.lv = grLevel[lv] ? lv : (GF.lv || grDefaultLv());
    renderGrammarTabs(); renderGrammar(); renderLevels();
    openSheet('trGrammar');
    $('trGList').scrollTop = 0;
  }
  function openGrammarDetail(id) {
    ensureGrammar();
    var t = grById[id]; if (!t) return;
    detailFrom = 'grammar';
    var l = grLevel[t.lv] || {};
    var h = '<div class="tr-grab" data-close></div>'
      + '<div class="tr-d-hero" style="' + colorVars(t) + '"><span class="tr-d-ico">' + esc(t.i) + '</span></div>'
      + '<div class="tr-d-cat" style="color:' + esc(t.color) + '">📘 Ngữ pháp · ' + esc(t.lv + ' ' + (l.vi || '')) + '</div>'
      + '<h3>' + esc(t.vi) + '</h3><div class="tr-d-en">' + esc(t.en) + '</div>'
      + '<div class="tr-badges"><em class="lv-' + esc(t.lv) + '">' + esc(t.lv + ' · ' + (l.vi || '')) + '</em><em>👩‍🏫 Giảng + luyện nói</em><em>⏱️ 10–20 phút</em></div>'
      + '<p class="tr-d-desc">' + esc(t.d) + '</p>'
      + (t.f ? '<div class="tr-d-sec">🧩 Cấu trúc</div><div class="tr-g-form">' + String(t.f).split('\n').map(esc).join('<br>') + '</div>' : '')
      + ((t.g || []).length ? '<div class="tr-d-sec">🎯 Bạn sẽ luyện</div><ul class="tr-d-goals">' + t.g.map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul>' : '')
      + ((t.p || []).length ? '<div class="tr-d-sec">💬 Câu ví dụ <small>· chạm để nghe</small></div>' + t.p.map(function (p, i) {
        return '<button class="tr-phrase" data-say="' + i + '"><span><b>' + esc(p[0]) + '</b><small>' + esc(p[1]) + '</small></span><i>🔊</i></button>';
      }).join('') : '')
      + ((t.m || []).length ? '<div class="tr-d-sec">⚠️ Lỗi người Việt hay mắc</div><ul class="tr-g-mis">' + t.m.map(function (m) {
        return '<li><s>' + esc(m[0]) + '</s><b>✓ ' + esc(m[1]) + '</b></li>';
      }).join('') + '</ul>' : '')
      + '<div class="tr-d-tip">💡 Trong cuộc gọi, ' + TEACHER + ' sẽ: hỏi khởi động → giải thích khi nào dùng → cấu trúc khẳng định / phủ định / câu hỏi → so sánh điểm dễ nhầm → cho bạn luyện từng câu và sửa lỗi → tóm tắt. Bạn có thể hỏi lại hoặc xin giải thích bằng tiếng Việt bất cứ lúc nào.</div>'
      + '<div class="tr-lvl-mini"></div>'
      + '<button class="tr-start" id="trDetailStart">📞 Học chủ điểm này với ' + TEACHER + '</button>';
    $('trDetailIn').innerHTML = h;
    renderLevels();
    $('trDetailIn').querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { speak(t.p[+b.dataset.say][0]); b.classList.add('said'); setTimeout(function () { b.classList.remove('said'); }, 900); }; });
    $('trDetailStart').onclick = function () { startCall(t); };
    openSheet('trDetail');
    $('trDetailIn').scrollTop = 0;
  }

  /* ---------- cuộc gọi Live ---------- */
  function payload(t) {
    if (!t || t.special) return null;
    if (t.gram) {
      return {
        id: t.id, title: t.en || t.vi, title_vi: t.vi, kind: 'grammar',
        teacher_role: '', learner_role: '', scene: '',
        structure: String(t.f || '').split('\n').join(' | '),
        goals: (t.g || []).slice(0, 4), phrases: (t.p || []).map(function (x) { return x[0]; }).slice(0, 6),
        mistakes: (t.m || []).map(function (x) { return x[0] + ' → ' + x[1]; }).slice(0, 4),
        level: t.lv || '', category: 'Grammar', custom: false
      };
    }
    var role = t.t === 'role' && t.r;
    var c = catById[t.c] || {};
    return {
      id: t.id, title: t.en || t.vi, title_vi: t.vi, kind: role ? 'roleplay' : 'talk',
      teacher_role: role ? role.t : '', learner_role: role ? role.l : '', scene: role ? (role.s || '') : '',
      goals: (t.g || []).slice(0, 4), phrases: (t.p || []).map(function (x) { return x[0]; }).slice(0, 6),
      level: t.lv || '', category: c.en || '', custom: !!t.custom
    };
  }
  function topicLabel(t) {
    if (!t) return '📖 Theo bài học hiện tại';
    return (t.i || '💬') + ' ' + t.vi;
  }
  function liveActive() { try { return typeof teacherLiveActive === 'function' && teacherLiveActive(); } catch (e) { return false; } }
  function liveClient() { try { return teacherLive; } catch (e) { return null; } }
  function translating() { try { return !!teacherTranscriber; } catch (e) { return false; } }

  function prepareCall(t) {
    current = t || null;
    turns = []; partialYou = ''; partialTeacher = ''; wasLive = false; speakingNow = false;
    $('trCallTopic').textContent = topicLabel(current);
    $('trTimer').textContent = '00:00';
    var fb = $('teacherFeedback'); if (fb) fb.innerHTML = '';
    var ph = current && !current.special && (current.p || []);
    $('trCallPhrasesWrap').classList.toggle('hide', !(ph && ph.length));
    $('trCallPhrases').innerHTML = (ph || []).map(function (p, i) { return '<button data-say="' + i + '" title="' + esc(p[1]) + '">' + esc(p[0]) + '</button>'; }).join('');
    $('trCallPhrases').querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { speak(ph[+b.dataset.say][0]); }; });
    setCallState('connecting');
    setStatus('Đang chuẩn bị ' + TEACHER + '…');
    renderTranscript();
  }
  async function startCall(t) {
    if (liveActive()) { show('call'); return; }
    closeAllSheets();
    if (view !== 'call') returnView = view;
    pendingTopic = t && !t.special ? t : null;
    pendingFocus = t && t.id === '__review' ? 'review' : '';
    if (pendingTopic && byId[pendingTopic.id]) pushRecent(pendingTopic.id);
    else if (pendingTopic && grById[pendingTopic.id]) grPushRecent(pendingTopic.id);
    prepareCall(t);
    show('call');
    try { await teacherToggleLive(); } catch (e) {}
    if (!liveActive() && callState !== 'ended') setCallState('ended');
  }
  function setStatus(text) { if ($('trCallStatus')) $('trCallStatus').textContent = text || ''; }
  function fmt(sec) { var m = Math.floor(sec / 60), s = sec % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function setCallState(state) {
    callState = state;
    var live = state === 'live', ended = state === 'ended';
    var halo = $('trHalo');
    halo.classList.toggle('connecting', state === 'connecting' || state === 'reconnecting');
    halo.classList.toggle('ended', ended);
    if (ended) halo.classList.remove('speaking');
    $('trControls').classList.toggle('hide', ended);
    $('trEnded').classList.toggle('hide', !ended);
    $('trCallBack').classList.toggle('hide', !ended);
    $('trMic').classList.toggle('hide', !live);
    $('trCtlMute').disabled = !live; $('trCtlSub').disabled = !live;
    var endLbl = $('trCtlEnd').querySelector('.tr-lbl');
    if (endLbl) endLbl.textContent = state === 'ending' ? 'Thoát ngay' : (state === 'connecting' ? 'Hủy' : 'Kết thúc');
    if (live && !timerId) {
      wasLive = true;
      timerStart = Date.now();
      timerId = setInterval(function () { $('trTimer').textContent = fmt(Math.floor((Date.now() - timerStart) / 1000)); }, 1000);
    }
    if (ended) {
      if (timerId) { clearInterval(timerId); timerId = 0; }
      partialYou = ''; partialTeacher = ''; renderTranscript();
      $('trAgain').classList.toggle('hide', !current);
      $('trBackHome').textContent = returnView === 'lesson' ? '📖 Về bài học' : '🏠 Phòng giáo viên';
      paintSub();
    }
  }
  function onButtons(state) {
    renderLevels();
    if (['connecting', 'live', 'reconnecting', 'ending'].indexOf(state) >= 0) {
      if (view !== 'call') {        // Live mở từ chỗ khác (vd. "Trả lời bằng giọng nói" trong bài học)
        returnView = view;
        if (callState === 'idle' || callState === 'ended') prepareCall(null);
        show('call');
      }
      setCallState(state);
    } else if (state === 'ended') {
      if (callState !== 'idle' && callState !== 'ended') {
        if (wasLive) LS.set(K_CALLS, LS.get(K_CALLS, 0) + 1);
        setCallState('ended');
        setStatus(wasLive ? 'Cuộc gọi đã kết thúc · ' + $('trTimer').textContent : 'Chưa kết nối được');
      }
      pendingTopic = null; pendingFocus = '';
    }
  }
  function onStatus(state, text) {
    if (state === 'ended' || state === 'idle') return;
    if (state === 'live') { setStatus(speakingNow ? TEACHER + ' đang nói…' : 'Đã kết nối · bạn cứ nói tự nhiên'); return; }
    if (text) setStatus(String(text).replace(/^[🟡🟠🟢🟣⚪]\s*/u, ''));
  }
  function onReady(l) { if (l && l.first_name) { LS.set(K_NAME, String(l.first_name).slice(0, 30)); } }
  function onSpeaking(on) {
    speakingNow = !!on;
    $('trHalo').classList.toggle('speaking', speakingNow);
    if (callState === 'live') setStatus(speakingNow ? TEACHER + ' đang nói…' : 'Đến lượt bạn · cứ nói tự nhiên');
  }
  function onLevel(v) {
    var x = Math.max(0, Math.min(1, Number(v) || 0));
    var bar = $('trMic') && $('trMic').firstChild; if (bar) bar.style.transform = 'scaleX(' + x.toFixed(2) + ')';
    var now = Date.now();
    if (x > 0.12 && !speakingNow && callState === 'live' && now - lastLevelAt > 600) { lastLevelAt = now; setStatus('Đang nghe bạn…'); }
  }
  function onPaused(p) {
    var b = $('trCtlMute');
    b.classList.toggle('on', !!p);
    b.querySelector('i').textContent = p ? '🔇' : '🎙️';
    b.querySelector('.tr-lbl').textContent = p ? 'Bật mic' : 'Tắt mic';
    if (callState === 'live') setStatus(p ? 'Mic đang tắt · bấm Bật mic để nói tiếp' : 'Đến lượt bạn · cứ nói tự nhiên');
  }
  function clean(s) { s = String(s || '').trim(); return (s === '—' || s === 'Chưa bắt đầu trò chuyện Live.') ? '' : s; }
  function onSubtitle(you, teacher) {
    partialYou = clean(you); partialTeacher = clean(teacher);
    var last = turns[turns.length - 1];
    if (last && partialYou === last.u) partialYou = '';
    if (last && partialTeacher === last.t) partialTeacher = '';
    renderTranscript();
    paintSub();
  }
  function onTurn(user, teacher) {
    user = clean(user); teacher = clean(teacher);
    if (!user && !teacher) return;
    turns.push({ u: user, t: teacher }); turns = turns.slice(-40);
    partialYou = ''; partialTeacher = '';
    renderTranscript();
  }
  function onEnded() { /* tổng kết hiển thị trong #teacherFeedback (đã chuyển vào màn gọi) */ }
  function msg(cls, who, text) { return '<div class="tr-msg ' + cls + '"><small>' + who + '</small>' + esc(text) + '</div>'; }
  function renderTranscript() {
    var box = $('trTranscript'); if (!box) return;
    var h = '';
    turns.forEach(function (x) {
      if (x.u) h += msg('u', 'Bạn', x.u);
      if (x.t) h += msg('t', TEACHER, x.t);
    });
    if (partialYou) h += msg('u partial', 'Bạn', partialYou);
    if (partialTeacher) h += msg('t partial', TEACHER, partialTeacher);
    if (!h) {
      h = '<div class="tr-empty-tip">' + (callState === 'ended' ? 'Chưa có đoạn hội thoại nào.'
        : current && current.t === 'role' ? '🎭 ' + TEACHER + ' sẽ giới thiệu tình huống rồi vào vai. Hãy trả lời như đang ở đó thật!'
          : '🎧 Đeo tai nghe để nghe rõ hơn. Lời hai bên sẽ hiện ở đây.') + '</div>';
    }
    var stick = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    box.innerHTML = h;
    if (stick || partialYou || partialTeacher) box.scrollTop = box.scrollHeight;
  }
  function paintSub() {
    var on = translating();
    document.body.classList.toggle('tr-translating', on);
    var b = $('trCtlSub'); if (!b) return;
    b.classList.toggle('on', on);
    b.querySelector('.tr-lbl').textContent = on ? 'Tắt phụ đề' : 'Phụ đề Việt';
  }

  /* ---------- gắn sự kiện ---------- */
  function bind() {
    // đợt 18: ảnh tĩnh của vip.html (tab "Buổi học", tiêu đề trang) → ảnh của giáo viên đang chọn
    if (PERSONA.id !== 'lily') document.querySelectorAll('img[src*="lily_"],source[srcset*="lily_"]').forEach(function (el) {
      if (el.getAttribute('src')) el.setAttribute('src', el.getAttribute('src').replace(/lily_/g, PERSONA.id + '_'));
      if (el.getAttribute('srcset')) el.setAttribute('srcset', el.getAttribute('srcset').replace(/lily_/g, PERSONA.id + '_'));
    });
    paintAvatars();
    $('trOpenTopics').onclick = openPicker;
    if ($('trOpenGrammar')) $('trOpenGrammar').onclick = function () { openGrammar(); };
    $('trSeeAll').onclick = openPicker;
    $('trSuggest').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.more) openPicker(); else openDetail(b.dataset.id);
    });
    $('trResume').onclick = resumeLesson;
    // Chọn mức học: bảng trượt #trLevelSheet (nút A2…C1 + "Để giáo viên tự đánh giá" vẫn do vip.html xử lý)
    var lvSheet = $('trLevelSheet');
    if (lvSheet) {
      document.body.appendChild(lvSheet); // ra khỏi panel để luôn nổi trên cùng
      lvSheet.addEventListener('click', function (e) { if (e.target === lvSheet || e.target.closest('[data-close]')) closeSheet('trLevelSheet'); });
    }
    $('trOpenLevel').onclick = function () { if (lvSheet) openSheet('trLevelSheet'); };
    if (!$('trPicker')) document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && lvSheet && !lvSheet.hidden) closeSheet('trLevelSheet'); });
    // các nút bắt đầu bài học chữ → sang màn Buổi học (logic học vẫn do vip.html xử lý)
    ['teacherStart', 'teacherReview', 'teacherReset', 'teacherUpgrade'].forEach(function (id) { var b = $(id); if (b) b.addEventListener('click', function () { closeSheet('trLevelSheet'); show('lesson'); }); });
    document.querySelectorAll('[data-teacher-level]').forEach(function (b) { b.addEventListener('click', function () { closeSheet('trLevelSheet'); show('lesson'); }); });
    $('teacherLesson').addEventListener('click', lessonSay);
    $('teacherLesson').addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#trIntroGo') && $('teacherStart')) $('teacherStart').click(); });   // nút "Bắt đầu buổi học" ở màn giới thiệu
    $('teacherChoices').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('picked', x === b); });
    });
    document.querySelectorAll('[data-tr-home]').forEach(function (b) { b.onclick = function () { show('home'); }; });
    $('trCtlEnd').onclick = function () { $('teacherChatLive').click(); };
    $('trCtlSub').onclick = function () { $('teacherTranslate').click(); setTimeout(paintSub, 300); setTimeout(paintSub, 2500); };
    $('trCtlMute').onclick = function () { var c = liveClient(); if (!c || c.state !== 'live') return; if (c.paused) c.resumeMic(); else c.pause(); };
    $('trAgain').onclick = function () { if (current) startCall(current); };
    $('trOther').onclick = function () { callState = 'idle'; show(returnView === 'lesson' ? 'lesson' : 'home'); if (current && current.gram) openGrammar(current.lv); else openPicker(); };
    $('trBackHome').onclick = function () { callState = 'idle'; show(returnView === 'lesson' ? 'lesson' : 'home'); };
    $('trCallBack').onclick = function () { callState = 'idle'; show(returnView === 'lesson' ? 'lesson' : 'home'); };
    renderHome();
    // trang mở bằng ?topic=<id> (vd. từ thông báo / lối tắt) → mở thẳng thẻ chủ đề
    try { var q = new URLSearchParams(location.search).get('topic'); if (q && byId[q]) openDetail(q); } catch (e) {}
    // ?grammar=<id> → mở thẳng thẻ chủ điểm ngữ pháp; ?grammar=B1 → mở danh sách trình độ đó
    try {
      var gq = new URLSearchParams(location.search).get('grammar');
      if (gq && grById[gq]) openGrammarDetail(gq); else if (gq && grLevel[String(gq).toUpperCase()]) openGrammar(String(gq).toUpperCase());
    } catch (e) {}
  }

  window.TeacherRoom = {
    liveTopic: function () { return payload(pendingTopic); },
    liveFocus: function () { return pendingFocus; },
    onButtons: onButtons, onStatus: onStatus, onReady: onReady, onSpeaking: onSpeaking, onLevel: onLevel, onPaused: onPaused,
    onSubtitle: onSubtitle, onTurn: onTurn, onEnded: onEnded, onContext: onContext, onLessonStep: onLessonStep,
    onLessonData: onLessonData, onLessonError: onLessonError,
    back: back, renderLevels: renderLevels, open: openPicker, openTopic: openDetail, openGrammar: openGrammar, openGrammarTopic: openGrammarDetail, show: show, avatarSvg: avatarSvg
  };
  bind();
})();
