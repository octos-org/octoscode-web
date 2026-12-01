import { useEffect, useState } from "react";
import type {
  InstructionSource,
  OctosUiClient,
} from "@octos-org/octoscode-client/protocol";
import {
  OctosUiProtocolError,
  isRecord,
} from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./SessionPanelTabs.module.css";

export interface InstructionsTabProps {
  client: Pick<
    OctosUiClient,
    "readSessionInstructions" | "updateSessionInstructions"
  >;
  sessionId: string;
  canWrite: boolean;
  chat: boolean;
}

export default function InstructionsTab({
  client,
  sessionId,
  canWrite,
  chat,
}: InstructionsTabProps) {
  const t = useUiText();
  const [sources, setSources] = useState<InstructionSource[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setError(false);
    client.readSessionInstructions(sessionId).then(
      (rows) => {
        if (current)
          setSources(rows.filter((row) => chat || row.scope === "workspace"));
      },
      () => {
        if (current) setError(true);
      },
    );
    return () => {
      current = false;
    };
  }, [client, sessionId, chat, attempt]);
  if (error)
    return (
      <div className={styles.empty}>
        <p role="alert">
          {t("Could not read the instructions for this session.")}
        </p>
        <button
          className={styles.action}
          onClick={() => setAttempt(attempt + 1)}
        >
          {t("Retry")}
        </button>
      </div>
    );
  if (!sources) return <p role="status">{t("Loading instructions…")}</p>;
  if (!sources.length)
    return <p>{t("No instruction sources are available to this session.")}</p>;
  return (
    <div className={styles.stack}>
      {sources.map((source) => (
        <InstructionFile
          key={source.scope}
          source={source}
          chat={chat}
          canWrite={canWrite}
          save={(revision, content) =>
            client.updateSessionInstructions(
              sessionId,
              source.scope,
              revision,
              content,
            )
          }
          read={async () =>
            (await client.readSessionInstructions(sessionId)).find(
              (row) => row.scope === source.scope,
            )
          }
          onChange={(next) =>
            setSources(
              (rows) =>
                rows?.map((row) => (row.scope === next.scope ? next : row)) ??
                null,
            )
          }
        />
      ))}
    </div>
  );
}

interface FileProps {
  chat: boolean;
  source: InstructionSource;
  canWrite: boolean;
  save: (revision: string, content: string) => Promise<InstructionSource>;
  read: () => Promise<InstructionSource | undefined>;
  onChange: (source: InstructionSource) => void;
}

function InstructionFile({
  source,
  chat,
  canWrite,
  save,
  read,
  onChange,
}: FileProps) {
  const t = useUiText();
  const [draft, setDraft] = useState<{ base: string; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [needsRead, setNeedsRead] = useState(false);
  const [notice, setNotice] = useState("");
  const title =
    source.scope === "profile_chats"
      ? t("Instructions for all chats in this profile")
      : chat
        ? t("Instructions for this chat ({file})", { file: "AGENTS.md" })
        : t("Workspace instructions ({file})", { file: "AGENTS.md" });
  const canEdit = canWrite && source.writable;
  const changed = Boolean(draft && draft.base !== source.revision);
  async function submit() {
    if (!draft || !canEdit || busy || needsRead || changed) return;
    setBusy(true);
    try {
      onChange(await save(draft.base, draft.text));
      setDraft(null);
      setNotice("Saved. These instructions apply from the next turn.");
    } catch (error) {
      setNeedsRead(true);
      setNotice(
        error instanceof OctosUiProtocolError &&
          isRecord(error.data) &&
          error.data.kind === "instruction_revision_conflict"
          ? "The file changed before saving. Read the saved version to compare."
          : "Save was not confirmed. Read the saved version before trying again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function checkSaved() {
    setBusy(true);
    try {
      const latest = await read();
      if (!latest) throw new Error();
      onChange(latest);
      setNeedsRead(false);
      if (latest.content === draft?.text) {
        setDraft(null);
        setNotice("The server has this version.");
      } else {
        setNotice(
          latest.revision === draft?.base
            ? "The saved version has not changed."
            : "The saved version changed. Compare it with your draft.",
        );
      }
    } catch {
      setNotice("Could not read the saved version. Your draft is still here.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={styles.section}>
      <div className={styles.sectionTitle}>
        <h3>{title}</h3>
        {!canEdit && <span>{t("Read only")}</span>}
      </div>
      {changed || !draft ? (
        source.content?.trim() ? (
          <pre className={styles.instructionText}>{source.content}</pre>
        ) : (
          <p className={styles.note}>
            {t(
              "No instructions yet. This file can specify formatting, how to address you, or which language to use.",
            )}
          </p>
        )
      ) : null}
      {draft ? (
        <>
          <label className={styles.section}>
            {t("Your draft")}
            <textarea
              className={styles.instructionInput}
              value={draft.text}
              readOnly={busy || !canEdit}
              onChange={(event) =>
                setDraft({ ...draft, text: event.target.value })
              }
            />
          </label>
          <div className={styles.selectionActions}>
            {needsRead ? (
              <button
                className={styles.action}
                disabled={busy}
                onClick={checkSaved}
              >
                {t("Read saved version")}
              </button>
            ) : changed ? (
              <button
                className={styles.action}
                disabled={!canEdit || busy}
                onClick={() => {
                  setDraft({ ...draft, base: source.revision });
                  setNotice("");
                }}
              >
                {t("Keep editing from this revision")}
              </button>
            ) : (
              canEdit && (
                <button
                  className={styles.action}
                  disabled={busy || draft.text === (source.content ?? "")}
                  onClick={submit}
                >
                  {t("Save")}
                </button>
              )
            )}
            <button
              className={styles.action}
              disabled={busy}
              onClick={() => {
                setDraft(null);
                setNotice("");
                setNeedsRead(false);
              }}
            >
              {t("Cancel")}
            </button>
          </div>
        </>
      ) : (
        canEdit && (
          <div>
            <button
              className={styles.action}
              onClick={() => {
                setNotice("");
                setDraft({ base: source.revision, text: source.content ?? "" });
              }}
            >
              {source.content?.trim()
                ? t("Edit instructions")
                : t("Add instructions")}
            </button>
          </div>
        )
      )}
      {notice && (
        <p role="status" className={styles.note}>
          {t(notice)}
        </p>
      )}
    </section>
  );
}
