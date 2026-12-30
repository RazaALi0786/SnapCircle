"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Pause, Play } from "lucide-react";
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
      "h-[60px] w-[80px] sm:h-[80px] sm:w-[106px] lg:h-[98px] lg:w-[130px] xl:h-[110px] xl:w-[146px]",
    tiltClass: "-rotate-[5deg]",
  },
  {
    photoIndex: 1,
    startAngle: "-32deg",
    orbit: "primary",
    duration: "56s",
    sizeClass:
      "h-[76px] w-[58px] sm:h-[104px] sm:w-[78px] lg:h-[126px] lg:w-[96px] xl:h-[140px] xl:w-[106px]",
    tiltClass: "rotate-[5deg]",
  },
  {
    photoIndex: 2,
    startAngle: "90deg",
    orbit: "primary",
    duration: "56s",
    sizeClass:
      "h-[58px] w-[76px] sm:h-[78px] sm:w-[104px] lg:h-[94px] lg:w-[126px] xl:h-[106px] xl:w-[140px]",
    tiltClass: "-rotate-[3deg]",
  },
  {
    photoIndex: 3,
    startAngle: "28deg",
    orbit: "secondary",
    duration: "72s",
    sizeClass:
      "h-[62px] w-[82px] sm:h-[74px] sm:w-[98px] lg:h-[82px] lg:w-[108px]",
    tiltClass: "rotate-[6deg]",
    hideOnSmall: true,
  },
  {
    photoIndex: 4,
    startAngle: "152deg",
    orbit: "secondary",
    duration: "72s",
    sizeClass:
      "h-[62px] w-[82px] sm:h-[74px] sm:w-[98px] lg:h-[82px] lg:w-[108px]",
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
      <div className="sc-shell grid items-center gap-8 pt-6 pb-10 sm:pt-9 sm:pb-12 md:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] md:gap-8 md:py-10 lg:gap-12 lg:py-12">
        {/* Left editorial typography */}
        <div className="sc-fade-up relative z-10 max-w-[500px]">
          <h1
            id="landing-hero-heading"
            className="font-display text-ink text-[50px] leading-[0.92] tracking-[-0.025em] text-balance sm:text-[66px] lg:text-[84px]"
          >
            The good days,
            <br />
            kept <span className="text-olive italic">together.</span>
          </h1>

          <p className="text-soft-ink mt-4 max-w-[38ch] text-[15px] leading-[1.64] sm:mt-6 sm:text-[16px]">
            A private home for the photos and videos you make with your favorite
            people. Every camera, every original file, orbiting one shared
            journal.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2.5 sm:mt-8">
            <Link
              href="/signup"
              className={buttonVariants({
                size: "lg",
                className:
                  "group bg-ink focus-visible:ring-olive/40 h-11 rounded-full px-6 text-[14px] font-medium whitespace-nowrap text-[#fffefa] shadow-[0_12px_28px_-16px_rgba(37,39,34,0.48)] transition-[background-color,transform] duration-200 hover:bg-[#363932] focus-visible:ring-3 active:scale-[0.99] motion-reduce:transition-none sm:h-12",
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
              className="group text-ink hover:text-olive focus-visible:ring-olive/40 inline-flex min-h-10 items-center gap-1.5 rounded-full py-2 text-sm font-medium whitespace-nowrap underline decoration-transparent underline-offset-4 transition-colors outline-none hover:decoration-current/40 focus-visible:ring-2"
            >
              <span>See how it works</span>
              <ArrowDownRight
                aria-hidden="true"
                className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:translate-y-0.5 motion-reduce:transition-none"
              />
            </a>
          </div>

          <p className="border-line/80 text-soft-ink mt-6 flex items-center gap-2 border-t pt-4 text-xs leading-5 sm:mt-9">
            <span
              aria-hidden="true"
              className="size-1.5 shrink-0 rounded-full bg-[#b86646]"
            />
            <span>Invite-only circles · Original quality · No feeds</span>
          </p>
        </div>

        {/* Right living Orbital Chronicle stage */}
        <div className="relative mx-auto flex w-full max-w-[580px] flex-col items-center">
          {/* Ambient soft warm wash behind orbit */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 size-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f3e6de]/65 blur-3xl sm:size-[420px] lg:size-[480px]"
          />

          <div
            ref={stageRef}
            data-paused={isPaused ? "true" : "false"}
            className={`${styles.orbitStage} relative flex h-[288px] w-full items-center justify-center sm:h-[360px] lg:h-[430px] xl:h-[470px]`}
          >
            {/* Stationary focal medallion */}
            <div className="pointer-events-none relative z-20 flex size-24 flex-col items-center justify-center rounded-full border border-[#e4cfc2] bg-[#fffefa] text-center shadow-[0_18px_40px_-20px_rgba(37,39,34,0.28)] sm:size-28 lg:size-32">
              <span className="font-display text-ink text-[34px] leading-none sm:text-[42px]">
                3
              </span>
              <span className="text-soft-ink mt-0.5 text-[10px] font-semibold tracking-[0.08em] uppercase">
                Circles
              </span>
              <span className="mt-1 h-1 w-5 rounded-full bg-[#b86646]/70" />
            </div>

            <div
              ref={planeRef}
              className={`${styles.orbitPlane} pointer-events-none absolute inset-0`}
            >
              {/* Concentric terracotta and olive orbital rings */}
              <div className="absolute inset-0 z-0 flex items-center justify-center">
                <span
                  className={`${styles.orbitRing} block size-[230px] rounded-full border border-[#e4cfc2] sm:size-[300px] lg:size-[360px] xl:size-[400px]`}
                />
              </div>
              <div className="absolute inset-0 z-0 flex items-center justify-center">
                <span
                  className={`${styles.orbitRingReverse} block size-[180px] rounded-full border border-dashed border-[#cfd2c4] sm:size-[232px] lg:size-[278px] xl:size-[312px]`}
                />
              </div>
              <div className="absolute inset-0 z-0 flex items-center justify-center">
                <span
                  className="block rounded-full border border-dotted border-[#e4cfc2]/75"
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
                        ? `${styles.orbitPlanetCcw} z-[12]`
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
                        style={{ animationDelay: `${idx * 65}ms` }}
                      >
                        <div
                          className={`${styles.plateCard} border-line/95 relative overflow-hidden rounded-[6px] border bg-[#fffefa] p-1 shadow-[0_14px_28px_-14px_rgba(37,39,34,0.28)] sm:p-1.5 ${slot.sizeClass} ${slot.tiltClass}`}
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
