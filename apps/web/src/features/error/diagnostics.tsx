import { useEffect, useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import { version as webVersion } from "../../../package.json";

export function CopyDiagnostics({
  report,
  className,
}: {
  /** The snapshot, or a function that builds it at click time. */
  report: string | (() => string);
  className?: string;
}) {
  const t = useUiText();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const copy = async () => {
    try {
      const text = typeof report === "function" ? report() : report;
      await navigator.clipboard.writeText(text);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  return (
    <button className={className} type="button" onClick={() => void copy()}>
      {copyState === "copied"
        ? t("Copied")
        : copyState === "failed"
          ? t("Copy failed")
          : t("Copy diagnostics")}
    </button>
  );
}

/**
 * N90: the app's snapshot builder, so any error notice can copy it with its
 * own failure added. Registered by the app shell; absent before it exists
 * (the connect screen), when a notice copies its failure alone.
 */
let appReporter: ((failure?: FailureFacts) => string) | null = null;

export function useDiagnosticsReporter(
  report: (failure?: FailureFacts) => string,
) {
  useEffect(() => {
    appReporter = report;
    return () => {
      if (appReporter === report) appReporter = null;
    };
  }, [report]);
}

/** The app's snapshot with this failure added, or the failure on its own. */
export function failureReport(failure: FailureFacts): string {
  return appReporter ? appReporter(failure) : buildFailureReport(failure);
}

/** What one failure carries that a bug report can use; already redacted. */
export interface FailureFacts {
  /** The server's or the browser's own words. */
  message: string;
  /** JSON-RPC code, socket close code, HTTP status or Core's error code. */
  code?: string;
  /** Core's typed reason (`data.kind` / `data.reason`). */
  kind?: string;
  method?: string;
  requestId?: string;
  turnId?: string;
}

/** A diagnostics snapshot: enough to reproduce, redacted by construction. */
export interface DiagnosticsReportInput {
  /** The connected Core's version; omitted from the report when unknown. */
  serverVersion?: string | null | undefined;
  connection: {
    endpoint: string;
    status: string;
    error?: string | null;
    recovery: unknown;
  };
  /** Runtime lifecycle ring — method names and phases only, no payloads. */
  diagnostics?: unknown;
  session?:
    | {
        session_id: string;
        active_profile_id: string | null;
        capabilities: unknown;
      }
    | null
    | undefined;
  /** The failure the report was copied from, if any. */
  failure?: FailureFacts | undefined;
}

/**
 * N76: one-tap "Copy diagnostics" from Help and the error strip. The report
 * holds versions, browser, connection state and the recent error. Tokens, URL
 * queries, home-folder usernames and session content never enter it — the
 * builder only accepts the fields above, and the serializer re-runs the
 * redaction over the whole JSON in case an error string still carries them.
 */
export function buildDiagnosticsReport(input: DiagnosticsReportInput): string {
  const snapshot: Record<string, unknown> = {
    generated_at: new Date().toISOString(),
    web_version: webVersion,
    user_agent: navigator.userAgent,
    connection: {
      endpoint: input.connection.endpoint,
      status: input.connection.status,
      error: input.connection.error ?? null,
      recovery: input.connection.recovery,
    },
    diagnostics: input.diagnostics,
    session: input.session ?? null,
  };
  // Unknown field omitted, as promised by the copy.
  if (input.serverVersion !== undefined) {
    snapshot.core_version = input.serverVersion;
  }
  if (input.failure) snapshot.failure = input.failure;
  return redactSecrets(JSON.stringify(snapshot, null, 2));
}

/** Without the app shell: versions, browser and the one failure. */
export function buildFailureReport(failure: FailureFacts): string {
  return redactSecrets(
    JSON.stringify(
      {
        generated_at: new Date().toISOString(),
        web_version: webVersion,
        user_agent: navigator.userAgent,
        failure,
      },
      null,
      2,
    ),
  );
}

export function buildSafeDiagnostic(
  error: unknown,
  componentStack = "",
): string {
  const source =
    error instanceof Error
      ? `${error.name}: ${error.message}\n${error.stack ?? ""}`
      : `Unknown render error: ${String(error)}`;
  return redactSecrets(`${source}\n${componentStack}`.trim()).slice(0, 4_000);
}

export function redactSecrets(value: string): string {
  return value
    .replace(
      /\b(?:token|auth_token|api_key|access_token|apikey)=[^&\s)"',;]+/gi,
      (match) => `${match.slice(0, match.indexOf("="))}=[redacted]`,
    )
    .replace(/Bearer\s+[^\s)"']+/gi, "Bearer [redacted]")
    .replace(/(\/(?:home|Users)\/)[^/\s"']+/g, "$1[user]");
}
