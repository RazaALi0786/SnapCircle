import { connection } from "next/server";
import { ForgotPasswordForm } from "@/features/auth/forgot-password-form";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default async function ForgotPasswordPage() {
  await connection();
  const configured = isSupabaseConfigured();

  return <ForgotPasswordForm configured={configured} />;
}
