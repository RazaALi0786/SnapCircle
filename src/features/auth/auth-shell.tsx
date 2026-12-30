import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Circle } from "lucide-react";

const AUTH_HERO_IMAGE =
  "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1400&q=85";

type AuthShellProps = {
  backHref: string;
  backLabel: string;
  children: ReactNode;
};

export function AuthShell({ backHref, backLabel, children }: AuthShellProps) {
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-[1440px] items-stretch px-4 py-4 sm:px-7 md:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] md:gap-8 md:py-6 lg:gap-12 lg:px-10">
      {/* Desktop archival photo plate */}
      <aside className="hidden md:flex md:flex-col">
        <figure className="border-line/90 relative flex h-[calc(100vh-3rem)] min-h-[560px] flex-col overflow-hidden rounded-[6px] border bg-[#fffefa] p-3.5 shadow-[0_24px_56px_-36px_rgba(37,39,34,0.32)] lg:p-4">
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-[3px] bg-[#dcd9ce]">
            <Image
              src={AUTH_HERO_IMAGE}
              alt="Winding road through sunlit red-rock desert canyon hills"
              fill
              unoptimized
              priority
              sizes="(min-width: 1440px) 680px, 50vw"
              className="object-cover"
            />
          </div>

          <figcaption className="flex flex-wrap items-end justify-between gap-4 px-1.5 pt-4 pb-1">
            <div className="max-w-sm">
              <p className="font-display text-ink text-[30px] leading-[1.02] tracking-[-0.015em] italic lg:text-[34px]">
                Every view belongs in the story.
              </p>
            </div>
            <Link
              href="/"
              aria-label="SnapCircle home"
              className="group focus-visible:ring-olive/40 inline-flex shrink-0 items-center gap-2 rounded-full py-1 pr-1 outline-none focus-visible:ring-2"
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
          </figcaption>
        </figure>
      </aside>

      {/* Form column */}
      <section className="flex min-h-[calc(100vh-2rem)] flex-col px-1 sm:px-4 md:min-h-0 md:px-6 lg:px-10">
        <header className="flex h-16 shrink-0 items-center justify-between gap-4">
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
            className="group text-soft-ink hover:text-ink focus-visible:ring-olive/40 ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2"
          >
            <ArrowLeft
              aria-hidden="true"
              className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-0.5 motion-reduce:transition-none"
            />
            <span>{backLabel}</span>
          </Link>
        </header>

        <div className="sc-fade-up mx-auto flex w-full max-w-[404px] flex-1 flex-col justify-center py-4 sm:py-6">
          {children}
        </div>

        <footer className="border-line/70 text-soft-ink flex min-h-12 shrink-0 items-center justify-between gap-4 border-t pt-3 pb-1 text-[11px]">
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
