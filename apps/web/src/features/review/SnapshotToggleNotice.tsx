import {
  OctosUiProtocolError,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client";
import {
  supportsSnapshotToggle,
  type SnapshotEstimateResult,
} from "@octos-org/octoscode-client/snapshot-toggle";
import { useCallback, useEffect, useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";

export interface SnapshotToggleNoticeProps {
  client: OctosUiClient | null;
  sessionId: string | null;
  sessionRef: string | undefined;
  capabilities: UiProtocolCapabilities | null | undefined;
  activeSessionKey: string | null;
  visible: boolean;
  onOpenHelp: () => void;
  onDismiss: () => void;
  onEnabled: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDuration(ms: number): string {
  if (ms < 100) return "< 0.1 s";
  if (ms < 60_000) return `~${(ms / 1000).toFixed(1)} s`;
  return `~${(ms / 60_000).toFixed(1)} min`;
}

function errorKind(err: unknown): string | null {
  if (err instanceof OctosUiProtocolError) {
    const data = err.data as { kind?: unknown } | undefined;
    if (data && typeof data.kind === "string") return data.kind;
  }
  return null;
}

export function SnapshotToggleNotice({
  client,
  sessionId,
  sessionRef,
  capabilities,
  activeSessionKey,
  visible,
  onOpenHelp,
  onDismiss,
  onEnabled,
}: SnapshotToggleNoticeProps) {
  const t = useUiText();
  const canToggle = supportsSnapshotToggle(capabilities);
  const [estimate, setEstimate] = useState<SnapshotEstimateResult | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [enabling, setEnabling] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    setEstimate(null);
    setErrorText(null);
    setEnabling(false);
    setCancelling(false);
    if (!visible || !canToggle || !client || !sessionId) return;
    let cancelled = false;
    setEstimating(true);
    void client
      .estimateSnapshot({
        session_id: sessionId,
        ...(sessionRef ? { session_ref: sessionRef } : {}),
      })
      .then((res) => {
        if (cancelled) return;
        setEstimate(res);
        if (res.enabled) onEnabled();
      })
      .catch(() => {
        // Leave estimate null; user can still click to attempt enabling or inspect help.
      })
      .finally(() => {
        if (!cancelled) setEstimating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeSessionKey,
    canToggle,
    client,
    onEnabled,
    sessionId,
    sessionRef,
    visible,
  ]);

  const handleEnable = useCallback(async () => {
    if (!client || !sessionId || enabling) return;
    setEnabling(true);
    setCancelling(false);
    setErrorText(null);
    try {
      const res = await client.configureSnapshot({
        session_id: sessionId,
        ...(sessionRef ? { session_ref: sessionRef } : {}),
        enabled: true,
        take_initial: true,
      });
      if (res.enabled) onEnabled();
    } catch (err) {
      const kind = errorKind(err);
      if (kind === "snapshot_limit_exceeded") {
        const data = (err as OctosUiProtocolError).data as
          { max_bytes?: unknown; actual_bytes?: unknown } | undefined;
        const limit =
          typeof data?.max_bytes === "number"
            ? formatBytes(data.max_bytes)
            : "512 MB";
        setErrorText(
          t(
            "Workspace exceeds the {limit} snapshot disk limit; automatic snapshots stayed off.",
            { limit },
          ),
        );
      } else if (kind === "snapshot_cancelled") {
        setErrorText(
          t("Initial snapshot cancelled; automatic snapshots stayed off."),
        );
      } else if (kind === "turn_in_progress") {
        setErrorText(
          t("Wait for the current turn to finish before enabling snapshots."),
        );
      } else {
        setErrorText(
          err instanceof Error
            ? err.message
            : t("Could not enable automatic snapshots."),
        );
      }
    } finally {
      setEnabling(false);
      setCancelling(false);
    }
  }, [client, enabling, onEnabled, sessionId, sessionRef, t]);

  const handleCancel = useCallback(async () => {
    if (!client || !sessionId || !enabling || cancelling) return;
    setCancelling(true);
    try {
      await client.cancelSnapshot({
        session_id: sessionId,
        ...(sessionRef ? { session_ref: sessionRef } : {}),
      });
    } catch {
      // Configure call will still settle with its own result or error.
    }
  }, [cancelling, client, enabling, sessionId, sessionRef]);

  if (!visible) return null;

  if (!canToggle) {
    return (
      <p className="field-note" role="status">
        {t(
          "This turn's file changes have no undo point: automatic snapshots are off.",
        )}{" "}
        <button
          type="button"
          className="field-note-action"
          onClick={onOpenHelp}
        >
          {t("How to turn them on")}
        </button>{" "}
        <button type="button" className="field-note-action" onClick={onDismiss}>
          {t("Dismiss")}
        </button>
      </p>
    );
  }

  const estimateSummary = estimate
    ? t("(~{size}, {time}, {files} files)", {
        size: formatBytes(estimate.estimatedBytes),
        time: formatDuration(estimate.estimatedMs),
        files: estimate.fileCount,
      })
    : estimating
      ? t("(estimating…)")
      : null;

  return (
    <div data-snapshot-toggle-notice="true">
      <p className="field-note" role="status">
        {t(
          "This turn's file changes have no undo point: automatic snapshots are off.",
        )}
        {estimateSummary ? ` ${estimateSummary}` : ""}{" "}
        {enabling ? (
          <>
            <span>{t("Creating initial snapshot…")}</span>{" "}
            <button
              type="button"
              className="field-note-action"
              data-snapshot-toggle-cancel="true"
              disabled={cancelling}
              onClick={() => void handleCancel()}
            >
              {cancelling ? t("Cancelling…") : t("Cancel")}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="field-note-action"
              data-snapshot-toggle-enable="true"
              disabled={Boolean(estimate?.exceedsLimit)}
              onClick={() => void handleEnable()}
            >
              {t("Turn on for this workspace")}
            </button>{" "}
            <button
              type="button"
              className="field-note-action"
              onClick={onDismiss}
            >
              {t("Dismiss")}
            </button>
          </>
        )}
      </p>
      {estimate?.exceedsLimit ? (
        <p className="field-note" role="alert">
          {t(
            "Workspace exceeds the {limit} snapshot disk limit; add a .gitignore before enabling.",
            { limit: formatBytes(estimate.maxBytes) },
          )}
        </p>
      ) : estimate &&
        !estimate.hasGitignore &&
        estimate.estimatedBytes > 32 * 1024 * 1024 ? (
        <p className="field-note" role="status">
          {t(
            "No .gitignore detected; build artifacts or dependencies may be included.",
          )}
        </p>
      ) : null}
      {errorText ? (
        <p
          className="field-note"
          role="alert"
          data-snapshot-toggle-error="true"
        >
          {errorText}
        </p>
      ) : null}
    </div>
  );
}
