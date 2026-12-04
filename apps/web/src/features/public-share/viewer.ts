import { sandboxDocument } from "../artifact-preview/sandbox-document.ts";
import { sanitizeSandboxMarkup } from "../artifact-preview/sandbox-markup.ts";
import styles from "./Viewer.module.css";

// This entry runs in a recipient's browser without opening a workspace or loading
// connection preferences. The only credential it consumes comes from this link.
const chinese = navigator.language.toLowerCase().startsWith("zh");
const copy = chinese
  ? {
      loading: "正在打开分享…",
      unavailable: "此分享不可用。",
      conversation: "分享的对话",
      user: "用户",
      assistant: "助手",
      download: "下载文件",
    }
  : {
      loading: "Opening share…",
      unavailable: "This share is unavailable.",
      conversation: "Shared conversation",
      user: "User",
      assistant: "Assistant",
      download: "Download file",
    };
const page = document.querySelector("main")!;
const heading = page.querySelector("h1")!;
const content = document.getElementById("snapshot")!;
page.className = styles.page ?? "";
document.documentElement.lang = chinese ? "zh-CN" : "en";

let activeRead: AbortController | undefined;
let downloadUrl: string | undefined;

function render(value: unknown) {
  if (typeof value !== "object" || !value || !("kind" in value))
    throw new Error();
  const fragment = document.createDocumentFragment();
  let title: string;
  if (
    value.kind === "conversation" &&
    "messages" in value &&
    Array.isArray(value.messages)
  ) {
    title = copy.conversation;
    for (const message of value.messages) {
      if (
        !message ||
        (message.role !== "user" && message.role !== "assistant") ||
        typeof message.text !== "string"
      )
        throw new Error();
      const role = document.createElement("h2");
      role.textContent = message.role === "user" ? copy.user : copy.assistant;
      const text = document.createElement("p");
      text.textContent = message.text;
      fragment.append(role, text);
    }
  } else if (
    value.kind === "artifact" &&
    "filename" in value &&
    typeof value.filename === "string" &&
    value.filename.trim() &&
    "media_type" in value &&
    typeof value.media_type === "string" &&
    "content_base64" in value &&
    typeof value.content_base64 === "string"
  ) {
    const bytes = Uint8Array.from(atob(value.content_base64), (c) =>
      c.charCodeAt(0),
    );
    title = value.filename;
    if (
      value.media_type.split(";", 1)[0]?.trim().toLowerCase() === "text/html"
    ) {
      const frame = document.createElement("iframe");
      frame.title = title;
      frame.setAttribute("sandbox", "");
      frame.referrerPolicy = "no-referrer";
      frame.srcdoc = sandboxDocument(
        sanitizeSandboxMarkup(new TextDecoder().decode(bytes)),
      );
      fragment.append(frame);
    }
    const link = document.createElement("a");
    // Keep untrusted types inert even if the recipient opens the download URL.
    downloadUrl = URL.createObjectURL(
      new Blob([bytes], { type: "application/octet-stream" }),
    );
    link.href = downloadUrl;
    link.download = title.replace(/[/\\]/g, "_");
    link.textContent = copy.download;
    fragment.append(link);
  } else throw new Error();
  heading.textContent = title;
  document.title = title;
  content.replaceChildren(fragment);
}

async function openShare() {
  activeRead?.abort();
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = undefined;
  heading.textContent = "Octos";
  document.title = "Octos";
  const controller = new AbortController();
  activeRead = controller;
  const token = location.hash.slice(1);
  history.replaceState(null, "", location.pathname);
  content.textContent = copy.loading;
  try {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error();
    const response = await fetch("/api/shared/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      credentials: "omit",
      cache: "no-store",
      mode: "same-origin",
      redirect: "error",
      signal: controller.signal,
      referrerPolicy: "no-referrer",
    });
    if (
      !response.ok ||
      response.headers.get("content-type")?.split(";", 1)[0]?.trim() !==
        "application/json"
    )
      throw new Error();
    const snapshot: unknown = await response.json();
    if (!controller.signal.aborted) render(snapshot);
  } catch {
    if (!controller.signal.aborted) content.textContent = copy.unavailable;
  }
}

window.addEventListener("hashchange", () => void openShare());
window.addEventListener("pageshow", (event) => {
  if (event.persisted) void openShare();
});
void openShare();
