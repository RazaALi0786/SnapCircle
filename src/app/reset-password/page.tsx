import { connection } from "next/server";
import { ResetPasswordForm } from "@/features/auth/reset-password-form";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const configured = isSupabaseConfigured();

  if (params.error === "recovery-expired") {
    return (
      <ResetPasswordForm
        hasValidSession={false}
        configured={configured}
        initialError="That password reset link could not be verified or has expired. Request a new link and open it in the same browser."
      />
    );
  }

  let hasValidSession = false;
  if (configured) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    hasValidSession = Boolean(user);
  }

  return (
    <ResetPasswordForm
      hasValidSession={hasValidSession}
      configured={configured}
    />
  );
}
