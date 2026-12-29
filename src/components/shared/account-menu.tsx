"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, LogOut, User } from "lucide-react";
import { UserAvatar } from "@/features/profile/avatar";
import type { ResolvedUserAvatar } from "@/features/profile/schemas";

type AccountMenuProps = {
  displayName: string;
  email?: string;
  avatar?: ResolvedUserAvatar;
  signOutAction: () => void | Promise<void>;
};

export function AccountMenu({
  displayName,
  email,
  avatar,
  signOutAction,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;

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

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="border-line focus-visible:ring-olive/35 flex cursor-pointer items-center gap-2 rounded-full border bg-white/75 py-1 pr-2.5 pl-1 transition outline-none hover:border-[#c8c9bc] hover:bg-[#fffefa] focus-visible:ring-2 active:scale-[0.98]"
      >
        <UserAvatar
          displayName={displayName}
          avatarType={avatar?.avatarType}
          avatarPresetId={avatar?.avatarPresetId}
          customImageUrl={avatar?.customImageUrl}
          size="sm"
          decorative
        />
        <span className="text-ink max-w-[140px] truncate text-sm font-medium">
          {displayName}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`text-soft-ink size-3.5 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="sc-lightbox-in border-line absolute top-[calc(100%+8px)] right-0 z-40 w-60 rounded-md border bg-[#fffefa] p-2 shadow-[0_14px_36px_rgba(37,39,34,0.14)]"
        >
          {email && (
            <p className="text-soft-ink truncate px-2.5 py-1.5 text-xs">
              {email}
            </p>
          )}
          <div className="border-line mt-1 border-t pt-1">
            <Link
              href="/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="text-ink hover:bg-muted focus-visible:ring-olive/30 flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-left text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <User aria-hidden="true" className="text-soft-ink size-3.5" />
              Profile
            </Link>
          </div>
          <form
            action={signOutAction}
            className="border-line mt-1 border-t pt-1"
          >
            <button
              type="submit"
              role="menuitem"
              className="text-ink hover:bg-muted focus-visible:ring-olive/30 flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-left text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <LogOut aria-hidden="true" className="text-soft-ink size-3.5" />
              Log out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
