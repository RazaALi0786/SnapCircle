import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowUpRight,
  Film,
  Images,
  LockKeyhole,
  Plus,
  Users,
} from "lucide-react";
import { AppHeader } from "@/components/shared/app-header";
import { buttonVariants } from "@/components/ui/button";
import { JoinCircleEntry } from "@/features/circles/join-circle-entry";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

type CircleSummary = {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  created_at: string;
};

type CirclePreviewRow = {
  circle_id: string;
  storage_path: string;
  media_type: "image" | "video";
};

const DASHBOARD_SIGNED_URL_TTL_SECONDS = 60 * 60;
const DASHBOARD_PREVIEW_QUERY_LIMIT = 120;
const MAX_COVER_IMAGES_PER_CIRCLE = 4;

const emptyCoverTones = [
  "bg-[#ebe8de] text-olive",
  "bg-[#eee5db] text-[#8d644d]",
  "bg-[#e2eae8] text-[#4d6d6c]",
];

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

function CoverTile({
  src,
  sizes,
  priority = false,
}: {
  src: string;
  sizes: string;
  priority?: boolean;
}) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#eae8df]">
      <Image
        src={src}
        alt=""
        fill
        unoptimized
        loading={priority ? "eager" : "lazy"}
        sizes={sizes}
        className="object-cover transition-transform duration-700 ease-out motion-reduce:transition-none group-hover:scale-[1.035]"
      />
    </div>
  );
}

function CircleCover({
  name,
  previewUrls,
  hasVideoOnly,
  toneIndex,
  variant,
}: {
  name: string;
  previewUrls: string[];
  hasVideoOnly: boolean;
  toneIndex: number;
  variant: "featured" | "duo" | "grid";
}) {
  const isFeatured = variant === "featured";
  const frameClass =
    variant === "featured"
      ? "aspect-[16/10] lg:aspect-auto lg:h-[420px] xl:h-[460px]"
      : variant === "duo"
        ? "aspect-[16/10]"
        : "aspect-[4/3]";

  if (previewUrls.length === 0) {
    const tone = emptyCoverTones[toneIndex % emptyCoverTones.length];
    return (
      <div
        className={`relative flex ${frameClass} w-full flex-col items-center justify-center overflow-hidden ${tone}`}
        aria-hidden="true"
      >
        {hasVideoOnly ? (
          <>
            <span className="grid size-14 place-items-center rounded-full bg-white/65 shadow-xs">
              <Film className="size-6 opacity-80" />
            </span>
            <span className="mt-2.5 text-xs font-medium tracking-[0.02em] opacity-80">
              Videos inside
            </span>
          </>
        ) : isFeatured ? (
          <div className="flex flex-col items-center px-6 text-center">
            <div className="relative mb-5 h-28 w-48">
              <span className="border-black/[0.06] absolute top-3 left-2 h-20 w-24 -rotate-6 rounded-[4px] border bg-white/45" />
              <span className="border-black/[0.06] absolute top-2 right-2 h-20 w-24 rotate-5 rounded-[4px] border bg-white/55" />
              <span className="border-black/[0.08] absolute top-0 left-1/2 flex h-24 w-32 -translate-x-1/2 items-center justify-center rounded-[4px] border bg-[#fffefa]/90 shadow-[0_12px_28px_-16px_rgba(37,39,34,0.28)]">
                <span className="font-display text-5xl opacity-55">
                  {name.slice(0, 1).toUpperCase()}
                </span>
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs opacity-70">
              <Images className="size-3.5" /> Ready for your first photographs
            </span>
          </div>
        ) : (
          <>
            <span className="font-display text-6xl opacity-45">
              {name.slice(0, 1).toUpperCase()}
            </span>
            <span className="mt-1 inline-flex items-center gap-1 text-[11px] opacity-65">
              <Images className="size-3" /> No photos yet
            </span>
          </>
        )}
      </div>
    );
  }

  if (previewUrls.length === 1) {
    return (
      <div className={`relative ${frameClass} w-full overflow-hidden bg-[#eae8df]`}>
        <CoverTile
          src={previewUrls[0]}
          priority={isFeatured}
          sizes={
            isFeatured
              ? "(min-width: 1024px) 62vw, 100vw"
              : variant === "duo"
                ? "(min-width: 768px) 50vw, 100vw"
                : "(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          }
        />
      </div>
    );
  }

  if (previewUrls.length === 2) {
    return (
      <div
        className={`grid ${frameClass} w-full grid-cols-[1.2fr_1fr] gap-[2px] overflow-hidden bg-[#f7f6f1]`}
      >
        <CoverTile
          src={previewUrls[0]}
          priority={isFeatured}
          sizes={isFeatured ? "(min-width: 1024px) 36vw, 55vw" : "30vw"}
        />
        <CoverTile
          src={previewUrls[1]}
          priority={isFeatured}
          sizes={isFeatured ? "(min-width: 1024px) 28vw, 45vw" : "25vw"}
        />
      </div>
    );
  }

  if (previewUrls.length === 3) {
    return (
      <div
        className={`grid ${frameClass} w-full grid-cols-[1.4fr_1fr] gap-[2px] overflow-hidden bg-[#f7f6f1]`}
      >
        <CoverTile
          src={previewUrls[0]}
          priority={isFeatured}
          sizes={isFeatured ? "(min-width: 1024px) 38vw, 60vw" : "28vw"}
        />
        <div className="grid h-full grid-rows-2 gap-[2px]">
          <CoverTile
            src={previewUrls[1]}
            sizes={isFeatured ? "(min-width: 1024px) 25vw, 40vw" : "18vw"}
          />
          <CoverTile
            src={previewUrls[2]}
            sizes={isFeatured ? "(min-width: 1024px) 25vw, 40vw" : "18vw"}
          />
        </div>
      </div>
    );
  }

  // 4 images: editorial mosaic (large hero left + vertical strip of 3, or 2×2 on compact cards)
  if (isFeatured) {
    return (
      <div
        className={`grid ${frameClass} w-full grid-cols-[1.45fr_1fr] gap-[2px] overflow-hidden bg-[#f7f6f1]`}
      >
        <CoverTile
          src={previewUrls[0]}
          priority
          sizes="(min-width: 1024px) 38vw, 60vw"
        />
        <div className="grid h-full grid-rows-[1.1fr_1fr] gap-[2px]">
          <CoverTile
            src={previewUrls[1]}
            priority
            sizes="(min-width: 1024px) 26vw, 40vw"
          />
          <div className="grid h-full grid-cols-2 gap-[2px]">
            <CoverTile
              src={previewUrls[2]}
              sizes="(min-width: 1024px) 13vw, 20vw"
            />
            <CoverTile
              src={previewUrls[3]}
              sizes="(min-width: 1024px) 13vw, 20vw"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`grid ${frameClass} w-full grid-cols-[1.35fr_1fr] gap-[2px] overflow-hidden bg-[#f7f6f1]`}
    >
      <CoverTile src={previewUrls[0]} sizes="(min-width: 1024px) 24vw, 40vw" />
      <div className="grid h-full grid-rows-2 gap-[2px]">
        <CoverTile src={previewUrls[1]} sizes="(min-width: 1024px) 16vw, 30vw" />
        <div className="grid h-full grid-cols-2 gap-[2px]">
          <CoverTile src={previewUrls[2]} sizes="12vw" />
          <CoverTile src={previewUrls[3]} sizes="12vw" />
        </div>
      </div>
    </div>
  );
}

function getCircleGridClasses(count: number) {
  if (count === 1) return "w-full";
  if (count === 2) return "grid gap-5 md:grid-cols-2 lg:gap-6";
  if (count === 3) return "grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6";
  return "grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
}

function CircleList({
  circles,
  counts,
  previewsByCircle,
  videoOnlyCircles,
  mediaCountByCircle,
  isOwnedSection,
}: {
  circles: CircleSummary[];
  counts: Map<string, number>;
  previewsByCircle: Map<string, string[]>;
  videoOnlyCircles: Set<string>;
  mediaCountByCircle: Map<string, number> | null;
  isOwnedSection: boolean;
}) {
  const count = circles.length;
  const variant = count === 1 ? "featured" : count === 2 ? "duo" : "grid";
  const isFeatured = variant === "featured";

  return (
    <ul className={getCircleGridClasses(count)}>
      {circles.map((circle, index) => {
        const memberTotal = counts.get(circle.id) ?? 0;
        const mediaTotal = mediaCountByCircle?.get(circle.id);
        const spanClass =
          count === 3 && index === 0 ? "sm:col-span-2 lg:col-span-1" : "";

        return (
          <li
            key={circle.id}
            className={`sc-fade-up ${spanClass}`}
            style={{ animationDelay: `${Math.min(index * 45, 220)}ms` }}
          >
            <Link
              href={`/circles/${circle.id}`}
              className={`group sc-card-depth border-line/90 focus-visible:ring-olive/40 h-full overflow-hidden rounded-lg border bg-[#fffefa] hover:border-[#c8c6ba] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f6f1] focus-visible:outline-none ${
                isFeatured
                  ? "grid lg:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.95fr)]"
                  : "flex flex-col"
              }`}
            >
              <CircleCover
                name={circle.name}
                previewUrls={previewsByCircle.get(circle.id) ?? []}
                hasVideoOnly={videoOnlyCircles.has(circle.id)}
                toneIndex={index}
                variant={variant}
              />

              <div
                className={`flex flex-1 flex-col ${
                  isFeatured
                    ? "justify-between p-6 sm:p-8 lg:p-10"
                    : variant === "duo"
                      ? "p-5 sm:p-6"
                      : "p-4 sm:p-5"
                }`}
              >
                <div>
                  {isFeatured && (
                    <p className="text-olive text-[11px] font-semibold tracking-[0.07em] uppercase">
                      {isOwnedSection
                        ? "Featured collection"
                        : "Shared with you"}
                    </p>
                  )}
                  <div className="mt-1 flex items-start justify-between gap-3">
                    <h3
                      className={`text-ink ${
                        isFeatured
                          ? "font-display text-[38px] leading-[0.98] sm:text-[48px]"
                          : variant === "duo"
                            ? "font-display text-[30px] leading-[1.04]"
                            : "font-display text-[26px] leading-[1.06]"
                      }`}
                    >
                      {circle.name}
                    </h3>
                    {!isFeatured && (
                      <ArrowUpRight
                        aria-hidden="true"
                        className="text-soft-ink group-hover:text-ink mt-1.5 size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      />
                    )}
                  </div>
                  <p
                    className={`text-soft-ink ${
                      isFeatured
                        ? "mt-3.5 max-w-md text-sm leading-6"
                        : "mt-1.5 line-clamp-2 min-h-10 text-[13px] leading-5"
                    }`}
                  >
                    {circle.description ||
                      "A private journal for original photos and shared memories."}
                  </p>
                </div>

                <div
                  className={
                    isFeatured
                      ? "mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line/80 pt-5"
                      : "text-soft-ink border-line/80 mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-[11px]"
                  }
                >
                  <div
                    className={`text-soft-ink flex flex-wrap items-center gap-x-4 gap-y-1 ${
                      isFeatured ? "text-xs" : "text-[11px]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Users aria-hidden="true" className="size-3.5" />
                      {memberTotal} {memberTotal === 1 ? "member" : "members"}
                    </span>
                    {typeof mediaTotal === "number" && (
                      <span className="inline-flex items-center gap-1.5">
                        <Images aria-hidden="true" className="size-3.5" />
                        {mediaTotal} {mediaTotal === 1 ? "memory" : "memories"}
                      </span>
                    )}
                    <span>{formatDate(circle.created_at)}</span>
                  </div>

                  {isFeatured && (
                    <span className="bg-ink inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-medium text-white transition group-hover:bg-[#3a3e36]">
                      Open journal
                      <ArrowUpRight
                        aria-hidden="true"
                        className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      />
                    </span>
                  )}
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default async function DashboardPage() {
  await connection();
  if (!isSupabaseConfigured()) redirect("/login");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const username = user.user_metadata.username;
  const displayName =
    typeof username === "string"
      ? username
      : (user.email?.split("@")[0] ?? "friend");
  const { data: circleRows, error: circlesError } = await supabase
    .from("circles")
    .select("id, name, description, owner_id, created_at")
    .order("created_at", { ascending: false });
  const circles = (circleRows ?? []) as CircleSummary[];

  let counts = new Map<string, number>();
  let countsError: string | null = null;
  const previewsByCircle = new Map<string, string[]>();
  const videoOnlyCircles = new Set<string>();
  let mediaCountByCircle: Map<string, number> | null = null;

  if (circles.length > 0) {
    const circleIds = circles.map((circle) => circle.id);
    const [countsResult, previewsResult] = await Promise.all([
      supabase.rpc("get_circle_member_counts", { p_circle_ids: circleIds }),
      supabase
        .from("media")
        .select("circle_id, storage_path, media_type")
        .in("circle_id", circleIds)
        .eq("upload_status", "completed")
        .order("created_at", { ascending: false })
        .limit(DASHBOARD_PREVIEW_QUERY_LIMIT),
    ]);

    if (countsResult.error) {
      countsError = "Member counts are temporarily unavailable.";
    } else {
      const countRows = (countsResult.data ?? []) as {
        circle_id: string;
        member_count: number | string;
      }[];
      counts = new Map(
        countRows.map((row) => [row.circle_id, Number(row.member_count)]),
      );
    }

    if (!previewsResult.error && previewsResult.data) {
      const rows = previewsResult.data as CirclePreviewRow[];
      if (rows.length < DASHBOARD_PREVIEW_QUERY_LIMIT) {
        const countMap = new Map<string, number>();
        for (const row of rows) {
          countMap.set(row.circle_id, (countMap.get(row.circle_id) ?? 0) + 1);
        }
        mediaCountByCircle = countMap;
      }

      const previewPathsByCircle = new Map<string, string[]>();
      const hasAnyVideo = new Set<string>();
      const pathsToSign: string[] = [];
      for (const row of rows) {
        if (row.media_type === "video") {
          hasAnyVideo.add(row.circle_id);
          continue;
        }
        const list = previewPathsByCircle.get(row.circle_id) ?? [];
        if (list.length < MAX_COVER_IMAGES_PER_CIRCLE) {
          list.push(row.storage_path);
          previewPathsByCircle.set(row.circle_id, list);
          pathsToSign.push(row.storage_path);
        }
      }
      for (const cId of hasAnyVideo) {
        if (!previewPathsByCircle.has(cId)) {
          videoOnlyCircles.add(cId);
        }
      }

      if (pathsToSign.length > 0) {
        const { data: signedData } = await supabase.storage
          .from("circle-media")
          .createSignedUrls(pathsToSign, DASHBOARD_SIGNED_URL_TTL_SECONDS);
        const signedMap = new Map(
          (signedData ?? [])
            .filter(
              (
                entry,
              ): entry is {
                error: null;
                path: string;
                signedURL: string | null;
                signedUrl: string;
              } => Boolean(entry.path && entry.signedUrl && !entry.error),
            )
            .map((entry) => [entry.path, entry.signedUrl]),
        );

        for (const [cId, paths] of previewPathsByCircle.entries()) {
          const urls = paths
            .map((path) => signedMap.get(path))
            .filter((url): url is string => Boolean(url));
          if (urls.length > 0) previewsByCircle.set(cId, urls);
        }
      }
    }
  }

  const owned = circles.filter((circle) => circle.owner_id === user.id);
  const joined = circles.filter((circle) => circle.owner_id !== user.id);

  return (
    <main className="sc-shell flex min-h-screen flex-col">
      <AppHeader displayName={displayName} email={user.email} />
      <section className="flex flex-1 flex-col pt-4 pb-12 md:pt-6">
        <div className="sc-fade-up border-line/80 flex flex-wrap items-center justify-between gap-4 border-b pb-4">
          <div className="min-w-0">
            <h1 className="font-display text-ink text-[36px] leading-[1.02] sm:text-[42px]">
              Welcome back, {displayName}.
            </h1>
            <p className="text-soft-ink mt-1 text-xs sm:text-[13px]">
              {circles.length === 0
                ? "Start a private circle to gather shared photos and videos."
                : `${circles.length} private ${circles.length === 1 ? "circle" : "circles"} · invited members only`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <JoinCircleEntry />
            <Link
              href="/circles/new"
              className={buttonVariants({
                size: "lg",
                className: "h-10 rounded-full px-5 active:scale-[0.98]",
              })}
            >
              <Plus aria-hidden="true" /> Create circle
            </Link>
          </div>
        </div>

        {(circlesError || countsError) && (
          <p
            className="border-destructive/20 bg-destructive/5 text-destructive mt-5 rounded-lg border px-4 py-3 text-sm"
            role="alert"
          >
            {circlesError
              ? "Your circles could not be loaded. Refresh the page to try again."
              : countsError}
          </p>
        )}

        {circles.length === 0 && !circlesError ? (
          <div className="sc-fade-up border-line mt-6 rounded-lg border bg-[#fffefa]/80 px-6 py-16 text-center sm:py-20">
            <div className="relative mx-auto mb-8 h-36 w-64" aria-hidden="true">
              <span className="border-line absolute top-5 left-2 h-28 w-32 -rotate-8 rounded-[4px] border bg-[#eae7dc] shadow-[0_8px_20px_-12px_rgba(37,39,34,0.2)]" />
              <span className="border-line absolute top-4 right-2 h-28 w-32 rotate-7 rounded-[4px] border bg-[#e2eae8] shadow-[0_8px_20px_-12px_rgba(37,39,34,0.2)]" />
              <span className="border-line absolute top-1 left-1/2 flex h-32 w-40 -translate-x-1/2 flex-col items-center justify-center rounded-[4px] border bg-[#fffefa] shadow-[0_12px_30px_-14px_rgba(37,39,34,0.24)]">
                <span className="text-olive grid size-11 place-items-center rounded-full bg-[#e9e9df]">
                  <Images className="size-5" />
                </span>
                <span className="mt-3 h-1.5 w-16 rounded-full bg-[#e6e3db]" />
                <span className="mt-1.5 h-1.5 w-10 rounded-full bg-[#efeee8]" />
              </span>
            </div>
            <p className="text-olive inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.07em] uppercase">
              <LockKeyhole aria-hidden="true" className="size-3" /> Private by
              default
            </p>
            <h2 className="font-display text-ink mx-auto mt-2 max-w-lg text-[36px] leading-[1.02] sm:text-[44px]">
              The best memories are better shared.
            </h2>
            <p className="text-soft-ink mx-auto mt-3 max-w-md text-sm leading-6">
              Create a private circle for a trip, gathering, or close group—only
              people with your invite link can see what&apos;s inside.
            </p>
            <Link
              href="/circles/new"
              className={buttonVariants({
                size: "lg",
                className: "mt-6 h-10 rounded-full px-5",
              })}
            >
              Create your first circle <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-9">
            {owned.length > 0 && (
              <section aria-labelledby="owned-circles-heading">
                <div className="mb-3.5 flex items-baseline justify-between">
                  <h2
                    id="owned-circles-heading"
                    className="text-soft-ink text-[11px] font-semibold tracking-[0.07em] uppercase"
                  >
                    Circles you own
                  </h2>
                  <span className="text-soft-ink text-xs">{owned.length}</span>
                </div>
                <CircleList
                  circles={owned}
                  counts={counts}
                  previewsByCircle={previewsByCircle}
                  videoOnlyCircles={videoOnlyCircles}
                  mediaCountByCircle={mediaCountByCircle}
                  isOwnedSection
                />
              </section>
            )}
            {joined.length > 0 && (
              <section aria-labelledby="joined-circles-heading">
                <div className="mb-3.5 flex items-baseline justify-between">
                  <h2
                    id="joined-circles-heading"
                    className="text-soft-ink text-[11px] font-semibold tracking-[0.07em] uppercase"
                  >
                    Circles you joined
                  </h2>
                  <span className="text-soft-ink text-xs">{joined.length}</span>
                </div>
                <CircleList
                  circles={joined}
                  counts={counts}
                  previewsByCircle={previewsByCircle}
                  videoOnlyCircles={videoOnlyCircles}
                  mediaCountByCircle={mediaCountByCircle}
                  isOwnedSection={false}
                />
              </section>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
