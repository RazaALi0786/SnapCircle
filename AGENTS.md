<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# SnapCircle engineering instructions

These rules apply to Codex, Google Antigravity and other repository contributors.
Explicit restrictions in the current task always take precedence over standing
authorization. For read-only work, avoid writes, generated artifacts and Git
mutations unless the user expressly permits them.

## 1. Scope and context

- Confirm the requested outcome, allowed actions and acceptance criteria.
- Before editing, check the working directory, branch, HEAD, upstream and
  staged, unstaged and untracked changes. Identify who owns existing work.
- Read only task-relevant documentation and inspect the affected code,
  callers and migrations. Prefer targeted searches over repository-wide scans.
- Reuse context from unchanged files. Recheck when another agent has edited
  them or when a decision depends on their current contents.
- Treat dated notes as historical evidence. Verify assumptions against the
  current checkout and distinguish local state from remote or deployed state.
- Keep changes focused. Avoid unrelated refactors, formatting and upgrades.

## 2. Purpose and architecture

SnapCircle lets invited members share original photos and videos in private
circles. Protect privacy, original quality and reliable access on mobile and desktop.

- Use Next.js App Router, React and strict TypeScript. Follow the installed
  Next.js guides above for routing, proxy, caching, Suspense and Server Actions.
- Keep routes, pages and handlers in `src/app/`, feature UI and actions in
  `src/features/`, shared components in `src/components/` and utilities in `src/lib/`.
- Prefer Server Components for authenticated reads and Client Components for
  interactivity. Keep privileged imports and data behind server boundaries.
- Respect Cache Components and request-time data boundaries. Keep session
  refresh in `src/proxy.ts` and reuse the existing Supabase SSR clients.
- Reuse Zod schemas, TUS upload handling and Sharp image utilities.
  Follow existing naming, import and formatting conventions.
- Use npm and the lockfile. Check runtime requirements against dependencies.
  Review compatibility and obtain approval before changing framework versions
  or introducing a new service or major architectural dependency.

## 3. Security and authorization

- Never expose credentials, session or invitation tokens, or private signed
  URLs in logs, reports, fixtures or documentation. Use placeholders for
  configuration. Never commit secrets or environment files containing them.
- Validate untrusted input on the server. Verify identity and enforce the
  required ownership or membership for each resource and operation.
  UI visibility and client-supplied IDs are insufficient authorization.
- Preserve same-origin checks and authentication on sensitive endpoints.
  Keep development origin exceptions out of production and authenticate jobs.
- Never weaken or disable row level security (RLS) or broaden grants to fix
  access errors. Preserve private-by-default tables and Storage policies.
- Use authenticated Supabase clients under RLS by default. Restrict service-role
  access to narrowly scoped server operations with independent authorization.
- Prefer SECURITY INVOKER. For necessary SECURITY DEFINER functions, set a safe
  search path, qualify objects, restrict execution grants and validate inputs
  and caller permissions. Check direct RPC access as well as application calls.
- Keep private data out of shared caches. Never persist private media or
  session tokens in public or offline application caches.

## 4. Storage and media

- Keep `circle-media`, `profile-avatars` and `circle-avatars` private. Authorize
  access before issuing short-lived signed URLs. Use server-controlled paths.
- Validate file sizes, types, signatures, ownership and reservation state on
  trusted boundaries. Preserve quota enforcement, cancellation and retry.
- Preserve originals and original-quality downloads. Generate thumbnails
  and previews separately. Bound processing, retries and concurrent work.
- Account for originals, derivatives and avatars during replacement or
  deletion. Validate paths and scope cleanup to the authorized resource.
- Plan for partial failures across PostgreSQL and Storage. Confirm which
  object is active before cleanup if a mutation's outcome is uncertain.

## 5. Database migrations

- Create forward-only SQL in `supabase/migrations/`. Follow the existing
  timestamp convention and coordinate identifiers with other agents.
- Check migration order, dependencies, superseded functions, grants, RLS,
  compatibility with deployed code and potential data loss before changes.
- Never edit, rename or delete applied migrations. Correct them with a new
  migration. Never replay historical SQL blindly against a live database.
- Obtain explicit user approval before executing SQL or applying migrations.
  Confirm the target environment and approved scope first.
- Never commit an unapplied migration without explicit user approval.
  If application status is unknown, verify it or obtain explicit approval
  before including it. A file in Git does not establish live database state.
- Keep permissions to draft, apply, commit and deploy distinct. Report
  application evidence per environment and flag any unknowns.

## 6. Git and standing authorization

- Unless the current task restricts Git operations, commit and push completed,
  verified implementation steps to the designated branch. Do not ask again
  for routine actions already authorized. Confirm the target before pushing.
- Protect `main`. Never modify it, commit to it, merge into it or push to it
  without explicit user approval. If the target is unclear, clarify first.
- Routine Git authorization excludes unapplied migrations, destructive actions
  and shared-history rewrites. Each requires explicit user approval.
- Never discard another agent's work. Never force-push. Do not reset, clean,
  stash, overwrite or discard changes without explicit approval.
- Before staging, review the exact unstaged and existing staged diffs and
  inspect relevant untracked files in full. Check dependencies, secrets,
  generated artifacts and unrelated changes.
- Stage only task-owned files or hunks. Review the complete staged diff
  before committing. Preserve unrelated staged work and avoid committing it.
- Make focused, buildable commits. Keep tightly coupled changes together
  when splitting them would leave missing imports or incomplete behavior.
- Confirm the resulting commit, upstream and final status. Report blocked
  checks or rejected pushes. Never bypass checks or overwrite remote work.
- Confirm deployment effects before pushing. Routine Git authorization
  does not grant permission for separate deployments or database changes.

## 7. Multi-agent coordination

- Only one agent may modify a shared working tree at a time. Agree on the
  writer, branch, directory and task boundaries before editing.
- Other agents may perform read-only reviews. Treat builds, dev servers,
  dependency changes and checks that write caches as writer activity.
- For concurrent implementation, use separate branches and isolated worktrees
  or checkouts based on an agreed committed checkpoint. Obtain user approval
  before creating or removing worktrees. Uncommitted edits stay local.
- Coordinate shared interfaces, migrations, lockfiles, configuration and
  overlapping components even when working in separate directories.
- If unexpected overlapping edits appear, pause affected writes, preserve
  both versions and coordinate resolution. Never silently replace another edit.
- At handoff, identify the next writer and share the branch, commit, pending
  changes, verification evidence, outstanding risks and any required approvals.

## 8. Verification

Choose checks proportionate to the change and its risk. Reuse valid results
for unchanged inputs. Avoid unnecessary builds and repeated verification.

- For documentation-only changes, review the diff, check affected references
  and run `git diff --check`. Check staged changes with `git diff --cached --check`.
- For code changes, run applicable `npm run typecheck`, `npm run lint` and
  `npm run format:check` checks. Avoid repository-wide formatting writes.
- Run `npm run build` for changes affecting production behavior, routing,
  rendering, dependencies or configuration, and for release verification.
- Run relevant automated tests when available. Check `package.json` for
  current scripts. For major checkpoints, prefer an approved isolated
  checkout with dependencies installed from the committed lockfile.
- Exercise affected flows with approved test accounts and environments.
  Check owner, member, non-member and revoked access where applicable.
- For media changes, cover upload failures, cancellation, quotas, pagination,
  ordering, original downloads, derivatives and cleanup as relevant.
- Check loading, empty, error and recovery states. Avoid destructive tests
  against production data.
- Fix regressions introduced by the task within scope. Report failed,
  blocked or skipped checks. Separate environmental failures from code
  defects. Never weaken security or alter configuration to hide a failure.

## 9. Cost and infrastructure

- Prefer existing Supabase and Vercel infrastructure, free tiers and
  open-source tools. Avoid unnecessary services, dependencies and paid APIs.
- Obtain user approval before introducing paid services or increasing
  recurring costs. Verify current limits when a design depends on them.
- Bound queries and background jobs. Use pagination, batching and suitable
  previews to limit database load, execution time and Storage egress.
- Measure before optimizing. External AI processing of private media
  requires explicit user approval and a privacy review.

## 10. UI and accessibility

- Follow `docs/UI_WIREFRAME.md`. Preserve the photography-first design,
  dashboard navigation and gallery interactions. Reuse Tailwind tokens,
  shadcn/ui, Base UI and Lucide patterns.
- Check mobile, tablet and desktop layouts. Preserve image aspect ratios,
  avoid overflow and layout shifts, and respect reduced-motion preferences.
- Use semantic HTML, accessible names, readable contrast, logical tab order
  and visible focus. Make status messages and errors accessible.
- Support keyboard and touch. Provide alternatives to hover, dragging and
  color-only cues. Trap focus in modal dialogs, support Escape dismissal
  and restore focus to the trigger when appropriate.

## 11. Documentation and completion

Keep permanent rules here and preserve both Next.js-managed blocks verbatim.
Keep temporary branch status, checkpoint hashes, deployments, assignments
and session-specific findings in dated project notes or handoffs.

Update affected documentation within task scope when behavior or architecture
changes. Flag any needed updates outside the authorized scope.

- `README.md` covers setup, onboarding and manual verification.
- `docs/PROJECT_CONTEXT.md` covers architecture, security, flows and history.
- `docs/ROADMAP.md` tracks planned work and verification status.
- `docs/UI_WIREFRAME.md` describes visual and interaction specifications.

Before finishing, review the final diff and Git status. Confirm unrelated work
is intact and the requested outcome is complete. Report concisely:

- What changed, affected files and significant decisions.
- Checks run, results, failures, skipped checks and reasons.
- Security implications, remaining risks, blockers and required approvals.
- Branch, commit, push and working-tree status as applicable.
- Migration, runtime and deployment evidence for each relevant environment.

Distinguish static checks, builds, manual tests and live database verification.
Attribute user-reported results and label assumptions and unknowns. Never claim
verification that did not occur. Stop when the user requests an approval gate.
