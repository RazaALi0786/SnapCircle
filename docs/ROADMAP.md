# SnapCircle roadmap

Planning baseline as of 30 December 2026. See [checkpoint evidence](PROJECT_CONTEXT.md#checkpoint-evidence)
for the exact commits, staging report and build results. The priorities below
are recommendations. No live database changes are implied.

## Delivered in the integration branch

- [x] Email authentication, recovery, profile editing and avatars.
- [x] Private circles, membership, expiring invitations, owner settings and circle avatars.
- [x] Resumable uploads, quota reservations, deferred usage loading and original downloads.
- [x] Paginated journal, lightbox, custom ordering and owner deletion controls.
- [x] Orbital dashboard, batched summaries, custom-first covers and activity.
- [x] Derivative generation and recovery endpoints, a dedicated keepalive RPC and Vercel cron configuration.
- [x] Shared [agent instructions](../AGENTS.md) and a pushed integration checkpoint.

These entries describe implemented scope. The user confirmed general staging
operation. Detailed runtime coverage remains open below.

## P0 Security and data integrity

### 1. Enforce trusted upload completion

- [ ] Review [media actions](../src/features/media/actions.ts) together with
      `complete_media_upload` and its grants. Authenticated callers can invoke the
      RPC directly. Its metadata checks do not prove server byte inspection ran.
- [ ] Establish a trusted completion decision for every path. Preserve ownership,
      membership, reservation expiry, size, MIME, quota and retry semantics.
- [ ] Verify invalid or mismatched content cannot become completed media, and
      valid TUS uploads still finish. Include both Storage size metadata variants.

### 2. Make deletion and replacement consistent

- [ ] Trace single-item and whole-circle deletion across originals, thumbnails,
      previews, avatar objects, metadata, cover references and quota. Current removal
      paths collect original media paths and can leave derivatives behind.
- [ ] Define recovery for Storage success followed by database failure, partial
      batches, concurrent processing and retries. Check circles larger than a single
      query page. Verify no active object is removed and no private orphan remains.
- [ ] Test profile and circle avatar replacement during concurrent edits, deletion,
      a lost RPC response, missing admin configuration and failed cleanup. Confirm
      the active path before removing an object after an ambiguous result.

### 3. Reconcile migrations per environment

- [ ] Compare the [17 tracked migrations](PROJECT_CONTEXT.md#database-history)
      with the target ledger and effective functions, grants, triggers, bucket
      settings and policies. Record environment, date, evidence and discrepancies.
- [ ] Verify invitation expiry, TUS insertion, owner deletion, ordering fixes,
      both avatar systems, derivative claims, profile creation and keepalive.
- [ ] Confirm the deployed dashboard RPC honors custom order. Reconcile the
      reported avatar and summary migrations with the current schema and later RPC changes.
      Propose forward-only corrections for confirmed gaps. Obtain approval before SQL.

## P1 Reliability and scale

- [ ] **Gallery ordering.** The schema and ordering RPC cap submissions at 200 IDs.
      Decide how larger galleries should work. Prevent users from arranging a set
      that cannot be saved. Keep client, action and RPC limits consistent.
- [ ] **Order after save.** Test the refreshed first page against a full saved
      ID list. Preserve the saved sequence through stale responses without hiding
      real uploads or deletions. Check page loss, flicker and concurrent mutations.
- [ ] **Cursor consistency.** Align client and PostgreSQL tie-breakers, timestamp
      precision and null order. Check for gaps or duplicates when switching modes.
- [x] **Derivative delivery.** Use ready thumbnails for tiles and previews for
      viewing. Keep original downloads available during processing or failure.
- [ ] **Delivery verification.** Measure real mobile traffic on an approved
      deployment. Exercise expired links, revoked access and new upload outcomes.
- [ ] **Recovery scheduling.** Establish whether an external worker already
      runs. Verify stale-claim recovery, bounded retries and exhausted jobs before
      adding any schedule. Confirm keepalive execution independently from worker runs.
- [ ] **Dashboard scaling.** Verify totals and visibility beyond the 24-circle
      preview cap, missing-RPC fallback, partial signing failures and large result
      sets. Distinguish unknown counts from zero. Measure query cost before tuning.
- [ ] **Documentation drift.** The README now records the locked runtime floor.
      Confirm actual local, CI and Vercel runtime choices at the next release and
      update setup guidance when the lockfile or deployment changes.

## Verification still needed

Use disposable fixtures and approved environments. Record the commit, environment
and result for each scenario. Begin with the [smoke test](../README.md#quick-smoke-test).

| Area          | Cases to cover                                                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity      | Confirmation, expired recovery, session refresh, sign-out and invitation redirect preservation                                                                                        |
| Authorization | Owner, member, unrelated user, removed member and anonymous access across UI, RPC and private Storage. Check expired/revoked invites, new URL issuance and old URL expiry separately. |
| Uploads       | Multi-file batches, video over 6 MiB, mobile selection, interrupted resume, cancel, retry, quota exhaustion, unsupported codecs and rename/type mismatch                              |
| Gallery       | 0, 1, 23, 24, 25, 48, 49, 199, 200 and 201 items. Include equal timestamps, mixed null orders, refreshed signed links and original filenames.                                         |
| Dashboard     | 0, 1, 24, 25 and 50 circles including empty, video-only and mixed ownership cases                                                                                                     |
| UI            | Phone, tablet and desktop, keyboard-only and touch input, focus restoration, screen reader labels, zoom, reduced motion and error states                                              |
| Operations    | Production build in a compatible environment, authenticated job rejection/acceptance, execution records, storage retention and free-tier usage                                        |

## Onboarding and test automation

- [ ] Confirm Codex and Antigravity both read the shared instructions. At each
      handoff name the writer, branch, base commit, owned files and shared contracts.
- [ ] Before concurrent edits, confirm approved isolated checkouts, distinct
      branches and dev ports, and coordinate migration identifiers and integration order.
- [ ] Verify a fresh checkout with the lockfile and a build environment allowing
      local Turbopack worker connections. Record baseline failures separately.
- [ ] Establish regression tests for authorization, completion and deletion first,
      then cursor sorting, save reconciliation, avatar cleanup and aggregate counts.
      Add browser smoke tests and CI checks after selecting tooling. No npm test script yet.

## P2 Product proposals

- [ ] Account management beyond recovery and profile editing. Scope authenticated
      password/email changes, session controls, export and account deletion with
      reauthentication, circle ownership transfer and a retention policy.
- [ ] Refine mobile upload feedback, large-gallery navigation and accessible
      reorder controls. Evaluate cover selection, invitation QR codes and live updates.
- [ ] Assess an installable PWA with a safe offline shell excluding private media
      and session data. Evaluate favorites, albums, comments, reactions, search,
      timelines, batch downloads, temporary circles and duplicate detection separately.
- [ ] Defer AI categorization and trip recaps pending an opt-in privacy and
      cost review. No assumed facial recognition or external processing permission.
