import { useCallback, useEffect, useRef, useState } from "react";
import {
  supportsSessionWorktree,
  type SessionWorktreeHandoffMode,
  type SessionWorktreeInfo,
} from "@octos-org/octoscode-client/worktree";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { errorMessage } from "../../shared/errors.ts";

export interface SessionWorktreeState {
  supported: boolean;
  info: SessionWorktreeInfo | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
  errorKind: string | null;
  errorBranch: string | null;
  notice: string | null;
  refresh: () => Promise<void>;
  create: (branch?: string) => Promise<SessionWorktreeInfo | null>;
  handoff: (
    mode: SessionWorktreeHandoffMode,
    options?: { commitMessage?: string; cleanup?: boolean },
  ) => Promise<boolean>;
  cleanup: (options?: {
    force?: boolean;
    deleteBranch?: boolean;
  }) => Promise<boolean>;
}

function readRpcErrorData(reason: unknown): {
  kind: string | null;
  branch: string | null;
} {
  if (!reason || typeof reason !== "object") {
    return { kind: null, branch: null };
  }
  const data = (reason as { data?: unknown }).data;
  if (!data || typeof data !== "object") {
    return { kind: null, branch: null };
  }
  const record = data as Record<string, unknown>;
  return {
    kind: typeof record.kind === "string" ? record.kind : null,
    branch: typeof record.branch === "string" ? record.branch : null,
  };
}

export function useSessionWorktree({
  client,
  capabilities,
  sessionId,
  sessionRef,
  refreshToken,
  onMutated,
}: {
  client: OctosUiClient | null;
  capabilities: UiProtocolCapabilities | null | undefined;
  sessionId: string | null;
  sessionRef?: string | null;
  refreshToken?: number;
  onMutated?: () => void;
}): SessionWorktreeState {
  const supported = Boolean(
    client && sessionId && supportsSessionWorktree(capabilities),
  );
  const [info, setInfo] = useState<SessionWorktreeInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<string | null>(null);
  const [errorBranch, setErrorBranch] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const scopeKey = `${sessionId ?? ""}|${sessionRef ?? ""}`;
  const scopeRef = useRef(scopeKey);
  scopeRef.current = scopeKey;
  const reqIdRef = useRef(0);

  const resetMessages = () => {
    setError(null);
    setErrorKind(null);
    setErrorBranch(null);
    setNotice(null);
  };

  const refresh = useCallback(async () => {
    if (!supported || !client || !sessionId) {
      setInfo(null);
      setLoading(false);
      return;
    }
    const reqId = ++reqIdRef.current;
    const expectedScope = scopeRef.current;
    setLoading(true);
    try {
      const result = await client.getSessionWorktreeStatus({
        session_id: sessionId,
        ...(sessionRef ? { session_ref: sessionRef } : {}),
      });
      if (reqId !== reqIdRef.current || expectedScope !== scopeRef.current)
        return;
      setInfo(result.worktree);
    } catch {
      if (reqId !== reqIdRef.current || expectedScope !== scopeRef.current)
        return;
    } finally {
      if (reqId === reqIdRef.current && expectedScope === scopeRef.current) {
        setLoading(false);
      }
    }
  }, [client, sessionId, sessionRef, supported]);

  useEffect(() => {
    setInfo(null);
    resetMessages();
    if (!supported) return;
    void refresh();
  }, [scopeKey, supported, refresh]);

  useEffect(() => {
    if (!supported || !refreshToken) return;
    void refresh();
  }, [refreshToken, supported, refresh]);

  const create = useCallback(
    async (branch?: string): Promise<SessionWorktreeInfo | null> => {
      if (!supported || !client || !sessionId) return null;
      const expectedScope = scopeRef.current;
      resetMessages();
      setBusy(true);
      try {
        const result = await client.createSessionWorktree({
          session_id: sessionId,
          ...(sessionRef ? { session_ref: sessionRef } : {}),
          ...(branch ? { branch } : {}),
        });
        if (expectedScope !== scopeRef.current) return null;
        setInfo(result.worktree);
        if (result.worktree) {
          setNotice(`created:${result.worktree.branch}`);
        }
        onMutated?.();
        return result.worktree;
      } catch (reason) {
        if (expectedScope !== scopeRef.current) return null;
        const parsed = readRpcErrorData(reason);
        setErrorKind(parsed.kind);
        setErrorBranch(parsed.branch);
        setError(errorMessage(reason));
        return null;
      } finally {
        if (expectedScope === scopeRef.current) setBusy(false);
      }
    },
    [client, onMutated, sessionId, sessionRef, supported],
  );

  const handoff = useCallback(
    async (
      mode: SessionWorktreeHandoffMode,
      options?: { commitMessage?: string; cleanup?: boolean },
    ): Promise<boolean> => {
      if (!supported || !client || !sessionId) return false;
      const expectedScope = scopeRef.current;
      resetMessages();
      setBusy(true);
      try {
        const result = await client.handoffSessionWorktree({
          session_id: sessionId,
          ...(sessionRef ? { session_ref: sessionRef } : {}),
          mode,
          ...(options?.commitMessage?.trim()
            ? { commit_message: options.commitMessage.trim() }
            : {}),
          cleanup: options?.cleanup === true,
        });
        if (expectedScope !== scopeRef.current) return false;
        setInfo(result.worktree);
        setNotice(
          result.merged
            ? `merged:${result.branch}`
            : `kept_branch:${result.branch}`,
        );
        onMutated?.();
        return true;
      } catch (reason) {
        if (expectedScope !== scopeRef.current) return false;
        const parsed = readRpcErrorData(reason);
        setErrorKind(parsed.kind);
        setErrorBranch(parsed.branch);
        setError(errorMessage(reason));
        void refresh();
        return false;
      } finally {
        if (expectedScope === scopeRef.current) setBusy(false);
      }
    },
    [client, onMutated, refresh, sessionId, sessionRef, supported],
  );

  const cleanup = useCallback(
    async (options?: {
      force?: boolean;
      deleteBranch?: boolean;
    }): Promise<boolean> => {
      if (!supported || !client || !sessionId) return false;
      const expectedScope = scopeRef.current;
      resetMessages();
      setBusy(true);
      try {
        const result = await client.cleanupSessionWorktree({
          session_id: sessionId,
          ...(sessionRef ? { session_ref: sessionRef } : {}),
          force: options?.force === true,
          delete_branch: options?.deleteBranch === true,
        });
        if (expectedScope !== scopeRef.current) return false;
        setInfo(result.worktree);
        setNotice(`cleaned:${result.worktree.branch}`);
        onMutated?.();
        return true;
      } catch (reason) {
        if (expectedScope !== scopeRef.current) return false;
        const parsed = readRpcErrorData(reason);
        setErrorKind(parsed.kind);
        setErrorBranch(parsed.branch);
        setError(errorMessage(reason));
        return false;
      } finally {
        if (expectedScope === scopeRef.current) setBusy(false);
      }
    },
    [client, onMutated, sessionId, sessionRef, supported],
  );

  return {
    supported,
    info,
    loading,
    busy,
    error,
    errorKind,
    errorBranch,
    notice,
    refresh,
    create,
    handoff,
    cleanup,
  };
}
