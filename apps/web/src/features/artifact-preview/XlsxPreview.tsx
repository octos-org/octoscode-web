import { useEffect, useRef, useState } from "react";
import { errorMessage } from "../../shared/errors.ts";
import { CopyIcon, ExpandIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { staticAssetDirectory } from "./static-assets.ts";
import {
  PreviewWorkerClient,
  type PreviewWorkerMessage,
} from "./worker-client.ts";
import styles from "./XlsxPreview.module.css";

const SHEET_PAGE_ROWS = 100;

interface GridSheetInfo {
  name: string;
  rows: number;
  cols: number;
  formulaCount: number;
  errorCount: number;
  hidden: boolean;
  rowOffset: number;
  columnOffset: number;
}

interface GridCell {
  d: string;
  f?: string;
  k: "n" | "s" | "b" | "e";
  b?: boolean;
  a?: "l" | "c" | "r";
}

interface GridOpenMessage extends PreviewWorkerMessage {
  sheets: GridSheetInfo[];
  truncated: boolean;
}

interface GridPageMessage extends PreviewWorkerMessage {
  rows: (GridCell | null)[][];
  start: number;
  total: number;
  cols: number;
  truncated: boolean;
  rowOffset: number;
  columnOffset: number;
}

interface GridMarkdownMessage extends PreviewWorkerMessage {
  markdown: string;
}

interface SelectedCell {
  row: number;
  col: number;
  cell: GridCell | null;
}

export default function XlsxPreview({
  blob,
  name,
  activeSheet,
  onSheetChange,
  onExpand,
  fullScreen = false,
}: {
  blob: Blob;
  name: string;
  activeSheet?: number | undefined;
  onSheetChange?: ((sheet: number) => void) | undefined;
  onExpand?: (() => void) | undefined;
  fullScreen?: boolean | undefined;
}) {
  const t = useUiText();
  const clientRef = useRef<PreviewWorkerClient | undefined>(undefined);
  const [sheets, setSheets] = useState<GridSheetInfo[]>([]);
  const [sheet, setSheet] = useState(activeSheet ?? 0);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<(GridCell | null)[][]>([]);
  const [start, setStart] = useState(0);
  const [total, setTotal] = useState(0);
  const [cols, setCols] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [rowOffset, setRowOffset] = useState(0);
  const [columnOffset, setColumnOffset] = useState(0);
  const [selected, setSelected] = useState<SelectedCell | null>(null);
  const [copyState, setCopyState] = useState<"copied" | "failed" | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const initialSheetRef = useRef(activeSheet ?? 0);
  initialSheetRef.current = activeSheet ?? 0;

  const receivePage = (message: GridPageMessage) => {
    setRows(message.rows);
    setStart(message.start);
    setTotal(message.total);
    setCols(message.cols);
    setTruncated(message.truncated);
    setRowOffset(message.rowOffset ?? 0);
    setColumnOffset(message.columnOffset ?? 0);
    setSelected(null);
    setLoading(false);
  };

  useEffect(() => {
    if (typeof Worker === "undefined") {
      setError("Web Workers are unavailable in this browser.");
      setLoading(false);
      return;
    }
    let current = true;
    setLoading(true);
    setError(null);
    setCopyState(null);
    const worker = new Worker(
      new URL("worker.js", staticAssetDirectory("grid")),
      {
        type: "module",
        name: "GridCraftPreview",
      },
    );
    const client = new PreviewWorkerClient(worker);
    clientRef.current = client;

    void blob
      .arrayBuffer()
      .then((buffer) =>
        client.request<GridOpenMessage>({ type: "open", buffer, name }, [
          buffer,
        ]),
      )
      .then(
        (message) => {
          if (!current) return;
          setSheets(message.sheets);
          setTruncated(message.truncated);
          const nextSheet = Math.min(
            Math.max(0, initialSheetRef.current),
            Math.max(0, message.sheets.length - 1),
          );
          setSheet(nextSheet);
          setPage(0);
          return client.request<GridPageMessage>({
            type: "page",
            sheet: nextSheet,
            start: 0,
            limit: SHEET_PAGE_ROWS,
          });
        },
        (reason: unknown) => {
          if (current) {
            setError(errorMessage(reason));
            setLoading(false);
          }
        },
      )
      .then(
        (message) => {
          if (current && message) receivePage(message);
        },
        (reason: unknown) => {
          if (current) {
            setError(errorMessage(reason));
            setLoading(false);
          }
        },
      );

    return () => {
      current = false;
      client.destroy();
      clientRef.current = undefined;
    };
  }, [blob, name]);

  const loadPage = (nextSheet: number, nextPage: number) => {
    setLoading(true);
    setError(null);
    setSheet(nextSheet);
    setPage(nextPage);
    onSheetChange?.(nextSheet);
    void clientRef.current
      ?.request<GridPageMessage>({
        type: "page",
        sheet: nextSheet,
        start: nextPage * SHEET_PAGE_ROWS,
        limit: SHEET_PAGE_ROWS,
      })
      .then(receivePage, (reason: unknown) => {
        setError(errorMessage(reason));
        setLoading(false);
      });
  };

  const copyMarkdown = async () => {
    try {
      const response = await clientRef.current?.request<GridMarkdownMessage>({
        type: "markdown",
        sheet,
        maxRows: 500,
      });
      if (!response) return;
      await navigator.clipboard.writeText(response.markdown);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  if (error) {
    return (
      <div className={styles.message} role="alert" title={error}>
        {t(
          "This spreadsheet couldn't be previewed. Download it to open it in another app.",
        )}
      </div>
    );
  }
  if (loading && !sheets.length) {
    return (
      <div className={styles.message} role="status">
        {t("Loading preview…")}
      </div>
    );
  }

  const currentSheet = sheets[sheet];
  const pageCount = Math.max(1, Math.ceil(total / SHEET_PAGE_ROWS));
  const columns = Math.max(
    cols,
    rows.reduce((width, row) => Math.max(width, row.length), 0),
  );

  return (
    <div
      className={
        fullScreen
          ? `${styles.workbook} ${styles.workbookFullScreen}`
          : styles.workbook
      }
      aria-busy={loading}
      data-gridcraft-preview="true"
    >
      <div className={styles.toolbar}>
        <div
          className={styles.sheetTabs}
          role="tablist"
          aria-label={t("Worksheet")}
        >
          {sheets.map((entry, index) => (
            <button
              key={`${index}:${entry.name}`}
              type="button"
              role="tab"
              aria-selected={index === sheet}
              className={
                index === sheet
                  ? `${styles.sheetTab} ${styles.sheetTabActive}`
                  : styles.sheetTab
              }
              disabled={loading}
              onClick={() => loadPage(index, 0)}
            >
              <span translate="no">{entry.name}</span>
              {entry.errorCount > 0 ? (
                <span className={`${styles.badge} ${styles.errorBadge}`}>
                  {entry.errorCount}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <div className={styles.toolbarGroup}>
          {currentSheet && currentSheet.formulaCount > 0 ? (
            <span className={styles.badge}>
              {t("{count} formulas", { count: currentSheet.formulaCount })}
            </span>
          ) : null}
          <span aria-live="polite">
            {total
              ? t(
                  truncated
                    ? "Rows {first}–{last} of the first {total}"
                    : "Rows {first}–{last} of {total}",
                  {
                    first: start + 1,
                    last: Math.min(total, start + rows.length),
                    total,
                  },
                )
              : t("0 rows")}
          </span>
          <button
            type="button"
            className={styles.actionButton}
            disabled={loading || total === 0}
            onClick={() => void copyMarkdown()}
          >
            <CopyIcon size={13} />
            {copyState === "copied"
              ? t("Copied")
              : copyState === "failed"
                ? t("Copy failed")
                : t("Copy Markdown")}
          </button>
          {onExpand ? (
            <button
              type="button"
              className={`${styles.actionButton} ${styles.iconButton}`}
              aria-label={t("View {name} full screen", { name })}
              data-tip={t("Full screen")}
              data-tip-side="bottom"
              onClick={onExpand}
            >
              <ExpandIcon size={13} />
            </button>
          ) : null}
        </div>
      </div>

      {selected ? (
        <div className={styles.formulaBar} aria-live="polite">
          <span className={styles.cellAddress} translate="no">
            {`${columnName(selected.col + columnOffset)}${selected.row + 1 + rowOffset}`}
          </span>
          <span className={styles.formulaText} translate="no">
            {selected.cell?.f
              ? `${selected.cell.f}  ->  ${selected.cell.d}`
              : (selected.cell?.d ?? "")}
          </span>
        </div>
      ) : null}

      {truncated ? (
        <p className={styles.notice} role="status">
          {t(
            "This preview stops at 100,000 rows or 200 columns, so the file has more than is shown. Download it for all of it.",
          )}
        </p>
      ) : null}

      {rows.length && columns > 0 ? (
        <div
          className={
            fullScreen
              ? `${styles.tableScroll} ${styles.tableScrollFullScreen}`
              : styles.tableScroll
          }
          tabIndex={0}
          role="region"
          aria-label={t("Spreadsheet rows")}
        >
          <table>
            <thead>
              <tr>
                <th aria-label={t("Row number")} />
                {Array.from({ length: columns }, (_, index) => (
                  <th key={index} scope="col">
                    {columnName(index + columnOffset)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => {
                const absRow = start + rowIndex;
                return (
                  <tr key={absRow}>
                    <th scope="row">{absRow + 1 + rowOffset}</th>
                    {Array.from({ length: columns }, (_, column) => {
                      const entry = row[column] ?? null;
                      const isSelected =
                        selected?.row === absRow && selected?.col === column;
                      const classes = [
                        entry?.b ? styles.cellBold : "",
                        entry?.a === "r" ? styles.cellRight : "",
                        entry?.a === "c" ? styles.cellCenter : "",
                        entry?.k === "e"
                          ? styles.cellError
                          : entry?.f
                            ? styles.cellFormula
                            : "",
                        isSelected ? styles.cellSelected : "",
                      ]
                        .filter(Boolean)
                        .join(" ");
                      return (
                        <td
                          key={column}
                          className={classes || undefined}
                          title={
                            entry?.f
                              ? `${entry.f} = ${entry.d}`
                              : (entry?.d ?? "")
                          }
                          onClick={() =>
                            setSelected({
                              row: absRow,
                              col: column,
                              cell: entry,
                            })
                          }
                        >
                          {entry?.d ?? ""}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={styles.message}>{t("No previewable content.")}</div>
      )}

      {total > SHEET_PAGE_ROWS ? (
        <div className={styles.rowPages}>
          <button
            type="button"
            className={styles.actionButton}
            disabled={loading || page === 0}
            onClick={() => loadPage(sheet, page - 1)}
          >
            {t("Previous rows")}
          </button>
          <span>
            {t("Page {page} of {count}", { page: page + 1, count: pageCount })}
          </span>
          <button
            type="button"
            className={styles.actionButton}
            disabled={loading || page >= pageCount - 1}
            onClick={() => loadPage(sheet, page + 1)}
          >
            {t("Next rows")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function columnName(index: number): string {
  let value = index;
  let name = "";
  do {
    name = String.fromCharCode(65 + (value % 26)) + name;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);
  return name;
}
