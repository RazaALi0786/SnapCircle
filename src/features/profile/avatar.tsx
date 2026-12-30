"use client";

import { useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import {
  getAvatarPreset,
  type AvatarPresetId,
} from "@/features/profile/presets";
import {
  isSafeCustomAvatarUrl,
  type AvatarType,
} from "@/features/profile/schemas";

export type UserAvatarSize = "xs" | "sm" | "md" | "lg" | "xl" | "2xl";

export type UserAvatarProps = {
  displayName: string;
  avatarType?: AvatarType | string | null;
  avatarPresetId?: string | null;
  /** Pre-signed image URL resolved on the server. Never pass a raw Storage path. */
  customImageUrl?: string | null;
  /** Permits browser blob: URLs strictly for local unsaved previews in ProfileEditor. */
  isLocalPreview?: boolean;
  size?: UserAvatarSize;
  /** Accessible description for standalone avatars. Defaults to `${displayName}'s avatar`. */
  alt?: string;
  /** Hide from assistive tech when rendered directly beside the visible user name. */
  decorative?: boolean;
  className?: string;
};

const SIZE_CONFIG: Record<
  UserAvatarSize,
  { className: string; px: number; textClass: string }
> = {
  xs: { className: "size-6", px: 24, textClass: "text-[10px]" },
  sm: { className: "size-7", px: 28, textClass: "text-[11px]" },
  md: { className: "size-8", px: 32, textClass: "text-xs" },
  lg: { className: "size-9", px: 36, textClass: "text-xs" },
  xl: { className: "size-12", px: 48, textClass: "text-sm" },
  "2xl": { className: "size-22", px: 88, textClass: "text-2xl" },
};

function getInitial(displayName: string): string {
  const trimmed = displayName.trim();
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : "?";
}

function PresetArtwork({
  presetId,
  initial,
}: {
  presetId: AvatarPresetId;
  initial: string;
}) {
  switch (presetId) {
    case "terracotta-arch":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#f3e6de" />
          <path d="M17 64V35a15 15 0 0 1 30 0v29H17Z" fill="#b86646" />
          <circle cx="32" cy="22" r="4" fill="#f7f6f1" opacity="0.85" />
          <rect
            x="25"
            y="42"
            width="14"
            height="22"
            rx="7"
            fill="#f3e6de"
            opacity="0.45"
          />
        </svg>
      );

    case "olive-sun":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#eaece3" />
          <circle cx="39" cy="21" r="8" fill="#c79e69" opacity="0.9" />
          <path d="M0 44c12-10 24-10 38 0s20 8 26 2v18H0V44Z" fill="#65705a" />
          <path
            d="M0 50c14-8 26-4 40 2s18 2 24-2v14H0V50Z"
            fill="#4f5846"
            opacity="0.5"
          />
        </svg>
      );

    case "stone-rings":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#ece8df" />
          <circle
            cx="32"
            cy="32"
            r="22"
            fill="none"
            stroke="#9e998d"
            strokeWidth="1.5"
          />
          <circle
            cx="35"
            cy="29"
            r="14"
            fill="none"
            stroke="#65705a"
            strokeWidth="1.5"
          />
          <circle cx="28" cy="36" r="7" fill="#b86646" opacity="0.82" />
        </svg>
      );

    case "clay-horizon":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#f6efe8" />
          <circle cx="24" cy="23" r="6" fill="#d3b289" />
          <rect x="0" y="34" width="64" height="10" fill="#e1c3b2" />
          <rect x="0" y="44" width="64" height="10" fill="#c88a6e" />
          <rect x="0" y="54" width="64" height="10" fill="#a86246" />
        </svg>
      );

    case "sage-frame":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#e3e7dc" />
          <rect
            x="17"
            y="14"
            width="30"
            height="36"
            rx="3"
            transform="rotate(-5 32 32)"
            fill="#fffefa"
            stroke="#c9cec0"
            strokeWidth="1.5"
          />
          <rect
            x="21"
            y="18"
            width="22"
            height="22"
            rx="1.5"
            transform="rotate(-5 32 32)"
            fill="#7a856f"
          />
          <circle cx="28" cy="25" r="3" fill="#f3e6de" />
        </svg>
      );

    case "warm-monogram":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#f4efe6" />
          <circle
            cx="32"
            cy="32"
            r="24"
            fill="none"
            stroke="#e0d6c6"
            strokeWidth="1.5"
          />
          <text
            x="32"
            y="41"
            textAnchor="middle"
            fill="#252722"
            fontFamily="var(--font-newsreader), Georgia, serif"
            fontSize="31"
          >
            {initial}
          </text>
        </svg>
      );

    case "linen-crescent":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#f0eae0" />
          <path
            d="M37 14a18 18 0 1 0 11 32 14.5 14.5 0 1 1-11-32Z"
            fill="#964e32"
            opacity="0.88"
          />
          <circle cx="43" cy="22" r="3" fill="#65705a" opacity="0.75" />
        </svg>
      );

    case "amber-pebble":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#f5f0e6" />
          <ellipse
            cx="32"
            cy="43"
            rx="18"
            ry="11"
            fill="#8f8b7f"
            opacity="0.55"
          />
          <ellipse
            cx="30"
            cy="30"
            rx="13"
            ry="9"
            fill="#c99f62"
            opacity="0.9"
          />
          <ellipse
            cx="34"
            cy="19"
            rx="7"
            ry="5"
            fill="#b86646"
            opacity="0.85"
          />
        </svg>
      );
  }
}

export function UserAvatar({
  displayName,
  avatarType = "none",
  avatarPresetId = null,
  customImageUrl = null,
  isLocalPreview = false,
  size = "md",
  alt,
  decorative = false,
  className,
}: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const config = SIZE_CONFIG[size];
  const initial = getInitial(displayName);
  const preset =
    avatarType === "preset" ? getAvatarPreset(avatarPresetId) : null;
  const isAllowedUrl =
    (isLocalPreview &&
      typeof customImageUrl === "string" &&
      customImageUrl.startsWith("blob:")) ||
    isSafeCustomAvatarUrl(customImageUrl);
  const safeCustomUrl =
    avatarType === "custom" && isAllowedUrl && failedUrl !== customImageUrl
      ? customImageUrl
      : null;

  const accessibleLabel = alt ?? `${displayName.trim() || "User"}'s avatar`;
  const a11yProps = decorative
    ? { "aria-hidden": true as const }
    : { role: "img" as const, "aria-label": accessibleLabel };

  return (
    <span
      {...a11yProps}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-black/[0.06] bg-[#e8e9df] align-middle select-none",
        config.className,
        className,
      )}
    >
      {safeCustomUrl ? (
        <Image
          src={safeCustomUrl}
          alt=""
          fill
          unoptimized
          sizes={`${config.px}px`}
          onError={() => setFailedUrl(safeCustomUrl)}
          className="object-cover"
        />
      ) : preset ? (
        <PresetArtwork presetId={preset.id} initial={initial} />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "text-olive leading-none font-semibold",
            config.textClass,
          )}
        >
          {initial}
        </span>
      )}
    </span>
  );
}
