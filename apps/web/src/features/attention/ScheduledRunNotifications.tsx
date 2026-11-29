import { useEffect, useMemo, useRef, useState } from "react";
import type { CronJob } from "@octos-org/octoscode-client/cron";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { serverTimeRange } from "../cron/server-clock.ts";
import { useRunOutcomes } from "../cron/use-run-outcomes.ts";
import type { BackgroundTurnSessionScope } from "../session/background-turn-manager.ts";
import type { AttentionState } from "./model.ts";

interface Props {
  client: OctosUiClient;
  capabilities: UiProtocolCapabilities;
  sessionId: string;
  sessions: readonly BackgroundTurnSessionScope[];
  notify(
    scope: BackgroundTurnSessionScope,
    id: string,
    state: AttentionState,
  ): void;
}

/** Mounted while the opted-in page is hidden. cron/list records delivery;
 * the same linked turn as the scheduled-tasks page establishes completion. */
export function ScheduledRunNotifications({
  client,
  capabilities,
  sessionId,
  sessions,
  notify,
}: Props) {
  const [snapshot, setSnapshot] = useState<{
    jobs: CronJob[];
    at: number;
  } | null>(null);
  const lastRuns = useRef(new Map<string, string | null>());
  const running = useRef(new Map<string, string>());
  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout>;
    lastRuns.current.clear();
    running.current.clear();
    setSnapshot(null);
    const read = async () => {
      try {
        const commands = await client.cronCommands(capabilities);
        if (!current) return;
        const list = await commands.list(sessionId);
        if (current) setSnapshot({ jobs: list.jobs, at: performance.now() });
      } catch {
        // A missed snapshot cannot establish a run's outcome. Retry on the next read.
      } finally {
        if (current) timer = setTimeout(read, 30000);
      }
    };
    void read();
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [client, capabilities, sessionId]);
  const jobs = useMemo(
    () =>
      snapshot?.jobs.filter((job) =>
        sessions.some((s) => s.sessionId === job.originSessionId),
      ) ?? null,
    [snapshot, sessions],
  );
  const clock = useMemo(
    () => snapshot && serverTimeRange(snapshot.jobs, snapshot.at),
    [snapshot],
  );
  const { outcomes } = useRunOutcomes(
    client,
    jobs,
    clock,
    snapshot?.at ?? 0,
    false,
  );
  useEffect(() => {
    for (const job of jobs ?? []) {
      const outcome = outcomes.get(job.id);
      const at = job.lastRun ?? null;
      if (!lastRuns.current.has(job.id)) lastRuns.current.set(job.id, at);
      if (!outcome || !at) continue;
      if (outcome.kind === "running") running.current.set(job.id, at);
      if (
        outcome.kind !== "succeeded" &&
        outcome.kind !== "failed" &&
        outcome.kind !== "undelivered"
      )
        continue;
      if (
        lastRuns.current.get(job.id) === at &&
        running.current.get(job.id) !== at
      )
        continue;
      lastRuns.current.set(job.id, at);
      running.current.delete(job.id);
      const scopes = sessions.filter(
        (s) => s.sessionId === job.originSessionId,
      );
      if (scopes.length === 1)
        notify(
          scopes[0]!,
          "turnId" in outcome ? outcome.turnId : `cron:${job.id}:${at}`,
          outcome.kind === "succeeded" ? "completed" : "failed",
        );
    }
  }, [jobs, outcomes, sessions, notify]);
  return null;
}
