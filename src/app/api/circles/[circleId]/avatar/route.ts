import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import {
  CIRCLE_AVATAR_SIGNED_URL_TTL_SECONDS,
  CIRCLE_AVATARS_BUCKET,
  isValidCircleAvatarPathForCircle,
} from "@/features/circles/avatar-schemas";
import {
  MAX_CIRCLE_AVATAR_BYTES,
  validateCircleAvatarBytes,
} from "@/features/circles/avatar-validation";
import { circleIdSchema } from "@/features/circles/schemas";
import { checkSameOriginRequest } from "@/lib/http/origin-check";
import { optimizeAvatarToWebp } from "@/lib/images/optimize";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const MULTIPART_OVERHEAD_ALLOWANCE_BYTES = 256 * 1024;
const MAX_REQUEST_CONTENT_LENGTH =
  MAX_CIRCLE_AVATAR_BYTES + MULTIPART_OVERHEAD_ALLOWANCE_BYTES;

function jsonResponse(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function safeRevalidateCircleRoutes(circleId: string) {
  try {
    revalidatePath(`/circles/${circleId}`);
    revalidatePath("/dashboard");
  } catch (error) {
    console.error("Failed to revalidate routes after circle avatar upload", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ circleId: string }> },
) {
  // 1. Enforce strict same-origin protection before reading any body bytes.
  const originCheck = checkSameOriginRequest(request);
  if (originCheck === "misconfigured") {
    console.error(
      "Circle avatar upload route missing or invalid NEXT_PUBLIC_SITE_URL",
      { stage: "origin_check" },
    );
    return jsonResponse(
      { ok: false, error: "Circle photo uploads are unavailable right now." },
      500,
    );
  }
  if (originCheck !== "ok") {
    return jsonResponse(
      { ok: false, error: "Cross-origin upload requests are not allowed." },
      403,
    );
  }

  if (!isSupabaseConfigured()) {
    return jsonResponse(
      { ok: false, error: "Authentication service is unavailable." },
      500,
    );
  }

  // 2. Validate route circle UUID and normalize to lowercase to match DB path regex.
  const { circleId: rawCircleId } = await context.params;
  const parsedCircleId = circleIdSchema.safeParse(rawCircleId);
  if (!parsedCircleId.success) {
    return jsonResponse({ ok: false, error: "Invalid circle." }, 400);
  }
  const circleId = parsedCircleId.data.toLowerCase();

  // 3. Authenticate strictly via existing cookie-based SSR client.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonResponse(
      { ok: false, error: "Sign in to update this circle photo." },
      401,
    );
  }

  const verifiedUserId = user.id;

  // 4. Verify current circle ownership BEFORE accepting/reading any uploaded bytes.
  const { data: circleRow, error: circleError } = await supabase
    .from("circles")
    .select("id, owner_id")
    .eq("id", circleId)
    .maybeSingle();

  if (circleError) {
    console.error("Circle avatar upload ownership check failed", {
      stage: "ownership_check",
      code: circleError.code,
    });
    return jsonResponse(
      { ok: false, error: "Could not verify circle access. Please try again." },
      500,
    );
  }

  if (!circleRow || circleRow.owner_id !== verifiedUserId) {
    return jsonResponse(
      { ok: false, error: "Only circle owners can update this circle photo." },
      403,
    );
  }

  // 5. Ensure server-only admin client is configured.
  if (!isSupabaseAdminConfigured()) {
    console.error(
      "Circle avatar upload route missing server admin configuration",
    );
    return jsonResponse(
      { ok: false, error: "Circle photo uploads are unavailable right now." },
      500,
    );
  }

  // 6. Reject non-multipart or oversized requests early when headers are present.
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("multipart/form-data")) {
    return jsonResponse(
      { ok: false, error: "Upload must be submitted as multipart form data." },
      400,
    );
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const parsedLength = Number(contentLengthHeader);
    if (
      Number.isFinite(parsedLength) &&
      parsedLength > MAX_REQUEST_CONTENT_LENGTH
    ) {
      return jsonResponse(
        { ok: false, error: "Circle photos must be 5 MB or smaller." },
        413,
      );
    }
  }

  // 7. Parse FormData and accept strictly one field named "file".
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse(
      { ok: false, error: "Could not read the uploaded file." },
      400,
    );
  }

  const entries = [...formData.entries()];
  if (entries.length !== 1 || entries[0][0] !== "file") {
    return jsonResponse(
      { ok: false, error: "Submit exactly one image file field named file." },
      400,
    );
  }

  const fileValue = entries[0][1];
  if (!(fileValue instanceof File)) {
    return jsonResponse(
      { ok: false, error: "Submit a valid image file." },
      400,
    );
  }

  if (fileValue.size < 1) {
    return jsonResponse(
      { ok: false, error: "Choose a non-empty JPEG, PNG, or WebP image." },
      400,
    );
  }

  if (fileValue.size > MAX_CIRCLE_AVATAR_BYTES) {
    return jsonResponse(
      { ok: false, error: "Circle photos must be 5 MB or smaller." },
      413,
    );
  }

  // 8. Validate actual file bytes (magic bytes) and derive canonical extension/MIME.
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await fileValue.arrayBuffer());
  } catch {
    return jsonResponse(
      { ok: false, error: "Could not read the uploaded file." },
      400,
    );
  }

  const validation = await validateCircleAvatarBytes(bytes, {
    filename: fileValue.name,
    declaredMime: fileValue.type,
  });
  if (!validation.ok) {
    return jsonResponse(
      { ok: false, error: validation.error },
      validation.status,
    );
  }

  // 9. Re-encode validated bytes to a 256x256 metadata-stripped WebP before upload.
  const optimized = await optimizeAvatarToWebp(bytes);
  if (!optimized.ok) {
    return jsonResponse(
      { ok: false, error: optimized.error },
      optimized.status,
    );
  }

  // 10. Generate storage path strictly on the server from validated circle UUID & WebP output.
  const generatedPath = `${circleId}/${randomUUID().toLowerCase()}.${optimized.extension}`;

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    console.error("Circle avatar upload route failed to initialize admin client");
    return jsonResponse(
      { ok: false, error: "Circle photo uploads are unavailable right now." },
      500,
    );
  }

  // 11. Upload optimized WebP bytes to private circle-avatars bucket (upsert: false).
  try {
    const { error: uploadError } = await admin.storage
      .from(CIRCLE_AVATARS_BUCKET)
      .upload(generatedPath, optimized.data, {
        contentType: optimized.mimeType,
        upsert: false,
      });

    if (uploadError) {
      console.error("Circle avatar storage upload failed", {
        stage: "upload",
      });
      return jsonResponse(
        { ok: false, error: "Could not save the circle photo. Please try again." },
        500,
      );
    }
  } catch (error) {
    console.error("Circle avatar storage upload threw", {
      stage: "upload",
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return jsonResponse(
      { ok: false, error: "Could not save the circle photo. Please try again." },
      500,
    );
  }

  // 11. Activate strictly via service_role-only RPC with verified owner ID checked under FOR UPDATE.
  let previousAvatarPath: string | null = null;
  try {
    const { data: previousPathData, error: rpcError } = await admin.rpc(
      "set_circle_custom_avatar",
      {
        p_circle_id: circleId,
        p_expected_owner_id: verifiedUserId,
        p_avatar_path: generatedPath,
      },
    );

    if (rpcError) {
      let rollbackFailed = false;
      try {
        const { error: rollbackError } = await admin.storage
          .from(CIRCLE_AVATARS_BUCKET)
          .remove([generatedPath]);
        rollbackFailed = Boolean(rollbackError);
      } catch {
        rollbackFailed = true;
      }

      console.error("Circle avatar activation RPC failed", {
        stage: "activate",
        code: rpcError.code,
        rollbackFailed,
      });

      if (rpcError.code === "42501") {
        return jsonResponse(
          {
            ok: false,
            error: "Only the current circle owner can update this circle photo.",
          },
          403,
        );
      }

      return jsonResponse(
        {
          ok: false,
          error: "Could not activate the circle photo. Please try again.",
        },
        500,
      );
    }

    if (
      previousPathData !== generatedPath &&
      isValidCircleAvatarPathForCircle(circleId, previousPathData)
    ) {
      previousAvatarPath = previousPathData;
    } else if (typeof previousPathData === "string" && previousPathData.length > 0 && previousPathData !== generatedPath) {
      console.warn("Skipped circle avatar cleanup due to unexpected RPC path", {
        stage: "cleanup_previous",
        code: "invalid_path",
      });
    }
  } catch (error) {
    let rollbackFailed = false;
    try {
      const { error: rollbackError } = await admin.storage
        .from(CIRCLE_AVATARS_BUCKET)
        .remove([generatedPath]);
      rollbackFailed = Boolean(rollbackError);
    } catch {
      rollbackFailed = true;
    }

    console.error("Circle avatar activation threw unexpectedly", {
      stage: "activate",
      name: error instanceof Error ? error.name : "UnknownError",
      rollbackFailed,
    });

    return jsonResponse(
      {
        ok: false,
        error: "Could not activate the circle photo. Please try again.",
      },
      500,
    );
  }

  // 12. Database activation succeeded and is now authoritative.
  // Best-effort cleanup of superseded inactive object (never fails HTTP 200).
  let cleanupWarning = false;
  if (previousAvatarPath) {
    try {
      const { error: cleanupError } = await admin.storage
        .from(CIRCLE_AVATARS_BUCKET)
        .remove([previousAvatarPath]);
      if (cleanupError) {
        cleanupWarning = true;
        console.warn("Superseded circle avatar cleanup failed", {
          stage: "cleanup_previous",
        });
      }
    } catch (error) {
      cleanupWarning = true;
      console.warn("Superseded circle avatar cleanup threw", {
        stage: "cleanup_previous",
        name: error instanceof Error ? error.name : "UnknownError",
      });
    }
  }

  // 13. Best-effort signed URL using the authenticated cookie client (verifies SELECT RLS).
  // Never uses the admin client to sign URLs.
  let customImageUrl: string | null = null;
  try {
    const { data: signedData, error: signError } = await supabase.storage
      .from(CIRCLE_AVATARS_BUCKET)
      .createSignedUrl(generatedPath, CIRCLE_AVATAR_SIGNED_URL_TTL_SECONDS);

    if (signError || !signedData?.signedUrl) {
      console.warn("Failed to sign newly activated circle avatar", {
        stage: "sign_active_avatar",
      });
    } else {
      customImageUrl = signedData.signedUrl;
    }
  } catch (error) {
    console.warn("Unexpected error signing newly activated circle avatar", {
      stage: "sign_active_avatar",
      name: error instanceof Error ? error.name : "UnknownError",
    });
  }

  safeRevalidateCircleRoutes(circleId);

  return jsonResponse(
    {
      ok: true,
      message: "Circle photo updated.",
      avatar: {
        avatarType: "custom",
        avatarPresetId: null,
        customImageUrl,
      },
      cleanupWarning,
    },
    200,
  );
}
