import { fileTypeFromBuffer } from "file-type";
import {
  matchSupportedMediaFormat,
  type DetectedFileType,
} from "@/features/media/file-signatures";

/** Exact 5 MiB limit matching the private `profile-avatars` bucket and RPC. */
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export const ALLOWED_AVATAR_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AvatarExtension = "jpg" | "png" | "webp";
export type AvatarMimeType = (typeof ALLOWED_AVATAR_MIME_TYPES)[number];

export type AvatarValidationSuccess = {
  ok: true;
  extension: AvatarExtension;
  mimeType: AvatarMimeType;
  size: number;
};

export type AvatarValidationFailure = {
  ok: false;
  status: 400 | 413 | 415;
  error: string;
};

export type AvatarValidationResult =
  | AvatarValidationSuccess
  | AvatarValidationFailure;

const AVATAR_SIGNATURE_PREFIX_BYTES = 4100;

function canonicalFormatFromDetected(
  detected: DetectedFileType | undefined,
): { extension: AvatarExtension; mimeType: AvatarMimeType } | null {
  if (!detected) return null;

  const ext = detected.ext.toLowerCase();
  const mime = detected.mime.toLowerCase();

  if ((ext === "jpg" || ext === "jpeg") && mime === "image/jpeg") {
    return { extension: "jpg", mimeType: "image/jpeg" };
  }
  if (ext === "png" && mime === "image/png") {
    return { extension: "png", mimeType: "image/png" };
  }
  if (ext === "webp" && mime === "image/webp") {
    return { extension: "webp", mimeType: "image/webp" };
  }

  return null;
}

/**
 * Validates profile avatar bytes strictly from file contents (magic bytes).
 *
 * - Rejects empty files (400) and files larger than 5 MiB (413).
 * - Permits only genuine JPEG, PNG, and WebP signatures (415).
 * - Rejects SVG, GIF, HEIC, HTML, executables, malformed/truncated data,
 *   and mismatched filename extensions or declared MIME headers.
 * - Derives canonical extension and MIME type strictly from detected bytes.
 */
export async function validateAvatarBytes(
  bytes: Uint8Array,
  options?: { filename?: string; declaredMime?: string },
): Promise<AvatarValidationResult> {
  if (bytes.byteLength < 1) {
    return {
      ok: false,
      status: 400,
      error: "Choose a non-empty JPEG, PNG, or WebP image.",
    };
  }

  if (bytes.byteLength > MAX_AVATAR_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "Profile photos must be 5 MB or smaller.",
    };
  }

  const detected = await fileTypeFromBuffer(
    bytes.subarray(0, AVATAR_SIGNATURE_PREFIX_BYTES),
  );
  const canonical = canonicalFormatFromDetected(detected);
  if (!canonical) {
    return {
      ok: false,
      status: 415,
      error: "Choose a valid JPEG, PNG, or WebP image.",
    };
  }

  const normalizedDeclaredMime = options?.declaredMime?.trim().toLowerCase();
  if (
    normalizedDeclaredMime &&
    normalizedDeclaredMime !== "application/octet-stream" &&
    normalizedDeclaredMime !== canonical.mimeType
  ) {
    return {
      ok: false,
      status: 415,
      error: "Image file type does not match its contents.",
    };
  }

  const trimmedFilename = options?.filename?.trim();
  if (trimmedFilename && trimmedFilename.includes(".")) {
    // Reuse the shared media format matcher to reject renamed/spoofed extensions
    // (e.g., PNG bytes uploaded as avatar.svg or photo.jpg).
    const matched = matchSupportedMediaFormat(
      trimmedFilename,
      detected,
      options?.declaredMime,
    );
    if (
      !matched ||
      matched.mediaType !== "image" ||
      matched.mimeType !== canonical.mimeType
    ) {
      return {
        ok: false,
        status: 415,
        error: "Image file extension does not match its contents.",
      };
    }
  }

  return {
    ok: true,
    extension: canonical.extension,
    mimeType: canonical.mimeType,
    size: bytes.byteLength,
  };
}
