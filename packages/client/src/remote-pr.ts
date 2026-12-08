import { supportsFeature, supportsMethod } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

/**
 * N191 (UPCR-2026-N191): push the session's branch, open a pull request and
 * read its CI checks on GitHub or a self-hosted Gitea. Core holds the forge
 * token; push and PR creation wait on the usual `approval/requested`.
 */
export const SESSION_REMOTE_PR_FEATURE = "session.remote_pr.v1";
const METHODS = {
  status: "session/remote/status",
  push: "session/remote/push",
  create: "session/remote/pr/create",
  pr: "session/remote/pr/status",
} as const;
// Core waits up to five minutes for the approval before it answers.
const APPROVAL_WAIT_MS = 330_000;

export type ForgeKind = "github" | "gitea";

export interface RemoteStatus {
  remote: string;
  branch: string;
  headSha: string;
  remoteUrl: string;
  forge: ForgeKind;
  owner: string;
  repo: string;
  tokenConfigured: boolean;
  canWrite: boolean;
}

export interface PullRequestInfo {
  number: number;
  /** The forge's page for it; null when the forge did not say. */
  url: string | null;
  title: string;
  state: string;
  draft: boolean;
  head: string;
  base: string;
  headSha: string;
}

export interface CheckItem {
  name: string;
  status: string;
  conclusion: string | null;
  url: string | null;
}

export interface PullRequestChecks {
  state: "passing" | "failing" | "pending" | "none";
  total: number;
  passed: number;
  failed: number;
  pending: number;
  items: CheckItem[];
}

export interface PullRequestStatus {
  pr: PullRequestInfo | null;
  checks: PullRequestChecks;
}

export function supportsSessionRemotePr(
  capabilities: UiProtocolCapabilities | null | undefined,
): boolean {
  return Boolean(
    capabilities &&
    supportsFeature(capabilities, SESSION_REMOTE_PR_FEATURE) &&
    Object.values(METHODS).every((method) =>
      supportsMethod(capabilities, method),
    ),
  );
}

const str = (value: unknown): value is string => typeof value === "string";
const count = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const forge = (value: unknown): value is ForgeKind =>
  value === "github" || value === "gitea";
const nullableStr = (value: unknown) => (str(value) && value ? value : null);

function parseStatus(value: unknown): RemoteStatus | null {
  if (
    !isRecord(value) ||
    value.status !== "ok" ||
    !str(value.remote) ||
    !str(value.branch) ||
    !str(value.head_sha) ||
    !str(value.remote_url) ||
    !forge(value.forge) ||
    !str(value.owner) ||
    !str(value.repo) ||
    typeof value.token_configured !== "boolean" ||
    typeof value.can_write !== "boolean"
  )
    return null;
  return {
    remote: value.remote,
    branch: value.branch,
    headSha: value.head_sha,
    remoteUrl: value.remote_url,
    forge: value.forge,
    owner: value.owner,
    repo: value.repo,
    tokenConfigured: value.token_configured,
    canWrite: value.can_write,
  };
}

function parsePullRequest(value: unknown): PullRequestInfo | null {
  if (
    !isRecord(value) ||
    !count(value.number) ||
    !str(value.url) ||
    !str(value.title) ||
    !str(value.state) ||
    typeof value.draft !== "boolean" ||
    !str(value.head) ||
    !str(value.base) ||
    !str(value.head_sha)
  )
    return null;
  return {
    number: value.number,
    url: /^https?:\/\//i.test(value.url) ? value.url : null,
    title: value.title,
    state: value.state,
    draft: value.draft,
    head: value.head,
    base: value.base,
    headSha: value.head_sha,
  };
}

function parseChecks(value: unknown): PullRequestChecks | null {
  if (
    !isRecord(value) ||
    !["passing", "failing", "pending", "none"].includes(
      value.state as string,
    ) ||
    !count(value.total) ||
    !count(value.passed) ||
    !count(value.failed) ||
    !count(value.pending) ||
    !Array.isArray(value.items)
  )
    return null;
  const items: CheckItem[] = [];
  for (const item of value.items) {
    if (!isRecord(item) || !str(item.name) || !str(item.status)) return null;
    const url = nullableStr(item.details_url);
    items.push({
      name: item.name,
      status: item.status,
      conclusion: nullableStr(item.conclusion),
      url: url && /^https?:\/\//i.test(url) ? url : null,
    });
  }
  return {
    state: value.state as PullRequestChecks["state"],
    total: value.total,
    passed: value.passed,
    failed: value.failed,
    pending: value.pending,
    items,
  };
}

function parsePrStatus(value: unknown): PullRequestStatus | null {
  if (!isRecord(value) || value.status !== "ok") return null;
  const pr = value.pr === null ? null : parsePullRequest(value.pr);
  const checks = parseChecks(value.checks);
  return (value.pr === null || pr) && checks ? { pr, checks } : null;
}

export function createSessionRemoteCommands(
  client: {
    request(
      method: string,
      params: unknown,
      timeoutMs?: number,
    ): Promise<unknown>;
  },
  sessionId: string,
  sessionRef?: string,
) {
  const scope = {
    session_id: sessionId,
    ...(sessionRef ? { session_ref: sessionRef } : {}),
  };
  async function call<T>(
    method: string,
    params: object,
    parse: (value: unknown) => T | null,
    timeoutMs?: number,
  ): Promise<T> {
    const parsed = parse(
      await client.request(method, { ...scope, ...params }, timeoutMs),
    );
    if (!parsed) throw new Error(`${method} returned an invalid result`);
    return parsed;
  }
  return {
    status: () => call(METHODS.status, {}, parseStatus),
    push: () =>
      call(
        METHODS.push,
        {},
        (value) => (isRecord(value) && value.status === "ok" ? true : null),
        APPROVAL_WAIT_MS,
      ),
    createPr: (pr: { title: string; body: string; draft: boolean }) =>
      call(
        METHODS.create,
        pr,
        (value) => (isRecord(value) ? parsePullRequest(value.pr) : null),
        APPROVAL_WAIT_MS,
      ),
    prStatus: (prNumber?: number) =>
      call(METHODS.pr, prNumber ? { pr_number: prNumber } : {}, parsePrStatus),
  };
}

export type SessionRemoteCommands = ReturnType<
  typeof createSessionRemoteCommands
>;
