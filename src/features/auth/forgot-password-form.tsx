"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Circle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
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
          <p className="text-olive text-[11px] font-semibold uppercase">
            Account recovery
          </p>
          <h1 className="font-display text-ink mt-3 text-[48px] leading-none">
            Reset your password.
          </h1>
          <p className="text-soft-ink mt-4 text-sm leading-6">
            Enter the email address for your account and we’ll send a link to
            choose a new password.
          </p>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit} noValidate>
            <div>
              <label
                htmlFor="email"
                className="text-ink mb-2 block text-sm font-medium"
              >
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? "email-error" : undefined}
                onChange={() => setEmailError(null)}
                className="border-line focus:border-olive focus:ring-olive/15 aria-invalid:border-destructive h-12 w-full rounded-md border bg-white/70 px-3.5 text-sm transition outline-none focus:ring-2"
              />
              {emailError && (
                <p id="email-error" className="text-destructive mt-1.5 text-xs">
                  {emailError}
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
            {successMessage && (
              <p
                className="border-olive/25 bg-olive/5 text-ink rounded-md border px-3.5 py-3 text-sm"
                role="status"
              >
                {successMessage}
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting}
              className="h-12 w-full rounded-full"
            >
              {isSubmitting ? "Sending link…" : "Send reset link"}
              {!isSubmitting && <ArrowUpRight aria-hidden="true" />}
            </Button>
          </form>

          <p className="text-soft-ink mt-6 text-center text-sm">
            Remembered your password?{" "}
            <Link
              href="/login"
              className={buttonVariants({
                variant: "link",
                className: "text-ink h-auto p-0 font-semibold",
              })}
            >
              Log in
            </Link>
          </p>
        </div>

        <footer className="text-soft-ink flex h-12 items-center justify-between text-[11px]">
          <span>Private by nature.</span>
          <span>© SnapCircle</span>
        </footer>
      </section>
    </main>
  );
}
