"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { Check, Copy, Link2, RotateCw } from "lucide-react";
import { AutoDismissNotice } from "@/components/shared/auto-dismiss-notice";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { Button } from "@/components/ui/button";
import {
  createInvitationAction,
  revokeInvitationAction,
} from "@/features/circles/actions";
import type { CircleActionState } from "@/features/circles/schemas";

export type CircleInvitation = {
  invitation_id: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
};

type InvitationManagerProps = {
  circleId: string;
  invitations: CircleInvitation[];
};

const initialState: CircleActionState = {};

const subscribeNoop = () => () => {};
const getClientHydratedSnapshot = () => true;
const getServerHydratedSnapshot = () => false;

const utcDateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});

function formatExpiryDate(value: string, useLocalTimeZone: boolean) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  if (!useLocalTimeZone) {
    return `${utcDateTimeFormatter.format(date)} UTC`;
  }
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function InvitationManager({
  circleId,
  invitations,
}: InvitationManagerProps) {
  const isHydrated = useSyncExternalStore(
    subscribeNoop,
    getClientHydratedSnapshot,
    getServerHydratedSnapshot,
  );
  const [state, formAction, isPending] = useActionState(
    createInvitationAction,
    initialState,
  );
  const [copied, setCopied] = useState(false);

  async function copyInvitation() {
    if (!state.invitationUrl) return;
    await navigator.clipboard.writeText(state.invitationUrl);
    setCopied(true);
  }

  return (
    <div className="space-y-6">
      <form action={formAction} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="circleId" value={circleId} />
        <div className="min-w-[190px] flex-1">
          <label
            htmlFor="invite-expiry"
            className="text-ink mb-2 block text-sm font-medium"
          >
            Link expires in
          </label>
          <select
            id="invite-expiry"
            name="expiresInHours"
            defaultValue="168"
            className="border-line focus:border-olive focus:ring-olive/15 h-11 w-full rounded-md border bg-white/70 px-3 text-sm outline-none focus:ring-2"
          >
            <option value="24">24 hours</option>
            <option value="168">7 days</option>
            <option value="720">30 days</option>
          </select>
        </div>
        <Button
          type="submit"
          disabled={isPending}
          className="h-11 rounded-full px-5"
        >
          <Link2 aria-hidden="true" />
          {isPending ? "Creating…" : "Generate link"}
        </Button>
      </form>

      {state.error && (
        <p
          className="border-destructive/20 bg-destructive/5 text-destructive rounded-md border px-3.5 py-3 text-sm"
          role="alert"
        >
          {state.error}
        </p>
      )}

      {state.invitationUrl && (
        <div className="border-line rounded-md border bg-white/60 p-4">
          <p className="text-ink text-sm font-medium">
            Invitation link created
          </p>
          <p className="text-soft-ink mt-1 text-xs leading-5">
            Copy it now. The raw link is shown only once; only its hash is
            stored.
          </p>
          <div className="mt-3 flex gap-2">
            <input
              aria-label="Invitation link"
              readOnly
              value={state.invitationUrl}
              className="border-line bg-canvas h-11 min-w-0 flex-1 rounded-md border px-3 text-xs sm:h-9"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11 shrink-0 sm:size-9"
              aria-label={
                copied ? "Invitation link copied" : "Copy invitation link"
              }
              title="Copy invitation link"
              onClick={copyInvitation}
            >
              {copied ? (
                <Check aria-hidden="true" />
              ) : (
                <Copy aria-hidden="true" />
              )}
            </Button>
          </div>
          {copied && (
            <AutoDismissNotice
              message="Invitation link copied to clipboard."
              tone="info"
              durationMs={3600}
              onDismiss={() => setCopied(false)}
              className="mt-3"
            />
          )}
        </div>
      )}

      <div className="border-line border-t pt-5">
        <h3 className="text-ink text-sm font-medium">Invitation links</h3>
        {invitations.length === 0 ? (
          <p className="text-soft-ink mt-3 text-sm">
            No links have been generated.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {invitations.map((invitation) => {
              const isExpired = new Date(invitation.expires_at) <= new Date();
              const isRevoked = Boolean(invitation.revoked_at);
              return (
                <li
                  key={invitation.invitation_id}
                  className="border-line flex flex-wrap items-center justify-between gap-3 border-b pb-3 last:border-0"
                >
                  <div>
                    <p className="text-ink text-sm">
                      {isRevoked ? "Revoked" : isExpired ? "Expired" : "Active"}
                    </p>
                    <p className="text-soft-ink mt-1 text-xs">
                      Expires{" "}
                      <time dateTime={invitation.expires_at}>
                        {formatExpiryDate(invitation.expires_at, isHydrated)}
                      </time>
                    </p>
                  </div>
                  {!isRevoked && !isExpired && (
                    <ConfirmActionButton
                      action={revokeInvitationAction}
                      hiddenFields={{
                        circleId,
                        invitationId: invitation.invitation_id,
                      }}
                      triggerLabel="Revoke"
                      triggerVariant="ghost"
                      triggerSize="sm"
                      triggerClassName="min-h-10 sm:min-h-8"
                      icon={<RotateCw aria-hidden="true" />}
                      title="Revoke invitation link?"
                      description="Anyone using this link will no longer be able to join this circle. Existing members are not affected."
                      confirmLabel="Revoke link"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
