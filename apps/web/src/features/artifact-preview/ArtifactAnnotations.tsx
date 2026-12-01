import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  OctosUiProtocolError,
  isRecord,
  type DeliveredTextCommands,
  type DeliveredTextSnapshot,
} from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import { attachmentName } from "../timeline/attachments.ts";
import { csvCells, markdownSource } from "./editable-text.ts";
import {
  annotationQuestion,
  applySuggestions,
  readSuggestions,
  type Anchor,
  type Annotation,
  type Suggestion,
} from "./annotation-changes.ts";
import { useDeliveredSave } from "./use-delivered-save.ts";
import styles from "./DeliveredTextEditor.module.css";

export function ArtifactAnnotations({
  reference,
  snapshot,
  commands,
  writable,
  modelBusy,
  onCancel,
  onSaved,
}: {
  reference: string;
  snapshot: DeliveredTextSnapshot;
  commands: DeliveredTextCommands;
  writable: boolean;
  modelBusy: boolean;
  onCancel: () => void;
  onSaved: (text: string, revision: string) => void;
}) {
  const t = useUiText();
  const csv = useMemo(
    () => (snapshot.format === "csv" ? csvCells(snapshot.text) : null),
    [snapshot],
  );
  const source = useMemo(
    () => (csv ? "" : markdownSource(snapshot.text)!.body),
    [csv, snapshot],
  );
  const [page, setPage] = useState(0);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [instruction, setInstruction] = useState("");
  const [notes, setNotes] = useState<Annotation[]>([]);
  const [proposed, setProposed] = useState<Suggestion[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const askingRef = useRef(false);
  const save = useDeliveredSave(
    reference,
    snapshot.revision,
    commands,
    writable,
    onSaved,
  );
  const canSuggest = useRef(false);
  useLayoutEffect(() => {
    canSuggest.current = writable && !modelBusy;
    return () => {
      canSuggest.current = false;
    };
  }, [writable, modelBusy]);
  const locked =
    modelBusy ||
    !writable ||
    stale ||
    asking ||
    save.busy ||
    !!save.pending ||
    save.conflict;
  const location = (a: Anchor) =>
    t(csv ? "Row {row}, column {column}" : "Line {row}, column {column}", {
      row: a.row,
      column: a.column,
    });
  const overlaps =
    anchor &&
    notes.some((n) =>
      csv
        ? n.start === anchor.start
        : n.start < anchor.end && anchor.start < n.end,
    );
  function selectSource(field: HTMLTextAreaElement) {
    const { selectionStart: start, selectionEnd: end } = field;
    const lines = source.slice(0, start).split("\n");
    setAnchor(
      start === end
        ? null
        : {
            start,
            end,
            original: source.slice(start, end),
            row: lines.length,
            column: [...lines[lines.length - 1]!].length + 1,
          },
    );
  }
  async function suggest() {
    if (!commands.ask || askingRef.current || locked || !notes.length) return;
    askingRef.current = true;
    setAsking(true);
    setError("");
    try {
      const current = await commands.open(reference);
      if (
        current.revision !== snapshot.revision ||
        current.format !== snapshot.format
      ) {
        setStale(true);
        return;
      }
      if (!canSuggest.current) return;
      const answer = await commands.ask(
        annotationQuestion(attachmentName(reference), notes),
      );
      const suggestions = readSuggestions(answer, notes);
      if (suggestions) setProposed(suggestions);
      else
        setError(
          t(
            "The model returned an incomplete or unusable suggestion. Your annotations are still here.",
          ),
        );
    } catch (cause) {
      const kind =
        cause instanceof OctosUiProtocolError && isRecord(cause.data)
          ? cause.data.kind
          : null;
      if (kind === "artifact_edit_conflict") setStale(true);
      else if (kind === "artifact_edit_busy")
        setError(t("The workspace is busy. Try again when the work finishes."));
      else if (
        kind === "artifact_edit_denied" ||
        kind === "artifact_not_editable"
      )
        setError(
          t(
            "Access to this original changed. Your annotations are still here.",
          ),
        );
      else
        setError(
          t("Couldn’t request suggestions. Check access and try again."),
        );
    } finally {
      askingRef.current = false;
      setAsking(false);
    }
  }
  return (
    <section
      className={`${styles.editor} ${styles.annotations}`}
      aria-label={t("Annotate")}
    >
      {!proposed ? (
        <>
          {csv ? (
            <>
              <div className={styles.tableScroll}>
                <table aria-label={t("Select a cell to annotate")}>
                  <tbody>
                    {csv.rows
                      .slice(page * 20, (page + 1) * 20)
                      .map((row, i) => (
                        <tr key={page * 20 + i}>
                          {row.map((c, j) => (
                            <td key={j}>
                              <button
                                type="button"
                                disabled={locked}
                                aria-label={t("Row {row}, column {column}", {
                                  row: page * 20 + i + 1,
                                  column: j + 1,
                                })}
                                aria-pressed={anchor?.start === c.start}
                                onClick={() =>
                                  setAnchor({
                                    ...c,
                                    original: c.value,
                                    row: page * 20 + i + 1,
                                    column: j + 1,
                                  })
                                }
                              >
                                {c.value || t("Empty cell")}
                              </button>
                            </td>
                          ))}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {csv.rows.length > 20 && (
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
                    pages: Math.ceil(csv.rows.length / 20),
                  })}
                  <button
                    type="button"
                    disabled={(page + 1) * 20 >= csv.rows.length}
                    onClick={() => setPage(page + 1)}
                  >
                    {t("Next page")}
                  </button>
                </div>
              )}
            </>
          ) : (
            <label>
              {t("Select source text to annotate")}
              <textarea
                className={styles.markdown}
                readOnly
                value={source}
                onSelect={(e) => selectSource(e.currentTarget)}
                onBlur={(e) => selectSource(e.currentTarget)}
              />
            </label>
          )}
          {anchor && <p>{location(anchor)}</p>}
          {writable && (
            <>
              <label>
                {t("Requested change")}
                <textarea
                  value={instruction}
                  maxLength={2000}
                  disabled={locked}
                  onChange={(e) => setInstruction(e.target.value)}
                />
              </label>
              {overlaps && (
                <p role="status">
                  {t("This selection already has an annotation.")}
                </p>
              )}
              <div className={styles.actions}>
                <button
                  type="button"
                  disabled={
                    locked || !anchor || !!overlaps || !instruction.trim()
                  }
                  onClick={() => {
                    if (anchor) {
                      setNotes([
                        ...notes,
                        { ...anchor, instruction: instruction.trim() },
                      ]);
                      setInstruction("");
                      setAnchor(null);
                    }
                  }}
                >
                  {t("Add annotation")}
                </button>
              </div>
            </>
          )}
        </>
      ) : null}
      {notes.length > 0 && (
        <ol className={styles.notes}>
          {notes.map((note, id) => (
            <li key={note.start}>
              <strong>{location(note)}</strong>
              <p>{note.instruction}</p>
              {proposed ? (
                <>
                  <pre>
                    {proposed[id]!.diff.map(
                      (line) =>
                        (line.type === "remove"
                          ? "− "
                          : line.type === "add"
                            ? "+ "
                            : "  ") + line.text,
                    ).join("\n")}
                  </pre>
                  {proposed[id]!.replacement === note.original ? (
                    <span>{t("No change")}</span>
                  ) : (
                    writable && (
                      <label className={styles.accept}>
                        <input
                          type="checkbox"
                          checked={selected.has(id)}
                          disabled={locked}
                          onChange={(e) => {
                            const next = new Set(selected);
                            if (e.target.checked) next.add(id);
                            else next.delete(id);
                            setSelected(next);
                          }}
                        />
                        {t("Accept change")}
                      </label>
                    )
                  )}
                </>
              ) : (
                <>
                  <blockquote>{note.original}</blockquote>
                  {writable && (
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => setNotes(notes.filter((_, i) => i !== id))}
                    >
                      {t("Remove annotation")}
                    </button>
                  )}
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      {modelBusy && (
        <p role="status">
          {t(
            "The model is working. You can review your annotations when it finishes.",
          )}
        </p>
      )}
      {!writable && (
        <p role="status">
          {t("Editing is unavailable. You can copy your draft.")}
        </p>
      )}
      {stale && (
        <p role="alert">
          {t(
            "The original changed. Your draft is still here. Copy your changes before reloading.",
          )}
        </p>
      )}
      {(error || save.error) && <p role="alert">{save.error || error}</p>}
      <div className={styles.actions}>
        {writable &&
          (proposed ? (
            <button
              type="button"
              disabled={
                modelBusy ||
                !selected.size ||
                stale ||
                save.busy ||
                save.conflict
              }
              onClick={() =>
                void save.save(
                  applySuggestions(
                    snapshot.text,
                    csv,
                    notes,
                    proposed,
                    selected,
                  ),
                )
              }
            >
              {save.pending ? t("Retry save") : t("Apply selected changes")}
            </button>
          ) : (
            <button
              type="button"
              disabled={locked || !notes.length || !!instruction.trim()}
              onClick={() => void suggest()}
            >
              {asking ? t("Requesting suggestions…") : t("Request suggestions")}
            </button>
          ))}
        <button
          type="button"
          disabled={asking || save.busy}
          onClick={() => {
            if (
              (!notes.length && !instruction.trim()) ||
              window.confirm(t("Discard this draft?"))
            )
              onCancel();
          }}
        >
          {t("Cancel")}
        </button>
      </div>
    </section>
  );
}
