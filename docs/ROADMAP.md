# SnapCircle — Development Roadmap & Codebase Audit

> **Audit date:** December 28, 2026
> **Audit type:** Read-only repository inspection (no application code, migrations, policies, or database records were modified).
> **Evidence standard:** A feature is only marked **Tested** if live manual testing was explicitly confirmed in project history. Code that exists and passes static checks (`tsc`, `eslint`, `next build`) but has not been manually verified against live Supabase is marked **Implemented but untested**.
> **Live DB caveat:** This audit cannot query the hosted Supabase project. Therefore, whether migrations `004` and `006` are applied remains **unknown / unverified**.

---

## Status Legend

- **Implemented** — Built in repository code **and** explicitly confirmed working in live manual testing.
- **Implemented but untested** — Built in repository code (static checks passed), **not** yet fully verified in live Supabase/browser testing.
- **Partially implemented** — Core piece exists, but one or more required behaviors, edge cases, or UI pieces are missing.
- **Missing** — Not yet implemented in the repository.

---

## Phase Overview

| Phase | Scope | Overall Status |
| --- | --- | --- |
| **Phase 1** | Foundation and authentication | Implemented (minor skeleton/env hygiene items remain) |
| **Phase 2** | Circles, invitations, roles and permissions | Implemented (confirm migration `004` status; QR codes deferred) |
| **Phase 3** | Media uploads | Implemented but mostly untested end-to-end (single PNG verified) |
| **Phase 4** | Shared gallery and media management | Partially implemented (deletion & ordering migrations pending; original download, attribution & gallery layout awaiting live testing; realtime & pagination missing) |
| **Phase 5** | Testing, deployment and PWA | Missing (no automated tests, PWA manifest/SW, or deploy config) |
| **Phase 6** | Future intelligence and enhancements | Missing (intentionally deferred) |

---

## Phase 1: Foundation & Authentication

| Requirement | Status | Source Files / Migrations | Notes |
| --- | --- | --- | --- |
| Next.js App Router, strict TypeScript, Tailwind CSS v4, shadcn/ui | Implemented | `package.json`, `tsconfig.json`, `next.config.ts`, `components.json`, `src/app/globals.css`, `src/components/ui/button.tsx` | Next.js `16.5.3`, React `19.3.1`, `cacheComponents: true`, `partialPrefetching: true`. |
| Supabase browser & server clients + SSR session refresh | Implemented | `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/config.ts`, `src/proxy.ts` | No service-role key used anywhere. |
| Signup, login, logout & email confirmation callback | Implemented | `src/features/auth/auth-form.tsx`, `src/features/auth/actions.ts`, `src/features/auth/redirect.ts`, `src/lib/validations/auth.ts`, `src/app/login/page.tsx`, `src/app/signup/page.tsx`, `src/app/auth/callback/route.ts` | Redirect sanitization (`getSafeRedirectPath`) blocks open redirects. Manually tested per project history. |
| Auto-created user profile via DB trigger | Implemented | `supabase/migrations/202612270001_initial_schema.sql` (`public.profiles`, `public.handle_new_user`, `on_auth_user_created`) | Works with email confirmation enabled. |
| Protected routes & landing/dashboard shells | Implemented | `src/app/page.tsx`, `src/app/dashboard/page.tsx`, `src/app/dashboard/error.tsx`, `src/components/shared/app-header.tsx`, `src/components/shared/account-menu.tsx` | Unauthenticated visitors redirect to `/login` with safe `next`. |
| Loading skeletons | Implemented but untested | `src/app/login/loading.tsx`, `src/app/signup/loading.tsx`, `src/app/dashboard/loading.tsx`, `src/app/circles/new/loading.tsx`, `src/app/circles/[circleId]/loading.tsx`, `src/app/join/[token]/loading.tsx` | Aligned to current layouts; not visually verified in slow-network browser test. |
| Clean `.env.example` placeholders | Partially implemented | `.env.example` | **Security hygiene note:** `.env.example` currently contains literal values instead of placeholders; sanitize before sharing repo publicly. |

### Phase 1 Acceptance Criteria
- [x] Signup, login, logout, session persistence, and route guards manually tested.
- [x] `profiles` trigger populates rows for new auth users.
- [x] `typecheck`, `lint`, and `next build` pass.
- [ ] Replace literal values in `.env.example` with empty/placeholder strings.

---

## Phase 2: Circles, Invitations, Roles & Permissions

| Requirement | Status | Source Files / Migrations | Notes |
| --- | --- | --- | --- |
| Dashboard listing owned & joined circles with member counts | Implemented (cover collages untested) | `src/app/dashboard/page.tsx`, `supabase/migrations/202612270002_circle_management.sql` (`public.get_circle_member_counts`) | Core listing tested; recent featured spread / 4-photo cover collages & `"Videos inside"` state are **untested live**. |
| Create circle & atomic owner membership | Implemented | `src/app/circles/new/page.tsx`, `src/features/circles/circle-form.tsx`, `src/features/circles/actions.ts` (`createCircleAction`), `202612270002` (`public.create_circle`) | Direct table writes revoked; RPC enforces validation & auth. |
| Edit & delete circle (owner only) | Implemented (confirm modal untested) | `src/app/circles/[circleId]/page.tsx`, `src/features/circles/actions.ts` (`updateCircleAction`, `deleteCircleAction`), `src/components/shared/confirm-action-button.tsx`, `202612270002` (`update_circle`, `delete_circle`) | `deleteCircleAction` removes Storage objects in batches of 100 before calling `delete_circle`. New `ConfirmActionButton` dialog is **untested live**. |
| Member listing & owner member removal | Implemented (confirm modal untested) | `src/app/circles/[circleId]/page.tsx`, `src/features/circles/actions.ts` (`removeCircleMemberAction`), `202612270002` (`remove_circle_member`) | Owner cannot be removed by RPC. New `ConfirmActionButton` dialog is **untested live**. |
| Private invitation links (hashed tokens, expiry, revoke) | Implemented | `src/features/circles/invitation-manager.tsx`, `src/features/circles/actions.ts`, `202612270002`, `202612270003_fix_invitation_listing.sql` (`public.list_circle_invitations`) | Tested after migration `003` fixed `private.is_circle_owner` reference. |
| Invitation preview with expiry timestamp | Implemented but untested | `src/app/join/[token]/page.tsx`, `202612270004_invitation_preview_expiry.sql` (`public.get_circle_invitation_details`) | Code falls back to `get_circle_invitation` on `PGRST202`. **Unknown if migration `004` is applied.** |
| Invitation acceptance & auth redirect preservation | Implemented | `src/app/join/[token]/page.tsx`, `src/features/circles/join-circle-entry.tsx`, `src/features/circles/actions.ts` (`acceptCircleInvitationAction`), `202612270002` (`accept_circle_invitation`) | `FOR UPDATE` row lock validates active/unrevoked/unexpired token. Updated `JoinCircleEntry` popover is **untested live**. |
| RLS isolation (members, owners, non-members, peers) | Implemented | `202612270001`, `202612270002` (`private.is_circle_member`, `private.is_circle_owner`, `private.is_circle_peer`) | Direct client mutations revoked on `circles`, `circle_members`, `invitations`. |
| QR code invitations | Missing | — | Deferred enhancement (no QR library installed). |

### Phase 2 Acceptance Criteria
- [x] Circle creation, invite generation/revocation/expiry, joining, and owner/member permissions tested with 2 accounts.
- [ ] Confirm in Supabase SQL Editor whether migration `202612270004_invitation_preview_expiry.sql` is applied.
- [ ] Manually test new `ConfirmActionButton` dialogs on **Delete circle**, **Remove** member, and **Revoke** link.
- [ ] Manually test redesigned `JoinCircleEntry` popover on mobile viewport (no left-edge clipping) and new dashboard single/multi-circle layouts.

---

## Phase 3: Media Uploads

Relevant migrations: `supabase/migrations/202612270005_media_uploads.sql`, `supabase/migrations/202612270006_fix_tus_upload_policy.sql` (**unknown if `006` is applied**).
Relevant files: `src/features/media/actions.ts`, `src/features/media/media-uploader.tsx`, `src/features/media/upload-drawer.tsx`, `src/features/media/file-signatures.ts`, `src/features/media/schemas.ts`, `src/features/media/validate-file.ts`.

| Requirement | Status | Source Files / RPCs / Migrations | Notes |
| --- | --- | --- | --- |
| Multiple image & video uploads (up to 20 files, concurrency 3) | Partially verified / Implemented but untested | `media-uploader.tsx`, `schemas.ts`, `reserve_media_upload` (`202612270005`) | Single PNG succeeded (`completeMediaUpload(...) in 2993ms`). **Multi-file batches and video uploads (`mp4`, `mov`, `webm`) are untested live.** |
| Desktop drag-and-drop | Implemented | `media-uploader.tsx` (`onDragOver`, `onDragLeave`, `onDrop`) | Manually verified by user. |
| Mobile file selection | Implemented | `media-uploader.tsx` (`<input type="file" multiple accept={ACCEPTED_FILES}>`), `src/features/media/uuid.ts` | Mobile upload manually verified by user after adding `crypto.getRandomValues` UUID v4 fallback (`uuid.ts`) and `allowedDevOrigins` for LAN dev. |
| Upload progress (per-file & overall) | Implemented (partially verified) | `media-uploader.tsx` (`onProgress`, progress bars) | Verified for single PNG reaching 100% after verification hang fix; multi-file aggregate progress untested. |
| Cancellation | Implemented but untested | `media-uploader.tsx` (`cancelUpload`), `actions.ts` (`failMediaUpload`), `fail_media_upload` (`202612270005`) | Aborts TUS, deletes Storage object, marks reservation `'failed'`. Note: no cancel control once item enters `"finishing"` (server verification). |
| Retry & resumable uploads (TUS 6 MiB chunks) | Implemented but untested | `media-uploader.tsx` (`runTusUpload`, `localStorage` identity, `retryDelays`), `202612270005`, `202612270006` | **Potential bug to test:** `reserve_media_upload` and `complete_media_upload` in `202612270005` check `object_row.metadata ->> 'size'` (not `coalesce(contentLength, size)`), whereas the Storage INSERT policy checks `coalesce(metadata ->> 'contentLength', metadata ->> 'size')`. Verify with a > 6 MiB video interrupted mid-upload! |
| File type & size validation (client + server magic bytes) | Implemented but untested | `validate-file.ts`, `file-signatures.ts`, `schemas.ts`, `actions.ts` (`completeMediaUpload` prefix check + `fileTypeFromBuffer`), `202612270005` SQL constraints | Images ≤ 20 MiB, videos ≤ 100 MiB, batch ≤ 20. Renamed-file rejection, oversized rejection, and magic-byte mismatch cleanup are **untested live**. Not a malware scan. |
| Storage quota handling (1 GiB default) | Implemented but untested | `202612270005` (`private.media_storage_limits`, advisory lock `735104321`, `media_usage_for_circle`, `get_circle_media_usage`, error `53100`) | UI renders usage bar. Exhausting `max_total_bytes` has **not** been tested live. |
| Upload completion & gallery refresh | Implemented (partially verified) | `actions.ts` (`completeMediaUpload`, `revalidatePath`), `media-uploader.tsx` (`router.refresh()`), `202612270005` (`complete_media_upload`) | Verification hang fixed (`reader.releaseLock()` + `controller.abort()` + 15s timeout). Single PNG verified completed & visible in initial gallery; refresh with new editorial Journal & Dashboard cover collages is **untested live**. |
| Upload drawer integration (`UploadDrawer`) | Implemented but untested | `src/features/media/upload-drawer.tsx` | Recessed ribbon with smooth `grid-rows` reveal, `inert`, and `Escape` close. |

### Known Phase 3 Bugs / Blockers / Unverified Risks
1. **Migration `006` application status unknown** — confirm in Supabase SQL Editor whether `202612270006_fix_tus_upload_policy.sql` is applied.
2. **Metadata key consistency risk (`size` vs `contentLength`)** — `reserve_media_upload` (`object_ready`) and `complete_media_upload` check `object_row.metadata ->> 'size'`, which worked for a single PNG but should be tested with a > 6 MiB resumable TUS video upload.
3. **Duplicated statements in `202612270005`** — harmless idempotent `revoke`/`grant` lines at bottom of file. Do not edit applied migration.
4. **No live verification matrix yet** — video > 6 MiB, interrupted TUS resume, cancel mid-upload, invalid/renamed file, quota exceeded, non-member forgery attempt, and mobile device selection remain unverified.

### Phase 3 Acceptance Criteria
- [ ] Confirm migration `006` status in live Supabase.
- [ ] Upload multiple photos (JPEG, PNG, WebP) and a video > 6 MiB simultaneously; verify progress, completion, DB rows (`upload_status = 'completed'`), and immediate Journal + Dashboard refresh.
- [ ] Verify desktop drag-and-drop and real mobile file picker (including graceful handling of HEIC).
- [ ] Test cancellation mid-upload (object deleted, row marked `'failed'`, retryable).
- [ ] Test network interruption + TUS resume on a > 6 MiB video.
- [ ] Test renamed `.txt` → `.png`, oversized file, and 21-file batch rejection.
- [ ] Test quota exhaustion (`53100`) and non-member Storage/RPC rejection (`42501`).

---

## Phase 4: Shared Gallery & Media Management

Relevant files: `src/app/circles/[circleId]/page.tsx`, `src/features/media/shared-gallery.tsx`, `src/features/media/gallery-viewer.tsx`, `src/features/media/gallery-image.tsx`, `src/app/dashboard/page.tsx`.
Relevant migrations: `202612270005_media_uploads.sql`.

| Requirement | Status | Source Files / Policies | Notes |
| --- | --- | --- | --- |
| Private gallery (RLS + signed URLs only) | Implemented (partially verified) | `circles/[circleId]/page.tsx` (`createSignedUrls`, 3600s TTL), `202612270005` RLS on `public.media` and `storage.objects` | Initial gallery verified live for owner; non-owner member access & non-member blocking remain **untested live**. |
| Original-quality image display (no cropping) | Implemented but untested | `shared-gallery.tsx`, `gallery-viewer.tsx` (compact 2/3/4/5-col uncropped grid), `gallery-image.tsx` | Responsive `grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 items-start` with exact `aspectRatio` reservation and strict left-to-right order. Awaiting live test with mixed orientations. |
| Original file downloads | Implemented but untested | `src/features/media/actions.ts` (`getOriginalDownloadUrlAction`, `sanitizeDownloadFilename`), `src/features/media/schemas.ts` (`OriginalDownloadUrlResult`), `src/features/media/gallery-viewer.tsx` | Automated checks passed (`typecheck`, `lint`, `build`). Direct Supabase Storage downloads for both images and videos using authenticated SSR client + `public.media` SELECT RLS, 60-second signed URL with `{ download: safeFilename }` on private `circle-media` bucket, temporary anchor click (no new tab, no Blob proxy), loading/disabled state, mobile `aria-label`, and inline error/retry. **Manual desktop & mobile testing (iOS Safari / Android Chrome) still pending.** |
| Lightbox and navigation | Implemented but untested | `gallery-viewer.tsx` | Full-screen dark backdrop, directional transitions, `ArrowLeft`/`ArrowRight`/`Home`/`End`/`Escape`, focus trap, focus return, touch swipe (`48px`), native `<video controls>`, and clickable bottom filmstrip. |
| Responsive layouts (mobile, tablet, desktop) | Implemented but untested | `dashboard/page.tsx`, `circles/[circleId]/page.tsx`, `gallery-viewer.tsx`, `globals.css` | Needs live visual verification on phone, tablet, laptop, and wide desktop viewports. |
| Lazy loading & smooth image loading | Implemented but untested | `gallery-image.tsx` (`loading="eager"` for opening row / first 4, `"lazy"` thereafter, `decoding="async"`, `.sc-loading-surface` shimmer + `.sc-photo-in` fade) | Needs browser network-throttle check. |
| **Member attribution** (show who uploaded each item) | **Implemented but untested** | `circles/[circleId]/page.tsx` (`uploader_id` mapped via `profilesById`), `shared-gallery.tsx`, `gallery-viewer.tsx` | Shows `Uploaded by <username> · <date>` under each card and full date/time + uploader in the lightbox. Falls back to `"Former member"` when profile is absent/unreadable. No email or UUID exposed. |
| **Custom image ordering (Recent / Custom + drag-and-drop)** | **Implemented (migration not applied; untested live)** | `supabase/migrations/202612280002_gallery_ordering.sql` (`display_order` column + `save_circle_media_order` RPC), `src/features/media/schemas.ts` (`mediaOrderSchema`), `src/features/media/actions.ts` (`saveMediaOrderAction`), `gallery-viewer.tsx`, `shared-gallery.tsx`, `circles/[circleId]/page.tsx` | Owner-only drag-and-drop + keyboard/mobile arrow reordering with Save/Cancel, unsaved indicator, and persistent `Recent` / `Custom` toggle. Graceful `42703` fallback before migration is applied. **Awaiting SQL migration application and live testing.** |
| **Owner-controlled media deletion (MVP requirement)** | **Implemented (migration not applied; untested live)** | `supabase/migrations/202612280001_media_deletion.sql` (`delete_circle_media` RPC + tightened `storage.objects` DELETE policy), `src/features/media/actions.ts` (`deleteMediaAction`), `src/app/circles/[circleId]/page.tsx` (`canDelete={isOwner}`), `src/features/media/shared-gallery.tsx`, `src/features/media/gallery-viewer.tsx` | Removes Storage object first (while `public.media` row exists for RLS), then invokes owner-only `delete_circle_media` RPC (`FOR UPDATE`, completed-only, clears `cover_media_id`, rejects `55000` if Storage object remains). Confirmation dialog with loading/error states keeps lightbox open on failure. **Awaiting SQL migration application and live owner/member testing.** |
| **Realtime updates** (auto-refresh when another member uploads/deletes) | **Missing** | — | Zero Supabase Realtime subscriptions exist. Gallery currently only refreshes for the uploader via `revalidatePath` + `router.refresh()`. |
| Pagination beyond 100 items | Missing | `circles/[circleId]/page.tsx` (`GALLERY_MEDIA_LIMIT = 100`) | Hard-capped at 100 newest completed items with `"Showing 100 of Y"` text but no load-more control. |
| Circle cover selection UI | Missing | `public.circles.cover_media_id` exists in `202612270001` | Unused; dashboard auto-picks up to 4 most recent completed images. |

### Safe Design Specification: Owner-Controlled Media Deletion (MVP)

To implement deletion **without** weakening RLS, exposing a service-role key, or leaving orphaned DB rows/Storage objects:

1. **Authorization rule:** Only the **circle owner** (`private.is_circle_owner(circle_id)`) may delete completed media. (Check whether migration `202612270005`'s `storage.objects` DELETE policy—which currently allows `uploader_id = auth.uid() OR is_circle_owner(circle_id)`—should be tightened in a **new forward-only migration** so uploaders can only delete `'uploading'`/`'failed'` objects during upload cancellation/cleanup, while `'completed'` objects require `private.is_circle_owner(media_row.circle_id)`.)
2. **New forward-only migration** (`supabase/migrations/20261228XXXX_media_deletion.sql` — do **not** edit `005`):
   - Tightened `storage.objects` DELETE policy on `circle-media` (owner-only for `'completed'`, uploader-or-owner for `'uploading'`/`'failed'`).
   - New `SECURITY DEFINER` RPC `public.delete_circle_media(p_media_id uuid) returns uuid` (`set search_path = ''`, revoked from `public`/`anon`, granted to `authenticated`):
     - Require `auth.uid() is not null`.
     - Lock `public.media` row `FOR UPDATE`.
     - Verify `found` and `private.is_circle_owner(media_row.circle_id)` (else raise `42501`).
     - Verify `not exists` in `storage.objects` for `(bucket_id = 'circle-media' and name = media_row.storage_path)` (else raise `55000` so a DB row can never be deleted while the Storage object remains orphaned!).
     - Clear `public.circles.cover_media_id` if it references `p_media_id`.
     - `delete from public.media where id = p_media_id;` and return `media_row.circle_id`.
3. **Server Action (`deleteMediaAction` in `src/features/media/actions.ts`):**
   - Validate `mediaId` with `mediaIdSchema`.
   - Verify authenticated user and load `id, circle_id, storage_path` from `public.media`.
   - Verify circle ownership server-side (re-enforced by RLS & RPC).
   - **Step 1:** Remove the Storage object via authenticated `supabase.storage.from("circle-media").remove([storage_path])` (succeeds only if owner per RLS, and **must** run while the `public.media` row still exists because the Storage DELETE policy joins against `public.media`!).
   - **Step 2:** Call `supabase.rpc("delete_circle_media", { p_media_id })`.
   - **Failure handling:**
     - If Storage removal fails → abort before calling RPC, keep DB row intact, return clear error (no misleading UI removal).
     - If Storage removal succeeded but RPC fails → surface explicit retry error (retrying deletion can safely proceed when Storage object is already gone).
   - Call `revalidatePath(\`/circles/${circleId}\`)` and `revalidatePath("/dashboard")`.
4. **UI (`GalleryViewer` + `ConfirmActionButton`):**
   - Pass `canDelete={isOwner}` from `CircleDetailPage` → `SharedGallery` → `GalleryViewer`.
   - Render delete button **only for owners** inside the lightbox header (and optionally hover menu), wrapped in `ConfirmActionButton` (`role="alertdialog"`, focus trap, `Escape`, warning that deletion is permanent and frees quota).
   - Close lightbox / refresh cleanly only after the Server Action returns `{ success: true }`. Show inline error on failure.
   - Update quota automatically via server revalidation (`get_circle_media_usage` only sums existing rows).

### Phase 4 Acceptance Criteria
- [ ] Non-owner members and non-members cannot delete media (UI hidden + Storage DELETE & RPC reject `42501`).
- [ ] Owner deletes a photo/video via confirmation dialog; both `storage.objects` and `public.media` rows are removed, quota updates, and dashboard cover collage updates.
- [ ] Uploader attribution displays accurately on gallery/lightbox (graceful fallback for former members).
- [ ] **Original** triggers a real file download with original filename (`Content-Disposition: attachment`) and preserves original bytes.
- [ ] Gallery updates automatically via Supabase Realtime when another member uploads/deletes (with clean channel teardown on unmount).
- [ ] Pagination/load-more handles circles with > 100 items.
- [ ] Mixed portrait, landscape, square, panoramic, and video items verified live across mobile, tablet, and desktop.

---

## Orbital Dashboard Redesign (`feature/orbital-dashboard` — Not Yet Merged to `main`)

Baseline commit `e453ccb` on `main` preserves the prior dashboard. All four implementation phases passed `npm run typecheck`, `npm run lint`, and `npm run build` plus a read-only final audit (zero Critical, High, or Medium findings).

| Phase | Scope | Status | Key Files |
| --- | --- | --- | --- |
| **Phase A** | Scoped terracotta tokens, orbital/drawer CSS keyframes with `prefers-reduced-motion`, authenticated dashboard data layer (per-circle covers/counts, bounded concurrency `4`, 24-circle cap, explicit omitted/failed/signingFailed IDs, derived activity) | Implemented but untested | `src/app/globals.css`, `src/features/dashboard/data.ts` |
| **Phase B** | Fixed desktop sidebar (`256px` / `240px`), sticky `320px` right rail slot (`xl+`), stacked laptop activity slot (`lg`), compact mobile/tablet top bar + accessible slide-out drawer, updated loading skeleton | Implemented but untested | `src/features/dashboard/dashboard-shell.tsx`, `src/features/dashboard/dashboard-sidebar.tsx`, `src/app/dashboard/loading.tsx`, `src/app/dashboard/page.tsx` |
| **Phase C** | Pure CSS 3D orbital hero (real counts, reused `heroPlateUrls`, print-mat fallbacks, fine-pointer parallax), 5-state `CircleCover`, `CircleCard`, `CirclesSection` | Implemented but untested | `src/features/dashboard/orbital-hero.tsx`, `src/features/dashboard/circle-cover.tsx`, `src/features/dashboard/circle-card.tsx`, `src/features/dashboard/circles-section.tsx`, `src/app/dashboard/page.tsx` |
| **Phase D** | Genuine server-rendered recent activity timeline (`media_uploaded`, `member_joined`, `circle_created`), deterministic server relative timestamps, distinct empty/partial/total-failure states, incomplete-history disclosure | Implemented but untested | `src/features/dashboard/recent-activity-panel.tsx`, `src/features/dashboard/dashboard-shell.tsx`, `src/app/dashboard/page.tsx`, `src/app/dashboard/loading.tsx` |

### Orbital Dashboard Manual Verification Checklist (Pending)
- [ ] Desktop (`1440px`, `1920px`): fixed sidebar scroll behavior, sticky right activity rail, orbital hero 3D rings/parallax, `AccountMenu` & `JoinCircleEntry` popover positioning.
- [ ] Laptop (`1024px–1279px`): sidebar + main column + 2-column activity section below main.
- [ ] Tablet (`768px`) & mobile (`390px`): compact top bar, stacked hero strip without text overlap, zero horizontal overflow, comfortable touch targets.
- [ ] Drawer keyboard/focus behavior: initial focus on close button, `Tab`/`Shift+Tab` trap, `Escape`/scrim/close focus return, link-click close, resize auto-close at `>= 1024px`.
- [ ] `prefers-reduced-motion: reduce`: disables orbital rotation, float, parallax, drawer slide, and loading pulse.
- [ ] Circle preview edge cases: 0 circles, 1 circle, 2 circles, 3+ circles, video-only circle (`"Videos inside"`), HEIC/broken-image fallback, and honest unavailable/omitted states.
- [ ] Real activity events & actor labels: `media_uploaded`, `member_joined`, `circle_created`, `"You"` vs `"Former member"`, relative timestamps + absolute `<time title>` tooltips, empty vs. partial/error states.
- [ ] Signed-out access to `/dashboard` redirects cleanly to `/login`.
- [ ] Existing navigation into `/circles/[circleId]`, `/circles/new`, and `/join/[token]` (plus gallery, upload, ordering, deletion, and original download) remains unaffected.

### Optional Low-Priority Audit Polish
1. Remove unused `hideOnMobile` property from `PlateSlot` in `src/features/dashboard/orbital-hero.tsx`.
2. Add a quiet inline notice when individual media-count queries fail (`mediaCountsResult.data.failedCircleIds.length > 0`) in `src/features/dashboard/circles-section.tsx` (failed counts are already safely hidden rather than shown as `0`).
3. Consolidate the two responsive `JoinCircleEntry` mounts (desktop utility bar in `dashboard-shell.tsx` and `< lg` hero slot in `orbital-hero.tsx`) into a single instance if desired.

### Deferred Consideration
- **Cover preview image size:** Dashboard cover mosaics and orbital plates currently reuse full-resolution original signed URLs (not a new security finding; private bucket and RLS remain intact). Generating dedicated thumbnails or enabling image transformations can be evaluated separately if bandwidth warrants it.

---

## Phase 5: Testing, Deployment & PWA

| Requirement | Status | Source Files / Config | Notes |
| --- | --- | --- | --- |
| Automated unit/integration tests | Missing | `package.json` | No test framework (`vitest`, `jest`, etc.) or test files exist yet. |
| Automated E2E tests | Missing | — | No Playwright/Cypress setup. |
| Security & RLS test checklist | Partially implemented | `README.md` (manual steps) | Written steps exist, not yet fully executed or automated. |
| Production deployment setup & env validation | Missing / unverified | `next.config.ts` | No deployment config, custom error/not-found polish, or verified production origin (`NEXT_PUBLIC_SITE_URL`, Supabase auth redirect allowlist). |
| PWA manifest & app icons | Missing | `public/` (only default Next/Vercel SVGs) | No `src/app/manifest.ts` or brand icons (`192×192`, `512×512`, `apple-touch-icon`). |
| Service worker / offline shell | Missing | — | Not implemented (ensure private signed URLs and auth responses are **never** cached in a shared service worker cache!). |

### Phase 5 Acceptance Criteria
- [ ] Core unit tests (Zod schemas, `file-signatures`, `getSafeRedirectPath`, `buildEditorialRows`) and key E2E flows pass.
- [ ] Full manual multi-account security matrix passes (auth, invitations, uploads, deletion, RLS isolation).
- [ ] Production build deployed with `NEXT_PUBLIC_SITE_URL`, Supabase Auth callback URLs, and sanitized `.env.example`.
- [ ] Installable PWA manifest + brand icons + safe offline fallback (no caching of private media or session tokens).

---

## Phase 6: Future Intelligence & Enhancements

All items below are intentionally **Missing / Deferred** (must remain free-tier friendly and opt-in; no assumed facial recognition):

- Reactions and comments on media items.
- Albums / sub-collections and favorites.
- Timeline / date-based browsing and search by uploader or date.
- ZIP downloads for batches or whole circles.
- Temporary vs permanent circles.
- Duplicate detection (e.g., content hash).
- Opt-in AI categorization, natural-language search, and trip highlights/recaps.

---

## Recommended Implementation Order

1. **Owner-controlled media deletion (Phase 4 MVP blocker)** — forward-only SQL migration + `deleteMediaAction` + `ConfirmActionButton` inside lightbox.
2. **Phase 3 live verification matrix** — confirm migration `006` (and `004`), test multi-file, video > 6 MiB, TUS resume, cancel, invalid files, quota limit, mobile picker, and non-member rejection. (Fix `metadata ->> 'size'` vs `contentLength` in a forward-only migration if video tests surface it.)
3. **Manual verification of member attribution & original downloads (Phase 4)** — code implemented and static checks passed; verify uploader names (incl. `"Former member"` fallback) and original-file downloads (images & videos, preserved filename/extension, error/retry, mobile `aria-label`) on desktop and mobile devices.
4. **Gallery pagination & Supabase Realtime updates (Phase 4)** — load-more beyond 100 items and authenticated `postgres_changes` listener refreshing `/circles/[circleId]` cleanly.
5. **Repo hygiene & Phase 5 foundations** — sanitize `.env.example`, update `README.md`, add lightweight unit tests (`vitest`), deploy to free tier, and add PWA manifest/icons (no caching of private media).
6. **Phase 6 enhancements** — only after Phases 1–5 are verified complete.
