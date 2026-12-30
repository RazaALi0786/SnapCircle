"use client";

import { useState } from "react";
import Image from "next/image";

type GalleryImageProps = {
  src: string;
  alt: string;
  width: number | null;
  height: number | null;
  priority: boolean;
  onError: () => void;
  sizes?: string;
  onNaturalDimensions?: (width: number, height: number) => void;
};

export function GalleryImage({
  src,
  alt,
  width,
  height,
  priority,
  onError,
  sizes = "(min-width: 1536px) 20vw, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw",
  onNaturalDimensions,
}: GalleryImageProps) {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const hasDimensions =
    typeof width === "number" &&
    width > 0 &&
    typeof height === "number" &&
    height > 0;

  if (hasError) {
    return (
      <div
        className="text-soft-ink flex min-h-40 w-full items-center justify-center rounded-[4px] bg-[#eae8df] px-3 py-8 text-center text-xs"
        role="img"
        aria-label={`${alt} could not be loaded`}
      >
        Image unavailable
      </div>
    );
  }

  return (
    <div
      className={`sc-media-frame relative overflow-hidden rounded-[4px] ${
        isLoaded ? "bg-[#eae8df]" : "sc-loading-surface"
      }`}
      style={
        hasDimensions
          ? { aspectRatio: `${width} / ${height}` }
          : !isLoaded
            ? { aspectRatio: "4 / 3" }
            : undefined
      }
    >
      <Image
        src={src}
        alt={alt}
        width={hasDimensions ? width : 4}
        height={hasDimensions ? height : 3}
        unoptimized
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        sizes={sizes}
        onLoad={(event) => {
          setIsLoaded(true);
          if (onNaturalDimensions && !hasDimensions) {
            const img = event.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              onNaturalDimensions(img.naturalWidth, img.naturalHeight);
            }
          }
        }}
        onError={() => {
          setHasError(true);
          onError();
        }}
        className="sc-photo-in relative z-[1] block h-auto w-full transition-transform duration-500 ease-out motion-reduce:transition-none sm:group-hover:scale-[1.022]"
      />
    </div>
  );
}
