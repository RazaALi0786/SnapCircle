export default function DashboardLoading() {
  return (
    <div
      className="sc-dashboard-theme bg-canvas min-h-screen overflow-x-clip"
      aria-label="Loading dashboard"
    >
      {/* Desktop sidebar skeleton */}
      <aside className="border-line/80 hidden border-r bg-[var(--sidebar)] lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col xl:w-64">
        <div className="border-line/80 flex h-16 items-center gap-2.5 border-b px-5">
          <div className="sc-loading-surface size-8 rounded-full" />
          <div className="sc-loading-surface h-4 w-24 rounded-sm" />
        </div>
        <div className="flex-1 space-y-2 px-3 py-5">
          <div className="sc-loading-surface h-3 w-16 rounded-sm" />
          <div className="sc-loading-surface h-10 w-full rounded-lg" />
          <div className="sc-loading-surface h-10 w-full rounded-lg" />
          <div className="sc-loading-surface h-10 w-full rounded-lg" />
        </div>
        <div className="border-line/80 border-t px-4 py-4">
          <div className="sc-loading-surface h-8 w-36 rounded-full" />
        </div>
      </aside>

      <div className="flex min-h-screen flex-col pb-20 lg:pb-0 lg:pl-60 xl:pl-64">
        <div className="border-line/80 flex h-14 items-center justify-between border-b px-4 lg:h-16 lg:px-6 xl:px-8">
          <div className="sc-loading-surface h-4 w-24 rounded-sm" />
          <div className="flex gap-2.5">
            <div className="sc-loading-surface hidden h-9 w-32 rounded-full lg:block" />
            <div className="sc-loading-surface h-9 w-28 rounded-full" />
          </div>
        </div>

        <div className="flex-1 xl:grid xl:grid-cols-[minmax(0,1fr)_320px]">
          <main className="space-y-6 px-4 py-5 sm:space-y-8 sm:px-6 lg:px-8 lg:py-6">
            {/* Orbital hero skeleton */}
            <div className="border-line/70 grid items-center gap-6 rounded-xl border bg-[#fffefa] px-5 py-6 sm:px-7 sm:py-7 md:grid-cols-[minmax(0,1fr)_270px] lg:px-8 lg:py-8 xl:grid-cols-[minmax(0,1.08fr)_minmax(340px,420px)]">
              <div className="space-y-3">
                <div className="sc-loading-surface h-3 w-24 rounded-sm" />
                <div className="sc-loading-surface h-12 w-3/4 rounded-sm" />
                <div className="sc-loading-surface h-4 w-5/6 rounded-sm" />
                <div className="border-line/60 mt-4 flex gap-6 border-t pt-4">
                  <div className="sc-loading-surface h-4 w-20 rounded-sm" />
                  <div className="sc-loading-surface h-4 w-24 rounded-sm" />
                </div>
                <div className="sc-loading-surface mt-4 h-10 w-36 rounded-full" />
              </div>
              <div className="hidden items-center justify-center md:flex">
                <div className="sc-loading-surface size-[230px] rounded-full xl:size-[280px]" />
              </div>
            </div>

            {/* Circles section skeleton */}
            <div>
              <div className="sc-loading-surface mb-3.5 h-3 w-28 rounded-sm" />
              {/* Mobile featured + 2-column grid skeleton */}
              <div className="space-y-3.5 md:hidden">
                <div className="border-line/70 overflow-hidden rounded-xl border bg-[#fffefa]">
                  <div className="sc-loading-surface aspect-[16/10] w-full" />
                  <div className="space-y-2.5 p-4">
                    <div className="sc-loading-surface h-7 w-2/3 rounded-sm" />
                    <div className="sc-loading-surface h-3.5 w-full rounded-sm" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {[0, 1].map((idx) => (
                    <div
                      key={idx}
                      className="border-line/70 overflow-hidden rounded-xl border bg-[#fffefa]"
                    >
                      <div className="sc-loading-surface aspect-[4/3] w-full" />
                      <div className="space-y-2 p-3">
                        <div className="sc-loading-surface h-4 w-3/4 rounded-sm" />
                        <div className="sc-loading-surface h-3 w-1/2 rounded-sm" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              {/* Tablet & Desktop skeleton */}
              <div className="hidden gap-5 md:grid md:grid-cols-2">
                {[0, 1].map((idx) => (
                  <div
                    key={idx}
                    className="border-line/70 overflow-hidden rounded-xl border bg-[#fffefa]"
                  >
                    <div className="sc-loading-surface aspect-[16/10] w-full" />
                    <div className="space-y-3 p-5">
                      <div className="sc-loading-surface h-7 w-2/3 rounded-sm" />
                      <div className="sc-loading-surface h-4 w-full rounded-sm" />
                      <div className="border-line/60 flex gap-4 border-t pt-3">
                        <div className="sc-loading-surface h-3 w-20 rounded-sm" />
                        <div className="sc-loading-surface h-3 w-20 rounded-sm" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </main>

          <aside className="border-line/80 border-t px-4 py-6 sm:px-6 lg:px-8 xl:border-t-0 xl:border-l xl:px-6">
            <div className="mb-4 flex items-baseline justify-between">
              <div className="sc-loading-surface h-6 w-32 rounded-sm" />
              <div className="sc-loading-surface h-3 w-12 rounded-sm" />
            </div>
            <div className="divide-line/70 divide-y lg:grid lg:grid-cols-2 lg:gap-x-6 lg:divide-y-0 xl:block xl:divide-y">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="border-line/70 flex items-start gap-3 py-3 lg:border-b xl:border-b-0"
                >
                  <div className="sc-loading-surface mt-0.5 size-7 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="sc-loading-surface h-3.5 w-11/12 rounded-sm" />
                    <div className="sc-loading-surface h-3 w-16 rounded-sm" />
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
