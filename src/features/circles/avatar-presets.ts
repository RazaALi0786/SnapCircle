export const CIRCLE_AVATAR_PRESET_IDS = [
  "compass-cream",
  "mountain-sage",
  "coastal-horizon",
  "terracotta-ticket",
  "sunlit-arch",
  "linen-atlas",
  "film-frame",
  "olive-emblem",
] as const;

export type CircleAvatarPresetId = (typeof CIRCLE_AVATAR_PRESET_IDS)[number];

export type CircleAvatarPreset = {
  id: CircleAvatarPresetId;
  label: string;
  description: string;
};

/**
 * Centralized catalog of built-in editorial circle avatar presets.
 * IDs match the allowlist enforced by supabase/migrations/202612290001_circle_avatars.sql.
 */
export const CIRCLE_AVATAR_PRESETS: readonly CircleAvatarPreset[] = [
  {
    id: "compass-cream",
    label: "Compass Cream",
    description: "Warm cream emblem with a minimalist muted terracotta compass.",
  },
  {
    id: "mountain-sage",
    label: "Mountain Sage",
    description: "Soft sage emblem with calm layered peaks.",
  },
  {
    id: "coastal-horizon",
    label: "Coastal Horizon",
    description: "Warm mist emblem with quiet sea and sky bands.",
  },
  {
    id: "terracotta-ticket",
    label: "Terracotta Ticket",
    description: "Linen emblem with a subtle angled travel stub.",
  },
  {
    id: "sunlit-arch",
    label: "Sunlit Arch",
    description: "Sand-toned emblem framing a soft arch and morning sun.",
  },
  {
    id: "linen-atlas",
    label: "Linen Atlas",
    description: "Stone emblem with minimal folded map lines.",
  },
  {
    id: "film-frame",
    label: "Film Frame",
    description: "Muted olive emblem with a quiet vintage print frame.",
  },
  {
    id: "olive-emblem",
    label: "Olive Emblem",
    description: "Cream emblem displaying the circle initial in serif type.",
  },
];

const presetById = new Map<string, CircleAvatarPreset>(
  CIRCLE_AVATAR_PRESETS.map((preset) => [preset.id, preset]),
);

export function isCircleAvatarPresetId(
  value: string,
): value is CircleAvatarPresetId {
  return presetById.has(value);
}

export function getCircleAvatarPreset(
  id: string | null | undefined,
): CircleAvatarPreset | null {
  if (!id) return null;
  return presetById.get(id) ?? null;
}
