This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Authentication session

Set `AUTH_SECRET` to a random value of at least 32 bytes in `.env.local` for local
development and in your hosting provider's environment settings for deployment.
For example, generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Do not commit the secret. Successful sign-in uses an HttpOnly session cookie,
and protected server actions verify the current user's role on the server.

## PostgreSQL user storage

Authentication, user accounts, and Owner Groups use PostgreSQL. Local
development requires `LOCAL_DATABASE_URL`; production requires `DATABASE_URL`.
This keeps local development from accidentally connecting to the production
Neon database while using the same `pg` client for both environments.

For a Vercel Preview that must use the existing pre-production database instead
of an automatically provisioned Neon preview branch, configure both variables
for **Preview** and restrict them to the intended Git branch:

- `PREVIEW_DATABASE_TARGET=preprod`
- `PREPROD_DATABASE_URL`: the pooled URL for the pre-production Neon branch
  and database; store it as a Secret.

Redeploy that branch after setting the variables. If the target is enabled but
the URL is missing, the app fails rather than connecting to another database.
Enable access to Vercel system environment variables so the app can verify
that it is running in Preview.
Other previews continue using `DATABASE_URL`; Production always uses its
Production-scoped `DATABASE_URL`. Preview changes affect the shared
pre-production database, so use test data and never put production credentials
in the pre-production variable.

To use the local PostgreSQL 17 service on port 5432, create the application
database from PowerShell:

```powershell
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -h 127.0.0.1 -p 5432 -U postgres -d postgres -c "CREATE DATABASE faithprayerworship;"
```

Set the connection string in `.env.local` (use your local PostgreSQL password;
URL-encode any reserved characters in it):

```dotenv
LOCAL_DATABASE_URL=postgresql://postgres:YOUR_LOCAL_PASSWORD@127.0.0.1:5432/faithprayerworship
```

Import the legacy users and Owner Groups into the local database:

```powershell
npm run db:migrate:users -- --target=local
```

The importer applies `data/TableScripts.txt`, preserves password hashes, and
leaves existing database records unchanged. Keep `.env.local` private and
restart the development server after changing it. The ignored
`data/users.json` file must be present when running the importer.

If you’re locked out of the local admin account, reset it from an interactive
terminal with:

```powershell
npm run db:reset-local-password -- YOUR_USERNAME
```

The command prompts for the new password without echoing it and only accepts a
local database URL.

For production, create a Neon PostgreSQL database and set its pooled connection
string as `DATABASE_URL` in the hosting provider's environment settings. Do
not set `LOCAL_DATABASE_URL` in production. Run the importer from the checkout
that contains the legacy user file, targeting the Neon URL:

```powershell
$env:DATABASE_URL = "postgresql://USER:PASSWORD@YOUR-NEON-POOLER-HOST/DBNAME?sslmode=require"
npm run db:migrate:users -- --target=production
```

Never commit or share the connection string. Users, Owner Groups, songs, and
worship plans are database-backed after their respective migrations. Other
JSON-backed features still need migration for durable production storage.

## Access and worship plans

Visitors can browse the shared song catalog but cannot view Owner Group plans.
Each Owner Group has one Owner and may have multiple Viewers. Owners can add
songs to the global catalog, manage their own current and future plans, and
manage Viewer accounts in their group. Viewers can read only their assigned
group's plans. Administrators can manage every group and its users and plans,
and can delete songs from the main Songs list.

Dated worship plans are shown newest first. Plans dated 15 or more days ago
(using UTC dates) are permanently deleted when someone opens the group's future
plans or management page; cleanup requires JavaScript and no scheduler is used.
Current-week plans and songs are not deleted.

Admins can delete Viewer and Owner accounts from Manage Users; Owners can
delete Viewers in their own group. Administrator accounts cannot be deleted.
Admins can also reset Owner and Viewer passwords, while Owners can reset only
their group's Viewers. In the Admin account list, open an Owner's Manage section
to see and manage that group's Viewers. Viewers in groups without an Owner are
listed separately so they remain accessible.
An Owner cannot be deleted, demoted, or reassigned while Viewers remain in that
group. Deleting an Owner leaves the Owner Group and its worship plans intact.
Deleted accounts lose access immediately, and old sessions remain invalid if
the username is recreated. Password changes invalidate other sessions. Existing
users must sign in again once when this session safeguard is first deployed.

Admins can rename Owner Groups under Manage Owner Groups without changing their
users or plans. A group can be deleted only after all users have been deleted or
reassigned and all current and dated plans have been removed. Deleting a group
also permanently deletes its announcements and their read history.

## Group announcements

Owners can post group messages from their dashboard; only their group's Owner
and Viewers can read them. Viewers see a new-message notice on their dashboard;
opening the message window marks the displayed messages read for that Viewer.
Messages appear newest first with local date and time. The Admin Dashboard sets
the word limit (default 1,000, maximum 10,000) and retention (default 90 days,
maximum 3,650). Each message is also limited to 256 KiB. Words are separated by
whitespace. Retention changes apply to existing messages: expired messages are
hidden, but remain in PostgreSQL until an Admin confirms **Delete expired
messages** on the Admin Dashboard. No scheduled deletion is configured.

Apply the message schema before enabling this feature:

```powershell
npm run db:migrate:messages -- --target=local
```

For Neon, configure `DATABASE_URL` and use `--target=production`. The migration
is idempotent and preserves existing messages and settings. Apply it separately
to each database; local and production data do not synchronize.

## Read-only group access

Visitors may use **Group access** in the main menu to enter the Owner's
16-digit code, or scan the Owner's QR code to open the group directly. Owners
can also download the QR code or copy its access link. The code and QR link
grant read-only access to that group's current and future plans, retained
messages, and the Owner's YouTube channel link, if configured.
Messages viewed this way do not have individual read tracking. Existing Viewer
accounts continue to work, and the song catalog remains public.

The Owner dashboard shows the QR code, the 16-digit code, its expiry date, and
a reminder during its last seven days. Owners can reset them; Admins can reset
them under Manage Owner Groups. Codes expire after 90 days and are regenerated
when the Owner opens the dashboard, someone enters the expired code, or an
active code session is checked; there is no scheduler. The Owner sees the new
QR code and code on the dashboard. Reset or expiry invalidates existing code
sessions. The QR upgrade migration retires existing six-digit codes and their
sessions; Owners must share their new QR code or 16-digit code.
Read-only sessions otherwise last 60 days. Signing in to an account or signing
out clears the current browser's code session. While code access is active,
plan links display the code's group, including for signed-in users; leave group
access to return to the account's normal plan view.

Codes are encrypted and keyed using `AUTH_SECRET`; changing that secret requires
Owners or Admins to reset their group codes. The QR code and copied link contain
the code: anyone who receives either can forward it and view the group. The
link keeps the code in its URL fragment rather than sending it in the initial
page request; it must still be treated as a credential. Database-backed limits
count failed attempts only. On Vercel, when the client IP header is available,
three failures from a network address lock it out for 2 minutes, then 5 minutes,
15 minutes, and 1 hour for each successive set of three failures. A successful
entry resets that address's escalation. Inactive records are removed after
three days on a subsequent access attempt. A separate global limit blocks all
entries after 20 failures within 15 minutes. These limits can temporarily block
legitimate readers, including people sharing a network; use caution with
sensitive messages.

Apply the schemas separately to each database before deploying this feature:

```powershell
npm run db:migrate:group-access -- --target=local
npm run db:migrate:group-access-qr -- --target=local
npm run db:migrate:group-access-failure-limits -- --target=local
```

For pre-production or production, set `DATABASE_URL` to the intended database
in the migration environment and use `--target=production`. Confirm the target
before running it. The QR upgrade invalidates old six-digit codes and their
sessions and blocks old deployments from issuing six-digit codes. Until the
new version is deployed, old deployments may be unable to create or use group
access codes. Existing accounts, plans, and messages are preserved.

Owners can add, change, or remove their own YouTube channel under Manage →
YouTube channel settings. Their channel link appears in their own menu and to
readers using their group's QR code or access code.
To copy local Owner links into matching pre-production accounts, set
`PREPROD_DATABASE_URL` privately in PowerShell and preview the copy:

```powershell
npm run db:migrate:youtube:preprod
```

Confirm the connection string points to pre-production and inspect the counts.
Then run `npm run db:migrate:youtube:preprod -- --apply`. The script reads
`LOCAL_DATABASE_URL`, matches Owners by username, fills only empty links, and
leaves existing pre-production links and all other account data unchanged.
Both databases must already have the `app_users.youtube_channel_url` column.

Administrators can change the home page My Church link under Manage → My
Church settings. The URL is stored in PostgreSQL.

Before starting the updated app, migrate My Church settings in **each**
database it will use:

```powershell
npm run db:migrate:church -- --target=local
```

For Neon, set `DATABASE_URL` for the intended database and use
`--target=production`. Run this from a checkout containing
`data/churchSettings.json`; its URL initializes an empty setting. Re-running
the migration preserves an existing database URL. Check the source file has the
intended URL for that environment before the first migration. The separate
local, pre-production, and production databases do not synchronize.

The initial `Main Worship Team` group contains the migrated shared plans and
the former Write Access account. User accounts, Owner Groups, and their current
and future worship plans are stored in PostgreSQL.

Before deploying the PostgreSQL-backed plans, stop plan edits and back up the
database and `data/sharedWorshipPlans.json`. Import users and Owner Groups first,
then run from the checkout containing that plan file:

```powershell
npm run db:migrate:plans -- --target=local
```

For Neon, configure `DATABASE_URL` and use `--target=production` instead. Check
that the intended groups and plans are present before allowing edits again.
The import is transactional and runs once per database; it refuses a nonempty
plans table and does not overwrite or resurrect plans on reruns. The original
JSON file remains a backup and is not updated by later plan edits. Back up
PostgreSQL regularly to preserve subsequent changes.

## Worship song data

Songs in every language are stored in one PostgreSQL `songs` table; available
languages are stored in `song_languages`. Import the existing JSON catalog and
eligible legacy non-English text songs before starting the updated application:

```powershell
npm run db:migrate:songs -- --target=local
```

For Neon, configure `DATABASE_URL` and run the same command with
`--target=production`. Run it from a checkout containing the legacy song files.
The import is transactional and runs once per database; it refuses to import
into a nonempty song table and does not overwrite or restore songs on reruns.
Keep the original files as a backup; later edits are stored in PostgreSQL, not
written back to those files.

Administrators can add languages under Manage Song Library → Manage song
languages. Owners and administrators can edit song details from the song page.
An Owner can also grant an individual Viewer in their group "Add and edit
songs" access; all other Viewers remain view-only. This permission covers the
single-song form and song editor, while bulk upload and song restoration remain
Owner/Administrator-only and deletion remains Administrator-only. The public
group access link is always read-only. Editing a title retains its existing URL
so saved worship plans continue to work. Lyrics can include bracketed chords
such as `[C]` and `[F#m7]`; viewers can show or hide them. Optional separate
chord notes appear when chords are shown. Bulk upload accepts JSON arrays,
preserving provided song IDs and metadata, including optional `chordNotes`.

Owners and administrators can also upload or paste a UTF-8 `.txt` chord sheet
containing both lyrics and chords in the song editor (maximum 256 KB). Edit the
sheet before saving; the revert button restores the last saved sheet while
editing. The original lyrics and chord notes remain separate. Viewers can choose
lyrics only or the chord sheet. Spacing is preserved; alignment is not automatic.
If there is no separate sheet, the chord view shows any existing embedded
chords and chord notes. Lyrics-only view hides bracketed chords and lines made
entirely of multiple chord symbols; unmarked chords mixed into lyric lines
remain visible.

On an existing database, run `npm run db:migrate:songs -- --target=local` to add
the chord-sheet and song-history schema, or use `--target=production` for Neon. The migration
applies the schema update without reimporting or overwriting existing songs.

The song editor retains one previous version of the lyrics, section order,
chord sheet and chord notes when those fields change. Owners and administrators
can preview and restore it; restoration swaps the current and previous versions.
Other song details are not restored, and metadata-only edits do not replace the
previous version. History begins with edits made after this feature is enabled.
Deleting a song also deletes its previous version, so keep database backups.

Before deploying the delegated song-access and concurrent-edit features, run:

```powershell
npm run db:migrate:phase-1 -- --target=local
```

Use `--target=production` with `DATABASE_URL` for Neon. The migration adds the
per-Viewer `can_edit_songs` flag and a song revision while preserving existing
data. Editors receive a conflict message instead of overwriting a newer save if
another user changes the song first.

Searching song titles in the worship song list starts across all languages and
clears the alphabetical filter. You can then narrow the results by language or
letter. The main search shows matching local songs and offers a Google search
link that sends the entered query to Google when selected.

## Daily Bible reading

The home page displays a daily verse, a rotating prayer, and one chapter per
UTC day, starting with Genesis 1 and cycling back to Genesis after Revelation.
Chapter text is bundled locally in `data/bible/web.json`, converted from
eBible.org's World English Bible Protestant Edition plain-text chapter files,
which do not include verse numbers. The WEB text is public domain; "World
English Bible" is a trademark, and altered text must not be labeled with that
name. See the [source and terms](https://ebible.org/engwebp/).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
