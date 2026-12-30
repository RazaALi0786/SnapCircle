"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type ConfirmActionButtonProps = {
  action: (formData: FormData) => void | Promise<void>;
  hiddenFields: Record<string, string>;
  triggerLabel: string;
  triggerVariant?: "ghost" | "destructive" | "outline" | "default";
  triggerSize?: "sm" | "default" | "lg";
  triggerClassName?: string;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  icon?: React.ReactNode;
};

function setDialogScrollLock(locked: boolean) {
  if (locked) {
    document.body.classList.add("overflow-hidden");
  } else {
    document.body.classList.remove("overflow-hidden");
  }
}

export function ConfirmActionButton({
  action,
  hiddenFields,
  triggerLabel,
  triggerVariant = "ghost",
  triggerSize = "sm",
  triggerClassName,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  icon,
}: ConfirmActionButtonProps) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  function closeDialog() {
    setOpen(false);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }

  useEffect(() => {
    if (!open) return;
    setDialogScrollLock(true);
    cancelRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        window.requestAnimationFrame(() => {
          triggerRef.current?.focus();
        });
        return;
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      setDialogScrollLock(false);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant={triggerVariant}
        size={triggerSize}
        className={triggerClassName}
        onClick={() => setOpen(true)}
      >
        {icon}
        {triggerLabel}
      </Button>

      {open && (
        <div
          className="sc-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-[#1c1d19]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <div
            ref={dialogRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            className="sc-lightbox-in border-line w-full max-w-md rounded-t-2xl border bg-[#fffefa] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_20px_50px_-16px_rgba(28,29,25,0.32)] sm:rounded-md sm:p-6 sm:pb-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="bg-destructive/10 text-destructive grid size-9 shrink-0 place-items-center rounded-full">
                  <AlertTriangle aria-hidden="true" className="size-4" />
                </span>
                <div>
                  <h3
                    id={titleId}
                    className="text-ink text-base font-semibold tracking-[-0.01em]"
                  >
                    {title}
                  </h3>
                  <p
                    id={descriptionId}
                    className="text-soft-ink mt-1.5 text-sm leading-5"
                  >
                    {description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDialog}
                aria-label="Close confirmation dialog"
                className="text-soft-ink hover:text-ink focus-visible:ring-olive/40 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none sm:size-8"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
              <Button
                ref={cancelRef}
                type="button"
                variant="outline"
                size="sm"
                className="h-11 w-full rounded-full px-4 sm:h-9 sm:w-auto"
                onClick={closeDialog}
              >
                {cancelLabel}
              </Button>
              <form
                action={action}
                onSubmit={() => setOpen(false)}
                className="w-full sm:w-auto"
              >
                {Object.entries(hiddenFields).map(([name, value]) => (
                  <input key={name} type="hidden" name={name} value={value} />
                ))}
                <Button
                  type="submit"
                  variant="destructive"
                  size="sm"
                  className="h-11 w-full rounded-full px-4 sm:h-9 sm:w-auto"
                >
                  {confirmLabel}
                </Button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
