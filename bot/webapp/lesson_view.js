/* Trình bày một bài học AI theo lộ trình từng bước (dùng chung cho Bài học AI và Xưởng tạo bài).
 * - Mỗi phần là một thẻ đánh số, mở/đóng được, có nút "Xong phần này" và thanh tiến độ lưu trên máy.
 * - Hướng dẫn tiếng Việt lấy từ VipLessonCore.lessonGuide(): mỗi bài một cách dạy khác nhau.
 * - Hội thoại dạng bong bóng chat, bấm để nghe; từ vựng dạng thẻ có chế độ che nghĩa; quiz chấm điểm ngay.
 * API: LessonView.render(el, lesson, opts) · LessonView.setImage(url, note, opts) · LessonView.setAudio(kind, url, note, opts)
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var state = { key: '', lesson: null, opts: {}, steps: [], done: {} };

  function s(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  function esc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function txt(v) { if (v && typeof v === 'object') return s(v.question || v.prompt || v.text || v.option || v.title || ''); return s(v); }
  function ls(fn, fb) { try { return fn(); } catch (e) { return fb; } }
  function $(id) { return doc.getElementById(id); }

  // ------------------------------------------------------------ đọc to (Web Speech → TTS native trên Android)
  function speak(text, lang) {
    text = s(text); if (!text) return;
    try {
      var synth = root.speechSynthesis; if (!synth) return;
      synth.cancel();
      var u = new root.SpeechSynthesisUtterance(text); u.lang = lang || 'en-US'; u.rate = 0.92;
      var vs = (synth.getVoices && synth.getVoices()) || [];
      var v = vs.filter(function (x) { return x && String(x.lang || '').toLowerCase().indexOf((lang || 'en-US').slice(0, 2).toLowerCase()) === 0; })[0];
      if (v) u.voice = v;
      synth.speak(u);
    } catch (e) {}
  }
  function sayBtn(text, lang) { return s(text) ? '<button type="button" class="lv-say" data-say="' + esc(text) + '"' + (lang ? ' data-lang="' + esc(lang) + '"' : '') + ' aria-label="Nghe">🔊</button>' : ''; }

  // ------------------------------------------------------------ tiến độ
  function loadDone() { state.done = ls(function () { return JSON.parse(localStorage.getItem('lv_done_' + state.key) || '{}') || {}; }, {}); }
  function saveDone() { ls(function () { localStorage.setItem('lv_done_' + state.key, JSON.stringify(state.done)); }); }
  function updateProgress() {
    var n = state.steps.length, d = state.steps.filter(function (st) { return state.done[st.id]; }).length;
    var pct = n ? Math.round(d * 100 / n) : 0;
    if (state.key) ls(function () { localStorage.setItem('lv_prog_' + state.key, JSON.stringify({ d: d, n: n, t: Date.now() })); });
    var t = $('lvPct'); if (t) t.textContent = d + '/' + n;
    var bar = $('lvBar'); if (bar) bar.style.width = pct + '%';
    var msg = $('lvProgMsg');
    if (msg) msg.textContent = !d ? 'Bắt đầu từ phần 1, làm xong phần nào bấm “Xong phần này”.' : d >= n ? '🎉 Bạn đã hoàn thành cả bài! Hẹn ôn lại theo lịch bên dưới.' : 'Còn ' + (n - d) + ' phần nữa là xong bài.';
    state.steps.forEach(function (st) {
      var sec = $('lv-s-' + st.id), chip = doc.querySelector('.lv-nav [data-go="' + st.id + '"]');
      if (sec) sec.classList.toggle('done', !!state.done[st.id]);
      if (chip) chip.classList.toggle('done', !!state.done[st.id]);
      var b = sec && sec.querySelector('.lv-done');
      if (b) b.textContent = state.done[st.id] ? '↺ Đánh dấu chưa xong' : (st === state.steps[n - 1] ? '🏁 Hoàn thành bài học' : '✓ Xong phần này · Sang phần tiếp');
    });
  }
  function openStep(id, scroll) {
    var sec = $('lv-s-' + id); if (!sec) return;
    sec.classList.add('open');
    var h = sec.querySelector('.lv-step-head'); if (h) h.setAttribute('aria-expanded', 'true');
    markNav(id);
    if (scroll) setTimeout(function () { try { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { sec.scrollIntoView(); } }, 60);
  }
  function markNav(id) {
    doc.querySelectorAll('.lv-nav [data-go]').forEach(function (c) {
      var on = c.dataset.go === id; c.classList.toggle('on', on);
      if (on && c.parentElement) { var p = c.parentElement, x = c.offsetLeft - (p.clientWidth - c.offsetWidth) / 2; try { p.scrollTo({ left: Math.max(0, x), behavior: 'smooth' }); } catch (e) { p.scrollLeft = x; } }
    });
  }
  var navTimer = null, navCur = '';
  function onScroll() {
    if (navTimer) return;
    navTimer = setTimeout(function () {
      navTimer = null;
      var cur = '';
      state.steps.forEach(function (st) { var el = $('lv-s-' + st.id); if (el && el.getBoundingClientRect().top < 90) cur = st.id; });
      cur = cur || (state.steps[0] && state.steps[0].id) || '';
      if (cur && cur !== navCur) { navCur = cur; markNav(cur); }
    }, 120);
  }
  if (root.addEventListener) root.addEventListener('scroll', onScroll, { passive: true });
  function toggleStep(id) {
    var sec = $('lv-s-' + id); if (!sec) return;
    if (sec.classList.contains('open')) { sec.classList.remove('open'); sec.querySelector('.lv-step-head').setAttribute('aria-expanded', 'false'); }
    else openStep(id, false);
  }

  // ------------------------------------------------------------ các phần của bài
  function block(title, inner, cls) { return inner ? '<div class="lv-block' + (cls ? ' ' + cls : '') + '">' + (title ? '<div class="lv-label">' + title + '</div>' : '') + inner + '</div>' : ''; }
  function list(items, fn) { items = arr(items).filter(function (x) { return txt(x); }); return items.length ? '<ul class="lv-list">' + items.map(function (x, i) { return '<li>' + (fn ? fn(x, i) : esc(txt(x))) + '</li>'; }).join('') + '</ul>' : ''; }
  function reveal(label, inner) { return inner ? '<details class="lv-reveal"><summary>' + label + '</summary><div class="lv-reveal-body">' + inner + '</div></details>' : ''; }
  function audioSlot(kind, title, hint) {
    return '<div class="lv-audio" id="lvAudioBox-' + kind + '"><div class="lv-audio-head"><span class="lv-audio-ico">' + (kind === 'vi' ? '🇻🇳' : '🇬🇧') + '</span><div><b>' + title + '</b><small>' + hint + '</small></div></div>'
      + '<audio id="lvAudio-' + kind + '" controls preload="none" hidden></audio><div class="lv-audio-status" id="lvAudioStatus-' + kind + '">⏳ Đang chuẩn bị audio...</div>'
      + '<button type="button" class="lv-btn lv-btn-soft" id="lvRetryAudio-' + kind + '" hidden>🔊 Tạo lại audio</button></div>';
  }

  function secGuide(L) {
    var Core = root.VipLessonCore, g = Core && Core.lessonGuide ? Core.lessonGuide(L) : null;
    var h = '';
    if (s(L.introduction_vi) || s(L.introduction_en)) {
      h += '<div class="lv-intro">' + (s(L.introduction_vi) ? '<p>' + esc(L.introduction_vi) + '</p>' : '') + (s(L.introduction_en) ? reveal('🇬🇧 Đọc giới thiệu bằng tiếng Anh', '<p lang="en">' + esc(L.introduction_en) + '</p>') : '') + '</div>';
    }
    var obj_ = arr(L.learning_objectives).filter(function (x) { return txt(x); });
    if (obj_.length) h += block('🎯 Học xong bài này bạn sẽ', list(obj_));
    var pp = obj(L.personal_plan);
    if (s(pp.objective) || s(pp.why_vi) || arr(pp.recall_items).length) {
      var p = '';
      if (s(pp.objective)) p += '<p><b>Mục tiêu:</b> ' + esc(pp.objective) + '</p>';
      if (s(pp.why_vi)) p += '<p><b>Vì sao:</b> ' + esc(pp.why_vi) + '</p>';
      if (arr(pp.new_knowledge).length) p += '<p><b>Kiến thức mới:</b></p>' + list(pp.new_knowledge);
      if (arr(pp.recall_items).length) p += '<p><b>Tự nhớ lại trước (đừng xem đáp án):</b></p>' + list(pp.recall_items);
      if (s(pp.recall_exercise)) p += '<p><b>Bài nhớ lại:</b> ' + esc(pp.recall_exercise) + '</p>';
      if (s(pp.speaking_task)) p += '<p><b>Nhiệm vụ nói:</b> ' + esc(pp.speaking_task) + '</p>';
      if (s(pp.completion_criterion_vi || pp.completion_criterion)) p += '<p><b>Hoàn thành khi:</b> ' + esc(pp.completion_criterion_vi || pp.completion_criterion) + '</p>';
      h += block('🧭 Dành riêng cho bạn', p, 'lv-personal');
    }
    if (g) {
      h += '<div class="lv-coach"><div class="lv-coach-badge"><span>' + esc(g.icon || '🧭') + '</span>' + esc(g.approach) + (g.source === 'ai' ? '<em>soạn riêng cho bài này</em>' : '') + '</div>'
        + (g.hook ? '<p class="lv-coach-hook">' + esc(g.hook) + '</p>' : '')
        + (g.steps.length ? '<ol class="lv-timeline">' + g.steps.map(function (st) { return '<li>' + (st.title ? '<b>' + esc(st.title) + '</b>' : '') + '<span>' + esc(st.action) + '</span></li>'; }).join('') + '</ol>' : '')
        + (g.coach ? '<div class="lv-coach-say"><span>💬</span><p>' + esc(g.coach) + '</p></div>' : '')
        + (g.challenge ? '<div class="lv-challenge"><b>🏁 Thử thách cuối bài</b><p>' + esc(g.challenge) + '</p></div>' : '')
        + '</div>';
    }
    h += audioSlot('vi', 'Nghe hướng dẫn bằng giọng nói', 'Lời dẫn tiếng Việt cho bài này');
    return h;
  }

  function secDialogue(L) {
    var sits = arr(L.situations).filter(function (x) { return x && typeof x === 'object'; });
    if (!sits.length && arr(L.dialogue).length) sits = [{ title: '', dialogue: L.dialogue }];
    var speakers = [];
    var h = audioSlot('en', 'Audio hội thoại tiếng Anh', 'Nghe trọn các đoạn hội thoại của bài');
    h += '<div class="lv-tools"><label class="lv-switch"><input type="checkbox" id="lvHideLines"><span></span>Che lời thoại để luyện nghe</label><small>Bấm vào câu bất kỳ để nghe lại</small></div>';
    sits.forEach(function (st, i) {
      var turns = arr(st.dialogue).filter(function (t) { return t && s(t.text); });
      h += '<div class="lv-scene">' + (s(st.title) || sits.length > 1 ? '<div class="lv-scene-title"><span>Cảnh ' + (i + 1) + '</span>' + esc(st.title) + '</div>' : '')
        + (s(st.context_vi) ? '<p class="lv-scene-ctx">' + esc(st.context_vi) + '</p>' : '')
        + (s(st.context_en) ? '<p class="lv-scene-ctx en" lang="en">' + esc(st.context_en) + '</p>' : '')
        + '<div class="lv-chat">' + turns.map(function (t) {
          var sp = s(t.speaker); if (sp && speakers.indexOf(sp) < 0) speakers.push(sp);
          var side = speakers.indexOf(sp) % 2 ? 'r' : 'l';
          return '<button type="button" class="lv-bubble ' + side + '" data-say="' + esc(t.text) + '"><small>' + esc(sp || '…') + '</small><span lang="en">' + esc(t.text) + '</span></button>';
        }).join('') + '</div></div>';
    });
    return h;
  }

  function secVocab(L) {
    var v = arr(L.vocabulary).filter(function (x) { return x && s(x.word); });
    if (!v.length) return '';
    return '<div class="lv-tools"><label class="lv-switch"><input type="checkbox" id="lvHideMeaning"><span></span>Che nghĩa để tự kiểm tra</label><small>' + v.length + ' từ</small></div>'
      + '<div class="lv-cards">' + v.map(function (w) {
        return '<div class="lv-word"><div class="lv-word-top"><div><b lang="en">' + esc(w.word) + '</b>' + (s(w.pronunciation) ? '<i>' + esc(w.pronunciation) + '</i>' : '') + '</div>' + sayBtn(w.word) + '</div>'
          + '<div class="lv-mean" tabindex="0">' + (s(w.meaning_vi) ? '<p>' + esc(w.meaning_vi) + '</p>' : '') + (s(w.meaning_en) ? '<p class="en" lang="en">' + esc(w.meaning_en) + '</p>' : '') + '</div>'
          + (s(w.example) ? '<div class="lv-ex"><span lang="en">' + esc(w.example) + '</span>' + sayBtn(w.example) + '</div>' : '')
          + (s(w.common_mistake) ? '<div class="lv-warn">⚠️ ' + esc(w.common_mistake) + '</div>' : '') + '</div>';
      }).join('') + '</div>';
  }

  function secGrammar(L) {
    var gp = L.grammar_point;
    if (!gp) return '';
    if (typeof gp !== 'object') return '<p>' + esc(gp) + '</p>';
    var h = (s(gp.title) ? '<div class="lv-gtitle">' + esc(gp.title) + '</div>' : '')
      + (s(gp.structure) ? '<div class="lv-formula" lang="en">' + esc(gp.structure) + '</div>' : '')
      + (s(gp.explanation_vi) ? '<p>' + esc(gp.explanation_vi) + '</p>' : '')
      + reveal('🇬🇧 Giải thích bằng tiếng Anh', s(gp.explanation_en) ? '<p lang="en">' + esc(gp.explanation_en) + '</p>' : '');
    var ex = arr(gp.examples).filter(function (x) { return txt(x); });
    if (ex.length) h += block('Ví dụ', '<div class="lv-lines">' + ex.map(function (x) { return '<div class="lv-line"><span lang="en">' + esc(txt(x)) + '</span>' + sayBtn(txt(x)) + '</div>'; }).join('') + '</div>');
    if (s(gp.common_mistake)) h += '<div class="lv-warn">⚠️ ' + esc(gp.common_mistake) + '</div>';
    return h;
  }

  function secPron(L) {
    var pr = obj(L.pronunciation);
    if (!s(pr.target) && !s(pr.mouth_tip) && !arr(pr.drill_sentences).length) return '';
    var pairs = arr(pr.minimal_pairs).map(txt).filter(Boolean), drills = arr(pr.drill_sentences).map(txt).filter(Boolean);
    return (s(pr.target) ? '<div class="lv-gtitle">🎯 ' + esc(pr.target) + '</div>' : '')
      + (s(pr.explanation_vi) ? '<p>' + esc(pr.explanation_vi) + '</p>' : '')
      + (s(pr.mouth_tip) ? '<div class="lv-tip">👄 ' + esc(pr.mouth_tip) + '</div>' : '')
      + (pairs.length ? block('Cặp âm dễ nhầm', '<div class="lv-chips-row">' + pairs.map(function (p) { return '<button type="button" class="lv-chip" data-say="' + esc(p.replace(/\s*[–—\/|-]\s*/g, ', ')) + '">🔊 ' + esc(p) + '</button>'; }).join('') + '</div>') : '')
      + (drills.length ? block('Câu luyện đọc', '<div class="lv-lines">' + drills.map(function (d, i) { return '<div class="lv-line"><span lang="en">' + (i + 1) + '. ' + esc(d) + '</span>' + sayBtn(d) + '</div>'; }).join('') + '</div>') : '');
  }

  function qa(question, answer, explain, tag) {
    return '<div class="lv-task">' + (tag ? '<span class="lv-tag">' + esc(tag) + '</span>' : '') + '<p>' + esc(question) + '</p>'
      + (s(answer) || s(explain) ? reveal('Xem đáp án', (s(answer) ? '<p><b>Đáp án:</b> ' + esc(answer) + '</p>' : '') + (s(explain) ? '<p class="lv-muted">' + esc(explain) + '</p>' : '')) : '') + '</div>';
  }
  var TYPE_VI = { vocabulary: 'Từ vựng', grammar: 'Ngữ pháp', listening: 'Nghe', speaking: 'Nói', writing: 'Viết', transformation: 'Biến đổi câu', sentence_transformation: 'Biến đổi câu', comprehension: 'Đọc hiểu', reading: 'Đọc', translation: 'Dịch', fill_blank: 'Điền từ', matching: 'Nối', pronunciation: 'Phát âm' };
  function typeVi(t) { t = s(t); return TYPE_VI[t.toLowerCase().replace(/[\s-]+/g, '_')] || t; }

  function secPractice(L) {
    var h = '';
    var li = obj(L.listening), lq = arr(li.questions).filter(function (x) { return txt(x); }), keys = arr(li.answer_key);
    if (lq.length) h += block('🎧 Nghe hội thoại rồi trả lời', lq.map(function (q, i) { return qa((i + 1) + '. ' + txt(q), txt(keys[i]) || (q && q.answer) || '', q && q.explanation_vi); }).join(''));
    var pr = arr(L.practice).filter(function (x) { return txt(x); });
    if (pr.length) h += block('🧩 Bài tập', pr.map(function (x, i) { return qa((i + 1) + '. ' + txt(x), x && x.answer, x && (x.explanation_vi || x.explanation), x && typeVi(x.type)); }).join(''));
    var pq = L.practice_question;
    if (pq && typeof pq === 'object' && s(pq.question)) h += block('⭐ Câu hỏi thêm', qa(pq.question, pq.answer, s(pq.explanation_vi) + (s(pq.explanation_en) ? ' — ' + s(pq.explanation_en) : '')));
    else if (s(pq)) h += block('⭐ Câu hỏi thêm', '<div class="lv-task"><p>' + esc(pq) + '</p></div>');
    return h;
  }

  function secSpeak(L) {
    var sp = obj(L.speaking), spp = L.speaking_prompt, h = '';
    var instr = s(sp.instruction_vi) || s(obj(spp).instruction_vi);
    if (instr) h += '<p>' + esc(instr) + '</p>';
    var prompts = arr(sp.prompts).map(txt).filter(Boolean);
    if (spp && typeof spp === 'object') [spp.prompt_1, spp.prompt_2].forEach(function (p) { p = s(p); if (p && prompts.indexOf(p) < 0) prompts.push(p); });
    else if (s(spp) && prompts.indexOf(s(spp)) < 0) prompts.push(s(spp));
    if (prompts.length) h += block('Hãy nói về', '<div class="lv-lines">' + prompts.map(function (p, i) { return '<div class="lv-line big"><span lang="en"><b>' + (i + 1) + '.</b> ' + esc(p) + '</span>' + sayBtn(p) + '</div>'; }).join('') + '</div>');
    var fu = arr(sp.followups).map(txt).filter(Boolean);
    if (fu.length) h += block('Câu hỏi nối tiếp', list(fu, function (x) { return '<span lang="en">' + esc(x) + '</span>'; }));
    var tw = arr(sp.target_words).map(txt).filter(Boolean);
    if (tw.length) h += block('Cố gắng dùng', '<div class="lv-chips-row">' + tw.map(function (w) { return '<span class="lv-chip static" lang="en">' + esc(w) + '</span>'; }).join('') + '</div>');
    if (s(sp.target_grammar)) h += '<div class="lv-tip">📖 Ngữ pháp nên dùng: <b>' + esc(sp.target_grammar) + '</b></div>';
    var sc = arr(sp.self_check).map(txt).filter(Boolean);
    if (sc.length) h += block('Tự kiểm tra sau khi nói', checklist('speak', sc));
    return h;
  }
  function checklist(name, items) {
    var saved = ls(function () { return JSON.parse(localStorage.getItem('lv_chk_' + state.key + '_' + name) || '{}') || {}; }, {});
    return '<div class="lv-check" data-chk="' + name + '">' + items.map(function (x, i) { return '<label><input type="checkbox" data-i="' + i + '"' + (saved[i] ? ' checked' : '') + '><span>' + esc(x) + '</span></label>'; }).join('') + '</div>';
  }

  function secWrite(L) {
    var w = obj(L.writing);
    if (!s(w.prompt)) return '';
    var draft = ls(function () { return localStorage.getItem('lv_write_' + state.key) || ''; }, '');
    return (s(w.instruction_vi) ? '<p>' + esc(w.instruction_vi) + '</p>' : '')
      + '<div class="lv-prompt" lang="en">' + esc(w.prompt) + '</div>'
      + (arr(w.requirements).length ? block('Yêu cầu', list(w.requirements)) : '')
      + '<textarea class="lv-textarea" id="lvWrite" rows="5" placeholder="Viết bài của bạn ở đây (tự lưu trên máy)...">' + esc(draft) + '</textarea>'
      + '<div class="lv-count" id="lvWriteCount"></div>'
      + reveal('📝 Xem bài mẫu', s(w.model_answer) ? '<p lang="en">' + esc(w.model_answer) + '</p>' : '');
  }

  function norm(t) { return s(t).toLowerCase().replace(/^[a-h][\).:\-]\s+/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
  function correctIndex(q) {
    var opts = arr(q.options).map(txt), ans = s(q.answer || q.correct || q.correct_answer);
    if (!opts.length || !ans) return -1;
    var m = ans.match(/^([A-Ha-h])(?:[\).:\-\s]|$)/);
    if (m && (ans.length === 1 || /^[A-Ha-h][\).:]/.test(ans))) { var k = m[1].toUpperCase().charCodeAt(0) - 65; if (k < opts.length) return k; }
    var n = norm(ans);
    for (var i = 0; i < opts.length; i++) if (norm(opts[i]) === n) return i;
    for (i = 0; i < opts.length; i++) { var o = norm(opts[i]); if (o && n && (o.indexOf(n) >= 0 || n.indexOf(o) >= 0) && Math.min(o.length, n.length) > 2) return i; }
    if (m) { k = m[1].toUpperCase().charCodeAt(0) - 65; if (k < opts.length) return k; }
    return -1;
  }
  function secQuiz(L) {
    var qs = arr(obj(L.quiz).questions).filter(function (q) { return txt(q); });
    if (!qs.length) return '';
    return '<div class="lv-score" id="lvScore">Chọn đáp án cho từng câu, app sẽ chấm ngay.</div>' + qs.map(function (q, i) {
      var opts = arr(q && q.options).map(txt).filter(Boolean), ci = q && typeof q === 'object' ? correctIndex(q) : -1;
      return '<div class="lv-q" data-q="' + i + '" data-ci="' + ci + '"><p><b>' + (i + 1) + '.</b> ' + esc(txt(q)) + (q && s(q.skill) ? ' <span class="lv-tag">' + esc(typeVi(q.skill)) + '</span>' : '') + '</p>'
        + (opts.length ? '<div class="lv-opts">' + opts.map(function (o, j) { return '<button type="button" class="lv-opt" data-j="' + j + '"><span>' + String.fromCharCode(65 + j) + '</span>' + esc(o.replace(/^[A-Ha-h][\).:]\s+/, '')) + '</button>'; }).join('') + '</div>' : '')
        + '<div class="lv-qfb" hidden>' + (s(q && q.answer) ? '<p><b>Đáp án:</b> ' + esc(q.answer) + '</p>' : '') + (s(q && q.explanation_vi) ? '<p class="lv-muted">' + esc(q.explanation_vi) + '</p>' : '') + '</div>'
        + (!opts.length ? reveal('Xem đáp án', (s(q && q.answer) ? '<p><b>Đáp án:</b> ' + esc(q.answer) + '</p>' : '') + (s(q && q.explanation_vi) ? '<p class="lv-muted">' + esc(q.explanation_vi) + '</p>' : '')) : '')
        + '</div>';
    }).join('');
  }

  function secReview(L) {
    var rv = obj(L.review), as = obj(L.assessment), h = '';
    var qr = arr(rv.quick_review).map(txt).filter(Boolean);
    if (qr.length) h += block('🔁 Nhắc lại nhanh', '<div class="lv-chips-row">' + qr.map(function (x) { return '<span class="lv-chip static">' + esc(x) + '</span>'; }).join('') + '</div>');
    var sc = arr(as.success_criteria).map(txt).filter(Boolean);
    if (sc.length) h += block('🏆 Bạn đạt bài khi', checklist('success', sc));
    var mc = arr(as.mastery_checks).map(txt).filter(Boolean);
    if (mc.length) h += block('🧠 Kiểm tra mức thành thạo', list(mc));
    if (s(L.lesson_tip)) h += '<div class="lv-tip big">💡 ' + esc(L.lesson_tip) + '</div>';
    var days = arr(rv.spaced_review_days).map(function (d) { return parseInt(d, 10); }).filter(function (d) { return d > 0; });
    if (days.length) h += '<div class="lv-next">📅 Ôn lại bài này sau <b>' + days.join(' · ') + ' ngày</b> để nhớ lâu.</div>';
    var nf = arr(rv.next_review_focus).map(txt).filter(Boolean);
    if (nf.length) h += block('Lần ôn tới tập trung vào', list(nf));
    return h;
  }

  var SECTIONS = [
    { id: 'guide', icon: '🧭', title: 'Cách học bài này', short: 'Lộ trình', fn: secGuide },
    { id: 'dialogue', icon: '💬', title: 'Nghe hội thoại', short: 'Hội thoại', fn: secDialogue },
    { id: 'vocab', icon: '📚', title: 'Từ vựng', short: 'Từ vựng', fn: secVocab },
    { id: 'grammar', icon: '📖', title: 'Ngữ pháp', short: 'Ngữ pháp', fn: secGrammar },
    { id: 'pron', icon: '👄', title: 'Phát âm', short: 'Phát âm', fn: secPron },
    { id: 'practice', icon: '🧩', title: 'Luyện tập', short: 'Luyện tập', fn: secPractice },
    { id: 'speak', icon: '🎤', title: 'Luyện nói', short: 'Nói', fn: secSpeak },
    { id: 'write', icon: '✍️', title: 'Luyện viết', short: 'Viết', fn: secWrite },
    { id: 'quiz', icon: '🧪', title: 'Mini quiz', short: 'Quiz', fn: secQuiz },
    { id: 'review', icon: '🏆', title: 'Ôn tập & hoàn thành', short: 'Ôn tập', fn: secReview },
  ];
  function meta(id, L) {
    if (id === 'vocab') return arr(L.vocabulary).length + ' từ';
    if (id === 'dialogue') { var n = arr(L.situations).length; return n > 1 ? n + ' cảnh' : ''; }
    if (id === 'quiz') return arr(obj(L.quiz).questions).length + ' câu';
    if (id === 'practice') return (arr(L.practice).length + arr(obj(L.listening).questions).length) + ' bài';
    return '';
  }

  // ------------------------------------------------------------ dựng trang
  function render(container, lesson, opts) {
    if (!container || !lesson) return;
    opts = opts || {};
    state.lesson = lesson; state.opts = opts;
    state.key = String(opts.key || (s(lesson.title) + '|' + s(lesson.level))).slice(0, 120);
    loadDone();
    var L = lesson, built = [];
    SECTIONS.forEach(function (sec) { var html = ''; try { html = sec.fn(L) || ''; } catch (e) { html = ''; } if (s(html.replace(/<[^>]+>/g, ''))) built.push({ id: sec.id, icon: sec.icon, title: sec.title, short: sec.short, html: html }); });
    state.steps = built;
    var chips = [];
    if (s(L.level)) chips.push('<span class="lv-pill strong">' + esc(L.level) + '</span>');
    if (parseInt(L.estimated_time, 10) > 0) chips.push('<span class="lv-pill">⏱ ' + parseInt(L.estimated_time, 10) + ' phút</span>');
    if (s(L.place)) chips.push('<span class="lv-pill">📍 ' + esc(L.place) + '</span>');
    if (opts.badge) chips.push('<span class="lv-pill">' + esc(opts.badge) + '</span>');
    var h = '<div class="lv">'
      + '<header class="lv-hero"><div class="lv-media" id="lvMedia"><img id="lvHeroImg" alt="Ảnh minh họa bài học" hidden><div class="lv-media-empty" id="lvHeroEmpty"><div class="lv-media-art">' + esc((built[1] || built[0] || {}).icon || '📘') + '</div><div class="lv-media-note" id="lvHeroNote">' + esc(opts.imageNote || '⏳ Đang tải ảnh minh họa...') + '</div><button type="button" class="lv-btn lv-btn-soft" id="lvRetryImage" hidden>🖼️ Tạo lại ảnh</button></div></div>'
      + '<div class="lv-head">' + (opts.back ? '<button type="button" class="lv-back" id="lvBack">‹ ' + esc(opts.back) + '</button>' : '') + '<div class="lv-pills">' + chips.join('') + '</div><h2 class="lv-title">' + esc(L.title || 'English Lesson') + '</h2>'
      + (s(L.situation) ? '<p class="lv-sub">' + esc(L.situation) + '</p>' : '') + '</div></header>'
      + '<div class="lv-progress"><div class="lv-progress-top"><span>Tiến độ bài học</span><b id="lvPct"></b></div><div class="lv-track"><i id="lvBar"></i></div><small id="lvProgMsg"></small></div>'
      + '<nav class="lv-nav" aria-label="Các phần của bài">' + built.map(function (st, i) { return '<button type="button" data-go="' + st.id + '"><span class="n">' + (i + 1) + '</span>' + st.icon + ' ' + esc(st.short) + '</button>'; }).join('') + '</nav>'
      + built.map(function (st, i) {
        var m = meta(st.id, L);
        return '<section class="lv-step" id="lv-s-' + st.id + '"><button type="button" class="lv-step-head" data-toggle="' + st.id + '" aria-expanded="false">'
          + '<span class="lv-num">' + (i + 1) + '</span><span class="lv-step-title">' + st.icon + ' ' + esc(st.title) + (m ? '<small>' + esc(m) + '</small>' : '') + '</span><span class="lv-chev">⌄</span></button>'
          + '<div class="lv-step-body">' + st.html + '<div class="lv-step-foot"><button type="button" class="lv-btn lv-done" data-done="' + st.id + '"></button></div></div></section>';
      }).join('')
      + '</div>';
    container.innerHTML = h;
    bind(container);
    updateProgress();
    var first = built.filter(function (st) { return !state.done[st.id]; })[0] || built[0];
    if (first) openStep(first.id, false);
    if (opts.image) setImage(opts.image);
  }

  function bind(c) {
    c.addEventListener('click', function (e) {
      var t = e.target;
      var say = t.closest('[data-say]');
      if (say) { e.preventDefault(); speak(say.dataset.say, say.dataset.lang || 'en-US'); say.classList.add('playing'); setTimeout(function () { say.classList.remove('playing'); }, 900); if (say.classList.contains('lv-bubble')) say.classList.add('heard'); return; }
      var tg = t.closest('[data-toggle]'); if (tg) { toggleStep(tg.dataset.toggle); return; }
      var go = t.closest('[data-go]'); if (go) { openStep(go.dataset.go, true); return; }
      var dn = t.closest('[data-done]');
      if (dn) {
        var id = dn.dataset.done, idx = state.steps.findIndex(function (x) { return x.id === id; });
        if (state.done[id]) { delete state.done[id]; saveDone(); updateProgress(); return; }
        state.done[id] = Date.now(); saveDone(); updateProgress();
        var sec = $('lv-s-' + id); if (sec) { sec.classList.remove('open'); sec.querySelector('.lv-step-head').setAttribute('aria-expanded', 'false'); }
        var next = state.steps.slice(idx + 1).filter(function (x) { return !state.done[x.id]; })[0] || state.steps.filter(function (x) { return !state.done[x.id]; })[0];
        if (next) openStep(next.id, true);
        else { var p = c.querySelector('.lv-progress'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        if (typeof state.opts.onProgress === 'function') try { state.opts.onProgress(state.done, state.steps.length); } catch (x) {}
        return;
      }
      var opt = t.closest('.lv-opt');
      if (opt) {
        var q = opt.closest('.lv-q'); if (q.classList.contains('answered')) return;
        var ci = parseInt(q.dataset.ci, 10), j = parseInt(opt.dataset.j, 10);
        q.classList.add('answered');
        q.querySelectorAll('.lv-opt').forEach(function (b, k) { b.disabled = true; if (k === ci) b.classList.add('right'); });
        if (ci >= 0) { opt.classList.add(j === ci ? 'right' : 'wrong'); q.dataset.ok = j === ci ? '1' : '0'; }
        else { opt.classList.add('picked'); q.dataset.ok = ''; }
        var fb = q.querySelector('.lv-qfb'); if (fb) fb.hidden = false;
        scoreQuiz(c);
        return;
      }
      var mean = t.closest('.lv-hide-meaning .lv-mean'); if (mean) { mean.classList.toggle('show'); return; }
      if (t.id === 'lvRetryImage' && typeof state.opts.onRetryImage === 'function') { state.opts.onRetryImage(); return; }
      if (t.id && t.id.indexOf('lvRetryAudio-') === 0 && typeof state.opts.onRetryAudio === 'function') { state.opts.onRetryAudio(t.id.slice(13)); return; }
      if (t.id === 'lvBack' && typeof state.opts.onBack === 'function') { state.opts.onBack(); return; }
    });
    c.addEventListener('change', function (e) {
      var t = e.target;
      if (t.id === 'lvHideLines') c.querySelector('#lv-s-dialogue').classList.toggle('lv-hide-lines', t.checked);
      if (t.id === 'lvHideMeaning') { var sec = c.querySelector('#lv-s-vocab'); sec.classList.toggle('lv-hide-meaning', t.checked); sec.querySelectorAll('.lv-mean.show').forEach(function (m) { m.classList.remove('show'); }); }
      var chk = t.closest('[data-chk]');
      if (chk) { var o = {}; chk.querySelectorAll('input').forEach(function (x) { if (x.checked) o[x.dataset.i] = 1; }); ls(function () { localStorage.setItem('lv_chk_' + state.key + '_' + chk.dataset.chk, JSON.stringify(o)); }); }
    });
    var wr = c.querySelector('#lvWrite');
    if (wr) {
      var count = function () { var n = (wr.value.trim().match(/\S+/g) || []).length; var el = c.querySelector('#lvWriteCount'); if (el) el.textContent = n ? n + ' từ · đã lưu trên máy' : ''; };
      wr.addEventListener('input', function () { ls(function () { localStorage.setItem('lv_write_' + state.key, wr.value); }); count(); });
      count();
    }
  }
  function scoreQuiz(c) {
    var qs = c.querySelectorAll('.lv-q'), done = 0, ok = 0, graded = 0;
    qs.forEach(function (q) { if (q.classList.contains('answered')) { done++; if (q.dataset.ok !== '') { graded++; if (q.dataset.ok === '1') ok++; } } });
    var el = c.querySelector('#lvScore'); if (!el) return;
    if (done < qs.length) { el.textContent = 'Đã làm ' + done + '/' + qs.length + ' câu' + (graded ? ' · đúng ' + ok + '/' + graded : ''); return; }
    var pct = graded ? Math.round(ok * 100 / graded) : 100;
    el.innerHTML = '<b>Kết quả: đúng ' + ok + '/' + graded + ' (' + pct + '%)</b> ' + (pct >= 80 ? '🎉 Rất tốt!' : pct >= 50 ? '👍 Khá ổn, xem lại các câu sai nhé.' : '💪 Hãy quay lại phần Từ vựng và Ngữ pháp rồi làm lại.') + ' <button type="button" class="lv-link" id="lvQuizReset">Làm lại</button>';
    el.className = 'lv-score ' + (pct >= 80 ? 'good' : pct >= 50 ? 'mid' : 'low');
    var r = c.querySelector('#lvQuizReset');
    if (r) r.onclick = function () { qs.forEach(function (q) { q.classList.remove('answered'); q.dataset.ok = ''; q.querySelectorAll('.lv-opt').forEach(function (b) { b.disabled = false; b.classList.remove('right', 'wrong', 'picked'); }); var fb = q.querySelector('.lv-qfb'); if (fb) fb.hidden = true; }); el.className = 'lv-score'; el.textContent = 'Chọn đáp án cho từng câu, app sẽ chấm ngay.'; };
  }

  // ------------------------------------------------------------ ảnh & audio do trang gọi vào
  function setImage(url, note, o) {
    o = o || {};
    var img = $('lvHeroImg'), empty = $('lvHeroEmpty'), media = $('lvMedia'); if (!img) return;
    if (url) { img.src = url; img.hidden = false; empty.hidden = true; media.classList.add('has-img'); return; }
    img.hidden = true; img.removeAttribute('src'); empty.hidden = false; media.classList.remove('has-img');
    var n = $('lvHeroNote'); if (n) n.textContent = note || (o.working ? '⏳ Đang tạo ảnh minh họa...' : 'Bài này chưa có ảnh minh họa.');
    var b = $('lvRetryImage'); if (b) { b.hidden = !o.retry; b.disabled = !!o.working; }
  }
  function setAudio(kind, url, note, o) {
    o = o || {};
    var a = $('lvAudio-' + kind), st = $('lvAudioStatus-' + kind), b = $('lvRetryAudio-' + kind); if (!st) return;
    if (url) { a.src = url; a.hidden = false; st.textContent = note || ''; st.hidden = !note; if (b) b.hidden = true; return; }
    a.hidden = true; st.hidden = false; st.textContent = note || (o.working ? '⏳ Đang tạo audio...' : 'Chưa có audio.');
    if (b) { b.hidden = !o.retry; b.disabled = !!o.working; }
  }

  root.LessonView = { progress: function (key) { return ls(function () { return JSON.parse(localStorage.getItem('lv_prog_' + String(key).slice(0, 120)) || 'null'); }, null); }, render: render, setImage: setImage, setAudio: setAudio, speak: speak, correctIndex: correctIndex };
})(typeof window !== 'undefined' ? window : globalThis);
