import { useCallback, useEffect, useRef, useState } from "react";
import {
  supportsSessionRemotePr,
  type PullRequestChecks,
  type PullRequestInfo,
  type RemoteStatus,
  type SessionRemoteCommands,
} from "@octos-org/octoscode-client/remote-pr";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { errorMessage } from "../../shared/errors.ts";

export interface SessionRemoteState {
  supported: boolean;
  status: RemoteStatus | null;
  pr: PullRequestInfo | null;
  checks: PullRequestChecks | null;
  busy: "push" | "create" | "refresh" | null;
  /** `kind` is Core's `error.data.kind` (`approval_denied`, `push_failed`, …). */
  error: { kind: string | null; message: string } | null;
  pushed: boolean;
  refresh: () => Promise<void>;
  push: () => Promise<void>;
  createPr: (pr: {
    title: string;
    body: string;
    draft: boolean;
  }) => Promise<void>;
}

const CHECKS_POLL_MS = 15_000;

function failure(reason: unknown): { kind: string | null; message: string } {
  const data = (reason as { data?: { kind?: unknown } } | null)?.data;
  return {
    kind: typeof data?.kind === "string" ? data.kind : null,
    message: errorMessage(reason),
  };
}

/** N191: the session's branch on its forge, its pull request and CI checks. */
export function useSessionRemote({
  client,
  capabilities,
  sessionId,
  sessionRef,
  refreshKey,
}: {
  client: OctosUiClient | null;
  capabilities: UiProtocolCapabilities | null | undefined;
  sessionId: string | null;
  sessionRef?: string | null;
  refreshKey?: string | null;
}): SessionRemoteState {
  const supported = Boolean(
    client && sessionId && supportsSessionRemotePr(capabilities),
  );
  const [status, setStatus] = useState<RemoteStatus | null>(null);
  const [pr, setPr] = useState<PullRequestInfo | null>(null);
  const [checks, setChecks] = useState<PullRequestChecks | null>(null);
  const [busy, setBusy] = useState<SessionRemoteState["busy"]>(null);
  const [error, setError] = useState<SessionRemoteState["error"]>(null);
  const [pushed, setPushed] = useState(false);
  const scopeKey = supported ? `${sessionId}|${sessionRef ?? ""}` : "";
  const scopeRef = useRef(scopeKey);
  scopeRef.current = scopeKey;
  const commandsRef = useRef<{
    key: string;
    commands: Promise<SessionRemoteCommands>;
  } | null>(null);

  const commands = useCallback(() => {
    if (!client || !sessionId) throw new Error("Open a session first.");
    if (commandsRef.current?.key !== scopeKey)
      commandsRef.current = {
        key: scopeKey,
        commands: client.sessionRemoteCommands(
          sessionId,
          sessionRef ?? undefined,
        ),
      };
    return commandsRef.current.commands;
  }, [client, scopeKey, sessionId, sessionRef]);

  /** Runs `work` for this scope; a late answer for another session is dropped. */
  const run = useCallback(
    async (
      kind: NonNullable<SessionRemoteState["busy"]>,
      work: (remote: SessionRemoteCommands) => Promise<void>,
    ) => {
      const scope = scopeRef.current;
      setBusy(kind);
      setError(null);
      try {
        await work(await commands());
      } catch (reason) {
        if (scope === scopeRef.current) setError(failure(reason));
      } finally {
        if (scope === scopeRef.current) setBusy(null);
      }
    },
    [commands],
  );

  const readPr = useCallback(
    async (remote: SessionRemoteCommands, number?: number) => {
      const scope = scopeRef.current;
      const result = await remote.prStatus(number);
      if (scope !== scopeRef.current) return;
      setPr(result.pr);
      setChecks(result.pr ? result.checks : null);
    },
    [],
  );

  const refresh = useCallback(
    () =>
      run("refresh", async (remote) => {
        const scope = scopeRef.current;
        const next = await remote.status();
        if (scope !== scopeRef.current) return;
        setStatus(next);
        if (next.tokenConfigured) await readPr(remote);
      }),
    [readPr, run],
  );

  // Another session starts blank; a settled turn re-reads this one in place.
  const shownScopeRef = useRef(scopeKey);
  useEffect(() => {
    if (shownScopeRef.current !== scopeKey) {
      shownScopeRef.current = scopeKey;
      setStatus(null);
      setPr(null);
      setChecks(null);
    }
    setError(null);
    setPushed(false);
    if (scopeKey) void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, refreshKey]);

  const prNumber = pr?.number;
  const pending = checks?.state === "pending";
  useEffect(() => {
    if (!scopeKey || !prNumber || !pending) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void commands()
        .then((remote) => readPr(remote, prNumber))
        .catch(() => undefined);
    }, CHECKS_POLL_MS);
    return () => window.clearInterval(timer);
  }, [commands, pending, prNumber, readPr, scopeKey]);

  return {
    supported,
    status,
    pr,
    checks,
    busy,
    error,
    pushed,
    refresh,
    push: () =>
      run("push", async (remote) => {
        const scope = scopeRef.current;
        setPushed(false);
        await remote.push();
        if (scope !== scopeRef.current) return;
        setPushed(true);
        const next = await remote.status();
        if (scope !== scopeRef.current) return;
        setStatus(next);
        if (next.tokenConfigured) await readPr(remote, prNumber);
      }),
    createPr: (input) =>
      run("create", async (remote) => {
        const scope = scopeRef.current;
        const created = await remote.createPr(input);
        if (scope !== scopeRef.current) return;
        setPr(created);
        await readPr(remote, created.number);
      }),
  };
}
