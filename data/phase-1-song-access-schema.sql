BEGIN;

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS can_edit_songs BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE songs
  ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1;

UPDATE app_users
SET can_edit_songs = FALSE
WHERE role <> 'viewer' AND can_edit_songs = TRUE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'app_users_song_edit_permission_check'
  ) THEN
    ALTER TABLE app_users
      ADD CONSTRAINT app_users_song_edit_permission_check
      CHECK (can_edit_songs = FALSE OR role = 'viewer');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'songs_revision_positive_check'
  ) THEN
    ALTER TABLE songs
      ADD CONSTRAINT songs_revision_positive_check
      CHECK (revision >= 1);
  END IF;
END $$;

COMMIT;
