import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  MAX_EDIT_BYTES,
  OctosUiProtocolError,
  isRecord,
  type DeliveredTextChange,
  type DeliveredTextCommands,
  type DeliveredTextSnapshot,
} from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import { randomUUID } from "../../shared/uuid.ts";
import { attachmentName } from "../timeline/attachments.ts";
import { ArtifactPreview } from "./ArtifactPreview.tsx";
import { csvCells, markdownSource, writeCsvCells } from "./editable-text.ts";
import styles from "./DeliveredTextEditor.module.css";

export function DeliveredTextEditor({
  reference,
  commands,
  writable,
  refreshVersion,
  children,
}: {
  reference: string;
  commands: DeliveredTextCommands;
  writable: boolean;
  refreshVersion: number;
  children: ReactNode;
}) {
  const t = useUiText();
  const [snapshot, setSnapshot] = useState<DeliveredTextSnapshot | null>(null);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [openFailed, setOpenFailed] = useState(false);
  useEffect(() => {
    if (!writable || editing) return;
    let active = true;
    void commands.open(reference).then(
      (value) => {
        if (active) {
          setSnapshot(value);
          setOpenFailed(false);
        }
      },
      () => {
        if (active) {
          setOpenFailed(true);
          setSnapshot(null);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [commands, reference, refresh, refreshVersion, writable, editing]);
  const markdown = useMemo(
    () =>
      snapshot?.format === "markdown" ? markdownSource(snapshot.text) : null,
    [snapshot],
  );
  const csv = useMemo(
    () => (snapshot?.format === "csv" ? csvCells(snapshot.text) : null),
    [snapshot],
  );
  if (!snapshot || (!writable && !editing))
    return (
      <>
        {openFailed && refresh > 0 ? (
          <p role="alert">{t("Couldn’t reopen the workspace original.")}</p>
        ) : null}
        {children}
      </>
    );
  if (editing)
    return (
      <EditForm
        key={snapshot.revision}
        snapshot={snapshot}
        markdown={markdown}
        csv={csv}
        reference={reference}
        commands={commands}
        writable={writable}
        onCancel={() => setEditing(false)}
        onReload={() => {
          setEditing(false);
          setSaved(false);
          setSnapshot(null);
          setRefresh((value) => value + 1);
        }}
        onSaved={(text, revision) => {
          setSnapshot({ ...snapshot, text, revision });
          setSaved(true);
          setEditing(false);
        }}
      />
    );
  return (
    <div className={styles.editor}>
      <div className={styles.actions}>
        {markdown || csv ? (
          <button
            type="button"
            onClick={() => {
              setSaved(false);
              setEditing(true);
            }}
          >
            {t("Edit original")}
          </button>
        ) : (
          <span>
            {t("This file’s formatting cannot be preserved by the editor.")}
          </span>
        )}
        <span role="status">
          {saved
            ? t("Saved to the workspace and recorded in this conversation.")
            : t("Workspace original")}
        </span>
      </div>
      <ArtifactPreview
        key={snapshot.revision}
        name={attachmentName(reference)}
        kind={snapshot.format}
        text={snapshot.text}
        loadBlob={async () => new Blob([snapshot.text])}
      />
    </div>
  );
}

function EditForm({
  snapshot,
  markdown,
  csv,
  reference,
  commands,
  writable,
  onCancel,
  onReload,
  onSaved,
}: {
  snapshot: DeliveredTextSnapshot;
  markdown: ReturnType<typeof markdownSource>;
  csv: ReturnType<typeof csvCells>;
  reference: string;
  commands: DeliveredTextCommands;
  writable: boolean;
  onCancel: () => void;
  onReload: () => void;
  onSaved: (text: string, revision: string) => void;
}) {
  const t = useUiText();
  const [body, setBody] = useState(markdown?.body ?? "");
  const [changes, setChanges] = useState<ReadonlyMap<number, string>>(
    new Map(),
  );
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<DeliveredTextChange | null>(null);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const sending = useRef(false);
  const dirty = markdown ? body !== markdown.body : changes.size > 0;
  const locked = busy || pending !== null || !writable;
  const pageSize = 20;
  const totalPages = Math.ceil((csv?.rows.length ?? 0) / pageSize);
  async function save() {
    if (!writable || sending.current || conflict || !dirty) return;
    const text = markdown
      ? markdown.bom + body.replaceAll("\n", markdown.newline)
      : writeCsvCells(snapshot.text, csv!, changes);
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > MAX_EDIT_BYTES || bytes.includes(0)) {
      setError(t("Use UTF-8 text up to 256 KiB."));
      return;
    }
    const change = pending ?? {
      expectedRevision: snapshot.revision,
      operationId: randomUUID(),
      contentBase64: btoa(
        Array.from(bytes, (b) => String.fromCharCode(b)).join(""),
      ),
    };
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const revision = await commands.save(reference, change);
      onSaved(text, revision);
    } catch (cause) {
      const kind =
        cause instanceof OctosUiProtocolError && isRecord(cause.data)
          ? cause.data.kind
          : null;
      if (kind === "artifact_edit_conflict") {
        setConflict(true);
        setPending(null);
        setError(
          t(
            "The original changed. Your draft is still here. Copy your changes before reloading.",
          ),
        );
      } else if (kind === "artifact_edit_busy") {
        setPending(null);
        setError(
          t("The workspace is busy. Try saving again when the work finishes."),
        );
      } else if (
        kind === "artifact_edit_denied" ||
        kind === "artifact_not_editable" ||
        kind === "artifact_edit_invalid_content" ||
        kind === "artifact_edit_operation_mismatch"
      ) {
        setConflict(true);
        setPending(null);
        setError(t("The server refused the edit. Your draft is still here."));
      } else {
        setPending(change);
        setError(
          t("Save not confirmed. Retry the same save to check its outcome."),
        );
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <div className={styles.editor}>
      {markdown ? (
        <label>
          {t("Markdown text")}
          <textarea
            className={styles.markdown}
            value={body}
            readOnly={locked}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
      ) : csv ? (
        <>
          <div className={styles.tableScroll}>
            <table aria-label={t("Edit CSV cells")}>
              <tbody>
                {csv.rows
                  .slice(page * pageSize, (page + 1) * pageSize)
                  .map((row, i) => (
                    <tr key={row[0]!.start}>
                      {row.map((cell, j) => (
                        <td key={cell.start}>
                          <textarea
                            rows={1}
                            aria-label={t("Row {row}, column {column}", {
                              row: page * pageSize + i + 1,
                              column: j + 1,
                            })}
                            value={changes.get(cell.start) ?? cell.value}
                            readOnly={locked}
                            onChange={(e) => {
                              const value = e.target.value;
                              setChanges((previous) => {
                                const next = new Map(previous);
                                if (value === cell.value)
                                  next.delete(cell.start);
                                else next.set(cell.start, value);
                                return next;
                              });
                            }}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 ? (
            <div className={styles.actions}>
              <button
                type="button"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                {t("Previous page")}
              </button>
              {t("Page {page} of {pages}", {
                page: page + 1,
                pages: totalPages,
              })}
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                {t("Next page")}
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <p>{t("This file’s formatting cannot be preserved by the editor.")}</p>
      )}
      {!writable ? (
        <p role="status">
          {t("Editing is unavailable. You can copy your draft.")}
        </p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      <div className={styles.actions}>
        {writable && (markdown || csv) ? (
          <button
            type="button"
            disabled={busy || conflict || !dirty}
            onClick={() => void save()}
          >
            {pending ? t("Retry save") : t("Save changes")}
          </button>
        ) : null}
        {conflict ? (
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(t("Discard this draft and reload the original?"))
              )
                onReload();
            }}
          >
            {t("Reload original")}
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (!dirty || window.confirm(t("Discard this draft?"))) onCancel();
          }}
        >
          {t("Cancel")}
        </button>
      </div>
    </div>
  );
}
