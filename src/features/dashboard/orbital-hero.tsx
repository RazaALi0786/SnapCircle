"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Images, LockKeyhole, Plus, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { JoinCircleEntry } from "@/features/circles/join-circle-entry";

type OrbitalHeroProps = {
  displayName: string;
  circleCount: number;
  knownMemoryCount: number | null;
  memoryCountIsPartial: boolean;
  heroPlateUrls: string[];
  hasUnavailablePreviews: boolean;
  hasCirclesError: boolean;
};

type PlateSlot = {
  positionClass: string;
  sizeClass: string;
  rotationClass: string;
  zDepth: string;
  delay: string;
  hideOnCompact?: boolean;
  hideOnMobile?: boolean;
};

const DESKTOP_PLATE_SLOTS: PlateSlot[] = [
  {
    positionClass: "top-[10%] left-[4%]",
    sizeClass: "h-[112px] w-[90px] sm:h-[126px] sm:w-[100px] xl:h-[138px] xl:w-[112px]",
    rotationClass: "-rotate-[7deg]",
    zDepth: "28px",
    delay: "0s",
  },
  {
    positionClass: "top-[6%] right-[8%]",
    sizeClass: "h-[88px] w-[118px] sm:h-[96px] sm:w-[132px] xl:h-[108px] xl:w-[144px]",
    rotationClass: "rotate-[6deg]",
    zDepth: "18px",
    delay: "-1.6s",
  },
  {
    positionClass: "bottom-[10%] left-[12%]",
    sizeClass: "h-[84px] w-[112px] sm:h-[94px] sm:w-[126px] xl:h-[102px] xl:w-[138px]",
    rotationClass: "rotate-[4deg]",
    zDepth: "22px",
    delay: "-3.1s",
  },
  {
    positionClass: "bottom-[8%] right-[4%]",
    sizeClass: "h-[110px] w-[88px] sm:h-[122px] sm:w-[98px] xl:h-[134px] xl:w-[106px]",
    rotationClass: "-rotate-[5deg]",
    zDepth: "32px",
    delay: "-4.4s",
  },
  {
    positionClass: "top-[42%] right-[0%]",
    sizeClass: "h-[68px] w-[88px] xl:h-[78px] xl:w-[98px]",
    rotationClass: "rotate-[9deg]",
    zDepth: "12px",
    delay: "-2.3s",
    hideOnCompact: true,
    hideOnMobile: true,
  },
  {
    positionClass: "top-[46%] left-[0%]",
    sizeClass: "h-[66px] w-[82px] xl:h-[74px] xl:w-[92px]",
    rotationClass: "-rotate-[10deg]",
    zDepth: "10px",
    delay: "-5.2s",
    hideOnCompact: true,
    hideOnMobile: true,
  },
];

const FALLBACK_MAT_TONES = [
  "bg-[#f3e6de] border-[#e4cfc2] text-[#964e32]",
  "bg-[#eaece3] border-[#d7dacb] text-[#65705a]",
  "bg-[#eee8de] border-[#ddd5c7] text-[#77786f]",
  "bg-[#f2ece4] border-[#e1d8cb] text-[#8d644d]",
];

function MobileHeroCarousel({
  urls,
  onImageError,
}: {
  urls: string[];
  onImageError: (url: string) => void;
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pausedReasonsRef = useRef<Set<string>>(new Set());
  const resumeTimerRef = useRef<number | null>(null);
  const virtualScrollRef = useRef(0);

  // Repeat short sequences (e.g. 2 photos -> 4 visual slots per track) so the
  // carousel fills 360px-430px seamlessly without extra queries or signed URLs.
  const baseSequence = urls.length === 2 ? [...urls, ...urls] : urls;

  useEffect(() => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track || typeof window === "undefined") return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;

    const mobileMedia = window.matchMedia("(max-width: 767px)");
    const speedPxPerSecond = 26;
    let rafId = 0;
    let lastTimestamp = 0;
    virtualScrollRef.current = viewport.scrollLeft;

    function tick(timestamp: number) {
      if (!viewport || !track) return;

      if (lastTimestamp === 0) lastTimestamp = timestamp;
      const deltaSeconds = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
      lastTimestamp = timestamp;

      const isPaused =
        pausedReasonsRef.current.size > 0 ||
        document.hidden ||
        reducedMotion.matches ||
        !mobileMedia.matches;

      const loopWidth = track.offsetWidth;
      if (!isPaused && loopWidth > 0) {
        virtualScrollRef.current += deltaSeconds * speedPxPerSecond;
        if (virtualScrollRef.current >= loopWidth) {
          virtualScrollRef.current -= loopWidth;
        }
        viewport.scrollLeft = virtualScrollRef.current;
      }

      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, [baseSequence.length]);

  function pause(reason: string) {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    pausedReasonsRef.current.add(reason);
  }

  function resume(reason: string, delayMs = 0) {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }

    const finalize = () => {
      const viewport = viewportRef.current;
      const track = trackRef.current;
      if (viewport && track && track.offsetWidth > 0) {
        const loopWidth = track.offsetWidth;
        const normalized =
          ((viewport.scrollLeft % loopWidth) + loopWidth) % loopWidth;
        virtualScrollRef.current = normalized;
      }
      pausedReasonsRef.current.delete(reason);
    };

    if (delayMs > 0) {
      resumeTimerRef.current = window.setTimeout(finalize, delayMs);
    } else {
      finalize();
    }
  }

  function renderTrack(trackKey: string, ref?: React.Ref<HTMLDivElement>) {
    return (
      <div
        ref={ref}
        className="flex shrink-0 items-center gap-2.5 pr-2.5"
      >
        {baseSequence.map((url, idx) => {
          const tiltClass =
            idx % 3 === 0
              ? "-rotate-[2deg]"
              : idx % 3 === 1
                ? "-translate-y-0.5 rotate-[1.2deg]"
                : "rotate-[2deg]";

          return (
            <div
              key={`${trackKey}-${idx}-${url}`}
              className={`border-line/90 relative aspect-[4/5] w-[92px] shrink-0 overflow-hidden rounded-[6px] border bg-[#fffefa] p-1 shadow-[0_8px_18px_-12px_rgba(37,39,34,0.22)] ${tiltClass}`}
            >
              <div className="relative h-full w-full overflow-hidden rounded-[3px] bg-[#eae8df]">
                <Image
                  src={url}
                  alt=""
                  fill
                  unoptimized
                  loading={trackKey === "a" && idx < 4 ? "eager" : "lazy"}
                  sizes="92px"
                  draggable={false}
                  onError={() => onImageError(url)}
                  className="pointer-events-none object-cover select-none"
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      ref={viewportRef}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") pause("hover");
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") resume("hover");
      }}
      onTouchStart={() => pause("touch")}
      onTouchEnd={() => resume("touch", 1600)}
      onTouchCancel={() => resume("touch", 800)}
      onFocus={() => pause("focus")}
      onBlur={() => resume("focus")}
      className="sc-scrollbar-none w-full min-w-0 overflow-x-auto py-2 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)] [touch-action:pan-x_pan-y] [-webkit-mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
    >
      <div className="flex w-max items-center">
        {renderTrack("a", trackRef)}
        {renderTrack("b")}
      </div>
    </div>
  );
}

export function OrbitalHero({
  displayName,
  circleCount,
  knownMemoryCount,
  memoryCountIsPartial,
  heroPlateUrls,
  hasUnavailablePreviews,
  hasCirclesError,
}: OrbitalHeroProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const planeRef = useRef<HTMLDivElement | null>(null);
  const [failedUrls, setFailedUrls] = useState<string[]>([]);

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

    function handlePointerMove(event: PointerEvent) {
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const normalizedX = (event.clientX - rect.left) / rect.width - 0.5;
      const normalizedY = (event.clientY - rect.top) / rect.height - 0.5;
      const nextRotateY = normalizedX * 7;
      const nextRotateX = -normalizedY * 5;

      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() =>
        applyTilt(nextRotateX, nextRotateY),
      );
    }

    function handlePointerLeave() {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => applyTilt(0, 0));
    }

    stage.addEventListener("pointermove", handlePointerMove);
    stage.addEventListener("pointerleave", handlePointerLeave);
    return () => {
      window.cancelAnimationFrame(rafId);
      stage.removeEventListener("pointermove", handlePointerMove);
      stage.removeEventListener("pointerleave", handlePointerLeave);
    };
  }, []);

  const usableUrls = heroPlateUrls.filter((url) => !failedUrls.includes(url));
  const showMemoryCount =
    !hasCirclesError &&
    knownMemoryCount !== null &&
    (!memoryCountIsPartial || knownMemoryCount > 0);

  return (
    <section
      aria-label="Dashboard overview"
      className="sc-backdrop-in border-line/90 relative rounded-xl border bg-[#fffefa] px-4 py-5 sm:px-7 sm:py-7 lg:px-8 lg:py-8"
    >
      {/* Subtle warm ambient tint (clipped internally so mobile fixed popovers are never trapped) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
      >
        <div className="absolute -top-24 -right-24 size-64 rounded-full bg-[var(--dashboard-terracotta-soft)] opacity-55 blur-3xl sm:size-80 sm:opacity-60" />
      </div>

      <div className="relative grid min-w-0 items-center gap-5 md:grid-cols-[minmax(0,1fr)_270px] md:gap-8 lg:grid-cols-[minmax(0,1fr)_310px] xl:grid-cols-[minmax(0,1.08fr)_minmax(340px,420px)]">
        {/* Editorial copy & real metrics */}
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.07em] text-[var(--dashboard-terracotta-ink)] uppercase">
            <LockKeyhole aria-hidden="true" className="size-3" />
            Private archive
          </p>

          <h1 className="font-display text-ink mt-2 text-[32px] leading-[1.02] tracking-[-0.015em] break-words min-[400px]:text-[36px] sm:text-[46px] sm:leading-[0.98] xl:text-[54px]">
            Welcome back, {displayName}.
          </h1>

          <p className="text-soft-ink mt-2.5 max-w-md text-[13px] leading-5.5 sm:mt-3 sm:text-sm sm:leading-6">
            {hasCirclesError
              ? "Your private circles could not be reached right now. Try refreshing in a moment."
              : circleCount === 0
                ? "Create your first private circle to keep everyone’s original photos and videos in one place."
                : "Your private circles, shared memories, and original-quality photographs gathered together."}
          </p>

          {!hasCirclesError && (
            <dl className="border-line/80 mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-4">
              <div className="flex items-baseline gap-2">
                <dt className="text-soft-ink inline-flex items-center gap-1.5 text-xs">
                  <Users aria-hidden="true" className="size-3.5" />
                  {circleCount === 1 ? "Circle" : "Circles"}
                </dt>
                <dd className="text-ink text-sm font-semibold tabular-nums">
                  {circleCount}
                </dd>
              </div>

              {showMemoryCount && (
                <div className="flex items-baseline gap-2">
                  <dt className="text-soft-ink inline-flex items-center gap-1.5 text-xs">
                    <Images aria-hidden="true" className="size-3.5" />
                    {knownMemoryCount === 1 && !memoryCountIsPartial
                      ? "Memory"
                      : "Memories"}
                  </dt>
                  <dd
                    className="text-ink text-sm font-semibold tabular-nums"
                    title={
                      memoryCountIsPartial
                        ? "Includes only circles whose counts loaded"
                        : undefined
                    }
                  >
                    {knownMemoryCount}
                    {memoryCountIsPartial ? "+" : ""}
                  </dd>
                </div>
              )}
            </dl>
          )}

          {hasUnavailablePreviews && !hasCirclesError && (
            <p className="text-soft-ink mt-2.5 text-xs">
              Some cover previews are temporarily unavailable.
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-2 sm:mt-6 sm:gap-2.5">
            <Link
              href="/circles/new"
              className={buttonVariants({
                size: "lg",
                className:
                  "bg-ink hover:bg-[#3a3e36] h-10 rounded-full px-4 text-white active:scale-[0.98] sm:px-5",
              })}
            >
              <Plus aria-hidden="true" />
              Create circle
            </Link>
            <div className="lg:hidden">
              <JoinCircleEntry />
            </div>
          </div>
        </div>

        {/* Tablet/desktop CSS 3D orbital stage */}
        <div
          ref={stageRef}
          aria-hidden="true"
          className="sc-orbit-stage relative hidden h-[260px] w-full items-center justify-center md:flex lg:h-[296px] xl:h-[330px]"
        >
          <div
            ref={planeRef}
            className="sc-orbit-plane relative h-full w-full"
          >
            {/* Subtle elliptical orbital rings */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="sc-orbit-ring block h-[220px] w-[220px] rounded-full border border-[var(--dashboard-terracotta-border)] lg:h-[268px] lg:w-[268px] xl:h-[304px] xl:w-[304px]" />
            </div>
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="sc-orbit-ring-reverse block h-[168px] w-[168px] rounded-full border border-dashed border-[#d9d7ce] lg:h-[204px] lg:w-[204px] xl:h-[234px] xl:w-[234px]" />
            </div>

            {/* Central focal emblem */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="flex size-24 flex-col items-center justify-center rounded-full border border-[var(--dashboard-terracotta-border)] bg-[#fffefa] shadow-[0_14px_34px_-18px_rgba(37,39,34,0.22)] lg:size-28">
                {hasCirclesError ? (
                  <Images className="text-soft-ink size-6" strokeWidth={1.6} />
                ) : (
                  <>
                    <span className="font-display text-ink text-[34px] leading-none lg:text-[40px]">
                      {circleCount}
                    </span>
                    <span className="text-soft-ink mt-1 text-[10px] font-semibold tracking-[0.08em] uppercase">
                      {circleCount === 1 ? "Circle" : "Circles"}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Floating photo plates (or restrained cream/terracotta print mats when empty) */}
            {DESKTOP_PLATE_SLOTS.map((slot, index) => {
              const url = usableUrls[index];
              const tone = FALLBACK_MAT_TONES[index % FALLBACK_MAT_TONES.length];

              return (
                <div
                  key={index}
                  className={`sc-orbit-float absolute ${slot.positionClass} ${
                    slot.hideOnCompact ? "hidden xl:block" : ""
                  }`}
                  style={
                    {
                      "--orbit-z": slot.zDepth,
                      animationDelay: slot.delay,
                    } as React.CSSProperties
                  }
                >
                  <div
                    className={`relative overflow-hidden rounded-[6px] border bg-[#fffefa] p-1 shadow-[0_14px_28px_-16px_rgba(37,39,34,0.24)] ${slot.sizeClass} ${slot.rotationClass} border-line/90`}
                  >
                    {url ? (
                      <div className="relative h-full w-full overflow-hidden rounded-[3px] bg-[#eae8df]">
                        <Image
                          src={url}
                          alt=""
                          fill
                          unoptimized
                          loading={index < 4 ? "eager" : "lazy"}
                          sizes="(min-width: 1280px) 144px, 120px"
                          onError={() =>
                            setFailedUrls((current) =>
                              current.includes(url) ? current : [...current, url],
                            )
                          }
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <div
                        className={`flex h-full w-full flex-col items-center justify-center rounded-[3px] border ${tone}`}
                      >
                        <Images className="size-4 opacity-50" strokeWidth={1.6} />
                        <span className="mt-2 h-1 w-8 rounded-full bg-current opacity-15" />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mobile carousel strip (2+ photos auto-scroll smoothly; 1 centered; 0 fallback mats) */}
        <div
          aria-hidden="true"
          className="border-line/70 relative flex w-full min-w-0 flex-col items-center border-t pt-4 md:hidden"
        >
          {usableUrls.length >= 2 ? (
            <MobileHeroCarousel
              urls={usableUrls}
              onImageError={(url) =>
                setFailedUrls((current) =>
                  current.includes(url) ? current : [...current, url],
                )
              }
            />
          ) : usableUrls.length === 1 ? (
            <div className="px-2 py-1.5">
              <div className="border-line/90 relative aspect-[4/5] w-[124px] overflow-hidden rounded-[6px] border bg-[#fffefa] p-1 shadow-[0_8px_18px_-12px_rgba(37,39,34,0.22)]">
                <div className="relative h-full w-full overflow-hidden rounded-[3px] bg-[#eae8df]">
                  <Image
                    src={usableUrls[0]}
                    alt=""
                    fill
                    unoptimized
                    loading="eager"
                    sizes="124px"
                    onError={() =>
                      setFailedUrls((current) =>
                        current.includes(usableUrls[0])
                          ? current
                          : [...current, usableUrls[0]],
                      )
                    }
                    className="object-cover"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="mx-auto grid w-full max-w-[264px] grid-cols-3 gap-2.5 px-1.5 py-1.5">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className={`flex aspect-[4/5] w-full min-w-0 flex-col items-center justify-center rounded-[6px] border p-1 ${
                    FALLBACK_MAT_TONES[idx]
                  } ${
                    idx === 0
                      ? "-rotate-2"
                      : idx === 2
                        ? "rotate-2"
                        : "-translate-y-1"
                  }`}
                >
                  <Images className="size-4 opacity-50" strokeWidth={1.6} />
                  <span className="mt-1.5 h-1 w-6 rounded-full bg-current opacity-15" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
