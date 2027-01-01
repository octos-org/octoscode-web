import { useCallback, useEffect, useRef, useState } from "react";
import type { OctosUiClient } from "@octos-org/octospace-client/protocol";
import {
  ExtensionApiError,
  type ExtensionJobPhase,
  type ExtensionStatusView,
} from "@octos-org/octospace-client/extensions";
import {
  CopyIcon,
  DownloadIcon,
  FileIcon,
  GlobeIcon,
  LayersIcon,
  MicrophoneIcon,
  RefreshIcon,
  SmartphoneIcon,
  SparkIcon,
  TrashIcon,
} from "../../ui/Icon.tsx";
import { errorMessage } from "../../shared/errors.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./OfficialExtensionsSection.module.css";

const POLL_INTERVAL_MS = 2000;
const CONFIRM_REMOVE_MS = 4000;

export interface OfficialExtensionsState {
  extensions: ExtensionStatusView[];
  canManage: boolean;
  loading: boolean;
  supported: boolean;
  error: string | null;
  actionError: string | null;
  busyNames: Record<string, boolean>;
  install: (name: string) => void;
  remove: (name: string) => void;
  retry: () => void;
}

export function useOfficialExtensions(
  client: OctosUiClient | null,
  onInventoryChanged?: () => void,
): OfficialExtensionsState {
  const [extensions, setExtensions] = useState<ExtensionStatusView[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [supported, setSupported] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyNames, setBusyNames] = useState<Record<string, boolean>>({});
  const [attempt, setAttempt] = useState(0);

  const onInventoryChangedRef = useRef(onInventoryChanged);
  onInventoryChangedRef.current = onInventoryChanged;

  const prevRunningRef = useRef<Set<string>>(new Set());

  const applyList = useCallback((items: ExtensionStatusView[]) => {
    const nextRunning = new Set(
      items.filter((ext) => ext.job?.running).map((ext) => ext.name),
    );
    let anyFinished = false;
    for (const prev of prevRunningRef.current) {
      if (!nextRunning.has(prev)) {
        anyFinished = true;
        break;
      }
    }
    prevRunningRef.current = nextRunning;
    setExtensions(items);
    if (anyFinished) {
      onInventoryChangedRef.current?.();
    }
  }, []);

  useEffect(() => {
    if (!client) {
      setExtensions([]);
      setCanManage(false);
      setLoading(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setSupported(true);
    void client
      .extensionCommands()
      .then((cmd) => cmd.list(controller.signal))
      .then((result) => {
        if (controller.signal.aborted) return;
        setCanManage(result.can_manage);
        applyList(result.extensions);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        if (reason instanceof ExtensionApiError && reason.status === 404) {
          setSupported(false);
          setExtensions([]);
          return;
        }
        setError(errorMessage(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [client, attempt, applyList]);

  const hasRunningJob = extensions.some((ext) => ext.job?.running);

  useEffect(() => {
    if (!client || !supported || !hasRunningJob) return;
    let active = true;
    const poll = () => {
      void client
        .extensionCommands()
        .then((cmd) => cmd.list())
        .then((result) => {
          if (!active) return;
          setCanManage(result.can_manage);
          applyList(result.extensions);
        })
        .catch(() => {
          // Keep polling on transient network hiccups while a build is running.
        });
    };
    const timer = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [client, supported, hasRunningJob, applyList]);

  const mergeExtension = useCallback((updated: ExtensionStatusView) => {
    if (updated.job?.running) {
      prevRunningRef.current.add(updated.name);
    } else {
      prevRunningRef.current.delete(updated.name);
    }
    setExtensions((prev) => {
      const idx = prev.findIndex((item) => item.name === updated.name);
      if (idx === -1) return [...prev, updated];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  }, []);

  const install = useCallback(
    (name: string) => {
      if (!client) return;
      setActionError(null);
      setBusyNames((prev) => ({ ...prev, [name]: true }));
      void client
        .extensionCommands()
        .then((cmd) => cmd.install(name))
        .then((updated) => {
          mergeExtension(updated);
        })
        .catch((reason: unknown) => {
          setActionError(errorMessage(reason));
        })
        .finally(() => {
          setBusyNames((prev) => {
            const next = { ...prev };
            delete next[name];
            return next;
          });
        });
    },
    [client, mergeExtension],
  );

  const remove = useCallback(
    (name: string) => {
      if (!client) return;
      setActionError(null);
      setBusyNames((prev) => ({ ...prev, [name]: true }));
      void client
        .extensionCommands()
        .then((cmd) => cmd.remove(name))
        .then((updated) => {
          mergeExtension(updated);
          onInventoryChangedRef.current?.();
        })
        .catch((reason: unknown) => {
          setActionError(errorMessage(reason));
        })
        .finally(() => {
          setBusyNames((prev) => {
            const next = { ...prev };
            delete next[name];
            return next;
          });
        });
    },
    [client, mergeExtension],
  );

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  return {
    extensions,
    canManage,
    loading,
    supported,
    error,
    actionError,
    busyNames,
    install,
    remove,
    retry,
  };
}

function ExtensionIcon({ name }: { name: string }) {
  const [Icon, tone] =
    name === "web-tools"
      ? [GlobeIcon, styles.blue]
      : name === "office"
        ? [FileIcon, styles.orange]
        : name === "media"
          ? [SparkIcon, styles.purple]
          : name === "creative"
            ? [LayersIcon, styles.green]
            : name === "voice"
              ? [MicrophoneIcon, styles.blue]
              : [SmartphoneIcon, styles.green];
  return (
    <span className={`${styles.tile} ${tone}`} aria-hidden="true">
      <Icon size={20} />
    </span>
  );
}

function phaseLabel(
  phase: ExtensionJobPhase,
  t: ReturnType<typeof useUiText>,
): string {
  switch (phase) {
    case "starting":
      return t("Starting…");
    case "fetching_fonts":
      return t("Fetching fonts…");
    case "building":
      return t("Building…");
    case "registering_mcp":
      return t("Registering MCP…");
    case "installing_skills":
      return t("Installing skills…");
    case "removing":
      return t("Removing…");
    case "succeeded":
      return t("Installed");
    case "failed":
      return t("Failed");
    default:
      return t("Working…");
  }
}

function extensionDescription(
  ext: ExtensionStatusView,
  t: ReturnType<typeof useUiText>,
): string {
  switch (ext.name) {
    case "web-tools":
      return t(
        "Metasearch (18 engines), deep research workflow, recursive crawl, web fetch & browser (MCP)",
      );
    case "office":
      return t(
        "GridCraft XLSX, WordCraft DOCX, PdfCraft PDF, DeckCraft PPTX & DesignCraft Editorial (CLI + MCP)",
      );
    case "media":
      return t(
        "FilmCraft video NLE, SoundCraft audio DAW & EffectCraft motion graphics (CLI + MCP)",
      );
    case "creative":
      return t(
        "FigCraft UI/UX design, PhotoCraft raster/PSD & VectorCraft SVG authoring (CLI + MCP)",
      );
    case "voice":
      return t("OpenAI-compatible & local TTS / STT voice server (MCP)");
    case "channels":
      return t(
        "Standalone IM bridge (Telegram, Discord, Feishu, WeCom, Matrix) over OUP",
      );
    default:
      return ext.description;
  }
}

function formatElapsed(startedAt: number, nowSec: number): string {
  const secs = Math.max(0, Math.floor(nowSec - startedAt));
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${mins}m ${rem}s`;
}

export interface OfficialExtensionsSectionProps {
  extensions: ExtensionStatusView[];
  canManage: boolean;
  loading: boolean;
  supported: boolean;
  error: string | null;
  actionError: string | null;
  busyNames: Record<string, boolean>;
  onInstall: (name: string) => void;
  onRemove: (name: string) => void;
  onRetry: () => void;
  compact?: boolean;
  headingId?: string;
}

export function OfficialExtensionsSection({
  extensions,
  canManage,
  loading,
  supported,
  error,
  actionError,
  busyNames,
  onInstall,
  onRemove,
  onRetry,
  compact = false,
  headingId,
}: OfficialExtensionsSectionProps) {
  const t = useUiText();
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [copiedName, setCopiedName] = useState<string | null>(null);
  // Explicit user toggle overrides keyed by `${name}:${started_at}`.
  const [logToggles, setLogToggles] = useState<Record<string, boolean>>({});
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasRunning = extensions.some((ext) => ext.job?.running);

  useEffect(() => {
    if (!hasRunning) return;
    setNowSec(Math.floor(Date.now() / 1000));
    const timer = setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [hasRunning]);

  useEffect(
    () => () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    },
    [],
  );

  if (!supported) return null;
  if (!loading && extensions.length === 0 && !error) return null;

  const armRemove = (name: string) => {
    if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    if (confirmRemove === name) {
      setConfirmRemove(null);
      onRemove(name);
      return;
    }
    setConfirmRemove(name);
    confirmTimerRef.current = setTimeout(() => {
      setConfirmRemove((current) => (current === name ? null : current));
    }, CONFIRM_REMOVE_MS);
  };

  const copyCliCommand = (name: string) => {
    const command = `octos ext install ${name}`;
    void navigator.clipboard?.writeText(command).then(() => {
      setCopiedName(name);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedName((current) => (current === name ? null : current));
      }, 2000);
    });
  };

  return (
    <section
      className={`${styles.section} ${compact ? styles.compact : ""}`}
      aria-labelledby={headingId}
    >
      <div className={styles.head}>
        <h3 id={headingId}>{t("Official extensions")}</h3>
        <p className={styles.sub}>
          {t(
            "One-click install official Octos extension bundles (MCP tools + skills) directly from the server.",
          )}
        </p>
      </div>

      {actionError ? (
        <p role="alert" className={styles.alert}>
          {actionError}
        </p>
      ) : null}

      {error ? (
        <div role="status" className={styles.errorRow}>
          <p>{t("Could not load official extensions.")}</p>
          <button type="button" onClick={onRetry}>
            {t("Try again")}
          </button>
        </div>
      ) : null}

      {extensions.length > 0 ? (
        <div className={styles.grid}>
          {extensions.map((ext) => {
            const job = ext.job;
            const running =
              Boolean(job?.running) || Boolean(busyNames[ext.name]);
            const jobKey = job ? `${ext.name}:${job.started_at}` : "";
            const hasLogs = Boolean(
              job && (job.log_tail.length > 0 || job.error),
            );
            const defaultExpanded = Boolean(
              job && (job.running || job.phase === "failed"),
            );
            const logsOpen = hasLogs
              ? (logToggles[jobKey] ?? defaultExpanded)
              : false;
            const shortRev = ext.rev.slice(0, 8);
            const isConfirming = confirmRemove === ext.name;

            return (
              <article key={ext.name} className={styles.card}>
                <div className={styles.cardTop}>
                  <ExtensionIcon name={ext.name} />
                  <div className={styles.titleBlock}>
                    <div className={styles.titleLine}>
                      <strong>{ext.name}</strong>
                      <a
                        className={styles.rev}
                        href={`${ext.repo}/tree/${ext.rev}`}
                        target="_blank"
                        rel="noreferrer"
                        title={`${ext.package} @ ${ext.rev}`}
                      >
                        {shortRev}
                      </a>
                    </div>
                    <span className={styles.pkg}>{ext.package}</span>
                  </div>
                  {job?.running ? (
                    <span className={`${styles.pill} ${styles.pillRunning}`}>
                      <span className={styles.pulseDot} aria-hidden="true" />
                      {phaseLabel(job.phase, t)} ·{" "}
                      {formatElapsed(job.started_at, nowSec)}
                    </span>
                  ) : job?.phase === "failed" ? (
                    <span className={`${styles.pill} ${styles.pillError}`}>
                      {t("Failed")}
                    </span>
                  ) : ext.installed ? (
                    <span className={`${styles.pill} ${styles.pillInstalled}`}>
                      {ext.binary_state === "bundled"
                        ? t("Bundled")
                        : t("Installed")}
                    </span>
                  ) : (
                    <span className={`${styles.pill} ${styles.pillMuted}`}>
                      {t("Not installed")}
                    </span>
                  )}
                </div>

                <p className={styles.desc}>{extensionDescription(ext, t)}</p>

                <div className={styles.tags}>
                  {ext.register_mcp ? (
                    <span
                      className={`${styles.tag} ${
                        ext.mcp_state === "registered" ? styles.tagActive : ""
                      }`}
                    >
                      MCP
                    </span>
                  ) : (
                    <span className={styles.tag}>{t("Standalone bridge")}</span>
                  )}
                  {ext.skills.map((skill) => (
                    <span key={skill} className={styles.tag}>
                      {skill}
                    </span>
                  ))}
                </div>

                <div className={styles.footer}>
                  <div className={styles.footerLeft}>
                    {hasLogs ? (
                      <button
                        type="button"
                        className={styles.ghostBtn}
                        aria-expanded={logsOpen}
                        onClick={() =>
                          setLogToggles((prev) => ({
                            ...prev,
                            [jobKey]: !logsOpen,
                          }))
                        }
                      >
                        {logsOpen ? t("Hide logs") : t("Show logs")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={styles.ghostBtn}
                        title={`octos ext install ${ext.name}`}
                        onClick={() => copyCliCommand(ext.name)}
                      >
                        <CopyIcon size={13} />
                        {copiedName === ext.name ? t("Copied") : "CLI"}
                      </button>
                    )}
                  </div>

                  <div className={styles.actions}>
                    {canManage ? (
                      running ? (
                        <button
                          type="button"
                          className={styles.btnBusy}
                          disabled
                        >
                          {job ? phaseLabel(job.phase, t) : t("Working…")}
                        </button>
                      ) : ext.installed ? (
                        <>
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            onClick={() => onInstall(ext.name)}
                          >
                            <RefreshIcon size={13} />
                            {t("Reinstall")}
                          </button>
                          <button
                            type="button"
                            className={`${styles.btnDanger} ${
                              isConfirming ? styles.btnDangerConfirm : ""
                            }`}
                            onClick={() => armRemove(ext.name)}
                          >
                            <TrashIcon size={13} />
                            {isConfirming ? t("Confirm remove") : t("Remove")}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className={styles.btnInstall}
                          onClick={() => onInstall(ext.name)}
                        >
                          <DownloadIcon size={13} />
                          {t("Install")}
                        </button>
                      )
                    ) : (
                      <span className={styles.adminOnly}>
                        {t("Admin only")}
                      </span>
                    )}
                  </div>
                </div>

                {logsOpen && job ? (
                  <div className={styles.logDrawer}>
                    {job.error ? (
                      <p className={styles.jobError}>{job.error}</p>
                    ) : null}
                    {job.log_tail.length > 0 ? (
                      <pre className={styles.logPre}>
                        {job.log_tail.join("\n")}
                      </pre>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
