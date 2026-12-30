import Link from "next/link";
import {
  Activity,
  AlertCircle,
  Film,
  FolderPlus,
  Image as ImageIcon,
  UserPlus,
} from "lucide-react";
import type {
  DashboardActivityFeed,
  DashboardActivityItem,
  DashboardResult,
} from "@/features/dashboard/data";

type RecentActivityPanelProps = {
  activityResult: DashboardResult<DashboardActivityFeed> | null;
  hasCircles: boolean;
  hasCirclesError: boolean;
  referenceTimeMs: number;
};

export function getActivityReferenceTimeMs(): number {
  return Date.now();
}

function formatRelativeTime(
  isoValue: string,
  referenceTimeMs: number,
): string | null {
  const timestampMs = new Date(isoValue).getTime();
  if (!Number.isFinite(timestampMs)) return null;

  const diffSeconds = Math.floor((referenceTimeMs - timestampMs) / 1000);
  if (diffSeconds < 60) return "Just now";

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes} min ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} ${diffHours === 1 ? "hr" : "hrs"} ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return `${diffDays} ${diffDays === 1 ? "day" : "days"} ago`;
  }

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(timestampMs));
}

function formatAbsoluteDateTime(isoValue: string): string | undefined {
  const date = new Date(isoValue);
  if (!Number.isFinite(date.getTime())) return undefined;
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getEventVisual(item: DashboardActivityItem) {
  if (item.type === "media_uploaded") {
    return item.mediaType === "video"
      ? {
          icon: Film,
          toneClass:
            "bg-[var(--dashboard-terracotta-soft)] text-[var(--dashboard-terracotta-ink)] border-[var(--dashboard-terracotta-border)]",
        }
      : {
          icon: ImageIcon,
          toneClass:
            "bg-[var(--dashboard-terracotta-soft)] text-[var(--dashboard-terracotta-ink)] border-[var(--dashboard-terracotta-border)]",
        };
  }

  if (item.type === "member_joined") {
    return {
      icon: UserPlus,
      toneClass: "bg-[#eaece3] text-[var(--dashboard-olive)] border-[#d7dacb]",
    };
  }

  return {
    icon: FolderPlus,
    toneClass: "bg-[#efece5] text-ink border-[#dedad0]",
  };
}

function renderEventDescription(item: DashboardActivityItem) {
  const actor = item.isSelf ? "You" : item.actorName;

  if (item.type === "media_uploaded") {
    const noun = item.mediaType === "video" ? "a video" : "a photo";
    return (
      <>
        <span className="text-ink font-medium">{actor}</span> uploaded {noun} to{" "}
        <span className="text-ink font-medium">{item.circleName}</span>
      </>
    );
  }

  if (item.type === "member_joined") {
    return (
      <>
        <span className="text-ink font-medium">{actor}</span> joined{" "}
        <span className="text-ink font-medium">{item.circleName}</span>
      </>
    );
  }

  return (
    <>
      <span className="text-ink font-medium">{actor}</span> created{" "}
      <span className="text-ink font-medium">{item.circleName}</span>
    </>
  );
}

export function RecentActivityPanel({
  activityResult,
  hasCircles,
  hasCirclesError,
  referenceTimeMs,
}: RecentActivityPanelProps) {
  const header = (
    <div className="mb-4 flex items-baseline justify-between gap-2">
      <h2 className="font-display text-ink text-[24px] leading-none">
        Recent activity
      </h2>
      {activityResult?.ok && activityResult.data.items.length > 0 && (
        <span className="text-soft-ink text-[11px] tabular-nums">
          Latest {activityResult.data.items.length}
        </span>
      )}
    </div>
  );

  if (hasCirclesError) {
    return (
      <div>
        {header}
        <div className="border-line/80 rounded-lg border bg-[#fffefa]/70 px-4 py-4">
          <p className="text-soft-ink flex items-start gap-2 text-xs leading-5">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 size-3.5 shrink-0 opacity-75"
            />
            <span>
              Activity can’t be loaded while your circles are unavailable.
            </span>
          </p>
        </div>
      </div>
    );
  }

  if (hasCircles && (!activityResult || !activityResult.ok)) {
    return (
      <div>
        {header}
        <div
          role="status"
          className="border-line/80 rounded-lg border bg-[#fffefa]/70 px-4 py-4"
        >
          <p className="text-soft-ink flex items-start gap-2 text-xs leading-5">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 size-3.5 shrink-0 opacity-75"
            />
            <span>
              {activityResult?.error ??
                "Recent activity is temporarily unavailable."}
            </span>
          </p>
        </div>
      </div>
    );
  }

  const feed = activityResult?.ok ? activityResult.data : null;
  const items = feed?.items ?? [];
  const hasPartialFailure = Boolean(
    feed?.partialFailure && feed.warnings.length > 0,
  );

  if (!hasCircles || items.length === 0) {
    return (
      <div>
        {header}
        {hasPartialFailure && (
          <p
            role="status"
            className="border-line text-soft-ink mb-3 rounded-lg border bg-[#f3efe8]/80 px-3.5 py-2.5 text-xs leading-5"
          >
            {feed!.warnings.join(" ")}
          </p>
        )}
        <div className="border-line/80 rounded-lg border bg-[#fffefa]/60 px-4 py-6 text-center">
          <span
            aria-hidden="true"
            className="mx-auto grid size-9 place-items-center rounded-full bg-[#f3e6de] text-[var(--dashboard-terracotta-ink)]"
          >
            <Activity className="size-4" />
          </span>
          <p className="text-ink mt-3 text-xs font-medium">
            {hasPartialFailure
              ? "No activity loaded right now"
              : "No recent activity yet"}
          </p>
          <p className="text-soft-ink mt-1 text-xs leading-5">
            {hasPartialFailure
              ? "Try refreshing to check for recent updates."
              : "Uploads, new members, and new circles will appear here."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {header}

      {hasPartialFailure && (
        <p
          role="status"
          className="border-line text-soft-ink mb-3.5 rounded-lg border bg-[#f3efe8]/80 px-3 py-2 text-[11px] leading-4.5"
        >
          Some activity sources could not be loaded. Refresh to try again.
        </p>
      )}

      <ol
        aria-label="Recent circle activity"
        className="relative space-y-0.5 lg:grid lg:grid-cols-2 lg:space-y-0 lg:gap-x-6 xl:block xl:space-y-0.5"
      >
        {items.map((item, idx) => {
          const visual = getEventVisual(item);
          const Icon = visual.icon;
          const relativeLabel = formatRelativeTime(
            item.timestamp,
            referenceTimeMs,
          );
          const absoluteLabel = formatAbsoluteDateTime(item.timestamp);
          const isLast = idx === items.length - 1;

          return (
            <li
              key={item.id}
              className="border-line/70 relative lg:border-b xl:border-b-0"
            >
              {!isLast && (
                <span
                  aria-hidden="true"
                  className="bg-line/85 pointer-events-none absolute top-9 bottom-[-4px] left-[13px] w-px lg:hidden xl:block"
                />
              )}
              <Link
                href={`/circles/${item.circleId}`}
                className="group focus-visible:ring-ring/50 relative -mx-2 flex min-h-12 items-start gap-3 rounded-xl px-2 py-2.5 transition-colors outline-none hover:bg-[#fffefa]/90 focus-visible:ring-2 active:bg-[#fffefa]"
              >
                <span
                  aria-hidden="true"
                  className={`relative z-10 mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border shadow-[0_2px_6px_-3px_rgba(37,39,34,0.16)] ${visual.toneClass}`}
                >
                  <Icon className="size-3.5" strokeWidth={1.9} />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-soft-ink text-[13px] leading-5">
                    {renderEventDescription(item)}
                  </p>

                  {item.type === "media_uploaded" && item.mediaFilename && (
                    <p className="text-soft-ink/85 mt-0.5 truncate text-[11px] leading-4">
                      {item.mediaFilename}
                    </p>
                  )}

                  {relativeLabel && (
                    <time
                      dateTime={item.timestamp}
                      title={absoluteLabel}
                      className="text-soft-ink mt-1 block text-[11px] leading-4 tabular-nums"
                    >
                      {relativeLabel}
                    </time>
                  )}
                </div>
              </Link>
            </li>
          );
        })}
      </ol>

      {feed && !feed.isCompleteHistory && (
        <p className="border-line/70 text-soft-ink mt-4 border-t pt-3 text-[11px] leading-4.5">
          Shows recent uploads, member joins, and new circles. Earlier changes
          like deletions or reorders aren’t tracked here.
        </p>
      )}
    </div>
  );
}
