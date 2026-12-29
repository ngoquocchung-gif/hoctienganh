import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
for (const f of ['lip_model.js', 'lip_sync.js']) (0, eval)(fs.readFileSync(path.join(ROOT, 'bot/webapp', f), 'utf8'));

let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? '✅' : '❌', name, ok ? '' : info); };
const R = 24000;
const vowel = (sec, f1, f2, f0 = 200) => Float32Array.from({ length: R * sec }, (_, i) => {
  let v = 0;
  for (let h = 1; h < 40; h++) { const f = f0 * h; v += (Math.exp(-(((f - f1) / 220) ** 2)) + 0.5 * Math.exp(-(((f - f2) / 240) ** 2)) + 0.002) * Math.sin(2 * Math.PI * f * i / R); }
  return v * 0.18;
});
const join = (...a) => { const o = new Float32Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const run = (x, chunk) => {
  const ctx = { currentTime: 0 }, L = new LipSync(ctx); let at = 0.5;
  for (let i = 0; i < x.length;) { const n = Math.min(chunk(), x.length - i); L.push(x.slice(i, i + n), at); i += n; at += n / R; L.work(1e9); }
  ctx.currentTime = at; L.work(1e9);
  return L;
};
const quiet = new Float32Array(R * 0.5);
const x = join(quiet, vowel(0.6, 850, 1350), quiet, vowel(0.6, 320, 2500), quiet);
const A = run(x, () => 1e9), B = run(x, () => 700 + Math.floor(Math.random() * 6000));

const a = A.at(0.5 + 0.8), i = A.at(0.5 + 1.9), q = A.at(0.5 + 0.2);
check('Im lặng → miệng khép', q.open < 0.12, JSON.stringify(q));
check('Tiếng "a" há to hơn tiếng "i"', a.open > 0.4 && a.open > i.open + 0.1, JSON.stringify([a, i]));
check('Tiếng "i" bẹt môi hơn tiếng "a"', i.wide > a.wide + 0.15, JSON.stringify([a, i]));
let worst = 0;
for (let t = 0.5; t < 2.7; t += 0.01) { const p = A.at(t), r = B.at(t); if (p && r) worst = Math.max(worst, Math.abs(p.open - r.open)); }
check('Nhận âm thanh từng mẩu nhỏ cho cùng kết quả', B.segs.length === 1 && worst < 0.25, `${B.segs.length} ${worst}`);
check('Hết tiếng → không còn hình miệng', A.at(0.5 + x.length / R + 0.4) === null);
A.reset();
check('Bị ngắt lời → xóa hết', A.at(1) === null);
const t0 = performance.now(); run(vowel(4, 700, 1200), () => 2400);
check('Đủ nhanh: dưới 15 % thời gian thực', performance.now() - t0 < 600, `${Math.round(performance.now() - t0)} ms cho 4 giây`);
process.exit(bad ? 1 : 0);
