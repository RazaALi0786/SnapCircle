"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Info, X } from "lucide-react";

type AutoDismissNoticeProps = {
  message: string;
  tone?: "success" | "info";
  durationMs?: number;
  onDismiss: () => void;
  className?: string;
};

function AutoDismissNoticeInner({
  message,
  tone = "success",
  durationMs = 5000,
  onDismiss,
  className = "",
}: AutoDismissNoticeProps) {
  const [paused, setPaused] = useState(false);
  const [exiting, setExiting] = useState(false);
  const remainingRef = useRef(durationMs);
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const triggerDismiss = useCallback(() => {
    clearTimers();
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      onDismiss();
      return;
    }
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      onDismiss();
    }, 180);
  }, [clearTimers, onDismiss]);

  useEffect(() => {
    if (exiting || paused) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (startedAtRef.current !== null) {
        remainingRef.current = Math.max(
          0,
          remainingRef.current - (Date.now() - startedAtRef.current),
        );
        startedAtRef.current = null;
      }
      return;
    }

    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      startedAtRef.current = null;
      triggerDismiss();
    }, remainingRef.current);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [exiting, paused, triggerDismiss]);

  useEffect(() => clearTimers, [clearTimers]);

  const isSuccess = tone === "success";
  const Icon = isSuccess ? CheckCircle2 : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      className={`relative overflow-hidden rounded-lg border px-3.5 py-2.5 text-xs leading-5 transition-[opacity,transform] duration-200 motion-reduce:transition-none ${
        isSuccess
          ? "border-olive/30 text-ink bg-[#eff1e7]/95"
          : "text-ink border-[#e4cfc2] bg-[#f8f1eb]/95"
      } ${
        exiting
          ? "translate-y-0.5 opacity-0"
          : "sc-fade-up translate-y-0 opacity-100"
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <Icon
            aria-hidden="true"
            className={`size-3.5 shrink-0 ${
              isSuccess ? "text-olive" : "text-[#964e32]"
            }`}
          />
          <span className="min-w-0 break-words">{message}</span>
        </span>
        <button
          type="button"
          onClick={triggerDismiss}
          aria-label="Dismiss notification"
          className="text-soft-ink hover:text-ink focus-visible:ring-olive/40 grid size-7 shrink-0 cursor-pointer place-items-center rounded-full transition-colors outline-none hover:bg-black/[0.05] focus-visible:ring-2"
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      </div>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left motion-reduce:hidden ${
          isSuccess ? "bg-olive/35" : "bg-[#b86646]/35"
        }`}
        style={{
          animation: `sc-notice-progress ${durationMs}ms linear forwards`,
          animationPlayState: paused || exiting ? "paused" : "running",
        }}
      />
    </div>
  );
}

export function AutoDismissNotice(props: AutoDismissNoticeProps) {
  return (
    <AutoDismissNoticeInner
      key={`${props.tone ?? "success"}:${props.message}`}
      {...props}
    />
  );
}
