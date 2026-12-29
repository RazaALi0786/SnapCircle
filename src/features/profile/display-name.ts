import type { createClient } from "@/lib/supabase/server";
import {
  isAvatarPresetId,
  type AvatarPresetId,
} from "@/features/profile/presets";
import {
  avatarPathSchema,
  type AvatarType,
  type ResolvedUserAvatar,
} from "@/features/profile/schemas";

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export const PROFILE_AVATARS_BUCKET = "profile-avatars";
export const PROFILE_AVATAR_SIGNED_URL_TTL_SECONDS = 60 * 60;

export type CurrentUserProfileSummary = {
  displayName: string;
  avatar: ResolvedUserAvatar;
};

const EMPTY_AVATAR: ResolvedUserAvatar = {
  avatarType: "none",
  avatarPresetId: null,
  customImageUrl: null,
};

export function getFallbackDisplayName(email?: string | null): string {
  const prefix = email?.split("@")[0]?.trim();
  return prefix ? prefix : "friend";
}

function isValidOwnedAvatarPath(
  userId: string,
  value: unknown,
): value is string {
  if (typeof value !== "string") return false;
  const parsed = avatarPathSchema.safeParse(value);
  return (
    parsed.success &&
    parsed.data.startsWith(`${userId.toLowerCase()}/`)
  );
}

/**
 * Resolves a user's avatar fields into a client-safe `ResolvedUserAvatar`
 * (never exposes raw Storage paths). Signs custom avatars strictly via the
 * caller's cookie-authenticated Supabase client under Storage SELECT RLS.
 */
export async function resolveUserAvatarForDisplay(
  supabase: ServerSupabaseClient,
  userId: string,
  row: {
    avatar_type?: string | null;
    avatar_preset_id?: string | null;
    avatar_path?: string | null;
  } | null | undefined,
): Promise<ResolvedUserAvatar> {
  if (!row) return EMPTY_AVATAR;

  const avatarType: AvatarType =
    row.avatar_type === "preset" || row.avatar_type === "custom"
      ? row.avatar_type
      : "none";

  if (avatarType === "preset") {
    const presetId: AvatarPresetId | null =
      row.avatar_preset_id && isAvatarPresetId(row.avatar_preset_id)
        ? row.avatar_preset_id
        : null;
    return presetId
      ? { avatarType: "preset", avatarPresetId: presetId, customImageUrl: null }
      : EMPTY_AVATAR;
  }

  if (
    avatarType === "custom" &&
    isValidOwnedAvatarPath(userId, row.avatar_path)
  ) {
    const { data: signedData, error: signError } = await supabase.storage
      .from(PROFILE_AVATARS_BUCKET)
      .createSignedUrl(row.avatar_path, PROFILE_AVATAR_SIGNED_URL_TTL_SECONDS);

    if (signError || !signedData?.signedUrl) {
      console.warn("Failed to sign current user profile avatar for display", {
        stage: "sign_profile_avatar",
      });
      return { avatarType: "custom", avatarPresetId: null, customImageUrl: null };
    }

    return {
      avatarType: "custom",
      avatarPresetId: null,
      customImageUrl: signedData.signedUrl,
    };
  }

  return EMPTY_AVATAR;
}

/**
 * Resolves the authenticated user's canonical display name AND avatar in a
 * single `public.profiles` query, falling back cleanly if avatar columns are
 * unavailable (`42703`) or if the profile row/username is absent.
 * Never reads stale Auth `user_metadata.username` and never exposes Storage paths.
 */
export async function getCurrentUserProfileSummary(
  supabase: ServerSupabaseClient,
  userId: string,
  email?: string | null,
): Promise<CurrentUserProfileSummary> {
  const primary = await supabase
    .from("profiles")
    .select("username, avatar_type, avatar_preset_id, avatar_path")
    .eq("id", userId)
    .maybeSingle();

  if (!primary.error) {
    const username =
      typeof primary.data?.username === "string"
        ? primary.data.username.trim()
        : "";
    const avatar = await resolveUserAvatarForDisplay(
      supabase,
      userId,
      primary.data as {
        avatar_type?: string | null;
        avatar_preset_id?: string | null;
        avatar_path?: string | null;
      } | null,
    );
    return {
      displayName: username || getFallbackDisplayName(email),
      avatar,
    };
  }

  if (primary.error.code === "42703") {
    const displayName = await getCurrentUserDisplayName(supabase, userId, email);
    return { displayName, avatar: EMPTY_AVATAR };
  }

  console.warn("Failed to load current user profile summary", {
    code: primary.error.code,
  });
  return {
    displayName: getFallbackDisplayName(email),
    avatar: EMPTY_AVATAR,
  };
}

/**
 * Resolves the authenticated user's canonical display name from
 * `public.profiles.username`, falling back to the email prefix only when the
 * profile row or username is genuinely unavailable.
 * Never reads stale Auth `user_metadata.username`.
 */
export async function getCurrentUserDisplayName(
  supabase: ServerSupabaseClient,
  userId: string,
  email?: string | null,
): Promise<string> {
  const { data, error } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.warn("Failed to load current user username from profiles", {
      code: error.code,
    });
    return getFallbackDisplayName(email);
  }

  const username =
    typeof data?.username === "string" ? data.username.trim() : "";
  return username || getFallbackDisplayName(email);
}
