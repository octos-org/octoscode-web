import { isDotWindow } from "./dot.ts";
import { loopbackOrigin } from "./pairing.ts";

/** Validate before opening a socket or remembering an address. */
export function connectionEndpointError(endpoint: string): string | null {
  if (!endpoint.trim()) return "Enter the address of your Octos server.";
  let url: URL;
  try {
    url = new URL(endpoint.trim());
  } catch {
    return "Enter a complete address, such as http://localhost:18032.";
  }
  if (!["http:", "https:", "ws:", "wss:"].includes(url.protocol)) {
    return "Use an http, https, ws, or wss address.";
  }
  if (url.username || url.password || url.search || url.hash) {
    return "Use the server address without credentials, query parameters, or a fragment. Enter your access token in its own field.";
  }
  if (
    isDotWindow &&
    (url.protocol === "ws:" || url.protocol === "http:") &&
    !loopbackOrigin(serverOrigin(endpoint))
  ) {
    return "Use HTTPS or WSS to connect to a cloud assistant.";
  }
  return null;
}

/** HTTP(S) origin corresponding to a configured HTTP(S) or WS(S) server endpoint. */
export function serverOrigin(endpoint: string): string {
  const url = new URL(endpoint);
  if (url.protocol === "ws:") url.protocol = "http:";
  if (url.protocol === "wss:") url.protocol = "https:";
  return url.origin;
}
