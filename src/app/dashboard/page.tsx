import { redirect } from "next/navigation";
import { connection } from "next/server";
import { signOutAction } from "@/features/auth/actions";
import { CirclesSection } from "@/features/dashboard/circles-section";
import { DashboardShell } from "@/features/dashboard/dashboard-shell";
import {
  getDashboardCircleAvatars,
  getDashboardCircles,
  getDashboardCircleSummaries,
  getDashboardRecentActivity,
  type DashboardActivityFeed,
  type DashboardCoverPreviews,
  type DashboardMediaCounts,
  type DashboardResult,
  type ResolvedCircleAvatar,
} from "@/features/dashboard/data";
import { OrbitalHero } from "@/features/dashboard/orbital-hero";
import {
  getActivityReferenceTimeMs,
  RecentActivityPanel,
} from "@/features/dashboard/recent-activity-panel";
import { getCurrentUserProfileSummary } from "@/features/profile/display-name";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  await connection();
  if (!isSupabaseConfigured()) redirect("/login");

  const query = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ displayName, avatar }, circlesResult] = await Promise.all([
    getCurrentUserProfileSummary(supabase, user.id, user.email),
    getDashboardCircles(supabase),
  ]);
  const circles = circlesResult.ok ? circlesResult.data : [];
  const circlesError = circlesResult.ok ? null : circlesResult.error;

  let memberCountsResult: DashboardResult<Record<string, number>> | null = null;
  let mediaCountsResult: DashboardResult<DashboardMediaCounts> | null = null;
  let coverPreviewsResult: DashboardResult<DashboardCoverPreviews> | null =
    null;
  let activityResult: DashboardResult<DashboardActivityFeed> | null = null;
  let circleAvatarsById: Record<string, ResolvedCircleAvatar> = {};

  if (circlesResult.ok && circles.length > 0) {
    const circleIds = circles.map((circle) => circle.id);
    const [summariesBundle, nextActivityResult, nextCircleAvatarsById] =
      await Promise.all([
        getDashboardCircleSummaries(supabase, circleIds),
        getDashboardRecentActivity(supabase, circles, user.id),
        getDashboardCircleAvatars(supabase, circles),
      ]);
    memberCountsResult = summariesBundle.memberCountsResult;
    mediaCountsResult = summariesBundle.mediaCountsResult;
    coverPreviewsResult = summariesBundle.coverPreviewsResult;
    activityResult = nextActivityResult;
    circleAvatarsById = nextCircleAvatarsById;
  }

  const referenceTimeMs = getActivityReferenceTimeMs();

  const sidebarCircles = circles.map((circle) => {
    const avatar = circleAvatarsById[circle.id];
    return {
      id: circle.id,
      name: circle.name,
      isOwned: circle.owner_id === user.id,
      avatarType: avatar?.avatarType,
      avatarPresetId: avatar?.avatarPresetId,
      customImageUrl: avatar?.customImageUrl,
    };
  });

  const knownMemoryCount =
    mediaCountsResult && mediaCountsResult.ok
      ? Object.values(mediaCountsResult.data.countsByCircle).reduce(
          (total, count) => total + count,
          0,
        )
      : circlesResult.ok && circles.length === 0
        ? 0
        : null;

  const memoryCountIsPartial = Boolean(
    mediaCountsResult?.ok && mediaCountsResult.data.partial,
  );

  const heroPlateUrls =
    coverPreviewsResult && coverPreviewsResult.ok
      ? coverPreviewsResult.data.heroPlateUrls
      : [];

  const hasUnavailablePreviews = Boolean(
    (coverPreviewsResult && !coverPreviewsResult.ok) ||
      (coverPreviewsResult?.ok &&
        (coverPreviewsResult.data.signingError !== null ||
          coverPreviewsResult.data.failedCircleIds.length > 0 ||
          coverPreviewsResult.data.signingFailedCircleIds.length > 0)),
  );

  return (
    <DashboardShell
      displayName={displayName}
      email={user.email}
      avatar={avatar}
      circles={sidebarCircles}
      signOutAction={signOutAction}
      activityRail={
        <RecentActivityPanel
          activityResult={activityResult}
          hasCircles={circles.length > 0}
          hasCirclesError={Boolean(circlesError)}
          referenceTimeMs={referenceTimeMs}
        />
      }
    >
      <div className="space-y-8 pb-8">
        {query.notice === "circle-deleted-cleanup-warning" && (
          <p
            role="status"
            className="border-line bg-[#f3efe8]/85 text-soft-ink rounded-lg border px-4 py-2.5 text-xs leading-5"
          >
            Circle deleted. Its previous picture file could not be cleaned up
            automatically.
          </p>
        )}

        <OrbitalHero
          displayName={displayName}
          circleCount={circles.length}
          knownMemoryCount={knownMemoryCount}
          memoryCountIsPartial={memoryCountIsPartial}
          heroPlateUrls={heroPlateUrls}
          hasUnavailablePreviews={hasUnavailablePreviews}
          hasCirclesError={Boolean(circlesError)}
        />

        <CirclesSection
          circles={circles}
          currentUserId={user.id}
          circlesError={circlesError}
          circleAvatarsById={circleAvatarsById}
          memberCountsResult={memberCountsResult}
          mediaCountsResult={mediaCountsResult}
          coverPreviewsResult={coverPreviewsResult}
        />
      </div>
    </DashboardShell>
  );
}
