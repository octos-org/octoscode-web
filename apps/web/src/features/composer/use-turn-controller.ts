import { errorMessage } from "../../shared/errors.ts";
import { randomUUID } from "../../shared/uuid.ts";
import {
  CORE_UI_METHODS,
  isProtocolUuid,
  isSteerTurnId,
  OctosUiProtocolError,
  type OctosUiClient,
  type SessionHydrateResult,
  type TurnMedia,
} from "@octos-org/octoscode-client/protocol";
import type { TurnLifecycleState } from "@octos-org/octoscode-client";
import type { ReviewStartResult } from "@octos-org/octoscode-client/history";
import type { TurnSteerResult } from "@octos-org/octoscode-client/steer";
import type { RpcNotification } from "@octos-org/octoscode-client/protocol";
import { notificationMatchesSessionScope } from "../session/scope.ts";
import { STEERING_ACCEPTED } from "../timeline/entry-model.ts";
import {
  addOptimisticUser,
  addSystemMessage,
  notificationTurnId,
  settleTimelineTurn,
  type TimelineEntry,
} from "../timeline/model.ts";
import {
  PromptTurnQueue,
  type PromptTurn,
  type PromptTurnQueueSnapshot,
} from "./turn-queue.ts";
import { RequestAuthorityGate } from "../async/request-authority.ts";
import { turnCollisionFrom } from "./turn-collision.ts";
import { failureFacts } from "../error/failure.ts";

export interface TurnControllerDependencies {
  client: () => OctosUiClient | null;
  sessionId: () => string;
  canEnqueue: () => boolean;
  canStart: () => boolean;
  canInterrupt: () => boolean;
  /**
   * Whether the Session advertises the targeted `turn/state/get` lifecycle
   * lookup. Absent or false holds an unresolved turn as "unavailable".
   */
  canGetTurnState?: () => boolean;
  /** A lifecycle lookup proved the turn terminal (settle its interactions). */
  onRecoveredTerminal?: (turnId: string) => void;
  setTimeline: (
    update: TimelineEntry[] | ((previous: TimelineEntry[]) => TimelineEntry[]),
  ) => void;
  setConnectionError: (message: string) => void;
  onDispatchState?: (event: TurnDispatchStateEvent) => void;
  /** Tab-local display provenance, independent of transport ownership. */
  onTurnSent?: (turnId: string) => void;
  /** Null when this tab cannot read its receipts, so it cannot tell. */
  wasTurnSentHere?: (turnId: string) => boolean | null;
  /**
   * Fires when a user-interrupted turn's prompt comes back, on THAT turn's own
   * terminal. `sessionId` is the turn's OWNING session (not necessarily the one
   * on screen), so the caller can route the prompt into the owning Session's
   * composer or saved draft — mirroring the TUI's per-session
   * `pending_interrupt_restores`. Never fires for a forgotten or superseded turn.
   */
  onInterruptPromptRestore?: (
    prompt: string,
    sessionId: string,
    media: readonly TurnMedia[],
  ) => void;
  /**
   * The Session's current reasoning selection. Read at ENQUEUE time and stored
   * on the PromptTurn, because rc11 clears the persisted value on any turn
   * that omits it.
   */
  reasoningEffort?: () => string | undefined;
  /** Read at admission, before another session or mode can become active. */
  notebookGrounding?: () => PromptTurn["grounding"] | null;
  /** Root resolves scoped public commands, fencing full record authority across awaits. */
  startReview?: (
    request: NativeReviewStartRequest,
  ) => Promise<ReviewStartResult>;
  steer?: (request: NativeSteerRequest) => Promise<TurnSteerResult>;
  followUp?: (request: NativeFollowUpRequest) => Promise<{
    turn_id: string;
    queued: boolean;
  }>;
  /** Resolve live server support before entering asynchronous steer dispatch. */
  canSteer?: () => boolean;
  canSteerActiveOnly?: () => boolean;
  canFollowUp?: () => boolean;
  /**
   * A turn refused by handback or a collision never started, so the queue's
   * copy is the ONLY remaining one. Park the turn
   * back on the OWNING record (resolved by session id) so the composer shows it
   * again instead of silently eating the message. Never overwrites a pending
   * restore.
   */
  onTurnNotSentRestore?: (turn: PromptTurn, sessionId: string) => void;
}

interface NativeSteerRequest {
  readonly client: OctosUiClient;
  readonly sessionId: string;
  readonly expectedTurnId: string;
  readonly text: string;
  isCurrent(): boolean;
  markSent(): void;
}

interface NativeFollowUpRequest {
  readonly client: OctosUiClient;
  readonly sessionId: string;
  readonly expectedTurnId: string;
  readonly text: string;
  isCurrent(): boolean;
}

interface NativeReviewStartRequest {
  readonly client: OctosUiClient;
  readonly sessionId: string;
  readonly turnId: string;
  readonly prompt?: string;
  isCurrent(): boolean;
  /** Call exactly once, immediately before invoking typed commands.startReview. */
  markSent(): void;
}

export interface TurnDispatchStateEvent {
  state: "dispatching" | "accepted" | "rejected" | "cancelled";
  client: OctosUiClient;
  sessionId: string;
  turnId: string;
}

export interface TurnRecoveryState {
  turnId: string;
  phase: "checking" | "unknown" | "unavailable" | "error";
  message?: string;
  /** Octos acknowledged this start, so its text is never offered again (N79). */
  acknowledged?: boolean;
}

export interface QueueBackedTurnController {
  queueSnapshot: () => PromptTurnQueueSnapshot;
  /**
   * The active turn whose outcome hydrate could not prove. While set, new
   * admission, dispatch and interrupt are held until a lifecycle lookup (or a
   * terminal) resolves it; the turn is never resent.
   */
  readonly turnRecovery: TurnRecoveryState | null;
  turnRecoveryNow: () => TurnRecoveryState | null;
  retryTurnRecovery: () => Promise<void>;
  /** Release the local wait without claiming a terminal or resending. */
  continueWithoutTurn: () => void;
  dispatchingTurnIdNow: () => string | null;
  interruptingTurnIdNow: () => string | null;
  interruptibleNow: () => boolean;
  snapshot: () => PromptTurnQueueSnapshot;
  /**
   * The active turn only after `turn/start` or `review/start` is accepted by Core.
   * Optimistic/in-flight starts cannot be detached because a rejected RPC
   * would otherwise leave an owner socket parked without a terminal event.
   */
  backgroundHandoffTurn: () => {
    turnId: string;
    state: "running" | "waiting" | "completed" | "failed";
  } | null;
  activeTurnOwnership: () =>
    "none" | "dispatching" | "local-owner" | "observed";
  reset: () => void;
  enqueuePrompt: (text: string) => boolean;
  /** Remove a not-yet-dispatched queued prompt; the active turn stays. */
  cancelQueuedPrompt: (turnId: string) => boolean;
  /** Admit an immutable turn with the caller's native UUID. */
  enqueueTurn: (turn: PromptTurn) => boolean;
  /** Explicit user submission only; peer/gather submissions keep enqueueTurn FIFO. */
  submitTurn: (turn: PromptTurn) => boolean;
  canSteerQueued: (turn: PromptTurn) => boolean;
  steerQueued: (turnId: string, expectedTurnId: string) => boolean;
  canFollowUpQueued: (turn: PromptTurn) => boolean;
  followUpQueued: (turnId: string, expectedTurnId: string) => boolean;
  setSteeringEnabled: (enabled: boolean) => void;
  steeringEnabled: () => boolean;
  steerUnknown: () => boolean;
  canSteerText: (reasoningEffort: PromptTurn["reasoningEffort"]) => boolean;
  /**
   * Observe every admitted notification for this Session: returned steering
   * inputs, and server-side turn activity, which proves an unacknowledged
   * `turn/start` was accepted (see `confirmTurnAccepted`).
   */
  observeSteerDropped: (notification: RpcNotification) => void;
  /** Retry only a never-sent queue head after the record becomes ready. */
  resumePendingTurn: () => void;
  /** Issue #217: explicit user click clears the outcome-unknown latch and
   * re-dispatches the queue head. Returns false when not latched. */
  retrySteerDelivery: () => boolean;
  /** Invalidate old RPC completions without dropping any queued turns. */
  suspendTransport: () => void;
  interrupt: () => Promise<void>;
  canSendPendingNow: () => boolean;
  sendPendingNow: () => Promise<void>;
  reconcileFromHydrate: (
    hydrated: SessionHydrateResult,
    preserveTransportOwnership?: boolean,
  ) => PromptTurn | null;
  clearTransportOwnership: () => void;
  /** Keep an accepted local owner's handoff state aligned with interactions. */
  setAcceptedOwnerInteraction: (waiting: boolean, turnId?: string) => boolean;
  restoreTransportOwnership: (turn: {
    turnId: string;
    state: "running" | "waiting" | "completed" | "failed";
  }) => boolean;
  /**
   * Promote an unacknowledged dispatch once server-side activity for the
   * turn proves Core accepted it (the start RPC may have timed out while
   * the turn is live). No-op without a matching dispatch lease.
   */
  confirmTurnAccepted: (turnId: string) => boolean;
  startTurn: (turn: PromptTurn) => Promise<void>;
  settleTurn: (turnId: string, outcome?: "completed" | "failed") => void;
}

/** One executable controller for one persistent Session queue. */
export function createQueueBackedTurnController(options: {
  /**
   * Record-scoped dependencies. Async requests capture their originating
   * client and Session and recheck that authority at completion.
   */
  dependenciesRef: { current: TurnControllerDependencies };
  /**
   * The persistent record's queue. Captured once: selection never rebinds an
   * existing executable controller to a different Session's queue.
   */
  queueRef: { current: PromptTurnQueue };
  /** Publish queue and ownership changes to record subscribers. */
  sync?: () => void;
  setDispatchingTurnId?: (turnId: string | null) => void;
  setInterruptingTurnId?: (turnId: string | null) => void;
}): QueueBackedTurnController {
  const startRequests = new RequestAuthorityGate<OctosUiClient>();
  const interruptRequests = new RequestAuthorityGate<OctosUiClient>();
  const recoveryRequests = new RequestAuthorityGate<OctosUiClient>();
  const dependenciesRef = options.dependenciesRef;
  const queue = options.queueRef.current;
  const queueOf = () => queue;
  const sync = options.sync ?? (() => undefined);
  const setDispatchingTurnId =
    options.setDispatchingTurnId ?? (() => undefined);
  const setInterruptingTurnId =
    options.setInterruptingTurnId ?? (() => undefined);
  let locallyStartedTurn: {
    client: OctosUiClient;
    sessionId: string;
    turnId: string;
  } | null = null;
  let acceptedOwner: {
    client: OctosUiClient;
    sessionId: string;
    turnId: string;
    state: "running" | "waiting" | "completed" | "failed";
  } | null = null;
  let interruptingTurnId: string | null = null;
  let dispatchingTurnId: string | null = null;
  let recovery: TurnRecoveryState | null = null;
  /** Hydrate's server foreground turn; local FIFO never advances over it. */
  let hydratedActiveTurn: {
    turnId: string;
    state: "active" | "interrupting";
  } | null = null;
  /** The start whose RPC timed out: unknown outcome until evidence arrives. */
  let timedOutStartTurnId: string | null = null;
  // Absence from hydrate cannot prove an RPC was rejected. Retain attempted
  // IDs across suspension, so an ambiguous accepted start is never replayed.
  const attemptedTurns = new Set<string>();
  const acknowledgedTurns = new Set<string>();
  // Review loading and control handback happen before a turn crosses the wire.
  let preflightTurnId: string | null = null;
  let steeringEnabled = true;
  let steerEpoch = 0;
  let steerInFlight = false;
  let steerUnknown = false;
  const terminalReceipts = new Set<string>();
  const steerAdmittedIds = new Set<string>();
  const retainedSteers: Array<{
    turn: PromptTurn;
    ownerTurnId: string;
    sent: boolean;
    returned: boolean;
    accepted: boolean;
  }> = [];

  const publishRecovery = (value: TurnRecoveryState | null) => {
    recovery =
      value && acknowledgedTurns.has(value.turnId)
        ? { ...value, acknowledged: true }
        : value;
    sync();
  };
  const clearRecovery = () => {
    recoveryRequests.invalidate();
    if (recovery) publishRecovery(null);
  };

  const reset = () => {
    clearRecovery();
    hydratedActiveTurn = null;
    timedOutStartTurnId = null;
    steerEpoch++;
    steerInFlight = false;
    steerUnknown = false;
    retainedSteers.length = 0;
    terminalReceipts.clear();
    steerAdmittedIds.clear();
    startRequests.invalidate();
    interruptRequests.invalidate();
    queueOf().clear();
    attemptedTurns.clear();
    acknowledgedTurns.clear();
    preflightTurnId = null;
    locallyStartedTurn = null;
    acceptedOwner = null;
    dispatchingTurnId = null;
    setDispatchingTurnId(null);
    interruptingTurnId = null;
    setInterruptingTurnId(null);
    sync();
  };

  const startTurn = async (turn: PromptTurn) => {
    const currentDependencies = dependenciesRef.current;
    const client = currentDependencies.client();
    const sessionId = currentDependencies.sessionId();
    const queued = queueOf().snapshot().active;
    // A turn held by lifecycle recovery or blocked admission stays unsent (not
    // attempted); reconcile or the record's ready drain dispatches it later.
    if (
      !client ||
      !sessionId ||
      recovery ||
      !currentDependencies.canStart() ||
      steerInFlight ||
      steerUnknown ||
      queued?.turnId !== turn.turnId ||
      attemptedTurns.has(turn.turnId)
    )
      return;
    // Dispatch the queue's owned copy, never the caller's mutable object.
    turn = queued;
    attemptedTurns.add(turn.turnId);
    preflightTurnId = turn.turnId;
    locallyStartedTurn = { client, sessionId, turnId: turn.turnId };
    dispatchingTurnId = turn.turnId;
    setDispatchingTurnId(turn.turnId);
    currentDependencies.onDispatchState?.({
      state: "dispatching",
      client,
      sessionId,
      turnId: turn.turnId,
    });
    const request = startRequests.begin(client, sessionId);
    let reviewSent = false;
    let reviewRejected = false;
    currentDependencies.setTimeline((current) =>
      turn.kind === "review"
        ? addSystemMessage(
            current,
            `review-request:${turn.turnId}`,
            "Native code review",
            turn.text || "Review requested for current project changes.",
          )
        : addOptimisticUser(current, turn.turnId, turn.text, turn.media),
    );
    try {
      if (turn.kind === "review") {
        if (!currentDependencies.startReview)
          throw new Error("Native review is unavailable for this Session.");
        const result = await currentDependencies.startReview({
          client,
          sessionId,
          turnId: turn.turnId,
          ...(turn.text ? { prompt: turn.text } : {}),
          isCurrent: requestIsCurrent,
          markSent() {
            if (reviewSent) throw new Error("Native review was already sent.");
            if (!requestIsCurrent() || !dependenciesRef.current.canStart())
              throw new Error(
                "Native review authority changed before dispatch.",
              );
            dependenciesRef.current.onTurnSent?.(turn.turnId);
            reviewSent = true;
            preflightTurnId = null;
          },
        });
        if (!requestIsCurrent()) return;
        if (
          result.session_id !== sessionId ||
          result.turn_id !== turn.turnId ||
          result.workflow !== "code_review" ||
          result.backend !== "native"
        )
          throw new Error("Native review returned another turn or workflow.");
        if (!result.accepted) {
          reviewRejected = true;
          throw new Error("The server did not accept native review.");
        }
      } else {
        preflightTurnId = null;
        dependenciesRef.current.onTurnSent?.(turn.turnId);
        const { grounding } = turn;
        await client.startTurn({
          session_id: sessionId,
          turn_id: turn.turnId,
          input: [{ kind: "text", text: turn.text }],
          // rc11 clears the persisted reasoning selection when a turn omits it,
          // so every dispatched turn re-sends the value captured at enqueue time.
          ...(turn.reasoningEffort
            ? { reasoning_effort: turn.reasoningEffort }
            : {}),
          ...(turn.media?.length
            ? { media: turn.media.map((media) => ({ ...media })) }
            : {}),
          ...(grounding
            ? {
                grounding_mode: grounding.groundingMode,
                source_ids: grounding.sourceIds,
              }
            : {}),
        });
      }
      if (requestIsCurrent()) {
        acceptLocalDispatch(turn.turnId, "running");
      }
    } catch (reason) {
      if (!requestIsCurrent()) return;
      if (turn.kind !== "review" && !(reason instanceof OctosUiProtocolError)) {
        // Server-side activity may already have promoted the dispatch while
        // the ACK was still missing; then the timeout says nothing new.
        if (locallyStartedTurn?.turnId !== turn.turnId) return;
        // Missing ACKs and transport failures cannot prove rejection. Keep
        // the turn and FIFO until explicit lifecycle evidence arrives, and
        // expose lifecycle recovery so the user is never trapped on Starting…
        timedOutStartTurnId = turn.turnId;
        dependenciesRef.current.setTimeline((current) =>
          addSystemMessage(
            current,
            `send-timeout:${turn.turnId}`,
            isRequestTimeout(reason)
              ? "Turn start timed out"
              : "Turn start unconfirmed",
            "The server did not acknowledge the turn. It may still be running — do not resubmit; check its status after reconnecting.",
            "error",
            failureFacts(reason, { turnId: turn.turnId }),
          ),
        );
        publishRecovery({
          turnId: turn.turnId,
          phase: dependenciesRef.current.canGetTurnState?.()
            ? "unknown"
            : "unavailable",
          message: errorMessage(reason),
        });
        return;
      }
      if (
        turn.kind === "review" &&
        reviewSent &&
        !reviewRejected &&
        !(reason instanceof OctosUiProtocolError)
      ) {
        // A timeout/invalid ACK does not prove rejection. Keep the actual queue
        // head and attempted UUID until canonical hydrate or a terminal settles
        // it; advancing here could run ordinary prompts over an active review.
        dependenciesRef.current.setTimeline((current) =>
          addSystemMessage(
            current,
            `review-uncertain:${turn.turnId}`,
            "Native review outcome unknown",
            "The request may have started. Wait for Session recovery; it will not be sent again.",
            "error",
            failureFacts(reason, { turnId: turn.turnId }),
          ),
        );
        sync();
        return;
      }
      const collision =
        turn.kind === "review" ? null : turnCollisionFrom(reason);
      if (collision) {
        // Another attached client (a terminal, a second tab) holds the
        // session's only turn slot. That is an ordinary busy signal, not a
        // rejected turn: the prompt goes back to the composer instead of being
        // reported as failed and discarded.
        retireLocalDispatch(turn.turnId, "rejected");
        startRequests.invalidate();
        const transition = queueOf().settle(turn.turnId);
        // Core can send the occupier's terminal before replying to our start.
        // Never re-adopt that completed turn or wait for its terminal twice.
        const occupied = !terminalReceipts.has(collision.turnId);
        if (occupied) {
          attemptedTurns.add(collision.turnId);
          queueOf().restoreActive(observedTurn(collision.turnId), true);
        }
        dependenciesRef.current.onTurnNotSentRestore?.(turn, sessionId);
        dependenciesRef.current.setTimeline((current) =>
          addSystemMessage(
            current,
            `send-busy:${turn.turnId}`,
            "Session busy",
            "A turn was already running, so this message was not sent. It was kept for retry and will return when the composer is empty. Send it again when the running turn finishes, or Stop that turn to take over.",
            "info",
          ),
        );
        sync();
        if (!occupied && transition.next) void startTurn(transition.next);
        return;
      }
      retireLocalDispatch(turn.turnId, "rejected");
      if (turn.kind !== "review")
        dependenciesRef.current.onTurnNotSentRestore?.(turn, sessionId);
      dependenciesRef.current.setTimeline((current) =>
        addSystemMessage(
          current,
          `send-error:${turn.turnId}`,
          turn.kind === "review" ? "Native review rejected" : "Turn rejected",
          // N90: what it means here; the server's own reason is in the details.
          turn.kind === "review"
            ? "Octos did not start the review, so nothing ran. Its reason is under Technical details."
            : "Octos did not accept this message, so nothing ran. Your text was kept; its reason is under Technical details.",
          "error",
          failureFacts(reason, { turnId: turn.turnId }),
        ),
      );
      settleTurn(turn.turnId, "failed");
    } finally {
      startRequests.finish(request);
    }

    function requestIsCurrent(): boolean {
      const latest = dependenciesRef.current;
      return (
        startRequests.isCurrent(request, latest.client(), latest.sessionId()) &&
        queueOf().snapshot().active?.turnId === turn.turnId
      );
    }
  };

  const settleTurn = (
    turnId: string,
    outcome: "completed" | "failed" = "completed",
  ) => {
    if (recovery?.turnId === turnId) clearRecovery();
    if (hydratedActiveTurn?.turnId === turnId) hydratedActiveTurn = null;
    if (timedOutStartTurnId === turnId) timedOutStartTurnId = null;
    terminalReceipts.add(turnId);
    if (terminalReceipts.size > 256)
      terminalReceipts.delete(terminalReceipts.values().next().value!);
    // Core returns undrained inputs BEFORE terminal. Remaining acknowledged
    // steers were consumed. An in-flight receipt is still needed for fallback.
    if (!steerInFlight) {
      for (let index = retainedSteers.length - 1; index >= 0; index--) {
        const entry = retainedSteers[index]!;
        if (entry.ownerTurnId !== turnId) continue;
        // Confirmed-consumed steers were already reported as "Steering
        // accepted" and are silently consumed here. A sent steer with no
        // drop receipt was INCONCLUSIVE (may or may not have reached the
        // model) — tell the user instead of silently splicing it out,
        // mirroring the suspend path (security audit v10 P3). Its own id
        // namespace avoids upserting the acceptance entry.
        if (entry.sent && !entry.returned && !entry.accepted && !steerUnknown) {
          dependenciesRef.current.setTimeline((current) =>
            addSystemMessage(
              current,
              `steer-inconclusive:${turnId}:${index}`,
              "Steering delivery not confirmed",
              "The turn finished without confirming delivery. Check the final response before deciding whether to send this text again; it was not resent automatically: " +
                entry.turn.text,
              "info",
            ),
          );
        }
        retainedSteers.splice(index, 1);
      }
    }
    if (acceptedOwner?.turnId === turnId) {
      acceptedOwner = {
        ...acceptedOwner,
        state: outcome,
      };
    }
    if (locallyStartedTurn?.turnId === turnId) {
      retireLocalDispatch(turnId, "cancelled");
    }
    releaseQueueTurn(turnId);
  };

  const releaseQueueTurn = (turnId: string) => {
    const otherActive = hydratedActiveTurn;
    if (
      otherActive &&
      otherActive.turnId !== turnId &&
      queueOf().snapshot().active?.turnId === turnId
    ) {
      // Releasing the old turn must not advance local FIFO over another
      // hydrated foreground, even when its outcome remains unknown.
      startRequests.invalidate();
      interruptRequests.invalidate();
      queueOf().settle(turnId);
      attemptedTurns.add(otherActive.turnId);
      queueOf().restoreActive(observedTurn(otherActive.turnId), true);
      interruptingTurnId =
        otherActive.state === "interrupting" ? otherActive.turnId : null;
      setInterruptingTurnId(interruptingTurnId);
      const restore = queueOf().takeInterruptPrompt(turnId);
      if (restore)
        dependenciesRef.current.onInterruptPromptRestore?.(
          restore.prompt,
          restore.sessionId,
          restore.media ?? [],
        );
      sync();
      return;
    }
    const transition = queueOf().settle(turnId);
    if (!transition.settled) return;
    startRequests.invalidate();
    interruptRequests.invalidate();
    if (interruptingTurnId === turnId) {
      interruptingTurnId = null;
      setInterruptingTurnId(null);
    }
    // This turn settled: if the user Esc/Ctrl+C'd it, give the prompt back —
    // into its OWNING session, even when another Session is now selected.
    const restore = queueOf().takeInterruptPrompt(turnId);
    if (restore)
      dependenciesRef.current.onInterruptPromptRestore?.(
        restore.prompt,
        restore.sessionId,
        restore.media ?? [],
      );
    sync();
    if (transition.next) void startTurn(transition.next);
  };

  const enqueueTurn = (turn: PromptTurn): boolean => {
    if (
      recovery ||
      !dependenciesRef.current.canEnqueue() ||
      !turn.turnId.trim() ||
      (turn.kind !== "review" && !turn.text.trim() && !turn.media?.length)
    )
      return false;
    const snapshot = queueOf().snapshot();
    if (
      turn.kind === "review" &&
      (!dependenciesRef.current.startReview ||
        !dependenciesRef.current.canStart() ||
        !isProtocolUuid(turn.turnId) ||
        snapshot.active !== null ||
        snapshot.pending.length > 0 ||
        Boolean(turn.media?.length) ||
        turn.reasoningEffort !== undefined)
    )
      return false;
    if (
      attemptedTurns.has(turn.turnId) ||
      steerAdmittedIds.has(turn.turnId) ||
      snapshot.active?.turnId === turn.turnId ||
      snapshot.pending.some((pending) => pending.turnId === turn.turnId)
    )
      return false;
    const grounding =
      turn.kind === "review"
        ? null
        : dependenciesRef.current.notebookGrounding?.();
    const { startNow } = queueOf().enqueue({
      ...turn,
      text: turn.text.trim(),
      ...(grounding ? { grounding } : {}),
    });
    sync();
    if (startNow) void startTurn(turn);
    return true;
  };

  const enqueuePrompt = (text: string): boolean => {
    if (recovery || !dependenciesRef.current.canEnqueue() || !text.trim())
      return false;
    // Capture the Session's reasoning selection NOW: rc11 clears the persisted
    // value when a turn omits it, and a queued prompt must keep the choice
    // made when it was typed, not a later re-selection.
    const reasoningEffort = dependenciesRef.current.reasoningEffort?.();
    const turn: PromptTurn = {
      turnId: randomUUID(),
      text: text.trim(),
      ...(reasoningEffort ? { reasoningEffort } : {}),
    };
    return enqueueTurn(turn);
  };

  function restageSteers(turns: readonly PromptTurn[]): void {
    if (!turns.length) return;
    for (const turn of turns) steerAdmittedIds.delete(turn.turnId);
    const active = queue.snapshot().active;
    if (!active || !attemptedTurns.has(active.turnId)) {
      queue.restoreActive(turns[0]!, Boolean(active));
      queue.prependPending(turns.slice(1));
    } else queue.prependPending(turns);
    sync();
  }

  function reportSteer(turn: PromptTurn, title: string, body: string): void {
    dependenciesRef.current.setTimeline((current) =>
      addSystemMessage(
        current,
        `steer:${turn.turnId}`,
        title,
        body,
        title.includes("unknown") ? "error" : undefined,
      ),
    );
  }

  const canSteerText = (
    reasoningEffort: PromptTurn["reasoningEffort"],
    grounding = dependenciesRef.current.notebookGrounding?.(),
  ): boolean => {
    const current = dependenciesRef.current;
    const snapshot = queue.snapshot();
    const active = snapshot.active;
    const client = current.client();
    const sessionId = current.sessionId();
    const activeOnly = current.canSteerActiveOnly?.() === true;
    // A hydrated turn has no local copy of its original composer settings.
    // A steer uses the admitted turn's scope and never sends new settings.
    const resumed = activeOnly && active?.origin !== undefined;
    return !(
      !steeringEnabled ||
      recovery ||
      !current.steer ||
      current.canSteer?.() === false ||
      !client ||
      !sessionId ||
      !active ||
      active.kind ||
      !isSteerTurnId(active.turnId, activeOnly) ||
      (!activeOnly &&
        (active.grounding || grounding || snapshot.pending.length)) ||
      (!resumed &&
        (reasoningEffort !== active.reasoningEffort ||
          active.grounding?.groundingMode !== grounding?.groundingMode ||
          active.grounding?.sourceIds.length !== grounding?.sourceIds.length ||
          active.grounding?.sourceIds.some(
            (id) => !grounding?.sourceIds.includes(id),
          ))) ||
      !attemptedTurns.has(active.turnId) ||
      dispatchingTurnId !== null ||
      !current.canStart() ||
      interruptingTurnId ||
      steerInFlight ||
      steerUnknown
    );
  };

  const canSteerQueued = (turn: PromptTurn): boolean =>
    !turn.kind &&
    !turn.media?.length &&
    !turn.onCompleted &&
    dependenciesRef.current.canSteerActiveOnly?.() === true &&
    canSteerText(turn.reasoningEffort, turn.grounding ?? null);

  const canFollowUpQueued = (turn: PromptTurn): boolean => {
    const current = dependenciesRef.current;
    const active = queue.snapshot().active;
    return Boolean(
      !turn.kind &&
      !turn.media?.length &&
      !turn.onCompleted &&
      !recovery &&
      current.followUp &&
      current.canFollowUp?.() !== false &&
      current.client() &&
      current.sessionId() &&
      active &&
      !active.kind &&
      attemptedTurns.has(active.turnId) &&
      dispatchingTurnId === null &&
      current.canStart() &&
      !interruptingTurnId,
    );
  };

  const pendingFollowUps: Array<{
    id: string;
    ownerTurnId: string;
    text: string;
  }> = [];

  const followUpQueued = (turnId: string, expectedTurnId: string): boolean => {
    const current = dependenciesRef.current;
    const snapshot = queue.snapshot();
    const active = snapshot.active;
    const client = current.client();
    const sessionId = current.sessionId();
    if (!active || active.turnId !== expectedTurnId || !client || !sessionId)
      return false;
    const candidate = snapshot.pending.find((turn) => turn.turnId === turnId);
    if (!candidate || !canFollowUpQueued(candidate) || !current.followUp)
      return false;
    if (!queue.removePending(candidate.turnId)) return false;
    const text = candidate.text.trim();
    const epoch = steerEpoch;
    const isCurrent = () =>
      epoch === steerEpoch &&
      dependenciesRef.current.client() === client &&
      dependenciesRef.current.sessionId() === sessionId;
    const markerId = `follow_up:${candidate.turnId}`;
    pendingFollowUps.push({ id: markerId, ownerTurnId: active.turnId, text });
    reportSteer(candidate, "Follow-up queued on server", text);
    sync();
    void (async () => {
      try {
        await current.followUp!({
          client,
          sessionId,
          expectedTurnId: active.turnId,
          text,
          isCurrent,
        });
      } catch {
        if (!isCurrent()) return;
        const idx = pendingFollowUps.findIndex((item) => item.id === markerId);
        if (idx >= 0) pendingFollowUps.splice(idx, 1);
        restageSteers([candidate]);
        reportSteer(candidate, "Follow-up returned to local queue", text);
      }
    })();
    return true;
  };

  const submitTurn = (candidate: PromptTurn, fromQueue = false): boolean => {
    const current = dependenciesRef.current;
    const active = queue.snapshot().active;
    const client = current.client();
    const sessionId = current.sessionId();
    if (
      !active ||
      !client ||
      !sessionId ||
      candidate.kind ||
      candidate.media?.length ||
      candidate.onCompleted ||
      !(fromQueue
        ? canSteerQueued(candidate)
        : canSteerText(candidate.reasoningEffort))
    )
      return fromQueue ? false : enqueueTurn(candidate);
    if (
      !current.canEnqueue() ||
      !candidate.text.trim() ||
      !isProtocolUuid(candidate.turnId) ||
      attemptedTurns.has(candidate.turnId) ||
      steerAdmittedIds.has(candidate.turnId) ||
      retainedSteers.some((entry) => entry.turn.turnId === candidate.turnId)
    )
      return false;
    if (fromQueue && !queue.removePending(candidate.turnId)) return false;
    const activeOnly = current.canSteerActiveOnly?.() === true;
    const grounding = fromQueue
      ? candidate.grounding
      : current.notebookGrounding?.();
    const turn = {
      ...candidate,
      text: candidate.text.trim(),
      ...(grounding ? { grounding } : {}),
    };
    steerAdmittedIds.add(turn.turnId);
    const entry = {
      turn,
      ownerTurnId: active.turnId,
      sent: false,
      returned: false,
      accepted: false,
    };
    retainedSteers.push(entry);
    steerInFlight = true;
    const epoch = steerEpoch;
    const isCurrent = () =>
      epoch === steerEpoch &&
      dependenciesRef.current.client() === client &&
      dependenciesRef.current.sessionId() === sessionId;
    sync();
    void (async () => {
      try {
        const result = await current.steer!({
          client,
          sessionId,
          expectedTurnId: active.turnId,
          text: turn.text,
          isCurrent,
          markSent() {
            if (
              entry.sent ||
              !isCurrent() ||
              !dependenciesRef.current.canStart() ||
              queue.snapshot().active?.turnId !== active.turnId ||
              interruptingTurnId
            )
              throw new Error(
                "Steering authority or active turn changed before dispatch",
              );
            entry.sent = true;
          },
        });
        if (!isCurrent()) return;
        if (
          !entry.sent ||
          !isSteerTurnId(result.turn_id, activeOnly) ||
          typeof result.steered !== "boolean" ||
          (result.steered && result.turn_id !== active.turnId)
        )
          throw new Error("Invalid native steering receipt");
        if (entry.returned || !retainedSteers.includes(entry)) return;
        if (!result.steered) {
          // Core's atomic no-active fallback already STARTED this new UUID.
          // Adopt it without sending a second start or losing a waiting draft.
          const index = retainedSteers.indexOf(entry);
          if (index >= 0) retainedSteers.splice(index, 1);
          attemptedTurns.add(result.turn_id);
          if (!terminalReceipts.has(result.turn_id)) {
            const prior = queue.snapshot().active;
            if (
              prior &&
              prior.turnId !== active.turnId &&
              prior.turnId !== result.turn_id &&
              attemptedTurns.has(prior.turnId)
            )
              throw new Error(
                "Another confirmed turn superseded the steering receipt",
              );
            if (prior?.turnId === active.turnId) queue.settle(active.turnId);
            queue.restoreActive({ ...turn, turnId: result.turn_id }, true);
            acceptedOwner = {
              client,
              sessionId,
              turnId: result.turn_id,
              state: "running",
            };
          }
          reportSteer(
            turn,
            "Native steering started a new turn",
            "The previous turn ended before your message arrived. Octos started it as a new turn.",
          );
        } else {
          // A valid steered=true receipt is acceptance, not proof of model
          // consumption. Preserve that state at terminal instead of rewriting
          // it as an inconclusive delivery when no drop receipt exists.
          entry.accepted = true;
          reportSteer(turn, STEERING_ACCEPTED, turn.text);
        }
      } catch (reason) {
        if (!isCurrent() || entry.returned || !retainedSteers.includes(entry))
          return;
        if (!entry.sent || reason instanceof OctosUiProtocolError) {
          const index = retainedSteers.indexOf(entry);
          if (index >= 0) retainedSteers.splice(index, 1);
          // A stale active-only request has no authority to start a new turn.
          // A promoted prompt already had permission to stay queued.
          if (activeOnly && !fromQueue && current.onTurnNotSentRestore) {
            current.onTurnNotSentRestore(turn, sessionId);
            reportSteer(
              turn,
              "Could not add to this turn",
              "Your message was returned to the composer.",
            );
            return;
          }
          restageSteers([turn]);
          reportSteer(
            turn,
            "Steering queued",
            "Steering was not admitted. The text remains ahead of later pending prompts.",
          );
        } else {
          steerUnknown = true;
          // Fail-closed: nothing is resent automatically. The steering
          // notice gains a Retry-queued-delivery button while this latch
          // is set (#217) — use it, or reconnect/reload to restore queued
          // delivery.
          reportSteer(
            turn,
            "Steering outcome unknown",
            "The request may have been consumed or started a new turn. It will not be resent automatically. Use the Retry queued delivery control above — or reconnect from Settings to restore queued prompt delivery. Submitted text: " +
              turn.text,
          );
        }
      } finally {
        if (isCurrent()) {
          steerInFlight = false;
          if (!steerUnknown && terminalReceipts.has(entry.ownerTurnId)) {
            for (let index = retainedSteers.length - 1; index >= 0; index--)
              if (retainedSteers[index]!.ownerTurnId === entry.ownerTurnId)
                retainedSteers.splice(index, 1);
          }
          sync();
          const next = queue.snapshot().active;
          if (next) void startTurn(next);
        }
      }
    })();
    return true;
  };

  const observedTurn = (turnId: string): PromptTurn => {
    const sentHere = dependenciesRef.current.wasTurnSentHere?.(turnId);
    return {
      turnId,
      text: "",
      origin: sentHere ? "local" : sentHere === null ? "unknown" : "adopted",
    };
  };

  /**
   * Adopt a server-reported turn even when it arrives between hydrates. The
   * notification identifies the active turn but doesn't identify its sender.
   * A matching local receipt restores this tab's own presentation.
   *
   * Deliberately silent when we already own the foreground (our own turn, a
   * turn we dispatched, or anything already queued). Only one turn can be
   * active per session server-side, so a foreign start while we hold the
   * foreground means our own view is stale; hydrate reconciles that case with
   * the full ownership rules rather than this fast path guessing.
   */
  const adoptObservedTurn = (turnId: string): void => {
    if (attemptedTurns.has(turnId)) return;
    if (locallyStartedTurn?.turnId === turnId) return;
    const snapshot = queueOf().snapshot();
    if (snapshot.active) return;
    if (snapshot.pending.some((turn) => turn.turnId === turnId)) return;
    attemptedTurns.add(turnId);
    queueOf().restoreActive(observedTurn(turnId), true);
    sync();
  };

  const observeSteerDropped = (notification: RpcNotification): void => {
    // Server-side activity for a turn proves acceptance even when its
    // turn/start RPC timed out locally.
    if (
      notificationMatchesSessionScope(
        notification,
        dependenciesRef.current.sessionId(),
      )
    ) {
      const activeTurnId = notificationTurnId(notification);
      if (activeTurnId) {
        confirmTurnAccepted(activeTurnId);
        if (notification.method === CORE_UI_METHODS.TURN_STARTED)
          adoptObservedTurn(activeTurnId);
      }
    }
    const params = notification.params;
    if (
      (notification.method !== CORE_UI_METHODS.TURN_STEER_DROPPED &&
        notification.method !== "turn/steer_applied" &&
        notification.method !== "turn/follow_up_applied") ||
      !notificationMatchesSessionScope(
        notification,
        dependenciesRef.current.sessionId(),
      ) ||
      !params ||
      typeof params !== "object" ||
      Array.isArray(params)
    )
      return;
    const value = params as Record<string, unknown>;
    if (notification.method === "turn/follow_up_applied") {
      const idx = pendingFollowUps.findIndex(
        (item) =>
          item.text === value.text &&
          (typeof value.turn_id !== "string" ||
            item.ownerTurnId === value.turn_id),
      );
      if (idx >= 0) {
        const [applied] = pendingFollowUps.splice(idx, 1);
        const turnId = applied!.id.slice("follow_up:".length);
        dependenciesRef.current.setTimeline((entries) =>
          entries.filter((entry) => entry.id !== `steer:${turnId}`),
        );
        sync();
      }
      return;
    }
    if (
      typeof value.session_id !== "string" ||
      !value.session_id ||
      !isSteerTurnId(
        value.turn_id,
        dependenciesRef.current.canSteerActiveOnly?.() === true,
      )
    )
      return;
    if (notification.method === "turn/steer_applied") {
      const index = retainedSteers.findIndex(
        (entry) =>
          entry.sent &&
          entry.ownerTurnId === value.turn_id &&
          entry.turn.text === value.text,
      );
      if (index < 0) return;
      const [applied] = retainedSteers.splice(index, 1);
      dependenciesRef.current.setTimeline((entries) =>
        entries.filter((entry) => entry.id !== `steer:${applied!.turn.turnId}`),
      );
      steerUnknown = false;
      sync();
      return;
    }
    if (
      typeof value.reason !== "string" ||
      !Array.isArray(value.inputs) ||
      value.inputs.length > 10000 ||
      !value.inputs.every((text) => typeof text === "string")
    )
      return;
    const returned: PromptTurn[] = [];
    for (const text of value.inputs) {
      const index = retainedSteers.findIndex(
        (entry) =>
          entry.sent &&
          !entry.returned &&
          entry.ownerTurnId === value.turn_id &&
          entry.turn.text === text,
      );
      if (index < 0) continue;
      const entry = retainedSteers[index]!;
      entry.returned = true;
      retainedSteers.splice(index, 1);
      returned.push(entry.turn);
      reportSteer(entry.turn, "Steering returned to queue", entry.turn.text);
    }
    if (returned.length) steerUnknown = false;
    restageSteers(returned);
  };

  const canSendPendingNow = () => {
    const current = dependenciesRef.current;
    const { active, pending } = queueOf().snapshot();
    return Boolean(
      active &&
      current.client() &&
      current.sessionId() &&
      current.canInterrupt() &&
      !recovery &&
      !steerUnknown &&
      !steerInFlight &&
      !interruptingTurnId &&
      dispatchingTurnId !== active.turnId &&
      (pending.length ||
        retainedSteers.some(
          (entry) =>
            entry.sent &&
            !entry.returned &&
            entry.ownerTurnId === active.turnId,
        )),
    );
  };

  // Send-now preserves the current draft. Only the server's dropped-steer
  // receipt can return accepted input to the queue; the terminal releases it.
  const sendPendingNow = async () => {
    if (canSendPendingNow()) await interrupt(false);
  };

  const interrupt = async (restorePrompt = true) => {
    const currentDependencies = dependenciesRef.current;
    const client = currentDependencies.client();
    const sessionId = currentDependencies.sessionId();
    const activeTurn = queueOf().snapshot().active;
    if (recovery || !currentDependencies.canInterrupt()) return;
    if (!client || !sessionId || !activeTurn) {
      currentDependencies.setTimeline((current) =>
        addSystemMessage(
          current,
          `nothing-to-stop:${randomUUID()}`,
          "Nothing to stop",
          "There is no active foreground turn, so no server command was sent.",
        ),
      );
      return;
    }
    const activeTurnId = activeTurn.turnId;
    if (
      locallyStartedTurn?.client === client &&
      locallyStartedTurn.sessionId === sessionId &&
      locallyStartedTurn.turnId === activeTurnId
    ) {
      currentDependencies.setTimeline((current) =>
        addSystemMessage(
          current,
          `still-starting:${activeTurnId}`,
          "Turn is still starting",
          "Octos has not accepted this turn yet, so no interrupt was sent.",
        ),
      );
      return;
    }
    if (interruptingTurnId === activeTurnId) return;

    // Arm the per-session prompt restore (TUI parity, audit row 9): the prompt
    // returns only when THIS turn's own terminal lands. Keyed by the turn's
    // OWNING session inside the queue, so switching Sessions neither loses nor
    // misapplies a pending restore (one re-armable entry per session).
    if (restorePrompt && (activeTurn.text.trim() || activeTurn.media?.length))
      queueOf().stashInterruptPrompt(
        sessionId,
        activeTurnId,
        activeTurn.text,
        activeTurn.media,
      );
    else if (!restorePrompt) queueOf().takeInterruptPrompt(activeTurnId);

    interruptingTurnId = activeTurnId;
    setInterruptingTurnId(activeTurnId);
    const request = interruptRequests.begin(client, sessionId);
    let accepted = false;
    try {
      await client.interruptTurn(sessionId, activeTurnId);
      accepted = requestIsCurrent();
    } catch (reason) {
      if (!requestIsCurrent()) return;
      dependenciesRef.current.setConnectionError(errorMessage(reason));
    } finally {
      const scopeIsCurrent = requestScopeIsCurrent();
      if (
        interruptRequests.finish(request) &&
        (!accepted || !scopeIsCurrent) &&
        interruptingTurnId === activeTurnId
      ) {
        interruptingTurnId = null;
        setInterruptingTurnId(null);
      }
    }

    function requestIsCurrent(): boolean {
      return interruptRequests.owns(request) && requestScopeIsCurrent();
    }

    function requestScopeIsCurrent(): boolean {
      const latest = dependenciesRef.current;
      return (
        interruptRequests.isCurrent(
          request,
          latest.client(),
          latest.sessionId(),
        ) && queueOf().snapshot().active?.turnId === activeTurnId
      );
    }
  };

  const retryTurnRecovery = async () => {
    const latest = dependenciesRef.current;
    const client = latest.client();
    const sessionId = latest.sessionId();
    const turnId = queueOf().snapshot().active?.turnId;
    if (!client || !sessionId || !turnId || recovery?.phase === "checking")
      return;
    if (!latest.canGetTurnState?.()) {
      publishRecovery({ turnId, phase: "unavailable" });
      return;
    }
    const request = recoveryRequests.begin(client, sessionId);
    publishRecovery({ turnId, phase: "checking" });
    try {
      const result = await client.getTurnState({
        session_id: sessionId,
        turn_id: turnId,
      });
      if (!requestIsCurrent()) return;
      if (
        result.session_id !== sessionId ||
        result.turn_id !== turnId ||
        !isTurnLifecycleState(result.state)
      ) {
        throw new Error(
          "The server returned status for a different or invalid turn.",
        );
      }
      if (result.state === "unknown") {
        publishRecovery({ turnId, phase: "unknown" });
        return;
      }
      applyRecoveredState(turnId, result.state);
    } catch (reason) {
      if (!requestIsCurrent()) return;
      publishRecovery({
        turnId,
        phase: "error",
        message: errorMessage(reason),
      });
    } finally {
      recoveryRequests.finish(request);
    }
    function requestIsCurrent(): boolean {
      const current = dependenciesRef.current;
      return (
        recoveryRequests.isCurrent(
          request,
          current.client(),
          current.sessionId(),
        ) && queueOf().snapshot().active?.turnId === turnId
      );
    }
  };

  const continueWithoutTurn = () => {
    const turnId = queueOf().snapshot().active?.turnId;
    if (!recovery || recovery.phase === "checking") return;
    if (!turnId || recovery.turnId !== turnId) return;
    clearRecovery();
    timedOutStartTurnId = null;
    if (locallyStartedTurn?.turnId === turnId)
      retireLocalDispatch(turnId, "cancelled");
    if (acceptedOwner?.turnId === turnId) acceptedOwner = null;
    // Abandon only the local wait. No server terminal was observed, so retain
    // pending interactions and steering receipts and never restore the prompt.
    queueOf().takeInterruptPrompt(turnId);
    dependenciesRef.current.setTimeline((entries) =>
      addSystemMessage(
        entries.map((entry) =>
          entry.turnId === turnId && entry.status === "running"
            ? { ...entry, status: "info", statusLabel: "Unconfirmed" }
            : entry,
        ),
        `turn-unresolved:${turnId}`,
        "Response outcome unknown",
        "Continued without confirming this response. No stop request or resubmission was sent.",
      ),
    );
    releaseQueueTurn(turnId);
  };

  function applyRecoveredState(
    turnId: string,
    state: Exclude<TurnLifecycleState, "unknown">,
  ): void {
    clearRecovery();
    startRequests.invalidate();
    acceptLocalDispatch(
      turnId,
      state === "completed"
        ? "completed"
        : state === "active" || state === "interrupting"
          ? "running"
          : "failed",
    );
    interruptRequests.invalidate();
    interruptingTurnId = state === "interrupting" ? turnId : null;
    setInterruptingTurnId(interruptingTurnId);
    if (state === "active" || state === "interrupting") {
      sync();
      return;
    }
    dependenciesRef.current.setTimeline((entries) =>
      settleTimelineTurn(entries, turnId, state),
    );
    dependenciesRef.current.onRecoveredTerminal?.(turnId);
    if (acceptedOwner?.turnId === turnId) {
      acceptedOwner = {
        ...acceptedOwner,
        state: state === "completed" ? "completed" : "failed",
      };
    }
    settleTurn(turnId, state === "completed" ? "completed" : "failed");
  }

  const reconcileFromHydrate = (
    hydrated: SessionHydrateResult,
    preserveTransportOwnership = false,
  ): PromptTurn | null => {
    if (hydrated.session_id !== dependenciesRef.current.sessionId())
      return null;
    // Canonical hydrate resolves whether Core's fallback owns a new active turn.
    steerUnknown = false;
    clearRecovery();
    if (!preserveTransportOwnership) {
      const localTurnId = locallyStartedTurn?.turnId;
      if (localTurnId) retireLocalDispatch(localTurnId, "cancelled");
      acceptedOwner = null;
    } else {
      if (!leaseMatchesCurrent(locallyStartedTurn)) {
        const localTurnId = locallyStartedTurn?.turnId;
        if (localTurnId) retireLocalDispatch(localTurnId, "cancelled");
      }
      if (!leaseMatchesCurrent(acceptedOwner)) {
        acceptedOwner = null;
      }
    }
    const snapshot = queueOf().snapshot();
    const serverActive = hydrated.turns?.find(
      (turn) => turn.state === "active" || turn.state === "interrupting",
    );
    hydratedActiveTurn = serverActive
      ? {
          turnId: serverActive.turn_id,
          state: serverActive.state as "active" | "interrupting",
        }
      : null;
    // Hydrate is authoritative for interrupt state. A server-confirmed
    // interrupt must keep Stop de-duplicated even though the original request
    // belongs to an older transport generation.
    interruptRequests.invalidate();
    const hydratedInterruptingTurnId =
      serverActive?.state === "interrupting" ? serverActive.turn_id : null;
    interruptingTurnId = hydratedInterruptingTurnId;
    setInterruptingTurnId(hydratedInterruptingTurnId);
    if (
      serverActive &&
      snapshot.active?.turnId !== serverActive.turn_id &&
      (!snapshot.active || !attemptedTurns.has(snapshot.active.turnId))
    ) {
      attemptedTurns.add(serverActive.turn_id);
      startRequests.invalidate();
      queueOf().restoreActive(observedTurn(serverActive.turn_id), true);
      sync();
      return null;
    }
    if (!snapshot.active) return null;
    // A queue head that never reached Core (admission or recovery held its
    // dispatch) cannot appear in hydrate. Let the ready drain send it once.
    if (!attemptedTurns.has(snapshot.active.turnId)) return snapshot.active;
    const serverTurn = hydrated.turns?.find(
      (turn) => turn.turn_id === snapshot.active?.turnId,
    );
    // Absence is not proof that a just-dispatched start was rejected: hydrate
    // and the RPC can cross in flight. Preserve its authority so a later
    // rejection can still settle the local queue. Any explicit server state
    // supersedes that request completion.
    if (
      serverTurn &&
      isTurnLifecycleState(serverTurn.state) &&
      serverTurn.state !== "unknown"
    ) {
      attemptedTurns.add(serverTurn.turn_id);
      startRequests.invalidate();
      if (locallyStartedTurn?.turnId === snapshot.active.turnId) {
        acceptLocalDispatch(
          snapshot.active.turnId,
          serverTurn.state === "completed"
            ? "completed"
            : serverTurn.state === "active" ||
                serverTurn.state === "interrupting"
              ? "running"
              : "failed",
        );
      }
    }
    if (
      serverTurn &&
      isTurnLifecycleState(serverTurn.state) &&
      serverTurn.state !== "active" &&
      serverTurn.state !== "interrupting" &&
      serverTurn.state !== "unknown"
    ) {
      if (acceptedOwner?.turnId === snapshot.active.turnId) {
        acceptedOwner = {
          ...acceptedOwner,
          state: serverTurn.state === "completed" ? "completed" : "failed",
        };
      }
      const transition = queueOf().settle(snapshot.active.turnId);
      if (serverActive && serverActive.turn_id !== snapshot.active.turnId) {
        // Another server turn owns the foreground: pending prompts wait
        // behind it instead of dispatching over it.
        attemptedTurns.add(serverActive.turn_id);
        queueOf().restoreActive(observedTurn(serverActive.turn_id), true);
        sync();
        return null;
      }
      sync();
      return transition.next;
    }
    // Hydrate can omit a received turn after registry/ledger loss. A later
    // snapshot is not proof it never ran, even when the start ACK timed out.
    if (
      !serverTurn ||
      serverTurn.state === "unknown" ||
      !isTurnLifecycleState(serverTurn.state)
    ) {
      void retryTurnRecovery();
    }
    return null;
  };

  const confirmTurnAccepted = (turnId: string): boolean => {
    const wasTimedOut = timedOutStartTurnId === turnId;
    const accepted = acceptLocalDispatch(turnId, "running");
    if (accepted && wasTimedOut) {
      dependenciesRef.current.setTimeline((current) =>
        addSystemMessage(
          current,
          `send-timeout:${turnId}`,
          "Turn start timed out",
          "The server had accepted the turn after all — no resubmission needed.",
          "info",
        ),
      );
    }
    return accepted;
  };

  return {
    queueSnapshot: () => queueOf().snapshot(),
    get turnRecovery() {
      return recovery;
    },
    turnRecoveryNow: () => recovery,
    retryTurnRecovery,
    continueWithoutTurn,
    dispatchingTurnIdNow: () => dispatchingTurnId,
    interruptingTurnIdNow: () => interruptingTurnId,
    interruptibleNow: () =>
      Boolean(
        queueOf().snapshot().active &&
        !recovery &&
        dispatchingTurnId !== queueOf().snapshot().active?.turnId &&
        dependenciesRef.current.canInterrupt(),
      ),
    snapshot: () => queueOf().snapshot(),
    backgroundHandoffTurn: () => {
      const owner = acceptedOwner;
      return owner && leaseMatchesCurrent(owner)
        ? { turnId: owner.turnId, state: owner.state }
        : null;
    },
    activeTurnOwnership: () => {
      const active = queueOf().snapshot().active;
      if (leaseMatchesCurrent(locallyStartedTurn)) {
        return "dispatching";
      }
      if (leaseMatchesCurrent(acceptedOwner)) return "local-owner";
      return active ? "observed" : "none";
    },
    clearTransportOwnership: () => {
      locallyStartedTurn = null;
      acceptedOwner = null;
      dispatchingTurnId = null;
      setDispatchingTurnId(null);
    },
    setAcceptedOwnerInteraction: (waiting, turnId) => {
      const owner = acceptedOwner;
      if (
        !owner ||
        !leaseMatchesCurrent(owner) ||
        (turnId !== undefined && owner.turnId !== turnId) ||
        owner.state === "completed" ||
        owner.state === "failed"
      ) {
        return false;
      }
      acceptedOwner = {
        ...owner,
        state: waiting ? "waiting" : "running",
      };
      return true;
    },
    restoreTransportOwnership: (turn) => {
      const current = dependenciesRef.current;
      const client = current.client();
      const sessionId = current.sessionId();
      if (!client || !sessionId || !turn.turnId) return false;
      locallyStartedTurn = null;
      dispatchingTurnId = null;
      setDispatchingTurnId(null);
      acceptedOwner = { client, sessionId, ...turn };
      return true;
    },
    confirmTurnAccepted,
    reset,
    enqueuePrompt,
    cancelQueuedPrompt: (turnId) => {
      if (!queueOf().removePending(turnId)) return false;
      sync();
      return true;
    },
    enqueueTurn,
    submitTurn,
    canSteerQueued,
    steerQueued: (turnId, expectedTurnId) => {
      const snapshot = queue.snapshot();
      if (snapshot.active?.turnId !== expectedTurnId) return false;
      const candidate = snapshot.pending.find((turn) => turn.turnId === turnId);
      return candidate ? submitTurn(candidate, true) : false;
    },
    canFollowUpQueued,
    followUpQueued,
    setSteeringEnabled: (enabled) => {
      steeringEnabled = enabled;
      sync();
    },
    steeringEnabled: () => steeringEnabled,
    steerUnknown: () => steerUnknown,
    canSteerText,
    observeSteerDropped,
    resumePendingTurn: () => {
      const active = queueOf().snapshot().active;
      if (active) void startTurn(active);
    },
    // Issue #217: the explicit-click exception to the fail-closed latch.
    // Clears the outcome-unknown latch and re-dispatches the queue head
    // through the ordinary startTurn gates.
    retrySteerDelivery: () => {
      if (!steerUnknown) return false;
      steerEpoch += 1;
      steerUnknown = false;
      steerInFlight = false;
      sync();
      // Unconditional: startTurn's own gates (steerUnknown, attempted,
      // dispatching) are the authority. The latched+settled case has an
      // UNattempted head — requiring .has here would silently skip the
      // dispatch and stall the queue forever (audit v10 P1).
      const next = queueOf().snapshot().active;
      if (next) void startTurn(next);
      return true;
    },
    suspendTransport: () => {
      steerEpoch++;
      const unsent = retainedSteers
        .filter((entry) => !entry.sent)
        .map((entry) => entry.turn);
      for (const entry of retainedSteers)
        if (entry.sent && !entry.returned)
          reportSteer(
            entry.turn,
            "Steering outcome unknown",
            "Transport changed before consumption could be confirmed. This text will not be resent automatically: " +
              entry.turn.text,
          );
      retainedSteers.length = 0;
      steerInFlight = false;
      steerUnknown = false;
      restageSteers(unsent);
      // An interrupted lazy factory can resume on the same queue and UUID;
      // an ambiguous sent request cannot.
      if (preflightTurnId) attemptedTurns.delete(preflightTurnId);
      preflightTurnId = null;
      startRequests.invalidate();
      interruptRequests.invalidate();
      locallyStartedTurn = null;
      acceptedOwner = null;
      dispatchingTurnId = null;
      interruptingTurnId = null;
      setDispatchingTurnId(null);
      setInterruptingTurnId(null);
      sync();
    },
    interrupt,
    canSendPendingNow,
    sendPendingNow,
    reconcileFromHydrate,
    startTurn,
    settleTurn,
  };

  function leaseMatchesCurrent(
    lease: { client: OctosUiClient; sessionId: string } | null,
  ): boolean {
    const current = dependenciesRef.current;
    return Boolean(
      lease &&
      lease.client === current.client() &&
      lease.sessionId === current.sessionId(),
    );
  }

  function clearDispatchingTurn(turnId: string): void {
    if (dispatchingTurnId !== turnId) return;
    dispatchingTurnId = null;
    setDispatchingTurnId(null);
  }

  function acceptLocalDispatch(
    turnId: string,
    state: "running" | "completed" | "failed",
  ): boolean {
    const dispatch = locallyStartedTurn;
    if (
      !dispatch ||
      dispatch.turnId !== turnId ||
      !leaseMatchesCurrent(dispatch)
    ) {
      return false;
    }
    // Background tool activity can outlive foreground completion. Only an
    // exact local dispatch acceptance supersedes lifecycle recovery; an
    // observer notification cannot cancel the authoritative status lookup.
    if (recovery?.turnId === turnId) clearRecovery();
    if (timedOutStartTurnId === turnId) timedOutStartTurnId = null;
    acknowledgedTurns.add(turnId);
    acceptedOwner = { ...dispatch, state };
    if (preflightTurnId === turnId) preflightTurnId = null;
    locallyStartedTurn = null;
    clearDispatchingTurn(turnId);
    dependenciesRef.current.onDispatchState?.({
      state: "accepted",
      client: dispatch.client,
      sessionId: dispatch.sessionId,
      turnId,
    });
    return true;
  }

  function retireLocalDispatch(
    turnId: string,
    state: "rejected" | "cancelled",
  ): boolean {
    const dispatch = locallyStartedTurn;
    if (!dispatch || dispatch.turnId !== turnId) return false;
    if (preflightTurnId === turnId) preflightTurnId = null;
    locallyStartedTurn = null;
    clearDispatchingTurn(turnId);
    dependenciesRef.current.onDispatchState?.({
      state,
      client: dispatch.client,
      sessionId: dispatch.sessionId,
      turnId,
    });
    return true;
  }
}

const TURN_LIFECYCLE_STATES: ReadonlySet<string> = new Set([
  "active",
  "interrupting",
  "completed",
  "errored",
  "interrupted",
  "unknown",
]);

// Mirrors the client's isTurnLifecycleState without importing the transport-
// bearing package root into this render-time controller.
function isTurnLifecycleState(value: unknown): value is TurnLifecycleState {
  return typeof value === "string" && TURN_LIFECYCLE_STATES.has(value);
}

// OctosUiRequestTimeoutError lives in the lazily loaded transport; match its
// stable error name instead of importing the class for instanceof.
function isRequestTimeout(reason: unknown): boolean {
  return (
    reason instanceof Error && reason.name === "OctosUiRequestTimeoutError"
  );
}
