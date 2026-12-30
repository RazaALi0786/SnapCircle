import Link from "next/link";
import { ArrowUpRight, Images, Users } from "lucide-react";
import { CircleAvatar } from "@/features/circles/circle-avatar";
import type {
  DashboardCircle,
  ResolvedCircleAvatar,
} from "@/features/dashboard/data";
import {
  CircleCover,
  type CircleCoverStatus,
} from "@/features/dashboard/circle-cover";

type CircleCardProps = {
  circle: DashboardCircle;
  avatar?: ResolvedCircleAvatar;
  memberCount?: number;
  mediaCount?: number;
  coverStatus: CircleCoverStatus;
  variant: "featured" | "duo" | "grid" | "mobile-grid";
  isOwned: boolean;
  toneIndex: number;
  priority?: boolean;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

export function CircleCard({
  circle,
  avatar,
  memberCount,
  mediaCount,
  coverStatus,
  variant,
  isOwned,
  toneIndex,
  priority = false,
}: CircleCardProps) {
  const isFeatured = variant === "featured";
  const isMobileGrid = variant === "mobile-grid";

  return (
    <Link
      href={`/circles/${circle.id}`}
      className={`group sc-card-depth border-line/90 focus-visible:ring-ring/50 h-full overflow-hidden rounded-xl border bg-[#fffefa] hover:border-[#cfc9bd] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f6f1] focus-visible:outline-none ${
        isFeatured
          ? "grid lg:grid-cols-[minmax(0,1.4fr)_minmax(260px,1fr)]"
          : "flex flex-col"
      }`}
    >
      <CircleCover
        name={circle.name}
        status={coverStatus}
        toneIndex={toneIndex}
        variant={isMobileGrid ? "grid" : variant}
        priority={priority}
      />

      {isMobileGrid ? (
        <div className="flex min-w-0 flex-1 flex-col justify-between p-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CircleAvatar
                name={circle.name}
                avatarType={avatar?.avatarType}
                avatarPresetId={avatar?.avatarPresetId}
                customImageUrl={avatar?.customImageUrl}
                tone={isOwned ? "owned" : "joined"}
                size="xs"
                decorative
              />
              <span className="text-soft-ink truncate text-[10px] font-medium tracking-[0.04em] uppercase">
                {isOwned ? "Owned" : "Joined"}
              </span>
            </div>
            <h3 className="font-display text-ink mt-1.5 line-clamp-2 text-[20px] leading-[1.06] break-words">
              {circle.name}
            </h3>
          </div>

          <div className="text-soft-ink border-line/70 mt-2.5 flex items-center gap-2.5 border-t pt-2 text-[11px] tabular-nums">
            {typeof memberCount === "number" && (
              <span
                className="inline-flex items-center gap-1"
                aria-label={`${memberCount} ${memberCount === 1 ? "member" : "members"}`}
              >
                <Users aria-hidden="true" className="size-3" />
                {memberCount}
              </span>
            )}
            {typeof mediaCount === "number" && (
              <span
                className="inline-flex items-center gap-1"
                aria-label={`${mediaCount} ${mediaCount === 1 ? "memory" : "memories"}`}
              >
                <Images aria-hidden="true" className="size-3" />
                {mediaCount}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`flex min-w-0 flex-1 flex-col ${
            isFeatured
              ? "justify-between p-5 sm:p-7 lg:p-8"
              : variant === "duo"
                ? "p-5"
                : "p-4 sm:p-5"
          }`}
        >
          <div className="min-w-0">
            {isFeatured && (
              <p className="text-[11px] font-semibold tracking-[0.07em] text-[var(--dashboard-terracotta-ink)] uppercase">
                {isOwned ? "Featured collection" : "Shared with you"}
              </p>
            )}

            <div className="mt-1 flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <CircleAvatar
                  name={circle.name}
                  avatarType={avatar?.avatarType}
                  avatarPresetId={avatar?.avatarPresetId}
                  customImageUrl={avatar?.customImageUrl}
                  tone={isOwned ? "owned" : "joined"}
                  size={isFeatured ? "md" : "sm"}
                  decorative
                />
                <h3
                  className={`text-ink min-w-0 break-words ${
                    isFeatured
                      ? "font-display text-[32px] leading-[1.0] sm:text-[42px]"
                      : variant === "duo"
                        ? "font-display text-[28px] leading-[1.06]"
                        : "font-display text-[25px] leading-[1.08]"
                  }`}
                >
                  {circle.name}
                </h3>
              </div>
              {!isFeatured && (
                <ArrowUpRight
                  aria-hidden="true"
                  className="text-soft-ink group-hover:text-ink mt-1.5 size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none"
                />
              )}
            </div>

            {circle.description && (
              <p
                className={`text-soft-ink ${
                  isFeatured
                    ? "mt-3 max-w-md text-sm leading-6"
                    : "mt-1.5 line-clamp-2 text-[13px] leading-5"
                }`}
              >
                {circle.description}
              </p>
            )}
          </div>

          <div
            className={
              isFeatured
                ? "border-line/80 mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4 sm:mt-6"
                : "text-soft-ink border-line/80 mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-[11px]"
            }
          >
            <div
              className={`text-soft-ink flex flex-wrap items-center gap-x-3.5 gap-y-1 ${
                isFeatured ? "text-xs" : "text-[11px]"
              }`}
            >
              {typeof memberCount === "number" && (
                <span className="inline-flex items-center gap-1.5">
                  <Users aria-hidden="true" className="size-3.5" />
                  {memberCount} {memberCount === 1 ? "member" : "members"}
                </span>
              )}
              {typeof mediaCount === "number" && (
                <span className="inline-flex items-center gap-1.5">
                  <Images aria-hidden="true" className="size-3.5" />
                  {mediaCount} {mediaCount === 1 ? "memory" : "memories"}
                </span>
              )}
              <span>{formatDate(circle.created_at)}</span>
            </div>

            {isFeatured && (
              <span className="bg-ink inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-medium text-white transition group-hover:bg-[#3a3e36] sm:h-9">
                Open journal
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none"
                />
              </span>
            )}
          </div>
        </div>
      )}
    </Link>
  );
}
