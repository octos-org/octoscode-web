export interface ImportedMessage {
  role: "user" | "assistant";
  text: string;
  attachment: boolean;
}

export interface ImportedChat {
  id: string;
  title: string;
  messages: ImportedMessage[];
}

export interface ImportedHistory {
  chats: ImportedChat[];
  skipped: number;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function visibleMessage(value: unknown): ImportedMessage | null {
  if (!record(value) || !record(value.author) || !record(value.content))
    return null;
  const role = value.author.role;
  const metadata = record(value.metadata) ? value.metadata : {};
  if (
    (role !== "user" && role !== "assistant") ||
    metadata.is_visually_hidden_from_conversation === true ||
    metadata.is_user_system_message === true ||
    (value.recipient != null && value.recipient !== "all") ||
    (value.channel != null && value.channel !== "final")
  )
    return null;
  const content = value.content;
  const isAsset = (part: unknown) =>
    record(part) &&
    [
      "image_asset_pointer",
      "audio_asset_pointer",
      "video_container_asset_pointer",
    ].includes(String(part.content_type));
  if (isAsset(content)) return { role, text: "", attachment: true };
  if (
    (content.content_type !== "text" &&
      content.content_type !== "multimodal_text") ||
    !Array.isArray(content.parts)
  )
    return null;
  const text = content.parts
    .filter((part): part is string => typeof part === "string")
    .join("\n");
  const attachment =
    content.parts.some(isAsset) ||
    (Array.isArray(metadata.attachments) && metadata.attachments.length > 0);
  return text.trim() || attachment ? { role, text, attachment } : null;
}

function readChat(raw: unknown): ImportedChat | null {
  if (
    !record(raw) ||
    !record(raw.mapping) ||
    typeof raw.current_node !== "string"
  )
    return null;
  const id = raw.conversation_id ?? raw.id;
  if (typeof id !== "string" || !id.trim()) return null;
  const messages: ImportedMessage[] = [];
  const seen = new Set<string>();
  let key: unknown = raw.current_node;
  while (typeof key === "string") {
    if (seen.has(key) || !Object.hasOwn(raw.mapping, key)) return null;
    seen.add(key);
    const node = raw.mapping[key];
    if (!record(node)) return null;
    const message = visibleMessage(node.message);
    if (message) messages.push(message);
    key = node.parent;
  }
  if (key !== null || !messages.length) return null;
  return {
    id,
    title: typeof raw.title === "string" ? raw.title.trim() : "",
    messages: messages.reverse(),
  };
}

export function parseChatGptExport(value: unknown): ImportedHistory {
  if (!Array.isArray(value)) throw new Error("format");
  const chats = new Map<string, ImportedChat>();
  let skipped = 0;
  for (const raw of value) {
    const chat = readChat(raw);
    if (!chat) skipped++;
    else if (!chats.has(chat.id)) chats.set(chat.id, chat);
  }
  if (!chats.size && skipped) throw new Error("format");
  return { chats: Array.from(chats.values()), skipped };
}
