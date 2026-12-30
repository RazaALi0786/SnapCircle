"use server";

import { revalidatePath } from "next/cache";
import { fileTypeFromBuffer } from "file-type";
import { createClient } from "@/lib/supabase/server";
import { matchSupportedMediaFormat } from "@/features/media/file-signatures";
import {
  mediaIdSchema,
  mediaOrderSchema,
  mediaReservationSchema,
  type MediaActionResult,
  type MediaReservationResult,
  type OriginalDownloadUrlResult,
} from "@/features/media/schemas";
import {
  galleryPageRequestSchema,
  galleryPaths,
  GALLERY_SIGNED_URL_TTL_SECONDS,
  loadCircleGalleryPage,
  type LoadGalleryPageResult,
} from "@/features/media/gallery-data";
import { circleIdSchema } from "@/features/circles/schemas";

type ReservationRow = {
  media_id: string;
  storage_path: string;
  upload_status: "uploading" | "completed";
  object_ready: boolean;
  circle_used_bytes: number | string;
  project_used_bytes: number | string;
  project_limit_bytes: number | string;
  completed_media_count: number | string;
};

type MediaRowForValidation = {
  uploader_id: string;
  storage_path: string;
  original_filename: string;
  media_type: "image" | "video";
  mime_type: string;
};

type MediaRowForDeletion = {
  id: string;
  circle_id: string;
  storage_path: string;
  upload_status: "uploading" | "completed" | "failed";
};

type MediaRowForDownload = {
  id: string;
  circle_id: string;
  storage_path: string;
  original_filename: string;
  upload_status: "uploading" | "completed" | "failed";
};

const DOWNLOAD_SIGNED_URL_TTL_SECONDS = 60;
const MAX_DOWNLOAD_FILENAME_LENGTH = 200;

function sanitizeDownloadFilename(rawFilename: string): string {
  let cleaned = rawFilename
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\\/]/g, "")
    .replace(/["';]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+|[.\s]+$/g, "");

  if (!cleaned) {
    return "snapcircle-media";
  }

  if (cleaned.length > MAX_DOWNLOAD_FILENAME_LENGTH) {
    const lastDot = cleaned.lastIndexOf(".");
    const hasExtension =
      lastDot > 0 && cleaned.length - lastDot - 1 <= 10;
    if (hasExtension) {
      const extension = cleaned.slice(lastDot);
      const maxStemLength = Math.max(
        1,
        MAX_DOWNLOAD_FILENAME_LENGTH - extension.length,
      );
      const stem = cleaned.slice(0, lastDot).slice(0, maxStemLength).trimEnd();
      cleaned = `${stem || "snapcircle-media"}${extension}`;
    } else {
      cleaned = cleaned.slice(0, MAX_DOWNLOAD_FILENAME_LENGTH).trimEnd();
    }
  }

  return cleaned || "snapcircle-media";
}

const VERIFICATION_FETCH_TIMEOUT_MS = 15_000;

async function readResponsePrefix(
  response: Response,
  maxBytes: number,
  controller: AbortController,
) {
  if (!response.body) throw new Error("Storage returned no file data.");
  const contentLength = Number(response.headers.get("content-length"));
  if (
    response.status === 206 &&
    Number.isFinite(contentLength) &&
    contentLength > 0 &&
    contentLength <= maxBytes
  ) {
    return new Uint8Array(await response.arrayBuffer());
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let streamDone = false;

  try {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) {
        streamDone = true;
        break;
      }
      const prefix = value.subarray(
        0,
        Math.min(value.byteLength, maxBytes - totalBytes),
      );
      chunks.push(prefix);
      totalBytes += prefix.byteLength;
      if (prefix.byteLength < value.byteLength) break;
    }
  } finally {
    reader.releaseLock();
    const fullyRead =
      streamDone ||
      (Number.isFinite(contentLength) &&
        contentLength > 0 &&
        totalBytes >= contentLength);
    if (!fullyRead) {
      controller.abort();
    }
  }

  const result = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

function uploadErrorMessage(
  code?: string,
  fallback?: string,
  defaultMessage = "The upload could not be prepared. Please try again.",
) {
  if (code === "53100")
    return "There isn’t enough project storage for this upload.";
  if (code === "42501") return "You no longer have access to this circle.";
  if (code === "22023" && fallback) return fallback;
  if (code === "55000")
    return "The previous partial upload needs cleanup. Cancel it and retry.";
  return defaultMessage;
}

export async function reserveMediaUpload(
  input: unknown,
): Promise<
  | { success: true; reservation: MediaReservationResult }
  | { success: false; error: string }
> {
  const parsed = mediaReservationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "This file cannot be uploaded.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return { success: false, error: "Sign in to upload to this circle." };

  const { data, error } = await supabase.rpc("reserve_media_upload", {
    p_circle_id: parsed.data.circleId,
    p_client_upload_id: parsed.data.clientUploadId,
    p_upload_batch_id: parsed.data.uploadBatchId,
    p_original_filename: parsed.data.originalFilename,
    p_media_type: parsed.data.mediaType,
    p_mime_type: parsed.data.mimeType,
    p_file_size: parsed.data.fileSize,
    p_width: parsed.data.width,
    p_height: parsed.data.height,
    p_duration_seconds: parsed.data.durationSeconds,
  });

  if (error || !data?.[0]) {
    return {
      success: false,
      error: uploadErrorMessage(error?.code, error?.message),
    };
  }

  const row = data[0] as ReservationRow;
  return {
    success: true,
    reservation: {
      mediaId: row.media_id,
      storagePath: row.storage_path,
      status: row.upload_status,
      objectReady: row.object_ready,
      circleUsedBytes: Number(row.circle_used_bytes),
      projectUsedBytes: Number(row.project_used_bytes),
      projectLimitBytes: Number(row.project_limit_bytes),
      completedMediaCount: Number(row.completed_media_count),
    },
  };
}

export async function completeMediaUpload(
  mediaIdInput: unknown,
): Promise<MediaActionResult> {
  const parsedMediaId = mediaIdSchema.safeParse(mediaIdInput);
  if (!parsedMediaId.success) {
    return { success: false, error: "Upload reservation is invalid." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user)
      return { success: false, error: "Sign in to finish this upload." };

    const { data: mediaData, error: mediaReadError } = await supabase
      .from("media")
      .select(
        "uploader_id, storage_path, original_filename, media_type, mime_type",
      )
      .eq("id", parsedMediaId.data)
      .maybeSingle();
    const mediaRow = mediaData as MediaRowForValidation | null;
    if (mediaReadError || !mediaRow || mediaRow.uploader_id !== user.id) {
      console.error("Failed to load media reservation for verification", {
        mediaId: parsedMediaId.data,
        code: mediaReadError?.code,
        found: Boolean(mediaRow),
      });
      return {
        success: false,
        error: "Upload reservation could not be verified.",
      };
    }

    const { data: signedObject, error: signedUrlError } = await supabase.storage
      .from("circle-media")
      .createSignedUrl(mediaRow.storage_path, 60);
    if (signedUrlError || !signedObject?.signedUrl) {
      console.error("Failed to create signed URL for upload verification", {
        mediaId: parsedMediaId.data,
        error: signedUrlError?.message,
      });
      return {
        success: false,
        error: "The uploaded file could not be inspected. Please retry.",
      };
    }

    let detectedFileType;
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () =>
        controller.abort(
          new DOMException("Upload verification timed out.", "TimeoutError"),
        ),
      VERIFICATION_FETCH_TIMEOUT_MS,
    );
    try {
      const response = await fetch(signedObject.signedUrl, {
        headers: { Range: "bytes=0-4099" },
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) {
        controller.abort();
        console.error("Storage prefix fetch failed during verification", {
          mediaId: parsedMediaId.data,
          status: response.status,
        });
        return {
          success: false,
          error: "The uploaded file could not be inspected. Please retry.",
        };
      }
      const prefix = await readResponsePrefix(response, 4100, controller);
      detectedFileType = await fileTypeFromBuffer(prefix);
    } catch (error) {
      const isTimeout =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      console.error("Upload verification fetch failed", {
        mediaId: parsedMediaId.data,
        name: error instanceof Error ? error.name : "UnknownError",
      });
      return {
        success: false,
        error: isTimeout
          ? "Verifying the uploaded file timed out. Please retry."
          : "The uploaded file could not be inspected. Please retry.",
      };
    } finally {
      clearTimeout(timeoutId);
    }

    const matchedFormat = matchSupportedMediaFormat(
      mediaRow.original_filename,
      detectedFileType,
      mediaRow.mime_type,
    );
    if (
      !matchedFormat ||
      matchedFormat.mediaType !== mediaRow.media_type ||
      matchedFormat.mimeType !== mediaRow.mime_type
    ) {
      const { error: removeError } = await supabase.storage
        .from("circle-media")
        .remove([mediaRow.storage_path]);
      if (removeError) {
        console.error("Failed to remove rejected media object", {
          mediaId: parsedMediaId.data,
          error: removeError.message,
        });
        return {
          success: false,
          error:
            "This file type is not supported, and cleanup could not finish. Retry cancellation.",
        };
      }
      const { error: failError } = await supabase.rpc("fail_media_upload", {
        p_media_id: parsedMediaId.data,
      });
      if (failError) {
        console.error("Failed to mark rejected media upload as failed", {
          mediaId: parsedMediaId.data,
          code: failError.code,
        });
        return {
          success: false,
          error:
            "This file type is not supported, and the reservation could not be released. Please retry.",
        };
      }
      return {
        success: false,
        error:
          "The file contents do not match a supported image or video type.",
      };
    }

    const { data: circleId, error } = await supabase.rpc(
      "complete_media_upload",
      {
        p_media_id: parsedMediaId.data,
      },
    );
    if (error || !circleId) {
      console.error("complete_media_upload RPC failed", {
        mediaId: parsedMediaId.data,
        code: error?.code,
        message: error?.message,
      });
      return {
        success: false,
        error: uploadErrorMessage(
          error?.code,
          error?.message,
          "The upload could not be finalized. Please retry.",
        ),
      };
    }

    try {
      revalidatePath(`/circles/${circleId}`);
      revalidatePath("/dashboard");
    } catch (error) {
      console.error("Failed to revalidate paths after upload completion", {
        mediaId: parsedMediaId.data,
        name: error instanceof Error ? error.name : "UnknownError",
      });
    }
    return { success: true, circleId };
  } catch (error) {
    console.error("Unexpected error completing media upload", {
      mediaId: parsedMediaId.data,
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      success: false,
      error: "Upload verification failed. Please retry.",
    };
  }
}

export async function failMediaUpload(
  mediaIdInput: unknown,
): Promise<MediaActionResult> {
  const parsedMediaId = mediaIdSchema.safeParse(mediaIdInput);
  if (!parsedMediaId.success) {
    return { success: false, error: "Upload reservation is invalid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "Sign in to cancel this upload." };

  const { error } = await supabase.rpc("fail_media_upload", {
    p_media_id: parsedMediaId.data,
  });
  if (error) {
    return {
      success: false,
      error: uploadErrorMessage(
        error.code,
        error.message,
        "Could not cancel this upload. Please try again.",
      ),
    };
  }

  return { success: true };
}

export async function deleteMediaAction(
  mediaIdInput: unknown,
): Promise<MediaActionResult> {
  const parsedMediaId = mediaIdSchema.safeParse(mediaIdInput);
  if (!parsedMediaId.success) {
    return { success: false, error: "Invalid media identifier." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: "Sign in to delete media." };
    }

    const { data: mediaData, error: mediaReadError } = await supabase
      .from("media")
      .select("id, circle_id, storage_path, upload_status")
      .eq("id", parsedMediaId.data)
      .maybeSingle();
    const mediaRow = mediaData as MediaRowForDeletion | null;
    if (mediaReadError || !mediaRow) {
      console.error("Failed to load media row for deletion", {
        mediaId: parsedMediaId.data,
        code: mediaReadError?.code,
        found: Boolean(mediaRow),
      });
      return {
        success: false,
        error: "This media item could not be found.",
      };
    }

    if (mediaRow.upload_status !== "completed") {
      return {
        success: false,
        error: "Only completed media can be deleted.",
      };
    }

    const { data: circle, error: circleReadError } = await supabase
      .from("circles")
      .select("owner_id")
      .eq("id", mediaRow.circle_id)
      .maybeSingle();
    if (circleReadError || !circle || circle.owner_id !== user.id) {
      return {
        success: false,
        error: "Only the circle owner can delete media.",
      };
    }

    const { error: storageRemoveError } = await supabase.storage
      .from("circle-media")
      .remove([mediaRow.storage_path]);
    if (storageRemoveError) {
      console.error("Failed to remove media object from storage", {
        mediaId: parsedMediaId.data,
        circleId: mediaRow.circle_id,
        error: storageRemoveError.message,
      });
      return {
        success: false,
        error: "The stored file could not be removed. Please try again.",
      };
    }

    const { data: deletedCircleId, error: rpcError } = await supabase.rpc(
      "delete_circle_media",
      { p_media_id: parsedMediaId.data },
    );
    if (rpcError || !deletedCircleId) {
      console.error("delete_circle_media RPC failed", {
        mediaId: parsedMediaId.data,
        circleId: mediaRow.circle_id,
        code: rpcError?.code,
        message: rpcError?.message,
      });
      if (rpcError?.code === "55000") {
        return {
          success: false,
          error:
            "The stored file is still present, so this item was kept. Please retry deletion.",
        };
      }
      if (rpcError?.code === "42501") {
        return {
          success: false,
          error: "Only the circle owner can delete media.",
        };
      }
      if (rpcError?.code === "22023") {
        return {
          success: false,
          error: "Only completed media can be deleted.",
        };
      }
      return {
        success: false,
        error:
          "The file was removed from storage, but its gallery record could not be deleted. Retry deletion to finish cleanup.",
      };
    }

    try {
      revalidatePath(`/circles/${deletedCircleId}`);
      revalidatePath("/dashboard");
    } catch (error) {
      console.error("Failed to revalidate paths after media deletion", {
        mediaId: parsedMediaId.data,
        name: error instanceof Error ? error.name : "UnknownError",
      });
    }

    return { success: true, circleId: deletedCircleId };
  } catch (error) {
    console.error("Unexpected error deleting media", {
      mediaId: parsedMediaId.data,
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      success: false,
      error: "Could not delete this media item. Please try again.",
    };
  }
}

export async function saveMediaOrderAction(
  input: unknown,
): Promise<MediaActionResult> {
  const parsed = mediaOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid gallery order.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: "Sign in to reorder this gallery." };
    }

    const { data: circle, error: circleReadError } = await supabase
      .from("circles")
      .select("owner_id")
      .eq("id", parsed.data.circleId)
      .maybeSingle();
    if (circleReadError || !circle || circle.owner_id !== user.id) {
      return {
        success: false,
        error: "Only the circle owner can change the gallery order.",
      };
    }

    const { error: rpcError } = await supabase.rpc("save_circle_media_order", {
      p_circle_id: parsed.data.circleId,
      p_media_ids: parsed.data.mediaIds,
    });
    if (rpcError) {
      console.error("save_circle_media_order RPC failed", {
        circleId: parsed.data.circleId,
        code: rpcError.code,
        message: rpcError.message,
      });
      if (rpcError.code === "42501") {
        return {
          success: false,
          error: "Only the circle owner can change the gallery order.",
        };
      }
      if (rpcError.code === "PGRST202" || rpcError.code === "42883") {
        return {
          success: false,
          error:
            "Custom ordering isn’t enabled in the database yet. Apply the gallery ordering migration and retry.",
        };
      }
      if (rpcError.code === "22023") {
        return {
          success: false,
          error:
            "Some items changed while reordering. Refresh the page and try again.",
        };
      }
      return {
        success: false,
        error: "Could not save the gallery order. Your arrangement was kept—please retry.",
      };
    }

    try {
      revalidatePath(`/circles/${parsed.data.circleId}`);
      revalidatePath("/dashboard");
    } catch (error) {
      console.error("Failed to revalidate paths after saving media order", {
        circleId: parsed.data.circleId,
        name: error instanceof Error ? error.name : "UnknownError",
      });
    }

    return { success: true, circleId: parsed.data.circleId };
  } catch (error) {
    console.error("Unexpected error saving media order", {
      circleId: parsed.data.circleId,
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      success: false,
      error: "Could not save the gallery order. Your arrangement was kept—please retry.",
    };
  }
}

export type CircleMediaUsageResult =
  | {
      ok: true;
      circleUsedBytes: number;
      projectUsedBytes: number;
      projectLimitBytes: number;
      completedMediaCount: number;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Loads circle storage quota on demand (called only when the upload drawer is
 * opened) so `get_circle_media_usage`'s global advisory lock and expired-upload
 * reconciliation do not run on every gallery page view.
 */
export async function getCircleMediaUsageAction(
  circleIdInput: unknown,
): Promise<CircleMediaUsageResult> {
  const parsedCircleId = circleIdSchema.safeParse(circleIdInput);
  if (!parsedCircleId.success) {
    return { ok: false, error: "Invalid circle." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { ok: false, error: "Sign in to upload to this circle." };
    }

    const { data, error } = await supabase.rpc("get_circle_media_usage", {
      p_circle_id: parsedCircleId.data,
    });
    const row = data?.[0] as
      | {
          circle_used_bytes: number | string;
          project_used_bytes: number | string;
          project_limit_bytes: number | string;
          completed_media_count: number | string;
        }
      | undefined;

    if (error || !row) {
      console.error("Failed to load circle media usage", {
        circleId: parsedCircleId.data,
        code: error?.code,
      });
      return {
        ok: false,
        error:
          error?.code === "42501"
            ? "You no longer have access to this circle."
            : "Upload storage is unavailable. Please retry.",
      };
    }

    return {
      ok: true,
      circleUsedBytes: Number(row.circle_used_bytes),
      projectUsedBytes: Number(row.project_used_bytes),
      projectLimitBytes: Number(row.project_limit_bytes),
      completedMediaCount: Number(row.completed_media_count),
    };
  } catch (error) {
    console.error("Unexpected error loading circle media usage", {
      circleId: parsedCircleId.data,
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      ok: false,
      error: "Upload storage is unavailable. Please retry.",
    };
  }
}

/**
 * Fetches one keyset-paginated slice of completed circle media without
 * refetching or re-signing already loaded pages.
 */
export async function loadCircleGalleryPageAction(
  input: unknown,
): Promise<LoadGalleryPageResult> {
  const parsed = galleryPageRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid gallery page request." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { ok: false, error: "Sign in to view this gallery." };
    }

    // Verify circle access before querying media metadata or signing URLs.
    const { data: circle, error: circleError } = await supabase
      .from("circles")
      .select("id")
      .eq("id", parsed.data.circleId)
      .maybeSingle();
    if (circleError || !circle) {
      return {
        ok: false,
        error: "You no longer have access to this circle.",
      };
    }

    return await loadCircleGalleryPage(supabase, {
      circleId: parsed.data.circleId,
      sortMode: parsed.data.sortMode,
      cursor: parsed.data.cursor,
      currentUser: { id: user.id, email: user.email },
    });
  } catch (error) {
    console.error("Unexpected error loading circle gallery page", {
      circleId: parsed.data.circleId,
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      ok: false,
      error: "More memories could not be loaded right now. Please retry.",
    };
  }
}

// Re-read the completed row under membership RLS on every renewal. Neither
// the object path nor the bucket comes from the client.
export async function renewGalleryUrlAction(
  mediaId: unknown,
  variant: "thumbnail" | "preview" | "video",
): Promise<string | null> {
  const id = mediaIdSchema.safeParse(mediaId);
  if (
    !id.success ||
    (variant !== "thumbnail" && variant !== "preview" && variant !== "video")
  ) {
    return null;
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const { data: row, error } = await supabase
    .from("media")
    .select(
      "id, circle_id, media_type, storage_path, derivative_status, thumb_path, preview_path",
    )
    .eq("id", id.data)
    .eq("upload_status", "completed")
    .maybeSingle();
  if (error || !row) return null;

  const path = galleryPaths(row.circle_id, row)[variant];
  if (!path) return null;

  const result = await supabase.storage
    .from("circle-media")
    .createSignedUrl(path, GALLERY_SIGNED_URL_TTL_SECONDS);
  return result.error ? null : (result.data?.signedUrl ?? null);
}

export async function getOriginalDownloadUrlAction(
  mediaId: unknown,
): Promise<OriginalDownloadUrlResult> {
  const parsedMediaId = mediaIdSchema.safeParse(mediaId);
  if (!parsedMediaId.success) {
    return { success: false, error: "Invalid media item." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: "Sign in to download this file." };
    }

    const { data: mediaData, error: mediaReadError } = await supabase
      .from("media")
      .select("id, circle_id, storage_path, original_filename, upload_status")
      .eq("id", parsedMediaId.data)
      .maybeSingle();

    if (mediaReadError) {
      console.error("Failed to load media metadata for download", {
        mediaId: parsedMediaId.data,
        code: mediaReadError.code,
      });
      return {
        success: false,
        error: "Could not verify access to this file. Please try again.",
      };
    }

    const mediaRow = mediaData as MediaRowForDownload | null;
    if (!mediaRow) {
      return {
        success: false,
        error: "File not found or you no longer have access to it.",
      };
    }

    if (mediaRow.upload_status !== "completed") {
      return {
        success: false,
        error: "Only completed uploads can be downloaded.",
      };
    }

    const safeFilename = sanitizeDownloadFilename(mediaRow.original_filename);
    const { data: signedObject, error: signedUrlError } = await supabase.storage
      .from("circle-media")
      .createSignedUrl(mediaRow.storage_path, DOWNLOAD_SIGNED_URL_TTL_SECONDS, {
        download: safeFilename,
      });

    if (signedUrlError || !signedObject?.signedUrl) {
      console.error("Failed to create signed download URL", {
        mediaId: parsedMediaId.data,
        circleId: mediaRow.circle_id,
        error: signedUrlError?.message ?? "Missing signed URL",
      });
      return {
        success: false,
        error: "Could not prepare the download. Please try again.",
      };
    }

    return {
      success: true,
      url: signedObject.signedUrl,
      filename: safeFilename,
    };
  } catch (error) {
    console.error("Unexpected error preparing media download", {
      mediaId: parsedMediaId.data,
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      success: false,
      error: "Could not prepare the download. Please try again.",
    };
  }
}
