"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import {
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Images,
  LayoutGrid,
  Maximize2,
  Users,
} from "lucide-react";
import {
  getShowcasePhoto,
  SHOWCASE_ACTIVITY,
  SHOWCASE_CIRCLES,
  SHOWCASE_PHOTOS,
} from "@/features/landing/showcase-data";
import styles from "@/features/landing/landing.module.css";

type PreviewTab = "dashboard" | "gallery" | "lightbox";
type SortOrder = "custom" | "recent";

const PREVIEW_TABS: { id: PreviewTab; label: string; shortLabel: string }[] = [
  { id: "dashboard", label: "Orbital Dashboard", shortLabel: "Dashboard" },
  { id: "gallery", label: "Masonry Journal", shortLabel: "Journal" },
  { id: "lightbox", label: "Lightbox Viewer", shortLabel: "Lightbox" },
];

export function ProductExperienceShowcase() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const [activeTab, setActiveTab] = useState<PreviewTab>("dashboard");
  const [sortOrder, setSortOrder] = useState<SortOrder>("custom");
  const [lightboxIndex, setLightboxIndex] = useState(0);

  // Also support Left/Right arrow keys when inside the lightbox tab.
  useEffect(() => {
    if (activeTab !== "lightbox") return;
    function onKey(event: globalThis.KeyboardEvent) {
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('[role="tablist"]')
      ) {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setLightboxIndex(
          (i) => (i - 1 + SHOWCASE_PHOTOS.length) % SHOWCASE_PHOTOS.length,
        );
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setLightboxIndex((i) => (i + 1) % SHOWCASE_PHOTOS.length);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeTab]);

  // Progressive scroll-linked perspective settle (flat/static under reduced motion).
  useEffect(() => {
    const container = containerRef.current;
    const frame = frameRef.current;
    if (!container || !frame || typeof window === "undefined") return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) {
      frame.style.transform = "none";
      return;
    }

    let rafId = 0;

    function updatePerspective() {
      if (!container || !frame) return;
      // Skip 3D perspective tilt on mobile viewports so tilted bottom edges
      // never project beyond the viewport width or blur small text.
      if (window.innerWidth < 768) {
        frame.style.transform = "none";
        return;
      }
      const rect = container.getBoundingClientRect();
      const viewportH = window.innerHeight || 900;
      // 0 when top enters bottom of viewport, 1 once comfortably centered.
      const raw = (viewportH - rect.top) / (viewportH * 0.72);
      const progress = Math.max(0, Math.min(1, raw));
      const rotateX = (1 - progress) * 10;
      const scale = 0.96 + progress * 0.04;
      const translateY = (1 - progress) * 14;

      frame.style.transform = `perspective(1400px) rotateX(${rotateX.toFixed(2)}deg) scale(${scale.toFixed(4)}) translateY(${translateY.toFixed(1)}px)`;
    }

    function onScroll() {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(updatePerspective);
    }

    updatePerspective();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const orderedPhotos = [...SHOWCASE_PHOTOS].sort((a, b) =>
    sortOrder === "custom"
      ? a.customOrder - b.customOrder
      : a.recentOrder - b.recentOrder,
  );

  // Pack mobile showcase photos into two balanced columns by estimated height
  // so landscape cards never leave empty vertical gaps beside a portrait card.
  const mobileColumns: [typeof orderedPhotos, typeof orderedPhotos] = [[], []];
  const mobileColumnHeights: [number, number] = [0, 0];
  for (const photo of orderedPhotos) {
    const colIndex = mobileColumnHeights[0] <= mobileColumnHeights[1] ? 0 : 1;
    mobileColumns[colIndex].push(photo);
    mobileColumnHeights[colIndex] += photo.aspect === "portrait" ? 1.56 : 0.98;
  }

  const activeLightboxPhoto = orderedPhotos[lightboxIndex] ?? orderedPhotos[0];

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex = index;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % PREVIEW_TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + PREVIEW_TABS.length) % PREVIEW_TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = PREVIEW_TABS.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    setActiveTab(PREVIEW_TABS[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  }

  function openPhotoInLightbox(photoId: string) {
    const idx = orderedPhotos.findIndex((p) => p.id === photoId);
    setLightboxIndex(idx >= 0 ? idx : 0);
    setActiveTab("lightbox");
  }

  return (
    <section
      id="inside-snapcircle"
      ref={containerRef}
      aria-labelledby="showcase-heading"
      className={`${styles.linenBand} border-line/85 scroll-mt-16 border-y py-14 sm:py-18 lg:py-22`}
    >
      <div className="sc-shell">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            id="showcase-heading"
            className="font-display text-ink text-[38px] leading-[1.0] tracking-[-0.02em] text-balance sm:text-[50px] lg:text-[56px]"
          >
            Built for memories,{" "}
            <span className="text-olive italic">not feeds.</span>
          </h2>
          <p className="text-soft-ink mx-auto mt-3.5 max-w-[54ch] text-sm leading-6 sm:text-[15px]">
            Explore an interactive preview using sample photographs. Switch
            views to see how circles, galleries, and original downloads fit
            together.
          </p>

          {/* Accessible segmented preview switcher */}
          <div
            role="tablist"
            aria-label="SnapCircle product preview views"
            className="border-line/90 mt-7 inline-flex max-w-full flex-nowrap gap-0.5 overflow-x-auto rounded-full border bg-[#fffefa]/90 p-1 shadow-[0_8px_24px_-18px_rgba(37,39,34,0.22)] sm:gap-1"
          >
            {PREVIEW_TABS.map((tab, idx) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`preview-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`preview-panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, idx)}
                  className={`focus-visible:ring-olive/40 min-h-11 shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 sm:min-h-9 sm:px-4 sm:text-[13px] ${
                    selected
                      ? "bg-ink text-[#fffefa] shadow-xs"
                      : "text-soft-ink hover:text-ink"
                  }`}
                >
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scroll-perspective browser frame */}
        <div className="mx-auto mt-8 max-w-[1120px] sm:mt-10">
          <div
            ref={frameRef}
            className={`${styles.scrollFrame} border-line overflow-hidden rounded-[14px] border bg-[#fffefa] shadow-[0_32px_70px_-34px_rgba(37,39,34,0.34)]`}
          >
            {/* Subtle app chrome bar */}
            <div className="border-line/80 flex h-10 items-center justify-between gap-3 border-b bg-[#f5f3ec] px-4">
              <div className="flex items-center gap-2">
                <span className="flex gap-1.5" aria-hidden="true">
                  <span className="size-2.5 rounded-full bg-[#d9d4c7]" />
                  <span className="size-2.5 rounded-full bg-[#d9d4c7]" />
                  <span className="size-2.5 rounded-full bg-[#d9d4c7]" />
                </span>
                <span className="text-soft-ink ml-2 inline-flex items-center gap-1.5 text-[11px] font-medium">
                  <Circle
                    aria-hidden="true"
                    className="text-ink size-2.5"
                    strokeWidth={2.5}
                  />
                  snapcircle · sample circle
                </span>
              </div>
              <span className="hidden rounded-full border border-[#e4cfc2] bg-[#f3e6de]/80 px-2.5 py-0.5 text-[10px] font-medium text-[#964e32] sm:inline-block">
                Interactive preview
              </span>
            </div>

            {/* Tab 1: Orbital Dashboard Preview */}
            <div
              role="tabpanel"
              id="preview-panel-dashboard"
              aria-labelledby="preview-tab-dashboard"
              hidden={activeTab !== "dashboard"}
              className="bg-canvas md:min-h-[468px]"
            >
              <div className="grid h-full md:min-h-[468px] lg:grid-cols-[204px_minmax(0,1fr)_236px]">
                {/* Mini sidebar */}
                <div className="border-line/70 hidden flex-col border-r bg-[#f1f0e9] p-4 lg:flex">
                  <p className="text-ink/60 px-2 text-[10.5px] font-semibold tracking-[0.08em] uppercase">
                    Workspace
                  </p>
                  <div className="mt-2.5 space-y-1 text-[12.5px] font-medium">
                    <div className="flex items-center gap-2 rounded-lg border border-[#e4cfc2] bg-[#f3e6de] px-2.5 py-2 text-[#964e32]">
                      <LayoutGrid aria-hidden="true" className="size-3.5" />
                      Dashboard
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("gallery")}
                      className="text-ink/85 hover:text-ink flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-white/60"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Images
                          aria-hidden="true"
                          className="text-soft-ink size-3.5"
                        />
                        Your circles
                      </span>
                      <span className="text-soft-ink text-[11px] tabular-nums">
                        3
                      </span>
                    </button>
                  </div>
                  <p className="text-ink/60 mt-5 px-2 text-[10.5px] font-semibold tracking-[0.08em] uppercase">
                    Circles
                  </p>
                  <ul className="mt-2 space-y-1 text-[12px]">
                    {SHOWCASE_CIRCLES.map((circle) => (
                      <li key={circle.id}>
                        <button
                          type="button"
                          onClick={() => setActiveTab("gallery")}
                          className="text-ink/85 hover:text-ink flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/60"
                        >
                          <span className="bg-olive/15 text-olive grid size-5.5 shrink-0 place-items-center rounded-full text-[11px] font-semibold">
                            {circle.name.slice(0, 1)}
                          </span>
                          <span className="truncate font-medium">
                            {circle.name}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Mini center workspace */}
                <div className="p-4 sm:p-6">
                  <div className="border-line/90 flex items-center justify-between gap-4 rounded-xl border bg-[#fffefa] p-4 sm:p-5">
                    <div className="min-w-0">
                      <p className="font-display text-ink text-[28px] leading-none sm:text-[34px]">
                        Welcome back, Butool.
                      </p>
                      <p className="text-soft-ink mt-1.5 text-xs sm:text-[13px]">
                        3 sample circles · 73 original-quality memories
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab("gallery")}
                        className="bg-ink focus-visible:ring-olive/40 mt-3.5 inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-medium text-[#fffefa] transition-colors outline-none hover:bg-[#363932] focus-visible:ring-2 sm:h-8.5 sm:px-3.5"
                      >
                        Open Coastal Weekend
                      </button>
                    </div>

                    {/* Faithful miniature orbital hero ring */}
                    <div
                      aria-hidden="true"
                      className="relative hidden size-28 shrink-0 items-center justify-center sm:flex"
                    >
                      <span className="absolute inset-1 rounded-full border border-[#e4cfc2]" />
                      <span className="absolute inset-3.5 rounded-full border border-dashed border-[#c9cdc0]" />
                      <div className="relative z-10 flex size-14 flex-col items-center justify-center rounded-full border border-[#e4cfc2] bg-[#fffefa] shadow-xs">
                        <span className="font-display text-ink text-[22px] leading-none">
                          3
                        </span>
                        <span className="text-soft-ink text-[8px] font-semibold tracking-[0.06em] uppercase">
                          Circles
                        </span>
                      </div>
                      <span className="border-line/90 absolute top-1 left-2 size-7 -rotate-6 overflow-hidden rounded-[3px] border bg-[#fffefa] p-0.5 shadow-xs">
                        <span className="relative block h-full w-full overflow-hidden rounded-[2px]">
                          <Image
                            src={SHOWCASE_PHOTOS[0].src}
                            alt=""
                            fill
                            sizes="28px"
                            className="object-cover"
                          />
                        </span>
                      </span>
                      <span className="border-line/90 absolute right-1 bottom-2 size-7 rotate-6 overflow-hidden rounded-[3px] border bg-[#fffefa] p-0.5 shadow-xs">
                        <span className="relative block h-full w-full overflow-hidden rounded-[2px]">
                          <Image
                            src={SHOWCASE_PHOTOS[1].src}
                            alt=""
                            fill
                            sizes="28px"
                            className="object-cover"
                          />
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3.5 sm:grid-cols-3">
                    {SHOWCASE_CIRCLES.map((circle) => {
                      const main = getShowcasePhoto(circle.coverIds[0]);
                      const sub = getShowcasePhoto(
                        circle.coverIds[1] ?? circle.coverIds[0],
                      );
                      return (
                        <button
                          key={circle.id}
                          type="button"
                          onClick={() => setActiveTab("gallery")}
                          className="group border-line/90 focus-visible:ring-olive/40 cursor-pointer overflow-hidden rounded-xl border bg-[#fffefa] text-left transition-[transform,border-color,box-shadow] duration-200 outline-none hover:-translate-y-0.5 hover:border-[#cfc9bd] hover:shadow-[0_14px_26px_-18px_rgba(37,39,34,0.28)] focus-visible:ring-2 motion-reduce:transition-none"
                        >
                          <div className="grid aspect-[4/3] grid-cols-[1.35fr_1fr] gap-[2px] bg-[#f7f6f1]">
                            <div className="relative overflow-hidden">
                              <Image
                                src={main.src}
                                alt={main.alt}
                                fill
                                sizes="(min-width: 1024px) 220px, 50vw"
                                className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
                              />
                            </div>
                            <div className="relative overflow-hidden">
                              <Image
                                src={sub.src}
                                alt=""
                                fill
                                sizes="(min-width: 1024px) 140px, 33vw"
                                className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
                              />
                            </div>
                          </div>
                          <div className="p-3.5">
                            <p className="text-ink/60 text-[10px] font-semibold tracking-[0.06em] uppercase">
                              {circle.role === "Owned" ? "Owned" : "Joined"}
                            </p>
                            <p className="font-display text-ink mt-0.5 truncate text-[22px] leading-tight">
                              {circle.name}
                            </p>
                            <p className="text-soft-ink mt-1.5 flex items-center gap-3 text-[11.5px] tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <Users
                                  aria-hidden="true"
                                  className="size-3.5"
                                />
                                {circle.members}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Images
                                  aria-hidden="true"
                                  className="size-3.5"
                                />
                                {circle.memories}
                              </span>
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Mini activity rail */}
                <div className="border-line/70 hidden border-l bg-[#faf9f4] p-4 lg:block">
                  <p className="font-display text-ink text-[21px] leading-none">
                    Recent activity
                  </p>
                  <ul className="divide-line/70 mt-3 divide-y">
                    {SHOWCASE_ACTIVITY.map((entry) => (
                      <li key={entry.id} className="py-3 text-[12px]">
                        <p className="text-ink/75 leading-4.5">
                          <span className="text-ink font-medium">
                            {entry.actor}
                          </span>{" "}
                          {entry.action}{" "}
                          <span className="text-ink font-medium">
                            {entry.circle}
                          </span>
                        </p>
                        <p className="text-soft-ink mt-1 text-[11px] tabular-nums">
                          {entry.when}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* Tab 2: Masonry Journal Preview */}
            <div
              role="tabpanel"
              id="preview-panel-gallery"
              aria-labelledby="preview-tab-gallery"
              hidden={activeTab !== "gallery"}
              className="bg-canvas p-4 sm:p-6 md:min-h-[468px]"
            >
              <div className="border-line/80 mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                <div>
                  <p className="font-display text-ink text-[26px] leading-none sm:text-[30px]">
                    Coastal Weekend
                  </p>
                  <p className="text-soft-ink mt-1 text-xs">
                    5 sample memories · Click any photo to open lightbox
                  </p>
                </div>
                <div
                  role="group"
                  aria-label="Sample gallery order"
                  className="border-line inline-flex rounded-full border bg-[#f1f0e8] p-0.5 text-xs"
                >
                  {(["custom", "recent"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={sortOrder === mode}
                      onClick={() => setSortOrder(mode)}
                      className={`focus-visible:ring-olive/40 min-h-10 cursor-pointer rounded-full px-3.5 py-1 font-medium capitalize transition-colors outline-none focus-visible:ring-2 sm:min-h-8 sm:px-3 ${
                        sortOrder === mode
                          ? "text-ink bg-[#fffefa] shadow-xs"
                          : "text-soft-ink hover:text-ink"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mobile balanced two-column masonry (zero row-span gaps or orphan card) */}
              <div className="grid grid-cols-2 items-start gap-3 md:hidden">
                {mobileColumns.map((column, colIdx) => (
                  <div
                    key={`mobile-col-${colIdx}`}
                    className="flex min-w-0 flex-col gap-3"
                  >
                    {column.map((photo) => {
                      const isPortrait = photo.aspect === "portrait";
                      return (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => openPhotoInLightbox(photo.id)}
                          aria-label={`Open ${photo.title} in lightbox preview`}
                          className="group focus-visible:ring-olive/50 flex w-full cursor-pointer flex-col text-left outline-none focus-visible:ring-2"
                        >
                          <div
                            className={`relative w-full overflow-hidden rounded-[5px] bg-[#e2dfd5] ${
                              isPortrait ? "aspect-[3/4]" : "aspect-[4/3]"
                            }`}
                          >
                            <Image
                              src={photo.src}
                              alt={photo.alt}
                              fill
                              sizes="46vw"
                              className="object-cover transition-transform duration-500 ease-out group-active:scale-[0.98] motion-reduce:transition-none"
                            />
                          </div>
                          <p className="text-ink mt-1.5 truncate text-xs font-medium">
                            {photo.title}
                          </p>
                          <p className="text-soft-ink truncate text-[11px]">
                            {photo.photographer} · {photo.dateLabel}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>

              {/* Tablet & Desktop journal grid (preserved) */}
              <div className="hidden gap-3.5 md:grid md:grid-flow-dense md:grid-cols-[minmax(0,0.88fr)_minmax(0,1fr)_minmax(0,1fr)] md:grid-rows-2">
                {orderedPhotos.map((photo) => {
                  const isPortrait = photo.aspect === "portrait";
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => openPhotoInLightbox(photo.id)}
                      aria-label={`Open ${photo.title} in lightbox preview`}
                      className={`group focus-visible:ring-olive/50 flex cursor-pointer flex-col text-left outline-none focus-visible:ring-2 ${
                        isPortrait ? "md:row-span-2" : ""
                      }`}
                    >
                      <div
                        className={`relative w-full overflow-hidden rounded-[5px] bg-[#e2dfd5] ${
                          isPortrait
                            ? "aspect-[3/4] md:aspect-auto md:flex-1"
                            : "aspect-[4/3]"
                        }`}
                      >
                        <Image
                          src={photo.src}
                          alt={photo.alt}
                          fill
                          sizes="(min-width: 1024px) 340px, 46vw"
                          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute right-2 bottom-2 grid size-7 place-items-center rounded-full bg-black/50 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
                        >
                          <Maximize2 className="size-3.5" />
                        </span>
                      </div>
                      <p className="text-ink mt-1.5 truncate text-xs font-medium">
                        {photo.title}
                      </p>
                      <p className="text-soft-ink text-[11px]">
                        {photo.photographer} · {photo.dateLabel}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tab 3: Darkroom Lightbox Preview */}
            <div
              role="tabpanel"
              id="preview-panel-lightbox"
              aria-labelledby="preview-tab-lightbox"
              hidden={activeTab !== "lightbox"}
              className="bg-[#1b1c18] p-4 text-[#f7f6f1] sm:p-6 md:min-h-[468px]"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#fffefa]">
                    {activeLightboxPhoto.title}
                  </p>
                  <p className="text-[#c5c3b9]">
                    {activeLightboxPhoto.photographer} ·{" "}
                    {activeLightboxPhoto.dateLabel} · {lightboxIndex + 1} of{" "}
                    {orderedPhotos.length}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] text-[#f7f6f1]">
                  <Download aria-hidden="true" className="size-3" />
                  Original · {activeLightboxPhoto.resolution} ·{" "}
                  {activeLightboxPhoto.fileSize}
                </span>
              </div>

              <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-lg bg-[#141512] md:aspect-auto md:h-[322px]">
                <Image
                  src={activeLightboxPhoto.src}
                  alt={activeLightboxPhoto.alt}
                  fill
                  sizes="(min-width: 1024px) 1020px, 92vw"
                  className="object-contain p-2 sm:p-4"
                />

                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex(
                      (i) =>
                        (i - 1 + orderedPhotos.length) % orderedPhotos.length,
                    )
                  }
                  aria-label="Previous sample photo"
                  className="absolute left-2 grid size-11 cursor-pointer place-items-center rounded-full border border-white/20 bg-black/55 text-white transition-colors hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none sm:left-3 sm:size-9"
                >
                  <ChevronLeft aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((i) => (i + 1) % orderedPhotos.length)
                  }
                  aria-label="Next sample photo"
                  className="absolute right-2 grid size-11 cursor-pointer place-items-center rounded-full border border-white/20 bg-black/55 text-white transition-colors hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none sm:right-3 sm:size-9"
                >
                  <ChevronRight aria-hidden="true" className="size-4" />
                </button>
              </div>

              <div className="mt-3 flex justify-center gap-2 overflow-x-auto pb-1">
                {orderedPhotos.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    aria-label={`View ${photo.title}`}
                    aria-pressed={idx === lightboxIndex}
                    className={`relative h-12 w-16 shrink-0 cursor-pointer overflow-hidden rounded-[4px] border transition-opacity outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                      idx === lightboxIndex
                        ? "border-[#e4cfc2] opacity-100"
                        : "border-transparent opacity-55 hover:opacity-85"
                    }`}
                  >
                    <Image
                      src={photo.src}
                      alt=""
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
