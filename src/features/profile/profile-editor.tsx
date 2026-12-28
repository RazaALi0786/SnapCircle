"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Check, LoaderCircle, Trash2 } from "lucide-react";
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
  email?: string;
  avatarMigrationReady: boolean;
};

export function ProfileEditor({
  initialProfile,
  email,
  avatarMigrationReady,
}: ProfileEditorProps) {
  const [savedProfile, setSavedProfile] =
    useState<ProfileSnapshot>(initialProfile);
  const [draftUsername, setDraftUsername] = useState(initialProfile.username);
  const [draftPresetId, setDraftPresetId] = useState<AvatarPresetId | null>(
    initialProfile.avatarType === "preset"
      ? initialProfile.avatarPresetId
      : null,
  );
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isClearing, startClearTransition] = useTransition();

  const isCustomSaved = savedProfile.avatarType === "custom";
  const isBusy = isPending || isClearing;

  const savedPresetId =
    savedProfile.avatarType === "preset" ? savedProfile.avatarPresetId : null;
  const trimmedDraftUsername = draftUsername.trim();
  const usernameChanged = trimmedDraftUsername !== savedProfile.username;
  const presetChanged =
    !isCustomSaved &&
    avatarMigrationReady &&
    draftPresetId !== null &&
    draftPresetId !== savedPresetId;
  const isDirty = usernameChanged || presetChanged;

  const previewAvatarType =
    draftPresetId !== null ? "preset" : savedProfile.avatarType;
  const previewPresetId =
    draftPresetId !== null ? draftPresetId : savedProfile.avatarPresetId;
  const previewDisplayName = trimmedDraftUsername || savedProfile.username;

  function clearFeedback() {
    setUsernameError(null);
    setAvatarError(null);
    setFormError(null);
    setSuccessMessage(null);
  }

  function handleCancel() {
    if (isBusy) return;
    setDraftUsername(savedProfile.username);
    setDraftPresetId(savedPresetId);
    clearFeedback();
  }

  function handleSelectPreset(presetId: AvatarPresetId) {
    if (isBusy || isCustomSaved || !avatarMigrationReady) return;
    setDraftPresetId(presetId);
    setAvatarError(null);
    setFormError(null);
    setSuccessMessage(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy || !isDirty) return;

    clearFeedback();

    const parsedUsername = usernameSchema.safeParse(draftUsername);
    if (!parsedUsername.success) {
      setUsernameError(
        parsedUsername.error.issues[0]?.message ?? "Enter a valid username.",
      );
      return;
    }

    startTransition(async () => {
      const result = await updateProfileAction({
        username: parsedUsername.data,
        avatarMode: presetChanged && draftPresetId ? "preset" : "keep",
        avatarPresetId: presetChanged ? draftPresetId : null,
      });

      if (result.savedProfile) {
        setSavedProfile(result.savedProfile);
        // Always sync username to what actually saved on the server.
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
        // On partial failure where username saved but avatar failed,
        // keep draftPresetId intact so the user's unsaved selection is preserved.
        return;
      }

      if (result.savedProfile) {
        setDraftPresetId(
          result.savedProfile.avatarType === "preset"
            ? result.savedProfile.avatarPresetId
            : null,
        );
      }
      setSuccessMessage(result.message ?? "Profile updated.");
    });
  }

  function handleConfirmClearAvatar() {
    if (isBusy || savedProfile.avatarType !== "preset") return;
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

      setDraftPresetId(null);
      setSuccessMessage(result.message ?? "Preset avatar removed.");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8" noValidate>
      {/* Live preview header */}
      <div className="border-line/80 flex flex-wrap items-center gap-5 border-b pb-6">
        <UserAvatar
          displayName={previewDisplayName}
          avatarType={previewAvatarType}
          avatarPresetId={previewPresetId}
          size="2xl"
          className="ring-1 ring-black/[0.06]"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <UserAvatar
              displayName={previewDisplayName}
              avatarType={previewAvatarType}
              avatarPresetId={previewPresetId}
              size="sm"
              decorative
            />
            <p className="text-ink truncate text-base font-semibold">
              {previewDisplayName}
            </p>
          </div>
          {email && (
            <p className="text-soft-ink truncate text-xs">{email}</p>
          )}
          <p className="text-soft-ink pt-0.5 text-xs">
            {isDirty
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
          {savedProfile.avatarType === "preset" && avatarMigrationReady ? (
            <ConfirmActionButton
              action={handleConfirmClearAvatar}
              hiddenFields={{}}
              triggerLabel={isClearing ? "Removing…" : "Remove avatar"}
              triggerVariant="outline"
              triggerSize="sm"
              triggerClassName="h-8 rounded-full px-3 text-xs"
              title="Remove your preset avatar?"
              description="Your profile will return to showing your initial until you pick another avatar."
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
          ) : isCustomSaved ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled
              className="h-8 rounded-full px-3 text-xs"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              Remove avatar
            </Button>
          ) : null}
        </div>

        {!avatarMigrationReady && (
          <p
            role="status"
            className="border-line bg-[#f3efe8]/80 text-soft-ink rounded-lg border px-3.5 py-2.5 text-xs leading-5"
          >
            Preset avatars aren’t enabled in the database yet. You can still
            update your username.
          </p>
        )}

        {isCustomSaved && (
          <p
            role="status"
            className="border-line bg-[#f3efe8]/80 text-soft-ink rounded-lg border px-3.5 py-2.5 text-xs leading-5"
          >
            You currently have a custom profile photo. Replacing or removing
            custom photos will be available in a later phase.
          </p>
        )}

        <div
          role="radiogroup"
          aria-labelledby="preset-avatar-label"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          {AVATAR_PRESETS.map((preset) => {
            const isSelected = !isCustomSaved && draftPresetId === preset.id;
            const isDisabled = isBusy || !avatarMigrationReady || isCustomSaved;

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

      {/* Save / Cancel actions */}
      <div className="border-line/80 flex flex-wrap items-center gap-3 border-t pt-5">
        <Button
          type="submit"
          size="lg"
          disabled={isBusy || !isDirty}
          className="bg-ink hover:bg-[#3a3e36] h-10 rounded-full px-5 text-white"
        >
          {isPending && (
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin"
            />
          )}
          {isPending ? "Saving…" : "Save changes"}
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
    </form>
  );
}
