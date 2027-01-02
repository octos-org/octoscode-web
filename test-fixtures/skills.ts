/** Pinned registry row and its Core installation result, before any Web projection. */
const COMMIT = "a".repeat(40);
const DIGEST = "b".repeat(64);

export const identity = {
  package: "sample",
  repo: "org/sample",
  sourceCommit: COMMIT,
  reviewedAt: "2026-11-11T00:00:00Z",
  platform: "linux-x86_64",
};
export const artifact = { sha256: DIGEST, signature: "sig" };
export const binary = { url: "https://hub.example/linux.tar.gz", ...artifact };
export const otherCommit = "c".repeat(40);

const row = {
  name: identity.package,
  description: "Sample",
  repo: identity.repo,
  version: "1.0.0",
  author: null,
  license: null,
  skills: ["sample"],
  requires: [],
  provides_tools: true,
  tags: [],
  installed: false,
  installed_skills: [],
  source_commit: COMMIT,
  reviewed_at: identity.reviewedAt,
  binaries: { [identity.platform]: binary },
};

export const registry = {
  profile_id: "main",
  server_platform: identity.platform,
  packages: [row],
};
export const receipt = {
  ...identity,
  profileId: "main",
  installed: ["sample"],
  artifactSha256: DIGEST,
  artifactBytes: 100,
};
