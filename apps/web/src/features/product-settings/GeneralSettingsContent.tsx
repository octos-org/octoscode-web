/**
 * Product-facing General settings rows follow DeepSeek Harness' Setting-Cell
 * treatment at revision b150a551b8d465e31e418e1b2eaf5e79bbb7d28e.
 * Copyright (c) 2026 DeepSeek. MIT License; see THIRD_PARTY_NOTICES.md.
 */
import { useId, useRef, useState } from "react";
import type { AttentionSettings } from "../attention/desktop-notifications.ts";
import { CopySessionLink } from "../session-links/CopySessionLink.tsx";
import type { SavedSessionReference } from "../session-links/saved-session-link.ts";
import { knownSessionKey } from "../session/known-session-registry.ts";
import styles from "./ProductSettings.module.css";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";

export type ProductConnectionStatus =
  "idle" | "connecting" | "connected" | "disconnected" | "error";

export interface GeneralSettingsContentProps {
  serverOrigin: string;
  connectionStatus: ProductConnectionStatus;
  workspaceLabel?: string | null;
  workspacePath?: string | null;
  agentPreset?: string | null;
  displayProfile?: string | null;
  /**
   * The open session is a chat: its folder is one the server made for it, so
   * the internal path and profile stay in technical details.
   */
  chat?: boolean;
  sessionReference?: SavedSessionReference;
  onViewRememberedApprovals?: (() => void) | undefined;
  locked?: boolean;
  onDisconnect: () => void;
  onForgetConnection: () => void;
  /** Writes a redacted diagnostics snapshot to the clipboard. */
  onCopyDiagnostics?: () => void | Promise<void>;
  /**
   * The server offers `server/shutdown` — only a local `octos serve --solo`
   * over HTTP does. Without it the Stop row is not rendered at all.
   */
  canStopServer?: boolean;
  /** Stops the server; resolves once it has acknowledged. */
  onStopServer?: () => Promise<void>;
}

const STATUS_COPY: Readonly<Record<ProductConnectionStatus, string>> = {
  idle: "Not connected",
  connecting: "Connecting…",
  connected: "Connected",
  disconnected: "Disconnected",
  error: "Connection error",
};

function statusClass(status: ProductConnectionStatus): string {
  switch (status) {
    case "connected":
      return `${styles.statusDot} ${styles.statusConnected}`;
    case "connecting":
      return `${styles.statusDot} ${styles.statusConnecting}`;
    case "error":
      return `${styles.statusDot} ${styles.statusError}`;
    default:
      return `${styles.statusDot}`;
  }
}

interface SettingRowProps {
  setting?: string;
  title: string;
  description: string;
  value?: string | null;
  valueIsPath?: boolean;
}

function SettingRow({
  setting,
  title,
  description,
  value,
  valueIsPath = false,
}: SettingRowProps) {
  return (
    <div data-setting={setting} className={styles.settingRow}>
      <div className={styles.settingCopy}>
        <div className={styles.settingTitle}>{title}</div>
        <div className={styles.settingDescription}>{description}</div>
      </div>
      {value ? (
        <span
          className={
            valueIsPath
              ? `${styles.readonlyValue} ${styles.pathValue}`
              : styles.readonlyValue
          }
          title={value}
        >
          {value}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Controlled General-settings slot. It describes the active product context;
 * connection credentials and session addressing deliberately stay elsewhere.
 */
export function GeneralSettingsContent({
  serverOrigin,
  connectionStatus,
  workspaceLabel,
  workspacePath,
  agentPreset,
  displayProfile,
  chat = false,
  sessionReference,
  onViewRememberedApprovals,
  locked = false,
  onDisconnect,
  onForgetConnection,
  onCopyDiagnostics,
  canStopServer = false,
  onStopServer,
}: GeneralSettingsContentProps) {
  const t = useUiText();
  const [diagnosticsCopied, setDiagnosticsCopied] = useState(false);
  const [diagnosticsError, setDiagnosticsError] = useState(false);
  const connectionBusy = connectionStatus === "connecting";
  const canDisconnect =
    connectionStatus === "connected" || connectionStatus === "error";
  const connectionReason = locked
    ? t("Available after the current workspace change finishes.")
    : connectionBusy
      ? t("Available after the connection finishes.")
      : !canDisconnect
        ? t("Connect to a server before using connection actions.")
        : null;
  const connectionReasonId = useId();
  const [stopConfirming, setStopConfirming] = useState(false);
  const [stopBusy, setStopBusy] = useState(false);
  const [stopFailed, setStopFailed] = useState(false);
  const stopTitleId = useId();
  const stopDescriptionId = useId();
  const stopCancelRef = useRef<HTMLButtonElement>(null);
  const showStopServer =
    canStopServer && Boolean(onStopServer) && connectionStatus === "connected";
  const closeStopConfirm = () => {
    setStopConfirming(false);
    setStopFailed(false);
  };
  const confirmStopServer = async () => {
    if (!onStopServer) return;
    setStopBusy(true);
    setStopFailed(false);
    try {
      // On success the parent disconnects this tab, which unmounts Settings.
      await onStopServer();
    } catch {
      setStopFailed(true);
      setStopBusy(false);
    }
  };

  return (
    <div className={styles.section} data-product-settings="general">
      <div data-setting="server" className={styles.settingRow}>
        <div className={styles.settingCopy}>
          <div className={styles.settingTitle}>{t("Octos server")}</div>
          <div className={styles.connectionStatus} role="status">
            <span
              className={statusClass(connectionStatus)}
              aria-hidden="true"
            />
            {t(STATUS_COPY[connectionStatus])}
          </div>
        </div>
        <span
          className={`${styles.readonlyValue} ${styles.pathValue}`}
          title={serverOrigin}
        >
          {serverOrigin}
        </span>
      </div>

      {chat ? (
        <div data-setting="workspace" className={styles.settingRow}>
          <div className={styles.settingCopy}>
            <div className={styles.settingTitle}>{t("This chat's folder")}</div>
            <div className={styles.settingDescription}>
              {t(
                "Every chat has its own folder. Files you let Octos save in this chat go there.",
              )}
            </div>
            {workspacePath || displayProfile ? (
              <details className={styles.technicalDetails}>
                <summary>{t("Technical details")}</summary>
                <dl>
                  {workspacePath ? (
                    <>
                      <dt>{t("Folder path")}</dt>
                      <dd>{workspacePath}</dd>
                    </>
                  ) : null}
                  {displayProfile ? (
                    <>
                      <dt>{t("Profile")}</dt>
                      <dd>{displayProfile}</dd>
                    </>
                  ) : null}
                </dl>
              </details>
            ) : null}
          </div>
        </div>
      ) : workspaceLabel || workspacePath ? (
        <SettingRow
          setting="workspace"
          title={t("Current workspace")}
          description={
            workspacePath ?? t("The workspace attached to this session.")
          }
          value={workspaceLabel ?? workspacePath ?? null}
          valueIsPath={!workspaceLabel}
        />
      ) : null}

      {agentPreset ? (
        <SettingRow
          title={t("Agent preset")}
          description={t("The coding-agent preset used for this session.")}
          value={agentPreset}
        />
      ) : null}

      {displayProfile && !chat ? (
        <SettingRow
          setting="profile"
          title={t("Profile")}
          description={t("The Octos profile backing this session.")}
          value={displayProfile}
        />
      ) : null}

      <div
        data-setting="remembered-approvals"
        className={`${styles.settingRow} ${styles.connectionActionsRow}`}
      >
        <div className={styles.settingCopy}>
          <div className={styles.settingTitle}>{t("Remembered approvals")}</div>
          <div className={styles.settingDescription}>
            {onViewRememberedApprovals
              ? t("Review the decisions remembered for this conversation.")
              : sessionReference
                ? t("This server cannot list remembered approvals.")
                : t("Open a conversation to see its remembered approvals.")}
          </div>
        </div>
        {onViewRememberedApprovals ? (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={locked}
            onClick={onViewRememberedApprovals}
          >
            {t("View remembered approvals")}
          </button>
        ) : null}
      </div>

      {sessionReference ? (
        <div
          data-setting="link"
          className={`${styles.settingRow} ${styles.connectionActionsRow}`}
        >
          <div className={styles.settingCopy}>
            <div className={styles.settingTitle}>{t("Conversation link")}</div>
            <div className={styles.settingDescription}>
              {t(
                "Save this link to open the conversation in another browser. You will need access to the same Octos server.",
              )}
            </div>
          </div>
          <CopySessionLink
            key={knownSessionKey(sessionReference)}
            reference={sessionReference}
            disabled={locked}
          />
        </div>
      ) : null}

      {onCopyDiagnostics ? (
        <div
          data-setting="diagnostics"
          className={`${styles.settingRow} ${styles.connectionActionsRow}`}
        >
          <div className={styles.settingCopy}>
            <div className={styles.settingTitle}>{t("Diagnostics")}</div>
            <div className={styles.settingDescription}>
              {t(
                "Copies a redacted snapshot: connection status, recovery detail, and app identity. No credentials.",
              )}
            </div>
          </div>
          <div className={styles.actionGroup}>
            <button
              data-setting-focus=""
              type="button"
              className={styles.secondaryButton}
              disabled={locked}
              aria-describedby={locked ? connectionReasonId : undefined}
              onClick={async () => {
                setDiagnosticsCopied(false);
                setDiagnosticsError(false);
                try {
                  await onCopyDiagnostics();
                  setDiagnosticsCopied(true);
                  window.setTimeout(() => setDiagnosticsCopied(false), 1500);
                } catch {
                  setDiagnosticsError(true);
                }
              }}
            >
              {diagnosticsCopied ? t("Copied") : t("Copy diagnostics")}
            </button>
            {diagnosticsError ? (
              <span role="alert">
                {t(
                  "Could not copy diagnostics. Check clipboard access and try again.",
                )}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      <div
        data-setting="connection"
        className={`${styles.settingRow} ${styles.connectionActionsRow}`}
      >
        <div className={styles.settingCopy}>
          <div className={styles.settingTitle}>{t("Connection")}</div>
          <div className={styles.settingDescription}>
            {t(
              "Disconnect keeps this server remembered. Forget removes the saved server and its tab-scoped credential.",
            )}
          </div>
          {connectionReason ? (
            <div id={connectionReasonId} className={styles.disabledReason}>
              {connectionReason}
            </div>
          ) : null}
        </div>
        <div className={styles.actionGroup}>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={locked || connectionBusy || !canDisconnect}
            aria-describedby={connectionReason ? connectionReasonId : undefined}
            onClick={onDisconnect}
          >
            {t("Disconnect")}
          </button>
          <button
            type="button"
            className={styles.dangerButton}
            disabled={locked || connectionBusy}
            aria-describedby={connectionReason ? connectionReasonId : undefined}
            onClick={onForgetConnection}
          >
            {t("Forget server")}
          </button>
        </div>
      </div>

      {showStopServer ? (
        <div
          data-setting="stop"
          className={`${styles.settingRow} ${styles.connectionActionsRow}`}
        >
          <div className={styles.settingCopy}>
            <div className={styles.settingTitle}>{t("Stop server")}</div>
            <div className={styles.settingDescription}>
              {t(
                "Stops octos serve on this computer, like Ctrl+C in its terminal. Every connected client is disconnected and running turns are cancelled. Start it again from a terminal.",
              )}
            </div>
          </div>
          <div className={styles.actionGroup}>
            <button
              type="button"
              className={styles.dangerButton}
              disabled={locked}
              aria-describedby={locked ? connectionReasonId : undefined}
              onClick={() => setStopConfirming(true)}
            >
              {t("Stop server")}
            </button>
          </div>
        </div>
      ) : null}

      {stopConfirming ? (
        <ModalSurface
          backdropClassName={styles.confirmBackdrop ?? ""}
          dialogClassName={styles.confirmDialog ?? ""}
          labelledBy={stopTitleId}
          describedBy={stopDescriptionId}
          busy={stopBusy}
          initialFocusRef={stopCancelRef}
          {...(stopBusy ? {} : { onEscape: closeStopConfirm })}
        >
          <h3 id={stopTitleId}>{t("Stop the Octos server?")}</h3>
          <p id={stopDescriptionId}>
            {t(
              "Every client connected to this server — this tab, other tabs, the terminal — is disconnected, and any running turn is cancelled. Conversations are kept on disk. To use Octos again, start octos serve from a terminal.",
            )}
          </p>
          {stopFailed ? (
            <p className={styles.confirmError} role="alert">
              {t(
                "Shutdown was not confirmed. Check the server before trying again.",
              )}
            </p>
          ) : null}
          <div className={styles.confirmActions}>
            <button
              ref={stopCancelRef}
              type="button"
              className={styles.secondaryButton}
              disabled={stopBusy}
              onClick={closeStopConfirm}
            >
              {t("Cancel")}
            </button>
            <button
              type="button"
              className={styles.dangerButton}
              disabled={stopBusy}
              onClick={() => void confirmStopServer()}
            >
              {stopBusy ? t("Stopping…") : t("Stop server")}
            </button>
          </div>
        </ModalSurface>
      ) : null}
    </div>
  );
}

export function NotificationSettings({
  attentionSettings,
}: {
  attentionSettings: AttentionSettings;
}) {
  const t = useUiText();
  const attentionAction = attentionSettings.pending
    ? t("Enabling…")
    : attentionSettings.enabled
      ? t("On")
      : t("Enable");
  return (
    <div
      data-setting="notifications"
      className={`${styles.settingRow} ${styles.connectionActionsRow}`}
    >
      <div className={styles.settingCopy}>
        <div className={styles.settingTitle} id="desktop-notifications-title">
          {t("Browser notifications")}
        </div>
        <div
          className={styles.settingDescription}
          id="desktop-notifications-description"
          role={attentionSettings.error ? "alert" : "status"}
        >
          {t(attentionSettings.message)}
        </div>
        {attentionSettings.sessionMute ? (
          <label className={styles.appearanceOption}>
            <input
              data-setting="mute"
              type="checkbox"
              checked={attentionSettings.sessionMute.muted}
              onChange={attentionSettings.sessionMute.toggle}
            />{" "}
            {t("Mute this session")}
          </label>
        ) : null}
      </div>
      <button
        type="button"
        className={styles.secondaryButton}
        // WCAG 2.5.3: the visible action word must be part of the
        // accessible name, with the setting it belongs to.
        aria-label={t("{action} — browser notifications", {
          action: attentionAction,
        })}
        aria-describedby="desktop-notifications-description"
        aria-pressed={attentionSettings.enabled}
        disabled={attentionSettings.pending || !attentionSettings.available}
        onClick={attentionSettings.onToggle}
      >
        {attentionAction}
      </button>
    </div>
  );
}

/** N74: reopens What's new at any time, beside the other browser preferences. */
export function WhatsNewSettings({ onOpen }: { onOpen: () => void }) {
  const t = useUiText();
  return (
    <div
      data-setting="whats-new"
      className={`${styles.settingRow} ${styles.connectionActionsRow}`}
    >
      <div className={styles.settingCopy}>
        <div className={styles.settingTitle}>{t("What's new")}</div>
        <div className={styles.settingDescription}>
          {t("The main changes since v0.22, each with a way to it.")}
        </div>
      </div>
      <button type="button" className={styles.secondaryButton} onClick={onOpen}>
        {t("Show what's new")}
      </button>
    </div>
  );
}
