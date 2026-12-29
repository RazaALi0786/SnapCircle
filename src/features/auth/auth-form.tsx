"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Circle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { loginSchema, signupSchema } from "@/lib/validations/auth";

type AuthFormProps = {
  mode: "login" | "signup";
  configured: boolean;
  redirectTo: string;
  errorMessage?: string;
};

type FieldName = "username" | "email" | "password";

export function AuthForm({
  mode,
  configured,
  redirectTo,
  errorMessage,
}: AuthFormProps) {
  const router = useRouter();
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [formMessage, setFormMessage] = useState<string | null>(
    errorMessage ??
      (configured
        ? null
        : "Connect your Supabase project by adding its URL and anon or publishable key to .env.local."),
  );
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormMessage(null);
    setSuccessMessage(null);

    const values = Object.fromEntries(
      new FormData(event.currentTarget).entries(),
    );
    const schema = mode === "signup" ? signupSchema : loginSchema;
    const parsed = schema.safeParse(values);

    if (!parsed.success) {
      const fieldErrors: Partial<Record<FieldName, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (
          typeof field === "string" &&
          ["username", "email", "password"].includes(field)
        ) {
          fieldErrors[field as FieldName] ??= issue.message;
        }
      }
      setErrors(fieldErrors);
      return;
    }

    setErrors({});

    if (!configured) {
      setFormMessage(
        "Supabase is not configured yet. Add the URL and anon or publishable key from your project settings to .env.local.",
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const supabase = createClient();
      if (mode === "login") {
        const result = await supabase.auth.signInWithPassword(parsed.data);
        if (result.error) throw result.error;
        router.push(redirectTo);
        router.refresh();
        return;
      }

      const { username, email, password } = signupSchema.parse(values);
      const result = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { username },
          emailRedirectTo: new URL(
            `/auth/callback?next=${encodeURIComponent(redirectTo)}`,
            window.location.origin,
          ).toString(),
        },
      });
      if (result.error) throw result.error;

      if (result.data.session) {
        router.push(redirectTo);
        router.refresh();
        return;
      }

      setSuccessMessage(
        "Check your email for a confirmation link to finish creating your account.",
      );
    } catch (error) {
      setFormMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const isSignup = mode === "signup";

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
            href="/"
            className="text-soft-ink hover:text-ink ml-auto inline-flex items-center gap-2 text-sm"
          >
            <ArrowLeft aria-hidden="true" className="size-4" /> Home
          </Link>
        </header>

        <div className="mx-auto flex w-full max-w-[390px] flex-1 flex-col justify-center py-10">
          <p className="text-olive text-[11px] font-semibold uppercase">
            A little space for your people
          </p>
          <h1 className="font-display text-ink mt-3 text-[48px] leading-none">
            {isSignup ? "Make room for memories." : "Good to have you back."}
          </h1>
          <p className="text-soft-ink mt-4 text-sm leading-6">
            {isSignup
              ? "Create your account and keep the moments you share close."
              : "Step back into the moments you share."}
          </p>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit} noValidate>
            {isSignup && (
              <div>
                <label
                  htmlFor="username"
                  className="text-ink mb-2 block text-sm font-medium"
                >
                  Username
                </label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  minLength={2}
                  maxLength={24}
                  aria-invalid={Boolean(errors.username)}
                  aria-describedby={
                    errors.username ? "username-error" : undefined
                  }
                  onChange={() =>
                    setErrors((current) => ({
                      ...current,
                      username: undefined,
                    }))
                  }
                  className="border-line focus:border-olive focus:ring-olive/15 aria-invalid:border-destructive h-12 w-full rounded-md border bg-white/70 px-3.5 text-sm transition outline-none focus:ring-2"
                />
                {errors.username && (
                  <p
                    id="username-error"
                    className="text-destructive mt-1.5 text-xs"
                  >
                    {errors.username}
                  </p>
                )}
              </div>
            )}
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
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "email-error" : undefined}
                onChange={() =>
                  setErrors((current) => ({ ...current, email: undefined }))
                }
                className="border-line focus:border-olive focus:ring-olive/15 aria-invalid:border-destructive h-12 w-full rounded-md border bg-white/70 px-3.5 text-sm transition outline-none focus:ring-2"
              />
              {errors.email && (
                <p id="email-error" className="text-destructive mt-1.5 text-xs">
                  {errors.email}
                </p>
              )}
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <label
                  htmlFor="password"
                  className="text-ink block text-sm font-medium"
                >
                  Password
                </label>
                {!isSignup && (
                  <Link
                    href="/forgot-password"
                    className="text-soft-ink hover:text-ink text-xs font-medium transition-colors"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete={isSignup ? "new-password" : "current-password"}
                required
                minLength={isSignup ? 8 : 1}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "password-error" : undefined
                }
                onChange={() =>
                  setErrors((current) => ({ ...current, password: undefined }))
                }
                className="border-line focus:border-olive focus:ring-olive/15 aria-invalid:border-destructive h-12 w-full rounded-md border bg-white/70 px-3.5 text-sm transition outline-none focus:ring-2"
              />
              {errors.password && (
                <p
                  id="password-error"
                  className="text-destructive mt-1.5 text-xs"
                >
                  {errors.password}
                </p>
              )}
              {isSignup && (
                <p className="text-soft-ink mt-1.5 text-xs">
                  Use at least 8 characters.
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
              {isSubmitting
                ? "Please wait…"
                : isSignup
                  ? "Create account"
                  : "Log in"}
              {!isSubmitting && <ArrowUpRight aria-hidden="true" />}
            </Button>
          </form>

          <p className="text-soft-ink mt-6 text-center text-sm">
            {isSignup ? "Already have an account?" : "New to SnapCircle?"}{" "}
            <Link
              href={isSignup ? "/login" : "/signup"}
              className={buttonVariants({
                variant: "link",
                className: "text-ink h-auto p-0 font-semibold",
              })}
            >
              {isSignup ? "Log in" : "Create an account"}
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
