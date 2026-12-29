import type { EmailOtpType } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { getSafeRedirectPath } from "@/features/auth/redirect";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const next = getSafeRedirectPath(
    request.nextUrl.searchParams.get("next") ?? undefined,
  );
  const supabase = await createClient();
  const code = request.nextUrl.searchParams.get("code");

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, request.nextUrl.origin));
    }
  } else {
    const tokenHash = request.nextUrl.searchParams.get("token_hash");
    const type = request.nextUrl.searchParams.get("type");

    if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: type as EmailOtpType,
      });
      if (!error) {
        return NextResponse.redirect(new URL(next, request.nextUrl.origin));
      }
    }
  }

  const fallbackPath =
    next === "/reset-password"
      ? "/reset-password?error=recovery-expired"
      : "/login?error=confirmation";

  return NextResponse.redirect(new URL(fallbackPath, request.nextUrl.origin));
}
