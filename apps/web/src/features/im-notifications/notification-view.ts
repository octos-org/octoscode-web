import type {
  Delivery,
  NotificationSource,
  Subscription,
} from "@octos-org/octoscode-client/notification-subscriptions";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";

export interface Access {
  client: OctosUiClient;
  capabilities: UiProtocolCapabilities;
}
export type Preset = "off" | "attention" | "all" | "custom";
export function eventsFor(kind: NotificationSource["kind"], all: boolean) {
  const events = [
    "approval_requested",
    kind === "cron" ? "cron_failed" : "turn_failed",
  ];
  if (all) events.push(kind === "cron" ? "cron_completed" : "turn_completed");
  return events;
}
export function presetFor(
  kind: NotificationSource["kind"],
  sub: Subscription | null,
): Preset {
  if (!sub) return "off";
  for (const preset of ["attention", "all"] as const) {
    const events = eventsFor(kind, preset === "all");
    if (
      sub.events.length === events.length &&
      events.every((e) => sub.events.includes(e))
    )
      return preset;
  }
  return "custom";
}
export const eventNames: Readonly<Record<string, string>> = {
  approval_requested: "Approval requested",
  turn_completed: "Turn completed",
  turn_failed: "Turn failed",
  cron_completed: "Scheduled task completed",
  cron_failed: "Scheduled task failed",
};
export const statusNames: Readonly<Record<string, string>> = {
  queued: "Queued for delivery",
  delivered: "Delivery confirmed",
  unconfirmed: "Delivery unconfirmed",
  failed: "Delivery failed",
  expired: "Expired",
  revoked: "Revoked",
};
export function linkFor(row: Delivery) {
  if (!row.open_url) return null;
  try {
    const url = new URL(row.open_url);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.hash ||
      url.searchParams.size !== 1 ||
      url.searchParams.get("notification") !== row.event_id
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
export function errorKind(error: unknown): string | undefined {
  if (!(error instanceof Error)) return;
  const data = "data" in error ? error.data : undefined;
  if (data && typeof data === "object") {
    for (const field of ["kind", "code", "reason"] as const) {
      const value = Reflect.get(data, field);
      if (typeof value === "string" && value.startsWith("notification_"))
        return value;
    }
  }
  return error.message;
}
