(function () {
  'use strict';
  const EX = window.EX;
  const { $, esc } = EX;
  const T = EX.t;
  const S = EX.sat = {};

  S.cfg = () => Object.assign({ target: 1200 }, EX.LS.get('exam_sat_cfg', {}));
  S.setCfg = (c) => EX.LS.set('exam_sat_cfg', Object.assign(S.cfg(), c));

  S.DOMAINS = {
    rw: [
      { key: 'CS', name: 'Craft and Structure', get vi() { return T('ex.sd_cs'); }, n: 8, skills: ['Words in Context', 'Text Structure and Purpose', 'Cross-Text Connections'] },
      { key: 'II', name: 'Information and Ideas', get vi() { return T('ex.sd_ii'); }, n: 7, skills: ['Central Ideas and Details', 'Command of Evidence (Textual)', 'Command of Evidence (Quantitative)', 'Inferences'] },
      { key: 'SEC', name: 'Standard English Conventions', get vi() { return T('ex.sd_sec'); }, n: 7, skills: ['Boundaries', 'Form, Structure, and Sense'] },
      { key: 'EI', name: 'Expression of Ideas', get vi() { return T('ex.sd_ei'); }, n: 5, skills: ['Rhetorical Synthesis', 'Transitions'] },
    ],
    math: [
      { key: 'ALG', name: 'Algebra', get vi() { return T('ex.sd_alg'); }, n: 8, skills: ['Linear equations in one variable', 'Linear equations in two variables', 'Linear functions', 'Systems of two linear equations', 'Linear inequalities'] },
      { key: 'ADV', name: 'Advanced Math', get vi() { return T('ex.sd_adv'); }, n: 7, skills: ['Equivalent expressions', 'Nonlinear equations and systems', 'Nonlinear functions (quadratic, exponential)'] },
      { key: 'PSDA', name: 'Problem-Solving and Data Analysis', get vi() { return T('ex.sd_psda'); }, n: 4, skills: ['Ratios, rates, proportions and units', 'Percentages', 'One-variable data', 'Two-variable data and models', 'Probability', 'Inference from sample statistics'] },
      { key: 'GEO', name: 'Geometry and Trigonometry', get vi() { return T('ex.sd_geo'); }, n: 3, skills: ['Area and volume', 'Lines, angles and triangles', 'Right triangles and trigonometry', 'Circles'] },
    ],
  };
  S.SEC = { rw: { name: 'Reading and Writing', get vi() { return T('ex.ss_rw'); }, n: 27, min: 32, ico: '📚' }, math: { name: 'Math', get vi() { return T('ex.ss_math'); }, n: 22, min: 35, ico: '➗' } };
  const THEMES = ['marine biology', 'Renaissance art', 'urban economics', 'astronomy', 'linguistics', 'agriculture', 'neuroscience', 'architecture', 'public health', 'climate science', 'literature', 'archaeology', 'material science', 'music history', 'psychology', 'political history', 'ecology', 'computer science', 'anthropology', 'chemistry'];

  S.math = function (value) {
    let s = esc(value); if (!s) return '';
    s = s.replace(/\$\$(.*?)\$\$/gs, '<span class="m">$1</span>').replace(/\$(.*?)\$/gs, '<span class="m">$1</span>');
    for (let k = 0; k < 2; k++) s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '<span class="frac"><span>$1</span><span>$2</span></span>');
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, '√<span class="rad">$1</span>').replace(/\\sqrt\s*([A-Za-z0-9])/g, '√<span class="rad">$1</span>');
    s = s.replace(/\\(leq|le)\b/g, '≤').replace(/\\(geq|ge)\b/g, '≥').replace(/\\neq\b/g, '≠').replace(/\\times\b/g, '×').replace(/\\cdot\b/g, '·').replace(/\\div\b/g, '÷').replace(/\\pm\b/g, '±').replace(/\\pi\b/g, 'π').replace(/\\theta\b/g, 'θ').replace(/\\infty\b/g, '∞').replace(/\\(degree|circ)\b/g, '°').replace(/\\angle\b/g, '∠').replace(/\\triangle\b/g, '△').replace(/\\approx\b/g, '≈');
    s = s.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>').replace(/\^(-?[A-Za-z0-9]+)/g, '<sup>$1</sup>').replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>').replace(/_([A-Za-z0-9]+)/g, '<sub>$1</sub>');
    s = s.replace(/\\left|\\right/g, '').replace(/\\([A-Za-z]+)/g, '$1').replace(/\\\\/g, '<br>').replace(/\n/g, '<br>');
    return s;
  };
  function tableHtml(t) {
    if (!t || !Array.isArray(t.headers) || !Array.isArray(t.rows)) return '';
    return '<div class="sat-tbl"><table>' + (t.title ? '<caption>' + S.math(t.title) + '</caption>' : '') + '<thead><tr>' + t.headers.map((h) => '<th>' + S.math(h) + '</th>').join('') + '</tr></thead><tbody>' + t.rows.map((r) => '<tr>' + (r || []).map((c) => '<td>' + S.math(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  }

  function diffPlan(route, n) {
    const mix = route === 'hard' ? [0.1, 0.4, 0.5] : route === 'easy' ? [0.5, 0.4, 0.1] : [0.34, 0.4, 0.26];
    const e = Math.round(n * mix[0]), m = Math.round(n * mix[1]);
    return { easy: e, medium: m, hard: Math.max(0, n - e - m) };
  }
  function normQ(q, section, dom) {
    const type = section === 'math' && /spr|grid|student|free/i.test(String(q.type || '')) ? 'spr' : 'mcq';
    const x = { section, domain: dom.key, domainName: dom.name, skill: String(q.skill || '').trim() || dom.skills[0], difficulty: /hard/i.test(q.difficulty) ? 'hard' : /easy/i.test(q.difficulty) ? 'easy' : 'medium', passage: String(q.passage || q.stimulus || '').trim(), question: String(q.question || q.prompt || '').trim(), type, choices: [], answer: String(q.answer == null ? '' : q.answer).trim(), alts: Array.isArray(q.alts) ? q.alts.map(String) : [], explanation_vi: String(q.explanation_vi || q.explanation || '').trim(), table: q.table && Array.isArray(q.table.rows) ? q.table : null };
    if (!x.question) throw EX.invalid('sat question');
    if (section === 'rw' && x.passage.length < 40) throw EX.invalid('rw passage');
    if (type === 'mcq') {
      x.choices = (Array.isArray(q.choices) ? q.choices : []).map((c) => String(typeof c === 'object' && c ? c.text || '' : c).replace(/^\s*\(?[A-D][).:]\s+/, '').trim());
      if (x.choices.length !== 4 || x.choices.some((c) => !c)) throw EX.invalid('sat choices');
      let k = /^\(?[A-D]\)?$/i.test(x.answer) ? x.answer.replace(/[()]/g, '').toUpperCase() : '';
      if (!k) { const i = x.choices.findIndex((c) => EX.norm(c) === EX.norm(x.answer)); if (i >= 0) k = 'ABCD'[i]; }
      if (!k) throw EX.invalid('sat answer');
      x.answer = k;
    } else {
      if (!x.answer || numVal(x.answer.split(/\s+or\s+|,\s*/)[0]) == null) throw EX.invalid('spr answer');
    }
    return x;
  }
  async function genBatch(section, dom, n, route, theme) {
    const plan = diffPlan(route, n);
    const isRW = section === 'rw';
    const spec = isRW
      ? 'Each question has its own SHORT passage (25-150 words; for Cross-Text Connections give "Text 1" and "Text 2"; for Command of Evidence (Quantitative) include a small data table in "table" or describe a graph in words; for Rhetorical Synthesis give bulleted notes "While researching a topic, a student has taken the following notes:" then ask which choice most effectively uses the notes to accomplish a goal). Words in Context / Boundaries / Form-Structure-Sense / Transitions passages contain a blank written as ______. Use the authentic Bluebook question stems (e.g. "Which choice completes the text with the most logically and precisely word or phrase?", "Which choice completes the text so that it conforms to the conventions of Standard English?", "Which choice best states the main purpose of the text?"). Exactly four answer choices.'
      : 'Mix of pure and real-world word problems. About 25% are student-produced response ("spr": choices [], answer is a number, fraction like 7/2 or decimal; list equivalent forms in "alts"). Others are multiple choice with exactly four choices. Use $...$ for math (LaTeX-lite: \\frac{a}{b}, x^{2}, \\sqrt{x}, \\le, \\pi). You may add a small "table". No diagrams that require an image; describe figures precisely in words.';
    const d = await EX.ai('You are an expert Digital SAT item writer. Write ORIGINAL questions matching the content, style and difficulty of the current College Board Digital SAT (Bluebook). Never copy real SAT questions.\n' +
      'Section: ' + S.SEC[section].name + '. Content domain: ' + dom.name + ' (skills: ' + dom.skills.join('; ') + '). Create exactly ' + n + ' questions: ' + plan.easy + ' easy, ' + plan.medium + ' medium, ' + plan.hard + ' hard, covering several different skills. Context theme for variety: ' + theme + ' and related fields; every question uses a different context. ' + spec + '\n' +
      EX.levelGuide() + ' explanation_vi: a step-by-step solution in ' + EX.lang().en + ' that also says why the other choices are wrong.\n' +
      'JSON: {"questions":[{"skill":"one of the skills","difficulty":"easy|medium|hard","passage":"' + (isRW ? 'the short text' : 'optional stimulus, usually empty') + '","table":{"title":"","headers":[],"rows":[[]]} or null,"question":"...","type":"' + (isRW ? 'mcq' : 'mcq|spr') + '","choices":["...","...","...","..."],"answer":"A|B|C|D or number for spr","alts":[],"explanation_vi":"..."}]}\n' +
      'Double-check every answer key; there must be exactly one correct answer.',
      { json: true, validate: (j) => { if (!j || !Array.isArray(j.questions) || j.questions.length < Math.max(1, n - 1)) throw EX.invalid('batch size'); j.questions = j.questions.slice(0, n).map((q) => normQ(q, section, dom)); } });
    return d.questions;
  }
  const ORDER = { easy: 0, medium: 1, hard: 2 };
  async function genModule(section, no, route) {
    const theme = EX.freshTopic('sat_' + section, THEMES).topic;
    const doms = S.DOMAINS[section];
    let batches;
    if (section === 'rw') batches = await Promise.all(doms.map((d) => genBatch(section, d, d.n, route, theme)));
    else batches = await Promise.all([genBatch(section, doms[0], 8, route, theme), genBatch(section, doms[1], 7, route, theme), (async () => { const a = await genBatch(section, doms[2], 4, route, theme); const b = await genBatch(section, doms[3], 3, route, theme); return a.concat(b); })()]);
    let qs = batches.flat();
    if (section === 'math') qs = EX.shuffle(qs).sort((a, b) => ORDER[a.difficulty] - ORDER[b.difficulty]);
    return { section, no, route, minutes: S.SEC[section].min, questions: qs, answers: {}, flags: {}, elim: {}, cur: 0 };
  }
  async function genDrill(section, domKey, n, route) {
    const dom = S.DOMAINS[section].find((d) => d.key === domKey) || S.DOMAINS[section][0];
    const qs = await genBatch(section, dom, n, route, EX.freshTopic('sat_' + section, THEMES).topic);
    return { section, no: 0, drill: dom.key, route, minutes: Math.round(n * (section === 'rw' ? 1.2 : 1.6)), questions: section === 'math' ? qs.sort((a, b) => ORDER[a.difficulty] - ORDER[b.difficulty]) : qs, answers: {}, flags: {}, elim: {}, cur: 0 };
  }

  S.create = async function (opt, host) {
    const A = { id: EX.uid(), exam: 'sat', kind: opt.kind, mode: opt.timed === false ? 'practice' : 'exam', createdAt: Date.now(), modules: [], step: 0 };
    if (opt.kind === 'sat_drill') {
      const dom = S.DOMAINS[opt.section].find((d) => d.key === opt.domain) || S.DOMAINS[opt.section][0];
      A.title = T('ex.s_drill_t', { name: dom.name }); A.plan = [{ section: opt.section, no: 0 }];
      const ld = EX.loading(host, T('ex.s_prep_n', { n: opt.n || 10, name: dom.name }), [T('ex.s_st1'), T('ex.s_st2'), T('ex.s_st3')]);
      try { A.modules.push(await genDrill(opt.section, opt.domain, opt.n || 10, opt.route || 'mixed')); } finally { ld.stop(); }
    } else {
      A.plan = opt.kind === 'sat_full' ? [{ section: 'rw', no: 1 }, { section: 'rw', no: 2 }, { section: 'math', no: 1 }, { section: 'math', no: 2 }] : [{ section: opt.kind === 'sat_math' ? 'math' : 'rw', no: 1 }, { section: opt.kind === 'sat_math' ? 'math' : 'rw', no: 2 }];
      A.title = opt.kind === 'sat_full' ? T('ex.s_full_t') : 'Section ' + S.SEC[A.plan[0].section].name;
      const sec = A.plan[0].section;
      const ld = EX.loading(host, T('ex.s_prep_m1', { name: S.SEC[sec].name }), sec === 'rw' ? ['Craft and Structure', 'Information and Ideas', 'Standard English Conventions', 'Expression of Ideas', T('ex.s_arr27')] : ['Algebra', 'Advanced Math', 'Problem-Solving and Data Analysis', 'Geometry and Trigonometry', T('ex.s_arr22')]);
      try { A.modules.push(await genModule(sec, 1, 'mixed')); } finally { ld.stop(); }
    }
    EX.active.save(A);
    return A;
  };

  function numVal(s) {
    s = String(s == null ? '' : s).trim().replace(/\s+/g, '').replace(/^\+/, '');
    if (!s) return null;
    const f = s.match(/^(-?\d*\.?\d+)\/(-?\d*\.?\d+)$/);
    if (f) { const b = parseFloat(f[2]); return b ? parseFloat(f[1]) / b : null; }
    const n = Number(s); return isNaN(n) ? null : n;
  }
  S.isRight = function (q, given) {
    if (!given) return false;
    if (q.type === 'mcq') return given === q.answer;
    const g = numVal(given); if (g == null) return EX.norm(given) === EX.norm(q.answer);
    return [q.answer].concat(q.alts || []).flatMap((a) => String(a).split(/\s+or\s+|,\s*/)).some((a) => { const v = numVal(a); return v != null && Math.abs(v - g) < 1e-3 * Math.max(1, Math.abs(v)); });
  };
  function gradeModule(m) { let ok = 0; m.questions.forEach((q, i) => { if (S.isRight(q, m.answers[i])) ok++; }); m.correct = ok; m.total = m.questions.length; m.submitted = true; return ok; }
  function sectionScore(mods) {
    const [m1, m2] = mods; if (!m1 || !m2) return null;
    const w2 = m2.route === 'hard' ? 1.3 : 0.8;
    let s = 200 + 600 * (m1.correct + m2.correct * w2) / (m1.total + m2.total * 1.3);
    if (m2.route === 'easy') s = Math.min(s, 650);
    return Math.max(200, Math.min(800, Math.round(s / 10) * 10));
  }
  S.result = function (A) {
    const out = { sections: {}, byDomain: {}, bySkill: {} };
    A.modules.forEach((m) => m.questions.forEach((q, i) => {
      const r = S.isRight(q, m.answers[i]);
      const d = out.byDomain[q.domain] = out.byDomain[q.domain] || { ok: 0, n: 0, section: q.section, name: q.domainName }; d.n++; if (r) d.ok++;
      const k = out.bySkill[q.skill] = out.bySkill[q.skill] || { ok: 0, n: 0, domain: q.domain }; k.n++; if (r) k.ok++;
    }));
    ['rw', 'math'].forEach((s) => {
      const mods = A.modules.filter((m) => m.section === s && m.no > 0);
      if (mods.length === 2) out.sections[s] = { score: sectionScore(mods), mods: mods.map((m) => ({ no: m.no, route: m.route, correct: m.correct, total: m.total })) };
    });
    if (out.sections.rw && out.sections.math) out.total = out.sections.rw.score + out.sections.math.score;
    const dm = A.modules.find((m) => m.drill); if (dm) out.drill = { domain: dm.drill, correct: dm.correct, total: dm.total };
    return out;
  };

  function calc(expr) {
    const s = String(expr).replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/√/g, 'sqrt');
    let i = 0;
    const peek = () => s[i], eat = (c) => { if (s[i] === c) { i++; return true; } return false; };
    function prim() {
      if (eat('(')) { const v = add(); if (!eat(')')) throw 0; return v; }
      if (eat('-')) return -pow();
      const m = s.slice(i).match(/^(\d*\.?\d+(?:e-?\d+)?)/i); if (m) { i += m[1].length; return parseFloat(m[1]); }
      const f = s.slice(i).match(/^(sqrt|sin|cos|tan|ln|log|abs|pi)/); if (f) { i += f[1].length; if (f[1] === 'pi') return Math.PI; const v = prim(); const deg = v * Math.PI / 180; return { sqrt: Math.sqrt(v), sin: Math.sin(deg), cos: Math.cos(deg), tan: Math.tan(deg), ln: Math.log(v), log: Math.log10(v), abs: Math.abs(v) }[f[1]]; }
      throw 0;
    }
    function pow() { let v = prim(); while (peek() === '^') { i++; v = Math.pow(v, pow()); } return v; }
    function mul() { let v = pow(); for (;;) { if (eat('*')) v *= pow(); else if (eat('/')) v /= pow(); else if (/[\d(a-z]/.test(peek() || '')) v *= pow(); else return v; } }
    function add() { let v = mul(); for (;;) { if (eat('+')) v += mul(); else if (eat('-')) v -= mul(); else return v; } }
    const v = add(); if (i < s.length) throw 0; return v;
  }
  S.calc = calc;
  function openCalc() {
    const b = EX.sheet('<p class="muted small">' + T('ex.s_calc_note') + '</p><input id="cIn" class="calc-in" inputmode="decimal" autocomplete="off" placeholder="' + T('ex.s_calc_ph') + '"><div class="calc-out" id="cOut">= </div><div class="calc-keys">' + ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '^', '+', '(', ')', '√', 'π'].map((k) => '<button data-k="' + k + '">' + k + '</button>').join('') + '<button data-k="C" class="w">C</button><button data-k="⌫">⌫</button><button data-k="=" class="eq">=</button></div>', { title: T('ex.s_calc') });
    const inp = b.querySelector('#cIn'), out = b.querySelector('#cOut');
    const ev = () => { try { const v = calc(inp.value.replace(/−/g, '-')); out.textContent = '= ' + (Math.abs(v) < 1e-12 ? 0 : +v.toPrecision(10)); } catch (_) { out.textContent = inp.value ? '= …' : '= '; } };
    inp.oninput = ev;
    b.querySelector('.calc-keys').onclick = (e) => { const k = e.target.closest('[data-k]'); if (!k) return; const v = k.dataset.k; if (v === 'C') inp.value = ''; else if (v === '⌫') inp.value = inp.value.slice(0, -1); else if (v === '=') { ev(); const r = out.textContent.replace('= ', ''); if (r && r !== '…') inp.value = r; } else inp.value += v === '√' ? '√(' : v; ev(); };
  }
  function openRef() {
    EX.sheet('<div class="ref">' + T('ex.s_ref') + '', { title: T('ex.s_ref_t') });
  }
  function openDirections(m) {
    EX.sheet(m.section === 'rw'
      ? T('ex.s_intro_rw')
      : T('ex.s_intro_math'), { title: T('ex.s_guide', { name: S.SEC[m.section].name }) });
  }

  S.render = function (A, host, ctx) {
    const m = A.modules[A.step];
    if (!m || m.submitted) return S.nextModule(A, host, ctx);
    document.body.classList.add('in-test');
    const label = m.drill ? T('ex.s_drill_t', { name: (S.DOMAINS[m.section].find((d) => d.key === m.drill) || {}).name }) : 'Section ' + (m.section === 'rw' ? 1 : 2) + ', Module ' + m.no + ': ' + S.SEC[m.section].name;
    const exam = A.mode === 'exam';
    host.innerHTML = '<div class="tst bb' + (m.section === 'math' ? ' math' : '') + '"><header class="tst-bar"><button class="tst-x" data-exit aria-label="' + T('ex.i_exit_saved') + '">✕</button><div class="tst-t"><b>' + esc(label) + '</b><small><button class="lnk" data-dir>' + T('ex.s_guide_btn') + '</button></small></div>' +
      '<button class="tst-time" id="tTime" title="' + T('ex.s_clock') + '">' + (exam ? '--:--' : '∞') + '</button>' + (m.section === 'math' ? '<button class="tool" data-calc title="' + T('ex.s_calc_title') + '">🧮</button><button class="tool" data-ref title="' + T('ex.s_ref_title') + '">📐</button>' : '') + '</header>' +
      '<div class="bb-body" id="bbBody"></div>' +
      '<nav class="bb-nav"><button class="ex-btn ghost sm" data-prev>' + T('ex.s_prev') + '</button><button class="bb-qbtn" data-grid id="bbQ">' + T('ex.s_qn', { i: 1, n: m.questions.length }) + '</button><button class="ex-btn pri sm" data-next>' + T('ex.s_next') + '</button></nav></div>';
    const body = $('bbBody');
    const save = () => EX.active.save(A);
    let showTime = true, timer = null, onReview = false;
    function draw() {
      onReview = false;
      const i = m.cur, q = m.questions[i], ans = m.answers[i] || '', el = m.elim[i] || [];
      const stim = (q.passage ? '<div class="bb-pass">' + (m.section === 'math' ? S.math(q.passage) : esc(q.passage).replace(/_{3,}/g, '<span class="blank">______</span>').replace(/\n/g, '<br>')) + '</div>' : '') + tableHtml(q.table);
      body.innerHTML = '<div class="bb-wrap' + (m.section === 'rw' ? ' split' : '') + '">' + (m.section === 'rw' ? '<div class="bb-left">' + stim + '</div>' : '') +
        '<div class="bb-right"><div class="bb-qh"><span class="bb-num">' + (i + 1) + '</span><button class="bb-mark' + (m.flags[i] ? ' on' : '') + '" data-mark>🔖 ' + (m.flags[i] ? T('ex.i_flagged') : T('ex.i_flag')) + '</button><button class="bb-abc' + (m.abc ? ' on' : '') + '" data-abc title="' + T('ex.s_cross') + '">A̶B̶C̶</button></div>' +
        (m.section === 'math' ? stim : '') + '<div class="bb-q">' + (m.section === 'math' ? S.math(q.question) : esc(q.question)) + '</div>' +
        (q.type === 'spr'
          ? '<div class="spr"><input id="sprIn" class="spr-in" inputmode="text" maxlength="6" autocomplete="off" value="' + esc(ans) + '" placeholder="' + T('ex.s_ph_ans') + '"><div class="spr-prev">' + T('ex.s_preview') + ' <b id="sprPrev">' + S.math(ans ? ans.replace(/^(-?\d*\.?\d+)\/(\d*\.?\d+)$/, '\\frac{$1}{$2}') : '') + '</b></div><small class="muted">' + T('ex.s_spr_note') + '</small></div>'
          : '<div class="bb-chs">' + q.choices.map((c, j) => { const k = 'ABCD'[j]; const x = el.includes(k); return '<div class="bb-ch-row"><button class="bb-ch' + (ans === k ? ' on' : '') + (x ? ' x' : '') + '" data-c="' + k + '"><span class="ch-k">' + k + '</span><span class="ch-t">' + (m.section === 'math' ? S.math(c) : esc(c)) + '</span></button>' + (m.abc ? '<button class="bb-x" data-x="' + k + '" aria-label="' + (x ? T('ex.s_uncross', { k: k }) : T('ex.s_cross_k', { k: k })) + '">' + (x ? '↺' : k + '̶') + '</button>' : '') + '</div>'; }).join('') + '</div>') +
        '</div></div>';
      $('bbQ').textContent = T('ex.s_qn', { i: i + 1, n: m.questions.length });
      host.querySelector('[data-prev]').disabled = i === 0;
      host.querySelector('[data-next]').textContent = i === m.questions.length - 1 ? T('ex.s_review') : T('ex.s_next');
      const spr = $('sprIn');
      if (spr) spr.oninput = () => { const v = spr.value.replace(/[^0-9./\-]/g, ''); if (v !== spr.value) spr.value = v; m.answers[i] = v; $('sprPrev').innerHTML = S.math(v.replace(/^(-?\d*\.?\d+)\/(\d*\.?\d+)$/, '\\frac{$1}{$2}')); save(); };
      body.scrollTop = 0; try { window.scrollTo(0, 0); } catch (_) {}
    }
    body.addEventListener('click', (e) => {
      if (onReview) { const g = e.target.closest('[data-go]'); if (g) { m.cur = Number(g.dataset.go); draw(); } return; }
      const i = m.cur;
      const c = e.target.closest('[data-c]');
      if (c) { const k = c.dataset.c; m.answers[i] = m.answers[i] === k ? '' : k; if (m.elim[i]) m.elim[i] = m.elim[i].filter((z) => z !== k); save(); draw(); return; }
      const x = e.target.closest('[data-x]');
      if (x) { const k = x.dataset.x; const arr = m.elim[i] = m.elim[i] || []; if (arr.includes(k)) m.elim[i] = arr.filter((z) => z !== k); else { arr.push(k); if (m.answers[i] === k) m.answers[i] = ''; } save(); draw(); return; }
      if (e.target.closest('[data-mark]')) { m.flags[i] = !m.flags[i]; save(); draw(); return; }
      if (e.target.closest('[data-abc]')) { m.abc = !m.abc; save(); draw(); }
    });
    function gridHtml() {
      return '<div class="bb-legend"><span><i class="cur"></i>' + T('ex.s_viewing') + '</span><span><i class="un"></i>' + T('ex.s_unanswered') + '</span><span><i class="fl">🔖</i>' + T('ex.s_marked') + '</span></div><div class="bb-grid">' + m.questions.map((q, j) => '<button data-go="' + j + '" class="' + (m.answers[j] ? 'done' : 'un') + (j === m.cur && !onReview ? ' cur' : '') + (m.flags[j] ? ' fl' : '') + '">' + (j + 1) + '</button>').join('') + '</div>';
    }
    function reviewPage() {
      onReview = true;
      const un = m.questions.filter((_, j) => !m.answers[j]).length;
      body.innerHTML = '<div class="bb-check"><h2>' + T('ex.s_check_h') + '</h2><p class="muted">' + T('ex.s_check_d') + ' ' + (un ? T('ex.s_un_warn', { n: un }) : T('ex.s_all_done')) + '</p>' + gridHtml() + '<button class="ex-btn pri wide" data-submit>' + (m.drill ? T('ex.i_submit') : T('ex.s_submit_mod', { no: m.no })) + '</button></div>';
      body.querySelector('[data-submit]').onclick = () => submit(false);
      $('bbQ').textContent = T('ex.s_review_up');
      host.querySelector('[data-next]').textContent = T('ex.s_submit_arrow');
      host.querySelector('[data-prev]').disabled = false;
    }
    host.querySelector('[data-prev]').onclick = () => { if (onReview) { draw(); return; } if (m.cur > 0) { m.cur--; save(); draw(); } };
    host.querySelector('[data-next]').onclick = () => { if (onReview) return submit(false); if (m.cur < m.questions.length - 1) { m.cur++; save(); draw(); } else reviewPage(); };
    host.querySelector('[data-grid]').onclick = () => {
      const b = EX.sheet(gridHtml() + '<button class="ex-btn soft wide" data-rv>' + T('ex.s_check_page') + '</button>', { title: label });
      b.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) { EX.closeSheet(); m.cur = Number(g.dataset.go); save(); draw(); } if (e.target.closest('[data-rv]')) { EX.closeSheet(); reviewPage(); } });
    };
    host.querySelector('[data-dir]').onclick = () => openDirections(m);
    const cb = host.querySelector('[data-calc]'); cb && (cb.onclick = openCalc);
    const rb = host.querySelector('[data-ref]'); rb && (rb.onclick = openRef);
    host.querySelector('[data-exit]').onclick = () => { timer && timer.stop(); ctx.exit(); };
    $('tTime').onclick = () => { showTime = !showTime; $('tTime').classList.toggle('hid', !showTime); };
    async function submit(auto) {
      const un = m.questions.filter((_, j) => !m.answers[j]).length;
      if (!auto && un && !(await EX.confirm(m.drill ? T('ex.i_sub_t') : T('ex.s_sub_t_mod'), T('ex.s_sub_d', { n: un }), T('ex.s_submit_short')))) return;
      timer && timer.stop();
      gradeModule(m); save();
      S.nextModule(A, host, ctx);
    }
    if (exam) { m.endsAt = m.endsAt || Date.now() + m.minutes * 60000; save(); timer = EX.countdown(m.endsAt, (s) => { const t = $('tTime'); if (t) { t.textContent = showTime ? EX.fmtTime(s) : '⏱'; t.classList.toggle('low', s <= 300); } if (s === 300) EX.toast(T('ex.s_5min')); }, () => { EX.toast(T('ex.s_timeup_mod')); submit(true); }); }
    else { const t0 = Date.now(); timer = EX.countdown(Date.now() + 864e5, () => { const t = $('tTime'); if (t) t.textContent = showTime ? EX.fmtTime((Date.now() - t0) / 1000) : '⏱'; }); }
    draw();
  };

  const prefetch = {};
  function prefetchModule(A, idx) {
    const p = A.plan[idx]; if (!p || p.no !== 1 || prefetch[A.id + ':' + idx]) return;
    prefetch[A.id + ':' + idx] = genModule(p.section, 1, 'mixed').catch(() => null);
  }
  S.nextModule = async function (A, host, ctx) {
    const done = A.modules[A.step];
    if (done && !done.submitted) return S.render(A, host, ctx);
    const idx = A.modules.length;
    if (idx >= A.plan.length) return ctx.finishExam(S.result(A));
    const p = A.plan[idx];
    document.body.classList.add('in-test');
    const prev = A.modules[idx - 1];
    let route = 'mixed';
    if (p.no === 2) route = prev.correct / prev.total >= 0.6 ? 'hard' : 'easy';
    const isBreak = p.section === 'math' && p.no === 1 && prev && prev.section === 'rw';
    host.innerHTML = '<div class="tst"><header class="tst-bar"><button class="tst-x" data-exit aria-label="' + T('ex.exit_aria') + '">✕</button><div class="tst-t"><b>' + esc(A.title) + '</b><small>' + T('ex.s_switch') + '</small></div></header><div class="bb-inter" id="bbInter"></div></div>';
    host.querySelector('[data-exit]').onclick = ctx.exit;
    const box = $('bbInter');
    const pending = (async () => {
      const key = A.id + ':' + idx;
      let mod = p.no === 1 && prefetch[key] ? await prefetch[key] : null;
      if (!mod) mod = await genModule(p.section, p.no, route);
      if (p.no === 2) mod.route = route;
      return mod;
    })();
    const launch = async () => {
      const ld = EX.loading(box, T('ex.i_prep_s', { title: p.no === 2 ? 'Module 2' : 'Section 2 · Math' }), [T('ex.s_st4'), T('ex.s_st5'), T('ex.s_st6')]);
      try { const mod = await pending; ld.stop(); A.modules.push(mod); A.step = A.modules.length - 1; EX.active.save(A); if (A.plan[A.modules.length] && A.plan[A.modules.length].no === 1) prefetchModule(A, A.modules.length); S.render(A, host, ctx); }
      catch (e) { ld.stop(); EX.errorBox(box, e, () => S.nextModule(A, host, ctx)); }
    };
    if (isBreak) {
      box.innerHTML = '<div class="bb-break"><div class="big">☕</div><h2>' + T('ex.s_break_h') + '</h2><p class="muted">' + T('ex.s_break_d') + '</p><div class="sp-big" id="brT">10:00</div><button class="ex-btn pri wide" data-go>' + T('ex.s_break_go') + '</button></div>';
      const cd = EX.countdown(Date.now() + 600000, (s) => { const t = $('brT'); if (t) t.textContent = EX.fmtTime(s); }, () => launch());
      box.querySelector('[data-go]').onclick = () => { cd.stop(); launch(); };
    } else if (p.no === 2) {
      box.innerHTML = '<div class="bb-break"><div class="big">✅</div><h2>' + T('ex.s_m1_h') + '</h2><p class="muted">' + T('ex.s_m1_d', { name: esc(S.SEC[p.section].name) }) + '</p><button class="ex-btn pri wide" data-go>' + T('ex.s_m2_go') + '</button></div>';
      box.querySelector('[data-go]').onclick = launch;
    } else launch();
  };

  S.review = function (A, res) {
    const target = Number(S.cfg().target) || 1200;
    let h = '';
    if (res.total) {
      h += '<div class="rv-score">' + EX.ring(res.total - 400, 1200, String(res.total), T('ex.s_total_est')) + '<div class="rv-sc-t"><b>Digital SAT · ' + res.total + '/1600</b><span>' + (res.total >= target ? T('ex.i_goal_ok', { t: target }) : T('ex.s_goal_left', { n: target - res.total, t: target })) + '</span><small class="muted">' + T('ex.s_est_note') + '</small></div></div>';
    }
    ['rw', 'math'].forEach((s) => {
      const x = res.sections[s]; if (!x) return;
      h += '<div class="ex-card sat-sec"><div class="sat-sec-h"><b>' + S.SEC[s].ico + ' ' + S.SEC[s].name + '</b><span class="sat-sc">' + x.score + '<small>/800</small></span></div>' + EX.bar((x.score - 200) / 600) +
        '<div class="sat-mods">' + x.mods.map((md) => '<span>Module ' + md.no + (md.no === 2 ? ' (' + (md.route === 'hard' ? T('ex.s_hard') : T('ex.s_easy')) + ')' : '') + ': <b>' + md.correct + '/' + md.total + '</b></span>').join('') + '</div>' +
        (x.mods[1] && x.mods[1].route === 'easy' ? '<p class="muted small">' + T('ex.s_easy_branch') + '</p>' : '') + '</div>';
    });
    if (res.drill) {
      const p = res.drill.correct / res.drill.total;
      h += '<div class="rv-score">' + EX.ring(p * 100, 100, Math.round(p * 100) + '%', T('ex.s_ok_n', { n: res.drill.correct, total: res.drill.total })) + '<div class="rv-sc-t"><b>' + esc(A.title) + '</b><span>' + (p >= 0.8 ? T('ex.s_fb1') : p >= 0.6 ? T('ex.s_fb2') : T('ex.s_fb3')) + '</span></div></div>';
    }
    const doms = Object.keys(res.byDomain).map((k) => Object.assign({ key: k }, res.byDomain[k]));
    if (doms.length > 1 || !res.drill) {
      h += '<div class="ex-card"><h3>' + T('ex.s_by_dom') + '</h3>' + doms.map((d) => '<div class="ty-row"><span>' + esc(d.name) + '</span>' + EX.bar(d.ok / d.n, d.ok / d.n >= 0.75 ? 'ok' : d.ok / d.n >= 0.5 ? 'mid' : 'bad') + '<b>' + d.ok + '/' + d.n + '</b></div>').join('');
      const weak = doms.filter((d) => d.ok / d.n < 0.75).sort((a, b) => a.ok / a.n - b.ok / b.n)[0];
      if (weak) h += '<div class="tipcard"><b>' + T('ex.s_prio_t', { name: esc(weak.name) }) + '</b><p>' + T('ex.s_prio_d', { vi: esc((S.DOMAINS[weak.section].find((d) => d.key === weak.key) || {}).vi || '') }) + '</p><button class="ex-btn soft sm" data-drill="' + weak.section + ':' + weak.key + '">' + T('ex.s_drill_btn', { name: esc(weak.name) }) + '</button></div>';
      h += '</div>';
    }
    const skills = Object.keys(res.bySkill).map((k) => Object.assign({ k }, res.bySkill[k])).filter((x) => x.ok < x.n).sort((a, b) => (a.ok / a.n) - (b.ok / b.n)).slice(0, 4);
    if (skills.length) h += '<div class="ex-card"><h3>' + T('ex.s_wrong_skills') + '</h3>' + skills.map((x) => '<div class="ty-row"><span>' + esc(x.k) + '</span>' + EX.bar(x.ok / x.n, 'bad') + '<b>' + x.ok + '/' + x.n + '</b></div>').join('') + '</div>';
    const wrongN = A.modules.reduce((n, m) => n + m.questions.filter((q, i) => !S.isRight(q, m.answers[i])).length, 0);
    h += '<div class="rv-filter" id="rvF"><button class="on" data-f="all">' + T('ex.all') + '</button><button data-f="bad">' + T('ex.i_wrong_n', { n: wrongN }) + '</button><button data-f="flag">' + T('ex.i_flagged') + '</button></div><div class="rv-list" id="rvL">';
    A.modules.forEach((m) => {
      h += '<div class="rv-mod">' + (m.drill ? T('ex.s_questions') : S.SEC[m.section].name + ' · Module ' + m.no) + '</div>';
      m.questions.forEach((q, i) => {
        const g = m.answers[i] || '', ok = S.isRight(q, g);
        h += '<div class="rv-q ' + (ok ? 'ok' : 'bad') + '" data-st="' + (ok ? 'ok' : 'bad') + (m.flags[i] ? ' flag' : '') + '"><div class="rv-q-h"><span class="q-n">' + (i + 1) + '</span><span class="rv-mark">' + (ok ? '✓' : '✗') + '</span><span class="rv-type">' + esc(q.skill) + ' · ' + ({ easy: T('ex.s_easy'), medium: T('ex.s_med'), hard: T('ex.s_hard') }[q.difficulty]) + '</span></div>' +
          (q.passage ? '<details class="rv-pass"><summary>' + T('ex.s_passage') + '</summary><div>' + (q.section === 'math' ? S.math(q.passage) : esc(q.passage).replace(/\n/g, '<br>')) + '</div></details>' : '') + tableHtml(q.table) +
          '<p class="rv-p">' + (q.section === 'math' ? S.math(q.question) : esc(q.question)) + '</p>' +
          (q.type === 'mcq' ? '<div class="rv-chs">' + q.choices.map((c, j) => { const k = 'ABCD'[j]; return '<div class="' + (k === q.answer ? 'right' : k === g ? 'wrong' : '') + '"><b>' + k + '</b> ' + (q.section === 'math' ? S.math(c) : esc(c)) + (k === g ? ' <small>' + T('ex.s_you_chose') + '</small>' : '') + '</div>'; }).join('') + '</div>' : '<div class="rv-ans"><span>' + T('ex.i_you') + ' <b>' + (g ? esc(g) : T('ex.i_blank_html')) + '</b></span><span>' + T('ex.i_ans') + ' <b>' + esc([q.answer].concat(q.alts || []).join(' ' + T('ex.s_or') + ' ')) + '</b></span></div>') +
          (!g && q.type === 'mcq' ? '<p class="muted small">' + T('ex.s_blank_q') + '</p>' : '') + (q.explanation_vi ? '<p class="rv-ex">' + (q.section === 'math' ? S.math(q.explanation_vi) : esc(q.explanation_vi)) + '</p>' : '') + '</div>';
      });
    });
    h += '</div><div class="ex-card"><b>' + T('ex.i_audio_t') + '</b><p class="muted small">' + T('ex.s_audio_d') + '</p><div id="rvAudio"><button class="ex-btn soft" data-viaudio>' + T('ex.i_audio_btn') + '</button></div></div>';
    return {
      html: h,
      after(root, ctx) {
        const F = root.querySelector('#rvF');
        F.onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; EX.qsa('button', F).forEach((x) => x.classList.toggle('on', x === b)); EX.qsa('.rv-q', root).forEach((q) => { q.hidden = !(b.dataset.f === 'all' || q.dataset.st.includes(b.dataset.f)); }); };
        EX.qsa('[data-drill]', root).forEach((b) => (b.onclick = () => { const [sec, dom] = b.dataset.drill.split(':'); ctx.start('sat', { kind: 'sat_drill', section: sec, domain: dom, n: 10, route: 'mixed' }); }));
        const va = root.querySelector('[data-viaudio]');
        va.onclick = async () => {
          const items = []; A.modules.forEach((m) => m.questions.forEach((q, i) => { if (!S.isRight(q, m.answers[i]) && items.length < 8) items.push({ q, n: i + 1, mod: m }); }));
          const V = EX.explainVoice();
          const text = (V.vi ? 'Chào bạn, mình cùng chữa các câu sai nhé. ' : '') + (items.length ? items : []).map((x) => (x.mod.drill ? '' : 'Module ' + x.mod.no + ', ') + (V.vi ? 'câu ' : '') + x.n + '. ' + (V.vi ? 'Đáp án đúng là ' : '') + x.q.answer + '. ' + String(x.q.explanation_vi || '').replace(/\$/g, '')).join('\n');
          const box = root.querySelector('#rvAudio');
          if (!items.length) { box.innerHTML = '<p>' + T('ex.s_no_wrong') + '</p>'; return; }
          box.innerHTML = '<div class="ex-load sm"><div class="ex-spin"></div><b>' + T('ex.i_audio_making') + '</b></div>';
          try { const b = await EX.tts(text, { lang: V.lang, voice: 'Kore', style: V.vi ? 'Bạn là giáo viên luyện thi SAT người Việt thân thiện. Đọc rõ ràng, ấm áp, tốc độ vừa phải. Đọc công thức toán bằng lời tự nhiên.' : V.style }); box.innerHTML = '<audio controls src="' + URL.createObjectURL(b) + '"></audio>'; box.querySelector('audio').play().catch(() => {}); }
          catch (e) { box.innerHTML = '<p class="warnc">' + esc(EX.friendly(e)) + '</p>'; }
        };
      },
    };
  };
})();
