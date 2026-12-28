"use client";

import { Button } from "@/components/ui/button";

export default function DashboardError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-start justify-center px-6">
      <p className="text-olive text-[11px] font-semibold uppercase">
        A brief pause
      </p>
      <h1 className="font-display text-ink mt-3 text-5xl">
        Your circles didn’t load.
      </h1>
      <p className="text-soft-ink mt-4 text-sm leading-6">
        Something interrupted this request. Your circle data is unchanged.
      </p>
      <Button type="button" className="mt-7 rounded-full px-5" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
