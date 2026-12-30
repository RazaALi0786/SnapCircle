export type DerivativeStatus =
  "pending" | "processing" | "ready" | "failed" | "unsupported";

// Never sign an original or another item's path as an image derivative.
export function readyDerivative(
  circleId: string,
  mediaId: string,
  status: string,
  variant: "thumb" | "preview",
  path: string | null,
): string | null {
  return status === "ready" && path === `${circleId}/${mediaId}/${variant}.webp`
    ? path
    : null;
}
