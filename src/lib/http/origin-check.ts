import type { NextRequest } from "next/server";

const DEV_ALLOWED_LOCAL_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
]);

// Exact local-network development origin only (matching next.config.ts allowedDevOrigins).
// Never accepted in production mode.
const DEV_ALLOWED_EXACT_LAN_ORIGINS = new Set([
  "http://192.168.29.250:3000",
]);

export type OriginCheckResult = "ok" | "forbidden" | "misconfigured";

function parseCanonicalOrigin(rawValue: string): {
  origin: string;
  protocol: string;
  hostname: string;
} | null {
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed === "null") return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return {
      origin: parsed.origin,
      protocol: parsed.protocol,
      hostname: parsed.hostname.toLowerCase(),
    };
  } catch {
    return null;
  }
}

function isLoopbackHostname(hostname: string): boolean {
  return DEV_ALLOWED_LOCAL_HOSTNAMES.has(hostname);
}

/**
 * Validates same-origin upload requests without trusting incoming Host or
 * X-Forwarded-Host headers (never uses request.nextUrl.origin).
 *
 * - Production: strictly requires NEXT_PUBLIC_SITE_URL (https, or http only for
 *   loopback local `next start` testing) and fails closed if missing/invalid.
 *   Never accepts the LAN development origin in production.
 * - Development: uses NEXT_PUBLIC_SITE_URL when set (plus the exact allowed
 *   LAN development origin http://192.168.29.250:3000), otherwise allows only
 *   explicit localhost/loopback origins (localhost, 127.0.0.1, [::1]) and the
 *   exact LAN development origin.
 * - Always requires a valid canonical Origin header (rejects missing/null/malformed).
 * - When Sec-Fetch-Site is present, requires it to be "same-origin".
 */
export function checkSameOriginRequest(
  request: NextRequest,
): OriginCheckResult {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") {
    return "forbidden";
  }

  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return "forbidden";
  }

  const parsedOrigin = parseCanonicalOrigin(originHeader);
  if (!parsedOrigin || parsedOrigin.origin !== originHeader.trim()) {
    return "forbidden";
  }

  const isProduction = process.env.NODE_ENV === "production";
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();

  if (isProduction) {
    if (!configuredSiteUrl) {
      return "misconfigured";
    }
    const parsedSite = parseCanonicalOrigin(configuredSiteUrl);
    if (
      !parsedSite ||
      (parsedSite.protocol !== "https:" &&
        !isLoopbackHostname(parsedSite.hostname))
    ) {
      return "misconfigured";
    }
    return parsedOrigin.origin === parsedSite.origin ? "ok" : "forbidden";
  }

  // Development only: permit the exact LAN dev origin (http://192.168.29.250:3000).
  if (DEV_ALLOWED_EXACT_LAN_ORIGINS.has(parsedOrigin.origin)) {
    return "ok";
  }

  if (configuredSiteUrl) {
    const parsedSite = parseCanonicalOrigin(configuredSiteUrl);
    if (!parsedSite) {
      return "misconfigured";
    }
    return parsedOrigin.origin === parsedSite.origin ? "ok" : "forbidden";
  }

  return isLoopbackHostname(parsedOrigin.hostname) ? "ok" : "forbidden";
}
