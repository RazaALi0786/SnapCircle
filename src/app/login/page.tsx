import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AuthForm } from "@/features/auth/auth-form";
import { getSafeRedirectPath } from "@/features/auth/redirect";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string | string[];
    error?: string;
  }>;
}) {
  await connection();
  const params = await searchParams;
  const redirectTo = getSafeRedirectPath(params.next);
  const configured = isSupabaseConfigured();
  if (configured) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) redirect(redirectTo);
  }

  return (
    <AuthForm
      mode="login"
      configured={configured}
      redirectTo={redirectTo}
      errorMessage={
        params.error === "confirmation"
          ? "That confirmation link could not be verified. Request a new signup email and try again."
          : undefined
      }
    />
  );
}
