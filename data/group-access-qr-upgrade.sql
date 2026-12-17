BEGIN;

SELECT pg_advisory_xact_lock(706240318);

DELETE FROM group_access_sessions
WHERE group_id IN (
  SELECT group_id FROM group_access_codes WHERE code_digest NOT LIKE 'v2:%'
);

DELETE FROM group_access_codes WHERE code_digest NOT LIKE 'v2:%';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'group_access_codes'::regclass
      AND conname = 'group_access_codes_strong_digest_check'
  ) THEN
    ALTER TABLE group_access_codes
      ADD CONSTRAINT group_access_codes_strong_digest_check
      CHECK (code_digest ~ '^v2:[0-9a-f]{64}$');
  END IF;
END
$$;

COMMIT;
