import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { h, clear, shuffle, sample, toast } from './util.js';
import { WavRecorder, playBlob, blobToBase64, recognize, matchRatio, recordingSupported } from './audio.js';

const TABS = [['ipa', 'IPA'], ['pairs', 'Minimal pairs'], ['stress', 'Trọng âm từ'], ['sentence', 'Trọng âm câu'], ['connected', 'Connected speech'], ['linking', 'Nối âm'],
  ['weak', 'Weak forms'], ['intonation', 'Ngữ điệu'], ['ukus', 'Anh – Mỹ'], ['shadow', 'Shadowing'], ['say', 'Ghi âm & đánh giá']];
const FUNCTION = new Set('a an the and but or so to of for from at in on by with as than that this these those is am are was were be been being have has had do does did can could will would shall should may might must i you he she it we they me him her us them my your his its our their not no if then there here what who'.split(' '));
const VOWEL_START = /^[aeiouɪʊəɒɔɑɜæʌɚɝ]/;
const NOTE = 'Âm thanh mẫu dùng giọng đọc của trình duyệt (Web Speech API), không phải bản thu người thật.';

const ipaOf = (word, accent) => { const w = Vocab.index.find((x) => x.word.toLowerCase() === word.toLowerCase()); return w ? (w.ipa || '') : ''; };
const strip = (s) => String(s || '').replace(/[\/ˈˌ]/g, '');

export function linkingMarks(sentence) {
  const toks = sentence.split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    const a = toks[i].replace(/[^A-Za-z']/g, ''), b = (toks[i + 1] || '').replace(/[^A-Za-z']/g, '');
    let kind = null;
    if (b && !/[,.!?;:]$/.test(toks[i])) {
      const ia = strip(ipaOf(a)), ib = strip(ipaOf(b));
      if (ia && ib) {
        const endV = /[aeiouɪʊəɒɔɑɜæʌɚɝːi]$/.test(ia), startV = VOWEL_START.test(ib);
        if (!endV && startV) kind = 'cv';
        else if (endV && startV) kind = /(iː|ɪ|eɪ|aɪ|ɔɪ|i)$/.test(ia) ? 'vj' : (/(uː|ʊ|əʊ|oʊ|aʊ)$/.test(ia) ? 'vw' : (/r(e)?$/i.test(a) ? 'r' : null));
        else if (!endV && !startV && ia.slice(-1) === ib[0]) kind = 'cc';
      }
    }
    out.push({ token: toks[i], link: kind });
  }
  return out;
}

export function intonationType(s) {
  const t = s.trim();
  if (/,\s*(isn't|aren't|don't|doesn't|didn't|won't|can't|haven't|hasn't|wasn't|weren't|is|are|do|does)\s+\w+\?$/i.test(t)) return 'tag';
  if (/\?$/.test(t)) return /^(what|where|when|why|how|who|which|whose)\b/i.test(t) ? 'wh' : 'yesno';
  if ((t.match(/,/g) || []).length >= 1 && /\band\b|\bor\b/i.test(t)) return 'list';
  return 'statement';
}

export function stressedWords(sentence) {
  return sentence.split(/\s+/).filter(Boolean).map((tok) => { const w = tok.replace(/[^A-Za-z']/g, '').toLowerCase(); return { token: tok, stressed: !!w && !FUNCTION.has(w) && !/n't$/.test(w) ? true : /n't$/.test(w) }; });
}

async function sentences(n = 40) {
  const ids = Object.values(Store.state.progress).filter((r) => r.reviews).map((r) => r.word_id);
  const pool = ids.length >= 10 ? ids : Vocab.index.slice(0, 300).map((w) => w.id);
  const words = await Vocab.words(sample(pool, Math.min(80, pool.length)));
  return words.filter((w) => w.example_en && w.example_en.split(' ').length >= 4).slice(0, n).map((w) => ({ en: w.example_en, vi: w.example_vi, word_id: w.id }));
}

export async function renderPronLab(view, params = {}, go) {
  const tab = params.tab || 'ipa';
  const pron = await Vocab.smart('pron');
  const L = pron.lessons;
  const accent = Store.state.settings.accent || 'us';
  const body = h('div', { class: 'card', style: { marginTop: '12px' } });
  clear(view).append(h('div', { class: 'card' }, h('h2', {}, '🔬 Pronunciation Lab'), h('p', { class: 'tiny muted' }, NOTE),
    h('div', { class: 'tabs' }, ...TABS.map(([k, l]) => h('button', { class: tab === k ? 'on' : '', onclick: () => go(`#/pronlab?tab=${k}`) }, l)))), body);
  const speakBtn = (text, opts = {}) => h('button', { class: 'btn sm', onclick: () => Pron.speak(text, opts) }, opts.label || '🔊');

  if (tab === 'ipa') {
    const detail = h('div', { class: 'small', style: { marginTop: '10px' } }, 'Chọn một âm để xem cách phát âm và từ ví dụ.');
    const grid = (type) => h('div', { class: 'row' }, ...pron.inventory.filter((p) => p.type === type).map((p) => h('button', { class: `btn sm ${p.hard_for_vi ? 'warn' : ''}`, title: p.hint_vi, onclick: async () => {
      const ids = (accent === 'uk' ? p.uk : p.us).length ? (accent === 'uk' ? p.uk : p.us) : (p.uk.length ? p.uk : p.us);
      const ws = ids.map((id) => Vocab.byId.get(id));
      clear(detail).append(h('h3', {}, `/${p.symbol}/`), h('p', {}, p.hint_vi), h('div', { class: 'list' }, ...ws.map((w) => h('div', { class: 'item' }, h('b', {}, w.word), h('span', { class: 'muted grow' }, w.ipa), speakBtn(w.word), speakBtn(w.word, { rate: 0.7, label: '🐢' })))),
        h('p', { class: 'tiny muted' }, 'Trình duyệt không đọc riêng lẻ từng âm vị, nên hãy nghe âm trong các từ ví dụ.'));
    } }, `/${p.symbol}/`)));
    body.append(h('h3', {}, 'Nguyên âm'), grid('vowel'), h('h3', { style: { marginTop: '10px' } }, 'Phụ âm'), grid('consonant'), h('p', { class: 'tiny muted' }, 'Ô màu cam: âm người Việt thường gặp khó khăn.'), detail);
  } else if (tab === 'pairs') {
    const sets = pron.minimal_pairs.filter((m) => m.accent === accent);
    const pick = Number(params.i || 0);
    const set = sets[pick] || sets[0];
    const area = h('div');
    body.append(h('p', { class: 'small muted' }, 'Cặp tối thiểu: hai từ chỉ khác nhau đúng một âm. Luyện tai phân biệt rồi tự ghi âm hai từ để so sánh.'),
      h('div', { class: 'row' }, ...sets.slice(0, 30).map((m, i) => h('button', { class: `btn sm ${i === pick ? 'pri' : ''}`, onclick: () => go(`#/pronlab?tab=pairs&i=${i}`) }, `/${m.a}/–/${m.b}/`))), area);
    const pairs = set.pairs.map(([a, b]) => [Vocab.byId.get(a), Vocab.byId.get(b)]);
    area.append(h('h3', { style: { marginTop: '10px' } }, `/${set.a}/ và /${set.b}/`), h('div', { class: 'list' }, ...pairs.map(([a, b]) => h('div', { class: 'item' }, h('b', {}, a.word), h('span', { class: 'muted' }, a.ipa), speakBtn(a.word), h('span', {}, '↔'), h('b', {}, b.word), h('span', { class: 'muted' }, b.ipa), speakBtn(b.word)))));
    const quiz = h('div', { class: 'card', style: { marginTop: '10px' } });
    area.append(quiz);
    let n = 0, ok = 0;
    const q = () => {
      if (n >= 8) { clear(quiz).append(h('b', {}, `Kết quả nghe phân biệt: ${ok}/8`), ' ', h('button', { class: 'btn sm', onclick: () => { n = 0; ok = 0; q(); } }, 'Làm lại')); return; }
      const [a, b] = pairs[Math.floor(Math.random() * pairs.length)];
      const target = Math.random() < 0.5 ? a : b;
      const t0 = performance.now();
      clear(quiz).append(h('div', { class: 'tiny muted' }, `Câu ${n + 1}/8 – nghe và chọn từ đúng`), h('div', { class: 'row' }, speakBtn(target.word, { label: '🔊 Nghe' }), speakBtn(target.word, { rate: 0.7, label: '🐢' })),
        h('div', { class: 'row', style: { marginTop: '6px' } }, ...[a, b].map((o) => h('button', { class: 'btn', onclick: async (e) => {
          const good = o.id === target.id; if (good) ok++;
          e.currentTarget.classList.add(good ? 'ok' : 'bad');
          await Store.attempt([{ word_id: target.id, activity: 'minimal_pair', correct: good, rt_ms: performance.now() - t0, answer: o.word, expected: target.word }]);
          n++; setTimeout(q, 700);
        } }, o.word))));
      setTimeout(() => Pron.speak(target.word), 150);
    };
    q();
  } else if (tab === 'stress') {
    const ids = Object.keys(pron.stress).filter((id) => pron.stress[id][accent] || pron.stress[id].uk);
    const learned = ids.filter((id) => Store.rec(id)?.reviews);
    const pool = sample(learned.length >= 10 ? learned : ids.filter((id) => ['A1', 'A2', 'B1'].includes(Vocab.byId.get(id).cefr)), 10);
    let i = 0, ok = 0;
    const show = () => {
      if (i >= pool.length) { clear(body).append(h('h3', {}, `Kết quả: ${ok}/${pool.length}`), h('button', { class: 'btn', onclick: () => go(`#/pronlab?tab=stress&r=${Date.now()}`) }, 'Làm lượt mới')); return; }
      const id = pool[i], w = Vocab.byId.get(id);
      const [syl, prim] = pron.stress[id][accent] || pron.stress[id].uk;
      const t0 = performance.now();
      clear(body).append(h('p', { class: 'small muted' }, 'Trọng âm chính rơi vào âm tiết thứ mấy?'), h('div', { class: 'fc', style: { minHeight: '120px' } }, h('div', { class: 'big' }, w.word), speakBtn(w.word, { accent, label: '🔊 Nghe' })),
        h('div', { class: 'row' }, ...Array.from({ length: syl }, (_, k) => h('button', { class: 'btn', onclick: async (e) => {
          const good = k === prim; if (good) ok++;
          e.currentTarget.classList.add(good ? 'ok' : 'bad');
          await Store.attempt([{ word_id: id, activity: 'stress_pick', correct: good, rt_ms: performance.now() - t0, answer: String(k + 1), expected: String(prim + 1) }]);
          body.append(h('p', {}, `${good ? '✅' : '❌'} Âm tiết ${prim + 1}/${syl}: ${w.ipa}`), h('button', { class: 'btn pri', onclick: () => { i++; show(); } }, 'Tiếp →'));
        } }, `Âm tiết ${k + 1}`))));
    };
    show();
  } else if (tab === 'sentence') {
    const ss = await sentences(12);
    body.append(h('p', {}, L.sentence_stress.intro_vi), h('ul', { class: 'small' }, ...L.sentence_stress.rules_vi.map((r) => h('li', {}, r))));
    for (const s of ss.slice(0, 6)) {
      const marks = stressedWords(s.en);
      const line = h('p', { style: { fontSize: '17px' } }, ...marks.map((m) => [m.stressed ? h('b', { style: { color: 'var(--brand)', textTransform: 'uppercase' } }, m.token) : h('span', { class: 'muted' }, m.token), ' ']));
      body.append(h('div', { class: 'item', style: { display: 'block' } }, line, h('div', { class: 'row' }, speakBtn(s.en), speakBtn(s.en, { rate: 0.75, label: '🐢' }), h('span', { class: 'tiny muted' }, s.vi))));
    }
    body.append(h('p', { class: 'tiny muted' }, 'Chữ IN HOA là từ nội dung thường được nhấn (đánh dấu tự động theo quy tắc từ nội dung/từ chức năng – người bản ngữ có thể nhấn khác để nhấn mạnh ý).'));
  } else if (tab === 'weak') {
    const W = L.weak_forms;
    body.append(h('h3', {}, W.title), h('p', {}, W.intro_vi), h('p', { class: 'small' }, W.rule_vi),
      h('div', { class: 'list' }, ...W.items.map(([w, strong, weak, ex]) => h('div', { class: 'item' }, h('b', { style: { width: '60px' } }, w), h('span', {}, `mạnh /${strong}/`), h('span', {}, `nhẹ /${weak}/`), h('span', { class: 'grow small' }, ex), speakBtn(ex), speakBtn(ex, { rate: 0.75, label: '🐢' })))));
  } else if (tab === 'linking') {
    const ss = await sentences(20);
    const legend = Object.fromEntries(L.linking.rules.map((r) => [r.auto, r]));
    body.append(h('h3', {}, L.linking.title), h('p', {}, L.linking.intro_vi), h('div', { class: 'list' }, ...L.linking.rules.map((r) => h('div', { class: 'item' }, h('b', {}, r.name), h('span', { class: 'grow small' }, r.vi), h('code', {}, r.example)))),
      h('h3', { style: { marginTop: '10px' } }, 'Câu có đánh dấu nối âm tự động'));
    for (const s of ss.filter((x) => linkingMarks(x.en).some((m) => m.link)).slice(0, 8)) {
      const marks = linkingMarks(s.en);
      body.append(h('div', { class: 'item', style: { display: 'block' } }, h('p', { style: { fontSize: '17px' } }, ...marks.map((m) => [m.token, m.link ? h('span', { title: legend[m.link]?.name, style: { color: 'var(--brand)', fontWeight: 800 } }, ' ‿ ') : ' '])), h('div', { class: 'row' }, speakBtn(s.en), speakBtn(s.en, { rate: 0.75, label: '🐢' }))));
    }
    body.append(h('p', { class: 'tiny muted' }, 'Dấu ‿ được tính từ phiên âm IPA của hai từ liền nhau trong bộ dữ liệu (phụ âm + nguyên âm, chèn /j/ /w/, linking r, phụ âm trùng).'));
  } else if (tab === 'connected') {
    body.append(h('h3', {}, L.connected_speech.title), ...L.connected_speech.items.map((it) => h('div', { class: 'item', style: { display: 'block' } }, h('b', {}, it.name), h('p', { class: 'small' }, it.vi),
      h('div', { class: 'row' }, ...it.examples.map((ex) => h('span', { class: 'chip' }, ex, ' ', speakBtn(ex.split('→')[0].trim())))))));
  } else if (tab === 'intonation') {
    const dl = (await Vocab.dialogues(Vocab.topics.topics[Math.floor(Math.random() * 30)].id)).flatMap((d) => d.lines.map((l) => l.en)).slice(0, 30);
    const ARROW = { statement: '↘', wh: '↘', yesno: '↗', list: '↗ … ↘', tag: '↘ / ↗' };
    body.append(h('h3', {}, L.intonation.title), ...L.intonation.patterns.map((p) => h('div', { class: 'item', style: { display: 'block' } }, h('b', {}, p.name), h('p', { class: 'small' }, p.vi), h('div', { class: 'row' }, ...p.examples.map((ex) => h('span', { class: 'chip' }, ex, ' ', speakBtn(ex.replace(/[↘↗]/g, ''))))))),
      h('h3', { style: { marginTop: '10px' } }, 'Luyện với câu trong hội thoại'),
      ...dl.slice(0, 10).map((s) => h('div', { class: 'item' }, h('span', { class: 'chip' }, ARROW[intonationType(s)]), h('span', { class: 'grow' }, s), speakBtn(s))));
  } else if (tab === 'ukus') {
    const cats = L.ukus.categories;
    const byCat = {};
    for (const [id, cs] of Object.entries(pron.ukus)) for (const c of cs) (byCat[c] = byCat[c] || []).push(id);
    body.append(h('h3', {}, L.ukus.title));
    for (const [k, c] of Object.entries(cats)) {
      const ids = (byCat[k] || []).filter((id) => ['A1', 'A2', 'B1'].includes(Vocab.byId.get(id).cefr)).slice(0, 6);
      const ws = await Vocab.words(ids);
      body.append(h('div', { class: 'item', style: { display: 'block' } }, h('b', {}, `${c.name} (${(byCat[k] || []).length} từ)`), h('p', { class: 'small' }, c.vi),
        h('div', { class: 'list' }, ...ws.map((w) => h('div', { class: 'item' }, h('b', { style: { minWidth: '90px' } }, w.word), h('span', {}, `🇬🇧 ${w.ipa_uk}`), speakBtn(w.word, { accent: 'uk' }), h('span', {}, `🇺🇸 ${w.ipa_us}`), speakBtn(w.word, { accent: 'us' }))))));
    }
    body.append(h('p', { class: 'tiny muted' }, `${Pron.label('uk')} · ${Pron.label('us')}`));
  } else if (tab === 'shadow' || tab === 'say') {
    await recordingTab(body, tab, params, pron, L);
  }
}

async function recordingTab(body, tab, params, pron, L) {
  const accent = Store.state.settings.accent || 'us';
  let target, wordId = null;
  if (tab === 'say') {
    const w = params.w && Vocab.byId.has(params.w) ? await Vocab.word(params.w) : (await Vocab.words(sample(Object.values(Store.state.progress).filter((r) => r.reviews).map((r) => r.word_id).concat(Vocab.index.slice(0, 50).map((x) => x.id)), 1)))[0];
    target = w.word; wordId = w.id;
    body.append(h('h3', {}, 'Ghi âm từ và đánh giá'), h('div', { class: 'row' }, h('b', { style: { fontSize: '26px' } }, w.word), h('span', { class: 'muted' }, accent === 'uk' ? w.ipa_uk : w.ipa_us)));
  } else {
    const ss = await sentences(10);
    const s = ss[Number(params.i || 0) % Math.max(1, ss.length)] || { en: 'Nice to meet you.', vi: 'Rất vui được gặp bạn.' };
    target = s.en; wordId = s.word_id || null;
    body.append(h('h3', {}, L.shadowing.title), h('ol', { class: 'small' }, ...L.shadowing.steps_vi.map((x) => h('li', {}, x))), h('p', { style: { fontSize: '18px' } }, s.en), h('p', { class: 'small muted' }, s.vi),
      h('a', { class: 'btn sm', href: `#/pronlab?tab=shadow&i=${Number(params.i || 0) + 1}` }, 'Câu khác →'));
  }
  const status = h('div', { class: 'small' });
  const result = h('div');
  const rec = new WavRecorder();
  let blob = null;
  const recBtn = h('button', { class: 'btn pri', onclick: async () => {
    if (rec.ctx) { blob = await rec.stop(); recBtn.textContent = '⏺ Ghi âm lại'; status.textContent = `Đã ghi ${rec.seconds.toFixed(1)} giây.`; tools.hidden = false; return; }
    try { await rec.start((b) => { blob = b; recBtn.textContent = '⏺ Ghi âm lại'; status.textContent = 'Đã dừng tự động sau 15 giây.'; tools.hidden = false; }); recBtn.textContent = '⏹ Dừng'; status.replaceChildren(h('span', { class: 'rec' }), ' Đang ghi… (tối đa 15 giây)'); }
    catch (e) { toast(`Không ghi âm được: ${e.message}`); }
  } }, '⏺ Ghi âm');
  const aiBtn = h('button', { class: 'btn', onclick: async () => {
    if (!blob) return;
    aiBtn.disabled = true; aiBtn.textContent = 'AI đang nghe…';
    try {
      const d = await Store.api('/api/v6/s/pron', { method: 'POST', body: JSON.stringify({ target, audio: await blobToBase64(blob), accent, word_id: wordId }) });
      const r = d.result;
      if (wordId) Store.state.events.push({ ts: Date.now() / 1000, word_id: wordId, activity: 'pron_say', correct: r.ok ? 1 : 0, rt_ms: null, confidence: null, hint: 0, self: 0, interval_before: Store.rec(wordId)?.interval_days ?? null });
      Store.refreshErrors();
      clear(result).append(h('div', { class: 'card', style: { marginTop: '8px' } }, h('b', {}, `AI nghe được: “${r.heard || '(không rõ)'}”`), h('div', {}, `Tỷ lệ khớp nội dung: ${Math.round(r.match_ratio * 100)}%`),
        h('p', {}, ...r.words.map((x) => [h('span', { style: { color: x.heard ? 'var(--ok)' : 'var(--bad)', fontWeight: 700 } }, x.word), ' '])),
        r.issues.length ? h('ul', { class: 'small' }, ...r.issues.map((x) => h('li', {}, h('b', {}, x.target), `: ${x.issue_vi}`, x.tip_vi ? ` — ${x.tip_vi}` : ''))) : h('p', { class: 'small' }, 'AI không phát hiện lỗi rõ ràng.'),
        r.overall_vi ? h('p', { class: 'small' }, r.overall_vi) : null, h('p', { class: 'tiny muted' }, r.disclaimer_vi)));
    } catch (e) { clear(result).append(h('p', { class: 'small', style: { color: 'var(--bad)' } }, e.message)); }
    aiBtn.disabled = false; aiBtn.textContent = '🤖 AI đánh giá phát âm';
  } }, '🤖 AI đánh giá phát âm');
  const srBtn = h('button', { class: 'btn', onclick: async () => {
    srBtn.disabled = true; srBtn.textContent = '🎙️ Hãy nói ngay…';
    try {
      const alts = await recognize(accent === 'uk' ? 'en-GB' : 'en-US');
      const best = alts.map((a) => ({ a, ...matchRatio(target, a) })).sort((x, y) => y.ratio - x.ratio)[0] || { a: '', ratio: 0, words: [] };
      const ok = best.ratio >= 0.9;
      if (wordId) await Store.attempt([{ word_id: wordId, activity: 'pron_say', correct: ok, answer: best.a, expected: target }]);
      clear(result).append(h('div', { class: 'card', style: { marginTop: '8px' } }, h('b', {}, `Trình duyệt nhận ra: “${best.a || '(không rõ)'}”`), h('div', {}, `Mức khớp nội dung: ${Math.round(best.ratio * 100)}%`),
        h('p', {}, ...best.words.map((x) => [h('span', { style: { color: x.heard ? 'var(--ok)' : 'var(--bad)', fontWeight: 700 } }, x.word), ' '])),
        h('p', { class: 'tiny muted' }, 'Đây là nhận dạng NỘI DUNG lời nói của trình duyệt, không phải chấm điểm phát âm. Một từ được nhận đúng chưa chắc đã phát âm chuẩn và ngược lại.')));
    } catch (e) { toast(e.message); }
    srBtn.disabled = false; srBtn.textContent = '🗣️ Nhận dạng nội dung (trình duyệt)';
  } }, '🗣️ Nhận dạng nội dung (trình duyệt)');
  const tools = h('div', { class: 'row', hidden: true }, h('button', { class: 'btn', onclick: () => blob && playBlob(blob) }, '▶ Nghe bản ghi của tôi'), h('button', { class: 'btn', onclick: () => Pron.speak(target, { accent }) }, '🔊 Nghe mẫu'),
    h('button', { class: 'btn', onclick: async () => { await Pron.speakAsync(target, { accent }); if (blob) playBlob(blob); } }, '🔁 Mẫu rồi tới tôi'), Store.mode === 'server' && Store.ai ? aiBtn : null);
  body.append(h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => Pron.speak(target, { accent }) }, '🔊 Mẫu'), h('button', { class: 'btn', onclick: () => Pron.speak(target, { accent, rate: 0.75 }) }, '🐢 0.75x')),
    recordingSupported() ? h('div', { class: 'row', style: { marginTop: '8px' } }, recBtn, srBtn) : h('p', { class: 'small', style: { color: 'var(--bad)' } }, 'Thiết bị/trình duyệt không cho phép ghi âm.'), status, tools, result,
    Store.mode === 'server' && Store.ai ? null : h('p', { class: 'tiny muted' }, 'Đánh giá phát âm bằng AI cần mở trong Telegram, bật đồng bộ và máy chủ có Gemini. Bạn vẫn có thể ghi âm, nghe lại và so với mẫu.'));
}
