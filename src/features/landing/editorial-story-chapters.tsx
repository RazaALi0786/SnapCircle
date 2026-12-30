"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Check, Copy, Images, Link2, LockKeyhole } from "lucide-react";
import { SHOWCASE_PHOTOS } from "@/features/landing/showcase-data";
import styles from "@/features/landing/landing.module.css";

type StoryChapter = {
  id: string;
  title: string;
  summary: string;
  detail: string;
};

const CHAPTERS: StoryChapter[] = [
  {
    id: "invite",
    title: "Invite only your people.",
    summary:
      "Share a private expiring link with the friends or family who were actually there.",
    detail:
      "Choose 24 hours, 7 days, or 30 days—and revoke any link immediately. No public profiles, no discovery algorithms, no strangers.",
  },
  {
    id: "originals",
    title: "Original files, untouched.",
    summary:
      "Every photograph and video is preserved at full resolution, separate from fast browsing previews.",
    detail:
      "Browse quickly on mobile while keeping every camera original ready for clean full-quality downloads whenever you want to print or keep it.",
  },
  {
    id: "together",
    title: "One journal, every perspective.",
    summary:
      "Stop chasing half-compressed photos across group chats after the trip ends.",
    detail:
      "Every member adds directly to one shared masonry journal, arranged chronologically or reordered by the circle owner.",
  },
];

export function EditorialStoryChapters() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedDemo, setCopiedDemo] = useState(false);
  const blockRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const nodes = blockRefs.current.filter(Boolean) as HTMLDivElement[];
    if (nodes.length === 0 || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-chapter-index"));
            if (Number.isInteger(idx)) {
              setActiveIndex(idx);
            }
          }
        }
      },
      { rootMargin: "-30% 0px -45% 0px", threshold: 0.1 },
    );

    for (const node of nodes) observer.observe(node);
    return () => observer.disconnect();
  }, []);

  function renderArtifact(index: number) {
    if (index === 0) {
      return (
        <div
          key="artifact-invite"
          className={`${styles.storyArtifact} border-line/90 rounded-2xl border bg-[#fffefa] p-5 shadow-[0_24px_56px_-34px_rgba(37,39,34,0.3)] sm:p-7`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-medium text-[#964e32]">
              <LockKeyhole aria-hidden="true" className="size-3.5" />
              Private invitation
            </span>
            <span className="border-line bg-canvas text-soft-ink rounded-full border px-2.5 py-0.5 text-[11px]">
              Expires in 7 days
            </span>
          </div>

          <div className="mt-5 grid grid-cols-[1.2fr_1fr] gap-2.5">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[6px] bg-[#e2dfd5]">
              <Image
                src={SHOWCASE_PHOTOS[0].src}
                alt={SHOWCASE_PHOTOS[0].alt}
                fill
                sizes="(min-width: 1024px) 280px, 50vw"
                className="object-cover"
              />
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-[6px] bg-[#e2dfd5]">
              <Image
                src={SHOWCASE_PHOTOS[2].src}
                alt={SHOWCASE_PHOTOS[2].alt}
                fill
                sizes="(min-width: 1024px) 220px, 40vw"
                className="object-cover"
              />
            </div>
          </div>

          <div className="border-line/80 mt-5 flex items-center gap-2 rounded-lg border bg-[#f7f6f1] px-3 py-2.5">
            <Link2
              aria-hidden="true"
              className="text-soft-ink size-4 shrink-0"
            />
            <span className="text-ink min-w-0 flex-1 truncate text-[11px] tabular-nums">
              snapcircle.app/join/coastal-weekend-sample
            </span>
            <button
              type="button"
              onClick={() => {
                setCopiedDemo(true);
                window.setTimeout(() => setCopiedDemo(false), 1800);
              }}
              aria-label="Preview copy invitation action"
              className="border-line text-ink hover:border-olive/40 focus-visible:ring-olive/40 inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border bg-[#fffefa] px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 sm:h-8 sm:text-[11px]"
            >
              {copiedDemo ? (
                <>
                  <Check aria-hidden="true" className="text-olive size-3.5" />
                  Sample copied
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="size-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
          <p className="sr-only" role="status">
            {copiedDemo ? "Sample invite preview copied" : ""}
          </p>
        </div>
      );
    }

    if (index === 1) {
      const photo = SHOWCASE_PHOTOS[1];
      return (
        <div
          key="artifact-originals"
          className={`${styles.storyArtifact} border-line/90 relative rounded-2xl border bg-[#fffefa] p-5 shadow-[0_24px_56px_-34px_rgba(37,39,34,0.3)] sm:p-7`}
        >
          <div className="grid items-center gap-5 sm:grid-cols-[1fr_170px]">
            <figure className="border-line/90 rounded-[6px] border bg-[#f7f6f1] p-2 shadow-[0_14px_28px_-18px_rgba(37,39,34,0.28)]">
              <div className="relative aspect-[3/4] overflow-hidden rounded-[3px] bg-[#e2dfd5]">
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  sizes="(min-width: 1024px) 280px, 60vw"
                  className="object-cover"
                />
              </div>
              <figcaption className="text-soft-ink flex items-center justify-between pt-2 text-[10.5px] tabular-nums">
                <span>{photo.resolution}</span>
                <span>{photo.fileSize}</span>
              </figcaption>
            </figure>

            <div className="space-y-3 text-xs">
              <div className="border-line/80 rounded-xl border bg-[#f7f6f1] p-3.5">
                <p className="text-ink font-medium">Original kept</p>
                <p className="text-soft-ink mt-1 leading-5">
                  Full camera resolution stored privately for downloads.
                </p>
              </div>
              <div className="rounded-xl border border-[#e4cfc2] bg-[#f3e6de]/65 p-3.5">
                <p className="font-medium text-[#964e32]">Fast preview</p>
                <p className="text-soft-ink mt-1 leading-5">
                  Lightweight thumbnails keep mobile scrolling responsive.
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        key="artifact-together"
        className={`${styles.storyArtifact} border-line/90 rounded-2xl border bg-[#fffefa] p-5 shadow-[0_24px_56px_-34px_rgba(37,39,34,0.3)] sm:p-7`}
      >
        <div className="relative mx-auto h-[300px] max-w-[460px] sm:h-[348px]">
          <div className="border-line/90 absolute top-8 left-0 w-[62%] -rotate-6 overflow-hidden rounded-[6px] border bg-[#fffefa] p-1.5 shadow-[0_16px_34px_-16px_rgba(37,39,34,0.3)]">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[3px]">
              <Image
                src={SHOWCASE_PHOTOS[4].src}
                alt={SHOWCASE_PHOTOS[4].alt}
                fill
                sizes="260px"
                className="object-cover"
              />
            </div>
          </div>

          <div className="border-line/90 absolute top-1 right-0 w-[56%] rotate-5 overflow-hidden rounded-[6px] border bg-[#fffefa] p-1.5 shadow-[0_16px_34px_-16px_rgba(37,39,34,0.3)]">
            <div className="relative aspect-[3/4] overflow-hidden rounded-[3px]">
              <Image
                src={SHOWCASE_PHOTOS[1].src}
                alt={SHOWCASE_PHOTOS[1].alt}
                fill
                sizes="240px"
                className="object-cover"
              />
            </div>
          </div>

          <div className="border-line/95 absolute bottom-0 left-1/2 w-[62%] -translate-x-1/2 -rotate-1 overflow-hidden rounded-[6px] border bg-[#fffefa] p-1.5 shadow-[0_22px_44px_-18px_rgba(37,39,34,0.36)]">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[3px]">
              <Image
                src={SHOWCASE_PHOTOS[3].src}
                alt={SHOWCASE_PHOTOS[3].alt}
                fill
                sizes="270px"
                className="object-cover"
              />
            </div>
          </div>
        </div>

        <p className="text-soft-ink mt-4 flex items-center justify-center gap-2 text-xs">
          <Images aria-hidden="true" className="text-olive size-3.5" />
          Four cameras, one calm sequence.
        </p>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="story-heading"
      className="sc-shell py-10 sm:py-14 lg:py-16"
    >
      <div className="max-w-xl">
        <h2
          id="story-heading"
          className="font-display text-ink text-[34px] leading-[1.08] tracking-[-0.018em] text-balance sm:text-[42px]"
        >
          Every roll deserves a quiet place to land.
        </h2>
      </div>

      {/* Desktop sticky narrative + evolving artifact */}
      <div className="mt-7 hidden items-center gap-10 lg:grid lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] xl:gap-14">
        <div className="space-y-2">
          {CHAPTERS.map((chapter, idx) => {
            const isActive = idx === activeIndex;
            return (
              <div
                key={chapter.id}
                ref={(node) => {
                  blockRefs.current[idx] = node;
                }}
                data-chapter-index={idx}
                className="py-2"
              >
                <button
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-pressed={isActive}
                  className={`focus-visible:ring-olive/40 block w-full cursor-pointer border-l-2 py-1 pl-5 text-left transition-colors outline-none focus-visible:rounded-r-md focus-visible:ring-2 ${
                    isActive
                      ? "border-[#b86646]"
                      : "border-line hover:border-[#c9c3b6]"
                  }`}
                >
                  <h3
                    className={`font-display text-[26px] leading-[1.14] transition-colors sm:text-[28px] ${
                      isActive ? "text-ink" : "text-ink/75"
                    }`}
                  >
                    {chapter.title}
                  </h3>
                  <p
                    className={`mt-1.5 max-w-[44ch] text-sm leading-6 transition-colors ${
                      isActive ? "text-ink/85" : "text-soft-ink"
                    }`}
                  >
                    {chapter.summary}
                  </p>
                  {isActive && (
                    <p className="text-soft-ink mt-1.5 max-w-[44ch] text-[13px] leading-5.5">
                      {chapter.detail}
                    </p>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div className="lg:sticky lg:top-24">{renderArtifact(activeIndex)}</div>
      </div>

      {/* Mobile & tablet compact paired sequence */}
      <div className="mt-7 space-y-8 lg:hidden">
        {CHAPTERS.map((chapter, idx) => (
          <div key={chapter.id} className="space-y-4">
            <div className="space-y-1.5">
              <h3 className="font-display text-ink text-[26px] leading-[1.12]">
                {chapter.title}
              </h3>
              <p className="text-soft-ink max-w-[52ch] text-sm leading-6">
                {chapter.summary}
              </p>
            </div>
            {renderArtifact(idx)}
          </div>
        ))}
      </div>
    </section>
  );
}
