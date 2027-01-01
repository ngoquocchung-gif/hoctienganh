ALTER TABLE referral_users ADD COLUMN bank INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS referral_buys (
  device TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  rc_user TEXT NOT NULL,
  tx TEXT NOT NULL UNIQUE,
  days INTEGER NOT NULL,
  granted INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'hold',
  bought_at INTEGER NOT NULL,
  check_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS referral_buys_check ON referral_buys(state, check_at);
CREATE INDEX IF NOT EXISTS referral_buys_code ON referral_buys(code, state);
