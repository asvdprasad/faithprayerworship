-- Production delta generated 2026-12-30.
-- Apply manually to pre-production and production with a PostgreSQL backup available.
-- This script is idempotent and contains only the schema required by the pending
-- Viewer song access and concurrent song-edit features.

BEGIN;

SELECT pg_advisory_xact_lock(20261230);

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS can_edit_songs BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE songs
  ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1;

UPDATE app_users
SET can_edit_songs = FALSE
WHERE role <> 'viewer'
  AND can_edit_songs = TRUE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'app_users_song_edit_permission_check'
      AND conrelid = 'app_users'::regclass
  ) THEN
    ALTER TABLE app_users
      ADD CONSTRAINT app_users_song_edit_permission_check
      CHECK (can_edit_songs = FALSE OR role = 'viewer');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'songs_revision_positive_check'
      AND conrelid = 'songs'::regclass
  ) THEN
    ALTER TABLE songs
      ADD CONSTRAINT songs_revision_positive_check
      CHECK (revision >= 1);
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'app_users'
      AND column_name = 'can_edit_songs'
      AND data_type = 'boolean'
      AND is_nullable = 'NO'
  ) THEN
    RAISE EXCEPTION 'Delta validation failed: app_users.can_edit_songs is not ready.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'songs'
      AND column_name = 'revision'
      AND data_type = 'integer'
      AND is_nullable = 'NO'
  ) THEN
    RAISE EXCEPTION 'Delta validation failed: songs.revision is not ready.';
  END IF;
END
$$;

COMMIT;
