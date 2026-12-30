import { useEffect, useState } from "react";
import {
  applyContextNotification,
  parseTokenCostUpdate,
  type ContextSnapshot,
  type RpcNotification,
} from "@octos-org/octoscode-client/protocol";

/**
 * The session's context as the server last described it. `session/status/read`
 * gives the value when the session opened; `context/*` notifications keep it
 * moving during and after turns.
 *
 * A prompt report (`context/state_reported`) is the last prompt sent, with
 * instructions and tools. Core moves the generation on with every message, so
 * a read after the reply is always newer, yet it is only the transcript and far
 * smaller. The report stands until the read shows the context was rewritten
 * (fewer items: a compaction) or the transcript alone has outgrown it.
 * Otherwise the newer generation wins, and at the same generation the
 * notification, since it came later.
 */
function pickContext(
  opened: ContextSnapshot | null | undefined,
  live: ContextSnapshot | null,
  sessionId: string | null | undefined,
): ContextSnapshot | null {
  if (!sessionId) return null;
  const seed = opened?.state.session_id === sessionId ? opened : null;
  const latest = live?.state.session_id === sessionId ? live : null;
  if (!latest) return seed;
  if (!seed) return latest;
  if (latest.reported && seed.state.generation >= latest.state.generation)
    return seed.state.item_count < latest.state.item_count ||
      seed.state.token_estimate > latest.state.token_estimate
      ? seed
      : latest;
  return latest.state.generation >= seed.state.generation ? latest : seed;
}

/** What the server has said about one session since this page connected. */
interface SessionContextFacts {
  readonly context: ContextSnapshot | null;
  /** The model's context window from the session's last usage report. */
  readonly window: number | null;
}

const NO_FACTS: SessionContextFacts = { context: null, window: null };

/** Enough for every session a person switches between; the oldest goes first. */
const REMEMBERED_SESSIONS = 32;

/**
 * Folds one notification into the per-session record. Unrelated events return
 * the same map, so they cause no render. Memory only: nothing here is stored.
 */
function rememberContext(
  known: ReadonlyMap<string, SessionContextFacts>,
  event: RpcNotification,
): ReadonlyMap<string, SessionContextFacts> {
  const usage = parseTokenCostUpdate(event);
  const sessionId =
    usage?.sessionId ??
    (event.method.startsWith("context/") &&
    typeof event.params === "object" &&
    event.params !== null &&
    "session_id" in event.params &&
    typeof event.params.session_id === "string"
      ? event.params.session_id
      : null);
  if (!sessionId) return known;
  const previous = known.get(sessionId) ?? NO_FACTS;
  const window =
    usage?.contextWindow !== undefined && usage.contextWindow > 0
      ? usage.contextWindow
      : previous.window;
  const context = usage
    ? previous.context
    : applyContextNotification(previous.context, event, sessionId);
  if (window === previous.window && context === previous.context) return known;
  const next = new Map(known);
  next.delete(sessionId);
  next.set(sessionId, { context, window });
  if (next.size > REMEMBERED_SESSIONS) next.delete(next.keys().next().value!);
  return next;
}

/**
 * The open session's context and window. Facts are kept per session for as
 * long as the page stays on one server, so leaving a session and coming back
 * shows its latest report, not the older value read when it reopened.
 */
export function useLiveContext(
  client: {
    subscribeNotifications(
      listener: (event: RpcNotification) => void,
    ): () => void;
  } | null,
  sessionId: string | null | undefined,
  opened: ContextSnapshot | null | undefined,
): { snapshot: ContextSnapshot | null; window: number | null } {
  const [known, setKnown] = useState<ReadonlyMap<string, SessionContextFacts>>(
    () => new Map(),
  );
  useEffect(() => {
    let current: ReadonlyMap<string, SessionContextFacts> = new Map();
    setKnown(current);
    if (!client) return;
    return client.subscribeNotifications((event) => {
      const next = rememberContext(current, event);
      if (next === current) return;
      current = next;
      setKnown(next);
    });
  }, [client]);
  const facts = (sessionId && known.get(sessionId)) || NO_FACTS;
  return {
    snapshot: pickContext(opened, facts.context, sessionId),
    window: sessionId ? facts.window : null,
  };
}
