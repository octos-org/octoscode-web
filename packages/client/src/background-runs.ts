import { supportsFeature, supportsMethod } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

export const BACKGROUND_RUNS_FEATURE = "task.background_runs.v1";
export const BACKGROUND_RUN_LIST = "task/run/list";
export const BACKGROUND_RUN_RESUME = "task/run/resume";

const nonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

const states = [
  "queued",
  "running",
  "recoverable",
  "succeeded",
  "failed",
  "cancelled",
] as const;

interface RunDelivery {
  deliveryId: string;
  name: string;
  downloadRef: string;
}

export interface BackgroundRun {
  id: string;
  revision: number;
  state: (typeof states)[number];
  canResume: boolean;
  failureCode: string | null;
  deliveries: RunDelivery[];
}

export function supportsBackgroundRuns(
  capabilities: UiProtocolCapabilities | undefined,
): boolean {
  return (
    supportsFeature(capabilities, "workspace.session_refs.v1") &&
    supportsFeature(capabilities, BACKGROUND_RUNS_FEATURE) &&
    supportsMethod(capabilities, BACKGROUND_RUN_LIST)
  );
}

export function parseBackgroundRun(
  value: unknown,
  sessionRef: string,
): BackgroundRun | null {
  if (!isRecord(value) || value.session_ref !== sessionRef) return null;
  const state = states.find((state) => state === value.state);
  if (
    !state ||
    !nonEmptyString(value.run_id) ||
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 1 ||
    typeof value.can_resume !== "boolean" ||
    (value.failure_code !== null &&
      (typeof value.failure_code !== "string" ||
        !/^[a-z0-9_]{1,100}$/.test(value.failure_code))) ||
    !Array.isArray(value.deliveries)
  )
    return null;

  const deliveries: RunDelivery[] = [];
  for (const item of value.deliveries) {
    if (
      !isRecord(item) ||
      !nonEmptyString(item.delivery_id) ||
      !nonEmptyString(item.display_name) ||
      !nonEmptyString(item.download_ref)
    )
      return null;
    deliveries.push({
      deliveryId: item.delivery_id,
      name: item.display_name,
      downloadRef: item.download_ref,
    });
  }
  return {
    id: value.run_id,
    revision: value.revision,
    state,
    canResume: value.can_resume,
    failureCode: value.failure_code,
    deliveries,
  };
}

export function parseBackgroundRunPage(value: unknown, sessionRef: string) {
  if (
    !isRecord(value) ||
    !Array.isArray(value.runs) ||
    (value.next_cursor !== null && !nonEmptyString(value.next_cursor))
  )
    return null;
  const runs: BackgroundRun[] = [];
  for (const item of value.runs) {
    const run = parseBackgroundRun(item, sessionRef);
    if (!run) return null;
    runs.push(run);
  }
  return { runs, nextCursor: value.next_cursor };
}
