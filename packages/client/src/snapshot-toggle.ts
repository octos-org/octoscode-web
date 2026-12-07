import { supportsFeature, supportsMethod } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

export const SNAPSHOT_TOGGLE_FEATURE = "snapshot.toggle.v1";
export const SNAPSHOT_ESTIMATE_METHOD = "snapshot/estimate";
export const SNAPSHOT_CONFIGURE_METHOD = "snapshot/configure";
export const SNAPSHOT_CANCEL_METHOD = "snapshot/cancel";

export interface SnapshotEstimateResult {
  status: "ok";
  enabled: boolean;
  available: boolean;
  maxBytes: number;
  fileCount: number;
  estimatedBytes: number;
  estimatedMs: number;
  exceedsLimit: boolean;
  sampled: boolean;
  hasGitignore: boolean;
  warning: string | null;
}

export interface SnapshotConfigureResult {
  status: "ok";
  enabled: boolean;
  maxBytes: number;
  initialSnapshotId: string | null;
  durationMs: number | null;
  snapshotCount: number;
}

export interface SnapshotCancelResult {
  status: "ok";
  cancelled: boolean;
}

export function supportsSnapshotToggle(
  capabilities: UiProtocolCapabilities | null | undefined,
): boolean {
  return Boolean(
    capabilities &&
    supportsFeature(capabilities, SNAPSHOT_TOGGLE_FEATURE) &&
    supportsMethod(capabilities, SNAPSHOT_ESTIMATE_METHOD) &&
    supportsMethod(capabilities, SNAPSHOT_CONFIGURE_METHOD) &&
    supportsMethod(capabilities, SNAPSHOT_CANCEL_METHOD),
  );
}

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export function parseSnapshotEstimateResult(
  value: unknown,
): SnapshotEstimateResult | null {
  if (
    !isRecord(value) ||
    value.status !== "ok" ||
    typeof value.enabled !== "boolean" ||
    typeof value.available !== "boolean" ||
    !isCount(value.max_bytes) ||
    !isCount(value.file_count) ||
    !isCount(value.estimated_bytes) ||
    !isCount(value.estimated_ms) ||
    typeof value.exceeds_limit !== "boolean" ||
    typeof value.sampled !== "boolean" ||
    typeof value.has_gitignore !== "boolean" ||
    !(value.warning === null || typeof value.warning === "string")
  ) {
    return null;
  }
  return {
    status: "ok",
    enabled: value.enabled,
    available: value.available,
    maxBytes: value.max_bytes,
    fileCount: value.file_count,
    estimatedBytes: value.estimated_bytes,
    estimatedMs: value.estimated_ms,
    exceedsLimit: value.exceeds_limit,
    sampled: value.sampled,
    hasGitignore: value.has_gitignore,
    warning: value.warning,
  };
}

export function parseSnapshotConfigureResult(
  value: unknown,
): SnapshotConfigureResult | null {
  if (
    !isRecord(value) ||
    value.status !== "ok" ||
    typeof value.enabled !== "boolean" ||
    !isCount(value.max_bytes) ||
    !(
      value.initial_snapshot_id === null ||
      value.initial_snapshot_id === undefined ||
      typeof value.initial_snapshot_id === "string"
    ) ||
    !(
      value.duration_ms === null ||
      value.duration_ms === undefined ||
      isCount(value.duration_ms)
    ) ||
    !Array.isArray(value.snapshots)
  ) {
    return null;
  }
  return {
    status: "ok",
    enabled: value.enabled,
    maxBytes: value.max_bytes,
    initialSnapshotId: value.initial_snapshot_id ?? null,
    durationMs: value.duration_ms ?? null,
    snapshotCount: value.snapshots.length,
  };
}

export function parseSnapshotCancelResult(
  value: unknown,
): SnapshotCancelResult | null {
  if (
    !isRecord(value) ||
    value.status !== "ok" ||
    typeof value.cancelled !== "boolean"
  ) {
    return null;
  }
  return { status: "ok", cancelled: value.cancelled };
}
