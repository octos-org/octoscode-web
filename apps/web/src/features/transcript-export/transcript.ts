import { completeMessageCount } from "@octos-org/octospace-client/protocol";
import type { UiText } from "../preferences/ui-text.tsx";
import { attachmentName } from "../timeline/attachments.ts";
import { conversationSections } from "./conversation-markdown.ts";
import {
  readConversationHistory,
  type ConversationCopySource,
} from "./copy-conversation.ts";

/** What N35 exports: chat sections and delivered files, from Core's history. */
export interface Transcript {
  sections: ReturnType<typeof conversationSections>;
  files: string[];
  complete: boolean;
}

export async function loadTranscript(
  source: Pick<ConversationCopySource, "client" | "sessionId">,
): Promise<Transcript> {
  const full = await readConversationHistory(source, "complete_messages");
  const history = full.messages
    ? full
    : await readConversationHistory(source, "messages");
  const { messages } = history;
  if (!messages || completeMessageCount(history) === null) {
    throw new Error(
      "Core returned an incomplete history. Reopen the conversation and try again.",
    );
  }
  const delivered = new Set(
    messages
      .filter((row) => row.role === "assistant")
      .flatMap((row) => row.media),
  );
  return {
    sections: conversationSections(messages),
    files: Array.from(delivered, attachmentName),
    complete: full.messages !== undefined,
  };
}

function markdownLabel(label: string) {
  return label.replace(/[\r\n]+/g, " ").replace(/[\\`*_[\]<>#!|~]/g, "\\$&");
}

/** The Markdown file Export conversation downloads. */
export function transcriptMarkdown(
  transcript: Transcript,
  title: string,
  t: UiText,
): string {
  const blocks = [`# ${markdownLabel(title)}`];
  if (!transcript.complete)
    blocks.push(
      `> ${t("This Core can export its loaded history. Earlier archived messages may be missing.")}`,
    );
  for (const { speaker, parts } of transcript.sections) {
    blocks.push(
      `## ${speaker === "user" ? t("User") : t("Assistant")}`,
      ...parts,
    );
  }
  if (transcript.files.length) {
    blocks.push(
      `## ${t("Delivered files")}`,
      transcript.files.map((name) => `- ${markdownLabel(name)}`).join("\n"),
    );
  }
  return blocks.join("\n\n") + "\n";
}

export function transcriptFileName(title: string) {
  const slug = [...title.replace(/[^\p{L}\p{N}]+/gu, "-")]
    .slice(0, 64)
    .join("")
    .replace(/^-+|-+$/g, "");
  return `octos-${slug || "conversation"}.md`;
}
