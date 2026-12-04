import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BACKGROUND_RUN_RESUME,
  CORE_UI_METHODS,
  supportsMethod,
  supportsBackgroundRuns,
  type BackgroundRun,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { downloadBlob } from "../../shared/download-text.ts";
import { randomUUID } from "../../shared/uuid.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import styles from "./SessionPanelTabs.module.css";

const statusText = {
  queued: "Queued",
  running: "Running",
  recoverable: "Ready to resume",
  succeeded: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
} as const;

type RunPage = Awaited<ReturnType<OctosUiClient["listBackgroundRuns"]>>;

interface BackgroundRunsProps {
  client: OctosUiClient;
  capabilities: UiProtocolCapabilities | undefined;
  sessionRef: string | undefined;
  access: AttachmentAccess | null;
  mayResume: boolean;
  emptyOutputs?: ReactNode;
}

export function BackgroundRuns(props: BackgroundRunsProps) {
  const t = useUiText();
  if (
    props.capabilities &&
    props.sessionRef &&
    supportsBackgroundRuns(props.capabilities)
  ) {
    return (
      <RunList
        {...props}
        capabilities={props.capabilities}
        sessionRef={props.sessionRef}
      />
    );
  }
  return (
    <>
      <p className={styles.note}>
        {t(
          "Background runs are unavailable for this session on the connected server.",
        )}
      </p>
      {props.emptyOutputs}
    </>
  );
}

function RunList({
  client,
  capabilities,
  sessionRef,
  access,
  mayResume,
  emptyOutputs,
}: BackgroundRunsProps & {
  capabilities: UiProtocolCapabilities;
  sessionRef: string;
}) {
  const t = useUiText();
  const lifetime = useRef<AbortController | null>(null);
  const [page, setPage] = useState<RunPage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canResume =
    mayResume && supportsMethod(capabilities, BACKGROUND_RUN_RESUME);
  const canDownload =
    access && supportsMethod(capabilities, CORE_UI_METHODS.SESSION_FILES_LIST);

  const load = useCallback(
    async (signal: AbortSignal, cursor?: string) => {
      setBusy(true);
      setError(null);
      try {
        const next = await client.listBackgroundRuns(
          capabilities,
          sessionRef,
          cursor,
        );
        if (!signal.aborted)
          setPage((current) =>
            cursor && current
              ? { ...next, runs: [...current.runs, ...next.runs] }
              : next,
          );
      } catch {
        if (!signal.aborted) {
          setPage(null);
          setError("Could not load background runs.");
        }
      } finally {
        if (!signal.aborted) setBusy(false);
      }
    },
    [capabilities, client, sessionRef],
  );

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const refresh = (cursor?: string) => {
    if (lifetime.current) void load(lifetime.current.signal, cursor);
  };

  const resume = async (run: BackgroundRun) => {
    const signal = lifetime.current?.signal;
    if (
      !signal ||
      busy ||
      !canResume ||
      !run.canResume ||
      run.state !== "recoverable"
    )
      return;
    setBusy(true);
    setError(null);
    try {
      const resumed = await client.resumeBackgroundRun(
        capabilities,
        sessionRef,
        run.id,
        run.revision,
        randomUUID(),
      );
      if (!signal.aborted)
        setPage(
          (current) =>
            current && {
              ...current,
              runs: current.runs.map((item) =>
                item.id === resumed.id ? resumed : item,
              ),
            },
        );
    } catch {
      if (!signal.aborted) {
        setPage(null);
        setError(
          "Core did not confirm the resume request. Refresh before trying again.",
        );
      }
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  };

  const download = async (reference: string, name: string) => {
    const signal = lifetime.current?.signal;
    if (!signal || !canDownload || !access || busy) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await (access.downloadForSave ?? access.download)(
        reference,
        signal,
      );
      if (!signal.aborted) downloadBlob(blob, name);
    } catch {
      if (!signal.aborted) setError("Could not download this delivery.");
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  };

  return (
    <>
      <section
        className={styles.section}
        aria-label={t("Background runs")}
        aria-busy={busy}
      >
        <div className={styles.sectionTitle}>
          <h3>{t("Background runs")}</h3>
          <button
            type="button"
            className={styles.action}
            disabled={busy}
            onClick={() => refresh()}
          >
            {t("Refresh runs")}
          </button>
        </div>
        {error ? (
          <p className={styles.note} role="alert">
            {t(error)}
          </p>
        ) : null}
        {!page && busy ? <p className={styles.note}>{t("Loading…")}</p> : null}
        {page && !page.runs.length ? (
          <p className={styles.note}>
            {t("No background runs for this session.")}
          </p>
        ) : null}
        {page?.runs.length ? (
          <ul className={styles.backgroundRuns}>
            {page.runs.map((run) => (
              <li key={run.id} className={styles.backgroundRun}>
                <strong>{t(statusText[run.state])}</strong>
                <code aria-label={t("Run ID")}>{run.id}</code>
                {run.failureCode ? (
                  <p className={styles.note}>
                    {t("Failure code: {code}", { code: run.failureCode })}
                  </p>
                ) : null}
                <div className={styles.selectionActions}>
                  {canResume && run.canResume && run.state === "recoverable" ? (
                    <button
                      type="button"
                      className={styles.action}
                      disabled={busy}
                      onClick={() => void resume(run)}
                    >
                      {t("Resume run")}
                    </button>
                  ) : null}
                  {run.deliveries.map((delivery) =>
                    canDownload ? (
                      <button
                        type="button"
                        key={delivery.deliveryId}
                        className={styles.action}
                        disabled={busy}
                        onClick={() =>
                          void download(delivery.downloadRef, delivery.name)
                        }
                      >
                        {t("Download {name}", { name: delivery.name })}
                      </button>
                    ) : (
                      <span key={delivery.deliveryId}>{delivery.name}</span>
                    ),
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {page?.nextCursor ? (
          <button
            type="button"
            className={styles.action}
            disabled={busy}
            onClick={() => refresh(page.nextCursor ?? undefined)}
          >
            {t("Older runs")}
          </button>
        ) : null}
      </section>
      {page?.runs.length === 0 ? emptyOutputs : null}
    </>
  );
}
