import { readyDerivative, type DerivativeStatus } from "./delivery";
import { z } from "zod";
import { getFallbackDisplayName } from "@/features/profile/display-name";
import type { createClient } from "@/lib/supabase/server";

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export const GALLERY_PAGE_SIZE = 24;
export const GALLERY_SIGNED_URL_TTL_SECONDS = 60 * 60;

export type GallerySortMode = "recent" | "custom";

export type GalleryCursor = {
  id: string;
  createdAt: string;
  displayOrder: number | null;
};

export type CircleMediaRow = {
  id: string;
  uploader_id: string;
  storage_path: string;
  thumb_path: string | null;
  preview_path: string | null;
  derivative_status: DerivativeStatus;
  original_filename: string;
  media_type: "image" | "video";
  width: number | null;
  height: number | null;
  display_order: number | null;
  created_at: string;
};

export type GalleryPageItem = {
  id: string;
  original_filename: string;
  media_type: "image" | "video";
  width: number | null;
  height: number | null;
  display_order: number | null;
  created_at: string;
  uploaderName: string;
  derivativeStatus: DerivativeStatus;
  thumbnailUrl: string | null;
  previewUrl: string | null;
  videoUrl: string | null;
};

export function galleryPaths(
  circleId: string,
  row: Pick<
    CircleMediaRow,
    | "id"
    | "media_type"
    | "storage_path"
    | "derivative_status"
    | "thumb_path"
    | "preview_path"
  >,
) {
  const { id, derivative_status: status } = row;
  if (row.media_type === "video") {
    return { thumbnail: null, preview: null, video: row.storage_path };
  }

  return {
    thumbnail: readyDerivative(circleId, id, status, "thumb", row.thumb_path),
    preview: readyDerivative(circleId, id, status, "preview", row.preview_path),
    video: null,
  };
}

export const galleryCursorSchema = z.object({
  id: z.string().uuid(),
  createdAt: z
    .string()
    .regex(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/,
      "Invalid cursor timestamp.",
    ),
  displayOrder: z.number().int().min(0).nullable(),
});

export const galleryPageRequestSchema = z.object({
  circleId: z.string().uuid("Invalid circle."),
  sortMode: z.enum(["recent", "custom"]),
  cursor: galleryCursorSchema.nullable(),
  knownUploaderIds: z.array(z.string().uuid()).max(200).optional(),
});

export type LoadGalleryPageResult =
  | {
      ok: true;
      items: GalleryPageItem[];
      hasMore: boolean;
      nextCursor: GalleryCursor | null;
      hasCustomOrder: boolean;
      orderingAvailable: boolean;
      signedUrlsError: string | null;
    }
  | {
      ok: false;
      error: string;
    };

function buildKeysetFilter(sortMode: GallerySortMode, cursor: GalleryCursor) {
  const safeTime = `"${cursor.createdAt}"`;
  const safeId = cursor.id;

  if (sortMode === "recent" || cursor.displayOrder === null) {
    const recentClause = `created_at.lt.${safeTime},and(created_at.eq.${safeTime},id.lt.${safeId})`;
    if (sortMode === "custom") {
      return `and(display_order.is.null,or(${recentClause}))`;
    }
    return recentClause;
  }

  const orderVal = cursor.displayOrder;
  return [
    `display_order.gt.${orderVal}`,
    `and(display_order.eq.${orderVal},created_at.lt.${safeTime})`,
    `and(display_order.eq.${orderVal},created_at.eq.${safeTime},id.lt.${safeId})`,
    `display_order.is.null`,
  ].join(",");
}

/**
 * Fetches one deterministic keyset-paginated slice of completed media for a
 * circle, signs only the paths in this slice in one batched Storage call, and
 * resolves uploader names for any unknown uploaders.
 *
 * Callers MUST verify authentication and circle access first (and RLS enforces
 * membership on both `public.media` and `storage.objects`).
 */
export async function loadCircleGalleryPage(
  supabase: ServerSupabaseClient,
  options: {
    circleId: string;
    sortMode: GallerySortMode;
    cursor: GalleryCursor | null;
    knownUploaderNames?: ReadonlyMap<string, string>;
    currentUser?: { id: string; email?: string | null };
    pageSize?: number;
  },
): Promise<LoadGalleryPageResult> {
  const pageSize = Math.min(
    Math.max(1, options.pageSize ?? GALLERY_PAGE_SIZE),
    50,
  );
  const fetchLimit = pageSize + 1;

  let orderingAvailable = true;
  let query = supabase
    .from("media")
    .select(
      "id, uploader_id, storage_path, derivative_status, thumb_path, preview_path, original_filename, media_type, width, height, display_order, created_at",
    )
    .eq("circle_id", options.circleId)
    .eq("upload_status", "completed");

  if (options.sortMode === "custom") {
    query = query
      .order("display_order", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
  } else {
    query = query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
  }

  if (options.cursor) {
    query = query.or(buildKeysetFilter(options.sortMode, options.cursor));
  }

  let { data: mediaRows, error: mediaError } = await query.limit(fetchLimit);

  // Graceful fallback if display_order column is unavailable.
  if (mediaError?.code === "42703") {
    orderingAvailable = false;
    let fallbackQuery = supabase
      .from("media")
      .select(
        "id, uploader_id, storage_path, derivative_status, thumb_path, preview_path, original_filename, media_type, width, height, created_at",
      )
      .eq("circle_id", options.circleId)
      .eq("upload_status", "completed")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });

    if (options.cursor) {
      fallbackQuery = fallbackQuery.or(
        buildKeysetFilter("recent", options.cursor),
      );
    }

    const fallbackResult = await fallbackQuery.limit(fetchLimit);
    mediaRows = (fallbackResult.data ?? []).map((row) => ({
      ...row,
      display_order: null,
    }));
    mediaError = fallbackResult.error;
  }

  if (mediaError) {
    console.error("Failed to load circle gallery page", {
      circleId: options.circleId,
      sortMode: options.sortMode,
      code: mediaError.code,
    });
    return {
      ok: false,
      error: "Shared media could not be loaded right now.",
    };
  }

  const allRows = (mediaRows ?? []) as CircleMediaRow[];
  const hasMore = allRows.length > pageSize;
  const pageRows = hasMore ? allRows.slice(0, pageSize) : allRows;

  if (pageRows.length === 0) {
    return {
      ok: true,
      items: [],
      hasMore: false,
      nextCursor: null,
      hasCustomOrder: false,
      orderingAvailable,
      signedUrlsError: null,
    };
  }

  const hasCustomOrder =
    orderingAvailable &&
    pageRows.some((row) => typeof row.display_order === "number");

  // Resolve only missing uploader usernames (avoids redundant profiles queries).
  const uploaderNames = new Map<string, string>(options.knownUploaderNames);
  const missingUploaderIds = [
    ...new Set(
      pageRows
        .map((row) => row.uploader_id)
        .filter((id) => !uploaderNames.has(id)),
    ),
  ];

  const paths = pageRows.map((row) => galleryPaths(options.circleId, row));
  const storagePaths = paths.flatMap(({ thumbnail, preview, video }) =>
    [thumbnail, preview, video].filter((path): path is string => path !== null),
  );

  const [profilesOutcome, signedOutcome] = await Promise.all([
    missingUploaderIds.length > 0
      ? supabase
          .from("profiles")
          .select("id, username")
          .in("id", missingUploaderIds)
      : Promise.resolve({ data: [], error: null }),
    storagePaths.length
      ? supabase.storage
          .from("circle-media")
          .createSignedUrls(storagePaths, GALLERY_SIGNED_URL_TTL_SECONDS)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (profilesOutcome.error) {
    console.warn("Failed to resolve gallery uploader usernames", {
      circleId: options.circleId,
      code: profilesOutcome.error.code,
    });
  } else if (profilesOutcome.data) {
    for (const profile of profilesOutcome.data as {
      id: string;
      username: string;
    }[]) {
      const cleanName =
        typeof profile.username === "string" ? profile.username.trim() : "";
      if (cleanName) {
        uploaderNames.set(profile.id, cleanName);
      }
    }
  }

  const signedUrlByPath = new Map<string, string>();
  let signedUrlsError: string | null = null;
  if (signedOutcome.error) {
    console.error("Failed to sign circle gallery page URLs", {
      circleId: options.circleId,
      pathCount: storagePaths.length,
      status: signedOutcome.error.name,
    });
    signedUrlsError = "Shared media could not be loaded right now.";
  } else {
    for (const entry of signedOutcome.data ?? []) {
      if (entry.path && entry.signedUrl && !entry.error) {
        signedUrlByPath.set(entry.path, entry.signedUrl);
      }
    }
    if (signedUrlByPath.size < storagePaths.length) {
      console.error("Partial failure signing circle gallery page URLs", {
        circleId: options.circleId,
        totalPaths: storagePaths.length,
        signedCount: signedUrlByPath.size,
      });
      signedUrlsError = "Some shared media could not be loaded right now.";
    }
  }

  const selfFallback = options.currentUser
    ? getFallbackDisplayName(options.currentUser.email)
    : null;

  const signed = (path: string | null) =>
    path ? (signedUrlByPath.get(path) ?? null) : null;
  const items: GalleryPageItem[] = pageRows.map((row, index) => ({
    id: row.id,
    original_filename: row.original_filename,
    media_type: row.media_type,
    width: row.width,
    height: row.height,
    display_order: row.display_order,
    created_at: row.created_at,
    uploaderName:
      uploaderNames.get(row.uploader_id) ??
      (options.currentUser && row.uploader_id === options.currentUser.id
        ? (selfFallback ?? "Former member")
        : "Former member"),
    derivativeStatus: row.derivative_status,
    thumbnailUrl: signed(paths[index].thumbnail),
    previewUrl: signed(paths[index].preview),
    videoUrl: signed(paths[index].video),
  }));

  const lastRow = pageRows[pageRows.length - 1];
  const nextCursor: GalleryCursor | null = hasMore
    ? {
        id: lastRow.id,
        createdAt: lastRow.created_at,
        displayOrder:
          orderingAvailable && typeof lastRow.display_order === "number"
            ? lastRow.display_order
            : null,
      }
    : null;

  return {
    ok: true,
    items,
    hasMore,
    nextCursor,
    hasCustomOrder,
    orderingAvailable,
    signedUrlsError,
  };
}
