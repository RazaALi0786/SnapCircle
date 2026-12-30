"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type AuthFieldProps = {
  id: string;
  label: string;
  labelAction?: ReactNode;
  error?: string;
  hint?: string;
  isPassword?: boolean;
  onValueChange?: () => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "onChange">;

export function AuthField({
  id,
  label,
  labelAction,
  error,
  hint,
  isPassword = false,
  onValueChange,
  type = "text",
  className,
  ...props
}: AuthFieldProps) {
  const [showPassword, setShowPassword] = useState(false);
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = error ? errorId : hint ? hintId : undefined;
  const resolvedType = isPassword ? (showPassword ? "text" : "password") : type;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-ink block text-[13px] font-medium">
          {label}
        </label>
        {labelAction}
      </div>

      <div className="relative">
        <input
          id={id}
          type={resolvedType}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          onChange={onValueChange}
          className={cn(
            "border-line text-ink placeholder:text-soft-ink/70 caret-ink focus-visible:border-olive focus-visible:ring-olive/18 aria-invalid:border-destructive aria-invalid:ring-destructive/15 h-11 w-full rounded-lg border bg-[#fffefa] px-3.5 text-[16px] shadow-[0_1px_2px_rgba(37,39,34,0.03)] transition-[border-color,box-shadow,background-color] duration-200 outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-60 sm:h-[42px] sm:text-sm",
            isPassword && "pr-11",
            className,
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((current) => !current)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="text-soft-ink hover:text-ink focus-visible:ring-olive/40 absolute top-1/2 right-1 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-md transition-colors outline-none focus-visible:ring-2"
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" className="size-4" />
            ) : (
              <Eye aria-hidden="true" className="size-4" />
            )}
          </button>
        )}
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-destructive text-xs leading-4.5"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-soft-ink text-xs leading-4.5">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type AuthNoticeProps = {
  tone: "error" | "success";
  children: ReactNode;
};

export function AuthNotice({ tone, children }: AuthNoticeProps) {
  const isError = tone === "error";
  const Icon = isError ? AlertCircle : CheckCircle2;

  return (
    <div
      role={isError ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-[13px] leading-5",
        isError
          ? "border-destructive/25 bg-destructive/5 text-destructive"
          : "border-olive/30 text-ink bg-[#eef0e6]/80",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "mt-0.5 size-4 shrink-0",
          isError ? "text-destructive" : "text-olive",
        )}
      />
      <span>{children}</span>
    </div>
  );
}

type AuthSubmitButtonProps = {
  isSubmitting: boolean;
  loadingLabel: string;
  children: ReactNode;
};

export function AuthSubmitButton({
  isSubmitting,
  loadingLabel,
  children,
}: AuthSubmitButtonProps) {
  return (
    <Button
      type="submit"
      size="lg"
      disabled={isSubmitting}
      className="bg-ink focus-visible:ring-olive/40 h-11 w-full rounded-full px-5 text-sm font-medium text-[#fffefa] shadow-[0_8px_20px_-14px_rgba(37,39,34,0.45)] transition-[background-color,transform,box-shadow] duration-200 hover:bg-[#363932] focus-visible:ring-3 active:scale-[0.99] motion-reduce:transition-none"
    >
      {isSubmitting ? (
        <>
          <LoaderCircle
            aria-hidden="true"
            className="size-4 animate-spin motion-reduce:animate-none"
          />
          <span>{loadingLabel}</span>
        </>
      ) : (
        children
      )}
    </Button>
  );
}
