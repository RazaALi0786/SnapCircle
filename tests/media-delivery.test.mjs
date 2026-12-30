import assert from "node:assert/strict";
import test from "node:test";
import { readyDerivative } from "../src/features/media/delivery.ts";
import {
  buildMasonryColumns,
  estimateMasonryCardHeight,
  getMasonryColumnCount,
  MASONRY_CAPTION_HEIGHT_PX,
} from "../src/features/media/masonry.ts";

for (const variant of ["thumb", "preview"]) {
  test(`${variant} requires ready status and the exact circle, item and variant`, () => {
    const path = `circle/photo/${variant}.webp`;
    const resolve = (status, value) =>
      readyDerivative("circle", "photo", status, variant, value);
    assert.equal(resolve("ready", path), path);
    for (const status of ["pending", "processing", "unsupported", "failed"]) {
      assert.equal(resolve(status, path), null);
    }
    for (const invalid of [
      null,
      "circle/photo/original",
      `other/photo/${variant}.webp`,
      `circle/other/${variant}.webp`,
      variant === "thumb"
        ? "circle/photo/preview.webp"
        : "circle/photo/thumb.webp",
    ]) {
      assert.equal(resolve("ready", invalid), null);
    }
  });
}

test("missing thumbnails keep their logical positions alongside videos", () => {
  const photo = {
    id: "photo",
    media_type: "image",
    thumbnailUrl: "thumbnail",
    width: 400,
    height: 200,
  };
  const pending = { ...photo, id: "pending", thumbnailUrl: null };
  const video = { ...pending, id: "video", media_type: "video" };
  const items = [video, photo, pending];
  assert.equal(
    estimateMasonryCardHeight(video, 200),
    100 + MASONRY_CAPTION_HEIGHT_PX,
  );
  assert.equal(
    estimateMasonryCardHeight(pending, 200),
    128 + MASONRY_CAPTION_HEIGHT_PX,
  );
  for (const width of [375, 800, 1440]) {
    const { columns } = buildMasonryColumns(items, {
      columnCount: getMasonryColumnCount(width, items.length),
      containerWidth: width,
      gapPx: 12,
    });
    const ordered = columns
      .flat()
      .sort((a, b) => a.logicalIndex - b.logicalIndex);
    assert.deepEqual(
      ordered.map(({ item }) => item.id),
      items.map(({ id }) => id),
    );
  }
});
