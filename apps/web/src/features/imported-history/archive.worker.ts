import { parseChatGptExport, type ImportedChat } from "./chatgpt.ts";

export type ArchiveReply =
  | { kind: "loaded"; count: number; skipped: number }
  | { kind: "error"; cause: "size" | "format" }
  | {
      kind: "results";
      query: string;
      count: number;
      rows: { id: string; title: string }[];
    }
  | { kind: "chat"; chat: ImportedChat };
type Request =
  | { kind: "load"; file: File }
  | { kind: "search"; query: string; limit: number }
  | { kind: "open"; id: string };

let chats = new Map<string, ImportedChat>();
let index: { id: string; title: string; text: string }[] = [];
const reply = (result: ArchiveReply) => self.postMessage(result);
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  if (data.kind === "open") {
    const chat = chats.get(data.id);
    if (chat) reply({ kind: "chat", chat });
  } else if (data.kind === "search") {
    const rows: { id: string; title: string }[] = [];
    let count = 0;
    for (const item of index) {
      if (!item.text.includes(data.query)) continue;
      count++;
      if (rows.length < data.limit)
        rows.push({ id: item.id, title: item.title });
    }
    reply({ kind: "results", query: data.query, count, rows });
  } else {
    if (data.file.size > 64 * 1024 * 1024) {
      reply({ kind: "error", cause: "size" });
      return;
    }
    try {
      const json = (await data.file.text()).replace(/^\uFEFF/, "");
      const history = parseChatGptExport(JSON.parse(json));
      chats = new Map(history.chats.map((chat) => [chat.id, chat]));
      index = history.chats.map(({ id, title, messages }) => ({
        id,
        title,
        text: [title, ...messages.map((message) => message.text)]
          .join("\n")
          .toLocaleLowerCase(),
      }));
      reply({ kind: "loaded", count: chats.size, skipped: history.skipped });
    } catch {
      reply({ kind: "error", cause: "format" });
    }
  }
};
