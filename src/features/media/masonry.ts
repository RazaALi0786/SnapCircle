export type MasonryMeasurable = {
  id: string;
  width: number | null;
  height: number | null;
  thumbnailUrl: string | null;
  media_type: "image" | "video";
};

export type MasonryEntry<T extends MasonryMeasurable> = {
  item: T;
  /** Zero-based position in the underlying logical sequence (Recent or Custom). */
  logicalIndex: number;
  /** Zero-based visual column index chosen by shortest-column packing. */
  columnIndex: number;
};

export const MASONRY_CAPTION_HEIGHT_PX = 22; // mt-1.5 (6px) + leading-4 (16px)
export const MASONRY_FALLBACK_ASPECT_RATIO = 4 / 3; // width / height when metadata is missing
export const MASONRY_UNAVAILABLE_MIN_HEIGHT_PX = 128; // matches min-h-32 on unavailable tiles

/**
 * Responsive column counts:
 * - Mobile (< 768px): 2 columns
 * - Tablet (768px - 1023px): 3 columns
 * - Laptop (1024px - 1535px): 4 columns
 * - Large desktop (>= 1536px): 5 columns
 *
 * Clamped to the number of items so small galleries do not leave empty columns.
 */
export function getMasonryColumnCount(
  viewportWidth: number,
  itemCount: number,
): number {
  const breakpointCols =
    viewportWidth >= 1536
      ? 5
      : viewportWidth >= 1024
        ? 4
        : viewportWidth >= 768
          ? 3
          : 2;
  return Math.max(1, Math.min(breakpointCols, Math.max(1, itemCount)));
}

export function getMasonryGapPx(viewportWidth: number): number {
  return viewportWidth >= 640 ? 14 : 12;
}

export function getMasonryMaxWidthClass(itemCount: number): string {
  if (itemCount === 1) return "max-w-md";
  if (itemCount === 2) return "max-w-3xl";
  if (itemCount === 3) return "max-w-5xl";
  return "w-full";
}

/**
 * Estimates a card's rendered height (media + caption) inside a column.
 * Prefers persisted DB dimensions, then runtime-measured natural ratios,
 * then a 4:3 fallback so packing stays deterministic and distortion-free.
 */
export function estimateMasonryCardHeight(
  item: MasonryMeasurable,
  columnWidth: number,
  measuredAspectRatios?: ReadonlyMap<string, number>,
): number {
  const safeColumnWidth = columnWidth > 0 ? columnWidth : 240;
  const hasMetadataDims =
    typeof item.width === "number" &&
    item.width > 0 &&
    typeof item.height === "number" &&
    item.height > 0;

  let mediaHeight: number;
  if (item.media_type === "image" && !item.thumbnailUrl) {
    const ratioHeight = hasMetadataDims
      ? safeColumnWidth * (item.height! / item.width!)
      : MASONRY_UNAVAILABLE_MIN_HEIGHT_PX;
    mediaHeight = Math.max(MASONRY_UNAVAILABLE_MIN_HEIGHT_PX, ratioHeight);
  } else if (hasMetadataDims) {
    mediaHeight = safeColumnWidth * (item.height! / item.width!);
  } else {
    const measuredRatio = measuredAspectRatios?.get(item.id);
    const widthOverHeight =
      typeof measuredRatio === "number" &&
      Number.isFinite(measuredRatio) &&
      measuredRatio > 0
        ? measuredRatio
        : MASONRY_FALLBACK_ASPECT_RATIO;
    mediaHeight = safeColumnWidth / widthOverHeight;
  }

  return mediaHeight + MASONRY_CAPTION_HEIGHT_PX;
}

export type BuildMasonryOptions = {
  columnCount: number;
  containerWidth: number;
  gapPx: number;
  measuredAspectRatios?: ReadonlyMap<string, number>;
};

export type MasonryLayout<T extends MasonryMeasurable> = {
  columns: MasonryEntry<T>[][];
  columnHeights: number[];
  columnWidth: number;
};

/**
 * Deterministic shortest-column masonry packer.
 * Processes items strictly in logical order and appends each card to the
 * currently shortest column (breaking ties in favor of the leftmost column).
 */
export function buildMasonryColumns<T extends MasonryMeasurable>(
  items: readonly T[],
  options: BuildMasonryOptions,
): MasonryLayout<T> {
  const safeCols = Math.max(
    1,
    Math.min(options.columnCount, Math.max(1, items.length)),
  );
  const columns: MasonryEntry<T>[][] = Array.from(
    { length: safeCols },
    () => [],
  );
  const columnHeights = new Array<number>(safeCols).fill(0);

  if (items.length === 0) {
    return { columns, columnHeights, columnWidth: 0 };
  }

  const totalGap = options.gapPx * (safeCols - 1);
  const columnWidth =
    options.containerWidth > totalGap
      ? (options.containerWidth - totalGap) / safeCols
      : 240;

  for (let logicalIndex = 0; logicalIndex < items.length; logicalIndex += 1) {
    const item = items[logicalIndex];

    let targetCol = 0;
    let shortestHeight = columnHeights[0];
    for (let c = 1; c < safeCols; c += 1) {
      if (columnHeights[c] < shortestHeight - 0.01) {
        shortestHeight = columnHeights[c];
        targetCol = c;
      }
    }

    const cardHeight = estimateMasonryCardHeight(
      item,
      columnWidth,
      options.measuredAspectRatios,
    );
    const verticalGap = columns[targetCol].length > 0 ? options.gapPx : 0;
    columnHeights[targetCol] += verticalGap + cardHeight;

    columns[targetCol].push({
      item,
      logicalIndex,
      columnIndex: targetCol,
    });
  }

  return { columns, columnHeights, columnWidth };
}
