import { NextResponse, type NextRequest } from "next/server";
import { mediaIdSchema } from "@/features/media/schemas";
import { checkSameOriginRequest } from "@/lib/http/origin-check";
import {
  claimAndProcessMediaDerivativeById,
  MEDIA_BUCKET,
  type DerivativeSafeStatus,
} from "@/lib/images/process-media-derivative";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

type SafeStatus = DerivativeSafeStatus | "not_completed";

function jsonResponse(
  body: { ok: boolean; status?: SafeStatus; error?: string },
  httpStatus: number,
) {
  return NextResponse.json(body, {
    status: httpStatus,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ mediaId: string }> },
) {
  // 1. Strict same-origin check (never trusts Host / X-Forwarded-Host).
  const originCheck = checkSameOriginRequest(request);
  if (originCheck === "misconfigured") {
    console.error(
      "Derivative processing route missing or invalid NEXT_PUBLIC_SITE_URL",
      { stage: "origin_check" },
    );
    return jsonResponse(
      { ok: false, error: "Derivative processing is unavailable right now." },
      500,
    );
  }
  if (originCheck !== "ok") {
    return jsonResponse(
      { ok: false, error: "Cross-origin requests are not allowed." },
      403,
    );
  }

  if (!isSupabaseConfigured()) {
    return jsonResponse(
      { ok: false, error: "Authentication service is unavailable." },
      500,
    );
  }

  // 2. Validate media UUID from route param only (never accepts client paths/URLs).
  const { mediaId: rawMediaId } = await context.params;
  const parsedMediaId = mediaIdSchema.safeParse(rawMediaId);
  if (!parsedMediaId.success) {
    return jsonResponse({ ok: false, error: "Invalid media identifier." }, 400);
  }
  const mediaId = parsedMediaId.data.toLowerCase();

  // 3. Authenticate strictly via cookie-based SSR client.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonResponse(
      { ok: false, error: "Sign in to process this media item." },
      401,
    );
  }

  // 4. Verify access via existing `public.media` SELECT RLS policy.
  const { data: mediaRow, error: mediaReadError } = await supabase
    .from("media")
    .select("id, media_type, upload_status, derivative_status")
    .eq("id", mediaId)
    .maybeSingle();

  if (mediaReadError) {
    console.error("Failed to check media access for derivative processing", {
      stage: "access_check",
      code: mediaReadError.code,
    });
    return jsonResponse(
      { ok: false, error: "Could not verify media access. Please try again." },
      500,
    );
  }

  if (!mediaRow) {
    return jsonResponse(
      { ok: false, error: "Media item not found or access denied." },
      404,
    );
  }

  if (mediaRow.upload_status !== "completed") {
    return jsonResponse({ ok: false, status: "not_completed" }, 409);
  }

  if (
    mediaRow.media_type !== "image" ||
    mediaRow.derivative_status === "unsupported"
  ) {
    return jsonResponse({ ok: true, status: "unsupported" }, 200);
  }

  if (mediaRow.derivative_status === "ready") {
    return jsonResponse({ ok: true, status: "ready" }, 200);
  }

  if (!isSupabaseAdminConfigured()) {
    console.error(
      "Derivative processing route missing server admin configuration",
    );
    return jsonResponse(
      { ok: false, error: "Derivative processing is unavailable right now." },
      500,
    );
  }

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    console.error(
      "Derivative processing route failed to initialize admin client",
    );
    return jsonResponse(
      { ok: false, error: "Derivative processing is unavailable right now." },
      500,
    );
  }

  // 5. Claim and process using the shared pipeline while preserving
  //    cookie-authenticated Storage signing for defense-in-depth under RLS.
  const outcome = await claimAndProcessMediaDerivativeById({
    admin,
    mediaId,
    signOriginalUrl: async (storagePath, expiresInSeconds) => {
      const { data: signedOriginal, error: signError } = await supabase.storage
        .from(MEDIA_BUCKET)
        .createSignedUrl(storagePath, expiresInSeconds);
      if (signError || !signedOriginal?.signedUrl) {
        return null;
      }
      return signedOriginal.signedUrl;
    },
  });

  if (outcome.error) {
    return jsonResponse(
      { ok: outcome.ok, status: outcome.status, error: outcome.error },
      outcome.httpStatus,
    );
  }

  return jsonResponse(
    { ok: outcome.ok, status: outcome.status },
    outcome.httpStatus,
  );
}
