"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Circle, Images, LayoutGrid, LogOut, Plus, User } from "lucide-react";
import type { CircleAvatarPresetId } from "@/features/circles/avatar-presets";
import type { CircleAvatarType } from "@/features/circles/avatar-schemas";
import { CircleAvatar } from "@/features/circles/circle-avatar";
import { UserAvatar } from "@/features/profile/avatar";
import type { ResolvedUserAvatar } from "@/features/profile/schemas";

export type SidebarCircleLink = {
  id: string;
  name: string;
  isOwned: boolean;
  avatarType?: CircleAvatarType;
  avatarPresetId?: CircleAvatarPresetId | null;
  customImageUrl?: string | null;
};

type DashboardSidebarProps = {
  displayName: string;
  email?: string;
  avatar?: ResolvedUserAvatar;
  circles: SidebarCircleLink[];
  signOutAction: () => void | Promise<void>;
  onNavigate?: () => void;
};

export function DashboardSidebar({
  displayName,
  email,
  avatar,
  circles,
  signOutAction,
  onNavigate,
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const isDashboardActive = pathname === "/dashboard";
  const isProfileActive = pathname === "/profile";

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--sidebar)] text-[var(--sidebar-foreground)]">
      <div className="border-line/80 flex h-16 shrink-0 items-center px-5 lg:border-b">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          aria-label="SnapCircle dashboard"
          className="group focus-visible:ring-ring/50 inline-flex items-center gap-2.5 rounded-full py-1 pr-2 outline-none focus-visible:ring-2"
        >
          <span className="bg-ink text-canvas grid size-8 place-items-center rounded-full transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none">
            <Circle
              aria-hidden="true"
              className="size-[15px]"
              strokeWidth={2.2}
            />
          </span>
          <span className="text-[16px] font-semibold tracking-[-0.015em]">
            snapcircle
          </span>
        </Link>
      </div>

      <nav
        aria-label="Dashboard navigation"
        className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-3 py-5"
      >
        <div className="space-y-1">
          <p className="text-soft-ink px-3 pb-1 text-[10px] font-semibold tracking-[0.08em] uppercase">
            Workspace
          </p>
          <Link
            href="/dashboard"
            aria-current={isDashboardActive ? "page" : undefined}
            onClick={onNavigate}
            className={`focus-visible:ring-ring/50 flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 ${
              isDashboardActive
                ? "border border-[var(--dashboard-terracotta-border)] bg-[var(--dashboard-terracotta-soft)] text-[var(--dashboard-terracotta-ink)]"
                : "text-ink/85 hover:text-ink hover:bg-white/60"
            }`}
          >
            <LayoutGrid aria-hidden="true" className="size-4 shrink-0" />
            <span>Dashboard</span>
          </Link>

          <a
            href="#dashboard-circles"
            onClick={onNavigate}
            className="text-ink/85 hover:text-ink focus-visible:ring-ring/50 flex min-h-10 items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors outline-none hover:bg-white/60 focus-visible:ring-2"
          >
            <span className="inline-flex items-center gap-2.5">
              <Images
                aria-hidden="true"
                className="text-soft-ink size-4 shrink-0"
              />
              <span>Your circles</span>
            </span>
            <span className="text-soft-ink text-xs tabular-nums">
              {circles.length}
            </span>
          </a>

          <Link
            href="/circles/new"
            onClick={onNavigate}
            className="text-ink/85 hover:text-ink focus-visible:ring-ring/50 flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors outline-none hover:bg-white/60 focus-visible:ring-2"
          >
            <Plus
              aria-hidden="true"
              className="text-soft-ink size-4 shrink-0"
            />
            <span>Create circle</span>
          </Link>

          <Link
            href="/profile"
            aria-current={isProfileActive ? "page" : undefined}
            onClick={onNavigate}
            className={`focus-visible:ring-ring/50 flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 ${
              isProfileActive
                ? "border border-[var(--dashboard-terracotta-border)] bg-[var(--dashboard-terracotta-soft)] text-[var(--dashboard-terracotta-ink)]"
                : "text-ink/85 hover:text-ink hover:bg-white/60"
            }`}
          >
            <User
              aria-hidden="true"
              className={`size-4 shrink-0 ${
                isProfileActive ? "" : "text-soft-ink"
              }`}
            />
            <span>Profile</span>
          </Link>
        </div>

        {circles.length > 0 && (
          <div className="min-h-0 space-y-1">
            <p className="text-soft-ink px-3 pb-1 text-[10px] font-semibold tracking-[0.08em] uppercase">
              Circles
            </p>
            <ul className="space-y-0.5">
              {circles.map((circle) => {
                const isCircleActive = pathname === `/circles/${circle.id}`;
                return (
                  <li key={circle.id}>
                    <Link
                      href={`/circles/${circle.id}`}
                      aria-current={isCircleActive ? "page" : undefined}
                      onClick={onNavigate}
                      className={`group focus-visible:ring-ring/50 flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] transition-colors outline-none focus-visible:ring-2 sm:min-h-9 ${
                        isCircleActive
                          ? "bg-[var(--dashboard-terracotta-soft)] text-[var(--dashboard-terracotta-ink)]"
                          : "text-ink/80 hover:text-ink hover:bg-white/60"
                      }`}
                    >
                      <CircleAvatar
                        name={circle.name}
                        avatarType={circle.avatarType}
                        avatarPresetId={circle.avatarPresetId}
                        customImageUrl={circle.customImageUrl}
                        tone={circle.isOwned ? "owned" : "joined"}
                        size="xs"
                        decorative
                      />
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {circle.name}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>

      <div className="border-line/80 shrink-0 border-t px-3 py-3">
        <div className="flex items-center gap-2.5 px-2 pb-2">
          <UserAvatar
            displayName={displayName}
            avatarType={avatar?.avatarType}
            avatarPresetId={avatar?.avatarPresetId}
            customImageUrl={avatar?.customImageUrl}
            size="md"
            decorative
          />
          <div className="min-w-0 flex-1">
            <p className="text-ink truncate text-sm leading-tight font-medium">
              {displayName}
            </p>
            {email && (
              <p className="text-soft-ink truncate text-[11px] leading-tight">
                {email}
              </p>
            )}
          </div>
        </div>
        <form action={signOutAction}>
          <button
            type="submit"
            className="text-soft-ink hover:text-ink focus-visible:ring-ring/50 flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors outline-none hover:bg-white/60 focus-visible:ring-2"
          >
            <LogOut aria-hidden="true" className="size-4 shrink-0" />
            <span>Log out</span>
          </button>
        </form>
      </div>
    </div>
  );
}
