#!/usr/bin/env node
/* Kiểm thử luồng "một file audio + timeline" của bot/webapp/vip_lesson_core.js (không cần mạng, không cần npm).
 * Chạy: node tools/test_single_audio.js
 * Mọi request Gemini đều đi qua fetch giả lập để ĐẾM chính xác số HTTP request TTS / Files / Transcribe. */
'use strict';
const path = require('path');
const assert = require('assert');
const Core = require(path.join(__dirname, '..', 'bot', 'webapp', 'vip_lesson_core.js'));

let passed = 0, failed = 0;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// ------------------------------------------------------------------ dữ liệu mẫu
function lessonFull() {
  return {
    title: 'Ordering food', level: 'A2', place: 'Restaurant',
    introduction_vi: 'Hôm nay chúng ta luyện gọi món tại nhà hàng.',
    study_guide_vi: { approach: 'Nhập vai', hook: 'Bạn là khách hàng đang đói bụng.', steps: [{ title: 'Nghe', action: 'Nghe hội thoại một lượt' }, { title: 'Nói', action: 'Đọc to phần của bạn' }], speaking_coach: 'Hãy nói chậm và rõ.', challenge: 'Gọi món mà không nhìn lời thoại' },
    situations: [
      { title: 'Arriving', context_vi: 'Bạn vừa bước vào nhà hàng.', context_en: 'You enter.', dialogue: [{ speaker: 'Waiter', text: 'Good evening. Are you ready to order?' }, { speaker: 'You', text: "Yes, I'm ready. I'd like the soup, please." }] },
      { title: 'Paying', context_en: 'You ask for the bill.', dialogue: [{ speaker: 'You', text: 'Can I have the bill?' }, { speaker: 'Waiter', text: '' }, { speaker: 'Waiter', text: "Sure, it's 12 dollars." }] },
    ],
    // vip_lesson.py tự flatten situations vào dialogue[] gốc -> không được đọc trùng
    dialogue: [{ speaker: 'Waiter', text: 'Good evening. Are you ready to order?' }, { speaker: 'You', text: "Yes, I'm ready. I'd like the soup, please." }, { speaker: 'You', text: 'Can I have the bill?' }, { speaker: 'Waiter', text: "Sure, it's 12 dollars." }],
    vocabulary: [{ word: 'menu' }, { word: 'bill' }, { word: 'order' }],
  };
}
function lessonRootOnly() { return { title: 'Root', level: 'A1', dialogue: [{ speaker: 'A', text: 'Hello there.' }, { speaker: 'B', text: 'Hi! How are you?' }] }; }

// ------------------------------------------------------------------ fetch giả lập
function pcmB64(seconds) {
  const rate = 24000, n = Math.round(rate * seconds), buf = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / 8) * 8000), i * 2);
  return buf.toString('base64');
}
function resp(status, body, headers) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, headers: { get: k => (headers || {})[String(k).toLowerCase()] || null } };
}
// Tạo word timestamps từ chính script (giả lập Transcribe nghe đúng), có thể làm nhiễu.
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
      calls.interactions++; calls.interactionBodies.push(JSON.parse(init.body));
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

// ================================================================== Giai đoạn 1: script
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

// ================================================================== Giai đoạn 2: TTS một request
test('TTS thành công: đúng 1 HTTP request, 1 file WAV, không chia chunk', async () => {
  const f = makeFetch({ seconds: 20 }), g = gem(f);
  const sc = Core.buildLessonAudioScript(lessonFull());
  const a = await Core.createSingleLessonAudio(g, sc, { jobId: 'j1' });
  assert.strictEqual(f.calls.tts, 1); assert.strictEqual(a.httpRequestCount, 1);
  assert.strictEqual(a.mime, 'audio/wav'); assert.ok(Math.abs(a.seconds - 20) < 0.01);
  assert.strictEqual(f.calls.ttsBodies[0].contents[0].parts[0].text, sc.ttsText, 'toàn bộ script trong 1 payload');
  assert.ok(!('languageCode' in f.calls.ttsBodies[0].generationConfig.speechConfig), 'không ép languageCode cho script Việt–Anh');
  assert.strictEqual(g.state.ttsHttpCount.j1, 1);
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
    await assert.rejects(Core.createSingleLessonAudio(g, Core.buildLessonAudioScript(lessonFull()), {}), e => e.ttsStatus === status && e.ttsInfo.httpRequestCount === 1);
    assert.strictEqual(f.calls.tts, 1);
  });
}
test('legacy synthesize() vẫn còn cho tính năng cũ (chunking chỉ ở đường cũ)', () => {
  assert.strictEqual(typeof gem(makeFetch({})).synthesize, 'function');
  assert.ok(Core.splitForTts('a\n'.repeat(5000), 2800).length > 1);
});

// ================================================================== Giai đoạn 3: Transcribe + alignment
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
    if (s.timing_status === 'matched') { assert.ok(s.start_ms >= prev - 1, 'không đảo thứ tự ' + s.id); prev = s.end_ms; }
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
test('segmentPlayable chỉ nhận matched + thời gian hợp lệ', () => {
  assert.ok(Core.segmentPlayable({ timing_status: 'matched', start_ms: 1, end_ms: 5 }, 10));
  assert.ok(!Core.segmentPlayable({ timing_status: 'low_confidence', start_ms: 1, end_ms: 5 }, 10));
  assert.ok(!Core.segmentPlayable({ timing_status: 'matched', start_ms: 5, end_ms: 5 }, 10));
  assert.ok(!Core.segmentPlayable({ timing_status: 'matched', start_ms: 1, end_ms: 50 }, 10));
});

// ================================================================== Luồng đầy đủ + kiểm chứng quota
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

(async () => {
  for (const t of tests) {
    try { await t.fn(); passed++; console.log('  ✓ ' + t.name); }
    catch (e) { failed++; console.log('  ✗ ' + t.name + '\n      ' + (e && e.stack || e).split('\n').slice(0, 4).join('\n      ')); }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
