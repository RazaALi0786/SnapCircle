export default function SignupLoading() {
  return (
    <main
      className="sc-shell grid min-h-screen animate-pulse items-stretch py-4 md:grid-cols-2 md:gap-8 md:py-7"
      aria-label="Loading signup"
    >
      <div className="bg-muted hidden min-h-[calc(100vh-3.5rem)] rounded-[5px] md:block" />
      <div className="mx-auto flex w-full max-w-[390px] flex-col justify-center py-10">
        <div className="bg-muted h-3 w-40 rounded-sm" />
        <div className="bg-muted mt-4 h-12 w-4/5 rounded-sm" />
        <div className="bg-muted mt-8 h-12 rounded-md" />
        <div className="bg-muted mt-5 h-12 rounded-md" />
        <div className="bg-muted mt-5 h-12 rounded-md" />
        <div className="bg-muted mt-7 h-12 rounded-full" />
      </div>
    </main>
  );
}
