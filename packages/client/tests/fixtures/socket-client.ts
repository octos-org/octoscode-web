import { vi } from "vitest";
import { OctosUiClient } from "../../src/client.ts";
import { UI_PROTOCOL_V2 } from "../../src/contract.ts";
import { makeCaps } from "./caps.ts";

type Options = Partial<ConstructorParameters<typeof OctosUiClient>[0]>;

/** A scripted WebSocket stand-in: the test sets `readyState` and calls the
 * `on*` handlers itself. Shared by the client transport tests. */
export function createSocket() {
  return {
    readyState: 0,
    onopen: null as ((event: Event) => void) | null,
    onmessage: null as ((event: MessageEvent) => void) | null,
    onerror: null as ((event: Event) => void) | null,
    onclose: null as ((event: CloseEvent) => void) | null,
    send: vi.fn(),
    close: vi.fn(),
  };
}

/** A client that takes its sockets from `sockets`, one per connect. */
export function clientOver(
  sockets: ReturnType<typeof createSocket>[],
  overrides: Options = {},
) {
  return new OctosUiClient({
    endpoint: "http://127.0.0.1:50080",
    webSocketFactory: () => sockets.shift() as unknown as WebSocket,
    ...overrides,
  });
}

export function socketPair(overrides: Options = {}) {
  const previous = createSocket();
  const socket = createSocket();
  const client = clientOver([previous, socket], overrides);
  return { previous, ...recording(client, socket) };
}

/** One socket opened immediately; multi-socket races use \`socketPair\`. */
export async function connectClient(overrides: Options = {}) {
  const socket = createSocket();
  const client = clientOver([socket], overrides);
  await connectSocket(client, socket);
  return recording(client, socket);
}

function recording(client: OctosUiClient, socket: TestSocket) {
  const errors = vi.fn();
  const notifications = vi.fn();
  client.subscribeErrors(errors);
  client.subscribeNotifications(notifications);
  const latest = () => sentFrame(socket, -1);
  function answer(result: unknown) {
    const frame = latest();
    reply(socket, frame.id, result);
    return frame;
  }
  function notify(method: string, params: unknown) {
    const frame = { jsonrpc: "2.0", method, params };
    receive(socket, frame);
    return frame;
  }
  /** Respond in order to a chain that issues the next request after decoding. */
  async function whenSent(count: number) {
    await vi.waitFor(
      () => {
        if (socket.send.mock.calls.length !== count)
          throw new Error("Waiting for request " + count);
      },
      { interval: 1 },
    );
    return latest();
  }
  return {
    socket,
    client,
    errors,
    notifications,
    latest,
    answer,
    notify,
    whenSent,
  };
}

export async function slimClient(
  features: string[] = [],
  options: Options = {},
) {
  const connection = await connectClient(options);
  connection.client.seedCapabilities({
    ...makeCaps({ features }),
    version: UI_PROTOCOL_V2,
  });
  return connection;
}

export const scope = { session_id: "s1", turn_id: "t1" };
export const textInput = (text: string) => [{ kind: "text" as const, text }];

export function turnEvent(
  session_id: string,
  turn_id: string,
  event_seq: number,
  event_type: string,
) {
  return { session_id, turn_id, event_seq, event_type, payload: {} };
}

type TestSocket = ReturnType<typeof createSocket>;
interface SentFrame {
  id: string;
  method: string;
  params: Record<string, unknown>;
}

export async function connectSocket(client: OctosUiClient, socket: TestSocket) {
  const connecting = client.connect();
  openSocket(socket);
  await connecting;
}

export function openSocket(socket: TestSocket) {
  socket.readyState = 1;
  socket.onopen?.({} as Event);
}

export function sentFrame(socket: TestSocket, index: number): SentFrame {
  return JSON.parse(String(socket.send.mock.calls.at(index)?.[0]));
}

export function sentFrames(socket: TestSocket): SentFrame[] {
  return socket.send.mock.calls.map((_, index) => sentFrame(socket, index));
}

export function receive(socket: TestSocket, frame: unknown) {
  socket.onmessage?.({ data: JSON.stringify(frame) } as MessageEvent);
}

export function reply(
  socket: TestSocket,
  id: string | undefined,
  result: unknown,
) {
  receive(socket, { jsonrpc: "2.0", id, result });
}

/** A disconnected socket can deliver each of these even after a new one opens. */
export function lateEvent(socket: TestSocket, event: string, id?: string) {
  switch (event) {
    case "message":
      receive(socket, {
        jsonrpc: "2.0",
        method: "old/notification",
        params: {},
      });
      reply(socket, id, { stale: true });
      break;
    case "close":
      socket.onclose?.({} as CloseEvent);
      break;
    case "error":
      socket.onerror?.({} as Event);
      break;
    case "open":
      socket.onopen?.({} as Event);
      break;
    default:
      throw new Error("Unknown socket event " + event);
  }
}

/** A submitted slim turn with a local id, before Core assigns its own id. */
export async function slowStart(index: number, requestTimeoutMs: number) {
  const connection = await slimClient([], { requestTimeoutMs });
  const session_id = "s" + index;
  const local = { session_id, turn_id: "client-uuid-" + index };
  const start = connection.client.startTurn({
    ...local,
    input: textInput("Briefing"),
  });
  const running = (active_turn_id: string) => ({
    session_id,
    running: true,
    active_turn_id,
  });
  return { ...connection, local, start, running };
}
