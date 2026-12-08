/**
 * New-session Workspace choice adapted from DeepSeek Harness' WorkspacePicker.
 * Source revision: b150a551b8d465e31e418e1b2eaf5e79bbb7d28e
 * Copyright (c) 2026 DeepSeek. Licensed under the MIT License.
 * See ../../../../../THIRD_PARTY_NOTICES.md.
 *
 * The Octos adapter supplies tab-scoped recent server paths and performs
 * creation. These hints are never presented as a Core-owned Workspace catalog.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { OctopusLogo } from "../../ui/OctopusLogo.tsx";
import { SkeletonRows } from "../../ui/Skeleton.tsx";
import { ArrowLeftIcon, FolderIcon, PlusIcon } from "../../ui/Icon.tsx";
import styles from "./NewSessionWorkspacePicker.module.css";
import { useUiText } from "../preferences/ui-text.tsx";
import { WorkspaceFolderBrowser } from "./WorkspaceFolderBrowser.tsx";
import { workspaceBrowseOpenPath } from "./workspace-browse.ts";
import type { WorkspaceBrowseAdapter } from "./workspace-browse.ts";
import {
  RecentWorkspaceRows,
  type RecentWorkspacePath,
} from "./RecentWorkspaceRows.tsx";

export type { RecentWorkspacePath };

/**
 * §5.1: the picker's FIRST entry — the server's working directory, obtained by
 * opening the first session WITHOUT `cwd` and reading `opened.workspace_root`.
 */
export interface ServerWorkingDirectoryEntry {
  /** "Server's working directory", or the "(path not reported)" fallback. */
  label: string;
  /** The reported workspace_root; null when the server did not report one. */
  path: string | null;
}

export interface WorkspaceCreateRequest {
  workspacePath: string;
  worktree?: boolean;
}

export type WorkspacePickerPresentation = "dialog" | "hero";
export type WorkspacePickerView = "choose" | "add" | "browse";

export interface NewSessionWorkspacePickerProps {
  open?: boolean;
  presentation?: WorkspacePickerPresentation;
  initialView?: WorkspacePickerView;
  workspaces: readonly RecentWorkspacePath[];
  /** §5.1 first entry; omit while no session has reported a root. */
  serverWorkingDirectory?: ServerWorkingDirectoryEntry | null;
  selectedWorkspaceId?: string;
  /** N83: what a click on a recent workspace does; "start" by default. */
  primaryAction?: "open" | "start";
  /** Returns to a workspace's newest session. */
  onOpen?: (workspace: RecentWorkspacePath) => void;
  /** Drops a workspace from the recent list only. */
  onRemove?: (workspace: RecentWorkspacePath) => void;
  loading?: boolean;
  error?: string | null;
  /** Typed cause of `error`; "chat_workspace_reserved" shows the folder-swap recovery. */
  errorKind?: string | null;
  /** T-0924: open Models settings from a no-model launch failure. */
  onOpenModelSettings?: (() => void) | undefined;
  creating?: boolean;
  cancelLabel?: string;
  /** The server's verbatim path rejection ("not a directory", …). */
  serverPathError?: string | null;
  /**
   * WEB-WORKSPACE-BROWSER-CONTRACT-5000 §Gate. Present ONLY when the server
   * advertises `onboarding.workspace_browse.v1`. Absent means no browsing
   * affordance exists at all and this form behaves exactly as it did before
   * the feature — fail closed, structurally.
   */
  browse?: WorkspaceBrowseAdapter | null;
  worktreeSupported?: boolean;
  onRetry?: () => void;
  onCancel: () => void;
  onCreate: (request: WorkspaceCreateRequest) => void;
}

/** Normalize a host path before it crosses the presentation/adapter boundary. */
export function workspaceCreateRequest(
  serverPath: string,
): WorkspaceCreateRequest | null {
  const workspacePath = serverPath.trim();
  return workspacePath ? { workspacePath } : null;
}

interface PickerBodyProps extends NewSessionWorkspacePickerProps {
  titleId: string;
  descriptionId: string;
  view: WorkspacePickerView;
  serverPath: string;
  validationError: string | null;
  cancelRef: React.RefObject<HTMLButtonElement | null>;
  pathRef: React.RefObject<HTMLInputElement | null>;
  firstWorkspaceRef: React.RefObject<HTMLButtonElement | null>;
  onViewChange: (view: WorkspacePickerView) => void;
  onServerPathChange: (path: string) => void;
  onServerPathSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onBrowseChoose: (path: string) => void;
  useWorktree: boolean;
  onUseWorktreeChange: (value: boolean) => void;
}

function PickerBody({
  titleId,
  descriptionId,
  view,
  workspaces,
  serverWorkingDirectory = null,
  selectedWorkspaceId,
  primaryAction = "start",
  onOpen,
  onRemove,
  loading = false,
  error = null,
  errorKind = null,
  onOpenModelSettings,
  creating = false,
  cancelLabel = "Cancel",
  serverPathError = null,
  browse = null,
  worktreeSupported = false,
  serverPath,
  validationError,
  cancelRef,
  pathRef,
  firstWorkspaceRef,
  onRetry,
  onCancel,
  onCreate,
  onViewChange,
  onServerPathChange,
  onServerPathSubmit,
  onBrowseChoose,
  useWorktree,
  onUseWorktreeChange,
}: PickerBodyProps) {
  const t = useUiText();
  const hasWorkspaces = workspaces.length > 0;

  return (
    <>
      <header className={styles.header}>
        {view === "browse" || (view === "add" && hasWorkspaces) ? (
          <button
            type="button"
            className={styles.back}
            aria-label={
              view === "browse"
                ? t("Back to the workspace path")
                : t("Back to workspaces")
            }
            disabled={creating}
            onClick={() => onViewChange(view === "browse" ? "add" : "choose")}
          >
            <ArrowLeftIcon />
          </button>
        ) : null}
        <span className={styles.sessionMark} aria-hidden="true">
          <OctopusLogo size={32} />
        </span>
        <div className={styles.heading}>
          <h2 id={titleId} className={styles.title}>
            {view === "choose"
              ? t("Choose a workspace")
              : view === "browse"
                ? t("Browse server folders")
                : t("Add workspace")}
          </h2>
          <p id={descriptionId} className={styles.description}>
            {view === "choose"
              ? primaryAction === "open" && hasWorkspaces
                ? t("Return to a recent workspace, or add another.")
                : t("Choose where this coding session will run.")
              : view === "browse"
                ? t(
                    "Pick a folder on the Octos server to open existing sessions or start a new one.",
                  )
                : t(
                    "Choose a project folder to open existing sessions or start a new one.",
                  )}
          </p>
        </div>
      </header>

      {worktreeSupported ? (
        <label className={styles.worktreeToggle}>
          <input
            type="checkbox"
            checked={useWorktree}
            disabled={creating}
            onChange={(event) => onUseWorktreeChange(event.target.checked)}
          />
          <span>{t("Start in isolated Git worktree")}</span>
        </label>
      ) : null}

      {view === "choose" ? (
        <div className={styles.body}>
          {loading && !hasWorkspaces ? (
            <div className={styles.state} role="status" aria-live="polite">
              <SkeletonRows rows={3} />
              <span>{t("Loading recent workspace paths…")}</span>
            </div>
          ) : null}

          {error ? (
            <div
              className={`${styles.state} ${styles.errorState}`}
              role="alert"
            >
              <span>{error}</span>
              {errorKind === "model_config_missing" && onOpenModelSettings ? (
                <button
                  type="button"
                  className={styles.retry}
                  onClick={onOpenModelSettings}
                >
                  {t("Open model settings")}
                </button>
              ) : null}
              {errorKind === "chat_workspace_reserved" ? (
                <button
                  type="button"
                  className={styles.retry}
                  onClick={() => onViewChange("browse")}
                >
                  {t("Choose a different folder")}
                </button>
              ) : null}
              {onRetry ? (
                <button
                  type="button"
                  className={styles.retry}
                  onClick={onRetry}
                >
                  {t("Retry")}
                </button>
              ) : null}
            </div>
          ) : null}

          {hasWorkspaces || serverWorkingDirectory ? (
            <ul
              className={styles.workspaceList}
              aria-label={t("Recent workspace paths")}
            >
              {serverWorkingDirectory ? (
                <li key="server-working-directory">
                  <button
                    type="button"
                    className={styles.workspace}
                    data-workspace-entry="server-working-directory"
                    title={t("Start a new session in {value0}", {
                      value0: t(serverWorkingDirectory.label),
                    })}
                    disabled={creating || serverWorkingDirectory.path === null}
                    onClick={() => {
                      const path = serverWorkingDirectory.path;
                      if (path)
                        onCreate({
                          workspacePath: path,
                          ...(worktreeSupported && useWorktree
                            ? { worktree: true }
                            : {}),
                        });
                    }}
                  >
                    <span className={styles.folder} aria-hidden="true">
                      <FolderIcon />
                    </span>
                    <span className={styles.workspaceText}>
                      <span className={styles.workspaceName}>
                        {t(serverWorkingDirectory.label)}
                      </span>
                      {serverWorkingDirectory.path ? (
                        <span className={styles.workspacePath}>
                          {serverWorkingDirectory.path}
                        </span>
                      ) : null}
                    </span>
                    <span className={styles.rowAction}>{t("Start")}</span>
                  </button>
                </li>
              ) : null}
              <RecentWorkspaceRows
                workspaces={workspaces}
                selectedWorkspaceId={selectedWorkspaceId}
                primary={primaryAction}
                creating={creating}
                browse={browse}
                firstRef={firstWorkspaceRef}
                onStart={(path) => {
                  const request = workspaceCreateRequest(path);
                  if (request)
                    onCreate({
                      ...request,
                      ...(worktreeSupported && useWorktree
                        ? { worktree: true }
                        : {}),
                    });
                }}
                onOpen={onOpen}
                onRemove={onRemove}
              />
            </ul>
          ) : !loading && !error ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon} aria-hidden="true">
                <OctopusLogo size={22} />
              </span>
              <strong>{t("No recent workspace paths")}</strong>
              <span>
                {t("Enter a path on the Octos server to start a session.")}
              </span>
            </div>
          ) : null}

          {loading && hasWorkspaces ? (
            <div className={styles.refreshing} role="status" aria-live="polite">
              {t("Refreshing recent paths…")}
            </div>
          ) : null}
          {creating ? (
            <p className={styles.refreshing} role="status">
              {t("Starting your session…")}
            </p>
          ) : null}
        </div>
      ) : view === "browse" && browse ? (
        <>
          {/* T-0875: a server refusal for the browsed folder used to vanish
              in this view — the typed/manual views show it, browse must too.
              Choosing another folder or typing a path stays possible. */}
          {error ? (
            <div
              className={`${styles.state} ${styles.errorState}`}
              role="alert"
            >
              <span>{error}</span>
            </div>
          ) : null}
          <WorkspaceFolderBrowser
            adapter={browse}
            initialPath={workspaceBrowseOpenPath(serverPath)}
            titleId={titleId}
            disabled={creating}
            onChoose={onBrowseChoose}
            onBack={() => onViewChange("add")}
          />
          <div className={styles.footer}>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={creating}
              onClick={() => onViewChange("add")}
            >
              {t("Enter path manually")}
            </button>
          </div>
        </>
      ) : (
        <form
          className={styles.body}
          onSubmit={onServerPathSubmit}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.nativeEvent.isComposing)
              event.preventDefault();
          }}
        >
          <label
            className={styles.fieldLabel}
            htmlFor={`${titleId}-server-path`}
          >
            {t("Server workspace path")}
          </label>
          <input
            ref={pathRef}
            id={`${titleId}-server-path`}
            className={styles.pathInput}
            type="text"
            value={serverPath}
            placeholder="/srv/projects/octoscode"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            disabled={creating}
            aria-invalid={validationError ? "true" : undefined}
            aria-describedby={`${titleId}-path-help${validationError ? ` ${titleId}-path-error` : ""}`}
            onChange={(event) => onServerPathChange(event.target.value)}
          />
          <p id={`${titleId}-path-help`} className={styles.pathHelp}>
            {t(
              "Enter a path on the Octos server, for example /home/you/projects/my-app.",
            )}
          </p>
          {browse ? (
            <button
              type="button"
              className={styles.addButton}
              data-workspace-browse="true"
              aria-label={t("Browse server folders")}
              disabled={creating}
              onClick={() => onViewChange("browse")}
            >
              <FolderIcon />
              <span>{t("Browse…")}</span>
            </button>
          ) : null}
          {validationError || serverPathError ? (
            <p
              id={`${titleId}-path-error`}
              className={styles.validation}
              role="alert"
              data-server-path-error="true"
            >
              {serverPathError ?? validationError}
            </p>
          ) : null}
          {error ? (
            <div
              className={`${styles.state} ${styles.errorState}`}
              role="alert"
            >
              <span>{error}</span>
              {errorKind === "model_config_missing" && onOpenModelSettings ? (
                <button
                  type="button"
                  className={styles.retry}
                  onClick={onOpenModelSettings}
                >
                  {t("Open model settings")}
                </button>
              ) : null}
              {errorKind === "chat_workspace_reserved" ? (
                <button
                  type="button"
                  className={styles.retry}
                  onClick={() => onViewChange("browse")}
                >
                  {t("Choose a different folder")}
                </button>
              ) : null}
              {onRetry ? (
                <button
                  type="button"
                  className={styles.retry}
                  onClick={onRetry}
                  disabled={creating}
                >
                  {t("Retry")}
                </button>
              ) : null}
            </div>
          ) : null}
          <div className={styles.formSpacer} />
          <div className={styles.footer}>
            <button
              ref={cancelRef}
              type="button"
              className={styles.secondaryButton}
              disabled={creating}
              onClick={onCancel}
            >
              {t(cancelLabel)}
            </button>
            <button
              type="submit"
              className={styles.primaryButton}
              disabled={creating || !serverPath.trim()}
            >
              {creating ? t("Starting…") : t("Start session")}
            </button>
          </div>
        </form>
      )}

      {view === "choose" ? (
        <footer className={styles.footer}>
          <button
            ref={!hasWorkspaces ? firstWorkspaceRef : undefined}
            type="button"
            className={styles.addButton}
            disabled={creating}
            onClick={() => onViewChange("add")}
          >
            <PlusIcon />
            <span>{t("Add workspace")}</span>
          </button>
          <button
            ref={cancelRef}
            type="button"
            className={styles.secondaryButton}
            disabled={creating}
            onClick={onCancel}
          >
            {t(cancelLabel)}
          </button>
        </footer>
      ) : null}
    </>
  );
}

/**
 * Controlled product entry for creating a session in a known or new Workspace.
 * Session/profile identifiers are deliberately absent from this interaction.
 */
export function NewSessionWorkspacePicker({
  open = true,
  presentation = "dialog",
  initialView = "choose",
  ...props
}: NewSessionWorkspacePickerProps) {
  const titleId = useId();
  const descriptionId = `${titleId}-description`;
  const cancelRef = useRef<HTMLButtonElement>(null);
  const pathRef = useRef<HTMLInputElement>(null);
  const firstWorkspaceRef = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<WorkspacePickerView>(initialView);
  const [serverPath, setServerPath] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [useWorktree, setUseWorktree] = useState(false);
  // A fresh browser has no paths to choose from. Open the useful step directly
  // — unless the §5.1 "Server's working directory" row is there to choose
  // (including its disabled "(path not reported)" variant, which must stay
  // visible so the user sees why an explicit path is needed).
  const activeView =
    // Fail closed: a browse view can only stand while the adapter the feature
    // gate handed us is still there.
    view === "browse" && !props.browse
      ? "add"
      : view === "choose" &&
          !props.workspaces.length &&
          !props.serverWorkingDirectory &&
          !props.loading
        ? props.browse
          ? "browse"
          : "add"
        : view;

  useEffect(() => {
    if (!open) return;
    setView(initialView);
    setServerPath("");
    setValidationError(null);
    setUseWorktree(false);
  }, [initialView, open]);

  useEffect(() => {
    if (!open || activeView !== "add") return;
    const frame = requestAnimationFrame(() => pathRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, activeView]);

  // The page form of the chooser: the newest workspace takes focus, so Enter
  // opens it. A modal does this through initialFocusRef.
  const canFocusRecent =
    open &&
    presentation === "hero" &&
    activeView === "choose" &&
    props.workspaces.length > 0;
  useEffect(() => {
    if (!canFocusRecent) return;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body)
        firstWorkspaceRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [canFocusRecent]);

  if (!open) return null;

  const changeView = (nextView: WorkspacePickerView) => {
    setView(nextView);
    setValidationError(null);
  };

  const changeServerPath = (path: string) => {
    setServerPath(path);
    if (validationError) setValidationError(null);
  };

  const chooseBrowsedFolder = (path: string) => {
    setServerPath(path);
    setValidationError(null);
    props.onCreate({
      workspacePath: path,
      ...(props.worktreeSupported && useWorktree ? { worktree: true } : {}),
    });
  };

  const submitServerPath = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (props.creating) return;
    const request = workspaceCreateRequest(serverPath);
    if (!request) {
      setValidationError("Enter a workspace path on the Octos server.");
      return;
    }
    props.onCreate({
      ...request,
      ...(props.worktreeSupported && useWorktree ? { worktree: true } : {}),
    });
  };

  const body = (
    <PickerBody
      {...props}
      open={open}
      presentation={presentation}
      initialView={initialView}
      titleId={titleId}
      descriptionId={descriptionId}
      view={activeView}
      serverPath={serverPath}
      validationError={validationError}
      cancelRef={cancelRef}
      pathRef={pathRef}
      firstWorkspaceRef={firstWorkspaceRef}
      onViewChange={changeView}
      onServerPathChange={changeServerPath}
      onServerPathSubmit={submitServerPath}
      onBrowseChoose={chooseBrowsedFolder}
      useWorktree={useWorktree}
      onUseWorktreeChange={setUseWorktree}
    />
  );

  if (presentation === "hero") {
    return (
      <section
        className={`${styles.surface} ${styles.hero}`}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={props.creating || undefined}
      >
        {body}
      </section>
    );
  }

  return (
    <ModalSurface
      backdropClassName={styles.overlay ?? ""}
      dialogClassName={styles.surface ?? ""}
      labelledBy={titleId}
      describedBy={descriptionId}
      initialFocusRef={activeView === "add" ? pathRef : firstWorkspaceRef}
      closeOnBackdrop={!props.creating}
      onEscape={() => {
        if (!props.creating) props.onCancel();
      }}
    >
      {body}
    </ModalSurface>
  );
}
export { serverWorkingDirectoryEntry } from "./server-working-directory.ts";
