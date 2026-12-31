import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import { fileMentionParts } from "../composer/file-mentions.ts";
import type {
  ApprovalRequested,
  CitationRef,
} from "@octos-org/octospace-client/protocol";
import { CitationContext } from "../notebook/citation-context.ts";
import { CitationStrip } from "../notebook/CitationStrip.tsx";
import { ReplyCodeMode } from "../markdown/reply-code-mode.ts";
import { OctopusLogo } from "../../ui/OctopusLogo.tsx";
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  FileIcon,
  GitForkIcon,
  PencilIcon,
  StarIcon,
  StickyNoteIcon,
} from "../../ui/Icon.tsx";
import styles from "./Timeline.module.css";
import type { RecoveryPrompt, TimelineEntry } from "./entry-model.ts";
import { toolKind, type ToolKind } from "./tool-kind.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import { COLLAPSED_ALL, type FoldState } from "./folds.ts";
import { KineticThinkingBlock } from "./KineticThinkingBlock.tsx";
import { toolPreviewPrefix } from "./tool-preview.ts";
import { isCommandTool, toolTitle } from "./tool-presentation.ts";
import { isDeliverableArtifactPath } from "./artifact-tools.ts";
import type { TurnReceiptSource } from "./turn-receipt-source.ts";
import { TurnSummary } from "./TurnSummary.tsx";
import { recoveredFailuresByTurn } from "./turn-summary.ts";
import {
  terminalEntriesByTurn,
  renderItemId,
  withHydratedReceipts,
  timelineRenderItems,
} from "./step-groups.ts";
import { LiveTurnStage } from "./LiveTurnStage.tsx";
import { parseTextPlan, type TextPlan } from "./text-plan.ts";
import { TurnActivityIndicator } from "./TurnActivityIndicator.tsx";
import type { TurnActivity } from "./turn-activity.ts";
import { AttachmentList } from "./AttachmentList.tsx";
import { CommandOutput } from "../tool-output/CommandOutput.tsx";
import { workspaceRelativeArtifactPath } from "./session-file-read.ts";
import type { ConversationViewState } from "./use-conversation-scroll.ts";
import { FailureDetails } from "../error/ErrorNotice.tsx";
import type { FailureFacts } from "../error/diagnostics.tsx";

const MarkdownBody = lazy(() =>
  import("../markdown/MarkdownBody.tsx").then((module) => ({
    default: module.MarkdownBody,
  })),
);

/** Resolves a delivered path to a compare handler when it has 2+ versions. */
type VersionCompareResolver = (path: string) => (() => void) | undefined;

interface TimelineProps {
  entries: readonly TimelineEntry[];
  connected: boolean;
  viewState?: ConversationViewState | null;
  onSaveViewState?: () => void;
  /** Thinking option (Session settings); off = render no thinking at all. */
  showThinking?: boolean;
  /**
   * Per-block expanded memory while this session is open. Absent ids render
   * folded; omitting the prop leaves each disclosure reader-controlled.
   */
  folds?: FoldState;
  onToggleFold?: (id: string) => void;
  /** Explicit open/closed choice for blocks whose default is derived. */
  onSetFold?: (id: string, open: boolean) => void;
  onExpandAll?: (() => void) | undefined;
  onCollapseAll?: (() => void) | undefined;
  /** Live turn activity; rendered at the transcript bottom while streaming. */
  activity?: TurnActivity | null;
  workspaceFileReadAvailable?: boolean;
  /** The Session's workspace root, to tell a written file from a delivered one. */
  workspaceRoot?: string;
  /**
   * Replaces the default empty state of a connected, empty Session. Pass it
   * only while the Session is empty so the memoized transcript stays stable.
   */
  emptyState?: ReactNode;
  /** Undo / redo inside an ended turn's summary; `latest` is the transcript's last turn. */
  turnUndo?: ((turn: TurnUndoSlot) => ReactNode) | undefined;
  turnChanges?:
    ReadonlyMap<string, ReadonlyMap<string, string | null>> | undefined;
  receiptSource?: TurnReceiptSource;
  onEditMessage?: ((entry: TimelineEntry) => void) | undefined;
  /** N78: offer "Save as my template" on user turns. */
  onSaveTemplate?: ((entry: TimelineEntry) => void) | undefined;
  /** N93: the session search query; folded step groups with a match open. */
  searchQuery?: string | undefined;
  /** N84: paths with more than one delivery in this session. */
  deliveryVersions?: ReadonlyMap<string, readonly unknown[]> | undefined;
  /** N84: open the version compare dialog for a delivered path. */
  onCompareVersions?: ((path: string) => void) | undefined;
  editUnavailable?: string | undefined;
  onContinueTask?: ((prompt: RecoveryPrompt) => void) | undefined;
  fileOutputRecovery?: ReactNode;
  collaboratorResults?: ReactNode;
  /** Chat labels the usual turn steps as Activity. */
  chat?: boolean | undefined;
  approval?: ApprovalRequested | null | undefined;
  /** Entry id requested by user-message navigation; expands window if above startIndex. */
  revealEntryId?: string | null | undefined;
  /** Currently landed user-message entry id for subtle visual highlight. */
  highlightedEntryId?: string | null | undefined;
  onSelectCitation?:
    | ((citation: CitationRef, allCitations?: readonly CitationRef[]) => void)
    | undefined;
  onPinToNote?: ((entry: TimelineEntry) => void) | undefined;
  pinnedEntryIds?: ReadonlySet<string> | undefined;
  onForkConversation?: (() => void) | undefined;
}

export interface TurnUndoSlot {
  turnId: string;
  changed: boolean;
  latest: boolean;
}

export const Timeline = memo(function Timeline({
  entries,
  connected,
  viewState,
  onSaveViewState,
  showThinking = true,
  folds,
  onToggleFold,
  onSetFold,
  activity = null,
  workspaceFileReadAvailable = false,
  workspaceRoot = "",
  emptyState,
  turnUndo,
  turnChanges,
  receiptSource,
  onEditMessage,
  onSaveTemplate,
  onCompareVersions,
  deliveryVersions,
  searchQuery,
  editUnavailable,
  onContinueTask,
  fileOutputRecovery,
  collaboratorResults,
  chat = false,
  approval,
  revealEntryId = null,
  highlightedEntryId = null,
  onSelectCitation,
  onPinToNote,
  pinnedEntryIds,
  onForkConversation,
}: TimelineProps) {
  const t = useUiText();
  // An assistant row with no text still renders when it delivers files (a
  // `send_file` without a caption).
  const renderableEntries = useMemo(
    () =>
      entries.filter(
        (entry) =>
          entry.kind !== "assistant" ||
          entry.body.trim() ||
          Boolean(entry.media?.length || entry.unavailableMedia?.length),
      ),
    [entries],
  );
  const visibleEntries = useMemo(
    () =>
      withoutDeliveredStepFiles(
        showThinking
          ? renderableEntries
          : renderableEntries.filter((entry) => entry.kind !== "reasoning"),
        workspaceRoot,
      ),
    [renderableEntries, showThinking, workspaceRoot],
  );
  // Entry rows keep a stable toggle identity so their memo boundary holds
  // while the parent re-creates its handler on every render.
  const toggleRef = useRef(onToggleFold);
  toggleRef.current = onToggleFold;
  const toggleFold = useCallback((id: string) => toggleRef.current?.(id), []);
  // N84: a delivered path with two or more session versions offers compare.
  const compareVersions = useCallback<VersionCompareResolver>(
    (path) =>
      (deliveryVersions?.get(path)?.length ?? 0) > 1 && onCompareVersions
        ? () => onCompareVersions(path)
        : undefined,
    [deliveryVersions, onCompareVersions],
  );
  const setRef = useRef(onSetFold);
  setRef.current = onSetFold;
  const setFold = useCallback(
    (id: string, open: boolean) =>
      setRef.current ? setRef.current(id, open) : toggleRef.current?.(id),
    [],
  );
  // N93: a search hit inside a collapsed step group opens that group so the
  // DOM search can see (and highlight) the match.
  useEffect(() => {
    const query = searchQuery?.trim().toLowerCase();
    if (!query || !folds) return;
    const matches = (entry: TimelineEntry) =>
      `${entry.title} ${entry.body}`.toLowerCase().includes(query);
    for (const item of items) {
      if (item.type === "steps") {
        const collapsed = (folds[item.id] ?? false) === false;
        const hit = item.entries.some(matches);
        if (hit && collapsed) setFold(item.id, true);
        // Also open the matching tool cards inside the group.
        if (hit)
          for (const entry of item.entries)
            if (matches(entry) && folds[entry.id] !== true)
              setFold(entry.id, true);
        continue;
      }
      if (item.type === "entry" && item.entry.kind === "tool")
        if (matches(item.entry) && folds[item.entry.id] !== true)
          setFold(item.entry.id, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);
  // Keep the server-provided projection intact; only bound the initial DOM.
  // Anchoring by identity prevents incoming messages evicting a reader's row.
  const [firstVisibleId, setFirstVisibleId] = useState<string | null>(
    () => viewState?.firstVisibleId ?? null,
  );
  // Page the rendered turns and messages. Slicing raw tools first would
  // discard the beginning of a long turn and change its count on reload.
  const items = useMemo(
    () => timelineRenderItems(visibleEntries, chat, approval),
    [visibleEntries, chat, approval],
  );
  const knownIndex = items.findIndex(
    (item) => renderItemId(item) === firstVisibleId,
  );
  const startIndex =
    knownIndex < 0 ? Math.max(0, items.length - 40) : knownIndex;
  const timelineRef = useRef<HTMLDivElement>(null);
  const revealAnchor = useRef<{ element: Element; top: number } | null>(null);
  // Capture the old DOM before a Session/tab switch removes its entries.
  useLayoutEffect(() => onSaveViewState, [onSaveViewState]);
  // Expand the incremental DOM window just far enough when jumping to an
  // earlier user message in a long session (N88), keeping initial load bounded.
  useLayoutEffect(() => {
    if (!revealEntryId) return;
    const targetIndex = items.findIndex(
      (item) => item.type === "entry" && item.entry.id === revealEntryId,
    );
    if (targetIndex >= 0 && targetIndex < startIndex) {
      const anchorItem = items[Math.max(0, targetIndex - 4)];
      if (anchorItem) setFirstVisibleId(renderItemId(anchorItem));
    }
  }, [items, revealEntryId, startIndex]);
  useLayoutEffect(() => {
    const first = items[startIndex];
    if (viewState)
      viewState.firstVisibleId = first ? renderItemId(first) : null;
    if (knownIndex < 0 && first) setFirstVisibleId(renderItemId(first));
    const anchor = revealAnchor.current;
    const scroll = timelineRef.current?.closest(".conversation-scroll");
    if (anchor && scroll) {
      scroll.scrollTop +=
        anchor.element.getBoundingClientRect().top - anchor.top;
      revealAnchor.current = null;
    }
  });
  const turnEntries = useMemo(() => {
    const turns = new Map<string, TimelineEntry[]>();
    for (const entry of entries) {
      if (!entry.turnId) continue;
      const turn = turns.get(entry.turnId) ?? [];
      turn.push(entry);
      turns.set(entry.turnId, turn);
    }
    return turns;
  }, [entries]);
  const terminals = useMemo(() => terminalEntriesByTurn(entries), [entries]);
  const latestTurnId = entries.findLast(
    (entry) => entry.turnId !== undefined,
  )?.turnId;
  const recovered = recoveredFailuresByTurn(entries);
  const failedTurns = new Set(
    entries.flatMap((entry) =>
      entry.kind === "system" &&
      entry.id.startsWith("terminal:") &&
      entry.status === "error"
        ? [entry.id.slice("terminal:".length)]
        : [],
    ),
  );
  if (renderableEntries.length === 0) {
    if (connected && emptyState)
      return (
        <>
          {emptyState}
          {collaboratorResults}
        </>
      );
    return (
      <div className="empty-state">
        <div className="empty-mark">
          <OctopusLogo size={28} />
        </div>
        <span className="eyebrow">{t("Coding workspace")}</span>
        <h2>
          {connected
            ? t("Ask Octos to work on this repository")
            : t("Connect an Octos server")}
        </h2>
        <p>
          {connected
            ? t(
                "Describe a change, investigate a bug, or ask how the code works.",
              )
            : t(
                "Connect to your server to open a repository and start working.",
              )}
        </p>
        {collaboratorResults}
      </div>
    );
  }

  const renderedItems = withHydratedReceipts(
    items.slice(startIndex),
    terminals,
  );
  const turnHasAssistantProse = (turnId: string): boolean =>
    turnEntries
      .get(turnId)
      ?.some(
        (entry) =>
          entry.kind === "assistant" &&
          entry.title !== "Background agent" &&
          entry.body.trim().length > 0,
      ) ?? false;
  const turnHasEnded = (turnId: string): boolean =>
    terminals.has(turnId) ||
    (turnEntries
      .get(turnId)
      ?.some(
        (entry) => entry.turnSettled || entry.textTerminal !== undefined,
      ) ??
      false);
  const liveStageVisible = renderedItems.some(
    (item) =>
      (item.type === "steps" &&
        !turnHasEnded(item.turnId) &&
        !turnHasAssistantProse(item.turnId)) ||
      (item.type === "entry" &&
        item.entry.kind === "reasoning" &&
        item.entry.status === "running"),
  );

  return (
    <div
      ref={timelineRef}
      className={`timeline ${styles.timeline}`}
      role="log"
      aria-label={t("Conversation timeline")}
    >
      {startIndex > 0 ? (
        <button
          type="button"
          className={styles.earlierButton}
          onClick={() => {
            // Skip this button: anchor the first entry row.
            const first = timelineRef.current?.children[1];
            if (first)
              revealAnchor.current = {
                element: first,
                top: first.getBoundingClientRect().top,
              };
            setFirstVisibleId(
              renderItemId(items[Math.max(0, startIndex - 100)]!),
            );
          }}
        >
          {t("Show {count} earlier messages", {
            count: Math.min(startIndex, 100),
          })}
        </button>
      ) : null}
      {renderedItems.map((item) =>
        item.type === "summary" ? (
          <TurnSummary
            key={item.entry.id}
            terminal={item.entry}
            turnId={item.turnId}
            entries={turnEntries.get(item.turnId)!}
            transcript={visibleEntries}
            changes={turnChanges?.get(item.turnId)}
            source={receiptSource}
            onContinue={onContinueTask}
            latest={item.turnId === latestTurnId}
            workspaceRoot={workspaceRoot}
            undo={
              turnUndo &&
              (!chat || item.entry.latestTurnOutcome !== "completed")
                ? (turn) =>
                    turnUndo({
                      ...turn,
                      latest: item.turnId === latestTurnId,
                    })
                : undefined
            }
          />
        ) : item.type === "steps" ? (
          <StepGroup
            key={item.id}
            id={item.id}
            turnId={item.turnId}
            entries={item.entries}
            all={item.all}
            failedTurn={failedTurns.has(item.turnId)}
            recovered={recovered}
            turnEnded={turnHasEnded(item.turnId)}
            hasAssistantProse={turnHasAssistantProse(item.turnId)}
            showThinking={showThinking}
            folds={folds}
            onToggleFold={toggleFold}
            onSetFold={setFold}
            workspaceFileReadAvailable={workspaceFileReadAvailable}
            workspaceRoot={workspaceRoot}
            label={chat ? t("Activity") : undefined}
          />
        ) : item.attention ? (
          <ToolBlock
            key={item.entry.id}
            entry={item.entry}
            pinned
            readToolOutput={receiptSource?.toolOutput}
            expanded={true}
            onToggleFold={toggleFold}
            workspaceFileReadAvailable={workspaceFileReadAvailable}
            workspaceRoot={workspaceRoot}
          />
        ) : (
          <ReplyCodeMode key={item.entry.id} value={chat ? "chat" : "code"}>
            <TimelineEntryView
              entry={item.entry}
              highlighted={highlightedEntryId === item.entry.id}
              onEditMessage={
                item.entry.kind === "user" ? onEditMessage : undefined
              }
              onSaveTemplate={onSaveTemplate}
              onSelectCitation={onSelectCitation}
              onPinToNote={onPinToNote}
              pinnedToNote={Boolean(pinnedEntryIds?.has(item.entry.id))}
              onForkConversation={onForkConversation}
              compareVersions={compareVersions}
              expanded={entryExpanded(folds, item.entry.id)}
              onToggleFold={toggleFold}
              onSetFold={setFold}
              planOpen={folds?.[`plan:${item.entry.id}`]}
              turnEnded={
                item.entry.turnId === undefined ||
                terminals.has(item.entry.turnId)
              }
              workspaceFileReadAvailable={workspaceFileReadAvailable}
            />
          </ReplyCodeMode>
        ),
      )}
      {editUnavailable &&
      visibleEntries.some((entry) => entry.kind === "user") ? (
        <p>{editUnavailable}</p>
      ) : null}
      {collaboratorResults}
      {fileOutputRecovery}
      {liveStageVisible ? null : <TurnActivityIndicator activity={activity} />}
    </div>
  );
});

/**
 * Memo boundary: folding produces new objects only for entries that changed,
 * so a streaming delta re-renders a single entry instead of re-evaluating
 * markdown for the whole timeline.
 */
const TimelineEntryView = memo(function TimelineEntryView({
  onEditMessage,
  onSaveTemplate,
  onSelectCitation,
  onPinToNote,
  pinnedToNote = false,
  onForkConversation,
  compareVersions,
  entry,
  highlighted = false,
  expanded,
  onToggleFold,
  onSetFold,
  planOpen,
  turnEnded,
  workspaceFileReadAvailable,
}: {
  onEditMessage?: ((entry: TimelineEntry) => void) | undefined;
  onSaveTemplate?: ((entry: TimelineEntry) => void) | undefined;
  onSelectCitation?:
    | ((citation: CitationRef, allCitations?: readonly CitationRef[]) => void)
    | undefined;
  onPinToNote?: ((entry: TimelineEntry) => void) | undefined;
  pinnedToNote?: boolean;
  onForkConversation?: (() => void) | undefined;
  compareVersions?: VersionCompareResolver | undefined;
  entry: TimelineEntry;
  highlighted?: boolean;
  expanded: boolean | undefined;
  onToggleFold: (id: string) => void;
  onSetFold: (id: string, open: boolean) => void;
  planOpen: boolean | undefined;
  turnEnded: boolean;
  workspaceFileReadAvailable: boolean;
}) {
  switch (entry.kind) {
    case "reasoning":
      return (
        <ReasoningBlock
          entry={entry}
          expanded={expanded}
          onToggleFold={onToggleFold}
        />
      );
    case "tool":
      return (
        <ToolBlock
          entry={entry}
          expanded={expanded}
          onToggleFold={onToggleFold}
          workspaceFileReadAvailable={workspaceFileReadAvailable}
        />
      );
    default:
      return (
        <DefaultEntry
          onEditMessage={onEditMessage}
          onSaveTemplate={onSaveTemplate}
          onSelectCitation={onSelectCitation}
          onPinToNote={onPinToNote}
          pinnedToNote={pinnedToNote}
          onForkConversation={onForkConversation}
          compareVersions={compareVersions}
          entry={entry}
          highlighted={highlighted}
          turnEnded={turnEnded}
          planOpen={planOpen}
          onSetFold={onSetFold}
        />
      );
  }
});

/** Folded unless the reader opened it (or chose "Expand all"). */
function entryExpanded(
  folds: FoldState | undefined,
  id: string,
): boolean | undefined {
  return folds ? (folds[id] ?? folds[COLLAPSED_ALL] ?? false) : undefined;
}

interface FoldableBlockProps {
  entry: TimelineEntry;
  /** undefined = reader-controlled native disclosure; boolean = folds state. */
  expanded: boolean | undefined;
  onToggleFold: (id: string) => void;
}

/** Keyboard and pointer activation both click summary. Save before navigation
 * or reload, since the native toggle event is delivered in a later task. */
function toggleOnActivation(expanded: boolean | undefined, toggle: () => void) {
  if (expanded === undefined) return undefined;
  return (event: SyntheticEvent) => {
    event.preventDefault();
    toggle();
  };
}

/** Disclosure state belongs to the reader, so completion never closes it. */
function ReasoningBlock(props: FoldableBlockProps) {
  return (
    <KineticThinkingBlock
      entry={props.entry}
      expanded={props.expanded}
      onToggleFold={props.onToggleFold}
    />
  );
}

/** Tool details stay available without pushing the response down as output arrives. */
function ToolBlock(
  props: FoldableBlockProps & {
    workspaceFileReadAvailable: boolean;
    workspaceRoot?: string | undefined;
    /** Inside a step group, which renders the files itself. */
    grouped?: boolean;
    pinned?: boolean;
    readToolOutput?: NonNullable<TurnReceiptSource>["toolOutput"];
  },
) {
  const { entry, grouped, pinned, readToolOutput } = props;
  const { turnId } = entry;
  const Block = pinned ? "section" : "details";
  const Header = pinned ? "div" : "summary";
  const t = useUiText();
  const running = entry.status === "running";
  const presentation = toolTitle(
    entry.title,
    entry.toolArguments ?? entry.body,
  );
  const seconds =
    entry.startedAtMs !== undefined && entry.endedAtMs !== undefined
      ? Math.max(0, Math.round((entry.endedAtMs - entry.startedAtMs) / 1000))
      : undefined;
  return (
    <>
      <Block
        data-timeline-entry={entry.id}
        className={`${styles.toolBlock}${running ? ` ${styles.toolBlockLive}` : ""}`}
        data-live={running}
        {...(pinned ? {} : { open: props.expanded })}
      >
        <Header
          className={styles.toolHeader}
          onClick={
            pinned
              ? undefined
              : toggleOnActivation(props.expanded, () =>
                  props.onToggleFold(entry.id),
                )
          }
        >
          <ActivityGlyph status={entry.status} tool={toolKind(entry.title)} />
          <strong>
            {presentation.key
              ? t(presentation.key, presentation.params)
              : entry.title}
          </strong>
          {running ? (
            <span className={styles.runningLabel}>{t("Running")}</span>
          ) : (
            <span className={styles.toolStatusLabel} data-status={entry.status}>
              {t(
                entry.statusLabel ??
                  (entry.status === "complete"
                    ? "Done"
                    : entry.status === "error"
                      ? "Failed"
                      : "Finished"),
              )}
              {seconds ? ` · ${t("{seconds} s", { seconds })}` : null}
            </span>
          )}
          {entry.status === "complete" ? (
            <CheckIcon size={14} className={styles.completedGlyph} />
          ) : null}
          {pinned ? null : <ChevronDownIcon className={styles.chevron} />}
        </Header>
        <div className={styles.toolBody}>
          <div className="muted">
            {t("Tool")}: <code>{entry.title}</code>
          </div>
          {entry.body ? (
            // N92: command tools get folding, safe ANSI, search and the exit
            // badge; other tools keep the plain block.
            isCommandTool(entry.title) ? (
              <CommandOutput
                body={entry.body}
                readSaved={
                  entry.status === "error" &&
                  readToolOutput &&
                  turnId &&
                  toolPreviewPrefix(entry.body)
                    ? () => readToolOutput(turnId, entry.id)
                    : undefined
                }
                failed={entry.status === "error"}
              />
            ) : (
              <pre className={styles.toolOutput}>{entry.body}</pre>
            )
          ) : (
            <span className="muted">
              {running
                ? t("Waiting for tool output…")
                : t("Finished without text output.")}
            </span>
          )}
        </div>
      </Block>
      {grouped ? null : (
        <StepFollowUps
          entries={[entry]}
          workspaceFileReadAvailable={props.workspaceFileReadAvailable}
          workspaceRoot={props.workspaceRoot}
        />
      )}
    </>
  );
}

const stepsWithoutFile = new WeakMap<TimelineEntry, TimelineEntry>();

/**
 * Show one file card per turn and workspace path. During the turn the first
 * successful write owns the card. The final reply takes it over on delivery.
 */
function withoutDeliveredStepFiles(
  entries: readonly TimelineEntry[],
  workspaceRoot: string,
): readonly TimelineEntry[] {
  // Outside the workspace there is nothing to compare: the key is "".
  const key = (turnId: string, path: string) => {
    const relative = workspaceRelativeArtifactPath(path, workspaceRoot);
    return relative ? `${turnId}\0${relative}` : "";
  };
  const shown = new Set(
    entries.flatMap((entry) =>
      entry.kind === "assistant" && entry.turnId
        ? (entry.media ?? []).map((path) => key(entry.turnId!, path))
        : [],
    ),
  );
  shown.delete("");
  // The attachment event can arrive after the reply. Keep it in the
  // transcript for downloads, but let the reply's card represent it here.
  return entries
    .filter(
      (entry) =>
        entry.kind !== "system" ||
        !entry.turnId ||
        !entry.deliveredPath ||
        !shown.has(key(entry.turnId, entry.deliveredPath)),
    )
    .map((entry) => {
      if (entry.kind !== "tool" || !entry.turnId || !entry.artifactPath)
        return entry;
      const fileKey = key(entry.turnId, entry.artifactPath);
      if (!fileKey) return entry;
      if (!shown.has(fileKey)) {
        if (entry.status === "complete") shown.add(fileKey);
        return entry;
      }
      let stripped = stepsWithoutFile.get(entry);
      if (!stripped) {
        const { artifactPath: _sent, ...rest } = entry;
        stripped = rest;
        stepsWithoutFile.set(entry, stripped);
      }
      return stripped;
    });
}

/** The files a step wrote, still reachable when the step itself is folded. */
function StepFollowUps({
  entries,
  workspaceFileReadAvailable,
  workspaceRoot = "",
}: {
  entries: readonly TimelineEntry[];
  workspaceFileReadAvailable: boolean;
  workspaceRoot?: string | undefined;
}) {
  const files = entries.flatMap((entry) =>
    entry.kind === "tool" &&
    entry.status === "complete" &&
    entry.artifactPath &&
    isDeliverableArtifactPath(entry.artifactPath, workspaceRoot) &&
    workspaceFileReadAvailable
      ? [entry.artifactPath]
      : [],
  );
  return (
    <>
      {files.map((path) => (
        <AttachmentList key={path} media={[path]} workspaceFile />
      ))}
    </>
  );
}

/** Ordinary steps share a disclosure while the turn runs and after it ends. */
function StepGroup({
  id,
  turnId,
  entries,
  all,
  failedTurn,
  recovered,
  turnEnded,
  hasAssistantProse,
  showThinking,
  folds,
  onToggleFold,
  onSetFold,
  workspaceFileReadAvailable,
  workspaceRoot = "",
  label,
}: {
  id: string;
  turnId: string;
  entries: readonly TimelineEntry[];
  all: readonly TimelineEntry[];
  failedTurn: boolean;
  recovered: ReadonlySet<string>;
  turnEnded: boolean;
  hasAssistantProse: boolean;
  showThinking: boolean;
  folds: FoldState | undefined;
  onToggleFold: (id: string) => void;
  onSetFold: (id: string, open: boolean) => void;
  workspaceFileReadAvailable: boolean;
  workspaceRoot?: string | undefined;
  /** Chat names this group Activity, alongside its step count. */
  label?: string | undefined;
}) {
  // A block the reader opened before the turn ended keeps its group open, so
  // ending a turn never hides what someone is reading.
  const expanded = folds
    ? Boolean(
        folds[id] ??
        (folds[COLLAPSED_ALL] === false
          ? false
          : entries.some((entry) => folds[entry.id] === true)),
      )
    : false;
  return (
    <>
      <LiveTurnStage
        id={id}
        turnId={turnId}
        all={all}
        failedTurn={failedTurn}
        recovered={recovered}
        turnEnded={turnEnded}
        hasAssistantProse={hasAssistantProse}
        showThinking={showThinking}
        detailsOpen={expanded}
        onToggleDetails={(open) => onSetFold(id, open)}
        onInspectEntry={(entryId) => {
          onSetFold(id, true);
          onSetFold(entryId, true);
        }}
        workspaceRoot={workspaceRoot}
        label={label}
      >
        {entries.map((entry) =>
          entry.kind === "tool" ? (
            <ToolBlock
              key={entry.id}
              entry={entry}
              expanded={entryExpanded(folds, entry.id)}
              onToggleFold={onToggleFold}
              workspaceFileReadAvailable={workspaceFileReadAvailable}
              workspaceRoot={workspaceRoot}
              grouped
            />
          ) : (
            <ReasoningBlock
              key={entry.id}
              entry={entry}
              expanded={entryExpanded(folds, entry.id)}
              onToggleFold={onToggleFold}
            />
          ),
        )}
      </LiveTurnStage>
      <StepFollowUps
        entries={entries}
        workspaceFileReadAvailable={workspaceFileReadAvailable}
        workspaceRoot={workspaceRoot}
      />
    </>
  );
}

function ActivityGlyph({
  status,
  tool,
}: {
  status: TimelineEntry["status"];
  /**
   * Tool family, so a row reads as shell/read/edit/search/web at a glance.
   * A tool row keeps its family glyph after it settles and marks completion
   * beside the duration instead, since "which tool ran" stays useful while
   * "it finished" is already carried by the status label.
   */
  tool?: ToolKind | undefined;
}) {
  if (status === "complete" && tool === undefined) {
    return <CheckIcon size={14} className={styles.completedGlyph} />;
  }
  return (
    <span
      className={styles.statusGlyph}
      data-status={status}
      {...(tool && tool !== "generic" ? { "data-tool": tool } : {})}
      aria-hidden="true"
    />
  );
}

/** Assistant and user messages: full markdown rendering. */
function DefaultEntry({
  onEditMessage,
  onSaveTemplate,
  onSelectCitation,
  onPinToNote,
  pinnedToNote = false,
  onForkConversation,
  compareVersions,
  entry,
  highlighted = false,
  turnEnded,
  planOpen,
  onSetFold,
}: {
  onEditMessage?: ((entry: TimelineEntry) => void) | undefined;
  onSaveTemplate?: ((entry: TimelineEntry) => void) | undefined;
  onSelectCitation?:
    | ((citation: CitationRef, allCitations?: readonly CitationRef[]) => void)
    | undefined;
  onPinToNote?: ((entry: TimelineEntry) => void) | undefined;
  pinnedToNote?: boolean;
  onForkConversation?: (() => void) | undefined;
  compareVersions?: VersionCompareResolver | undefined;
  entry: TimelineEntry;
  highlighted?: boolean;
  turnEnded: boolean;
  planOpen: boolean | undefined;
  onSetFold: (id: string, open: boolean) => void;
}) {
  const t = useUiText();
  const [copiedReply, setCopiedReply] = useState(false);
  const running = entry.status === "running";
  const plan = entry.kind === "assistant" ? parseTextPlan(entry.body) : null;
  const markdown = plan ? streamingSafe(plan.rest, running) : entry.body;
  const canCopyReply =
    entry.kind === "assistant" && !running && markdown.trim().length > 0;
  const showUserActions =
    entry.kind === "user" && Boolean(onEditMessage || onSaveTemplate);
  const showAssistantActions =
    entry.kind === "assistant" &&
    !running &&
    Boolean(canCopyReply || onPinToNote || onForkConversation);
  const copyReply = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(markdown).then(() => {
      setCopiedReply(true);
      window.setTimeout(() => setCopiedReply(false), 1600);
    });
  };
  const terminalNotice =
    entry.kind === "system" &&
    (entry.latestTurnOutcome === "interrupted" ||
      entry.latestTurnOutcome === "failed")
      ? entry.latestTurnOutcome
      : null;
  const terminalSummary = terminalNotice
    ? t(
        terminalNotice === "interrupted"
          ? "This turn was stopped before it completed."
          : "This turn failed before it completed.",
      )
    : null;
  const terminalDetail =
    terminalNotice &&
    markdown !== "This turn was stopped before it completed." &&
    markdown !== "This turn failed before it completed."
      ? markdown
      : "";
  // N90: Core's own words, its error code and the turn, behind the details.
  const failure: FailureFacts | undefined =
    entry.failure ??
    (terminalNotice && (terminalDetail || entry.terminalErrorCode)
      ? {
          message: terminalDetail,
          ...(entry.terminalErrorCode ? { code: entry.terminalErrorCode } : {}),
          ...(entry.turnId ? { turnId: entry.turnId } : {}),
        }
      : undefined);
  return (
    <article
      data-timeline-entry={entry.id}
      data-turn-id={entry.turnId}
      data-user-message={entry.kind === "user" ? "true" : undefined}
      data-nav-target={highlighted ? "true" : undefined}
      className={`timeline-entry entry-${entry.kind}${entry.kind === "assistant" ? ` ${styles.assistantEntry}` : ""}${highlighted ? ` ${styles.navTargetEntry}` : ""}`}
      aria-label={
        entry.kind === "assistant" ? t("Assistant response") : undefined
      }
    >
      <div className="entry-rail">
        <span className={`entry-glyph glyph-${entry.status}`} />
      </div>
      <div className="entry-content">
        {entry.kind !== "assistant" ? (
          <div className="entry-heading">
            {/* System rows are the client's own notices; translate them.
                t() returns anything it does not know unchanged. A durable
                message's own role is server data and stays verbatim. */}
            <strong>
              {entry.kind === "system" && !entry.serverTitle
                ? t(entry.title)
                : entry.title}
            </strong>
            {entry.status === "running" ? (
              <span className="running-label">{t("running")}</span>
            ) : null}
          </div>
        ) : null}
        {plan ? (
          <PlanBlock
            id={`plan:${entry.id}`}
            plan={plan}
            ended={turnEnded}
            open={planOpen}
            onSetFold={onSetFold}
          />
        ) : null}
        {markdown ? (
          entry.kind === "assistant" ? (
            <CitationContext.Provider
              value={{
                citations: entry.citations ?? [],
                onSelectCitation: onSelectCitation
                  ? (citation) => onSelectCitation(citation, entry.citations)
                  : undefined,
              }}
            >
              <Suspense fallback={<pre>{markdown}</pre>}>
                <MarkdownBody
                  text={markdown}
                  streaming={running}
                  workspaceLinks
                  tocScopeId={entry.id}
                />
              </Suspense>
            </CitationContext.Provider>
          ) : (
            <>
              <pre>
                {entry.kind === "system"
                  ? (terminalSummary ?? noticeText(t, markdown))
                  : entry.kind === "user" && markdown.includes('@"')
                    ? fileMentionParts(markdown).map((part, i) =>
                        part.path ? (
                          <span key={i} className={styles.fileMention}>
                            <FileIcon size={13} />
                            {part.path}
                          </span>
                        ) : (
                          part.text
                        ),
                      )
                    : markdown}
              </pre>
              {failure ? <FailureDetails facts={failure} /> : null}
            </>
          )
        ) : null}
        {entry.unavailableMedia?.map((name, index) => (
          <p key={index}>
            {t("Original attachment unavailable")} · <bdi>{name}</bdi>
          </p>
        ))}
        {entry.media?.length ? (
          <AttachmentList
            media={entry.media}
            compareVersions={compareVersions}
          />
        ) : null}
        {entry.kind === "assistant" && entry.citations?.length ? (
          <CitationStrip
            citations={entry.citations}
            onSelect={onSelectCitation}
          />
        ) : null}
        {showUserActions || showAssistantActions ? (
          <div
            className={`${styles.messageActions}${showAssistantActions ? ` ${styles.messageActionsAssistant}` : ""}`}
          >
            {onEditMessage && entry.kind === "user" ? (
              <button
                type="button"
                className={styles.messageIconAction}
                aria-label={t("Edit and resend")}
                data-tip={t("Edit and resend")}
                data-tip-side="top"
                onClick={() => onEditMessage(entry)}
              >
                <PencilIcon size={14} />
              </button>
            ) : null}
            {onSaveTemplate && entry.kind === "user" ? (
              <button
                type="button"
                className={styles.messageIconAction}
                aria-label={t("Save as my template")}
                data-tip={t("Save as my template")}
                data-tip-side="top"
                onClick={() => onSaveTemplate(entry)}
              >
                <StarIcon size={14} />
              </button>
            ) : null}
            {canCopyReply ? (
              <button
                type="button"
                className={`${styles.messageIconAction}${copiedReply ? ` ${styles.messageIconActionDone}` : ""}`}
                aria-label={copiedReply ? t("Copied") : t("Copy reply")}
                data-tip={copiedReply ? t("Copied") : t("Copy reply")}
                data-tip-side="top"
                onClick={copyReply}
              >
                {copiedReply ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              </button>
            ) : null}
            {onPinToNote && entry.kind === "assistant" && !running ? (
              <button
                type="button"
                className={`${styles.messageIconAction}${pinnedToNote ? ` ${styles.messageIconActionDone}` : ""}`}
                aria-label={
                  pinnedToNote ? t("Saved to notes") : t("Save to notes")
                }
                data-tip={
                  pinnedToNote ? t("Saved to notes") : t("Save to notes")
                }
                data-tip-side="top"
                disabled={pinnedToNote}
                onClick={() => onPinToNote(entry)}
              >
                {pinnedToNote ? (
                  <CheckIcon size={14} />
                ) : (
                  <StickyNoteIcon size={14} />
                )}
              </button>
            ) : null}
            {onForkConversation && entry.kind === "assistant" && !running ? (
              <button
                type="button"
                className={styles.messageIconAction}
                aria-label={t("Fork conversation")}
                data-tip={t("Fork conversation")}
                data-tip-side="top"
                onClick={onForkConversation}
              >
                <GitForkIcon size={14} />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

/**
 * Client notices whose body ends with the user's own text: translate the
 * fixed lead-in and keep what follows as typed.
 */
const NOTICE_PREFIXES = [
  "The turn finished without confirming delivery. Check the final response before deciding whether to send this text again; it was not resent automatically: ",
  "The request may have been consumed or started a new turn. It will not be resent automatically. Use the Retry queued delivery control above — or reconnect from Settings to restore queued prompt delivery. Submitted text: ",
  "Transport changed before consumption could be confirmed. This text will not be resent automatically: ",
];

function noticeText(t: ReturnType<typeof useUiText>, body: string): string {
  const prefix = NOTICE_PREFIXES.find((lead) => body.startsWith(lead));
  return prefix ? t(prefix) + body.slice(prefix.length) : t(body);
}

/** While streaming, a half-written checklist line is not shown as text. */
function streamingSafe(rest: string, running: boolean): string {
  if (!running) return rest;
  return rest.replace(/(^|\n)\s*[-*]\s*(\[[ xX]?\]?\s*)?$/, "").trim();
}

/**
 * The model's opening checklist, read as the turn's plan. Open while the turn
 * runs; folded once it ends, unless the reader opens it again.
 */
function PlanBlock({
  id,
  plan,
  ended,
  open,
  onSetFold,
}: {
  id: string;
  plan: TextPlan;
  ended: boolean;
  open: boolean | undefined;
  onSetFold: (id: string, open: boolean) => void;
}) {
  const t = useUiText();
  const expanded = open ?? !ended;
  const done = plan.items.filter((item) => item.done).length;
  const endedWithOpenSteps = ended && done < plan.items.length;
  return (
    <details
      className={styles.planBlock}
      data-plan-block={id}
      open={expanded}
      onToggle={(event) => {
        if (event.currentTarget.open !== expanded)
          onSetFold(id, event.currentTarget.open);
      }}
    >
      <summary className={styles.stepGroupHeader}>
        <strong>{t("Plan")}</strong>
        <span className={styles.toolStatusLabel}>
          {
            // T-0695 (N4-F05): an ended turn with unticked items must not read
            // as partial delivery ("1 of 3 done" after a completed handoff).
            // The live fraction stays while the turn runs; the detail list
            // below keeps every item's real state.
            endedWithOpenSteps
              ? t("{count} plan items", { count: plan.items.length })
              : t("{done} of {total} done", { done, total: plan.items.length })
          }
        </span>
        {ended ? (
          <span className={styles.toolStatusLabel}>{t("Turn ended")}</span>
        ) : null}
        <ChevronDownIcon className={styles.chevron} />
      </summary>
      <ol className={styles.planItems}>
        {plan.items.map((item, index) => (
          <li key={index} data-done={item.done || undefined}>
            <span className={styles.planMark} aria-hidden="true">
              {item.done ? <CheckIcon size={12} /> : null}
            </span>
            <span>{item.title}</span>
            <span className="sr-only">
              {", "}
              {t(item.done ? "Done" : "Pending")}
            </span>
          </li>
        ))}
      </ol>
      {endedWithOpenSteps && (
        <p className={styles.planNote} role="note">
          {t(
            "Checkmarks show which steps the model marked complete in this plan update.",
          )}
        </p>
      )}
    </details>
  );
}
