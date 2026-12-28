import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AuthForm } from "@/features/auth/auth-form";
import { getSafeRedirectPath } from "@/features/auth/redirect";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  await connection();
  const { next } = await searchParams;
  const redirectTo = getSafeRedirectPath(next);
  const configured = isSupabaseConfigured();
  if (configured) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) redirect(redirectTo);
  }

  return (
    <AuthForm mode="signup" configured={configured} redirectTo={redirectTo} />
  );
}
