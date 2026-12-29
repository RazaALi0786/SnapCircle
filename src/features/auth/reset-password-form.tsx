"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, CheckCircle2, Circle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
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
    <main className="mx-auto grid min-h-screen w-full max-w-[1440px] items-stretch px-4 py-4 sm:px-7 md:grid-cols-2 md:gap-8 md:py-7">
      <section
        className="relative hidden min-h-[calc(100vh-3.5rem)] overflow-hidden rounded-[5px] bg-[#b9b7a9] bg-cover bg-center md:block"
        style={{
          backgroundImage:
            "url('https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1400&q=85')",
        }}
        aria-label="Sunlit landscape"
        role="img"
      >
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/5 to-black/10" />
        <Link
          href="/"
          className="absolute top-8 left-8 flex items-center gap-2.5 text-white"
        >
          <span className="grid size-8 place-items-center rounded-full border border-white/50">
            <Circle aria-hidden="true" className="size-[15px]" />
          </span>
          <span className="text-[17px] font-semibold">snapcircle</span>
        </Link>
        <p className="font-display absolute bottom-8 left-8 max-w-sm text-[42px] leading-[1.02] text-white">
          Every view belongs in the story.
        </p>
      </section>

      <section className="flex min-h-[calc(100vh-2rem)] flex-col px-2 sm:px-6 md:min-h-0 md:px-10 lg:px-16">
        <header className="flex h-[68px] items-center justify-between md:h-[76px]">
          <Link href="/" className="flex items-center gap-2.5 md:hidden">
            <span className="bg-ink text-canvas grid size-8 place-items-center rounded-full">
              <Circle aria-hidden="true" className="size-[15px]" />
            </span>
            <span className="text-[17px] font-semibold">snapcircle</span>
          </Link>
          <Link
            href="/login"
            className="text-soft-ink hover:text-ink ml-auto inline-flex items-center gap-2 text-sm"
          >
            <ArrowLeft aria-hidden="true" className="size-4" /> Back to log in
          </Link>
        </header>

        <div className="mx-auto flex w-full max-w-[390px] flex-1 flex-col justify-center py-10">
          {isSuccess ? (
            <div className="space-y-5" role="status">
              <span className="text-olive inline-grid size-11 place-items-center rounded-full bg-[#e9e9df]">
                <CheckCircle2 aria-hidden="true" className="size-5" />
              </span>
              <div>
                <p className="text-olive text-[11px] font-semibold uppercase">
                  Password updated
                </p>
                <h1 className="font-display text-ink mt-2 text-[44px] leading-none">
                  You’re all set.
                </h1>
                <p className="text-soft-ink mt-3 text-sm leading-6">
                  Your password has been updated. Sign in with your new password
                  to continue to your circles.
                </p>
              </div>
              <Link
                href="/login"
                className={buttonVariants({
                  size: "lg",
                  className: "h-12 w-full rounded-full",
                })}
              >
                Continue to log in
                <ArrowUpRight aria-hidden="true" />
              </Link>
            </div>
          ) : !hasValidSession ? (
            <div className="space-y-5">
              <div>
                <p className="text-olive text-[11px] font-semibold uppercase">
                  Account recovery
                </p>
                <h1 className="font-display text-ink mt-3 text-[44px] leading-none">
                  This reset link isn’t active.
                </h1>
                <p className="text-soft-ink mt-3 text-sm leading-6">
                  {formMessage ??
                    "The password reset link may have expired or was opened in a different browser. Request a new link to continue."}
                </p>
              </div>
              <Link
                href="/forgot-password"
                className={buttonVariants({
                  size: "lg",
                  className: "h-12 w-full rounded-full",
                })}
              >
                Request a new reset link
                <ArrowUpRight aria-hidden="true" />
              </Link>
              <p className="text-soft-ink text-center text-sm">
                <Link
                  href="/login"
                  className={buttonVariants({
                    variant: "link",
                    className: "text-ink h-auto p-0 font-semibold",
                  })}
                >
                  Back to log in
                </Link>
              </p>
            </div>
          ) : (
            <>
              <p className="text-olive text-[11px] font-semibold uppercase">
                Account recovery
              </p>
              <h1 className="font-display text-ink mt-3 text-[48px] leading-none">
                Choose a new password.
              </h1>
              <p className="text-soft-ink mt-4 text-sm leading-6">
                Pick a strong password you don’t use elsewhere.
              </p>

              <form
                className="mt-8 space-y-5"
                onSubmit={handleSubmit}
                noValidate
              >
                <div>
                  <label
                    htmlFor="password"
                    className="text-ink mb-2 block text-sm font-medium"
                  >
                    New password
                  </label>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={72}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={
                      errors.password ? "password-error" : "password-hint"
                    }
                    onChange={() =>
                      setErrors((current) => ({
                        ...current,
                        password: undefined,
                      }))
                    }
                    className="border-line focus:border-olive focus:ring-olive/15 aria-invalid:border-destructive h-12 w-full rounded-md border bg-white/70 px-3.5 text-sm transition outline-none focus:ring-2"
                  />
                  {errors.password ? (
                    <p
                      id="password-error"
                      className="text-destructive mt-1.5 text-xs"
                    >
                      {errors.password}
                    </p>
                  ) : (
                    <p
                      id="password-hint"
                      className="text-soft-ink mt-1.5 text-xs"
                    >
                      Use at least 8 characters.
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="confirmPassword"
                    className="text-ink mb-2 block text-sm font-medium"
                  >
                    Confirm new password
                  </label>
                  <input
                    id="confirmPassword"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={72}
                    aria-invalid={Boolean(errors.confirmPassword)}
                    aria-describedby={
                      errors.confirmPassword
                        ? "confirm-password-error"
                        : undefined
                    }
                    onChange={() =>
                      setErrors((current) => ({
                        ...current,
                        confirmPassword: undefined,
                      }))
                    }
                    className="border-line focus:border-olive focus:ring-olive/15 aria-invalid:border-destructive h-12 w-full rounded-md border bg-white/70 px-3.5 text-sm transition outline-none focus:ring-2"
                  />
                  {errors.confirmPassword && (
                    <p
                      id="confirm-password-error"
                      className="text-destructive mt-1.5 text-xs"
                    >
                      {errors.confirmPassword}
                    </p>
                  )}
                </div>

                {formMessage && (
                  <p
                    className="border-destructive/20 bg-destructive/5 text-destructive rounded-md border px-3.5 py-3 text-sm"
                    role="alert"
                  >
                    {formMessage}
                  </p>
                )}

                <Button
                  type="submit"
                  size="lg"
                  disabled={isSubmitting}
                  className="h-12 w-full rounded-full"
                >
                  {isSubmitting ? "Updating password…" : "Update password"}
                  {!isSubmitting && <ArrowUpRight aria-hidden="true" />}
                </Button>
              </form>
            </>
          )}
        </div>

        <footer className="text-soft-ink flex h-12 items-center justify-between text-[11px]">
          <span>Private by nature.</span>
          <span>© SnapCircle</span>
        </footer>
      </section>
    </main>
  );
}
