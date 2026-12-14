export const GB = 1000000000;
export const MB = 1000000;
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const CONTENT_TYPES = {
  lesson: { A1: 2000, A2: 1600, B1: 1200, B2: 800, C1: 400, C2: 200 },
  listening: { A1: 1200, A2: 1000, B1: 800, B2: 600, C1: 400, C2: 200 },
  speaking: { A1: 2000, A2: 1600, B1: 1200, B2: 800, C1: 400, C2: 200 },
  writing: { A1: 1500, A2: 1200, B1: 900, B2: 700, C1: 400, C2: 200 },
  grammar: { A1: 2000, A2: 1600, B1: 1200, B2: 800, C1: 400, C2: 200 },
  quiz: { A1: 2500, A2: 2000, B1: 1500, B2: 1000, C1: 600, C2: 300 },
  dialogue: { A1: 1500, A2: 1200, B1: 900, B2: 600, C1: 300, C2: 150 },
  exam: { A1: 0, A2: 0, B1: 300, B2: 600, C1: 800, C2: 800 },
};

export const RESOURCES = {
  lesson: ['image', 'audio'],
  listening: ['audio'],
  speaking: ['audio'],
  dialogue: ['image', 'audio'],
  writing: [],
  grammar: [],
  quiz: [],
  exam: [],
};

export const MIN_QUALITY = 50;

export const ASSET_SLOTS = /^(cover_image|main_illustration|dialogue_scene_\d{2}|vocabulary_image_\d{2}|situation_image_\d{2})$/;
export const IMAGE_MIME = ['image/webp', 'image/jpeg', 'image/png'];
export const AUDIO_MIME = ['audio/wav', 'audio/ogg', 'audio/webm', 'audio/mpeg', 'audio/mp4'];

export const DEFAULTS = {
  FREE_PLAN_R2_BYTES: 10 * GB,
  LIBRARY_BUDGET_BYTES: 8 * GB,
  OTHER_R2_USAGE_BYTES: 0,
  SAFETY_RESERVE_BYTES: 2 * GB,
  GROUP_MASTER_BYTES: 0.8 * GB,
  GROUP_IMAGE_BYTES: 1.8 * GB,
  GROUP_L10N_BYTES: 0.8 * GB,
  GROUP_AUDIO_BYTES: 4.1 * GB,
  GROUP_RESERVE_BYTES: 0.5 * GB,
  L10N_LOCALE_SOFT_CAP_BYTES: 60 * MB,
  L10N_SHARED_POOL_BYTES: 200 * MB,
  AUDIO_LOCALE_SOFT_CAP_BYTES: 400 * MB,
  AUDIO_SHARED_POOL_BYTES: 600 * MB,
  VOCAB_PER_LOCALE: 6000,
  D1_BUDGET_BYTES: 350 * MB,
  D1_DAILY_WRITE_BUDGET: 80000,
  MAX_MASTER_BYTES: 262144,
  MAX_L10N_BYTES: 196608,
  MAX_VOCAB_BYTES: 4096,
  MAX_IMAGE_BYTES: 1500000,
  MAX_AUDIO_BYTES: 15000000,
  MAX_TIMELINE_BYTES: 65536,
  RESERVATION_TTL_MS: 15 * 60000,
  INSTALL_WRITES_PER_HOUR: 40,
  IP_WRITES_PER_HOUR: 120,
  INSTALL_WRITES_PER_DAY: 200,
  REPORT_AUTOHIDE: 5,
  SIMHASH_MAX_DISTANCE: 3,
  AUDIT_PAGE: 200,
  WARN_RATIO: 0.85,
};

const num = (v, d) => {
  if (v === undefined || v === null || v === '') return d;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : d;
};

export function readConfig(env, settings = {}) {
  const c = {};
  for (const [k, d] of Object.entries(DEFAULTS)) c[k] = num(settings[k] !== undefined ? settings[k] : env[k], d);
  if (settings.LIBRARY_BUDGET_BYTES === undefined && env.R2_LIBRARY_BUDGET_BYTES !== undefined) c.LIBRARY_BUDGET_BYTES = num(env.R2_LIBRARY_BUDGET_BYTES, DEFAULTS.LIBRARY_BUDGET_BYTES);
  c.EFFECTIVE_BUDGET_BYTES = Math.max(0, Math.min(c.LIBRARY_BUDGET_BYTES, c.FREE_PLAN_R2_BYTES - c.OTHER_R2_USAGE_BYTES - c.SAFETY_RESERVE_BYTES));
  let quotas = CONTENT_TYPES;
  const raw = settings.CEFR_QUOTAS_JSON || env.CEFR_QUOTAS_JSON;
  if (raw) {
    try {
      const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
      quotas = {};
      for (const [t, lv] of Object.entries(CONTENT_TYPES)) {
        quotas[t] = {};
        for (const l of LEVELS) quotas[t][l] = num(o && o[t] && o[t][l], lv[l]);
      }
    } catch (_) {
      quotas = CONTENT_TYPES;
    }
  }
  c.QUOTAS = quotas;
  let caps = {};
  try { caps = typeof settings.LOCALE_CAPS === 'string' ? JSON.parse(settings.LOCALE_CAPS) : (settings.LOCALE_CAPS || {}); } catch (_) { caps = {}; }
  c.LOCALE_CAPS = caps && typeof caps === 'object' ? caps : {};
  c.PAUSED = String(settings.PAUSED || env.LIBRARY_PAUSED || '') === '1';
  return c;
}

export function groupLimit(c, group) {
  return {
    master_json: c.GROUP_MASTER_BYTES,
    images: c.GROUP_IMAGE_BYTES,
    l10n: c.GROUP_L10N_BYTES,
    audio: c.GROUP_AUDIO_BYTES,
    overflow: c.GROUP_RESERVE_BYTES,
  }[group] || 0;
}

export function localeCap(c, kind, locale) {
  const own = c.LOCALE_CAPS && c.LOCALE_CAPS[kind] && c.LOCALE_CAPS[kind][locale];
  if (own !== undefined && Number.isFinite(Number(own))) return Math.max(0, Number(own));
  return kind === 'audio' ? c.AUDIO_LOCALE_SOFT_CAP_BYTES : c.L10N_LOCALE_SOFT_CAP_BYTES;
}

export function theoreticalMaxItems(quotas = CONTENT_TYPES) {
  return Object.values(quotas).reduce((s, lv) => s + LEVELS.reduce((a, l) => a + (lv[l] || 0), 0), 0);
}
