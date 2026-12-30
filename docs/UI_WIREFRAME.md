# SnapCircle UI guide

This is a map of the implemented interface at integration checkpoint `09a404c`.
Browser and accessibility checks are tracked in the [roadmap](ROADMAP.md).
The final section lists proposals.

## Visual language

Keep the feel of a warm editorial photo journal. Let the photographs carry
the page. Pair large serif titles with compact labels, quiet borders, generous
spacing and restrained motion. Reserve dark chrome for immersive viewing.

| Element          | Current treatment                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| Canvas and cards | Warm off-white `#f7f6f1`, elevated `#fffefa`, recessed paper surfaces and `#e6e3db` hairlines                |
| Text and accents | Charcoal `#252722`, muted `#77786f`, olive `#65705a`, terracotta dashboard accents and destructive `#a33b2f` |
| Typography       | Instrument Serif display, Geist body and controls, Geist Mono for technical detail                           |
| Shape            | Rounded panels, small-radius photo frames, pill actions and circular avatars                                 |
| Motion           | Subtle entrances, floating orbital photos and drawer transitions with reduced-motion overrides               |

Use [global styles](../src/app/globals.css) for tokens, shell spacing and
motion. The shared shell caps width at 1560 px with 16, 24 or 40 px side
padding. Reuse existing buttons, Lucide icons and visible focus treatments.

## Entry and identity

- `/` presents the product with sign-up and login actions. Auth screens include
  email sign-in, signup, forgot-password and reset forms with feedback for
  invalid or expired links. Invitation links return users to the join flow.
- The dashboard has its own shell. Other authenticated views use the shared
  header and account menu. The account menu links to Profile and Log out.
- `/profile` shows the account identity, email when available, editable username
  and avatar preview. Users can choose a preset, upload a photo or remove it.
  Keep unsaved choices visually distinct from the saved profile.
- Profile and circle avatars support custom photos, illustrated presets and
  initial fallbacks. A failed custom image falls back gracefully. Standalone
  avatars have accessible names. Decorative instances accompany visible names.

## Orbital dashboard

The [dashboard shell](../src/features/dashboard/dashboard-shell.tsx) changes
navigation at 1024 px and activity placement at 1280 px. The hero changes
independently at 768 px.

```text
Wide desktop
┌────────────────┬────────────────────────────────────────────────┐
│ Navigation     │ Dashboard                     Join     Account │
│                ├─────────────────────────────┬──────────────────┤
│ Dashboard      │ Welcome, totals    Orbit    │ Recent activity  │
│ Circles        │ Create circle               │ Uploads          │
│ Create circle  ├─────────────────────────────┤ New members      │
│ Profile        │ Circles you own             │ New circles      │
│ Circle links   │ Circles you joined          │                  │
└────────────────┴─────────────────────────────┴──────────────────┘
```

| Viewport          | Layout                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Below 768 px      | Sticky compact bar, navigation drawer, stacked hero and mobile photo strip. Activity follows the cards.                  |
| 768–1023 px       | Drawer retained. Welcome and orbit sit side by side. Multi-card groups use two columns.                                  |
| 1024–1279 px      | Fixed 240 px sidebar and desktop header. Activity stays below the main content.                                          |
| 1280 px and above | 256 px sidebar, central content and sticky 320 px activity rail. Groups of three or more reach three columns at 1536 px. |

- [Orbital hero](../src/features/dashboard/orbital-hero.tsx) pairs a personal
  greeting and totals with framed photos around concentric rings. The mobile
  strip pauses on touch and supports reduced motion. Single-image and empty
  states avoid filling the hero with invented photographs.
- Create circle opens `/circles/new`. The join entry moves into the hero below
  the desktop breakpoint. The mobile drawer traps focus, handles Escape and
  closes when the layout switches to desktop.
- Owned and joined groups render separately when populated. A single circle
  gets a featured spread. Cards combine an avatar, title, counts and a cover
  made from up to four images. Video-only, empty and unavailable covers have
  distinct fallbacks. A plus sign marks a partial memory total.
- Recent activity uses uploads, joins and circle creation. Preserve the
  distinction between no activity and unavailable data.

## Circle detail

```text
Header and account menu
Circle avatar · title · description · member information · owner invite
Add photos & videos  ▾
Journal · count                           Recent / Custom · Reorder
Responsive masonry gallery
Load more memories
Members                 Invitations                Circle settings
```

The final row becomes three columns for owners at 1024 px and stacks below
that width. Members see the member list without management controls.

- **Owner tools.** Invite members jumps to invitation management. Owners can
  generate links for 24 hours, 7 days or 30 days, copy the new link and revoke
  invitations. Settings include the circle avatar editor, edit form and
  confirmed deletion. A dashboard notice can flag incomplete avatar cleanup.
- **Uploader.** The collapsed ribbon expands inline. First opening requests
  Storage usage and shows loading or retry feedback. The panel supports file
  selection, desktop drag-and-drop, progress, cancellation and retry. Closing
  makes the panel inert. Escape closes it and returns focus to the trigger.

## Journal and ordering

[Gallery viewer](../src/features/media/gallery-viewer.tsx) renders loaded items
using [shortest-column masonry](../src/features/media/masonry.ts). The numbered
sequence determines placement. A visual row can contain nonconsecutive items.

| Viewport          | Maximum columns |
| ----------------- | --------------- |
| Below 768 px      | 2               |
| 768–1023 px       | 3               |
| 1024–1535 px      | 4               |
| 1536 px and above | 5               |

- The column count is capped by item count. Images retain their aspect ratio.
  A temporary 4:3 placeholder reserves space when dimensions are missing.
  Tiles expose filename, uploader and date to assistive technology.
  Photo tiles and dashboard covers use 480px maximum-edge thumbnails.
  Preparing and unavailable states remain openable for original downloads.
- Initial pages contain up to 24 items. **Load more memories** appends another
  page. Recent and Custom switch the ordering when available. Partial lists
  can require a fresh first page when switching modes.
- Owner reordering requires all pages loaded. **Load all to reorder** explains
  the disabled state. Arrange mode numbers items and supports drag-and-drop
  and earlier/later buttons with position labels and polite announcements.
  Cancel and Save order end the edit flow. Save errors allow a retry.
  See [ordering limits](ROADMAP.md#p1-reliability-and-scale) before changing it.

## Lightbox and interaction states

- The dark modal presents a contained image or video, filename, position,
  original download, close control and owner-only delete action. The filmstrip
  reuses grid thumbnails around the selection. Photos use a 1600px
  maximum-edge preview. Video tiles and the viewer show a play affordance
  until an explicit **Play video** action loads the video.
- Previous/next controls, left/right arrows, Home, End and horizontal swipes
  navigate loaded items. Tab stays in the dialog. Escape dismisses the active
  layer. Deletion uses a nested confirmation dialog.
- Download errors appear inline without leaving the viewer. Keep icon-only
  actions labeled on small screens. Preserve focus return, scroll locking,
  reduced motion, loading skeletons, retry actions and unavailable-media states.

## Future proposals

Large-gallery navigation, clearer ordering limits, manual cover selection,
invitation QR codes and richer account controls remain proposals. See the
[roadmap](ROADMAP.md) for priorities and pending browser checks.
