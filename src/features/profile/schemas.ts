import { z } from "zod";
import { AVATAR_PRESET_IDS, type AvatarPresetId } from "@/features/profile/presets";

export const avatarTypeSchema = z.enum(["none", "preset", "custom"]);
export type AvatarType = z.infer<typeof avatarTypeSchema>;

export const avatarPresetIdSchema = z.enum(AVATAR_PRESET_IDS);

/**
 * Matches the strict lowercase storage path convention enforced by
 * supabase/migrations/202612280004_profile_avatars.sql:
 *   <user_id>/<uuid>.<jpg|jpeg|png|webp>
 */
export const avatarPathSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/,
    "Invalid avatar path.",
  );

/**
 * Validates profile avatar state against the database CHECK constraint:
 * - none:   avatar_preset_id = null, avatar_path = null
 * - preset: valid allowlisted avatar_preset_id, avatar_path = null
 * - custom: valid avatar_path, avatar_preset_id = null
 */
export const profileAvatarDataSchema = z
  .object({
    avatar_type: avatarTypeSchema,
    avatar_preset_id: avatarPresetIdSchema.nullable(),
    avatar_path: avatarPathSchema.nullable(),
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
          message: "Choose a valid avatar preset.",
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
          message: "Avatar path is required for custom avatars.",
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

export type ProfileAvatarData = z.infer<typeof profileAvatarDataSchema>;

export type ResolvedUserAvatar = {
  avatarType: AvatarType;
  avatarPresetId: AvatarPresetId | null;
  customImageUrl: string | null;
};

/**
 * Matches signupSchema rules (2–24 chars, letters/numbers/underscores) so
 * profile username edits stay consistent with account registration.
 */
export const usernameSchema = z
  .string()
  .trim()
  .min(2, "Username must be at least 2 characters.")
  .max(24, "Username must be 24 characters or fewer.")
  .regex(/^[a-zA-Z0-9_]+$/, "Use letters, numbers, and underscores only.");

export const avatarChoiceSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("keep") }),
  z.object({ mode: z.literal("preset"), presetId: avatarPresetIdSchema }),
]);

export const updateProfileInputSchema = z.object({
  username: usernameSchema,
  avatarChoice: avatarChoiceSchema,
});

export type ProfileSnapshot = {
  username: string;
  avatarType: AvatarType;
  avatarPresetId: AvatarPresetId | null;
  updatedAt: string | null;
};

export type ProfileActionResult = {
  ok: boolean;
  error?: string;
  fieldErrors?: Partial<Record<"username" | "avatar", string>>;
  message?: string;
  cleanupWarning?: boolean;
  /** Reflects persisted DB state even on partial failure. */
  savedProfile?: ProfileSnapshot;
};

/**
 * Accepts only absolute http/https image URLs (e.g., server-signed Storage URLs).
 * Rejects javascript:, data:, relative paths, and raw Storage object paths.
 */
export function isSafeCustomAvatarUrl(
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
