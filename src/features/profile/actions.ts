"use server";

import { revalidatePath } from "next/cache";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isAvatarPresetId, type AvatarPresetId } from "@/features/profile/presets";
import {
  avatarPathSchema,
  updateProfileInputSchema,
  type AvatarType,
  type ProfileActionResult,
  type ProfileSnapshot,
} from "@/features/profile/schemas";

const PROFILE_AVATARS_BUCKET = "profile-avatars";

/**
 * Deletes a superseded inactive avatar object strictly AFTER the database RPC
 * has moved the active pointer. Never accepts a client-provided path; verifies
 * the RPC-returned path belongs to the authenticated user's folder.
 *
 * Returns true if cleanup failed (caller must still report DB success).
 * Logs only safe metadata — never logs paths, URLs, credentials, or tokens.
 */
async function cleanupSupersededAvatar(
  verifiedUserId: string,
  previousPath: unknown,
): Promise<boolean> {
  if (typeof previousPath !== "string" || previousPath.length === 0) {
    return false;
  }

  const parsedPath = avatarPathSchema.safeParse(previousPath);
  if (!parsedPath.success || !parsedPath.data.startsWith(`${verifiedUserId}/`)) {
    console.warn("Skipped avatar cleanup due to unexpected RPC path", {
      stage: "cleanup_previous",
      code: "invalid_path",
    });
    return true;
  }

  if (!isSupabaseAdminConfigured()) {
    console.warn("Avatar cleanup skipped: server admin client unavailable", {
      stage: "cleanup_previous",
      code: "admin_unconfigured",
    });
    return true;
  }

  try {
    const admin = createAdminClient();
    const { error: cleanupError } = await admin.storage
      .from(PROFILE_AVATARS_BUCKET)
      .remove([parsedPath.data]);

    if (cleanupError) {
      console.warn("Superseded profile avatar cleanup failed", {
        stage: "cleanup_previous",
        code: "cleanup_failed",
      });
      return true;
    }

    return false;
  } catch (error) {
    console.warn("Superseded profile avatar cleanup threw", {
      stage: "cleanup_previous",
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return true;
  }
}

type RawProfileRow = {
  id: string;
  username: string;
  avatar_type?: string | null;
  avatar_preset_id?: string | null;
  updated_at: string | null;
};

function toSnapshot(row: RawProfileRow): ProfileSnapshot {
  const avatarType: AvatarType =
    row.avatar_type === "preset" || row.avatar_type === "custom"
      ? row.avatar_type
      : "none";
  const avatarPresetId: AvatarPresetId | null =
    avatarType === "preset" &&
    row.avatar_preset_id &&
    isAvatarPresetId(row.avatar_preset_id)
      ? row.avatar_preset_id
      : null;

  return {
    username: row.username,
    avatarType: avatarType === "preset" && !avatarPresetId ? "none" : avatarType,
    avatarPresetId,
    updatedAt: row.updated_at,
  };
}

function isMissingMigrationError(code?: string): boolean {
  return code === "42703" || code === "PGRST202" || code === "42883";
}

function safeRevalidateProfileRoutes() {
  try {
    revalidatePath("/profile");
    revalidatePath("/dashboard");
    revalidatePath("/circles/[circleId]", "page");
    revalidatePath("/circles/new");
  } catch (error) {
    console.error("Failed to revalidate profile routes", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
  }
}

async function loadOwnProfile(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<
  | { ok: true; snapshot: ProfileSnapshot; avatarMigrationReady: boolean }
  | { ok: false; error: string }
> {
  const primary = await supabase
    .from("profiles")
    .select("id, username, avatar_type, avatar_preset_id, updated_at")
    .eq("id", userId)
    .maybeSingle();

  if (!primary.error) {
    if (!primary.data) {
      return { ok: false, error: "Your profile record could not be found." };
    }
    return {
      ok: true,
      snapshot: toSnapshot(primary.data as RawProfileRow),
      avatarMigrationReady: true,
    };
  }

  if (primary.error.code === "42703") {
    const fallback = await supabase
      .from("profiles")
      .select("id, username, updated_at")
      .eq("id", userId)
      .maybeSingle();
    if (fallback.error || !fallback.data) {
      console.error("Failed to load profile row (fallback)", {
        code: fallback.error?.code,
      });
      return {
        ok: false,
        error: "Could not load your current profile. Please try again.",
      };
    }
    return {
      ok: true,
      snapshot: toSnapshot(fallback.data as RawProfileRow),
      avatarMigrationReady: false,
    };
  }

  console.error("Failed to load profile row", {
    code: primary.error.code,
  });
  return {
    ok: false,
    error: "Could not load your current profile. Please try again.",
  };
}

export async function updateProfileAction(input: {
  username: string;
  avatarMode: "keep" | "preset";
  avatarPresetId?: string | null;
}): Promise<ProfileActionResult> {
  const avatarChoice =
    input.avatarMode === "preset"
      ? { mode: "preset" as const, presetId: input.avatarPresetId ?? "" }
      : { mode: "keep" as const };

  const parsed = updateProfileInputSchema.safeParse({
    username: input.username,
    avatarChoice,
  });

  if (!parsed.success) {
    const fieldErrors: Partial<Record<"username" | "avatar", string>> = {};
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === "username" && !fieldErrors.username) {
        fieldErrors.username = issue.message;
      } else if (issue.path[0] === "avatarChoice" && !fieldErrors.avatar) {
        fieldErrors.avatar = "Choose a valid preset avatar.";
      }
    }
    return {
      ok: false,
      fieldErrors,
      error: parsed.error.issues[0]?.message ?? "Check your profile changes.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { ok: false, error: "Sign in to update your profile." };
    }

    const current = await loadOwnProfile(supabase, user.id);
    if (!current.ok) {
      return { ok: false, error: current.error };
    }

    let saved: ProfileSnapshot = { ...current.snapshot };
    let usernameChanged = false;
    let avatarChanged = false;
    let cleanupWarning = false;

    // 1. Update username directly (column-level UPDATE granted only on username).
    if (parsed.data.username !== saved.username) {
      const { data: updatedRow, error: usernameError } = await supabase
        .from("profiles")
        .update({ username: parsed.data.username })
        .eq("id", user.id)
        .select("username, updated_at")
        .single();

      if (usernameError) {
        if (usernameError.code === "23505") {
          return {
            ok: false,
            fieldErrors: { username: "That username is already taken." },
            savedProfile: saved,
          };
        }
        console.error("Failed to update profile username", {
          code: usernameError.code,
        });
        return {
          ok: false,
          error: "Could not save your username. Please try again.",
          savedProfile: saved,
        };
      }

      saved = {
        ...saved,
        username: updatedRow.username as string,
        updatedAt: (updatedRow.updated_at as string | null) ?? saved.updatedAt,
      };
      usernameChanged = true;
    }

    // 2. Update preset avatar strictly via SECURITY DEFINER RPC.
    if (parsed.data.avatarChoice.mode === "preset") {
      const targetPresetId = parsed.data.avatarChoice.presetId;
      const needsPresetUpdate =
        saved.avatarType !== "preset" ||
        saved.avatarPresetId !== targetPresetId;

      if (needsPresetUpdate) {
        if (!current.avatarMigrationReady) {
          if (usernameChanged) safeRevalidateProfileRoutes();
          return {
            ok: false,
            error: usernameChanged
              ? "Your username was saved, but preset avatars aren’t enabled in the database yet."
              : "Preset avatars aren’t enabled in the database yet. Apply the profile avatars migration and retry.",
            savedProfile: saved,
          };
        }

        const { data: previousAvatarPath, error: rpcError } =
          await supabase.rpc("set_profile_preset_avatar", {
            p_preset_id: targetPresetId,
          });

        if (rpcError) {
          console.error("set_profile_preset_avatar RPC failed", {
            code: rpcError.code,
          });
          if (usernameChanged) safeRevalidateProfileRoutes();

          const baseError = isMissingMigrationError(rpcError.code)
            ? "Preset avatars aren’t enabled in the database yet."
            : rpcError.code === "22023"
              ? "Choose a valid preset avatar."
              : rpcError.code === "42501"
                ? "Sign in again to update your avatar."
                : "Could not save your avatar selection. Please try again.";

          return {
            ok: false,
            fieldErrors: { avatar: baseError },
            error: usernameChanged
              ? `Your username was saved, but your avatar could not be updated. ${baseError}`
              : baseError,
            savedProfile: saved,
          };
        }

        saved = {
          ...saved,
          avatarType: "preset",
          avatarPresetId: targetPresetId,
        };
        avatarChanged = true;

        // Clean up the old inactive custom avatar strictly AFTER DB activation succeeds.
        cleanupWarning = await cleanupSupersededAvatar(
          user.id,
          previousAvatarPath,
        );
      }
    }

    if (usernameChanged || avatarChanged) {
      safeRevalidateProfileRoutes();
    }

    const message =
      usernameChanged && avatarChanged
        ? "Profile and avatar updated."
        : usernameChanged
          ? "Username updated."
          : avatarChanged
            ? "Preset avatar updated."
            : "No changes to save.";

    return { ok: true, message, cleanupWarning, savedProfile: saved };
  } catch (error) {
    console.error("Unexpected error updating profile", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      ok: false,
      error: "Could not update your profile. Please try again.",
    };
  }
}

export async function clearProfileAvatarAction(): Promise<ProfileActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { ok: false, error: "Sign in to remove your avatar." };
    }

    const current = await loadOwnProfile(supabase, user.id);
    if (!current.ok) {
      return { ok: false, error: current.error };
    }

    if (!current.avatarMigrationReady) {
      return {
        ok: false,
        error: "Preset avatars aren’t enabled in the database yet.",
        savedProfile: current.snapshot,
      };
    }

    if (current.snapshot.avatarType === "none") {
      return {
        ok: true,
        message: "No avatar is currently set.",
        cleanupWarning: false,
        savedProfile: current.snapshot,
      };
    }

    const wasCustom = current.snapshot.avatarType === "custom";
    const { data: previousAvatarPath, error: rpcError } =
      await supabase.rpc("clear_profile_avatar");
    if (rpcError) {
      console.error("clear_profile_avatar RPC failed", {
        code: rpcError.code,
      });
      return {
        ok: false,
        error: isMissingMigrationError(rpcError.code)
          ? "Preset avatars aren’t enabled in the database yet."
          : "Could not remove your avatar. Please try again.",
        savedProfile: current.snapshot,
      };
    }

    // Only delete the returned previous custom object AFTER clear_profile_avatar succeeds.
    const cleanupWarning = await cleanupSupersededAvatar(
      user.id,
      previousAvatarPath,
    );

    safeRevalidateProfileRoutes();

    return {
      ok: true,
      message: wasCustom ? "Profile photo removed." : "Preset avatar removed.",
      cleanupWarning,
      savedProfile: {
        ...current.snapshot,
        avatarType: "none",
        avatarPresetId: null,
      },
    };
  } catch (error) {
    console.error("Unexpected error clearing profile avatar", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      ok: false,
      error: "Could not remove your avatar. Please try again.",
    };
  }
}
