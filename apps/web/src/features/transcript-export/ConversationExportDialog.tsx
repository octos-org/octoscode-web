import { useEffect, useId, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { downloadText } from "../../shared/download-text.ts";
import { errorMessage } from "../../shared/errors.ts";
import { useUiLanguage, useUiText } from "../preferences/ui-text.tsx";
import { attachmentName } from "../timeline/attachments.ts";
import { conversationSections } from "./conversation-markdown.ts";
import {
  readConversationMessages,
  type ConversationCopySource,
} from "./copy-conversation.ts";
import styles from "./ConversationExportDialog.module.css";

interface Transcript {
  sections: ReturnType<typeof conversationSections>;
  files: string[];
  complete: boolean;
}

function markdownLabel(label: string) {
  return label.replace(/[\r\n]+/g, " ").replace(/[\\`*_[\]<>#!|~]/g, "\\$&");
}

export default function ConversationExportDialog({
  source: { client, sessionId },
  title,
  onClose,
}: {
  source: ConversationCopySource;
  title: string;
  onClose: () => void;
}) {
  const t = useUiText();
  const lang = useUiLanguage();
  const id = useId();
  const preview = useRef<HTMLElement>(null);
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  const [error, setError] = useState("");
  const scopeNote = t(
    "This Core can export its loaded history. Earlier archived messages may be missing.",
  );
  useEffect(() => {
    let current = true;
    async function load() {
      const source = { client, sessionId };
      const full = await readConversationMessages(source, "complete_messages");
      if (!current) return;
      const messages =
        full ?? (await readConversationMessages(source, "messages"));
      if (!current) return;
      if (!messages || messages.some((row, index) => row.seq !== index)) {
        throw new Error(
          "Core returned an incomplete history. Reopen the conversation and try again.",
        );
      }
      const delivered = new Set(
        messages
          .filter((row) => row.role === "assistant")
          .flatMap((row) => row.media),
      );
      setTranscript({
        sections: conversationSections(messages),
        files: Array.from(delivered, attachmentName),
        complete: full !== undefined,
      });
    }
    load().catch((reason) => {
      if (current) setError(errorMessage(reason));
    });
    return () => {
      current = false;
    };
  }, [client, sessionId]);

  const speakerLabel = (role: "user" | "assistant") =>
    role === "user" ? t("User") : t("Assistant");
  const download = () => {
    if (!transcript) return;
    const blocks = [`# ${markdownLabel(title)}`];
    if (!transcript.complete) blocks.push(`> ${scopeNote}`);
    for (const { speaker, parts } of transcript.sections) {
      blocks.push(`## ${speakerLabel(speaker)}`, ...parts);
    }
    if (transcript.files.length) {
      blocks.push(
        `## ${t("Delivered files")}`,
        transcript.files.map((name) => `- ${markdownLabel(name)}`).join("\n"),
      );
    }
    const slug = [...title.replace(/[^\p{L}\p{N}]+/gu, "-")]
      .slice(0, 64)
      .join("")
      .replace(/^-+|-+$/g, "");
    downloadText(
      blocks.join("\n\n") + "\n",
      `octos-${slug || "conversation"}.md`,
      "text/markdown;charset=utf-8",
    );
  };
  const print = () => {
    if (!preview.current) return;
    const paper = window.open("about:blank", "_blank");
    if (!paper) {
      setError("Allow a new window to print this conversation.");
      return;
    }
    paper.opener = null;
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
      if (paper.closed) return;
      paper.focus();
      paper.print();
    };
    stylesheet.onload = stylesheet.onerror = printDocument;
    doc.body.append(doc.importNode(preview.current, true));
    doc.head.append(stylesheet);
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
      {error && <p role="alert">{t(error)}</p>}
      {!transcript && !error && (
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
