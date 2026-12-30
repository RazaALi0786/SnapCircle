"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  LockKeyhole,
  Pause,
  Play,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  SHOWCASE_PHOTOS,
  type ShowcasePhoto,
} from "@/features/landing/showcase-data";
import styles from "@/features/landing/landing.module.css";

type OrbitSlot = {
  photoIndex: number;
  startAngle: string;
  orbit: "primary" | "secondary";
  duration: string;
  sizeClass: string;
  tiltClass: string;
  hideOnSmall?: boolean;
};

const ORBIT_SLOTS: OrbitSlot[] = [
  {
    photoIndex: 0,
    startAngle: "-148deg",
    orbit: "primary",
    duration: "56s",
    sizeClass:
      "h-[56px] w-[74px] min-[390px]:h-[64px] min-[390px]:w-[84px] sm:h-[88px] sm:w-[116px] lg:h-[112px] lg:w-[148px] xl:h-[126px] xl:w-[168px]",
    tiltClass: "-rotate-[5deg]",
  },
  {
    photoIndex: 1,
    startAngle: "-32deg",
    orbit: "primary",
    duration: "56s",
    sizeClass:
      "h-[70px] w-[54px] min-[390px]:h-[80px] min-[390px]:w-[62px] sm:h-[112px] sm:w-[84px] lg:h-[140px] lg:w-[106px] xl:h-[158px] xl:w-[120px]",
    tiltClass: "rotate-[5deg]",
  },
  {
    photoIndex: 2,
    startAngle: "90deg",
    orbit: "primary",
    duration: "56s",
    sizeClass:
      "h-[54px] w-[72px] min-[390px]:h-[60px] min-[390px]:w-[80px] sm:h-[86px] sm:w-[114px] lg:h-[108px] lg:w-[144px] xl:h-[120px] xl:w-[160px]",
    tiltClass: "-rotate-[3deg]",
  },
  {
    photoIndex: 3,
    startAngle: "28deg",
    orbit: "secondary",
    duration: "72s",
    sizeClass:
      "h-[66px] w-[88px] sm:h-[78px] sm:w-[104px] lg:h-[94px] lg:w-[124px] xl:h-[100px] xl:w-[132px]",
    tiltClass: "rotate-[6deg]",
    hideOnSmall: true,
  },
  {
    photoIndex: 4,
    startAngle: "152deg",
    orbit: "secondary",
    duration: "72s",
    sizeClass:
      "h-[66px] w-[88px] sm:h-[78px] sm:w-[104px] lg:h-[94px] lg:w-[124px] xl:h-[100px] xl:w-[132px]",
    tiltClass: "-rotate-[6deg]",
    hideOnSmall: true,
  },
];

export function OrbitalShowcaseHero() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const planeRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState<string>(SHOWCASE_PHOTOS[0].id);
  const [isPaused, setIsPaused] = useState(false);

  const selectedPhoto: ShowcasePhoto =
    SHOWCASE_PHOTOS.find((photo) => photo.id === selectedId) ??
    SHOWCASE_PHOTOS[0];

  useEffect(() => {
    const stage = stageRef.current;
    const plane = planeRef.current;
    if (!stage || !plane || typeof window === "undefined") return;

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!finePointer.matches || reducedMotion.matches) return;

    let rafId = 0;

    function applyTilt(rotateX: number, rotateY: number) {
      if (!plane) return;
      plane.style.transform = `rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;
    }

    function handleMove(event: PointerEvent) {
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => applyTilt(-ny * 6, nx * 8));
    }

    function handleLeave() {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => applyTilt(0, 0));
    }

    stage.addEventListener("pointermove", handleMove);
    stage.addEventListener("pointerleave", handleLeave);
    return () => {
      window.cancelAnimationFrame(rafId);
      stage.removeEventListener("pointermove", handleMove);
      stage.removeEventListener("pointerleave", handleLeave);
    };
  }, []);

  return (
    <section
      aria-labelledby="landing-hero-heading"
      className="relative overflow-x-clip"
    >
      <div className="sc-shell grid items-center gap-7 pt-6 pb-9 sm:gap-8 sm:pt-8 sm:pb-11 md:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] md:gap-6 md:py-9 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:gap-10 lg:py-10 xl:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]">
        {/* Left editorial typography */}
        <div className="sc-fade-up relative z-10 max-w-[490px]">
          <h1
            id="landing-hero-heading"
            className="font-display text-ink text-[40px] leading-[1.04] tracking-[-0.02em] text-balance min-[360px]:text-[44px] min-[860px]:text-[52px] sm:text-[56px] md:text-[44px] lg:text-[56px] xl:text-[70px]"
          >
            The good days,
            <br />
            kept <span className="text-olive">together.</span>
          </h1>

          <p className="text-soft-ink mt-3.5 max-w-[38ch] text-[15px] leading-[1.6] sm:mt-6 sm:text-[16px] sm:leading-[1.64]">
            A private home for the photos and videos you make with your favorite
            people. Every camera, every original file, orbiting one shared
            journal.
          </p>

          <div className="mt-5 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-2.5">
            <Link
              href="/signup"
              className={buttonVariants({
                size: "lg",
                className:
                  "group bg-ink focus-visible:ring-olive/40 h-12 w-full rounded-full px-6 text-[14px] font-medium whitespace-nowrap text-[#fffefa] shadow-[0_12px_28px_-16px_rgba(37,39,34,0.48)] transition-[background-color,transform] duration-200 hover:bg-[#363932] focus-visible:ring-3 active:scale-[0.99] motion-reduce:transition-none sm:w-auto",
              })}
            >
              Start your circle
              <ArrowUpRight
                aria-hidden="true"
                className="transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none"
              />
            </Link>
            <a
              href="#inside-snapcircle"
              className="group text-ink hover:text-olive focus-visible:ring-olive/40 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full py-2 text-sm font-medium whitespace-nowrap underline decoration-transparent underline-offset-4 transition-colors outline-none hover:decoration-current/40 focus-visible:ring-2 sm:justify-start"
            >
              <span>See how it works</span>
              <ArrowDownRight
                aria-hidden="true"
                className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:translate-y-0.5 motion-reduce:transition-none"
              />
            </a>
          </div>

          <p className="border-line/80 text-soft-ink mt-4 flex items-center gap-2 border-t pt-3.5 text-xs leading-5 sm:mt-9 sm:pt-4">
            <span
              aria-hidden="true"
              className="size-1.5 shrink-0 rounded-full bg-[#b86646]"
            />
            <span>Invite-only circles · Original quality · No feeds</span>
          </p>
        </div>

        {/* Mobile layered editorial photo collage (calm, tactile, no oversized rotating orbit) */}
        <div className="relative mx-auto w-full max-w-[380px] pt-1 md:hidden">
          <div className="relative h-[228px] w-full min-[360px]:h-[252px]">
            <button
              type="button"
              onClick={() => setSelectedId(SHOWCASE_PHOTOS[1].id)}
              aria-pressed={selectedId === SHOWCASE_PHOTOS[1].id}
              aria-label={`Inspect sample memory: ${SHOWCASE_PHOTOS[1].title}`}
              className={`border-line/95 focus-visible:ring-olive/50 absolute top-5 left-0 z-10 w-[40%] -rotate-6 cursor-pointer overflow-hidden rounded-[6px] border bg-[#fffefa] p-1 shadow-[0_14px_26px_-16px_rgba(37,39,34,0.3)] transition-transform duration-200 outline-none focus-visible:ring-2 active:scale-[0.98] ${
                selectedId === SHOWCASE_PHOTOS[1].id
                  ? "z-30 border-[#b86646]"
                  : ""
              }`}
            >
              <div className="relative aspect-[3/4] overflow-hidden rounded-[3px] bg-[#e2dfd5]">
                <Image
                  src={SHOWCASE_PHOTOS[1].src}
                  alt={SHOWCASE_PHOTOS[1].alt}
                  fill
                  priority
                  sizes="150px"
                  className="object-cover"
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedId(SHOWCASE_PHOTOS[2].id)}
              aria-pressed={selectedId === SHOWCASE_PHOTOS[2].id}
              aria-label={`Inspect sample memory: ${SHOWCASE_PHOTOS[2].title}`}
              className={`border-line/95 focus-visible:ring-olive/50 absolute right-0 bottom-3 z-10 w-[48%] rotate-5 cursor-pointer overflow-hidden rounded-[6px] border bg-[#fffefa] p-1 shadow-[0_14px_26px_-16px_rgba(37,39,34,0.3)] transition-transform duration-200 outline-none focus-visible:ring-2 active:scale-[0.98] ${
                selectedId === SHOWCASE_PHOTOS[2].id
                  ? "z-30 border-[#b86646]"
                  : ""
              }`}
            >
              <div className="relative aspect-[4/3] overflow-hidden rounded-[3px] bg-[#e2dfd5]">
                <Image
                  src={SHOWCASE_PHOTOS[2].src}
                  alt={SHOWCASE_PHOTOS[2].alt}
                  fill
                  sizes="180px"
                  className="object-cover"
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedId(SHOWCASE_PHOTOS[0].id)}
              aria-pressed={selectedId === SHOWCASE_PHOTOS[0].id}
              aria-label={`Inspect sample memory: ${SHOWCASE_PHOTOS[0].title}`}
              className={`border-line/95 focus-visible:ring-olive/50 absolute top-0 left-1/2 z-20 w-[62%] -translate-x-1/2 rotate-1 cursor-pointer overflow-hidden rounded-[6px] border bg-[#fffefa] p-1.5 shadow-[0_20px_36px_-18px_rgba(37,39,34,0.34)] transition-transform duration-200 outline-none focus-visible:ring-2 active:scale-[0.98] ${
                selectedId === SHOWCASE_PHOTOS[0].id ? "border-[#b86646]" : ""
              }`}
            >
              <div className="relative aspect-[4/3] overflow-hidden rounded-[3px] bg-[#e2dfd5]">
                <Image
                  src={SHOWCASE_PHOTOS[0].src}
                  alt={SHOWCASE_PHOTOS[0].alt}
                  fill
                  priority
                  sizes="230px"
                  className="object-cover"
                />
              </div>
            </button>
          </div>

          <div className="border-line/90 mt-2 flex items-center gap-2.5 rounded-full border bg-[#fffefa]/90 px-3 py-1.5 shadow-[0_8px_20px_-16px_rgba(37,39,34,0.22)]">
            <div className="relative size-7 shrink-0 overflow-hidden rounded-[4px] bg-[#e2dfd5]">
              <Image
                src={selectedPhoto.src}
                alt=""
                fill
                sizes="28px"
                className="object-cover"
              />
            </div>
            <p
              aria-live="polite"
              className="text-ink min-w-0 flex-1 truncate text-xs"
            >
              <span className="font-medium">{selectedPhoto.title}</span>
              <span className="text-soft-ink"> · {selectedPhoto.circle}</span>
            </p>
          </div>
        </div>

        {/* Tablet & Desktop living Orbital Chronicle stage (preserved) */}
        <div className="relative mx-auto hidden w-full max-w-[660px] flex-col items-center md:flex">
          {/* Ambient soft warm wash behind orbit */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 size-[240px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f3e6de]/70 blur-3xl sm:size-[420px] lg:size-[520px]"
          />

          <div
            ref={stageRef}
            data-paused={isPaused ? "true" : "false"}
            className={`${styles.orbitStage} relative flex h-[252px] w-full items-center justify-center min-[390px]:h-[288px] sm:h-[388px] lg:h-[468px] xl:h-[516px]`}
          >
            {/* Stationary focal medallion — self-explanatory for first-time visitors */}
            <div className="pointer-events-none relative z-20 flex size-[94px] flex-col items-center justify-center rounded-full border border-[#e4cfc2] bg-[#fffefa] px-2 text-center shadow-[0_20px_44px_-20px_rgba(37,39,34,0.3)] min-[390px]:size-[104px] sm:size-[122px] lg:size-[138px]">
              <LockKeyhole
                aria-hidden="true"
                className="text-olive mb-1 size-3.5 sm:size-4"
                strokeWidth={2}
              />
              <span className="font-display text-ink text-[18px] leading-[1.08] min-[390px]:text-[19px] sm:text-[22px] lg:text-[25px]">
                Your circle
              </span>
              <span className="text-soft-ink mt-1 text-[8.5px] font-semibold tracking-[0.08em] uppercase sm:text-[9.5px]">
                Private · Original
              </span>
              <span className="mt-1.5 h-0.5 w-5 rounded-full bg-[#b86646]/75" />
            </div>

            <div
              ref={planeRef}
              className={`${styles.orbitPlane} pointer-events-none absolute inset-0`}
            >
              {/* Concentric terracotta and olive orbital rings */}
              <div className="absolute inset-0 z-0 flex items-center justify-center">
                <span
                  className={`${styles.orbitRing} block size-[204px] rounded-full border border-[#e4cfc2] min-[390px]:size-[236px] sm:size-[324px] lg:size-[400px] xl:size-[444px]`}
                />
              </div>
              <div className="absolute inset-0 z-0 flex items-center justify-center">
                <span
                  className={`${styles.orbitRingReverse} block size-[156px] rounded-full border border-dashed border-[#c9cdc0] min-[390px]:size-[184px] sm:size-[250px] lg:size-[308px] xl:size-[344px]`}
                />
              </div>
              <div className="absolute inset-0 z-0 flex items-center justify-center">
                <span
                  className="block rounded-full border border-dotted border-[#e4cfc2]/80"
                  style={{
                    width: "calc(var(--orbit-r-primary) * 2)",
                    height: "calc(var(--orbit-r-primary) * 2)",
                  }}
                />
              </div>

              {/* Orbiting museum-mat photo prints */}
              {ORBIT_SLOTS.map((slot, idx) => {
                const photo = SHOWCASE_PHOTOS[slot.photoIndex];
                const isSelected = photo.id === selectedId;
                const isSecondary = slot.orbit === "secondary";

                return (
                  <div
                    key={photo.id}
                    className={`pointer-events-auto absolute top-1/2 left-1/2 ${
                      isSecondary
                        ? `${styles.orbitPlanetCcw} z-[6]`
                        : `${styles.orbitPlanetCw} z-10`
                    } ${slot.hideOnSmall ? "hidden sm:block" : ""}`}
                    style={
                      {
                        "--orbit-start": slot.startAngle,
                        "--orbit-r": isSecondary
                          ? "var(--orbit-r-secondary)"
                          : "var(--orbit-r-primary)",
                        "--orbit-duration": slot.duration,
                      } as React.CSSProperties
                    }
                  >
                    <div className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2">
                      <button
                        type="button"
                        data-selected={isSelected ? "true" : "false"}
                        onClick={() => setSelectedId(photo.id)}
                        onFocus={() => setSelectedId(photo.id)}
                        aria-label={`Inspect sample memory: ${photo.title} from ${photo.circle}`}
                        aria-pressed={isSelected}
                        className={`${styles.plateButton} ${styles.arrive} focus-visible:ring-olive/50 block cursor-pointer rounded-[6px] outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f6f1]`}
                        style={{ animationDelay: `${idx * 55}ms` }}
                      >
                        <div
                          className={`${styles.plateCard} border-line/95 relative overflow-hidden rounded-[6px] border bg-[#fffefa] p-1 sm:p-1.5 ${
                            isSecondary
                              ? "opacity-90 shadow-[0_12px_24px_-16px_rgba(37,39,34,0.22)] hover:opacity-100"
                              : "shadow-[0_22px_42px_-18px_rgba(37,39,34,0.34)]"
                          } ${slot.sizeClass} ${slot.tiltClass}`}
                        >
                          <div className="relative h-full w-full overflow-hidden rounded-[3px] bg-[#e2dfd5]">
                            <Image
                              src={photo.src}
                              alt=""
                              fill
                              priority={idx < 4}
                              sizes="(min-width: 1280px) 150px, (min-width: 640px) 128px, 84px"
                              className="object-cover"
                            />
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive caption bar + WCAG pause control */}
          <div className="border-line/90 relative z-20 mt-2 flex w-full max-w-[440px] items-center justify-between gap-3 rounded-full border bg-[#fffefa]/90 px-3.5 py-2 shadow-[0_10px_24px_-18px_rgba(37,39,34,0.24)] backdrop-blur-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="relative size-8 shrink-0 overflow-hidden rounded-[4px] bg-[#e2dfd5]">
                <Image
                  src={selectedPhoto.src}
                  alt={selectedPhoto.alt}
                  fill
                  sizes="32px"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="text-ink truncate text-xs font-medium">
                  {selectedPhoto.title}
                </p>
                <p className="text-soft-ink truncate text-[11px]">
                  {selectedPhoto.circle} · Sample by{" "}
                  {selectedPhoto.photographer}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsPaused((current) => !current)}
              aria-pressed={isPaused}
              aria-label={isPaused ? "Resume photo orbit" : "Pause photo orbit"}
              className="border-line text-soft-ink hover:text-ink hover:border-olive/40 focus-visible:ring-olive/40 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border bg-[#f7f6f1] transition-colors outline-none focus-visible:ring-2"
            >
              {isPaused ? (
                <Play aria-hidden="true" className="size-3.5 translate-x-px" />
              ) : (
                <Pause aria-hidden="true" className="size-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
