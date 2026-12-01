/**
 * FleetPane — the Fleet destination's data derivation plus `FleetView`.
 *
 * The union of inventory acceptance facts and the live peer roster is only
 * ever read by `FleetView`, so it belongs behind the same lazy boundary the
 * view already sits behind rather than in the app shell's entry chunk. App
 * hands over the raw inputs (the walked driver inventory, the navigable
 * session refs, the peer manager) and the sinks; every projection below is the
 * one App used to compute inline, unchanged.
 */
import { useMemo, useSyncExternalStore } from "react";
import {
  aggregateFleetFacts,
  unionFleetFacts,
  type FleetUnionRow,
} from "./fleet-facts.ts";
import {
  FleetView,
  type FleetSessionOption,
  type FleetViewProps,
} from "./FleetView.tsx";
import {
  fleetAwaitKind,
  fleetStatusWord,
  type FleetRosterPeer,
  type FleetStatusWord,
} from "./fleet-model.ts";
import type { PeerManagerSnapshot } from "../peers/peer-roster.ts";
import { EMPTY_PEER_SNAPSHOT } from "../peers/peer-roster.ts";
import { peerApprovalEscalates } from "../peers/peer-row-view.ts";
import { workspaceName } from "../workspace/workspace-recents.ts";
import type { DriverInventoryState } from "../session/driver-discovery.ts";

interface FleetRosterSource {
  subscribe(listener: () => void): () => void;
  getSnapshot(): PeerManagerSnapshot;
}

export interface FleetPaneProps {
  /** The walked driver inventory the acceptance facts are read from. */
  readonly driverInventory: DriverInventoryState;
  /** Every session the shell can navigate to, in sidebar order. */
  readonly sessions: readonly FleetSessionOption[];
  /** The active record's peer manager, or null before one is bound. */
  readonly rosterSource: FleetRosterSource | null;
  readonly selectedSessionId: string;
  /** The active workspace path a row falls back to when its fact carries none. */
  readonly workspacePath: string;
  readonly peerController: FleetViewProps["peerController"];
  readonly startState?: FleetViewProps["startState"] | undefined;
  readonly onStart: NonNullable<FleetViewProps["onStart"]>;
  readonly onRowAction?: FleetViewProps["onRowAction"] | undefined;
  readonly nativeStartAvailable?: boolean | undefined;
  readonly nativeControlsAvailable?: boolean | undefined;
  readonly onGather?: FleetViewProps["onGather"] | undefined;
  readonly gatherState?: FleetViewProps["gatherState"] | undefined;
  /** Phone remote control: a peer's sandbox escalation can only be denied. */
  readonly onceOnly?: boolean | undefined;
}

const subscribeNoPeerRoster = () => () => undefined;
const emptyPeerRosterSnapshot = () => EMPTY_PEER_SNAPSHOT;

export function FleetPane({
  driverInventory,
  sessions,
  rosterSource,
  selectedSessionId,
  workspacePath,
  peerController,
  startState,
  onStart,
  onRowAction,
  nativeStartAvailable,
  nativeControlsAvailable,
  onGather,
  gatherState,
  onceOnly = false,
}: FleetPaneProps) {
  // Fleet rows: the SAME roster the controller value carries, projected
  // through ux-fleet-02's fleetRosterFromController (goal 3 mount).
  // Round 3 item 5 (judge #3): rows come from data-05's FleetFacts UNION —
  // inventory acceptance facts (model, elapsed from accepted_at_ms, goal)
  // ∪ the manager's live roster axis — keyed by the EXACT adopted session
  // id, never a slug-derived identity.
  const fleetFacts = useMemo(
    () =>
      aggregateFleetFacts(
        sessions.map((ref) => ({
          sessionId: ref.sessionId,
          inventory: driverInventory,
        })),
      ),
    // The walked inventory + the session list; the facts are pure.
    [driverInventory, sessions],
  );
  // The Fleet roster must follow the peer manager's OWN publishes. The manager
  // is a STABLE reference, so a memo keyed on it alone froze the roster: a
  // row's activity change (a pending approval, say) reached the dock — which
  // subscribes — but never Fleet, whose rows only moved when some unrelated
  // dependency happened to change. Subscribing here is the same seam the dock
  // uses.
  const peerRosterSnapshot = useSyncExternalStore(
    rosterSource?.subscribe ?? subscribeNoPeerRoster,
    rosterSource?.getSnapshot ?? emptyPeerRosterSnapshot,
    rosterSource?.getSnapshot ?? emptyPeerRosterSnapshot,
  );
  const fleetRosterPeers = useMemo(() => {
    const managerPeers = peerRosterSnapshot.peers;
    return unionFleetFacts(fleetFacts, {
      rosters: [
        {
          sessionId: selectedSessionId,
          peers: managerPeers.map((peer) => ({
            identity: peer.identity,
            slug: peer.slug,
            ...(peer.operationId !== undefined && peer.operationId !== null
              ? { operationId: peer.operationId }
              : {}),
            status: peer.status,
            activity: peer.activity,
            openedAt: peer.openedAt,
            finishedAt: peer.finishedAt,
            ...(peer.outcome !== undefined && peer.outcome !== null
              ? { outcome: peer.outcome }
              : {}),
            ...(peer.outputTokens !== undefined
              ? { outputTokens: peer.outputTokens }
              : {}),
            requestKind: peer.requestKind ?? null,
          })),
        },
      ],
    });
  }, [fleetFacts, peerRosterSnapshot, selectedSessionId]);
  const fleetPeers: readonly FleetRosterPeer[] = useMemo(
    () =>
      fleetRosterFromUnion(
        fleetRosterPeers,
        workspacePath,
        nativeControlsAvailable ?? false,
        new Set(
          onceOnly
            ? peerRosterSnapshot.peers
                .filter(peerApprovalEscalates)
                .map((peer) => peer.slug)
            : [],
        ),
      ),
    [
      fleetRosterPeers,
      workspacePath,
      nativeControlsAvailable,
      onceOnly,
      peerRosterSnapshot,
    ],
  );
  return (
    <FleetView
      peerController={
        peerController
          ? {
              ...peerController,
              fleetPeers,
            }
          : null
      }
      sessions={sessions}
      selectedSessionId={selectedSessionId}
      startState={startState}
      onStart={onStart}
      fleetPeers={fleetPeers}
      nativeStartAvailable={nativeStartAvailable}
      nativeControlsAvailable={nativeControlsAvailable}
      {...(onGather ? { onGather, gatherState } : {})}
      {...(onRowAction ? { onRowAction } : {})}
    />
  );
}

/** Round 3 item 5: union rows → the FleetView roster shape (pure adapter). */
export function fleetRosterFromUnion(
  union: Pick<ReturnType<typeof unionFleetFacts>, "rows">,
  workspacePath: string,
  nativeControlsAvailable: boolean,
  denyOnlySlugs: ReadonlySet<string>,
): FleetRosterPeer[] {
  const now = Date.now();
  return union.rows.map((row) => {
    const statusWord = unionStatusWord(row);
    const end = row.activity === "done" ? row.finishedAtMs : now;
    return {
      slug: row.slug,
      label: row.label,
      title: row.fact ? "Peer started" : "Peer started",
      statusWord,
      sessionId: row.adoptedSessionId,
      sessionName: workspaceName(row.fact?.workspaceRoot ?? workspacePath),
      goalId: row.goalId,
      // T-0687 (R8-F02): a restored row has no acceptance stamp; null means
      // "not restored", never a fabricated 0s.
      elapsedMs:
        row.acceptedAtMs !== null && end != null
          ? Math.max(0, end - row.acceptedAtMs)
          : null,
      // Core can report a measured zero.
      tokens: row.tokens,
      controlSupported: nativeControlsAvailable
        ? row.status === "started"
        : row.operationId !== null,
      ...(denyOnlySlugs.has(row.slug) ? { approvalDenyOnly: true } : {}),
    } satisfies FleetRosterPeer;
  });
}

function unionStatusWord(row: FleetUnionRow): FleetStatusWord {
  // Native peers may keep status="started" after activity completes.
  if (row.activity === "done" && row.status === "started")
    return "Outcome unknown" as const;
  if (row.activity === "blocked")
    return fleetStatusWord({
      phase: "awaiting",
      kind: fleetAwaitKind(row.requestKind),
    });
  if (row.status === null) return "Requested" as const;
  switch (row.status) {
    case "opening":
      return "Starting" as const;
    case "started":
      return "Working" as const;
    case "closed":
      return "Finished" as const;
    case "finished":
      return "Finished" as const;
    case "stopped":
      return "Stopped" as const;
    case "failed":
      return "Failed" as const;
    default:
      return "Outcome unknown" as const;
  }
}
