"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  AuthField,
  AuthNotice,
  AuthSubmitButton,
} from "@/features/auth/auth-field";
import { AuthShell } from "@/features/auth/auth-shell";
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
    <AuthShell backHref="/" backLabel="Home">
      <div className="space-y-1">
        <h1 className="font-display text-ink text-[34px] leading-[1.08] tracking-[-0.018em] text-balance sm:text-[38px]">
          {isSignup ? "Make room for memories." : "Good to have you back."}
        </h1>
        <p className="text-soft-ink max-w-[38ch] text-[13px] leading-5">
          {isSignup
            ? "Create your private account and keep the moments you share close."
            : "Step back into the circles and moments you share."}
        </p>
      </div>

      <form className="mt-4 space-y-2.5" onSubmit={handleSubmit} noValidate>
        {isSignup && (
          <AuthField
            id="username"
            name="username"
            type="text"
            label="Username"
            autoComplete="username"
            placeholder="e.g. butool_k"
            required
            minLength={2}
            maxLength={24}
            error={errors.username}
            hint="2–24 characters. Letters, numbers, and underscores only."
            onValueChange={() =>
              setErrors((current) => ({ ...current, username: undefined }))
            }
          />
        )}

        <AuthField
          id="email"
          name="email"
          type="email"
          label="Email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          error={errors.email}
          onValueChange={() =>
            setErrors((current) => ({ ...current, email: undefined }))
          }
        />

        <AuthField
          id="password"
          name="password"
          label="Password"
          isPassword
          autoComplete={isSignup ? "new-password" : "current-password"}
          required
          minLength={isSignup ? 8 : 1}
          maxLength={isSignup ? 72 : undefined}
          error={errors.password}
          hint={isSignup ? "Use 8 to 72 characters." : undefined}
          labelAction={
            !isSignup ? (
              <Link
                href="/forgot-password"
                className="text-soft-ink hover:text-ink focus-visible:ring-olive/40 rounded-sm text-xs font-medium underline decoration-transparent underline-offset-4 transition-colors outline-none hover:decoration-current/35 focus-visible:ring-2"
              >
                Forgot password?
              </Link>
            ) : undefined
          }
          onValueChange={() =>
            setErrors((current) => ({ ...current, password: undefined }))
          }
        />

        {formMessage && <AuthNotice tone="error">{formMessage}</AuthNotice>}
        {successMessage && (
          <AuthNotice tone="success">{successMessage}</AuthNotice>
        )}

        <div className="pt-1">
          <AuthSubmitButton
            isSubmitting={isSubmitting}
            loadingLabel={isSignup ? "Creating account…" : "Signing in…"}
          >
            <span>{isSignup ? "Create account" : "Log in"}</span>
            <ArrowUpRight aria-hidden="true" />
          </AuthSubmitButton>
        </div>
      </form>

      <p className="border-line/70 text-soft-ink mt-4 border-t pt-3 text-center text-sm">
        {isSignup ? "Already have an account?" : "New to SnapCircle?"}{" "}
        <Link
          href={isSignup ? "/login" : "/signup"}
          className={buttonVariants({
            variant: "link",
            className:
              "text-ink hover:text-olive h-auto p-0 font-semibold underline-offset-4",
          })}
        >
          {isSignup ? "Log in" : "Create an account"}
        </Link>
      </p>
    </AuthShell>
  );
}
