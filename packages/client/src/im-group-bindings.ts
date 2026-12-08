import { supportsMethod } from "./interaction.ts";
import { createNotificationCommands } from "./notification-subscriptions.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

export const TEAM_GROUP_SEATS_FEATURE = "im.group_bindings.team_seats.v1";

export const groupBindingMethods = {
  list: "im/group_binding/list",
  pair: "im/group_binding/pair",
  set: "im/group_binding/set",
  revoke: "im/group_binding/revoke",
} as const;

export interface GroupMember {
  sender_id: string;
  role: "dispatch" | "view";
  member_user_id?: string;
}

interface Group {
  platform: "telegram" | "feishu";
  group_id: string;
  label: string;
}

export interface GroupBinding {
  binding_id: string;
  revision: string;
  group: Group;
  destination_id: string;
  destination_label: string | null;
  members: GroupMember[];
}

export interface GroupPairing {
  pairing_id: string;
  challenge: string;
  expires_at: string;
  destination_id: string;
  group: Group | null;
}

interface PrivateDestination {
  id: string;
  label: string;
}

export interface GroupBindingList {
  revision: string;
  bindings: GroupBinding[];
  pairings: GroupPairing[];
  destinations: PrivateDestination[];
  next_cursor: string | null;
}

export type GroupBindingTarget =
  { binding_id: string } | { pairing_id: string };

const text = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;
const nullableText = (value: unknown): value is string | null =>
  value === null || text(value);
const isGroup = (value: unknown): value is Group =>
  isRecord(value) &&
  (value.platform === "telegram" || value.platform === "feishu") &&
  text(value.group_id) &&
  text(value.label);
const isMember = (value: unknown): value is GroupMember =>
  isRecord(value) &&
  text(value.sender_id) &&
  (value.role === "dispatch" || value.role === "view") &&
  (value.member_user_id === undefined || text(value.member_user_id));
const isBinding = (value: unknown): value is GroupBinding =>
  isRecord(value) &&
  text(value.binding_id) &&
  text(value.revision) &&
  isGroup(value.group) &&
  text(value.destination_id) &&
  nullableText(value.destination_label) &&
  Array.isArray(value.members) &&
  value.members.every(isMember);
const isPairing = (value: unknown): value is GroupPairing =>
  isRecord(value) &&
  text(value.pairing_id) &&
  text(value.challenge) &&
  text(value.expires_at) &&
  Number.isFinite(Date.parse(value.expires_at)) &&
  text(value.destination_id) &&
  (value.group === null || isGroup(value.group));
const isDestination = (value: unknown): value is PrivateDestination =>
  isRecord(value) && text(value.id) && text(value.label);
const isList = (value: unknown): value is GroupBindingList =>
  isRecord(value) &&
  text(value.revision) &&
  nullableText(value.next_cursor) &&
  Array.isArray(value.bindings) &&
  value.bindings.every(isBinding) &&
  Array.isArray(value.pairings) &&
  value.pairings.every(isPairing) &&
  Array.isArray(value.destinations) &&
  value.destinations.every(isDestination);

export function createGroupBindingCommands(
  client: { request(method: string, params: unknown): Promise<unknown> },
  capabilities: UiProtocolCapabilities,
) {
  async function request<T>(
    method: string,
    params: unknown,
    decode: (value: unknown) => value is T,
  ): Promise<T> {
    if (!supportsMethod(capabilities, method))
      throw new Error("Group binding method unavailable");
    const result = await client.request(method, params);
    if (!decode(result)) throw new Error("Invalid group binding response");
    return result;
  }

  return {
    sessionSource: createNotificationCommands(client, capabilities)
      .sessionSource,
    async list(session_ref: string) {
      const first = await request(
        groupBindingMethods.list,
        { session_ref },
        isList,
      );
      const bindings = [...first.bindings];
      const cursors = new Set<string>();
      let cursor = first.next_cursor;
      while (cursor) {
        if (cursors.has(cursor))
          throw new Error("Duplicate group binding cursor");
        cursors.add(cursor);
        const result = await request(
          groupBindingMethods.list,
          { session_ref, cursor },
          isList,
        );
        if (result.revision !== first.revision)
          throw new Error("Group bindings changed while listing");
        bindings.push(...result.bindings);
        cursor = result.next_cursor;
      }
      return { ...first, bindings, next_cursor: null };
    },
    pair(session_ref: string, destination_id: string, idempotency_key: string) {
      return request(
        groupBindingMethods.pair,
        { session_ref, destination_id, idempotency_key },
        isPairing,
      );
    },
    set(
      session_ref: string,
      target: GroupBindingTarget,
      expected_revision: string,
      members: GroupMember[],
      idempotency_key: string,
    ) {
      return request(
        groupBindingMethods.set,
        { session_ref, ...target, expected_revision, members, idempotency_key },
        isBinding,
      );
    },
    revoke(
      session_ref: string,
      binding_id: string,
      expected_revision: string,
      idempotency_key: string,
    ) {
      return request(
        groupBindingMethods.revoke,
        { session_ref, binding_id, expected_revision, idempotency_key },
        (
          value,
        ): value is { binding_id: string; revision: string; revoked: true } =>
          isRecord(value) &&
          value.revoked === true &&
          value.binding_id === binding_id &&
          text(value.revision),
      );
    },
  };
}
