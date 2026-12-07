/* English AI Tutor – trang Luyện nói (07/12/2026 – đợt 24): Bài nói mới + Mô tả hình ảnh.
 *
 * Luồng học (theo nghiên cứu về nói theo nhiệm vụ): ① Chuẩn bị (lập ý trước khi nói) → ② Nói một mạch → nghe lại bản ghi trước khi gửi
 * → ③ Nhận xét có điểm theo 5 tiêu chí, lỗi cụ thể, câu mẫu để nói theo → nói lại cùng đề để thấy mình tiến bộ.
 * API: POST /api/practice/speaking/new {kind:'task'|'picture'} · /speaking/evaluate · /tts · GET /overview?skill=speaking
 *      GET /library · POST /open {id} · GET /review?id=  (đợt 24b: đề đã tạo + ảnh được giữ lại – nói lại đúng đề cũ / xem lại các lượt đã nói, không gọi AI soạn đề mới)
 * Màn: home → run (chuẩn bị + ghi âm + nghe lại) → result; nút Back lùi từng bước (result → home, run → home có hỏi nếu đang dở).
 */
(function () {
  'use strict';
  const EX = window.EX, PX = window.PX, esc = EX.esc, view = PX.view;
  const CRIT = [['grammar', 'Ngữ pháp'], ['vocabulary', 'Từ vựng'], ['pronunciation', 'Phát âm'], ['fluency', 'Lưu loát'], ['task', 'Đúng đề']];
  const HARD_MAX = 150;                 // giây: tự dừng ghi âm
  let ov = null;                        // /api/practice/overview?skill=speaking
  let S = null;                         // bài đang luyện: {kind, data, tries, prev, prepEnds}
  let rec = null;                       // bản ghi đang dở: {blob, mime, seconds, url}

  // Ảnh giáo viên người học đã chọn (Cô Lily / Thầy Leo, dùng chung với Gặp giáo viên) – đợt 23 yêu cầu dùng ảnh thay emoji
  function teacherImg() {
    try { const T = window.AppWebView && AppWebView.teacher && AppWebView.teacher.get(); if (T && T.img && T.img.still) return T.img.still; } catch (_) {}
    return 'lily_avatar.webp';
  }

  // ------------------------------------------------------------------ màn đầu
  async function home() {
    PX.screen('home', 'Luyện nói', 'Chuẩn bị · Nói · Nhận xét · Nói lại');
    PX.onBack(() => false);
    S = null; rec = null;
    view.innerHTML = '<div class="ex-load sm"><div class="ex-spin"></div></div>';
    const [o, lib] = await Promise.all([PX.api('GET', '/api/practice/overview?skill=speaking').catch(() => null), PX.libLoad()]);
    ov = o;
    if (PX.cur !== 'home') return;
    const st = (ov && ov.speaking) || { turns: 0, avg: 0, best: 0, recent: [] };
    const plan = (ov && ov.plan && ov.plan.speak) || { prep: 40, min: 30, max: 60 };
    const lv = (ov && ov.profile && ov.profile.level) || '';
    const recent = (st.recent || []).slice();
    const hist = recent.slice(0, 8).map((r) => ({
      icon: r.mode === 'picture' ? '🖼️' : '🎤', title: String(r.title || 'Bài nói').replace(/^Mô tả hình ảnh — /, 'Mô tả: '), sub: PX.ago(r.created_at) + ' · ' + PX.date(r.created_at),
      text: PX.num(r.score) + '/10', cls: PX.cls10(r.score),
    }));
    const kindIcon = (it) => (it.kind === 'picture' ? '🖼️' : '🎤');
    view.innerHTML = PX.keyBanner() +
      (lib ? PX.libResume(lib, { icon: kindIcon, cta: () => 'Nói ngay', line: (it) => (it.sub || '') + (it.level ? ' · ' + it.level : '') }) : '') +
      PX.hero({ has: st.turns > 0, value: st.avg, max: 10, label: PX.num(st.avg), sub: '/10', title: st.turns >= 5 ? 'Điểm nói trung bình' : 'Bạn đang bắt đầu rất tốt',
        stats: [[st.turns, 'lượt nói'], [PX.num(st.best), 'cao nhất'], [lv || '–', 'trình độ']], spark: recent.map((r) => r.score).reverse(), sparkMax: 10,
        emptyTitle: 'Bắt đầu lượt nói đầu tiên', emptyText: 'Chuẩn bị ít giây, nói 30–60 giây. AI nghe, chấm theo 5 tiêu chí, chỉ rõ từng lỗi và cho câu mẫu để bạn nói theo.' }) +
      '<div class="px-sec"><h3>Chọn kiểu luyện</h3></div>' +
      '<div class="px-modes">' +
      '<button class="px-mode" data-mode="task" style="--mk:var(--k-speak,#e0457b)"><span class="mi">🎤</span><b>Bài nói mới</b><small>AI ra đề theo trình độ ' + esc(lv || 'của bạn') + '. Chuẩn bị ' + plan.prep + ' giây, nói ' + plan.min + '–' + plan.max + ' giây.</small><span class="mgo">Bắt đầu ›</span></button>' +
      '<button class="px-mode" data-mode="picture" style="--mk:var(--k-write,#d97706)"><span class="mi">🖼️</span><b>Mô tả hình ảnh</b><small>Xem một bức tranh rồi mô tả: có gì, ai đang làm gì. Có từ vựng và mẫu câu gợi ý.</small><span class="mgo">Bắt đầu ›</span></button>' +
      '</div>' +
      '<div class="px-sec"><h3>Luyện sâu hơn</h3></div>' +
      '<button class="px-link" data-go="/webapp/vip?teacher=1"><span class="li ava"><img class="t-ico" src="' + esc(teacherImg()) + '" alt="" width="40" height="40"></span><span class="lt"><b>Gặp giáo viên</b><small>Nói chuyện trực tiếp bằng giọng nói, được sửa ngay khi nói</small></span><span class="lc">›</span></button>' +
      '<button class="px-link" data-go="/webapp/exam"><span class="li">🎓</span><span class="lt"><b>Luyện nói IELTS &amp; SAT</b><small>Đề Speaking theo cấu trúc kỳ thi, chấm theo Band</small></span><span class="lc">›</span></button>' +
      '<details class="px-box fold"><summary>Cách luyện nói hiệu quả</summary><div><ul class="px-ul"><li><b>Chuẩn bị 30–45 giây:</b> nghĩ 2–3 ý chính và vài từ khóa, không cần viết cả câu.</li><li><b>Nói một mạch:</b> đừng dừng lại sửa từng từ. Sai nhỏ không sao, nói trôi chảy mới quan trọng.</li><li><b>Nghe lại trước khi gửi:</b> tự nghe sẽ giúp bạn nhận ra chỗ ngập ngừng.</li><li><b>Nói lại lần 2:</b> áp dụng lỗi vừa được sửa. Điểm lần sau cao hơn là bạn đã tiến bộ.</li></ul></div></details>' +
      (lib ? '<div class="px-sec"><h3>Đề nói của bạn</h3><small>' + lib.length + ' đề</small></div>' + PX.libList(lib, { icon: kindIcon, empty: 'Chưa có đề nào. Chọn “Bài nói mới” hoặc “Mô tả hình ảnh” để bắt đầu.' })
        : '<div class="px-sec"><h3>Lượt nói gần đây</h3></div>' + PX.hist(hist, 'Chưa có lượt nói nào. Chọn “Bài nói mới” hoặc “Mô tả hình ảnh” để bắt đầu.'));
    PX.bindKeys(view);
    EX.qsa('[data-mode]', view).forEach((b) => { b.onclick = () => start(b.dataset.mode); });
    EX.qsa('[data-go]', view).forEach((b) => { b.onclick = () => PX.openPage(b.dataset.go); });
    if (lib) PX.libBind(view, lib, {
      resume: (it) => openItem(it),
      actions: (it) => it.state === 'done'
        ? [{ label: '🔁 Nói lại đề này', cls: 'pri', run: (x) => openItem(x) }, { label: '📄 Xem lại các lượt đã nói', cls: 'ghost', run: (x) => review(x) }]
        : [{ label: '🎤 Nói đề này', cls: 'pri', run: (x) => openItem(x) }],
    });
  }

  // ------------------------------------------------------------------ tạo đề
  async function start(kind) {
    const pic = kind === 'picture';
    PX.screen('run', pic ? 'Mô tả hình ảnh' : 'Bài nói mới', 'Đang chuẩn bị…');
    PX.onBack(leave);
    const b = PX.busy(pic ? 'Đang chuẩn bị bức tranh' : 'AI đang soạn đề nói', pic ? ['Chọn một cảnh phù hợp', 'Vẽ bức tranh bằng AI', 'Gợi ý từ vựng và mẫu câu'] : ['Chọn chủ đề hợp trình độ của bạn', 'Viết đề và các câu gợi ý', 'Chuẩn bị phòng luyện nói']);
    try {
      const data = await PX.api('POST', '/api/practice/speaking/new', { kind });
      b.stop();
      begin(data);
    } catch (e) { b.stop(); PX.fail(e, () => start(kind), 'Về Luyện nói', home); }
  }

  /** Vào phòng luyện với một đề (đề mới, hoặc đề cũ mở lại) – máy chủ đã mở sẵn phiên nói cho đề này. */
  function begin(data) {
    S = { kind: data.kind === 'picture' ? 'picture' : 'task', data, tries: 0, prev: null, best: null, prepEnds: Date.now() + ((data.plan && data.plan.prep) || 40) * 1000 };
    rec = null; run();
  }

  /** Nói lại một đề đã lưu (KHÔNG gọi AI soạn đề; ảnh dùng lại ảnh đã vẽ). */
  async function openItem(it) {
    const pic = it.kind === 'picture';
    PX.screen('run', pic ? 'Mô tả hình ảnh' : 'Bài nói mới', 'Đang mở đề…'); PX.onBack(leave);
    const b = PX.busy('Đang mở lại đề nói', pic ? ['Tải đề đã lưu', 'Tải bức tranh'] : ['Tải đề đã lưu', 'Chuẩn bị phòng luyện nói'], 'Không cần AI soạn đề mới, thường chỉ vài giây.');
    try {
      const data = await PX.libOpen(it.id, 'redo');
      b.stop();
      begin(data);
    } catch (e) { b.stop(); PX.fail(e, () => openItem(it), 'Về Luyện nói', home); }
  }

  /** Xem lại các lượt đã nói của một đề: bạn nói gì, câu đã sửa, nhận xét, câu luyện lại. */
  async function review(it) {
    PX.screen('run', 'Luyện nói', 'Đang mở kết quả…'); PX.onBack(() => { home(); return true; });
    const b = PX.busy('Đang mở kết quả', ['Tải các lượt nói đã lưu'], 'Chỉ mất một chút.');
    try {
      const j = await PX.libReview(it.review_id);
      b.stop();
      reviewScreen(j, it);
    } catch (e) { b.stop(); PX.fail(e, () => review(it), 'Về Luyện nói', home); }
  }
  function reviewScreen(j, it) {
    const pic = j.kind === 'picture', ch = j.challenge || {};
    PX.screen('result', 'Xem lại bài nói', pic ? 'Mô tả hình ảnh' : ch.title);
    PX.onBack(() => { home(); return true; });
    const task = pic
      ? '<div class="px-task"><div class="tt"><small>Mô tả hình ảnh · ' + esc(j.level) + '</small></div>' +
        (j.image_data ? '<img class="px-img" src="data:' + esc(j.image_mime || 'image/png') + ';base64,' + j.image_data + '" alt="Bức tranh đã mô tả">' : '') +
        '<p class="vi" style="margin-top:6px">' + esc(j.scene_vi || j.scene_en || '') + '</p></div>'
      : '<div class="px-task"><div class="tt"><small>Đề nói · ' + esc(j.level) + '</small>' + PX.spk(ch.prompt_en) + '</div><h2>' + esc(ch.title) + '</h2><p class="en">' + esc(ch.prompt_en) + '</p>' +
        (ch.prompt_vi ? '<details><summary>Xem tiếng Việt</summary><p class="vi">' + esc(ch.prompt_vi) + '</p></details>' : '') + '</div>';
    const n = j.turns.length;
    const turns = j.turns.map((t, k) => {
      const fb = t.feedback || {}, rows = [['Ngữ pháp', fb.grammar], ['Từ vựng', fb.vocabulary], ['Phát âm', fb.pronunciation], ['Lưu loát', fb.fluency]].filter((x) => x[1]);
      return '<details class="px-box fold px-turn"' + (k === 0 ? ' open' : '') + '><summary><span>Lần nói ' + (n - k) + ' <small>' + esc(PX.date(t.at)) + '</small></span><span class="ts ' + (t.score == null ? '' : PX.cls10(t.score)) + '">' + (t.score == null ? '–' : PX.num(t.score) + '/10') + '</span></summary><div>' +
        '<div class="px-lab">Bạn đã nói</div><p class="px-say">' + esc(t.transcript) + '</p>' +
        (t.corrected ? '<div class="px-lab">Câu đã sửa ' + PX.spk(t.corrected) + '</div><p class="px-say px-diff">' + PX.diff(t.transcript, t.corrected) + '</p>' : '') +
        (t.natural && t.natural !== t.corrected ? '<div class="px-lab">Cách nói tự nhiên hơn</div><p class="px-say">' + esc(t.natural) + ' ' + PX.spk(t.natural) + '</p>' : '') +
        (t.retry_sentence ? '<div class="px-lab">Câu để nói theo ' + PX.spk(t.retry_sentence) + '</div><p class="px-say">' + esc(t.retry_sentence) + '</p>' : '') +
        rows.map((x) => '<p><b>' + x[0] + ':</b> ' + esc(x[1]) + '</p>').join('') +
        (t.encouragement ? '<p class="muted small">' + esc(t.encouragement) + '</p>' : '') + '</div></details>';
    }).join('');
    view.innerHTML = task + '<div class="px-sec"><h3>Các lượt đã nói</h3><small>' + n + ' lượt · mới nhất ở trên</small></div>' + turns +
      '<div class="px-bar"><button class="ex-btn ghost" id="toHome">Về menu</button><button class="ex-btn pri" id="again">🔁 Nói lại đề này ›</button></div>' +
      '<p class="px-rv-note">Nói lại sẽ mở một lượt mới trên cùng đề, các lượt cũ vẫn được giữ.</p>';
    PX.bindSay(view);
    EX.$('toHome').onclick = () => home();
    EX.$('again').onclick = () => openItem({ id: it.id, kind: it.kind });
  }

  // ------------------------------------------------------------------ màn luyện (đề + ghi âm)
  function taskCard() {
    const d = S.data, ch = d.challenge;
    if (S.kind === 'picture') {
      const img = d.image_data ? '<img class="px-img" src="data:' + esc(d.image_mime || 'image/png') + ';base64,' + d.image_data + '" alt="Bức tranh cần mô tả">'
        : '<div class="px-img-ph"><div><b>🖼️ Hãy hình dung bức tranh này</b>' + esc(d.scene_vi) + '<br><small class="muted">' + esc(d.image_note || '') + '</small></div></div>';
      return '<div class="px-task"><div class="tt"><small>Mô tả hình ảnh · ' + esc(d.level) + '</small></div>' + img +
        '<p class="en">Describe the picture: what can you see, who is there and what are they doing?</p>' +
        '<p class="vi" style="margin-top:0">Hãy mô tả bức tranh bằng tiếng Anh: có những gì, ai đang làm gì, ở đâu.</p>' +
        (d.image_data ? '<details><summary>Xem mô tả bằng chữ (khi bí ý)</summary><p class="vi">' + esc(d.scene_vi) + '</p></details>' : '') +
        '<div class="px-lab">Từ gợi ý (bấm để nghe)</div><div class="px-chips">' + (d.vocab || []).map((v) => '<button class="px-chip" data-say="' + esc(v.word) + '">🔊 ' + esc(v.word) + ' <small>' + esc(v.meaning) + '</small></button>').join('') + '</div>' +
        '<div class="px-lab">Mẫu câu mở đầu</div><ul class="px-starters">' + (d.hints || []).map((h) => '<li>' + esc(h) + '</li>').join('') + '</ul></div>';
    }
    return '<div class="px-task"><div class="tt"><small>Đề nói · ' + esc(d.level) + '</small>' + PX.spk(ch.prompt_en) + '</div>' +
      '<h2>' + esc(ch.title) + '</h2><p class="en">' + esc(ch.prompt_en) + '</p>' +
      (ch.prompt_vi ? '<details><summary>Xem tiếng Việt</summary><p class="vi">' + esc(ch.prompt_vi) + '</p></details>' : '') +
      (ch.followups && ch.followups.length ? '<div class="px-lab">Gợi ý ý tưởng — hãy trả lời thêm</div><ul class="px-ul">' + ch.followups.map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul>' : '') +
      (ch.vocabulary && ch.vocabulary.length ? '<div class="px-lab">Từ / cụm nên dùng (bấm để nghe)</div><div class="px-chips">' + ch.vocabulary.map((w) => '<button class="px-chip" data-say="' + esc(w) + '">🔊 ' + esc(w) + '</button>').join('') + '</div>' : '') +
      (ch.grammar_focus ? '<div class="px-lab">Ngữ pháp nên thử</div><div class="px-chips"><span class="px-chip">' + esc(ch.grammar_focus) + '</span></div>' : '') + '</div>';
  }

  function run(opt) {
    opt = opt || {};
    const d = S.data, plan = d.plan || { prep: 40, min: 30, max: 60 };
    PX.screen('run', S.kind === 'picture' ? 'Mô tả hình ảnh' : 'Bài nói mới', S.tries ? 'Lần nói thứ ' + (S.tries + 1) : d.level + ' · nói ' + plan.min + '–' + plan.max + ' giây');
    PX.onBack(leave);
    const stage = rec ? 'review' : 'idle';
    view.innerHTML = PX.steps(['Chuẩn bị', 'Nói', 'Nhận xét'], rec ? 1 : 0) + taskCard() + '<div id="recBox"></div>';
    PX.bindSay(view);
    drawRec(stage, opt.error);
  }

  function goalHtml(secs) {
    const plan = S.data.plan, top = Math.max(plan.max * 1.3, plan.min + 10);
    const l = plan.min / top * 100, r = 100 - plan.max / top * 100;
    return '<div class="px-goal" id="goal"><div class="gb"><span class="gz" style="left:' + l.toFixed(1) + '%;right:' + r.toFixed(1) + '%"></span><span class="gf" id="goalF" style="width:' + Math.min(100, secs / top * 100).toFixed(1) + '%"></span></div><small><span>Mục tiêu ' + plan.min + '–' + plan.max + ' giây</span><span id="goalS">Hãy nói tiếp…</span></small></div>';
  }

  function drawRec(stage, error) {
    const box = EX.$('recBox'); if (!box) return;
    const plan = S.data.plan;
    if (stage === 'idle') {
      box.innerHTML = '<div class="px-rec"><div class="px-prep" id="prep"><span>⏳</span><span>Chuẩn bị</span><b id="prepT">' + PX.sec(plan.prep) + '</b><button class="ex-btn sm soft" id="prepGo">Nói ngay</button></div>' +
        '<button class="px-mic" id="mic" aria-label="Bắt đầu ghi âm">🎙️</button><p class="px-rec-h">Nghĩ 2–3 ý chính trong lúc chờ. Khi sẵn sàng, bấm micro rồi nói liền mạch, đừng dừng lại sửa từng từ.</p>' +
        (error ? '<p class="px-rec-h warnc"><b>' + esc(error) + '</b></p>' : '') + '</div>';
      const left = () => Math.max(0, Math.ceil((S.prepEnds - Date.now()) / 1000));
      if (left() > 0) EX.countdown(S.prepEnds, (s) => { const t = EX.$('prepT'); if (t) t.textContent = PX.sec(s); }, () => { const p = EX.$('prep'); if (p) p.innerHTML = '<span>✅</span><span>Hết giờ chuẩn bị — bấm micro khi bạn sẵn sàng.</span>'; });
      else { const p = EX.$('prep'); if (p) p.innerHTML = '<span>✅</span><span>Bấm micro khi bạn sẵn sàng.</span>'; }
      EX.$('prepGo').onclick = () => { S.prepEnds = 0; startRec(); };
      EX.$('mic').onclick = startRec;
    } else if (stage === 'rec') {
      box.innerHTML = '<div class="px-rec"><button class="px-mic on" id="mic" aria-label="Dừng ghi âm">⏹</button><div class="px-rec-t" id="recT">0:00</div>' +
        '<div class="px-meter" id="meter">' + '<i></i>'.repeat(24) + '</div>' + goalHtml(0) +
        '<p class="px-rec-h">Đang ghi âm… nói rõ ràng, tốc độ tự nhiên. Bấm ⏹ khi nói xong.</p><div class="ex-row"><button class="ex-btn ghost sm" id="recCancel">Hủy</button><button class="ex-btn pri" id="recDone">Xong, nghe lại</button></div></div>';
    } else {   // review
      const ok = rec.seconds >= 3;
      box.innerHTML = '<div class="px-rec"><div class="px-own"><b>Nghe lại bản ghi của bạn (' + PX.sec(rec.seconds) + ')</b><audio controls preload="metadata" src="' + rec.url + '"></audio></div>' +
        (rec.seconds < Math.max(8, S.data.plan.min / 2) ? '<p class="px-rec-h warnc">Bản ghi hơi ngắn so với mục tiêu ' + S.data.plan.min + '–' + S.data.plan.max + ' giây. Nói thêm ý sẽ được nhận xét đầy đủ hơn.</p>' : '<p class="px-rec-h">Nghe rõ chưa? Nếu ổn hãy gửi để AI chấm, hoặc ghi lại cho tốt hơn.</p>') +
        (error ? '<p class="px-rec-h warnc"><b>' + esc(error) + '</b></p>' : '') +
        '<div class="ex-row"><button class="ex-btn ghost" id="again">🎙️ Ghi lại</button><button class="ex-btn pri" id="send"' + (ok ? '' : ' disabled') + '>Gửi chấm điểm</button></div></div>';
      EX.$('again').onclick = () => { discardRec(); run(); };
      EX.$('send').onclick = submit;
    }
  }

  let R = null;
  async function startRec() {
    if (R) return;
    try {
      let auto = false;
      R = await PX.recorder({
        max: HARD_MAX,
        onTick: (s) => {
          const t = EX.$('recT'); if (t) t.textContent = PX.sec(s);
          const plan = S.data.plan, top = Math.max(plan.max * 1.3, plan.min + 10), f = EX.$('goalF'), gs = EX.$('goalS');
          if (f) f.style.width = Math.min(100, s / top * 100).toFixed(1) + '%';
          if (gs) gs.textContent = s < plan.min ? 'Nói thêm ' + Math.ceil(plan.min - s) + ' giây nữa' : s <= plan.max ? 'Đủ độ dài ✓' : 'Có thể kết thúc được rồi';
        },
        onLevel: (v) => { const m = EX.$('meter'); if (!m) return; const bars = m.children; for (let i = 0; i < bars.length; i++) { const k = Math.max(0.08, v * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + Date.now() / 160)))); bars[i].style.height = Math.round(k * 34) + 'px'; } },
        onAuto: () => { if (!auto) { auto = true; finishRec(); } },
      });
    } catch (e) { R = null; drawRec('idle', PX.msg(e)); return; }
    drawRec('rec');
    EX.$('mic').onclick = finishRec; EX.$('recDone').onclick = finishRec;
    EX.$('recCancel').onclick = () => { if (R) R.cancel(); R = null; run(); };
  }
  async function finishRec() {
    if (!R) return;
    const r = R; R = null;
    const out = await r.stop(); if (!out) return;
    discardRec();
    rec = { blob: out.blob, mime: out.mime, seconds: out.seconds, url: URL.createObjectURL(out.blob) };
    run();
  }
  function discardRec() { if (rec && rec.url) { try { URL.revokeObjectURL(rec.url); } catch (_) {} } rec = null; }

  async function submit() {
    if (!rec) return;
    const mine = rec;
    PX.screen('run', S.kind === 'picture' ? 'Mô tả hình ảnh' : 'Bài nói mới', 'Đang chấm…'); PX.onBack(leave);
    const b = PX.busy('AI đang nghe và chấm bài nói', ['Nhận dạng lời nói của bạn', 'Chấm ngữ pháp, từ vựng, phát âm, lưu loát', 'Soạn nhận xét và câu mẫu'], 'Thường mất 10–25 giây. Bản ghi của bạn vẫn còn nếu lỗi.');
    try {
      const audio = await EX.b64(mine.blob);
      const j = await PX.api('POST', '/api/practice/speaking/evaluate', { session_id: S.data.session_id, audio_data: audio, mime: mine.mime, seconds: mine.seconds });
      b.stop();
      S.tries++;
      result(j);
    } catch (e) {
      b.stop();
      if (e.status === 409) { discardRec(); PX.fail(e, null, 'Về Luyện nói', home); return; }   // phiên hết hiệu lực: phải bắt đầu đề mới
      run({ error: PX.msg(e) });      // lỗi mạng/AI: giữ nguyên bản ghi để gửi lại
    }
  }

  // ------------------------------------------------------------------ nhận xét
  function result(r) {
    const d = S.data, prev = S.prev;
    PX.screen('result', 'Nhận xét bài nói', S.kind === 'picture' ? 'Mô tả hình ảnh' : 'Bài nói mới');
    PX.onBack(() => { discardRec(); home(); return true; });
    discardRec();
    const words = S.kind === 'picture' ? (d.vocab || []).map((v) => v.word) : (d.challenge.vocabulary || []);
    const used = PX.usedWords(r.transcript, words);
    const score = r.score;
    const first = r.mistakes && r.mistakes[0];
    const focus = r.next_focus || (first ? 'Chú ý: ' + first.why : '');
    const wb = r.wpm_band || {}, wpm = r.wpm;
    const paceTxt = wpm == null ? 'Nói thêm để đo tốc độ.' : wpm < wb.low ? 'Hơi chậm so với mức thoải mái (' + wb.low + '–' + wb.high + '). Thử nói liền mạch hơn.' : wpm > wb.high ? 'Khá nhanh (mức thoải mái ' + wb.low + '–' + wb.high + '). Chậm lại để rõ từng từ.' : 'Tốc độ vừa phải, đúng khoảng ' + wb.low + '–' + wb.high + ' từ/phút.';
    const fb = r.feedback || {};
    const fbRows = [['Ngữ pháp', fb.grammar], ['Từ vựng', fb.vocabulary], ['Phát âm', fb.pronunciation], ['Lưu loát', fb.fluency]].filter((x) => x[1]);
    view.innerHTML = PX.steps(['Chuẩn bị', 'Nói', 'Nhận xét'], 3) +
      '<div class="px-res">' + EX.ring(score == null ? 0 : score, 10, PX.num(score), '/10', 112) +
      '<div class="px-res-r"><b>' + (score == null ? 'Đã chấm xong' : score >= 8 ? 'Rất tốt!' : score >= 6.5 ? 'Khá tốt' : score >= 5 ? 'Đang tiến bộ' : 'Cần luyện thêm') + (r.cefr ? '<span class="px-badge">' + esc(r.cefr) + '</span>' : '') + '</b>' +
      '<small>' + esc(r.encouragement || 'Mỗi lượt nói là một bước tiến.') + '</small>' + (prev != null && score != null ? PX.delta(score, prev) : '') + '</div></div>' +
      (r.highlights && r.highlights.length ? '<div class="px-box good"><h4>✅ Bạn làm tốt</h4><ul class="px-ul">' + r.highlights.map((h) => '<li>' + esc(h) + '</li>').join('') + '</ul></div>' : '') +
      (focus ? '<div class="px-box focus"><h4>🎯 Trọng tâm lần sau</h4><p>' + esc(focus) + '</p></div>' : '') +
      (Object.keys(r.scores || {}).length ? '<div class="px-box"><h4>Điểm theo tiêu chí</h4>' + PX.crit(r.scores, CRIT) + '</div>' : '') +
      '<div class="px-box"><h4>Nhịp nói</h4><div class="px-pace"><span><b>' + r.words + '</b>số từ</span><span><b>' + PX.sec(r.seconds) + '</b>thời lượng</span><span><b>' + (wpm == null ? '–' : wpm) + '</b>từ / phút</span></div><p class="muted small">' + esc(paceTxt) + '</p></div>' +
      '<div class="px-box"><h4>Bạn đã nói</h4><p class="px-say">' + PX.markErrors(r.transcript, (r.mistakes || []).map((m) => m.said)) + '</p>' +
      (words.length ? '<div class="px-lab">Từ gợi ý đã dùng: ' + used.length + '/' + words.length + '</div><div class="px-chips">' + words.map((w) => '<span class="px-chip' + (used.includes(w) ? ' used' : '') + '">' + esc(w) + '</span>').join('') + '</div>' : '') + '</div>' +
      (r.corrected ? '<div class="px-box"><h4>Câu đã sửa ' + PX.spk(r.corrected) + '</h4><p class="px-say px-diff">' + PX.diff(r.transcript, r.corrected) + '</p>' +
        (r.natural && r.natural !== r.corrected ? '<div class="px-lab">Cách nói tự nhiên hơn</div><p class="en px-say" style="margin:0">' + esc(r.natural) + ' ' + PX.spk(r.natural) + '</p>' : '') +
        '<p class="muted small">Mẹo: nghe câu mẫu rồi nói theo ngay (shadowing) để quen nhịp và âm.</p></div>' : '') +
      (r.mistakes && r.mistakes.length ? '<div class="px-box"><h4>Lỗi cần sửa</h4><div class="px-mis">' + r.mistakes.map((m) => '<div class="m"><div class="fx"><s>' + esc(m.said) + '</s><span class="ar">→</span><span class="ok">' + esc(m.fix) + '</span>' + (m.impact === 'blocks_meaning' ? '<span class="tag">ảnh hưởng nghĩa</span>' : '') + '</div>' + (m.why ? '<small>' + esc(m.why) + '</small>' : '') + '</div>').join('') + '</div>' +
        (r.memory && r.memory.recurring ? '<p class="muted small" style="margin-top:8px">🔁 Có lỗi bạn từng gặp trước đây — gia sư đã ghi nhớ để nhắc bạn ôn lại.</p>' : '') + '</div>' : '') +
      (r.pron && r.pron.length ? '<div class="px-box"><h4>Phát âm</h4><div class="px-mis">' + r.pron.map((p) => '<div class="m"><div class="fx"><b>' + esc(p.word) + '</b>' + PX.spk(p.word) + '</div><small>' + esc(p.issue) + (p.tip ? ' <b>Cách sửa:</b> ' + esc(p.tip) : '') + '</small></div>').join('') + '</div></div>' : '') +
      (fbRows.length ? '<details class="px-box fold"><summary>Nhận xét chi tiết</summary><div>' + fbRows.map((x) => '<p><b>' + x[0] + ':</b> ' + esc(x[1]) + '</p>').join('') + '</div></details>' : '') +
      '<div class="px-bar"><button class="ex-btn ghost" id="again">🔁 Nói lại</button><button class="ex-btn pri" id="next">' + (S.kind === 'picture' ? 'Bức tranh mới' : 'Đề mới') + ' ›</button></div>' +
      '<div class="ex-row" style="justify-content:center"><button class="lnk" id="toHome">Về menu Luyện nói</button></div>' +
      '<p class="ex-foot">Đã lưu lượt này vào Tiến độ. Tổng ' + (r.stats ? r.stats.turns : '') + ' lượt · TB ' + (r.stats ? PX.num(r.stats.avg) : '') + '/10.</p>';
    PX.bindSay(view);
    S.prev = score;
    EX.$('again').onclick = () => { rec = null; S.prepEnds = 0; run(); };
    EX.$('next').onclick = () => start(S.kind);
    EX.$('toHome').onclick = () => home();
  }

  // ------------------------------------------------------------------ Back: lùi từng bước
  function leave() {
    if (R) { R.cancel(); R = null; run(); return true; }                  // đang ghi âm → hủy ghi, về màn đề
    if (rec) { EX.confirm('Bỏ bản ghi này?', 'Bản ghi của bạn chưa được chấm. Thoát bây giờ sẽ mất bản ghi.', 'Bỏ và thoát', true).then((ok) => { if (ok) { discardRec(); home(); } }); return true; }
    discardRec(); home(); return true;
  }

  home();
})();
