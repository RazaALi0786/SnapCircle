import Image from "next/image";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Circle,
  Images,
  LockKeyhole,
  Sparkles,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

const heroImage =
  "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1800&q=88";

const principles = [
  {
    icon: LockKeyhole,
    title: "Private by invitation",
    body: "Share expiring links with only the people who belong. No public profiles, algorithms, or feeds.",
  },
  {
    icon: Images,
    title: "Original quality kept",
    body: "Every photo and video stays at full resolution, ready for anyone in the circle to download.",
  },
  {
    icon: Sparkles,
    title: "One shared journal",
    body: "Every phone and camera lands together in one calm gallery, arranged the way the day unfolded.",
  },
];

export default function Home() {
  return (
    <main className="sc-shell flex min-h-screen flex-col">
      <header className="border-line/80 flex h-16 shrink-0 items-center justify-between gap-4 border-b">
        <Link
          href="/"
          className="group focus-visible:ring-olive/40 flex min-h-10 items-center gap-2.5 rounded-full pr-2 outline-none focus-visible:ring-2"
          aria-label="SnapCircle home"
        >
          <span className="bg-ink text-canvas grid size-8 place-items-center rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 motion-reduce:transition-none">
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

        <nav
          className="flex shrink-0 items-center gap-1.5 sm:gap-3"
          aria-label="Account"
        >
          <Link
            href="/login"
            className="text-ink/75 hover:text-ink focus-visible:ring-olive/40 inline-flex min-h-10 shrink-0 items-center rounded-full px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 sm:px-3 sm:text-sm"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className={buttonVariants({
              size: "default",
              className:
                "bg-ink focus-visible:ring-olive/40 h-10 shrink-0 rounded-full px-3.5 text-[13px] whitespace-nowrap text-[#fffefa] transition-[background-color,transform] duration-200 hover:bg-[#363932] focus-visible:ring-3 active:scale-[0.98] motion-reduce:transition-none sm:px-5 sm:text-sm",
            })}
          >
            Get started
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </nav>
      </header>

      {/* Asymmetric editorial hero — copy stays above the fold on both mobile and desktop */}
      <section
        aria-labelledby="landing-hero-heading"
        className="grid flex-1 items-center gap-6 py-5 sm:gap-9 sm:py-10 md:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] md:gap-10 md:py-12 lg:gap-14 lg:py-14"
      >
        <div className="sc-fade-up max-w-[500px] md:pr-2">
          <h1
            id="landing-hero-heading"
            className="font-display text-ink text-[48px] leading-[0.93] tracking-[-0.025em] text-balance sm:text-[68px] lg:text-[84px]"
          >
            The good days,
            <br />
            kept <span className="text-olive italic">together.</span>
          </h1>

          <p className="text-soft-ink mt-4 max-w-[40ch] text-[15px] leading-[1.62] sm:mt-7 sm:text-[16px] sm:leading-[1.68]">
            A private home for the photos and videos you make with your favorite
            people. One shared place, every point of view.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mt-9 sm:gap-y-3">
            <Link
              href="/signup"
              className={buttonVariants({
                size: "lg",
                className:
                  "group bg-ink focus-visible:ring-olive/40 h-11 rounded-full px-5 text-[14px] font-medium whitespace-nowrap text-[#fffefa] shadow-[0_10px_24px_-16px_rgba(37,39,34,0.45)] transition-[background-color,transform] duration-200 hover:bg-[#363932] focus-visible:ring-3 active:scale-[0.99] motion-reduce:transition-none sm:h-12 sm:px-6",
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
              className="group text-ink hover:text-olive focus-visible:ring-olive/40 inline-flex min-h-10 items-center gap-1.5 rounded-full py-2 text-sm font-medium whitespace-nowrap underline decoration-transparent underline-offset-4 transition-colors outline-none hover:decoration-current/40 focus-visible:ring-2"
            >
              <span>I already have an account</span>
              <ArrowDownRight
                aria-hidden="true"
                className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:translate-y-0.5 motion-reduce:transition-none"
              />
            </Link>
          </div>

          <p className="border-line/80 text-soft-ink mt-5 flex items-center gap-2.5 border-t pt-3.5 text-xs leading-5 sm:mt-12 sm:pt-5">
            <span
              aria-hidden="true"
              className="size-1.5 shrink-0 rounded-full bg-[#b86646]"
            />
            For the people who were there. Made for the moments that belong to
            you.
          </p>
        </div>

        {/* Archival matted print frame */}
        <figure
          className="sc-fade-up border-line/90 overflow-hidden rounded-[6px] border bg-[#fffefa] p-2.5 shadow-[0_26px_64px_-38px_rgba(37,39,34,0.36)] sm:p-3.5 md:p-4"
          style={{ animationDelay: "70ms" }}
        >
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[3px] bg-[#dcd9ce] md:aspect-[5/4] lg:aspect-[16/11]">
            <Image
              src={heroImage}
              alt="Friends sharing a sunny day outdoors"
              fill
              unoptimized
              priority
              sizes="(min-width: 1440px) 820px, (min-width: 768px) 58vw, 100vw"
              className="object-cover"
            />
          </div>
          <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-1 pt-3 pb-0.5 sm:pt-4 sm:pb-1">
            <span className="font-display text-ink text-[22px] leading-tight italic sm:text-[26px]">
              All together, finally.
            </span>
            <span className="text-soft-ink text-xs leading-5">
              The people. The place. The whole story.
            </span>
          </figcaption>
        </figure>
      </section>

      {/* Hairline editorial principles ledger (no card grid) */}
      <section
        aria-label="What makes SnapCircle different"
        className="border-line/80 grid gap-8 border-t py-9 sm:py-11 md:grid-cols-3 md:gap-10"
      >
        {principles.map(({ icon: Icon, title, body }) => (
          <div key={title} className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="text-olive grid size-7 shrink-0 place-items-center rounded-full bg-[#eaede2]"
              >
                <Icon className="size-3.5" strokeWidth={1.9} />
              </span>
              <h2 className="font-display text-ink text-[24px] leading-none">
                {title}
              </h2>
            </div>
            <p className="text-soft-ink max-w-[38ch] text-[13.5px] leading-6">
              {body}
            </p>
          </div>
        ))}
      </section>

      <footer className="border-line/80 text-soft-ink flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t py-4 text-[11px]">
        <span>Private by nature.</span>
        <span>Made for memories, not feeds.</span>
      </footer>
    </main>
  );
}
