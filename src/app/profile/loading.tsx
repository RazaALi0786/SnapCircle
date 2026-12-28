export default function ProfileLoading() {
  return (
    <main
      className="sc-shell min-h-screen animate-pulse motion-reduce:animate-none"
      aria-label="Loading profile"
    >
      <div className="border-line/80 h-16 border-b" />
      <div className="mx-auto max-w-[680px] py-8 md:py-12">
        <div className="bg-muted h-4 w-28 rounded-sm" />
        <div className="border-line/80 mt-5 rounded-xl border bg-[#fffefa]/75 p-6 sm:p-8">
          <div className="bg-muted h-3 w-16 rounded-sm" />
          <div className="bg-muted mt-2 h-11 w-48 rounded-sm" />
          <div className="bg-muted mt-3 h-4 w-3/4 rounded-sm" />

          <div className="border-line/70 mt-7 flex items-center gap-5 border-b pb-6">
            <div className="bg-muted size-22 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <div className="bg-muted h-5 w-36 rounded-sm" />
              <div className="bg-muted h-3.5 w-48 rounded-sm" />
            </div>
          </div>

          <div className="mt-7 space-y-2">
            <div className="bg-muted h-4 w-20 rounded-sm" />
            <div className="bg-muted h-11 w-full rounded-md" />
          </div>

          <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
              <div
                key={idx}
                className="border-line/70 flex flex-col items-center gap-2 rounded-xl border p-3.5"
              >
                <div className="bg-muted size-12 rounded-full" />
                <div className="bg-muted h-3 w-16 rounded-sm" />
              </div>
            ))}
          </div>

          <div className="border-line/70 mt-7 flex gap-3 border-t pt-5">
            <div className="bg-muted h-10 w-32 rounded-full" />
            <div className="bg-muted h-10 w-24 rounded-full" />
          </div>
        </div>
      </div>
    </main>
  );
}
