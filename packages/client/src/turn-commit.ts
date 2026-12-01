import { isRecord } from "./rpc.ts";
import { supportsFeature, supportsMethod } from "./interaction.ts";
import type { UiProtocolCapabilities } from "./types.ts";

export const TURN_COMMIT_FEATURE = "session.turn_commit.v1";
const prepare = "session/turn_commit/prepare";
const apply = "session/turn_commit/apply";
const oid = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const utf8 = new TextEncoder();

export interface CommitReview {
  review_id: string;
  branch: string;
  head: string;
  files: { path: string; patch: string }[];
  suggested_message: string;
}

export interface CommitReceipt {
  review_id: string;
  branch: string;
  commit: string;
}

export interface TurnCommitCommands {
  turnId: string;
  prepare(): Promise<CommitReview | CommitReceipt>;
  apply(
    review: CommitReview,
    message: string,
    newBranch: string | null,
  ): Promise<CommitReceipt>;
}

function nonempty(value: unknown): value is string {
  return (
    typeof value === "string" && value.trim() !== "" && !value.includes("\0")
  );
}

export function bindTurnCommit(
  client: { request(method: string, params: unknown): Promise<unknown> },
  sessionId: string,
  turnId: string,
  capabilities: UiProtocolCapabilities | undefined,
): TurnCommitCommands | null {
  if (
    !supportsFeature(capabilities, TURN_COMMIT_FEATURE) ||
    !supportsMethod(capabilities, prepare) ||
    !supportsMethod(capabilities, apply)
  )
    return null;
  const scope = { session_id: sessionId, turn_id: turnId };
  const invalid = () => new Error("Invalid turn commit response");
  function scoped(value: unknown) {
    if (
      !isRecord(value) ||
      value.session_id !== sessionId ||
      value.turn_id !== turnId ||
      !nonempty(value.review_id) ||
      !nonempty(value.branch)
    )
      throw invalid();
    return { value, ids: { review_id: value.review_id, branch: value.branch } };
  }
  function receipt(raw: unknown) {
    const { value, ids } = scoped(raw);
    if (
      typeof value.commit !== "string" ||
      !oid.test(value.commit) ||
      "files" in value
    )
      throw invalid();
    return { ...ids, commit: value.commit };
  }
  return {
    turnId,
    async prepare() {
      const raw = await client.request(prepare, scope);
      const { value, ids } = scoped(raw);
      if ("commit" in value) return receipt(value);
      if (
        typeof value.head !== "string" ||
        !oid.test(value.head) ||
        !nonempty(value.suggested_message) ||
        !Array.isArray(value.files) ||
        !value.files.length ||
        value.files.length > 100
      )
        throw invalid();
      let bytes = 0;
      const paths = new Set<string>();
      const files = value.files.map((file: unknown) => {
        if (
          !isRecord(file) ||
          !nonempty(file.path) ||
          !nonempty(file.patch) ||
          paths.has(file.path) ||
          file.path
            .split("/")
            .some((part) => ["", ".", "..", ".git"].includes(part))
        )
          throw invalid();
        bytes += utf8.encode(file.patch).length;
        if (bytes > 256 * 1024) throw invalid();
        paths.add(file.path);
        return { path: file.path, patch: file.patch };
      });
      return {
        ...ids,
        head: value.head,
        files,
        suggested_message: value.suggested_message,
      };
    },
    async apply(review, message, newBranch) {
      if (
        !nonempty(message) ||
        utf8.encode(message).length > 4096 ||
        (newBranch !== null && !nonempty(newBranch))
      )
        throw new Error("Invalid commit parameters");
      const result = receipt(
        await client.request(apply, {
          ...scope,
          review_id: review.review_id,
          message,
          new_branch: newBranch,
        }),
      );
      if (
        result.review_id !== review.review_id ||
        result.branch !== (newBranch ?? review.branch)
      )
        throw invalid();
      return result;
    },
  };
}
