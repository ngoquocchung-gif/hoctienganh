#!/usr/bin/env node
'use strict';
const path = require('path');
const assert = require('assert');
const VI = require('../bot/i18n/vi/app.json');
globalThis.AppI18n = { t: (k, v) => String(VI[k] || k).replace(/\{(\w+)\}/g, (m, n) => v && n in v ? v[n] : m) };
const Core = require(path.join(__dirname, '..', 'bot', 'webapp', 'vip_lesson_core.js'));

let passed = 0, failed = 0;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

function lessonFull() {
  return {
    title: 'Ordering food', level: 'A2', place: 'Restaurant',
    introduction_vi: 'Hôm nay chúng ta luyện gọi món tại nhà hàng.',
    study_guide_vi: { approach: 'Nhập vai', hook: 'Bạn là khách hàng đang đói bụng.', steps: [{ title: 'Nghe', action: 'Nghe hội thoại một lượt' }, { title: 'Nói', action: 'Đọc to phần của bạn' }], speaking_coach: 'Hãy nói chậm và rõ.', challenge: 'Gọi món mà không nhìn lời thoại' },
    situations: [
      { title: 'Arriving', context_vi: 'Bạn vừa bước vào nhà hàng.', context_en: 'You enter.', dialogue: [{ speaker: 'Waiter', text: 'Good evening. Are you ready to order?' }, { speaker: 'You', text: "Yes, I'm ready. I'd like the soup, please." }] },
      { title: 'Paying', context_en: 'You ask for the bill.', dialogue: [{ speaker: 'You', text: 'Can I have the bill?' }, { speaker: 'Waiter', text: '' }, { speaker: 'Waiter', text: "Sure, it's 12 dollars." }] },
    ],
    dialogue: [{ speaker: 'Waiter', text: 'Good evening. Are you ready to order?' }, { speaker: 'You', text: "Yes, I'm ready. I'd like the soup, please." }, { speaker: 'You', text: 'Can I have the bill?' }, { speaker: 'Waiter', text: "Sure, it's 12 dollars." }],
    vocabulary: [{ word: 'menu' }, { word: 'bill' }, { word: 'order' }],
  };
}
function lessonRootOnly() { return { title: 'Root', level: 'A1', dialogue: [{ speaker: 'A', text: 'Hello there.' }, { speaker: 'B', text: 'Hi! How are you?' }] }; }

function pcmB64(seconds) {
  const rate = 24000, n = Math.round(rate * seconds), buf = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / 8) * 8000), i * 2);
  return buf.toString('base64');
}
function resp(status, body, headers) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, headers: { get: k => (headers || {})[String(k).toLowerCase()] || null } };
}
function fakeWords(script, opts) {
  opts = opts || {};
  const words = []; let t = 300;
  script.segments.forEach(seg => {
    let ws = seg.text.split(/\s+/).filter(Boolean);
    if (opts.mutate) ws = opts.mutate(seg, ws);
    ws.forEach(w => { words.push({ text: w, start_offset: (t / 1000).toFixed(3) + 's', end_offset: ((t + 280) / 1000).toFixed(3) + 's' }); t += 320; });
    t += 500;
  });
  return { words, end: t };
}
function makeFetch(cfg) {
  const calls = { text: 0, tts: 0, uploadStart: 0, upload: 0, interactions: 0, filesGet: 0, del: 0, other: 0, ttsBodies: [], interactionBodies: [] };
  const fn = async (url, init) => {
    init = init || {};
    if (/:generateContent$/.test(url)) {
      const body = JSON.parse(init.body);
      if (!(body.generationConfig && body.generationConfig.responseModalities)) { calls.text++; return resp(500, { error: { message: 'text model not mocked' } }); }
      calls.tts++; calls.ttsBodies.push(body);
      if (cfg.tts === 'timeout') { const e = new Error('aborted'); e.name = 'AbortError'; throw e; }
      if (cfg.tts === 'network') throw new Error('Failed to fetch');
      if (typeof cfg.tts === 'number') return resp(cfg.tts, { error: { message: 'err ' + cfg.tts } });
      return resp(200, { candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcmB64(cfg.seconds || 30) } }] } }] });
    }
    if (/upload\/v1beta\/files$/.test(url)) { calls.uploadStart++; if (cfg.uploadFail) return resp(403, { error: { message: 'denied' } }); return resp(200, {}, { 'x-goog-upload-url': 'https://upload.example/u1' }); }
    if (url === 'https://upload.example/u1') { calls.upload++; return resp(200, { file: { name: 'files/abc', uri: 'https://generativelanguage.googleapis.com/v1beta/files/abc', state: 'ACTIVE' } }); }
    if (/v1beta\/interactions$/.test(url)) {
      calls.interactions++; const ib = JSON.parse(init.body); calls.interactionBodies.push(ib);
      const codes = ib.generation_config.transcription_config.language_codes || [];
      if (cfg.rejectCodes && codes.length) return resp(400, { error: { message: 'Invalid language code', status: 'INVALID_ARGUMENT' } });
      if (typeof cfg.transcribeFn === 'function') return cfg.transcribeFn(calls.interactions, ib, calls);
      if (cfg.transcribe === 'fail') return resp(500, { error: { message: 'boom' } });
      if (cfg.transcribe === 'empty') return resp(200, { id: 'i1', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: '', annotations: [] }] }] });
      const ann = (cfg.words || []).map(w => Object.assign({ type: 'word_info' }, w));
      return resp(200, { id: 'i1', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'x', annotations: ann }] }] });
    }
    if (init.method === 'DELETE') { calls.del++; return resp(200, {}); }
    calls.other++; return resp(404, {});
  };
  fn.calls = calls;
  return fn;
}
function memStore() {
  const recs = {};
  return {
    recs,
    async saveLessonAudio(jobId, blob, meta) { recs[jobId] = Object.assign(recs[jobId] || { jobId }, meta, { audioBlob: blob }); },
    async saveLessonAudioMeta(jobId, meta) { recs[jobId] = Object.assign(recs[jobId] || { jobId }, meta); },
    async getAudio(jobId) { return recs[jobId] || null; },
  };
}
function gem(fetchFn, extra) {
  return Core.createGemini(Object.assign({ fetch: fetchFn, getKeys: () => ['AIzaTESTKEY000000000000'], models: ['m'], ttsModels: ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'], ttsVoices: ['Kore'], sleep: async () => {} }, extra || {}));
}
function deps(fetchFn, store, logs) { return { ui: { step() {}, lessonAudio() {} }, store, fetch: fetchFn, sleep: async () => {}, log: m => logs && logs.push(m) }; }

test('script: guide + nhiều scene, không đọc trùng dialogue[] gốc, đúng thứ tự', () => {
  const sc = Core.buildLessonAudioScript(lessonFull());
  const ids = sc.segments.map(s => s.id);
  assert.deepStrictEqual(ids, ['guide-intro', 'guide-hook', 'guide-step-1', 'guide-step-2', 'guide-coach', 'guide-challenge', 'ctx-s1', 'dlg-s1-l1', 'dlg-s1-l2', 'ctx-s2', 'dlg-s2-l1', 'dlg-s2-l3']);
  assert.strictEqual(sc.segments.filter(s => s.type === 'dialogue_line').length, 4);
  sc.segments.forEach((s, i) => assert.strictEqual(s.sequence, i + 1));
  assert.strictEqual(sc.version, 3);
  const l = sc.segments.find(s => s.id === 'dlg-s2-l3');
  assert.strictEqual(l.line_index, 2); assert.strictEqual(l.situation_index, 1); assert.strictEqual(l.speaker, 'Waiter');
  assert.strictEqual(l.source_path, 'situations[1].dialogue[2]');
  assert.strictEqual(sc.segments.find(s => s.id === 'ctx-s2').language, 'en-US');
  assert.ok(!/guide_|dialogue_line|dlg-|Waiter:/.test(sc.ttsText), 'không đọc nhãn kỹ thuật / tên người nói');
  assert.ok(sc.ttsText.includes('Bước 1, Nghe: Nghe hội thoại một lượt.'));
});
test('script: bài chỉ có dialogue[] gốc', () => {
  const sc = Core.buildLessonAudioScript(lessonRootOnly());
  const d = sc.segments.filter(s => s.type === 'dialogue_line');
  assert.deepStrictEqual(d.map(s => s.id), ['dlg-root-l1', 'dlg-root-l2']);
  assert.strictEqual(d[0].source_path, 'dialogue[0]');
  assert.ok(sc.segments.some(s => s.type === 'guide_hook'), 'guide tự soạn vẫn có');
});
test('script: situations rỗng thì dùng dialogue[] gốc', () => {
  const L = lessonRootOnly(); L.situations = [{ title: 'x', dialogue: [] }];
  assert.strictEqual(Core.buildLessonAudioScript(L).segments.filter(s => s.type === 'dialogue_line').length, 2);
});
test('script: study guide thiếu field', () => {
  const L = lessonFull(); L.study_guide_vi = { hook: 'Chỉ có hook.' }; delete L.introduction_vi;
  const ids = Core.buildLessonAudioScript(L).segments.map(s => s.id);
  assert.strictEqual(ids[0], 'guide-hook'); assert.ok(!ids.includes('guide-coach')); assert.ok(!ids.includes('guide-step-1'));
});
test('script: chỉ có guide, không có hội thoại', () => {
  const sc = Core.buildLessonAudioScript({ title: 'G', study_guide_vi: { hook: 'Xin chào.', speaking_coach: 'Nói đi.' } });
  assert.ok(sc.segments.length >= 2); assert.strictEqual(sc.segments.filter(s => s.type === 'dialogue_line').length, 0);
});
test('script: ID ổn định giữa hai lần build', () => {
  assert.deepStrictEqual(Core.buildLessonAudioScript(lessonFull()), Core.buildLessonAudioScript(lessonFull()));
});

test('TTS thành công: đúng 1 HTTP request, 1 file WAV, không chia chunk, hội thoại 2 giọng', async () => {
  const f = makeFetch({ seconds: 20 }), g = gem(f);
  const sc = Core.buildLessonAudioScript(lessonFull());
  const a = await Core.createSingleLessonAudio(g, sc, { jobId: 'j1' });
  assert.strictEqual(f.calls.tts, 1); assert.strictEqual(a.httpRequestCount, 1);
  assert.strictEqual(a.mime, 'audio/wav'); assert.ok(Math.abs(a.seconds - 20) < 0.01);
  const body = f.calls.ttsBodies[0], text = body.contents[0].parts[0].text, sp = body.generationConfig.speechConfig;
  const lines = text.split('\n').slice(1);
  assert.strictEqual(lines.length, sc.segments.length, 'toàn bộ script trong 1 payload');
  lines.forEach((l, i) => assert.strictEqual(l.replace(/^S[12]: /, ''), sc.segments[i].text));
  assert.ok(!('languageCode' in sp), 'không ép languageCode cho script Việt–Anh');
  const conf = sp.multiSpeakerVoiceConfig.speakerVoiceConfigs;
  assert.deepStrictEqual(conf.map(c => c.speaker), ['S1', 'S2']);
  assert.ok(Core.MALE_VOICES.includes(conf[0].voiceConfig.prebuiltVoiceConfig.voiceName));
  assert.ok(Core.FEMALE_VOICES.includes(conf[1].voiceConfig.prebuiltVoiceConfig.voiceName));
  const waiter = sc.segments.map((s, i) => [s, lines[i]]).filter(x => x[0].speaker === 'Waiter');
  const you = sc.segments.map((s, i) => [s, lines[i]]).filter(x => x[0].speaker === 'You');
  assert.ok(waiter.every(x => x[1].startsWith('S1: ')) && you.every(x => x[1].startsWith('S2: ')), 'Waiter giọng nam, You giọng nữ');
  assert.strictEqual(a.speakers, 2);
  assert.strictEqual(g.state.ttsHttpCount.j1, 1);
});
test('giới tính: tên/vai rõ nam-nữ thắng gender AI ghi sai, tên trung tính theo field gender', () => {
  const L = lessonFull();
  L.situations.forEach(s => s.dialogue.forEach(t => { t.gender = 'female'; }));
  const sc = Core.buildLessonAudioScript(L);
  assert.ok(sc.segments.filter(s => s.speaker === 'Waiter').every(s => s.gender === 'male'), 'Waiter là vai nam -> giọng nam dù AI ghi female');
  assert.ok(sc.segments.filter(s => s.speaker === 'You').every(s => s.gender === 'female'));
  const c = Core.speakerCast(sc, { gender: 'female' });
  const tagOf = n => c.tags[sc.segments.findIndex(s => s.speaker === n)];
  assert.strictEqual(c.speakers.find(x => x.speaker === tagOf('Waiter')).gender, 'male');
  assert.strictEqual(c.speakers.find(x => x.speaker === tagOf('You')).gender, 'female');
  assert.notStrictEqual(c.speakers[0].voice, c.speakers[1].voice);
});
test('giới tính: tên nữ bị ghi male / tên nam bị ghi female đều được sửa theo tên', () => {
  const g = Core.speakerGenders({ situations: [{ dialogue: [
    { speaker: 'Anna', gender: 'male', text: 'Hi.' }, { speaker: 'Tom', gender: 'female', text: 'Hello.' }] }, { dialogue: [
    { speaker: 'Waitress Lan', gender: 'male', text: 'x' }, { speaker: 'Mr. Hùng', gender: 'female', text: 'y' }] }] });
  assert.deepStrictEqual([g.Anna, g.Tom, g['Waitress Lan'], g['Mr. Hùng']], ['female', 'male', 'female', 'male']);
  ['Alex', 'Sam', 'Chris', 'Kim', 'Linh', 'Hà', 'Thanh'].forEach(n => assert.strictEqual(Core.guessGender(n), '', n + ' là tên trung tính'));
});
test('giới tính: đoán theo tên khi bài cũ không có gender', () => {
  const g = Core.speakerGenders({ situations: [{ dialogue: [{ speaker: 'Mr. Brown', text: 'Hi.' }, { speaker: 'Anna', text: 'Hello.' }] }, { dialogue: [{ speaker: 'A', text: 'x' }, { speaker: 'B', text: 'y' }] }] });
  assert.strictEqual(g['Mr. Brown'], 'male'); assert.strictEqual(g.Anna, 'female');
  assert.notStrictEqual(g.A, g.B);
});
test('hai người cùng giới: hai giọng khác nhau cùng giới', () => {
  const L = { title: 'x', situations: [{ title: 's', dialogue: [{ speaker: 'Lisa', gender: 'female', text: 'Hi there.' }, { speaker: 'Emma', gender: 'female', text: 'Hello, Lisa.' }] }] };
  const c = Core.speakerCast(Core.buildLessonAudioScript(L), { gender: 'male' });
  assert.ok(c.speakers.every(x => x.gender === 'female' && Core.FEMALE_VOICES.includes(x.voice)));
  assert.notStrictEqual(c.speakers[0].voice, c.speakers[1].voice);
  const sc = Core.buildLessonAudioScript(L), d = sc.segments.map((s, i) => [s, c.tags[i]]).filter(x => x[0].type === 'dialogue_line');
  assert.notStrictEqual(d[0][1], d[1][1]);
});
test('lời giáo viên dùng giọng giáo viên đang chọn (cùng giới)', () => {
  const sc = Core.buildLessonAudioScript(lessonFull());
  const c = Core.speakerCast(sc, { gender: 'male', voice: 'Achird' });
  const s1 = c.speakers.find(x => x.speaker === 'S1');
  assert.strictEqual(s1.voice, 'Achird');
  sc.segments.forEach((s, i) => { if (s.speaker === 'Teacher' || s.speaker === 'Narrator') assert.strictEqual(c.tags[i], 'S1'); });
});
test('biểu cảm: emotion + delivery vào script, nhãn [..] trước câu thoại trong request, không vào ttsText/timeline', () => {
  const L = lessonFull();
  L.situations[0].dialogue[0].emotion = 'Cheerful!'; L.situations[0].dialogue[0].delivery = 'warmly, with a smile [laughs] 123';
  L.situations[0].dialogue[1].emotion = 'hungry';
  const sc = Core.buildLessonAudioScript(L);
  const l1 = sc.segments.find(s => s.id === 'dlg-s1-l1'), l2 = sc.segments.find(s => s.id === 'dlg-s1-l2');
  assert.strictEqual(l1.cue, 'cheerful, warmly, with a smile laughs'); assert.strictEqual(l2.cue, 'hungry');
  assert.ok(!sc.ttsText.includes('cheerful') && !sc.ttsText.includes('['), 'ttsText chỉ có lời thoại');
  const c = Core.speakerCast(sc, { gender: 'female' }), lines = c.text.split('\n');
  assert.strictEqual(lines[0], Core.DIRECTOR_NOTE);
  assert.ok(lines.includes('S1: [cheerful, warmly, with a smile laughs] ' + l1.text));
  assert.ok(lines.includes('S2: [hungry] ' + l2.text));
  assert.ok(lines.slice(1).filter(x => /\[/.test(x)).length === 2, 'chỉ câu thoại có cảm xúc mới có nhãn, lời giáo viên không có');
});
test('biểu cảm: emotion trùng trong delivery không lặp, quá dài thì cắt theo từ', () => {
  assert.strictEqual(Core.lineCue({ emotion: 'nervous', delivery: 'nervous, speaking fast' }), 'nervous, speaking fast');
  assert.strictEqual(Core.lineCue({ emotion: 'happy', delivery: '' }), 'happy');
  const long = Core.cueText('very very very very very very very very very very long');
  assert.ok(long.length <= 48 && !/ $/.test(long));
});
test('một người nói / không hội thoại: giữ một giọng như cũ', () => {
  assert.strictEqual(Core.speakerCast(Core.buildLessonAudioScript({ title: 'G', study_guide_vi: { hook: 'Xin chào.' } })), null);
});
test('TTS nhiều giọng bị từ chối (400): thử dạng payload kia rồi lùi về 1 giọng', async () => {
  let n = 0;
  const base = makeFetch({ seconds: 5 });
  const f = async (url, init) => { if (/:generateContent$/.test(url) && JSON.parse(init.body).generationConfig.speechConfig.multiSpeakerVoiceConfig) { n++; base.calls.tts++; return resp(400, { error: { message: 'multi not supported' } }); } return base(url, init); };
  f.calls = base.calls;
  const a = await Core.createSingleLessonAudio(gem(f), Core.buildLessonAudioScript(lessonFull()), {});
  assert.strictEqual(n, 2); assert.strictEqual(a.httpRequestCount, 3); assert.strictEqual(a.speakers, 1);
});
test('TTS script rất dài (> ngưỡng cũ 2800 ký tự) vẫn 1 request, không chunk', async () => {
  const L = lessonFull(); for (let i = 0; i < 40; i++) L.situations[0].dialogue.push({ speaker: 'You', text: 'This is a fairly long practice sentence number ' + i + ' for the test.' });
  const sc = Core.buildLessonAudioScript(L); assert.ok(sc.charCount > 2800);
  const f = makeFetch({}); await Core.createSingleLessonAudio(gem(f), sc, {});
  assert.strictEqual(f.calls.tts, 1);
});
test('TTS vượt giới hạn: dừng trước khi gửi (0 request)', async () => {
  const f = makeFetch({}), g = gem(f, { limits: { single_tts_max_chars: 100 } });
  await assert.rejects(Core.createSingleLessonAudio(g, Core.buildLessonAudioScript(lessonFull()), {}), e => e.kind === 'too_long' && e.ttsInfo.httpRequestCount === 0);
  assert.strictEqual(f.calls.tts, 0);
});
for (const [label, cfg, status] of [['HTTP 500', 500, 'failed'], ['HTTP 503', 503, 'failed'], ['HTTP 429', 429, 'failed'], ['HTTP 400 (không thử payload khác)', 400, 'failed'], ['timeout', 'timeout', 'unknown'], ['mất mạng', 'network', 'unknown']]) {
  test('TTS lỗi ' + label + ': không retry, đúng 1 request, status=' + status, async () => {
    const f = makeFetch({ tts: cfg }), g = gem(f);
    await assert.rejects(Core.createSingleLessonAudio(g, Core.buildLessonAudioScript(lessonFull()), { cast: null }), e => e.ttsStatus === status && e.ttsInfo.httpRequestCount === 1);
    assert.strictEqual(f.calls.tts, 1);
  });
}
test('legacy synthesize() vẫn còn cho tính năng cũ (chunking chỉ ở đường cũ)', () => {
  assert.strictEqual(typeof gem(makeFetch({})).synthesize, 'function');
  assert.ok(Core.splitForTts('a\n'.repeat(5000), 2800).length > 1);
});

test('Transcribe: body đúng model/VERBATIM/word timestamps, không ép language_codes', () => {
  const b = Core.transcribeBody('gemini-3.5-transcribe', 'u', 'audio/wav', {});
  assert.strictEqual(b.model, 'gemini-3.5-transcribe');
  assert.deepStrictEqual(b.generation_config.transcription_config, { mode: { type: 'verbatim', timestamp_granularities: ['word'] } });
  assert.deepStrictEqual(b.input[0], { type: 'audio', uri: 'u', mime_type: 'audio/wav' });
});
test('offsetMs: "0.100s", số giây, {seconds,nanos}', () => {
  assert.strictEqual(Core.offsetMs('0.100s'), 100); assert.strictEqual(Core.offsetMs('12.5s'), 12500); assert.strictEqual(Core.offsetMs(1.25), 1250);
  assert.strictEqual(Core.offsetMs({ seconds: '2', nanos: 500000000 }), 2500); assert.ok(isNaN(Core.offsetMs('abc')));
});
function alignWith(mutate, durExtra) {
  const sc = Core.buildLessonAudioScript(lessonFull()), fw = fakeWords(sc, { mutate });
  const words = Core.parseTranscribeWords({ steps: [{ content: [{ text: 'x', annotations: fw.words.map(w => Object.assign({ type: 'word_info' }, w)) }] }] }).words;
  return { sc, al: Core.alignLessonTimeline(sc.segments, words, fw.end + (durExtra || 0)), dur: fw.end + (durExtra || 0) };
}
function checkInvariants(al, dur) {
  let prev = -1;
  al.segments.forEach(s => {
    if (s.timing_status === 'unmatched') { assert.strictEqual(s.start_ms, null); assert.strictEqual(s.end_ms, null); return; }
    assert.ok(s.start_ms >= 0 && s.start_ms < s.end_ms && s.end_ms <= dur, 'trong duration: ' + JSON.stringify(s));
    if (s.timing_status === 'matched' || s.timing_status === 'estimated') { assert.ok(s.start_ms >= prev - 1, 'không đảo thứ tự ' + s.id); prev = s.end_ms; }
  });
}
test('align: khớp chính xác -> mọi đoạn matched, thời gian hợp lệ', () => {
  const { al, dur } = alignWith(); assert.strictEqual(al.status, 'ok'); assert.strictEqual(al.summary.matched, al.segments.length); checkInvariants(al, dur);
});
test('align: dấu câu khác + contractions (I\'m -> I am, it\'s -> it is, 12 -> twelve)', () => {
  const { al, dur } = alignWith((seg, ws) => ws.join(' ').replace(/I'm/g, 'I am').replace(/it's/g, 'it is').replace(/12/g, 'twelve').replace(/[.,?!]/g, '').split(' '));
  assert.strictEqual(al.status, 'ok'); checkInvariants(al, dur);
});
test('align: thiếu từ / nhận sai vài từ -> vẫn matched hoặc low_confidence, không bịa', () => {
  const { al, dur } = alignWith((seg, ws) => seg.id === 'dlg-s1-l2' ? ws.slice(0, 2) : seg.id === 'guide-coach' ? ws.map(w => w + 'x') : ws);
  const l2 = al.segments.find(s => s.id === 'dlg-s1-l2'); assert.ok(['matched', 'low_confidence', 'unmatched'].includes(l2.timing_status));
  assert.ok(al.segments.find(s => s.id === 'dlg-s2-l3').timing_status === 'matched'); checkInvariants(al, dur);
});
test('align: đoạn bị bỏ hẳn trong audio -> unmatched, start/end = null', () => {
  const { al, dur } = alignWith((seg, ws) => seg.id === 'dlg-s2-l1' ? [] : ws);
  const s = al.segments.find(x => x.id === 'dlg-s2-l1'); assert.notStrictEqual(s.timing_status, 'matched', 'không được phát');
  assert.ok(!Core.segmentPlayable(s, dur));
  assert.strictEqual(al.status, 'partial'); checkInvariants(al, dur);
});
test('align: từ lặp (filler / nói lắp) không làm lệch đoạn sau', () => {
  const { al, dur } = alignWith((seg, ws) => seg.id === 'dlg-s1-l1' ? ['um', 'Good', 'Good', 'evening.'].concat(ws.slice(2)) : ws);
  assert.strictEqual(al.segments.find(s => s.id === 'dlg-s1-l2').timing_status, 'matched'); checkInvariants(al, dur);
});
test('align: Việt–Anh, Transcribe trả thiếu dấu tiếng Việt vẫn khớp', () => {
  const fold = w => w.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  const { al, dur } = alignWith((seg, ws) => seg.language === 'vi-VN' ? ws.map(fold) : ws);
  assert.strictEqual(al.status, 'ok'); checkInvariants(al, dur);
});
test('align: timestamp rỗng -> failed, không có thời gian bịa', () => {
  const sc = Core.buildLessonAudioScript(lessonFull()), al = Core.alignLessonTimeline(sc.segments, [], 60000);
  assert.strictEqual(al.status, 'failed'); al.segments.forEach(s => { assert.strictEqual(s.start_ms, null); assert.strictEqual(s.timing_status, 'unmatched'); });
});
test('align: duration audio ngắn hơn timestamp -> cắt/loại, không vượt duration', () => {
  const sc = Core.buildLessonAudioScript(lessonFull()), fw = fakeWords(sc);
  const words = Core.parseTranscribeWords({ steps: [{ content: [{ annotations: fw.words.map(w => Object.assign({ type: 'word_info' }, w)) }] }] }).words;
  const dur = Math.round(fw.end / 2), al = Core.alignLessonTimeline(sc.segments, words, dur); checkInvariants(al, dur);
});
test('align: duration lỗi (0) -> dùng mốc từ cuối, đánh dấu duration_source=words', () => {
  const sc = Core.buildLessonAudioScript(lessonFull()), fw = fakeWords(sc);
  const words = Core.parseTranscribeWords({ steps: [{ content: [{ annotations: fw.words.map(w => Object.assign({ type: 'word_info' }, w)) }] }] }).words;
  const al = Core.alignLessonTimeline(sc.segments, words, 0); assert.strictEqual(al.summary.duration_source, 'words'); checkInvariants(al, al.summary.duration_ms);
});
test('segmentPlayable chỉ nhận matched/estimated + thời gian hợp lệ', () => {
  assert.ok(Core.segmentPlayable({ timing_status: 'matched', start_ms: 1, end_ms: 5 }, 10));
  assert.ok(Core.segmentPlayable({ timing_status: 'estimated', start_ms: 1, end_ms: 5 }, 10));
  assert.ok(!Core.segmentPlayable({ timing_status: 'unmatched', start_ms: null, end_ms: null }, 10));
  assert.ok(!Core.segmentPlayable({ timing_status: 'low_confidence', start_ms: 1, end_ms: 5 }, 10));
  assert.ok(!Core.segmentPlayable({ timing_status: 'matched', start_ms: 5, end_ms: 5 }, 10));
  assert.ok(!Core.segmentPlayable({ timing_status: 'matched', start_ms: 1, end_ms: 50 }, 10));
});

test('makeLessonAudio: TTS ok + Transcribe ok -> TTS=1, Transcribe tính riêng, timeline lưu theo jobId', async () => {
  const L = lessonFull(), sc = Core.buildLessonAudioScript(L), fw = fakeWords(sc);
  const f = makeFetch({ seconds: fw.end / 1000 + 1, words: fw.words }), st = memStore(), logs = [];
  const r = await Core.makeLessonAudio(deps(f, st, logs), 'job1', L, gem(f), {});
  assert.strictEqual(f.calls.tts, 1, 'tts_http_request_count === 1');
  assert.strictEqual(r.httpRequestCount, 1); assert.strictEqual(r.tts, 'ok'); assert.strictEqual(r.transcribe, 'ok'); assert.strictEqual(r.alignment, 'ok');
  assert.strictEqual(f.calls.interactions, 1); assert.strictEqual(f.calls.uploadStart, 1);
  assert.strictEqual(f.calls.interactionBodies[0].model, 'gemini-3.5-transcribe');
  const rec = st.recs.job1; assert.ok(rec.audioBlob instanceof Blob); assert.strictEqual(rec.audioMime, 'audio/wav');
  assert.strictEqual(rec.ttsStatus, 'ok'); assert.strictEqual(rec.transcribeStatus, 'completed'); assert.strictEqual(rec.audioTimeline.segments.length, sc.segments.length);
  assert.strictEqual(rec.ttsHttpRequestCount, 1);
  assert.ok(logs.some(m => /tts_http_request_count=1 tts_status=ok/.test(m)));
  assert.ok(!logs.some(m => /AIza/.test(m)), 'không log API key');
  assert.ok(!JSON.stringify(rec.audioTimeline).includes('AIza'));
  checkInvariants(rec.audioTimeline, rec.audioDurationMs);
});
test('makeLessonAudio: TTS ok + Transcribe lỗi -> audio vẫn lưu, timeline failed, TTS=1', async () => {
  const f = makeFetch({ seconds: 30, transcribe: 'fail' }), st = memStore();
  const r = await Core.makeLessonAudio(deps(f, st), 'job2', lessonFull(), gem(f), {});
  assert.strictEqual(r.tts, 'ok'); assert.strictEqual(r.transcribe, 'fail'); assert.strictEqual(f.calls.tts, 1);
  assert.ok(st.recs.job2.audioBlob); assert.strictEqual(st.recs.job2.transcribeStatus, 'failed'); assert.ok(st.recs.job2.audioTimeline.error);
});
test('makeLessonAudio: Files API bị chặn -> transcribe fail, không gọi TTS lần 2', async () => {
  const f = makeFetch({ seconds: 30, uploadFail: true }), st = memStore();
  const r = await Core.makeLessonAudio(deps(f, st), 'job2b', lessonFull(), gem(f), {});
  assert.strictEqual(r.transcribe, 'fail'); assert.strictEqual(f.calls.tts, 1); assert.strictEqual(f.calls.interactions, 0);
});
test('makeLessonAudio: Transcribe trả rỗng -> no_timestamps, không bịa timeline', async () => {
  const f = makeFetch({ seconds: 30, transcribe: 'empty' }), st = memStore();
  const r = await Core.makeLessonAudio(deps(f, st), 'job2c', lessonFull(), gem(f), {});
  assert.strictEqual(r.transcribe, 'fail'); assert.strictEqual(st.recs.job2c.audioTimeline.segments.length, 0);
});
test('makeLessonAudio: TTS timeout -> status unknown, không tự gửi lại, không ghi đè audio cũ', async () => {
  const f = makeFetch({ tts: 'timeout' }), st = memStore(); st.recs.job3 = { jobId: 'job3', viBlob: new Blob(['old']), enBlob: new Blob(['old2']) };
  const r = await Core.makeLessonAudio(deps(f, st), 'job3', lessonFull(), gem(f), {});
  assert.strictEqual(r.tts, 'unknown'); assert.strictEqual(f.calls.tts, 1); assert.strictEqual(f.calls.interactions, 0);
  assert.strictEqual(st.recs.job3.ttsStatus, 'unknown'); assert.ok(st.recs.job3.viBlob && st.recs.job3.enBlob, 'không xóa viBlob/enBlob cũ');
});
test('retimeLessonAudio (Căn lại thời gian): 0 request TTS', async () => {
  const L = lessonFull(), sc = Core.buildLessonAudioScript(L), fw = fakeWords(sc);
  const f1 = makeFetch({ seconds: fw.end / 1000 + 1, transcribe: 'fail' }), st = memStore();
  await Core.makeLessonAudio(deps(f1, st), 'job4', L, gem(f1), {});
  const f2 = makeFetch({ words: fw.words });
  const r = await Core.retimeLessonAudio(deps(f2, st), 'job4', L, gem(f2));
  assert.strictEqual(f2.calls.tts, 0, 'retry Transcribe không gọi TTS'); assert.strictEqual(f2.calls.interactions, 1);
  assert.strictEqual(r.alignment, 'ok'); assert.strictEqual(st.recs.job4.audioTimeline.alignment_status, 'ok');
});
test('retimeLessonAudio khi không có file audio: báo lỗi, 0 request', async () => {
  const f = makeFetch({}), r = await Core.retimeLessonAudio(deps(f, memStore()), 'nope', lessonFull(), gem(f));
  assert.strictEqual(r.transcribe, 'fail'); assert.strictEqual(f.calls.tts + f.calls.interactions + f.calls.uploadStart, 0);
});
test('finishLesson: cả quy trình tạo bài chỉ 1 TTS POST', async () => {
  const L = lessonFull(), sc = Core.buildLessonAudioScript(L), fw = fakeWords(sc);
  const f = makeFetch({ seconds: fw.end / 1000 + 1, words: fw.words }), st = memStore(); st.saveLesson = async () => {};
  const d = deps(f, st); d.api = { post: async () => { throw new Error('no image'); }, blob: async () => null };
  const res = await Core.finishLesson(d, 'job5', L, gem(f), null, null);
  assert.strictEqual(f.calls.tts, 1); assert.strictEqual(res.audio.main, 'ok'); assert.strictEqual(res.audio.ttsHttpRequestCount, 1); assert.strictEqual(res.audio.alignment, 'ok');
});

function lessonCheckin() {
  return {
    title: 'Airport check-in', level: 'A2', place: 'Changi Airport',
    introduction_vi: 'Bài học này giúp bạn tự tin làm thủ tục tại quầy check-in sân bay bằng tiếng Anh cơ bản.',
    study_guide_vi: { hook: 'Hãy tưởng tượng bạn đang đứng trước quầy check-in tại sân bay Changi.', steps: [{ title: 'Chào hỏi', action: "Nói rõ ràng câu: 'Good morning. Here is my passport.'" }, { title: 'Chọn ghế', action: "Yêu cầu ghế cửa sổ: 'Can I have a window seat, please?'" }], speaking_coach: 'Hãy nói chậm và rõ ràng.', challenge: 'Tự đóng vai hành khách mà không nhìn lời thoại' },
    situations: [
      { title: 'Hộ chiếu', context_vi: 'Bạn bước đến quầy và đưa hộ chiếu cho nhân viên.', dialogue: [{ speaker: 'Agent', text: 'Good morning. May I see your passport and ticket, please?' }, { speaker: 'You', text: 'Good morning. Here is my passport and ticket.' }, { speaker: 'Agent', text: 'Thank you. Where are you flying today?' }, { speaker: 'You', text: 'I am flying to Tokyo.' }] },
      { title: 'Hành lý', context_vi: 'Nhân viên hỏi về hành lý ký gửi của bạn.', dialogue: [{ speaker: 'Agent', text: 'Do you have any bags to check in?' }, { speaker: 'You', text: 'Yes, I have one suitcase.' }, { speaker: 'Agent', text: 'Please put it on the scale.' }, { speaker: 'You', text: 'Okay. Is it too heavy?' }] },
      { title: 'Chọn ghế', context_vi: 'Bạn muốn chọn chỗ ngồi gần cửa sổ.', dialogue: [{ speaker: 'Agent', text: 'Would you like a window or an aisle seat?' }, { speaker: 'You', text: 'Can I have a window seat, please?' }, { speaker: 'Agent', text: 'Of course. Here is your boarding pass.' }, { speaker: 'You', text: 'Thank you very much.' }, { speaker: 'Agent', text: 'Goodbye.' }] },
    ],
    vocabulary: [{ word: 'passport' }, { word: 'boarding pass' }, { word: 'aisle' }],
  };
}
function lcg(seed) { let x = seed >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
function speechSim(sc, o) {
  o = o || {}; const R = lcg(o.seed || 3), words = [], truth = [], spans = [];
  let t = 300;
  sc.segments.forEach(seg => {
    const ws = seg.text.split(/\s+/).filter(Boolean), isEn = seg.language === 'en-US', st = t, skip = o.skip === seg.id; let last = t;
    if (!skip) ws.forEach(w => {
      const syl = Math.max(1, (w.toLowerCase().match(/[aeiouyàáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹ]+/g) || []).length);
      const d = Math.round((isEn ? 250 : 190) * syl * (0.85 + R() * 0.3));
      spans.push([t, t + d]); last = t + d;
      if (!isEn || o.en === 'correct') words.push({ word: w, start_ms: t, end_ms: t + d });
      t += d + 20 + Math.round(R() * 30);
      if (/[.?!]$/.test(w)) t += 250 + Math.round(R() * 200); else if (/[,:;]$/.test(w)) t += 120;
    });
    if (!skip && isEn && o.en === 'translate') { const n = ws.length + 2; for (let k = 0; k < n; k++) words.push({ word: ['chào', 'buổi', 'sáng', 'cho', 'tôi', 'xem', 'hộ', 'chiếu'][k % 8], start_ms: Math.round(st + (last - st) * k / n), end_ms: Math.round(st + (last - st) * (k + 0.9) / n) }); }
    truth.push({ id: seg.id, lang: seg.language, s: st, e: last, skipped: skip });
    if (!skip) t += 450 + Math.round(R() * 450);
  });
  let dur = t + 300, sp = spans, wd = words;
  if (o.cutAt) { dur = o.cutAt; sp = spans.filter(x => x[0] < dur).map(x => [x[0], Math.min(x[1], dur)]); wd = words.filter(w => w.end_ms <= dur); }
  words.sort((a, b) => a.start_ms - b.start_ms);
  const rate = 16000, n = Math.round(rate * dur / 1000), pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = Math.round((R() - 0.5) * 10);
  sp.forEach(([s0, e0]) => {
    const a = Math.round(s0 * rate / 1000), b = Math.min(n, Math.round(e0 * rate / 1000)), f0 = 110 + R() * 90;
    for (let i = a; i < b; i++) { const tt = (i - a) / rate, env = Math.sin(Math.PI * (i - a) / (b - a)) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4.5 * tt)); pcm[i] += Math.round(env * (Math.sin(2 * Math.PI * f0 * tt) * 6000 + (R() - 0.5) * 1200)); }
  });
  return { words: wd, truth, dur, wav: Core.pcmToWav([new Uint8Array(pcm.buffer)], rate, 1), allWords: words };
}
function wrongPlays(al, sim) {
  const bad = [];
  al.segments.forEach((x, k) => {
    if (!Core.segmentPlayable(x, sim.dur)) return;
    const tr = sim.truth[k];
    if (tr.skipped) { bad.push(x.id + ' (câu bị bỏ mà vẫn phát)'); return; }
    if (x.start_ms > tr.s + 300 || x.end_ms < tr.e - 300) bad.push(x.id + ' cắt mất lời');
    const nx = sim.truth.slice(k + 1).find(z => !z.skipped), pv = sim.truth.slice(0, k).reverse().find(z => !z.skipped);
    if ((nx && x.end_ms > nx.s + 50) || (pv && x.start_ms < pv.e - 50)) bad.push(x.id + ' lấn câu kề');
  });
  return bad;
}
function langCount(al, sc, lang) { let ok = 0, n = 0; al.segments.forEach((x, k) => { if (sc.segments[k].language !== lang) return; n++; if (Core.segmentPlayable(x, al.summary.duration_ms)) ok++; }); return ok + '/' + n; }

test('tái hiện lỗi: Transcribe không trả chữ tiếng Anh, không có PCM -> tiếng Anh KHÔNG được bịa thời gian', () => {
  const sc = Core.buildLessonAudioScript(lessonCheckin()), sim = speechSim(sc, { en: 'missing' });
  const al = Core.alignLessonTimeline(sc.segments, sim.words, sim.dur);
  assert.strictEqual(langCount(al, sc, 'en-US'), '0/13'); assert.strictEqual(langCount(al, sc, 'vi-VN'), '9/9');
  assert.strictEqual(al.status, 'partial'); checkInvariants(al, sim.dur);
});
test('sửa lỗi: Transcribe không trả chữ tiếng Anh + có PCM -> câu tiếng Anh căn theo khoảng lặng thật, đúng câu', () => {
  const sc = Core.buildLessonAudioScript(lessonCheckin());
  for (const seed of [3, 5, 9]) {
    const sim = speechSim(sc, { en: 'missing', seed }), act = Core.audioActivity(sim.wav);
    assert.ok(act && act.source === 'audio' && act.speech.length > 20);
    const al = Core.alignLessonTimeline(sc.segments, sim.words, sim.dur, { activity: act });
    assert.strictEqual(langCount(al, sc, 'en-US'), '13/13', 'seed ' + seed); assert.strictEqual(al.status, 'ok');
    assert.deepStrictEqual(wrongPlays(al, sim), [], 'seed ' + seed);
    assert.ok(al.segments.filter(x => x.timing_status === 'estimated').every(x => x.timing_method === 'gap_fill_audio'));
    assert.strictEqual(al.summary.by_language['en-US'].playable, 13); checkInvariants(al, sim.dur);
  }
});
test('sửa lỗi: Transcribe trả câu tiếng Anh dưới dạng tiếng Việt (dịch) -> vẫn căn đúng từng câu', () => {
  const sc = Core.buildLessonAudioScript(lessonCheckin()), sim = speechSim(sc, { en: 'translate', seed: 4 });
  const al = Core.alignLessonTimeline(sc.segments, sim.words, sim.dur, { activity: Core.audioActivity(sim.wav) });
  assert.strictEqual(langCount(al, sc, 'en-US'), '13/13'); assert.deepStrictEqual(wrongPlays(al, sim), []); checkInvariants(al, sim.dur);
});
test('khoảng lặng: TTS bỏ sót 1 câu tiếng Anh -> không gán lệch câu nào', () => {
  const sc = Core.buildLessonAudioScript(lessonCheckin());
  for (const skip of ['dlg-s1-l2', 'dlg-s2-l3', 'dlg-s3-l2']) {
    const sim = speechSim(sc, { en: 'missing', skip, seed: 7 });
    const al = Core.alignLessonTimeline(sc.segments, sim.words, sim.dur, { activity: Core.audioActivity(sim.wav) });
    assert.deepStrictEqual(wrongPlays(al, sim), [], 'bỏ ' + skip); checkInvariants(al, sim.dur);
    assert.ok(!Core.segmentPlayable(al.segments[sc.segments.findIndex(x => x.id === skip)], sim.dur));
  }
});
test('khoảng lặng: audio bị cắt cụt cuối bài -> đoạn không có trong audio không được phát', () => {
  const sc = Core.buildLessonAudioScript(lessonCheckin()), full = speechSim(sc, { en: 'missing', seed: 2 });
  const cut = full.truth.find(x => x.id === 'dlg-s3-l2').s + 100, sim = speechSim(sc, { en: 'missing', seed: 2, cutAt: cut });
  const al = Core.alignLessonTimeline(sc.segments, sim.words, sim.dur, { activity: Core.audioActivity(sim.wav) });
  ['dlg-s3-l3', 'dlg-s3-l4', 'dlg-s3-l5'].forEach(id => assert.ok(!Core.segmentPlayable(al.segments[sc.segments.findIndex(x => x.id === id)], sim.dur), id));
  assert.deepStrictEqual(wrongPlays(al, sim).filter(x => !/dlg-s3-l2/.test(x)), []); checkInvariants(al, sim.dur);
});
test('khớp chữ: hai đoạn kề cùng kết thúc bằng "the bill" -> không cướp từ của đoạn trước', () => {
  const sc = Core.buildLessonAudioScript(lessonFull()), fw = fakeWords(sc, { mutate: (seg, ws) => seg.id === 'dlg-s2-l1' ? [] : ws });
  const words = Core.parseTranscribeWords({ steps: [{ content: [{ annotations: fw.words.map(w => Object.assign({ type: 'word_info' }, w)) }] }] }).words;
  const al = Core.alignLessonTimeline(sc.segments, words, fw.end), ctx = al.segments.find(x => x.id === 'ctx-s2');
  const bill = words.filter(w => /bill/.test(w.word))[0];
  assert.strictEqual(ctx.timing_status, 'matched'); assert.ok(ctx.end_ms >= bill.end_ms, 'ctx-s2 phải gồm cả "the bill."');
  assert.ok(!Core.segmentPlayable(al.segments.find(x => x.id === 'dlg-s2-l1'), fw.end));
});
test('audioActivity: đọc được lời/lặng từ WAV PCM16; tín hiệu phẳng hoặc không phải WAV -> null', () => {
  const rate = 16000, pcm = new Int16Array(rate * 3);
  for (let i = rate * 0.5; i < rate * 1.2; i++) pcm[i] = Math.round(Math.sin(i / 7) * 8000);
  for (let i = rate * 1.8; i < rate * 2.4; i++) pcm[i] = Math.round(Math.sin(i / 7) * 8000);
  const act = Core.audioActivity(Core.pcmToWav([new Uint8Array(pcm.buffer)], rate, 1));
  assert.strictEqual(act.speech.length, 2);
  assert.ok(Math.abs(act.speech[0].s - 500) <= 20 && Math.abs(act.speech[0].e - 1200) <= 20 && Math.abs(act.speech[1].s - 1800) <= 20 && Math.abs(act.speech[1].e - 2400) <= 20, JSON.stringify(act.speech));
  const flat = new Int16Array(rate); for (let i = 0; i < flat.length; i++) flat[i] = Math.round(Math.sin(i / 7) * 8000);
  assert.strictEqual(Core.audioActivity(Core.pcmToWav([new Uint8Array(flat.buffer)], rate, 1)), null);
  assert.strictEqual(Core.audioActivity(new Uint8Array([1, 2, 3, 4])), null);
});
test('file ghép nghe lại tiếng Anh: cắt đúng cửa sổ, quy đổi mốc thời gian về file gốc', () => {
  const rate = 8000, pcm = new Int16Array(rate * 10); for (let i = 0; i < pcm.length; i++) pcm[i] = i % 1000;
  const wav = Core.pcmToWav([new Uint8Array(pcm.buffer)], rate, 1);
  const sl = Core.buildSliceWav(wav, [{ a: 1000, b: 3000 }, { a: 6000, b: 7500 }]);
  assert.strictEqual(sl.map.length, 2); assert.strictEqual(sl.duration_ms, 2000 + Core.ENGLISH_PASS_GAP_MS + 1500);
  assert.strictEqual(Core.wavDurationMs(sl.bytes), sl.duration_ms);
  const back = Core.mapSliceWords([{ word: 'a', start_ms: 100, end_ms: 400 }, { word: 'gap', start_ms: 2200, end_ms: 2400 }, { word: 'b', start_ms: 2900, end_ms: 3200 }], sl.map);
  assert.deepStrictEqual(back.map(w => [w.word, w.start_ms, w.end_ms]), [['a', 1100, 1400], ['b', 6100, 6400]]);
});
test('Transcribe: mặc định gợi ý language_codes vi-VN + en-US', async () => {
  const f = makeFetch({ words: [{ text: 'xin', start_offset: '0.1s', end_offset: '0.3s' }] });
  const r = await Core.transcribeLessonAudio(new Blob([new Uint8Array(100)], { type: 'audio/wav' }), { fetch: f, keys: ['k'], sleep: async () => {} });
  assert.deepStrictEqual(f.calls.interactionBodies[0].generation_config.transcription_config.language_codes, ['vi-VN', 'en-US']);
  assert.deepStrictEqual(r.languageCodes, ['vi-VN', 'en-US']); assert.strictEqual(f.calls.interactions, 1);
});
test('Transcribe: API từ chối language_codes (400) -> gửi lại đúng 1 lần không kèm codes, không TTS', async () => {
  const f = makeFetch({ rejectCodes: true, words: [{ text: 'xin', start_offset: '0.1s', end_offset: '0.3s' }] }), counter = { upload: 0, transcribe: 0 };
  const r = await Core.transcribeLessonAudio(new Blob([new Uint8Array(100)], { type: 'audio/wav' }), { fetch: f, keys: ['k'], counter, sleep: async () => {} });
  assert.strictEqual(f.calls.interactions, 2); assert.strictEqual(f.calls.tts, 0); assert.strictEqual(f.calls.uploadStart, 1, 'không upload lại');
  assert.ok(!('language_codes' in f.calls.interactionBodies[1].generation_config.transcription_config));
  assert.deepStrictEqual(r.languageCodes, []); assert.strictEqual(counter.language_fallback, 1); assert.strictEqual(r.words.length, 1);
});
test('Transcribe: lỗi 500 -> không gửi lại', async () => {
  const f = makeFetch({ transcribe: 'fail' });
  await assert.rejects(Core.transcribeLessonAudio(new Blob([new Uint8Array(100)], { type: 'audio/wav' }), { fetch: f, keys: ['k'], sleep: async () => {} }));
  assert.strictEqual(f.calls.interactions, 1);
});
function twoPassFetch(sc, sim, pass2) {
  return makeFetch({ transcribeFn: (n, body) => {
    const ann = ws => ws.map(w => ({ type: 'word_info', text: w.word, start_offset: (w.start_ms / 1000) + 's', end_offset: (w.end_ms / 1000) + 's' }));
    if (n === 1) return resp(200, { id: 'i1', status: 'completed', steps: [{ content: [{ text: 'x', annotations: ann(sim.words) }] }] });
    if (pass2 === 'fail') return resp(500, { error: { message: 'boom' } });
    assert.deepStrictEqual(body.generation_config.transcription_config.language_codes, ['en-US']);
    const al = Core.alignLessonTimeline(sc.segments, sim.words, sim.dur, { activity: Core.audioActivity(sim.wav) });
    const sl = Core.buildSliceWav(sim.wav, Core.englishRetryWindows(sc.segments, al.segments, sim.dur)), out = [];
    sim.allWords.forEach(w => { const mid = (w.start_ms + w.end_ms) / 2, m = sl.map.find(x => mid >= x.a && mid <= x.b); if (m) out.push({ word: w.word, start_ms: Math.round(m.off + w.start_ms - m.a), end_ms: Math.round(m.off + w.end_ms - m.a) }); });
    return resp(200, { id: 'i2', status: 'completed', steps: [{ content: [{ text: 'x', annotations: ann(out) }] }] });
  } });
}
test('đồng bộ đầy đủ: lượt 1 thiếu tiếng Anh -> nghe lại phần tiếng Anh (en-US) -> mọi câu khớp theo chữ; 2 Transcribe, 0 TTS', async () => {
  const sc = Core.buildLessonAudioScript(lessonCheckin()), sim = speechSim(sc, { en: 'correct', seed: 6 });
  sim.words = sim.words.filter(w => { const k = sim.truth.findIndex(t => w.start_ms >= t.s && w.end_ms <= t.e); return k < 0 || sc.segments[k].language !== 'en-US'; });
  const f = twoPassFetch(sc, sim), st = memStore(), logs = [];
  const r = await Core.syncLessonAudio(deps(f, st, logs), 'jobE', gem(f), new Blob([sim.wav], { type: 'audio/wav' }), sim.dur, sc, { bytes: sim.wav });
  const tl = r.timeline;
  assert.strictEqual(f.calls.tts, 0); assert.strictEqual(f.calls.interactions, 2); assert.strictEqual(f.calls.uploadStart, 2);
  assert.strictEqual(tl.english_pass.status, 'completed'); assert.strictEqual(tl.english_pass.used, true);
  assert.strictEqual(tl.alignment_status, 'ok'); assert.strictEqual(tl.summary.matched, sc.segments.length, 'mọi đoạn khớp theo chữ');
  assert.deepStrictEqual(wrongPlays({ segments: tl.segments }, sim), []);
  assert.strictEqual(tl.audio_timeline_version, 2); assert.ok(Array.isArray(tl.transcript_words) && tl.transcript_words.length > 50);
  assert.deepStrictEqual(tl.transcribe_language_codes, ['vi-VN', 'en-US']);
  assert.strictEqual(st.recs.jobE.audioTimeline.alignment_status, 'ok');
  assert.ok(logs.some(m => /english_pass=completed\(used/.test(m) && /en=13\/13/.test(m) && /tts_http_request_count_in_sync=0/.test(m)), logs.join('\n'));
});
test('đồng bộ đầy đủ: lượt nghe lại tiếng Anh lỗi -> vẫn căn theo khoảng lặng, 0 TTS, không gán lệch', async () => {
  const sc = Core.buildLessonAudioScript(lessonCheckin()), sim = speechSim(sc, { en: 'missing', seed: 8 });
  const f = twoPassFetch(sc, sim, 'fail'), st = memStore();
  const r = await Core.syncLessonAudio(deps(f, st), 'jobF', gem(f), new Blob([sim.wav], { type: 'audio/wav' }), sim.dur, sc, {});
  const tl = r.timeline;
  assert.strictEqual(f.calls.tts, 0); assert.strictEqual(f.calls.interactions, 2); assert.strictEqual(tl.english_pass.status, 'failed');
  assert.strictEqual(tl.transcribe_status, 'completed'); assert.strictEqual(tl.alignment_status, 'ok');
  assert.strictEqual(tl.summary.estimated, 13); assert.deepStrictEqual(wrongPlays({ segments: tl.segments }, sim), []);
});
test('đồng bộ đầy đủ: lượt 1 đã khớp hết -> không nghe lại (đúng 1 Transcribe)', async () => {
  const sc = Core.buildLessonAudioScript(lessonCheckin()), sim = speechSim(sc, { en: 'correct', seed: 1 });
  const f = twoPassFetch(sc, sim), r = await Core.syncLessonAudio(deps(f, memStore()), 'jobG', gem(f), new Blob([sim.wav], { type: 'audio/wav' }), sim.dur, sc, {});
  assert.strictEqual(f.calls.interactions, 1); assert.strictEqual(r.timeline.english_pass, undefined); assert.strictEqual(r.timeline.alignment_status, 'ok');
});
test('Căn lại thời gian trên bài cũ chỉ đồng bộ được tiếng Việt: sửa được tiếng Anh, 0 TTS', async () => {
  const L = lessonCheckin(), sc = Core.buildLessonAudioScript(L), sim = speechSim(sc, { en: 'missing', seed: 5 }), st = memStore();
  const old = Core.alignLessonTimeline(sc.segments, sim.words, sim.dur);
  st.recs.jobH = { jobId: 'jobH', audioBlob: new Blob([sim.wav], { type: 'audio/wav' }), audioDurationMs: sim.dur, audioTimeline: { alignment_status: old.status, segments: old.segments, summary: old.summary } };
  const f = twoPassFetch(sc, sim, 'fail'), r = await Core.retimeLessonAudio(deps(f, st), 'jobH', L, gem(f));
  assert.strictEqual(f.calls.tts, 0); assert.strictEqual(r.alignment, 'ok');
  assert.strictEqual(st.recs.jobH.audioTimeline.summary.by_language['en-US'].playable, 13);
});

function withAppModels(stub, fn) {
  return async () => {
    const had = Object.prototype.hasOwnProperty.call(global, 'window'), old = global.window;
    global.window = { AppWebView: { models: stub } };
    try { await fn(); } finally { if (had) global.window = old; else delete global.window; }
  };
}
function modelsStub(over) {
  const reports = [];
  const lists = Object.assign({ transcribe: ['gemini-9.9-transcribe'], tts: ['gemini-9.9-flash-tts'] }, over || {});
  return { reports, pick: (c) => lists[c] || null, first: (c, p, fb) => (lists[c] || [])[0] || fb || null,
    info: (m) => (m === 'm' ? { output_limit: 1000 } : null), report: (m, ok, st) => reports.push([m, ok, st]), ready: () => true };
}
{
  const stub = modelsStub();
  test('registry: Transcribe lấy model từ AppWebView.models (không còn TRANSCRIBE_MODEL cứng), timeline ghi đúng model', withAppModels(stub, async () => {
    const L = lessonFull(), sc = Core.buildLessonAudioScript(L), fw = fakeWords(sc);
    const f = makeFetch({ seconds: fw.end / 1000 + 1, words: fw.words }), st = memStore();
    await Core.makeLessonAudio(deps(f, st), 'jobR1', L, gem(f), {});
    assert.strictEqual(f.calls.tts, 1);
    assert.strictEqual(f.calls.interactionBodies[0].model, 'gemini-9.9-transcribe');
    assert.strictEqual(st.recs.jobR1.audioTimeline.transcribe_model, 'gemini-9.9-transcribe');
  }));
}
{
  const stub = modelsStub();
  test('registry: TTS bài học model 404 -> đúng 1 request, không tự lùi model, báo model lỗi về app', withAppModels(stub, async () => {
    const f = makeFetch({ tts: 404 }), g = gem(f);
    await assert.rejects(Core.createSingleLessonAudio(g, Core.buildLessonAudioScript(lessonFull()), {}), e => e.ttsInfo.httpRequestCount === 1);
    assert.strictEqual(f.calls.tts, 1, 'không thử model TTS thứ hai');
    assert.deepStrictEqual(stub.reports.filter(r => !r[1]), [['gemini-3.8-flash-tts', false, 404]]);
  }));
}
{
  const stub = modelsStub();
  test('registry: kẹp maxOutputTokens theo outputTokenLimit của model; báo thành công', withAppModels(stub, async () => {
    const bodies = [];
    const f = async (url, o) => { bodies.push(JSON.parse(o.body)); return resp(200, { candidates: [{ content: { parts: [{ text: '{"ok":1}' }] }, finishReason: 'STOP' }] }); };
    const g = gem(f, { limits: { max_output_tokens: 32768 } });
    await g.generateJson('xin chao', { maxCalls: 1 }).catch(() => g.text && g.text('xin chao'));
    assert.ok(bodies.length >= 1); assert.strictEqual(bodies[0].generationConfig.maxOutputTokens, 1000);
    assert.ok(stub.reports.some(r => r[0] === 'm' && r[1] === true));
  }));
}

function pyMainScript(lesson) {
  const { spawnSync } = require('child_process');
  const code = 'import json,sys; sys.path.insert(0, sys.argv[1]); from system import lesson_audio; '
    + 'd=json.loads(sys.stdin.read()); sc=lesson_audio.prepare_main_script(d, {"level": "A2"}); sc["lesson"]=d; print(json.dumps(sc, ensure_ascii=False))';
  const r = spawnSync('python3', ['-c', code, path.join(__dirname, '..', 'bot')], { input: JSON.stringify(lesson), encoding: 'utf8' });
  if (r.error || r.status !== 0) throw new Error('python3 lỗi: ' + (r.error || r.stderr));
  return JSON.parse(r.stdout);
}
function lessonMessy() {
  return { title: 'Messy', introduction_vi: '  Xin   chào\nbạn  ', study_guide_vi: { hook: 'Bạn nói: “Hello”', steps: ['Nghe kỹ', { title: '', action: 'Nói lại?' }, { title: 'Chốt', action: '' }], speaking_coach: 'Nói to (rõ ràng)', challenge: 'Kể lại:' },
    situations: [{ context_en: 'At the door', dialogue: [{ speaker: 'A', text: 'Hi…' }, { speaker: 'B', text: '“Welcome!”' }, { speaker: 'A', text: '   ' }] }, 'bad', { dialogue: [] }] };
}
[['bài đầy đủ', lessonFull], ['chỉ dialogue[] gốc', lessonRootOnly], ['dấu câu/khoảng trắng lạ', lessonMessy]].forEach(([label, mk]) => {
  test('bài kho: script Python v3 trùng buildLessonAudioScript (' + label + ')', () => {
    const py = pyMainScript(mk()), js = Core.buildLessonAudioScript(py.lesson);
    assert.ok(py.lesson.study_guide_vi, 'bài kho luôn có study_guide_vi sau khi dựng script');
    assert.strictEqual(py.ttsText, js.ttsText);
    assert.strictEqual(py.audio_script_version, Core.AUDIO_SCRIPT_VERSION);
    assert.deepStrictEqual(py.segments.map(x => [x.id, x.type, x.language, x.text, x.sequence]), js.segments.map(x => [x.id, x.type, x.language, x.text, x.sequence]));
  });
});
test('bài kho (audio_main_path): căn trên script_segments đã lưu -> timeline đủ đoạn, 0 request TTS', async () => {
  const L = lessonFull(), sc = { segments: pyMainScript(L).segments }, fw = fakeWords(sc);
  const f = makeFetch({ words: fw.words });
  const wav = Core.pcmToWav([new Uint8Array(Buffer.from(pcmB64(fw.end / 1000 + 1), 'base64'))], 24000, 1);
  const blob = new Blob([wav], { type: 'audio/wav' });
  const out = await Core.syncLessonAudio({ ui: { step() {}, lessonAudio() {} }, fetch: f, sleep: async () => {} }, 'lib:7', gem(f), blob, fw.end + 1000, sc, {});
  assert.strictEqual(f.calls.tts, 0, 'không gọi TTS khi căn bài kho');
  assert.strictEqual(out.transcribe, 'ok'); assert.strictEqual(out.alignment, 'ok');
  assert.deepStrictEqual(out.timeline.segments.map(x => x.id), sc.segments.map(x => x.id));
  checkInvariants(out.timeline, fw.end + 1000);
});

(async () => {
  for (const t of tests) {
    try { await t.fn(); passed++; console.log('  ✓ ' + t.name); }
    catch (e) { failed++; console.log('  ✗ ' + t.name + '\n      ' + (e && e.stack || e).split('\n').slice(0, 4).join('\n      ')); }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
