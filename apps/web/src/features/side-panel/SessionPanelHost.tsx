import type { InstalledSkill } from "@octos-org/octospace-client/skills";
import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import type {
  CitationRef,
  DeliveredTextCommands,
  NotebookNoteRecord,
  OctosUiClient,
  TurnCommitCommands,
  PlanUpdated,
} from "@octos-org/octospace-client/protocol";
import type { OaspAnchorForkSession } from "@octos-org/octospace-client/oasp-anchors";
import type { MediaCapabilities } from "@octos-org/octospace-client/media-proxy";
import type { StudioPreset } from "../notebook/studio-presets.ts";
import type { NotebookController } from "../notebook/use-notebook.ts";
import type { DiffReviewRuntimeState } from "../review/use-coding-safety.ts";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import { outputFileKey } from "../timeline/session-file-read.ts";
import {
  filterVisibleAttachments,
  isDeliverableArtifactPath,
  isInternalScratchPath,
} from "../timeline/artifact-tools.ts";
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

import type { InstructionsTabProps } from "./InstructionsTab.tsx";
const InstructionsTab = lazy(() => import("./InstructionsTab.tsx"));
const SourcesTab = lazy(() =>
  import("../notebook/SourcesTab.tsx").then(({ SourcesTab }) => ({
    default: SourcesTab,
  })),
);
const StudioTab = lazy(() =>
  import("../notebook/StudioTab.tsx").then(({ StudioTab }) => ({
    default: StudioTab,
  })),
);
const NotesTab = lazy(() =>
  import("../notebook/NotesTab.tsx").then(({ NotesTab }) => ({
    default: NotesTab,
  })),
);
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
  onCompose: (() => void) | null;
  /** The open Session is a chat on screen. */
  chat?: boolean | undefined;

  workspaceRoot: string;
  selectedPath: string | null;
  onSelectPath: (path: string | null) => void;
  /** The real workspace tree (T-0417); null without the listing surface. */
  tree: FilesTabProps["tree"];
  /** Open a workspace file that is not a recorded change: select + preview. */
  onOpenPath?: ((path: string) => void) | undefined;
  changes: readonly SessionFileChange[];
  /** This tab undid the Session's latest turn (and has not redone it). */
  changesUndone?: boolean;
  branchAtOpen?: string | null;
  turnCommit?: TurnCommitCommands | null;
  diffReview: DiffReviewRuntimeState;
  onOpenPreview: (previewId: string) => void;
  onRefreshChanges: () => void;
  onChangesScope: (scope: "turn" | "workspace") => void;

  planAvailable: boolean;
  plan: PlanUpdated | null;
  finishedPlan: PlanUpdated | null;
  oaspClient?: OctosUiClient | null | undefined;
  sessionId?: string | null | undefined;
  canWrite?: boolean | undefined;
  mediaCapabilities?: MediaCapabilities | null | undefined;
  onOpenForkedSession?: ((session: OaspAnchorForkSession) => void) | undefined;
  onBranchSwitched?: (() => void | Promise<void>) | undefined;
  onInsertCommand?: ((slashCommand: string) => void) | undefined;

  delivered: readonly string[];
  access: AttachmentAccess | null;
  instructions: InstructionsTabProps | null;
  notebook?: NotebookController | null;
  sourcesRailOpen?: boolean | undefined;
  language?: "en" | "zh" | undefined;
  turnRunning?: boolean | undefined;
  loadStudioSkills?: (() => Promise<InstalledSkill[]>) | undefined;
  onGenerateStudioPreset?: ((preset: StudioPreset) => void) | undefined;
  onOpenPodcastStudio?:
    | ((seed?: {
        title?: string;
        script?: string;
        sourceMarkdown?: string;
        sourceCount?: number;
        autoGenerate?: boolean;
      }) => void)
    | undefined;
  onOpenVideoStudio?:
    | ((seed?: {
        title?: string;
        prompt?: string;
        sourceMarkdown?: string;
        sourceCount?: number;
      }) => void)
    | undefined;
  onCreatePodcastFromNotes?:
    ((notes: readonly NotebookNoteRecord[]) => void) | undefined;
  onCreateVideoFromNotes?:
    ((notes: readonly NotebookNoteRecord[]) => void) | undefined;
  onOpenStudioWithNotes?:
    ((notes: readonly NotebookNoteRecord[]) => void) | undefined;
  onRunStudioPresetOnNotes?:
    | ((preset: StudioPreset, notes: readonly NotebookNoteRecord[]) => void)
    | undefined;
  onSaveOutputToNote?:
    | ((title: string, markdown: string) => void | Promise<void>)
    | undefined;
  onSynthesizeNotes?:
    ((notes: readonly NotebookNoteRecord[]) => void) | undefined;
  onJumpToSource?: ((sourceId: string) => void) | undefined;
  onSelectCitation?:
    | ((citation: CitationRef, allCitations?: readonly CitationRef[]) => void)
    | undefined;
  editCommands?: DeliveredTextCommands | null;
  mayEdit?: boolean;
  editBusy?: boolean;
  editScope?: string;
}

/** The session panel with its tabs wired to the open Session's state. */
export function SessionPanelHost(props: SessionPanelHostProps) {
  const t = useUiText();
  // T-0417: probe the workspace tree once per root. undefined while probing;
  // null when the listing failed.
  const [treeProbe, setTreeProbe] = useState<{
    root: string;
    page: FilesTabProps["treePage"];
  }>({ root: props.workspaceRoot, page: undefined });
  useEffect(() => {
    const tree = props.tree;
    if (!tree) return;
    let live = true;
    const root = props.workspaceRoot;
    setTreeProbe({ root, page: undefined });
    tree.list("").then(
      (page) => live && setTreeProbe({ root, page }),
      () => live && setTreeProbe({ root, page: null }),
    );
    return () => {
      live = false;
    };
  }, [props.tree, props.workspaceRoot]);
  const treePage =
    props.tree && treeProbe.root === props.workspaceRoot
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
        .filter(
          (change) =>
            change.operation !== "delete" &&
            isDeliverableArtifactPath(change.path, props.workspaceRoot),
        )
        .map((change) => change.path),
      ...filterVisibleAttachments(
        props.delivered.filter(
          (path) => !isInternalScratchPath(path, props.workspaceRoot),
        ),
      ),
    ].map((path) => outputFileKey(path, props.workspaceRoot)),
  );
  const outputs = outputFiles.size;

  const notebookAvailable = Boolean(props.notebook?.available);

  return (
    <SessionPanel
      presentation={props.presentation}
      tab={props.tab}
      focusRequest={props.focusRequest}
      width={props.width}
      availableWidth={props.availableWidth}
      counts={{
        changes: props.changes.length,
        outputs,
        ...(notebookAvailable && props.notebook
          ? {
              sources: props.notebook.sources.length,
              notes: props.notebook.notes.length,
            }
          : {}),
      }}
      instructionsAvailable={props.instructions !== null}
      notebookAvailable={notebookAvailable}
      only={props.only}
      onTabChange={props.onTabChange}
      onWidthChange={props.onWidthChange}
      onClose={props.onClose}
      returnFocusRef={props.returnFocusRef}
      className={props.className}
    >
      {props.selectedPath &&
      props.tab !== "instructions" &&
      props.tab !== "sources" &&
      props.tab !== "studio" &&
      props.tab !== "notes" ? (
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
      {props.tab === "sources" && props.notebook?.available ? (
        <Suspense fallback={null}>
          <SourcesTab
            notebook={props.notebook}
            access={props.access}
            onOpenWorkspaceFile={(path) =>
              props.onOpenPath
                ? props.onOpenPath(path)
                : (props.onSelectPath(path), props.onTabChange("outputs"))
            }
          />
        </Suspense>
      ) : props.tab === "studio" && props.notebook?.available ? (
        <Suspense fallback={null}>
          <StudioTab
            notebook={props.notebook}
            language={props.language ?? "en"}
            turnRunning={Boolean(props.turnRunning)}
            mediaCapabilities={props.mediaCapabilities}
            loadSkills={props.loadStudioSkills}
            onGeneratePreset={(preset) =>
              props.onGenerateStudioPreset?.(preset)
            }
            onOpenPodcastStudio={props.onOpenPodcastStudio}
            onOpenVideoStudio={props.onOpenVideoStudio}
            onSelectCitation={(citation, list) => {
              props.notebook?.openCitation(citation, list);
              if (!props.sourcesRailOpen) props.onTabChange("sources");
              props.onSelectCitation?.(citation, list);
            }}
          />
        </Suspense>
      ) : props.tab === "notes" && props.notebook?.available ? (
        <Suspense fallback={null}>
          <NotesTab
            notebook={props.notebook}
            mediaCapabilities={props.mediaCapabilities}
            turnRunning={Boolean(props.turnRunning)}
            onSelectCitation={(citation, list) => {
              props.notebook?.openCitation(citation, list);
              if (!props.sourcesRailOpen) props.onTabChange("sources");
              props.onSelectCitation?.(citation, list);
            }}
            onJumpToSource={(sourceId) => {
              props.notebook?.inspectSource(sourceId);
              if (!props.sourcesRailOpen) props.onTabChange("sources");
              props.onJumpToSource?.(sourceId);
            }}
            onSynthesizeNotes={props.onSynthesizeNotes}
            onCreatePodcastFromNotes={props.onCreatePodcastFromNotes}
            onCreateVideoFromNotes={props.onCreateVideoFromNotes}
            onOpenStudioWithNotes={props.onOpenStudioWithNotes}
            onRunStudioPresetOnNotes={props.onRunStudioPresetOnNotes}
          />
        </Suspense>
      ) : props.tab === "instructions" && props.instructions ? (
        <Suspense fallback={null}>
          <InstructionsTab {...props.instructions} />
        </Suspense>
      ) : props.tab === "overview" ? (
        <OverviewTab
          planAvailable={props.planAvailable}
          plan={props.plan}
          finishedPlan={props.finishedPlan}
          oaspAvailable={notebookAvailable}
          oaspClient={props.oaspClient}
          sessionId={props.sessionId}
          canWrite={props.canWrite}
          turnRunning={props.turnRunning}
          onOpenForkedSession={props.onOpenForkedSession}
          onBranchSwitched={props.onBranchSwitched}
          onInsertCommand={props.onInsertCommand}
        />
      ) : props.tab === "files" ? (
        <FilesTab
          root={props.workspaceRoot}
          selectedPath={props.selectedPath}
          tree={props.tree}
          treePage={treePage}
          changes={props.changes}
          onOpenChange={openChange}
          onOpenPath={(path) =>
            props.onOpenPath
              ? props.onOpenPath(path)
              : (props.onSelectPath(path), props.onTabChange("outputs"))
          }
          onAddToNotebook={
            props.notebook?.available && props.notebook.canWrite
              ? (path) => void props.notebook?.addWorkspaceFile(path)
              : undefined
          }
        />
      ) : props.tab === "changes" ? (
        <Suspense fallback={null}>
          <ChangesView
            branchAtOpen={props.branchAtOpen ?? null}
            turnCommit={props.turnCommit ?? null}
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
          selectedPath={props.selectedPath}
          selected={selected}
          onSelectPath={props.onSelectPath}
          onOpenDelivered={(reference) =>
            props.onSelectPath(
              workspaceRelativePath(reference, props.workspaceRoot),
            )
          }
          onSaveOutputToNote={props.onSaveOutputToNote}
        />
      )}
    </SessionPanel>
  );
}
