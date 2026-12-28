export default function CircleLoading() {
  return (
    <main
      className="sc-shell min-h-screen animate-pulse"
      aria-label="Loading circle"
    >
      <div className="border-line/80 h-16 border-b" />
      <div className="border-line/80 mt-5 flex flex-wrap items-end justify-between gap-4 border-b pb-5">
        <div className="space-y-2.5">
          <div className="bg-muted h-3 w-24 rounded-sm" />
          <div className="bg-muted h-13 w-72 max-w-full rounded-sm" />
        </div>
        <div className="bg-muted h-9 w-36 rounded-full" />
      </div>
      <div className="bg-muted mt-4 h-12 rounded-lg" />
      <div className="mt-7 grid grid-cols-2 items-start gap-3 sm:gap-3.5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <div className="space-y-2">
          <div className="bg-muted aspect-[4/3] rounded-[4px]" />
          <div className="bg-muted h-3 w-28 rounded-sm" />
        </div>
        <div className="space-y-2">
          <div className="bg-muted aspect-[3/4] rounded-[4px]" />
          <div className="bg-muted h-3 w-24 rounded-sm" />
        </div>
        <div className="space-y-2">
          <div className="bg-muted aspect-square rounded-[4px]" />
          <div className="bg-muted h-3 w-32 rounded-sm" />
        </div>
        <div className="space-y-2">
          <div className="bg-muted aspect-[16/10] rounded-[4px]" />
          <div className="bg-muted h-3 w-28 rounded-sm" />
        </div>
        <div className="hidden space-y-2 xl:block">
          <div className="bg-muted aspect-[4/5] rounded-[4px]" />
          <div className="bg-muted h-3 w-24 rounded-sm" />
        </div>
      </div>
    </main>
  );
}
