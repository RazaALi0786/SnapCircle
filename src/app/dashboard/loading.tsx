export default function DashboardLoading() {
  return (
    <main
      className="sc-shell min-h-screen animate-pulse"
      aria-label="Loading circles"
    >
      <div className="border-line/80 h-16 border-b" />
      <div className="border-line/80 mt-4 flex flex-wrap items-center justify-between gap-4 border-b pb-4 md:mt-6">
        <div className="space-y-2">
          <div className="bg-muted h-10 w-64 rounded-sm" />
          <div className="bg-muted h-4 w-56 rounded-sm" />
        </div>
        <div className="flex gap-2.5">
          <div className="bg-muted h-10 w-32 rounded-full" />
          <div className="bg-muted h-10 w-36 rounded-full" />
        </div>
      </div>
      <div className="bg-muted mt-6 h-3 w-28 rounded-sm" />
      <div className="border-line/70 mt-3.5 grid overflow-hidden rounded-lg border lg:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.95fr)]">
        <div className="bg-muted aspect-[16/10] lg:aspect-auto lg:h-[420px]" />
        <div className="flex flex-col justify-between p-6 sm:p-8 lg:p-10">
          <div className="space-y-3">
            <div className="bg-muted h-3 w-28 rounded-sm" />
            <div className="bg-muted h-11 w-3/4 rounded-sm" />
            <div className="bg-muted h-4 w-full rounded-sm" />
            <div className="bg-muted h-4 w-5/6 rounded-sm" />
          </div>
          <div className="border-line/60 mt-8 flex items-center justify-between border-t pt-5">
            <div className="bg-muted h-4 w-44 rounded-sm" />
            <div className="bg-muted h-9 w-28 rounded-full" />
          </div>
        </div>
      </div>
    </main>
  );
}
