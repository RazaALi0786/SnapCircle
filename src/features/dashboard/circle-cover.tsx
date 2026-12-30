import Image from "next/image";
import { Film, ImageOff, Images } from "lucide-react";

export type CircleCoverStatus =
  | { kind: "images"; urls: string[]; partial?: boolean }
  | { kind: "video_only" }
  | { kind: "preview_unavailable" }
  | { kind: "omitted" }
  | { kind: "empty" };

type CircleCoverProps = {
  name: string;
  status: CircleCoverStatus;
  toneIndex: number;
  variant: "featured" | "duo" | "grid";
  priority?: boolean;
};

const emptyCoverTones = [
  "bg-[#ebe8de] text-[var(--dashboard-olive)]",
  "bg-[#f3e6de] text-[var(--dashboard-terracotta-ink)]",
  "bg-[#e4eae8] text-[#4d6d6c]",
];

function CoverTile({
  src,
  sizes,
  priority = false,
}: {
  src: string;
  sizes: string;
  priority?: boolean;
}) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#eae8df]">
      <Image
        data-circle-thumbnail=""
        src={src}
        alt=""
        fill
        unoptimized
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        sizes={sizes}
        className="object-cover transition-transform duration-700 ease-out motion-reduce:transition-none group-hover:scale-[1.035]"
      />
    </div>
  );
}

export function CircleCover({
  name,
  status,
  toneIndex,
  variant,
  priority = false,
}: CircleCoverProps) {
  const isFeatured = variant === "featured";
  const frameClass = isFeatured
    ? "aspect-[16/10] lg:aspect-auto lg:h-[340px] xl:h-[370px]"
    : variant === "duo"
      ? "aspect-[16/10]"
      : "aspect-[4/3]";

  if (status.kind === "preview_unavailable") {
    return (
      <div
        className={`text-soft-ink flex ${frameClass} w-full flex-col items-center justify-center gap-2 bg-[#eeebe4] px-4 text-center`}
      >
        <span className="grid size-11 place-items-center rounded-full border border-[#ddd9ce] bg-[#fffefa]/75">
          <ImageOff aria-hidden="true" className="size-4.5 opacity-80" />
        </span>
        <span className="text-xs font-medium">Preview unavailable</span>
      </div>
    );
  }

  if (status.kind === "omitted") {
    return (
      <div
        className={`text-soft-ink flex ${frameClass} w-full flex-col items-center justify-center bg-[#efeee8] px-4 text-center`}
      >
        <span className="font-display text-ink/45 text-5xl">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className="mt-1.5 text-[11px] font-medium">
          Open circle to view
        </span>
      </div>
    );
  }

  if (status.kind === "video_only") {
    const tone = emptyCoverTones[toneIndex % emptyCoverTones.length];
    return (
      <div
        className={`relative flex ${frameClass} w-full flex-col items-center justify-center overflow-hidden ${tone}`}
      >
        <span className="grid size-12 place-items-center rounded-full bg-white/70 shadow-xs">
          <Film aria-hidden="true" className="size-5 opacity-85" />
        </span>
        <span className="mt-2.5 text-xs font-medium opacity-85">
          Videos inside
        </span>
      </div>
    );
  }

  if (status.kind === "empty") {
    const tone = emptyCoverTones[toneIndex % emptyCoverTones.length];
    return (
      <div
        className={`relative flex ${frameClass} w-full flex-col items-center justify-center overflow-hidden ${tone}`}
        aria-hidden="true"
      >
        {isFeatured ? (
          <div className="flex flex-col items-center px-6 text-center">
            <div className="relative mb-5 h-24 w-44">
              <span className="border-black/[0.06] absolute top-3 left-2 h-18 w-22 -rotate-6 rounded-[4px] border bg-white/45" />
              <span className="border-black/[0.06] absolute top-2 right-2 h-18 w-22 rotate-5 rounded-[4px] border bg-white/55" />
              <span className="border-black/[0.08] absolute top-0 left-1/2 flex h-22 w-28 -translate-x-1/2 items-center justify-center rounded-[4px] border bg-[#fffefa]/92 shadow-[0_12px_26px_-16px_rgba(37,39,34,0.24)]">
                <span className="font-display text-4xl opacity-60">
                  {name.slice(0, 1).toUpperCase()}
                </span>
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs opacity-75">
              <Images className="size-3.5" /> No photos yet
            </span>
          </div>
        ) : (
          <>
            <span className="font-display text-5xl opacity-50">
              {name.slice(0, 1).toUpperCase()}
            </span>
            <span className="mt-1 inline-flex items-center gap-1 text-[11px] opacity-70">
              <Images className="size-3" /> No photos yet
            </span>
          </>
        )}
      </div>
    );
  }

  const urls = status.urls;
  const tileSizes = isFeatured
    ? "(min-width: 1280px) 38vw, (min-width: 1024px) 52vw, 100vw"
    : variant === "duo"
      ? "(min-width: 1280px) 28vw, (min-width: 768px) 46vw, 100vw"
      : "(min-width: 1536px) 22vw, (min-width: 768px) 38vw, 100vw";

  return (
    <div className={`relative ${frameClass} w-full overflow-hidden bg-[#f7f6f1]`}>
      {urls.length === 1 && (
        <CoverTile src={urls[0]} priority={priority} sizes={tileSizes} />
      )}

      {urls.length === 2 && (
        <div className="grid h-full w-full grid-cols-[1.2fr_1fr] gap-[2px]">
          <CoverTile src={urls[0]} priority={priority} sizes={tileSizes} />
          <CoverTile src={urls[1]} sizes={tileSizes} />
        </div>
      )}

      {urls.length === 3 && (
        <div className="grid h-full w-full grid-cols-[1.4fr_1fr] gap-[2px]">
          <CoverTile src={urls[0]} priority={priority} sizes={tileSizes} />
          <div className="grid h-full grid-rows-2 gap-[2px]">
            <CoverTile src={urls[1]} sizes={tileSizes} />
            <CoverTile src={urls[2]} sizes={tileSizes} />
          </div>
        </div>
      )}

      {urls.length >= 4 && (
        <div
          className={`grid h-full w-full gap-[2px] ${
            isFeatured ? "grid-cols-[1.45fr_1fr]" : "grid-cols-[1.35fr_1fr]"
          }`}
        >
          <CoverTile src={urls[0]} priority={priority} sizes={tileSizes} />
          <div className="grid h-full grid-rows-[1.1fr_1fr] gap-[2px]">
            <CoverTile src={urls[1]} sizes={tileSizes} />
            <div className="grid h-full grid-cols-2 gap-[2px]">
              <CoverTile src={urls[2]} sizes="160px" />
              <CoverTile src={urls[3]} sizes="160px" />
            </div>
          </div>
        </div>
      )}

      {status.partial && (
        <span className="absolute right-2.5 bottom-2.5 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
          Partial preview
        </span>
      )}
    </div>
  );
}
