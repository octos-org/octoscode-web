import { useEffect, useId, useRef, useState, type RefObject } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { downloadText } from "../../shared/download-text.ts";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { useUiLanguage, useUiText } from "../preferences/ui-text.tsx";
import type { ConversationCopySource } from "./copy-conversation.ts";
import {
  loadTranscript,
  transcriptFileName,
  transcriptMarkdown,
  type Transcript,
} from "./transcript.ts";
import styles from "./ConversationExportDialog.module.css";

export default function ConversationExportDialog({
  source: { client, sessionId },
  title,
  onClose,
  printHost,
}: {
  source: ConversationCopySource;
  title: string;
  onClose: () => void;
  printHost: RefObject<HTMLDivElement | null>;
}) {
  const t = useUiText();
  const lang = useUiLanguage();
  const id = useId();
  const preview = useRef<HTMLElement>(null);
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState(false);
  const scopeNote = t(
    "This Core can export its loaded history. Earlier archived messages may be missing.",
  );
  useEffect(() => {
    let current = true;
    setError(null);
    loadTranscript({ client, sessionId })
      .then((loaded) => {
        if (current) setTranscript(loaded);
      })
      .catch((reason) => {
        if (current) setError(reason ?? "export read failed");
      });
    return () => {
      current = false;
    };
  }, [client, sessionId, attempt]);

  const speakerLabel = (role: "user" | "assistant") =>
    role === "user" ? t("User") : t("Assistant");
  const copyMarkdown = () => {
    if (!transcript || typeof navigator === "undefined" || !navigator.clipboard)
      return;
    void navigator.clipboard
      .writeText(transcriptMarkdown(transcript, title, t))
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      });
  };
  const download = () => {
    if (!transcript) return;
    downloadText(
      transcriptMarkdown(transcript, title, t),
      transcriptFileName(title),
      "text/markdown;charset=utf-8",
    );
  };
  const print = () => {
    if (!preview.current || !printHost.current) return;
    // Android requests the print document again while its system panel is open.
    // Keep it with this session when the export dialog closes.
    const frame = document.createElement("iframe");
    printHost.current.replaceChildren(frame);
    const paper = frame.contentWindow!;
    const doc = paper.document;
    doc.documentElement.lang = lang;
    doc.title = title;
    const stylesheet = doc.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = new URL(
      `${import.meta.env.BASE_URL}conversation-print.css`,
      window.location.href,
    ).href;
    const printDocument = () => {
      if (!frame.isConnected) return;
      // Android suggests the outer page's title as the PDF filename.
      const previousTitle = document.title;
      document.title = title;
      const restored = new AbortController();
      const restoreTitle = () => {
        if (document.title === title) document.title = previousTitle;
        restored.abort();
      };
      const options = { signal: restored.signal };
      window.addEventListener("focus", restoreTitle, options);
      window.addEventListener("pointerdown", restoreTitle, options);
      window.addEventListener("keydown", restoreTitle, options);
      paper.addEventListener("pagehide", restoreTitle, options);
      paper.print();
    };
    stylesheet.onload = stylesheet.onerror = printDocument;
    doc.body.append(doc.importNode(preview.current, true));
    doc.head.append(stylesheet);
    onClose();
  };
  const hasContent =
    transcript &&
    (transcript.sections.length > 0 || transcript.files.length > 0);
  return (
    <ModalSurface
      labelledBy={id}
      backdropClassName="review-backdrop"
      dialogClassName={styles.dialog!}
      closeOnBackdrop
      onEscape={onClose}
    >
      <header className={styles.header}>
        <h2 id={id}>{t("Export conversation")}</h2>
        <button type="button" onClick={onClose}>
          {t("Close")}
        </button>
      </header>
      {error !== null ? (
        <ErrorNotice
          title={t("This conversation could not be read for export.")}
          next={t("Nothing was exported. Try again.")}
          error={error}
          onRetry={() => setAttempt((value) => value + 1)}
        />
      ) : null}
      {!transcript && error === null && (
        <p role="status">{t("Loading conversation…")}</p>
      )}
      {transcript && !hasContent && (
        <p role="status">
          {t("There are no messages or delivered files to export.")}{" "}
          {!transcript.complete && scopeNote}
        </p>
      )}
      {hasContent && transcript && (
        <>
          <div className={styles.actions}>
            <button type="button" onClick={copyMarkdown}>
              {copied ? t("Copied") : t("Copy as Markdown")}
            </button>
            <button type="button" onClick={download}>
              {t("Download Markdown")}
            </button>
            <button type="button" onClick={print}>
              {t("Print / Save PDF")}
            </button>
          </div>
          <article ref={preview} className={styles.paper}>
            <h1>{title}</h1>
            {!transcript.complete && <p>{scopeNote}</p>}
            {transcript.sections.map(({ speaker, parts }, i) => (
              <section key={i}>
                <h2>{speakerLabel(speaker)}</h2>
                {speaker === "user" ? (
                  <p data-user-message="">{parts.join("\n\n")}</p>
                ) : (
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    skipHtml
                    components={{
                      img: ({ alt }) => <>{alt}</>,
                      a: ({ children }) => <>{children}</>,
                    }}
                  >
                    {parts.join("\n\n")}
                  </ReactMarkdown>
                )}
              </section>
            ))}
            {transcript.files.length > 0 && (
              <section>
                <h2>{t("Delivered files")}</h2>
                <ul>
                  {transcript.files.map((name, i) => (
                    <li key={i}>{name}</li>
                  ))}
                </ul>
              </section>
            )}
          </article>
        </>
      )}
    </ModalSurface>
  );
}
