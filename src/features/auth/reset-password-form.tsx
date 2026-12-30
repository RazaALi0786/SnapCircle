"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, ClockAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  AuthField,
  AuthNotice,
  AuthSubmitButton,
} from "@/features/auth/auth-field";
import { AuthShell } from "@/features/auth/auth-shell";
import { createClient } from "@/lib/supabase/client";
import { resetPasswordSchema } from "@/lib/validations/auth";

type ResetPasswordFormProps = {
  hasValidSession: boolean;
  configured: boolean;
  initialError?: string;
};

type FieldName = "password" | "confirmPassword";

export function ResetPasswordForm({
  hasValidSession,
  configured,
  initialError,
}: ResetPasswordFormProps) {
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [formMessage, setFormMessage] = useState<string | null>(
    initialError ??
      (configured
        ? null
        : "Connect your Supabase project by adding its URL and anon or publishable key to .env.local."),
  );
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormMessage(null);

    const formData = new FormData(event.currentTarget);
    const parsed = resetPasswordSchema.safeParse({
      password: String(formData.get("password") ?? ""),
      confirmPassword: String(formData.get("confirmPassword") ?? ""),
    });

    if (!parsed.success) {
      const fieldErrors: Partial<Record<FieldName, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "password" || field === "confirmPassword") {
          fieldErrors[field] ??= issue.message;
        }
      }
      setErrors(fieldErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });

      if (error) {
        const isExpiredSession =
          error.status === 401 ||
          /session missing|expired|invalid.*token|reauthentication/i.test(
            error.message,
          );
        const isSamePassword =
          error.code === "same_password" ||
          /different from the old password/i.test(error.message);

        if (isExpiredSession) {
          setFormMessage(
            "Your recovery link has expired. Request a new password reset link and try again.",
          );
        } else if (isSamePassword) {
          setFormMessage(
            "Choose a new password that differs from your current password.",
          );
        } else {
          setFormMessage(
            "Your password could not be updated right now. Please try again.",
          );
        }
        return;
      }

      // Sign out the temporary recovery session so the user signs back in cleanly
      // with their new password. Never fail the completed update if sign-out hiccups.
      try {
        await supabase.auth.signOut();
      } catch {
        // Password change already succeeded.
      }

      setIsSuccess(true);
    } catch {
      setFormMessage(
        "Your password could not be updated right now. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell backHref="/login" backLabel="Back to log in">
      {isSuccess ? (
        <div className="space-y-5" role="status">
          <span className="text-olive inline-grid size-11 place-items-center rounded-full border border-[#d6dbcb] bg-[#eef0e6]">
            <CheckCircle2 aria-hidden="true" className="size-5" />
          </span>
          <div className="space-y-2.5">
            <h1 className="font-display text-ink text-[34px] leading-[1.08] tracking-[-0.018em] text-balance sm:text-[40px]">
              You’re all set.
            </h1>
            <p className="text-soft-ink max-w-[38ch] text-sm leading-6">
              Your password has been updated. Sign in with your new password to
              continue to your circles.
            </p>
          </div>
          <Link
            href="/login"
            className={buttonVariants({
              size: "lg",
              className:
                "bg-ink focus-visible:ring-olive/40 h-11 w-full rounded-full text-sm font-medium text-[#fffefa] hover:bg-[#363932] focus-visible:ring-3",
            })}
          >
            Continue to log in
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
      ) : !hasValidSession ? (
        <div className="space-y-5">
          <span className="inline-grid size-11 place-items-center rounded-full border border-[#e4cfc2] bg-[#f3e6de] text-[#964e32]">
            <ClockAlert aria-hidden="true" className="size-5" />
          </span>
          <div className="space-y-2.5">
            <h1 className="font-display text-ink text-[34px] leading-[1.08] tracking-[-0.018em] text-balance sm:text-[38px]">
              This reset link isn’t active.
            </h1>
            <p className="text-soft-ink max-w-[38ch] text-sm leading-6">
              {formMessage ??
                "The password reset link may have expired or was opened in a different browser. Request a new link to continue."}
            </p>
          </div>
          <Link
            href="/forgot-password"
            className={buttonVariants({
              size: "lg",
              className:
                "bg-ink focus-visible:ring-olive/40 h-11 w-full rounded-full text-sm font-medium text-[#fffefa] hover:bg-[#363932] focus-visible:ring-3",
            })}
          >
            Request a new reset link
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <h1 className="font-display text-ink text-[34px] leading-[1.08] tracking-[-0.018em] text-balance sm:text-[40px]">
              Choose a new password.
            </h1>
            <p className="text-soft-ink max-w-[38ch] text-sm leading-6">
              Pick a strong password you don’t use elsewhere.
            </p>
          </div>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit} noValidate>
            <AuthField
              id="password"
              name="password"
              label="New password"
              isPassword
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={72}
              error={errors.password}
              hint="Use 8 to 72 characters."
              onValueChange={() =>
                setErrors((current) => ({ ...current, password: undefined }))
              }
            />

            <AuthField
              id="confirmPassword"
              name="confirmPassword"
              label="Confirm new password"
              isPassword
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={72}
              error={errors.confirmPassword}
              onValueChange={() =>
                setErrors((current) => ({
                  ...current,
                  confirmPassword: undefined,
                }))
              }
            />

            {formMessage && <AuthNotice tone="error">{formMessage}</AuthNotice>}

            <div className="pt-1">
              <AuthSubmitButton
                isSubmitting={isSubmitting}
                loadingLabel="Updating password…"
              >
                <span>Update password</span>
                <ArrowUpRight aria-hidden="true" />
              </AuthSubmitButton>
            </div>
          </form>
        </>
      )}
    </AuthShell>
  );
}
