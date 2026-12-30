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

export function requiredId(value: unknown): string {
  if (typeof value !== "string" || !value)
    throw new Error("Missing interaction identity");
  return value;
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
  const calls = (method: string) =>
    sent.filter((frame) => frame.method === method);
  const events = (method: string) =>
    received.filter((frame) => frame.method === method);
  const startParams = () => calls("turn/start").map((f) => f.params!);
  const terminals = () =>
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
      }));
  return {
    /** Every approval/respond and user_question/respond frame sent, in order. */
    responses: () =>
      sent.filter(
        (frame) =>
          frame.method === "approval/respond" ||
          frame.method === "user_question/respond",
      ),

    questionResponses: () => calls("user_question/respond"),
    nextQuestion(seen: ReadonlySet<string>) {
      const fresh = events("user_question/requested").find(
        ({ params }) =>
          typeof params?.question_id === "string" &&
          !seen.has(params.question_id),
      );
      if (!fresh) return undefined;
      const { question_id, turn_id, session_id } = fresh.params!;
      return {
        questionId: requiredId(question_id),
        turnId: requiredId(turn_id),
        sessionId: requiredId(session_id),
      };
    },
    sent,
    received,
    /** The `ui_feature` list each socket asked for, in order. */
    features,
    /** What the page sent as `method`, in order. */
    calls,
    /** Notifications the page received as `method`, in order. */
    events,
    startParams,
    terminals,
    completedPrompt(prompt: string) {
      const started = startParams().findLast(
        (p) => p.input?.[0]?.text === prompt,
      );
      return (
        !!started &&
        terminals().some(
          (t) =>
            t.sessionId === started.session_id &&
            t.turnId === started.turn_id &&
            t.outcome === "completed",
        )
      );
    },
    replyTo,
    /** Waits until the server has answered `frame`. */
    async settled(frame: WireFrame) {
      await expect.poll(() => replyTo(frame) !== undefined).toBe(true);
    },
  };
}
