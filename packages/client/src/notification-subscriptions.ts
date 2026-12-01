import { supportsMethod } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

export interface NotificationSource {
  kind: "session" | "cron";
  id: string;
}
export interface Subscription {
  destination_id: string;
  events: string[];
}
interface Destination {
  id: string;
  platform: string;
  label: string;
}
export interface Delivery {
  event_id: string;
  kind: string;
  occurred_at: string;
  updated_at: string;
  destination_label: string;
  status: string;
  expires_at: string | null;
  open_url: string | null;
}
export interface NotificationSettings {
  revision: string;
  subscription: Subscription | null;
  destinations: Destination[];
  deliveries: Delivery[];
}
export interface ResolvedNotification {
  profile_id: string;
  source: NotificationSource;
  session_id: string | null;
  cwd: string | null;
  approval_id: string | null;
  expires_at: string | null;
}

const text = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= 8192;
const timestamp = (v: unknown): v is string =>
  text(v) && Number.isFinite(Date.parse(v));
const nullableText = (v: unknown): v is string | null => v === null || text(v);
function isSource(v: unknown): v is NotificationSource {
  return (
    isRecord(v) && (v.kind === "session" || v.kind === "cron") && text(v.id)
  );
}
function isSubscription(v: unknown): v is Subscription {
  return (
    isRecord(v) &&
    text(v.destination_id) &&
    Array.isArray(v.events) &&
    v.events.length > 0 &&
    v.events.every(text)
  );
}
function isDestination(v: unknown): v is Destination {
  return isRecord(v) && text(v.id) && text(v.platform) && text(v.label);
}
function isDelivery(v: unknown): v is Delivery {
  return (
    isRecord(v) &&
    text(v.event_id) &&
    text(v.kind) &&
    text(v.status) &&
    text(v.destination_label) &&
    timestamp(v.occurred_at) &&
    timestamp(v.updated_at) &&
    (v.expires_at === null || timestamp(v.expires_at)) &&
    nullableText(v.open_url)
  );
}
function settings(v: unknown): NotificationSettings {
  if (
    !isRecord(v) ||
    !text(v.revision) ||
    !(v.subscription === null || isSubscription(v.subscription)) ||
    !Array.isArray(v.destinations) ||
    !v.destinations.every(isDestination) ||
    !Array.isArray(v.deliveries) ||
    !v.deliveries.every(isDelivery)
  )
    throw new Error("Invalid notification settings");
  return {
    revision: v.revision,
    subscription: v.subscription,
    destinations: v.destinations,
    deliveries: v.deliveries,
  };
}
export function createNotificationCommands(
  client: { request(method: string, params: unknown): Promise<unknown> },
  capabilities: UiProtocolCapabilities,
) {
  function request(method: string, params: unknown) {
    if (!supportsMethod(capabilities, method))
      throw new Error("Notification method unavailable");
    return client.request(method, params);
  }
  return {
    // The legacy session id can be reused in another workspace. Resolve it
    // only against the server's catalog entry for this exact open binding.
    async sessionSource(
      profileId: string,
      sessionId: string,
      cwd: string | undefined,
      signal: AbortSignal,
    ): Promise<NotificationSource | null> {
      if (!cwd || !supportsMethod(capabilities, "catalog/bootstrap"))
        return null;
      const cursors = new Set<string>();
      let cursor: string | undefined;
      let ref: string | undefined;
      do {
        signal.throwIfAborted();
        const page = await request("catalog/bootstrap", {
          profile_id: profileId,
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        if (!isRecord(page) || !Array.isArray(page.sessions))
          throw new Error("Invalid session catalog");
        for (const row of page.sessions) {
          if (
            !isRecord(row) ||
            row.profile_id !== profileId ||
            row.session_id !== sessionId ||
            !isRecord(row.workspace) ||
            row.workspace.canonical_path !== cwd
          )
            continue;
          if (!text(row.session_ref) || (ref && ref !== row.session_ref))
            return null;
          ref = row.session_ref;
        }
        if (page.next_cursor == null) break;
        if (!text(page.next_cursor) || cursors.has(page.next_cursor))
          throw new Error("Invalid session catalog cursor");
        cursor = page.next_cursor;
        cursors.add(cursor);
      } while (cursor);
      return ref ? { kind: "session", id: ref } : null;
    },
    async get(profile_id: string, source: NotificationSource) {
      return settings(
        await request("notification/get", { profile_id, source }),
      );
    },
    async set(
      profile_id: string,
      source: NotificationSource,
      revision: string,
      subscription: Subscription | null,
    ) {
      return settings(
        await request("notification/set", {
          profile_id,
          source,
          revision,
          subscription,
        }),
      );
    },
    async resolve(event_id: string): Promise<ResolvedNotification> {
      const v = await request("notification/resolve", { event_id });
      if (
        !isRecord(v) ||
        !text(v.profile_id) ||
        !isSource(v.source) ||
        !nullableText(v.session_id) ||
        !nullableText(v.cwd) ||
        !nullableText(v.approval_id) ||
        !(v.expires_at === null || timestamp(v.expires_at))
      )
        throw new Error("Invalid notification target");
      return {
        profile_id: v.profile_id,
        source: v.source,
        session_id: v.session_id,
        cwd: v.cwd,
        approval_id: v.approval_id,
        expires_at: v.expires_at,
      };
    },
  };
}
