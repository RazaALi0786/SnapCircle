# SnapCircle — Project Context

> **Last updated:** December 28, 2026
> **Source of truth:** Verified against the repository at `D:\SnapCircle`. Anything that depends on the live hosted Supabase project or manual testing is explicitly marked **unverified / unknown**.

---

## 1. Project Vision

SnapCircle is a private photo and video sharing platform designed around trips, events, friend groups, and shared memories.

The goal is one private space per group where everyone can upload original-quality photos and videos and access memories shared by other members—without feeling like a generic cloud drive, messaging app, or public social feed.

Core product qualities:
- Private by default.
- Simple and intuitive.
- Mobile-friendly.
- Visually polished, with a photography-oriented editorial aesthetic.
- Focused on preserving and sharing original-quality memories.

---

## 2. Technology Architecture

No separate backend (e.g., FastAPI) is used. **Next.js App Router + Supabase** is the complete architecture.

**Frontend & runtime**
- **Next.js** `16.5.3` (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`)
- **React** `19.3.1`
- **TypeScript** `^5` (`strict: true`, path alias `@/*` → `./src/*`)
- **Tailwind CSS** `4.3.3` with `@tailwindcss/turbopack`
- **shadcn/ui** (`base-nova` style, backed by `@base-ui/react`, `class-variance-authority`, `cn`, `tw-animate-css`)
- **Lucide icons** (`lucide-react`)
- **Fonts** (`next/font/google` in `src/app/layout.tsx`): `Geist`, `Geist_Mono`, `Instrument_Serif`

**Backend & infrastructure**
- **Supabase Auth** (`@supabase/supabase-js` `^2.121.0`, `@supabase/ssr` `^0.12.7`) — cookie-based sessions with `src/proxy.ts` refreshing auth state
- **Supabase PostgreSQL** — tables, triggers, `SECURITY DEFINER` RPC functions, advisory locks
- **Supabase Storage** — private bucket `circle-media`
- **PostgreSQL Row Level Security (RLS)** — enforced on all `public` tables and `storage.objects`
- **Next.js Server Actions** — mutations for auth sign-out, circle/invitation management, and media upload reservation/verification/failure

**Validation & uploads**
- **Zod** `^4.6.7` for client and server schema validation
- **tus-js-client** `^4.3.1` for direct browser-to-Supabase Storage resumable uploads (6 MiB chunks)
- **file-type** `^22.4.0` for magic-byte file signature checks (client-side before upload and server-side on a bounded prefix after upload)

**Next.js 16 note** (`AGENTS.md`):
- Next.js `16.5.3` includes breaking changes from earlier versions. Always check `node_modules/next/dist/docs/` before changing Next.js APIs, caching, or Server Action code.
- `src/proxy.ts` is the Next.js 16 request proxy (replacing legacy `middleware.ts`).

---

## 3. Design Direction

Visual system defined in `src/app/globals.css`:
- Warm off-white canvas (`--canvas: #f7f6f1`), card surface (`#fffefa`), subtle hairline borders (`--line: #e6e3db`).
- Charcoal primary ink (`--ink: #252722`), muted secondary text (`--soft-ink: #77786f`), olive accent (`--olive: #65705a`), muted red destructive (`--destructive: #a33b2f`).
- Display serif typography (`Instrument Serif`, `--font-display`) paired with clean sans UI typography (`Geist`).
- Generous whitespace, pill-shaped primary buttons, subtle shadows only on floating popovers, minimal visual clutter.
- Avoid excessive gradients, unnecessary animations, generic dashboard/SaaS aesthetics, overly colorful UI, or template-heavy layouts.

---

## 4. Folder Structure

```text
D:\SnapCircle\
├── AGENTS.md                        # Next.js 16 agent rules (managed by next dev)
├── README.md                        # Setup & manual verification instructions
├── components.json                  # shadcn/ui configuration (base-nova)
├── eslint.config.mjs                # ESLint config
├── next.config.ts                   # Next.js config (cacheComponents, partialPrefetching)
├── package.json                     # Scripts & dependencies
├── tsconfig.json                    # Strict TypeScript config
├── docs/
│   └── PROJECT_CONTEXT.md           # This document
├── supabase/
│   └── migrations/
│       ├── 202612270001_initial_schema.sql
│       ├── 202612270002_circle_management.sql
│       ├── 202612270003_fix_invitation_listing.sql
│       ├── 202612270004_invitation_preview_expiry.sql
│       ├── 202612270005_media_uploads.sql
│       ├── 202612270006_fix_tus_upload_policy.sql
│       ├── 202612280001_media_deletion.sql
│       ├── 202612280002_gallery_ordering.sql
│       └── 202612280003_fix_gallery_ordering_rpc.sql
└── src/
    ├── proxy.ts                     # Refreshes Supabase SSR auth cookies on matched requests
    ├── app/
    │   ├── globals.css              # Tailwind v4 theme tokens & base styles
    │   ├── layout.tsx               # Root layout & Google Fonts
    │   ├── page.tsx                 # Public landing page
    │   ├── auth/callback/route.ts   # Email confirmation / OTP callback handler
    │   ├── login/page.tsx           # Login page (redirects signed-in users to next/dashboard)
    │   ├── signup/page.tsx          # Signup page (redirects signed-in users to next/dashboard)
    │   ├── dashboard/
    │   │   ├── page.tsx             # Lean Server Component orchestrating Orbital Dashboard (feature/orbital-dashboard)
    │   │   ├── loading.tsx          # Skeleton matching sidebar, hero, circle cards, and activity rail
    │   │   └── error.tsx
    │   ├── circles/
    │   │   ├── new/page.tsx         # Create circle page
    │   │   └── [circleId]/page.tsx  # Circle detail, uploader, members, invitations, gallery, settings
    │   └── join/[token]/page.tsx    # Private invitation preview & acceptance page
    ├── components/
    │   ├── shared/
    │   │   ├── account-menu.tsx         # Accessible profile menu (Escape + outside click)
    │   │   ├── app-header.tsx           # Authenticated header wrapping AccountMenu
    │   │   └── confirm-action-button.tsx # Alertdialog confirmation for destructive Server Actions
    │   └── ui/button.tsx                # shadcn/ui Button (@base-ui/react)
    ├── features/
    │   ├── auth/
    │   │   ├── actions.ts           # signOutAction
    │   │   ├── auth-form.tsx        # Client login/signup form
    │   │   └── redirect.ts          # Safe relative redirect helper (prevents open redirects)
    │   ├── circles/
    │   │   ├── actions.ts           # create/update/delete circle, remove member, invite CRUD/accept
    │   │   ├── circle-form.tsx      # Create / edit circle form
    │   │   ├── invitation-manager.tsx # Owner invitation generator, copy-once link, list & revoke
    │   │   ├── join-circle-entry.tsx  # Dashboard "Join a circle" paste-link popover
    │   │   └── schemas.ts           # Zod schemas for circles, IDs, invitations, URLs
    │   ├── dashboard/               # Orbital Dashboard (on feature/orbital-dashboard; not merged to main)
    │   │   ├── data.ts              # Authenticated server data helpers (circles, counts, covers, activity)
    │   │   ├── dashboard-shell.tsx  # Responsive 3-zone frame + mobile/tablet accessible drawer
    │   │   ├── dashboard-sidebar.tsx # Shared left sidebar / drawer nav (links, circles, sign-out)
    │   │   ├── orbital-hero.tsx     # Editorial hero with real stats & CSS 3D orbital photo plates
    │   │   ├── circle-cover.tsx     # Explicit 5-state cover renderer (images/video/unavailable/omitted/empty)
    │   │   ├── circle-card.tsx      # Full-card circle link (featured/duo/grid)
    │   │   ├── circles-section.tsx  # Owned & joined sections, partial notices, empty state
    │   │   └── recent-activity-panel.tsx # Server-rendered genuine activity timeline
    │   └── media/
    │       ├── actions.ts           # reserveMediaUpload, completeMediaUpload, failMediaUpload, deleteMediaAction, saveMediaOrderAction, getOriginalDownloadUrlAction
    │       ├── file-signatures.ts   # Supported extensions & MIME signature matching table
    │       ├── gallery-image.tsx    # Client gallery image wrapper (aspect ratio + loading shimmer + fallback)
    │       ├── gallery-viewer.tsx   # Client compact 2–5 col uncropped gallery, attribution, drag/arrow reorder, lightbox + owner delete
    │       ├── media-uploader.tsx   # Client multi-file uploader with TUS, progress, cancel, retry
    │       ├── schemas.ts           # Zod schemas & size/batch limits (incl. mediaOrderSchema, OriginalDownloadUrlResult)
    │       ├── shared-gallery.tsx   # Full-width Server Component ("Journal") with custom empty state
    │       ├── upload-drawer.tsx    # Smooth animated collapsible upload ribbon (Escape + inert)
    │       ├── uuid.ts              # Secure UUID v4 helper (randomUUID + getRandomValues fallback)
    │       └── validate-file.ts     # Client-side signature, size, and image dimension check
    └── lib/
        ├── supabase/
        │   ├── client.ts            # Singleton browser client (createBrowserClient)
        │   ├── config.ts            # isSupabaseConfigured & getSupabaseConfig
        │   └── server.ts            # Per-request server client (createServerClient + cookies)
        └── validations/
            └── auth.ts              # loginSchema, signupSchema
```

---

## 5. Application Routes

| Route | Type | Auth | Purpose |
| --- | --- | --- | --- |
| `/` | Static | Public | Editorial landing page linking to `/signup` and `/login`. |
| `/login` | Partial Prerender (`connection()`) | Redirects to `next` or `/dashboard` if signed in | Email/password sign-in (`AuthForm mode="login"`). Preserves safe `next` query param. |
| `/signup` | Partial Prerender (`connection()`) | Redirects to `next` or `/dashboard` if signed in | Account signup (`AuthForm mode="signup"`). Passes `username` in auth metadata. |
| `/auth/callback` | Dynamic Route Handler (`GET`) | Public callback | Exchanges `code` (`exchangeCodeForSession`) or verifies `token_hash`+`type` (`verifyOtp`), then redirects safely to `next` or `/login?error=confirmation`. |
| `/dashboard` | Partial Prerender (`connection()`) | Required | Orbital Dashboard (`feature/orbital-dashboard`, not yet merged to `main`): fixed sidebar, CSS 3D orbital hero, owned/joined circles with cover mosaics, genuine recent activity rail, **Join a circle**, and **Create circle**. |
| `/circles/new` | Partial Prerender (`connection()`) | Required | Form to create a new private circle. |
| `/circles/[circleId]` | Partial Prerender (`connection()`) | Required + RLS membership | Displays circle metadata, collapsible **Upload Photos & Videos** (`MediaUploader`), member list, owner-only **Invite members** (`InvitationManager`), **Shared gallery** (private signed URLs), and owner-only **Circle settings** (edit/delete). |
| `/join/[token]` | Partial Prerender (`connection()`) | Required (redirects to `/login?next=/join/...`) | Validates 64-char hex token, previews circle + expiry via `get_circle_invitation_details` (with fallback to `get_circle_invitation`), lets user join via `accept_circle_invitation`. |

---

## 6. Important Components

- **`AppHeader` / `AccountMenu`** (`src/components/shared/app-header.tsx`, `account-menu.tsx`): Sticky top nav bar with accessible dropdown menu (`Escape`, click-outside dismissal, focus return) and `signOutAction`.
- **`ConfirmActionButton`** (`src/components/shared/confirm-action-button.tsx`): Accessible `role="alertdialog"` confirmation modal with focus trap, `Escape` dismissal, and scroll lock wrapping destructive Server Action `<form>` buttons (`Delete circle`, `Remove` member, `Revoke` link).
- **`UploadDrawer`** (`src/features/media/upload-drawer.tsx`): Compact recessed upload ribbon wrapping `MediaUploader` with smooth CSS `grid-rows` reveal, pill `"Upload"` / `"Close"` trigger, `aria-expanded`, `inert` when closed, and `Escape` dismissal.
- **`AuthForm`** (`src/features/auth/auth-form.tsx`): Handles client-side Zod validation, `signInWithPassword`, `signUp` (passing `username` metadata and `emailRedirectTo`), confirmation messages, and `redirectTo`.
- **`CircleForm`** (`src/features/circles/circle-form.tsx`): Uses `useActionState` with `createCircleAction` or `updateCircleAction`.
- **`InvitationManager`** (`src/features/circles/invitation-manager.tsx`): Owner-only UI to create expiring links (24h / 7d / 30d), show and copy the raw link once, list existing invitations with Active/Expired/Revoked status, and revoke active ones.
- **`JoinCircleEntry`** (`src/features/circles/join-circle-entry.tsx`): Popover on `/dashboard` allowing a user to paste a full same-origin `/join/<64-hex>` URL and navigate to it.
- **`MediaUploader`** (`src/features/media/media-uploader.tsx`): Drag-and-drop / file picker uploader supporting up to 20 files per batch, client validation, localStorage upload identity persistence for cross-reload resume, concurrency limit of 3, TUS resumable uploads to `*.storage.supabase.co/storage/v1/upload/resumable` (or same origin for non-hosted URLs), per-file and overall progress, cancel, retry, quota display, and `router.refresh()` on completion/retry cleanup.
- **`SharedGallery`** (`src/features/media/shared-gallery.tsx`): Full-width Server Component rendering the `"Journal"` section header, CSS stacked-frames empty state (no stock photos), error states, or passing signed items to `GalleryViewer`.
- **`GalleryViewer`** (`src/features/media/gallery-viewer.tsx`): Client component implementing a **deliberate editorial row-packed gallery** (`buildEditorialRows` with `flex: ratio 1 0%` so every photo in a row shares exact pixel height with zero cropping and left-to-right newest-first order, varied opening/alternating cadence, `max-w-5xl` single-item showcase, balanced 2/3-item rows, trailing spacer only when sparse), borderless photography frames with desktop hover/focus caption scrim, and a full-size lightbox (`Escape`, `Tab`/`Shift+Tab` trap, `ArrowLeft`/`ArrowRight`/`Home`/`End`, directional slide transition, touch swipe, bottom clickable filmstrip, original signed-URL link, native video playback).
- **`GalleryImage`** (`src/features/media/gallery-image.tsx`): Client wrapper around `next/image` (`unoptimized`, `h-auto w-full`, eager loading on opening row / first 4 items, lazy thereafter, `decoding="async"`), reserving exact `aspectRatio` when `width`/`height` exist, showing a subtle warm shimmer surface (`.sc-loading-surface`) while loading with `.sc-photo-in` fade, and falling back to `"Image unavailable"` on load error.

---

## 7. Supabase Schema & Relationships

### `public` schema tables

- **`public.profiles`**
  - `id uuid PK` → `auth.users(id) on delete cascade`
  - `username text not null` (2–32 chars; case-insensitive unique index `profiles_username_lower_unique`)
  - `avatar_url text`, `created_at`, `updated_at`
  - Auto-created by trigger `on_auth_user_created` (`public.handle_new_user()`), defaulting to `'member_' || left(id, 8)` if no username metadata is provided.
- **`public.circles`**
  - `id uuid PK`
  - `owner_id uuid not null` → `public.profiles(id) on delete cascade`
  - `name text not null` (non-empty; RPC enforces 3–80 chars)
  - `description text` (RPC enforces ≤ 500 chars)
  - `cover_media_id uuid` (nullable; not currently used in UI)
  - `created_at`, `updated_at`
- **`public.circle_members`**
  - `id uuid PK`
  - `circle_id uuid not null` → `public.circles(id) on delete cascade`
  - `user_id uuid not null` → `public.profiles(id) on delete cascade`
  - `role text not null default 'member'` (`'owner' | 'member'`)
  - `joined_at timestamptz not null`
  - Unique `(circle_id, user_id)`
- **`public.invitations`**
  - `id uuid PK`
  - `circle_id uuid not null` → `public.circles(id) on delete cascade`
  - `created_by uuid not null` → `public.profiles(id) on delete cascade`
  - `token_hash bytea not null unique` (SHA-256 digest of the 64-hex raw token; raw token is never stored)
  - `created_at`, `expires_at` (`expires_at > created_at`), `revoked_at`
- **`public.media`**
  - `id uuid PK`
  - `circle_id uuid not null` → `public.circles(id) on delete cascade`
  - `uploader_id uuid not null` → `public.profiles(id) on delete cascade`
  - `client_upload_id uuid not null` (unique with `uploader_id`)
  - `upload_batch_id uuid not null`
  - `storage_path text not null unique` (`<circle_id>/<media_id>/original`)
  - `original_filename text not null`
  - `media_type text not null` (`'image' | 'video'`)
  - `mime_type text not null` (allowed: `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `video/mp4`, `video/quicktime`, `video/webm`)
  - `file_size bigint not null` (images ≤ `20971520` / 20 MiB; videos ≤ `104857600` / 100 MiB)
  - `width integer`, `height integer`, `duration_seconds numeric(10,3)`
  - `upload_status text not null default 'uploading'` (`'uploading' | 'completed' | 'failed'`)
  - `reservation_expires_at timestamptz` (24-hour window while `'uploading'`; cleared on `'completed'`/`'failed'`)
  - `created_at`, `updated_at`

### `private` schema helpers & tables

- **`private.media_storage_limits`**: singleton config row (`max_total_bytes`, default `1073741824` = 1 GiB). Revoked from `public`, `anon`, `authenticated`.
- **`private.is_circle_member(_circle_id uuid)`**: returns boolean for current `auth.uid()`.
- **`private.is_circle_owner(_circle_id uuid)`**: returns boolean for current `auth.uid()`.
- **`private.is_circle_peer(_target_user_id uuid)`**: returns true if `auth.uid()` shares any circle with target user.
- **`private.reconcile_expired_media_uploads()`**: marks expired `'uploading'` rows with no Storage object as `'failed'`.
- **`private.media_usage_for_circle(_circle_id uuid)`**: returns `circle_used_bytes`, `project_used_bytes`, `project_limit_bytes`, `completed_media_count`.

### Storage bucket

- **`circle-media`** (`storage.buckets`): `public = false`, `file_size_limit = 104857600` (100 MiB), `allowed_mime_types` matching `public.media`.

### Key `public` RPC functions (`SECURITY DEFINER`, `set search_path = ''`)

All revoked from `public`/`anon` and granted to `authenticated` only:
- Circle management: `create_circle`, `update_circle`, `delete_circle`, `remove_circle_member`, `get_circle_member_counts`
- Invitations: `create_circle_invitation`, `list_circle_invitations`, `revoke_circle_invitation`, `get_circle_invitation`, `get_circle_invitation_details`, `accept_circle_invitation`
- Media uploads & management: `reserve_media_upload`, `get_circle_media_usage`, `complete_media_upload`, `fail_media_upload`, `delete_circle_media` *(migration `202612280001`, not yet applied)*, `save_circle_media_order` *(migration `202612280002`, not yet applied)*

---

## 8. Database Migration History

> **Rule:** Never edit migrations that have already been applied to Supabase. Always create new forward-only migrations. Never rerun already-applied migrations.

| File | Purpose | Application status |
| --- | --- | --- |
| `202612270001_initial_schema.sql` | Creates `profiles`, `circles`, `circle_members`, `set_updated_at`, `handle_new_user` trigger, initial helper functions, and initial RLS policies. | Applied (Phase 1 manually tested per project history). |
| `202612270002_circle_management.sql` | Adds `pgcrypto`, `invitations` table, `private` schema, moves `is_circle_member`/`is_circle_owner` to `private`, adds `is_circle_peer`, revokes direct writes on `circles`/`circle_members`, adds circle/invitation/membership RPCs. | Applied (Phase 2 manually tested per project history). |
| `202612270003_fix_invitation_listing.sql` | Fixes `public.list_circle_invitations` to call `private.is_circle_owner` instead of `public.is_circle_owner`. | Applied (per project history). |
| `202612270004_invitation_preview_expiry.sql` | Adds `public.get_circle_invitation_details(p_token text)` returning circle preview fields plus `expires_at`. | **Unknown / unverified** from this repository (app code gracefully falls back to `get_circle_invitation` on `PGRST202`). |
| `202612270005_media_uploads.sql` | Creates `public.media`, `circle-media` private bucket, `storage.objects` policies, `private.media_storage_limits` (1 GiB default), quota/reconciliation helpers, and media RPCs. (Contains duplicated idempotent `revoke`/`grant` statements at the end.) | Applied (per project history). |
| `202612270006_fix_tus_upload_policy.sql` | Replaces the `storage.objects` INSERT policy to check `coalesce(metadata ->> 'contentLength', metadata ->> 'size') = media_row.file_size::text`. | **Unknown / unverified** from this repository (cannot query live Supabase here). |
| `202612280001_media_deletion.sql` | Tightens `storage.objects` DELETE policy on `circle-media` (owner-only for `'completed'`, uploader-or-owner for `'uploading'`/`'failed'`) and adds owner-only `SECURITY DEFINER` RPC `public.delete_circle_media(p_media_id uuid)` (clears `cover_media_id`, refuses to delete while Storage object exists). | **Created, NOT yet applied** to live Supabase. |
| `202612280002_gallery_ordering.sql` | Adds nullable `display_order integer` (`>= 0`) + partial index `media_circle_custom_order_idx` on `public.media`, and initial `public.save_circle_media_order` RPC (contained invalid `pg_catalog.coalesce`). | Applied (column, index, and buggy RPC exist in live DB). **Do not modify/rerun; fixed by `202612280003`.** |
| `202612280003_fix_gallery_ordering_rpc.sql` | Forward-only `create or replace function` fixing `coalesce(...)`, explicit `unnest(...) as u(item_id)`, full-circle row lock, and clearing stale `display_order` values on omitted completed rows. | **Created, NOT yet applied** to live Supabase. |

---

## 9. RLS & Storage Security Model

These principles are non-negotiable:
- **Circles are private by default.** Direct client `INSERT`/`UPDATE`/`DELETE` on `circles`, `circle_members`, `invitations`, and `media` are revoked; all writes go through `SECURITY DEFINER` RPCs enforcing `auth.uid()`, role checks, and input validation.
- **`profiles`**: users can read their own profile or profiles of circle peers (`private.is_circle_peer`); users can only update their own profile.
- **`circles`**: owners and members (`private.is_circle_member`) can read.
- **`circle_members`**: readable by the user themselves, circle members, or circle owner.
- **`invitations`**: RLS enabled, all direct grants revoked from `anon`/`authenticated`. Tokens are 32 random bytes (64 hex chars) generated in Postgres and stored only as SHA-256 `token_hash`.
- **`media`**: `SELECT` granted to `authenticated` only where `private.is_circle_member(circle_id)`.
- **`storage.buckets` (`circle-media`)**: `public = false`.
- **`storage.objects` policies on `circle-media`**:
  - `SELECT`: allowed if `media_row.upload_status = 'completed' and private.is_circle_member(media_row.circle_id)`, OR `media_row.upload_status = 'uploading' and media_row.uploader_id = (select auth.uid())`.
  - `INSERT` (after migration 006): allowed only for owned, active (`'uploading'`, unexpired) reservations by a current circle member where `coalesce(metadata ->> 'contentLength', metadata ->> 'size') = media_row.file_size::text` and `metadata ->> 'mimetype' = media_row.mime_type`.
  - `DELETE`: allowed only for the uploader or circle owner.
- **No service-role key** is used or exposed anywhere in the app.
- **Private media rendering** uses server-side `createSignedUrls` (1-hour TTL) via the authenticated user's session—never public URLs.

---

## 10. Core Flows

### Authentication flow
1. Signup (`AuthForm`) validates with `signupSchema` and calls `supabase.auth.signUp` with `options.data.username` and `emailRedirectTo` pointing to `/auth/callback?next=<safePath>`.
2. Database trigger `on_auth_user_created` creates the `public.profiles` row (works even with email confirmation enabled).
3. Email confirmation hits `/auth/callback`, exchanges `code` or verifies `token_hash`, and redirects to `next` (sanitized by `getSafeRedirectPath` to block open redirects).
4. Login (`AuthForm`) calls `supabase.auth.signInWithPassword` and navigates to `redirectTo`.
5. `src/proxy.ts` calls `supabase.auth.getUser()` on matched routes to keep SSR cookies fresh.
6. Logout posts to `signOutAction`, calls `supabase.auth.signOut()`, and redirects to `/login`.

### Circle creation & invitation flow
1. Creating a circle calls `createCircleAction` → `public.create_circle` RPC, which inserts into `circles` and adds the creator to `circle_members` as `'owner'` atomically.
2. Deleting a circle (`deleteCircleAction`) verifies ownership, deletes all Storage objects for the circle in batches of 100 first, then calls `public.delete_circle` (cascading DB rows). If Storage deletion fails, the circle is kept.
3. Creating an invitation (`createInvitationAction`) calls `create_circle_invitation` (returning the raw 64-hex token once while storing only its SHA-256 hash), constructs `<baseUrl>/join/<token>` using `NEXT_PUBLIC_SITE_URL` or request `Origin`, and displays it once for copying.
4. Accepting an invitation (`/join/[token]`) redirects unauthenticated users through `/login?next=/join/<token>`, previews the circle via `get_circle_invitation_details` (fallback: `get_circle_invitation`), and calls `accept_circle_invitation` (locks the row with `FOR UPDATE`, verifies not revoked/expired, upserts membership as `'member'`).

### Original-file download flow
1. User clicks **Original** inside the lightbox (`GalleryViewer`), which disables the button, displays a spinner (`"Preparing…"` on `sm+`), and calls Server Action `getOriginalDownloadUrlAction(mediaId)` (`src/features/media/actions.ts`).
2. Server-side authorization:
   - Validates `mediaId` with `mediaIdSchema` (UUID).
   - Uses the cookie-authenticated anon-key SSR client (`createClient()`) and verifies `supabase.auth.getUser()` (never uses the service-role key).
   - Queries `id, circle_id, storage_path, original_filename, upload_status` from `public.media` strictly by database ID—never accepts a client-supplied storage path or filename.
   - Relies on `public.media` SELECT RLS (`private.is_circle_member(circle_id)`) to enforce circle membership and rejects missing, inaccessible, or non-`'completed'` rows.
3. Original filename preservation: `sanitizeDownloadFilename` strips ASCII control chars/CR/LF, `/` and `\`, unsafe quotes (`"`, `'`), and `;`, collapses whitespace, trims leading/trailing whitespace and dots, caps length at 200 characters while preserving the extension, and falls back to `"snapcircle-media"` only if unusable.
4. Short-lived signed URL: calls `supabase.storage.from("circle-media").createSignedUrl(storage_path, 60, { download: safeFilename })` (60-second TTL, `circle-media` bucket remains private with `public = false`, signed URLs/tokens are never logged or persisted in React state).
5. `GalleryViewer` triggers the returned attachment URL directly from Supabase Storage via a temporary hidden `<a>` click for both images and videos (no `target="_blank"`, no `fetch()`/Blob conversion, no Next.js streaming proxy), keeping the lightbox open. Failures surface a dismissible, retryable inline `role="alert"` banner inside the lightbox.

### Media upload & verification flow
1. User selects/drops up to 20 files in `MediaUploader`.
2. Client validates each file via `validateMediaFile` (`fileTypeFromBlob` on first 4,100 bytes + `matchSupportedMediaFormat` + size limit + `createImageBitmap` for image dimensions).
3. For each file (concurrency 3), `uploadOne` persists `{ clientUploadId, batchId }` in `localStorage` and calls Server Action `reserveMediaUpload` → `public.reserve_media_upload` RPC (takes advisory lock `735104321`, reconciles expired uploads, enforces batch limit of 20 and project storage quota `max_total_bytes`, inserts `'uploading'` row with 24h expiry).
4. If `objectReady` is false, `runTusUpload` uploads directly from browser to Supabase Storage TUS endpoint (`https://<ref>.storage.supabase.co/storage/v1/upload/resumable`, 6 MiB chunks, `retryDelays: [0, 3000, 5000, 10000, 20000]`).
5. On TUS `onSuccess`, `finalizeUpload` sets status `"finishing"` (`"Verifying upload…"`) and calls Server Action `completeMediaUpload(mediaId)`:
   - Verifies session and `mediaRow.uploader_id === user.id`.
   - Creates a 60-second signed URL for `mediaRow.storage_path`.
   - Fetches `Range: bytes=0-4099` with a 15-second `AbortController` timeout (`VERIFICATION_FETCH_TIMEOUT_MS`).
   - Uses `response.arrayBuffer()` when `206` and `Content-Length <= 4100`, otherwise reads up to 4,100 bytes, releases the reader lock, and calls `controller.abort()` instead of awaiting `reader.cancel()`.
   - Verifies magic bytes via `fileTypeFromBuffer` + `matchSupportedMediaFormat`; on mismatch, removes the Storage object and calls `fail_media_upload` (checking the RPC error).
   - Calls `complete_media_upload(p_media_id)` RPC, which re-verifies auth, uploader, circle membership, active status, and `storage.objects.metadata` (`size` and `mimetype`), then sets `upload_status = 'completed'` and clears `reservation_expires_at`.
   - Revalidates `/circles/${circleId}` and `/dashboard`.
6. `MediaUploader` clears localStorage identity, records completed key, marks item `"completed"`, and in `finally` resets `isStarting`, clears `usageOverride`, and calls `router.refresh()`.

**Known upload constraints**
- Images: 20 MiB max (`jpg`, `jpeg`, `png`, `webp`, `heic`).
- Videos: 100 MiB max (`mp4`, `mov`, `webm`).
- Batch limit: 20 files per batch.
- Project-wide quota default: 1 GiB (`private.media_storage_limits`), configurable via SQL.
- HEIC preview decoding depends on browser support.
- Magic-byte inspection is **not** a complete malware scan.

---

## 11. Environment Variable Names

Names only (never commit or document values/secrets):
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL (client & server).
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable client key (preferred when present; checked as fallback after `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase anon client key (alternative to publishable key).
- `NEXT_PUBLIC_SITE_URL` — Optional canonical app origin for invitation links when reverse proxies omit same-origin `Origin` headers.

> **Security note observed in repo:** `.env.example` currently contains literal values rather than empty/placeholder values. Consider replacing them with placeholders before sharing the repository publicly. (No values are reproduced here.)

---

## 12. Completed Functionality vs Verification Status

| Area | Code implemented | Static checks (`typecheck` / `lint` / `build`) | Live Supabase manually tested |
| --- | --- | --- | --- |
| Phase 1: Foundation & Auth | Yes | Passed | Yes (per project history) |
| Phase 2: Circles & Invitations | Yes | Passed | Yes, after migration 003 (per project history) |
| Phase 3: Media upload pipeline (incl. mobile HTTP UUID fallback & desktop drag-and-drop) | Yes (`uuid.ts`, `media-uploader.tsx`, `actions.ts`) | Passed | Partial — user verified mobile upload and desktop drag-and-drop plus initial PNG upload; video > 6 MiB, TUS resume, cancel, invalid/oversized files, quota limit, and non-member rejection still unverified |
| Phase 4: Owner-controlled media deletion | Yes (`202612280001_media_deletion.sql`, `deleteMediaAction`, lightbox Delete + confirm dialog) | Passed | **No — migration created but NOT yet applied; awaiting manual Supabase testing** |
| Phase 4: Gallery UX upgrade (denser 2–5 col uncropped grid, uploader attribution, Recent/Custom ordering + drag/arrow reorder) | Yes (`202612280002_gallery_ordering.sql`, `saveMediaOrderAction`, `mediaOrderSchema`, `gallery-viewer.tsx`, `shared-gallery.tsx`, `gallery-image.tsx`, `circles/[circleId]/page.tsx`, `loading.tsx`) | Verified via checks below | **No — migration `202612280002` NOT yet applied; awaiting manual Supabase testing** |
| Phase 3: Circle `Shared gallery` (initial signed URLs) | Yes | Passed | Yes — user confirmed uploaded image displayed, though cropped to square (`aspect-square object-cover`) |
| Phase 3: Masonry `Shared gallery` (uncropped natural proportions) | Yes (`shared-gallery.tsx`, `gallery-image.tsx`, `gallery-viewer.tsx`) | Passed | **No — awaiting manual live Supabase testing** |
| Phase 3: UI/UX refinement (earlier editorial gallery, filmstrip lightbox, confirmations, accessible overlays, bespoke empty states) | Yes (`circles/[circleId]/page.tsx`, `gallery-viewer.tsx`, `gallery-image.tsx`, `shared-gallery.tsx`, `upload-drawer.tsx`, `account-menu.tsx`, `confirm-action-button.tsx`, `join-circle-entry.tsx`, `invitation-manager.tsx`, `globals.css`, `loading.tsx` files) | Passed | **No — awaiting manual live Supabase testing** |
| Orbital Dashboard redesign (Phases A–D on `feature/orbital-dashboard`, not merged to `main`) | Yes (`src/features/dashboard/*`, `src/app/dashboard/{page,loading}.tsx`, scoped tokens/keyframes in `globals.css`) | Passed (`typecheck`, `lint`, `build`) | **No — awaiting manual desktop, laptop, tablet & mobile browser testing** |
| Phase 4: Original file downloads | Yes (`getOriginalDownloadUrlAction`, `OriginalDownloadUrlResult`, `gallery-viewer.tsx`) | Passed (`typecheck`, `lint`, `build`) | **No — awaiting manual desktop & mobile testing** |
| QR code invitations | No (not implemented yet) | — | — |

---

## 13. Known Issues, Discrepancies & Outstanding Tasks

### Current branch & Orbital Dashboard status (`feature/orbital-dashboard`)
- **Not yet merged to `main`:** `main` and `origin/main` remain at the clean baseline commit `e453ccb`. The Orbital Dashboard redesign (Phases A–D) lives on `feature/orbital-dashboard` and has passed static checks (`typecheck`, `lint`, `build`) plus a read-only audit with zero Critical/High/Medium issues.
- **Dashboard architecture (`src/app/dashboard/page.tsx` + `src/features/dashboard/`):**
  - Lean Server Component orchestrates `getDashboardCircles`, then runs `getDashboardMemberCounts`, `getDashboardMediaCounts`, `getDashboardCoverPreviews`, and `getDashboardRecentActivity` in parallel via `Promise.all` using the cookie-authenticated anon-key SSR client (`createClient()`). Zero service-role key, zero browser-side Supabase calls, zero DB migrations or RLS changes.
  - **Partial-data honesty & bounded concurrency:** `getDashboardCircles` returns all circles with no cap. Media counts (`head: true`, using `media_circle_status_created_idx`) and cover previews (up to 4 completed images per circle, plus a `limit(1)` video check when 0 images exist) run with bounded concurrency (`4` workers, capped at the `24` most recent circles), deduplicate input IDs and paths, sign all unique paths in one batched `createSignedUrls` call (`3600s` TTL), and return explicit plain-JSON-serializable status lists (`omittedCircleIds`, `failedCircleIds`, `signingFailedCircleIds`, `videoOnlyCircleIds`, `partial`, `signingError`). Omitted or failed counts are never stored or displayed as `0`; legitimate `0` counts are preserved. Logs never contain storage paths, signed URLs, or tokens.
  - **Genuine recent activity (`recent-activity-panel.tsx`):** Server-rendered vertical timeline combining three real RLS-backed sources (`ACTIVITY_QUERY_LIMIT = 12`, `ACTIVITY_FEED_LIMIT = 12`): `media_uploaded` (`public.media`), `member_joined` (`public.circle_members`, `role = 'member'`), and `circle_created` (`public.circles`, explicitly sorted `created_at desc`). Actor names resolve in one batched `public.profiles` query (`private.is_circle_peer`), using `"You"` when `isSelf` is true (even if profile lookup fails) and `"Former member"` for other unresolved profiles. Zero UUIDs or emails exposed. Explicitly sets `isCompleteHistory: false` because deletions, revocations, reorders, and renames are not recorded in the schema.
  - **UI shell, hero & cards:** Fixed left sidebar (`240px` `lg`, `256px` `xl+`) + sticky `320px` right rail (`xl+`, stacked below main on `lg`) + compact top bar with accessible slide-out drawer (`< 1024px`). Reuses existing `AccountMenu` and `JoinCircleEntry` unmodified in the desktop utility bar. `OrbitalHero` uses pure CSS 3D perspective/transforms (`heroPlateUrls` reused with no extra signing calls, fine-pointer parallax only, warm print-mat fallbacks when empty, no Three.js). `CircleCover` distinguishes 5 explicit states (`images`, `video_only`, `preview_unavailable`, `omitted`, `empty`).
  - **Dashboard-scoped tokens (`src/app/globals.css`):** `.sc-dashboard-theme` introduces terracotta accents (`#b86646`, `#964e32` ink, `#f3e6de` soft, `#e4cfc2` border) alongside olive (`#65705a`) without changing non-dashboard routes. Orbital and drawer keyframes (`sc-orbit-spin`, `sc-orbit-spin-reverse`, `sc-orbit-float`, `sc-drawer-in`) are disabled under `@media (prefers-reduced-motion: reduce)`.
  - **Security invariants unchanged:** Private `circle-media` bucket, strict RLS, anon-key cookie client, no public Storage URLs, no service-role credentials, and unchanged auth/upload/gallery/deletion/download pipelines.
  - **Historical note:** `.env.example` was sanitized to placeholder strings before baseline commit `e453ccb`; `.env.local` remains safely ignored by `.gitignore`.

### Current development phase
**Phase 3/4 integration & Orbital Dashboard manual verification** (`feature/orbital-dashboard`).

### Current task: Verify photography-first dashboard spread, editorial journal gallery & filmstrip lightbox
- Completed a photography-first visual refinement (zero new dependencies; no schema, migration, RLS, auth, or upload-logic changes):
  - **Featured Dashboard spread:** 1 circle renders as a full-width editorial spread (`lg:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.95fr)]`, `lg:h-[420px] xl:h-[460px]` cover) with up to 4 recent signed image previews (`MAX_COVER_IMAGES_PER_CIRCLE = 4`), `"Featured collection"` kicker, large `Instrument Serif` title, and `"Open journal ↗"` cue; empty featured circles display a layered CSS print-mat monogram (no stock photo). 2 circles fill a balanced `md:grid-cols-2` spread; 3 circles fill `lg:grid-cols-3` (first spans 2 cols on tablet to avoid an orphan); 4+ fill `xl:grid-cols-4`. Compact single-row welcome header.
  - **Circle Detail as private photography journal:** Refined header hierarchy with semantic `<dl>` metadata strip, slimmer recessed `UploadDrawer` ribbon (`"Add photos & videos"` + `"Upload"` pill), `"Journal"` heading + memory count, and balanced 3-column lower colophon (`People in this circle` | `Invite members` | `Circle settings`) for owners (`max-w-2xl` for members).
  - **Editorial row-packed gallery (zero cropping):** `buildEditorialRows` in `gallery-viewer.tsx` groups items into proportional exact-height rows using `flex: ratio 1 0%` (strict left-to-right newest-first order, grander opening pair, alternating denser/airier rows, `max-w-5xl` solo hero, balanced 2/3-item rows, trailing spacer only when sparse, portrait pairs stay side-by-side on mobile while landscapes stack cleanly full-width). Removed card borders and persistent text lines under photos in favor of crisp borderless frames with subtle desktop hover/focus caption scrims and progressive loading shimmer (`.sc-loading-surface` + `.sc-photo-in`).
  - **Refined Lightbox:** Added directional slide/fade transitions (`sc-slide-next` / `sc-slide-prev`), touch swipe navigation, `Home`/`End` keyboard shortcuts alongside `ArrowLeft`/`ArrowRight`/`Escape`/`Tab` focus trap, and a clickable bottom filmstrip reusing already-signed URLs (zero extra Supabase calls). Respects `prefers-reduced-motion` everywhere (including `scrollIntoView`).
  - **Accessible confirmations & overlays (from prior pass):** `ConfirmActionButton` (`role="alertdialog"`, focus trap, `Escape`) protects **Delete circle**, **Remove** member, and **Revoke** link; `AccountMenu` and `JoinCircleEntry` support outside-click, `Escape`, and mobile-safe positioning.
  - **Aligned loading skeletons:** Updated `dashboard/loading.tsx` (featured spread geometry) and `circles/[circleId]/loading.tsx` (editorial row bars), plus `login`/`signup` split-screen skeletons.
- **Still requires manual live testing:** Confirm:
  - Dashboard displays cleanly with 1 (featured spread with 1/2/3/4 photos and 0 photos), 2, 3, and 4+ circles (plus video-only circles showing `"Videos inside"`).
  - Editorial journal gallery keeps landscape (e.g., 1920×1080), portrait, square, panoramic, and missing-dimension media completely uncropped across mobile, tablet, and desktop.
  - Subtle hover caption scrim and maximize affordance appear cleanly on desktop without interfering with mobile tap-to-open.
  - Lightbox filmstrip, directional transitions, touch swipe, `Home`/`End`/`ArrowLeft`/`ArrowRight`/`Escape`, focus trap, focus return, video playback, and **Original** link work smoothly.
  - `ConfirmActionButton`, `UploadDrawer`, `AccountMenu`, and `JoinCircleEntry` behave cleanly across desktop and mobile viewports.
  - `prefers-reduced-motion` disables custom animations, shimmer, and smooth scrolling cleanly.

### Other minor repo discrepancies / cleanup candidates
- `README.md` still states that gallery browsing is out of scope / not implemented.
- `.env.example` contains literal values instead of placeholders (review before sharing publicly).
- `202612270005_media_uploads.sql` has duplicated (harmless, idempotent) `revoke`/`grant` statements at the end of the file. Do not edit it if already applied.
- Confirm in Supabase whether `202612270004_invitation_preview_expiry.sql` and `202612270006_fix_tus_upload_policy.sql` are applied.
- Note: `complete_media_upload` and `reserve_media_upload` check `storage.objects.metadata ->> 'size'`. If live testing ever surfaces `"Stored object does not match its reservation"`, inspect the actual `storage.objects.metadata` JSON before writing any forward-only migration.

---

## 14. Recommended Next Steps

1. **Manually test the masonry `Shared gallery` against live Supabase** (landscape/portrait/square photos, video > 6 MiB, responsive breakpoints, non-owner member access, non-member blocked, invalid/renamed file rejected).
2. **Confirm migration status** in Supabase SQL Editor for migrations `004` and `006`.
3. **Complete Phase 3 polish** (only after gallery verification succeeds):
   - Manually test original-file downloads (images & videos, filename/extension preservation, loading/error/retry states) on desktop and mobile (iOS Safari / Android Chrome).
   - Consider pagination beyond the 100-item gallery limit.
   - Update `README.md` and sanitize `.env.example` to placeholders.
4. **Later phases (opt-in / free-tier friendly)**:
   - QR code generation for invitation links.
   - Reactions, comments, albums, timeline/date browsing, search by uploader/date, favorites.
   - ZIP downloads, temporary vs permanent circles, duplicate detection.
   - Opt-in AI categorization/search/recaps (no assumed facial recognition).

---

## 15. Development Constraints

- Prefer free / free-tier services (initially a personal project with ~1–2 additional users).
- Avoid paid APIs, unnecessary infrastructure, and unnecessary dependencies.
- Keep changes minimal and maintainable; preserve existing architecture and security.
- Explain important changes in beginner-friendly language.
- Run `npm run typecheck`, `npm run lint`, and `npm run build` after meaningful code changes, and clearly separate: (1) code implemented, (2) static checks passed, (3) migrations applied, and (4) manually tested against live Supabase.

---

## How to Continue Working on SnapCircle

When starting any new coding or debugging task on SnapCircle:
1. **Read `docs/PROJECT_CONTEXT.md` first** to align with the architecture, security invariants, design direction, and current phase.
2. **Inspect the actual relevant source files and migrations** before making changes—never rely on memory or assume a migration is applied.
3. **Check `node_modules/next/dist/docs/`** when modifying Next.js 16 features, caching, or Server Actions (`AGENTS.md`).
4. **Preserve privacy and security**: keep `circle-media` private, keep RLS strict, never expose a service-role key, and only create forward-only database migrations.
5. **Update `docs/PROJECT_CONTEXT.md`** after major milestones or architectural changes so it stays accurate for future sessions.
