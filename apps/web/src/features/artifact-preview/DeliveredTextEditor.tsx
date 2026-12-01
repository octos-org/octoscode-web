import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  type DeliveredTextCommands,
  type DeliveredTextSnapshot,
} from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import { useDeliveredSave } from "./use-delivered-save.ts";
import { ArtifactAnnotations } from "./ArtifactAnnotations.tsx";
import { attachmentName } from "../timeline/attachments.ts";
import { ArtifactPreview } from "./ArtifactPreview.tsx";
import { csvCells, markdownSource, writeCsvCells } from "./editable-text.ts";
import styles from "./DeliveredTextEditor.module.css";

export function DeliveredTextEditor({
  reference,
  commands,
  writable,
  modelBusy,
  refreshVersion,
  children,
}: {
  reference: string;
  commands: DeliveredTextCommands;
  writable: boolean;
  refreshVersion: number;
  modelBusy: boolean;
  children: ReactNode;
}) {
  const t = useUiText();
  const [snapshot, setSnapshot] = useState<DeliveredTextSnapshot | null>(null);
  const [editing, setEditing] = useState<"edit" | "annotate" | null>(null);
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
  if (editing === "annotate")
    return (
      <ArtifactAnnotations
        reference={reference}
        snapshot={snapshot}
        commands={commands}
        writable={writable}
        modelBusy={modelBusy}
        onCancel={() => setEditing(null)}
        onSaved={(text, revision) => {
          setSnapshot({ ...snapshot, text, revision });
          setSaved(true);
          setEditing(null);
        }}
      />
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
        onCancel={() => setEditing(null)}
        onReload={() => {
          setEditing(null);
          setSaved(false);
          setSnapshot(null);
          setRefresh((value) => value + 1);
        }}
        onSaved={(text, revision) => {
          setSnapshot({ ...snapshot, text, revision });
          setSaved(true);
          setEditing(null);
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
              setEditing("edit");
            }}
          >
            {t("Edit original")}
          </button>
        ) : snapshot.format !== "html" ? (
          <span>
            {t("This file’s formatting cannot be preserved by the editor.")}
          </span>
        ) : null}
        {commands.ask &&
        (markdown ||
          csv ||
          (snapshot.format === "html" && markdownSource(snapshot.text))) ? (
          <button
            type="button"
            onClick={() => {
              setSaved(false);
              setEditing("annotate");
            }}
          >
            {t("Annotate")}
          </button>
        ) : null}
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
  const { busy, pending, conflict, error, save } = useDeliveredSave(
    reference,
    snapshot.revision,
    commands,
    writable,
    onSaved,
  );
  const dirty = markdown ? body !== markdown.body : changes.size > 0;
  const locked = busy || pending !== null || !writable;
  const pageSize = 20;
  const totalPages = Math.ceil((csv?.rows.length ?? 0) / pageSize);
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
            onClick={() =>
              void save(
                markdown
                  ? markdown.bom + body.replaceAll("\n", markdown.newline)
                  : writeCsvCells(snapshot.text, csv!, changes),
              )
            }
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
