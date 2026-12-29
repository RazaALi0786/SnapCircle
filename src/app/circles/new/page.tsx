import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, Circle } from "lucide-react";
import { AppHeader } from "@/components/shared/app-header";
import { CircleForm } from "@/features/circles/circle-form";
import { getCurrentUserProfileSummary } from "@/features/profile/display-name";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export default async function NewCirclePage() {
  await connection();
  if (!isSupabaseConfigured()) redirect("/login?next=%2Fcircles%2Fnew");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Fcircles%2Fnew");

  const { displayName, avatar } = await getCurrentUserProfileSummary(
    supabase,
    user.id,
    user.email,
  );

  return (
    <main className="sc-shell min-h-screen">
      <AppHeader displayName={displayName} email={user.email} avatar={avatar} />
      <section className="sc-fade-up mx-auto max-w-[680px] py-8 md:py-12">
        <Link
          href="/dashboard"
          className="text-soft-ink hover:text-ink inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" /> Your circles
        </Link>
        <div className="border-line/90 mt-5 rounded-md border bg-[#fffefa]/80 p-6 sm:p-8">
          <span className="text-olive grid size-10 place-items-center rounded-full bg-[#e9e9df]">
            <Circle aria-hidden="true" className="size-4.5" />
          </span>
          <p className="text-olive mt-5 text-[11px] font-semibold tracking-[0.06em] uppercase">
            Start with a name
          </p>
          <h1 className="font-display text-ink mt-1.5 text-[42px] leading-none sm:text-[48px]">
            Make a circle.
          </h1>
          <p className="text-soft-ink mt-3 max-w-lg text-sm leading-6">
            Give your trip, gathering, or favorite group a private place to come
            together.
          </p>
          <div className="mt-7">
            <CircleForm />
          </div>
        </div>
      </section>
    </main>
  );
}
