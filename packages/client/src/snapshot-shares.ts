import { supportsMethod } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

const CREATE = "share/create";
const LIST = "share/list";
const REVOKE = "share/revoke";

export function supportsSnapshotShares(
  capabilities: UiProtocolCapabilities | undefined,
): boolean {
  return (
    !!capabilities?.supported_features?.includes("share.snapshot.v1") &&
    [CREATE, LIST, REVOKE].every((method) =>
      supportsMethod(capabilities, method),
    )
  );
}

export type ShareSource =
  { kind: "conversation" } | { kind: "artifact"; reference: string };
export interface SnapshotShare {
  share_id: string;
  kind: ShareSource["kind"];
  label: string;
  created_at: string;
  expires_at: string;
  state: "active" | "expired" | "revoked";
}

function shareRow(value: unknown): SnapshotShare {
  if (
    !isRecord(value) ||
    typeof value.share_id !== "string" ||
    !value.share_id ||
    (value.kind !== "conversation" && value.kind !== "artifact") ||
    typeof value.label !== "string" ||
    typeof value.created_at !== "string" ||
    !Number.isFinite(Date.parse(value.created_at)) ||
    typeof value.expires_at !== "string" ||
    !Number.isFinite(Date.parse(value.expires_at)) ||
    (value.state !== "active" &&
      value.state !== "expired" &&
      value.state !== "revoked")
  )
    throw new Error("Invalid share metadata");
  return {
    share_id: value.share_id,
    kind: value.kind,
    label: value.label,
    created_at: value.created_at,
    expires_at: value.expires_at,
    state: value.state,
  };
}

export function snapshotShareCommands(
  rpc: { request(method: string, params: unknown): Promise<unknown> },
  sessionId: string,
  capabilities: UiProtocolCapabilities,
  endpoint: string,
) {
  if (!sessionId || !supportsSnapshotShares(capabilities))
    throw new Error("Snapshot sharing is unavailable");
  const management = new URL(endpoint);
  if (management.protocol === "ws:") management.protocol = "http:";
  if (management.protocol === "wss:") management.protocol = "https:";
  return {
    async create(operationId: string, source: ShareSource, expiresAt?: string) {
      const result = await rpc.request(CREATE, {
        session_id: sessionId,
        operation_id: operationId,
        source,
        ...(expiresAt ? { expires_at: expiresAt } : {}),
      });
      if (!isRecord(result)) throw new Error("Invalid share receipt");
      const share = shareRow(result.share);
      if (share.kind !== source.kind)
        throw new Error("Unexpected share source");
      if (result.status === "already_created" && result.url === undefined)
        return { share };
      if (typeof result.url !== "string" || share.state !== "active")
        throw new Error("Invalid share link");
      const url = new URL(result.url);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.origin === management.origin ||
        url.origin === globalThis.location?.origin ||
        url.username ||
        url.password ||
        url.search ||
        !url.pathname.endsWith("/share/") ||
        !/^#[A-Za-z0-9_-]{43}$/.test(url.hash)
      )
        throw new Error("Invalid share link");
      return { share, url: url.href };
    },
    async list(cursor?: string) {
      const result = await rpc.request(LIST, cursor ? { cursor } : {});
      if (
        !isRecord(result) ||
        !Array.isArray(result.shares) ||
        (result.next_cursor != null &&
          (typeof result.next_cursor !== "string" ||
            !result.next_cursor ||
            result.next_cursor === cursor))
      )
        throw new Error("Invalid share list");
      return {
        shares: result.shares.map(shareRow),
        cursor:
          typeof result.next_cursor === "string"
            ? result.next_cursor
            : undefined,
      };
    },
    async revoke(shareId: string) {
      const result = await rpc.request(REVOKE, { share_id: shareId });
      if (
        !isRecord(result) ||
        result.share_id !== shareId ||
        result.state !== "revoked"
      )
        throw new Error("Unconfirmed revocation");
    },
  };
}
