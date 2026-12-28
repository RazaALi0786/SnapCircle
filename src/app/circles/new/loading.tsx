export default function NewCircleLoading() {
  return (
    <main
      className="sc-shell min-h-screen animate-pulse"
      aria-label="Loading circle form"
    >
      <div className="border-line/80 h-16 border-b" />
      <div className="border-line/80 mx-auto mt-10 max-w-[680px] rounded-md border bg-[#fffefa]/60 p-6 sm:p-8">
        <div className="bg-muted h-11 w-2/3 rounded-sm" />
        <div className="bg-muted mt-7 h-12 rounded-md" />
        <div className="bg-muted mt-5 h-28 rounded-md" />
      </div>
    </main>
  );
}
