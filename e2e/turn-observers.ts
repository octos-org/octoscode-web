import { expect, type Page } from "@playwright/test";

/** Project outbound frames as they arrive; callers choose which fields to retain. */
function onSent(
  page: Page,
  observe: (frame: Pick<WireFrame, "method" | "params">) => void,
) {
  page.on("websocket", (socket) => {
    socket.on("framesent", ({ payload }) => {
      let frame: Pick<WireFrame, "method" | "params">;
      try {
        frame = JSON.parse(String(payload));
      } catch {
        return;
      }
      if (frame?.method) observe(frame);
    });
  });
}

export function observeSent(
  page: Page,
  method: string,
): () => Record<string, unknown>[] {
  const sent: Record<string, unknown>[] = [];
  onSent(page, (frame) => {
    if (frame.method === method) sent.push(frame.params!);
  });
  return () => sent.slice();
}

/** One JSON-RPC frame, tagged with the socket it used: ids restart per socket. */
export interface WireFrame {
  socket: number;
  id?: string | number;
  method?: string;
  params?: Record<string, any>;
  result?: unknown;
  error?: { code?: number; message?: string; data?: unknown };
}

/** Every JSON-RPC frame the page sends and receives. */
export function observeFrames(page: Page) {
  const sent: WireFrame[] = [];
  const received: WireFrame[] = [];
  const features: string[][] = [];
  let sockets = 0;
  page.on("websocket", (socket) => {
    const ordinal = sockets++;
    features.push(new URL(socket.url()).searchParams.getAll("ui_feature"));
    const take =
      (into: WireFrame[]) =>
      ({ payload }: { payload: string | Buffer }) => {
        try {
          into.push({ ...JSON.parse(String(payload)), socket: ordinal });
        } catch {
          // Not JSON-RPC.
        }
      };
    socket.on("framesent", take(sent));
    socket.on("framereceived", take(received));
  });
  const replyTo = (frame: WireFrame) =>
    received.find(
      (candidate) =>
        candidate.id === frame.id &&
        candidate.socket === frame.socket &&
        candidate.method === undefined,
    );
  return {
    sent,
    received,
    /** The `ui_feature` list each socket asked for, in order. */
    features,
    /** What the page sent as `method`, in order. */
    calls: (method: string) => sent.filter((frame) => frame.method === method),
    /** Notifications the page received as `method`, in order. */
    events: (method: string) =>
      received.filter((frame) => frame.method === method),
    startParams: () =>
      sent.filter((f) => f.method === "turn/start").map((f) => f.params!),
    terminals: () =>
      received
        .filter(
          (f) =>
            f.method === "projection/envelope" &&
            f.params?.payload?.type === "turn_terminal",
        )
        .map(({ params }) => ({
          sessionId: params!.session_id as string,
          turnId: params!.turn_id as string,
          outcome: params!.payload.data?.outcome as string,
        })),
    replyTo,
    /** Waits until the server has answered `frame`. */
    async settled(frame: WireFrame) {
      await expect.poll(() => replyTo(frame) !== undefined).toBe(true);
    },
  };
}
