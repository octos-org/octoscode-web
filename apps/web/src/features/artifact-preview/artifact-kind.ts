export type ArtifactKind =
  | "pptx"
  | "xlsx"
  | "docx"
  | "designcraft"
  | "pdf"
  | "audio"
  | "video"
  | "json"
  | "yaml"
  | "csv"
  | "image"
  | "svg"
  | "html"
  | "markdown"
  | "code"
  | "text"
  | "unsupported";

const CODE_EXTENSIONS = new Set([
  "bash",
  "c",
  "cc",
  "cpp",
  "cs",
  "css",
  "diff",
  "fish",
  "go",
  "h",
  "hpp",
  "java",
  "js",
  "jsonl",
  "jsx",
  "kt",
  "kts",
  "mjs",
  "patch",
  "php",
  "py",
  "rb",
  "rs",
  "scss",
  "sh",
  "sql",
  "svelte",
  "swift",
  "toml",
  "ts",
  "tsx",
  "vue",
  "xml",
  "zsh",
]);

const IMAGE_EXTENSIONS = new Set([
  "avif",
  "bmp",
  "gif",
  "ico",
  "jpeg",
  "jpg",
  "png",
  "webp",
]);

const mediaTypes = new Map([
  ["mp3", "audio/mpeg"],
  ["wav", "audio/wav"],
  ["flac", "audio/flac"],
  ["m4a", "audio/mp4"],
  ["aac", "audio/aac"],
  ["oga", "audio/ogg"],
  ["ogg", "audio/ogg"],
  ["opus", "audio/ogg"],
  ["weba", "audio/webm"],
  ["mp4", "video/mp4"],
  ["m4v", "video/mp4"],
  ["webm", "video/webm"],
  ["ogv", "video/ogg"],
  ["mov", "video/quicktime"],
  ["mkv", "video/x-matroska"],
]);

export function mediaMime(extension: string) {
  return mediaTypes.get(extension);
}

export function isTextArtifact(kind: ArtifactKind): boolean {
  return ["markdown", "code", "text", "json", "yaml"].includes(kind);
}

export function artifactExtension(reference: string): string {
  const name = reference.split(/[\\/]/).at(-1) ?? reference;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function artifactKind(reference: string): ArtifactKind {
  const extension = artifactExtension(reference);
  if (extension === "json") return "json";
  if (extension === "yaml" || extension === "yml") return "yaml";
  const mime = mediaMime(extension);
  if (mime) return mime.startsWith("audio/") ? "audio" : "video";
  if (extension === "pptx" || extension === "ppsx") return "pptx";
  if (
    extension === "xlsx" ||
    extension === "xlsm" ||
    extension === "xls" ||
    extension === "xlsb" ||
    extension === "ods"
  )
    return "xlsx";
  if (
    extension === "docx" ||
    extension === "docm" ||
    extension === "doc" ||
    extension === "odt" ||
    extension === "rtf"
  )
    return "docx";
  if (extension === "designcraft") return "designcraft";
  if (extension === "pdf") return "pdf";
  if (extension === "csv") return "csv";
  if (IMAGE_EXTENSIONS.has(extension)) return "image";
  if (extension === "svg") return "svg";
  if (extension === "html" || extension === "htm") return "html";
  if (["md", "markdown", "mdx"].includes(extension)) return "markdown";
  if (CODE_EXTENSIONS.has(extension)) return "code";
  if (["txt", "text", "log"].includes(extension)) return "text";
  return "unsupported";
}

/** Binary and sandboxed documents use the authenticated blob API, not text RPC pages. */
export function artifactReadsBlob(reference: string): boolean {
  return !isTextArtifact(artifactKind(reference));
}
