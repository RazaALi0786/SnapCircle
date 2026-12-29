"use server";

import { revalidatePath } from "next/cache";
import {
  isCircleAvatarPresetId,
  type CircleAvatarPresetId,
} from "@/features/circles/avatar-presets";
import {
  CIRCLE_AVATARS_BUCKET,
  clearCircleAvatarInputSchema,
  isValidCircleAvatarPathForCircle,
  setCirclePresetAvatarInputSchema,
  type CircleAvatarActionResult,
  type CircleAvatarSnapshot,
  type CircleAvatarType,
} from "@/features/circles/avatar-schemas";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type RawCircleAvatarRow = {
  id: string;
  owner_id: string;
  avatar_type?: string | null;
  avatar_preset_id?: string | null;
  updated_at: string | null;
};

function toSnapshot(row: RawCircleAvatarRow): CircleAvatarSnapshot {
  const avatarType: CircleAvatarType =
    row.avatar_type === "preset" || row.avatar_type === "custom"
      ? row.avatar_type
      : "none";
  const avatarPresetId: CircleAvatarPresetId | null =
    avatarType === "preset" &&
    row.avatar_preset_id &&
    isCircleAvatarPresetId(row.avatar_preset_id)
      ? row.avatar_preset_id
      : null;

  return {
    avatarType: avatarType === "preset" && !avatarPresetId ? "none" : avatarType,
    avatarPresetId,
    updatedAt: row.updated_at,
  };
}

function isMissingMigrationError(code?: string): boolean {
  return code === "42703" || code === "PGRST202" || code === "42883";
}

function safeRevalidateCircleRoutes(circleId: string) {
  try {
    revalidatePath(`/circles/${circleId}`);
    revalidatePath("/dashboard");
  } catch (error) {
    console.error("Failed to revalidate circle avatar routes", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
  }
}

/**
 * Deletes a superseded inactive circle avatar object strictly AFTER the
 * database RPC has moved the active pointer. Never accepts a client-provided
 * path; verifies the RPC-returned path matches the strict lowercase format
 * and belongs to the expected circle UUID folder.
 *
 * Returns true if cleanup failed (caller must still report DB success).
 * Logs only safe metadata — never logs paths, URLs, credentials, or tokens.
 */
async function cleanupSupersededCircleAvatar(
  circleId: string,
  previousPath: unknown,
): Promise<boolean> {
  if (typeof previousPath !== "string" || previousPath.length === 0) {
    return false;
  }

  if (!isValidCircleAvatarPathForCircle(circleId, previousPath)) {
    console.warn("Skipped circle avatar cleanup due to unexpected RPC path", {
      stage: "cleanup_previous",
      code: "invalid_path",
    });
    return true;
  }

  if (!isSupabaseAdminConfigured()) {
    console.warn(
      "Circle avatar cleanup skipped: server admin client unavailable",
      {
        stage: "cleanup_previous",
        code: "admin_unconfigured",
      },
    );
    return true;
  }

  try {
    const admin = createAdminClient();
    const { error: cleanupError } = await admin.storage
      .from(CIRCLE_AVATARS_BUCKET)
      .remove([previousPath]);

    if (cleanupError) {
      console.warn("Superseded circle avatar cleanup failed", {
        stage: "cleanup_previous",
        code: "cleanup_failed",
      });
      return true;
    }

    return false;
  } catch (error) {
    console.warn("Superseded circle avatar cleanup threw", {
      stage: "cleanup_previous",
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return true;
  }
}

async function loadOwnedCircle(
  supabase: Awaited<ReturnType<typeof createClient>>,
  circleId: string,
  userId: string,
): Promise<
  | { ok: true; snapshot: CircleAvatarSnapshot; avatarMigrationReady: boolean }
  | { ok: false; error: string }
> {
  const primary = await supabase
    .from("circles")
    .select("id, owner_id, avatar_type, avatar_preset_id, updated_at")
    .eq("id", circleId)
    .maybeSingle();

  if (!primary.error) {
    if (!primary.data || primary.data.owner_id !== userId) {
      return {
        ok: false,
        error: "Only circle owners can update this circle avatar.",
      };
    }
    return {
      ok: true,
      snapshot: toSnapshot(primary.data as RawCircleAvatarRow),
      avatarMigrationReady: true,
    };
  }

  if (primary.error.code === "42703") {
    const fallback = await supabase
      .from("circles")
      .select("id, owner_id, updated_at")
      .eq("id", circleId)
      .maybeSingle();

    if (fallback.error) {
      console.error("Failed to load circle avatar row (fallback)", {
        code: fallback.error.code,
      });
      return {
        ok: false,
        error: "Could not verify circle access. Please try again.",
      };
    }

    if (!fallback.data || fallback.data.owner_id !== userId) {
      return {
        ok: false,
        error: "Only circle owners can update this circle avatar.",
      };
    }

    return {
      ok: true,
      snapshot: toSnapshot(fallback.data as RawCircleAvatarRow),
      avatarMigrationReady: false,
    };
  }

  console.error("Failed to load circle avatar row", {
    code: primary.error.code,
  });
  return {
    ok: false,
    error: "Could not load this circle. Please try again.",
  };
}

export async function setCirclePresetAvatarAction(input: {
  circleId: string;
  presetId: string;
}): Promise<CircleAvatarActionResult> {
  const parsed = setCirclePresetAvatarInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Choose a valid preset avatar.",
    };
  }

  const circleId = parsed.data.circleId.toLowerCase();
  const presetId = parsed.data.presetId;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { ok: false, error: "Sign in to update this circle avatar." };
    }

    const current = await loadOwnedCircle(supabase, circleId, user.id);
    if (!current.ok) {
      return { ok: false, error: current.error };
    }

    if (!current.avatarMigrationReady) {
      return {
        ok: false,
        error: "Circle avatars aren’t enabled in the database yet.",
        savedAvatar: current.snapshot,
      };
    }

    if (
      current.snapshot.avatarType === "preset" &&
      current.snapshot.avatarPresetId === presetId
    ) {
      return {
        ok: true,
        message: "Circle avatar is already set to this preset.",
        cleanupWarning: false,
        savedAvatar: current.snapshot,
      };
    }

    const { data: previousAvatarPath, error: rpcError } = await supabase.rpc(
      "set_circle_preset_avatar",
      {
        p_circle_id: circleId,
        p_preset_id: presetId,
      },
    );

    if (rpcError) {
      console.error("set_circle_preset_avatar RPC failed", {
        code: rpcError.code,
      });

      const errorMessage = isMissingMigrationError(rpcError.code)
        ? "Circle avatars aren’t enabled in the database yet."
        : rpcError.code === "22023"
          ? "Choose a valid circle avatar preset."
          : rpcError.code === "42501"
            ? "Only circle owners can update this circle avatar."
            : "Could not save the circle avatar. Please try again.";

      return {
        ok: false,
        error: errorMessage,
        savedAvatar: current.snapshot,
      };
    }

    // Only delete the returned previous custom object AFTER DB update succeeds.
    const cleanupWarning = await cleanupSupersededCircleAvatar(
      circleId,
      previousAvatarPath,
    );

    safeRevalidateCircleRoutes(circleId);

    return {
      ok: true,
      message: "Circle avatar updated.",
      cleanupWarning,
      savedAvatar: {
        ...current.snapshot,
        avatarType: "preset",
        avatarPresetId: presetId,
      },
    };
  } catch (error) {
    console.error("Unexpected error setting circle preset avatar", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      ok: false,
      error: "Could not update the circle avatar. Please try again.",
    };
  }
}

export async function clearCircleAvatarAction(input: {
  circleId: string;
}): Promise<CircleAvatarActionResult> {
  const parsed = clearCircleAvatarInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid circle." };
  }

  const circleId = parsed.data.circleId.toLowerCase();

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { ok: false, error: "Sign in to remove this circle avatar." };
    }

    const current = await loadOwnedCircle(supabase, circleId, user.id);
    if (!current.ok) {
      return { ok: false, error: current.error };
    }

    if (!current.avatarMigrationReady) {
      return {
        ok: false,
        error: "Circle avatars aren’t enabled in the database yet.",
        savedAvatar: current.snapshot,
      };
    }

    if (current.snapshot.avatarType === "none") {
      return {
        ok: true,
        message: "No circle avatar is currently set.",
        cleanupWarning: false,
        savedAvatar: current.snapshot,
      };
    }

    const wasCustom = current.snapshot.avatarType === "custom";
    const { data: previousAvatarPath, error: rpcError } = await supabase.rpc(
      "clear_circle_avatar",
      {
        p_circle_id: circleId,
      },
    );

    if (rpcError) {
      console.error("clear_circle_avatar RPC failed", {
        code: rpcError.code,
      });

      const errorMessage = isMissingMigrationError(rpcError.code)
        ? "Circle avatars aren’t enabled in the database yet."
        : rpcError.code === "42501"
          ? "Only circle owners can remove this circle avatar."
          : "Could not remove the circle avatar. Please try again.";

      return {
        ok: false,
        error: errorMessage,
        savedAvatar: current.snapshot,
      };
    }

    // Only delete the returned previous custom object AFTER DB update succeeds.
    const cleanupWarning = await cleanupSupersededCircleAvatar(
      circleId,
      previousAvatarPath,
    );

    safeRevalidateCircleRoutes(circleId);

    return {
      ok: true,
      message: wasCustom ? "Circle photo removed." : "Circle avatar removed.",
      cleanupWarning,
      savedAvatar: {
        ...current.snapshot,
        avatarType: "none",
        avatarPresetId: null,
      },
    };
  } catch (error) {
    console.error("Unexpected error clearing circle avatar", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      ok: false,
      error: "Could not remove the circle avatar. Please try again.",
    };
  }
}
