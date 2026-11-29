import { useEffect, useRef, useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import { PreviewWorkerClient } from "./worker-client.ts";
import { TextPreview } from "./TextPreview.tsx";
import type { SourcePage } from "./structure.worker.ts";
import styles from "./ArtifactPreview.module.css";

export default function StructuredPreview({
  text,
  format,
  partial,
}: {
  text: string;
  format: "json" | "yaml";
  partial: boolean;
}) {
  const t = useUiText();
  const client = useRef<PreviewWorkerClient | null>(null);
  const [history, setHistory] = useState([0]);
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(new Set());
  const [page, setPage] = useState<SourcePage | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState<boolean | null>(null);
  const start = history.at(-1)!;
  useEffect(() => {
    setFailed(false);
    setCopied(null);
    let worker: Worker;
    try {
      worker = new Worker(new URL("./structure.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      client.current = null;
      setFailed(true);
      return;
    }
    const reader = new PreviewWorkerClient(worker);
    client.current = reader;
    worker.postMessage({ type: "open", source: text, format });
    return () => reader.destroy();
  }, [text, format]);
  useEffect(() => {
    let current = true;
    if (!client.current) return;
    void client.current
      .request<SourcePage>({
        type: "page",
        start,
        collapsed: [...collapsed],
      })
      .then(
        (result) => {
          if (current) setPage(result);
        },
        () => {
          if (current) setFailed(true);
        },
      );
    return () => {
      current = false;
    };
  }, [start, collapsed, text, format]);
  if (failed)
    return (
      <>
        <p role="status">
          {t("Structured preview is unavailable. Showing the original text.")}
        </p>
        <TextPreview text={text} partial={partial} />
      </>
    );
  if (!page)
    return (
      <p role="status" className={styles.message}>
        {t("Loading preview…")}
      </p>
    );
  function toggle(from: number) {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(from)) next.delete(from);
      else next.add(from);
      return next;
    });
  }
  return (
    <div className={styles.reader}>
      {!partial && page.malformed && (
        <p role="status">
          {t(
            "This file contains a syntax error. The preview preserves its source.",
          )}
        </p>
      )}
      <div className={styles.tools}>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied
            ? t("Copied")
            : partial
              ? t("Copy loaded text")
              : t("Copy source")}
        </button>
        {(history.length > 1 || page.next !== null) && (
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
              disabled={page.next === null}
              onClick={() => {
                if (page.next !== null) setHistory([...history, page.next]);
              }}
            >
              {t("Next page")}
            </button>
          </>
        )}
      </div>
      {copied === false && (
        <p role="status">
          {t("Could not copy. Select the code to copy it, or try again.")}
        </p>
      )}
      <pre className={styles.source} tabIndex={0}>
        <code>
          {page.parts.map((part) => {
            if (!part.fold)
              return part.style ? (
                <span key={part.from} className={part.style}>
                  {part.text}
                </span>
              ) : (
                part.text
              );
            const open = !collapsed.has(part.from);
            const label = open ? t("Collapse section") : t("Expand section");
            return (
              <button
                key={"fold-" + part.from}
                type="button"
                className={styles.fold}
                aria-expanded={open}
                aria-label={label}
                title={label}
                onClick={() => toggle(part.from)}
              >
                {open
                  ? "▾"
                  : part.fold === "map"
                    ? "▸ {…}"
                    : part.fold === "list"
                      ? "▸ […]"
                      : "▸ …"}
              </button>
            );
          })}
        </code>
      </pre>
    </div>
  );
}
