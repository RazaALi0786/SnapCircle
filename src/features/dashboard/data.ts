import type { createClient } from "@/lib/supabase/server";

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type DashboardResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type DashboardCircle = {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  created_at: string;
};

export type DashboardMediaCounts = {
  /** Exact completed media counts keyed by circle ID. Omitted/failed circles are absent (never 0). */
  countsByCircle: Record<string, number>;
  /** Circles skipped because they exceeded MAX_PER_CIRCLE_PREVIEW_CIRCLES. */
  omittedCircleIds: string[];
  /** Circles whose count query failed. */
  failedCircleIds: string[];
  partial: boolean;
};

export type DashboardCoverPreviews = {
  /** Signed cover image URLs keyed by circle ID. Circles with no images or failures are absent. */
  previewsByCircle: Record<string, string[]>;
  /** Circles confirmed to have 0 completed images and at least 1 completed video. */
  videoOnlyCircleIds: string[];
  /** Circles skipped because they exceeded MAX_PER_CIRCLE_PREVIEW_CIRCLES. */
  omittedCircleIds: string[];
  /** Circles whose image preview query or video presence query failed. */
  failedCircleIds: string[];
  /** Circles for which at least one requested preview URL failed to sign. */
  signingFailedCircleIds: string[];
  /** Up to MAX_HERO_PLATES distinct signed URLs interleaved across circles for the orbital hero. */
  heroPlateUrls: string[];
  partial: boolean;
  signingError: string | null;
};

export type DashboardActivityType =
  | "media_uploaded"
  | "member_joined"
  | "circle_created";

export type DashboardActivityItem = {
  id: string;
  type: DashboardActivityType;
  actorName: string;
  isSelf: boolean;
  circleId: string;
  circleName: string;
  timestamp: string;
  mediaType?: "image" | "video";
  mediaFilename?: string;
};

export type DashboardActivityFeed = {
  items: DashboardActivityItem[];
  partialFailure: boolean;
  isCompleteHistory: false;
  warnings: string[];
};

const DASHBOARD_SIGNED_URL_TTL_SECONDS = 60 * 60;
const MAX_COVER_IMAGES_PER_CIRCLE = 4;
const MAX_HERO_PLATES = 6;
const MAX_PER_CIRCLE_PREVIEW_CIRCLES = 24;
const PER_CIRCLE_QUERY_CONCURRENCY = 4;
const ACTIVITY_FEED_LIMIT = 12;
const ACTIVITY_QUERY_LIMIT = 12;

function uniqueIds(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

async function runWithConcurrency<TInput, TOutput>(
  items: readonly TInput[],
  concurrency: number,
  worker: (item: TInput) => Promise<TOutput>,
): Promise<TOutput[]> {
  if (items.length === 0) return [];
  const results = new Array<TOutput>(items.length);
  let nextIndex = 0;

  async function consume() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await worker(items[currentIndex]);
    }
  }

  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(Array.from({ length: workerCount }, () => consume()));
  return results;
}

/**
 * Loads all circles accessible to the authenticated user under RLS.
 * Deliberately does not cap circle count so no circles are hidden.
 */
export async function getDashboardCircles(
  supabase: ServerSupabaseClient,
): Promise<DashboardResult<DashboardCircle[]>> {
  const { data, error } = await supabase
    .from("circles")
    .select("id, name, description, owner_id, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Failed to load dashboard circles", {
      code: error.code,
    });
    return {
      ok: false,
      error: "Your circles could not be loaded. Refresh the page to try again.",
    };
  }

  return { ok: true, data: (data ?? []) as DashboardCircle[] };
}

/**
 * Loads member counts for the supplied circles in a single batched RPC.
 */
export async function getDashboardMemberCounts(
  supabase: ServerSupabaseClient,
  circleIds: readonly string[],
): Promise<DashboardResult<Record<string, number>>> {
  const dedupedIds = uniqueIds(circleIds);
  if (dedupedIds.length === 0) {
    return { ok: true, data: {} };
  }

  const { data, error } = await supabase.rpc("get_circle_member_counts", {
    p_circle_ids: dedupedIds,
  });

  if (error) {
    console.error("Failed to load dashboard member counts", {
      circleCount: dedupedIds.length,
      code: error.code,
    });
    return {
      ok: false,
      error: "Member counts are temporarily unavailable.",
    };
  }

  const countRows = (data ?? []) as {
    circle_id: string;
    member_count: number | string;
  }[];
  const countsByCircle: Record<string, number> = {};
  for (const row of countRows) {
    countsByCircle[row.circle_id] = Number(row.member_count);
  }
  return { ok: true, data: countsByCircle };
}

/**
 * Counts completed media items per circle using exact head-only queries so no
 * media rows are transferred. Runs with bounded concurrency and caps fan-out
 * at MAX_PER_CIRCLE_PREVIEW_CIRCLES.
 *
 * Omitted and failed circles are reported explicitly and never stored as 0;
 * legitimate 0 counts are stored in countsByCircle.
 */
export async function getDashboardMediaCounts(
  supabase: ServerSupabaseClient,
  circleIds: readonly string[],
): Promise<DashboardResult<DashboardMediaCounts>> {
  const dedupedIds = uniqueIds(circleIds);
  if (dedupedIds.length === 0) {
    return {
      ok: true,
      data: {
        countsByCircle: {},
        omittedCircleIds: [],
        failedCircleIds: [],
        partial: false,
      },
    };
  }

  const targetIds = dedupedIds.slice(0, MAX_PER_CIRCLE_PREVIEW_CIRCLES);
  const omittedCircleIds = dedupedIds.slice(MAX_PER_CIRCLE_PREVIEW_CIRCLES);

  const outcomes = await runWithConcurrency(
    targetIds,
    PER_CIRCLE_QUERY_CONCURRENCY,
    async (circleId) => {
      const { count, error } = await supabase
        .from("media")
        .select("id", { count: "exact", head: true })
        .eq("circle_id", circleId)
        .eq("upload_status", "completed");

      if (error) {
        console.error("Failed to count completed media for circle", {
          circleId,
          code: error.code,
        });
        return { circleId, ok: false as const, count: null };
      }

      return { circleId, ok: true as const, count: count ?? 0 };
    },
  );

  const countsByCircle: Record<string, number> = {};
  const failedCircleIds: string[] = [];

  for (const outcome of outcomes) {
    if (outcome.ok) {
      countsByCircle[outcome.circleId] = outcome.count;
    } else {
      failedCircleIds.push(outcome.circleId);
    }
  }

  if (failedCircleIds.length === targetIds.length) {
    return {
      ok: false,
      error: "Memory counts are temporarily unavailable.",
    };
  }

  return {
    ok: true,
    data: {
      countsByCircle,
      omittedCircleIds,
      failedCircleIds,
      partial: omittedCircleIds.length > 0 || failedCircleIds.length > 0,
    },
  };
}

/**
 * Fetches up to MAX_COVER_IMAGES_PER_CIRCLE completed image previews per circle
 * (avoiding global limit starvation where one active circle hides older circles'
 * covers), checks for video-only circles when no images exist, and signs all
 * unique selected paths in a single batched Storage call.
 *
 * Omitted, query-failed (image or video check), and signing-failed circles are
 * reported explicitly so the UI never mistakes an incomplete state for empty.
 *
 * Security: never logs storage paths, signed URLs, or tokens.
 */
export async function getDashboardCoverPreviews(
  supabase: ServerSupabaseClient,
  circleIds: readonly string[],
): Promise<DashboardResult<DashboardCoverPreviews>> {
  const dedupedIds = uniqueIds(circleIds);
  if (dedupedIds.length === 0) {
    return {
      ok: true,
      data: {
        previewsByCircle: {},
        videoOnlyCircleIds: [],
        omittedCircleIds: [],
        failedCircleIds: [],
        signingFailedCircleIds: [],
        heroPlateUrls: [],
        partial: false,
        signingError: null,
      },
    };
  }

  const targetIds = dedupedIds.slice(0, MAX_PER_CIRCLE_PREVIEW_CIRCLES);
  const omittedCircleIds = dedupedIds.slice(MAX_PER_CIRCLE_PREVIEW_CIRCLES);

  const outcomes = await runWithConcurrency(
    targetIds,
    PER_CIRCLE_QUERY_CONCURRENCY,
    async (circleId) => {
      const { data: imageRows, error: imageError } = await supabase
        .from("media")
        .select("storage_path")
        .eq("circle_id", circleId)
        .eq("upload_status", "completed")
        .eq("media_type", "image")
        .order("created_at", { ascending: false })
        .limit(MAX_COVER_IMAGES_PER_CIRCLE);

      if (imageError) {
        console.error("Failed to load circle image previews", {
          circleId,
          code: imageError.code,
        });
        return {
          circleId,
          ok: false as const,
          paths: [] as string[],
          hasVideoOnly: false,
        };
      }

      const paths = (imageRows ?? []).map((row) => row.storage_path as string);
      if (paths.length > 0) {
        return {
          circleId,
          ok: true as const,
          paths,
          hasVideoOnly: false,
        };
      }

      const { data: videoRows, error: videoError } = await supabase
        .from("media")
        .select("id")
        .eq("circle_id", circleId)
        .eq("upload_status", "completed")
        .eq("media_type", "video")
        .limit(1);

      if (videoError) {
        console.error("Failed to check circle video presence", {
          circleId,
          code: videoError.code,
        });
        return {
          circleId,
          ok: false as const,
          paths: [] as string[],
          hasVideoOnly: false,
        };
      }

      return {
        circleId,
        ok: true as const,
        paths: [] as string[],
        hasVideoOnly: (videoRows?.length ?? 0) > 0,
      };
    },
  );

  const previewPathsByCircle = new Map<string, string[]>();
  const videoOnlyCircleIds: string[] = [];
  const failedCircleIds: string[] = [];
  const uniquePathsToSign = new Set<string>();

  for (const outcome of outcomes) {
    if (!outcome.ok) {
      failedCircleIds.push(outcome.circleId);
      continue;
    }
    if (outcome.paths.length > 0) {
      previewPathsByCircle.set(outcome.circleId, outcome.paths);
      for (const path of outcome.paths) {
        uniquePathsToSign.add(path);
      }
    } else if (outcome.hasVideoOnly) {
      videoOnlyCircleIds.push(outcome.circleId);
    }
  }

  if (failedCircleIds.length === targetIds.length) {
    return {
      ok: false,
      error: "Circle cover previews could not be loaded right now.",
    };
  }

  const pathsToSign = [...uniquePathsToSign];
  const previewsByCircle: Record<string, string[]> = {};
  const signingFailedCircleIds: string[] = [];
  const heroPlateUrls: string[] = [];
  let signingError: string | null = null;

  if (pathsToSign.length > 0) {
    const { data: signedData, error: signError } = await supabase.storage
      .from("circle-media")
      .createSignedUrls(pathsToSign, DASHBOARD_SIGNED_URL_TTL_SECONDS);

    if (signError) {
      console.error("Failed to sign dashboard preview URLs", {
        circleCount: previewPathsByCircle.size,
        pathCount: pathsToSign.length,
        error: signError.message,
      });
      signingError = "Some cover previews could not be loaded right now.";
      signingFailedCircleIds.push(...previewPathsByCircle.keys());
    } else {
      const signedMap = new Map<string, string>();
      let failedEntryCount = 0;

      for (const entry of signedData ?? []) {
        if (entry.path && entry.signedUrl && !entry.error) {
          signedMap.set(entry.path, entry.signedUrl);
        } else {
          failedEntryCount += 1;
        }
      }

      if (failedEntryCount > 0) {
        console.error("Partial failure signing dashboard preview URLs", {
          circleCount: previewPathsByCircle.size,
          requestedCount: pathsToSign.length,
          signedCount: signedMap.size,
          failedCount: failedEntryCount,
        });
        signingError = "Some cover previews could not be loaded right now.";
      }

      for (const [circleId, paths] of previewPathsByCircle.entries()) {
        const urls: string[] = [];
        let hadCircleSignFailure = false;

        for (const path of paths) {
          const signedUrl = signedMap.get(path);
          if (signedUrl) {
            urls.push(signedUrl);
          } else {
            hadCircleSignFailure = true;
          }
        }

        if (hadCircleSignFailure) {
          signingFailedCircleIds.push(circleId);
        }
        if (urls.length > 0) {
          previewsByCircle[circleId] = urls;
        }
      }

      // If Supabase returned fewer entries than requested or reported errors
      // without matching paths, ensure signingError stays set.
      if (
        signingFailedCircleIds.length > 0 &&
        signingError === null
      ) {
        signingError = "Some cover previews could not be loaded right now.";
      }

      // Interleave first image from each circle before pulling secondary frames
      // so the orbital hero reflects multiple circles when available.
      for (let slot = 0; slot < MAX_COVER_IMAGES_PER_CIRCLE; slot += 1) {
        for (const circleId of targetIds) {
          if (heroPlateUrls.length >= MAX_HERO_PLATES) break;
          const url = previewsByCircle[circleId]?.[slot];
          if (url && !heroPlateUrls.includes(url)) {
            heroPlateUrls.push(url);
          }
        }
        if (heroPlateUrls.length >= MAX_HERO_PLATES) break;
      }
    }
  }

  return {
    ok: true,
    data: {
      previewsByCircle,
      videoOnlyCircleIds,
      omittedCircleIds,
      failedCircleIds,
      signingFailedCircleIds,
      heroPlateUrls,
      partial:
        omittedCircleIds.length > 0 ||
        failedCircleIds.length > 0 ||
        signingFailedCircleIds.length > 0 ||
        signingError !== null,
      signingError,
    },
  };
}

/**
 * Derives a genuine recent-activity feed strictly from existing RLS-protected
 * tables (completed media uploads, member joins, and circle creations).
 *
 * Limitations:
 * - No dedicated activity/audit table exists in the current schema.
 * - Deletions, revocations, reorders, and circle renames are not recorded.
 * - Never exposes user UUIDs or email addresses; uses "You" for self if
 *   profile lookup fails and "Former member" for other unresolved profiles.
 */
export async function getDashboardRecentActivity(
  supabase: ServerSupabaseClient,
  circles: readonly DashboardCircle[],
  currentUserId: string,
): Promise<DashboardResult<DashboardActivityFeed>> {
  if (circles.length === 0) {
    return {
      ok: true,
      data: {
        items: [],
        partialFailure: false,
        isCompleteHistory: false,
        warnings: [],
      },
    };
  }

  const circleById = new Map<string, DashboardCircle>();
  for (const circle of circles) {
    if (!circleById.has(circle.id)) {
      circleById.set(circle.id, circle);
    }
  }
  const uniqueCircles = [...circleById.values()];
  const circleIds = uniqueCircles.map((circle) => circle.id);

  const [mediaResult, membersResult] = await Promise.all([
    supabase
      .from("media")
      .select(
        "id, circle_id, uploader_id, original_filename, media_type, created_at",
      )
      .in("circle_id", circleIds)
      .eq("upload_status", "completed")
      .order("created_at", { ascending: false })
      .limit(ACTIVITY_QUERY_LIMIT),
    supabase
      .from("circle_members")
      .select("id, circle_id, user_id, role, joined_at")
      .in("circle_id", circleIds)
      .eq("role", "member")
      .order("joined_at", { ascending: false })
      .limit(ACTIVITY_QUERY_LIMIT),
  ]);

  const warnings: string[] = [];
  if (mediaResult.error) {
    console.error("Failed to load recent media activity", {
      circleCount: circleIds.length,
      code: mediaResult.error.code,
    });
    warnings.push("Recent uploads could not be loaded.");
  }
  if (membersResult.error) {
    console.error("Failed to load recent member join activity", {
      circleCount: circleIds.length,
      code: membersResult.error.code,
    });
    warnings.push("Recent member joins could not be loaded.");
  }

  if (mediaResult.error && membersResult.error) {
    return {
      ok: false,
      error: "Recent activity could not be loaded right now.",
    };
  }

  const mediaRows = (mediaResult.data ?? []) as {
    id: string;
    circle_id: string;
    uploader_id: string;
    original_filename: string;
    media_type: "image" | "video";
    created_at: string;
  }[];

  const memberRows = (membersResult.data ?? []) as {
    id: string;
    circle_id: string;
    user_id: string;
    role: "owner" | "member";
    joined_at: string;
  }[];

  // Explicitly sort a shallow copy by created_at descending instead of
  // relying on the caller's circle sort order.
  const recentCircleRows = [...uniqueCircles]
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    )
    .slice(0, ACTIVITY_QUERY_LIMIT);

  const actorIds = new Set<string>();
  for (const row of mediaRows) actorIds.add(row.uploader_id);
  for (const row of memberRows) actorIds.add(row.user_id);
  for (const circle of recentCircleRows) actorIds.add(circle.owner_id);

  const usernameById = new Map<string, string>();
  if (actorIds.size > 0) {
    const { data: profileRows, error: profileError } = await supabase
      .from("profiles")
      .select("id, username")
      .in("id", [...actorIds]);

    if (profileError) {
      console.error("Failed to resolve profile names for dashboard activity", {
        actorCount: actorIds.size,
        code: profileError.code,
      });
      warnings.push("Some member names could not be loaded.");
    } else {
      for (const profile of (profileRows ?? []) as {
        id: string;
        username: string;
      }[]) {
        if (profile.username) {
          usernameById.set(profile.id, profile.username);
        }
      }
    }
  }

  function resolveActor(actorId: string) {
    const isSelf = actorId === currentUserId;
    return {
      actorName:
        usernameById.get(actorId) ?? (isSelf ? "You" : "Former member"),
      isSelf,
    };
  }

  const items: DashboardActivityItem[] = [];

  for (const row of mediaRows) {
    const circle = circleById.get(row.circle_id);
    if (!circle) continue;
    const { actorName, isSelf } = resolveActor(row.uploader_id);
    items.push({
      id: `upload:${row.id}`,
      type: "media_uploaded",
      actorName,
      isSelf,
      circleId: row.circle_id,
      circleName: circle.name,
      timestamp: row.created_at,
      mediaType: row.media_type,
      mediaFilename: row.original_filename,
    });
  }

  for (const row of memberRows) {
    const circle = circleById.get(row.circle_id);
    if (!circle) continue;
    const { actorName, isSelf } = resolveActor(row.user_id);
    items.push({
      id: `join:${row.id}`,
      type: "member_joined",
      actorName,
      isSelf,
      circleId: row.circle_id,
      circleName: circle.name,
      timestamp: row.joined_at,
    });
  }

  for (const circle of recentCircleRows) {
    const { actorName, isSelf } = resolveActor(circle.owner_id);
    items.push({
      id: `circle:${circle.id}`,
      type: "circle_created",
      actorName,
      isSelf,
      circleId: circle.id,
      circleName: circle.name,
      timestamp: circle.created_at,
    });
  }

  items.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );

  return {
    ok: true,
    data: {
      items: items.slice(0, ACTIVITY_FEED_LIMIT),
      partialFailure: warnings.length > 0,
      isCompleteHistory: false,
      warnings,
    },
  };
}
