/* English AI Tutor – trang Luyện viết (07/12/2026 – đợt 24).
 *
 * Luồng học: chọn dạng bài → AI ra đề (kèm yêu cầu, từ gợi ý, độ dài khuyến nghị theo trình độ) → viết (đếm từ, tự lưu bản nháp)
 * → nhận xét: điểm 5 tiêu chí, từng lỗi sai→đúng, bản gốc đánh dấu chỗ sửa, bản tự nhiên, bài mẫu → sửa lại bài của mình và xem điểm tiến bộ.
 * API: POST /api/practice/writing/new {mode} · /writing/submit {attempt_id,text} · GET /overview?skill=writing
 * Màn: home → run → result; Back lùi từng bước (run → home giữ bản nháp; result → home).
 */
(function () {
  'use strict';
  const EX = window.EX, PX = window.PX, esc = EX.esc, view = PX.view;
  const DRAFT_KEY = 'px_writing_draft_v1';
  const CRIT = [['task', 'Đúng đề'], ['grammar', 'Ngữ pháp'], ['vocabulary', 'Từ vựng'], ['structure', 'Bố cục'], ['spelling', 'Chính tả']];
  const MODES = [
    ['paragraph', '📝', 'Đoạn văn', 'Viết một đoạn mạch lạc về đời sống, trải nghiệm.', 'var(--k-write,#d97706)'],
    ['email', '📧', 'Email', 'Thư thân mật hoặc công việc, đúng giọng điệu.', 'var(--k-listen,#0e8fb3)'],
    ['opinion', '💭', 'Nêu quan điểm', 'Ý kiến + lý do + ví dụ + kết luận.', 'var(--k-speak,#e0457b)'],
    ['story', '📖', 'Kể chuyện', 'Kể chuyện ngắn có trình tự và chi tiết.', 'var(--k-quiz,#7c3aed)'],
    ['practical', '🧾', 'Viết thực tế', 'Yêu cầu, tin nhắn, đánh giá, kế hoạch.', 'var(--k-grammar,#4f46e5)'],
  ];
  let ov = null;
  let W = null;     // bài đang viết: {data, text, checks[], prev}
  let saveT = 0;

  // ------------------------------------------------------------------ bản nháp
  function loadDraft() { try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); return d && d.data && d.text && Date.now() - d.ts < 86400000 ? d : null; } catch (_) { return null; } }
  function saveDraft() { try { if (W && W.text && W.text.trim().length > 8) localStorage.setItem(DRAFT_KEY, JSON.stringify({ data: W.data, text: W.text, checks: W.checks, prev: W.prev, ts: Date.now() })); } catch (_) {} }
  function clearDraft() { clearTimeout(saveT); try { localStorage.removeItem(DRAFT_KEY); } catch (_) {} }

  // ------------------------------------------------------------------ màn đầu
  async function home() {
    PX.screen('home', 'Luyện viết', 'Viết · Nhận xét · Sửa lại');
    PX.onBack(() => false);
    W = null;
    view.innerHTML = '<div class="ex-load sm"><div class="ex-spin"></div></div>';
    try { ov = await PX.api('GET', '/api/practice/overview?skill=writing'); } catch (_) { ov = null; }
    if (PX.cur !== 'home') return;
    const st = (ov && ov.writing) || { completed: 0, avg: 0, best: 0, recent: [] };
    const lv = (ov && ov.profile && ov.profile.level) || '';
    const tg = (ov && ov.plan && ov.plan.write) || { min: 80, max: 130 };
    const recent = st.recent || [];
    const label = Object.fromEntries(MODES.map((m) => [m[0], m[2]]));
    const hist = recent.slice(0, 8).map((r) => ({ icon: (MODES.find((m) => m[0] === r.mode) || [0, '✍️'])[1], title: r.title || 'Bài viết', sub: (label[r.mode] || 'Bài viết') + ' · ' + PX.ago(r.created_at), text: PX.num(r.score) + '/10', cls: PX.cls10(r.score) }));
    const dr = loadDraft();
    view.innerHTML = PX.keyBanner() +
      (dr ? '<button class="px-link" id="resume" style="border-color:var(--pri-l)"><span class="li">✍️</span><span class="lt"><b>Tiếp tục bài viết dở</b><small>' + esc(dr.data.challenge.title) + ' · ' + EX.words(dr.text) + ' từ</small></span><span class="lc">›</span></button>' : '') +
      PX.hero({ has: st.completed > 0, value: st.avg, max: 10, label: PX.num(st.avg), sub: '/10', title: st.completed >= 5 ? 'Điểm viết trung bình' : 'Bạn đang bắt đầu rất tốt',
        stats: [[st.completed, 'bài đã chấm'], [PX.num(st.best), 'cao nhất'], [lv || '–', 'trình độ']], spark: recent.map((r) => r.score).reverse(), sparkMax: 10,
        emptyTitle: 'Viết bài đầu tiên', emptyText: 'Chọn dạng bài, viết ' + tg.min + '–' + tg.max + ' từ. AI chấm theo 5 tiêu chí, chỉ từng lỗi và cho bài mẫu để bạn sửa lại.' }) +
      '<div class="px-sec"><h3>Chọn dạng bài</h3><small>' + tg.min + '–' + tg.max + ' từ · trình độ ' + esc(lv || 'của bạn') + '</small></div>' +
      '<div class="px-modes">' + MODES.map((m, i) => '<button class="px-mode' + (i === 4 ? ' wide' : '') + '" data-mode="' + m[0] + '" style="--mk:' + m[4] + '"><span class="mi">' + m[1] + '</span><span class="mt"><b>' + m[2] + '</b><br><small>' + m[3] + '</small></span><span class="mgo">Viết ›</span></button>').join('') + '</div>' +
      '<details class="px-box fold"><summary>Cách viết để tiến bộ nhanh</summary><div><ul class="px-ul"><li><b>Lập dàn ý 1 phút:</b> mở – ý chính – kết. Viết theo từng yêu cầu của đề.</li><li><b>Viết trước, sửa sau:</b> đừng tra từ điển giữa chừng, hãy để AI chỉ lỗi.</li><li><b>Đọc kỹ chỗ đánh dấu sửa</b> rồi viết lại bài của mình. Điểm lần sau cao hơn là bạn đã tiến bộ.</li></ul></div></details>' +
      '<div class="px-sec"><h3>Bài viết gần đây</h3></div>' + PX.hist(hist, 'Chưa có bài viết nào. Chọn một dạng bài ở trên để bắt đầu.');
    PX.bindKeys(view);
    EX.qsa('[data-mode]', view).forEach((b) => { b.onclick = () => start(b.dataset.mode); });
    const rs = EX.$('resume'); if (rs) rs.onclick = () => { W = { data: dr.data, text: dr.text, checks: dr.checks || [], prev: dr.prev == null ? null : dr.prev }; run(); };
  }

  async function start(mode) {
    PX.screen('run', 'Luyện viết', 'Đang soạn đề…'); PX.onBack(leave);
    const b = PX.busy('AI đang ra đề viết', ['Chọn chủ đề hợp trình độ', 'Viết đề, yêu cầu và từ gợi ý'], 'Thường mất 10–30 giây.');
    try {
      const data = await PX.api('POST', '/api/practice/writing/new', { mode });
      b.stop();
      clearDraft();
      W = { data, text: '', checks: [], prev: null };
      run();
    } catch (e) { b.stop(); PX.fail(e, () => start(mode), 'Về Luyện viết', home); }
  }

  // ------------------------------------------------------------------ viết
  function run(error) {
    const d = W.data, ch = d.challenge;
    PX.screen('run', 'Luyện viết', d.mode_label + ' · ' + d.level);
    PX.onBack(leave);
    view.innerHTML = PX.steps(['Đọc đề', 'Viết', 'Nhận xét'], 1) +
      '<div class="px-task"><div class="tt"><small>' + esc(d.mode_label) + ' · ' + esc(d.level) + '</small>' + PX.spk(ch.prompt_en) + '</div><h2>' + esc(ch.title) + '</h2><p class="en">' + esc(ch.prompt_en) + '</p>' +
      (ch.prompt_vi ? '<details><summary>Xem tiếng Việt</summary><p class="vi">' + esc(ch.prompt_vi) + '</p></details>' : '') +
      (ch.requirements && ch.requirements.length ? '<div class="px-lab">Yêu cầu của đề (tự đánh dấu khi đã viết)</div><ul class="px-req">' + ch.requirements.map((r, i) => '<li><input type="checkbox" id="rq' + i + '" data-rq="' + i + '"' + (W.checks[i] ? ' checked' : '') + '><label for="rq' + i + '">' + esc(r) + '</label></li>').join('') + '</ul>' : '') +
      (ch.vocabulary && ch.vocabulary.length ? '<div class="px-lab">Từ / cụm gợi ý (chạm để chèn vào bài)</div><div class="px-chips">' + ch.vocabulary.map((w) => '<button class="px-chip" data-ins="' + esc(w) + '">+ ' + esc(w) + '</button>').join('') + '</div>' : '') +
      (ch.grammar_focus ? '<div class="px-lab">Ngữ pháp nên thử</div><div class="px-chips"><span class="px-chip">' + esc(ch.grammar_focus) + '</span></div>' : '') + '</div>' +
      (error ? '<div class="px-box warn"><b>' + esc(error) + '</b><p class="muted small">Bài viết của bạn vẫn còn nguyên. Bấm “Chấm bài” để thử lại.</p></div>' : '') +
      (W.prev != null ? '<div class="px-box focus"><p style="margin:0">Bạn đang <b>sửa lại bài</b> (lần trước ' + PX.num(W.prev) + '/10). Chú ý các chỗ đã bị đánh dấu ở nhận xét trước.</p></div>' : '') +
      '<div class="px-ed"><textarea id="ta" placeholder="Viết bài của bạn bằng tiếng Anh ở đây…" spellcheck="false" autocomplete="off" autocapitalize="sentences" aria-label="Bài viết"></textarea>' +
      '<div class="em"><span><b id="wc">0</b> từ · mục tiêu ' + d.target.min + '–' + d.target.max + '</span>' + EX.bar(0) + '<span class="st" id="st"></span></div></div>' +
      '<div class="px-draft" id="draftNote"></div>' +
      '<div class="px-bar"><button class="ex-btn ghost" id="other">Đề khác</button><button class="ex-btn pri" id="send">Chấm bài</button></div>';
    PX.bindSay(view);
    const ta = EX.$('ta'); ta.value = W.text;
    const sync = () => {
      W.text = ta.value;
      const n = EX.words(W.text), t = d.target, bar = EX.qs('.em .ex-bar i', view), st = EX.$('st');
      EX.$('wc').textContent = n;
      bar.style.width = Math.min(100, n / t.max * 100) + '%';
      st.className = 'st ' + (n >= t.min && n <= t.max * 1.25 ? 'ok' : n < t.min ? 'low' : 'hi');
      st.textContent = n === 0 ? '' : n < t.min ? 'Viết thêm ~' + (t.min - n) : n <= t.max * 1.25 ? 'Đủ độ dài ✓' : 'Hơi dài';
      clearTimeout(saveT); saveT = setTimeout(() => { saveDraft(); const dn = EX.$('draftNote'); if (dn && W.text.trim().length > 8) dn.textContent = 'Đã lưu bản nháp'; }, 700);
    };
    ta.oninput = sync; sync();
    EX.qsa('[data-rq]', view).forEach((c) => { c.onchange = () => { W.checks[Number(c.dataset.rq)] = c.checked; saveDraft(); }; });
    EX.qsa('[data-ins]', view).forEach((b) => { b.onclick = () => { const s = ta.selectionStart == null ? ta.value.length : ta.selectionStart, e = ta.selectionEnd == null ? s : ta.selectionEnd; const w = b.dataset.ins; ta.value = ta.value.slice(0, s) + w + ' ' + ta.value.slice(e); ta.focus(); ta.selectionStart = ta.selectionEnd = s + w.length + 1; sync(); }; });
    EX.$('send').onclick = submit;
    EX.$('other').onclick = async () => {
      if (W.text.trim().length > 15 && !(await EX.confirm('Đổi sang đề khác?', 'Bài đang viết sẽ không được chấm. Bạn muốn bỏ bài này?', 'Đổi đề', true))) return;
      clearDraft(); start(W.data.mode);
    };
  }

  async function submit() {
    const d = W.data, text = W.text.trim(), n = EX.words(text);
    if (n < 8) { EX.toast('Hãy viết thêm ít nhất vài câu để AI chấm nhé.', 'err'); return; }
    saveDraft();
    PX.screen('run', 'Luyện viết', 'Đang chấm…'); PX.onBack(leave);
    const b = PX.busy('AI đang chấm bài viết', ['Đọc và hiểu bài của bạn', 'Tìm lỗi ngữ pháp, từ vựng, chính tả', 'Chấm điểm và soạn bài mẫu'], 'Thường mất 15–40 giây. Bài viết của bạn được giữ nếu lỗi.');
    try {
      const j = await PX.api('POST', '/api/practice/writing/submit', { attempt_id: d.attempt_id, text });
      b.stop();
      clearDraft();
      result(j, text);
    } catch (e) {
      b.stop();
      if (e.status === 404) { PX.fail(e, null, 'Về Luyện viết', home); return; }
      run(PX.msg(e));
    }
  }

  // ------------------------------------------------------------------ nhận xét
  function result(j, text) {
    const d = W.data;
    PX.screen('result', 'Nhận xét bài viết', d.mode_label + ' · ' + d.level);
    PX.onBack(() => { home(); return true; });
    const f = j.feedback || {};
    const fbRows = [['Ngữ pháp', f.grammar], ['Từ vựng', f.vocabulary], ['Bố cục & liên kết', f.structure], ['Giọng điệu / văn phong', f.style], ['Chính tả & dấu câu', f.spelling]].filter((x) => x[1]);
    const lenNote = j.words < d.target.min ? 'Bài hơi ngắn (' + j.words + ' từ; nên ' + d.target.min + '–' + d.target.max + ').' : j.words > d.target.max * 1.25 ? 'Bài khá dài (' + j.words + ' từ).' : 'Độ dài phù hợp (' + j.words + ' từ).';
    view.innerHTML = PX.steps(['Đọc đề', 'Viết', 'Nhận xét'], 3) +
      '<div class="px-res">' + EX.ring(j.score, 10, PX.num(j.score), '/10', 112) +
      '<div class="px-res-r"><b>' + (j.score >= 8 ? 'Bài viết rất tốt!' : j.score >= 6.5 ? 'Khá tốt' : j.score >= 5 ? 'Đang tiến bộ' : 'Cần luyện thêm') + (j.cefr ? '<span class="px-badge">' + esc(j.cefr) + '</span>' : '') + '</b>' +
      '<small>' + esc(lenNote) + '</small>' + (j.previous != null ? PX.delta(j.score, j.previous) : '') + '</div></div>' +
      (j.strengths ? '<div class="px-box good"><h4>✅ Điểm mạnh</h4><p>' + EX.nl(j.strengths) + '</p></div>' : '') +
      (j.improvements ? '<div class="px-box focus"><h4>🎯 Cần cải thiện trước</h4><p>' + EX.nl(j.improvements) + '</p></div>' : '') +
      (Object.keys(j.criteria || {}).length ? '<div class="px-box"><h4>Điểm theo tiêu chí</h4>' + PX.crit(j.criteria, CRIT) + '</div>' : '') +
      (j.corrected ? '<div class="px-box"><h4>Bài của bạn — chỗ đã sửa</h4><p class="px-say px-diff">' + PX.diff(text, j.corrected) + '</p><p class="muted small"><del style="text-decoration:line-through">gạch đỏ</del> = bị sửa/bỏ · <ins style="text-decoration:none;font-weight:700;color:var(--ok-t)">xanh</ins> = thêm/thay bằng.</p></div>' : '') +
      (j.errors && j.errors.length ? '<div class="px-box"><h4>Lỗi cần nhớ</h4><div class="px-mis">' + j.errors.map((e) => '<div class="m"><div class="fx"><s>' + esc(e.wrong) + '</s><span class="ar">→</span><span class="ok">' + esc(e.right) + '</span>' + (e.type ? '<span class="tag">' + esc(e.type) + '</span>' : '') + '</div>' + (e.why ? '<small>' + esc(e.why) + '</small>' : '') + '</div>').join('') + '</div><p class="muted small" style="margin-top:8px">Các lỗi này đã được lưu để gia sư ôn lại với bạn sau.</p></div>' : '') +
      (j.natural ? '<div class="px-box"><h4>Cách viết tự nhiên hơn ' + PX.spk(j.natural.slice(0, 500)) + '</h4><p class="px-say">' + EX.nl(j.natural) + '</p></div>' : '') +
      (j.model_answer ? '<details class="px-box fold"><summary>Xem bài mẫu</summary><div><p class="px-say">' + EX.nl(j.model_answer) + '</p><p class="muted small">Đọc bài mẫu để học cách mở bài, nối ý và chọn từ — đừng chép nguyên văn.</p></div></details>' : '') +
      (fbRows.length ? '<details class="px-box fold"><summary>Nhận xét chi tiết</summary><div>' + fbRows.map((x) => '<p><b>' + x[0] + ':</b> ' + esc(x[1]) + '</p>').join('') + '</div></details>' : '') +
      (j.next_task ? '<div class="px-box focus"><h4>🔁 Thử thách tiếp theo</h4><p>' + esc(j.next_task) + '</p></div>' : '') +
      '<div class="px-bar"><button class="ex-btn ghost" id="redo">✏️ Sửa lại bài</button><button class="ex-btn pri" id="next">Đề mới ›</button></div>' +
      '<div class="ex-row" style="justify-content:center"><button class="lnk" id="toHome">Về menu Luyện viết</button></div>' +
      '<p class="ex-foot">Đã lưu vào Tiến độ. Tổng ' + (j.stats ? j.stats.completed : '') + ' bài · TB ' + (j.stats ? PX.num(j.stats.avg) : '') + '/10.</p>';
    PX.bindSay(view);
    EX.$('redo').onclick = () => { W.data.attempt_id = j.attempt_id; W.text = text; W.prev = j.score; run(); };
    EX.$('next').onclick = () => start(W.data.mode);
    EX.$('toHome').onclick = () => home();
  }

  // ------------------------------------------------------------------ Back
  function leave() {
    if (W && W.text && W.text.trim().length > 8) { saveDraft(); EX.toast('Đã lưu bản nháp — bạn có thể tiếp tục sau.'); }
    home(); return true;
  }

  home();
})();
