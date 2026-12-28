const REDIRECT_ORIGIN = "https://snapcircle.invalid";

export function getSafeRedirectPath(value: string | string[] | undefined) {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//")
  ) {
    return "/dashboard";
  }

  try {
    const url = new URL(value, REDIRECT_ORIGIN);
    return url.origin === REDIRECT_ORIGIN
      ? `${url.pathname}${url.search}${url.hash}`
      : "/dashboard";
  } catch {
    return "/dashboard";
  }
}
