# SnapCircle

SnapCircle is a private photo and video journal for invited groups. Create a circle,
share an expiring invitation, and browse memories together. Members can upload
originals, play supported videos and download files. Owners manage membership,
circle avatars, gallery order and deletion.

The orbital dashboard separates owned and joined circles and shows recent activity.
Profiles support username changes and preset or uploaded avatars. Email sign-in,
confirmation and password recovery use Supabase Auth.

## Local setup

Use **Node.js 24.x** and npm on a supported 64-bit platform. Node 22.x from
22.13.0 also satisfies the development toolchain's engine requirements.
The [lockfile](package-lock.json) pins Next.js 16.5.3 and Sharp 0.35.6, which
allow Node 20.9, but Supabase JS 2.121.0 and file-type 22.4.0 require at least 22. The locked eslint-visitor-keys requires `^22.13.0` or `>=24` on those newer lines.

1. Use an approved development Supabase project with email authentication enabled.
   Confirm its schema, RPCs, private buckets and policies against the
   [migration inventory](docs/PROJECT_CONTEXT.md#database-history). For a new
   environment, review the full sequence in timestamp order before an approved
   setup. Never replay the sequence blindly on an existing database.
2. Configure the Auth site URL for the target environment. Allow the app's
   `/auth/callback` redirects, including the `next` query for invitations and
   password recovery. For local development the default origin is
   `http://localhost:3000`. Configure deployed origins separately.
3. Create an ignored `.env.local` using the placeholders below. Fill in only the
   settings for the features you need. Restart the dev server after changes.
4. In a fresh checkout, run `npm ci` and then `npm run dev`. Open the local origin.
   Use a separate checkout for concurrent development.

## Environment

Replace placeholders locally or in the deployment's environment settings.
Choose **one** public Supabase key. The client checks the anon key first.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=<project-url>
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
# NEXT_PUBLIC_SUPABASE_ANON_KEY=<alternative-anon-key>
NEXT_PUBLIC_SITE_URL=<canonical-app-origin>

SUPABASE_SERVICE_ROLE_KEY=<server-only-service-role-key>
CRON_SECRET=<dedicated-keepalive-secret>
DERIVATIVE_CRON_SECRET=<dedicated-derivative-worker-secret>
```

- The public project URL and one public key enable user-scoped Supabase requests.
  `NEXT_PUBLIC_SITE_URL` supplies the invitation origin. Production avatar and
  derivative triggers require a matching canonical HTTPS origin. Local loopback
  testing also supports HTTP. Keep preview and production origins distinct.
- The service-role key is server-only. Privileged avatar operations, derivative
  processing and keepalive depend on it. Never prefix it with `NEXT_PUBLIC_`.
- The internal endpoints use separate bearer secrets of at least 32 characters
  each after trimming. Configure only the jobs you operate. Keep all real values
  out of version control, logs and issue reports. Next.js sets `NODE_ENV`.

## Development commands

Use the existing [npm scripts](package.json) from the repository root.

| Command                | Purpose                                            |
| ---------------------- | -------------------------------------------------- |
| `npm run dev`          | Start Next.js development mode                     |
| `npm run typecheck`    | Check TypeScript without emitting application code |
| `npm run lint`         | Run ESLint                                         |
| `npm run format:check` | Check formatting with Prettier                     |
| `npm run format`       | Rewrite formatting across the repository           |
| `npm run build`        | Create a production build                          |
| `npm run start`        | Serve an existing production build                 |

Follow [AGENTS.md](AGENTS.md) for task ownership, branch protection and
scope-appropriate checks. Run `node --test tests/media-delivery.test.mjs`
on Node 24 for derivative path and gallery layout regression tests. There is
no npm test script. Use approved accounts for runtime checks.

## Quick smoke test

1. Sign up, confirm email if required, sign in and edit the profile. Sign out
   and verify that a private dashboard requires authentication. Try recovery
   with a test mailbox and sign back in with the new password.
2. Create a circle in one browser profile. Join from another with an invitation.
   Check both dashboard groups and confirm owner controls are restricted.
3. Upload a small image. Wait for its preview, then inspect network requests
   without recording signed URLs. Covers, grid and filmstrip use thumbnails.
   Opening the image fetches a preview. Compare an explicit original download
   with the source file. Check that a failed preview still permits download.
4. Navigate to a video in the viewer. Verify no video bytes transfer until
   **Play video**. Check that navigation away stops playback.
5. Refresh both sessions. Remove the test member and verify new gallery,
   URL renewal and original download requests are denied.

See the [roadmap](docs/ROADMAP.md) for deeper test cases and open risks,
[project context](docs/PROJECT_CONTEXT.md) for system behavior and deployment
evidence, and the [UI guide](docs/UI_WIREFRAME.md) for responsive layouts.
