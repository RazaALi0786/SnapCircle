import { createHash, timingSafeEqual } from "node:crypto";
import { connection, NextResponse, type NextRequest } from "next/server";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

const MIN_CRON_SECRET_LENGTH = 32;
const QUERY_TIMEOUT_MS = 5_000;
const RETRY_DELAY_MS = 500;
const MAX_ATTEMPTS = 2;

type KeepaliveResponse = { ok: boolean };

function jsonResponse(body: KeepaliveResponse, httpStatus: number) {
  return NextResponse.json(body, {
    status: httpStatus,
    headers: { "Cache-Control": "no-store" },
  });
}

function sha256Digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function verifyCronSecret(
  request: NextRequest,
): "ok" | "unauthorized" | "misconfigured" {
  const configuredSecret = process.env.CRON_SECRET;
  if (
    !configuredSecret ||
    configuredSecret.trim().length < MIN_CRON_SECRET_LENGTH
  ) {
    return "misconfigured";
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader) {
    return "unauthorized";
  }

  const match = authHeader.match(/^Bearer ([^\s]+)$/);
  if (!match) {
    return "unauthorized";
  }

  const providedDigest = sha256Digest(match[1]);
  const expectedDigest = sha256Digest(configuredSecret);

  return timingSafeEqual(providedDigest, expectedDigest)
    ? "ok"
    : "unauthorized";
}

function isNonTransientPostgrestCode(code?: string): boolean {
  if (!code) return false;
  return (
    code === "42501" ||
    code === "42883" ||
    code === "42P01" ||
    code === "PGRST106" ||
    code === "PGRST202" ||
    code === "PGRST205" ||
    code === "PGRST301" ||
    code === "PGRST302"
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function pingDatabase(
  admin: ReturnType<typeof createAdminClient>,
): Promise<{ ok: boolean; transient: boolean }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort(new DOMException("Keepalive query timed out.", "TimeoutError"));
  }, QUERY_TIMEOUT_MS);

  try {
    const { data, error } = await admin
      .rpc("keepalive_ping")
      .abortSignal(controller.signal);

    if (error) {
      const transient = !isNonTransientPostgrestCode(error.code);
      console.warn("Supabase keepalive ping returned an error", {
        stage: "keepalive_ping",
        code: error.code,
        transient,
      });
      return { ok: false, transient };
    }

    if (data !== true) {
      console.warn("Supabase keepalive ping returned an unexpected value", {
        stage: "keepalive_ping",
      });
      return { ok: false, transient: false };
    }

    return { ok: true, transient: false };
  } catch (error) {
    console.warn("Supabase keepalive query threw", {
      stage: "keepalive_ping",
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return { ok: false, transient: true };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function GET(request: NextRequest) {
  await connection();

  // 1. Authenticate strictly via dedicated CRON_SECRET (independent from DERIVATIVE_CRON_SECRET).
  //    Fails closed when CRON_SECRET is missing or shorter than 32 trimmed characters.
  const authResult = verifyCronSecret(request);
  if (authResult === "misconfigured") {
    console.error("Keepalive route missing or weak CRON_SECRET", {
      stage: "auth_check",
    });
    return jsonResponse({ ok: false }, 500);
  }
  if (authResult !== "ok") {
    return jsonResponse({ ok: false }, 401);
  }

  if (!isSupabaseAdminConfigured()) {
    console.error("Keepalive route missing server admin configuration", {
      stage: "admin_init",
    });
    return jsonResponse({ ok: false }, 500);
  }

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    console.error("Keepalive route failed to initialize admin client", {
      stage: "admin_init",
    });
    return jsonResponse({ ok: false }, 500);
  }

  // 2. Execute lightweight read-only ping with 5s timeout and at most 1 transient retry.
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const result = await pingDatabase(admin);
    if (result.ok) {
      return jsonResponse({ ok: true }, 200);
    }
    if (!result.transient || attempt === MAX_ATTEMPTS) {
      break;
    }
    await sleep(RETRY_DELAY_MS);
  }

  return jsonResponse({ ok: false }, 503);
}
