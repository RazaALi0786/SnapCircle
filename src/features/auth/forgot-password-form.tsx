"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  AuthField,
  AuthNotice,
  AuthSubmitButton,
} from "@/features/auth/auth-field";
import { AuthShell } from "@/features/auth/auth-shell";
import { createClient } from "@/lib/supabase/client";
import { forgotPasswordSchema } from "@/lib/validations/auth";

type ForgotPasswordFormProps = {
  configured: boolean;
};

const GENERIC_SUCCESS_MESSAGE =
  "If an account exists for that email address, we’ve sent a password reset link. Check your inbox and spam folder.";

export function ForgotPasswordForm({ configured }: ForgotPasswordFormProps) {
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formMessage, setFormMessage] = useState<string | null>(
    configured
      ? null
      : "Connect your Supabase project by adding its URL and anon or publishable key to .env.local.",
  );
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormMessage(null);
    setSuccessMessage(null);

    const rawEmail = String(
      new FormData(event.currentTarget).get("email") ?? "",
    );
    const parsed = forgotPasswordSchema.safeParse({ email: rawEmail });
    if (!parsed.success) {
      setEmailError(
        parsed.error.issues[0]?.message ?? "Enter a valid email address.",
      );
      return;
    }

    setEmailError(null);

    if (!configured) {
      setFormMessage(
        "Supabase is not configured yet. Add the URL and anon or publishable key from your project settings to .env.local.",
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const supabase = createClient();
      const redirectTo = new URL(
        "/auth/callback?next=%2Freset-password",
        window.location.origin,
      ).toString();

      const { error } = await supabase.auth.resetPasswordForEmail(
        parsed.data.email,
        { redirectTo },
      );

      if (error) {
        const isRateLimited =
          error.status === 429 ||
          /rate limit|too many requests|after \d+ seconds/i.test(error.message);

        setFormMessage(
          isRateLimited
            ? "Too many reset requests right now. Please wait a minute and try again."
            : "We could not send a reset email right now. Please try again in a moment.",
        );
        return;
      }

      setSuccessMessage(GENERIC_SUCCESS_MESSAGE);
    } catch {
      setFormMessage(
        "We could not send a reset email right now. Please try again in a moment.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell backHref="/login" backLabel="Back to log in">
      <div className="space-y-3">
        <h1 className="font-display text-ink text-[34px] leading-[1.08] tracking-[-0.018em] text-balance sm:text-[40px]">
          Reset your password.
        </h1>
        <p className="text-soft-ink max-w-[38ch] text-sm leading-6">
          Enter the email address for your account and we’ll send a link to
          choose a new password.
        </p>
      </div>

      <form className="mt-8 space-y-5" onSubmit={handleSubmit} noValidate>
        <AuthField
          id="email"
          name="email"
          type="email"
          label="Email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          error={emailError ?? undefined}
          onValueChange={() => setEmailError(null)}
        />

        {formMessage && <AuthNotice tone="error">{formMessage}</AuthNotice>}
        {successMessage && (
          <AuthNotice tone="success">{successMessage}</AuthNotice>
        )}

        <div className="pt-1">
          <AuthSubmitButton
            isSubmitting={isSubmitting}
            loadingLabel="Sending link…"
          >
            <span>Send reset link</span>
            <ArrowUpRight aria-hidden="true" />
          </AuthSubmitButton>
        </div>
      </form>

      <p className="border-line/70 text-soft-ink mt-7 border-t pt-5 text-center text-sm">
        Remembered your password?{" "}
        <Link
          href="/login"
          className={buttonVariants({
            variant: "link",
            className:
              "text-ink hover:text-olive h-auto p-0 font-semibold underline-offset-4",
          })}
        >
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
