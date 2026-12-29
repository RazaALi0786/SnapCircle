import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  claimAndProcessNextMediaDerivative,
  DEFAULT_CLAIM_STALE_AFTER_SECONDS,
  DEFAULT_RETRY_DELAY_1_SECONDS,
  DEFAULT_RETRY_DELAY_2_SECONDS,
  MEDIA_BUCKET,
} from "@/lib/images/process-media-derivative";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

const MIN_CRON_SECRET_LENGTH = 32;
const STALE_RECOVERY_LIMIT = 20;

type WorkerOutcome = "processed" | "failed" | "unsupported" | "no_work";

type WorkerSuccessBody = {
  ok: true;
  recoveredCount: number;
  outcome: WorkerOutcome;
  remainingEligible: number;
};

type WorkerErrorBody = {
  ok: false;
  error: string;
};

function jsonResponse(
  body: WorkerSuccessBody | WorkerErrorBody,
  httpStatus: number,
) {
  return NextResponse.json(body, {
    status: httpStatus,
    headers: { "Cache-Control": "no-store" },
  });
}

function sha256Digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function verifyBearerSecret(
  request: NextRequest,
): "ok" | "unauthorized" | "misconfigured" {
  const configuredSecret = process.env.DERIVATIVE_CRON_SECRET;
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

  const providedToken = match[1];
  const providedDigest = sha256Digest(providedToken);
  const expectedDigest = sha256Digest(configuredSecret);

  return timingSafeEqual(providedDigest, expectedDigest)
    ? "ok"
    : "unauthorized";
}

function toNonNegativeInt(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return Math.floor(value);
  }
  return 0;
}

export async function POST(request: NextRequest) {
  // 1. Authenticate strictly via dedicated server-side bearer secret.
  //    Fails closed when DERIVATIVE_CRON_SECRET is missing or too short.
  const authCheck = verifyBearerSecret(request);
  if (authCheck === "misconfigured") {
    console.error(
      "Internal derivative worker missing or weak DERIVATIVE_CRON_SECRET",
      { stage: "auth_check" },
    );
    return jsonResponse(
      { ok: false, error: "Internal worker is unavailable." },
      500,
    );
  }
  if (authCheck !== "ok") {
    return jsonResponse({ ok: false, error: "Unauthorized." }, 401);
  }

  if (!isSupabaseAdminConfigured()) {
    console.error(
      "Internal derivative worker missing server admin configuration",
      { stage: "admin_init" },
    );
    return jsonResponse(
      { ok: false, error: "Internal worker is unavailable." },
      500,
    );
  }

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    console.error(
      "Internal derivative worker failed to initialize admin client",
      { stage: "admin_init" },
    );
    return jsonResponse(
      { ok: false, error: "Internal worker is unavailable." },
      500,
    );
  }

  try {
    // 2. Recover stale processing claims (including transitioning stale
    //    attempt-3 rows cleanly to 'failed' / 'stale_claim_exhausted').
    const { data: recoveredData, error: recoverError } = await admin.rpc(
      "recover_stale_media_derivative_claims",
      {
        p_stale_after_seconds: DEFAULT_CLAIM_STALE_AFTER_SECONDS,
        p_limit: STALE_RECOVERY_LIMIT,
      },
    );

    if (recoverError) {
      console.error("Failed to recover stale derivative claims", {
        stage: "recover_stale",
        code: recoverError.code,
      });
      return jsonResponse(
        { ok: false, error: "Could not recover stale jobs." },
        500,
      );
    }

    const recoveredCount = toNonNegativeInt(recoveredData);

    // 3. Atomically claim and process at most ONE eligible image using
    //    attempt-specific retry cooldowns (2 min / 15 min) and admin-signed
    //    bounded streaming fetch (never unbounded storage.download()).
    const queueResult = await claimAndProcessNextMediaDerivative({
      admin,
      staleAfterSeconds: DEFAULT_CLAIM_STALE_AFTER_SECONDS,
      retryDelay1Seconds: DEFAULT_RETRY_DELAY_1_SECONDS,
      retryDelay2Seconds: DEFAULT_RETRY_DELAY_2_SECONDS,
      signOriginalUrl: async (storagePath, expiresInSeconds) => {
        const { data: signedOriginal, error: signError } = await admin.storage
          .from(MEDIA_BUCKET)
          .createSignedUrl(storagePath, expiresInSeconds);
        if (signError || !signedOriginal?.signedUrl) {
          console.error("Failed to create signed URL for internal worker", {
            stage: "sign_original",
          });
          return null;
        }
        return signedOriginal.signedUrl;
      },
    });

    if (queueResult.kind === "claim_error") {
      return jsonResponse(
        { ok: false, error: "Could not claim next job." },
        500,
      );
    }

    if (queueResult.kind === "no_work") {
      return jsonResponse(
        {
          ok: true,
          recoveredCount,
          outcome: "no_work",
          remainingEligible: queueResult.remainingEligible,
        },
        200,
      );
    }

    const outcome: WorkerOutcome =
      queueResult.result.status === "ready"
        ? "processed"
        : queueResult.result.status === "unsupported"
          ? "unsupported"
          : "failed";

    return jsonResponse(
      {
        ok: true,
        recoveredCount,
        outcome,
        remainingEligible: queueResult.remainingEligible,
      },
      200,
    );
  } catch (error) {
    console.error("Unexpected error in internal derivative worker", {
      stage: "unexpected",
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return jsonResponse(
      { ok: false, error: "Internal worker error." },
      500,
    );
  }
}
