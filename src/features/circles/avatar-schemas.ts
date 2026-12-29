import { z } from "zod";
import {
  CIRCLE_AVATAR_PRESET_IDS,
  type CircleAvatarPresetId,
} from "@/features/circles/avatar-presets";
import { circleIdSchema } from "@/features/circles/schemas";

export const CIRCLE_AVATARS_BUCKET = "circle-avatars";
export const CIRCLE_AVATAR_SIGNED_URL_TTL_SECONDS = 60 * 60;

export const circleAvatarTypeSchema = z.enum(["none", "preset", "custom"]);
export type CircleAvatarType = z.infer<typeof circleAvatarTypeSchema>;

export const circleAvatarPresetIdSchema = z.enum(CIRCLE_AVATAR_PRESET_IDS);

/**
 * Matches the strict lowercase storage path convention enforced by
 * supabase/migrations/202612290001_circle_avatars.sql:
 *   <circle_id>/<uuid>.<jpg|jpeg|png|webp>
 */
export const circleAvatarPathSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/,
    "Invalid circle avatar path.",
  );

/**
 * Validates circle avatar state against the database CHECK constraint:
 * - none:   avatar_preset_id = null, avatar_path = null
 * - preset: valid allowlisted avatar_preset_id, avatar_path = null
 * - custom: valid avatar_path, avatar_preset_id = null
 */
export const circleAvatarDataSchema = z
  .object({
    avatar_type: circleAvatarTypeSchema,
    avatar_preset_id: circleAvatarPresetIdSchema.nullable(),
    avatar_path: circleAvatarPathSchema.nullable(),
  })
  .superRefine((value, context) => {
    if (value.avatar_type === "none") {
      if (value.avatar_preset_id !== null) {
        context.addIssue({
          code: "custom",
          path: ["avatar_preset_id"],
          message: "Preset ID must be null when avatar type is none.",
        });
      }
      if (value.avatar_path !== null) {
        context.addIssue({
          code: "custom",
          path: ["avatar_path"],
          message: "Avatar path must be null when avatar type is none.",
        });
      }
    }

    if (value.avatar_type === "preset") {
      if (value.avatar_preset_id === null) {
        context.addIssue({
          code: "custom",
          path: ["avatar_preset_id"],
          message: "Choose a valid circle avatar preset.",
        });
      }
      if (value.avatar_path !== null) {
        context.addIssue({
          code: "custom",
          path: ["avatar_path"],
          message: "Avatar path must be null when using a preset avatar.",
        });
      }
    }

    if (value.avatar_type === "custom") {
      if (value.avatar_path === null) {
        context.addIssue({
          code: "custom",
          path: ["avatar_path"],
          message: "Avatar path is required for custom circle avatars.",
        });
      }
      if (value.avatar_preset_id !== null) {
        context.addIssue({
          code: "custom",
          path: ["avatar_preset_id"],
          message: "Preset ID must be null when using a custom avatar.",
        });
      }
    }
  });

export type CircleAvatarData = z.infer<typeof circleAvatarDataSchema>;

export const setCirclePresetAvatarInputSchema = z.object({
  circleId: circleIdSchema,
  presetId: circleAvatarPresetIdSchema,
});

export const clearCircleAvatarInputSchema = z.object({
  circleId: circleIdSchema,
});

export type CircleAvatarSnapshot = {
  avatarType: CircleAvatarType;
  avatarPresetId: CircleAvatarPresetId | null;
  updatedAt: string | null;
};

export type CircleAvatarActionResult = {
  ok: boolean;
  error?: string;
  message?: string;
  cleanupWarning?: boolean;
  /** Reflects persisted DB state without exposing Storage paths. */
  savedAvatar?: CircleAvatarSnapshot;
};

/**
 * Verifies a storage path matches the strict lowercase pattern AND belongs to
 * the expected circle's UUID folder.
 */
export function isValidCircleAvatarPathForCircle(
  circleId: string,
  value: unknown,
): value is string {
  if (typeof value !== "string") return false;
  const normalizedCircleId = circleId.toLowerCase();
  const parsed = circleAvatarPathSchema.safeParse(value);
  return parsed.success && parsed.data.startsWith(`${normalizedCircleId}/`);
}

/**
 * Accepts only absolute http/https image URLs (e.g., server-signed Storage URLs).
 * Rejects javascript:, data:, relative paths, and raw Storage object paths.
 */
export function isSafeCircleAvatarUrl(
  url: string | null | undefined,
): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
