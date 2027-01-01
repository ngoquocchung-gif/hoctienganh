CREATE TABLE IF NOT EXISTS referral_users (
  device TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  pro_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS referral_claims (
  device TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  done_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS referral_claims_code ON referral_claims(code, state, done_at);
