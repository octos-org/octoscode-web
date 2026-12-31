import { supportsMethod } from "./interaction.ts";
import { UI_PROTOCOL_V2 } from "./contract.ts";
import { CORE_UI_METHODS } from "./generated/core-contract.ts";
import type { UiProtocolCapabilities } from "./types.ts";
import { serverApiUrl, serverFetch } from "./server-url.ts";

export { serverApiUrl };

/** Exact Core FileRef shape; a local path in prompt text is not an upload. */
export interface TurnMedia {
  path: string;
  mime: string;
  size_bytes: number;
}
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/** Blob REST is retained by the AppUI contract; never send auth in a blob URL. */
export function blobApiUrl(endpoint: string, route: "upload" | "files"): URL {
  return serverApiUrl(endpoint, route);
}

/** rc11 returns one up/base64url/profile-owned-path/display-name handle per uploaded file. */
export function uploadedHandleForProfile(
  value: unknown,
  profileId: string,
): value is string {
  if (typeof value !== "string" || value.length > 16384) return false;
  const parts = value.split("/");
  if (
    parts.length !== 3 ||
    parts[0] !== "up" ||
    !parts[2] ||
    !/^[A-Za-z0-9_-]+$/.test(parts[1]!)
  )
    return false;
  try {
    const base64 = parts[1]!.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(
      Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0)),
    );
    const path = decoded.replace(/\\/g, "/").split("/");
    return (
      path.length >= 2 &&
      path[0] === profileId &&
      path.every(
        (component) =>
          component !== "" &&
          component !== "." &&
          component !== ".." &&
          !/\p{Cc}/u.test(component),
      )
    );
  } catch {
    return false;
  }
}

/** Check a v3-slim upload handle (`up/...`) without rejecting admin cross-profile uploads. */
function isSlimUploadHandle(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !value.startsWith("up/") ||
    value.length > 16384
  )
    return false;
  if (value.includes("\\") || /\p{Cc}/u.test(value)) return false;
  const parts = value.split("/");
  return (
    parts.length >= 2 &&
    parts.every((part) => part !== "" && part !== "." && part !== "..")
  );
}

export function createMediaCommands(options: {
  endpoint: string;
  token?: string;
  profileId: string;
  sessionId: string;
  capabilities: UiProtocolCapabilities;
  isSlimServer?: boolean;
  fetch?: typeof fetch;
}) {
  function headers(): Headers {
    if (!options.profileId || !options.sessionId)
      throw new Error(
        "A confirmed Profile and Session are required for attachments",
      );
    return new Headers({ "X-Profile-Id": options.profileId });
  }
  async function request(url: URL, init: RequestInit): Promise<Response> {
    let status = 0;
    try {
      const response = await serverFetch(options, url, {
        ...init,
        headers: headers(),
      });
      if (!response.ok) {
        status = response.status;
        throw new Error("Blob request failed with HTTP " + response.status);
      }
      return response;
    } catch (cause) {
      // Do not project response bodies (which may echo credentials or private paths).
      if (cause instanceof Error && cause.name === "AbortError") throw cause;
      if (status === 404) {
        throw new Error(
          "This file is no longer in the workspace (it may have been moved or removed).",
        );
      }
      throw new Error(
        "Authenticated file transfer failed; check the connection and server file permissions",
      );
    }
  }
  return {
    async upload(file: File, signal?: AbortSignal): Promise<TurnMedia> {
      if (!supportsMethod(options.capabilities, CORE_UI_METHODS.TURN_START))
        throw new Error("Turn media is unavailable on this server");
      if (!file.name || file.size > MAX_UPLOAD_BYTES)
        throw new Error("Each file must have a name and be at most 50 MiB");
      const form = new FormData();
      // One file per request preserves the handle/file mapping even for duplicate names.
      form.append("file", file, file.name);
      const response = await request(blobApiUrl(options.endpoint, "upload"), {
        method: "POST",
        body: form,
        ...(signal ? { signal } : {}),
      });
      let value: unknown;
      try {
        value = await response.json();
      } catch {
        throw new Error("Upload returned invalid JSON");
      }
      if (
        Array.isArray(value) &&
        value.length === 1 &&
        uploadedHandleForProfile(value[0], options.profileId)
      ) {
        return {
          path: value[0],
          mime: file.type || "application/octet-stream",
          size_bytes: file.size,
        };
      }
      if (
        typeof value === "object" &&
        value !== null &&
        !Array.isArray(value) &&
        isSlimUploadHandle((value as Record<string, unknown>).handle)
      ) {
        const record = value as Record<string, unknown>;
        return {
          path: record.handle as string,
          mime:
            typeof record.mime_type === "string" && record.mime_type
              ? record.mime_type
              : file.type || "application/octet-stream",
          size_bytes:
            typeof record.size_bytes === "number" &&
            Number.isSafeInteger(record.size_bytes) &&
            record.size_bytes >= 0
              ? record.size_bytes
              : file.size,
        };
      }
      throw new Error(
        "Upload returned an invalid or wrong-Profile file handle",
      );
    },
    async download(path: string, signal?: AbortSignal): Promise<Blob> {
      if (
        !supportsMethod(
          options.capabilities,
          CORE_UI_METHODS.SESSION_FILES_LIST,
        )
      )
        throw new Error("Session files are unavailable on this server");
      if (!path || path.length > 16384 || /\p{Cc}/u.test(path))
        throw new Error("Invalid file reference");
      const url = blobApiUrl(options.endpoint, "files");
      const isSlim =
        Boolean(options.isSlimServer) ||
        options.capabilities.version.protocol === UI_PROTOCOL_V2.protocol;
      if (isSlim) {
        if (path.startsWith("up/")) {
          url.searchParams.set("handle", path);
        } else {
          url.searchParams.set("session_id", options.sessionId);
          url.searchParams.set("path", path);
        }
      } else {
        url.searchParams.set("path", path);
        url.searchParams.set("session", options.sessionId);
      }
      const response = await request(url, {
        method: "GET",
        ...(signal ? { signal } : {}),
      });
      return response.blob();
    },
  };
}
