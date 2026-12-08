// Kept apart from media.ts so the connect screen can use these without the
// generated Core contract.

/** The endpoint with ws: as http: and wss: as https:. */
export function httpUrl(endpoint: string): URL {
  const url = new URL(endpoint);
  if (url.protocol === "ws:") url.protocol = "http:";
  if (url.protocol === "wss:") url.protocol = "https:";
  return url;
}

/** A REST route beside the WebSocket endpoint (`/api/<route>`), without query or credentials. */
export function serverApiUrl(endpoint: string, route: string): URL {
  const url = httpUrl(endpoint);
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new Error("Server routes require HTTP or HTTPS");
  if (url.username || url.password)
    throw new Error(
      "Use the authentication field, not credentials in the server URL",
    );
  if (url.pathname === "/" || !url.pathname) url.pathname = "/api/" + route;
  else if (url.pathname.endsWith("/api/ui-protocol/ws"))
    url.pathname =
      url.pathname.slice(0, -"/api/ui-protocol/ws".length) + "/api/" + route;
  else
    throw new Error(
      "Cannot resolve server routes from this custom WebSocket path",
    );
  url.search = "";
  url.hash = "";
  return url;
}

type Server = { token?: string; fetch?: typeof fetch | undefined };

/** A REST call to the server: no cookies, redirects, referrer or cache; the token, if any, as Bearer. */
export function serverFetch(server: Server, url: URL, init: RequestInit) {
  const request: RequestInit = {
    ...init,
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    cache: "no-store",
  };
  const token = server.token?.trim();
  if (token) {
    request.headers = new Headers(init.headers);
    request.headers.set("Authorization", "Bearer " + token);
  }
  return (server.fetch ?? fetch)(url, request);
}
