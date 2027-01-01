import { json, fail, sha256Hex } from './util.js';
import { dailyStmt, dailyOk, rateOk } from './db.js';

const DAY = 86400000;
export const REWARD_DAYS = 7;
export const MAX_REWARDS = 4;
export const WINDOW_DAYS = 30;
const NEW_DEVICE_MS = DAY;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE = /^[A-HJKMNP-Z2-9]{8}$/;

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

const userOf = (env, device) => env.DB.prepare('SELECT * FROM referral_users WHERE device = ?').bind(device).first();

async function ensureUser(env, device, now) {
  for (let i = 0; i < 4; i++) {
    const row = await userOf(env, device);
    if (row) return row;
    await env.DB.prepare('INSERT OR IGNORE INTO referral_users (device, code, pro_until, created_at) VALUES (?, ?, 0, ?)').bind(device, newCode(), now).run();
  }
  return userOf(env, device);
}

async function view(env, user, now) {
  const r = await env.DB.prepare("SELECT SUM(state = 'pending') AS waiting, SUM(state <> 'pending') AS joined FROM referral_claims WHERE code = ?").bind(user.code).first();
  return json({ ok: true, code: user.code, until: user.pro_until, now, waiting: Number(r && r.waiting) || 0, joined: Number(r && r.joined) || 0, reward_days: REWARD_DAYS });
}

async function claim(env, device, code, now) {
  if (!CODE.test(code)) return fail('invalid_request', { reason: 'code' });
  const old = await env.DB.prepare('SELECT code FROM referral_claims WHERE device = ?').bind(device).first();
  if (old) return old.code === code ? json({ ok: true, state: 'pending' }) : fail('duplicate');
  const inviter = await env.DB.prepare('SELECT device FROM referral_users WHERE code = ?').bind(code).first();
  if (!inviter) return fail('not_found');
  if (inviter.device === device) return fail('forbidden', { reason: 'self' });
  const mine = await userOf(env, device);
  if (mine && now - mine.created_at > NEW_DEVICE_MS) return fail('forbidden', { reason: 'not_new' });
  await env.DB.prepare('INSERT OR IGNORE INTO referral_claims (device, code, created_at) VALUES (?, ?, ?)').bind(device, code, now).run();
  return json({ ok: true, state: 'pending' });
}

async function learned(env, device, now) {
  const c = await env.DB.prepare("UPDATE referral_claims SET state = 'done', done_at = ? WHERE device = ? AND state = 'pending' RETURNING code").bind(now, device).first();
  if (!c) return json({ ok: true, rewarded: false });
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM referral_claims WHERE code = ? AND state = 'done' AND done_at > ?").bind(c.code, now - WINDOW_DAYS * DAY).first();
  if (Number(n.n) > MAX_REWARDS) {
    await env.DB.prepare("UPDATE referral_claims SET state = 'capped' WHERE device = ?").bind(device).run();
    return json({ ok: true, rewarded: false });
  }
  await env.DB.prepare('UPDATE referral_users SET pro_until = MAX(pro_until, ?) + ? WHERE code = ?').bind(now, REWARD_DAYS * DAY, c.code).run();
  return json({ ok: true, rewarded: true });
}

export async function referral(env, cfg, who, now, body) {
  if (cfg.PAUSED) return fail('paused');
  if (!who.install) return fail('forbidden', { reason: 'install_id' });
  if (!/^[0-9a-f]{64}$/.test(String(body.device || ''))) return fail('invalid_request', { reason: 'device' });
  const device = (await sha256Hex(String(env.INSTALL_SALT || 'eat-community-v1') + ':ref:' + body.device)).slice(0, 40);
  if (body.action === 'status') {
    const user = await userOf(env, device);
    if (user) return view(env, user, now);
  }
  if (!['status', 'claim', 'learned'].includes(body.action)) return fail('invalid_request', { reason: 'action' });
  if (!(await dailyOk(env, cfg, now, 'referral'))) return fail('daily_limit');
  if (!(await rateOk(env, cfg, who, now))) return fail('rate_limited');
  await dailyStmt(env.DB, now, 'referral').run();
  if (body.action === 'claim') return claim(env, device, String(body.code || ''), now);
  if (body.action === 'learned') return learned(env, device, now);
  return view(env, await ensureUser(env, device, now), now);
}
