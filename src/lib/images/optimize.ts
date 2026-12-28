import "server-only";
import sharp from "sharp";

/** Exact 5 MiB input/output ceiling matching avatar buckets and RPC constraints. */
export const MAX_AVATAR_INPUT_BYTES = 5 * 1024 * 1024;

/** Conservative 40 MP ceiling (~160 MB raw RGBA buffer) for serverless safety. */
export const MAX_INPUT_PIXELS = 40_000_000;

export const AVATAR_OUTPUT_SIZE = 256;
export const AVATAR_WEBP_QUALITY = 80;

// Shared targets for upcoming Phase 3 media derivatives (not wired in Step 2).
export const THUMB_MAX_EDGE = 480;
export const PREVIEW_MAX_EDGE = 1600;

// Keep Sharp resource footprint bounded inside Vercel Node.js functions.
sharp.concurrency(1);
sharp.cache(false);

export type AvatarOptimizationResult =
  | {
      ok: true;
      data: Uint8Array;
      extension: "webp";
      mimeType: "image/webp";
      width: number;
      height: number;
    }
  | {
      ok: false;
      status: 400 | 413 | 415 | 422;
      error: string;
    };

function isPixelLimitError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return /pixel limit/i.test(error.message);
}

/**
 * Converts already-validated avatar image bytes (JPEG, PNG, or WebP) into a
 * normalized 256x256 WebP with EXIF orientation applied and all metadata
 * (EXIF, GPS, XMP, IPTC) stripped.
 *
 * Security & resource safeguards:
 * - Callers MUST run magic-byte validation BEFORE invoking this helper.
 * - Rejects empty or > 5 MiB buffers before decoding.
 * - Limits decoded pixels to 40 MP, disables animation/multi-page decoding,
 *   uses sequential reads, fails fast on corrupt streams, and omits
 *   `.withMetadata()`.
 * - Never leaks raw Sharp/libvips error messages or image bytes.
 */
export async function optimizeAvatarToWebp(
  bytes: Uint8Array,
): Promise<AvatarOptimizationResult> {
  if (bytes.byteLength < 1) {
    return {
      ok: false,
      status: 400,
      error: "Choose a non-empty JPEG, PNG, or WebP image.",
    };
  }

  if (bytes.byteLength > MAX_AVATAR_INPUT_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "Images must be 5 MB or smaller.",
    };
  }

  try {
    const outputBuffer = await sharp(bytes, {
      limitInputPixels: MAX_INPUT_PIXELS,
      sequentialRead: true,
      failOn: "error",
      animated: false,
      pages: 1,
    })
      .rotate()
      .resize(AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE, {
        fit: "cover",
        position: "centre",
      })
      .webp({ quality: AVATAR_WEBP_QUALITY, effort: 4 })
      .toBuffer();

    if (
      outputBuffer.byteLength < 1 ||
      outputBuffer.byteLength > MAX_AVATAR_INPUT_BYTES
    ) {
      return {
        ok: false,
        status: 422,
        error: "Could not process this image. Choose a smaller photo.",
      };
    }

    return {
      ok: true,
      data: new Uint8Array(
        outputBuffer.buffer,
        outputBuffer.byteOffset,
        outputBuffer.byteLength,
      ),
      extension: "webp",
      mimeType: "image/webp",
      width: AVATAR_OUTPUT_SIZE,
      height: AVATAR_OUTPUT_SIZE,
    };
  } catch (error) {
    if (isPixelLimitError(error)) {
      console.warn("Avatar optimization rejected oversized pixel dimensions", {
        stage: "optimize_avatar",
        code: "pixel_limit",
      });
      return {
        ok: false,
        status: 422,
        error: "This image resolution is too large to process. Choose a smaller image.",
      };
    }

    console.warn("Avatar optimization failed to decode image", {
      stage: "optimize_avatar",
      code: "decode_failed",
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      ok: false,
      status: 415,
      error: "Could not process this image. Choose a valid JPEG, PNG, or WebP photo.",
    };
  }
}
