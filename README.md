# SnapCircle

Private photo and video sharing for the people you share life with. The app includes Supabase email/password authentication, circle management, private invitation links, and member-only original-media uploads. Full gallery browsing remains out of scope.

## Requirements

- Node.js 20.9 or newer
- npm
- A Supabase project

## Supabase setup

1. Create a project in the Supabase dashboard.
2. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` plus either `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the project's API settings. These are public client credentials; never put a service-role key in a `NEXT_PUBLIC_` variable.
3. If Phase 1's schema is not already applied, run `supabase/migrations/202612270001_initial_schema.sql` first. Then run migrations 002 through 005 in order in the Supabase SQL Editor. Migration 003 fixes the owner-only invitation list RPC, migration 004 adds expiry to the authenticated invitation preview, and migration 005 creates the private media bucket/table/policies and quota RPCs. If migration 005 was already applied with the TUS upload-policy error, run `supabase/migrations/202612270006_fix_tus_upload_policy.sql`. Do not rerun an already-applied migration.
4. In Authentication settings, enable the Email provider and set the site URL to `http://localhost:3000`. Add `http://localhost:3000/**` to the redirect allow list for local development so confirmation emails can return to `/auth/callback`; add the equivalent callback path for your production origin.
5. Restart the Next.js dev server after changing `.env.local`.

The signup form passes the username as auth metadata. A database trigger creates the matching profile row, including when email confirmation is enabled. No service-role key is used by this app. Set `NEXT_PUBLIC_SITE_URL` to the canonical app origin in production if your reverse proxy does not send a same-origin `Origin` header; local development falls back to the request origin.

Migration 005 creates the private `circle-media` bucket. The default project-wide media limit is 1 GiB. To configure it, run this as a project administrator in the SQL Editor:

```sql
update private.media_storage_limits
set max_total_bytes = 5368709120
where singleton = true;
```

That example sets a 5 GiB application limit. Keep it at or below the actual quota for your Supabase plan. No service-role key or additional environment variable is required by the upload client.

## Install and run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Useful checks:

```bash
npm run lint
npm run typecheck
npm run format:check
npm run build
```

## Authentication smoke test

1. Visit `/signup`, create an account, and confirm the email if the project requires confirmation.
2. Sign in at `/login`; a valid session opens `/dashboard` and persists in Supabase-managed cookies.
3. Open `/dashboard` in a private/incognito window; it should redirect to `/login`.
4. Use the profile menu to log out; visiting `/dashboard` again should redirect to `/login`.
5. While signed in, `/login` and `/signup` should redirect to `/dashboard`.
6. In the SQL Editor, confirm a `profiles` row was created for the new auth user.

## Phase 2 manual verification

Apply migration `202612270002_circle_management.sql` before testing these flows. Use two distinct confirmed Supabase accounts in separate browser profiles:

1. Sign in as account A and create a circle. Confirm it appears on the dashboard with one owner member and an exact member count.
2. Open the circle detail page as account A. Generate a 24-hour invitation and copy the link.
3. Open the link in account B's browser profile, sign in if prompted, accept it, and confirm the circle opens with account B listed as a member.
4. As account B, verify the member list is visible but invite, edit, delete, and remove controls are absent. Try opening a different circle's URL directly; it should return not found.
5. As account A, create and revoke another invitation. Open the revoked link in account B; it should be rejected. To test expiry, generate a one-hour link and set its `expires_at` to a past time in a controlled development database before accepting it.
6. As account A, remove account B and verify account B can no longer open the circle. Attempting to remove the owner should be rejected by the database RPC.

## Phase 3 media upload verification

Apply migration `202612270005_media_uploads.sql` after migrations 001–004. Use separate browser profiles for a circle member and a non-member:

1. As a member, open a circle and expand **Upload Photos & Videos**. Add a valid JPEG, PNG, WebP/HEIC, MP4, MOV, or WebM, confirm its preview/name/size, then upload and observe per-file and overall progress.
2. Try a renamed text file, a file over the image/video limit, and 21 files in one batch. They should be rejected before upload. HEIC previews depend on browser decoding support; both the browser and completion action inspect file signatures, and the server reads only a bounded prefix.
3. Upload a video larger than 6 MiB, interrupt the network, restore it, and retry. TUS should resume when the browser retains the upload fingerprint. Cancel another upload and verify it is marked failed and can be retried.
4. As a non-member, try uploading through the app and directly to Storage with a forged circle path. Reservation authorization and the Storage RLS policy should reject it. Try a forged size/MIME against an existing reservation; the Storage object insert must not match the reserved metadata.
5. In a development project only, set `max_total_bytes` to a small value below remaining project usage and confirm the next reservation is rejected. Restore the intended quota afterward.
6. Confirm a successful file has a `media` row with the authenticated uploader, exact size, generated path, and `completed` status. Confirm a second user who is not a circle member cannot read the object or media metadata.

The initial UI reports uploads and counts but does not browse/download completed media. Full gallery browsing, playback, comments, reactions, and server-side malware scanning are not implemented.
