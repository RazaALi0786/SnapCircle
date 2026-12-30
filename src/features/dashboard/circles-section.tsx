import Link from "next/link";
import { ArrowUpRight, Images, LockKeyhole } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type {
  DashboardCircle,
  DashboardCoverPreviews,
  DashboardMediaCounts,
  DashboardResult,
  ResolvedCircleAvatar,
} from "@/features/dashboard/data";
import { CircleCard } from "@/features/dashboard/circle-card";
import type { CircleCoverStatus } from "@/features/dashboard/circle-cover";

type CirclesSectionProps = {
  circles: DashboardCircle[];
  currentUserId: string;
  circlesError: string | null;
  circleAvatarsById: Record<string, ResolvedCircleAvatar>;
  memberCountsResult: DashboardResult<Record<string, number>> | null;
  mediaCountsResult: DashboardResult<DashboardMediaCounts> | null;
  coverPreviewsResult: DashboardResult<DashboardCoverPreviews> | null;
};

function getGridClasses(count: number) {
  if (count === 1) return "w-full";
  if (count === 2) return "grid gap-5 md:grid-cols-2";
  return "grid gap-5 md:grid-cols-2 2xl:grid-cols-3";
}

function resolveCoverStatus(
  circleId: string,
  coverPreviewsResult: DashboardResult<DashboardCoverPreviews> | null,
  sets: {
    videoOnly: Set<string>;
    omitted: Set<string>;
    failed: Set<string>;
    signingFailed: Set<string>;
  },
): CircleCoverStatus {
  if (!coverPreviewsResult || !coverPreviewsResult.ok) {
    return { kind: "preview_unavailable" };
  }

  const urls = coverPreviewsResult.data.previewsByCircle[circleId];
  if (urls && urls.length > 0) {
    return {
      kind: "images",
      urls,
      partial: sets.signingFailed.has(circleId),
    };
  }

  if (sets.signingFailed.has(circleId) || sets.failed.has(circleId)) {
    return { kind: "preview_unavailable" };
  }

  if (sets.omitted.has(circleId)) {
    return { kind: "omitted" };
  }

  if (sets.videoOnly.has(circleId)) {
    return { kind: "video_only" };
  }

  return { kind: "empty" };
}

export function CirclesSection({
  circles,
  currentUserId,
  circlesError,
  circleAvatarsById,
  memberCountsResult,
  mediaCountsResult,
  coverPreviewsResult,
}: CirclesSectionProps) {
  if (circlesError) {
    return (
      <section
        id="dashboard-circles"
        aria-label="Your circles"
        className="scroll-mt-20"
      >
        <p
          role="alert"
          className="border-destructive/20 bg-destructive/5 text-destructive rounded-xl border px-4 py-3 text-sm"
        >
          {circlesError}
        </p>
      </section>
    );
  }

  if (circles.length === 0) {
    return (
      <section
        id="dashboard-circles"
        aria-labelledby="empty-circles-heading"
        className="sc-fade-up border-line scroll-mt-20 rounded-xl border bg-[#fffefa]/90 px-6 py-14 text-center sm:py-16"
      >
        <div className="relative mx-auto mb-7 h-32 w-56" aria-hidden="true">
          <span className="border-line absolute top-4 left-2 h-24 w-28 -rotate-7 rounded-[4px] border bg-[#f3e6de] shadow-[0_8px_20px_-12px_rgba(37,39,34,0.18)]" />
          <span className="border-line absolute top-3 right-2 h-24 w-28 rotate-6 rounded-[4px] border bg-[#eaece3] shadow-[0_8px_20px_-12px_rgba(37,39,34,0.18)]" />
          <span className="border-line absolute top-1 left-1/2 flex h-28 w-36 -translate-x-1/2 flex-col items-center justify-center rounded-[4px] border bg-[#fffefa] shadow-[0_12px_28px_-14px_rgba(37,39,34,0.22)]">
            <span className="grid size-10 place-items-center rounded-full bg-[var(--dashboard-terracotta-soft)] text-[var(--dashboard-terracotta-ink)]">
              <Images className="size-4.5" />
            </span>
            <span className="mt-2.5 h-1.5 w-14 rounded-full bg-[#e6e3db]" />
            <span className="mt-1.5 h-1.5 w-9 rounded-full bg-[#efeee8]" />
          </span>
        </div>

        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.07em] text-[var(--dashboard-terracotta-ink)] uppercase">
          <LockKeyhole aria-hidden="true" className="size-3" /> Private by
          default
        </p>
        <h2
          id="empty-circles-heading"
          className="font-display text-ink mx-auto mt-2 max-w-lg text-[32px] leading-[1.04] sm:text-[40px]"
        >
          The best memories are better shared.
        </h2>
        <p className="text-soft-ink mx-auto mt-2.5 max-w-md text-sm leading-6">
          Create a private circle for a trip, gathering, or close group—only
          people with your invite link can see what&apos;s inside.
        </p>
        <Link
          href="/circles/new"
          className={buttonVariants({
            size: "lg",
            className:
              "bg-ink mt-6 h-10 rounded-full px-5 text-white hover:bg-[#3a3e36]",
          })}
        >
          Create your first circle <ArrowUpRight aria-hidden="true" />
        </Link>
      </section>
    );
  }

  const owned = circles.filter((circle) => circle.owner_id === currentUserId);
  const joined = circles.filter((circle) => circle.owner_id !== currentUserId);

  const memberCounts =
    memberCountsResult && memberCountsResult.ok
      ? memberCountsResult.data
      : null;
  const mediaCounts =
    mediaCountsResult && mediaCountsResult.ok
      ? mediaCountsResult.data.countsByCircle
      : null;

  const previewSets =
    coverPreviewsResult && coverPreviewsResult.ok
      ? {
          videoOnly: new Set(coverPreviewsResult.data.videoOnlyCircleIds),
          omitted: new Set(coverPreviewsResult.data.omittedCircleIds),
          failed: new Set(coverPreviewsResult.data.failedCircleIds),
          signingFailed: new Set(
            coverPreviewsResult.data.signingFailedCircleIds,
          ),
        }
      : {
          videoOnly: new Set<string>(),
          omitted: new Set<string>(),
          failed: new Set<string>(),
          signingFailed: new Set<string>(),
        };

  const notices: string[] = [];
  if (memberCountsResult && !memberCountsResult.ok) {
    notices.push(memberCountsResult.error);
  }
  if (mediaCountsResult && !mediaCountsResult.ok) {
    notices.push(mediaCountsResult.error);
  } else if (
    mediaCountsResult?.ok &&
    mediaCountsResult.data.omittedCircleIds.length > 0
  ) {
    notices.push(
      "Showing cover previews and memory counts for your 24 most recent circles.",
    );
  } else if (
    coverPreviewsResult?.ok &&
    coverPreviewsResult.data.omittedCircleIds.length > 0
  ) {
    notices.push(
      "Showing cover previews for your 24 most recent circles with photos. Memory counts reflect all circles.",
    );
  }
  if (coverPreviewsResult && !coverPreviewsResult.ok) {
    notices.push(coverPreviewsResult.error);
  } else if (coverPreviewsResult?.ok && coverPreviewsResult.data.signingError) {
    notices.push(coverPreviewsResult.data.signingError);
  }

  const renderGroup = (
    headingId: string,
    title: string,
    groupCircles: DashboardCircle[],
    isOwnedGroup: boolean,
    prioritizeFirst: boolean,
  ) => {
    const variant =
      groupCircles.length === 1
        ? "featured"
        : groupCircles.length === 2
          ? "duo"
          : "grid";

    return (
      <section aria-labelledby={headingId}>
        <div className="mb-4 flex items-center gap-3">
          <h2
            id={headingId}
            className="text-soft-ink shrink-0 text-[11px] font-semibold tracking-[0.06em] uppercase"
          >
            {title}
          </h2>
          <span aria-hidden="true" className="bg-line/90 h-px flex-1" />
          <span className="text-soft-ink shrink-0 text-xs font-medium tabular-nums">
            {groupCircles.length}
          </span>
        </div>

        <ul className={getGridClasses(groupCircles.length)}>
          {groupCircles.map((circle, index) => {
            const memberCount =
              memberCounts &&
              Object.prototype.hasOwnProperty.call(memberCounts, circle.id)
                ? memberCounts[circle.id]
                : undefined;
            const mediaCount =
              mediaCounts &&
              Object.prototype.hasOwnProperty.call(mediaCounts, circle.id)
                ? mediaCounts[circle.id]
                : undefined;
            const coverStatus = resolveCoverStatus(
              circle.id,
              coverPreviewsResult,
              previewSets,
            );

            return (
              <li
                key={circle.id}
                className="sc-fade-up min-w-0"
                style={{ animationDelay: `${Math.min(index * 40, 200)}ms` }}
              >
                <CircleCard
                  circle={circle}
                  avatar={circleAvatarsById[circle.id]}
                  memberCount={memberCount}
                  mediaCount={mediaCount}
                  coverStatus={coverStatus}
                  variant={variant}
                  isOwned={isOwnedGroup}
                  toneIndex={index}
                  priority={prioritizeFirst && index === 0}
                />
              </li>
            );
          })}
        </ul>
      </section>
    );
  };

  const [featuredCircle, ...remainingCircles] = circles;

  const getCircleStats = (circleId: string) => ({
    memberCount:
      memberCounts &&
      Object.prototype.hasOwnProperty.call(memberCounts, circleId)
        ? memberCounts[circleId]
        : undefined,
    mediaCount:
      mediaCounts && Object.prototype.hasOwnProperty.call(mediaCounts, circleId)
        ? mediaCounts[circleId]
        : undefined,
    coverStatus: resolveCoverStatus(circleId, coverPreviewsResult, previewSets),
  });

  return (
    <div id="dashboard-circles" className="scroll-mt-20 space-y-6 md:space-y-8">
      {notices.length > 0 && (
        <div
          role="status"
          className="border-line text-soft-ink rounded-lg border bg-[#f3efe8]/70 px-4 py-2.5 text-xs leading-5"
        >
          {notices.join(" ")}
        </div>
      )}

      {/* Mobile native-app collection layout: featured circle + 2-column grid */}
      <div className="space-y-5 md:hidden">
        <div className="flex items-center gap-3">
          <h2 className="text-soft-ink shrink-0 text-[11px] font-semibold tracking-[0.06em] uppercase">
            Your circles
          </h2>
          <span aria-hidden="true" className="bg-line/90 h-px flex-1" />
          <span className="text-soft-ink shrink-0 text-xs font-medium tabular-nums">
            {circles.length}
          </span>
        </div>

        {featuredCircle &&
          (() => {
            const stats = getCircleStats(featuredCircle.id);
            return (
              <div className="sc-fade-up">
                <CircleCard
                  circle={featuredCircle}
                  avatar={circleAvatarsById[featuredCircle.id]}
                  memberCount={stats.memberCount}
                  mediaCount={stats.mediaCount}
                  coverStatus={stats.coverStatus}
                  variant="featured"
                  isOwned={featuredCircle.owner_id === currentUserId}
                  toneIndex={0}
                  priority
                />
              </div>
            );
          })()}

        {remainingCircles.length === 1 &&
          (() => {
            const circle = remainingCircles[0];
            const stats = getCircleStats(circle.id);
            return (
              <div className="sc-fade-up">
                <CircleCard
                  circle={circle}
                  avatar={circleAvatarsById[circle.id]}
                  memberCount={stats.memberCount}
                  mediaCount={stats.mediaCount}
                  coverStatus={stats.coverStatus}
                  variant="duo"
                  isOwned={circle.owner_id === currentUserId}
                  toneIndex={1}
                />
              </div>
            );
          })()}

        {remainingCircles.length >= 2 && (
          <section aria-label="More circles">
            <div className="mb-3.5 flex items-center gap-3">
              <h3 className="text-soft-ink shrink-0 text-[11px] font-semibold tracking-[0.06em] uppercase">
                More circles
              </h3>
              <span aria-hidden="true" className="bg-line/90 h-px flex-1" />
              <span className="text-soft-ink shrink-0 text-xs font-medium tabular-nums">
                {remainingCircles.length}
              </span>
            </div>
            <ul className="grid grid-cols-2 gap-3">
              {remainingCircles.map((circle, index) => {
                const stats = getCircleStats(circle.id);
                return (
                  <li
                    key={circle.id}
                    className="sc-fade-up min-w-0"
                    style={{
                      animationDelay: `${Math.min((index + 1) * 35, 175)}ms`,
                    }}
                  >
                    <CircleCard
                      circle={circle}
                      avatar={circleAvatarsById[circle.id]}
                      memberCount={stats.memberCount}
                      mediaCount={stats.mediaCount}
                      coverStatus={stats.coverStatus}
                      variant="mobile-grid"
                      isOwned={circle.owner_id === currentUserId}
                      toneIndex={index + 1}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      {/* Tablet & Desktop editorial layout (preserved) */}
      <div className="hidden space-y-8 md:block">
        {owned.length > 0 &&
          renderGroup(
            "owned-circles-heading",
            "Circles you own",
            owned,
            true,
            true,
          )}

        {joined.length > 0 &&
          renderGroup(
            "joined-circles-heading",
            "Circles you joined",
            joined,
            false,
            owned.length === 0,
          )}
      </div>
    </div>
  );
}
