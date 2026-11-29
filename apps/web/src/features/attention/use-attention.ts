import {
  useCallback,
  useEffect,
  useRef,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  parseTaskUpdated,
  type OctosUiClient,
} from "@octos-org/octoscode-client/protocol";
import { matchesSessionScope } from "../session/scope.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import type {
  BackgroundTurnSessionScope,
  BackgroundTurnSnapshot,
} from "../session/background-turn-manager.ts";
import {
  AttentionTracker,
  type AttentionState,
  attentionTitle,
  foregroundAttentionTurns,
} from "./model.ts";
import type { TimelineEntry } from "../timeline/model.ts";
import {
  DesktopNotifications,
  MUTE_PREFIX,
  desktopEnvironment,
} from "./desktop-notifications.ts";

export interface AttentionInput {
  /** Stable opaque identity; replace on endpoint/auth change, null on disconnect. */
  identity: object | null;
  turns: readonly BackgroundTurnSnapshot[];
  client: OctosUiClient | null;
  endpoint: string;
  sessions: readonly BackgroundTurnSessionScope[];
  selectedSession: BackgroundTurnSessionScope | null;
  activeTurnId?: string | null;
  waitingTurnId?: string | null;
  timeline?: readonly TimelineEntry[];
  /** Clicking a notification returns to its Session (Chat / Code flag). */
  onOpenSession?: ((scope: BackgroundTurnSessionScope) => void) | undefined;
}

export function useAttention({
  identity,
  turns,
  client,
  endpoint,
  sessions,
  selectedSession,
  activeTurnId = null,
  waitingTurnId = null,
  timeline = EMPTY_TIMELINE,
  onOpenSession,
}: AttentionInput) {
  const [desktop] = useState(
    () => new DesktopNotifications(desktopEnvironment()),
  );
  const settings = useSyncExternalStore(
    desktop.subscribe,
    desktop.getSnapshot,
    desktop.getSnapshot,
  );
  const t = useUiText();
  const tracker = useRef(new AttentionTracker());
  const delivered = useRef(new Map<string, AttentionState>());
  const muteKey = useCallback(
    (scope: BackgroundTurnSessionScope) =>
      MUTE_PREFIX +
      JSON.stringify([
        endpoint,
        scope.profileId,
        scope.workspaceRoot,
        scope.sessionId,
      ]),
    [endpoint],
  );
  const notify = useCallback(
    (scope: BackgroundTurnSessionScope, id: string, state: AttentionState) => {
      const key = JSON.stringify([
        scope.workspaceRoot,
        scope.profileId,
        scope.sessionId,
        id,
      ]);
      if (delivered.current.get(key) === state) return;
      delivered.current.set(key, state);
      if (delivered.current.size > 128)
        delivered.current.delete(delivered.current.keys().next().value!);
      if (
        document.visibilityState !== "hidden" ||
        !desktop.getSnapshot().enabled ||
        desktop.isMuted(muteKey(scope))
      )
        return;
      const body = t(
        state === "waiting"
          ? "A task needs your approval or an answer."
          : state === "failed"
            ? "A task failed."
            : "A task finished.",
      );
      void desktop.show(key, body, () => openSession.current?.(scope));
    },
    [desktop, muteKey, t],
  );
  const originalTitle = useRef<string | null>(null);
  const previousIdentity = useRef(identity);
  // Read at click time, so a new callback never re-runs the notice tracking.
  const openSession = useRef(onOpenSession);
  openSession.current = onOpenSession;

  useEffect(() => {
    originalTitle.current = document.title;
    const acknowledge = () => {
      if (document.visibilityState !== "visible") return;
      tracker.current.acknowledgeAll();
      desktop.clear();
      document.title = originalTitle.current ?? document.title;
    };
    const sync = (event: StorageEvent) => desktop.syncPreference(event.key);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", acknowledge);
    document.addEventListener("visibilitychange", acknowledge);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", acknowledge);
      document.removeEventListener("visibilitychange", acknowledge);
      desktop.dispose();
      document.title = originalTitle.current ?? document.title;
    };
  }, [desktop]);

  useEffect(() => {
    if (identity !== previousIdentity.current) {
      desktop.clear();
      delivered.current.clear();
    }
    previousIdentity.current = identity;
    const notices = tracker.current.observe(
      identity,
      [
        ...turns,
        ...foregroundAttentionTurns(
          selectedSession,
          activeTurnId,
          waitingTurnId,
          timeline,
        ),
      ],
      selectedSession,
      document.visibilityState === "visible",
    );
    document.title = attentionTitle(
      originalTitle.current ?? document.title,
      tracker.current.count,
    );
    for (const notice of notices) notify(notice, notice.turnId, notice.state);
  }, [
    desktop,
    identity,
    turns,
    notify,
    selectedSession,
    activeTurnId,
    waitingTurnId,
    timeline,
  ]);

  useEffect(() => {
    if (!settings.enabled || !client) return;
    return client.subscribeNotifications((frame) => {
      const update = parseTaskUpdated(frame);
      if (
        !update ||
        (update.state !== "completed" && update.state !== "failed")
      )
        return;
      const scopes = sessions.filter((item) =>
        matchesSessionScope(item.sessionId, update.sessionId, update.topic),
      );
      if (scopes.length === 1)
        notify(scopes[0]!, "task:" + update.taskId, update.state);
    });
  }, [client, notify, sessions, settings.enabled]);

  const sessionSettings = useMemo(() => {
    if (!selectedSession || !settings.enabled) return settings;
    const key = muteKey(selectedSession);
    return {
      ...settings,
      sessionMute: {
        muted: desktop.isMuted(key),
        toggle: () => desktop.toggleMute(key),
      },
    };
  }, [desktop, settings, selectedSession, muteKey]);
  return { settings: sessionSettings, notify };
}

const EMPTY_TIMELINE: readonly TimelineEntry[] = [];
