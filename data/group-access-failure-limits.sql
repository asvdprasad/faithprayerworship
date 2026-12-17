CREATE TABLE IF NOT EXISTS group_access_failure_limits (
  bucket TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  lockout_level INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_until TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS group_access_failure_limits_updated_idx
  ON group_access_failure_limits (updated_at);
