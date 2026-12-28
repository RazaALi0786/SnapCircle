# SnapCircle — Current UI Wireframe & Layout Spec

> **Updated:** December 28, 2026 (Orbital Dashboard Phases A–D on `feature/orbital-dashboard`; not yet merged to `main`)
> **Source of truth:** Directly reflects the current implementation in `D:\SnapCircle\src\`. Automated checks (`typecheck`, `lint`, `build`) have passed; manual live browser testing for the Orbital Dashboard and recent gallery updates is still pending.

---

## Global Design System & Shell

- **Canvas:** `--canvas: #f7f6f1` (warm off-white)
- **Recessed surface:** `#f1f0e8` / `#eae8df` (collapsed upload ribbon, loading shimmer base)
- **Elevated surface:** `--card: #fffefa` (warm white cards, dialogs, open drawer)
- **Borders:** `--line: #e6e3db` (1px hairline)
- **Text:** `--ink: #252722` (charcoal), `--soft-ink: #77786f` (muted gray-olive)
- **Accent:** `--olive: #65705a`, destructive `--destructive: #a33b2f`
- **Typography:** `Geist` (`--font-sans`), `Geist Mono` (`--font-mono`), `Instrument Serif` (`--font-display`)
- **App Shell (`.sc-shell` in `src/app/globals.css`):** `mx-auto w-full max-w-[1560px] px-4 sm:px-6 lg:px-10`
- **Radii:** `rounded-lg` cards/containers/drawers, `rounded-[4px]` photography frames, `rounded-full` pills & controls.
- **Dashboard-scoped accents (`.sc-dashboard-theme` in `src/app/globals.css`):** `--dashboard-terracotta: #b86646`, `--dashboard-terracotta-ink: #964e32`, `--dashboard-terracotta-soft: #f3e6de`, `--dashboard-terracotta-border: #e4cfc2`, `--dashboard-olive: #65705a`. Recessed sidebar surface uses `--sidebar: #f1f0e9`.
- **Motion utilities:** `.sc-fade-up`, `.sc-backdrop-in`, `.sc-lightbox-in`, `.sc-slide-next`, `.sc-slide-prev`, `.sc-photo-in`, `.sc-loading-surface`, `.sc-card-depth`, `.sc-media-frame`, plus orbital/drawer classes (`.sc-orbit-stage`, `.sc-orbit-plane`, `.sc-orbit-ring`, `.sc-orbit-ring-reverse`, `.sc-orbit-float`, `.sc-drawer-in`); disabled automatically under `@media (prefers-reduced-motion: reduce)`.
- **Navigation:** Fixed left sidebar + compact mobile/tablet drawer on `/dashboard`; top-bar `AppHeader` → `AccountMenu` on all other authenticated routes. No search bar.

---

## 1. Navigation / Header (`AppHeader` + `AccountMenu`)

**Files:** `src/components/shared/app-header.tsx`, `src/components/shared/account-menu.tsx`

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  (○) snapcircle                                      (A) DisplayName ▾     │  h-16 sticky
└────────────────────────────────────────────────────────────────────────────┘
                                                   ┌─────────────────────────┐
                                                   │  alice@example.com      │
                                                   │  ─────────────────────  │
                                                   │  [↪ Log out]            │
                                                   └─────────────────────────┘
```

---

## 2. Orbital Dashboard (`/dashboard` — `feature/orbital-dashboard`)

**Files:** `src/app/dashboard/page.tsx`, `src/app/dashboard/loading.tsx`, `src/features/dashboard/{data,dashboard-shell,dashboard-sidebar,orbital-hero,circle-cover,circle-card,circles-section,recent-activity-panel}.tsx`

> **Status:** Implemented and statically verified (`typecheck`, `lint`, `build`) on `feature/orbital-dashboard` (not merged to `main`). Visual spacing, 3D motion feel, drawer interactions, and live data edge cases still require manual browser verification.

### Responsive Shell Breakpoints

- **Large desktop (`>= 1280px` / `xl+`):** Fixed `256px` (`w-64`) left sidebar + sticky `h-16` utility bar (`JoinCircleEntry` + `AccountMenu` right-aligned) + fluid center main column + sticky `320px` right **Recent activity** rail.
- **Laptop (`1024px–1279px` / `lg`):** Fixed `240px` (`w-60`) left sidebar + sticky `h-16` utility bar + main column; **Recent activity** moves below main content in a `2-col` grid.
- **Tablet & Mobile (`< 1024px`):** Slim sticky `h-14` top bar with hamburger trigger (`size-10`), logo, and `AccountMenu`; accessible slide-out drawer (`role="dialog"`, `aria-modal`, focus trap, `Escape`/scrim/close focus return, link-click close, body scroll lock, auto-close on resize `>= 1024px`). Content stacks single-column (`JoinCircleEntry` appears in hero below `lg`).

### Large Desktop Layout (`>= 1280px`)

```text
┌───────────────────┬───────────────────────────────────────────────┬────────────────────┐
│  (○) snapcircle   │  DASHBOARD        [Join a circle] [ (R) ▾ ]   │                    │
├───────────────────┤───────────────────────────────────────────────┤  Recent activity   │
│  WORKSPACE        │  ┌─────────────────────────────────────────┐  │         Latest 12  │
│  [▪ Dashboard]    │  │  PRIVATE ARCHIVE             (  ◎  )    │  │  • You uploaded a  │
│  [  Your circles] │  │  Welcome back, Raza.        tilted CSS  │  │    photo to Goa    │
│  [+ Create circle]│  │  Circles: 3 · Memories: 42   3D rings   │  │    photo.jpg · 2h  │
│                   │  │  [+ Create circle]          + 6 plates  │  │  ────────────────  │
│  CIRCLES          │  └─────────────────────────────────────────┘  │  • Alice joined    │
│  [G] Goa Trip     │                                               │    College Friends │
│  [F] Family       │  CIRCLES YOU OWN                          2   │    2 days ago      │
│                   │  ┌──────────────────┐  ┌──────────────────┐   │  ────────────────  │
│  ───────────────  │  │ [4-photo mosaic] │  │ [empty/video/    │   │  • You created     │
│  (R) Raza         │  │ Goa Trip      ↗  │  │  unavailable]    │   │    Road Trip       │
│  raza@example.com │  │ 4 mem · 18 pics  │  │ Family        ↗  │   │    Dec 25          │
│  [↪ Log out]      │  └──────────────────┘  └──────────────────┘   │  ────────────────  │
└───────────────────┴───────────────────────────────────────────────┴  (incomplete log   │
                                                                    │   disclosure)      │
                                                                    └────────────────────┘
```

### Key Sections & States

- **Sidebar (`DashboardSidebar`):** Real routes only — `/dashboard` (`aria-current="page"` with terracotta highlight), `#dashboard-circles` anchor (with total count), `/circles/new`, scrollable quick links to `/circles/[id]` (terracotta initial badge for owned, olive for joined), and footer user strip + `Log out` (`signOutAction`).
- **Orbital Hero (`OrbitalHero`):** Neutral greeting (`Welcome back, {displayName}.`), real `Circles` count, real `Memories` count (`+` suffix if partial; omitted if unavailable), honest unavailable-preview note when signing/queries fail, **Create circle** CTA (plus `JoinCircleEntry` on `< lg`). Pure CSS 3D orbital stage (`aria-hidden="true"`, 2 rotating hairline rings, central circle-count medallion, **6 floating photo plates** on `xl+` / `4` on `md–lg` from `heroPlateUrls` with warm print-mat fallback when empty or on image error, desktop fine-pointer tilt only). On `< md`, collapses to a non-overlapping 3-print strip below text/CTAs.
- **Circles Section (`CirclesSection`, `CircleCard`, `CircleCover`):**
  - Separate **Circles you own** and **Circles you joined** groups (anchored `#dashboard-circles`).
  - Adaptive grids: `1` circle → featured horizontal spread (`lg:grid-cols-[minmax(0,1.4fr)_minmax(260px,1fr)]`); `2` → `md:grid-cols-2`; `3+` → `md:grid-cols-2 2xl:grid-cols-3`; single column on mobile.
  - **5 explicit cover states:** `images` (1/2/3/4-photo mosaic + optional `"Partial preview"` badge), `video_only` (`"Videos inside"`), `preview_unavailable` (`"Preview unavailable"` on query or signing failure), `omitted` (`"Open circle to view"` beyond 24-circle cap), `empty` (intentional warm print-mat / `"No photos yet"`).
  - **Counts:** Shows member count only when loaded; shows exact memory count (including `0`) only when present in `countsByCircle` (omitted on failure/cap — never displays fake `0`).
  - **Empty dashboard (`circles.length === 0`):** Warm card with stacked CSS print frames, terracotta `"Private by default"`, `"The best memories are better shared."`, and **Create your first circle**.
- **Recent Activity (`RecentActivityPanel`):** Server-rendered vertical timeline (`2-col` on `lg`, single vertical rail on `xl+` and `< lg`) linking every item to `/circles/[id]` (`min-h-11` touch targets).
  - Three genuine event types only: `media_uploaded` (terracotta `Image`/`Film`), `member_joined` (olive `UserPlus`), `circle_created` (warm stone `FolderPlus`).
  - Actor label uses `"You"` when `isSelf` is true (even if profile lookup fails) and `"Former member"` for other unresolved profiles.
  - Server-computed relative timestamps (`Just now`, `N min ago`, `N hr/hrs ago`, `N day/days ago`, or absolute date older than 30 days) with `<time dateTime title={absoluteLabel}>`.
  - Distinct states: `circlesError`, total failure (`role="status"` unavailable), partial failure (warning banner above available items or empty card), true empty (`"No recent activity yet"`), and footer disclosure (`isCompleteHistory: false`).

---

## 3. Circle Detail Page (`/circles/[circleId]`)

**File:** `src/app/circles/[circleId]/page.tsx`

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  (○) snapcircle                                      (A) DisplayName ▾     │
├────────────────────────────────────────────────────────────────────────────┤
│  ← All circles                                                             │
│  PRIVATE CIRCLE                                                            │
│  Goa Trip 2026                  👥 4 members · 🖼 12 memories · By alice   │
│  (Instrument Serif 44–64px)                    Dec 27  [ 👥 Invite members]│
│  Optional description text…                                                │
│  ────────────────────────────────────────────────────────────────────────  │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ (↑) Add photos & videos · Original quality preserved   [ Upload ▾ ]  │  │  UploadDrawer
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                            │
│  Journal  12 memories                 Select any photograph to open full   │
│  ┌───────────────────────────────────────────┬──────────────────────────┐  │
│  │           Photo 1 (16:9, larger           │  Photo 2 (3:4 portrait)  │  │  Row 0: opening spread
│  │           opening editorial spread)       │  (exact same row height) │  │  (zero cropping!)
│  └───────────────────────────────────────────┴──────────────────────────┘  │
│  ┌────────────────────┐  ┌────────────────────┐  ┌──────────────────────┐  │
│  │ Photo 3 (4:3)      │  │ Photo 4 (1:1)      │  │ Video 5 (16:9)[▶Vid] │  │  Row 1: denser cadence
│  └────────────────────┘  └────────────────────┘  └──────────────────────┘  │
│  (Captions appear cleanly on desktop hover/focus; pure photos at rest)     │
│                                                                            │
│  CIRCLE DETAILS & SETTINGS                                                 │
│  ┌──────────────────────┐ ┌──────────────────────┐ ┌────────────────────┐  │
│  │ People in this    4  │ │ BRING SOMEONE IN     │ │ ⚙ Circle settings  │  │  Owner: lg:grid-cols-3
│  │ circle               │ │ Invite members       │ │ Form + Delete*     │  │  Member: max-w-2xl
│  │ (A) alice  [owner]   │ │ [ 7 days ▾ ][ Gen ]  │ │                    │  │  (stacked on mobile)
│  │ (B) bob    [Remove]* │ │ Active  [Revoke]*    │ │                    │  │
│  └──────────────────────┘ └──────────────────────┘ └────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
  * Protected by ConfirmActionButton alertdialog
```

---

## 4. Compact Journal Gallery (`SharedGallery`, `GalleryViewer`, `GalleryImage`)

**Files:** `src/features/media/shared-gallery.tsx`, `src/features/media/gallery-viewer.tsx`, `src/features/media/gallery-image.tsx`

- **Toolbar:** Left `"Journal"` + count; right **`Recent` | `Custom`** segmented toggle (defaults to `Custom` when saved ordering exists, else `Recent`) and owner-only **`Reorder`** button (when `orderingAvailable` and `items.length > 1`).
- **Denser responsive grid (zero cropping, strict left-to-right order):**
  - `1 item`: `grid-cols-1 max-w-md`
  - `2 items`: `grid-cols-2 max-w-3xl`
  - `3 items`: `grid-cols-2 md:grid-cols-3 max-w-5xl`
  - `4 items`: `grid-cols-2 md:grid-cols-3 lg:grid-cols-4`
  - `5+ items`: `grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5`
  - Uses `items-start gap-x-3 gap-y-4 sm:gap-x-3.5 sm:gap-y-5` with exact `aspectRatio` reservation and `block h-auto w-full`.
- **Uploader attribution:** Quiet single line below each item: `Uploaded by <username> · <short date>` (fallback: `"Former member"`). Lightbox shows `Uploaded by <username> · <date & time> · X of Y · W × H`.
- **Arrange mode (`isArranging`):** Shows inline hint bar (`Unsaved changes`), **`Cancel`** / **`Save order`**, numbered drag handles (`1`, `2`, `3`…), HTML5 drag-and-drop highlight ring, and keyboard/touch **`←` / `→`** reorder buttons on each tile. Switching between `Recent` and `Custom` never clears saved order.
- **Empty state:** Warm editorial CSS stacked photo-frames composition (no stock Unsplash image), `"Private to members"`, `"Your story starts here."`, directing users to `"Add photos & videos"`.

---

## 5. Lightbox & Interactive Overlays

- **Lightbox (`GalleryViewer`):**
  - Dark frosted chrome (`bg-[#141512]/95 backdrop-blur-md`), header with filename, `X of Y`, date, dimensions, **Original** download button (replaces `<a target="_blank">`; calls `getOriginalDownloadUrlAction`, shows spinner + `"Preparing…"` on `sm+` and disables while signing, `aria-label="Download original [filename]"` including mobile where label text is hidden, triggers attachment download via temporary hidden anchor while keeping lightbox open, and surfaces a dismissible/retryable inline `role="alert"` error banner below the header on failure), owner-only **Delete** pill (opens nested `alertdialog` confirmation with loading/disabled/error states; keeps lightbox open on failure; closes and refreshes on success), and **Close**.
  - Uncropped `object-contain` media (`max-h-[72vh]` with filmstrip, `max-h-[82vh]` single item) with directional slide/fade animation (`.sc-slide-next` / `.sc-slide-prev`).
  - Frosted prev/next side controls, **touch swipe** (`48px` threshold), keyboard support (`Escape`, `ArrowLeft`, `ArrowRight`, `Home`, `End`, `Tab`/`Shift+Tab` focus trap), focus restoration.
  - **Bottom filmstrip** when `items.length > 1` (compact clickable thumbnails reusing existing signed URLs, auto-scrolling active item into view with reduced-motion check).
- **`ConfirmActionButton`:** `role="alertdialog"`, focus trap, `Escape`, scroll lock protecting **Delete circle**, **Remove** member, and **Revoke** link.
- **`UploadDrawer`:** Recessed slim ribbon (`"Add photos & videos"` + `"Upload"` pill), smooth `grid-rows` transition, `inert` when closed, `Escape` dismissal.
- **`JoinCircleEntry` & `AccountMenu`:** Outside-click + `Escape` dismissal, mobile-safe popover positioning.

---

## 6. Loading States (`loading.tsx`)

- **`dashboard/loading.tsx`:** Matches the fixed left sidebar (`w-60 xl:w-64`), utility bar (`h-14 lg:h-16`), orbital hero card, 2-column circle card grid, and responsive right/bottom activity timeline rows (`motion-reduce:animate-none`).
- **`circles/[circleId]/loading.tsx`:** Matches header, compact upload ribbon, and editorial row skeletons.
- **`circles/new/loading.tsx`, `join/[token]/loading.tsx`, `login/loading.tsx`, `signup/loading.tsx`:** Aligned to `.sc-shell` and their live page layouts.
