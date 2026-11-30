import { useEffect, useState } from "react";
import {
  CORE_UI_METHODS,
  supportsMethod,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { APPUI_SNAPSHOT_METHODS } from "@octos-org/octoscode-client/history";
import { useUiText } from "../preferences/ui-text.tsx";
import { formatAttachmentSize } from "../timeline/attachments.ts";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import styles from "./StorageSettings.module.css";

type SessionChoice = { sessionId: string; title: string | null };
type Inspection = {
  files: PromiseSettledResult<{ count: number; bytes: number } | null>;
  snapshots: PromiseSettledResult<number | null>;
};

function SessionStorageDetails({
  client,
  sessionId,
  capabilities,
}: {
  client: OctosUiClient;
  sessionId: string;
  capabilities: UiProtocolCapabilities;
}) {
  const t = useUiText();
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [refresh, setRefresh] = useState(0);
  const fileList = supportsMethod(
    capabilities,
    CORE_UI_METHODS.SESSION_FILES_LIST,
  );
  const snapshotList = supportsMethod(
    capabilities,
    APPUI_SNAPSHOT_METHODS.LIST,
  );
  useEffect(() => {
    let current = true;
    const files = fileList
      ? client.listSessionFiles({ session_id: sessionId }).then(({ files }) => {
          const bytes = files.reduce((sum, file) => sum + file.size_bytes, 0);
          return Number.isSafeInteger(bytes)
            ? { count: files.length, bytes }
            : null;
        })
      : Promise.resolve(null);
    const snapshots = snapshotList
      ? client
          .historyCommands(sessionId, capabilities)
          .then((commands) => commands.listSnapshots())
          .then((result) => (result.available ? result.snapshots.length : null))
      : Promise.resolve(null);
    void Promise.allSettled([files, snapshots]).then(([files, snapshots]) => {
      if (current) setInspection({ files, snapshots });
    });
    return () => {
      current = false;
    };
  }, [client, sessionId, capabilities, fileList, snapshotList, refresh]);
  const missing = t("Not reported");
  const fileResult = inspection?.files;
  const snapshotResult = inspection?.snapshots;
  const fileValue =
    fileResult?.status === "fulfilled" ? fileResult.value : null;
  const snapshotCount =
    snapshotResult?.status === "fulfilled" ? snapshotResult.value : null;
  return (
    <>
      <dl className={styles.categories} aria-busy={!inspection}>
        <div>
          <dt>{t("Listed workspace files")}</dt>
          <dd
            className={
              fileResult?.status === "rejected" ? styles.failed : undefined
            }
          >
            {fileResult?.status === "rejected" ? (
              <ErrorNotice
                compact
                title={t("The server did not list the files.")}
                next={t("Refresh to ask again.")}
                error={fileResult.reason}
              />
            ) : fileValue ? (
              t("{size} in {count} listed files", {
                size: formatAttachmentSize(fileValue.bytes),
                count: fileValue.count,
              })
            ) : inspection ? (
              missing
            ) : (
              t("Loading…")
            )}
          </dd>
        </div>
        <div>
          <dt>{t("Snapshots")}</dt>
          <dd
            className={
              snapshotResult?.status === "rejected" ? styles.failed : undefined
            }
          >
            {snapshotResult?.status === "rejected" ? (
              <ErrorNotice
                compact
                title={t("The server did not list the snapshots.")}
                next={t("Refresh to ask again.")}
                error={snapshotResult.reason}
              />
            ) : snapshotCount !== null ? (
              t("{count} restore points · size not reported", {
                count: snapshotCount,
              })
            ) : inspection ? (
              missing
            ) : (
              t("Loading…")
            )}
          </dd>
        </div>
        <div>
          <dt>{t("Attachments")}</dt>
          <dd>{missing}</dd>
        </div>
        <div>
          <dt>{t("Conversation history")}</dt>
          <dd>{missing}</dd>
        </div>
      </dl>
      <p>
        {t(
          "File sizes cover the entries this session can list. Sessions in the same folder can show the same files.",
        )}
      </p>
      <p>
        {t(
          "This server does not report deleted-session storage or offer storage cleanup.",
        )}
      </p>
      <button
        type="button"
        disabled={!inspection}
        onClick={() => {
          setInspection(null);
          setRefresh((n) => n + 1);
        }}
      >
        {t("Refresh")}
      </button>
    </>
  );
}

export function StorageSettings({
  client,
  capabilities,
  sessions,
  currentId,
}: {
  client: OctosUiClient;
  capabilities: UiProtocolCapabilities;
  sessions: readonly SessionChoice[];
  currentId: string | undefined;
}) {
  const t = useUiText();
  const [choice, setChoice] = useState(currentId);
  const selected =
    sessions.find((item) => item.sessionId === choice) ??
    sessions.find((item) => item.sessionId === currentId) ??
    sessions[0];
  return (
    <section className={styles.storage}>
      <h2>{t("Storage")}</h2>
      {selected ? (
        <>
          <label>
            {t("Session")}
            <select
              value={selected.sessionId}
              onChange={(event) => setChoice(event.currentTarget.value)}
            >
              {sessions.map((row) => (
                <option key={row.sessionId} value={row.sessionId}>
                  {row.title
                    ? row.title + " — " + row.sessionId
                    : row.sessionId}
                </option>
              ))}
            </select>
          </label>
          <SessionStorageDetails
            key={selected.sessionId}
            client={client}
            capabilities={capabilities}
            sessionId={selected.sessionId}
          />
        </>
      ) : (
        <p>{t("Open a session to see its storage details.")}</p>
      )}
    </section>
  );
}
