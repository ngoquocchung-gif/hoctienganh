// Loads the bot + runtime into Pyodide under Node for fast backend tests.
import { loadPyodide } from '../vendor/pyodide/pyodide.mjs';
import fs from 'fs'; import path from 'path';
export const BOT_SRC = process.env.BOT_SRC || new URL('../bot', import.meta.url).pathname;
const SKIP = new Set(['__pycache__', 'tests', 'data', 'tools', 'logs', 'temp', 'webapp', '.git']);
// copyVocabData=false: giống app thật (GĐ4: dữ liệu 6000 từ không nằm trong bot.zip, đọc lười qua HTTP).
// Gói nạp lúc boot giống src/worker.js (không có pillow — app_runtime.ensure_pillow() nạp khi cần).
export async function boot({ onPost = () => {}, onRequest = async () => ({ json: '{}', bytes: null }), bootMeta = null, copyVocabData = true, beforeBoot = null } = {}) {
  const py = await loadPyodide({ indexURL: new URL('../vendor/pyodide/', import.meta.url).pathname });
  // GĐ10: giống worker.js — không nạp 'ssl'. EAT_WITH_SSL=1 để so sánh với cách cũ.
  await py.loadPackage(process.env.EAT_WITH_SSL === '1' ? ['sqlite3', 'ssl', 'requests'] : ['sqlite3', 'requests'], { messageCallback: () => {} });
  const copy = (src, dst) => { py.FS.mkdirTree(dst); for (const e of fs.readdirSync(src, { withFileTypes: true })) { if (SKIP.has(e.name)) continue; const s = path.join(src, e.name), d = dst + '/' + e.name; e.isDirectory() ? copy(s, d) : py.FS.writeFile(d, fs.readFileSync(s)); } };
  copy(BOT_SRC, '/app/bot');
  // vocab6000 data is read from webapp/vocab6000/data by the bot
  const v6 = path.join(BOT_SRC, 'webapp/vocab6000/data');
  const copyAll = (src, dst) => { py.FS.mkdirTree(dst); for (const e of fs.readdirSync(src, { withFileTypes: true })) { const s = path.join(src, e.name), d = dst + '/' + e.name; e.isDirectory() ? copyAll(s, d) : py.FS.writeFile(d, fs.readFileSync(s)); } };
  if (copyVocabData) copyAll(v6, '/app/bot/webapp/vocab6000/data');
  py.FS.mkdirTree('/app/bot/data');
  copy(new URL('../pyshims', import.meta.url).pathname, '/app/shims');
  py.FS.writeFile('/app/bot/.env', fs.readFileSync(['.env.example', 'env.example'].map((n) => path.join(BOT_SRC, n)).find((p) => fs.existsSync(p))));
  py.registerJsModule('appbridge', {
    post: (kind, json, bytes) => onPost(kind, JSON.parse(json), bytes ? bytes.toJs() : null),
    request: (op, json, bytes) => onRequest(op, JSON.parse(json), bytes ? bytes.toJs() : null),
  });
  py.runPython("import sys; sys.path[:0]=['/app/shims','/app/bot']");
  const rt = py.pyimport('app_runtime');
  if (beforeBoot) await beforeBoot(py, rt);
  const info = rt.boot(JSON.stringify({ tz_offset: 7, ...(bootMeta || {}) }));
  console.log('boot:', info);
  return { py, rt, info: JSON.parse(info) };
}
