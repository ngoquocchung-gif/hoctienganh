#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = path.join(ROOT, 'tools', 'community-library-worker');
const { createD1, createR2 } = await import(pathToFileURL(path.join(W, 'dev_shims.mjs')).href);
const { handle } = await import(pathToFileURL(path.join(W, 'src', 'worker.js')).href);
const { reconcile } = await import(pathToFileURL(path.join(W, 'src', 'reconcile.js')).href);
const { theoreticalMaxItems, CONTENT_TYPES } = await import(pathToFileURL(path.join(W, 'src', 'config.js')).href);
const { render } = await import(pathToFileURL(path.join(W, 'gen_locales.mjs')).href);
const util = await import(pathToFileURL(path.join(W, 'src', 'util.js')).href);

let pass = 0, failN = 0;
const check = (ok, msg, extra) => { ok ? pass++ : failN++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (!ok && extra !== undefined ? '  → ' + JSON.stringify(extra).slice(0, 400) : '')); };
const section = (t) => console.log('\n' + t);

const ADMIN = 'admin-token-for-tests-0123456789abcdef';
let T = Date.UTC(2026, 11, 14, 8);
function makeEnv(extra = {}) {
  return { DB: createD1(), BUCKET: createR2({ clock: () => T }), INSTALL_SALT: 'test-salt', ADMIN_TOKEN: ADMIN, ...extra };
}
const INST = { a: 'install-aaaaaaaaaaaaaaaa', b: 'install-bbbbbbbbbbbbbbbb', c: 'install-cccccccccccccccc', d: 'install-dddddddddddddddd' };

async function call(env, method, p, o = {}) {
  const headers = { 'content-type': o.ctype || 'application/json', 'cf-connecting-ip': o.ip || '1.2.3.4' };
  if (o.install !== null) headers['x-install-id'] = o.install || INST.a;
  if (o.idem) headers['idempotency-key'] = o.idem;
  if (o.admin) headers.authorization = 'Bearer ' + o.admin;
  if (o.etag) headers['if-none-match'] = o.etag;
  let body;
  if (o.raw) { body = o.raw; headers['content-length'] = String(o.length ?? o.raw.length); }
  else if (o.body !== undefined) { body = JSON.stringify(o.body); headers['content-length'] = String(Buffer.byteLength(body)); }
  const req = new Request('https://lib.example.workers.dev' + p, { method, headers, body, duplex: 'half' });
  const res = await handle(req, env, o.now ?? T);
  const text = res.http === 304 ? '' : await res.text();
  let j = {};
  try { j = text ? JSON.parse(text) : {}; } catch (_) { j = { raw: text }; }
  return { http: res.status, headers: res.headers, ...j };
}

const POOL = ['menu', 'table', 'order', 'waiter', 'bill', 'soup', 'dessert', 'reservation', 'window', 'allergy', 'spicy', 'water', 'coffee', 'salad', 'chicken', 'rice', 'noodles', 'receipt', 'tip', 'card',
  'ticket', 'platform', 'delay', 'luggage', 'passport', 'gate', 'seat', 'boarding', 'customs', 'taxi', 'hotel', 'key', 'towel', 'breakfast', 'checkout', 'pharmacy', 'fever', 'headache', 'tablet', 'appointment'];
const TPL = [
  (a, b) => `Could I ask about the ${a} and the ${b} please?`,
  (a, b) => `I think the ${a} is near the ${b}, isn't it?`,
  (a, b) => `Sorry, we have no ${a} today, but the ${b} is fresh.`,
  (a, b) => `How much does the ${a} cost compared with the ${b}?`,
  (a, b) => `My friend recommended the ${a}; have you tried the ${b}?`,
  (a, b) => `Please bring the ${a} first and the ${b} later.`,
  (a, b) => `Is the ${a} included, or do I pay extra for the ${b}?`,
  (a, b) => `Great, I will take the ${a} and maybe a ${b} too.`,
];
const word = (n) => { let s = ''; n = Math.abs(n) + 1000; while (n > 0) { s += 'bcdfghjklmnprstvz'[n % 17] + 'aeiou'[n % 5]; n = Math.floor(n / 7); } return s; };
function lesson(seed, o = {}) {
  const r = (i) => (i % 3 === 0 ? POOL[(seed * 7 + i * 13) % POOL.length] : word(seed * 131 + i * 17));
  const lines = [];
  for (let i = 0; i < 8; i++) lines.push({ character_id: i % 2 ? 'c2' : 'c1', speaker: i % 2 ? 'Tom' : 'Anna', gender: i % 2 ? 'male' : 'female', emotion: 'calm', delivery: 'normal pace', text: TPL[(seed + i * 3) % TPL.length](r(i), r(i + 4)) });
  return {
    title: o.title || `At the restaurant ${seed}`,
    category: 'restaurant',
    level: o.cefr || 'A1',
    introduction_vi: o.intro || 'Trong bài này bạn sẽ học cách gọi món ở nhà hàng một cách lịch sự.',
    introduction_en: `In this lesson you will practise talking about the ${r(1)} and the ${r(2)} politely.`,
    vocabulary: [0, 1, 2, 3].map((i) => ({ word: r(i), meaning_vi: `nghĩa của từ số ${i} trong bài`, meaning_en: `meaning of ${r(i)}`, example: TPL[(seed + i) % TPL.length](r(i), r(i + 2)) })),
    grammar_point: { title: 'Would like', explanation_vi: 'Dùng "would like" để nói lịch sự hơn "want".', explanation_en: 'Use would like to be polite.', examples: [`I would like the ${r(7)}.`] },
    situations: [{ title: 'Ordering', context_vi: 'Bạn đang gọi món trong nhà hàng.', context_en: 'You are ordering food.', dialogue: lines }],
    quiz: { questions: [{ type: 'mcq', question: `What does ${r(2)} mean?`, options: ['a', 'b', 'c'], answer: 'a', explanation_vi: 'Đáp án đúng là a vì đây là nghĩa chính.' }] },
    study_guide_vi: { steps: ['Nghe hội thoại hai lần.', 'Lặp lại từng câu thật chậm.'] },
  };
}
function masterBody(seed, o = {}) {
  return { content_type: o.type || 'lesson', schema_version: 1, cefr: o.cefr || 'A1', category: 'restaurant', topic: 'ordering food', title: o.title || `At the restaurant ${seed}`, summary: 'Order food politely', learning_lang: 'en', source_support_lang: o.support || 'vi', source_content: o.content || lesson(seed, o), quality_score: o.quality ?? 82 };
}
function overlayFor(content, fn) {
  const paths = util.localizablePaths(content);
  return Object.fromEntries(Object.entries(paths).map(([k, v], i) => [k, fn(v, i)]));
}
const JA = (v, i) => `日本語の説明です。番号${i}。わかりやすく丁寧に。`;
const KO = (v, i) => `한국어 설명입니다. 번호 ${i}. 쉽고 친절하게.`;
const FR = (v, i) => `Explication en français numéro ${i}, claire et simple.`;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
function webp(n = 2048, exif = false) {
  const b = Buffer.alloc(n, 7);
  b.write('RIFF', 0); b.writeUInt32LE(n - 8, 4); b.write('WEBP', 8); b.write('VP8 ', 12);
  if (exif) b.write('EXIF', 40);
  return b;
}
function jpegExif(n = 2048) { const b = Buffer.alloc(n, 3); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; b[3] = 0xe1; b.write('Exif\u0000\u0000', 6, 'binary'); return b; }
function wav(n = 4096) { const b = Buffer.alloc(n, 1); b.write('RIFF', 0); b.writeUInt32LE(n - 8, 4); b.write('WAVE', 8); return b; }
async function quota(env, key) { return env.DB.prepare('SELECT * FROM library_quota_usage WHERE quota_key = ?').bind(key).first(); }
async function uploadImage(env, id, slot, install, bytes, mime = 'image/webp') {
  const r = await call(env, 'POST', `/v1/library/master/${id}/assets/reserve`, { install, body: { asset_slot: slot, mime_type: mime, size_bytes: bytes.length, sha256: sha(bytes) } });
  if (!r.ok) return { reserve: r };
  const u = await call(env, 'PUT', r.upload_url, { install, raw: bytes, ctype: mime });
  if (!u.ok) return { reserve: r, upload: u };
  const c = await call(env, 'POST', `/v1/library/master/${id}/assets/contribute`, { install, body: { reservation_id: r.reservation_id } });
  return { reserve: r, upload: u, contribute: c };
}
async function uploadAudio(env, locale, id, install, o = {}) {
  const bytes = o.bytes || wav(o.size || 4096);
  const tl = { segments: [{ start_ms: 0, end_ms: 1200, lang: locale, role: 'teacher' }, { start_ms: 1200, end_ms: 2600, lang: 'en', role: 'dialogue', speaker: 'Tom' }] };
  const body = { localization_id: o.lid || '', audio_script_hash: o.script || sha('script-' + locale), voice_profile: o.voice || { teacher: 'Kore', S1: 'Puck', S2: 'Leda' }, tts_model_version: o.model || 'gemini-tts-2026', mime_type: 'audio/wav', size_bytes: bytes.length, sha256: sha(bytes), duration_ms: 2600, timeline_bytes: Buffer.byteLength(JSON.stringify(tl)) };
  const r = await call(env, 'POST', `/v1/library/${locale}/lessons/${id}/audio/reserve`, { install, body });
  if (!r.ok) return { reserve: r };
  const u = await call(env, 'PUT', r.upload_url, { install, raw: bytes, ctype: 'audio/wav' });
  if (!u.ok) return { reserve: r, upload: u };
  const p = await call(env, 'POST', `/v1/library/${locale}/lessons/${id}/audio/publish`, { install, body: { reservation_id: r.reservation_id, timeline: tl } });
  return { reserve: r, upload: u, publish: p };
}

section('Cấu hình và hạn mức');
check(theoreticalMaxItems() === 42750, `tổng master tối đa lý thuyết = 42.750 (${theoreticalMaxItems()})`);
check(CONTENT_TYPES.exam.A1 === 0 && CONTENT_TYPES.exam.C2 === 800 && CONTENT_TYPES.quiz.A1 === 2500, 'bảng CEFR đúng (IELTS/SAT chỉ B1–C2, Quiz A1 2.500)');
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'bot', 'i18n', 'registry.json'), 'utf8'));
check(fs.readFileSync(path.join(W, 'src', 'locales.js'), 'utf8') === render(reg), 'src/locales.js khớp bot/i18n/registry.json (chạy gen_locales.mjs khi đổi registry)');
const toml = fs.readFileSync(path.join(W, 'wrangler.toml'), 'utf8');
check(/binding = "BUCKET"/.test(toml) && /binding = "DB"/.test(toml) && /crons/.test(toml) && !/ADMIN_TOKEN|INSTALL_SALT|API_TOKEN/.test(toml), 'wrangler.toml: binding R2 + D1 + cron, không chứa secret');
{
  const env = makeEnv();
  const h = await call(env, 'GET', '/health');
  check(h.ok && h.db && h.bucket, 'health endpoint');
  const q = await call(env, 'GET', '/v1/library/quota');
  check(q.budget.effective_budget_bytes === 8e9, 'ngân sách thư viện mặc định = MIN(8 GB, 10 GB − 0 − 2 GB) = 8 GB', q.budget);
  const env2 = makeEnv({ OTHER_R2_USAGE_BYTES: String(3.5e9) });
  const q2 = await call(env2, 'GET', '/v1/library/quota');
  check(q2.budget.effective_budget_bytes === 4.5e9, 'R2 ngoài thư viện 3,5 GB → ngân sách còn 4,5 GB (không coi mỗi bucket có 10 GB)', q2.budget);
  const q3 = await call(makeEnv({ R2_LIBRARY_BUDGET_BYTES: '6000000000' }), 'GET', '/v1/library/quota');
  check(q3.budget.effective_budget_bytes === 6e9 && /R2_LIBRARY_BUDGET_BYTES = "8000000000"/.test(toml), 'R2_LIBRARY_BUDGET_BYTES (wrangler.toml = 8000000000) đặt trần ngân sách thư viện', q3.budget);
}

section('A. Global Master Repository');
const env = makeEnv();
const p1 = await call(env, 'POST', '/v1/library/master/publish', { install: INST.a, idem: 'idem-publish-0001', body: masterBody(1) });
check(p1.ok && p1.http === 200 && /^master_a1_restaurant_000001$/.test(p1.master_lesson_id), 'User A xuất bản bài A1 → master_a1_restaurant_000001', p1);
const id1 = p1.master_lesson_id;
check(p1.image_status === 'missing_image' && p1.resource_status === 'partial', 'bài thiếu ảnh (và chưa có audio) vẫn xuất bản: image_status missing_image, resource_status partial');
const replay = await call(env, 'POST', '/v1/library/master/publish', { install: INST.a, idem: 'idem-publish-0001', body: masterBody(1) });
check(replay.master_lesson_id === id1 && replay.headers.get('x-idempotent-replay') === '1', 'gửi lại cùng Idempotency-Key → trả lại kết quả cũ, không tạo bài mới');
const keys1 = [...env.BUCKET._store.keys()];
check(keys1.length === 1 && keys1[0] === `global/masters/${id1}/v1/content.json`, 'R2 chỉ có 1 object master (global/masters/<id>/v1/content.json)', keys1);
const sJa = await call(env, 'GET', '/v1/library/master/search?locale=ja&cefr=A1', { install: INST.b });
const sKo = await call(env, 'GET', '/v1/library/master/search?locale=ko&q=restaurant', { install: INST.c });
check(sJa.items.length === 1 && sJa.items[0].master_lesson_id === id1 && sKo.items[0].master_lesson_id === id1, 'User B (ja) và User C (ko) tìm thấy cùng một bài');
check(sJa.items[0].localized === false && sJa.items[0].resource_status === 'partial', 'chưa có bản dịch ja → localized=false, thiếu ảnh + audio = partial', sJa.items[0]);
const dup = await call(env, 'POST', '/v1/library/master/publish', { install: INST.b, body: masterBody(1) });
check(dup.http === 409 && dup.error === 'duplicate' && dup.master_lesson_id === id1 && !dup.semantic, 'bài trùng hash → duplicate, không lưu thêm');
const near = masterBody(1);
near.source_content.vocabulary[0].example = near.source_content.vocabulary[0].example + ' Thanks.';
const dup2 = await call(env, 'POST', '/v1/library/master/publish', { install: INST.b, body: near });
check(dup2.error === 'duplicate' && dup2.semantic === true, 'gần như giống hệt (sửa vài chữ) → duplicate theo simhash', dup2);
const other = await call(env, 'POST', '/v1/library/master/publish', { install: INST.b, body: masterBody(2) });
check(other.ok && other.master_lesson_id.endsWith('000002'), 'bài khác mục tiêu/nội dung cùng chủ đề vẫn được xuất bản');
for (const inst of [INST.b, INST.c, INST.b]) await call(env, 'POST', `/v1/library/master/${id1}/download`, { install: inst });
const detail = await call(env, 'GET', `/v1/library/master/${id1}`, { install: INST.b });
check(detail.master.downloads === 2, 'lượt tải đếm 1 lần/máy (B, C, B lặp → 2)', detail.master);
check((await quota(env, 'count:lesson:A1')).used_count === 2, 'lượt tải không làm tăng số bài trong hạn mức CEFR');
check(detail.content.vocabulary.length === 4 && detail.content.introduction_vi, 'tải được nội dung master (kể cả khi chưa có ảnh)');
const priv = masterBody(3);
priv.source_content.introduction_en += ' My key is AIzaSyA1234567890abcdefghijklmnop';
const pr = await call(env, 'POST', '/v1/library/master/publish', { install: INST.a, body: priv });
check(pr.error === 'invalid_content' && pr.reason === 'private_data', 'nội dung chứa API key → bị từ chối (private_data)', pr);
const ex = masterBody(4); ex.source_content.introduction_en += ' Email anna@example.com for details.';
check((await call(env, 'POST', '/v1/library/master/publish', { install: INST.a, body: ex })).ok, 'email mẫu @example.com trong bài viết không bị coi là dữ liệu cá nhân');
const bad = await call(env, 'POST', '/v1/library/master/publish', { install: INST.a, body: { ...masterBody(5), source_support_lang: 'xx' } });
check(bad.error === 'invalid_locale', 'source_support_lang lạ → invalid_locale');
const noInst = await call(env, 'POST', '/v1/library/master/publish', { install: null, body: masterBody(6) });
check(noInst.http === 403, 'không có X-Install-Id → không cho ghi');

section('B. Bản địa hóa theo support_lang');
const content1 = (await call(env, 'GET', `/v1/library/master/${id1}`)).content;
const ovJa = overlayFor(content1, JA);
const lj = await call(env, 'POST', `/v1/library/ja/lessons/${id1}/localization`, { install: INST.b, body: { source_content_version: 1, translation_version: 1, learning_lang: 'en', quality_score: 85, content: { title: 'レストランで注文する', summary: '丁寧に注文する', overlay: ovJa } } });
check(lj.ok && lj.localization.support_lang === 'ja', 'User B tạo bản tiếng Nhật', lj);
const lk = await call(env, 'POST', `/v1/library/ko/lessons/${id1}/localization`, { install: INST.c, body: { source_content_version: 1, translation_version: 1, quality_score: 85, content: { title: '식당에서 주문하기', overlay: overlayFor(content1, KO) } } });
check(lk.ok, 'User C tạo bản tiếng Hàn');
const masterKeys = [...env.BUCKET._store.keys()].filter((k) => k.startsWith(`global/masters/${id1}/`));
check(masterKeys.length === 1, 'thêm bản dịch không nhân bản master (vẫn 1 object master)');
check(env.BUCKET._store.has(`locales/ja/lessons/${id1}/v1-t1.json`) && env.BUCKET._store.has(`locales/ko/lessons/${id1}/v1-t1.json`), 'bản dịch nằm ở locales/{ja,ko}/lessons/...');
const vJa = await call(env, 'GET', `/v1/library/ja/lessons/${id1}`, { install: INST.b });
check(vJa.localization && vJa.localized_content.overlay['introduction_vi'] === ovJa.introduction_vi && vJa.content.situations[0].dialogue[0].text === lesson(1).situations[0].dialogue[0].text, 'mở bài bằng ja: nhận overlay tiếng Nhật, hội thoại tiếng Anh giữ nguyên');
check(vJa.content.quiz.questions[0].answer === 'a', 'đáp án tiếng Anh giữ nguyên trong master');
const vVi = await call(env, 'GET', `/v1/library/vi/lessons/${id1}`);
check(vVi.source_locale === true && vVi.localization === null, 'người học tiếng Việt (ngôn ngữ gốc) dùng thẳng master');
const vFr = await call(env, 'GET', `/v1/library/fr/lessons/${id1}`);
check(vFr.localization === null && vFr.content && !vFr.localized_content, 'fr chưa có bản dịch → không trả bản dịch của ngôn ngữ khác (không fallback tiếng Việt)');
const prot = await call(env, 'POST', `/v1/library/fr/lessons/${id1}/localization`, { install: INST.d, body: { source_content_version: 1, translation_version: 1, quality_score: 85, content: { overlay: { ...overlayFor(content1, FR), 'quiz.questions.0.answer': 'b' } } } });
check(prot.error === 'invalid_content' && prot.reason === 'protected_paths', 'bản dịch sửa đáp án tiếng Anh → bị từ chối (protected_paths)', prot);
const ovInc = overlayFor(content1, FR); delete ovInc.introduction_vi;
check((await call(env, 'POST', `/v1/library/fr/lessons/${id1}/localization`, { install: INST.d, body: { source_content_version: 1, translation_version: 1, quality_score: 85, content: { overlay: ovInc } } })).reason === 'incomplete', 'thiếu hướng dẫn → incomplete');
check((await call(env, 'POST', `/v1/library/ko/lessons/${id1}/localization`, { install: INST.d, body: { source_content_version: 1, translation_version: 2, quality_score: 85, content: { overlay: overlayFor(content1, FR) } } })).reason === 'wrong_script', 'ko viết bằng chữ Latin → wrong_script');
check((await call(env, 'POST', `/v1/library/fr/lessons/${id1}/localization`, { install: INST.d, body: { source_content_version: 1, translation_version: 1, quality_score: 85, content: { overlay: overlayFor(content1, (v) => v) } } })).reason === 'mixed_language', 'fr chứa nguyên văn tiếng Việt → mixed_language (không đưa bản dịch sai vào kho)');
check((await call(env, 'POST', `/v1/library/fr/lessons/${id1}/localization`, { install: INST.d, body: { source_content_version: 1, translation_version: 1, quality_score: 85, content: { overlay: overlayFor(content1, FR), title: 'Titre' } } })).ok, 'fr dịch đúng → xuất bản');
const lj2 = await call(env, 'POST', `/v1/library/ja/lessons/${id1}/localization`, { install: INST.d, body: { source_content_version: 1, translation_version: 1, quality_score: 85, content: { overlay: ovJa } } });
check(lj2.http === 409 && lj2.error === 'duplicate' && lj2.localization, 'bản ja cùng phiên bản đã có → duplicate (tái sử dụng, không gọi AI lại)');
check((await call(env, 'POST', `/v1/library/vi/lessons/${id1}/localization`, { install: INST.d, body: { source_content_version: 1, translation_version: 1, quality_score: 85, content: { overlay: ovJa } } })).reason === 'source_locale', 'không tạo bản dịch cho chính ngôn ngữ gốc');
check((await call(env, 'GET', `/v1/library/xx/lessons/${id1}`)).error === 'invalid_locale', 'locale lạ → invalid_locale');
const rev = lesson(1); rev.introduction_en = 'Updated: In this lesson you will learn to order food politely and ask about allergies.';
rev.vocabulary.push({ word: 'allergy', meaning_vi: 'dị ứng', meaning_en: 'a bad reaction', example: 'I have a nut allergy.' });
const rv = await call(env, 'POST', `/v1/library/master/${id1}/revise`, { install: INST.a, body: { source_content: rev, quality_score: 85, title: 'At the restaurant 1' } });
check(rv.ok && rv.content_version === 2, 'người tạo cập nhật bài gốc → content_version = 2', rv);
check((await call(env, 'POST', `/v1/library/master/${id1}/revise`, { install: INST.b, body: { source_content: rev, quality_score: 85 } })).http === 403, 'người khác không sửa được bài gốc');
const mf = await call(env, 'GET', `/v1/library/master/${id1}/manifest?locale=ja`);
check(mf.localizations.find((l) => l.support_lang === 'ja').stale === true && env.BUCKET._store.has(`global/masters/${id1}/v1/content.json`), 'bản dịch cũ đánh dấu stale, giữ master v1 cho người đang dùng');
const old = await call(env, 'GET', `/v1/library/ja/lessons/${id1}`);
check(old.localization.stale === true && old.localized_content.source_content_version === 1, 'bản ja cũ vẫn tải được (không làm hỏng bài đã tải)');
check((await call(env, 'POST', `/v1/library/ja/lessons/${id1}/localization`, { install: INST.b, body: { source_content_version: 1, translation_version: 3, quality_score: 85, content: { overlay: ovJa } } })).reason === 'source_version', 'bản dịch mới phải theo phiên bản gốc hiện tại');
const content2 = (await call(env, 'GET', `/v1/library/master/${id1}`)).content;
const lj3 = await call(env, 'POST', `/v1/library/ja/lessons/${id1}/localization`, { install: INST.b, body: { source_content_version: 2, translation_version: 1, quality_score: 85, content: { overlay: overlayFor(content2, JA) } } });
check(lj3.ok && !lj3.localization.stale, 'tạo bản ja cho v2 khi cần');
const etag = mf.etag;
const nm = await call(env, 'GET', `/v1/library/master/${id1}/manifest?locale=ja`, { etag: (await call(env, 'GET', `/v1/library/master/${id1}/manifest?locale=ja`)).etag });
check(nm.http === 304 && etag, 'manifest có ETag → 304 khi không đổi');

section('C. Hình ảnh dùng chung');
const img = webp(3000);
const c1 = await uploadImage(env, id1, 'cover_image', INST.b, img);
check(c1.contribute && c1.contribute.ok && c1.contribute.manifest.assets.length === 1, 'User B bổ sung ảnh cover → manifest có 1 ảnh', c1);
const assetId = c1.contribute && c1.contribute.asset_id;
const mfJa = await call(env, 'GET', `/v1/library/ja/lessons/${id1}?content=0`);
const mfKo = await call(env, 'GET', `/v1/library/ko/lessons/${id1}?content=0`);
check(mfJa.manifest.assets[0].asset_id === assetId && mfKo.manifest.assets[0].asset_id === assetId && mfJa.manifest.master.asset_manifest_version === 1, 'ja và ko nhìn thấy cùng một ảnh (asset_manifest_version 1)');
check([...env.BUCKET._store.keys()].filter((k) => k.startsWith('global/assets/')).length === 1, 'ảnh lưu 1 bản ở global/assets/');
const sCover = await call(env, 'GET', '/v1/library/master/search?locale=ko');
const withCover = sCover.items.find((x) => x.master_lesson_id === id1), noCover = sCover.items.find((x) => x.master_lesson_id !== id1);
check(withCover && withCover.cover_url === `/v1/library/blob/asset/${assetId}` && noCover && noCover.cover_url === '', 'danh sách tìm kiếm trả cover_url của ảnh bài (để hiện ảnh thu nhỏ), bài chưa có ảnh thì rỗng');
const c2 = await uploadImage(env, id1, 'cover_image', INST.c, webp(2500));
check(c2.reserve.error === 'already_filled' && c2.reserve.manifest, 'slot đã có ảnh → already_filled + manifest mới nhất, không ghi đè');
const id2 = other.master_lesson_id;
const [ra, rb] = await Promise.all([
  call(env, 'POST', `/v1/library/master/${id2}/assets/reserve`, { install: INST.b, body: { asset_slot: 'main_illustration', mime_type: 'image/webp', size_bytes: 3000, sha256: sha(webp(3000)) } }),
  call(env, 'POST', `/v1/library/master/${id2}/assets/reserve`, { install: INST.c, body: { asset_slot: 'main_illustration', mime_type: 'image/webp', size_bytes: 2600, sha256: sha(webp(2600)) } }),
]);
check([ra, rb].filter((x) => x.ok).length === 1 && [ra, rb].some((x) => x.error === 'slot_busy'), 'hai người cùng đóng góp một slot → chỉ một reservation', [ra.error, rb.error]);
const win = ra.ok ? ra : rb, winInst = ra.ok ? INST.b : INST.c, winBytes = ra.ok ? webp(3000) : webp(2600);
await call(env, 'PUT', win.upload_url, { install: winInst, raw: winBytes, ctype: 'image/webp' });
const cw = await call(env, 'POST', `/v1/library/master/${id2}/assets/contribute`, { install: winInst, body: { reservation_id: win.reservation_id } });
check(cw.ok, 'người giữ chỗ hoàn tất đóng góp');
const ex1 = await uploadImage(env, id2, 'cover_image', INST.b, jpegExif(3000), 'image/jpeg');
check(ex1.upload && ex1.upload.error === 'invalid_content' && ex1.upload.reason === 'metadata', 'ảnh còn EXIF → bị từ chối, không lưu', ex1.upload);
check((await quota(env, 'group:images')).reserved_bytes === 0, 'từ chối ảnh → giải phóng dung lượng giữ chỗ');
const mism = await call(env, 'POST', `/v1/library/master/${id2}/assets/reserve`, { install: INST.b, body: { asset_slot: 'cover_image', mime_type: 'image/webp', size_bytes: 3000, sha256: sha(webp(3000)) } });
const up1 = await call(env, 'PUT', mism.upload_url, { install: INST.b, raw: webp(3000, false).fill(9, 100, 200), ctype: 'image/webp' });
check(up1.error === 'upload_failed', 'SHA-256 không khớp → upload_failed', up1);
const up2 = await call(env, 'PUT', mism.upload_url, { install: INST.b, raw: webp(3000), ctype: 'image/webp' });
check(up2.ok, 'thử lại cùng reservation → upload thành công');
const cancel = await call(env, 'POST', `/v1/library/upload/${mism.reservation_id}/cancel`, { install: INST.b });
check(cancel.ok && !env.BUCKET._store.has(mism.upload_url) , 'hủy đóng góp → xóa object, giải phóng chỗ');
const bl = await call(env, 'GET', `/v1/library/blob/asset/${assetId}`);
const bl304 = await call(env, 'GET', `/v1/library/blob/asset/${assetId}`, { etag: bl.headers.get('etag') });
check(bl.http === 200 && bl.headers.get('content-type') === 'image/webp' && bl304.http === 304, 'tải ảnh qua /blob có ETag, lần sau 304');
{
  const envI = makeEnv({ GROUP_IMAGE_BYTES: '4000', GROUP_RESERVE_BYTES: '0' });
  const pm = await call(envI, 'POST', '/v1/library/master/publish', { body: masterBody(11) });
  const ok1 = await uploadImage(envI, pm.master_lesson_id, 'cover_image', INST.b, webp(3000));
  const full = await uploadImage(envI, pm.master_lesson_id, 'main_illustration', INST.b, webp(3000));
  check(ok1.contribute.ok && full.reserve.error === 'image_quota_full', 'hết quota ảnh → image_quota_full', full.reserve);
  const still = await call(envI, 'GET', `/v1/library/vi/lessons/${pm.master_lesson_id}`);
  check(still.ok && still.manifest.assets.length === 1, 'hết quota ảnh: bài vẫn tải được, ảnh cũ giữ nguyên');
}

section('D. Audio riêng theo locale');
const av = await uploadAudio(env, 'vi', id1, INST.a);
check(av.publish && av.publish.ok, 'tạo audio tiếng Việt (ngôn ngữ gốc)', av);
const ajNo = await uploadAudio(env, 'ja', id1, INST.b, { lid: 'none' });
check(ajNo.reserve.reason === 'localization_required', 'audio ja bắt buộc tạo từ bản dịch ja');
const ljId = lj3.localization.localization_id;
const aj = await uploadAudio(env, 'ja', id1, INST.b, { lid: ljId, script: sha('ja-script'), voice: { teacher: 'Kore', S1: 'Charon', S2: 'Aoede' } });
check(aj.publish && aj.publish.ok, 'tạo audio tiếng Nhật riêng từ kịch bản ja');
const lkId = lk.localization.localization_id;
const ak = await uploadAudio(env, 'ko', id1, INST.c, { lid: lkId, script: sha('ko-script') });
check(ak.publish && ak.publish.ok, 'tạo audio tiếng Hàn riêng');
const listJa = await call(env, 'GET', `/v1/library/ja/lessons/${id1}/audio`);
const listKo = await call(env, 'GET', `/v1/library/ko/lessons/${id1}/audio`);
check(listJa.audio.length === 1 && listJa.audio[0].support_lang === 'ja' && listKo.audio.every((a) => a.support_lang === 'ko'), 'không dùng nhầm audio giữa locale');
const reuse = await uploadAudio(env, 'ja', id1, INST.d, { lid: ljId, script: sha('ja-script'), voice: { teacher: 'Kore', S1: 'Charon', S2: 'Aoede' } });
check(reuse.reserve.error === 'duplicate' && reuse.reserve.audio.audio_id === aj.publish.audio_id, 'cùng locale + cùng kịch bản + cùng giọng → tái sử dụng audio đã có');
check(JSON.stringify(reuse.reserve.audio.voice_profile) === JSON.stringify({ S1: 'Charon', S2: 'Aoede', teacher: 'Kore' }), 'cấu hình giọng được lưu (không random lại khi tái sử dụng)');
const changed = await uploadAudio(env, 'ja', id1, INST.d, { lid: ljId, script: sha('ja-script-v2') });
check(changed.publish && changed.publish.ok && changed.publish.cache_key !== aj.publish.cache_key, 'kịch bản thay đổi → audio phiên bản mới (cache key khác)');
const tl = await call(env, 'GET', `/v1/library/blob/timeline/${aj.publish.audio_id}`);
check(tl.segments && tl.segments[1].lang === 'en' && tl.segments[0].lang === 'ja', 'timeline: lời giáo viên ja, hội thoại en');
check(av.publish.url && (await call(env, 'GET', av.publish.url)).http === 200, 'tải audio qua /blob');
{
  const envA = makeEnv({ AUDIO_LOCALE_SOFT_CAP_BYTES: '6000', AUDIO_SHARED_POOL_BYTES: '0' });
  const pm = await call(envA, 'POST', '/v1/library/master/publish', { body: masterBody(12) });
  const a1 = await uploadAudio(envA, 'vi', pm.master_lesson_id, INST.a, { size: 5000 });
  const a2 = await uploadAudio(envA, 'vi', pm.master_lesson_id, INST.a, { size: 5000, script: sha('x2') });
  check(a1.publish.ok && a2.reserve.error === 'audio_quota_full', 'locale hết soft cap + pool → audio_quota_full', a2.reserve);
  const cont = await call(envA, 'GET', `/v1/library/vi/lessons/${pm.master_lesson_id}`);
  check(cont.ok && cont.manifest.audio.length === 1, 'hết quota audio: bài vẫn mở được, audio cũ giữ nguyên');
  const envB = makeEnv({ AUDIO_LOCALE_SOFT_CAP_BYTES: '6000', AUDIO_SHARED_POOL_BYTES: '20000' });
  const pb = await call(envB, 'POST', '/v1/library/master/publish', { body: masterBody(13) });
  await uploadAudio(envB, 'vi', pb.master_lesson_id, INST.a, { size: 5000 });
  const ov = await uploadAudio(envB, 'vi', pb.master_lesson_id, INST.a, { size: 5000, script: sha('y2') });
  check(ov.publish && ov.publish.ok && (await quota(envB, 'pool:audio')).used_bytes > 0, 'vượt soft cap của locale → dùng shared overflow pool');
}

section('E. Từ vựng Vocab 6000 theo support_lang');
{
  const envV = makeEnv({ VOCAB_PER_LOCALE: '2' });
  const items = [{ word_id: 'w0001', version: 1, content: { meaning: 'りんご', example_translation: 'りんごを食べます。' } }, { word_id: 'w0002', version: 1, content: { meaning: 'みず', example_translation: '水を飲みます。' } }];
  const v1 = await call(envV, 'POST', '/v1/library/ja/vocab', { body: { learning_lang: 'en', items } });
  check(v1.ok && v1.published.length === 2, 'lưu 2 nghĩa tiếng Nhật', v1);
  const v2 = await call(envV, 'POST', '/v1/library/ja/vocab', { body: { learning_lang: 'en', items } });
  check(v2.duplicate.length === 2 && !v2.published.length, 'gửi lại → duplicate, không nhân bản');
  const v3 = await call(envV, 'POST', '/v1/library/ja/vocab', { body: { learning_lang: 'en', items: [{ word_id: 'w0003', version: 1, content: { meaning: 'いぬ' } }] } });
  check(v3.error === 'locale_quota_full', 'đủ hạn mức từ vựng của locale → locale_quota_full', v3);
  const g = await call(envV, 'GET', '/v1/library/ja/vocab?ids=w0001,w0002,w0009');
  check(g.items.w0001.content.meaning === 'りんご' && g.missing.includes('w0009'), 'đọc nghĩa đã có; từ chưa có trả về missing');
  const ko = await call(envV, 'GET', '/v1/library/ko/vocab?ids=w0001');
  check(!ko.items.w0001, 'không trả nghĩa tiếng Nhật cho người học tiếng Hàn');
}

section('F. Quota, đồng thời, reconciliation');
{
  const envQ = makeEnv({ CEFR_QUOTAS_JSON: JSON.stringify({ lesson: { A1: 1 } }) });
  const a = await call(envQ, 'POST', '/v1/library/master/publish', { body: masterBody(21) });
  const b = await call(envQ, 'POST', '/v1/library/master/publish', { body: masterBody(22) });
  const c = await call(envQ, 'POST', '/v1/library/master/publish', { body: masterBody(23, { cefr: 'A2' }) });
  const q = await call(envQ, 'POST', '/v1/library/master/publish', { body: masterBody(24, { type: 'quiz' }) });
  check(a.ok && b.error === 'level_quota_full', 'A1 đạt giới hạn → không xuất bản thêm A1', b);
  check(c.ok && q.ok, 'A2 và category khác vẫn hoạt động');
  const e = await call(envQ, 'POST', '/v1/library/master/publish', { body: masterBody(25, { type: 'exam', cefr: 'A1' }) });
  check(e.error === 'category_quota_full', 'IELTS/SAT A1 không có hạn mức → category_quota_full');
  check((await call(envQ, 'GET', '/v1/library/master/search')).items.length === 3, 'bài đã có vẫn tải lại được khi một nhóm hết hạn mức');
}
{
  const envT = makeEnv({ OTHER_R2_USAGE_BYTES: String(10e9 - 2e9 - 4500) });
  const ok1 = await call(envT, 'POST', '/v1/library/master/publish', { body: masterBody(31) });
  const no = await call(envT, 'POST', '/v1/library/master/publish', { body: masterBody(32) });
  check(ok1.ok && no.error === 'quota_full', 'tổng R2 (tính cả dữ liệu ngoài thư viện) chạm ngân sách → dừng xuất bản mới', no);
}
{
  const envC = makeEnv({ GROUP_MASTER_BYTES: '20000', GROUP_RESERVE_BYTES: '0' });
  const res = await Promise.all(Array.from({ length: 10 }, (_, i) => call(envC, 'POST', '/v1/library/master/publish', { install: 'install-par-' + String(i).padStart(8, '0'), ip: '9.9.9.' + i, body: masterBody(40 + i) })));
  const okN = res.filter((r) => r.ok).length;
  const g = await quota(envC, 'group:master_json');
  check(okN >= 1 && okN < 10 && res.filter((r) => !r.ok).every((r) => r.error === 'quota_full'), `10 request đồng thời: ${okN} thành công, còn lại quota_full`, res.filter((r) => !r.ok).map((r) => r.error + ':' + (r.reason || '')));
  check(g.used_bytes <= 20000 && g.reserved_bytes === 0 && (await quota(envC, 'total')).reserved_bytes === 0, 'không vượt hạn mức, không còn dung lượng giữ chỗ treo', g);
  const act = await envC.DB.prepare("SELECT COUNT(*) AS n FROM library_reservations WHERE state IN ('reserved','uploading','uploaded')").first();
  check(act.n === 0, 'không còn reservation mồ côi sau loạt đồng thời');
}
{
  const envR = makeEnv();
  envR.BUCKET._fail.put = 1;
  const r = await call(envR, 'POST', '/v1/library/master/publish', { body: masterBody(51) });
  check(r.error === 'upload_failed' && (await quota(envR, 'total')).reserved_bytes === 0 && (await quota(envR, 'count:lesson:A1')).reserved_count === 0, 'R2 lỗi khi ghi → upload_failed, trả lại quota, không đánh dấu published');
  const realBatch = envR.DB.batch.bind(envR.DB);
  let tripped = false;
  envR.DB.batch = async (list) => { if (!tripped && list.some((st) => /INSERT INTO master_lessons/.test(st._q || ''))) { tripped = true; throw new Error('D1_ERROR: network'); } return realBatch(list); };
  const r2 = await call(envR, 'POST', '/v1/library/master/publish', { body: masterBody(52) });
  envR.DB.batch = realBatch;
  check(r2.error === 'server_error' && r2.reason === 'finalize_pending', 'R2 thành công nhưng D1 lỗi → không báo published', r2);
  const pend = await envR.DB.prepare("SELECT COUNT(*) AS n FROM library_reservations WHERE kind = 'master' AND state = 'uploaded'").first();
  check(pend.n === 1 && !(await envR.DB.prepare('SELECT 1 AS x FROM master_lessons').first()), 'reservation giữ trạng thái uploaded chờ đối soát, chưa có bài published');
  T += 20 * 60000;
  const rc = await reconcile(envR, T, {});
  check(rc.finalized === 1 && (await call(envR, 'GET', '/v1/library/master/search')).items.length === 1, 'reconciliation hoàn tất metadata cho object đã lên R2', rc);
  const pm = await call(envR, 'POST', '/v1/library/master/publish', { body: masterBody(53) });
  const rs = await call(envR, 'POST', `/v1/library/master/${pm.master_lesson_id}/assets/reserve`, { install: INST.b, body: { asset_slot: 'cover_image', mime_type: 'image/webp', size_bytes: 3000, sha256: sha(webp(3000)) } });
  await call(envR, 'PUT', rs.upload_url, { install: INST.b, raw: webp(3000), ctype: 'image/webp' });
  T += 20 * 60000;
  const rc2 = await reconcile(envR, T, {});
  const left = await envR.DB.prepare("SELECT COUNT(*) AS n FROM library_reservations WHERE state IN ('reserved','uploading','uploaded')").first();
  check(rc2.expired === 1 && left.n === 0 && (await quota(envR, 'group:images')).reserved_bytes === 0 && ![...envR.BUCKET._store.keys()].some((k) => k.startsWith('global/assets/')), 'ảnh tải lên nhưng không xác nhận → hết hạn: xóa object, trả quota', rc2);
  await envR.BUCKET.put('global/assets/ghost/cover_image/a_dead.webp', webp(1000));
  T += 2 * 86400000;
  const rc3 = await reconcile(envR, T, { force: true });
  check(rc3.orphans_deleted === 1 && !envR.BUCKET._store.has('global/assets/ghost/cover_image/a_dead.webp'), 'object mồ côi không được ghi nhận → bị dọn', rc3);
  check(rc3.measured_bytes > 0 && rc3.drift_bytes === 0, 'đối soát dung lượng R2 thực tế với bộ đếm (drift = 0)', rc3);
}
{
  const envP = makeEnv();
  await call(envP, 'POST', '/v1/admin/settings', { admin: ADMIN, body: { PAUSED: true } });
  const r = await call(envP, 'POST', '/v1/library/master/publish', { body: masterBody(61) });
  check(r.http === 503 && r.error === 'paused', 'quản trị tạm dừng thư viện → không ghi mới');
  const envD = makeEnv({ D1_DAILY_WRITE_BUDGET: '20' });
  await call(envD, 'POST', '/v1/library/master/publish', { body: masterBody(62) });
  const d = await call(envD, 'POST', '/v1/library/master/publish', { body: masterBody(63) });
  check(d.error === 'daily_limit', 'chạm ngân sách ghi D1 trong ngày → daily_limit (chờ ngày mới)', d);
  const envL = makeEnv({ INSTALL_WRITES_PER_HOUR: '2' });
  for (let i = 0; i < 2; i++) await call(envL, 'POST', '/v1/library/master/publish', { body: masterBody(70 + i) });
  check((await call(envL, 'POST', '/v1/library/master/publish', { body: masterBody(72) })).error === 'rate_limited', 'giới hạn tần suất theo installation');
  const envS = makeEnv();
  await envS.DB.prepare("INSERT INTO library_settings (key, value, updated_at) VALUES ('d1_size_bytes', '400000000', 0)").run();
  check((await call(envS, 'POST', '/v1/library/master/publish', { body: masterBody(73) })).reason === 'd1', 'D1 vượt ngưỡng nội bộ 350 MB → dừng ghi, dữ liệu cũ giữ nguyên');
}

section('G. Kiểm duyệt và quản trị');
{
  const envM = makeEnv({ REPORT_AUTOHIDE: '3' });
  const pm = await call(envM, 'POST', '/v1/library/master/publish', { body: masterBody(81) });
  const id = pm.master_lesson_id;
  const cont = (await call(envM, 'GET', `/v1/library/master/${id}`)).content;
  const l = await call(envM, 'POST', `/v1/library/ja/lessons/${id}/localization`, { install: INST.b, body: { source_content_version: 1, translation_version: 1, quality_score: 85, content: { overlay: overlayFor(cont, JA) } } });
  await uploadImage(envM, id, 'cover_image', INST.b, webp(3000));
  await uploadAudio(envM, 'ja', id, INST.b, { lid: l.localization.localization_id });
  check((await call(envM, 'POST', '/v1/admin/moderate', { body: { target_type: 'master', target_id: id, action: 'remove' } })).http === 403, 'API quản trị bắt buộc ADMIN_TOKEN phía máy chủ');
  for (const inst of [INST.b, INST.c, INST.d]) await call(envM, 'POST', '/v1/library/report', { install: inst, body: { target_type: 'master', target_id: id, reason: 'wrong' } });
  const hidden = await call(envM, 'GET', '/v1/library/master/search');
  check(!hidden.items.some((x) => x.master_lesson_id === id) && (await call(envM, 'GET', `/v1/library/master/${id}`)).error === 'pending_review', 'đủ báo cáo → tạm ẩn chờ duyệt');
  await call(envM, 'POST', '/v1/admin/moderate', { admin: ADMIN, body: { target_type: 'master', target_id: id, action: 'restore' } });
  check((await call(envM, 'GET', '/v1/library/master/search')).items.some((x) => x.master_lesson_id === id), 'quản trị khôi phục bài');
  const locOnly = await call(envM, 'POST', '/v1/admin/moderate', { admin: ADMIN, body: { target_type: 'localization', target_id: l.localization.localization_id, action: 'remove' } });
  check(locOnly.ok && (await call(envM, 'GET', `/v1/library/vi/lessons/${id}`)).ok && (await call(envM, 'GET', `/v1/library/ja/lessons/${id}/audio`)).error === 'missing_audio', 'gỡ bản dịch lỗi của một locale không xóa master; audio ja đi theo bản dịch bị gỡ');
  const rm = await call(envM, 'POST', '/v1/admin/moderate', { admin: ADMIN, body: { target_type: 'master', target_id: id, action: 'remove', note: 'test' } });
  check(rm.ok && rm.bytes_freed > 0 && envM.BUCKET._store.size === 0, 'gỡ master → xóa master, ảnh, bản dịch, audio trên R2 (không để orphan)', { rm, left: [...envM.BUCKET._store.keys()] });
  const t = await quota(envM, 'total');
  check(t.used_bytes === 0 && (await quota(envM, 'count:lesson:A1')).used_count === 0, 'quota cập nhật đúng dung lượng thực tế sau khi gỡ', t);
  const u = await call(envM, 'GET', '/v1/admin/usage', { admin: ADMIN });
  check(u.ok && u.free_plan.d1_rows_written_day === 100000 && Array.isArray(u.warnings) && u.stats, 'công cụ theo dõi: R2/D1/Workers, storage theo nhóm, cảnh báo');
}
section('Hàm dùng chung');
check(util.slug('Nhà hàng Đà Nẵng') === 'nha_hang_da_nang', 'slug bỏ dấu tiếng Việt');
check(util.privateHits('call me at sk-abcdefghijklmnopqrstuvwxyz123').includes('api_key') && !util.privateHits('The menu costs 12 dollars.').length, 'quét dữ liệu bí mật');
const sa = util.simhash('I would like to order the soup and the salad please waiter');
check(util.hamming(sa, util.simhash('I would like to order the soup and the salad please, waiter!')) <= 3 && util.hamming(sa, util.simhash('Where is the boarding gate for my flight to Tokyo today')) > 10, 'simhash: câu gần giống → gần nhau; khác nội dung → xa');
check(Object.keys(util.localizablePaths(lesson(1))).every((k) => /_vi(\.|$)/.test(k)), 'chỉ các trường *_vi (ngôn ngữ giải thích) là phần dịch được');

console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
