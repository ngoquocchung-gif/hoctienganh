import { json, fail, sha256Hex } from './util.js';
import { dailyStmt, dailyOk, rateOk } from './db.js';

const DAY = 86400000;
export const REWARD_DAYS = 7;
export const MAX_REWARDS = 4;
export const WINDOW_DAYS = 30;
export const BUY_DAYS = { quarter: 30, year: 120 };
export const HOLD_DAYS = 7;
export const RECHECK_DAYS = 35;
export const BANK_MAX_DAYS = 365;
const SETTLE_LIMIT = 10;
const RC_USER = /^[A-Za-z0-9$:._@-]{8,100}$/;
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

async function useBank(env, user, paid, now) {
  const row = paid
    ? await env.DB.prepare('UPDATE referral_users SET bank = bank + pro_until - ?1, pro_until = 0 WHERE device = ?2 AND pro_until > ?1 RETURNING *').bind(now, user.device).first()
    : user.bank > 0 && await env.DB.prepare('UPDATE referral_users SET pro_until = MAX(pro_until, ?1) + bank, bank = 0 WHERE device = ?2 AND bank > 0 RETURNING *').bind(now, user.device).first();
  return row || user;
}

const addBank = (env, where, id, ms, now) => env.DB.prepare(`UPDATE referral_users SET bank = MAX(bank, MIN(bank + ?1, ?2 - MAX(pro_until - ?3, 0))) WHERE ${where} = ?4`).bind(ms, BANK_MAX_DAYS * DAY, now, id);

async function view(env, user, paid, now) {
  user = await useBank(env, user, paid, now);
  const r = await env.DB.prepare("SELECT SUM(state = 'pending') AS waiting, SUM(state <> 'pending') AS joined FROM referral_claims WHERE code = ?").bind(user.code).first();
  const b = await env.DB.prepare("SELECT COUNT(*) AS n FROM referral_buys WHERE code = ? AND state IN ('paid', 'final')").bind(user.code).first();
  return json({ ok: true, code: user.code, until: user.pro_until, bank: user.bank, bought: Number(b.n), now, waiting: Number(r && r.waiting) || 0, joined: Number(r && r.joined) || 0, reward_days: REWARD_DAYS });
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
  await ensureUser(env, device, now);
  await addBank(env, 'device', device, REWARD_DAYS * DAY, now).run();
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM referral_claims WHERE code = ? AND state = 'done' AND done_at > ?").bind(c.code, now - WINDOW_DAYS * DAY).first();
  if (Number(n.n) > MAX_REWARDS) {
    await env.DB.prepare("UPDATE referral_claims SET state = 'capped' WHERE device = ?").bind(device).run();
    return json({ ok: true, rewarded: false });
  }
  await addBank(env, 'code', c.code, REWARD_DAYS * DAY, now).run();
  return json({ ok: true, rewarded: true });
}

async function purchases(env, rcUser) {
  const r = await fetch('https://api.revenuecat.com/v1/subscribers/' + encodeURIComponent(rcUser), { headers: { authorization: 'Bearer ' + env.REVENUECAT_KEY } });
  if (!r.ok) throw new Error('revenuecat ' + r.status);
  const d = await r.json();
  return Object.values((d.subscriber && d.subscriber.subscriptions) || {});
}

const isReal = (s) => s.store === 'play_store' && !s.is_sandbox && !s.refunded_at && s.ownership_type !== 'FAMILY_SHARED' && !!s.store_transaction_id;
const txOf = (s) => String(s.store_transaction_id).split('..')[0];

function firstPurchase(list, since) {
  if (list.some((s) => Date.parse(s.original_purchase_date) < since)) return null;
  const s = list.find((x) => isReal(x) && x.period_type === 'normal');
  if (!s) return null;
  const at = Date.parse(s.purchase_date), length = (Date.parse(s.expires_date) - at) / DAY;
  const days = length >= 300 ? BUY_DAYS.year : length >= 80 ? BUY_DAYS.quarter : 0;
  return days ? { at, days, tx: txOf(s) } : null;
}

async function bought(env, device, rcUser, now) {
  if (!RC_USER.test(rcUser)) return fail('invalid_request', { reason: 'customer' });
  const c = await env.DB.prepare('SELECT code, created_at FROM referral_claims WHERE device = ?').bind(device).first();
  if (!c) return fail('not_found');
  const old = await env.DB.prepare('SELECT state FROM referral_buys WHERE device = ?').bind(device).first();
  if (old) return json({ ok: true, state: old.state });
  if (!env.REVENUECAT_KEY) return fail('paused');
  const p = firstPurchase(await purchases(env, rcUser), c.created_at - DAY);
  if (!p) return json({ ok: true, state: 'none' });
  const row = await env.DB.prepare('INSERT OR IGNORE INTO referral_buys (device, code, rc_user, tx, days, bought_at, check_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING state')
    .bind(device, c.code, rcUser, (await sha256Hex('rc:' + p.tx)).slice(0, 40), p.days, p.at, p.at + HOLD_DAYS * DAY).first();
  return row ? json({ ok: true, state: 'hold' }) : fail('duplicate');
}

function credit(env, b, now) {
  const one = (q, ...a) => env.DB.prepare(q).bind(...a);
  return env.DB.batch([
    one("UPDATE referral_buys SET state = 'crediting', check_at = ?1, granted = MAX(0, MIN(days * ?2, ?3 - (SELECT bank + MAX(pro_until - ?4, 0) FROM referral_users u WHERE u.code = referral_buys.code))) WHERE device = ?5 AND state = 'hold'", b.bought_at + RECHECK_DAYS * DAY, DAY, BANK_MAX_DAYS * DAY, now, b.device),
    one("UPDATE referral_users SET bank = bank + COALESCE((SELECT granted FROM referral_buys WHERE device = ?1 AND state = 'crediting'), 0) WHERE code = ?2", b.device, b.code),
    one("UPDATE referral_buys SET state = 'paid' WHERE device = ? AND state = 'crediting'", b.device),
  ]);
}

function takeBack(env, b) {
  const one = (q, ...a) => env.DB.prepare(q).bind(...a);
  return env.DB.batch([
    one('UPDATE referral_users SET bank = MAX(0, bank - g.granted), pro_until = pro_until - MAX(0, g.granted - bank) FROM (SELECT code AS c, granted FROM referral_buys WHERE device = ? AND granted > 0) AS g WHERE code = g.c', b.device),
    one("UPDATE referral_buys SET state = 'refunded', granted = 0, rc_user = '' WHERE device = ?", b.device),
  ]);
}

export async function settlePurchases(env, now) {
  const due = await env.DB.prepare("SELECT * FROM referral_buys WHERE state IN ('hold', 'paid') AND check_at <= ? ORDER BY check_at LIMIT ?").bind(now, SETTLE_LIMIT).all();
  for (const b of due.results || []) {
    let kept;
    try {
      const list = await purchases(env, b.rc_user);
      const real = list.filter(isReal);
      const tx = await Promise.all(real.map(async (s) => (await sha256Hex('rc:' + txOf(s))).slice(0, 40)));
      kept = tx.includes(b.tx) || real.some((s) => Date.parse(s.expires_date) > now);
    } catch (_) {
      await env.DB.prepare('UPDATE referral_buys SET check_at = ? WHERE device = ?').bind(now + DAY / 4, b.device).run();
      continue;
    }
    if (!kept) await takeBack(env, b);
    else if (b.state === 'hold') await credit(env, b, now);
    else await env.DB.prepare("UPDATE referral_buys SET state = 'final', rc_user = '' WHERE device = ?").bind(b.device).run();
  }
}

export async function referral(env, cfg, who, now, body) {
  if (cfg.PAUSED) return fail('paused');
  if (!who.install) return fail('forbidden', { reason: 'install_id' });
  if (!/^[0-9a-f]{64}$/.test(String(body.device || ''))) return fail('invalid_request', { reason: 'device' });
  const device = (await sha256Hex(String(env.INSTALL_SALT || 'eat-community-v1') + ':ref:' + body.device)).slice(0, 40);
  if (body.action === 'status') {
    const user = await userOf(env, device);
    if (user) return view(env, user, body.paid === true, now);
  }
  if (!['status', 'claim', 'learned', 'bought'].includes(body.action)) return fail('invalid_request', { reason: 'action' });
  if (!(await dailyOk(env, cfg, now, 'referral'))) return fail('daily_limit');
  if (!(await rateOk(env, cfg, who, now))) return fail('rate_limited');
  await dailyStmt(env.DB, now, 'referral').run();
  if (body.action === 'claim') return claim(env, device, String(body.code || ''), now);
  if (body.action === 'learned') return learned(env, device, now);
  if (body.action === 'bought') return bought(env, device, String(body.customer || ''), now);
  return view(env, await ensureUser(env, device, now), body.paid === true, now);
}
