import { supportsFeature, supportsMethod } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

export const SESSION_WORKTREE_FEATURE = "session.worktree.v1";
export const SESSION_WORKTREE_CREATE = "session/worktree/create";
export const SESSION_WORKTREE_STATUS = "session/worktree/status";
export const SESSION_WORKTREE_HANDOFF = "session/worktree/handoff";
export const SESSION_WORKTREE_CLEANUP = "session/worktree/cleanup";

export type SessionWorktreeHandoffMode = "merge" | "keep_branch";

export interface SessionWorktreeInfo {
  active: boolean;
  state: "active" | "handed_back" | "cleaned";
  branch: string;
  baseBranch: string | null;
  baseCommit: string;
  parentRoot: string;
  worktreePath: string;
  aheadCommits: number;
  stagedCount: number;
  unstagedCount: number;
  untrackedCount: number;
  dirty: boolean;
  handedBackMode: SessionWorktreeHandoffMode | null;
  lastHandoffCommit: string | null;
}

export interface SessionWorktreeStatusResult {
  status: "ok";
  worktree: SessionWorktreeInfo | null;
}

export interface SessionWorktreeHandoffResult {
  status: "ok";
  mode: SessionWorktreeHandoffMode;
  branch: string;
  commit: string | null;
  merged: boolean;
  cleaned: boolean;
  worktree: SessionWorktreeInfo;
}

export interface SessionWorktreeCleanupResult {
  status: "ok";
  cleaned: boolean;
  branchDeleted: boolean;
  worktree: SessionWorktreeInfo;
}

export function supportsSessionWorktree(
  capabilities: UiProtocolCapabilities | null | undefined,
): boolean {
  return Boolean(
    capabilities &&
    supportsFeature(capabilities, SESSION_WORKTREE_FEATURE) &&
    supportsMethod(capabilities, SESSION_WORKTREE_CREATE) &&
    supportsMethod(capabilities, SESSION_WORKTREE_STATUS) &&
    supportsMethod(capabilities, SESSION_WORKTREE_HANDOFF) &&
    supportsMethod(capabilities, SESSION_WORKTREE_CLEANUP),
  );
}

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

const isNullableString = (value: unknown): value is string | null =>
  value === null || typeof value === "string";

export function parseSessionWorktreeInfo(
  value: unknown,
): SessionWorktreeInfo | null {
  if (
    !isRecord(value) ||
    typeof value.active !== "boolean" ||
    (value.state !== "active" &&
      value.state !== "handed_back" &&
      value.state !== "cleaned") ||
    typeof value.branch !== "string" ||
    !value.branch ||
    !isNullableString(value.base_branch) ||
    typeof value.base_commit !== "string" ||
    typeof value.parent_root !== "string" ||
    typeof value.worktree_path !== "string" ||
    !isCount(value.ahead_commits) ||
    !isCount(value.staged_count) ||
    !isCount(value.unstaged_count) ||
    !isCount(value.untracked_count) ||
    typeof value.dirty !== "boolean" ||
    !(
      value.handed_back_mode === null ||
      value.handed_back_mode === "merge" ||
      value.handed_back_mode === "keep_branch"
    ) ||
    !isNullableString(value.last_handoff_commit)
  ) {
    return null;
  }
  return {
    active: value.active,
    state: value.state,
    branch: value.branch,
    baseBranch: value.base_branch,
    baseCommit: value.base_commit,
    parentRoot: value.parent_root,
    worktreePath: value.worktree_path,
    aheadCommits: value.ahead_commits,
    stagedCount: value.staged_count,
    unstagedCount: value.unstaged_count,
    untrackedCount: value.untracked_count,
    dirty: value.dirty,
    handedBackMode: value.handed_back_mode,
    lastHandoffCommit: value.last_handoff_commit,
  };
}

export function parseSessionWorktreeStatusResult(
  value: unknown,
): SessionWorktreeStatusResult | null {
  if (!isRecord(value) || value.status !== "ok") return null;
  if (value.worktree === null || value.worktree === undefined) {
    return { status: "ok", worktree: null };
  }
  const worktree = parseSessionWorktreeInfo(value.worktree);
  if (!worktree) return null;
  return { status: "ok", worktree };
}

export function parseSessionWorktreeHandoffResult(
  value: unknown,
): SessionWorktreeHandoffResult | null {
  if (
    !isRecord(value) ||
    value.status !== "ok" ||
    (value.mode !== "merge" && value.mode !== "keep_branch") ||
    typeof value.branch !== "string" ||
    !isNullableString(value.commit) ||
    typeof value.merged !== "boolean" ||
    typeof value.cleaned !== "boolean"
  ) {
    return null;
  }
  const worktree = parseSessionWorktreeInfo(value.worktree);
  if (!worktree) return null;
  return {
    status: "ok",
    mode: value.mode,
    branch: value.branch,
    commit: value.commit,
    merged: value.merged,
    cleaned: value.cleaned,
    worktree,
  };
}

export function parseSessionWorktreeCleanupResult(
  value: unknown,
): SessionWorktreeCleanupResult | null {
  if (
    !isRecord(value) ||
    value.status !== "ok" ||
    typeof value.cleaned !== "boolean" ||
    typeof value.branch_deleted !== "boolean"
  ) {
    return null;
  }
  const worktree = parseSessionWorktreeInfo(value.worktree);
  if (!worktree) return null;
  return {
    status: "ok",
    cleaned: value.cleaned,
    branchDeleted: value.branch_deleted,
    worktree,
  };
}
