import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  CORE_RELEASES,
  compareVersions,
} from "../connection/core-requirements.tsx";
import type {
  DeliveredTextCommands,
  TurnCommitCommands,
  PlanUpdated,
  UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import type { DiffReviewRuntimeState } from "../review/use-coding-safety.ts";
import type { SessionWorktreeState } from "../review/use-session-worktree.ts";
import type { SupervisedTask } from "../supervision/model.ts";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import { outputFileKey } from "../timeline/session-file-read.ts";
import type { WorkspaceBrowseAdapter } from "../workspace-create/workspace-browse.ts";
import type { AutonomyClient } from "../autonomy/binding.ts";
import { AutomationTab } from "./AutomationTab.tsx";
import { FilesTab, type FilesTabProps } from "./FilesTab.tsx";
import { OutputsTab } from "./OutputsTab.tsx";
import { OverviewTab } from "./OverviewTab.tsx";
import type { SessionPanelTab } from "./panel-layout.ts";
import { SessionPanel } from "./SessionPanel.tsx";
import {
  workspaceRelativePath,
  type SessionFileChange,
} from "./session-changes.ts";
import { resolvePanelFile } from "./panel-selection.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./SessionPanelTabs.module.css";

import type { BrowserTabProps } from "./BrowserTab.tsx";
import type { InstructionsTabProps } from "./InstructionsTab.tsx";
const BrowserTab = lazy(() => import("./BrowserTab.tsx"));
const InstructionsTab = lazy(() => import("./InstructionsTab.tsx"));
const ChangesView = lazy(() =>
  import("../review/ChangesView.tsx").then(({ ChangesView }) => ({
    default: ChangesView,
  })),
);

export interface SessionPanelHostProps {
  presentation: "column" | "drawer";
  tab: SessionPanelTab;
  width: number;
  availableWidth: () => number;
  onTabChange: (tab: SessionPanelTab) => void;
  onWidthChange: (width: number) => void;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null> | undefined;
  /** Incremented when the user opens the panel: focus moves to its tab. */
  focusRequest?: number | undefined;
  className?: string | undefined;
  /** Only these tabs. */
  only?: readonly SessionPanelTab[] | undefined;
  /** Chat's file-outputs permission entry (T-E), shown above Outputs. */
  headerNote?: React.ReactNode | undefined;
  renderBackgroundRuns?:
    ((emptyOutputs?: React.ReactNode) => React.ReactNode) | undefined;
  onCompose: (() => void) | null;
  /** The open Session is a chat on screen. */
  chat?: boolean | undefined;

  workspaceRoot: string;
  selectedPath: string | null;
  onSelectPath: (path: string | null) => void;
  browse: WorkspaceBrowseAdapter | null;
  /** The real workspace tree (T-0417); null without the listing surface. */
  tree: FilesTabProps["tree"];
  /** Open a workspace file that is not a recorded change: select + preview. */
  onOpenPath?: ((path: string) => void) | undefined;
  /** The connected Core's version: undefined until known, null when unreported. */
  serverVersion?: string | null | undefined;
  changes: readonly SessionFileChange[];
  /** This tab undid the Session's latest turn (and has not redone it). */
  changesUndone?: boolean;
  branchAtOpen?: string | null;
  turnCommit?: TurnCommitCommands | null;
  worktree?: SessionWorktreeState | null;
  turnActive?: boolean;
  diffReview: DiffReviewRuntimeState;
  onOpenPreview: (previewId: string) => void;
  onRefreshChanges: () => void;
  onChangesScope: (scope: "turn" | "workspace") => void;

  planAvailable: boolean;
  plan: PlanUpdated | null;
  finishedPlan: PlanUpdated | null;
  taskListAvailable: boolean;
  tasks: readonly SupervisedTask[];
  onOpenTask?: ((taskId: string) => void) | undefined;

  delivered: readonly string[];
  access: AttachmentAccess | null;
  browser: BrowserTabProps | null;
  instructions: InstructionsTabProps | null;
  editCommands?: DeliveredTextCommands | null;
  mayEdit?: boolean;
  editBusy?: boolean;
  editScope?: string;
  automation: {
    client: AutonomyClient;
    sessionId: string;
    capabilities: UiProtocolCapabilities;
    authorityKey: string;
  } | null;
}

/** The session panel with its tabs wired to the open Session's state. */
export function SessionPanelHost(props: SessionPanelHostProps) {
  const t = useUiText();
  // T-0417: probe the workspace tree once per root. undefined while probing;
  // null when this Core answers with the legacy flat listing (older server).
  const [treeProbe, setTreeProbe] = useState<{
    root: string;
    page:
      | {
          entries: { name: string; path: string; kind: "file" | "dir" }[];
          nextCursor: string | null;
        }
      | null
      | undefined;
  }>({ root: props.workspaceRoot, page: undefined });
  // N71: the tree listing is not advertised. A server older than the release
  // that added it answers the probe with its flat listing, which is often
  // empty and must not pass for an empty tree.
  const treeTooOld =
    Boolean(props.serverVersion) &&
    compareVersions(props.serverVersion!, CORE_RELEASES.workspaceTree) < 0;
  useEffect(() => {
    const tree = props.tree;
    if (!tree || treeTooOld) return;
    let live = true;
    const root = props.workspaceRoot;
    setTreeProbe({ root, page: undefined });
    tree.list("").then(
      (result) =>
        live &&
        setTreeProbe({ root, page: result.supported ? result.page : null }),
      () => live && setTreeProbe({ root, page: null }),
    );
    return () => {
      live = false;
    };
  }, [props.tree, props.workspaceRoot, treeTooOld]);
  const treePage = treeTooOld
    ? null
    : props.tree && treeProbe.root === props.workspaceRoot
      ? treeProbe.page
      : undefined;
  const treeListed = props.tree !== null && Boolean(treePage);
  const selected = resolvePanelFile(
    props.selectedPath,
    props.workspaceRoot,
    props.changes,
    props.delivered,
  );
  const selectedPreviewId = selected.change?.previewId ?? null;
  const showingChanges = props.tab === "changes";
  const loaded = props.diffReview.active;
  const requestedPreview = useRef<string | null>(null);
  const refreshRef = useRef(props.onRefreshChanges);
  const openRef = useRef(props.onOpenPreview);
  refreshRef.current = props.onRefreshChanges;
  openRef.current = props.onOpenPreview;
  useEffect(() => {
    if (
      !showingChanges ||
      props.diffReview.loading ||
      (props.selectedPath && !selectedPreviewId)
    )
      return;
    if (
      !loaded ||
      (selectedPreviewId &&
        props.diffReview.scope === "turn" &&
        selectedPreviewId !== props.diffReview.result?.preview.preview_id &&
        selectedPreviewId !== requestedPreview.current)
    ) {
      requestedPreview.current = selectedPreviewId;
      if (selectedPreviewId) openRef.current(selectedPreviewId);
      else refreshRef.current();
    }
  }, [
    showingChanges,
    loaded,
    props.selectedPath,
    selectedPreviewId,
    props.diffReview.scope,
    props.diffReview.loading,
    props.diffReview.result,
  ]);

  const openChange = (change: SessionFileChange) => {
    props.onSelectPath(change.path);
    props.onTabChange("changes");
    if (change.previewId) {
      requestedPreview.current = change.previewId;
      props.onOpenPreview(change.previewId);
    }
  };
  const refresh = () => {
    if (props.diffReview.scope === "turn" && selectedPreviewId)
      props.onOpenPreview(selectedPreviewId);
    else props.onRefreshChanges();
  };
  // A tree-picked file is no Session change or delivery, yet readable from
  // the workspace — only the retained-records miss is "gone" (T-0417).
  const workspaceReadable =
    treeListed &&
    props.selectedPath !== null &&
    Boolean(
      props.access?.downloadWorkspaceFile &&
      props.access.workspacePathAvailable?.(props.selectedPath),
    );
  const missing =
    props.selectedPath !== null && !selected.found && !workspaceReadable;

  // One count per file: a file written here and also sent to you is one
  // output listed under both sources (T-0629).
  const outputFiles = new Set(
    [
      ...props.changes
        .filter((change) => change.operation !== "delete")
        .map((change) => change.path),
      ...props.delivered,
    ].map((path) => outputFileKey(path, props.workspaceRoot)),
  );
  const outputs =
    outputFiles.size +
    props.tasks.filter((task) => task.outputFiles.length).length;

  return (
    <SessionPanel
      presentation={props.presentation}
      tab={props.tab}
      focusRequest={props.focusRequest}
      width={props.width}
      availableWidth={props.availableWidth}
      counts={{ changes: props.changes.length, outputs }}
      browserAvailable={props.browser !== null}
      automationAvailable={props.automation !== null}
      instructionsAvailable={props.instructions !== null}
      only={props.only}
      onTabChange={props.onTabChange}
      onWidthChange={props.onWidthChange}
      onClose={props.onClose}
      returnFocusRef={props.returnFocusRef}
      className={props.className}
    >
      {props.selectedPath &&
      props.tab !== "instructions" &&
      props.tab !== "browser" ? (
        <div
          className={styles.selection}
          role="group"
          aria-label={t("Selected file")}
        >
          <strong>{props.selectedPath}</strong>
          <div className={styles.selectionActions}>
            <button
              type="button"
              className={styles.action}
              disabled={!selectedPreviewId || !props.diffReview.available}
              onClick={() => {
                if (selected.change) openChange(selected.change);
              }}
            >
              {t("View changes")}
            </button>
            {props.tab !== "outputs" ? (
              <button
                type="button"
                className={styles.action}
                disabled={!selected.found}
                onClick={() => props.onTabChange("outputs")}
              >
                {t("Preview file")}
              </button>
            ) : null}
            {props.tab !== "outputs" ? (
              <button
                type="button"
                className={styles.action}
                onClick={() => props.onSelectPath(null)}
              >
                {t("Clear selection")}
              </button>
            ) : null}
          </div>
          {missing ? (
            <p className={styles.note} role="status">
              {t(
                "This file is no longer in the session's retained files. Select another file.",
              )}
            </p>
          ) : null}
        </div>
      ) : null}
      {props.tab === "browser" && props.browser ? (
        <Suspense fallback={null}>
          <BrowserTab key={props.browser.sessionRef} {...props.browser} />
        </Suspense>
      ) : props.tab === "instructions" && props.instructions ? (
        <Suspense fallback={null}>
          <InstructionsTab {...props.instructions} />
        </Suspense>
      ) : props.tab === "automation" && props.automation ? (
        <AutomationTab
          client={props.automation.client}
          sessionId={props.automation.sessionId}
          capabilities={props.automation.capabilities}
          authorityKey={props.automation.authorityKey}
        />
      ) : props.tab === "overview" ? (
        <OverviewTab
          planAvailable={props.planAvailable}
          plan={props.plan}
          finishedPlan={props.finishedPlan}
          taskListAvailable={props.taskListAvailable}
          tasks={props.tasks}
          onOpenTask={props.onOpenTask}
        />
      ) : props.tab === "files" ? (
        <FilesTab
          root={props.workspaceRoot}
          selectedPath={props.selectedPath}
          browse={props.browse}
          tree={props.tree}
          treePage={treePage}
          serverVersion={props.serverVersion}
          changes={props.changes}
          onOpenChange={openChange}
          onOpenPath={(path) =>
            props.onOpenPath
              ? props.onOpenPath(path)
              : (props.onSelectPath(path), props.onTabChange("outputs"))
          }
        />
      ) : props.tab === "changes" ? (
        <Suspense fallback={null}>
          <ChangesView
            branchAtOpen={props.branchAtOpen ?? null}
            turnCommit={props.turnCommit ?? null}
            worktree={props.worktree ?? null}
            turnActive={props.turnActive ?? false}
            state={
              props.selectedPath &&
              !selectedPreviewId &&
              props.diffReview.scope === "turn"
                ? {
                    ...props.diffReview,
                    result: null,
                    error: null,
                    loading: false,
                  }
                : props.diffReview
            }
            selectedPath={props.selectedPath}
            changes={props.changes}
            undone={props.changesUndone ?? false}
            onOpenChange={openChange}
            onRefresh={refresh}
            onScopeChange={props.onChangesScope}
            onCompose={props.onCompose}
          />
        </Suspense>
      ) : (
        <OutputsTab
          headerNote={props.headerNote}
          renderBackgroundRuns={props.renderBackgroundRuns}
          onCompose={props.onCompose}
          chat={props.chat}
          changes={props.changes}
          delivered={props.delivered}
          workspaceRoot={props.workspaceRoot}
          access={props.access}
          editCommands={props.editCommands ?? null}
          mayEdit={Boolean(props.mayEdit)}
          editBusy={Boolean(props.editBusy)}
          editScope={props.editScope ?? ""}
          workspaceListed={treeListed}
          folderEntries={treeListed ? (treePage?.entries ?? null) : null}
          tasks={props.tasks}
          selectedPath={props.selectedPath}
          selected={selected}
          onSelectPath={props.onSelectPath}
          onOpenDelivered={(reference) =>
            props.onSelectPath(
              workspaceRelativePath(reference, props.workspaceRoot),
            )
          }
          onOpenTask={props.onOpenTask}
        />
      )}
    </SessionPanel>
  );
}
