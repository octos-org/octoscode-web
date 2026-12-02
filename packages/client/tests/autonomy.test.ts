import { describe, expect, it } from "vitest";
import * as a from "../src/autonomy.ts";
import { makeCaps } from "./fixtures/caps.ts";

const scope = { session_id: "s1", profile_id: "dev" };
const GOAL_RECORD = {
  goal_id: "goal_01",
  objective: "Ship the parity slice",
  status: "active",
  token_budget: 300_000,
  tokens_used: 1_200,
  time_used_seconds: 45,
  created_at_ms: 1_700_000_000_000,
  updated_at_ms: 1_700_000_000_500,
};
const LOOP_RECORD = {
  loop_id: "loop_01",
  ...scope,
  prompt: "Check the deploy",
  mode: "fixed_interval",
  interval_seconds: 60,
  status: "active",
  next_run_at_ms: 1_700_000_060_000,
  expires_at_ms: 1_700_086_400_000,
  created_at_ms: 1_700_000_000_000,
  updated_at_ms: 1_700_000_000_000,
};
const MONITOR_RECORD = {
  monitor_id: "monitor_01",
  ...scope,
  name: "watch-build",
  argv: ["./scripts/watch.sh"],
  filter_regex: "ERROR.*",
  mode: "poll",
  interval_seconds: 30,
  batch_ms: 500,
  max_events_per_hour: 60,
  persistent: false,
  status: "active",
  fires_used: 0,
  expires_at_ms: 1_700_003_600_000,
  created_at_ms: 1_700_000_000_000,
  updated_at_ms: 1_700_000_000_000,
};
const AGENT_RECORD = {
  agent_id: "agent_01",
  session_id: "s1",
  path: "/repo/src/app.ts",
  role: "implementer",
  nickname: "impl-1",
  backend_kind: "builtin",
  status: "running",
  profile_id: "dev",
  created_at_ms: 1_700_000_000_000,
  updated_at_ms: 1_700_000_000_000,
  artifact_count: 0,
  artifacts: [],
};
const capabilities = (methods: string[], features: string[] = []) =>
  makeCaps({ methods, features });

describe("autonomy capability gating", () => {
  it("requires both the method and its gating feature", () => {
    expect(
      a.parseAutonomyCapabilities(
        capabilities(["session/goal/set"], ["coding.goal_runtime.v1"]),
      ).goalSet,
    ).toBe(true);
    expect(
      a.parseAutonomyCapabilities(capabilities(["session/goal/set"], []))
        .goalSet,
    ).toBe(false);
    expect(
      a.parseAutonomyCapabilities(capabilities([], ["coding.goal_runtime.v1"]))
        .goalSet,
    ).toBe(false);
  });
});

describe("session ownership validation", () => {
  it("accepts only the exact owning session", () => {
    expect(a.autonomySessionOwnsResult("s1", "s1")).toBe(true);
    expect(a.autonomySessionOwnsResult("s1", "s2")).toBe(false);
    expect(a.autonomySessionOwnsResult("s1", undefined)).toBe(false);
    expect(a.autonomySessionOwnsResult("s1", 7)).toBe(false);
  });
});

describe("goal contracts", () => {
  it("parses goal get/set/clear results and rejects malformed payloads", () => {
    const get = (goal: unknown) =>
      a.parseSessionGoalGetResult({ ...scope, goal });
    expect(get(GOAL_RECORD)?.goal?.goal_id).toBe("goal_01");
    expect(get(null)?.goal).toBeNull();
    const set = a.parseSessionGoalSetResult({
      ...scope,
      goal: GOAL_RECORD,
      generation: 3,
      transition_actor: "user",
    });
    expect(set?.generation).toBe(3);
    expect(set?.goal.objective).toBe("Ship the parity slice");
    const clear = (goal: unknown) =>
      a.parseSessionGoalClearResult({
        ...scope,
        cleared: true,
        goal,
        generation: 4,
        transition_actor: "user",
      });
    expect(clear(null)?.cleared).toBe(true);
    expect(clear(GOAL_RECORD)).toBeNull();
    expect(a.parseSessionGoalGetResult(scope)).toBeNull();
    expect(get({ ...GOAL_RECORD, token_budget: "300000" })).toBeNull();
    expect(
      a.parseAutonomyGoalRecord({ ...GOAL_RECORD, status: "" }),
    ).toBeNull();
  });

  it("builds goal set params: trims, never defaults a budget, rejects invalid", () => {
    const built = a.buildSessionGoalSetParams({
      session_id: "s1",
      objective: "  Ship it  ",
    });
    expect(built).toEqual({ session_id: "s1", objective: "Ship it" });
    expect("token_budget" in (built ?? {})).toBe(false);
    const full = {
      session_id: "s1",
      objective: "Ship",
      token_budget: 50_000,
      status: "paused" as const,
    };
    expect(a.buildSessionGoalSetParams(full)).toEqual(full);
    for (const invalid of [
      { session_id: "s1", objective: " " },
      { session_id: "s1", objective: "Ship", token_budget: 0 },
      { session_id: "s1", objective: "Ship", token_budget: -5 },
      { session_id: "s1", objective: "Ship", status: "bogus" },
      { session_id: "s1", objective: "Ship", transition_actor: "root" },
      { session_id: "", objective: "x" },
    ])
      expect(a.buildSessionGoalSetParams(invalid)).toBeNull();
  });
});

describe("goal generation admission (#1959)", () => {
  it("admits only newer generations; 0 means legacy", () => {
    expect(
      [
        [3, 4],
        [3, 3],
        [3, 2],
        [5, 4],
        [9, 0],
        [0, 0],
      ].map(([cur, next]) => a.goalEventGenerationAdmits(cur!, next!)),
    ).toEqual([true, false, false, false, true, true]);
    expect(
      a.parseSessionGoalUpdated({
        session_id: "s1",
        goal: GOAL_RECORD,
        transition_actor: "backend",
        generation: 6,
      })?.generation,
    ).toBe(6);
    expect(
      a.parseSessionGoalCleared({
        session_id: "s1",
        cleared: true,
        goal: null,
        transition_actor: "user",
        generation: 7,
      })?.goal,
    ).toBeNull();
  });
});

describe("monitor contracts", () => {
  it("builds monitor create params without inventing options", () => {
    const built = a.buildMonitorCreateParams({
      session_id: "s1",
      name: "  watch-build  ",
      argv: ["./scripts/watch.sh"],
    });
    expect(built).toEqual({
      session_id: "s1",
      name: "watch-build",
      argv: ["./scripts/watch.sh"],
    });
    expect("persistent" in (built ?? {})).toBe(false);
    expect("interval_seconds" in (built ?? {})).toBe(false);
    for (const invalid of [
      { session_id: "s1", name: "w", argv: ["x"], mode: "cron" as never },
      { session_id: "s1", name: "w", argv: [] },
      { session_id: "s1", name: " ", argv: ["x"] },
    ])
      expect(a.buildMonitorCreateParams(invalid)).toBeNull();
  });
});

describe("agent inspection contracts", () => {
  const AGENT = {
    ...AGENT_RECORD,
    artifact_count: 1,
    artifacts: [{ id: "a", title: "Diff", kind: "diff", status: "ready" }],
    output_tail: "still working",
  };

  it("rejects a foreign owner or conflicting envelope ID in agent notifications", () => {
    const parse = (agent: unknown, agentId = "agent_01") =>
      a.parseAutonomyNotification({
        jsonrpc: "2.0",
        method: "agent/updated",
        params: { session_id: "s1", agent_id: agentId, agent },
      });
    expect(parse(AGENT)).not.toBeNull();
    expect(parse({ ...AGENT, session_id: "s1#other" })).toBeNull();
    expect(parse({ ...AGENT, session_id: "foreign" })).toBeNull();
    expect(parse(AGENT, "other-id")).toBeNull();
  });
});

describe("autonomy notifications", () => {
  it("dispatches each autonomy notification method", () => {
    const cases: Array<[string, Record<string, unknown>, string]> = [
      [
        "session/goal/updated",
        { goal: GOAL_RECORD, transition_actor: "user", generation: 2 },
        "goal_updated",
      ],
      [
        "session/goal/cleared",
        { cleared: true, goal: null, transition_actor: "user", generation: 3 },
        "goal_cleared",
      ],
      ["loop/updated", { loop: LOOP_RECORD }, "loop_updated"],
      ["loop/fired", { loop_id: "loop_01" }, "loop_fired"],
      ["monitor/updated", { monitor: MONITOR_RECORD }, "monitor_updated"],
      [
        "monitor/fired",
        { monitor_id: "monitor_01", line_count: 2 },
        "monitor_fired",
      ],
      [
        "monitor/expired",
        { monitor_id: "monitor_01", reason: "timeout" },
        "monitor_expired",
      ],
    ];
    for (const [method, params, kind] of cases) {
      expect(
        a.parseAutonomyNotification({
          jsonrpc: "2.0",
          method,
          params: { session_id: "s1", ...params },
        })?.kind,
      ).toBe(kind);
    }
  });
});

describe("rc12 wire shapes: json! emits explicit null for absent Option fields", () => {
  const LOOP_WITH_NULLS = {
    ...LOOP_RECORD,
    mode: "self_paced",
    interval_seconds: null,
    next_run_at_ms: null,
    last_run_at_ms: null,
  };
  const MONITOR_WITH_NULLS = {
    ...MONITOR_RECORD,
    mode: "stream",
    filter_regex: null,
    interval_seconds: null,
    pause_reason: null,
    goal_id: null,
    last_fired_at_ms: null,
    expires_at_ms: null,
  };
  const AGENT_WITH_NULLS = {
    ...AGENT_RECORD,
    parent_agent_id: null,
    task_id: null,
    title: "impl-1",
    last_task: null,
    summary: null,
    output_tail: null,
    cwd: null,
  };

  it("accepts list/control/fire results carrying nulls", () => {
    const listed = a.parseMonitorListResult({
      ...scope,
      monitors: [MONITOR_WITH_NULLS],
    });
    expect(listed?.monitors).toHaveLength(1);
    expect(listed?.monitors[0]?.filter_regex).toBeUndefined();
    expect(listed?.monitors[0]?.persistent).toBe(MONITOR_RECORD.persistent);
    const controlled = a.parseMonitorControlResult({
      ...scope,
      monitor_id: "monitor_01",
      monitor: {
        ...MONITOR_WITH_NULLS,
        status: "paused",
        pause_reason: "user",
      },
      ok: true,
      status: "paused",
      deleted: false,
    });
    expect(controlled?.monitor.pause_reason).toBe("user");
    const fired = a.parseLoopFireNowResult({
      ...scope,
      loop_id: "loop_01",
      loop: LOOP_WITH_NULLS,
      ok: true,
      status: "queued",
      fire: { queued: true, duplicate: false, continuation_id: 3 },
    });
    expect(fired?.loop.mode).toBe("self_paced");
    expect(fired?.loop.next_run_at_ms).toBeUndefined();
    expect(
      a.parseAutonomyAgentRecord(AGENT_WITH_NULLS)?.parent_agent_id,
    ).toBeUndefined();
    expect(
      a.parseAgentListResult({ ...scope, agents: [AGENT_WITH_NULLS] })?.agents,
    ).toHaveLength(1);
  });
});

describe("scoped list ownership (session_controls_target mirror)", () => {
  it("base-key matching mirrors Core: topic scope sees its base session", () => {
    expect(a.sessionControlsTarget("telegram:1#research", "telegram:1")).toBe(
      true,
    );
    expect(a.sessionControlsTarget("telegram:1", "telegram:1#research")).toBe(
      true,
    );
    expect(a.sessionControlsTarget("telegram:1#a", "telegram:1#b")).toBe(true);
    expect(a.sessionControlsTarget("telegram:1", "telegram:2")).toBe(false);
  });

  const owner = "dev:local:tui";
  const foreign = { session_id: "s2" };
  type Commands = ReturnType<typeof a.createAutonomyCommands>;
  const cases = [
    {
      family: "loop",
      key: "loops",
      rows: [
        { ...LOOP_RECORD, loop_id: "loop_01", session_id: owner },
        { ...LOOP_RECORD, loop_id: "loop_02", session_id: owner + "#other" },
        { ...LOOP_RECORD, loop_id: "loop_03", ...foreign },
      ],
      ids: ["loop_01", "loop_02"],
      read: async (c: Commands) =>
        (await c.loop.listLoops(owner)).loops.map((row) => row.loop_id),
    },
    {
      family: "monitor",
      key: "monitors",
      rows: [
        { ...MONITOR_RECORD, monitor_id: "m1", session_id: owner },
        { ...MONITOR_RECORD, monitor_id: "m2", ...foreign },
      ],
      ids: ["m1"],
      read: async (c: Commands) =>
        (await c.monitor.listMonitors(owner)).monitors.map((r) => r.monitor_id),
    },
    {
      family: "agent",
      key: "agents",
      rows: [
        { ...AGENT_RECORD, agent_id: "a1", session_id: owner },
        { ...AGENT_RECORD, agent_id: "a2", nickname: "impl-2", ...foreign },
      ],
      ids: ["a1"],
      read: async (c: Commands) =>
        (await c.agent.listAgents(owner)).agents.map((row) => row.agent_id),
    },
  ];
  it.each(cases)(
    "scopes a $family list to its base/topic children and enforces the envelope echo",
    async ({ key, rows, ids, read }) => {
      const commands = (session_id: string | null, entries: typeof rows) =>
        a.createAutonomyCommands({
          request: async () => ({
            session_id,
            profile_id: "dev",
            [key]: entries,
          }),
        });
      expect(await read(commands(owner, rows))).toEqual(ids);
      for (const echo of ["s1", null])
        await expect(read(commands(echo, []))).rejects.toThrow(
          /does not exactly match/,
        );
    },
  );
});
