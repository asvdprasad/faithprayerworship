CREATE TABLE IF NOT EXISTS group_access_code_history (
  code_digest TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS group_access_codes (
  group_id TEXT PRIMARY KEY REFERENCES owner_groups(id) ON DELETE CASCADE,
  owner_username TEXT NOT NULL REFERENCES app_users(username) ON DELETE CASCADE,
  code_digest TEXT NOT NULL UNIQUE REFERENCES group_access_code_history(code_digest),
  encrypted_code TEXT NOT NULL,
  version UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rotated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS group_access_sessions (
  token_digest TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES owner_groups(id) ON DELETE CASCADE,
  code_version UUID NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS group_access_sessions_expiry_idx
  ON group_access_sessions (expires_at);

CREATE TABLE IF NOT EXISTS group_access_attempts (
  bucket TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  window_started_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS group_access_attempts_window_idx
  ON group_access_attempts (window_started_at);
