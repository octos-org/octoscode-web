import { useMemo, useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./ArtifactPreview.module.css";

interface Position {
  offset: number;
  line: number;
}
const firstLine: Position = { offset: 0, line: 1 };
const DEFAULT_PAGE_SIZE = 500;
const SHOW_ALL_LINE_LIMIT = 5_000;

// Keep only the matching lines on this page, even for a file with millions of blank lines.
function pageOfLines(
  text: string,
  start: Position,
  query: string,
  limit = DEFAULT_PAGE_SIZE,
) {
  const breaks = /\r\n|\r|\n/g;
  const rows: { line: number; value: string; match: number; length: number }[] =
    [];
  const search = query
    ? new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "iu")
    : null;
  let { offset, line } = start;
  let next: Position | null = null;
  while (offset <= text.length) {
    breaks.lastIndex = offset;
    const newline = breaks.exec(text);
    const value = text.slice(offset, newline?.index ?? text.length);
    const match = search?.exec(value);
    if (!search || match) {
      if (rows.length === limit) {
        next = { line, offset };
        break;
      }
      rows.push({
        line,
        value,
        match: match?.index ?? -1,
        length: match?.[0].length ?? 0,
      });
    }
    if (!newline) break;
    offset = breaks.lastIndex;
    line++;
  }
  return { rows, next };
}

function LineContent({
  value,
  match,
  length,
}: {
  value: string;
  match: number;
  length: number;
}) {
  const t = useUiText();
  const width = 16_384;
  const [part, setPart] = useState(Math.max(0, Math.floor(match / width)));
  const from = part * width;
  const to = from + width;
  const found = match >= from && match < to;
  return (
    <>
      {found ? (
        <>
          {value.slice(from, match)}
          <mark>{value.slice(match, Math.min(to, match + length))}</mark>
          {value.slice(Math.max(from, match + length), to)}
        </>
      ) : (
        value.slice(from, to)
      )}
      {value.length > width && (
        <span className={styles.tools}>
          <button
            type="button"
            disabled={!part}
            onClick={() => setPart(part - 1)}
          >
            {t("Previous part of line")}
          </button>
          <button
            type="button"
            disabled={to >= value.length}
            onClick={() => setPart(part + 1)}
          >
            {t("Next part of line")}
          </button>
        </span>
      )}
    </>
  );
}

export function TextPreview({
  text,
  partial,
}: {
  text: string;
  partial: boolean;
}) {
  const t = useUiText();
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState<Position[]>([firstLine]);
  const [showAll, setShowAll] = useState(false);
  const start = history.at(-1)!;
  const limit = showAll ? SHOW_ALL_LINE_LIMIT : DEFAULT_PAGE_SIZE;
  const { rows, next } = useMemo(
    () => pageOfLines(text, start, query, limit),
    [text, start, query, limit],
  );
  return (
    <div className={styles.reader}>
      <div className={styles.tools}>
        <label>
          <span className={styles.srOnly}>
            {partial ? t("Search loaded lines") : t("Search file text")}
          </span>
          <input
            type="search"
            placeholder={
              partial ? t("Search loaded lines") : t("Search file text")
            }
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setHistory([firstLine]);
            }}
          />
        </label>
        {(next || history.length > 1) && (
          <>
            <button
              type="button"
              disabled={history.length === 1}
              onClick={() => setHistory(history.slice(0, -1))}
            >
              {t("Previous page")}
            </button>
            <button
              type="button"
              disabled={!next}
              onClick={() => {
                if (next) setHistory([...history, next]);
              }}
            >
              {t("Next page")}
            </button>
            {next && !showAll && (
              <button
                type="button"
                onClick={() => {
                  setHistory([firstLine]);
                  setShowAll(true);
                }}
              >
                {t("Show all")}
              </button>
            )}
          </>
        )}
      </div>
      {rows.length ? (
        <ol className={styles.lines}>
          {rows.map(({ line, value, match, length }) => (
            <li key={line} value={line}>
              <LineContent
                key={query}
                value={value}
                match={match}
                length={length}
              />
            </li>
          ))}
        </ol>
      ) : (
        <p role="status">{t("No matching lines.")}</p>
      )}
    </div>
  );
}
