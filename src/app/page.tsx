import Link from "next/link";
import { ArrowUpRight, Circle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EditorialStoryChapters } from "@/features/landing/editorial-story-chapters";
import { OrbitalShowcaseHero } from "@/features/landing/orbital-showcase-hero";
import { ProductExperienceShowcase } from "@/features/landing/product-experience-showcase";

export default function Home() {
  return (
    <div className="bg-canvas text-ink flex min-h-screen flex-col">
      <header className="border-line/80 bg-canvas/90 sticky top-0 z-30 border-b backdrop-blur-md">
        <div className="sc-shell flex h-16 items-center justify-between gap-2 sm:gap-4">
          <Link
            href="/"
            className="group focus-visible:ring-olive/40 flex min-h-10 shrink-0 items-center gap-2 rounded-full pr-1 outline-none focus-visible:ring-2 sm:gap-2.5 sm:pr-2"
            aria-label="SnapCircle home"
          >
            <span className="bg-ink text-canvas grid size-7 place-items-center rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 motion-reduce:transition-none sm:size-8">
              <Circle
                aria-hidden="true"
                className="size-[13px] sm:size-[15px]"
                strokeWidth={2.2}
              />
            </span>
            <span className="text-ink text-[15px] font-semibold tracking-[-0.015em] sm:text-[16px]">
              snapcircle
            </span>
          </Link>

          <nav
            className="flex shrink-0 items-center gap-1 sm:gap-3"
            aria-label="Account"
          >
            <Link
              href="/login"
              className="text-ink/80 hover:text-ink focus-visible:ring-olive/40 inline-flex min-h-10 shrink-0 items-center rounded-full px-2 text-[13px] font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 sm:px-3 sm:text-sm"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className={buttonVariants({
                size: "default",
                className:
                  "bg-ink focus-visible:ring-olive/40 h-9 shrink-0 rounded-full px-3 text-[12.5px] whitespace-nowrap text-[#fffefa] transition-[background-color,transform] duration-200 hover:bg-[#363932] focus-visible:ring-3 active:scale-[0.98] motion-reduce:transition-none sm:h-10 sm:px-5 sm:text-sm",
              })}
            >
              Get started
              <ArrowUpRight
                aria-hidden="true"
                className="hidden min-[350px]:block"
              />
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <OrbitalShowcaseHero />
        <ProductExperienceShowcase />
        <EditorialStoryChapters />

        {/* Closing invitation band */}
        <section
          aria-labelledby="closing-cta-heading"
          className="sc-shell pb-16 sm:pb-20"
        >
          <div className="border-line/90 relative overflow-hidden rounded-2xl border bg-[#fffefa] px-6 py-12 text-center shadow-[0_24px_60px_-38px_rgba(37,39,34,0.28)] sm:px-10 sm:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 size-[320px] -translate-x-1/2 rounded-full border border-[#e4cfc2]/70"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 left-1/2 size-[220px] -translate-x-1/2 rounded-full border border-dashed border-[#cfd2c4]/80"
            />
            <div className="relative mx-auto max-w-xl">
              <h2
                id="closing-cta-heading"
                className="font-display text-ink text-[38px] leading-[1.0] tracking-[-0.02em] text-balance sm:text-[52px]"
              >
                Keep the next good day{" "}
                <span className="text-olive italic">together.</span>
              </h2>
              <p className="text-soft-ink mx-auto mt-3.5 max-w-[44ch] text-sm leading-6 sm:text-[15px]">
                Create a private circle for your next trip, dinner, or weekend.
                Invite only the people who belong.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/signup"
                  className={buttonVariants({
                    size: "lg",
                    className:
                      "group bg-ink focus-visible:ring-olive/40 h-11 rounded-full px-6 text-sm font-medium text-[#fffefa] hover:bg-[#363932] focus-visible:ring-3",
                  })}
                >
                  Start your circle
                  <ArrowUpRight
                    aria-hidden="true"
                    className="transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none"
                  />
                </Link>
                <Link
                  href="/login"
                  className="border-line text-ink hover:border-olive/40 focus-visible:ring-olive/40 inline-flex h-11 items-center rounded-full border bg-[#f7f6f1] px-5 text-sm font-medium transition-colors outline-none focus-visible:ring-2"
                >
                  Log in
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-line/80 text-soft-ink border-t">
        <div className="sc-shell flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 text-[11px]">
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-[#b86646]"
            />
            Private by nature.
          </span>
          <span>Made for memories, not feeds.</span>
        </div>
      </footer>
    </div>
  );
}
