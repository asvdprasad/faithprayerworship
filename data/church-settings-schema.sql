CREATE TABLE IF NOT EXISTS church_settings (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  url TEXT NOT NULL
);
