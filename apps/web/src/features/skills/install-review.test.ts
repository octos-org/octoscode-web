import { describe, expect, it } from "vitest";
import {
  parseSkillRegistry,
  type SkillPackage,
} from "@octos-org/octoscode-client/skills";
import {
  identity,
  registry,
  artifact,
  binary,
  otherCommit,
  receipt,
} from "../../../../../test-fixtures/skills.ts";
import {
  receiptMatchesPlan,
  reviewInstallDecision,
  reviewedInstallErrorKind,
  type InstallReview,
} from "./install-review.ts";

const { packages, serverPlatform } = parseSkillRegistry(registry, "main")!;
const item = packages[0]!;
const plan = { ...identity, artifact };
const source = { repo: identity.repo, branch: "" };
const listed: InstallReview = {
  source,
  standing: "listed",
  package: item,
  serverPlatform,
};
const gate = { methodOffered: true, featureNegotiated: true };
const review = (changes: Partial<InstallReview>) =>
  reviewInstallDecision({ ...listed, ...changes }, gate);
const modify = (changes: Partial<SkillPackage>) =>
  review({ package: { ...item, ...changes } });

describe("reviewed install decision", () => {
  it("requires the capability and the exact review identity", () => {
    expect(parseSkillRegistry(registry, "foreign")).toBeNull();
    for (const key of Object.keys(gate)) {
      const result = reviewInstallDecision(listed, { ...gate, [key]: false });
      expect(result).toEqual({ ok: false, reason: "no-capability" });
    }
    // Listed, pinned, and covered: the plan carries the exact review identity.
    expect(review({})).toEqual({ ok: true, plan });
    // Source-only packages carry no artifact expectation.
    const sourceOnly = modify({ binaries: {}, providesTools: false });
    expect(sourceOnly).toEqual({
      ok: true,
      plan: { ...identity, artifact: null },
    });

    const incomplete = { [identity.platform]: { ...binary, sha256: null } };
    for (const [result, reason] of [
      [
        review({ source: { ...source, expectedCommit: otherCommit } }),
        "different-commit",
      ],
      [review({ standing: "unlisted", package: null }), "not-listed"],
      [modify({ sourceCommit: null }), "no-commit"],
      [modify({ reviewedAt: null }), "no-review-time"],
      [review({ serverPlatform: null }), "no-platform"],
      [review({ serverPlatform: "darwin-aarch64" }), "artifact-missing"],
      [modify({ binaries: incomplete }), "artifact-incomplete"],
    ] as const)
      expect(result).toEqual({ ok: false, reason });
  });
  it("accepts only a receipt that echoes the reviewed object", () => {
    expect(receiptMatchesPlan(plan, receipt)).toBe(true);
    for (const change of [
      { sourceCommit: otherCommit },
      { artifactSha256: null },
    ])
      expect(receiptMatchesPlan(plan, { ...receipt, ...change })).toBe(false);
  });
  it("maps only Core's typed refusal kinds, never a guessed one", () => {
    const error = (kind: string) =>
      Object.assign(new Error("refused"), { data: { kind } });
    const mismatch = "reviewed_install_registry_mismatch";
    expect(reviewedInstallErrorKind(error(mismatch))).toBe(mismatch);
    expect(reviewedInstallErrorKind(error("unknown_kind"))).toBeNull();
    expect(reviewedInstallErrorKind(new Error("plain"))).toBeNull();
  });
});
