import { useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";

export function CopyDiagnostics({
  report,
  className,
}: {
  report: string;
  className?: string;
}) {
  const t = useUiText();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(report);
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

function redactSecrets(value: string): string {
  return value
    .replace(/([?&]token=)[^&\s)]+/gi, "$1[redacted]")
    .replace(/([?&]auth_token=)[^&\s)]+/gi, "$1[redacted]")
    .replace(/([?&]api_key=)[^&\s)]+/gi, "$1[redacted]")
    .replace(/([?&]access_token=)[^&\s)]+/gi, "$1[redacted]")
    .replace(/([?&]apikey=)[^&\s)]+/gi, "$1[redacted]")
    .replace(/Bearer\s+[^\s)]+/gi, "Bearer [redacted]");
}
