type AuthLoadingSkeletonProps = {
  ariaLabel: string;
  fieldCount: number;
};

export function AuthLoadingSkeleton({
  ariaLabel,
  fieldCount,
}: AuthLoadingSkeletonProps) {
  return (
    <main
      className="mx-auto grid min-h-screen w-full max-w-[1440px] items-stretch px-4 py-4 sm:px-7 md:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] md:gap-8 md:py-6 lg:gap-12 lg:px-10"
      aria-label={ariaLabel}
    >
      <div className="border-line/80 hidden min-h-[calc(100vh-3rem)] flex-col rounded-[6px] border bg-[#fffefa] p-3.5 md:flex lg:p-4">
        <div className="sc-loading-surface min-h-0 flex-1 rounded-[3px]" />
        <div className="flex items-center justify-between px-1.5 pt-4 pb-1">
          <div className="sc-loading-surface h-8 w-56 rounded-sm" />
          <div className="sc-loading-surface h-7 w-24 rounded-full" />
        </div>
      </div>

      <div className="flex min-h-[calc(100vh-2rem)] flex-col px-1 sm:px-4 md:min-h-0 md:px-6 lg:px-10">
        <div className="flex h-16 items-center justify-between">
          <div className="sc-loading-surface h-8 w-28 rounded-full md:hidden" />
          <div className="sc-loading-surface ml-auto h-5 w-16 rounded-full" />
        </div>

        <div className="mx-auto flex w-full max-w-[404px] flex-1 flex-col justify-center py-8 sm:py-10">
          <div className="sc-loading-surface h-11 w-4/5 rounded-sm" />
          <div className="sc-loading-surface mt-3 h-4 w-3/5 rounded-sm" />
          <div className="mt-8 space-y-5">
            {Array.from({ length: fieldCount }).map((_, idx) => (
              <div key={idx} className="space-y-2">
                <div className="sc-loading-surface h-3.5 w-20 rounded-sm" />
                <div className="sc-loading-surface h-11 w-full rounded-lg" />
              </div>
            ))}
            <div className="sc-loading-surface mt-6 h-11 w-full rounded-full" />
          </div>
        </div>

        <div className="border-line/70 flex min-h-12 items-center justify-between border-t pt-3 pb-1">
          <div className="sc-loading-surface h-3 w-24 rounded-sm" />
          <div className="sc-loading-surface h-3 w-16 rounded-sm" />
        </div>
      </div>
    </main>
  );
}
