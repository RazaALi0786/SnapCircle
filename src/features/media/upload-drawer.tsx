"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Upload } from "lucide-react";

type UploadDrawerProps = {
  children: ReactNode;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function UploadDrawer({
  children,
  defaultOpen = false,
  onOpenChange,
}: UploadDrawerProps) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  function setDrawerOpen(next: boolean) {
    setOpen(next);
    onOpenChange?.(next);
  }

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        onOpenChange?.(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  return (
    <div
      className={`overflow-hidden rounded-lg border transition-colors duration-200 ${
        open
          ? "border-line bg-[#fffefa]/90 shadow-[0_10px_28px_-20px_rgba(37,39,34,0.22)]"
          : "border-line/80 bg-[#f1f0e8]/70 hover:border-[#cfcdc3] hover:bg-[#ecebe2]/80"
      }`}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setDrawerOpen(!open)}
        className="text-ink focus-visible:ring-olive/35 flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset sm:px-5"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span
            className={`grid size-7 shrink-0 place-items-center rounded-full transition-colors ${
              open ? "bg-olive text-white" : "bg-[#e3e4d8] text-olive"
            }`}
          >
            <Upload aria-hidden="true" className="size-3.5" />
          </span>
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="text-sm font-medium">
              Add photos &amp; videos
            </span>
            <span className="text-soft-ink hidden text-xs font-normal sm:inline">
              Original quality preserved · up to 20 files per batch
            </span>
          </span>
        </span>
        <span className="text-ink/80 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#dcdad0] bg-[#fffefa]/80 px-3 py-1 text-xs font-medium transition-colors">
          <span>{open ? "Close" : "Upload"}</span>
          <ChevronDown
            aria-hidden="true"
            className={`size-3.5 transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      <div
        id={panelId}
        inert={!open}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <div className="border-line/80 border-t bg-[#fffefa]/70 p-4 sm:p-5">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
