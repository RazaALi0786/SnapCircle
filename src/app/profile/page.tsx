import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/shared/app-header";
import { isAvatarPresetId, type AvatarPresetId } from "@/features/profile/presets";
import { ProfileEditor } from "@/features/profile/profile-editor";
import { getFallbackDisplayName } from "@/features/profile/display-name";
import type { AvatarType, ProfileSnapshot } from "@/features/profile/schemas";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

type RawProfileRow = {
  id: string;
  username: string;
  avatar_type?: string | null;
  avatar_preset_id?: string | null;
  avatar_path?: string | null;
  updated_at: string | null;
};

const PROFILE_AVATARS_BUCKET = "profile-avatars";
const AVATAR_SIGNED_URL_TTL_SECONDS = 60 * 60;

function toSnapshot(row: RawProfileRow): ProfileSnapshot {
  const avatarType: AvatarType =
    row.avatar_type === "preset" || row.avatar_type === "custom"
      ? row.avatar_type
      : "none";
  const avatarPresetId: AvatarPresetId | null =
    avatarType === "preset" &&
    row.avatar_preset_id &&
    isAvatarPresetId(row.avatar_preset_id)
      ? row.avatar_preset_id
      : null;

  return {
    username: row.username,
    avatarType: avatarType === "preset" && !avatarPresetId ? "none" : avatarType,
    avatarPresetId,
    updatedAt: row.updated_at,
  };
}

export default async function ProfilePage() {
  await connection();
  if (!isSupabaseConfigured()) redirect("/login?next=%2Fprofile");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Fprofile");

  const headerDisplayName = getFallbackDisplayName(user.email);

  let profile: ProfileSnapshot | null = null;
  let initialCustomImageUrl: string | null = null;
  let avatarMigrationReady = true;
  let loadError: string | null = null;

  const primary = await supabase
    .from("profiles")
    .select(
      "id, username, avatar_type, avatar_preset_id, avatar_path, updated_at",
    )
    .eq("id", user.id)
    .maybeSingle();

  if (!primary.error) {
    if (!primary.data) {
      loadError = "Your profile record could not be found.";
    } else {
      const row = primary.data as RawProfileRow;
      profile = toSnapshot(row);

      if (profile.avatarType === "custom" && row.avatar_path) {
        const { data: signedData, error: signError } = await supabase.storage
          .from(PROFILE_AVATARS_BUCKET)
          .createSignedUrl(row.avatar_path, AVATAR_SIGNED_URL_TTL_SECONDS);

        if (signError || !signedData?.signedUrl) {
          console.warn("Failed to sign active profile avatar on profile page", {
            stage: "sign_profile_avatar",
          });
        } else {
          initialCustomImageUrl = signedData.signedUrl;
        }
      }
    }
  } else if (primary.error.code === "42703") {
    avatarMigrationReady = false;
    const fallback = await supabase
      .from("profiles")
      .select("id, username, updated_at")
      .eq("id", user.id)
      .maybeSingle();

    if (fallback.error) {
      console.error("Failed to load profile page (fallback)", {
        code: fallback.error.code,
      });
      loadError = "Your profile could not be loaded right now. Refresh to try again.";
    } else if (!fallback.data) {
      loadError = "Your profile record could not be found.";
    } else {
      profile = toSnapshot(fallback.data as RawProfileRow);
    }
  } else {
    console.error("Failed to load profile page", {
      code: primary.error.code,
    });
    loadError = "Your profile could not be loaded right now. Refresh to try again.";
  }

  return (
    <main className="sc-shell min-h-screen">
      <AppHeader
        displayName={profile?.username ?? headerDisplayName}
        email={user.email}
        avatar={
          profile
            ? {
                avatarType: profile.avatarType,
                avatarPresetId: profile.avatarPresetId,
                customImageUrl: initialCustomImageUrl,
              }
            : undefined
        }
      />

      <section className="sc-fade-up mx-auto max-w-[680px] py-8 md:py-12">
        <Link
          href="/dashboard"
          className="group text-soft-ink hover:text-ink inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
        >
          <ArrowLeft
            aria-hidden="true"
            className="size-3.5 transition-transform duration-200 group-hover:-translate-x-0.5"
          />
          Back to dashboard
        </Link>

        <div className="border-line/90 mt-5 rounded-xl border bg-[#fffefa]/90 p-6 sm:p-8">
          <p className="text-[11px] font-semibold tracking-[0.07em] text-[#964e32] uppercase">
            Account
          </p>
          <h1 className="font-display text-ink mt-1.5 text-[40px] leading-none sm:text-[46px]">
            Your profile.
          </h1>
          <p className="text-soft-ink mt-2.5 max-w-lg text-sm leading-6">
            Update how your name and avatar appear to members inside your
            private circles.
          </p>

          <div className="mt-7">
            {loadError || !profile ? (
              <div
                role="alert"
                className="border-destructive/20 bg-destructive/5 text-destructive flex items-start gap-2.5 rounded-lg border px-4 py-3.5 text-sm leading-6"
              >
                <AlertCircle
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0"
                />
                <span>
                  {loadError ?? "Your profile could not be loaded right now."}
                </span>
              </div>
            ) : (
              <ProfileEditor
                initialProfile={profile}
                initialCustomImageUrl={initialCustomImageUrl}
                email={user.email}
                avatarMigrationReady={avatarMigrationReady}
              />
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
