import { useEffect, useState } from "react";
import {
  CORE_UI_METHODS,
  readStorageErrorReason,
  supportsMethod,
  supportsStorageCleanup,
  supportsStorageUsage,
  type OctosUiClient,
  type StorageCategoryUsage,
  type StorageCleanupApplyResult,
  type StorageCleanupPreviewResult,
  type StorageCleanupTarget,
  type StorageUsageResult,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { APPUI_SNAPSHOT_METHODS } from "@octos-org/octoscode-client/history";
import { useUiText, type UiText } from "../preferences/ui-text.tsx";
import { formatAttachmentSize } from "../timeline/attachments.ts";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import styles from "./StorageSettings.module.css";

type SessionChoice = { sessionId: string; title: string | null };

type LegacyInspection = {
  files: PromiseSettledResult<{ count: number; bytes: number } | null>;
  snapshots: PromiseSettledResult<number | null>;
};

type UsageInspection = {
  usage: PromiseSettledResult<StorageUsageResult>;
  snapshots: PromiseSettledResult<number | null>;
};

function formatUnknownReason(reason: string | null, t: UiText): string {
  switch (reason) {
    case "no_session":
      return t("Not reported — no session selected");
    case "snapshots_disabled":
      return t("Disabled on this server");
    case "no_workspace":
      return t("Not reported — no workspace attached");
    case "scan_failed":
      return t("Unknown — scan did not finish");
    case "profile_unknown":
      return t("Not reported — profile not loaded");
    default:
      return reason
        ? t("Not reported ({reason})", { reason })
        : t("Not reported");
  }
}

function formatCategoryValue(
  category: StorageCategoryUsage,
  t: UiText,
  extra?: string,
): string {
  if (category.bytes === null) {
    return formatUnknownReason(category.reason, t);
  }
  const parts = [formatAttachmentSize(category.bytes)];
  if (extra) parts.push(extra);
  if (category.shared) parts.push(t("shared folder"));
  if (category.incomplete) parts.push(t("partial scan"));
  return parts.join(" · ");
}

function cleanupTargetLabel(target: StorageCleanupTarget, t: UiText): string {
  return target === "old_snapshots"
    ? t("Old snapshots")
    : t("Deleted-session residue");
}

function cleanupErrorCopy(
  error: unknown,
  t: UiText,
): {
  title: string;
  next: string;
} {
  const reason = readStorageErrorReason(error);
  switch (reason) {
    case "plan_expired":
      return {
        title: t("That cleanup preview expired."),
        next: t("Preview again to check the latest items before confirming."),
      };
    case "plan_stale":
    case "target_changed":
      return {
        title: t("Storage changed since the preview was created."),
        next: t("Preview again to check the latest items before confirming."),
      };
    case "plan_unknown":
    case "plan_profile_mismatch":
      return {
        title: t("That cleanup preview is no longer valid."),
        next: t("Preview again to check the latest items before confirming."),
      };
    case "snapshots_disabled":
      return {
        title: t("Snapshots are disabled for this session."),
        next: t("Refresh to update storage details."),
      };
    default:
      return {
        title: t("Storage cleanup did not complete."),
        next: t("Preview again or refresh to check current storage."),
      };
  }
}

function AccountedStorageDetails({
  client,
  sessionId,
  profileId,
  capabilities,
}: {
  client: OctosUiClient;
  sessionId: string | undefined;
  profileId: string | undefined;
  capabilities: UiProtocolCapabilities;
}) {
  const t = useUiText();
  const [inspection, setInspection] = useState<UsageInspection | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [previewTarget, setPreviewTarget] =
    useState<StorageCleanupTarget | null>(null);
  const [preview, setPreview] = useState<StorageCleanupPreviewResult | null>(
    null,
  );
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [applying, setApplying] = useState(false);
  const [applyResult, setApplyResult] =
    useState<StorageCleanupApplyResult | null>(null);
  const [applyError, setApplyError] = useState<unknown>(null);

  const canCleanup = supportsStorageCleanup(capabilities);
  const snapshotList =
    Boolean(sessionId) &&
    supportsMethod(capabilities, APPUI_SNAPSHOT_METHODS.LIST);

  useEffect(() => {
    let current = true;
    const usage = client.readStorageUsage({
      ...(profileId ? { profile_id: profileId } : {}),
      ...(sessionId ? { session_id: sessionId } : {}),
    });
    const snapshots =
      snapshotList && sessionId
        ? client
            .historyCommands(sessionId, capabilities)
            .then((commands) => commands.listSnapshots())
            .then((result) =>
              result.available ? result.snapshots.length : null,
            )
        : Promise.resolve(null);
    void Promise.allSettled([usage, snapshots]).then(
      ([usageResult, snapshotsResult]) => {
        if (current) {
          setInspection({ usage: usageResult, snapshots: snapshotsResult });
        }
      },
    );
    return () => {
      current = false;
    };
  }, [client, sessionId, profileId, capabilities, snapshotList, refresh]);

  const usageResult = inspection?.usage;
  const usageValue =
    usageResult?.status === "fulfilled" ? usageResult.value : null;
  const snapshotCount =
    inspection?.snapshots.status === "fulfilled"
      ? inspection.snapshots.value
      : null;

  const triggerRefresh = () => {
    setInspection(null);
    setPreview(null);
    setPreviewError(null);
    setRefresh((n) => n + 1);
  };

  const startPreview = async (target: StorageCleanupTarget) => {
    if (previewTarget || applying) return;
    setPreviewTarget(target);
    setPreview(null);
    setPreviewError(null);
    setApplyError(null);
    try {
      const next = await client.previewStorageCleanup({
        ...(profileId ? { profile_id: profileId } : {}),
        target,
        ...(target === "old_snapshots" && sessionId
          ? { session_id: sessionId }
          : {}),
      });
      setPreview(next);
    } catch (error) {
      setPreviewError(error);
    } finally {
      setPreviewTarget(null);
    }
  };

  const confirmCleanup = async () => {
    if (!preview || applying) return;
    setApplying(true);
    setApplyError(null);
    try {
      const result = await client.applyStorageCleanup(preview.planId);
      setApplyResult(result);
      setPreview(null);
      setInspection(null);
      setRefresh((n) => n + 1);
    } catch (error) {
      setApplyError(error);
      setPreview(null);
    } finally {
      setApplying(false);
    }
  };

  const snapshotsDisabled =
    usageValue?.categories.snapshots.reason === "snapshots_disabled";
  const busy = !inspection || Boolean(previewTarget) || applying;

  return (
    <>
      {usageResult?.status === "rejected" ? (
        <ErrorNotice
          compact
          title={t("The server did not report storage usage.")}
          next={t("Refresh to ask again.")}
          error={usageResult.reason}
        />
      ) : (
        <dl className={styles.categories} aria-busy={!inspection}>
          <div>
            <dt>{t("Workspace")}</dt>
            <dd>
              {usageValue
                ? formatCategoryValue(usageValue.categories.workspace, t)
                : t("Loading…")}
            </dd>
          </div>
          <div>
            <dt>{t("Snapshots")}</dt>
            <dd>
              {usageValue
                ? formatCategoryValue(
                    usageValue.categories.snapshots,
                    t,
                    snapshotCount !== null
                      ? t("{count} restore points", { count: snapshotCount })
                      : undefined,
                  )
                : t("Loading…")}
            </dd>
          </div>
          <div>
            <dt>{t("Attachments")}</dt>
            <dd>
              {usageValue
                ? formatCategoryValue(usageValue.categories.attachments, t)
                : t("Loading…")}
            </dd>
          </div>
          <div>
            <dt>{t("Conversation history")}</dt>
            <dd>
              {usageValue
                ? formatCategoryValue(usageValue.categories.history, t)
                : t("Loading…")}
            </dd>
          </div>
          <div>
            <dt>{t("Deleted-session residue")}</dt>
            <dd>
              {usageValue
                ? formatCategoryValue(
                    usageValue.categories.deleted_session_residue,
                    t,
                  )
                : t("Loading…")}
            </dd>
          </div>
        </dl>
      )}
      <p>
        {t(
          "Sizes show logical file bytes. Shared folders are not summed across sessions, and cleanup never modifies your workspace files or active sessions.",
        )}
      </p>
      {canCleanup ? (
        <div className={styles.cleanupSection}>
          <h3>{t("Cleanup")}</h3>
          <div className={styles.actions}>
            <button
              type="button"
              disabled={busy || !sessionId || snapshotsDisabled}
              onClick={() => void startPreview("old_snapshots")}
            >
              {previewTarget === "old_snapshots"
                ? t("Checking old snapshots…")
                : t("Clean old snapshots")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void startPreview("deleted_session_residue")}
            >
              {previewTarget === "deleted_session_residue"
                ? t("Checking deleted-session residue…")
                : t("Clean deleted-session residue")}
            </button>
            <button type="button" disabled={busy} onClick={triggerRefresh}>
              {t("Refresh")}
            </button>
          </div>
          {previewError ? (
            <ErrorNotice
              compact
              title={cleanupErrorCopy(previewError, t).title}
              next={cleanupErrorCopy(previewError, t).next}
              error={previewError}
            />
          ) : null}
          {preview ? (
            <div
              className={styles.previewBox}
              role="region"
              aria-label={t("Cleanup confirmation")}
              aria-busy={applying}
            >
              <h4>
                {t("Confirm cleanup: {target}", {
                  target: cleanupTargetLabel(preview.target, t),
                })}
              </h4>
              <p>
                {preview.eligibleCount > 0
                  ? t("{count} eligible items · Estimated space: {size}", {
                      count: preview.eligibleCount,
                      size:
                        preview.estimatedBytes !== null
                          ? formatAttachmentSize(preview.estimatedBytes)
                          : t("Unknown until applied"),
                    })
                  : t("Nothing is eligible to clean right now.")}
              </p>
              <p>
                {preview.target === "old_snapshots"
                  ? t(
                      "Keeps the newest restore point and snapshots from the last 30 days. Your workspace files stay unchanged.",
                    )
                  : t(
                      "Removes only server-owned residue from deleted sessions. Active sessions and workspace files stay unchanged.",
                    )}
              </p>
              <div className={styles.actions}>
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => setPreview(null)}
                >
                  {t("Cancel")}
                </button>
                {preview.eligibleCount > 0 ? (
                  <button
                    type="button"
                    className={styles.confirmButton}
                    disabled={applying}
                    onClick={() => void confirmCleanup()}
                  >
                    {applying ? t("Cleaning…") : t("Confirm cleanup")}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
          {applyError ? (
            <ErrorNotice
              compact
              title={cleanupErrorCopy(applyError, t).title}
              next={cleanupErrorCopy(applyError, t).next}
              error={applyError}
            />
          ) : null}
          {applyResult ? (
            <div className={styles.resultBox} role="status">
              <p>
                {t(
                  "{target}: removed {removed}, skipped {skipped} · {released}",
                  {
                    target: cleanupTargetLabel(applyResult.target, t),
                    removed: applyResult.removed,
                    skipped: applyResult.skipped,
                    released:
                      applyResult.releasedBytes !== null
                        ? t("Released {size}", {
                            size: formatAttachmentSize(
                              applyResult.releasedBytes,
                            ),
                          })
                        : t("Released space not reported"),
                  },
                )}
              </p>
              {applyResult.failures.length > 0 ? (
                <p>
                  {t("{count} items could not be removed.", {
                    count: applyResult.failures.length,
                  })}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <>
          <p>
            {t(
              "This server reports storage usage only and does not offer storage cleanup.",
            )}
          </p>
          <button type="button" disabled={!inspection} onClick={triggerRefresh}>
            {t("Refresh")}
          </button>
        </>
      )}
    </>
  );
}

function LegacySessionStorageDetails({
  client,
  sessionId,
  capabilities,
}: {
  client: OctosUiClient;
  sessionId: string;
  capabilities: UiProtocolCapabilities;
}) {
  const t = useUiText();
  const [inspection, setInspection] = useState<LegacyInspection | null>(null);
  const [refresh, setRefresh] = useState(0);
  const fileList = supportsMethod(
    capabilities,
    CORE_UI_METHODS.SESSION_FILES_LIST,
  );
  const snapshotList = supportsMethod(
    capabilities,
    APPUI_SNAPSHOT_METHODS.LIST,
  );
  useEffect(() => {
    let current = true;
    const files = fileList
      ? client.listSessionFiles({ session_id: sessionId }).then(({ files }) => {
          const bytes = files.reduce((sum, file) => sum + file.size_bytes, 0);
          return Number.isSafeInteger(bytes)
            ? { count: files.length, bytes }
            : null;
        })
      : Promise.resolve(null);
    const snapshots = snapshotList
      ? client
          .historyCommands(sessionId, capabilities)
          .then((commands) => commands.listSnapshots())
          .then((result) => (result.available ? result.snapshots.length : null))
      : Promise.resolve(null);
    void Promise.allSettled([files, snapshots]).then(([files, snapshots]) => {
      if (current) setInspection({ files, snapshots });
    });
    return () => {
      current = false;
    };
  }, [client, sessionId, capabilities, fileList, snapshotList, refresh]);
  const missing = t("Not reported");
  const fileResult = inspection?.files;
  const snapshotResult = inspection?.snapshots;
  const fileValue =
    fileResult?.status === "fulfilled" ? fileResult.value : null;
  const snapshotCount =
    snapshotResult?.status === "fulfilled" ? snapshotResult.value : null;
  return (
    <>
      <dl className={styles.categories} aria-busy={!inspection}>
        <div>
          <dt>{t("Listed workspace files")}</dt>
          <dd
            className={
              fileResult?.status === "rejected" ? styles.failed : undefined
            }
          >
            {fileResult?.status === "rejected" ? (
              <ErrorNotice
                compact
                title={t("The server did not list the files.")}
                next={t("Refresh to ask again.")}
                error={fileResult.reason}
              />
            ) : fileValue ? (
              t("{size} in {count} listed files", {
                size: formatAttachmentSize(fileValue.bytes),
                count: fileValue.count,
              })
            ) : inspection ? (
              missing
            ) : (
              t("Loading…")
            )}
          </dd>
        </div>
        <div>
          <dt>{t("Snapshots")}</dt>
          <dd
            className={
              snapshotResult?.status === "rejected" ? styles.failed : undefined
            }
          >
            {snapshotResult?.status === "rejected" ? (
              <ErrorNotice
                compact
                title={t("The server did not list the snapshots.")}
                next={t("Refresh to ask again.")}
                error={snapshotResult.reason}
              />
            ) : snapshotCount !== null ? (
              t("{count} restore points · size not reported", {
                count: snapshotCount,
              })
            ) : inspection ? (
              missing
            ) : (
              t("Loading…")
            )}
          </dd>
        </div>
        <div>
          <dt>{t("Attachments")}</dt>
          <dd>{missing}</dd>
        </div>
        <div>
          <dt>{t("Conversation history")}</dt>
          <dd>{missing}</dd>
        </div>
      </dl>
      <p>
        {t(
          "File sizes cover the entries this session can list. Sessions in the same folder can show the same files.",
        )}
      </p>
      <p>
        {t(
          "This server does not report deleted-session storage or offer storage cleanup.",
        )}
      </p>
      <button
        type="button"
        disabled={!inspection}
        onClick={() => {
          setInspection(null);
          setRefresh((n) => n + 1);
        }}
      >
        {t("Refresh")}
      </button>
    </>
  );
}

export function StorageSettings({
  client,
  capabilities,
  sessions,
  currentId,
  profileId,
}: {
  client: OctosUiClient;
  capabilities: UiProtocolCapabilities;
  sessions: readonly SessionChoice[];
  currentId: string | undefined;
  profileId?: string | undefined;
}) {
  const t = useUiText();
  const [choice, setChoice] = useState(currentId);
  const selected =
    sessions.find((item) => item.sessionId === choice) ??
    sessions.find((item) => item.sessionId === currentId) ??
    sessions[0];
  const accounted = supportsStorageUsage(capabilities);
  return (
    <section className={styles.storage}>
      <h2>{t("Storage")}</h2>
      {selected ? (
        <label>
          {t("Session")}
          <select
            value={selected.sessionId}
            onChange={(event) => setChoice(event.currentTarget.value)}
          >
            {sessions.map((row) => (
              <option key={row.sessionId} value={row.sessionId}>
                {row.title ? row.title + " — " + row.sessionId : row.sessionId}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {accounted ? (
        <AccountedStorageDetails
          key={`${profileId ?? ""}:${selected?.sessionId ?? ""}`}
          client={client}
          capabilities={capabilities}
          sessionId={selected?.sessionId}
          profileId={profileId}
        />
      ) : selected ? (
        <LegacySessionStorageDetails
          key={selected.sessionId}
          client={client}
          capabilities={capabilities}
          sessionId={selected.sessionId}
        />
      ) : (
        <p>{t("Open a session to see its storage details.")}</p>
      )}
    </section>
  );
}
