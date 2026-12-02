import { isRecord } from "./rpc.ts";

interface ImBot {
  platform: string;
  account_label: string;
  state: string;
  bindings: { target_label: string }[];
  last_received_at: string | null;
  last_sent_at: string | null;
  unconfirmed_outbound_count: number;
  last_error: { at: string; code: string } | null;
}

export interface ImStatusSnapshot {
  observed_at: string;
  config_display_path: string | null;
  bots: ImBot[];
}

function timestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function isBot(value: unknown): value is ImBot {
  return (
    isRecord(value) &&
    typeof value.platform === "string" &&
    typeof value.account_label === "string" &&
    typeof value.state === "string" &&
    Array.isArray(value.bindings) &&
    value.bindings.every(
      (b) => isRecord(b) && typeof b.target_label === "string",
    ) &&
    (value.last_received_at === null || timestamp(value.last_received_at)) &&
    (value.last_sent_at === null || timestamp(value.last_sent_at)) &&
    typeof value.unconfirmed_outbound_count === "number" &&
    Number.isSafeInteger(value.unconfirmed_outbound_count) &&
    value.unconfirmed_outbound_count >= 0 &&
    (value.last_error === null ||
      (isRecord(value.last_error) &&
        timestamp(value.last_error.at) &&
        typeof value.last_error.code === "string"))
  );
}

export function parseImStatus(value: unknown): ImStatusSnapshot | null {
  if (
    !isRecord(value) ||
    !timestamp(value.observed_at) ||
    !(
      value.config_display_path === null ||
      typeof value.config_display_path === "string"
    ) ||
    !Array.isArray(value.bots) ||
    !value.bots.every(isBot)
  )
    return null;
  return {
    observed_at: value.observed_at,
    config_display_path: value.config_display_path,
    bots: value.bots,
  };
}
