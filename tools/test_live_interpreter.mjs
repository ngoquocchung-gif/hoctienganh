// Test bộ phiên dịch giọng nói Live (bot/webapp/live_interpreter.js) — không cần mạng/key/micro thật.
//   node tools/test_live_interpreter.mjs
// Kiểm tra: danh sách model (Gemini 4 Live Translate đứng đầu) + tự lùi model khi 404, nhận tai nghe,
// chống vọng thích ứng (chặn micro khi đang phát, đuôi mềm, mở khi người nói to hơn mức vọng), bỏ qua bản dịch đang đọc.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(ROOT, 'bot', 'webapp', 'live_interpreter.js'), 'utf8');
let passed = 0, failed = 0;
function check(ok, msg) { if (ok) { passed++; console.log('  ✓ ' + msg); } else { failed++; console.log('  ✗ ' + msg); } }

function load(extra = {}) {
  const win = { console, setTimeout, clearTimeout, TextDecoder, btoa: (s) => Buffer.from(s, 'binary').toString('base64'), atob: (s) => Buffer.from(s, 'base64').toString('binary'), ...extra };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(SRC, win);
  return win;
}

// ---------------------------------------------------------------- 1) danh sách model
{
  const w = load();
  const LVI = w.LiveVoiceInterpreter;
  check(LVI.MODEL === 'gemini-4-live-translate', `ngoài app: model mặc định = gemini-4-live-translate (${LVI.MODEL})`);
  check(LVI.DEFAULT_MODELS[1] === 'gemini-3.5-live-translate-preview', 'dự phòng cuối: gemini-3.5-live-translate-preview');
  const c = LVI._internals.modelCandidates('models/gemini-9-live-translate', ['gemini-3.8-live', 'gemini-4-live-translate']);
  check(c.join(',') === 'gemini-9-live-translate,gemini-4-live-translate,gemini-3.5-live-translate-preview', `ứng viên: bỏ tiền tố models/, bỏ model không phải live-translate, không trùng → ${c.join(',')}`);
  const w2 = load({ AppWebView: { models: { first: () => 'gemini-4.2-live-translate', pick: () => ['gemini-4.2-live-translate', 'gemini-4-live-translate'] } } });
  check(w2.LiveVoiceInterpreter.MODEL === 'gemini-4.2-live-translate', 'trong app: model lấy từ bộ chọn model của app');
}

// ---------------------------------------------------------------- 2) nhận tai nghe
{
  const d = load().LiveVoiceInterpreter._internals.detectHeadset;
  const A = (label, kind = 'audioinput', deviceId = 'x') => ({ label, kind, deviceId });
  check(d([A('Speakerphone'), A('Headset earpiece')]) === '', 'Android chỉ có loa ngoài + loa thoại (Headset earpiece) → không phải tai nghe');
  check(d([A('Speakerphone'), A('Headset earpiece'), A('Wired headset')]) === 'Wired headset', 'Android cắm tai nghe dây → nhận');
  check(d([A('Speakerphone'), A('Bluetooth headset')]) === 'Bluetooth headset', 'Android tai nghe Bluetooth → nhận');
  check(d([A('Default - Speakers (Realtek)', 'audiooutput', 'default'), A('Headphones (Realtek)', 'audiooutput', 'abc')]) === '', 'máy tính: đầu ra mặc định là loa (tai nghe không phải mặc định) → không nhận');
  check(d([A('Default - Headphones (AirPods Pro)', 'audiooutput', 'default')]) !== '', 'máy tính: đầu ra mặc định là tai nghe → nhận');
  check(d([A('', 'audioinput', 'default')]) === '', 'chưa có quyền micro (nhãn rỗng) → không đoán');
}

// ---------------------------------------------------------------- 3) tự lùi model khi 404
class FakeWS {
  static log = [];
  static deny = new Set();
  constructor(url) { this.url = url; this.readyState = 0; this.sent = []; setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); }, 1); }
  send(data) {
    this.sent.push(data);
    const msg = JSON.parse(data);
    if (msg.setup) {
      const model = msg.setup.model.replace('models/', '');
      FakeWS.log.push(model);
      setTimeout(() => {
        if (FakeWS.deny.has(model)) this.onmessage && this.onmessage({ data: JSON.stringify({ error: { code: 404, message: `models/${model} is not found for API version v1beta`, status: 'NOT_FOUND' } }) });
        else this.onmessage && this.onmessage({ data: JSON.stringify({ setupComplete: {} }) });
      }, 2);
    }
  }
  close(code, reason) { if (this.readyState === 3) return; this.readyState = 3; setTimeout(() => this.onclose && this.onclose({ code: code || 1000, reason: reason || '' }), 1); }
}
{
  const reports = [];
  const w = load({ AppWebView: { models: { first: () => null, pick: () => [], report: (m, ok, st) => reports.push([m, ok, st]) } } });
  const LVI = w.LiveVoiceInterpreter;
  FakeWS.log = []; FakeWS.deny = new Set(['gemini-4-live-translate']);
  const events = [];
  const it = new LVI({ WebSocket: FakeWS, getKeys: () => ['k1'], langA: 'vi', langB: 'en', mode: 'auto', storage: { getItem: () => null, setItem() {} },
    on: { model: (x) => events.push(x), error: (e) => events.push({ error: e.message }) } });
  await it.startWithoutMic();
  check(it.model === 'gemini-3.5-live-translate-preview' && it.state === 'live', `404 với gemini-4 → tự lùi sang 3.5 preview và vào trạng thái live (${it.model}, ${it.state})`);
  check(FakeWS.log.filter((m) => m === 'gemini-4-live-translate').length === 2 && FakeWS.log.filter((m) => m.startsWith('gemini-3.5')).length === 2, `chế độ hai chiều: thử 2 phiên với model mới rồi 2 phiên với model dự phòng (${FakeWS.log.join(',')})`);
  check(reports.some((r) => r[0] === 'gemini-4-live-translate' && r[1] === false && r[2] === 404) && reports.some((r) => r[0] === 'gemini-3.5-live-translate-preview' && r[1] === true), 'báo kết quả cho bộ chọn model của app (404 / ok)');
  check(events.some((e) => e.previous === 'gemini-4-live-translate') && it.publicStats().modelFallbacks === 1, 'phát sự kiện model + thống kê modelFallbacks');
  await it.stop();

  FakeWS.log = []; FakeWS.deny = new Set(['gemini-4-live-translate', 'gemini-3.5-live-translate-preview']);
  const it2 = new LVI({ WebSocket: FakeWS, getKeys: () => ['k1'], langA: 'vi', langB: 'en', mode: 'a2b', storage: { getItem: () => null, setItem() {} }, on: {} });
  let err = null;
  try { await it2.startWithoutMic(); } catch (e) { err = e; }
  check(err && err.kind === 'model' && /đã thử hết/.test(err.message), 'hết model dự phòng → báo lỗi rõ ràng (không treo)');
}

// ---------------------------------------------------------------- 4) chống vọng
function makeIt(w, opts = {}) {
  const t0 = { v: 1000 };
  const clock = { now: () => t0.v, setTimeout: (fn, ms) => setTimeout(fn, 0x7fffffff > ms ? 1e9 : ms), clearTimeout: (id) => clearTimeout(id) };
  const it = new w.LiveVoiceInterpreter({ WebSocket: FakeWS, getKeys: () => ['k'], clock, storage: { getItem: () => null, setItem() {} }, on: opts.on || {}, outputMode: opts.outputMode });
  let playMs = 0, lat = 0;
  it.player.msUntilIdle = () => playMs; it.player.outputLatencyMs = () => lat;
  return { it, t0, setPlay: (v) => { playMs = v; }, setLat: (v) => { lat = v; } };
}
{
  const w = load();
  const outs = [];
  const { it, t0, setPlay, setLat } = makeIt(w, { on: { output: (o) => outs.push(o) } });
  check(it.outputState().mode === 'auto' && it.outputState().effective === 'speaker' && it.tuning.echoGuard === true, 'mặc định: Tự động → coi như loa ngoài, bật chặn micro (an toàn)');
  it.vad.noise = 0.002;
  setLat(200); setPlay(1000);
  check(it._echoGate(0.05, t0.v) === 'play', 'đang phát bản dịch → chặn micro');
  setPlay(0); t0.v += 1000 + 200 + 600;
  check(it._echoGate(0.04, t0.v) === 'tail', 'đuôi cứng tính cả độ trễ đầu ra (Bluetooth/loa rời) → vẫn chặn');
  t0.v += 200;
  check(it._echoGate(0.03, t0.v) === 'soft', 'đuôi mềm: âm vang còn ở mức giống tiếng vọng → tiếp tục chặn');
  check(it._echoGate(0.2, t0.v + 20) === '', 'đuôi mềm: tiếng to hơn hẳn mức vọng (người nói gần micro) → mở micro ngay');
  setPlay(500); it._echoGate(0.03, t0.v); setPlay(0); t0.v += 500 + 200 + 700 + 10;
  check(it._echoGate(0.001, t0.v) === '', 'đuôi mềm: phòng đã yên → mở micro');
  setPlay(500); it._echoGate(0.03, t0.v); setPlay(0); t0.v += 500 + 200 + 1600 + 10;
  check(it._echoGate(0.03, t0.v) === '', 'đuôi mềm có giới hạn (echoTailMaxMs) → không chặn mãi');

  it.setOutputMode('headphones');
  check(it.tuning.echoGuard === false && outs.at(-1).effective === 'headphones', 'chọn Tai nghe → micro luôn nghe');
  it.setHeadphones(false);
  check(it.outputState().mode === 'speaker' && it.tuning.echoGuard === true, 'API cũ setHeadphones(false) → Loa ngoài');
  it.setOutputMode('auto');
  it.output.detected = 'Bluetooth headset'; it._applyOutput();
  check(it.outputState().effective === 'headphones' && it.tuning.echoGuard === false, 'Tự động + đã nhận tai nghe Bluetooth → không chặn micro');
}
{
  // onPcm: âm thanh micro trong lúc phát không được gửi đi
  const w = load();
  const { it, t0, setPlay } = makeIt(w);
  it.state = 'live';
  const fwd = [];
  it._forward = (b) => fwd.push(b.length);
  it._pushPreroll = () => {};
  const loud = new Uint8Array(3200); const dv = new DataView(loud.buffer); for (let i = 0; i < 1600; i++) dv.setInt16(i * 2, (i % 2 ? 1 : -1) * 9000, true);
  setPlay(800);
  for (let i = 0; i < 5; i++) { it.onPcm(loud); t0.v += 100; }
  check(fwd.length === 0 && it.stats.echoGuardMs >= 500, 'loa ngoài: micro thu tiếng bản dịch trong lúc phát → không gửi lên Gemini');
  it.setOutputMode('headphones');
  for (let i = 0; i < 3; i++) { it.onPcm(loud); t0.v += 100; }
  check(fwd.length > 0, 'tai nghe: micro vẫn gửi khi đang phát');
}
{
  // bỏ qua bản dịch đang đọc
  const w = load();
  const { it, t0 } = makeIt(w);
  let flushed = 0; it.player.flush = () => { flushed++; };
  const seg = { id: 'g0', seq: 0, state: 'translating', holdQueue: [], graceQueue: [{}], graceMs: 10 };
  const held = { id: 'g1', seq: 1, state: 'final', held: true, holdQueue: [{}], holdMs: 300 };
  it.segs.push(seg, held); it.byId.g0 = seg; it.byId.g1 = held; it.held.push(held); it.floor = 'g0';
  it.skipPlayback();
  check(flushed === 1 && it.held.length === 0 && it.floor === null && seg.skipAudio && held.holdQueue.length === 0, 'Bỏ qua: dừng âm thanh đang phát + xóa phần đang chờ');
  let enq = 0; it.player.enqueue = () => { enq++; };
  it._route(seg, new Float32Array(10), 24000, 100);
  check(enq === 0, 'Bỏ qua: phần âm thanh còn lại của câu đang dịch không phát nữa (phụ đề vẫn giữ)');
  check(it.publicStats().skips === 1, 'thống kê số lần bỏ qua');
}
{
  // getUserMedia: xin echoCancellation 'all', trình duyệt từ chối → thử lại true
  const calls = [];
  const track = { getSettings: () => ({ echoCancellation: true }), stop() {} };
  const stream = { getAudioTracks: () => [track], getTracks: () => [track] };
  const nav = { mediaDevices: { getUserMedia: async (c) => { calls.push(c.audio.echoCancellation); if (c.audio.echoCancellation === 'all') { const e = new Error('bad'); e.name = 'TypeError'; throw e; } return stream; }, enumerateDevices: async () => [{ kind: 'audioinput', label: 'Wired headset', deviceId: 'w' }] } };
  class Ctx { constructor() { this.state = 'running'; this.sampleRate = 48000; this.currentTime = 0; this.destination = {}; }
    createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; } createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createScriptProcessor() { return { connect() {}, disconnect() {} }; } createBuffer() { return {}; } createBufferSource() { return { connect() {}, start() {} }; } resume() { return Promise.resolve(); } close() { return Promise.resolve(); } }
  const w = load();
  const outs = [];
  const it = new w.LiveVoiceInterpreter({ navigator: nav, AudioContext: Ctx, getKeys: () => ['k'], storage: { getItem: () => null, setItem() {} }, on: { output: (o) => outs.push(o) } });
  await it.openMic();
  await new Promise((r) => setTimeout(r, 5));
  check(calls.join(',') === 'all,true', `micro: xin khử vọng 'all' trước, không được thì true (${calls.join(',')})`);
  check(it.outputState().effective === 'headphones' && it.outputState().device === 'Wired headset', 'sau khi có quyền micro: tự nhận tai nghe dây → chế độ tai nghe');
  await it._closeMic(); it._stopDeviceWatch();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
