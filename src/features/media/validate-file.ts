import { fileTypeFromBlob } from "file-type";
import {
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  type MediaType,
} from "@/features/media/schemas";
import { matchSupportedMediaFormat } from "@/features/media/file-signatures";

export type ValidatedMediaFile = {
  mediaType: MediaType;
  mimeType: string;
  width: number | null;
  height: number | null;
  previewUrl: string | null;
};

export async function validateMediaFile(
  file: File,
): Promise<ValidatedMediaFile> {
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!extension) {
    throw new Error("Choose a JPEG, PNG, WebP, HEIC, MP4, MOV, or WebM file.");
  }
  const formatCandidate = await fileTypeFromBlob(file.slice(0, 4100));
  const format = matchSupportedMediaFormat(
    file.name,
    formatCandidate,
    file.type,
  );
  if (!format) {
    throw new Error("Choose a JPEG, PNG, WebP, HEIC, MP4, MOV, or WebM file.");
  }

  const sizeLimit =
    format.mediaType === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (file.size < 1 || file.size > sizeLimit) {
    throw new Error(
      format.mediaType === "image"
        ? "Images must be larger than 0 bytes and no larger than 20 MB."
        : "Videos must be larger than 0 bytes and no larger than 100 MB.",
    );
  }

  let width: number | null = null;
  let height: number | null = null;
  let previewUrl: string | null = null;

  if (format.mediaType === "image") {
    previewUrl = URL.createObjectURL(file);
    try {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      bitmap.close();
    } catch {
      // Some browsers can upload HEIC but cannot decode it for a preview.
    }
  }

  return {
    mediaType: format.mediaType,
    mimeType: format.mimeType,
    width,
    height,
    previewUrl,
  };
}
