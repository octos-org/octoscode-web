import { describe, expect, it } from "vitest";
import {
  parseConfigCapabilitiesListResult,
  parseLaunchResolveResult,
  parseSessionDeleteResult,
  parseSessionFilesListResult,
  parseSessionListResult,
  parseTokenCostUpdate,
} from "../src/index.ts";
import { parseHistoryPage } from "../src/session-search.ts";
import type { RpcNotification } from "../src/index.ts";
import fixture from "./fixtures/ui-protocol-v1.json";

describe("workspace product contract", () => {
  it("decodes pre-session capabilities and every launch decision", () => {
    expect(
      parseConfigCapabilitiesListResult(
        fixture.config_capabilities_list.result,
      ),
    ).toEqual(fixture.config_capabilities_list.result);
    const { resume, activate } = fixture.launch_resolve.results;
    for (const result of [resume, activate]) {
      expect(parseLaunchResolveResult(result)).toEqual({
        ...result,
        existing_profiles: [],
      });
    }
    expect(
      parseLaunchResolveResult(fixture.launch_resolve.results.cross_profile),
    ).toEqual(fixture.launch_resolve.results.cross_profile);
    expect(
      parseLaunchResolveResult(fixture.launch_resolve.results.no_profile),
    ).toEqual({ decision: "no_profile", existing_profiles: [] });
  });

  it("rejects ambiguous or unbounded launch profile identities", () => {
    const oversized = "p".repeat(65);
    const tooMany = Array.from({ length: 257 }, (_, i) => `profile-${i}`);
    for (const existing_profiles of [
      ["glm", "glm"],
      ["glm", "deepseek"],
      [oversized],
      tooMany,
    ]) {
      expect(
        parseLaunchResolveResult({
          decision: "cross_profile",
          resolved_profile: "deepseek",
          existing_profiles,
        }),
      ).toBeNull();
    }
    expect(
      parseLaunchResolveResult({
        decision: "activate",
        resolved_profile: oversized,
      }),
    ).toBeNull();
  });

  it("decodes session rows and file handles without exposing host paths", () => {
    expect(parseSessionListResult(fixture.session_list.result)).toMatchObject({
      sessions: [{ message_count: 12 }],
    });
    expect(
      parseSessionFilesListResult(fixture.session_files_list.result),
    ).toMatchObject({ files: [{ filename: "check.txt", size_bytes: 42 }] });
    expect(parseSessionDeleteResult(fixture.session_delete.result)).toEqual({});
  });

  it("accepts a history match only in the requested catalog", () => {
    const scope = { work_mode: "code" as const, cwd: "/work" };
    const params = { profile_id: "coding", scope, query: "opaline" };
    const match = {
      id: "coding:api:notes",
      profile_id: "coding",
      workspace_root: "/work",
      work_mode: "code",
      matched: "assistant",
      title: "Notes",
      excerpt: "opaline",
    };
    const page = { matches: [match], incomplete: false, next_cursor: null };
    expect(parseHistoryPage(page, params)).toEqual(page);
    expect(
      parseHistoryPage(page, { ...params, scope: { ...scope, cwd: "/other" } }),
    ).toBeNull();
  });

  it("decodes live token cost and context-window updates", () => {
    expect(
      parseTokenCostUpdate(
        fixture.token_cost_update as unknown as RpcNotification,
      ),
    ).toMatchObject({
      sessionId: "coding:local:main",
      inputTokens: 128_000,
      sessionCost: 0.12,
      contextWindow: 1_000_000,
    });
  });
});
