-- English AI Tutor – bảng đếm lượt miễn phí gói PRO (Cloudflare D1).
-- Tạo: npx wrangler d1 execute eat-pro-quota --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS pro_quota (
  device       TEXT PRIMARY KEY,          -- SHA-256(ANDROID_ID + muối của app), không lưu ANDROID_ID gốc
  cycle_start  INTEGER NOT NULL,          -- ms, giờ máy chủ, bắt đầu từ lượt đầu tiên của chu kỳ
  teacher      INTEGER NOT NULL DEFAULT 0,
  voice        INTEGER NOT NULL DEFAULT 0,
  refunds      INTEGER NOT NULL DEFAULT 0,
  updated_at   INTEGER NOT NULL,
  hits         INTEGER NOT NULL DEFAULT 0, -- giới hạn tần suất: số yêu cầu trong cửa sổ 10 phút
  hits_window  INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS pro_sessions (
  session     TEXT PRIMARY KEY,           -- session_id buổi Live (chống trừ trùng khi gửi lại)
  device      TEXT NOT NULL,
  feature     TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  refunded    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS pro_sessions_created ON pro_sessions(created_at);
