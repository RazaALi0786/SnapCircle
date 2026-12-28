import "server-only";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import {
  MAX_INPUT_PIXELS,
  PREVIEW_MAX_EDGE,
  THUMB_MAX_EDGE,
} from "@/lib/images/optimize";

export const THUMB_WEBP_QUALITY = 76;
export const PREVIEW_WEBP_QUALITY = 82;
export const MAX_DERIVATIVE_BYTES = 5 * 1024 * 1024;
export const MAX_ORIGINAL_IMAGE_BYTES = 20 * 1024 * 1024;

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/heic-sequence",
]);

sharp.concurrency(1);
sharp.cache(false);

export type DerivativeErrorCode =
  | "unsupported_format"
  | "pixel_limit"
  | "decode_failed"
  | "derivative_too_large"
  | "original_too_large";

export type GenerateMediaDerivativesResult =
  | {
      ok: true;
      thumb: Uint8Array;
      preview: Uint8Array;
      detectedMime: string;
    }
  | {
      ok: false;
      code: DerivativeErrorCode;
      permanent: boolean;
    };

function isPixelLimitError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return /pixel limit/i.test(error.message);
}

function isHeicFamilyMime(mime: string): boolean {
  return (
    mime === "image/heic" ||
    mime === "image/heif" ||
    mime === "image/heic-sequence"
  );
}

async function encodeWebpDerivative(
  sourceBytes: Uint8Array,
  maxEdge: number,
  quality: number,
): Promise<Uint8Array> {
  const outputBuffer = await sharp(sourceBytes, {
    limitInputPixels: MAX_INPUT_PIXELS,
    sequentialRead: true,
    failOn: "error",
    animated: false,
    pages: 1,
  })
    .rotate()
    .resize(maxEdge, maxEdge, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality, effort: 4 })
    .toBuffer();

  return new Uint8Array(
    outputBuffer.buffer,
    outputBuffer.byteOffset,
    outputBuffer.byteLength,
  );
}

/**
 * Validates original image magic bytes and generates sequential WebP
 * derivatives (`thumb.webp` 480px q76, `preview.webp` 1600px q82) with EXIF
 * orientation applied and all metadata (EXIF, GPS, XMP, IPTC) stripped.
 *
 * Security & resource safeguards:
 * - Never trusts declared MIME types or filenames; detects format from bytes.
 * - Caps input size (20 MiB), decoded pixels (40 MP), and output size (5 MiB).
 * - Disables animated/multi-page decoding, uses sequential reads, omits
 *   `.withMetadata()`, and encodes sequentially to keep peak RAM bounded.
 * - Never mutates or replaces the caller's original buffer.
 */
export async function generateImageDerivatives(
  sourceBytes: Uint8Array,
  expectedMimeType?: string | null,
): Promise<GenerateMediaDerivativesResult> {
  if (sourceBytes.byteLength < 1) {
    return { ok: false, code: "unsupported_format", permanent: true };
  }

  if (sourceBytes.byteLength > MAX_ORIGINAL_IMAGE_BYTES) {
    return { ok: false, code: "original_too_large", permanent: true };
  }

  const detected = await fileTypeFromBuffer(sourceBytes.subarray(0, 4100));
  const detectedMime = detected?.mime.toLowerCase() ?? "";

  if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
    return { ok: false, code: "unsupported_format", permanent: true };
  }

  const normalizedExpected = expectedMimeType?.trim().toLowerCase();
  if (normalizedExpected) {
    const heicCompatible =
      isHeicFamilyMime(normalizedExpected) && isHeicFamilyMime(detectedMime);
    if (!heicCompatible && normalizedExpected !== detectedMime) {
      return { ok: false, code: "unsupported_format", permanent: true };
    }
  }

  try {
    // Encode sequentially so only one Sharp pipeline allocates memory at a time.
    const thumb = await encodeWebpDerivative(
      sourceBytes,
      THUMB_MAX_EDGE,
      THUMB_WEBP_QUALITY,
    );
    if (thumb.byteLength < 1 || thumb.byteLength > MAX_DERIVATIVE_BYTES) {
      return { ok: false, code: "derivative_too_large", permanent: true };
    }

    const preview = await encodeWebpDerivative(
      sourceBytes,
      PREVIEW_MAX_EDGE,
      PREVIEW_WEBP_QUALITY,
    );
    if (preview.byteLength < 1 || preview.byteLength > MAX_DERIVATIVE_BYTES) {
      return { ok: false, code: "derivative_too_large", permanent: true };
    }

    return { ok: true, thumb, preview, detectedMime };
  } catch (error) {
    if (isPixelLimitError(error)) {
      console.warn("Media derivative generation hit pixel limit", {
        stage: "generate_derivatives",
        code: "pixel_limit",
      });
      return { ok: false, code: "pixel_limit", permanent: true };
    }

    // HEIC decode failures in prebuilt libvips are permanent (never retry forever).
    if (isHeicFamilyMime(detectedMime)) {
      console.warn("Media derivative generation unsupported HEIC decode", {
        stage: "generate_derivatives",
        code: "unsupported_format",
      });
      return { ok: false, code: "unsupported_format", permanent: true };
    }

    console.warn("Media derivative generation failed to decode image", {
      stage: "generate_derivatives",
      code: "decode_failed",
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return { ok: false, code: "decode_failed", permanent: false };
  }
}
