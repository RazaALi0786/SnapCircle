import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Circle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

const heroImage =
  "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1800&q=88";

export default function Home() {
  return (
    <main className="sc-shell flex min-h-screen flex-col">
      <header className="border-line/80 flex h-16 items-center justify-between border-b">
        <Link
          href="/"
          className="flex items-center gap-2.5"
          aria-label="SnapCircle home"
        >
          <span className="bg-ink text-canvas grid size-8 place-items-center rounded-full">
            <Circle
              aria-hidden="true"
              className="size-[15px]"
              strokeWidth={2.2}
            />
          </span>
          <span className="text-[17px] font-semibold">snapcircle</span>
        </Link>
        <nav className="flex items-center gap-3" aria-label="Account">
          <Link
            href="/login"
            className="text-soft-ink hover:text-ink hidden px-3 py-2 text-sm transition-colors sm:inline-flex"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className={buttonVariants({
              size: "default",
              className: "h-10 rounded-full px-5",
            })}
          >
            Get started <ArrowUpRight aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <section className="grid flex-1 items-center gap-8 py-6 md:grid-cols-[0.84fr_1.16fr] md:gap-10 md:py-8 lg:gap-14">
        <div className="sc-fade-up order-2 max-w-[520px] pb-4 md:order-1 md:pb-0">
          <p className="text-olive mb-6 flex items-center gap-2 text-[11px] font-semibold uppercase">
            <span className="bg-olive size-1.5 rounded-full" />
            For the people who were there
          </p>
          <h1 className="font-display text-ink text-[54px] leading-[0.91] sm:text-[70px] lg:text-[88px]">
            The good days,
            <br />
            kept <span className="text-olive">together.</span>
          </h1>
          <p className="text-soft-ink mt-7 max-w-[390px] text-[16px] leading-7">
            A private home for the photos and videos you make with your favorite
            people. One shared place, every point of view.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-5">
            <Link
              href="/signup"
              className={buttonVariants({
                size: "lg",
                className: "h-12 rounded-full px-6",
              })}
            >
              Start your circle <ArrowUpRight aria-hidden="true" />
            </Link>
            <Link
              href="/login"
              className="text-ink hover:text-olive inline-flex items-center gap-2 py-2 text-sm font-medium"
            >
              I already have an account{" "}
              <ArrowDownRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <div className="border-line text-soft-ink mt-12 flex items-center gap-3 border-t pt-5 text-xs">
            <span className="flex -space-x-2" aria-hidden="true">
              <span className="border-canvas size-7 rounded-full border-2 bg-[#c4a58c]" />
              <span className="border-canvas size-7 rounded-full border-2 bg-[#89917d]" />
              <span className="border-canvas size-7 rounded-full border-2 bg-[#d3b96f]" />
            </span>
            Made for the moments that belong to you
          </div>
        </div>

        <div
          className="sc-fade-up relative order-1 min-h-[320px] overflow-hidden rounded-[6px] bg-[#d9d7cb] bg-cover bg-center shadow-[0_20px_50px_-28px_rgba(37,39,34,0.35)] md:order-2 md:min-h-[min(74vh,700px)]"
          style={{ backgroundImage: `url('${heroImage}')`, animationDelay: "80ms" }}
          role="img"
          aria-label="Friends sharing a sunny day outdoors"
        >
          <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/5" />
          <div className="absolute right-5 bottom-5 left-5 flex items-end justify-between text-white sm:right-7 sm:bottom-7 sm:left-7">
            <div>
              <p className="text-xs text-white/80">
                The people. The place. The whole story.
              </p>
              <p className="mt-1 text-lg font-medium">All together, finally.</p>
            </div>
            <span className="hidden rounded-full border border-white/35 px-3 py-1.5 text-[11px] backdrop-blur-sm sm:inline-block">
              A little more shared
            </span>
          </div>
        </div>
      </section>
      <footer className="border-line text-soft-ink flex min-h-14 items-center justify-between border-t text-[11px]">
        <span>Private by nature.</span>
        <span>Made for memories, not feeds.</span>
      </footer>
    </main>
  );
}
