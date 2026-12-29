import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, ArrowUpRight, Circle, LockKeyhole } from "lucide-react";
import { AppHeader } from "@/components/shared/app-header";
import { Button } from "@/components/ui/button";
import { acceptCircleInvitationAction } from "@/features/circles/actions";
import { invitationTokenSchema } from "@/features/circles/schemas";
import { getCurrentUserProfileSummary } from "@/features/profile/display-name";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

type InvitationPreview = {
  circle_id: string;
  circle_name: string;
  circle_description: string | null;
  owner_username: string;
  expires_at?: string | null;
};

export default async function JoinCirclePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  const { token } = await params;
  const parsedToken = invitationTokenSchema.safeParse(token);
  if (!parsedToken.success) return <InvalidInvitation />;

  if (!isSupabaseConfigured()) redirect("/login");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/join/${parsedToken.data}`)}`);
  }

  const { data: invitationRows, error } = await supabase.rpc(
    "get_circle_invitation_details",
    { p_token: parsedToken.data },
  );
  let invitation = (invitationRows?.[0] ?? null) as InvitationPreview | null;

  if (error?.code === "PGRST202") {
    const fallback = await supabase.rpc("get_circle_invitation", {
      p_token: parsedToken.data,
    });
    if (fallback.error) return <InvitationCheckUnavailable />;
    invitation = (fallback.data?.[0] ?? null) as InvitationPreview | null;
  } else if (error) {
    return <InvitationCheckUnavailable />;
  }

  if (!invitation) return <InvalidInvitation />;

  const [
    { data: currentMembership },
    { displayName, avatar },
    { error: acceptError },
  ] = await Promise.all([
    supabase
      .from("circle_members")
      .select("user_id")
      .eq("circle_id", invitation.circle_id)
      .eq("user_id", user.id)
      .maybeSingle(),
    getCurrentUserProfileSummary(supabase, user.id, user.email),
    searchParams,
  ]);

  return (
    <main className="sc-shell min-h-screen">
      <AppHeader displayName={displayName} email={user.email} avatar={avatar} />
      <section className="sc-fade-up mx-auto flex min-h-[calc(100vh-64px)] max-w-[640px] flex-col justify-center py-8">
        <Link
          href="/dashboard"
          className="text-soft-ink hover:text-ink mb-5 inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" /> Your circles
        </Link>
        <div className="border-line/90 rounded-md border bg-[#fffefa]/80 p-7 sm:p-9">
          <span className="text-olive grid size-12 place-items-center rounded-full bg-[#e9e9df]">
            <Circle aria-hidden="true" className="size-5" />
          </span>
          <p className="text-olive mt-7 text-[11px] font-semibold uppercase">
            You’re invited
          </p>
          <h1 className="font-display text-ink mt-2 text-[48px] leading-none break-words sm:text-[58px]">
            {invitation.circle_name}
          </h1>
          {invitation.circle_description && (
            <p className="text-soft-ink mt-4 text-sm leading-6">
              {invitation.circle_description}
            </p>
          )}
          <p className="text-soft-ink mt-5 flex items-center gap-2 text-xs">
            <LockKeyhole aria-hidden="true" className="size-3.5" />
            Hosted by {invitation.owner_username}
          </p>
          {invitation.expires_at ? (
            <p className="text-soft-ink mt-2 text-xs">
              Valid until{" "}
              {new Intl.DateTimeFormat("en", {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(invitation.expires_at))}
            </p>
          ) : (
            <p className="text-soft-ink mt-2 text-xs">
              Invitation is active. Its expiry is checked again when you join.
            </p>
          )}

          {acceptError === "invalid" && (
            <p
              className="border-destructive/20 bg-destructive/5 text-destructive mt-6 rounded-md border px-4 py-3 text-sm"
              role="alert"
            >
              This invitation is expired, revoked, or no longer valid.
            </p>
          )}

          {currentMembership ? (
            <Link
              href={`/circles/${invitation.circle_id}`}
              className="bg-ink mt-8 inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium text-white transition hover:bg-[#40443c]"
            >
              Open circle <ArrowUpRight aria-hidden="true" />
            </Link>
          ) : (
            <form action={acceptCircleInvitationAction} className="mt-8">
              <input type="hidden" name="token" value={parsedToken.data} />
              <Button
                type="submit"
                size="lg"
                className="h-11 rounded-full px-5"
              >
                Join this circle <ArrowUpRight aria-hidden="true" />
              </Button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

function InvalidInvitation() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6">
      <p className="text-olive text-[11px] font-semibold uppercase">
        Invitation unavailable
      </p>
      <h1 className="font-display text-ink mt-3 text-5xl">
        This link can’t be used.
      </h1>
      <p className="text-soft-ink mt-4 text-sm leading-6">
        It may have expired, been revoked, or been copied incorrectly. Ask the
        circle owner for a new invitation.
      </p>
      <Link
        href="/"
        className="text-ink hover:text-olive mt-7 inline-flex items-center gap-2 text-sm"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Back to SnapCircle
      </Link>
    </main>
  );
}

function InvitationCheckUnavailable() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6">
      <p className="text-olive text-[11px] font-semibold uppercase">
        Invitation check unavailable
      </p>
      <h1 className="font-display text-ink mt-3 text-5xl">
        We couldn’t check this link.
      </h1>
      <p className="text-soft-ink mt-4 text-sm leading-6">
        Refresh the page or ask the circle owner to verify the invitation is
        still active.
      </p>
      <Link
        href="/"
        className="text-ink hover:text-olive mt-7 inline-flex items-center gap-2 text-sm"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Back to SnapCircle
      </Link>
    </main>
  );
}
