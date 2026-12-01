import { useMemo, useRef, useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import { foldOutput, parseAnsi, parseCommandOutput } from "./command-output.ts";
import styles from "./CommandOutput.module.css";

/**
 * N92: a command tool's output, readable at length: head+tail fold with the
 * exact hidden line count, safe ANSI colours, in-output search with match
 * navigation, raw-text copy, and the exit code Core appended. Failed commands
 * open around the real stderr section instead of a guessed line.
 */
export function CommandOutput({
  body,
  failed,
  readSaved,
}: {
  body: string;
  failed: boolean;
  readSaved?: (() => Promise<string | undefined>) | undefined;
}) {
  const t = useUiText();
  const [saved, setSaved] = useState<string>();
  const [loadState, setLoadState] = useState<
    "idle" | "loading" | "missing" | "error"
  >("idle");
  const output = saved ?? body;
  const parts = useMemo(() => parseCommandOutput(output), [output]);
  async function loadSaved() {
    if (!readSaved) return;
    setLoadState("loading");
    try {
      const text = await readSaved();
      if (text !== undefined) setSaved(text);
      setLoadState(text === undefined ? "missing" : "idle");
    } catch {
      setLoadState("error");
    }
  }
  const fold = useMemo(() => foldOutput(parts, failed), [parts, failed]);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const activeRef = useRef<HTMLSpanElement>(null);

  const matches = useMemo(() => {
    if (!query) return [];
    const out: number[] = [];
    let from = 0;
    while (from <= parts.text.length) {
      const at = parts.text.indexOf(query, from);
      if (at === -1) break;
      out.push(at);
      from = at + Math.max(1, query.length);
    }
    return out;
  }, [parts.text, query]);
  const searching = query.length > 0;

  const lineRanges = useMemo(() => {
    // [start, end) character range of each line, for search → line mapping.
    const ranges: [number, number][] = [];
    let at = 0;
    for (const line of parts.text.split("\n")) {
      ranges.push([at, at + line.length]);
      at += line.length + 1;
    }
    return ranges;
  }, [parts.text]);

  const matchLine = (charIndex: number) =>
    lineRanges.findIndex(
      ([start, end]) => charIndex >= start && charIndex <= end,
    );

  const jump = (direction: 1 | -1) => {
    if (!matches.length) return;
    const next = (matchIndex + direction + matches.length) % matches.length;
    setMatchIndex(next);
    const line = matchLine(matches[next]!);
    // Reveal a match hidden by the fold.
    if (line >= fold.hiddenStart && line < fold.hiddenEnd && !expanded) {
      setExpanded(true);
    }
    requestAnimationFrame(() =>
      activeRef.current?.scrollIntoView({ block: "nearest" }),
    );
  };

  const copy = () => {
    // The original tool text, no display ellipsis, no markup.
    void navigator.clipboard.writeText(parts.text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const visibleLine = (line: string, index: number) => {
    const active =
      searching &&
      matches.length > 0 &&
      matchLine(matches[matchIndex]!) === index;
    return (
      <span
        key={index}
        ref={active ? activeRef : undefined}
        className={active ? styles.activeMatch : undefined}
        data-line={index}
      >
        {parseAnsi(line).map((token, tokenIndex) =>
          token.tone ? (
            <span key={tokenIndex} data-ansi={token.tone}>
              {token.text}
            </span>
          ) : (
            token.text
          ),
        )}
        {"\n"}
      </span>
    );
  };

  const loadMessage =
    loadState === "missing"
      ? t("No saved output was found for this call.")
      : loadState === "error"
        ? t("Could not load the saved output. Try again.")
        : undefined;
  return (
    <div className={styles.root} data-command-output>
      {readSaved && saved === undefined && (
        <>
          <button
            type="button"
            disabled={loadState === "loading"}
            onClick={() => void loadSaved()}
          >
            {t("Load saved output")}
          </button>
          {loadMessage && <span role="status">{loadMessage}</span>}
        </>
      )}
      <div className={styles.toolbar}>
        {parts.exitCode !== null ? (
          <span
            className={styles.exitCode}
            data-exit={parts.exitCode}
            title={t("Exit code")}
          >
            {t("Exit code {code}", { code: String(parts.exitCode) })}
          </span>
        ) : null}
        <input
          type="search"
          className={styles.search}
          aria-label={t("Search output")}
          placeholder={t("Search output")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setMatchIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") jump(event.shiftKey ? -1 : 1);
          }}
        />
        {searching ? (
          <span className={styles.matchCount}>
            {matches.length
              ? t("{current} of {total}", {
                  current: String(matchIndex + 1),
                  total: String(matches.length),
                })
              : t("No matches")}
          </span>
        ) : null}
        <button
          type="button"
          aria-label={t("Previous match")}
          disabled={!matches.length}
          onClick={() => jump(-1)}
        >
          ↑
        </button>
        <button
          type="button"
          aria-label={t("Next match")}
          disabled={!matches.length}
          onClick={() => jump(1)}
        >
          ↓
        </button>
        <button type="button" onClick={copy}>
          {copied ? t("Copied") : t("Copy output")}
        </button>
      </div>
      <pre className={styles.output}>
        {(expanded || fold.hiddenCount === 0
          ? fold.lines
          : fold.lines.slice(0, fold.hiddenStart)
        ).map(visibleLine)}
        {!expanded && fold.hiddenCount > 0 ? (
          <button
            type="button"
            className={styles.fold}
            onClick={() => setExpanded(true)}
          >
            {t("{count} folded lines — expand all", {
              count: String(fold.hiddenCount),
            })}
          </button>
        ) : null}
        {!expanded && fold.hiddenCount > 0
          ? fold.lines
              .slice(fold.hiddenEnd)
              .map((line, offset) => visibleLine(line, fold.hiddenEnd + offset))
          : null}
      </pre>
      {expanded && fold.hiddenCount > 0 ? (
        <button
          type="button"
          className={styles.fold}
          onClick={() => setExpanded(false)}
        >
          {t("Fold output")}
        </button>
      ) : null}
    </div>
  );
}
