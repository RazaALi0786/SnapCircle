import Link from "next/link";
import { Circle } from "lucide-react";
import { AccountMenu } from "@/components/shared/account-menu";
import { signOutAction } from "@/features/auth/actions";
import type { ResolvedUserAvatar } from "@/features/profile/schemas";

type AppHeaderProps = {
  displayName: string;
  email?: string;
  avatar?: ResolvedUserAvatar;
};

export function AppHeader({ displayName, email, avatar }: AppHeaderProps) {
  return (
    <header className="border-line/80 bg-canvas/90 sticky top-0 z-30 -mx-4 flex h-14 items-center justify-between border-b px-4 backdrop-blur-md sm:-mx-6 sm:h-16 sm:px-6 lg:-mx-10 lg:px-10">
      <Link
        href="/dashboard"
        className="group flex items-center gap-2.5 transition-opacity hover:opacity-85"
        aria-label="SnapCircle dashboard"
      >
        <span className="bg-ink text-canvas grid size-8 place-items-center rounded-full transition-transform duration-200 group-hover:scale-105">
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
      <AccountMenu
        displayName={displayName}
        email={email}
        avatar={avatar}
        signOutAction={signOutAction}
      />
    </header>
  );
}
