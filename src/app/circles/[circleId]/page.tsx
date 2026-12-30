import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, Images, Settings2, Users } from "lucide-react";
import { AppHeader } from "@/components/shared/app-header";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { DeferredMediaUploader } from "@/features/media/deferred-media-uploader";
import {
  GALLERY_PAGE_SIZE,
  loadCircleGalleryPage,
} from "@/features/media/gallery-data";
import { SharedGallery } from "@/features/media/shared-gallery";
import { CircleForm } from "@/features/circles/circle-form";
import { CircleAvatar } from "@/features/circles/circle-avatar";
import { CircleAvatarEditor } from "@/features/circles/circle-avatar-editor";
import {
  isCircleAvatarPresetId,
  type CircleAvatarPresetId,
} from "@/features/circles/avatar-presets";
import {
  CIRCLE_AVATAR_SIGNED_URL_TTL_SECONDS,
  CIRCLE_AVATARS_BUCKET,
  isValidCircleAvatarPathForCircle,
  type CircleAvatarSnapshot,
  type CircleAvatarType,
} from "@/features/circles/avatar-schemas";
import {
  InvitationManager,
  type CircleInvitation,
} from "@/features/circles/invitation-manager";
import {
  deleteCircleAction,
  removeCircleMemberAction,
} from "@/features/circles/actions";
import { circleIdSchema } from "@/features/circles/schemas";
import {
  getFallbackDisplayName,
  resolveUserAvatarForDisplay,
} from "@/features/profile/display-name";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

type CircleMember = {
  user_id: string;
  role: "owner" | "member";
  joined_at: string;
};

type CircleProfile = {
  id: string;
  username: string;
  avatar_url: string | null;
  avatar_type?: string | null;
  avatar_preset_id?: string | null;
  avatar_path?: string | null;
};

type CircleDetailRow = {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  created_at: string;
  updated_at?: string | null;
  avatar_type?: string | null;
  avatar_preset_id?: string | null;
  avatar_path?: string | null;
};

function toCircleAvatarSnapshot(row: CircleDetailRow): CircleAvatarSnapshot {
  const avatarType: CircleAvatarType =
    row.avatar_type === "preset" || row.avatar_type === "custom"
      ? row.avatar_type
      : "none";
  const avatarPresetId: CircleAvatarPresetId | null =
    avatarType === "preset" &&
    row.avatar_preset_id &&
    isCircleAvatarPresetId(row.avatar_preset_id)
      ? row.avatar_preset_id
      : null;

  return {
    avatarType:
      avatarType === "preset" && !avatarPresetId ? "none" : avatarType,
    avatarPresetId,
    updatedAt: row.updated_at ?? null,
  };
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

export default async function CircleDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ circleId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  const { circleId: rawCircleId } = await params;
  const parsedCircleId = circleIdSchema.safeParse(rawCircleId);
  if (!parsedCircleId.success) notFound();
  const circleId = parsedCircleId.data;
  const query = await searchParams;

  if (!isSupabaseConfigured()) {
    redirect(`/login?next=${encodeURIComponent(`/circles/${circleId}`)}`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    redirect(`/login?next=${encodeURIComponent(`/circles/${circleId}`)}`);

  let circleAvatarMigrationReady = true;
  let circleRow: CircleDetailRow | null = null;
  const primaryCircle = await supabase
    .from("circles")
    .select(
      "id, name, description, owner_id, created_at, updated_at, avatar_type, avatar_preset_id, avatar_path",
    )
    .eq("id", circleId)
    .maybeSingle();

  if (!primaryCircle.error) {
    circleRow = (primaryCircle.data as CircleDetailRow | null) ?? null;
  } else if (primaryCircle.error.code === "42703") {
    circleAvatarMigrationReady = false;
    const fallbackCircle = await supabase
      .from("circles")
      .select("id, name, description, owner_id, created_at")
      .eq("id", circleId)
      .maybeSingle();
    if (fallbackCircle.error) notFound();
    circleRow = (fallbackCircle.data as CircleDetailRow | null) ?? null;
  } else {
    notFound();
  }

  if (!circleRow) notFound();
  const circle = circleRow;
  const circleAvatar = toCircleAvatarSnapshot(circle);
  const isOwner = circle.owner_id === user.id;

  // Circle access is now verified via RLS on `public.circles`. Run all
  // independent circle sub-queries in parallel (no global advisory-lock
  // media-usage scan on page view; that loads lazily inside the upload drawer).
  const [
    circleCustomAvatarUrl,
    membersOutcome,
    countOutcome,
    completedCountOutcome,
    galleryPage,
    invitationsOutcome,
  ] = await Promise.all([
    circleAvatar.avatarType === "custom" &&
    isValidCircleAvatarPathForCircle(circle.id, circle.avatar_path)
      ? supabase.storage
          .from(CIRCLE_AVATARS_BUCKET)
          .createSignedUrl(
            circle.avatar_path,
            CIRCLE_AVATAR_SIGNED_URL_TTL_SECONDS,
          )
          .then(({ data: signedAvatar, error: signAvatarError }) => {
            if (signAvatarError || !signedAvatar?.signedUrl) {
              console.warn(
                "Failed to sign circle avatar on circle detail page",
                { stage: "sign_circle_avatar" },
              );
              return null;
            }
            return signedAvatar.signedUrl;
          })
      : Promise.resolve(null),
    supabase
      .from("circle_members")
      .select("user_id, role, joined_at")
      .eq("circle_id", circleId)
      .order("joined_at", { ascending: true }),
    supabase.rpc("get_circle_member_counts", {
      p_circle_ids: [circleId],
    }),
    supabase
      .from("media")
      .select("id", { count: "exact", head: true })
      .eq("circle_id", circleId)
      .eq("upload_status", "completed"),
    loadCircleGalleryPage(supabase, {
      circleId,
      sortMode: "custom",
      cursor: null,
      currentUser: { id: user.id, email: user.email },
      pageSize: GALLERY_PAGE_SIZE,
    }),
    isOwner
      ? supabase.rpc("list_circle_invitations", {
          p_circle_id: circleId,
        })
      : Promise.resolve({ data: [], error: null }),
  ]);

  const membersError = membersOutcome.error;
  const members = (membersOutcome.data ?? []) as CircleMember[];
  const memberIds = members.map((member) => member.user_id);

  let profileRows: unknown[] | null = [];
  let profilesError: { code?: string } | null = null;
  if (memberIds.length > 0) {
    const primaryProfiles = await supabase
      .from("profiles")
      .select(
        "id, username, avatar_url, avatar_type, avatar_preset_id, avatar_path",
      )
      .in("id", memberIds);

    if (primaryProfiles.error?.code === "42703") {
      const fallbackProfiles = await supabase
        .from("profiles")
        .select("id, username, avatar_url")
        .in("id", memberIds);
      profileRows = fallbackProfiles.data;
      profilesError = fallbackProfiles.error;
    } else {
      profileRows = primaryProfiles.data;
      profilesError = primaryProfiles.error;
    }
  }
  const profiles = (profileRows ?? []) as CircleProfile[];
  const profilesById = new Map(
    profiles.map((profile) => [profile.id, profile]),
  );
  const ownerProfile = profilesById.get(circle.owner_id);
  const currentUserProfile = profilesById.get(user.id);
  const currentUserAvatar = await resolveUserAvatarForDisplay(
    supabase,
    user.id,
    currentUserProfile,
  );

  const memberCount = Number(
    countOutcome.data?.[0]?.member_count ?? members.length,
  );
  const totalCompletedCount =
    !completedCountOutcome.error &&
    typeof completedCountOutcome.count === "number"
      ? completedCountOutcome.count
      : undefined;

  const invitations: CircleInvitation[] =
    isOwner && !invitationsOutcome.error
      ? ((invitationsOutcome.data ?? []) as CircleInvitation[])
      : [];
  const invitationsError =
    isOwner && invitationsOutcome.error
      ? "Invitation links could not be loaded."
      : null;

  const initialGallerySortMode =
    galleryPage.ok && galleryPage.hasCustomOrder ? "custom" : "recent";

  const currentUsername = profilesById.get(user.id)?.username?.trim();
  const displayName = currentUsername || getFallbackDisplayName(user.email);

  return (
    <main className="sc-shell min-h-screen">
      <AppHeader
        displayName={displayName}
        email={user.email}
        avatar={currentUserAvatar}
      />
      <section className="py-4 md:py-6">
        <Link
          href="/dashboard"
          className="group text-soft-ink hover:text-ink inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
        >
          <ArrowLeft
            aria-hidden="true"
            className="size-3.5 transition-transform duration-200 group-hover:-translate-x-0.5"
          />
          All circles
        </Link>

        <header className="sc-fade-up border-line/90 relative mt-3 overflow-hidden rounded-2xl border bg-[#fffefa] p-5 shadow-[0_20px_48px_-34px_rgba(37,39,34,0.2)] sm:mt-4 sm:p-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-[#f3e6de] opacity-55 blur-3xl sm:size-80"
          />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-6">
            <div className="flex max-w-3xl min-w-0 items-start gap-4 sm:items-center sm:gap-5">
              <CircleAvatar
                name={circle.name}
                avatarType={circleAvatar.avatarType}
                avatarPresetId={circleAvatar.avatarPresetId}
                customImageUrl={circleCustomAvatarUrl}
                tone={isOwner ? "owned" : "joined"}
                size="xl"
                decorative
                className="mt-0.5 shrink-0 ring-1 ring-black/[0.06] sm:mt-0 sm:size-20"
              />
              <div className="min-w-0">
                <p className="text-soft-ink inline-flex items-center gap-2 text-xs font-medium">
                  <span
                    aria-hidden="true"
                    className={`size-1.5 rounded-full ${
                      isOwner ? "bg-[#b86646]" : "bg-olive"
                    }`}
                  />
                  <span>
                    {isOwner ? "Private circle · Owner" : "Private circle"}
                  </span>
                </p>
                <h1 className="font-display text-ink mt-1.5 text-[34px] leading-[1.06] tracking-[-0.018em] text-balance break-words min-[390px]:text-[38px] sm:text-[48px] sm:leading-[1.04] lg:text-[54px]">
                  {circle.name}
                </h1>
                {circle.description && (
                  <p className="text-soft-ink mt-2 max-w-[54ch] text-sm leading-6 sm:mt-2.5">
                    {circle.description}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:items-end">
              <dl className="text-soft-ink flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs tabular-nums">
                <div className="inline-flex items-center gap-1.5">
                  <Users aria-hidden="true" className="size-3.5 opacity-80" />
                  <dt className="sr-only">Members</dt>
                  <dd>
                    {memberCount} {memberCount === 1 ? "member" : "members"}
                  </dd>
                </div>
                {typeof totalCompletedCount === "number" && (
                  <div className="inline-flex items-center gap-1.5">
                    <Images
                      aria-hidden="true"
                      className="size-3.5 opacity-80"
                    />
                    <dt className="sr-only">Media count</dt>
                    <dd>
                      {totalCompletedCount}{" "}
                      {totalCompletedCount === 1 ? "memory" : "memories"}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="sr-only">Host</dt>
                  <dd>By {ownerProfile?.username ?? "circle owner"}</dd>
                </div>
                <div>
                  <dt className="sr-only">Created date</dt>
                  <dd>{formatDate(circle.created_at)}</dd>
                </div>
              </dl>
              {isOwner && (
                <a
                  href="#circle-invitations"
                  className="bg-ink inline-flex h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-full px-5 text-xs font-medium text-white shadow-[0_8px_18px_-12px_rgba(37,39,34,0.45)] transition hover:bg-[#3a3e36] active:scale-[0.98] sm:h-9 sm:w-auto"
                >
                  <Users aria-hidden="true" className="size-3.5" /> Invite
                  members
                </a>
              )}
            </div>
          </div>
        </header>

        <div className="mt-4">
          <DeferredMediaUploader circleId={circleId} />
        </div>

        {query.error && (
          <p
            className="border-destructive/20 bg-destructive/5 text-destructive mt-5 rounded-lg border px-4 py-3 text-sm"
            role="alert"
          >
            {query.error === "remove-member"
              ? "That member could not be removed. Only an owner can manage members."
              : query.error === "revoke-invite"
                ? "That invitation could not be revoked."
                : query.error === "delete-storage"
                  ? "Circle files could not be cleaned up, so the circle was kept. Please retry."
                  : "That circle action could not be completed."}
          </p>
        )}

        {membersErrors(membersError, profilesError) && (
          <p
            className="border-destructive/20 bg-destructive/5 text-destructive mt-5 rounded-lg border px-4 py-3 text-sm"
            role="alert"
          >
            Member information could not be fully loaded. Refresh to try again.
          </p>
        )}

        <SharedGallery
          circleId={circleId}
          items={galleryPage.ok ? galleryPage.items : []}
          totalCompletedCount={totalCompletedCount}
          initialSortMode={initialGallerySortMode}
          initialHasMore={galleryPage.ok ? galleryPage.hasMore : false}
          initialNextCursor={galleryPage.ok ? galleryPage.nextCursor : null}
          mediaError={!galleryPage.ok}
          signedUrlsError={galleryPage.ok ? galleryPage.signedUrlsError : null}
          canDelete={isOwner}
          canReorder={isOwner}
          hasCustomOrder={galleryPage.ok ? galleryPage.hasCustomOrder : false}
          orderingAvailable={
            galleryPage.ok ? galleryPage.orderingAvailable : true
          }
        />

        <div className="py-8 md:py-10">
          <div className="mb-5 flex items-center gap-3">
            <h2 className="text-soft-ink shrink-0 text-[11px] font-semibold tracking-[0.06em] uppercase">
              {isOwner ? "Circle details & settings" : "Circle members"}
            </h2>
            <span aria-hidden="true" className="bg-line/90 h-px flex-1" />
          </div>
          <div
            className={`grid items-start gap-5 ${
              isOwner ? "lg:grid-cols-2" : "max-w-2xl"
            }`}
          >
            <section
              aria-labelledby="members-heading"
              className="border-line/90 rounded-2xl border bg-[#fffefa] p-5 shadow-[0_14px_34px_-28px_rgba(37,39,34,0.2)] sm:p-6"
            >
              <div className="mb-3 flex items-baseline justify-between">
                <h2
                  id="members-heading"
                  className="font-display text-ink text-[22px] leading-tight"
                >
                  People in this circle
                </h2>
                <span className="text-soft-ink text-xs font-medium tabular-nums">
                  {memberCount}
                </span>
              </div>
              <ul className="divide-line/80 divide-y">
                {members.map((member) => {
                  const profile = profilesById.get(member.user_id);
                  const name = profile?.username ?? "Member";
                  return (
                    <li
                      key={member.user_id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {profile?.avatar_url ? (
                          <span
                            role="img"
                            aria-label={`${name}'s avatar`}
                            className="size-9 shrink-0 rounded-full bg-cover bg-center"
                            style={{
                              backgroundImage: `url('${profile.avatar_url}')`,
                            }}
                          />
                        ) : (
                          <span className="text-olive grid size-9 shrink-0 place-items-center rounded-full bg-[#e8e9df] text-xs font-semibold">
                            {name.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-ink truncate text-sm font-medium">
                            {name}
                            {member.user_id === user.id && (
                              <span className="text-soft-ink ml-1.5 font-normal">
                                You
                              </span>
                            )}
                          </p>
                          <p className="text-soft-ink text-xs">
                            Joined {formatDate(member.joined_at)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                            member.role === "owner"
                              ? "border-[#e4cfc2] bg-[#f3e6de]/75 text-[#964e32]"
                              : "border-line text-olive bg-[#f4f3ec]"
                          }`}
                        >
                          {member.role}
                        </span>
                        {isOwner && member.user_id !== circle.owner_id && (
                          <ConfirmActionButton
                            action={removeCircleMemberAction}
                            hiddenFields={{
                              circleId,
                              userId: member.user_id,
                            }}
                            triggerLabel="Remove"
                            triggerVariant="ghost"
                            triggerSize="sm"
                            triggerClassName="min-h-10 sm:min-h-8"
                            title={`Remove ${name}?`}
                            description={`${name} will immediately lose access to this circle and its private media. They can rejoin only with a new invitation link.`}
                            confirmLabel="Remove member"
                          />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            {isOwner && (
              <>
                <section
                  id="circle-invitations"
                  aria-labelledby="invitations-heading"
                  className="border-line/90 rounded-2xl border bg-[#fffefa] p-5 shadow-[0_14px_34px_-28px_rgba(37,39,34,0.2)] sm:p-6"
                >
                  <div className="mb-4">
                    <h2
                      id="invitations-heading"
                      className="font-display text-ink text-[22px] leading-tight"
                    >
                      Invite members
                    </h2>
                    <p className="text-soft-ink mt-1 text-xs leading-5">
                      Generate a private expiring link to bring someone into
                      this circle.
                    </p>
                  </div>
                  {invitationsError ? (
                    <p className="text-destructive text-sm" role="alert">
                      {invitationsError}
                    </p>
                  ) : (
                    <InvitationManager
                      circleId={circleId}
                      invitations={invitations}
                    />
                  )}
                </section>

                <section
                  aria-labelledby="circle-settings-heading"
                  className="border-line/90 rounded-2xl border bg-[#fffefa] p-5 shadow-[0_14px_34px_-28px_rgba(37,39,34,0.2)] sm:p-6 lg:col-span-2"
                >
                  <div className="mb-5 flex items-center gap-2">
                    <Settings2
                      aria-hidden="true"
                      className="text-olive size-4"
                    />
                    <h2
                      id="circle-settings-heading"
                      className="font-display text-ink text-[22px] leading-tight"
                    >
                      Circle settings
                    </h2>
                  </div>
                  <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
                    <CircleAvatarEditor
                      circleId={circleId}
                      circleName={circle.name}
                      initialAvatar={circleAvatar}
                      initialCustomImageUrl={circleCustomAvatarUrl}
                      avatarMigrationReady={circleAvatarMigrationReady}
                    />
                    <div className="border-line border-t pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
                      <CircleForm
                        circleId={circleId}
                        initialName={circle.name}
                        initialDescription={circle.description}
                      />
                    </div>
                  </div>
                  <div className="border-destructive/20 bg-destructive/[0.04] mt-6 rounded-lg border p-4">
                    <p className="text-destructive text-xs font-semibold tracking-[0.05em] uppercase">
                      Danger zone
                    </p>
                    <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-soft-ink max-w-xl text-xs leading-5">
                        Deleting a circle permanently removes its memberships,
                        invitations, and stored media.
                      </p>
                      <ConfirmActionButton
                        action={deleteCircleAction}
                        hiddenFields={{ circleId }}
                        triggerLabel="Delete circle"
                        triggerVariant="destructive"
                        triggerSize="default"
                        triggerClassName="h-11 w-full rounded-full px-5 sm:h-10 sm:w-auto shrink-0"
                        title={`Delete "${circle.name}"?`}
                        description="This permanently removes the circle, all memberships, invitations, and uploaded photos and videos. This action cannot be undone."
                        confirmLabel="Delete permanently"
                      />
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

function membersErrors(memberError: unknown, profileError: unknown) {
  return Boolean(memberError || profileError);
}
