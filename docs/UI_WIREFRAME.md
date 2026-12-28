# SnapCircle — Current UI Wireframe & Layout Spec

> **Updated:** December 28, 2026 (photography-first editorial refinement pass)
> **Source of truth:** Directly reflects the current implementation in `D:\SnapCircle\src\`. Static checks (`typecheck`, `lint`, `build`) are run separately; manual live Supabase testing for this UI refinement is still pending.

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
- **Motion utilities:** `.sc-fade-up`, `.sc-backdrop-in`, `.sc-lightbox-in`, `.sc-slide-next`, `.sc-slide-prev`, `.sc-photo-in`, `.sc-loading-surface`, `.sc-card-depth`, `.sc-media-frame`; disabled automatically under `@media (prefers-reduced-motion: reduce)`.
- **No sidebar, no search bar.** Top-bar navigation only (`AppHeader` → `AccountMenu`).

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

## 2. Dashboard (`/dashboard`)

**File:** `src/app/dashboard/page.tsx`
**Adaptive layouts (`getCircleGridClasses` + `CircleCover` up to 4 recent signed images):**
- **1 circle (Featured spread):** Full `.sc-shell` width, `lg:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.95fr)]`, cover `lg:h-[420px] xl:h-[460px]`. 4-photo mosaic (`1.45fr` hero left + `1.1fr / 1fr` right stack with bottom split pair). Empty state shows layered CSS print-mat monogram (no stock photo).
- **2 circles (Duo spread):** Full width `md:grid-cols-2`, `aspect-[16/10]` covers, `Instrument Serif` `30px` titles.
- **3 circles:** `sm:grid-cols-2 lg:grid-cols-3`, `aspect-[4/3]` covers; first card spans `sm:col-span-2 lg:col-span-1` on tablet to eliminate orphan card.
- **4+ circles:** `sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`, `aspect-[4/3]` covers.
- **Video-only circles:** Show `"Videos inside"` cover with `Film` icon.

### Single-Circle Featured Spread

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  (○) snapcircle                                      (A) DisplayName ▾     │
├────────────────────────────────────────────────────────────────────────────┤
│  Welcome back, DisplayName.            [ 🔗 Join a circle ] [ + Create ]   │
│  1 private circle · invited members only                                   │
│  ────────────────────────────────────────────────────────────────────────  │
│  CIRCLES YOU OWN                                                        1  │
│  ┌──────────────────────────────────────────┬───────────────────────────┐  │
│  │ ┌────────────────────┬─────────────────┐ │  FEATURED COLLECTION      │  │
│  │ │                    │  Image 2        │ │                           │  │
│  │ │      Image 1       ├────────┬────────┤ │  Goa Trip 2026            │  │
│  │ │                    │ Img 3  │ Img 4  │ │  (Instrument Serif 48px)  │  │
│  │ └────────────────────┴────────┴────────┘ │  Description text…        │  │
│  │                                          │  ───────────────────────  │  │
│  │                                          │  👥 4 · 🖼 12 · Dec 27    │  │
│  │                                          │         [ Open journal ↗ ]│  │
│  └──────────────────────────────────────────┴───────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
```

### Empty Dashboard (`circles.length === 0`, no stock photo)

Centered bordered warm card with stacked CSS photo frames, `"Private by default"`, `"The best memories are better shared."`, and `[ Create your first circle ↗ ]`.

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

- **`dashboard/loading.tsx`:** Matches the single-circle featured spread skeleton geometry.
- **`circles/[circleId]/loading.tsx`:** Matches header, compact upload ribbon, and editorial row skeletons.
- **`circles/new/loading.tsx`, `join/[token]/loading.tsx`, `login/loading.tsx`, `signup/loading.tsx`:** Aligned to `.sc-shell` and their live page layouts.
