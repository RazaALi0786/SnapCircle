import "server-only";
import {
  generateImageDerivatives,
  MAX_ORIGINAL_IMAGE_BYTES,
} from "@/lib/images/derivatives";
import type { createAdminClient } from "@/lib/supabase/admin";

export const MEDIA_BUCKET = "circle-media";
export const ORIGINAL_SIGNED_URL_TTL_SECONDS = 60;
export const DOWNLOAD_TIMEOUT_MS = 8_000;
export const DEFAULT_CLAIM_STALE_AFTER_SECONDS = 120;
export const DEFAULT_RETRY_DELAY_1_SECONDS = 120;
export const DEFAULT_RETRY_DELAY_2_SECONDS = 900;

type AdminSupabaseClient = ReturnType<typeof createAdminClient>;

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

type QueueClaimRow = ClaimRow & {
  remaining_eligible: number | null;
};

export type ClaimedDerivativeJob = {
  claimToken: string;
  mediaId: string;
  circleId: string;
  storagePath: string;
  mimeType: string | null;
};

export type DerivativeSafeStatus =
  | "ready"
  | "processing"
  | "failed"
  | "unsupported"
  | "stale_claim";

export type DerivativeProcessResult = {
  ok: boolean;
  status: DerivativeSafeStatus;
  httpStatus: number;
  error?: string;
};

export type QueueProcessResult =
  | {
      kind: "claim_error";
    }
  | {
      kind: "no_work";
      remainingEligible: number;
    }
  | {
      kind: "attempted";
      result: DerivativeProcessResult;
      remainingEligible: number;
    };

/**
 * Callback that creates a short-lived signed Storage URL for reading the
 * original object. User-facing routes pass the cookie-authenticated SSR
 * client (preserving RLS defense-in-depth); the internal worker passes the
 * server-only admin client.
 */
export type SignOriginalUrlFn = (
  storagePath: string,
  expiresInSeconds: number,
) => Promise<string | null>;

function toNonNegativeInt(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return Math.floor(value);
  }
  return 0;
}

/**
 * Reads an HTTP response body while enforcing a hard streaming byte limit so
 * oversized or misreported originals can never exhaust function memory.
 */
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
  admin: AdminSupabaseClient,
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

/**
 * Executes derivative generation for an already-claimed media item:
 * bounded download (8s, 20 MiB cap) -> signature check + Sharp WebP encoding ->
 * deterministic upload (`thumb.webp`, `preview.webp`) -> claim-token-fenced
 * completion or failure + safe partial cleanup.
 *
 * Never mutates or deletes the original image.
 */
export async function processClaimedMediaDerivative(options: {
  admin: AdminSupabaseClient;
  job: ClaimedDerivativeJob;
  signOriginalUrl: SignOriginalUrlFn;
}): Promise<DerivativeProcessResult> {
  const { admin, job, signOriginalUrl } = options;
  const claimToken = job.claimToken;
  const circleId = job.circleId.toLowerCase();
  const claimedMediaId = job.mediaId.toLowerCase();
  const originalPath = job.storagePath;
  const thumbPath = `${circleId}/${claimedMediaId}/thumb.webp`;
  const previewPath = `${circleId}/${claimedMediaId}/preview.webp`;
  const uploadedPaths: string[] = [];

  try {
    // 1. Obtain a short-lived signed URL using the caller-provided signer
    //    (never uses unbounded storage.download()).
    const signedUrl = await signOriginalUrl(
      originalPath,
      ORIGINAL_SIGNED_URL_TTL_SECONDS,
    );

    if (!signedUrl) {
      const failure = await recordFailureAndCleanup(admin, {
        mediaId: claimedMediaId,
        claimToken,
        errorCode: "download_failed",
        permanent: false,
        uploadedPaths,
      });
      return {
        ok: false,
        status: failure.staleClaim ? "stale_claim" : "failed",
        httpStatus: failure.staleClaim ? 409 : 502,
        error: "Could not read original image.",
      };
    }

    // 2. Fetch original bytes with an 8-second timeout and hard 20 MiB stream cap.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort(
        new DOMException("Original image download timed out.", "TimeoutError"),
      );
    }, DOWNLOAD_TIMEOUT_MS);

    let originalBytes: Uint8Array;
    try {
      const response = await fetch(signedUrl, {
        cache: "no-store",
        signal: controller.signal,
      });

      if (!response.ok) {
        const failure = await recordFailureAndCleanup(admin, {
          mediaId: claimedMediaId,
          claimToken,
          errorCode: "download_failed",
          permanent: false,
          uploadedPaths,
        });
        return {
          ok: false,
          status: failure.staleClaim ? "stale_claim" : "failed",
          httpStatus: failure.staleClaim ? 409 : 502,
          error: "Could not read original image.",
        };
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
        return {
          ok: false,
          status: failure.staleClaim
            ? "stale_claim"
            : bounded.code === "original_too_large"
              ? "unsupported"
              : "failed",
          httpStatus: failure.staleClaim
            ? 409
            : bounded.code === "original_too_large"
              ? 413
              : 502,
          error: "Could not process original image.",
        };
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
      return {
        ok: false,
        status: failure.staleClaim ? "stale_claim" : "failed",
        httpStatus: failure.staleClaim ? 409 : isTimeout ? 504 : 502,
        error: isTimeout
          ? "Reading the original image timed out."
          : "Could not read original image.",
      };
    } finally {
      clearTimeout(timeoutId);
    }

    // 3. Validate magic bytes and generate sequential 480px & 1600px WebP derivatives.
    const generated = await generateImageDerivatives(
      originalBytes,
      job.mimeType,
    );
    if (!generated.ok) {
      const failure = await recordFailureAndCleanup(admin, {
        mediaId: claimedMediaId,
        claimToken,
        errorCode: generated.code,
        permanent: generated.permanent,
        uploadedPaths,
      });
      return {
        ok: false,
        status: failure.staleClaim
          ? "stale_claim"
          : generated.permanent
            ? "unsupported"
            : "failed",
        httpStatus: failure.staleClaim
          ? 409
          : generated.permanent
            ? 422
            : 500,
        error: "This image could not be optimized.",
      };
    }

    // 4. Upload both derivatives to deterministic private paths.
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
      return {
        ok: false,
        status: failure.staleClaim ? "stale_claim" : "failed",
        httpStatus: failure.staleClaim ? 409 : 500,
        error: "Could not save optimized images.",
      };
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
      return {
        ok: false,
        status: failure.staleClaim ? "stale_claim" : "failed",
        httpStatus: failure.staleClaim ? 409 : 500,
        error: "Could not save optimized images.",
      };
    }
    uploadedPaths.push(previewPath);

    // 5. Complete processing strictly under the active fencing token.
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
        return {
          ok: false,
          status: "stale_claim",
          httpStatus: 409,
        };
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
      return {
        ok: false,
        status: failure.staleClaim ? "stale_claim" : "failed",
        httpStatus: failure.staleClaim ? 409 : 500,
        error: "Could not finalize optimized images.",
      };
    }

    return { ok: true, status: "ready", httpStatus: 200 };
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
    return {
      ok: false,
      status: failure.staleClaim ? "stale_claim" : "failed",
      httpStatus: failure.staleClaim ? 409 : 500,
      error: "Could not optimize this image.",
    };
  }
}

/**
 * Atomically claims a specific media ID via `claim_media_for_derivative_processing`
 * and executes the shared derivative processor when claimed.
 */
export async function claimAndProcessMediaDerivativeById(options: {
  admin: AdminSupabaseClient;
  mediaId: string;
  signOriginalUrl: SignOriginalUrlFn;
  staleAfterSeconds?: number;
}): Promise<DerivativeProcessResult> {
  const {
    admin,
    mediaId,
    signOriginalUrl,
    staleAfterSeconds = DEFAULT_CLAIM_STALE_AFTER_SECONDS,
  } = options;

  const { data: claimData, error: claimError } = await admin.rpc(
    "claim_media_for_derivative_processing",
    {
      p_media_id: mediaId,
      p_stale_after_seconds: staleAfterSeconds,
    },
  );

  if (claimError) {
    console.error("Derivative claim RPC failed", {
      stage: "claim",
      code: claimError.code,
    });
    return {
      ok: false,
      status: "failed",
      httpStatus: 500,
      error: "Could not start derivative processing.",
    };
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
    const safeStatus: DerivativeSafeStatus =
      statusValue === "ready" ||
      statusValue === "processing" ||
      statusValue === "failed" ||
      statusValue === "unsupported"
        ? statusValue
        : "processing";
    return {
      ok: safeStatus !== "failed",
      status: safeStatus,
      httpStatus: 200,
    };
  }

  return processClaimedMediaDerivative({
    admin,
    job: {
      claimToken: claim.claim_token,
      mediaId: claim.media_id,
      circleId: claim.circle_id,
      storagePath: claim.storage_path,
      mimeType: claim.mime_type,
    },
    signOriginalUrl,
  });
}

/**
 * Atomically claims at most ONE eligible image via
 * `claim_next_media_for_derivative_processing` (respecting cooldowns, attempt
 * limits, and SKIP LOCKED) and executes the shared derivative processor.
 */
export async function claimAndProcessNextMediaDerivative(options: {
  admin: AdminSupabaseClient;
  signOriginalUrl: SignOriginalUrlFn;
  staleAfterSeconds?: number;
  retryDelay1Seconds?: number;
  retryDelay2Seconds?: number;
}): Promise<QueueProcessResult> {
  const {
    admin,
    signOriginalUrl,
    staleAfterSeconds = DEFAULT_CLAIM_STALE_AFTER_SECONDS,
    retryDelay1Seconds = DEFAULT_RETRY_DELAY_1_SECONDS,
    retryDelay2Seconds = DEFAULT_RETRY_DELAY_2_SECONDS,
  } = options;

  const { data: claimData, error: claimError } = await admin.rpc(
    "claim_next_media_for_derivative_processing",
    {
      p_stale_after_seconds: staleAfterSeconds,
      p_retry_delay_1_seconds: retryDelay1Seconds,
      p_retry_delay_2_seconds: retryDelay2Seconds,
    },
  );

  if (claimError) {
    console.error("Derivative queue claim RPC failed", {
      stage: "claim_next",
      code: claimError.code,
    });
    return { kind: "claim_error" };
  }

  const claim = (Array.isArray(claimData) ? claimData[0] : claimData) as
    | QueueClaimRow
    | undefined;
  const remainingEligible = toNonNegativeInt(claim?.remaining_eligible);

  if (
    !claim ||
    !claim.claimed ||
    !claim.claim_token ||
    !claim.circle_id ||
    !claim.media_id ||
    !claim.storage_path
  ) {
    return { kind: "no_work", remainingEligible };
  }

  const result = await processClaimedMediaDerivative({
    admin,
    job: {
      claimToken: claim.claim_token,
      mediaId: claim.media_id,
      circleId: claim.circle_id,
      storagePath: claim.storage_path,
      mimeType: claim.mime_type,
    },
    signOriginalUrl,
  });

  return { kind: "attempted", result, remainingEligible };
}
