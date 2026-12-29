"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import {
  CIRCLE_AVATARS_BUCKET,
  isValidCircleAvatarPathForCircle,
} from "@/features/circles/avatar-schemas";
import {
  circleIdSchema,
  circleSchema,
  invitationSchema,
  invitationTokenSchema,
  type CircleActionState,
  type CircleFieldErrors,
} from "@/features/circles/schemas";

function parseCircleForm(formData: FormData) {
  return circleSchema.safeParse({
    name: formData.get("name") ?? "",
    description: formData.get("description") ?? "",
  });
}

function getCircleFieldErrors(
  issues: { path: PropertyKey[]; message: string }[],
) {
  const fieldErrors: CircleFieldErrors = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if ((field === "name" || field === "description") && !fieldErrors[field]) {
      fieldErrors[field] = issue.message;
    }
  }
  return fieldErrors;
}

export async function createCircleAction(
  _previousState: CircleActionState,
  formData: FormData,
): Promise<CircleActionState> {
  const parsed = parseCircleForm(formData);
  if (!parsed.success) {
    return { fieldErrors: getCircleFieldErrors(parsed.error.issues) };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Fcircles%2Fnew");

  const { data: circleId, error } = await supabase.rpc("create_circle", {
    p_name: parsed.data.name,
    p_description: parsed.data.description || null,
  });

  if (error || !circleId) {
    return {
      error: error?.message ?? "Could not create the circle. Please try again.",
    };
  }

  revalidatePath("/dashboard");
  redirect(`/circles/${circleId}`);
}

export async function updateCircleAction(
  _previousState: CircleActionState,
  formData: FormData,
): Promise<CircleActionState> {
  const parsed = parseCircleForm(formData);
  const circleId = circleIdSchema.safeParse(formData.get("circleId"));
  if (!circleId.success) return { error: "Invalid circle." };
  if (!parsed.success) {
    return { fieldErrors: getCircleFieldErrors(parsed.error.issues) };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    redirect(`/login?next=${encodeURIComponent(`/circles/${circleId.data}`)}`);

  const { error } = await supabase.rpc("update_circle", {
    p_circle_id: circleId.data,
    p_name: parsed.data.name,
    p_description: parsed.data.description || null,
  });

  if (error) return { error: error.message };

  revalidatePath(`/circles/${circleId.data}`);
  revalidatePath("/dashboard");
  return {};
}

export async function deleteCircleAction(formData: FormData) {
  const circleId = circleIdSchema.parse(formData.get("circleId"));
  const normalizedCircleId = circleId.toLowerCase();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Fdashboard");

  let circleOwnerId: string | null = null;
  let activeAvatarPath: string | null = null;

  const primaryCircle = await supabase
    .from("circles")
    .select("owner_id, avatar_type, avatar_path")
    .eq("id", circleId)
    .maybeSingle();

  if (primaryCircle.error?.code === "42703") {
    const fallbackCircle = await supabase
      .from("circles")
      .select("owner_id")
      .eq("id", circleId)
      .maybeSingle();
    circleOwnerId = fallbackCircle.data?.owner_id ?? null;
  } else if (!primaryCircle.error && primaryCircle.data) {
    circleOwnerId = primaryCircle.data.owner_id as string;
    if (
      primaryCircle.data.avatar_type === "custom" &&
      isValidCircleAvatarPathForCircle(
        normalizedCircleId,
        primaryCircle.data.avatar_path,
      )
    ) {
      activeAvatarPath = primaryCircle.data.avatar_path;
    }
  }

  if (!circleOwnerId || circleOwnerId !== user.id) {
    redirect(`/circles/${circleId}?error=delete`);
  }

  const { data: mediaRows, error: mediaReadError } = await supabase
    .from("media")
    .select("storage_path")
    .eq("circle_id", circleId);
  if (mediaReadError) redirect(`/circles/${circleId}?error=delete-storage`);

  const storagePaths = (mediaRows ?? []).map((media) => media.storage_path);
  for (let offset = 0; offset < storagePaths.length; offset += 100) {
    const { error: storageDeleteError } = await supabase.storage
      .from("circle-media")
      .remove(storagePaths.slice(offset, offset + 100));
    if (storageDeleteError) {
      redirect(`/circles/${circleId}?error=delete-storage`);
    }
  }

  const { error } = await supabase.rpc("delete_circle", {
    p_circle_id: circleId,
  });
  if (error) redirect(`/circles/${circleId}?error=delete`);

  // Clean up the circle's custom avatar object strictly AFTER DB deletion succeeds.
  let avatarCleanupWarning = false;
  if (activeAvatarPath) {
    if (!isSupabaseAdminConfigured()) {
      avatarCleanupWarning = true;
      console.warn(
        "Circle avatar cleanup skipped after deletion: admin client unavailable",
        { stage: "delete_circle_avatar", code: "admin_unconfigured" },
      );
    } else {
      try {
        const admin = createAdminClient();
        const { error: cleanupError } = await admin.storage
          .from(CIRCLE_AVATARS_BUCKET)
          .remove([activeAvatarPath]);
        if (cleanupError) {
          avatarCleanupWarning = true;
          console.warn("Circle avatar cleanup failed after circle deletion", {
            stage: "delete_circle_avatar",
            code: "cleanup_failed",
          });
        }
      } catch (cleanupException) {
        avatarCleanupWarning = true;
        console.warn("Circle avatar cleanup threw after circle deletion", {
          stage: "delete_circle_avatar",
          name:
            cleanupException instanceof Error
              ? cleanupException.name
              : "UnknownError",
        });
      }
    }
  }

  revalidatePath("/dashboard");
  redirect(
    avatarCleanupWarning
      ? "/dashboard?notice=circle-deleted-cleanup-warning"
      : "/dashboard",
  );
}

export async function removeCircleMemberAction(formData: FormData) {
  const circleId = circleIdSchema.parse(formData.get("circleId"));
  const userId = circleIdSchema.parse(formData.get("userId"));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    redirect(`/login?next=${encodeURIComponent(`/circles/${circleId}`)}`);

  const { error } = await supabase.rpc("remove_circle_member", {
    p_circle_id: circleId,
    p_user_id: userId,
  });
  if (error) redirect(`/circles/${circleId}?error=remove-member`);

  revalidatePath(`/circles/${circleId}`);
  revalidatePath("/dashboard");
  redirect(`/circles/${circleId}`);
}

export async function createInvitationAction(
  _previousState: CircleActionState,
  formData: FormData,
): Promise<CircleActionState> {
  const parsed = invitationSchema.safeParse({
    circleId: formData.get("circleId"),
    expiresInHours: formData.get("expiresInHours"),
  });
  if (!parsed.success) return { error: "Choose a valid invitation expiry." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    redirect(
      `/login?next=${encodeURIComponent(`/circles/${parsed.data.circleId}`)}`,
    );

  const { data: token, error } = await supabase.rpc(
    "create_circle_invitation",
    {
      p_circle_id: parsed.data.circleId,
      p_expires_in_hours: parsed.data.expiresInHours,
    },
  );
  if (error || !token) {
    return { error: error?.message ?? "Could not create the invitation." };
  }

  const requestHeaders = await headers();
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL ?? requestHeaders.get("origin");
  if (!baseUrl) {
    return {
      error:
        "Could not determine this app's URL. Set NEXT_PUBLIC_SITE_URL and try again.",
    };
  }

  let invitationUrl: string;
  try {
    const parsedBaseUrl = new URL(baseUrl);
    if (!["http:", "https:"].includes(parsedBaseUrl.protocol)) {
      return { error: "The configured app URL must use HTTP or HTTPS." };
    }
    invitationUrl = new URL(`/join/${token}`, parsedBaseUrl).toString();
  } catch {
    return { error: "The configured app URL is invalid." };
  }
  revalidatePath(`/circles/${parsed.data.circleId}`);
  return { invitationUrl };
}

export async function revokeInvitationAction(formData: FormData) {
  const circleId = circleIdSchema.parse(formData.get("circleId"));
  const invitationId = circleIdSchema.parse(formData.get("invitationId"));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    redirect(`/login?next=${encodeURIComponent(`/circles/${circleId}`)}`);

  const { error } = await supabase.rpc("revoke_circle_invitation", {
    p_invitation_id: invitationId,
  });
  if (error) redirect(`/circles/${circleId}?error=revoke-invite`);

  revalidatePath(`/circles/${circleId}`);
  redirect(`/circles/${circleId}`);
}

export async function acceptCircleInvitationAction(formData: FormData) {
  const token = invitationTokenSchema.parse(formData.get("token"));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/join/${token}`)}`);

  const { data: circleId, error } = await supabase.rpc(
    "accept_circle_invitation",
    { p_token: token },
  );
  if (error || !circleId) redirect(`/join/${token}?error=invalid`);

  revalidatePath("/dashboard");
  redirect(`/circles/${circleId}`);
}
