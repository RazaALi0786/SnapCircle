"use client";

import { useActionState } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  createCircleAction,
  updateCircleAction,
} from "@/features/circles/actions";
import type { CircleActionState } from "@/features/circles/schemas";

type CircleFormProps = {
  initialName?: string;
  initialDescription?: string | null;
  circleId?: string;
};

const initialState: CircleActionState = {};

export function CircleForm({
  initialName = "",
  initialDescription = "",
  circleId,
}: CircleFormProps) {
  const action = circleId ? updateCircleAction : createCircleAction;
  const [state, formAction, isPending] = useActionState(action, initialState);

  return (
    <form action={formAction} className="space-y-5">
      {circleId && <input type="hidden" name="circleId" value={circleId} />}
      <div>
        <label
          htmlFor="circle-name"
          className="text-ink mb-2 block text-sm font-medium"
        >
          Circle name <span aria-hidden="true">*</span>
        </label>
        <input
          id="circle-name"
          name="name"
          required
          minLength={3}
          maxLength={80}
          defaultValue={initialName}
          aria-invalid={Boolean(state.fieldErrors?.name)}
          aria-describedby={
            state.fieldErrors?.name ? "circle-name-error" : undefined
          }
          className="border-line focus:border-olive focus:ring-olive/15 aria-invalid:border-destructive h-12 w-full rounded-md border bg-white/70 px-3.5 text-sm outline-none focus:ring-2"
        />
        {state.fieldErrors?.name && (
          <p id="circle-name-error" className="text-destructive mt-1.5 text-xs">
            {state.fieldErrors.name}
          </p>
        )}
      </div>
      <div>
        <label
          htmlFor="circle-description"
          className="text-ink mb-2 block text-sm font-medium"
        >
          Description{" "}
          <span className="text-soft-ink font-normal">Optional</span>
        </label>
        <textarea
          id="circle-description"
          name="description"
          rows={4}
          maxLength={500}
          defaultValue={initialDescription ?? ""}
          aria-invalid={Boolean(state.fieldErrors?.description)}
          aria-describedby={
            state.fieldErrors?.description
              ? "circle-description-error"
              : undefined
          }
          className="border-line focus:border-olive focus:ring-olive/15 aria-invalid:border-destructive w-full resize-y rounded-md border bg-white/70 px-3.5 py-3 text-sm leading-6 outline-none focus:ring-2"
        />
        {state.fieldErrors?.description && (
          <p
            id="circle-description-error"
            className="text-destructive mt-1.5 text-xs"
          >
            {state.fieldErrors.description}
          </p>
        )}
      </div>
      {state.error && (
        <p
          className="border-destructive/20 bg-destructive/5 text-destructive rounded-md border px-3.5 py-3 text-sm"
          role="alert"
        >
          {state.error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4 pt-1">
        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          className="h-11 rounded-full px-5"
        >
          {isPending ? "Saving…" : circleId ? "Save changes" : "Create circle"}
          {!isPending && <ArrowUpRight aria-hidden="true" />}
        </Button>
        <Link
          href={circleId ? `/circles/${circleId}` : "/dashboard"}
          className="text-soft-ink hover:text-ink inline-flex items-center gap-2 text-sm"
        >
          <ArrowLeft aria-hidden="true" className="size-4" /> Cancel
        </Link>
      </div>
    </form>
  );
}
