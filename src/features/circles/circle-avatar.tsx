"use client";

import { useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import {
  getCircleAvatarPreset,
  type CircleAvatarPresetId,
} from "@/features/circles/avatar-presets";
import {
  isSafeCircleAvatarUrl,
  type CircleAvatarType,
} from "@/features/circles/avatar-schemas";

export type CircleAvatarSize = "xs" | "sm" | "md" | "lg" | "xl" | "2xl";

export type CircleAvatarProps = {
  name: string;
  avatarType?: CircleAvatarType | string | null;
  avatarPresetId?: string | null;
  /** Pre-signed image URL resolved on the server. Never pass a raw Storage path. */
  customImageUrl?: string | null;
  /** Permits browser blob: URLs strictly for local unsaved previews in CircleAvatarEditor. */
  isLocalPreview?: boolean;
  size?: CircleAvatarSize;
  shape?: "rounded" | "circle";
  tone?: "owned" | "joined" | "neutral";
  /** Accessible description for standalone avatars. Defaults to `${name}'s avatar`. */
  alt?: string;
  /** Hide from assistive tech when rendered directly beside the visible circle name. */
  decorative?: boolean;
  className?: string;
};

const SIZE_CONFIG: Record<
  CircleAvatarSize,
  { className: string; radiusClass: string; px: number; textClass: string }
> = {
  xs: {
    className: "size-6",
    radiusClass: "rounded-[5px]",
    px: 24,
    textClass: "text-[11px]",
  },
  sm: {
    className: "size-7",
    radiusClass: "rounded-[6px]",
    px: 28,
    textClass: "text-xs",
  },
  md: {
    className: "size-9",
    radiusClass: "rounded-[8px]",
    px: 36,
    textClass: "text-sm",
  },
  lg: {
    className: "size-11",
    radiusClass: "rounded-[10px]",
    px: 44,
    textClass: "text-base",
  },
  xl: {
    className: "size-14",
    radiusClass: "rounded-[12px]",
    px: 56,
    textClass: "text-xl",
  },
  "2xl": {
    className: "size-20",
    radiusClass: "rounded-[14px]",
    px: 80,
    textClass: "text-2xl",
  },
};

const TONE_CLASSES: Record<"owned" | "joined" | "neutral", string> = {
  owned: "bg-[#f3e6de] text-[#964e32]",
  joined: "bg-[#e7e8de] text-[#65705a]",
  neutral: "bg-[#ecebe3] text-[#595d53]",
};

function getInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : "C";
}

function CirclePresetArtwork({
  presetId,
  initial,
}: {
  presetId: CircleAvatarPresetId;
  initial: string;
}) {
  switch (presetId) {
    case "compass-cream":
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
            r="20"
            fill="none"
            stroke="#d9cbb9"
            strokeWidth="1.5"
          />
          <polygon points="32,14 37,32 32,29 27,32" fill="#b86646" />
          <polygon
            points="32,50 27,32 32,35 37,32"
            fill="#65705a"
            opacity="0.82"
          />
          <circle cx="32" cy="32" r="2.5" fill="#f4efe6" />
        </svg>
      );

    case "mountain-sage":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#e6eae0" />
          <circle cx="44" cy="19" r="5.5" fill="#d4b07e" opacity="0.85" />
          <path d="M0 49 L21 26 L38 45 L49 33 L64 49 V64 H0 Z" fill="#65705a" />
          <path
            d="M0 54 L26 36 L44 50 L64 42 V64 H0 Z"
            fill="#4f5846"
            opacity="0.52"
          />
        </svg>
      );

    case "coastal-horizon":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#edf0ec" />
          <circle cx="32" cy="28" r="9" fill="#d8a87e" opacity="0.88" />
          <rect x="0" y="34" width="64" height="8" fill="#bccac6" />
          <rect x="0" y="42" width="64" height="10" fill="#89a29f" />
          <rect x="0" y="52" width="64" height="12" fill="#5b7572" />
        </svg>
      );

    case "terracotta-ticket":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#f3e6de" />
          <g transform="rotate(-10 32 32)">
            <rect x="12" y="21" width="40" height="22" rx="3" fill="#b86646" />
            <line
              x1="24"
              y1="23"
              x2="24"
              y2="41"
              stroke="#f3e6de"
              strokeWidth="1.5"
              strokeDasharray="2.5 2.5"
            />
            <rect
              x="29"
              y="28"
              width="16"
              height="2.5"
              rx="1.25"
              fill="#f3e6de"
              opacity="0.85"
            />
            <rect
              x="29"
              y="34"
              width="10"
              height="2"
              rx="1"
              fill="#f3e6de"
              opacity="0.6"
            />
          </g>
        </svg>
      );

    case "sunlit-arch":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#f5ede3" />
          <path d="M16 64 V34 a16 16 0 0 1 32 0 V64 Z" fill="#c98e6e" />
          <path
            d="M22 64 V36 a10 10 0 0 1 20 0 V64 Z"
            fill="#f5ede3"
            opacity="0.88"
          />
          <circle cx="32" cy="36" r="5" fill="#d3a36a" />
        </svg>
      );

    case "linen-atlas":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#ede8df" />
          <polygon points="10,20 26,15 26,49 10,54" fill="#d9d1c2" />
          <polygon points="26,15 39,20 39,54 26,49" fill="#c7bfb0" />
          <polygon points="39,20 54,15 54,49 39,54" fill="#d9d1c2" />
          <path
            d="M17 40 C24 30, 32 38, 46 27"
            fill="none"
            stroke="#964e32"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="3 3"
          />
          <circle cx="46" cy="27" r="3" fill="#65705a" />
        </svg>
      );

    case "film-frame":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#e8e9df" />
          <rect
            x="12"
            y="16"
            width="40"
            height="32"
            rx="3"
            fill="#fffefa"
            stroke="#b9bdb0"
            strokeWidth="1.5"
          />
          <rect
            x="17"
            y="21"
            width="30"
            height="17"
            rx="1.5"
            fill="#65705a"
            opacity="0.88"
          />
          <circle cx="25" cy="27" r="2.8" fill="#f3e6de" />
          <path
            d="M17 38 L29 29 L38 35 L47 28 V38 Z"
            fill="#4f5846"
            opacity="0.65"
          />
          <rect x="17" y="42" width="14" height="2" rx="1" fill="#d6d2c7" />
        </svg>
      );

    case "olive-emblem":
      return (
        <svg
          viewBox="0 0 64 64"
          className="size-full"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="64" height="64" fill="#f4efe6" />
          <rect
            x="8"
            y="8"
            width="48"
            height="48"
            rx="10"
            fill="none"
            stroke="#d4caba"
            strokeWidth="1.5"
          />
          <text
            x="32"
            y="42"
            textAnchor="middle"
            fill="#4f5846"
            fontFamily="var(--font-newsreader), Georgia, serif"
            fontSize="32"
          >
            {initial}
          </text>
        </svg>
      );
  }
}

export function CircleAvatar({
  name,
  avatarType = "none",
  avatarPresetId = null,
  customImageUrl = null,
  isLocalPreview = false,
  size = "md",
  shape = "rounded",
  tone = "neutral",
  alt,
  decorative = false,
  className,
}: CircleAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const config = SIZE_CONFIG[size];
  const initial = getInitial(name);
  const preset =
    avatarType === "preset" ? getCircleAvatarPreset(avatarPresetId) : null;
  const isAllowedUrl =
    (isLocalPreview &&
      typeof customImageUrl === "string" &&
      customImageUrl.startsWith("blob:")) ||
    isSafeCircleAvatarUrl(customImageUrl);
  const safeCustomUrl =
    avatarType === "custom" && isAllowedUrl && failedUrl !== customImageUrl
      ? customImageUrl
      : null;

  const accessibleLabel = alt ?? `${name.trim() || "Circle"}'s avatar`;
  const a11yProps = decorative
    ? { "aria-hidden": true as const }
    : { role: "img" as const, "aria-label": accessibleLabel };

  return (
    <span
      {...a11yProps}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-black/[0.06] align-middle select-none",
        shape === "circle" ? "rounded-full" : config.radiusClass,
        TONE_CLASSES[tone],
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
        <CirclePresetArtwork presetId={preset.id} initial={initial} />
      ) : (
        <span
          aria-hidden="true"
          className={cn("leading-none font-semibold", config.textClass)}
        >
          {initial}
        </span>
      )}
    </span>
  );
}
