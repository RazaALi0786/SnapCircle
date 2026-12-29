import {
  MAX_AVATAR_BYTES,
  validateAvatarBytes,
  type AvatarExtension,
  type AvatarMimeType,
  type AvatarValidationResult,
} from "@/features/profile/avatar-validation";

/** Exact 5 MiB limit matching the private `circle-avatars` bucket and RPC. */
export const MAX_CIRCLE_AVATAR_BYTES = MAX_AVATAR_BYTES;

export type CircleAvatarExtension = AvatarExtension;
export type CircleAvatarMimeType = AvatarMimeType;
export type CircleAvatarValidationResult = AvatarValidationResult;

/**
 * Validates circle avatar bytes strictly from file contents (magic bytes) by
 * delegating to the established `validateAvatarBytes` verifier:
 * - Rejects empty files (400) and files larger than 5 MiB (413).
 * - Permits only genuine JPEG, PNG, and WebP signatures (415).
 * - Rejects spoofed extensions and mismatched declared MIME types.
 * - Derives canonical extension and MIME type solely from detected bytes.
 */
export async function validateCircleAvatarBytes(
  bytes: Uint8Array,
  options?: { filename?: string; declaredMime?: string },
): Promise<CircleAvatarValidationResult> {
  const result = await validateAvatarBytes(bytes, options);
  if (result.ok) return result;

  return {
    ok: false,
    status: result.status,
    error: result.error.replace("Profile photos", "Circle photos"),
  };
}
