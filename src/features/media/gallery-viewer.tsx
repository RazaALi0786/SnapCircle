"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  GripVertical,
  LoaderCircle,
  Maximize2,
  Play,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deleteMediaAction,
  getOriginalDownloadUrlAction,
  loadCircleGalleryPageAction,
  renewGalleryUrlAction,
  saveMediaOrderAction,
} from "@/features/media/actions";
import type {
  GalleryCursor,
  GalleryPageItem,
  GallerySortMode,
} from "@/features/media/gallery-data";
import { GalleryImage } from "@/features/media/gallery-image";
import {
  buildMasonryColumns,
  getMasonryColumnCount,
  getMasonryGapPx,
  getMasonryMaxWidthClass,
} from "@/features/media/masonry";

export type GalleryViewerItem = GalleryPageItem;

function imageMessage(item: GalleryViewerItem) {
  switch (item.derivativeStatus) {
    case "pending":
    case "processing":
      return "Preparing preview...";
    case "unsupported":
      return "Preview not supported.";
    case "failed":
      return "Preview processing failed.";
    default:
      return "Preview unavailable.";
  }
}

function VideoPlayer({
  item,
  onError,
}: {
  item: GalleryViewerItem;
  onError: () => void;
}) {
  const [play, setPlay] = useState(false);
  if (!item.videoUrl) return <p role="status">Video unavailable</p>;
  if (!play) {
    return (
      <Button type="button" onClick={() => setPlay(true)}>
        <Play aria-hidden="true" /> Play video
      </Button>
    );
  }
  return (
    <video
      src={item.videoUrl}
      onError={onError}
      controls
      autoPlay
      playsInline
      aria-label={item.original_filename}
      className="block h-auto max-h-[72vh] w-auto max-w-full rounded-[3px] bg-black shadow-[0_24px_80px_rgba(0,0,0,0.5)]"
    />
  );
}

type SortMode = GallerySortMode;

const FILMSTRIP_RADIUS = 8;

type GalleryViewerProps = {
  circleId: string;
  items: GalleryViewerItem[];
  totalCompletedCount?: number;
  initialSortMode: GallerySortMode;
  initialHasMore: boolean;
  initialNextCursor: GalleryCursor | null;
  signedUrlsError: string | null;
  canDelete?: boolean;
  canReorder?: boolean;
  hasCustomOrder?: boolean;
  orderingAvailable?: boolean;
};

type LightboxState = {
  index: number;
  direction: "open" | "next" | "prev";
};

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function setBodyScrollLocked(locked: boolean) {
  if (locked) {
    document.body.classList.add("overflow-hidden");
  } else {
    document.body.classList.remove("overflow-hidden");
  }
}

const DEFAULT_SSR_VIEWPORT_WIDTH = 1280;

function subscribeViewportWidth(callback: () => void) {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

function getViewportWidthSnapshot() {
  return window.innerWidth;
}

function getViewportWidthServerSnapshot() {
  return DEFAULT_SSR_VIEWPORT_WIDTH;
}

function sortRecent(items: GalleryViewerItem[]) {
  return [...items].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

function sortCustom(items: GalleryViewerItem[]) {
  return [...items].sort((a, b) => {
    const aHas = typeof a.display_order === "number";
    const bHas = typeof b.display_order === "number";
    if (aHas && bHas && a.display_order !== b.display_order) {
      return a.display_order! - b.display_order!;
    }
    if (aHas !== bHas) return aHas ? -1 : 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

function reorderIds(ids: string[], fromIndex: number, toIndex: number) {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return ids;
  if (fromIndex >= ids.length || toIndex >= ids.length) return ids;
  const next = [...ids];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function GalleryViewer({
  circleId,
  items,
  totalCompletedCount,
  initialSortMode,
  initialHasMore,
  initialNextCursor,
  signedUrlsError,
  canDelete = false,
  canReorder = false,
  hasCustomOrder = false,
  orderingAvailable = true,
}: GalleryViewerProps) {
  const router = useRouter();
  const [prevInitialItems, setPrevInitialItems] = useState(items);
  const [loadedItems, setLoadedItems] = useState<GalleryViewerItem[]>(items);
  const renewals = useRef(new Map<string, "pending" | "done">());

  // One authenticated renewal per item and variant per mounted gallery.
  // Grid and filmstrip can report the same failure concurrently.
  async function recoverUrl(
    item: GalleryViewerItem,
    variant: "thumbnail" | "preview" | "video",
  ) {
    const key = item.id + ":" + variant;
    const field = `${variant}Url` as const;
    const previous = item[field];
    const state = renewals.current.get(key);
    if (state === "pending") return;

    let url: string | null = null;
    if (!state) {
      renewals.current.set(key, "pending");
      try {
        url = await renewGalleryUrlAction(item.id, variant);
      } catch {
        // Keep the original download control available on network failure.
      } finally {
        renewals.current.set(key, "done");
      }
    }
    // A late response must not replace newer data after sorting or refresh.
    setLoadedItems((current) =>
      current.map((entry) =>
        entry.id === item.id && entry[field] === previous
          ? { ...entry, [field]: url === previous ? null : url }
          : entry,
      ),
    );
  }

  const [loadedSortMode, setLoadedSortMode] =
    useState<SortMode>(initialSortMode);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [nextCursor, setNextCursor] = useState<GalleryCursor | null>(
    initialNextCursor,
  );
  const [hasCustomOrderState, setHasCustomOrderState] =
    useState(hasCustomOrder);
  const [extraSignedUrlsError, setExtraSignedUrlsError] = useState<
    string | null
  >(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [isSwitchingSort, setIsSwitchingSort] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>(initialSortMode);
  const [pendingSavedOrderIds, setPendingSavedOrderIds] = useState<
    string[] | null
  >(null);

  // Sync cleanly when the server sends a refreshed first page (e.g. upload/delete/reorder),
  // while protecting a just-saved custom order from being momentarily overwritten by stale props.
  if (items !== prevInitialItems) {
    setPrevInitialItems(items);
    setExtraSignedUrlsError(null);
    setLoadMoreError(null);

    if (pendingSavedOrderIds !== null) {
      const incomingIds = items.map((item) => item.id);
      const sameItemSet =
        incomingIds.length === pendingSavedOrderIds.length &&
        incomingIds.every((id) => pendingSavedOrderIds.includes(id));

      if (!sameItemSet) {
        // Real membership change (upload/delete) — accept fresh server data normally.
        setPendingSavedOrderIds(null);
        setLoadedItems(items);
        setLoadedSortMode(initialSortMode);
        setHasMore(initialHasMore);
        setNextCursor(initialNextCursor);
        setHasCustomOrderState(hasCustomOrder);
        setSortMode(initialSortMode);
      } else {
        const positionById = new Map(
          pendingSavedOrderIds.map((id, idx) => [id, idx]),
        );
        const serverMatchesSavedOrder = items.every(
          (item) => item.display_order === positionById.get(item.id),
        );

        if (serverMatchesSavedOrder) {
          setPendingSavedOrderIds(null);
          setLoadedItems(items);
          setLoadedSortMode("custom");
          setHasMore(initialHasMore);
          setNextCursor(initialNextCursor);
          setHasCustomOrderState(true);
          setSortMode("custom");
        } else {
          // Stale snapshot arrived after save — preserve newly persisted custom order
          // while still picking up any refreshed URLs/metadata.
          const reconciledItems = items
            .map((item) => ({
              ...item,
              display_order: positionById.get(item.id) ?? item.display_order,
            }))
            .sort(
              (a, b) =>
                (positionById.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
                (positionById.get(b.id) ?? Number.MAX_SAFE_INTEGER),
            );
          setLoadedItems(reconciledItems);
          setLoadedSortMode("custom");
          setHasMore(initialHasMore);
          setNextCursor(initialNextCursor);
          setHasCustomOrderState(true);
          setSortMode("custom");
        }
      }
    } else {
      setLoadedItems(items);
      setLoadedSortMode(initialSortMode);
      setHasMore(initialHasMore);
      setNextCursor(initialNextCursor);
      setHasCustomOrderState(hasCustomOrder);
      setSortMode(initialSortMode);
    }
  }
  const [isArranging, setIsArranging] = useState(false);
  const [draftOrderIds, setDraftOrderIds] = useState<string[]>([]);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] =
    useState<GalleryViewerItem | null>(null);
  const confirmDeleteOpen = confirmDeleteItem !== null;
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [orderAnnouncement, setOrderAnnouncement] = useState("");
  const [measuredAspectRatios, setMeasuredAspectRatios] = useState<
    Map<string, number>
  >(() => new Map());
  const [containerWidth, setContainerWidth] = useState<number | null>(null);

  const viewportWidth = useSyncExternalStore(
    subscribeViewportWidth,
    getViewportWidthSnapshot,
    getViewportWidthServerSnapshot,
  );

  const confirmTitleId = useId();
  const confirmDescriptionId = useId();
  const galleryContainerRef = useRef<HTMLDivElement | null>(null);
  const triggerRefs = useRef(new Map<string, HTMLButtonElement | null>());
  const moveButtonRefs = useRef(new Map<string, HTMLButtonElement | null>());
  const thumbRefs = useRef(new Map<number, HTMLButtonElement | null>());
  const lastItemIdRef = useRef<string | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const confirmDialogRef = useRef<HTMLDivElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const node = galleryContainerRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.floor(entry.contentRect.width);
      if (nextWidth > 0) {
        setContainerWidth((current) =>
          current === nextWidth ? current : nextWidth,
        );
      }
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, [loadedItems.length]);

  const recordNaturalAspectRatio = useCallback(
    (id: string, naturalWidth: number, naturalHeight: number) => {
      if (naturalWidth <= 0 || naturalHeight <= 0) return;
      const ratio = naturalWidth / naturalHeight;
      if (!Number.isFinite(ratio) || ratio <= 0) return;
      setMeasuredAspectRatios((current) => {
        const previous = current.get(id);
        if (previous !== undefined && Math.abs(previous - ratio) < 0.005) {
          return current;
        }
        const next = new Map(current);
        next.set(id, ratio);
        return next;
      });
    },
    [],
  );

  const itemsById = useMemo(
    () => new Map(loadedItems.map((item) => [item.id, item])),
    [loadedItems],
  );

  const recentItems = useMemo(() => sortRecent(loadedItems), [loadedItems]);
  const savedCustomItems = useMemo(
    () => sortCustom(loadedItems),
    [loadedItems],
  );
  const savedCustomIds = useMemo(
    () => savedCustomItems.map((item) => item.id),
    [savedCustomItems],
  );

  const visibleItems = useMemo(() => {
    if (isArranging) {
      const seen = new Set<string>();
      const ordered: GalleryViewerItem[] = [];
      for (const id of draftOrderIds) {
        const entry = itemsById.get(id);
        if (entry) {
          ordered.push(entry);
          seen.add(id);
        }
      }
      // Include any newly loaded items not yet in draftOrderIds at the end.
      for (const entry of savedCustomItems) {
        if (!seen.has(entry.id)) ordered.push(entry);
      }
      return ordered;
    }
    return sortMode === "custom" ? savedCustomItems : recentItems;
  }, [
    draftOrderIds,
    isArranging,
    itemsById,
    recentItems,
    savedCustomItems,
    sortMode,
  ]);

  const hasOrderChanges = useMemo(() => {
    if (!isArranging) return false;
    const baselineIds =
      sortMode === "custom"
        ? savedCustomIds
        : recentItems.map((item) => item.id);
    if (visibleItems.length !== baselineIds.length) return true;
    return visibleItems.some((item, idx) => item.id !== baselineIds[idx]);
  }, [isArranging, recentItems, savedCustomIds, sortMode, visibleItems]);

  const columnCount = useMemo(
    () => getMasonryColumnCount(viewportWidth, visibleItems.length),
    [viewportWidth, visibleItems.length],
  );

  const gapPx = useMemo(() => getMasonryGapPx(viewportWidth), [viewportWidth]);

  const effectiveContainerWidth = useMemo(() => {
    if (containerWidth !== null && containerWidth > 0) return containerWidth;
    const horizontalPadding =
      viewportWidth >= 1024 ? 80 : viewportWidth >= 640 ? 48 : 32;
    return Math.max(240, Math.min(viewportWidth, 1560) - horizontalPadding);
  }, [containerWidth, viewportWidth]);

  const masonryLayout = useMemo(
    () =>
      buildMasonryColumns(visibleItems, {
        columnCount,
        containerWidth: effectiveContainerWidth,
        gapPx,
        measuredAspectRatios,
      }),
    [
      columnCount,
      effectiveContainerWidth,
      gapPx,
      measuredAspectRatios,
      visibleItems,
    ],
  );

  const activeIndex = lightbox?.index ?? null;
  const activeItem =
    activeIndex !== null ? (visibleItems[activeIndex] ?? null) : null;
  const hasPrev = activeIndex !== null && activeIndex > 0;
  const hasNext = activeIndex !== null && activeIndex < visibleItems.length - 1;

  const filmstripStart =
    activeIndex !== null ? Math.max(0, activeIndex - FILMSTRIP_RADIUS) : 0;
  const filmstripEnd =
    activeIndex !== null
      ? Math.min(visibleItems.length, activeIndex + FILMSTRIP_RADIUS + 1)
      : 0;
  const filmstripItems =
    activeIndex !== null
      ? visibleItems.slice(filmstripStart, filmstripEnd)
      : [];
  const hiddenBeforeCount = filmstripStart;
  const hiddenAfterCount = Math.max(0, visibleItems.length - filmstripEnd);

  const effectiveSignedUrlsError = signedUrlsError ?? extraSignedUrlsError;
  const countLabel = hasMore
    ? typeof totalCompletedCount === "number" &&
      totalCompletedCount > visibleItems.length
      ? `Showing ${visibleItems.length} of ${totalCompletedCount} memories`
      : `Showing ${visibleItems.length} memories · more available`
    : `${visibleItems.length} ${visibleItems.length === 1 ? "memory" : "memories"}`;

  async function handleChangeSortMode(targetMode: SortMode) {
    if (
      isArranging ||
      isSwitchingSort ||
      isLoadingMore ||
      targetMode === sortMode
    ) {
      return;
    }
    setLoadMoreError(null);

    // When every item is already loaded in memory, toggle instantaneously.
    if (!hasMore || loadedSortMode === targetMode) {
      setSortMode(targetMode);
      return;
    }

    setIsSwitchingSort(true);
    try {
      const result = await loadCircleGalleryPageAction({
        circleId,
        sortMode: targetMode,
        cursor: null,
      });
      if (!result.ok) {
        setLoadMoreError(result.error);
        return;
      }
      setLoadedItems(result.items);
      setLoadedSortMode(targetMode);
      setSortMode(targetMode);
      setHasMore(result.hasMore);
      setNextCursor(result.nextCursor);
      setExtraSignedUrlsError(result.signedUrlsError);
      setLightbox(null);
    } catch {
      setLoadMoreError("Could not change gallery ordering. Please retry.");
    } finally {
      setIsSwitchingSort(false);
    }
  }

  async function handleLoadMore() {
    if (
      !hasMore ||
      !nextCursor ||
      isLoadingMore ||
      isSwitchingSort ||
      isArranging
    ) {
      return;
    }
    setIsLoadingMore(true);
    setLoadMoreError(null);

    try {
      const result = await loadCircleGalleryPageAction({
        circleId,
        sortMode: loadedSortMode,
        cursor: nextCursor,
      });
      if (!result.ok) {
        setLoadMoreError(result.error);
        return;
      }

      setLoadedItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        const appended = result.items.filter((item) => !seen.has(item.id));
        return appended.length > 0 ? [...current, ...appended] : current;
      });
      setHasMore(result.hasMore);
      setNextCursor(result.nextCursor);
      if (result.signedUrlsError) {
        setExtraSignedUrlsError(result.signedUrlsError);
      }
      if (result.hasCustomOrder) {
        setHasCustomOrderState(true);
      }
    } catch {
      setLoadMoreError(
        "More memories could not be loaded right now. Please retry.",
      );
    } finally {
      setIsLoadingMore(false);
    }
  }

  function enterArrangeMode() {
    if (hasMore) return;
    const seedIds = (hasCustomOrderState ? savedCustomItems : recentItems).map(
      (item) => item.id,
    );
    setDraftOrderIds(seedIds);
    setSortMode("custom");
    setOrderError(null);
    setStatusMessage(null);
    setOrderAnnouncement(
      "Reorder mode enabled. Photos are numbered in sequence and packed into the shortest column.",
    );
    setIsArranging(true);
  }

  function cancelArrangeMode() {
    if (isSavingOrder) return;
    setIsArranging(false);
    setDraftOrderIds([]);
    setDraggedId(null);
    setDragOverId(null);
    setOrderError(null);
    setOrderAnnouncement("Reordering cancelled.");
    if (!hasCustomOrderState) {
      setSortMode("recent");
    }
  }

  function handleMoveByOffset(index: number, offset: -1 | 1) {
    if (isSavingOrder) return;
    const targetIndex = index + offset;
    const currentIds = visibleItems.map((item) => item.id);
    if (targetIndex < 0 || targetIndex >= currentIds.length) return;
    const movedItem = visibleItems[index];
    if (!movedItem) return;

    const nextIds = reorderIds(currentIds, index, targetIndex);
    setDraftOrderIds(nextIds);
    setOrderError(null);

    const nextItems = nextIds
      .map((id) => itemsById.get(id))
      .filter((entry): entry is GalleryViewerItem => Boolean(entry));
    const nextLayout = buildMasonryColumns(nextItems, {
      columnCount,
      containerWidth: effectiveContainerWidth,
      gapPx,
      measuredAspectRatios,
    });
    let nextColumnNumber = 1;
    for (const column of nextLayout.columns) {
      const match = column.find((entry) => entry.item.id === movedItem.id);
      if (match) {
        nextColumnNumber = match.columnIndex + 1;
        break;
      }
    }

    setOrderAnnouncement(
      `Moved ${movedItem.original_filename} to position ${targetIndex + 1} of ${nextIds.length} (column ${nextColumnNumber}).`,
    );

    const preferredDirection = offset < 0 ? "prev" : "next";
    const fallbackDirection = offset < 0 ? "next" : "prev";
    const canKeepPreferred =
      offset < 0 ? targetIndex > 0 : targetIndex < nextIds.length - 1;
    const focusKey = `${movedItem.id}:${canKeepPreferred ? preferredDirection : fallbackDirection}`;
    window.requestAnimationFrame(() => {
      moveButtonRefs.current.get(focusKey)?.focus();
    });
  }

  function handleTileDrop(targetId: string, sourceId?: string | null) {
    const activeDraggedId = draggedId ?? sourceId ?? null;
    if (isSavingOrder || !activeDraggedId || activeDraggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const currentIds = visibleItems.map((item) => item.id);
    const fromIndex = currentIds.indexOf(activeDraggedId);
    const toIndex = currentIds.indexOf(targetId);
    if (fromIndex !== -1 && toIndex !== -1) {
      const movedItem = visibleItems[fromIndex];
      const nextIds = reorderIds(currentIds, fromIndex, toIndex);
      setDraftOrderIds(nextIds);
      setOrderError(null);
      if (movedItem) {
        setOrderAnnouncement(
          `Moved ${movedItem.original_filename} to position ${toIndex + 1} of ${nextIds.length}.`,
        );
      }
    }
    setDraggedId(null);
    setDragOverId(null);
  }

  async function handleSaveOrder() {
    if (isSavingOrder) return;
    const mediaIds = visibleItems.map((item) => item.id);
    setIsSavingOrder(true);
    setOrderError(null);

    try {
      const result = await saveMediaOrderAction({ circleId, mediaIds });
      if (!result.success) {
        setOrderError(result.error);
        return;
      }

      // Immediately apply the confirmed persisted order in the same render batch
      // so the gallery never flashes back to the stale server order.
      const positionById = new Map(mediaIds.map((id, idx) => [id, idx]));
      const nextLoadedItems = loadedItems
        .map((entry) => {
          const savedPosition = positionById.get(entry.id);
          return savedPosition !== undefined
            ? { ...entry, display_order: savedPosition }
            : entry;
        })
        .sort((a, b) => {
          const aPos = positionById.get(a.id);
          const bPos = positionById.get(b.id);
          if (aPos !== undefined && bPos !== undefined) return aPos - bPos;
          if (aPos !== undefined) return -1;
          if (bPos !== undefined) return 1;
          return 0;
        });

      setPendingSavedOrderIds(mediaIds);
      setLoadedItems(nextLoadedItems);
      setHasCustomOrderState(true);
      setLoadedSortMode("custom");
      setSortMode("custom");
      setDraftOrderIds([]);
      setDraggedId(null);
      setDragOverId(null);
      setIsArranging(false);
      setStatusMessage("Custom gallery order saved.");
    } catch {
      setOrderError(
        "Could not save the gallery order. Your arrangement was kept—please retry.",
      );
    } finally {
      setIsSavingOrder(false);
    }
  }

  function openLightbox(index: number) {
    if (isArranging) return;
    const item = visibleItems[index];
    lastItemIdRef.current = item?.id ?? null;
    setDeleteError(null);
    setDownloadError(null);
    setConfirmDeleteItem(null);
    setStatusMessage(null);
    setLightbox({ index, direction: "open" });
  }

  function closeLightbox() {
    if (isDeleting) return;
    setConfirmDeleteItem(null);
    setDeleteError(null);
    setDownloadError(null);
    setLightbox(null);
    const restoreId = lastItemIdRef.current;
    if (restoreId !== null) {
      window.requestAnimationFrame(() => {
        triggerRefs.current.get(restoreId)?.focus();
      });
    }
  }

  async function handleDownloadOriginal() {
    const targetItem = activeItem;
    if (!targetItem || isDownloading || isDeleting) return;
    setIsDownloading(true);
    setDownloadError(null);

    try {
      const result = await getOriginalDownloadUrlAction(targetItem.id);
      if (!result.success) {
        setDownloadError(result.error);
        return;
      }

      const anchor = document.createElement("a");
      anchor.href = result.url;
      anchor.download = result.filename;
      anchor.rel = "noopener noreferrer";
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch {
      setDownloadError("Could not start the download. Please try again.");
    } finally {
      setIsDownloading(false);
    }
  }

  function openConfirmDelete(
    item: GalleryViewerItem,
    trigger: HTMLButtonElement | null,
  ) {
    deleteTriggerRef.current = trigger;
    setDeleteError(null);
    setStatusMessage(null);
    setConfirmDeleteItem(item);
  }

  function closeConfirmDelete() {
    if (isDeleting) return;
    setConfirmDeleteItem(null);
    setDeleteError(null);
    window.requestAnimationFrame(() => {
      deleteTriggerRef.current?.focus();
    });
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteItem || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const result = await deleteMediaAction(confirmDeleteItem.id);
      if (!result.success) {
        setDeleteError(result.error);
        return;
      }

      const deletedName = confirmDeleteItem.original_filename;
      setConfirmDeleteItem(null);
      setDeleteError(null);
      setLightbox(null);
      setStatusMessage(`Deleted "${deletedName}".`);
      router.refresh();
    } catch {
      setDeleteError("Could not delete this media item. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function stepTo(nextIndex: number) {
    if (isDeleting || confirmDeleteOpen) return;
    if (nextIndex < 0 || nextIndex >= visibleItems.length) return;
    setDownloadError(null);
    setLightbox((current) => {
      if (!current || current.index === nextIndex) return current;
      return {
        index: nextIndex,
        direction: nextIndex > current.index ? "next" : "prev",
      };
    });
  }

  useEffect(() => {
    setBodyScrollLocked(activeIndex !== null || confirmDeleteOpen);
    return () => setBodyScrollLocked(false);
  }, [activeIndex, confirmDeleteOpen]);

  useEffect(() => {
    if (activeIndex === null) return;
    if (!confirmDeleteOpen) {
      closeButtonRef.current?.focus();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (confirmDeleteOpen) return;

      if (event.key === "Escape") {
        event.preventDefault();
        setDownloadError(null);
        setLightbox(null);
        const restoreId = lastItemIdRef.current;
        if (restoreId !== null) {
          window.requestAnimationFrame(() => {
            triggerRefs.current.get(restoreId)?.focus();
          });
        }
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setDownloadError(null);
        setLightbox((current) =>
          current !== null && current.index > 0
            ? { index: current.index - 1, direction: "prev" }
            : current,
        );
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        setDownloadError(null);
        setLightbox((current) =>
          current !== null && current.index < visibleItems.length - 1
            ? { index: current.index + 1, direction: "next" }
            : current,
        );
        return;
      }

      if (event.key === "Home") {
        event.preventDefault();
        setDownloadError(null);
        setLightbox((current) =>
          current !== null && current.index !== 0
            ? { index: 0, direction: "prev" }
            : current,
        );
        return;
      }

      if (event.key === "End") {
        event.preventDefault();
        setDownloadError(null);
        setLightbox((current) =>
          current !== null && current.index !== visibleItems.length - 1
            ? { index: visibleItems.length - 1, direction: "next" }
            : current,
        );
        return;
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], video[controls], [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeIndex, confirmDeleteOpen, visibleItems.length]);

  useEffect(() => {
    if (!confirmDeleteOpen) return;
    cancelDeleteRef.current?.focus();

    function handleConfirmKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (isDeleting) return;
        event.preventDefault();
        setConfirmDeleteItem(null);
        setDeleteError(null);
        window.requestAnimationFrame(() => {
          deleteTriggerRef.current?.focus();
        });
        return;
      }

      if (event.key === "Tab" && confirmDialogRef.current) {
        const focusable =
          confirmDialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
          );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleConfirmKeyDown);
    return () => window.removeEventListener("keydown", handleConfirmKeyDown);
  }, [confirmDeleteOpen, isDeleting]);

  useEffect(() => {
    if (activeIndex === null) return;
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    thumbRefs.current.get(activeIndex)?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [activeIndex]);

  const showModeToggle =
    visibleItems.length > 1 &&
    (hasCustomOrderState || (canReorder && orderingAvailable));

  const transitionClass =
    lightbox?.direction === "next"
      ? "sc-slide-next"
      : lightbox?.direction === "prev"
        ? "sc-slide-prev"
        : "sc-lightbox-in";

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2
            id="gallery-heading"
            className="font-display text-ink text-[30px] leading-none sm:text-[36px]"
          >
            Journal
          </h2>
          <span className="text-soft-ink text-xs">{countLabel}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showModeToggle && !isArranging && (
            <div
              role="group"
              aria-label="Gallery ordering"
              className="border-line/90 inline-flex rounded-full border bg-[#f1f0e8]/80 p-0.5 text-xs"
            >
              <button
                type="button"
                aria-pressed={sortMode === "recent"}
                disabled={isSwitchingSort || isLoadingMore}
                onClick={() => void handleChangeSortMode("recent")}
                className={`cursor-pointer rounded-full px-3 py-1 font-medium transition-colors disabled:opacity-55 ${
                  sortMode === "recent"
                    ? "text-ink bg-[#fffefa] shadow-xs"
                    : "text-soft-ink hover:text-ink"
                }`}
              >
                Recent
              </button>
              <button
                type="button"
                aria-pressed={sortMode === "custom"}
                disabled={isSwitchingSort || isLoadingMore}
                onClick={() => void handleChangeSortMode("custom")}
                className={`cursor-pointer rounded-full px-3 py-1 font-medium transition-colors disabled:opacity-55 ${
                  sortMode === "custom"
                    ? "text-ink bg-[#fffefa] shadow-xs"
                    : "text-soft-ink hover:text-ink"
                }`}
              >
                Custom
              </button>
            </div>
          )}

          {canReorder &&
            orderingAvailable &&
            visibleItems.length > 1 &&
            !isArranging && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={hasMore || isLoadingMore || isSwitchingSort}
                  title={
                    hasMore ? "Load all memories before reordering" : undefined
                  }
                  onClick={enterArrangeMode}
                  className="border-line/90 h-10 rounded-full bg-[#fffefa]/80 px-3.5 text-xs hover:bg-[#fffefa] sm:h-8"
                >
                  <GripVertical aria-hidden="true" className="size-3.5" />
                  {hasMore ? "Load all to reorder" : "Reorder"}
                </Button>
              </div>
            )}

          {isArranging && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSavingOrder}
                onClick={cancelArrangeMode}
                className="h-8 rounded-full px-3.5 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isSavingOrder}
                onClick={handleSaveOrder}
                className="h-8 rounded-full px-4 text-xs"
              >
                {isSavingOrder && (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-3.5 animate-spin"
                  />
                )}
                {isSavingOrder ? "Saving…" : "Save order"}
              </Button>
            </div>
          )}
        </div>
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {orderAnnouncement}
      </p>

      {isArranging && (
        <div className="border-olive/25 text-ink mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-[#eff0e7]/80 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-start gap-2 sm:items-center">
            <GripVertical
              aria-hidden="true"
              className="text-olive mt-0.5 size-3.5 shrink-0 sm:mt-0"
            />
            <span>
              Masonry packs items into the shortest column from their numbered
              order (#1, #2, #3…). Drag any photo onto another across columns,
              or use ← / → to move it earlier or later in that sequence.
            </span>
          </span>
          {hasOrderChanges && (
            <span className="text-olive font-medium">Unsaved changes</span>
          )}
        </div>
      )}

      {canReorder &&
        orderingAvailable &&
        visibleItems.length > 1 &&
        hasMore &&
        !isArranging && (
          <p className="text-soft-ink mb-3 text-xs">
            Load all memories below to enable custom reordering.
          </p>
        )}

      {!orderingAvailable && canReorder && (
        <p className="border-line text-soft-ink mb-4 rounded-lg border bg-[#f1f0e8]/70 px-3.5 py-2 text-xs">
          Custom ordering will be available once the latest gallery ordering
          migration is applied.
        </p>
      )}

      {orderError && (
        <p
          role="alert"
          className="border-destructive/20 bg-destructive/5 text-destructive mb-4 rounded-lg border px-3.5 py-2.5 text-xs"
        >
          {orderError}
        </p>
      )}

      {effectiveSignedUrlsError && (
        <p
          className="border-destructive/20 bg-destructive/5 text-destructive mb-4 rounded-lg border px-3.5 py-2.5 text-xs"
          role="alert"
        >
          {effectiveSignedUrlsError}
        </p>
      )}

      {statusMessage && (
        <div
          role="status"
          className="border-olive/25 bg-olive/8 text-ink mb-4 flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss notification"
            className="text-soft-ink hover:text-ink grid size-6 shrink-0 place-items-center rounded-full transition-colors"
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      )}

      <div
        ref={galleryContainerRef}
        aria-label="Shared media masonry gallery"
        className={`grid items-start gap-3 sm:gap-3.5 ${getMasonryMaxWidthClass(visibleItems.length)}`}
        style={{
          gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
        }}
      >
        {masonryLayout.columns.map((column, colIndex) => (
          <div
            key={`col-${columnCount}-${colIndex}`}
            data-masonry-column={colIndex + 1}
            className="flex min-w-0 flex-col gap-3 sm:gap-3.5"
          >
            {column.map(({ item, logicalIndex, columnIndex }) => {
              const hasDimensions =
                typeof item.width === "number" &&
                item.width > 0 &&
                typeof item.height === "number" &&
                item.height > 0;
              const measuredVideoRatio = measuredAspectRatios.get(item.id);
              const videoAspectRatio = hasDimensions
                ? `${item.width} / ${item.height}`
                : measuredVideoRatio
                  ? String(measuredVideoRatio)
                  : undefined;
              const isDragged = isArranging && draggedId === item.id;
              const isDropTarget =
                isArranging && dragOverId === item.id && draggedId !== item.id;
              const positionNumber = logicalIndex + 1;
              const columnNumber = columnIndex + 1;

              return (
                <article
                  key={item.id}
                  data-logical-index={logicalIndex}
                  draggable={isArranging && !isSavingOrder}
                  onDragStart={(event) => {
                    if (!isArranging || isSavingOrder) return;
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", item.id);
                    setDraggedId(item.id);
                  }}
                  onDragOver={(event) => {
                    if (!isArranging || isSavingOrder) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    if (draggedId !== item.id && dragOverId !== item.id) {
                      setDragOverId(item.id);
                    }
                  }}
                  onDragLeave={(event) => {
                    if (!isArranging) return;
                    if (
                      !event.currentTarget.contains(
                        event.relatedTarget as Node | null,
                      )
                    ) {
                      if (dragOverId === item.id) setDragOverId(null);
                    }
                  }}
                  onDrop={(event) => {
                    if (!isArranging) return;
                    event.preventDefault();
                    const sourceId =
                      draggedId ?? event.dataTransfer.getData("text/plain");
                    handleTileDrop(item.id, sourceId);
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  className={`min-w-0 transition duration-200 ${
                    isDragged ? "scale-[0.97] opacity-45" : ""
                  } ${
                    isDropTarget
                      ? "ring-olive rounded-[6px] ring-2 ring-offset-2 ring-offset-[#f7f6f1]"
                      : ""
                  } ${isArranging ? "cursor-grab active:cursor-grabbing" : "sc-fade-up"}`}
                  style={
                    isArranging
                      ? undefined
                      : {
                          animationDelay: `${Math.min(logicalIndex * 24, 220)}ms`,
                        }
                  }
                >
                  <figure className="group">
                    <div className="relative">
                      <button
                        ref={(node) => {
                          if (node) {
                            triggerRefs.current.set(item.id, node);
                          } else {
                            triggerRefs.current.delete(item.id);
                          }
                        }}
                        type="button"
                        disabled={isArranging}
                        onClick={() => openLightbox(logicalIndex)}
                        aria-label={`View ${item.original_filename}, uploaded by ${item.uploaderName} on ${formatShortDate(
                          item.created_at,
                        )}${item.media_type === "video" ? " (video)" : ""}`}
                        className={`focus-visible:ring-olive/45 relative block w-full overflow-hidden rounded-[4px] text-left outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f6f1] ${
                          isArranging
                            ? "pointer-events-none select-none"
                            : "cursor-zoom-in active:scale-[0.992]"
                        }`}
                      >
                        {item.media_type === "image" && item.thumbnailUrl ? (
                          <GalleryImage
                            key={item.thumbnailUrl}
                            src={item.thumbnailUrl}
                            onError={() => void recoverUrl(item, "thumbnail")}
                            alt={item.original_filename}
                            width={item.width}
                            height={item.height}
                            priority={logicalIndex < 4}
                            onNaturalDimensions={
                              hasDimensions
                                ? undefined
                                : (naturalWidth, naturalHeight) =>
                                    recordNaturalAspectRatio(
                                      item.id,
                                      naturalWidth,
                                      naturalHeight,
                                    )
                            }
                          />
                        ) : item.media_type === "image" ? (
                          <span
                            className="text-soft-ink flex min-h-32 w-full items-center justify-center bg-[#eae8df] px-3 text-center text-xs"
                            style={
                              hasDimensions
                                ? {
                                    aspectRatio: `${item.width} / ${item.height}`,
                                  }
                                : undefined
                            }
                          >
                            {imageMessage(item)}
                          </span>
                        ) : (
                          <div
                            className="sc-media-frame relative overflow-hidden rounded-[4px] bg-[#1e201c]"
                            style={{
                              aspectRatio: videoAspectRatio ?? "4 / 3",
                            }}
                          >
                            <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                              <Play aria-hidden="true" className="size-2.5" />
                              Video
                            </span>
                          </div>
                        )}

                        {!isArranging && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-2 right-2 z-[2] hidden size-7 place-items-center rounded-full bg-black/50 text-white opacity-0 backdrop-blur-sm transition-opacity duration-200 sm:grid sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100"
                          >
                            <Maximize2 className="size-3.5" />
                          </span>
                        )}
                      </button>
                      {isDropTarget && (
                        <span
                          aria-hidden="true"
                          className="bg-olive pointer-events-none absolute top-2 right-2 z-[4] inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-medium text-white shadow-sm"
                        >
                          Move to #{positionNumber}
                        </span>
                      )}

                      {isArranging && (
                        <>
                          <span
                            title={`Order #${positionNumber} of ${visibleItems.length} · Column ${columnNumber}`}
                            aria-label={`Position ${positionNumber} of ${visibleItems.length}, column ${columnNumber}`}
                            className="bg-ink/85 pointer-events-none absolute top-2 left-2 z-[3] inline-flex h-6 min-w-6 items-center justify-center gap-0.5 rounded-full px-2 text-[11px] font-medium text-white backdrop-blur-sm"
                          >
                            <GripVertical
                              aria-hidden="true"
                              className="size-3"
                            />
                            <span>#{positionNumber}</span>
                          </span>
                          <div className="absolute right-2 bottom-2 z-[3] flex items-center gap-1">
                            <button
                              ref={(node) => {
                                const key = `${item.id}:prev`;
                                if (node) {
                                  moveButtonRefs.current.set(key, node);
                                } else {
                                  moveButtonRefs.current.delete(key);
                                }
                              }}
                              type="button"
                              disabled={logicalIndex === 0 || isSavingOrder}
                              onClick={() =>
                                handleMoveByOffset(logicalIndex, -1)
                              }
                              aria-label={`Move ${item.original_filename} earlier from position ${positionNumber} to ${positionNumber - 1}`}
                              className="bg-ink/80 hover:bg-ink grid size-7 cursor-pointer place-items-center rounded-full text-white backdrop-blur-sm transition focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-30"
                            >
                              <ArrowLeft
                                aria-hidden="true"
                                className="size-3.5"
                              />
                            </button>
                            <button
                              ref={(node) => {
                                const key = `${item.id}:next`;
                                if (node) {
                                  moveButtonRefs.current.set(key, node);
                                } else {
                                  moveButtonRefs.current.delete(key);
                                }
                              }}
                              type="button"
                              disabled={
                                logicalIndex === visibleItems.length - 1 ||
                                isSavingOrder
                              }
                              onClick={() =>
                                handleMoveByOffset(logicalIndex, 1)
                              }
                              aria-label={`Move ${item.original_filename} later from position ${positionNumber} to ${positionNumber + 1}`}
                              className="bg-ink/80 hover:bg-ink grid size-7 cursor-pointer place-items-center rounded-full text-white backdrop-blur-sm transition focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-30"
                            >
                              <ArrowRight
                                aria-hidden="true"
                                className="size-3.5"
                              />
                            </button>
                          </div>
                        </>
                      )}
                    </div>

                    <figcaption className="text-soft-ink mt-1.5 truncate px-0.5 text-[11px] leading-4">
                      <span className="sm:group-hover:text-ink transition-colors">
                        Uploaded by {item.uploaderName}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{formatShortDate(item.created_at)}</span>
                    </figcaption>
                  </figure>
                </article>
              );
            })}
          </div>
        ))}
      </div>

      {(hasMore || loadMoreError) && !isArranging && (
        <div className="mt-7 flex flex-col items-center gap-3">
          {loadMoreError && (
            <p
              role="alert"
              className="border-destructive/20 bg-destructive/5 text-destructive rounded-lg border px-4 py-2 text-center text-xs"
            >
              {loadMoreError}
            </p>
          )}
          {hasMore && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={isLoadingMore || isSwitchingSort}
              onClick={() => void handleLoadMore()}
              className="border-line/90 h-10 rounded-full bg-[#fffefa]/85 px-6 text-xs font-medium hover:bg-[#fffefa]"
            >
              {isLoadingMore && (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-3.5 animate-spin"
                />
              )}
              {isLoadingMore ? "Loading more…" : "Load more memories"}
            </Button>
          )}
        </div>
      )}

      {activeItem && activeIndex !== null && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Viewing ${activeItem.original_filename}`}
          className="sc-backdrop-in fixed inset-0 z-50 flex flex-col bg-[#141512]/95 text-white backdrop-blur-md"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeLightbox();
          }}
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-3.5 py-2.5 sm:gap-4 sm:px-6 sm:py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">
                {activeItem.original_filename}
              </p>
              <p className="mt-0.5 truncate text-xs text-white/65">
                Uploaded by {activeItem.uploaderName} ·{" "}
                {formatDateTime(activeItem.created_at)} · {activeIndex + 1} of{" "}
                {visibleItems.length}
                {activeItem.width && activeItem.height
                  ? ` · ${activeItem.width} × ${activeItem.height}`
                  : ""}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={isDownloading || isDeleting}
                onClick={handleDownloadOriginal}
                aria-label={`Download original ${activeItem.original_filename}`}
                aria-busy={isDownloading}
                className="inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/[0.08] px-3 text-xs font-medium text-white transition hover:bg-white/[0.16] focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 sm:h-9 sm:min-w-0 sm:px-3.5"
              >
                {isDownloading ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-3.5 animate-spin"
                  />
                ) : (
                  <Download aria-hidden="true" className="size-3.5" />
                )}
                <span className="hidden sm:inline">
                  {isDownloading ? "Preparing…" : "Original"}
                </span>
              </button>
              {canDelete && (
                <button
                  ref={deleteTriggerRef}
                  type="button"
                  disabled={isDeleting}
                  onClick={(event) =>
                    openConfirmDelete(activeItem, event.currentTarget)
                  }
                  aria-label={`Delete ${activeItem.original_filename}`}
                  className="inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-red-300/35 bg-red-500/20 px-3 text-xs font-medium text-red-100 transition hover:bg-red-500/35 focus-visible:ring-2 focus-visible:ring-red-200/70 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 sm:h-9 sm:min-w-0 sm:px-3.5"
                >
                  <Trash2 aria-hidden="true" className="size-3.5" />
                  <span className="hidden sm:inline">Delete</span>
                </button>
              )}
              <button
                ref={closeButtonRef}
                type="button"
                disabled={isDeleting}
                onClick={closeLightbox}
                aria-label="Close viewer"
                className="grid size-11 cursor-pointer place-items-center rounded-full border border-white/20 bg-white/[0.08] text-white transition hover:bg-white/[0.16] focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 sm:size-9"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>

          {downloadError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 border-b border-red-300/20 bg-red-500/15 px-4 py-2 text-xs text-red-100 sm:px-6"
            >
              <span>{downloadError}</span>
              <button
                type="button"
                onClick={() => setDownloadError(null)}
                aria-label="Dismiss download error"
                className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full text-red-100/80 transition hover:bg-white/10 hover:text-white"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </div>
          )}

          <div
            className="relative flex min-h-0 flex-1 items-center justify-center px-3 py-4 sm:px-16 sm:py-5"
            onClick={(event) => {
              if (event.target === event.currentTarget) closeLightbox();
            }}
            onTouchStart={(event) => {
              touchStartX.current = event.changedTouches[0]?.clientX ?? null;
            }}
            onTouchEnd={(event) => {
              const startX = touchStartX.current;
              touchStartX.current = null;
              const endX = event.changedTouches[0]?.clientX;
              if (startX === null || typeof endX !== "number") return;
              const delta = endX - startX;
              if (Math.abs(delta) < 48) return;
              if (delta < 0 && hasNext) stepTo(activeIndex + 1);
              if (delta > 0 && hasPrev) stepTo(activeIndex - 1);
            }}
          >
            {visibleItems.length > 1 && (
              <button
                type="button"
                disabled={!hasPrev}
                onClick={() => stepTo(activeIndex - 1)}
                aria-label="Previous item"
                className="absolute top-1/2 left-2 z-10 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md transition hover:bg-white/[0.18] focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-20 sm:left-5 sm:bg-white/[0.08]"
              >
                <ChevronLeft aria-hidden="true" className="size-5" />
              </button>
            )}

            <div
              key={activeItem.id}
              className={`${transitionClass} flex max-h-full max-w-full items-center justify-center`}
            >
              {activeItem.media_type === "image" && activeItem.previewUrl ? (
                <Image
                  src={activeItem.previewUrl}
                  onError={() => void recoverUrl(activeItem, "preview")}
                  alt={activeItem.original_filename}
                  width={activeItem.width ?? 1600}
                  height={activeItem.height ?? 1200}
                  unoptimized
                  className={`block h-auto w-auto max-w-full rounded-[3px] object-contain shadow-[0_24px_80px_rgba(0,0,0,0.5)] ${
                    visibleItems.length > 1 ? "max-h-[72vh]" : "max-h-[82vh]"
                  }`}
                />
              ) : activeItem.media_type === "video" ? (
                <VideoPlayer
                  item={activeItem}
                  onError={() => void recoverUrl(activeItem, "video")}
                />
              ) : (
                <p role="status" className="text-center text-sm text-white">
                  {imageMessage(activeItem)} You can still download the
                  original.
                </p>
              )}
            </div>

            {visibleItems.length > 1 && (
              <button
                type="button"
                disabled={!hasNext}
                onClick={() => stepTo(activeIndex + 1)}
                aria-label="Next item"
                className="absolute top-1/2 right-2 z-10 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md transition hover:bg-white/[0.18] focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-20 sm:right-5 sm:bg-white/[0.08]"
              >
                <ChevronRight aria-hidden="true" className="size-5" />
              </button>
            )}
          </div>

          {visibleItems.length > 1 && (
            <div
              className="flex justify-center border-t border-white/[0.08] px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-2.5"
              aria-label="Gallery filmstrip"
            >
              <div className="flex max-w-full items-center gap-1.5 overflow-x-auto py-0.5">
                {hiddenBeforeCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="shrink-0 px-1.5 text-[11px] font-medium text-white/55 tabular-nums"
                  >
                    +{hiddenBeforeCount}
                  </span>
                )}
                {filmstripItems.map((item, offset) => {
                  const idx = filmstripStart + offset;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      ref={(node) => {
                        if (node) {
                          thumbRefs.current.set(idx, node);
                        } else {
                          thumbRefs.current.delete(idx);
                        }
                      }}
                      type="button"
                      onClick={() => stepTo(idx)}
                      aria-label={`Jump to ${item.original_filename}`}
                      aria-current={isActive ? "true" : undefined}
                      className={`relative h-11 w-14 shrink-0 cursor-pointer overflow-hidden rounded-[3px] bg-white/10 transition focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none sm:h-12 sm:w-16 ${
                        isActive
                          ? "opacity-100 ring-2 ring-white"
                          : "opacity-45 hover:opacity-80"
                      }`}
                    >
                      {item.thumbnailUrl || item.media_type === "video" ? (
                        item.thumbnailUrl ? (
                          <Image
                            src={item.thumbnailUrl}
                            onError={() => void recoverUrl(item, "thumbnail")}
                            alt=""
                            fill
                            unoptimized
                            loading="lazy"
                            decoding="async"
                            sizes="64px"
                            className="object-cover"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center bg-[#232520] text-white/80">
                            <Play aria-hidden="true" className="size-3.5" />
                          </span>
                        )
                      ) : (
                        <span className="block h-full w-full bg-white/10" />
                      )}
                    </button>
                  );
                })}
                {hiddenAfterCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="shrink-0 px-1.5 text-[11px] font-medium text-white/55 tabular-nums"
                  >
                    +{hiddenAfterCount}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {confirmDeleteItem && (
        <div
          className="sc-backdrop-in fixed inset-0 z-[60] flex items-end justify-center bg-[#141512]/70 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeConfirmDelete();
          }}
        >
          <div
            ref={confirmDialogRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={confirmTitleId}
            aria-describedby={confirmDescriptionId}
            className="sc-lightbox-in border-line text-ink w-full max-w-md rounded-t-2xl border bg-[#fffefa] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.45)] sm:rounded-lg sm:p-6 sm:pb-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="bg-destructive/10 text-destructive grid size-9 shrink-0 place-items-center rounded-full">
                  <AlertTriangle aria-hidden="true" className="size-4" />
                </span>
                <div className="min-w-0">
                  <h3
                    id={confirmTitleId}
                    className="text-ink text-base font-semibold tracking-[-0.01em]"
                  >
                    Delete &ldquo;{confirmDeleteItem.original_filename}&rdquo;?
                  </h3>
                  <p
                    id={confirmDescriptionId}
                    className="text-soft-ink mt-1.5 text-sm leading-5"
                  >
                    This permanently removes the file from private storage and
                    this circle&apos;s journal, freeing its storage quota. This
                    cannot be undone.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={closeConfirmDelete}
                aria-label="Close confirmation dialog"
                className="text-soft-ink hover:text-ink focus-visible:ring-olive/40 grid size-8 shrink-0 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>

            {deleteError && (
              <p
                role="alert"
                className="border-destructive/20 bg-destructive/5 text-destructive mt-4 rounded-md border px-3.5 py-2.5 text-xs leading-5"
              >
                {deleteError}
              </p>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
              <Button
                ref={cancelDeleteRef}
                type="button"
                variant="outline"
                size="sm"
                disabled={isDeleting}
                className="h-11 w-full rounded-full px-4 sm:h-9 sm:w-auto"
                onClick={closeConfirmDelete}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isDeleting}
                className="h-11 w-full rounded-full px-4 sm:h-9 sm:w-auto"
                onClick={handleConfirmDelete}
              >
                {isDeleting && (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-3.5 animate-spin"
                  />
                )}
                {isDeleting ? "Deleting…" : "Delete permanently"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
