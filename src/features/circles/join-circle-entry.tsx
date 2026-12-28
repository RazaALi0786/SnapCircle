"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Link2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { invitationUrlSchema } from "@/features/circles/schemas";

const joinPathPattern = /^\/join\/([a-f0-9]{64})$/;

export function JoinCircleEntry() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    window.requestAnimationFrame(() => inputRef.current?.focus());

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = invitationUrlSchema.safeParse(link);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Enter a valid invitation link.",
      );
      return;
    }

    try {
      const invitationUrl = new URL(parsed.data);
      const tokenMatch = joinPathPattern.exec(invitationUrl.pathname);
      if (
        invitationUrl.origin !== window.location.origin ||
        !tokenMatch ||
        invitationUrl.search ||
        invitationUrl.hash
      ) {
        setError("Paste a SnapCircle invitation link for this site.");
        return;
      }

      setOpen(false);
      router.push(`/join/${tokenMatch[1]}`);
    } catch {
      setError("Paste the full invitation link.");
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setError(null);
          setOpen((current) => !current);
        }}
        className="border-line text-ink focus-visible:ring-olive/35 flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full border bg-white/75 px-4 text-sm font-medium transition outline-none hover:border-[#c8c9bc] hover:bg-[#fffefa] focus-visible:ring-2 active:scale-[0.98]"
      >
        <Link2 aria-hidden="true" className="size-4" /> Join a circle
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Join a circle"
          className="sc-lightbox-in border-line fixed inset-x-4 top-20 z-40 rounded-md border bg-[#fffefa] p-4 shadow-[0_14px_36px_rgba(37,39,34,0.16)] sm:absolute sm:inset-x-auto sm:top-[calc(100%+8px)] sm:right-0 sm:w-[360px]"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-ink text-sm font-medium">Have an invitation?</p>
              <p className="text-soft-ink mt-1 text-xs leading-5">
                Paste the private link you received to preview and join.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}
              aria-label="Close join dialog"
              className="text-soft-ink hover:text-ink grid size-7 shrink-0 place-items-center rounded-full transition-colors"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          </div>
          <form className="mt-3 space-y-3" onSubmit={handleSubmit}>
            <label htmlFor="circle-invitation-link" className="sr-only">
              Invitation link
            </label>
            <input
              ref={inputRef}
              id="circle-invitation-link"
              type="url"
              inputMode="url"
              autoComplete="url"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              placeholder="https://…/join/…"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "circle-invitation-error" : undefined}
              className="border-line focus:border-olive focus:ring-olive/15 aria-invalid:border-destructive h-10 w-full rounded-md border bg-white px-3 text-xs outline-none focus:ring-2"
            />
            {error && (
              <p
                id="circle-invitation-error"
                className="text-destructive text-xs"
                role="alert"
              >
                {error}
              </p>
            )}
            <Button type="submit" size="sm" className="rounded-full px-4">
              Preview invitation <ArrowUpRight aria-hidden="true" />
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
