"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { Images, LockKeyhole, Plus, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { JoinCircleEntry } from "@/features/circles/join-circle-entry";

const DESKTOP_MEDIA_QUERY = "(min-width: 768px)";

function subscribeDesktopViewport(callback: () => void) {
  const mediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY);
  mediaQuery.addEventListener("change", callback);
  return () => mediaQuery.removeEventListener("change", callback);
}

function getDesktopViewportSnapshot(): boolean {
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}

function getDesktopViewportServerSnapshot(): boolean | null {
  return null;
}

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
  startAngle: string;
  orbit: "primary" | "secondary";
  duration: string;
  sizeClass: string;
  rotationClass: string;
  hideOnCompact?: boolean;
};

const DESKTOP_PLATE_SLOTS: PlateSlot[] = [
  {
    startAngle: "-135deg",
    orbit: "primary",
    duration: "52s",
    sizeClass:
      "h-[78px] w-[62px] lg:h-[90px] lg:w-[72px] xl:h-[98px] xl:w-[78px]",
    rotationClass: "-rotate-[6deg]",
  },
  {
    startAngle: "-45deg",
    orbit: "primary",
    duration: "52s",
    sizeClass:
      "h-[60px] w-[80px] lg:h-[70px] lg:w-[94px] xl:h-[76px] xl:w-[102px]",
    rotationClass: "rotate-[5deg]",
  },
  {
    startAngle: "135deg",
    orbit: "primary",
    duration: "52s",
    sizeClass:
      "h-[60px] w-[80px] lg:h-[70px] lg:w-[94px] xl:h-[76px] xl:w-[102px]",
    rotationClass: "rotate-[4deg]",
  },
  {
    startAngle: "45deg",
    orbit: "primary",
    duration: "52s",
    sizeClass:
      "h-[78px] w-[62px] lg:h-[90px] lg:w-[72px] xl:h-[98px] xl:w-[78px]",
    rotationClass: "-rotate-[5deg]",
  },
  {
    startAngle: "0deg",
    orbit: "secondary",
    duration: "64s",
    sizeClass: "h-[58px] w-[72px]",
    rotationClass: "rotate-[7deg]",
    hideOnCompact: true,
  },
  {
    startAngle: "180deg",
    orbit: "secondary",
    duration: "64s",
    sizeClass: "h-[58px] w-[72px]",
    rotationClass: "-rotate-[7deg]",
    hideOnCompact: true,
  },
];

const FALLBACK_MAT_TONES = [
  "bg-[#f3e6de] border-[#e4cfc2] text-[#964e32]",
  "bg-[#eaece3] border-[#d7dacb] text-[#65705a]",
  "bg-[#eee8de] border-[#ddd5c7] text-[#77786f]",
  "bg-[#f2ece4] border-[#e1d8cb] text-[#8d644d]",
];

const MIN_MOBILE_CARDS_PER_TRACK = 5;
const MOBILE_MARQUEE_SECONDS_PER_CARD = 3.6;

function MobileHeroCarousel({
  urls,
  onImageError,
}: {
  urls: string[];
  onImageError: (url: string) => void;
}) {
  const resumeTimerRef = useRef<number | null>(null);
  const [isTouchPaused, setIsTouchPaused] = useState(false);

  // Repeat short sequences (e.g. 2–3 photos -> 6 visual slots per track) so each
  // track comfortably exceeds 360px–430px viewports with zero visible gaps or extra queries.
  const repeatCount = Math.max(
    1,
    Math.ceil(MIN_MOBILE_CARDS_PER_TRACK / urls.length),
  );
  const baseSequence = Array.from({ length: repeatCount }, () => urls).flat();
  const durationSeconds = Math.max(
    14,
    Math.round(baseSequence.length * MOBILE_MARQUEE_SECONDS_PER_CARD),
  );

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  function pauseForTouch() {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    setIsTouchPaused(true);
  }

  function scheduleResume(delayMs: number) {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      resumeTimerRef.current = null;
      setIsTouchPaused(false);
    }, delayMs);
  }

  function renderTrack(trackKey: "a" | "b", isClone = false) {
    return (
      <div
        className={`flex shrink-0 items-center gap-2.5 pr-2.5 ${
          isClone ? "sc-hero-marquee-clone" : ""
        }`}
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
                  data-circle-thumbnail=""
                  src={url}
                  alt=""
                  fill
                  unoptimized
                  loading={trackKey === "a" && idx < 3 ? "eager" : "lazy"}
                  decoding="async"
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
      onTouchStart={pauseForTouch}
      onTouchEnd={() => scheduleResume(1400)}
      onTouchCancel={() => scheduleResume(700)}
      className="sc-hero-marquee-viewport sc-scrollbar-none w-full min-w-0 [touch-action:pan-x_pan-y] [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)] py-2 [-webkit-mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
    >
      <div
        className={`sc-hero-marquee-track ${
          isTouchPaused ? "sc-hero-marquee-paused" : ""
        }`}
        style={
          {
            "--sc-marquee-duration": `${durationSeconds}s`,
          } as React.CSSProperties
        }
      >
        {renderTrack("a")}
        {renderTrack("b", true)}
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
  const isDesktopViewport = useSyncExternalStore(
    subscribeDesktopViewport,
    getDesktopViewportSnapshot,
    getDesktopViewportServerSnapshot,
  );

  useEffect(() => {
    if (isDesktopViewport !== true) return;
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
  }, [isDesktopViewport]);

  const usableUrls = heroPlateUrls.filter((url) => !failedUrls.includes(url));
  const showMemoryCount =
    !hasCirclesError &&
    knownMemoryCount !== null &&
    (!memoryCountIsPartial || knownMemoryCount > 0);

  return (
    <section
      aria-label="Dashboard overview"
      className="sc-backdrop-in border-line/90 relative rounded-2xl border bg-[#fffefa] px-5 py-6 shadow-[0_20px_48px_-34px_rgba(37,39,34,0.22)] sm:px-7 sm:py-7 lg:px-9 lg:py-9"
    >
      {/* Subtle warm ambient tint (clipped internally so mobile fixed popovers are never trapped) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
      >
        <div className="absolute -top-24 -right-24 size-64 rounded-full bg-[var(--dashboard-terracotta-soft)] opacity-60 blur-3xl sm:size-88" />
        <div className="absolute -bottom-28 left-1/4 size-56 rounded-full bg-[#eaece3] opacity-45 blur-3xl" />
      </div>

      <div className="relative grid min-w-0 items-center gap-5 md:grid-cols-[minmax(0,1fr)_270px] md:gap-8 lg:grid-cols-[minmax(0,1fr)_316px] xl:grid-cols-[minmax(0,1.08fr)_minmax(340px,420px)]">
        {/* Editorial copy & real metrics */}
        <div className="min-w-0">
          <p className="text-soft-ink inline-flex items-center gap-2 text-xs font-medium">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-[var(--dashboard-terracotta)]"
            />
            <LockKeyhole aria-hidden="true" className="size-3 opacity-80" />
            <span>Private archive</span>
          </p>

          <h1 className="font-display text-ink mt-2.5 text-[30px] leading-[1.08] tracking-[-0.018em] text-balance break-words min-[400px]:text-[34px] sm:text-[42px] sm:leading-[1.06] xl:text-[48px]">
            Welcome back, {displayName}.
          </h1>

          <p className="text-soft-ink mt-2.5 max-w-[44ch] text-[13.5px] leading-6 sm:mt-3 sm:text-[14.5px] sm:leading-6">
            {hasCirclesError
              ? "Your private circles could not be reached right now. Try refreshing in a moment."
              : circleCount === 0
                ? "Create your first private circle to keep everyone’s original photos and videos in one place."
                : "Your private circles, shared memories, and original-quality photographs gathered together."}
          </p>

          {!hasCirclesError && (
            <dl className="border-line/80 mt-5 flex flex-wrap items-center gap-x-7 gap-y-2.5 border-t pt-4">
              <div className="flex items-baseline gap-2.5">
                <dd className="font-display text-ink text-[26px] leading-none tabular-nums">
                  {circleCount}
                </dd>
                <dt className="text-soft-ink inline-flex items-center gap-1.5 text-xs font-medium">
                  <Users aria-hidden="true" className="size-3.5 opacity-80" />
                  {circleCount === 1 ? "circle" : "circles"}
                </dt>
              </div>

              {showMemoryCount && (
                <div className="flex items-baseline gap-2.5">
                  <dd
                    className="font-display text-ink text-[26px] leading-none tabular-nums"
                    title={
                      memoryCountIsPartial
                        ? "Includes only circles whose counts loaded"
                        : undefined
                    }
                  >
                    {knownMemoryCount}
                    {memoryCountIsPartial ? "+" : ""}
                  </dd>
                  <dt className="text-soft-ink inline-flex items-center gap-1.5 text-xs font-medium">
                    <Images
                      aria-hidden="true"
                      className="size-3.5 opacity-80"
                    />
                    {knownMemoryCount === 1 && !memoryCountIsPartial
                      ? "memory"
                      : "memories"}
                  </dt>
                </div>
              )}
            </dl>
          )}

          {hasUnavailablePreviews && !hasCirclesError && (
            <p className="text-soft-ink mt-2.5 text-xs">
              Some cover previews are temporarily unavailable.
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:mt-6">
            <Link
              href="/circles/new"
              className={buttonVariants({
                size: "lg",
                className:
                  "bg-ink h-11 rounded-full px-5 text-white shadow-[0_10px_24px_-14px_rgba(37,39,34,0.45)] hover:bg-[#3a3e36] active:scale-[0.98] sm:h-10",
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
          {/* Central focal emblem remains strictly stationary */}
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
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

          <div ref={planeRef} className="sc-orbit-plane relative h-full w-full">
            {/* Subtle elliptical orbital rings */}
            <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center">
              <span className="sc-orbit-ring block h-[220px] w-[220px] rounded-full border border-[var(--dashboard-terracotta-border)] lg:h-[268px] lg:w-[268px] xl:h-[304px] xl:w-[304px]" />
            </div>
            <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center">
              <span className="sc-orbit-ring-reverse block h-[168px] w-[168px] rounded-full border border-dashed border-[#d9d7ce] lg:h-[204px] lg:w-[204px] xl:h-[234px] xl:w-[234px]" />
            </div>

            {/* Subtle circular track matching primary planet orbit */}
            <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center">
              <span
                className="block rounded-full border border-dotted border-[var(--dashboard-terracotta-border)]/70"
                style={{
                  width: "calc(var(--orbit-radius-primary) * 2)",
                  height: "calc(var(--orbit-radius-primary) * 2)",
                }}
              />
            </div>

            {/* Orbiting photo plates (counter-rotated so every photo stays upright) */}
            {DESKTOP_PLATE_SLOTS.map((slot, index) => {
              const url = usableUrls[index];
              const tone =
                FALLBACK_MAT_TONES[index % FALLBACK_MAT_TONES.length];
              const isSecondary = slot.orbit === "secondary";

              return (
                <div
                  key={index}
                  className={`absolute top-1/2 left-1/2 ${
                    isSecondary
                      ? "sc-orbit-planet-ccw z-[8]"
                      : "sc-orbit-planet-cw z-10"
                  } ${slot.hideOnCompact ? "hidden xl:block" : ""}`}
                  style={
                    {
                      "--orbit-start": slot.startAngle,
                      "--orbit-radius": isSecondary
                        ? "var(--orbit-radius-secondary)"
                        : "var(--orbit-radius-primary)",
                      "--orbit-duration": slot.duration,
                    } as React.CSSProperties
                  }
                >
                  <div className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2">
                    <div
                      className={`relative overflow-hidden rounded-[6px] border bg-[#fffefa] p-1 shadow-[0_14px_28px_-16px_rgba(37,39,34,0.24)] ${slot.sizeClass} ${slot.rotationClass} border-line/90`}
                    >
                      {isDesktopViewport === true && url ? (
                        <div className="relative h-full w-full overflow-hidden rounded-[3px] bg-[#eae8df]">
                          <Image
                            data-circle-thumbnail=""
                            src={url}
                            alt=""
                            fill
                            unoptimized
                            loading={index < 4 ? "eager" : "lazy"}
                            decoding="async"
                            sizes="(min-width: 1280px) 102px, 94px"
                            onError={() =>
                              setFailedUrls((current) =>
                                current.includes(url)
                                  ? current
                                  : [...current, url],
                              )
                            }
                            className="object-cover"
                          />
                        </div>
                      ) : (
                        <div
                          className={`flex h-full w-full flex-col items-center justify-center rounded-[3px] border ${tone}`}
                        >
                          <Images
                            className="size-4 opacity-50"
                            strokeWidth={1.6}
                          />
                          <span className="mt-2 h-1 w-8 rounded-full bg-current opacity-15" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mobile carousel strip (mounted only on mobile viewport so hidden images are never eagerly fetched) */}
        <div
          aria-hidden="true"
          className="border-line/70 relative flex min-h-[132px] w-full min-w-0 flex-col items-center justify-center border-t pt-4 md:hidden"
        >
          {isDesktopViewport === false ? (
            usableUrls.length >= 2 ? (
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
                      data-circle-thumbnail=""
                      src={usableUrls[0]}
                      alt=""
                      fill
                      unoptimized
                      loading="eager"
                      decoding="async"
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
            )
          ) : (
            <div className="mx-auto grid w-full max-w-[264px] grid-cols-3 gap-2.5 px-1.5 py-1.5">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className={`border-line/70 aspect-[4/5] w-full min-w-0 rounded-[6px] border bg-[#efeee8] ${
                    idx === 0
                      ? "-rotate-2"
                      : idx === 2
                        ? "rotate-2"
                        : "-translate-y-1"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
