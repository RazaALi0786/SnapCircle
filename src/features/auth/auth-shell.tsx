import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Circle } from "lucide-react";
import { SHOWCASE_PHOTOS } from "@/features/landing/showcase-data";
import styles from "@/features/landing/landing.module.css";

type AuthShellProps = {
  backHref: string;
  backLabel: string;
  children: ReactNode;
};

const AUTH_PRINT_TOP = SHOWCASE_PHOTOS[0];
const AUTH_PRINT_LEFT = SHOWCASE_PHOTOS[1];
const AUTH_PRINT_RIGHT = SHOWCASE_PHOTOS[2];

export function AuthShell({ backHref, backLabel, children }: AuthShellProps) {
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-[1440px] items-stretch px-4 py-2.5 sm:px-7 md:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] md:gap-8 md:py-3 lg:gap-12 lg:px-10 lg:py-4">
      {/* Desktop cohesive orbital memory plate */}
      <aside className="hidden md:flex md:flex-col">
        <figure className="border-line/90 relative flex flex-1 flex-col justify-between overflow-hidden rounded-[8px] border bg-[#f3f0e7] p-5 shadow-[0_24px_56px_-36px_rgba(37,39,34,0.28)] lg:p-6">
          {/* Top hairline brand link */}
          <div className="relative z-10 flex items-center justify-between">
            <Link
              href="/"
              aria-label="SnapCircle home"
              className="group focus-visible:ring-olive/40 inline-flex items-center gap-2 rounded-full py-1 pr-2 outline-none focus-visible:ring-2"
            >
              <span className="bg-ink text-canvas grid size-7 place-items-center rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 motion-reduce:transition-none">
                <Circle
                  aria-hidden="true"
                  className="size-[13px]"
                  strokeWidth={2.2}
                />
              </span>
              <span className="text-ink text-[15px] font-semibold tracking-[-0.015em]">
                snapcircle
              </span>
            </Link>
            <span className="border-line/80 text-soft-ink rounded-full border bg-[#fffefa]/80 px-2.5 py-0.5 text-[10.5px] font-medium">
              Private circles
            </span>
          </div>

          {/* Warm layered orbital photograph cluster */}
          <div
            aria-hidden="true"
            className={`${styles.authOrbit} relative mx-auto my-2 flex h-[340px] w-full max-w-[490px] items-center justify-center lg:h-[390px] xl:h-[460px]`}
          >
            {/* Subtle warm glow */}
            <div className="pointer-events-none absolute top-1/2 left-1/2 size-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f3e6de]/80 blur-3xl lg:size-[360px]" />

            {/* Concentric calm rings */}
            <span className="pointer-events-none absolute top-1/2 left-1/2 size-[286px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#e4cfc2] lg:size-[344px] xl:size-[376px]" />
            <span className="pointer-events-none absolute top-1/2 left-1/2 size-[214px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#c9ccb9] lg:size-[258px] xl:size-[282px]" />

            {/* Left portrait print */}
            <div
              style={
                {
                  "--bob-rotate": "-6deg",
                  "--bob-duration": "9.5s",
                } as React.CSSProperties
              }
              className={`${styles.authPrintFloat} border-line/95 absolute top-[20%] left-[2%] z-10 w-[154px] overflow-hidden rounded-[6px] border bg-[#fffefa] p-1.5 shadow-[0_18px_36px_-18px_rgba(37,39,34,0.28)] lg:w-[178px] xl:w-[196px]`}
            >
              <div className="relative aspect-[3/4] overflow-hidden rounded-[3px] bg-[#e2dfd5]">
                <Image
                  src={AUTH_PRINT_LEFT.src}
                  alt=""
                  fill
                  sizes="200px"
                  className="object-cover"
                />
              </div>
            </div>

            {/* Right landscape print */}
            <div
              style={
                {
                  "--bob-rotate": "5deg",
                  "--bob-duration": "11s",
                  animationDelay: "-3s",
                } as React.CSSProperties
              }
              className={`${styles.authPrintFloat} border-line/95 absolute right-[1%] bottom-[13%] z-20 w-[180px] overflow-hidden rounded-[6px] border bg-[#fffefa] p-1.5 shadow-[0_18px_36px_-18px_rgba(37,39,34,0.3)] lg:w-[206px] xl:w-[228px]`}
            >
              <div className="relative aspect-[4/3] overflow-hidden rounded-[3px] bg-[#e2dfd5]">
                <Image
                  src={AUTH_PRINT_RIGHT.src}
                  alt=""
                  fill
                  sizes="230px"
                  className="object-cover"
                />
              </div>
            </div>

            {/* Focal hero print */}
            <div
              style={
                {
                  "--bob-rotate": "-1deg",
                  "--bob-duration": "10.5s",
                  animationDelay: "-1.5s",
                } as React.CSSProperties
              }
              className={`${styles.authPrintFloat} border-line/95 absolute top-[6%] right-[10%] z-30 w-[192px] overflow-hidden rounded-[6px] border bg-[#fffefa] p-1.5 shadow-[0_24px_48px_-20px_rgba(37,39,34,0.34)] lg:w-[222px] xl:w-[244px]`}
            >
              <div className="relative aspect-[4/3] overflow-hidden rounded-[3px] bg-[#e2dfd5]">
                <Image
                  src={AUTH_PRINT_TOP.src}
                  alt=""
                  fill
                  priority
                  sizes="250px"
                  className="object-cover"
                />
              </div>
            </div>
          </div>

          <figcaption className="relative z-10 flex flex-wrap items-end justify-between gap-4 border-t border-[#e2ded3] pt-4">
            <p className="font-display text-ink max-w-xs text-[28px] leading-[1.03] tracking-[-0.015em] italic lg:text-[32px]">
              Every view belongs in the story.
            </p>
            <span className="text-soft-ink text-[11px]">
              Original photos, kept together
            </span>
          </figcaption>
        </figure>
      </aside>

      {/* Form column — tuned for compact 1280x720 and 1440x900 fit while preserving natural scroll */}
      <section className="flex min-h-[calc(100vh-1.5rem)] flex-col px-1 sm:px-4 md:min-h-0 md:px-6 lg:px-10">
        <header className="flex h-12 shrink-0 items-center justify-between gap-4 md:h-14">
          <Link
            href="/"
            aria-label="SnapCircle home"
            className="group focus-visible:ring-olive/40 inline-flex items-center gap-2.5 rounded-full py-1 pr-2 outline-none focus-visible:ring-2 md:hidden"
          >
            <span className="bg-ink text-canvas grid size-8 place-items-center rounded-full">
              <Circle
                aria-hidden="true"
                className="size-[15px]"
                strokeWidth={2.2}
              />
            </span>
            <span className="text-ink text-[16px] font-semibold tracking-[-0.015em]">
              snapcircle
            </span>
          </Link>

          <Link
            href={backHref}
            className="group text-soft-ink hover:text-ink focus-visible:ring-olive/40 ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-full px-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2"
          >
            <ArrowLeft
              aria-hidden="true"
              className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-0.5 motion-reduce:transition-none"
            />
            <span>{backLabel}</span>
          </Link>
        </header>

        <div className="sc-fade-up mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-start pt-3 pb-6 sm:pt-8 md:justify-center md:py-3">
          {/* Compact cohesive memory collage on mobile */}
          <div
            aria-hidden="true"
            className="mb-5 flex items-center justify-center md:hidden"
          >
            <div className="relative h-[86px] w-[212px]">
              <div className="border-line/95 absolute top-2 left-0 w-[68px] -rotate-8 overflow-hidden rounded-[5px] border bg-[#fffefa] p-0.5 shadow-[0_8px_18px_-10px_rgba(37,39,34,0.28)]">
                <div className="relative aspect-[3/4] overflow-hidden rounded-[3px] bg-[#e2dfd5]">
                  <Image
                    src={AUTH_PRINT_LEFT.src}
                    alt=""
                    fill
                    sizes="68px"
                    className="object-cover"
                  />
                </div>
              </div>
              <div className="border-line/95 absolute top-3 right-0 w-[76px] rotate-7 overflow-hidden rounded-[5px] border bg-[#fffefa] p-0.5 shadow-[0_8px_18px_-10px_rgba(37,39,34,0.28)]">
                <div className="relative aspect-[4/3] overflow-hidden rounded-[3px] bg-[#e2dfd5]">
                  <Image
                    src={AUTH_PRINT_RIGHT.src}
                    alt=""
                    fill
                    sizes="76px"
                    className="object-cover"
                  />
                </div>
              </div>
              <div className="border-line/95 absolute top-0 left-1/2 z-10 w-[96px] -translate-x-1/2 -rotate-1 overflow-hidden rounded-[5px] border bg-[#fffefa] p-1 shadow-[0_12px_24px_-12px_rgba(37,39,34,0.32)]">
                <div className="relative aspect-[4/3] overflow-hidden rounded-[3px] bg-[#e2dfd5]">
                  <Image
                    src={AUTH_PRINT_TOP.src}
                    alt=""
                    fill
                    priority
                    sizes="96px"
                    className="object-cover"
                  />
                </div>
              </div>
            </div>
          </div>

          {children}
        </div>

        <footer className="border-line/70 text-soft-ink flex min-h-10 shrink-0 items-center justify-between gap-4 border-t pt-2.5 pb-1 text-[11px]">
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-[#b86646]"
            />
            Private by nature.
          </span>
          <span>© SnapCircle</span>
        </footer>
      </section>
    </main>
  );
}
