import { z } from "zod";

export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const MAX_UPLOAD_BATCH_FILES = 20;

export type MediaType = "image" | "video";

const allowedMimeByExtension: Record<
  string,
  { type: "image" | "video"; mime: string }
> = {
  jpg: { type: "image", mime: "image/jpeg" },
  jpeg: { type: "image", mime: "image/jpeg" },
  png: { type: "image", mime: "image/png" },
  webp: { type: "image", mime: "image/webp" },
  heic: { type: "image", mime: "image/heic" },
  mp4: { type: "video", mime: "video/mp4" },
  mov: { type: "video", mime: "video/quicktime" },
  webm: { type: "video", mime: "video/webm" },
};

export const mediaReservationSchema = z
  .object({
    circleId: z.string().uuid(),
    clientUploadId: z.string().uuid(),
    uploadBatchId: z.string().uuid(),
    originalFilename: z.string().trim().min(1).max(255),
    mediaType: z.enum(["image", "video"]),
    mimeType: z.string().min(1),
    fileSize: z.number().int().positive().safe(),
    width: z.number().int().positive().nullable(),
    height: z.number().int().positive().nullable(),
    durationSeconds: z.number().nonnegative().nullable(),
  })
  .superRefine((media, context) => {
    const extension = media.originalFilename.split(".").pop()?.toLowerCase();
    const allowed = extension ? allowedMimeByExtension[extension] : undefined;
    if (
      !allowed ||
      allowed.type !== media.mediaType ||
      allowed.mime !== media.mimeType
    ) {
      context.addIssue({
        code: "custom",
        path: ["originalFilename"],
        message: "File extension, media type, and MIME type do not match.",
      });
    }

    const sizeLimit =
      media.mediaType === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    if (media.fileSize > sizeLimit) {
      context.addIssue({
        code: "custom",
        path: ["fileSize"],
        message:
          media.mediaType === "image"
            ? "Images must be 20 MB or smaller."
            : "Videos must be 100 MB or smaller.",
      });
    }
  });

export const mediaIdSchema = z.string().uuid();

export const mediaOrderSchema = z
  .object({
    circleId: z.string().uuid(),
    mediaIds: z.array(z.string().uuid()).min(1).max(200),
  })
  .superRefine((value, context) => {
    const uniqueCount = new Set(value.mediaIds).size;
    if (uniqueCount !== value.mediaIds.length) {
      context.addIssue({
        code: "custom",
        path: ["mediaIds"],
        message: "Media order contains duplicate items.",
      });
    }
  });

export type MediaReservationInput = z.infer<typeof mediaReservationSchema>;

export type MediaReservationResult = {
  mediaId: string;
  storagePath: string;
  status: "uploading" | "completed";
  objectReady: boolean;
  circleUsedBytes: number;
  projectUsedBytes: number;
  projectLimitBytes: number;
  completedMediaCount: number;
};

export type MediaActionResult =
  { success: true; circleId?: string } | { success: false; error: string };

export type OriginalDownloadUrlResult =
  | { success: true; url: string; filename: string }
  | { success: false; error: string };
