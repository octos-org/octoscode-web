import { useCallback, useEffect, useRef, useState } from "react";
import {
  CORE_UI_METHODS,
  supportsMethod,
  type ApprovalRequested,
  type OctosUiClient,
  type PermissionProfileSelection,
  type TurnMedia,
} from "@octos-org/octospace-client/protocol";
import { randomUUID } from "../../shared/uuid.ts";
import type { TurnRecoveryState } from "../composer/use-turn-controller.ts";
import type { ModelControlProps } from "../product-controls/SessionControlBar.tsx";
import type { ReasoningEffort } from "../reasoning/model.ts";
import type { SessionRecord } from "../session/session-record-manager.ts";
import type { ManagedBackgroundSessionHost } from "../session/use-octos-session.ts";
import type { TimelineEntry } from "../timeline/entry-model.ts";
import { isStudioAgentSessionId } from "./studio-session-id.ts";

export { isStudioAgentSessionId };

export interface StudioToolCall {
  id: string;
  name: string;
  done: boolean;
  ok: boolean;
  progress?: string | undefined;
}

export interface StudioChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  tools?: StudioToolCall[];
  appliedSummary?: string;
}

export interface StudioComposerConfig {
  modelControl?: ModelControlProps | undefined;
  runtimeModelLabel?: string | null | undefined;
  pendingProfileDefault?: string | null | undefined;
  modelFacts?: readonly string[] | undefined;
  onManageModels?: (() => void) | undefined;
  permissionProfiles?: readonly PermissionProfileSelection[] | undefined;
  initialPermission?: PermissionProfileSelection | null | undefined;
  permissionEditable?: boolean | undefined;
}

export type StudioTurnResult =
  | { status: "completed"; text: string }
  | { status: "interrupted"; text: null }
  | { status: "failed"; text: null; error: string };

export interface UseStudioAgentOptions {
  client: OctosUiClient;
  sessionHost: ManagedBackgroundSessionHost;
  kind: "podcast" | "video";
  workspaceRoot?: string | undefined;
  language: "en" | "zh";
  initialPermission?: PermissionProfileSelection | null | undefined;
  permissionEditable?: boolean | undefined;
}

const DEFAULT_STUDIO_PERMISSION: PermissionProfileSelection = {
  mode: "workspace_write",
  network: "deny",
};

function makeStudioSessionId(kind: "podcast" | "video"): string {
  const rand = randomUUID().replace(/-/g, "").slice(0, 8);
  return `studio-${kind}-${rand}`;
}

function isScopeMismatchError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /returned another (?:workspace root|Profile)/i.test(msg);
}

/**
 * Extracts normalized `Host A:` / `Host B:` dialogue lines from an Octos agent
 * reply (stripping code fences or surrounding commentary). Returns `null` when
 * the reply is purely conversational (no dialogue turns) so the script box is
 * preserved intact.
 */
export function extractPodcastDialogue(
  raw: string,
): { script: string; turnCount: number } | null {
  const stripped = raw
    .replace(/^```[\w-]*\s*\n?/gm, "")
    .replace(/^```\s*$/gm, "")
    .trim();
  const lines: string[] = [];
  for (const rawLine of stripped.split(/\r?\n/)) {
    const cleaned = rawLine
      .trim()
      .replace(/^[-*•]\s+/, "")
      .replace(/^\*{1,2}([^*]+)\*{1,2}\s*([:：])/, "$1$2");
    if (!cleaned) continue;
    const match =
      /^(?:Host\s*([AB])|主持[人]?\s*([AB])|([AB]))\s*[:：]\s*(.+)$/i.exec(
        cleaned,
      );
    if (!match) continue;
    const speaker = (match[1] ?? match[2] ?? match[3] ?? "A").toUpperCase();
    const spoken = match[4]!
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .trim();
    if (!spoken) continue;
    lines.push(`Host ${speaker === "B" ? "B" : "A"}: ${spoken}`);
  }
  if (lines.length < 2) return null;
  return { script: lines.join("\n"), turnCount: lines.length };
}

/**
 * Extracts a clean visual & audio generation prompt (single-paragraph or
 * structured multi-shot MiniMax-H3 timeline) from an Octos reply.
 */
export function extractVideoScenePrompt(raw: string): string | null {
  const stripped = raw
    .replace(/^```[\w-]*\s*\n?/gm, "")
    .replace(/^```\s*$/gm, "")
    .trim();
  if (!stripped) return null;
  let cleaned = stripped
    .replace(
      /^(?:Prompt|Video\s*Prompt|Scene\s*Prompt|提示词|视频提示词|分镜提示词)\s*[:：]\s*/i,
      "",
    )
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .trim();
  const quotePairs: readonly [string, string][] = [
    ['"', '"'],
    ["“", "”"],
    ["「", "」"],
  ];
  for (const [open, close] of quotePairs) {
    if (
      cleaned.length >= 2 &&
      cleaned.startsWith(open) &&
      cleaned.endsWith(close) &&
      !cleaned.slice(1, -1).includes(close)
    ) {
      cleaned = cleaned.slice(1, -1).trim();
      break;
    }
  }
  return cleaned || null;
}

export interface VideoPromptUpdate {
  prompt: string;
  commentary: string;
}

const H3_STORYBOARD_HEADING_RE =
  /(?:^|\n)\s*(?:【(?:核心创意|画面过程|声音与约束)】|\[(?:Core Concept|Shot Progression|Visual Progression|Audio & Constraints)\])/;

/**
 * Extracts a structured MiniMax-H3 prompt update from a Video Copilot turn:
 * 1. Explicit `<video_prompt>...</video_prompt>` tags (also handles partial
 *    opening tag during streaming when `allowPartial` is true).
 * 2. Fallback: replies containing canonical H3 storyboard headings.
 * Returns `null` for pure conversational answers / fact research so the
 * existing scene prompt box is NOT overwritten.
 */
export function extractVideoPromptUpdate(
  raw: string,
  opts?: { allowPartial?: boolean },
): VideoPromptUpdate | null {
  const text = raw.trim();
  if (!text) return null;

  const tagged = /<video_prompt>\s*([\s\S]*?)\s*<\/video_prompt>/i.exec(text);
  if (tagged?.[1]) {
    const prompt = extractVideoScenePrompt(tagged[1]);
    if (!prompt) return null;
    const commentary =
      `${text.slice(0, tagged.index)}\n${text.slice(tagged.index + tagged[0].length)}`
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    return { prompt, commentary };
  }

  if (opts?.allowPartial) {
    const open = /<video_prompt>\s*([\s\S]*)$/i.exec(text);
    if (open?.[1]) {
      const partial = extractVideoScenePrompt(open[1]);
      if (partial) {
        const commentary = text.slice(0, open.index).trim();
        return { prompt: partial, commentary };
      }
    }
  }

  if (H3_STORYBOARD_HEADING_RE.test(text)) {
    const prompt = extractVideoScenePrompt(text);
    if (prompt) return { prompt, commentary: "" };
  }

  return null;
}

function summarizeToolProgress(body: string): string | undefined {
  const first = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  if (!first) return undefined;
  return first.length > 96 ? `${first.slice(0, 95)}…` : first;
}

function summarizePromptForDisplay(rawPrompt: string): string {
  const marker = /(?:^|\n)User instruction:\n([\s\S]+)$/.exec(rawPrompt);
  if (marker?.[1]?.trim()) return marker[1].trim();
  const topic = /(?:^|\n)Topic:\s*(.+)/.exec(rawPrompt);
  if (topic?.[1]?.trim()) return topic[1].trim();
  const firstLine = rawPrompt
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  return firstLine ? firstLine.slice(0, 120) : rawPrompt.slice(0, 120);
}

export interface ProjectedStudioTurnOutcome {
  status: "running" | "completed" | "interrupted" | "failed";
  text: string;
  tools: StudioToolCall[];
  errorMessage?: string | undefined;
}

export interface ProjectedStudioTimeline {
  messages: StudioChatEntry[];
  streamingText: string;
  reasoningActive: boolean;
  activeTools: StudioToolCall[];
  turnOutcome: (turnId: string) => ProjectedStudioTurnOutcome | null;
}

/**
 * Projects the authoritative main-conversation `TimelineEntry[]` of a managed
 * `SessionRecord` into Podcast/Video Studio's compact thread, live stream,
 * active tool status, and deterministic turn outcomes.
 */
export function projectStudioTimeline(
  timeline: readonly TimelineEntry[],
  activeTurnId: string | null,
  displayLabels: ReadonlyMap<string, string>,
  appliedSummaries: ReadonlyMap<string, string>,
  preToolTextOffsets: ReadonlyMap<string, number>,
): ProjectedStudioTimeline {
  const turnEntries = new Map<string, TimelineEntry[]>();
  const turnOrder: string[] = [];
  for (const entry of timeline) {
    const tid = entry.turnId;
    if (!tid) continue;
    let list = turnEntries.get(tid);
    if (!list) {
      list = [];
      turnEntries.set(tid, list);
      turnOrder.push(tid);
    }
    list.push(entry);
  }

  const extractTurnAssistantText = (
    turnId: string,
    entries: readonly TimelineEntry[],
  ): string => {
    const assistants = entries.filter(
      (entry) => entry.kind === "assistant" && entry.body.trim().length > 0,
    );
    if (assistants.length === 0) return "";
    // Canonical V2 emits a fresh assistant segment after tool calls; take the
    // last non-empty assistant segment. In legacy single-row folding, slice
    // past any pre-tool narration captured before the latest tool started.
    const latest = assistants[assistants.length - 1]!;
    if (assistants.length === 1) {
      const offset = preToolTextOffsets.get(turnId) ?? 0;
      if (offset > 0 && latest.body.length > offset) {
        const postTool = latest.body.slice(offset).trim();
        if (postTool) return postTool;
      }
    }
    return latest.body.trim();
  };

  const extractTurnTools = (
    entries: readonly TimelineEntry[],
  ): StudioToolCall[] =>
    entries
      .filter((entry) => entry.kind === "tool")
      .map((entry) => ({
        id: entry.id,
        name: entry.title || "tool",
        done: entry.status !== "running",
        ok: entry.status !== "error",
        ...(entry.status === "running" && entry.body
          ? { progress: summarizeToolProgress(entry.body) }
          : {}),
      }));

  const turnOutcome = (turnId: string): ProjectedStudioTurnOutcome | null => {
    const entries = turnEntries.get(turnId);
    if (!entries || entries.length === 0) return null;
    const tools = extractTurnTools(entries);
    const text = extractTurnAssistantText(turnId, entries);
    const terminal = entries.find((entry) => entry.id === `terminal:${turnId}`);
    const assistantTerminal = entries.findLast(
      (entry) => entry.kind === "assistant" && entry.textTerminal !== undefined,
    );
    const outcome =
      terminal?.latestTurnOutcome ??
      (assistantTerminal?.textTerminal === "errored"
        ? "failed"
        : assistantTerminal?.textTerminal);
    if (
      outcome === "interrupted" ||
      terminal?.terminalErrorCode === "interrupted" ||
      terminal?.terminalErrorCode === "cancelled"
    ) {
      return { status: "interrupted", text: "", tools };
    }
    if (outcome === "failed" || terminal?.status === "error") {
      return {
        status: "failed",
        text: "",
        tools,
        errorMessage: terminal?.body || "Octos turn failed",
      };
    }
    if (
      outcome === "completed" ||
      entries.some((entry) => entry.turnSettled === true)
    ) {
      return { status: "completed", text, tools };
    }
    return { status: "running", text, tools };
  };

  const messages: StudioChatEntry[] = [];
  for (const tid of turnOrder) {
    const entries = turnEntries.get(tid)!;
    const userEntry = entries.find((entry) => entry.kind === "user");
    if (userEntry) {
      const label =
        displayLabels.get(tid) ?? summarizePromptForDisplay(userEntry.body);
      messages.push({
        id: `u:${tid}`,
        role: "user",
        text: label,
      });
    }
    const outcome = turnOutcome(tid);
    if (outcome?.status === "completed" && outcome.text) {
      const appliedSummary = appliedSummaries.get(tid);
      messages.push({
        id: `a:${tid}`,
        role: "assistant",
        text: outcome.text,
        ...(outcome.tools.length ? { tools: outcome.tools } : {}),
        ...(appliedSummary ? { appliedSummary } : {}),
      });
    }
  }

  let streamingText = "";
  let reasoningActive = false;
  let activeTools: StudioToolCall[] = [];
  if (activeTurnId) {
    const entries = turnEntries.get(activeTurnId) ?? [];
    activeTools = extractTurnTools(entries);
    streamingText = extractTurnAssistantText(activeTurnId, entries);
    const lastStreamRow = entries.findLast(
      (entry) =>
        (entry.kind === "reasoning" || entry.kind === "assistant") &&
        entry.status === "running",
    );
    reasoningActive = lastStreamRow?.kind === "reasoning";
  }

  return {
    messages: messages.slice(-24),
    streamingText,
    reasoningActive,
    activeTools,
    turnOutcome,
  };
}

interface PendingTurnRequest {
  turnId: string;
  onStreamDelta?: ((accumulated: string) => void) | undefined;
  onResultSummary?: ((finalText: string) => string | undefined) | undefined;
  lastStreamed: string;
  resolve: (result: StudioTurnResult) => void;
}

/**
 * Connects Podcast Studio and Video Studio directly to the main conversation's
 * `SessionRecordManager` via `ManagedBackgroundSessionHost`:
 * - Reuses `openOnRecord` / `prepareRetainedCandidateSession` session binding,
 *   workspace & profile validation, and `session/hydrate`.
 * - Reuses pooled-transport `suspendRecords` / `recoverRecords` durable-cursor
 *   reconnect recovery and `turn/state/get` recovery (`retryTurnRecovery`).
 * - Reuses `QueueBackedTurnController` admission, `locallyStartedTurn` guard,
 *   and cancellation (`interrupt` / `interruptingTurnId`).
 * - Reuses `SessionInteractionLedger` generation-guarded approval resolution.
 */
export function useStudioAgent({
  client,
  sessionHost,
  kind,
  workspaceRoot,
  language,
  initialPermission,
  permissionEditable = true,
}: UseStudioAgentOptions) {
  const zh = language === "zh";
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [effort, setEffort] = useState<ReasoningEffort | undefined>("none");
  const [overridePermission, setOverridePermission] =
    useState<PermissionProfileSelection | null>(null);
  const permission =
    overridePermission ?? initialPermission ?? DEFAULT_STUDIO_PERMISSION;
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [deepResearch, setDeepResearch] = useState(false);
  const [running, setRunning] = useState(false);
  const [interrupting, setInterrupting] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [turnRecovery, setTurnRecovery] = useState<TurnRecoveryState | null>(
    null,
  );
  const [elapsedSec, setElapsedSec] = useState(0);
  const [streamingText, setStreamingText] = useState("");
  const [reasoningActive, setReasoningActive] = useState(false);
  const [activeTools, setActiveTools] = useState<StudioToolCall[]>([]);
  const [messages, setMessages] = useState<StudioChatEntry[]>([]);
  const [pendingApproval, setPendingApproval] =
    useState<ApprovalRequested | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sessionIdRef = useRef<string | null>(null);
  const recordRef = useRef<SessionRecord<OctosUiClient> | null>(null);
  const configuredSessionIdsRef = useRef<Set<string>>(new Set());
  const openAbortRef = useRef<AbortController | null>(null);
  const permissionRef = useRef<PermissionProfileSelection>(permission);
  permissionRef.current = permission;
  const pendingTurnRef = useRef<PendingTurnRequest | null>(null);
  const displayLabelsRef = useRef<Map<string, string>>(new Map());
  const appliedSummariesRef = useRef<Map<string, string>>(new Map());
  const toolCountsRef = useRef<Map<string, number>>(new Map());
  const preToolOffsetsRef = useRef<Map<string, number>>(new Map());
  const openingRef = useRef(false);
  const stopRequestedTurnIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!running) {
      setElapsedSec(0);
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [running]);

  const settlePendingTurn = useCallback((result: StudioTurnResult) => {
    const pending = pendingTurnRef.current;
    if (!pending) return;
    pendingTurnRef.current = null;
    if (stopRequestedTurnIdRef.current === pending.turnId) {
      stopRequestedTurnIdRef.current = null;
    }
    pending.resolve(result);
  }, []);

  const syncFromRecord = useCallback(
    (record: SessionRecord<OctosUiClient> | null) => {
      const transportStatus = sessionHost.connectionStatus();
      const transportReconnecting =
        Boolean(sessionIdRef.current) && transportStatus === "connecting";

      if (!record) {
        setRunning(openingRef.current);
        setInterrupting(false);
        setReconnecting(transportReconnecting);
        setTurnRecovery(null);
        setStreamingText("");
        setReasoningActive(false);
        setActiveTools([]);
        setPendingApproval(null);
        return;
      }

      recordRef.current = record;
      const runtimeSnap = record.runtime.getSnapshot();
      const queue = record.controller.queueSnapshot();
      const activeTurnId = queue.active?.turnId ?? null;
      const recovery = record.controller.turnRecoveryNow();
      const stopTarget = stopRequestedTurnIdRef.current;
      if (stopTarget) {
        const stillLive =
          activeTurnId === stopTarget ||
          queue.pending.some((item) => item.turnId === stopTarget) ||
          pendingTurnRef.current?.turnId === stopTarget;
        if (!stillLive) {
          stopRequestedTurnIdRef.current = null;
        } else if (
          activeTurnId === stopTarget &&
          record.controller.interruptibleNow()
        ) {
          stopRequestedTurnIdRef.current = null;
          void record.controller.interrupt();
        }
      }
      const isInterrupting =
        Boolean(record.controller.interruptingTurnIdNow()) ||
        Boolean(stopRequestedTurnIdRef.current);
      const isBusy =
        openingRef.current ||
        Boolean(activeTurnId) ||
        queue.pending.length > 0 ||
        Boolean(record.controller.dispatchingTurnIdNow());
      const isReconnecting =
        transportReconnecting ||
        runtimeSnap.phase === "recovering" ||
        runtimeSnap.phase === "reconnecting" ||
        runtimeSnap.phase === "reconnect_wait";

      // Track pre-tool assistant text offset whenever a new tool starts in a
      // turn so legacy single-row deltas never glue pre-tool text onto the
      // final post-tool script or prompt.
      if (activeTurnId) {
        const turnTools = record.timeline.filter(
          (entry) => entry.turnId === activeTurnId && entry.kind === "tool",
        );
        const prevCount = toolCountsRef.current.get(activeTurnId) ?? 0;
        if (turnTools.length > prevCount) {
          toolCountsRef.current.set(activeTurnId, turnTools.length);
          const singleAssistant = record.timeline.find(
            (entry) =>
              entry.turnId === activeTurnId && entry.kind === "assistant",
          );
          if (singleAssistant) {
            preToolOffsetsRef.current.set(
              activeTurnId,
              singleAssistant.body.length,
            );
          }
        }
      }

      const projected = projectStudioTimeline(
        record.timeline,
        activeTurnId,
        displayLabelsRef.current,
        appliedSummariesRef.current,
        preToolOffsetsRef.current,
      );

      const currentInteraction = record.interactions.current(record.scope);
      setPendingApproval(currentInteraction?.approval ?? null);
      setRunning(isBusy);
      setInterrupting(isInterrupting);
      setReconnecting(isReconnecting);
      setTurnRecovery(recovery);
      setStreamingText(projected.streamingText);
      setReasoningActive(projected.reasoningActive);
      setActiveTools(projected.activeTools);
      setMessages(projected.messages);
      if (runtimeSnap.phase === "error" && runtimeSnap.error) {
        setError(runtimeSnap.error);
      }

      const pending = pendingTurnRef.current;
      if (pending) {
        if (
          activeTurnId === pending.turnId &&
          projected.streamingText &&
          projected.streamingText !== pending.lastStreamed
        ) {
          pending.lastStreamed = projected.streamingText;
          pending.onStreamDelta?.(projected.streamingText);
        }
        const outcome = projected.turnOutcome(pending.turnId);
        if (outcome && outcome.status !== "running") {
          if (outcome.status === "completed") {
            const summary = outcome.text
              ? pending.onResultSummary?.(outcome.text)
              : undefined;
            if (summary) {
              appliedSummariesRef.current.set(pending.turnId, summary);
              const refreshed = projectStudioTimeline(
                record.timeline,
                activeTurnId,
                displayLabelsRef.current,
                appliedSummariesRef.current,
                preToolOffsetsRef.current,
              );
              setMessages(refreshed.messages);
            }
            settlePendingTurn({ status: "completed", text: outcome.text });
          } else if (outcome.status === "interrupted") {
            settlePendingTurn({ status: "interrupted", text: null });
          } else {
            const msg =
              outcome.errorMessage ||
              (zh ? "Octos 生成失败" : "Octos turn failed");
            setError(msg);
            settlePendingTurn({ status: "failed", text: null, error: msg });
          }
        } else if (
          !isBusy &&
          !isReconnecting &&
          !recovery &&
          activeTurnId !== pending.turnId &&
          !queue.pending.some((t) => t.turnId === pending.turnId)
        ) {
          // Turn disappeared from the queue without a terminal (e.g. rejected
          // start or evicted record). Settle honestly so callers can roll back.
          const msg =
            runtimeSnap.error ||
            (zh ? "Octos 请求未完成" : "Octos turn did not complete");
          setError(msg);
          settlePendingTurn({ status: "failed", text: null, error: msg });
        }
      }
    },
    [sessionHost, settlePendingTurn, zh],
  );

  // Subscribe to the shared SessionRecordManager so reconnect recovery,
  // hydrate reconciliation, approvals, and terminals update Studio automatically.
  useEffect(() => {
    const sync = () => {
      const sid = sessionIdRef.current;
      const live = sid ? sessionHost.getRecord(sid) : null;
      if (sid && !live && pendingTurnRef.current && !openingRef.current) {
        // Record was retired (e.g. explicit disconnect or auth change)
        const msg = zh
          ? "连接已重置，请重试。"
          : "Connection was reset. Please try again.";
        setError(msg);
        settlePendingTurn({ status: "failed", text: null, error: msg });
      }
      syncFromRecord(live);
    };
    const unsubscribe = sessionHost.subscribe(sync);
    sync();
    return unsubscribe;
  }, [sessionHost, settlePendingTurn, syncFromRecord, zh]);

  // Abort any in-flight open when unmounting; do NOT kill a live server turn
  // merely on local unmount because the record belongs to SessionRecordManager.
  useEffect(() => {
    return () => {
      openAbortRef.current?.abort();
      openAbortRef.current = null;
      settlePendingTurn({ status: "interrupted", text: null });
    };
  }, [settlePendingTurn]);

  const getOrOpenRecord = useCallback(
    async (signal: AbortSignal): Promise<SessionRecord<OctosUiClient>> => {
      const requestedWorkspace = (workspaceRoot ?? "").trim();
      const rememberedId = sessionIdRef.current;
      let targetId = rememberedId ?? makeStudioSessionId(kind);
      const existing = sessionHost.getRecord(targetId);
      if (
        existing &&
        existing.runtime.currentAuthority()?.client.status === "connected" &&
        existing.runtime.getSnapshot().phase === "ready" &&
        (!requestedWorkspace ||
          existing.scope.workspaceRoot.trim() === requestedWorkspace)
      ) {
        sessionIdRef.current = existing.scope.sessionId;
        recordRef.current = existing;
        setSessionId(existing.scope.sessionId);
        return existing;
      }
      if (
        existing &&
        requestedWorkspace &&
        existing.scope.workspaceRoot.trim() &&
        existing.scope.workspaceRoot.trim() !== requestedWorkspace
      ) {
        targetId = makeStudioSessionId(kind);
        sessionIdRef.current = null;
        recordRef.current = null;
        setSessionId(null);
      }

      let record: SessionRecord<OctosUiClient>;
      try {
        record = await sessionHost.openSession({
          sessionId: targetId,
          cwd: requestedWorkspace,
          signal,
        });
      } catch (err) {
        if (!rememberedId || !isScopeMismatchError(err)) {
          throw err;
        }
        // The remembered Studio session belongs to another workspace root or
        // profile (e.g. saved before switching folders). Rotate cleanly to a
        // fresh Studio session bound to the active workspace root.
        const staleRecord = sessionHost.getRecord(targetId);
        if (staleRecord) sessionHost.evictSession(staleRecord);
        const freshId = makeStudioSessionId(kind);
        sessionIdRef.current = null;
        recordRef.current = null;
        setSessionId(null);
        record = await sessionHost.openSession({
          sessionId: freshId,
          cwd: requestedWorkspace,
          signal,
        });
      }
      signal.throwIfAborted();
      const boundId = record.scope.sessionId;
      sessionIdRef.current = boundId;
      recordRef.current = record;
      setSessionId(boundId);

      const liveClient = record.runtime.currentAuthority()?.client ?? client;
      if (!configuredSessionIdsRef.current.has(boundId)) {
        configuredSessionIdsRef.current.add(boundId);
        const title =
          kind === "podcast"
            ? zh
              ? "播客工作室"
              : "Podcast Studio"
            : zh
              ? "视频工作室"
              : "Video Studio";
        await liveClient
          .setSessionTitle({ session_id: boundId, title })
          .catch(() => undefined);
      }
      return record;
    },
    [client, kind, sessionHost, workspaceRoot, zh],
  );

  // Studio has its own server session. A workspace label or a previously
  // configured title says nothing about that session's current permissions.
  const applyPermission = useCallback(
    async (
      record: SessionRecord<OctosUiClient>,
      target: PermissionProfileSelection,
    ) => {
      const authority = record.runtime.currentAuthority();
      const failure = zh
        ? "无法确认工作室权限，未发送请求。"
        : "Could not confirm Studio permissions. No prompt was sent.";
      if (!authority) throw new Error(failure);
      const session_id = record.scope.sessionId;
      const { capabilities, client: live } = authority;
      const editable =
        permissionEditable &&
        supportsMethod(capabilities, CORE_UI_METHODS.PERMISSION_PROFILE_SET);
      if (
        !editable &&
        !supportsMethod(capabilities, CORE_UI_METHODS.PERMISSION_PROFILE_LIST)
      ) {
        throw new Error(failure);
      }
      const result = editable
        ? await live.setPermissionProfile({ session_id, update: target })
        : await live.listPermissionProfiles({ session_id });
      if (
        !record.runtime.isCurrent(authority) ||
        result.session_id !== session_id ||
        ("applied" in result && !result.applied) ||
        result.current.mode !== target.mode ||
        result.current.network !== target.network
      )
        throw new Error(failure);
    },
    [permissionEditable, zh],
  );

  const ensureRecord = useCallback(
    async (target?: PermissionProfileSelection) => {
      openAbortRef.current?.abort();
      const abort = new AbortController();
      openAbortRef.current = abort;
      openingRef.current = true;
      try {
        const record = await getOrOpenRecord(abort.signal);
        abort.signal.throwIfAborted();
        if (target) {
          await applyPermission(record, target);
          abort.signal.throwIfAborted();
          setPermissionError(null);
        }
        return record;
      } finally {
        if (openAbortRef.current === abort) {
          openAbortRef.current = null;
          openingRef.current = false;
          syncFromRecord(recordRef.current);
        }
      }
    },
    [applyPermission, getOrOpenRecord, syncFromRecord],
  );

  const selectPermission = useCallback(
    async (next: PermissionProfileSelection) => {
      if (!permissionEditable || openingRef.current) return;
      setPermissionError(null);
      const sid = sessionIdRef.current;
      const record = sid ? sessionHost.getRecord(sid) : null;
      if (!record?.runtime.currentAuthority()) {
        setOverridePermission(next);
        return;
      }
      setPermissionBusy(true);
      try {
        await applyPermission(record, next);
        setOverridePermission(next);
      } catch (err) {
        setPermissionError(
          err instanceof Error
            ? err.message
            : zh
              ? "切换网络/权限失败"
              : "Failed to update permission profile",
        );
      } finally {
        setPermissionBusy(false);
      }
    },
    [applyPermission, permissionEditable, sessionHost, zh],
  );

  const stop = useCallback(() => {
    if (openAbortRef.current) {
      openAbortRef.current.abort();
      openingRef.current = false;
      openAbortRef.current = null;
      setRunning(false);
    }
    const sid = sessionIdRef.current;
    const record =
      (sid ? sessionHost.getRecord(sid) : null) ?? recordRef.current;
    if (!record) return;
    if (record.controller.interruptibleNow()) {
      stopRequestedTurnIdRef.current = null;
      void record.controller.interrupt();
      return;
    }
    const pendingId =
      record.controller.queueSnapshot().active?.turnId ??
      pendingTurnRef.current?.turnId ??
      null;
    if (pendingId) {
      // Turn start is still awaiting server admission (`locallyStartedTurn`).
      // Record the stop intent so `syncFromRecord` dispatches `turn/interrupt`
      // the instant the server accepts the turn.
      stopRequestedTurnIdRef.current = pendingId;
      setInterrupting(true);
    }
  }, [sessionHost]);

  const retryTurnRecovery = useCallback(() => {
    const sid = sessionIdRef.current;
    const record =
      (sid ? sessionHost.getRecord(sid) : null) ?? recordRef.current;
    if (!record) return;
    void record.controller.retryTurnRecovery();
  }, [sessionHost]);

  const continueWithoutTurn = useCallback(() => {
    const sid = sessionIdRef.current;
    const record =
      (sid ? sessionHost.getRecord(sid) : null) ?? recordRef.current;
    if (!record) return;
    record.controller.continueWithoutTurn();
    settlePendingTurn({ status: "interrupted", text: null });
  }, [sessionHost, settlePendingTurn]);

  const restoreConversation = useCallback(
    (savedSessionId: string | null) => {
      if (pendingTurnRef.current || running) return;
      if (!savedSessionId) return;
      sessionIdRef.current = savedSessionId;
      setSessionId(savedSessionId);
      const existing = sessionHost.getRecord(savedSessionId);
      if (existing) {
        syncFromRecord(existing);
      } else if (sessionHost.connectionStatus() === "connected") {
        // Hydrate the remembered Studio session on the shared pooled transport
        // so server history and any still-running turn reattach seamlessly.
        void ensureRecord().catch(() => undefined);
      }
    },
    [ensureRecord, running, sessionHost, syncFromRecord],
  );

  const resetConversation = useCallback(() => {
    openAbortRef.current?.abort();
    openAbortRef.current = null;
    openingRef.current = false;
    stopRequestedTurnIdRef.current = null;
    settlePendingTurn({ status: "interrupted", text: null });
    const sid = sessionIdRef.current;
    const record =
      (sid ? sessionHost.getRecord(sid) : null) ?? recordRef.current;
    if (record) {
      if (record.controller.interruptibleNow()) {
        void record.controller.interrupt();
      }
      sessionHost.evictSession(record);
    }
    sessionIdRef.current = null;
    recordRef.current = null;
    displayLabelsRef.current.clear();
    appliedSummariesRef.current.clear();
    toolCountsRef.current.clear();
    preToolOffsetsRef.current.clear();
    setSessionId(null);
    setMessages([]);
    setStreamingText("");
    setReasoningActive(false);
    setActiveTools([]);
    setPendingApproval(null);
    setTurnRecovery(null);
    setInterrupting(false);
    setRunning(false);
    setError(null);
  }, [sessionHost, settlePendingTurn]);

  const respondApproval = useCallback(
    async (decision: "approve" | "deny", scope?: "session") => {
      const sid = sessionIdRef.current;
      const record =
        (sid ? sessionHost.getRecord(sid) : null) ?? recordRef.current;
      if (!record) return;
      try {
        await record.interactions.respondApproval(decision, scope ?? "request");
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : zh
              ? "提交工具确认失败"
              : "Failed to respond to approval",
        );
      }
    },
    [sessionHost, zh],
  );

  const uploadMedia = useCallback(
    async (file: File, signal?: AbortSignal): Promise<TurnMedia> => {
      const record = await ensureRecord();
      const authority = record.runtime.currentAuthority();
      if (!authority || !authority.capabilities) {
        throw new Error(
          zh
            ? "当前会话未连接，无法上传附件。"
            : "Studio session is not connected.",
        );
      }
      const mediaApi = await authority.client.mediaCommands(
        record.scope.sessionId,
        record.scope.profileId,
        authority.capabilities,
      );
      return await mediaApi.upload(file, signal);
    },
    [ensureRecord, zh],
  );

  const sendTurn = useCallback(
    async (opts: {
      displayLabel: string;
      promptText: string;
      media?: readonly TurnMedia[] | undefined;
      onStreamDelta?: (accumulated: string) => void;
      onResultSummary?: (finalText: string) => string | undefined;
    }): Promise<StudioTurnResult> => {
      setError(null);
      setRunning(true);
      setStreamingText("");
      setReasoningActive(false);
      setActiveTools([]);

      let record: SessionRecord<OctosUiClient>;
      try {
        if (permissionBusy)
          throw new Error(
            zh
              ? "正在切换权限，请稍后重试。"
              : "Wait for the permission change to finish.",
          );
        record = await ensureRecord(permission);
        const current = permissionRef.current;
        if (
          current.mode !== permission.mode ||
          current.network !== permission.network
        ) {
          throw new Error(
            zh
              ? "工作室权限已更改，请重新发送。"
              : "Studio permissions changed. Please resend.",
          );
        }
      } catch (err) {
        setRunning(false);
        const message =
          err instanceof Error
            ? err.message
            : zh
              ? "打开 Octos 会话失败"
              : "Failed to open Octos Studio session";
        if (
          err instanceof Error &&
          (err.name === "AbortError" || err.message.includes("cancelled"))
        ) {
          return { status: "interrupted", text: null };
        }
        setError(message);
        return { status: "failed", text: null, error: message };
      }

      if (pendingTurnRef.current) {
        settlePendingTurn({ status: "interrupted", text: null });
      }

      const turnId = randomUUID();
      displayLabelsRef.current.set(turnId, opts.displayLabel);

      return new Promise<StudioTurnResult>((resolve) => {
        pendingTurnRef.current = {
          turnId,
          onStreamDelta: opts.onStreamDelta,
          onResultSummary: opts.onResultSummary,
          lastStreamed: "",
          resolve,
        };

        const accepted = record.controller.enqueueTurn({
          turnId,
          text: opts.promptText,
          ...(effort ? { reasoningEffort: effort } : {}),
          ...(opts.media && opts.media.length > 0
            ? { media: [...opts.media] }
            : {}),
        });
        if (!accepted) {
          const message =
            record.runtime.getSnapshot().error ||
            (zh
              ? "当前会话暂时无法提交新任务，请检查连接或等待上一轮恢复完成。"
              : "This Studio session cannot accept a new turn right now.");
          setError(message);
          setRunning(false);
          settlePendingTurn({ status: "failed", text: null, error: message });
          return;
        }
        syncFromRecord(record);
      });
    },
    [
      effort,
      ensureRecord,
      permission,
      permissionBusy,
      settlePendingTurn,
      syncFromRecord,
      zh,
    ],
  );

  return {
    sessionId,
    effort,
    setEffort,
    permission,
    permissionBusy,
    permissionError,
    selectPermission,
    deepResearch,
    setDeepResearch,
    running,
    interrupting,
    reconnecting,
    turnRecovery,
    elapsedSec,
    streamingText,
    reasoningActive,
    activeTools,
    messages,
    pendingApproval,
    error,
    clearError: () => setError(null),
    sendTurn,
    uploadMedia,
    stop,
    retryTurnRecovery,
    continueWithoutTurn,
    restoreConversation,
    resetConversation,
    respondApproval,
  };
}
