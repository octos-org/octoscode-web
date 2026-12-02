import { supportsFeature, supportsMethod } from "./interaction.ts";
import { OctosUiProtocolError } from "./protocol-error.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

/**
 * Storage accounting and plan-bound cleanup contract per UPCR-2026-R9F618644
 * (octos#3453 / octos#3616 / octos#3652). Usage never carries filenames or
 * message content; preview accepts only a target kind; apply accepts only an
 * opaque `plan_id`.
 */
export const STORAGE_USAGE_FEATURE = "storage.usage.v1";
export const STORAGE_CLEANUP_FEATURE = "storage.cleanup.v1";
export const STORAGE_USAGE_METHOD = "storage/usage";
export const STORAGE_CLEANUP_PREVIEW_METHOD = "storage/cleanup/preview";
export const STORAGE_CLEANUP_APPLY_METHOD = "storage/cleanup/apply";

export type StorageCategoryKey =
  | "workspace"
  | "snapshots"
  | "attachments"
  | "history"
  | "deleted_session_residue";

export type StorageCleanupTarget = "old_snapshots" | "deleted_session_residue";

export interface StorageCategoryUsage {
  bytes: number | null;
  reason: string | null;
  shared: boolean;
  incomplete: boolean;
}

export interface StorageUsageResult {
  profileId: string;
  sessionId: string | null;
  scannedAt: number;
  categories: Record<StorageCategoryKey, StorageCategoryUsage>;
}

export interface StorageUsageParams {
  profile_id?: string | undefined;
  session_id?: string | undefined;
}

export interface StorageCleanupPreviewParams {
  profile_id?: string | undefined;
  target: StorageCleanupTarget;
  session_id?: string | undefined;
}

export interface StorageCleanupPreviewResult {
  target: StorageCleanupTarget;
  ownerProfileId: string;
  sessionId: string | null;
  eligibleCount: number;
  estimatedBytes: number | null;
  planId: string;
  expiresAt: number;
}

export interface StorageCleanupFailure {
  item: string;
  reason: string;
}

export interface StorageCleanupApplyResult {
  target: StorageCleanupTarget;
  removed: number;
  skipped: number;
  releasedBytes: number | null;
  failures: StorageCleanupFailure[];
}

const VALID_TARGETS = new Set<string>([
  "old_snapshots",
  "deleted_session_residue",
]);

const CATEGORY_KEYS: readonly StorageCategoryKey[] = [
  "workspace",
  "snapshots",
  "attachments",
  "history",
  "deleted_session_residue",
];

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function parseNullableBytes(value: unknown): number | null | undefined {
  if (value === null) return null;
  return isNonNegativeInt(value) ? value : undefined;
}

function parseCategory(value: unknown): StorageCategoryUsage | null {
  if (!isRecord(value)) return null;
  const bytes = parseNullableBytes(value.bytes);
  if (bytes === undefined) return null;
  const reason =
    value.reason === null || value.reason === undefined
      ? null
      : typeof value.reason === "string"
        ? value.reason
        : undefined;
  if (reason === undefined) return null;
  if (
    typeof value.shared !== "boolean" ||
    typeof value.incomplete !== "boolean"
  )
    return null;
  return { bytes, reason, shared: value.shared, incomplete: value.incomplete };
}

export function supportsStorageUsage(
  capabilities: UiProtocolCapabilities | null | undefined,
): boolean {
  if (!capabilities) return false;
  return (
    supportsMethod(capabilities, STORAGE_USAGE_METHOD) &&
    supportsFeature(capabilities, STORAGE_USAGE_FEATURE)
  );
}

export function supportsStorageCleanup(
  capabilities: UiProtocolCapabilities | null | undefined,
): boolean {
  if (!capabilities) return false;
  return (
    supportsFeature(capabilities, STORAGE_CLEANUP_FEATURE) &&
    supportsMethod(capabilities, STORAGE_CLEANUP_PREVIEW_METHOD) &&
    supportsMethod(capabilities, STORAGE_CLEANUP_APPLY_METHOD)
  );
}

export function parseStorageUsageResult(
  value: unknown,
): StorageUsageResult | null {
  if (!isRecord(value)) return null;
  if (typeof value.profile_id !== "string" || !value.profile_id) return null;
  const sessionId =
    value.session_id === null || value.session_id === undefined
      ? null
      : typeof value.session_id === "string"
        ? value.session_id
        : undefined;
  if (sessionId === undefined) return null;
  if (!isNonNegativeInt(value.scanned_at)) return null;
  if (!isRecord(value.categories)) return null;
  const categories = {} as Record<StorageCategoryKey, StorageCategoryUsage>;
  for (const key of CATEGORY_KEYS) {
    const parsed = parseCategory(value.categories[key]);
    if (!parsed) return null;
    categories[key] = parsed;
  }
  return {
    profileId: value.profile_id,
    sessionId,
    scannedAt: value.scanned_at,
    categories,
  };
}

export function parseStorageCleanupPreviewResult(
  value: unknown,
): StorageCleanupPreviewResult | null {
  if (!isRecord(value)) return null;
  if (typeof value.target !== "string" || !VALID_TARGETS.has(value.target))
    return null;
  if (typeof value.owner_profile_id !== "string" || !value.owner_profile_id)
    return null;
  const sessionId =
    value.session_id === null || value.session_id === undefined
      ? null
      : typeof value.session_id === "string"
        ? value.session_id
        : undefined;
  if (sessionId === undefined) return null;
  if (!isNonNegativeInt(value.eligible_count)) return null;
  const estimatedBytes = parseNullableBytes(value.estimated_bytes);
  if (estimatedBytes === undefined) return null;
  if (typeof value.plan_id !== "string" || !value.plan_id) return null;
  if (!isNonNegativeInt(value.expires_at)) return null;
  return {
    target: value.target as StorageCleanupTarget,
    ownerProfileId: value.owner_profile_id,
    sessionId,
    eligibleCount: value.eligible_count,
    estimatedBytes,
    planId: value.plan_id,
    expiresAt: value.expires_at,
  };
}

export function parseStorageCleanupApplyResult(
  value: unknown,
): StorageCleanupApplyResult | null {
  if (!isRecord(value)) return null;
  if (typeof value.target !== "string" || !VALID_TARGETS.has(value.target))
    return null;
  if (!isNonNegativeInt(value.removed) || !isNonNegativeInt(value.skipped))
    return null;
  const releasedBytes = parseNullableBytes(value.released_bytes);
  if (releasedBytes === undefined) return null;
  if (!Array.isArray(value.failures)) return null;
  const failures: StorageCleanupFailure[] = [];
  for (const item of value.failures) {
    if (
      !isRecord(item) ||
      typeof item.item !== "string" ||
      typeof item.reason !== "string"
    ) {
      return null;
    }
    failures.push({ item: item.item, reason: item.reason });
  }
  return {
    target: value.target as StorageCleanupTarget,
    removed: value.removed,
    skipped: value.skipped,
    releasedBytes,
    failures,
  };
}

export function readStorageErrorReason(error: unknown): string | null {
  if (!(error instanceof OctosUiProtocolError)) return null;
  if (!isRecord(error.data)) return null;
  return typeof error.data.reason === "string" ? error.data.reason : null;
}
