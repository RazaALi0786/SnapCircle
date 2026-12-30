"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Check,
  CircleAlert,
  FileVideo2,
  ImagePlus,
  LoaderCircle,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Upload as TusUpload } from "tus-js-client";
import { Button } from "@/components/ui/button";
import {
  completeMediaUpload,
  failMediaUpload,
  reserveMediaUpload,
} from "@/features/media/actions";
import {
  MAX_UPLOAD_BATCH_FILES,
  type MediaReservationInput,
} from "@/features/media/schemas";
import { validateMediaFile } from "@/features/media/validate-file";
import { generateUuid } from "@/features/media/uuid";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseConfig } from "@/lib/supabase/config";

const BUCKET = "circle-media";
const CHUNK_SIZE = 6 * 1024 * 1024;
const ACCEPTED_FILES =
  ".jpg,.jpeg,.png,.webp,.heic,.mp4,.mov,.webm,image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime,video/webm";

type UploadStatus =
  "ready" | "uploading" | "finishing" | "completed" | "failed" | "cancelled";

type UploadItem = {
  key: string;
  file: File;
  clientUploadId: string;
  batchId: string | null;
  mediaType: "image" | "video";
  mimeType: string;
  width: number | null;
  height: number | null;
  previewUrl: string | null;
  status: UploadStatus;
  progress: number;
  mediaId?: string;
  storagePath?: string;
  uploadedToStorage?: boolean;
  previewNotice?: string;
  error?: string;
};

type PersistedUploadIdentity = {
  clientUploadId: string;
  batchId: string | null;
};

type MediaUploaderProps = {
  circleId: string;
  initialCircleUsedBytes: number;
  initialProjectUsedBytes: number;
  projectLimitBytes: number;
  completedMediaCount: number;
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

function getFingerprintKey(circleId: string, file: File) {
  return `snapcircle-upload-v1:${circleId}:${file.name}:${file.size}:${file.lastModified}`;
}

function getUploadIdentity(
  circleId: string,
  file: File,
): PersistedUploadIdentity {
  const key = getFingerprintKey(circleId, file);
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<PersistedUploadIdentity>;
      if (
        typeof parsed.clientUploadId === "string" &&
        (parsed.batchId === null || typeof parsed.batchId === "string")
      ) {
        return {
          clientUploadId: parsed.clientUploadId,
          batchId: parsed.batchId ?? null,
        };
      }
    }
  } catch {
    // Storage can be disabled; the current page can still upload normally.
  }

  const identity = { clientUploadId: generateUuid(), batchId: null };
  try {
    localStorage.setItem(key, JSON.stringify(identity));
  } catch {
    // A lost browser fingerprint only affects cross-reload resume.
  }
  return identity;
}

function saveUploadIdentity(
  circleId: string,
  file: File,
  identity: PersistedUploadIdentity,
) {
  try {
    localStorage.setItem(
      getFingerprintKey(circleId, file),
      JSON.stringify(identity),
    );
  } catch {
    // Uploads still work if browser storage is disabled.
  }
}

function clearUploadIdentity(circleId: string, file: File) {
  try {
    localStorage.removeItem(getFingerprintKey(circleId, file));
  } catch {
    // Nothing to clean up when browser storage is unavailable.
  }
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<unknown>,
) {
  let nextIndex = 0;
  const workerCount = Math.min(limit, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        await task(items[index]);
      }
    }),
  );
}

function getTusEndpoint() {
  const { url } = getSupabaseConfig();
  const parsedUrl = new URL(url);
  const hostedProject = parsedUrl.hostname.match(
    /^([a-z0-9-]+)\.supabase\.co$/i,
  );
  const storageOrigin = hostedProject
    ? `https://${hostedProject[1]}.storage.supabase.co`
    : url.replace(/\/$/, "");
  return `${storageOrigin}/storage/v1/upload/resumable`;
}

export function MediaUploader({
  circleId,
  initialCircleUsedBytes,
  initialProjectUsedBytes,
  projectLimitBytes,
  completedMediaCount,
}: MediaUploaderProps) {
  const router = useRouter();
  const supabase = createClient();
  const [items, setItems] = useState<UploadItem[]>([]);
  const [selectionErrors, setSelectionErrors] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [usageOverride, setUsageOverride] = useState<{
    circleUsedBytes: number;
    projectUsedBytes: number;
  } | null>(null);
  const [completedThisSession, setCompletedThisSession] = useState<Set<string>>(
    () => new Set(),
  );
  const [previewFailed, setPreviewFailed] = useState<Set<string>>(
    () => new Set(),
  );
  const uploadUrls = useRef(new Set<string>());
  const activeUploads = useRef(new Map<string, TusUpload>());
  const cancelledUploads = useRef(new Set<string>());
  const triggeredDerivatives = useRef(new Set<string>());
  const outstandingPreviews = useRef(0);
  const activeUploadRuns = useRef(0);

  useEffect(() => {
    const uploads = activeUploads.current;
    const urls = uploadUrls.current;
    return () => {
      for (const upload of uploads.values()) {
        void upload.abort(false);
      }
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  const circleUsedBytes =
    usageOverride?.circleUsedBytes ?? initialCircleUsedBytes;
  const projectUsedBytes =
    usageOverride?.projectUsedBytes ?? initialProjectUsedBytes;

  function recordCompleted(key: string) {
    setCompletedThisSession((current) => {
      if (current.has(key)) return current;
      const next = new Set(current);
      next.add(key);
      return next;
    });
  }

  function updateItem(key: string, changes: Partial<UploadItem>) {
    setItems((current) =>
      current.map((item) =>
        item.key === key ? { ...item, ...changes } : item,
      ),
    );
  }

  async function addFiles(fileList: FileList | File[]) {
    setSelectionErrors([]);
    const incoming = Array.from(fileList);
    const remainingSlots = MAX_UPLOAD_BATCH_FILES - items.length;
    const files = incoming.slice(0, Math.max(remainingSlots, 0));
    if (incoming.length > files.length) {
      setSelectionErrors([
        `You can select up to ${MAX_UPLOAD_BATCH_FILES} files in one batch.`,
      ]);
    }

    const seenFingerprints = new Set(
      items.map((item) => getFingerprintKey(circleId, item.file)),
    );
    const inspections = await Promise.all(
      files.map(async (file) => {
        const fingerprint = getFingerprintKey(circleId, file);
        if (seenFingerprints.has(fingerprint)) {
          return { file, error: "This file is already in the upload list." };
        }
        seenFingerprints.add(fingerprint);
        try {
          return { file, validated: await validateMediaFile(file) };
        } catch (error) {
          return {
            file,
            error:
              error instanceof Error
                ? error.message
                : "This file is not supported.",
          };
        }
      }),
    );

    const accepted: UploadItem[] = [];
    const errors: string[] = [];
    for (const result of inspections) {
      if ("error" in result) {
        errors.push(`${result.file.name}: ${result.error}`);
        continue;
      }
      let identity: PersistedUploadIdentity;
      let key: string;
      try {
        identity = getUploadIdentity(circleId, result.file);
        key = generateUuid();
      } catch (error) {
        if (result.validated.previewUrl) {
          URL.revokeObjectURL(result.validated.previewUrl);
        }
        errors.push(
          `${result.file.name}: ${
            error instanceof Error
              ? error.message
              : "This browser needs a secure HTTPS connection to upload files."
          }`,
        );
        continue;
      }
      if (result.validated.previewUrl) {
        uploadUrls.current.add(result.validated.previewUrl);
      }
      accepted.push({
        key,
        file: result.file,
        ...identity,
        ...result.validated,
        status: "ready",
        progress: 0,
      });
    }

    setItems((current) => [...current, ...accepted]);
    if (errors.length > 0)
      setSelectionErrors((current) => [...current, ...errors]);
  }

  function getCurrentUsage(reservation: {
    circleUsedBytes: number;
    projectUsedBytes: number;
  }) {
    setUsageOverride({
      circleUsedBytes: reservation.circleUsedBytes,
      projectUsedBytes: reservation.projectUsedBytes,
    });
  }

  async function triggerImageDerivatives(mediaId: string, item: UploadItem) {
    if (item.mediaType !== "image") return;
    const id = mediaId.toLowerCase();
    if (triggeredDerivatives.current.has(id)) return;
    triggeredDerivatives.current.add(id);

    outstandingPreviews.current++;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 60_000);
    let notice: string | undefined;
    try {
      const response = await fetch(
        `/api/media/${encodeURIComponent(id)}/derivatives`,
        {
          method: "POST",
          keepalive: true,
          credentials: "same-origin",
          redirect: "error",
          signal: controller.signal,
        },
      );
      const result = await response.json();
      if (result.status === "unsupported") {
        notice = "Preview not supported. Your original was saved.";
      } else if (!response.ok || !result.ok || result.status === "failed") {
        notice = "Preview unavailable. Your original was saved.";
      } else if (result.status !== "ready") {
        notice = "Preview still processing. Refresh later to check.";
      }
    } catch {
      notice = "Could not confirm preview status. Your original was saved.";
    } finally {
      window.clearTimeout(timeout);
      updateItem(item.key, { previewNotice: notice });
      outstandingPreviews.current--;
      // A running batch refreshes on completion. If processing finishes later,
      // coalesce the remaining responses into one follow-up gallery refresh.
      if (!outstandingPreviews.current && !activeUploadRuns.current) {
        router.refresh();
      }
    }
  }

  async function finalizeUpload(item: UploadItem, mediaId: string) {
    updateItem(item.key, { status: "finishing", progress: 100, mediaId });
    const result = await completeMediaUpload(mediaId);
    if (!result.success) {
      updateItem(item.key, {
        status: "failed",
        uploadedToStorage: true,
        error: result.error,
      });
      return false;
    }

    clearUploadIdentity(circleId, item.file);
    recordCompleted(item.key);
    updateItem(item.key, {
      status: "completed",
      progress: 100,
      uploadedToStorage: true,
      error: undefined,
    });
    void triggerImageDerivatives(mediaId, item);
    return true;
  }

  async function runTusUpload(
    item: UploadItem,
    storagePath: string,
    accessToken: string,
  ) {
    const { anonKey } = getSupabaseConfig();
    const tusUpload = new TusUpload(item.file, {
      endpoint: getTusEndpoint(),
      headers: {
        authorization: `Bearer ${accessToken}`,
        apikey: anonKey,
      },
      metadata: {
        bucketName: BUCKET,
        objectName: storagePath,
        contentType: item.mimeType,
        cacheControl: "3600",
        metadata: JSON.stringify({ circleId, mediaType: item.mediaType }),
      },
      chunkSize: CHUNK_SIZE,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      storeFingerprintForResuming: true,
      removeFingerprintOnSuccess: true,
      uploadDataDuringCreation: true,
      fingerprint: async (file, options) =>
        [
          "snapcircle-media-v1",
          options.endpoint,
          options.metadata?.bucketName,
          options.metadata?.objectName,
          file.name,
          file.size,
          file.lastModified,
        ].join(":"),
      onProgress(bytesUploaded, bytesTotal) {
        updateItem(item.key, {
          progress:
            bytesTotal > 0 ? Math.floor((bytesUploaded / bytesTotal) * 100) : 0,
        });
      },
    });

    activeUploads.current.set(item.key, tusUpload);
    try {
      await new Promise<void>((resolve, reject) => {
        tusUpload.options.onSuccess = () => resolve();
        tusUpload.options.onError = (error) => reject(error);
        void tusUpload
          .findPreviousUploads()
          .then((previousUploads) => {
            const previous = previousUploads.find(
              (upload) =>
                upload.metadata.bucketName === BUCKET &&
                upload.metadata.objectName === storagePath,
            );
            if (previous) tusUpload.resumeFromPreviousUpload(previous);
            tusUpload.start();
          })
          .catch(reject);
      });
    } finally {
      activeUploads.current.delete(item.key);
    }
  }

  async function uploadOne(item: UploadItem) {
    let mediaId = item.mediaId;
    let storagePath = item.storagePath;
    let uploadedToStorage = false;
    updateItem(item.key, {
      status: "uploading",
      progress: item.progress,
      error: undefined,
    });

    try {
      const identity = {
        clientUploadId: item.clientUploadId,
        batchId: item.batchId ?? generateUuid(),
      };
      saveUploadIdentity(circleId, item.file, identity);
      updateItem(item.key, { batchId: identity.batchId });

      const reservationInput: MediaReservationInput = {
        circleId,
        clientUploadId: identity.clientUploadId,
        uploadBatchId: identity.batchId,
        originalFilename: item.file.name,
        mediaType: item.mediaType,
        mimeType: item.mimeType,
        fileSize: item.file.size,
        width: item.width,
        height: item.height,
        durationSeconds: null,
      };
      const reservationResult = await reserveMediaUpload(reservationInput);
      if (!reservationResult.success) throw new Error(reservationResult.error);

      const reservation = reservationResult.reservation;
      mediaId = reservation.mediaId;
      storagePath = reservation.storagePath;
      uploadedToStorage = reservation.objectReady;
      getCurrentUsage(reservation);
      updateItem(item.key, { mediaId, storagePath });

      if (reservation.status === "completed") {
        clearUploadIdentity(circleId, item.file);
        recordCompleted(item.key);
        updateItem(item.key, {
          status: "completed",
          progress: 100,
          uploadedToStorage: true,
        });
        void triggerImageDerivatives(mediaId, item);
        return true;
      }

      if (cancelledUploads.current.has(item.key)) {
        const client = createClient();
        await client.storage.from(BUCKET).remove([storagePath]);
        const failed = await failMediaUpload(mediaId);
        if (!failed.success) throw new Error(failed.error);
        cancelledUploads.current.delete(item.key);
        updateItem(item.key, {
          status: "cancelled",
          error: "Upload cancelled.",
        });
        return false;
      }

      if (!uploadedToStorage) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session)
          throw new Error("Your session expired. Sign in and retry.");
        await runTusUpload(item, storagePath, session.access_token);
        uploadedToStorage = true;
        saveUploadIdentity(circleId, item.file, identity);
        updateItem(item.key, { uploadedToStorage: true });
      }

      return await finalizeUpload(item, mediaId);
    } catch (error) {
      const wasCancelled = cancelledUploads.current.delete(item.key);
      if (wasCancelled) {
        try {
          if (storagePath) {
            await supabase.storage.from(BUCKET).remove([storagePath]);
          }
          if (mediaId) {
            const result = await failMediaUpload(mediaId);
            if (!result.success) {
              updateItem(item.key, {
                status: "failed",
                error: result.error,
                mediaId,
                storagePath,
              });
              return false;
            }
          }
        } catch (cancelError) {
          updateItem(item.key, {
            status: "failed",
            mediaId,
            storagePath,
            error:
              cancelError instanceof Error
                ? cancelError.message
                : "Could not finish cancelling this upload. Retry.",
          });
          return false;
        }
        updateItem(item.key, {
          status: "cancelled",
          error: "Upload cancelled.",
        });
        return false;
      }

      if (mediaId && !uploadedToStorage) {
        try {
          await failMediaUpload(mediaId);
        } catch {
          // Keep the original upload error and ensure the item leaves "uploading".
        }
      }
      updateItem(item.key, {
        status: "failed",
        mediaId,
        storagePath,
        uploadedToStorage,
        error:
          error instanceof Error
            ? error.message
            : "Upload failed. Retry this file.",
      });
      return false;
    }
  }

  async function startUploads() {
    const readyItems = items.filter((item) => item.status === "ready");
    if (readyItems.length === 0) return;
    setIsStarting(true);
    activeUploadRuns.current++;
    try {
      let newBatchId: string;
      try {
        newBatchId = generateUuid();
      } catch (error) {
        setSelectionErrors([
          error instanceof Error
            ? error.message
            : "This browser needs a secure HTTPS connection to upload files.",
        ]);
        return;
      }
      const uploads = readyItems.map((item) => {
        const nextItem = {
          ...item,
          batchId: item.batchId ?? newBatchId,
        };
        updateItem(item.key, { batchId: nextItem.batchId });
        return nextItem;
      });
      await runWithConcurrency(uploads, 3, uploadOne);
    } finally {
      setIsStarting(false);
      activeUploadRuns.current--;
      setUsageOverride(null);
      router.refresh();
    }
  }

  async function retryUpload(item: UploadItem) {
    activeUploadRuns.current++;
    try {
      await uploadOne(item);
    } finally {
      activeUploadRuns.current--;
      setUsageOverride(null);
      router.refresh();
    }
  }

  async function cancelUpload(item: UploadItem) {
    cancelledUploads.current.add(item.key);
    const upload = activeUploads.current.get(item.key);
    if (upload) await upload.abort(true);
  }

  function removeItem(item: UploadItem) {
    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
      uploadUrls.current.delete(item.previewUrl);
    }
    setItems((current) => current.filter((entry) => entry.key !== item.key));
  }

  async function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = input.files;
    if (files) await addFiles(files);
    input.value = "";
  }

  async function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    await addFiles(event.dataTransfer.files);
  }

  const totalSelectedBytes = items.reduce(
    (sum, item) => sum + item.file.size,
    0,
  );
  const totalProgressBytes = items.reduce(
    (sum, item) =>
      sum +
      (item.status === "completed"
        ? item.file.size
        : item.file.size * (item.progress / 100)),
    0,
  );
  const overallProgress =
    totalSelectedBytes > 0
      ? Math.floor((totalProgressBytes / totalSelectedBytes) * 100)
      : 0;
  const completedCount = completedThisSession.size;
  const failedCount = items.filter(
    (item) => item.status === "failed" || item.status === "cancelled",
  ).length;
  const attempted = items.some((item) => item.status !== "ready");
  const allCompleted =
    items.length > 0 && items.every((item) => item.status === "completed");
  const hasCompletedImage = items.some(
    (item) => item.status === "completed" && item.mediaType === "image",
  );
  const showImageSuccessSummary = allCompleted && hasCompletedImage;

  return (
    <div className="space-y-5">
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex min-h-[124px] cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-5 py-5 text-center transition duration-200 ${
          isDragging
            ? "border-olive scale-[1.005] bg-[#e8e9df]"
            : "border-line bg-white/55 hover:border-[#b7baa9] hover:bg-white/85"
        }`}
      >
        <input
          type="file"
          multiple
          accept={ACCEPTED_FILES}
          onChange={handleFileInput}
          className="sr-only"
          aria-label="Choose photos and videos to upload"
        />
        <span className="text-olive mb-3 grid size-10 place-items-center rounded-full bg-[#e9e9df]">
          <ImagePlus aria-hidden="true" className="size-[18px]" />
        </span>
        <span className="text-ink text-sm font-medium">
          Choose photos and videos
        </span>
        <span className="text-soft-ink mt-1 text-xs">
          or drop them here · up to 20 files, 20 MB per photo, 100 MB per video
        </span>
      </label>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-soft-ink">
          Circle storage {formatBytes(circleUsedBytes)} ·{" "}
          {completedMediaCount + completedCount} completed
        </span>
        <span className="text-soft-ink">
          Project storage {formatBytes(projectUsedBytes)} of{" "}
          {formatBytes(projectLimitBytes)}
        </span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-[#e8e6de]"
        role="progressbar"
        aria-label="Project storage usage"
        aria-valuemin={0}
        aria-valuemax={projectLimitBytes}
        aria-valuenow={projectUsedBytes}
      >
        <div
          className="bg-olive h-full rounded-full transition-[width]"
          style={{
            width: `${Math.min((projectUsedBytes / projectLimitBytes) * 100, 100)}%`,
          }}
        />
      </div>

      {selectionErrors.length > 0 && (
        <ul
          className="border-destructive/20 bg-destructive/5 text-destructive space-y-1 rounded-md border px-4 py-3 text-xs"
          aria-live="polite"
        >
          {selectionErrors.map((error, index) => (
            <li key={`${index}-${error}`}>{error}</li>
          ))}
        </ul>
      )}

      {items.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-ink text-sm font-medium">Selected files</p>
              <p className="text-soft-ink mt-0.5 text-xs">
                {items.length} file{items.length === 1 ? "" : "s"} ·{" "}
                {formatBytes(totalSelectedBytes)}
              </p>
            </div>
            <Button
              type="button"
              onClick={startUploads}
              disabled={
                isStarting || !items.some((item) => item.status === "ready")
              }
              className="h-10 rounded-full px-5"
            >
              {isStarting ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" />
              ) : (
                <Upload aria-hidden="true" />
              )}
              {isStarting ? "Uploading…" : "Upload selected"}
            </Button>
          </div>

          {attempted &&
            (showImageSuccessSummary ? (
              <div
                role="status"
                aria-live="polite"
                className="border-olive/20 text-ink flex items-center gap-2 rounded-md border bg-[#eff1ea] px-3.5 py-2.5 text-xs"
              >
                <Check
                  aria-hidden="true"
                  className="text-olive size-4 shrink-0"
                />
                <span className="font-medium">Uploaded successfully</span>
                {items.length > 1 && (
                  <span className="text-soft-ink">
                    · {items.length} files complete
                  </span>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-ink">Overall progress</span>
                  <span className="text-soft-ink">
                    {overallProgress}% · {completedCount} complete ·{" "}
                    {failedCount} need attention
                  </span>
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-[#e8e6de]"
                  role="progressbar"
                  aria-label="Overall upload progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={overallProgress}
                >
                  <div
                    className="bg-olive h-full rounded-full transition-[width]"
                    style={{ width: `${overallProgress}%` }}
                  />
                </div>
              </div>
            ))}

          <ul className="divide-line border-line divide-y border-y">
            {items.map((item) => (
              <li
                key={item.key}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                {item.previewUrl && !previewFailed.has(item.key) ? (
                  <Image
                    src={item.previewUrl}
                    alt={`Preview of ${item.file.name}`}
                    width={56}
                    height={56}
                    unoptimized
                    className="bg-muted size-14 shrink-0 rounded-sm object-cover"
                    onError={() =>
                      setPreviewFailed((current) =>
                        new Set(current).add(item.key),
                      )
                    }
                  />
                ) : (
                  <span className="text-olive grid size-14 shrink-0 place-items-center rounded-sm bg-[#e8e9df]">
                    {item.mediaType === "image" ? (
                      <ImagePlus aria-hidden="true" className="size-5" />
                    ) : (
                      <FileVideo2 aria-hidden="true" className="size-5" />
                    )}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-ink truncate text-sm font-medium">
                    {item.file.name}
                  </p>
                  {item.status === "completed" && item.mediaType === "image" ? (
                    <p
                      role="status"
                      className="text-olive mt-0.5 flex items-center gap-1.5 text-xs font-medium"
                    >
                      <span
                        aria-hidden="true"
                        className="sc-wink-pop inline-block text-sm leading-none"
                      >
                        😉
                      </span>
                      <span>Uploaded successfully</span>
                      <span className="text-soft-ink font-normal">
                        · {formatBytes(item.file.size)}
                      </span>
                    </p>
                  ) : (
                    <p className="text-soft-ink mt-0.5 text-xs">
                      {formatBytes(item.file.size)} ·{" "}
                      {item.status === "uploading"
                        ? `${item.progress}%`
                        : item.status === "finishing"
                          ? "Verifying upload…"
                          : item.status === "completed"
                            ? "Uploaded"
                            : item.status === "failed" ||
                                item.status === "cancelled"
                              ? item.error
                              : "Ready"}
                    </p>
                  )}
                  {item.status === "completed" && item.previewNotice && (
                    <p role="status" className="text-soft-ink mt-1 text-xs">
                      {item.previewNotice}
                    </p>
                  )}
                  {(item.status === "uploading" ||
                    item.status === "finishing") && (
                    <div
                      className="mt-2 h-1 overflow-hidden rounded-full bg-[#e8e6de]"
                      role="progressbar"
                      aria-label={`Upload progress for ${item.file.name}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={item.progress}
                    >
                      <div
                        className="bg-olive h-full rounded-full transition-[width]"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {item.status === "completed" && (
                    <Check
                      aria-label="Upload complete"
                      className="text-olive size-4"
                    />
                  )}
                  {(item.status === "failed" ||
                    item.status === "cancelled") && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => retryUpload(item)}
                    >
                      <RotateCcw aria-hidden="true" /> Retry
                    </Button>
                  )}
                  {item.status === "uploading" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Cancel ${item.file.name}`}
                      onClick={() => cancelUpload(item)}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  )}
                  {(item.status === "ready" ||
                    item.status === "failed" ||
                    item.status === "cancelled" ||
                    item.status === "completed") && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${item.file.name}`}
                      onClick={() => removeItem(item)}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  )}
                  {item.status === "failed" && (
                    <CircleAlert
                      aria-hidden="true"
                      className="text-destructive size-4"
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
