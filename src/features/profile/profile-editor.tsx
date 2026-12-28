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
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { Button } from "@/components/ui/button";
import {
  clearProfileAvatarAction,
  updateProfileAction,
} from "@/features/profile/actions";
import { UserAvatar } from "@/features/profile/avatar";
import {
  AVATAR_PRESETS,
  type AvatarPresetId,
} from "@/features/profile/presets";
import {
  usernameSchema,
  type ProfileSnapshot,
} from "@/features/profile/schemas";

type ProfileEditorProps = {
  initialProfile: ProfileSnapshot;
  initialCustomImageUrl?: string | null;
  email?: string;
  avatarMigrationReady: boolean;
};

type UploadAvatarResponse = {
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
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);

function validateClientAvatarSelection(file: File): string | null {
  if (file.size < 1) {
    return "Choose a non-empty JPEG, PNG, or WebP image.";
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return "Profile photos must be 5 MB or smaller.";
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

export function ProfileEditor({
  initialProfile,
  initialCustomImageUrl = null,
  email,
  avatarMigrationReady,
}: ProfileEditorProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [savedProfile, setSavedProfile] =
    useState<ProfileSnapshot>(initialProfile);
  const [savedCustomImageUrl, setSavedCustomImageUrl] = useState<string | null>(
    initialCustomImageUrl,
  );
  const [draftUsername, setDraftUsername] = useState(initialProfile.username);
  const [draftPresetId, setDraftPresetId] = useState<AvatarPresetId | null>(
    initialProfile.avatarType === "preset"
      ? initialProfile.avatarPresetId
      : null,
  );
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(
    null,
  );

  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [cleanupWarningMessage, setCleanupWarningMessage] = useState<
    string | null
  >(null);
  const [isSavingProfile, startTransition] = useTransition();
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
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

  const isCustomSaved = savedProfile.avatarType === "custom";
  const hasSavedAvatar = savedProfile.avatarType !== "none";
  const isBusy = isSavingProfile || isUploadingAvatar || isClearing;

  const savedPresetId =
    savedProfile.avatarType === "preset" ? savedProfile.avatarPresetId : null;
  const trimmedDraftUsername = draftUsername.trim();
  const usernameChanged = trimmedDraftUsername !== savedProfile.username;
  const hasPendingUpload = Boolean(pendingFile && pendingPreviewUrl);
  const presetChanged =
    !hasPendingUpload &&
    avatarMigrationReady &&
    draftPresetId !== null &&
    draftPresetId !== savedPresetId;
  const isDirty = usernameChanged || presetChanged || hasPendingUpload;

  const previewAvatarType = hasPendingUpload
    ? "custom"
    : draftPresetId !== null
      ? "preset"
      : savedProfile.avatarType;
  const previewPresetId =
    hasPendingUpload || draftPresetId === null
      ? hasPendingUpload
        ? null
        : savedProfile.avatarPresetId
      : draftPresetId;
  const previewCustomImageUrl = hasPendingUpload
    ? pendingPreviewUrl
    : savedProfile.avatarType === "custom"
      ? savedCustomImageUrl
      : null;
  const previewDisplayName = trimmedDraftUsername || savedProfile.username;

  function clearFeedback() {
    setUsernameError(null);
    setAvatarError(null);
    setFormError(null);
    setSuccessMessage(null);
    setCleanupWarningMessage(null);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;

    setAvatarError(null);
    setFormError(null);
    setSuccessMessage(null);
    setCleanupWarningMessage(null);

    const validationError = validateClientAvatarSelection(selected);
    if (validationError) {
      setAvatarError(validationError);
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
    setAvatarError(null);
    setFormError(null);
    setSuccessMessage(null);
  }

  function handleCancel() {
    if (isBusy) return;
    resetPendingFile();
    setDraftUsername(savedProfile.username);
    setDraftPresetId(savedPresetId);
    clearFeedback();
  }

  function handleSelectPreset(presetId: AvatarPresetId) {
    if (isBusy || !avatarMigrationReady) return;
    if (hasPendingUpload) {
      resetPendingFile();
    }
    setDraftPresetId(presetId);
    setAvatarError(null);
    setFormError(null);
    setSuccessMessage(null);
    setCleanupWarningMessage(null);
  }

  async function uploadSelectedFile(file: File): Promise<{
    ok: boolean;
    error?: string;
    customImageUrl?: string | null;
    cleanupWarning?: boolean;
  }> {
    const formData = new FormData();
    formData.append("file", file);

    setIsUploadingAvatar(true);
    try {
      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        body: formData,
      });

      let payload: UploadAvatarResponse | null = null;
      try {
        payload = (await response.json()) as UploadAvatarResponse;
      } catch {
        payload = null;
      }

      if (!response.ok || !payload?.ok) {
        return {
          ok: false,
          error:
            payload?.error ??
            "Could not upload your profile photo. Please try again.",
        };
      }

      return {
        ok: true,
        customImageUrl: payload.avatar?.customImageUrl ?? null,
        cleanupWarning: Boolean(payload.cleanupWarning),
      };
    } catch {
      return {
        ok: false,
        error: "Network error while uploading your photo. Please try again.",
      };
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  function saveProfile() {
    if (isBusy || !isDirty) return;

    clearFeedback();

    const parsedUsername = usernameSchema.safeParse(draftUsername);
    if (!parsedUsername.success) {
      setUsernameError(
        parsedUsername.error.issues[0]?.message ?? "Enter a valid username.",
      );
      return;
    }

    const fileToUpload = pendingFile;
    const shouldUploadCustom = Boolean(fileToUpload);

    startTransition(async () => {
      let usernameSaved = false;

      // 1. Save username (and/or preset when no custom upload is pending).
      if (usernameChanged || (!shouldUploadCustom && presetChanged)) {
        const result = await updateProfileAction({
          username: parsedUsername.data,
          avatarMode:
            !shouldUploadCustom && presetChanged && draftPresetId
              ? "preset"
              : "keep",
          avatarPresetId:
            !shouldUploadCustom && presetChanged ? draftPresetId : null,
        });

        if (result.savedProfile) {
          setSavedProfile(result.savedProfile);
          setDraftUsername(result.savedProfile.username);
        }

        if (!result.ok) {
          if (result.fieldErrors?.username) {
            setUsernameError(result.fieldErrors.username);
          }
          if (result.fieldErrors?.avatar) {
            setAvatarError(result.fieldErrors.avatar);
          }
          if (result.error) {
            setFormError(result.error);
          }
          // Preserve pendingFile and draftPresetId so user drafts are never lost.
          return;
        }

        if (!shouldUploadCustom) {
          if (result.savedProfile) {
            setDraftPresetId(
              result.savedProfile.avatarType === "preset"
                ? result.savedProfile.avatarPresetId
                : null,
            );
            if (result.savedProfile.avatarType === "preset") {
              setSavedCustomImageUrl(null);
            }
          }
          setSuccessMessage(result.message ?? "Profile updated.");
          if (result.cleanupWarning) {
            setCleanupWarningMessage(
              "Your avatar was updated, though your previous photo file could not be cleaned up automatically.",
            );
          }
          router.refresh();
          return;
        }

        usernameSaved = usernameChanged;
      }

      // 2. Upload newly selected custom image via Route Handler.
      if (fileToUpload) {
        const uploadResult = await uploadSelectedFile(fileToUpload);

        if (!uploadResult.ok) {
          const uploadError =
            uploadResult.error ?? "Could not upload your profile photo.";
          setAvatarError(uploadError);
          setFormError(
            usernameSaved
              ? `Your username was saved, but your photo could not be uploaded. ${uploadError}`
              : uploadError,
          );
          // Keep pendingFile and preview intact so the user can retry.
          return;
        }

        resetPendingFile();
        setDraftPresetId(null);
        setSavedProfile((current) => ({
          ...current,
          avatarType: "custom",
          avatarPresetId: null,
        }));
        setSavedCustomImageUrl(uploadResult.customImageUrl ?? null);

        const baseSuccess = usernameSaved
          ? "Username and profile photo updated."
          : "Profile photo updated.";
        setSuccessMessage(
          uploadResult.customImageUrl
            ? baseSuccess
            : `${baseSuccess} Refresh the page if the preview doesn’t appear immediately.`,
        );
        if (uploadResult.cleanupWarning) {
          setCleanupWarningMessage(
            "Your new photo is active, though your previous photo file could not be cleaned up automatically.",
          );
        }
        router.refresh();
      }
    });
  }

  function handleConfirmClearAvatar() {
    if (isBusy || !hasSavedAvatar) return;
    clearFeedback();

    startClearTransition(async () => {
      const result = await clearProfileAvatarAction();
      if (result.savedProfile) {
        setSavedProfile(result.savedProfile);
      }

      if (!result.ok) {
        setFormError(result.error ?? "Could not remove your avatar.");
        return;
      }

      resetPendingFile();
      setSavedCustomImageUrl(null);
      setDraftPresetId(null);
      setSuccessMessage(result.message ?? "Avatar removed.");
      if (result.cleanupWarning) {
        setCleanupWarningMessage(
          "Your avatar was removed, though the previous photo file could not be cleaned up automatically.",
        );
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      {/* Live preview header */}
      <div className="border-line/80 flex flex-wrap items-center gap-5 border-b pb-6">
        <UserAvatar
          displayName={previewDisplayName}
          avatarType={previewAvatarType}
          avatarPresetId={previewPresetId}
          customImageUrl={previewCustomImageUrl}
          isLocalPreview={hasPendingUpload}
          size="2xl"
          className="ring-1 ring-black/[0.06]"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <UserAvatar
              displayName={previewDisplayName}
              avatarType={previewAvatarType}
              avatarPresetId={previewPresetId}
              customImageUrl={previewCustomImageUrl}
              isLocalPreview={hasPendingUpload}
              size="sm"
              decorative
            />
            <p className="text-ink truncate text-base font-semibold">
              {previewDisplayName}
            </p>
          </div>
          {email && <p className="text-soft-ink truncate text-xs">{email}</p>}
          <p className="text-soft-ink pt-0.5 text-xs">
            {isUploadingAvatar
              ? "Uploading your profile photo…"
              : hasPendingUpload
                ? "New photo selected. Click Save changes to upload."
                : isDirty
                  ? "Previewing unsaved changes."
                  : "Preview of how your identity appears across SnapCircle."}
          </p>
        </div>
      </div>

      {/* Username field */}
      <div>
        <label
          htmlFor="profile-username"
          className="text-ink mb-2 block text-sm font-medium"
        >
          Username
        </label>
        <input
          id="profile-username"
          name="username"
          type="text"
          autoComplete="username"
          minLength={2}
          maxLength={24}
          disabled={isBusy}
          value={draftUsername}
          onChange={(event) => {
            setDraftUsername(event.target.value);
            setUsernameError(null);
            setFormError(null);
            setSuccessMessage(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              saveProfile();
            }
          }}
          aria-invalid={Boolean(usernameError)}
          aria-describedby={
            usernameError ? "profile-username-error" : "profile-username-hint"
          }
          className="border-line focus:border-olive focus:ring-olive/15 aria-invalid:border-destructive h-11 w-full rounded-md border bg-white/80 px-3.5 text-sm outline-none focus:ring-2 disabled:opacity-60"
        />
        {usernameError ? (
          <p
            id="profile-username-error"
            role="alert"
            className="text-destructive mt-1.5 text-xs"
          >
            {usernameError}
          </p>
        ) : (
          <p id="profile-username-hint" className="text-soft-ink mt-1.5 text-xs">
            2–24 characters. Letters, numbers, and underscores only.
          </p>
        )}
      </div>

      {/* Custom photo upload */}
      <div className="border-line/80 space-y-3 border-b pb-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-ink text-sm font-medium">Custom photo</p>
            <p className="text-soft-ink mt-0.5 text-xs">
              JPEG, PNG, or WebP · up to 5 MB. Validated securely on upload.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              id="profile-avatar-file"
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
              className="h-9 rounded-full px-4 text-xs"
            >
              <Upload aria-hidden="true" className="size-3.5" />
              {hasPendingUpload || isCustomSaved
                ? "Change photo"
                : "Upload photo"}
            </Button>
            {hasPendingUpload && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={handleDiscardPendingFile}
                aria-label="Discard selected photo"
                className="text-soft-ink hover:text-ink h-9 rounded-full px-3 text-xs"
              >
                <X aria-hidden="true" className="size-3.5" />
                Clear
              </Button>
            )}
          </div>
        </div>

        {hasPendingUpload && pendingFile && (
          <p className="border-line/80 bg-[#f3e6de]/55 text-ink rounded-lg border px-3.5 py-2 text-xs">
            Selected: <span className="font-medium">{pendingFile.name}</span>{" "}
            <span className="text-soft-ink">
              ({Math.max(1, Math.round(pendingFile.size / 1024))} KB · not yet
              uploaded)
            </span>
          </p>
        )}
      </div>

      {/* Preset avatar picker */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p
              id="preset-avatar-label"
              className="text-ink text-sm font-medium"
            >
              Preset avatar
            </p>
            <p className="text-soft-ink mt-0.5 text-xs">
              Choose an illustration to represent your profile.
            </p>
          </div>
          {hasSavedAvatar && avatarMigrationReady && (
            <ConfirmActionButton
              action={handleConfirmClearAvatar}
              hiddenFields={{}}
              triggerLabel={isClearing ? "Removing…" : "Remove avatar"}
              triggerVariant="outline"
              triggerSize="sm"
              triggerClassName="h-8 rounded-full px-3 text-xs"
              title={
                isCustomSaved
                  ? "Remove your profile photo?"
                  : "Remove your preset avatar?"
              }
              description={
                isCustomSaved
                  ? "Your profile will return to showing your initial until you upload another photo or pick a preset."
                  : "Your profile will return to showing your initial until you pick another avatar."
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
            className="border-line bg-[#f3efe8]/80 text-soft-ink rounded-lg border px-3.5 py-2.5 text-xs leading-5"
          >
            Custom photos and preset avatars aren’t enabled in the database yet.
            You can still update your username.
          </p>
        )}

        <div
          role="radiogroup"
          aria-labelledby="preset-avatar-label"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          {AVATAR_PRESETS.map((preset) => {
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
                className={`group focus-visible:ring-olive/40 relative flex cursor-pointer flex-col items-center gap-2 rounded-xl border px-3 py-3.5 text-center transition outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-55 ${
                  isSelected
                    ? "border-[#b86646] bg-[#f3e6de]/55 ring-2 ring-[#b86646]/25"
                    : "border-line/90 bg-white/75 hover:border-[#cfc9bd] hover:bg-[#fffefa]"
                }`}
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2 grid size-4.5 place-items-center rounded-full bg-[#b86646] text-white"
                  >
                    <Check className="size-3" strokeWidth={2.5} />
                  </span>
                )}
                <UserAvatar
                  displayName={previewDisplayName}
                  avatarType="preset"
                  avatarPresetId={preset.id}
                  size="xl"
                  decorative
                />
                <span className="text-ink text-[12px] font-medium leading-tight">
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>

        {avatarError && (
          <p role="alert" className="text-destructive text-xs">
            {avatarError}
          </p>
        )}
      </div>

      {/* Feedback banners */}
      {formError && (
        <p
          role="alert"
          className="border-destructive/20 bg-destructive/5 text-destructive rounded-lg border px-3.5 py-2.5 text-xs leading-5"
        >
          {formError}
        </p>
      )}

      {successMessage && (
        <p
          role="status"
          className="border-olive/25 bg-[#eff0e7]/80 text-ink rounded-lg border px-3.5 py-2.5 text-xs leading-5"
        >
          {successMessage}
        </p>
      )}

      {cleanupWarningMessage && (
        <p
          role="status"
          className="border-line bg-[#f3efe8]/85 text-soft-ink rounded-lg border px-3.5 py-2.5 text-xs leading-5"
        >
          {cleanupWarningMessage}
        </p>
      )}

      {/* Save / Cancel actions */}
      <div className="border-line/80 flex flex-wrap items-center gap-3 border-t pt-5">
        <Button
          type="button"
          size="lg"
          disabled={isBusy || !isDirty}
          onClick={saveProfile}
          className="bg-ink hover:bg-[#3a3e36] h-10 rounded-full px-5 text-white"
        >
          {(isSavingProfile || isUploadingAvatar) && (
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin"
            />
          )}
          {isUploadingAvatar
            ? "Uploading…"
            : isSavingProfile
              ? "Saving…"
              : "Save changes"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={isBusy || !isDirty}
          onClick={handleCancel}
          className="h-10 rounded-full px-5"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
