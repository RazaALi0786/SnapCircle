export default function CircleLoading() {
  return (
    <main className="sc-shell min-h-screen" aria-label="Loading circle">
      <div className="border-line/80 h-14 border-b sm:h-16" />
      <div className="border-line/80 mt-5 flex flex-wrap items-end justify-between gap-4 border-b pb-5">
        <div className="flex items-start gap-3.5 sm:items-center sm:gap-5">
          <div className="sc-loading-surface size-14 shrink-0 rounded-full sm:size-20" />
          <div className="space-y-2.5">
            <div className="sc-loading-surface h-3 w-24 rounded-sm" />
            <div className="sc-loading-surface h-11 w-56 max-w-[65vw] rounded-sm sm:h-13 sm:w-72" />
          </div>
        </div>
        <div className="sc-loading-surface h-11 w-full rounded-full sm:h-9 sm:w-36" />
      </div>
      <div className="sc-loading-surface mt-4 h-12 rounded-lg" />
      <div className="mt-7 grid grid-cols-2 items-start gap-3 sm:gap-3.5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <div className="space-y-2">
          <div className="sc-loading-surface aspect-[4/3] rounded-[4px]" />
          <div className="sc-loading-surface h-3 w-28 rounded-sm" />
        </div>
        <div className="space-y-2">
          <div className="sc-loading-surface aspect-[3/4] rounded-[4px]" />
          <div className="sc-loading-surface h-3 w-24 rounded-sm" />
        </div>
        <div className="space-y-2">
          <div className="sc-loading-surface aspect-square rounded-[4px]" />
          <div className="sc-loading-surface h-3 w-32 rounded-sm" />
        </div>
        <div className="space-y-2">
          <div className="sc-loading-surface aspect-[16/10] rounded-[4px]" />
          <div className="sc-loading-surface h-3 w-28 rounded-sm" />
        </div>
        <div className="hidden space-y-2 xl:block">
          <div className="sc-loading-surface aspect-[4/5] rounded-[4px]" />
          <div className="sc-loading-surface h-3 w-24 rounded-sm" />
        </div>
      </div>
    </main>
  );
}
