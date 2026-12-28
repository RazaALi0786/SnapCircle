import { NextResponse, type NextRequest } from "next/server";
import { mediaIdSchema } from "@/features/media/schemas";
import { checkSameOriginRequest } from "@/lib/http/origin-check";
import {
  generateImageDerivatives,
  MAX_ORIGINAL_IMAGE_BYTES,
} from "@/lib/images/derivatives";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const MEDIA_BUCKET = "circle-media";
const ORIGINAL_SIGNED_URL_TTL_SECONDS = 60;
const DOWNLOAD_TIMEOUT_MS = 8_000;
const CLAIM_STALE_AFTER_SECONDS = 120;

type ClaimRow = {
  claimed: boolean;
  claim_token: string | null;
  media_id: string | null;
  circle_id: string | null;
  storage_path: string | null;
  mime_type: string | null;
  derivative_status: string | null;
  derivative_attempts: number | null;
};

type SafeStatus =
  | "ready"
  | "processing"
  | "failed"
  | "unsupported"
  | "not_completed"
  | "stale_claim";

function jsonResponse(
  body: { ok: boolean; status?: SafeStatus; error?: string },
  httpStatus: number,
) {
  return NextResponse.json(body, {
    status: httpStatus,
    headers: { "Cache-Control": "no-store" },
  });
}

async function readBoundedBytes(
  response: Response,
  maxBytes: number,
): Promise<
  | { ok: true; bytes: Uint8Array }
  | { ok: false; code: "original_too_large" | "download_failed" }
> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const parsedLength = Number(contentLengthHeader);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      return { ok: false, code: "original_too_large" };
    }
  }

  if (!response.body) {
    return { ok: false, code: "download_failed" };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, code: "original_too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, code: "download_failed" };
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes: combined };
}

/**
 * Records failure strictly under the active fencing token.
 * Removes any partially uploaded derivative objects ONLY if the failure RPC
 * succeeds (proving no newer worker has reclaimed this row).
 */
async function recordFailureAndCleanup(
  admin: ReturnType<typeof createAdminClient>,
  options: {
    mediaId: string;
    claimToken: string;
    errorCode: string;
    permanent: boolean;
    uploadedPaths: readonly string[];
  },
): Promise<{ staleClaim: boolean }> {
  try {
    const { error: failError } = await admin.rpc(
      "record_media_derivative_failure",
      {
        p_media_id: options.mediaId,
        p_claim_token: options.claimToken,
        p_error_code: options.errorCode,
        p_permanent: options.permanent,
      },
    );

    if (failError) {
      if (failError.code === "42501") {
        console.warn("Skipped derivative failure write due to stale claim", {
          stage: "record_failure",
          code: "stale_claim",
        });
        return { staleClaim: true };
      }
      console.error("Failed to record derivative failure", {
        stage: "record_failure",
        code: failError.code,
      });
      return { staleClaim: false };
    }
  } catch (error) {
    console.error("Unexpected error recording derivative failure", {
      stage: "record_failure",
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return { staleClaim: false };
  }

  // Safe to remove partial objects uploaded during this attempt because our
  // fencing token remained authoritative and is now cleared.
  if (options.uploadedPaths.length > 0) {
    try {
      const { error: removeError } = await admin.storage
        .from(MEDIA_BUCKET)
        .remove([...options.uploadedPaths]);
      if (removeError) {
        console.warn("Failed to clean up partial derivative uploads", {
          stage: "cleanup_partial",
          count: options.uploadedPaths.length,
        });
      }
    } catch (error) {
      console.warn("Unexpected error cleaning up partial derivative uploads", {
        stage: "cleanup_partial",
        name: error instanceof Error ? error.name : "UnknownError",
      });
    }
  }

  return { staleClaim: false };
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

  // 5. Atomically claim this image using the fencing-token RPC.
  const { data: claimData, error: claimError } = await admin.rpc(
    "claim_media_for_derivative_processing",
    {
      p_media_id: mediaId,
      p_stale_after_seconds: CLAIM_STALE_AFTER_SECONDS,
    },
  );

  if (claimError) {
    console.error("Derivative claim RPC failed", {
      stage: "claim",
      code: claimError.code,
    });
    return jsonResponse(
      { ok: false, error: "Could not start derivative processing." },
      500,
    );
  }

  const claim = (Array.isArray(claimData) ? claimData[0] : claimData) as
    | ClaimRow
    | undefined;
  if (
    !claim ||
    !claim.claimed ||
    !claim.claim_token ||
    !claim.circle_id ||
    !claim.media_id ||
    !claim.storage_path
  ) {
    const statusValue = claim?.derivative_status;
    const safeStatus: SafeStatus =
      statusValue === "ready" ||
      statusValue === "processing" ||
      statusValue === "failed" ||
      statusValue === "unsupported"
        ? statusValue
        : "processing";
    return jsonResponse(
      { ok: safeStatus !== "failed", status: safeStatus },
      200,
    );
  }

  const claimToken = claim.claim_token;
  const circleId = claim.circle_id.toLowerCase();
  const claimedMediaId = claim.media_id.toLowerCase();
  const originalPath = claim.storage_path;
  const thumbPath = `${circleId}/${claimedMediaId}/thumb.webp`;
  const previewPath = `${circleId}/${claimedMediaId}/preview.webp`;
  const uploadedPaths: string[] = [];

  try {
    // 6. Retrieve original bytes using a short-lived signed URL from the authenticated client.
    const { data: signedOriginal, error: signError } = await supabase.storage
      .from(MEDIA_BUCKET)
      .createSignedUrl(originalPath, ORIGINAL_SIGNED_URL_TTL_SECONDS);

    if (signError || !signedOriginal?.signedUrl) {
      await recordFailureAndCleanup(admin, {
        mediaId: claimedMediaId,
        claimToken,
        errorCode: "download_failed",
        permanent: false,
        uploadedPaths,
      });
      return jsonResponse(
        { ok: false, status: "failed", error: "Could not read original image." },
        502,
      );
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort(
        new DOMException("Original image download timed out.", "TimeoutError"),
      );
    }, DOWNLOAD_TIMEOUT_MS);

    let originalBytes: Uint8Array;
    try {
      const response = await fetch(signedOriginal.signedUrl, {
        cache: "no-store",
        signal: controller.signal,
      });

      if (!response.ok) {
        await recordFailureAndCleanup(admin, {
          mediaId: claimedMediaId,
          claimToken,
          errorCode: "download_failed",
          permanent: false,
          uploadedPaths,
        });
        return jsonResponse(
          { ok: false, status: "failed", error: "Could not read original image." },
          502,
        );
      }

      const bounded = await readBoundedBytes(response, MAX_ORIGINAL_IMAGE_BYTES);
      if (!bounded.ok) {
        const failure = await recordFailureAndCleanup(admin, {
          mediaId: claimedMediaId,
          claimToken,
          errorCode: bounded.code,
          permanent: bounded.code === "original_too_large",
          uploadedPaths,
        });
        return jsonResponse(
          {
            ok: false,
            status: failure.staleClaim
              ? "stale_claim"
              : bounded.code === "original_too_large"
                ? "unsupported"
                : "failed",
            error: "Could not process original image.",
          },
          bounded.code === "original_too_large" ? 413 : 502,
        );
      }

      originalBytes = bounded.bytes;
    } catch (error) {
      const isTimeout =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      const failure = await recordFailureAndCleanup(admin, {
        mediaId: claimedMediaId,
        claimToken,
        errorCode: isTimeout ? "download_timeout" : "download_failed",
        permanent: false,
        uploadedPaths,
      });
      return jsonResponse(
        {
          ok: false,
          status: failure.staleClaim ? "stale_claim" : "failed",
          error: isTimeout
            ? "Reading the original image timed out."
            : "Could not read original image.",
        },
        isTimeout ? 504 : 502,
      );
    } finally {
      clearTimeout(timeoutId);
    }

    // 7. Validate magic bytes and generate sequential 480px & 1600px WebP derivatives.
    const generated = await generateImageDerivatives(
      originalBytes,
      claim.mime_type,
    );
    if (!generated.ok) {
      const failure = await recordFailureAndCleanup(admin, {
        mediaId: claimedMediaId,
        claimToken,
        errorCode: generated.code,
        permanent: generated.permanent,
        uploadedPaths,
      });
      return jsonResponse(
        {
          ok: false,
          status: failure.staleClaim
            ? "stale_claim"
            : generated.permanent
              ? "unsupported"
              : "failed",
          error: "This image could not be optimized.",
        },
        generated.permanent ? 422 : 500,
      );
    }

    // 8. Upload both derivatives to deterministic private paths.
    const { error: thumbUploadError } = await admin.storage
      .from(MEDIA_BUCKET)
      .upload(thumbPath, generated.thumb, {
        contentType: "image/webp",
        upsert: true,
      });

    if (thumbUploadError) {
      console.error("Failed to upload thumbnail derivative", {
        stage: "upload_thumb",
      });
      const failure = await recordFailureAndCleanup(admin, {
        mediaId: claimedMediaId,
        claimToken,
        errorCode: "upload_failed",
        permanent: false,
        uploadedPaths,
      });
      return jsonResponse(
        {
          ok: false,
          status: failure.staleClaim ? "stale_claim" : "failed",
          error: "Could not save optimized images.",
        },
        500,
      );
    }
    uploadedPaths.push(thumbPath);

    const { error: previewUploadError } = await admin.storage
      .from(MEDIA_BUCKET)
      .upload(previewPath, generated.preview, {
        contentType: "image/webp",
        upsert: true,
      });

    if (previewUploadError) {
      console.error("Failed to upload preview derivative", {
        stage: "upload_preview",
      });
      const failure = await recordFailureAndCleanup(admin, {
        mediaId: claimedMediaId,
        claimToken,
        errorCode: "upload_failed",
        permanent: false,
        uploadedPaths,
      });
      return jsonResponse(
        {
          ok: false,
          status: failure.staleClaim ? "stale_claim" : "failed",
          error: "Could not save optimized images.",
        },
        500,
      );
    }
    uploadedPaths.push(previewPath);

    // 9. Complete processing strictly under the active fencing token.
    const { error: completeError } = await admin.rpc(
      "complete_media_derivative_processing",
      {
        p_media_id: claimedMediaId,
        p_claim_token: claimToken,
        p_thumb_path: thumbPath,
        p_preview_path: previewPath,
      },
    );

    if (completeError) {
      if (completeError.code === "42501") {
        // Stale claim token — do NOT touch Storage objects owned by a newer worker.
        console.warn("Derivative completion rejected due to stale claim", {
          stage: "complete",
          code: "stale_claim",
        });
        return jsonResponse(
          { ok: false, status: "stale_claim" },
          409,
        );
      }

      console.error("Derivative completion RPC failed", {
        stage: "complete",
        code: completeError.code,
      });
      const failure = await recordFailureAndCleanup(admin, {
        mediaId: claimedMediaId,
        claimToken,
        errorCode: "complete_failed",
        permanent: false,
        uploadedPaths,
      });
      return jsonResponse(
        {
          ok: false,
          status: failure.staleClaim ? "stale_claim" : "failed",
          error: "Could not finalize optimized images.",
        },
        500,
      );
    }

    return jsonResponse({ ok: true, status: "ready" }, 200);
  } catch (error) {
    console.error("Unexpected error during derivative processing", {
      stage: "unexpected",
      name: error instanceof Error ? error.name : "UnknownError",
    });
    const failure = await recordFailureAndCleanup(admin, {
      mediaId: claimedMediaId,
      claimToken,
      errorCode: "processing_error",
      permanent: false,
      uploadedPaths,
    });
    return jsonResponse(
      {
        ok: false,
        status: failure.staleClaim ? "stale_claim" : "failed",
        error: "Could not optimize this image.",
      },
      500,
    );
  }
}
