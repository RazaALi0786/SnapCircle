"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getCircleMediaUsageAction,
  type CircleMediaUsageResult,
} from "@/features/media/actions";
import { MediaUploader } from "@/features/media/media-uploader";
import { UploadDrawer } from "@/features/media/upload-drawer";

type DeferredMediaUploaderProps = {
  circleId: string;
};

type UsageState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: Extract<CircleMediaUsageResult, { ok: true }> }
  | { status: "error"; error: string };

/**
 * Defers calling `get_circle_media_usage` (which runs global reconciliation
 * and acquires an advisory lock in PostgreSQL) until the user actually opens
 * the upload drawer. Server-side quota enforcement inside
 * `reserve_media_upload` remains unchanged.
 */
export function DeferredMediaUploader({ circleId }: DeferredMediaUploaderProps) {
  const [usage, setUsage] = useState<UsageState>({ status: "idle" });

  async function loadUsage() {
    setUsage({ status: "loading" });
    try {
      const result = await getCircleMediaUsageAction(circleId);
      if (!result.ok) {
        setUsage({ status: "error", error: result.error });
        return;
      }
      setUsage({ status: "ready", data: result });
    } catch {
      setUsage({
        status: "error",
        error: "Storage usage could not be loaded right now. Please retry.",
      });
    }
  }

  function handleOpenChange(open: boolean) {
    if (open && usage.status === "idle") {
      void loadUsage();
    }
  }

  return (
    <UploadDrawer onOpenChange={handleOpenChange}>
      {usage.status === "ready" ? (
        <MediaUploader
          circleId={circleId}
          initialCircleUsedBytes={usage.data.circleUsedBytes}
          initialProjectUsedBytes={usage.data.projectUsedBytes}
          projectLimitBytes={usage.data.projectLimitBytes}
          completedMediaCount={usage.data.completedMediaCount}
        />
      ) : usage.status === "error" ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm"
        >
          <p className="text-destructive">{usage.error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadUsage()}
            className="h-8 rounded-full px-3.5 text-xs"
          >
            Retry
          </Button>
        </div>
      ) : (
        <div
          role="status"
          className="text-soft-ink flex items-center gap-2 py-4 text-xs"
        >
          <LoaderCircle
            aria-hidden="true"
            className="size-3.5 animate-spin"
          />
          <span>Checking available storage…</span>
        </div>
      )}
    </UploadDrawer>
  );
}
