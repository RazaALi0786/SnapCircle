export default function JoinLoading() {
  return (
    <main
      className="sc-shell min-h-screen animate-pulse"
      aria-label="Loading invitation"
    >
      <div className="border-line/80 h-16 border-b" />
      <div className="border-line/80 mx-auto mt-16 max-w-[640px] rounded-md border bg-[#fffefa]/60 p-7 sm:p-9">
        <div className="bg-muted size-12 rounded-full" />
        <div className="bg-muted mt-6 h-10 w-2/3 rounded-sm" />
        <div className="bg-muted mt-4 h-16 rounded-sm" />
      </div>
    </main>
  );
}
