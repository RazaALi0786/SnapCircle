"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
} from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, Trash2, Upload, X } from "lucide-react";
import { AutoDismissNotice } from "@/components/shared/auto-dismiss-notice";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { Button } from "@/components/ui/button";
import {
  clearCircleAvatarAction,
  setCirclePresetAvatarAction,
} from "@/features/circles/avatar-actions";
import {
  CIRCLE_AVATAR_PRESETS,
  type CircleAvatarPresetId,
} from "@/features/circles/avatar-presets";
import type { CircleAvatarSnapshot } from "@/features/circles/avatar-schemas";
import { CircleAvatar } from "@/features/circles/circle-avatar";

type CircleAvatarEditorProps = {
  circleId: string;
  circleName: string;
  initialAvatar: CircleAvatarSnapshot;
  initialCustomImageUrl?: string | null;
  avatarMigrationReady: boolean;
};

type UploadCircleAvatarResponse = {
  ok: boolean;
  message?: string;
  error?: string;
  cleanupWarning?: boolean;
  avatar?: {
    avatarType: "custom";
    avatarPresetId: null;
    customImageUrl: string | null;
  };
};

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);

function validateClientCircleAvatarSelection(file: File): string | null {
  if (file.size < 1) {
    return "Choose a non-empty JPEG, PNG, or WebP image.";
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return "Circle photos must be 5 MB or smaller.";
  }
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    return "Choose a JPEG, PNG, or WebP image file.";
  }
  const declaredMime = file.type.toLowerCase();
  if (declaredMime && !ALLOWED_MIME_TYPES.has(declaredMime)) {
    return "Choose a JPEG, PNG, or WebP image file.";
  }
  return null;
}

export function CircleAvatarEditor({
  circleId,
  circleName,
  initialAvatar,
  initialCustomImageUrl = null,
  avatarMigrationReady,
}: CircleAvatarEditorProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [savedAvatar, setSavedAvatar] =
    useState<CircleAvatarSnapshot>(initialAvatar);
  const [savedCustomImageUrl, setSavedCustomImageUrl] = useState<string | null>(
    initialCustomImageUrl,
  );
  const [draftPresetId, setDraftPresetId] =
    useState<CircleAvatarPresetId | null>(
      initialAvatar.avatarType === "preset"
        ? initialAvatar.avatarPresetId
        : null,
    );
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(
    null,
  );

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [cleanupWarningMessage, setCleanupWarningMessage] = useState<
    string | null
  >(null);
  const [isSavingPreset, startSaveTransition] = useTransition();
  const [isUploading, setIsUploading] = useState(false);
  const [isClearing, startClearTransition] = useTransition();

  function revokeActivePreviewUrl() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }

  function resetPendingFile() {
    revokeActivePreviewUrl();
    setPendingFile(null);
    setPendingPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const isCustomSaved = savedAvatar.avatarType === "custom";
  const hasSavedAvatar = savedAvatar.avatarType !== "none";
  const isBusy = isSavingPreset || isUploading || isClearing;

  const savedPresetId =
    savedAvatar.avatarType === "preset" ? savedAvatar.avatarPresetId : null;
  const hasPendingUpload = Boolean(pendingFile && pendingPreviewUrl);
  const presetChanged =
    !hasPendingUpload &&
    avatarMigrationReady &&
    draftPresetId !== null &&
    draftPresetId !== savedPresetId;
  const isDirty = hasPendingUpload || presetChanged;

  const previewAvatarType = hasPendingUpload
    ? "custom"
    : draftPresetId !== null
      ? "preset"
      : savedAvatar.avatarType;
  const previewPresetId = hasPendingUpload
    ? null
    : draftPresetId !== null
      ? draftPresetId
      : savedAvatar.avatarPresetId;
  const previewCustomImageUrl = hasPendingUpload
    ? pendingPreviewUrl
    : savedAvatar.avatarType === "custom"
      ? savedCustomImageUrl
      : null;

  function clearFeedback() {
    setErrorMessage(null);
    setSuccessMessage(null);
    setCleanupWarningMessage(null);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;

    clearFeedback();

    const validationError = validateClientCircleAvatarSelection(selected);
    if (validationError) {
      setErrorMessage(validationError);
      event.target.value = "";
      return;
    }

    revokeActivePreviewUrl();
    const nextPreviewUrl = URL.createObjectURL(selected);
    previewUrlRef.current = nextPreviewUrl;

    setPendingFile(selected);
    setPendingPreviewUrl(nextPreviewUrl);
    setDraftPresetId(null);
    event.target.value = "";
  }

  function handleDiscardPendingFile() {
    if (isBusy) return;
    resetPendingFile();
    setDraftPresetId(savedPresetId);
    clearFeedback();
  }

  function handleCancel() {
    if (isBusy) return;
    resetPendingFile();
    setDraftPresetId(savedPresetId);
    clearFeedback();
  }

  function handleSelectPreset(presetId: CircleAvatarPresetId) {
    if (isBusy || !avatarMigrationReady) return;
    if (hasPendingUpload) {
      resetPendingFile();
    }
    setDraftPresetId(presetId);
    clearFeedback();
  }

  async function handleSave() {
    if (isBusy || !isDirty || !avatarMigrationReady) return;
    clearFeedback();

    const fileToUpload = pendingFile;
    if (fileToUpload) {
      const formData = new FormData();
      formData.append("file", fileToUpload);

      setIsUploading(true);
      try {
        const response = await fetch(`/api/circles/${circleId}/avatar`, {
          method: "POST",
          body: formData,
        });

        let payload: UploadCircleAvatarResponse | null = null;
        try {
          payload = (await response.json()) as UploadCircleAvatarResponse;
        } catch {
          payload = null;
        }

        if (!response.ok || !payload?.ok) {
          setErrorMessage(
            payload?.error ??
              "Could not upload the circle photo. Please try again.",
          );
          return;
        }

        resetPendingFile();
        setDraftPresetId(null);
        setSavedAvatar((current) => ({
          ...current,
          avatarType: "custom",
          avatarPresetId: null,
        }));
        setSavedCustomImageUrl(payload.avatar?.customImageUrl ?? null);
        setSuccessMessage(
          payload.avatar?.customImageUrl
            ? (payload.message ?? "Circle photo updated.")
            : "Circle photo updated. Refresh if the preview doesn’t appear immediately.",
        );
        if (payload.cleanupWarning) {
          setCleanupWarningMessage(
            "Your new circle photo is active, though the previous photo file could not be cleaned up automatically.",
          );
        }
        router.refresh();
      } catch {
        setErrorMessage(
          "Network error while uploading the circle photo. Please try again.",
        );
      } finally {
        setIsUploading(false);
      }
      return;
    }

    if (presetChanged && draftPresetId) {
      startSaveTransition(async () => {
        const result = await setCirclePresetAvatarAction({
          circleId,
          presetId: draftPresetId,
        });

        if (result.savedAvatar) {
          setSavedAvatar(result.savedAvatar);
        }

        if (!result.ok) {
          setErrorMessage(
            result.error ?? "Could not save the circle avatar selection.",
          );
          return;
        }

        setSavedCustomImageUrl(null);
        setDraftPresetId(
          result.savedAvatar?.avatarType === "preset"
            ? result.savedAvatar.avatarPresetId
            : draftPresetId,
        );
        setSuccessMessage(result.message ?? "Circle avatar updated.");
        if (result.cleanupWarning) {
          setCleanupWarningMessage(
            "The circle avatar was updated, though the previous photo file could not be cleaned up automatically.",
          );
        }
        router.refresh();
      });
    }
  }

  function handleConfirmClearAvatar() {
    if (isBusy || !hasSavedAvatar) return;
    clearFeedback();

    startClearTransition(async () => {
      const result = await clearCircleAvatarAction({ circleId });
      if (result.savedAvatar) {
        setSavedAvatar(result.savedAvatar);
      }

      if (!result.ok) {
        setErrorMessage(result.error ?? "Could not remove the circle avatar.");
        return;
      }

      resetPendingFile();
      setSavedCustomImageUrl(null);
      setDraftPresetId(null);
      setSuccessMessage(result.message ?? "Circle avatar removed.");
      if (result.cleanupWarning) {
        setCleanupWarningMessage(
          "The circle avatar was removed, though the previous photo file could not be cleaned up automatically.",
        );
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <CircleAvatar
            name={circleName}
            avatarType={previewAvatarType}
            avatarPresetId={previewPresetId}
            customImageUrl={previewCustomImageUrl}
            isLocalPreview={hasPendingUpload}
            tone="owned"
            size="xl"
          />
          <div className="min-w-0">
            <p className="text-ink text-sm font-medium">Circle picture</p>
            <p className="text-soft-ink mt-0.5 text-xs leading-4.5">
              {isUploading
                ? "Uploading circle photo…"
                : hasPendingUpload
                  ? "New photo selected. Save to apply."
                  : isDirty
                    ? "Previewing unsaved avatar change."
                    : "Shown on your dashboard and header."}
            </p>
          </div>
        </div>
        {hasSavedAvatar && avatarMigrationReady && (
          <ConfirmActionButton
            action={handleConfirmClearAvatar}
            hiddenFields={{}}
            triggerLabel={isClearing ? "Removing…" : "Remove"}
            triggerVariant="outline"
            triggerSize="sm"
            triggerClassName="h-8 shrink-0 rounded-full px-3 text-xs"
            title={
              isCustomSaved
                ? "Remove this circle photo?"
                : "Remove this circle avatar?"
            }
            description={
              isCustomSaved
                ? "The circle will return to showing its initial until you upload another photo or choose a preset."
                : "The circle will return to showing its initial until you choose another avatar."
            }
            confirmLabel="Remove avatar"
            icon={
              isClearing ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-3.5 animate-spin"
                />
              ) : (
                <Trash2 aria-hidden="true" className="size-3.5" />
              )
            }
          />
        )}
      </div>

      {!avatarMigrationReady && (
        <p
          role="status"
          className="border-line text-soft-ink rounded-lg border bg-[#f3efe8]/80 px-3 py-2 text-xs leading-5"
        >
          Circle pictures aren’t enabled in the database yet.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          id={`circle-avatar-file-${circleId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={isBusy || !avatarMigrationReady}
          onChange={handleFileChange}
          className="sr-only"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isBusy || !avatarMigrationReady}
          onClick={() => fileInputRef.current?.click()}
          className="h-8 rounded-full px-3.5 text-xs"
        >
          <Upload aria-hidden="true" className="size-3.5" />
          {hasPendingUpload || isCustomSaved ? "Change photo" : "Upload photo"}
        </Button>
        {hasPendingUpload && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={handleDiscardPendingFile}
            aria-label="Discard selected circle photo"
            className="text-soft-ink hover:text-ink h-8 rounded-full px-2.5 text-xs"
          >
            <X aria-hidden="true" className="size-3.5" />
            Clear
          </Button>
        )}
        <span className="text-soft-ink text-[11px]">
          JPEG, PNG, or WebP · max 5 MB
        </span>
      </div>

      {hasPendingUpload && pendingFile && (
        <p className="border-line/80 text-ink rounded-lg border bg-[#f3e6de]/55 px-3 py-2 text-xs">
          Selected: <span className="font-medium">{pendingFile.name}</span>{" "}
          <span className="text-soft-ink">
            ({Math.max(1, Math.round(pendingFile.size / 1024))} KB · unsaved)
          </span>
        </p>
      )}

      <div className="space-y-2">
        <p
          id={`circle-avatar-presets-${circleId}`}
          className="text-soft-ink text-[11px] font-semibold tracking-[0.06em] uppercase"
        >
          Or choose a preset
        </p>
        <div
          role="radiogroup"
          aria-labelledby={`circle-avatar-presets-${circleId}`}
          className="grid grid-cols-4 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4"
        >
          {CIRCLE_AVATAR_PRESETS.map((preset) => {
            const isSelected = !hasPendingUpload && draftPresetId === preset.id;
            const isDisabled = isBusy || !avatarMigrationReady;

            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${preset.label}: ${preset.description}`}
                disabled={isDisabled}
                onClick={() => handleSelectPreset(preset.id)}
                className={`group focus-visible:ring-olive/40 relative flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-2 text-center transition outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-55 ${
                  isSelected
                    ? "border-[#b86646] bg-[#f3e6de]/55 ring-2 ring-[#b86646]/20"
                    : "border-line/90 bg-white/75 hover:border-[#cfc9bd] hover:bg-[#fffefa]"
                }`}
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-1 grid size-3.5 place-items-center rounded-full bg-[#b86646] text-white"
                  >
                    <Check className="size-2.5" strokeWidth={2.8} />
                  </span>
                )}
                <CircleAvatar
                  name={circleName}
                  avatarType="preset"
                  avatarPresetId={preset.id}
                  size="md"
                  decorative
                />
                <span className="text-ink w-full truncate text-[10px] leading-tight font-medium">
                  {preset.label.split(" ")[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {errorMessage && (
        <p
          role="alert"
          className="border-destructive/20 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-xs leading-5"
        >
          {errorMessage}
        </p>
      )}

      {successMessage && (
        <AutoDismissNotice
          message={successMessage}
          tone="success"
          onDismiss={() => setSuccessMessage(null)}
        />
      )}

      {cleanupWarningMessage && (
        <p
          role="status"
          className="border-line text-soft-ink rounded-lg border bg-[#f3efe8]/85 px-3 py-2 text-xs leading-5"
        >
          {cleanupWarningMessage}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <Button
          type="button"
          size="sm"
          disabled={isBusy || !isDirty || !avatarMigrationReady}
          onClick={handleSave}
          className="bg-ink h-9 rounded-full px-4 text-xs text-white hover:bg-[#3a3e36]"
        >
          {(isSavingPreset || isUploading) && (
            <LoaderCircle
              aria-hidden="true"
              className="size-3.5 animate-spin"
            />
          )}
          {isUploading
            ? "Uploading…"
            : isSavingPreset
              ? "Saving…"
              : "Save picture"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isBusy || !isDirty}
          onClick={handleCancel}
          className="h-9 rounded-full px-4 text-xs"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
