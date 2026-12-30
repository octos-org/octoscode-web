import { createServer } from "node:http";
import { once } from "node:events";
import { type Page, type WebSocketRoute } from "@playwright/test";

/** Either end of a routed WebSocket (`page.routeWebSocket`). */
type Sender = Pick<WebSocketRoute, "send">;
type RequestId = string | number;

/** Answers JSON-RPC request `id` with `result`. */
export function sendResult(socket: Sender, id: RequestId, result: unknown) {
  socket.send(JSON.stringify({ jsonrpc: "2.0", id, result }));
}

/** Refuses JSON-RPC request `id` with `error`. */
export function sendError(
  socket: Sender,
  id: RequestId,
  error: { code: number; message: string; data?: unknown },
) {
  socket.send(JSON.stringify({ jsonrpc: "2.0", id, error }));
}

/** Accept a routed turn and emit projections with distinct thread and session counters. */
export function acceptStream(
  socket: Sender,
  request: WireRequest,
  thread_id: string,
  cursor: number,
) {
  sendResult(socket, request.id, { accepted: true });
  const { session_id, turn_id } = request.params;
  let seq = 0;
  return (type: string, data: unknown) => {
    seq += 1;
    socket.send(
      JSON.stringify({
        jsonrpc: "2.0",
        method: "projection/envelope",
        params: {
          session_id,
          turn_id,
          thread_id,
          seq,
          cursor: { stream: session_id, seq: cursor + seq },
          payload: { type, data },
        },
      }),
    );
  };
}

/** Add the same advertised operations to the handshake and session/open replies. */
export function advertiseOperations(
  result:
    | {
        capabilities?: WireCapabilities;
        opened?: { capabilities?: WireCapabilities };
      }
    | undefined,
  methods: readonly string[],
  features: readonly string[] = [],
) {
  for (const caps of [result?.capabilities, result?.opened?.capabilities]) {
    if (!caps) continue;
    caps.supported_methods = [
      ...new Set([...caps.supported_methods, ...methods]),
    ];
    if (features.length)
      caps.supported_features = [
        ...new Set([...(caps.supported_features ?? []), ...features]),
      ];
  }
}
interface WireCapabilities {
  supported_methods: string[];
  supported_features?: string[];
}

/** A request the page sent. */
export interface WireRequest {
  id: string | number;
  method?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- as sent
  params: any;
}

/**
 * Routes the page's protocol socket to the fixture through `onRequest`, which
 * sees each request first, with the page end of the route to answer it on.
 * Returning true keeps that request from the fixture.
 */
export function interceptRequests(
  page: Page,
  onRequest?: (request: WireRequest, socket: WebSocketRoute) => boolean | void,
  editReply?: (
    frame: {
      id?: RequestId;
      method?: string;
      params?: any;
      result?: any;
      error?: unknown;
    },
    request?: WireRequest,
  ) => void,
  url: Parameters<Page["routeWebSocket"]>[0] = "**/api/ui-protocol/ws**",
): Promise<void> {
  return page.routeWebSocket(url, (socket) => {
    const server = socket.connectToServer();
    const pending = new Map<RequestId, WireRequest>();
    socket.onMessage((message) => {
      const request = JSON.parse(String(message)) as WireRequest;
      if (onRequest?.(request, socket)) return;
      if (editReply && request.id != null) pending.set(request.id, request);
      server.send(message);
    });
    if (editReply)
      server.onMessage((message) => {
        const frame = JSON.parse(String(message));
        const request = pending.get(frame.id);
        pending.delete(frame.id);
        editReply(frame, request);
        socket.send(JSON.stringify(frame));
      });
  });
}

export async function handoffReceiver(token: string) {
  // A real loopback receiver, not a route that suppresses credential traffic.
  let receivedToken = false;
  const receiver = createServer((_, response) => response.writeHead(404).end());
  receiver.on("upgrade", (request, socket) => {
    const url = new URL(request.url!, "http://receiver.test");
    receivedToken ||= url.searchParams.get("token") === token;
    socket.destroy();
  });
  receiver.listen(0, "127.0.0.1");
  await once(receiver, "listening");
  const address = receiver.address();
  if (!address || typeof address === "string")
    throw new Error("No receiver port");

  return {
    endpoint: "http://127.0.0.1:" + address.port,
    receivedToken: () => receivedToken,
    async close() {
      receiver.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        receiver.close((error) => (error ? reject(error) : resolve())),
      );
    },
  };
}
