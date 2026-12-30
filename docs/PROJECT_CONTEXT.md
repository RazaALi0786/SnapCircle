# SnapCircle project context

Use this guide to trace a request from the UI to Supabase. See the
[README](../README.md) for setup, the [UI guide](UI_WIREFRAME.md) for interaction
details and the [roadmap](ROADMAP.md) for unresolved risks.

## Checkpoint evidence

Recorded on 30 December 2026.

| Scope             | Evidence                                                                                                                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Integration       | `09a404c` combined circle avatars, dashboard batching, paginated galleries, ordering changes and profile image optimization. The push to `feature/orbital-dashboard` was verified.                               |
| Staging           | The user confirmed Vercel deployed `09a404c` and the staging application worked in manual use. Individual flows and authorization cases were not enumerated.                                                     |
| Static checks     | Both agents passed TypeScript and ESLint for the integration checkpoint. Antigravity reported a successful production build. Codex's build stopped at a Turbopack worker loopback TCP permission error (EACCES). |
| Shared workflow   | `5bca2eb` added the shared [engineering instructions](../AGENTS.md) and was pushed. Protected `main` remained at `e453ccb`. No separate deployment claim for this documentation change.                          |
| Database and jobs | No live schema, policy, bucket, migration ledger or scheduled execution was inspected during synchronization. Staging success alone cannot establish these details.                                              |

## Request boundaries

Next.js App Router and Supabase form the application backend. React Server
Components load authenticated views. Client Components own interactive state,
Server Actions handle mutations and follow-up reads, and route handlers handle
Auth callbacks, binary uploads and jobs. Next.js uses Turbopack, Cache Components
and partial prefetching. Keep per-user reads and signed URLs request-scoped.

| Start here                              | Responsibility                                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [App routes](../src/app)                | Public landing, auth, dashboard, profile, new circle, circle detail, invitation and API routes |
| [Feature modules](../src/features)      | Domain schemas, actions, data loaders and interactive components                               |
| [Supabase clients](../src/lib/supabase) | Browser Auth and TUS, cookie-backed server reads, isolated server-only admin access            |
| [Image utilities](../src/lib/images)    | Sharp decoding limits, avatar optimization, derivatives and processing state                   |
| [SQL history](../supabase/migrations)   | PostgreSQL schema, row level security (RLS), grants, Storage policies and RPCs                 |

## Identity, recovery and invitations

- `/signup` passes username metadata to Supabase. The hardened new-user trigger
  creates `profiles`. Use the stored profile username for display. `/profile`
  edits the username and avatar. `/login` uses email and password.
- [Proxy](../src/proxy.ts) refreshes cookie-backed auth. Protected server code
  verifies identity with `getUser()`. The [callback](../src/app/auth/callback/route.ts)
  exchanges an authorization code or verifies a token hash and type. The
  [redirect helper](../src/features/auth/redirect.ts) accepts same-origin paths
  and falls back to `/dashboard`.
- `/forgot-password` requests a recovery email with a callback targeting
  `/reset-password`. The reset form updates the password, then signs out the
  temporary session. Invalid or expired recovery has a retry path.
- Circle creation adds owner membership atomically. Owners can issue, list and
  revoke expiring links. The database stores token hashes. `/join/[token]`
  preserves the destination through sign-in, previews the invitation and
  accepts it through an RPC. An older preview RPC can omit expiry information.

## Authorization and private objects

The following describes repository policy intent. Effective live permissions
depend on deployed grants, RLS policies and functions.

- Users read their own profile and those of circle peers. Profile changes are
  self-scoped. Circle rows and membership lists are restricted to authorized
  participants. Owners manage invitations, membership, settings and ordering.
- Direct client writes to circle, membership, invitation and media tables are
  restricted. PostgreSQL functions check identity, role and inputs. Helpers
  in `private` resolve ownership, membership and peer relationships.
- The authenticated client signs reads under Storage RLS. A signed URL grants
  temporary access until expiry, so test newly requested access separately
  from previously issued URLs after revocation.
- [Admin access](../src/lib/supabase/admin.ts) uses the service role on the
  server and can bypass RLS. Privileged paths include custom avatar storage
  and activation, cleanup, derivative processing and the keepalive RPC.
  Browser-facing handlers must establish authorization independently.
  [Origin checks](../src/lib/http/origin-check.ts) protect avatar uploads and
  the user-triggered derivative endpoint. Internal jobs require bearer auth.

| Private bucket    | Intended access and lifecycle                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profile-avatars` | User and circle peers can read the active custom image. The user can set a preset or clear it.                                                          |
| `circle-avatars`  | Owner and members can read the active custom image. Only the owner manages the circle avatar.                                                           |
| `circle-media`    | Members read completed originals and eligible ready derivatives. Uploaders can access their own active uploads. Completed media deletion is owner-only. |

Avatar state is none, preset or custom. The profile and circle upload routes
validate JPEG, PNG or WebP input up to 5 MiB, generate a metadata-stripped
256 × 256 WebP and use a new server-generated path. Restricted RPCs activate
custom paths. Replacement or removal may return an old path for cleanup.
Circle deletion attempts avatar cleanup after the database deletion.

## Uploads, processing and delivery

1. Opening the upload drawer first requests `get_circle_media_usage`, deferring
   quota reconciliation and locking. `reserve_media_upload` enforces quota
   independently. The default project limit is 1 GiB in `private.media_storage_limits`.
2. [Uploader](../src/features/media/media-uploader.tsx) accepts up to 20 files,
   three concurrent transfers and 6 MiB TUS chunks. Images up to 20 MiB include
   JPEG, PNG, WebP and HEIC. Videos up to 100 MiB include MP4, MOV and WebM.
   Storage insertion requires an authorized reservation and matching metadata.
3. [Media actions](../src/features/media/actions.ts) inspect a bounded prefix
   before `complete_media_upload`. Signature checks do not scan for malware.
   The direct RPC checks uploader, membership, state, size and MIME metadata.
   The trusted completion boundary needs review. Failure uses `fail_media_upload`.
4. The uploader triggers `POST /api/media/[mediaId]/derivatives` independently
   of upload success. The route checks access and completed image state.
   The processor claims work, reads the original and creates WebP thumbnails
   and previews with maximum edges of 480 and 1600 px. Claim tokens guard
   completion and failure updates. HEIC decoding depends on codec support.
   The uploader observes the response for up to 60 seconds. Late responses
   share a follow-up gallery refresh. A preview error leaves the upload
   successful and shows a separate notice. Browsing never starts processing.
5. [Gallery loading](../src/features/media/gallery-data.ts) uses 24-item keyset
   pages. Recent sorts by creation time then ID descending. Custom sorts first
   by ascending display order with nulls last, then uses the same tie-breakers.
   The first query tries custom order. Missing ordering support falls back to
   recent. Signed gallery links last one hour. Original downloads request a
   separate 60-second attachment link with a sanitized filename.
6. Dashboard cards and hero share ready thumbnail URLs. Gallery pages batch
   sign ready thumbnails and previews plus video paths under authenticated
   Storage RLS. The filmstrip reuses thumbnails. Only the active image uses
   its preview, and only explicit playback mounts a video. Missing derivatives
   never trigger original image requests. An explicit original download stays
   available even without a preview.
7. On load errors the dashboard refreshes once per mount. The gallery renews
   each item and variant at most once per mount, rechecking authentication
   and reading completed metadata under membership RLS. Media deletion still
   removes the original before the database RPC. Cleanup remains open.

## Dashboard and jobs

[Dashboard data](../src/features/dashboard/data.ts) reads accessible circles,
then loads summaries, recent activity and circle avatars in parallel.
`get_dashboard_circle_summaries` uses SECURITY INVOKER and returns counts,
video presence and up to four image IDs per circle. The server resolves paths
in a batch and signs thumbnails for up to 24 circles. A missing RPC triggers
legacy queries with their own caps. The hero interleaves up to six images.
Activity combines uploads, joins and circle creation, capped at 12 entries.

- `GET /api/internal/keepalive` calls the service-role-only `keepalive_ping`
  RPC, which returns a constant without reading circle data. [Vercel configuration](../vercel.json)
  specifies `0 8 * * *` (08:00 UTC daily). Actual runs are unverified.
- `POST /api/internal/media-derivatives/process` recovers stale claims and
  processes queued work. This route has a separate secret and no schedule
  in the committed Vercel configuration. External invocation is unknown.

## Database history

All 17 migrations below are tracked. The dates identify filename groups.
Historical reports lack a current environment-specific reconciliation.

| Date prefix | Sequence and purpose                                                                                          | Earlier evidence                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `20261227`  | 0001 initial schema, 0002 circles, 0003 invitation listing, 0004 preview expiry, 0005 media, 0006 TUS policy  | Prior notes reported 0001–0003 and 0005 applied. 0004 and 0006 were uncertain.                         |
| `20261228`  | 0001 deletion, 0002 ordering, 0003 corrected ordering RPC, 0004 profile avatars                               | Earlier notes reported 0002 applied and 0001/0003 pending at that time. Recheck all four.              |
| `20261229`  | 0001 circle avatars, 0002 dashboard summaries, 0003 derivatives, 0004 claim-next RPC, 0005 custom cover order | 0001 and 0002 were reported applied before inclusion in `09a404c`. Live definitions remain unverified. |
| `20261230`  | 0001 harden profile creation, 0002 keepalive                                                                  | Committed. Live application unknown.                                                                   |

**Ordering matters.** `202612280003` corrects the earlier gallery ordering RPC.
`202612290005` replaces `202612290002` with custom-first cover selection.
Replaying the older summary function last can restore recent-only ordering.
Compare each target's history and actual definitions before proposing a
forward-only correction. See [the reconciliation checklist](ROADMAP.md#p0-security-and-data-integrity).
