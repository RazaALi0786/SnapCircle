import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, Images, Settings2, Users } from "lucide-react";
import { AppHeader } from "@/components/shared/app-header";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { MediaUploader } from "@/features/media/media-uploader";
import { UploadDrawer } from "@/features/media/upload-drawer";
import {
  SharedGallery,
  type CircleMediaItem,
} from "@/features/media/shared-gallery";
import { CircleForm } from "@/features/circles/circle-form";
import {
  InvitationManager,
  type CircleInvitation,
} from "@/features/circles/invitation-manager";
import {
  deleteCircleAction,
  removeCircleMemberAction,
} from "@/features/circles/actions";
import { circleIdSchema } from "@/features/circles/schemas";
import { getCurrentUserProfileSummary } from "@/features/profile/display-name";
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
};

type CircleMediaUsage = {
  circle_used_bytes: number | string;
  project_used_bytes: number | string;
  project_limit_bytes: number | string;
  completed_media_count: number | string;
};

const GALLERY_MEDIA_LIMIT = 100;
const GALLERY_SIGNED_URL_TTL_SECONDS = 60 * 60;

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

  const { data: circle, error: circleError } = await supabase
    .from("circles")
    .select("id, name, description, owner_id, created_at")
    .eq("id", circleId)
    .maybeSingle();
  if (circleError || !circle) notFound();

  const { data: memberRows, error: membersError } = await supabase
    .from("circle_members")
    .select("user_id, role, joined_at")
    .eq("circle_id", circleId)
    .order("joined_at", { ascending: true });
  const members = (memberRows ?? []) as CircleMember[];
  const memberIds = members.map((member) => member.user_id);
  const { data: profileRows, error: profilesError } = memberIds.length
    ? await supabase
        .from("profiles")
        .select("id, username, avatar_url")
        .in("id", memberIds)
    : { data: [], error: null };
  const profiles = (profileRows ?? []) as CircleProfile[];
  const profilesById = new Map(
    profiles.map((profile) => [profile.id, profile]),
  );
  const ownerProfile = profilesById.get(circle.owner_id);
  const isOwner = circle.owner_id === user.id;

  const { data: countRows } = await supabase.rpc("get_circle_member_counts", {
    p_circle_ids: [circleId],
  });
  const memberCount = Number(countRows?.[0]?.member_count ?? members.length);

  const { data: mediaUsageRows, error: mediaUsageError } = await supabase.rpc(
    "get_circle_media_usage",
    { p_circle_id: circleId },
  );
  const mediaUsage = (mediaUsageRows?.[0] ?? null) as CircleMediaUsage | null;

  const uploaderNamesById = new Map(
    profiles.map((profile) => [profile.id, profile.username]),
  );

  let orderingAvailable = true;
  let { data: mediaRows, error: mediaError } = await supabase
    .from("media")
    .select(
      "id, uploader_id, storage_path, original_filename, media_type, width, height, display_order, created_at",
    )
    .eq("circle_id", circleId)
    .eq("upload_status", "completed")
    .order("created_at", { ascending: false })
    .limit(GALLERY_MEDIA_LIMIT);

  // Graceful fallback if migration 202612280002_gallery_ordering.sql has not been applied yet.
  if (mediaError?.code === "42703") {
    orderingAvailable = false;
    const fallbackResult = await supabase
      .from("media")
      .select(
        "id, uploader_id, storage_path, original_filename, media_type, width, height, created_at",
      )
      .eq("circle_id", circleId)
      .eq("upload_status", "completed")
      .order("created_at", { ascending: false })
      .limit(GALLERY_MEDIA_LIMIT);
    mediaRows = (fallbackResult.data ?? []).map((row) => ({
      ...row,
      display_order: null,
    }));
    mediaError = fallbackResult.error;
  }

  const galleryMedia = (mediaRows ?? []) as CircleMediaItem[];
  if (mediaError) {
    console.error("Failed to load circle media metadata", {
      circleId,
      code: mediaError.code,
    });
  }

  let signedUrlByPath = new Map<string, string>();
  let signedUrlsError: string | null = null;
  if (!mediaError && galleryMedia.length > 0) {
    const storagePaths = galleryMedia.map((item) => item.storage_path);
    const { data: signedData, error: signError } = await supabase.storage
      .from("circle-media")
      .createSignedUrls(storagePaths, GALLERY_SIGNED_URL_TTL_SECONDS);
    if (signError) {
      console.error("Failed to sign circle media URLs", {
        circleId,
        error: signError.message,
      });
      signedUrlsError = "Shared media could not be loaded right now.";
    } else {
      signedUrlByPath = new Map(
        (signedData ?? [])
          .filter(
            (
              entry,
            ): entry is {
              error: null;
              path: string;
              signedURL: string | null;
              signedUrl: string;
            } => Boolean(entry.path && entry.signedUrl && !entry.error),
          )
          .map((entry) => [entry.path, entry.signedUrl]),
      );
      if (signedUrlByPath.size < storagePaths.length) {
        const failedEntries = (signedData ?? [])
          .filter((entry) => !entry.path || !entry.signedUrl || Boolean(entry.error))
          .map((entry) => ({
            path: entry.path,
            error: entry.error ?? "Missing signed URL",
          }));
        console.error("Partial failure signing circle media URLs", {
          circleId,
          totalPaths: storagePaths.length,
          signedCount: signedUrlByPath.size,
          returnedCount: (signedData ?? []).length,
          failures: failedEntries,
        });
        signedUrlsError = "Some shared media could not be loaded right now.";
      }
    }
  }

  let invitations: CircleInvitation[] = [];
  let invitationsError: string | null = null;
  if (isOwner) {
    const { data, error } = await supabase.rpc("list_circle_invitations", {
      p_circle_id: circleId,
    });
    if (error) {
      invitationsError = "Invitation links could not be loaded.";
    } else {
      invitations = (data ?? []) as CircleInvitation[];
    }
  }

  const { displayName, avatar } = await getCurrentUserProfileSummary(
    supabase,
    user.id,
    user.email,
  );

  return (
    <main className="sc-shell min-h-screen">
      <AppHeader displayName={displayName} email={user.email} avatar={avatar} />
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

        <header className="sc-fade-up border-line/80 mt-3.5 flex flex-wrap items-end justify-between gap-5 border-b pb-5">
          <div className="min-w-0 max-w-3xl">
            <p className="text-olive text-[11px] font-semibold tracking-[0.07em] uppercase">
              Private circle
            </p>
            <h1 className="font-display text-ink mt-1.5 text-[44px] leading-[0.95] tracking-[-0.015em] break-words sm:text-[58px] lg:text-[64px]">
              {circle.name}
            </h1>
            {circle.description && (
              <p className="text-soft-ink mt-2.5 max-w-xl text-sm leading-6">
                {circle.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <dl className="text-soft-ink flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs">
              <div className="inline-flex items-center gap-1.5">
                <Users aria-hidden="true" className="size-3.5" />
                <dt className="sr-only">Members</dt>
                <dd>
                  {memberCount} {memberCount === 1 ? "member" : "members"}
                </dd>
              </div>
              {mediaUsage && (
                <div className="inline-flex items-center gap-1.5">
                  <Images aria-hidden="true" className="size-3.5" />
                  <dt className="sr-only">Media count</dt>
                  <dd>
                    {Number(mediaUsage.completed_media_count)}{" "}
                    {Number(mediaUsage.completed_media_count) === 1
                      ? "memory"
                      : "memories"}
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
                className="bg-ink inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-medium text-white transition hover:bg-[#3a3e36] active:scale-[0.98]"
              >
                <Users aria-hidden="true" className="size-3.5" /> Invite members
              </a>
            )}
          </div>
        </header>

        <div className="mt-4">
          <UploadDrawer>
            {mediaUsageError || !mediaUsage ? (
              <p className="text-destructive text-sm" role="alert">
                Upload storage is unavailable. Apply the media upload migration
                and retry.
              </p>
            ) : (
              <MediaUploader
                circleId={circleId}
                initialCircleUsedBytes={Number(mediaUsage.circle_used_bytes)}
                initialProjectUsedBytes={Number(mediaUsage.project_used_bytes)}
                projectLimitBytes={Number(mediaUsage.project_limit_bytes)}
                completedMediaCount={Number(mediaUsage.completed_media_count)}
              />
            )}
          </UploadDrawer>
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
          items={galleryMedia}
          uploaderNamesById={uploaderNamesById}
          signedUrlByPath={signedUrlByPath}
          totalCompletedCount={
            mediaUsage ? Number(mediaUsage.completed_media_count) : undefined
          }
          mediaError={Boolean(mediaError)}
          signedUrlsError={signedUrlsError}
          canDelete={isOwner}
          canReorder={isOwner}
          orderingAvailable={orderingAvailable}
        />

        <div className="py-8 md:py-10">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-soft-ink text-[11px] font-semibold tracking-[0.07em] uppercase">
              {isOwner ? "Circle details & settings" : "Circle members"}
            </h2>
          </div>
          <div
            className={`grid items-start gap-5 ${
              isOwner ? "lg:grid-cols-3" : "max-w-2xl"
            }`}
          >
            <section
              aria-labelledby="members-heading"
              className="border-line/80 rounded-lg border bg-[#fffefa]/80 p-5"
            >
            <div className="mb-3 flex items-baseline justify-between">
              <h2
                id="members-heading"
                className="text-ink text-base font-semibold"
              >
                People in this circle
              </h2>
              <span className="text-soft-ink text-xs">{memberCount}</span>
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
                      <span className="bg-muted text-ink rounded-full px-2.5 py-0.5 text-[11px] capitalize">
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
                className="border-line/80 rounded-lg border bg-[#fffefa]/80 p-5"
              >
                <div className="mb-4">
                  <p className="text-olive text-[11px] font-semibold tracking-[0.07em] uppercase">
                    Bring someone in
                  </p>
                  <h2
                    id="invitations-heading"
                    className="text-ink mt-1 text-base font-semibold"
                  >
                    Invite members
                  </h2>
                  <p className="text-soft-ink mt-1 text-xs leading-5">
                    Generate a private link with a limited lifetime.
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
                className="border-line/80 rounded-lg border bg-[#fffefa]/80 p-5"
              >
                <div className="mb-4 flex items-center gap-2">
                  <Settings2 aria-hidden="true" className="text-olive size-4" />
                  <h2
                    id="circle-settings-heading"
                    className="text-ink text-base font-semibold"
                  >
                    Circle settings
                  </h2>
                </div>
                <CircleForm
                  circleId={circleId}
                  initialName={circle.name}
                  initialDescription={circle.description}
                />
                <div className="border-line mt-6 border-t pt-5">
                  <p className="text-soft-ink mb-3 text-xs leading-5">
                    Deleting a circle permanently removes its memberships,
                    invitations, and stored media.
                  </p>
                  <ConfirmActionButton
                    action={deleteCircleAction}
                    hiddenFields={{ circleId }}
                    triggerLabel="Delete circle"
                    triggerVariant="destructive"
                    triggerSize="default"
                    title={`Delete "${circle.name}"?`}
                    description="This permanently removes the circle, all memberships, invitations, and uploaded photos and videos. This action cannot be undone."
                    confirmLabel="Delete permanently"
                  />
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
