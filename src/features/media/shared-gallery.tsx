import { Images, LockKeyhole } from "lucide-react";
import {
  GalleryViewer,
  type GalleryViewerItem,
} from "@/features/media/gallery-viewer";

export type CircleMediaItem = {
  id: string;
  uploader_id: string;
  storage_path: string;
  original_filename: string;
  media_type: "image" | "video";
  width: number | null;
  height: number | null;
  display_order: number | null;
  created_at: string;
};

type SharedGalleryProps = {
  circleId: string;
  items: CircleMediaItem[];
  uploaderNamesById: Map<string, string>;
  signedUrlByPath: Map<string, string>;
  totalCompletedCount?: number;
  mediaError: boolean;
  signedUrlsError: string | null;
  canDelete?: boolean;
  canReorder?: boolean;
  orderingAvailable?: boolean;
};

export function SharedGallery({
  circleId,
  items,
  uploaderNamesById,
  signedUrlByPath,
  totalCompletedCount,
  mediaError,
  signedUrlsError,
  canDelete = false,
  canReorder = false,
  orderingAvailable = true,
}: SharedGalleryProps) {
  if (mediaError) {
    return (
      <section aria-labelledby="gallery-heading" className="py-6">
        <div className="mb-3 flex items-center gap-2.5">
          <span className="text-olive grid size-8 place-items-center rounded-full bg-[#e9e9df]">
            <Images aria-hidden="true" className="size-4" />
          </span>
          <h2 id="gallery-heading" className="text-ink text-base font-semibold">
            Journal
          </h2>
        </div>
        <p
          className="border-destructive/20 bg-destructive/5 text-destructive rounded-lg border px-4 py-3 text-sm"
          role="alert"
        >
          Shared media could not be loaded right now. Refresh to try again.
        </p>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section
        aria-labelledby="gallery-heading"
        className="sc-fade-up border-line/80 mt-6 overflow-hidden rounded-lg border bg-[#fffefa]/75 px-6 py-14 text-center sm:py-20"
      >
        <div className="relative mx-auto mb-7 h-32 w-56" aria-hidden="true">
          <span className="border-line absolute top-4 left-2 h-24 w-28 -rotate-6 rounded-[4px] border bg-[#eae7dc] shadow-[0_6px_18px_-10px_rgba(37,39,34,0.18)]" />
          <span className="border-line absolute top-3 right-2 h-24 w-28 rotate-5 rounded-[4px] border bg-[#e2eae8] shadow-[0_6px_18px_-10px_rgba(37,39,34,0.18)]" />
          <span className="border-line absolute top-1 left-1/2 flex h-28 w-36 -translate-x-1/2 flex-col items-center justify-center rounded-[4px] border bg-[#fffefa] shadow-[0_10px_26px_-14px_rgba(37,39,34,0.22)]">
            <span className="text-olive grid size-10 place-items-center rounded-full bg-[#e9e9df]">
              <Images className="size-4.5" />
            </span>
            <span className="mt-2.5 h-1.5 w-14 rounded-full bg-[#e6e3db]" />
            <span className="mt-1.5 h-1.5 w-9 rounded-full bg-[#efeee8]" />
          </span>
        </div>

        <p className="text-olive inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.07em] uppercase">
          <LockKeyhole aria-hidden="true" className="size-3" /> Private to
          members
        </p>
        <h2
          id="gallery-heading"
          className="font-display text-ink mt-2 text-[36px] leading-tight sm:text-[42px]"
        >
          Your story starts here.
        </h2>
        <p className="text-soft-ink mx-auto mt-2.5 max-w-md text-sm leading-6">
          Open{" "}
          <span className="text-ink font-medium">Add photos &amp; videos</span>{" "}
          above to share the first original-quality memory in this circle.
        </p>
      </section>
    );
  }

  const hasCustomOrder = items.some(
    (item) => typeof item.display_order === "number",
  );

  const viewerItems: GalleryViewerItem[] = items.map((item) => ({
    id: item.id,
    original_filename: item.original_filename,
    media_type: item.media_type,
    width: item.width,
    height: item.height,
    display_order: item.display_order,
    created_at: item.created_at,
    uploaderName: uploaderNamesById.get(item.uploader_id) ?? "Former member",
    signedUrl: signedUrlByPath.get(item.storage_path) ?? null,
  }));

  const countLabel =
    typeof totalCompletedCount === "number" && totalCompletedCount > items.length
      ? `Showing ${items.length} of ${totalCompletedCount} memories`
      : `${items.length} ${items.length === 1 ? "memory" : "memories"}`;

  return (
    <section
      aria-labelledby="gallery-heading"
      className="border-line/80 border-b pt-6 pb-8 md:pt-7 md:pb-10"
    >
      <GalleryViewer
        circleId={circleId}
        items={viewerItems}
        countLabel={countLabel}
        signedUrlsError={signedUrlsError}
        canDelete={canDelete}
        canReorder={canReorder}
        hasCustomOrder={hasCustomOrder}
        orderingAvailable={orderingAvailable}
      />
    </section>
  );
}
