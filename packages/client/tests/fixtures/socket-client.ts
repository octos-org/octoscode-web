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
  return {
    previous,
    socket,
    client: clientOver([previous, socket], overrides),
  };
}

/** One socket opened immediately; multi-socket races use \`socketPair\`. */
export async function connectClient(overrides: Options = {}) {
  const socket = createSocket();
  const client = clientOver([socket], overrides);
  await connectSocket(client, socket);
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
  return { socket, client, errors, notifications, latest, answer, notify };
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
