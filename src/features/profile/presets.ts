export const AVATAR_PRESET_IDS = [
  "terracotta-arch",
  "olive-sun",
  "stone-rings",
  "clay-horizon",
  "sage-frame",
  "warm-monogram",
  "linen-crescent",
  "amber-pebble",
] as const;

export type AvatarPresetId = (typeof AVATAR_PRESET_IDS)[number];

export type AvatarPreset = {
  id: AvatarPresetId;
  label: string;
  description: string;
};

/**
 * Centralized catalog of built-in editorial avatar presets.
 * IDs match the allowlist enforced by supabase/migrations/202612280004_profile_avatars.sql.
 */
export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  {
    id: "terracotta-arch",
    label: "Terracotta Arch",
    description: "Warm cream circle with a muted terracotta arch.",
  },
  {
    id: "olive-sun",
    label: "Olive Sun",
    description: "Soft olive circle with a quiet sun above gentle hills.",
  },
  {
    id: "stone-rings",
    label: "Stone Rings",
    description: "Warm stone circle with minimalist concentric rings.",
  },
  {
    id: "clay-horizon",
    label: "Clay Horizon",
    description: "Linen circle with calm clay horizon bands.",
  },
  {
    id: "sage-frame",
    label: "Sage Frame",
    description: "Pale sage circle with a minimal angled print frame.",
  },
  {
    id: "warm-monogram",
    label: "Warm Monogram",
    description: "Cream circle displaying your initial in serif typography.",
  },
  {
    id: "linen-crescent",
    label: "Linen Crescent",
    description: "Sand-toned circle with a geometric crescent arc.",
  },
  {
    id: "amber-pebble",
    label: "Amber Pebble",
    description: "Cream circle with stacked muted amber and stone ovals.",
  },
];

const presetById = new Map<string, AvatarPreset>(
  AVATAR_PRESETS.map((preset) => [preset.id, preset]),
);

export function isAvatarPresetId(value: string): value is AvatarPresetId {
  return presetById.has(value);
}

export function getAvatarPreset(
  id: string | null | undefined,
): AvatarPreset | null {
  if (!id) return null;
  return presetById.get(id) ?? null;
}
