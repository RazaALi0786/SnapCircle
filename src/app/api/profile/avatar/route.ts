import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import {
  MAX_AVATAR_BYTES,
  validateAvatarBytes,
} from "@/features/profile/avatar-validation";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const PROFILE_AVATARS_BUCKET = "profile-avatars";
const AVATAR_SIGNED_URL_TTL_SECONDS = 60 * 60;
const MULTIPART_OVERHEAD_ALLOWANCE_BYTES = 256 * 1024;
const MAX_REQUEST_CONTENT_LENGTH =
  MAX_AVATAR_BYTES + MULTIPART_OVERHEAD_ALLOWANCE_BYTES;

function jsonResponse(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

const DEV_ALLOWED_LOCAL_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
]);

type OriginCheckResult = "ok" | "forbidden" | "misconfigured";

function parseCanonicalOrigin(rawValue: string): {
  origin: string;
  protocol: string;
  hostname: string;
} | null {
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed === "null") return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return {
      origin: parsed.origin,
      protocol: parsed.protocol,
      hostname: parsed.hostname.toLowerCase(),
    };
  } catch {
    return null;
  }
}

function isLoopbackHostname(hostname: string): boolean {
  return DEV_ALLOWED_LOCAL_HOSTNAMES.has(hostname);
}

/**
 * Validates same-origin upload requests without trusting incoming Host or
 * X-Forwarded-Host headers (never uses request.nextUrl.origin).
 *
 * - Production: strictly requires NEXT_PUBLIC_SITE_URL (https, or http only for
 *   loopback local `next start` testing) and fails closed if missing/invalid.
 * - Development: uses NEXT_PUBLIC_SITE_URL when set, otherwise allows only
 *   explicit localhost/loopback origins (localhost, 127.0.0.1, [::1]).
 * - Always requires a valid canonical Origin header (rejects missing/null/malformed).
 * - When Sec-Fetch-Site is present, requires it to be "same-origin".
 */
function checkSameOriginRequest(request: NextRequest): OriginCheckResult {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") {
    return "forbidden";
  }

  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return "forbidden";
  }

  const parsedOrigin = parseCanonicalOrigin(originHeader);
  if (!parsedOrigin || parsedOrigin.origin !== originHeader.trim()) {
    return "forbidden";
  }

  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configuredSiteUrl) {
    const parsedSite = parseCanonicalOrigin(configuredSiteUrl);
    if (!parsedSite) {
      return "misconfigured";
    }
    if (
      process.env.NODE_ENV === "production" &&
      parsedSite.protocol !== "https:" &&
      !isLoopbackHostname(parsedSite.hostname)
    ) {
      return "misconfigured";
    }
    return parsedOrigin.origin === parsedSite.origin ? "ok" : "forbidden";
  }

  if (process.env.NODE_ENV === "production") {
    return "misconfigured";
  }

  return isLoopbackHostname(parsedOrigin.hostname) ? "ok" : "forbidden";
}

function safeRevalidateProfileRoutes() {
  try {
    revalidatePath("/profile");
    revalidatePath("/dashboard");
  } catch (error) {
    console.error("Failed to revalidate routes after avatar upload", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
  }
}

export async function POST(request: NextRequest) {
  // 1. Enforce strict same-origin protection before reading any body bytes.
  const originCheck = checkSameOriginRequest(request);
  if (originCheck === "misconfigured") {
    console.error("Avatar upload route missing or invalid NEXT_PUBLIC_SITE_URL", {
      stage: "origin_check",
    });
    return jsonResponse(
      { ok: false, error: "Profile photo uploads are unavailable right now." },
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

  // 2. Authenticate strictly via existing cookie-based SSR client.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonResponse(
      { ok: false, error: "Sign in to upload a profile photo." },
      401,
    );
  }

  const verifiedUserId = user.id;

  // 3. Ensure server-only admin client is configured.
  if (!isSupabaseAdminConfigured()) {
    console.error("Avatar upload route missing server admin configuration");
    return jsonResponse(
      { ok: false, error: "Profile photo uploads are unavailable right now." },
      500,
    );
  }

  // 4. Reject oversized or non-multipart requests early when headers are present.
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
        { ok: false, error: "Profile photos must be 5 MB or smaller." },
        413,
      );
    }
  }

  // 5. Parse FormData and accept strictly one field named "file".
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

  if (fileValue.size > MAX_AVATAR_BYTES) {
    return jsonResponse(
      { ok: false, error: "Profile photos must be 5 MB or smaller." },
      413,
    );
  }

  // 6. Validate actual file bytes (magic bytes) and derive canonical extension/MIME.
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await fileValue.arrayBuffer());
  } catch {
    return jsonResponse(
      { ok: false, error: "Could not read the uploaded file." },
      400,
    );
  }

  const validation = await validateAvatarBytes(bytes, {
    filename: fileValue.name,
    declaredMime: fileValue.type,
  });
  if (!validation.ok) {
    return jsonResponse(
      { ok: false, error: validation.error },
      validation.status,
    );
  }

  // 7. Generate storage path strictly on the server from verified user ID & detected format.
  const generatedPath = `${verifiedUserId}/${randomUUID().toLowerCase()}.${validation.extension}`;

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    console.error("Avatar upload route failed to initialize admin client");
    return jsonResponse(
      { ok: false, error: "Profile photo uploads are unavailable right now." },
      500,
    );
  }

  // 8. Upload verified bytes to private profile-avatars bucket (upsert: false).
  try {
    const { error: uploadError } = await admin.storage
      .from(PROFILE_AVATARS_BUCKET)
      .upload(generatedPath, bytes, {
        contentType: validation.mimeType,
        upsert: false,
      });

    if (uploadError) {
      console.error("Profile avatar storage upload failed", {
        stage: "upload",
      });
      return jsonResponse(
        { ok: false, error: "Could not save your profile photo. Please try again." },
        500,
      );
    }
  } catch (error) {
    console.error("Profile avatar storage upload threw", {
      stage: "upload",
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return jsonResponse(
      { ok: false, error: "Could not save your profile photo. Please try again." },
      500,
    );
  }

  // 9. Activate strictly via service_role-only RPC.
  let previousAvatarPath: string | null = null;
  try {
    const { data: previousPathData, error: rpcError } = await admin.rpc(
      "set_profile_custom_avatar",
      {
        p_user_id: verifiedUserId,
        p_avatar_path: generatedPath,
      },
    );

    if (rpcError) {
      let rollbackFailed = false;
      try {
        const { error: rollbackError } = await admin.storage
          .from(PROFILE_AVATARS_BUCKET)
          .remove([generatedPath]);
        rollbackFailed = Boolean(rollbackError);
      } catch {
        rollbackFailed = true;
      }

      console.error("Profile avatar activation RPC failed", {
        stage: "activate",
        code: rpcError.code,
        rollbackFailed,
      });

      return jsonResponse(
        {
          ok: false,
          error: "Could not activate your profile photo. Please try again.",
        },
        500,
      );
    }

    if (
      typeof previousPathData === "string" &&
      previousPathData.length > 0 &&
      previousPathData !== generatedPath &&
      previousPathData.startsWith(`${verifiedUserId}/`)
    ) {
      previousAvatarPath = previousPathData;
    }
  } catch (error) {
    let rollbackFailed = false;
    try {
      const { error: rollbackError } = await admin.storage
        .from(PROFILE_AVATARS_BUCKET)
        .remove([generatedPath]);
      rollbackFailed = Boolean(rollbackError);
    } catch {
      rollbackFailed = true;
    }

    console.error("Profile avatar activation threw unexpectedly", {
      stage: "activate",
      name: error instanceof Error ? error.name : "UnknownError",
      rollbackFailed,
    });

    return jsonResponse(
      {
        ok: false,
        error: "Could not activate your profile photo. Please try again.",
      },
      500,
    );
  }

  // 10. Database activation succeeded and is now authoritative.
  // Best-effort cleanup of superseded inactive object (never fails the response).
  let cleanupWarning = false;
  if (previousAvatarPath) {
    try {
      const { error: cleanupError } = await admin.storage
        .from(PROFILE_AVATARS_BUCKET)
        .remove([previousAvatarPath]);
      if (cleanupError) {
        cleanupWarning = true;
        console.warn("Superseded profile avatar cleanup failed", {
          stage: "cleanup_previous",
        });
      }
    } catch (error) {
      cleanupWarning = true;
      console.warn("Superseded profile avatar cleanup threw", {
        stage: "cleanup_previous",
        name: error instanceof Error ? error.name : "UnknownError",
      });
    }
  }

  // 11. Best-effort signed URL using the authenticated cookie client (verifies SELECT RLS).
  // Failure here MUST NOT delete the active avatar or fail the HTTP 200 response.
  let customImageUrl: string | null = null;
  try {
    const { data: signedData, error: signError } = await supabase.storage
      .from(PROFILE_AVATARS_BUCKET)
      .createSignedUrl(generatedPath, AVATAR_SIGNED_URL_TTL_SECONDS);

    if (signError || !signedData?.signedUrl) {
      console.warn("Failed to sign newly activated profile avatar", {
        stage: "sign_active_avatar",
      });
    } else {
      customImageUrl = signedData.signedUrl;
    }
  } catch (error) {
    console.warn("Unexpected error signing newly activated profile avatar", {
      stage: "sign_active_avatar",
      name: error instanceof Error ? error.name : "UnknownError",
    });
  }

  safeRevalidateProfileRoutes();

  return jsonResponse(
    {
      ok: true,
      message: "Profile photo updated.",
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
