"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Circle, Images, LayoutGrid, Menu, Plus, User, X } from "lucide-react";
import { AccountMenu } from "@/components/shared/account-menu";
import { JoinCircleEntry } from "@/features/circles/join-circle-entry";
import {
  DashboardSidebar,
  type SidebarCircleLink,
} from "@/features/dashboard/dashboard-sidebar";
import type { ResolvedUserAvatar } from "@/features/profile/schemas";

type DashboardShellProps = {
  displayName: string;
  email?: string;
  avatar?: ResolvedUserAvatar;
  circles: SidebarCircleLink[];
  signOutAction: () => void | Promise<void>;
  activityRail?: ReactNode;
  children: ReactNode;
};

function setBodyScrollLocked(locked: boolean) {
  if (locked) {
    document.body.classList.add("overflow-hidden");
  } else {
    document.body.classList.remove("overflow-hidden");
  }
}

export function DashboardShell({
  displayName,
  email,
  avatar,
  circles,
  signOutAction,
  activityRail,
  children,
}: DashboardShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const isDashboardActive = pathname === "/dashboard";
  const isProfileActive = pathname === "/profile";
  const isNewCircleActive = pathname === "/circles/new";
  const router = useRouter();
  const renewedThumbnails = useRef(false);
  const drawerId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  function closeDrawer(restoreFocus = false) {
    setDrawerOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }

  useEffect(() => {
    setBodyScrollLocked(drawerOpen);
    return () => setBodyScrollLocked(false);
  }, [drawerOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    function handleBreakpointChange(event: MediaQueryListEvent) {
      if (event.matches) setDrawerOpen(false);
    }
    mediaQuery.addEventListener("change", handleBreakpointChange);
    return () => {
      mediaQuery.removeEventListener("change", handleBreakpointChange);
    };
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawerOpen(false);
        window.requestAnimationFrame(() => {
          triggerRef.current?.focus();
        });
        return;
      }

      if (event.key === "Tab" && drawerRef.current) {
        const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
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

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen]);

  return (
    <div className="sc-dashboard-theme bg-canvas text-ink min-h-screen overflow-x-clip">
      {/* Stationary desktop left sidebar (240px on laptop, 256px on desktop) */}
      <aside
        aria-label="Primary sidebar"
        className="border-line/80 hidden border-r lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-60 lg:flex-col xl:w-64"
      >
        <DashboardSidebar
          displayName={displayName}
          email={email}
          avatar={avatar}
          circles={circles}
          signOutAction={signOutAction}
        />
      </aside>

      {/* Mobile & tablet compact top navigation */}
      <header className="border-line/80 bg-canvas/90 sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b px-4 backdrop-blur-md lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <button
            ref={triggerRef}
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
            aria-controls={drawerId}
            onClick={() => setDrawerOpen(true)}
            className="text-ink focus-visible:ring-ring/50 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full transition-colors outline-none hover:bg-black/[0.04] focus-visible:ring-2"
          >
            <Menu aria-hidden="true" className="size-5" />
          </button>
          <Link
            href="/dashboard"
            aria-label="SnapCircle dashboard"
            className="inline-flex min-w-0 items-center gap-2"
          >
            <span className="bg-ink text-canvas grid size-7 shrink-0 place-items-center rounded-full">
              <Circle
                aria-hidden="true"
                className="size-[13px]"
                strokeWidth={2.2}
              />
            </span>
            <span className="truncate text-[15px] font-semibold tracking-[-0.015em]">
              snapcircle
            </span>
          </Link>
        </div>
        <AccountMenu
          displayName={displayName}
          email={email}
          avatar={avatar}
          signOutAction={signOutAction}
        />
      </header>

      {/* Slide-out navigation drawer for tablet & mobile */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            aria-hidden="true"
            onClick={() => closeDrawer(true)}
            className="sc-backdrop-in fixed inset-0 bg-[#141512]/40 backdrop-blur-[1px]"
          />
          <div
            ref={drawerRef}
            id={drawerId}
            role="dialog"
            aria-modal="true"
            aria-label="Dashboard navigation"
            className="sc-drawer-in border-line fixed inset-y-0 left-0 flex w-[min(288px,84vw)] flex-col border-r bg-[var(--sidebar)] shadow-[0_18px_48px_rgba(37,39,34,0.2)]"
          >
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => closeDrawer(true)}
              aria-label="Close navigation menu"
              className="text-soft-ink hover:text-ink focus-visible:ring-ring/50 absolute top-3 right-3 z-10 grid size-9 cursor-pointer place-items-center rounded-full transition-colors outline-none hover:bg-black/[0.05] focus-visible:ring-2"
            >
              <X aria-hidden="true" className="size-4.5" />
            </button>
            <DashboardSidebar
              displayName={displayName}
              email={email}
              avatar={avatar}
              circles={circles}
              signOutAction={signOutAction}
              onNavigate={() => closeDrawer(false)}
            />
          </div>
        </div>
      )}

      {/* Main workspace offset past fixed sidebar on laptop/desktop */}
      <div className="flex min-h-screen min-w-0 flex-col pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-60 xl:pl-64">
        {/* Desktop utility bar housing existing popovers without sidebar clipping */}
        <header className="border-line/80 bg-canvas/90 sticky top-0 z-20 hidden h-16 items-center justify-between gap-4 border-b px-6 backdrop-blur-md lg:flex xl:px-8">
          <p className="text-soft-ink text-xs font-medium tracking-[0.06em] uppercase">
            Dashboard
          </p>
          <div className="flex items-center gap-2.5">
            <JoinCircleEntry />
            <AccountMenu
              displayName={displayName}
              email={email}
              avatar={avatar}
              signOutAction={signOutAction}
            />
          </div>
        </header>

        {/* Three-zone on xl+ (main + 320px right rail); stacked below main on < xl */}
        <div className="min-w-0 flex-1 xl:grid xl:grid-cols-[minmax(0,1fr)_320px]">
          <main
            onErrorCapture={(event) => {
              const image = event.target;
              if (
                !(image instanceof HTMLImageElement) ||
                !image.hasAttribute("data-circle-thumbnail")
              ) {
                return;
              }

              // Cards and hero share a single batched, authenticated refresh.
              if (!renewedThumbnails.current) {
                renewedThumbnails.current = true;
                router.refresh();
              }
            }}
            id="dashboard-main"
            className="min-w-0 px-4 py-5 sm:px-6 lg:px-8 lg:py-6"
          >
            {children}
          </main>

          <aside
            aria-label="Recent activity"
            className="border-line/80 border-t px-4 py-6 sm:px-6 lg:px-8 xl:sticky xl:top-16 xl:h-[calc(100vh-4rem)] xl:overflow-y-auto xl:border-t-0 xl:border-l xl:px-6"
          >
            {activityRail}
          </aside>
        </div>
      </div>

      {/* Thumb-friendly mobile & tablet bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="border-line/85 bg-canvas/95 fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4 px-2 py-1">
          <Link
            href="/dashboard"
            aria-current={isDashboardActive ? "page" : undefined}
            className={`focus-visible:ring-ring/50 flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 ${
              isDashboardActive
                ? "text-[var(--dashboard-terracotta-ink)]"
                : "text-soft-ink hover:text-ink"
            }`}
          >
            <LayoutGrid aria-hidden="true" className="size-4.5" />
            <span>Home</span>
          </Link>
          <a
            href={
              isDashboardActive
                ? "#dashboard-circles"
                : "/dashboard#dashboard-circles"
            }
            className="text-soft-ink hover:text-ink focus-visible:ring-ring/50 flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2"
          >
            <Images aria-hidden="true" className="size-4.5" />
            <span>Circles</span>
          </a>
          <Link
            href="/circles/new"
            aria-current={isNewCircleActive ? "page" : undefined}
            className={`focus-visible:ring-ring/50 flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 ${
              isNewCircleActive
                ? "text-[var(--dashboard-terracotta-ink)]"
                : "text-soft-ink hover:text-ink"
            }`}
          >
            <Plus aria-hidden="true" className="size-4.5" />
            <span>New</span>
          </Link>
          <Link
            href="/profile"
            aria-current={isProfileActive ? "page" : undefined}
            className={`focus-visible:ring-ring/50 flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 ${
              isProfileActive
                ? "text-[var(--dashboard-terracotta-ink)]"
                : "text-soft-ink hover:text-ink"
            }`}
          >
            <User aria-hidden="true" className="size-4.5" />
            <span>Profile</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
