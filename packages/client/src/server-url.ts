// Kept apart from media.ts so the connect screen can use these without the
// generated Core contract.

function httpUrl(endpoint: string): URL {
  const url = new URL(endpoint);
  if (url.protocol === "ws:") url.protocol = "http:";
  if (url.protocol === "wss:") url.protocol = "https:";
  return url;
}

/** HTTP(S) origin corresponding to a configured HTTP(S) or WS(S) server endpoint. */
export function serverOrigin(endpoint: string): string {
  return httpUrl(endpoint).origin;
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

/**
 * Every REST call to the server: no cookies, redirects, referrer or cache,
 * and the access token, if any, as a Bearer header. Callers map failures.
 */
export function serverFetch(
  url: URL | string,
  {
    token,
    fetch: send = globalThis.fetch,
    ...request
  }: Omit<
    RequestInit,
    "credentials" | "redirect" | "referrerPolicy" | "cache"
  > & {
    token?: string | undefined;
    fetch?: typeof fetch | undefined;
  } = {},
): Promise<Response> {
  const headers = new Headers(request.headers);
  const bearer = token?.trim();
  if (bearer) headers.set("Authorization", "Bearer " + bearer);
  return send(url, {
    ...request,
    headers,
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    cache: "no-store",
  });
}
