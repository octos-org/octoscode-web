import { isDotWindow } from "../features/connection/dot.ts";
import { ConnectorFieldPrompt } from "../features/connectors/ConnectorFieldPrompt.tsx";
import type { MediaCapabilities } from "@octos-org/octospace-client/media-proxy";
import type { InstalledSkill } from "@octos-org/octospace-client/skills";
import type { PodcastLiveStatus } from "../features/podcast/PodcastStudioView.tsx";
import {
  DEEP_RESEARCH_PRESET,
  studioNoteForTurn,
  type StudioPreset,
} from "../features/notebook/studio-presets.ts";
import {
  buildDeepResearchPrompt,
  planNotebookGeneration,
  type MediaStudioSeed,
  type NotebookGenerationAction,
} from "../features/notebook/notebook-generation.ts";
import {
  useNotebook,
  type NotebookTurnSelection,
} from "../features/notebook/use-notebook.ts";
import { DesktopLaunch } from "../features/desktop/DesktopLaunch.tsx";
import { isAppWindow } from "../features/desktop/DesktopFrame.tsx";
import { useAppBadge } from "../features/desktop/app-badge.ts";
import {
  isRecord,
  SESSION_HISTORY_SEARCH,
  supportsNotebook,
  SESSION_TITLE_UPDATED,
  TURN_FOLLOWUP_SUGGESTED,
  supportsSnapshotShares,
} from "@octos-org/octospace-client/protocol";
import { GOAL_METHODS, type Goal } from "@octos-org/octospace-client/goals";
import "./styles.css";
import { SessionBranches } from "../features/history/SessionBranches.tsx";
import { errorMessage } from "../shared/errors.ts";
import { assertNever } from "../shared/guards.ts";
import { randomUUID } from "../shared/uuid.ts";
import { ModelsSettingsContent } from "../features/product-settings/ModelsSettingsContent.tsx";
import { SettingsDefaultsSection } from "../features/session-config/SettingsDefaultsSection.tsx";
import {
  GeneralSettingsContent,
  NotificationSettings,
} from "../features/product-settings/GeneralSettingsContent.tsx";
import {
  canManageTeam,
  canSetTeamOwner,
  canIssueMemberLoginLink,
  probeTeamManagement,
} from "@octos-org/octospace-client/team-management";
import { SettingsDialog } from "../features/product-controls/SettingsDialog.tsx";
import { AppearanceSettings } from "../features/product-settings/AppearanceSettings.tsx";
import { BrowserPreferencesSettings } from "../features/product-settings/BrowserPreferencesSettings.tsx";
import { SessionConfigPane } from "../features/session-config/SessionConfigPane.tsx";
import {
  PermissionControl,
  type ModelControlProps,
} from "../features/product-controls/SessionControlBar.tsx";
import {
  ComposerAddMenu,
  ComposerSettingsRow,
  EffortChip,
  ModelChip,
  UsageChip,
} from "../features/composer-bar/ComposerBar.tsx";
import {
  type ModelFacts,
  modelFactLabels,
  modelPriceLabels,
  modelFacts,
} from "../features/composer-bar/model-facts.ts";
import { useModelFactSources } from "../features/composer-bar/use-model-fact-sources.ts";
import { useAdminBookmark } from "../features/admin/use-admin-bookmark.ts";
import { useAdminState } from "../features/admin/use-admin-state.ts";
import { sessionUsage } from "../features/composer-bar/session-usage.ts";
import { draftEstimate } from "../features/composer-bar/draft-estimate.ts";
import { useLiveContext } from "../features/context/live-context.ts";
import type { AttentionSettings } from "../features/attention/desktop-notifications.ts";
import { SurfaceBoundary } from "../features/error/SurfaceBoundary.tsx";
import { consumeInviteLink } from "../features/team/invite-link.ts";
import {
  findWorkspaceForRoot,
  pathMatchesRoot,
  reconcileWorkspacesSnapshot,
  resolveRevocationEvent,
  sharedWorkspaceLink,
  sharedWorkspaceFor,
  sharedWorkspacesByRoot,
  useSharedWorkspaces,
  useTeamGrantRevocations,
  type RecentTarget,
} from "../features/team/shared-workspaces.ts";
import {
  canReadSharedWorkspaces,
  seatOfOpened,
  type SharedWorkspace,
  type TeamGrantRevokedEvent,
  type TeamSeat,
} from "@octos-org/octospace-client/team";
import {
  addSystemMessage,
  timelineActivity,
  type RecoveryPrompt,
} from "../features/timeline/entry-model.ts";
import { useConversationScroll } from "../features/timeline/use-conversation-scroll.ts";
import { waitingFeedback } from "../features/session/waiting-feedback.ts";
import { useCompactLayout } from "../features/shell/use-compact-layout.ts";
import { NavigationSurface } from "../features/shell/NavigationSurface.tsx";
import { parseSavedSessionReference } from "../features/session-links/saved-session-link.ts";
import {
  QueuedPrompts,
  TurnInstructionInput,
} from "../features/composer/QueuedPrompts.tsx";
import { archivedScope } from "../features/shell/archived-scope.ts";
import {
  loadArchivedSessions,
  saveArchivedSessions,
} from "../features/shell/archived-sessions.ts";
import {
  useSessionOrganization,
  type SessionOrganizationPrincipal,
} from "../features/shell/use-session-organization.ts";
import type { BulkRow } from "../features/shell/SessionBulkBar.tsx";
import {
  heldScope,
  loadHeldMessages,
  saveHeldMessages,
  type HeldMessage,
} from "../features/composer/held-messages.ts";
import {
  supportsChatConnectorConsent,
  supportsMcpConnectorManagement,
} from "@octos-org/octospace-client/inventory";
import type { DiscoveryTarget } from "../features/discovery/registry.ts";
import { AttachmentTray } from "../features/media/AttachmentTray.tsx";
import { attachmentRejectionNotice } from "../features/media/rejection-notice.ts";
import { ReadOnlyDeniedNotice } from "../features/approval/ReadOnlyDeniedNotice.tsx";
import {
  latestReadOnlyDenial,
  type ReadOnlyDenial,
} from "../features/approval/read-only-denial.ts";
import {
  type ComponentType,
  lazy,
  type LazyExoticComponent,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
} from "react";
import {
  APPUI_INVENTORY_METHODS,
  APPUI_SERVER_METHODS,
  APPUI_SKILL_METHODS,
  CHAT_CREATE_METHOD,
  INSTRUCTIONS_READ,
  INSTRUCTIONS_UPDATE,
  CORE_UI_FEATURES,
  branchAtSessionOpen,
  CORE_UI_METHODS,
  TURN_STEER_ACTIVE_ONLY,
  supportsFeature,
  supportsConnectorForm,
  supportsMethod,
  LOCAL_MODELS_METHOD,
  SESSION_EXECUTION_ENVIRONMENT_FEATURE,
  SESSION_EXECUTION_ENVIRONMENT_READ,
  type PermissionProfileSelection,
  type PlanUpdated,
  type ProfileLlmModel,
  type WorkMode,
} from "@octos-org/octospace-client/protocol";
import { useExecutionEnvironment } from "../features/session-config/use-execution-environment.ts";
import {
  shortcutTargetIsTextInput,
  shortcutTargetSuppressed,
} from "../features/composer/shortcut-suppression.ts";
import {
  collapseAll,
  expandAll,
  setFold,
  toggleFold,
} from "../features/timeline/folds.ts";
import { useTimelineFolds } from "../features/timeline/use-timeline-folds.ts";
import { stepGroupIds } from "../features/timeline/step-groups.ts";
import {
  latestTextPlan,
  parseTextPlan,
} from "../features/timeline/text-plan.ts";
import {
  initialActivityState,
  turnActivity,
} from "../features/timeline/turn-activity.ts";
import {
  parseShowThinking,
  writeShowThinking,
  SHOW_THINKING_KEY,
} from "../features/reasoning/show-thinking.ts";
import {
  resolveActiveSessionKey,
  workspaceSessionKey,
} from "./active-session-key.ts";
import {
  ConnectionPanel,
  type ConnectionDraft,
} from "../features/connection/ConnectionPanel.tsx";
import type { ConnectionGateApi } from "./ConnectionGate.tsx";
import {
  autoStartKind,
  initialConnection,
  STORAGE_CLEAR_WARNING,
} from "../features/connection/connection-bootstrap.ts";
import { resolveComposerIntent } from "../features/composer/intent.ts";
import {
  commandSuggestions,
  matchKeyboardParityShortcut,
  type WebCommandSpec,
} from "../features/commands/registry.ts";
import {
  useOctosSession,
  type PromptSubmissionOptions,
  type WorkspaceOpenOutcome,
} from "../features/session/use-octos-session.ts";
import { codingProductCapabilities } from "../features/session/coding-capabilities.ts";
import { SessionDraftCache } from "../features/session/session-draft-cache.ts";
import {
  durableDraftScope,
  evictDurableDraft,
  loadDurableDrafts,
  resolveDraftPrincipal,
  saveDurableDraft,
} from "../features/session/durable-session-drafts.ts";
import { mergeConfirmedRetainedSessions } from "../features/session/retained-session-catalog.ts";
import {
  catalogListing,
  supportsWorkspaceSessionCatalog,
  useWorkspaceSessionCatalog,
  type WorkspaceSessionCatalogSnapshot,
} from "../features/session/workspace-session-catalog.ts";
import {
  browserStorage,
  forgetKnownSession,
  loadComposerDrafts,
  loadTemplateLaunch,
  saveTemplateLaunch,
  loadKnownSessions,
  rememberKnownSession,
  rememberDraftPrincipal,
  saveComposerDrafts,
  loadAutoConnect,
  setAutoConnect,
  type StorageLike,
} from "../features/connection/preferences.ts";
import {
  bindWebSessionIdToProfile,
  freshWebSessionId,
} from "../features/session/session-identity.ts";
import type { KnownSessionRef } from "../features/session/known-session-registry.ts";
import type { ProductSidebarOrderMode } from "../features/shell/ProductSidebar.tsx";
import { modelOptionId } from "../features/shell/model-projection.ts";
import {
  findModel,
  modelControlState,
  modelGroups,
  permissionControlState,
  permissionOptionId,
  permissionOptions,
  selectedModel,
} from "../features/shell/product-projection.ts";
import { isPermissionEscalation } from "../features/shell/permission-projection.ts";
import {
  forgetRemoteFolder,
  loadRemoteFolders,
  rememberRemoteFolder,
} from "../features/remote/remote-folders.ts";
import { useRemoteCatalog } from "../features/remote/remote-catalog.ts";
import {
  readRemoteHandoff,
  handoffMatchesEndpoint,
} from "../features/remote/remote-handoff.ts";
import { remoteLink } from "../features/remote/remote-link.ts";
import {
  remoteKey,
  sessionOverviewRows,
  remoteOverview,
  type LiveSessionSnapshot,
  type RemoteRow,
} from "../features/remote/remote-model.ts";
import {
  isRemoteViewUrl,
  withRemoteView,
} from "../features/remote/remote-url.ts";
import { TurnStopButton } from "../features/product-controls/TurnStopButton.tsx";
import type { SessionStripState } from "../features/session-config/SessionStatusStrip.tsx";
import {
  loadSessionDefaults,
  defaultNetworkForPermissionMode,
  saveSessionDefaults,
  type SessionDefaults,
} from "../features/session-config/session-defaults.ts";
import {
  confirmPermissionDefault,
  launchMatch,
  loadPermissionDefaultGates,
  savePermissionDefaultGates,
  withoutPermissionDefaultGate,
  type PermissionDefaultGate,
  type PermissionDefaultGates,
} from "../features/session-config/permission-default-gate.ts";
import {
  classifyConnectFailure,
  connectFailureCopy,
  probeRejectedToken,
} from "../features/connection/connect-failure.ts";
import { shouldRouteNoModelSetup } from "../features/connection/no-model-setup.ts";
import { noticeMessage } from "../features/models/model-notices.ts";
import { serverWorkingDirectoryEntry } from "../features/workspace-create/server-working-directory.ts";
import { workspaceBrowseAdapter } from "../features/workspace-create/workspace-browse-adapter.ts";
import type {
  ModelSelection,
  SettingsSectionId,
} from "../features/product-controls/types.ts";
import type { SettingsAvailability } from "../features/product-controls/settings-directory.ts";
import type {
  RecentWorkspacePath,
  WorkspacePickerView,
} from "../features/workspace-create/NewSessionWorkspacePicker.tsx";
import {
  accountRecentsNamespace,
  clearRecentWorkspaces,
  forgetWorkspace,
  loadRecentWorkspaces,
  mergeRecentWorkspaces,
  recentWorkspacesFromSessions,
  saveRecentWorkspaces,
  touchWorkspace,
  workspaceName,
  type RecentWorkspace,
} from "../features/workspace/workspace-recents.ts";
import productStyles from "./AppProduct.module.css";
import {
  CHAT_PERMISSION_DEFAULTS,
  chatModeSupported,
  loadModeSelections,
  modeRestoreVerdict,
  NO_SELECTIONS,
  rememberSelection,
  saveModeSelections,
  selectionScope,
  twoModesFlagOn,
  type ModeSelections,
} from "../features/work-mode/work-mode.ts";
import { useChatSessionCatalog } from "../features/work-mode/chat-session-catalog.ts";
import { WorkModeSwitch } from "../features/work-mode/WorkModeSwitch.tsx";
import {
  FILE_OUTPUTS_ENABLE,
  FILE_OUTPUTS_REVOKE,
  latestChatWriteDenied,
} from "../features/work-mode/file-outputs.ts";
import { ChatFileOutputsControl } from "../features/work-mode/ChatFileOutputsControl.tsx";
import { SessionActivity } from "../features/shell/SessionActivity.tsx";
import { useServerVersion } from "../features/connection/server-version.ts";
import {
  projectSessionWorkspaces,
  SessionSidebar,
  withoutArchived,
} from "../features/shell/SessionSidebar.tsx";
import { backgroundSessionState } from "../features/session/background-session-status.ts";
import { sessionTitleFromPrompt } from "../features/session/session-title.ts";
import { ModeHome } from "../features/work-mode/ModeHome.tsx";
import type { BackgroundTurnSessionScope } from "../features/attention/model.ts";
import { SaveMyTemplateDialog } from "../features/templates/SaveMyTemplateDialog.tsx";
import {
  deleteMyTemplate,
  loadMyTemplates,
  MY_TEMPLATE_TEXT_LIMIT,
  myTemplateScope,
  myTemplateToTaskTemplate,
  renameMyTemplate,
  saveMyTemplate,
  type MyTemplate,
} from "../features/templates/my-templates.ts";
import {
  TaskTemplateHome,
  type TemplateUseSource,
  ResumeSessionLink,
  type ResumeTarget,
  type TemplateNotice,
} from "../features/templates/TaskTemplateHome.tsx";
import {
  CHAT_TEMPLATES,
  findTaskTemplate,
  firstTemplateBlank,
  TASK_TEMPLATES,
  type TaskTemplate,
} from "../features/templates/task-templates.ts";
import {
  applyTemplatePermission,
  applyTemplateReadOnly,
  shouldEnforceTemplateReadOnly,
} from "../features/templates/template-permission.ts";
import { SkeletonRows } from "../ui/Skeleton.tsx";
import { OctopusLogo } from "../ui/OctopusLogo.tsx";
import { RefreshIcon, MenuIcon, HelpIcon } from "../ui/ShellIcons.tsx";
import { ArrowLeftIcon, BookOpenIcon, PanelRightIcon } from "../ui/Icon.tsx";
import { resolveEffectiveTheme } from "./use-theme.ts";
import { CopySessionLinkButton } from "../features/session-links/CopySessionLinkButton.tsx";
import { pickAutoPreviewDeliverable } from "../features/timeline/artifact-tools.ts";
import {
  readPanelLayout,
  writePanelLayout,
  type SessionPanelTab,
} from "../features/side-panel/panel-layout.ts";
import { usePanelSelection } from "../features/side-panel/panel-selection.ts";
import { SessionPanelHost } from "../features/side-panel/SessionPanelHost.tsx";
import { ConversationActionsMenu } from "../features/shell/ConversationActionsMenu.tsx";
import { contextUsage } from "../features/context/model.ts";
import { ProfileMutationLeases } from "../features/product-settings/profile-mutation-leases.ts";
import type {
  HistoryBinding,
  HistoryMode,
} from "../features/history/history-binding.ts";
import type { EditMessage } from "../features/history/checkpoints.ts";
import type { NativeReviewBinding } from "../features/review/native-review.ts";
import type { ResumeBinding } from "../features/resume/resume-binding.ts";
import type { LocalReport } from "../features/commands/local-report.ts";
import { usePreferences } from "../features/preferences/preferences.tsx";
import {
  draftSkills,
  removeDraftSkills,
  setDraftSkill,
} from "../features/skills/draft.ts";
import { useUiText, type UiText } from "../features/preferences/ui-text.tsx";

function lazyNamed<TModule, TProps extends object>(
  load: () => Promise<TModule>,
  select: (module: TModule) => ComponentType<TProps>,
): LazyExoticComponent<ComponentType<TProps>> {
  return lazy(async () => ({ default: select(await load()) }));
}

const ComposerInput = lazyNamed(
  () => import("../features/composer/ComposerInput.tsx"),
  (module) => module.ComposerInput,
);
const SharedWorkspaces = lazyNamed(
  () => import("../features/team/SharedWorkspaces.tsx"),
  (module) => module.SharedWorkspaces,
);
const TeamInviteDialog = lazyNamed(
  () => import("../features/team/TeamInviteDialog.tsx"),
  (module) => module.TeamInviteDialog,
);
const ResumeDialog = lazyNamed(
  () => import("../features/resume/ResumeDialog.tsx"),
  (module) => module.ResumeDialog,
);
const AdminUsers = lazyNamed(
  () => import("../features/admin/AdminUsers.tsx"),
  (module) => module.AdminUsers,
);

import {
  AttachmentAccessContext,
  type AttachmentAccess,
} from "../features/timeline/attachment-access.ts";
import { createSessionAttachmentAccess } from "../features/timeline/session-attachment-access.ts";
import type {
  RecentOutputRecord,
  RecentOutputSession,
} from "../features/recent-outputs/recent-outputs-model.ts";
import { useConversationSearch } from "../features/timeline/use-conversation-search.ts";
import { UserMessageNav } from "../features/timeline/UserMessageNav.tsx";
import {
  resolveUserMessageIndex,
  stepUserMessageTarget,
  userMessageNavState,
  userMessageSnippet,
} from "../features/timeline/user-message-nav.ts";
import { useTabSessionLock } from "../features/session/use-tab-session-lock.ts";
import { ShortcutHelp } from "../features/commands/ShortcutHelp.tsx";
import {
  buildDiagnosticsReport,
  CopyDiagnostics,
  useDiagnosticsReporter,
  type FailureFacts,
} from "../features/error/diagnostics.tsx";
import { ErrorNotice } from "../features/error/ErrorNotice.tsx";
import { failureFacts, type RowError } from "../features/error/failure.ts";
import { TabLockBanner } from "../features/session/TabLockBanner.tsx";
import { TurnUndoControl } from "../features/history/TurnUndoControl.tsx";
import { turnReceiptSource } from "../features/timeline/turn-receipt-source.ts";
import type { TurnUndoSlot } from "../features/timeline/Timeline.tsx";
import { useSessionTurnUndone } from "../features/history/turn-undo.ts";
import { APPUI_SNAPSHOT_METHODS } from "@octos-org/octospace-client/history";
const ConversationSearch = lazyNamed(
  () => import("../features/timeline/ConversationSearch.tsx"),
  (module) => module.ConversationSearch,
);
const Timeline = lazyNamed(
  () => import("../features/timeline/Timeline.tsx"),
  (module) => module.Timeline,
);
const SessionStatusStrip = lazyNamed(
  () => import("../features/session-config/SessionStatusStrip.tsx"),
  (module) => module.SessionStatusStrip,
);
const LaunchDecisionPanel = lazyNamed(
  () => import("../features/workspace/LaunchDecisionPanel.tsx"),
  (module) => module.LaunchDecisionPanel,
);
const CommandPalette = lazyNamed(
  () => import("../features/commands/CommandPalette.tsx"),
  (module) => module.CommandPalette,
);
let searchPaletteModule:
  typeof import("../features/commands/SearchPalette.tsx") | undefined;
const openSearchPalette = (open: () => void) => {
  if (searchPaletteModule) return open();
  void import("../features/commands/SearchPalette.tsx")
    .then((module) => {
      searchPaletteModule = module;
      open();
    })
    .catch((err) => {
      console.error("Failed to load SearchPalette chunk:", err);
      window.location.reload();
    });
};
const ContextDialog = lazyNamed(
  () => import("../features/context/ContextDialog.tsx"),
  (module) => module.ContextDialog,
);
const ReasoningDialog = lazyNamed(
  () => import("../features/reasoning/ReasoningDialog.tsx"),
  (module) => module.ReasoningDialog,
);
const HistoryDialog = lazyNamed(
  () => import("../features/history/HistoryDialog.tsx"),
  (module) => module.HistoryDialog,
);
const ConversationExportDialog = lazy(
  () => import("../features/transcript-export/ConversationExportDialog.tsx"),
);
const NativeReviewDialog = lazyNamed(
  () => import("../features/review/NativeReviewDialog.tsx"),
  (module) => module.NativeReviewDialog,
);
const InventoryDialog = lazyNamed(
  () => import("../features/inventory/InventoryDialog.tsx"),
  (module) => module.InventoryDialog,
);
const profileExtensionsDialogLoader = () =>
  import("../features/product-settings/ProfileExtensionsDialog.tsx");
const ProfileExtensionsDialog = lazyNamed(
  profileExtensionsDialogLoader,
  (module) => module.ProfileExtensionsDialog,
);
const SkillsSettingsContent = lazyNamed(
  () => import("../features/skills/SkillsSettingsContent.tsx"),
  (module) => module.SkillsSettingsContent,
);
const ConnectorsSettingsContent = lazyNamed(
  () => import("../features/connectors/ConnectorsSettingsContent.tsx"),
  (module) => module.ConnectorsSettingsContent,
);
const GoalsPage = lazyNamed(
  () => import("../features/goals/GoalsPage.tsx"),
  (module) => module.GoalsPage,
);
const RecentOutputsPage = lazyNamed(
  () => import("../features/recent-outputs/RecentOutputsPage.tsx"),
  (module) => module.RecentOutputsPage,
);
const DiscoveryPage = lazyNamed(
  () => import("../features/discovery/DiscoveryPage.tsx"),
  (module) => module.DiscoveryPage,
);
const VideoStudioView = lazyNamed(
  () => import("../features/video/VideoStudioView.tsx"),
  (module) => module.VideoStudioView,
);
const PodcastStudioView = lazyNamed(
  () => import("../features/podcast/PodcastStudioView.tsx"),
  (module) => module.PodcastStudioView,
);
const VoiceCallView = lazyNamed(
  () => import("../features/voice/VoiceCallView.tsx"),
  (module) => module.VoiceCallView,
);
const REMOTE_REFRESH_MS = 15_000;
/** Typing pauses this long before the composer re-estimates the draft. */
const DRAFT_ESTIMATE_DELAY_MS = 300;
const RemoteHome = lazyNamed(
  () => import("../features/remote/RemoteHome.tsx"),
  (module) => module.RemoteHome,
);
const ApprovalPanel = lazyNamed(
  () => import("../features/approval/ApprovalPanel.tsx"),
  (module) => module.ApprovalPanel,
);
const UserQuestionPanel = lazyNamed(
  () => import("../features/questions/UserQuestionPanel.tsx"),
  (module) => module.UserQuestionPanel,
);
const NewSessionWorkspacePicker = lazyNamed(
  () => import("../features/workspace-create/NewSessionWorkspacePicker.tsx"),
  (module) => module.NewSessionWorkspacePicker,
);
const RecentWorkspaceList = lazyNamed(
  () => import("../features/workspace-create/RecentWorkspaceRows.tsx"),
  (module) => module.RecentWorkspaceList,
);
const modelManagementSettingsLoader = () =>
  import("../features/product-settings/ModelManagementSettings.tsx");
const ModelManagementSettings = lazyNamed(
  modelManagementSettingsLoader,
  (module) => module.ModelManagementSettings,
);
const LeaveConnectionDialog = lazyNamed(
  () => import("../features/connection/LeaveConnectionDialog.tsx"),
  (module) => module.LeaveConnectionDialog,
);
const AttentionBridge = lazyNamed(
  () => import("../features/attention/AttentionBridge.tsx"),
  (module) => module.AttentionBridge,
);
const TurnRecoveryNotice = lazyNamed(
  () => import("../features/composer/TurnRecoveryNotice.tsx"),
  (module) => module.TurnRecoveryNotice,
);
const HeldMessages = lazyNamed(
  () => import("../features/composer/HeldMessages.tsx"),
  (module) => module.HeldMessages,
);
const ArchivedSessionsDialog = lazyNamed(
  () => import("../features/shell/ArchivedSessionsDialog.tsx"),
  (module) => module.ArchivedSessionsDialog,
);
const TeamManagementSettings = lazyNamed(
  () => import("../features/team/TeamManagementSettings.tsx"),
  (module) => module.TeamManagementSettings,
);
const SavedSessionLinkPanel = lazyNamed(
  () => import("../features/session-links/SavedSessionLinkPanel.tsx"),
  (module) => module.SavedSessionLinkPanel,
);
const GroundingBar = lazyNamed(
  () => import("../features/notebook/GroundingBar.tsx"),
  (module) => module.GroundingBar,
);
const NotebookGuide = lazyNamed(
  () => import("../features/notebook/NotebookGuide.tsx"),
  (module) => module.NotebookGuide,
);
const SourcesTab = lazyNamed(
  () => import("../features/notebook/SourcesTab.tsx"),
  (module) => module.SourcesTab,
);

const COMMAND_PALETTE_ID = "composer-command-palette";

/** Chat outputs and, when advertised, instruction sources and Notebook panels. */
const CHAT_PANEL_TABS: readonly SessionPanelTab[] = ["outputs", "instructions"];
const CHAT_NOTEBOOK_TABS: readonly SessionPanelTab[] = [
  "sources",
  "studio",
  "notes",
  "outputs",
  "instructions",
];
const DESKTOP_NOTEBOOK_RIGHT_TABS_CODE: readonly SessionPanelTab[] = [
  "studio",
  "notes",
  "files",
  "changes",
  "outputs",
];
const DESKTOP_NOTEBOOK_RIGHT_TABS_CHAT: readonly SessionPanelTab[] = [
  "studio",
  "notes",
  "outputs",
  "instructions",
];
const MOBILE_NOTEBOOK_TABS: readonly SessionPanelTab[] = [
  "sources",
  "studio",
  "notes",
  "outputs",
  "files",
  "changes",
];

/**
 * N90: a control loads its code and binds to the open session. Only a changed
 * session is the session's doing; anything else (most often a code chunk that
 * did not load) says so instead of blaming the session.
 */
function bindingFailureBody(error: unknown, changed: string, t: UiText) {
  return /authority changed|Open a confirmed Session/i.test(errorMessage(error))
    ? t(changed)
    : t(
        "Its controls could not be loaded. Check the connection and try again; if OctoSpace was just updated, reload the page.",
      );
}

export function App({ gate }: { gate: ConnectionGateApi }) {
  const preferences = usePreferences();
  const t = useUiText();
  // One source of truth: the entry read storage before this shell existed and
  // owns every pre-connection fact below. Nothing here reads it a second time.
  const {
    connection,
    setConnection,
    pairingLink,
    cleanupFailed,
    draftPrincipalRef,
    restoreConnectionRef,
    theme,
    setTheme,
    disconnect,
    forgetConnection,
  } = gate;
  // N175: a team invitation link captured at startup; the token never
  // re-enters storage or the address bar after consumeInviteLink stripped it.
  const [inviteToken, setInviteToken] = useState(() => consumeInviteLink());
  const [sharedSelection, setSharedSelection] = useState(sharedWorkspaceLink);
  const [membershipRevision, setMembershipRevision] = useState(0);
  const [, setTeamRosterRevision] = useState(0);
  const [liveSeatOverride, setLiveSeatOverride] = useState<{
    sessionId: string;
    workspaceRoot: string;
    seat: TeamSeat;
  } | null>(null);
  const [revokedSession, setRevokedSession] = useState<{
    sessionId: string;
    workspaceRoot: string;
  } | null>(null);
  const [teamRevocationNotice, setTeamRevocationNotice] = useState<
    "downgraded" | "revoked" | null
  >(null);
  const knownTeamWorkspacesRef = useRef<Map<string, SharedWorkspace>>(
    new Map(),
  );
  const [knownTeamWorkspaces, setKnownTeamWorkspaces] = useState<
    ReadonlyMap<string, SharedWorkspace>
  >(() => new Map());
  const [sharedByRoot, setSharedByRoot] = useState<
    ReadonlyMap<string, SharedWorkspace>
  >(() => new Map());
  const pendingTeamRevocationsRef = useRef<TeamGrantRevokedEvent[]>([]);
  const [pendingTeamRevocations, setPendingTeamRevocations] = useState<
    readonly TeamGrantRevokedEvent[]
  >([]);
  // Chat / Code (two-modes flag, read once per page load). The connection
  // asks for Chat's features only under the flag; Chat needs the server's
  // durable work mode and a workspace per chat, and without them the switch
  // shows Chat as unavailable and everything stays Code.
  const [twoModes] = useState(() => isDotWindow || twoModesFlagOn());
  const notebookTurnSelectionRef = useRef<{
    sessionId: string;
    selection: NotebookTurnSelection | null;
  }>({ sessionId: "", selection: null });
  const {
    connection: session,
    protocol,
    conversation,
    interactions,
    safety,
    models,
    work,
    workspaceProduct,
  } = useOctosSession({
    twoModes,
    getNotebookGrounding: (sessionId) =>
      notebookTurnSelectionRef.current.sessionId === sessionId
        ? notebookTurnSelectionRef.current.selection
        : null,
  });
  const teamOpenedWorkspaceRoot = session.opened?.workspace_root ?? "";
  const teamOpenedSessionId = session.opened?.session_id ?? "";
  const revokedActiveSession = Boolean(
    revokedSession &&
    teamOpenedSessionId &&
    revokedSession.sessionId === teamOpenedSessionId &&
    revokedSession.workspaceRoot === teamOpenedWorkspaceRoot,
  );
  const teamSeat: TeamSeat | undefined = revokedActiveSession
    ? undefined
    : liveSeatOverride &&
        teamOpenedSessionId &&
        liveSeatOverride.sessionId === teamOpenedSessionId &&
        liveSeatOverride.workspaceRoot === teamOpenedWorkspaceRoot
      ? liveSeatOverride.seat
      : seatOfOpened(session.opened);
  const teamSeatIsReviewer = teamSeat === "reviewer" || revokedActiveSession;
  const teamPendingLock = Boolean(
    pendingTeamRevocations.length > 0 &&
    teamOpenedSessionId &&
    Boolean(seatOfOpened(session.opened)) &&
    !findWorkspaceForRoot(
      teamOpenedWorkspaceRoot,
      knownTeamWorkspaces.values(),
    ),
  );
  const teamReviewer = teamSeatIsReviewer || teamPendingLock;
  const teamClient = session.authenticated ? protocol.client : null;
  const teamCommands = useMemo(
    () => teamClient?.teamCommands() ?? null,
    [teamClient],
  );
  const sharedCommands = canReadSharedWorkspaces(session.capabilities)
    ? teamCommands
    : null;
  const sharedWorkspaces = useSharedWorkspaces(
    sharedCommands,
    membershipRevision,
  );
  useEffect(() => {
    setLiveSeatOverride(null);
    setRevokedSession(null);
    knownTeamWorkspacesRef.current = new Map();
    setKnownTeamWorkspaces(new Map());
    setSharedByRoot(new Map());
    pendingTeamRevocationsRef.current = [];
    setPendingTeamRevocations([]);
    if (session.authenticated) setMembershipRevision((r) => r + 1);
  }, [session.authenticated, protocol.authorityKey]);
  useEffect(() => {
    setTeamRevocationNotice(null);
  }, [teamOpenedSessionId, teamOpenedWorkspaceRoot]);
  const closeSharedWorkspace = () => {
    setSharedSelection(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has("teamWorkspace")) {
      url.searchParams.delete("teamWorkspace");
      url.searchParams.delete("report");
    }
    if (url.href !== window.location.href)
      window.history.replaceState(window.history.state, "", url);
  };
  const draftRef = useRef("");
  const previousActiveSessionKeyRef = useRef<string | null>(null);
  const restoreAttemptedRef = useRef(false);
  /** A Connect pressed while this shell was still loading is claimed once. */
  const pendingConnectClaimedRef = useRef(false);
  const durableDraftScopeRef = useRef<string | null>(null);
  const resolvedPrincipalIdentityRef = useRef<string | null>(null);
  const [draftScope, setDraftScope] = useState<string | null>(null);
  const [draftPrincipal, setDraftPrincipal] = useState<string | null>(null);
  /** While the stored drafts re-enter the cache, their durable copies stay:
      a passive reload must not delete another tab's draft. */
  const suppressDurableEvictionRef = useRef(false);
  const [sessionDrafts] = useState(
    () =>
      new SessionDraftCache(
        loadComposerDrafts(browserStorage("sessionStorage"), connection),
        (evicted) => {
          if (suppressDurableEvictionRef.current) return;
          const scope = durableDraftScopeRef.current;
          if (scope) evictDurableDraft(scope, evicted);
        },
      ),
  );
  const principalRequestRef = useRef<AbortController | null>(null);
  const pendingDraftEditsRef = useRef(new Set<string>());
  const [draft, updateDraft] = useState("");
  const [draftSaved, setDraftSaved] = useState(true);
  const [draftRetained, setDraftRetained] = useState(true);
  const [attentionSettings, setAttentionSettings] =
    useState<AttentionSettings | null>(null);
  const connectionIdentity = useMemo(
    () => (session.authenticated ? {} : null),
    [session.authenticated, connection.endpoint, connection.token],
  );
  // Administration settings: only when Core says this connection is an admin.
  const admin = useAdminState(
    session.authenticated ? protocol.client : null,
    session.authenticated ? protocol.authorityKey : null,
  );
  const persistDraft = (key: string, text: string) => {
    const scope = durableDraftScopeRef.current;
    if (scope) {
      if (!saveDurableDraft(scope, key, text)) return false;
      pendingDraftEditsRef.current.delete(key);
      return pendingDraftEditsRef.current.size === 0;
    }
    saveComposerDrafts(
      browserStorage("sessionStorage"),
      connection,
      sessionDrafts.snapshot(),
    );
    return false;
  };
  const setDraft = (text: string) => {
    updateDraft(text);
    const key = previousActiveSessionKeyRef.current;
    if (key) {
      pendingDraftEditsRef.current.add(key);
      const retained = sessionDrafts.set(key, text);
      setDraftRetained(retained);
      setDraftSaved(retained && persistDraft(key, text));
    }
  };
  const [commandError, setCommandError] = useState<string | null>(null);
  const [sendingNow, setSendingNow] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const helpButtonRef = useRef<HTMLButtonElement>(null);
  const composerBoxRef = useRef<HTMLDivElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);
  const [exportTarget, setExportTarget] = useState<{
    sessionId: string;
    workspaceRoot: string;
    title: string;
  } | null>(null);
  const exportPrintHostRef = useRef<HTMLDivElement>(null);
  // Boolean (not the object) so effect deps stay stable across hydrates.
  const sessionOpenForShortcuts = Boolean(session.opened);
  const compact = useCompactLayout();
  const [, setMutationRevision] = useState(0);
  const mutationLeases = useRef<ProfileMutationLeases | null>(null);
  if (!mutationLeases.current)
    mutationLeases.current = new ProfileMutationLeases(() =>
      setMutationRevision((revision) => revision + 1),
    );
  const profileMutationScope = JSON.stringify([
    connection.endpoint,
    protocol.profileId,
  ]);
  const profileMutationBusy = mutationLeases.current.held(profileMutationScope);
  const [selectedCommandIndex, setSelectedCommandIndex] = useState(0);
  const [commandPaletteDismissed, setCommandPaletteDismissed] = useState(false);
  // N86: Ctrl+K searches sessions, outputs, templates, settings and commands.
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [recentOutputPick, setRecentOutputPick] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(compact);
  useEffect(() => setSidebarCollapsed(compact), [compact]);
  const [sidebarOrder, setSidebarOrder] =
    useState<ProductSidebarOrderMode>("manual");
  const [sessionSearchRequest, setSessionSearchRequest] = useState(0);
  const [sidebarView, setSidebarView] = useState<"grouped" | "flat">("grouped");
  const [collapsedWorkspaceIds, setCollapsedWorkspaceIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsFocus, setSettingsFocus] = useState<{
    section: SettingsSectionId;
    id: string;
  } | null>(null);
  if (!settingsOpen && settingsFocus) setSettingsFocus(null);
  const [leaveConnectionAction, setLeaveConnectionAction] = useState<
    "disconnect" | "forget" | null
  >(null);
  // UX goal 1: the strip opens the session configuration pane (§4.1/§4.2).
  const [sessionConfigOpen, setSessionConfigOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [reasoningOpen, setReasoningOpen] = useState(false);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const [historyView, setHistoryView] = useState<{
    binding: HistoryBinding;
    mode: HistoryMode;
    editMessage?: EditMessage;
    authorityKey: string;
  } | null>(null);
  const protocolAuthorityRef = useRef(protocol.authorityKey);
  const [resumeView, setResumeView] = useState<{
    binding: ResumeBinding;
    query: string;
    authorityKey: string;
  } | null>(null);
  const [nativeReview, setNativeReview] = useState<{
    binding: NativeReviewBinding;
    authorityKey: string;
    prompt: string;
  } | null>(null);
  protocolAuthorityRef.current = protocol.authorityKey;
  const [profileExtensionsMode, setProfileExtensionsMode] = useState<
    "skills" | "workflows" | null
  >(null);
  const [inventoryMode, setInventoryMode] = useState<"tools" | "mcp" | null>(
    null,
  );
  const [settingsSection, setSettingsSection] =
    useState<SettingsSectionId>("general");
  useAdminBookmark(
    admin.status,
    settingsOpen,
    settingsSection,
    setSettingsOpen,
    setSettingsSection,
    setSettingsFocus,
  );
  const openModelsSettings = () => {
    setSettingsSection("models");
    setSettingsOpen(true);
  };
  const [productRoute, setProductRoute] = useState<
    | "discover"
    | "recent-outputs"
    | "goals"
    | "podcast"
    | "video"
    | "voice"
    | null
  >(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("view") === "space" && !params.has("s")
      ? "recent-outputs"
      : null;
  });
  const [discoveryChoice, setDiscoveryChoice] = useState<{
    authority: string;
    target: DiscoveryTarget | { kind: "connector-source" };
  } | null>(null);
  const discoveryTarget =
    discoveryChoice?.authority === protocol.authorityKey
      ? discoveryChoice.target
      : null;
  if (discoveryChoice && !settingsOpen && !profileExtensionsMode)
    setDiscoveryChoice(null);
  const discoverRouteActive = productRoute === "discover";
  const recentOutputsRouteActive = productRoute === "recent-outputs";
  const goalsRouteActive = productRoute === "goals";
  const podcastRouteActive = productRoute === "podcast";
  const videoRouteActive = productRoute === "video";
  const voiceRouteActive = productRoute === "voice";
  // Keep Podcast, Video, and Voice Call views mounted once visited so switching
  // to Notes/Chat never interrupts an active call, draft, synthesis, or render.
  const [podcastMounted, setPodcastMounted] = useState(false);
  const [videoMounted, setVideoMounted] = useState(false);
  const [voiceMounted, setVoiceMounted] = useState(false);
  const [podcastBusy, setPodcastBusy] = useState(false);
  const [podcastLiveStatus, setPodcastLiveStatus] =
    useState<PodcastLiveStatus | null>(null);
  const [podcastFocusStudioNonce, setPodcastFocusStudioNonce] = useState(0);
  const [podcastPlaying, setPodcastPlaying] = useState(false);
  const [videoBusy, setVideoBusy] = useState(false);
  const [voiceCallActive, setVoiceCallActive] = useState(false);
  const voicePopupInit = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") !== "voice") return null;
    const rawLang = params.get("lang");
    const speechLang: "zh" | "en" | "auto" | undefined =
      rawLang === "zh" || rawLang === "en" || rawLang === "auto"
        ? rawLang
        : undefined;
    const rawPersona = params.get("persona") ?? params.get("style");
    const persona:
      "nangong" | "hanli" | "ziling" | "yinyue" | "modern" | "orb" | undefined =
      rawPersona === "nangong" ||
      rawPersona === "hanli" ||
      rawPersona === "ziling" ||
      rawPersona === "yinyue" ||
      rawPersona === "modern" ||
      rawPersona === "orb"
        ? rawPersona
        : rawPersona === "portrait"
          ? "nangong"
          : undefined;
    return {
      voice: params.get("voice") || undefined,
      speechLang,
      webSearch: params.has("web") ? params.get("web") !== "0" : undefined,
      persona,
      sessionId: params.get("session") || undefined,
      workspaceRoot: params.get("ws") || undefined,
      autoStart: params.get("autostart") === "1",
    };
  }, []);
  const [standaloneVoiceWindow, setStandaloneVoiceWindow] = useState(() =>
    Boolean(voicePopupInit),
  );
  const pendingVoiceNotebookSessionRef = useRef<string | null>(null);
  const studioClientRef = useRef<typeof protocol.client>(null);
  const studioWorkspaceRootRef = useRef<string | undefined>(undefined);
  if (protocol.client) {
    studioClientRef.current = protocol.client;
  }
  if (session.opened?.workspace_root) {
    studioWorkspaceRootRef.current = session.opened.workspace_root;
  }
  const stableStudioClient = protocol.client ?? studioClientRef.current;
  useEffect(() => {
    if (podcastRouteActive) setPodcastMounted(true);
  }, [podcastRouteActive]);
  useEffect(() => {
    if (videoRouteActive) setVideoMounted(true);
  }, [videoRouteActive]);
  useEffect(() => {
    if (voiceRouteActive) setVoiceMounted(true);
  }, [voiceRouteActive]);
  useEffect(() => {
    if (!session.authenticated && session.status === "disconnected") {
      studioClientRef.current = null;
      setPodcastMounted(false);
      setVideoMounted(false);
      setVoiceMounted(false);
      setPodcastBusy(false);
      setPodcastLiveStatus(null);
      setPodcastPlaying(false);
      setVideoBusy(false);
      setVoiceCallActive(false);
    }
  }, [session.authenticated, session.status]);
  const [podcastStudioSeed, setPodcastStudioSeed] =
    useState<MediaStudioSeed | null>(null);
  const [videoStudioSeed, setVideoStudioSeed] =
    useState<MediaStudioSeed | null>(null);
  const [revealTurnId, setRevealTurnId] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(() => {
    try {
      return window.localStorage.getItem("octoscode-web.advanced-open") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(
        "octoscode-web.advanced-open",
        advancedOpen ? "1" : "0",
      );
    } catch {
      // ignore
    }
  }, [advancedOpen]);
  const setAdvancedOpenRemembered = (next: boolean) => setAdvancedOpen(next);
  const [turnActivityState, setTurnActivityState] =
    useState(initialActivityState);
  const [showThinkingPreference] = useState(() =>
    parseShowThinking(
      browserLocalStorage()?.getItem(SHOW_THINKING_KEY) ?? null,
    ),
  );
  // The browser default LEADS the session draft: on first mount the stored
  // preference is applied to the selected record's draft so an existing
  // session picks up the operator's remembered choice.
  const showThinkingLedRef = useRef(false);
  useEffect(() => {
    if (showThinkingLedRef.current || !session.opened) return;
    showThinkingLedRef.current = true;
    conversation.setShowReasoning(showThinkingPreference);
  }, [session.opened, showThinkingPreference, conversation]);
  // UX5: derive the strip's live activity word from the timeline's LAST
  // entry (the pure machine owns the mapping; terminal → turn-end clears).
  useEffect(() => {
    const last = conversation.timeline.at(-1);
    if (!last) return;
    const event =
      last.kind === "system" && last.id.startsWith("terminal:")
        ? ({ kind: "turn-end", atMs: Date.now() } as const)
        : last.kind === "reasoning"
          ? ({ kind: "reasoning-delta", atMs: Date.now() } as const)
          : last.kind === "tool"
            ? last.status === "running"
              ? ({
                  kind: "tool-start",
                  atMs: Date.now(),
                  toolName: last.title,
                  argumentsJson: last.toolArguments ?? last.body,
                } as const)
              : ({ kind: "tool-end", atMs: Date.now() } as const)
            : ({ kind: "assistant-delta", atMs: Date.now() } as const);
    setTurnActivityState((current) => turnActivity(current, event));
  }, [conversation.timeline]);
  const onBackFromProductRoute = () => {
    setProductRoute(null);
    setPodcastStudioSeed(null);
    setVideoStudioSeed(null);
  };
  const [sessionDefaults, setSessionDefaults] =
    useState<SessionDefaults | null>(() => {
      const storage = browserLocalStorage();
      return storage ? loadSessionDefaults(storage, connection.endpoint) : null;
    });
  // §4.4 case 22: defaults apply at CREATION only — one marker per created id.
  const appliedDefaultsForSession = useRef<Set<string>>(new Set());
  // A created session sends nothing until the server confirms its permission
  // default; a failure stays on that session, with a retry (see the module).
  const [permissionDefaultGates, setPermissionDefaultGates] =
    useState<PermissionDefaultGates>(() =>
      loadPermissionDefaultGates(browserStorage("sessionStorage")),
    );
  useEffect(() => {
    savePermissionDefaultGates(
      browserStorage("sessionStorage"),
      permissionDefaultGates,
    );
  }, [permissionDefaultGates]);
  // The created session's launch id and the defaults it waits to receive:
  // its own profile-bound id is only known once it is the open session.
  const pendingPermissionDefaultRef = useRef<{
    launchId: string;
    defaults: SessionDefaults;
  } | null>(null);
  const [workspacePicker, setWorkspacePicker] = useState<{
    open: boolean;
    view: WorkspacePickerView;
  }>({ open: false, view: "choose" });
  const [recentWorkspaces, setRecentWorkspaces] = useState<RecentWorkspace[]>(
    () =>
      loadRecentWorkspaces(
        browserStorage("sessionStorage"),
        connection.endpoint,
      ),
  );
  // N83: once the server says who this is, recent workspaces follow the user
  // across tabs on this server; before that, or without it, this tab's list
  // stands. What this tab knew joins the user's list, unless the tab was
  // last another user's (the drafts' rule).
  const recentsNamespace = draftScope
    ? accountRecentsNamespace(draftScope)
    : null;
  const tabRecentsAreUsersRef = useRef(false);
  useEffect(() => {
    if (!recentsNamespace) return;
    const local = browserStorage("localStorage");
    const account = loadRecentWorkspaces(local, recentsNamespace);
    setRecentWorkspaces(
      tabRecentsAreUsersRef.current
        ? saveRecentWorkspaces(
            local,
            recentsNamespace,
            mergeRecentWorkspaces(
              account,
              loadRecentWorkspaces(
                browserStorage("sessionStorage"),
                connection.endpoint,
              ),
            ),
          )
        : account,
    );
  }, [connection.endpoint, recentsNamespace]);
  const touchedRecentRef = useRef("");
  // The sidebar lists workspaces by place, not by use: a new use alone keeps
  // its input, so 1,000 rows are not projected again for a timestamp.
  const sidebarOrderKey = recentWorkspaces
    .map((workspace) => `${workspace.lastOpenedAt}\t${workspace.path}`)
    .join("\n");
  const sidebarWorkspaces = useMemo(
    () => recentWorkspaces,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sidebarOrderKey],
  );
  /** One change to this tab's list and, once known, to the user's. */
  const changeRecents = useCallback(
    (
      change: (storage: StorageLike, namespace: string) => RecentWorkspace[],
    ) => {
      const tab = change(browserStorage("sessionStorage"), connection.endpoint);
      setRecentWorkspaces(
        recentsNamespace
          ? change(browserStorage("localStorage"), recentsNamespace)
          : tab,
      );
    },
    [connection.endpoint, recentsNamespace],
  );
  // On Octos 3.0 slim servers, auto-discover workspaces that already have saved
  // conversations so a fresh browser, restart, or new origin shows history
  // immediately instead of an empty "No workspaces yet." sidebar.
  const discoveredSlimWorkspacesRef = useRef("");
  useEffect(() => {
    const client = protocol.client;
    if (
      !session.authenticated ||
      !client?.isSlim ||
      !supportsMethod(session.capabilities, CORE_UI_METHODS.SESSION_LIST)
    ) {
      return;
    }
    const discoveryKey = `${protocol.authorityKey}\n${recentsNamespace ?? ""}`;
    if (discoveredSlimWorkspacesRef.current === discoveryKey) return;
    let cancelled = false;
    void client
      .listSessions({})
      .then((result) => {
        if (cancelled) return;
        discoveredSlimWorkspacesRef.current = discoveryKey;
        const discovered = recentWorkspacesFromSessions(result.sessions, {
          excludeChat: twoModes,
        });
        if (discovered.length === 0) return;
        changeRecents((storage, namespace) =>
          saveRecentWorkspaces(
            storage,
            namespace,
            mergeRecentWorkspaces(
              loadRecentWorkspaces(storage, namespace),
              discovered,
            ),
          ),
        );
      })
      .catch(() => {
        // Leave discoveryKey unset so reconnect retries if the server restarted mid-flight.
      });
    return () => {
      cancelled = true;
    };
  }, [
    changeRecents,
    protocol.authorityKey,
    protocol.client,
    recentsNamespace,
    session.authenticated,
    session.capabilities,
    twoModes,
  ]);
  const [knownSessions, setKnownSessions] = useState<KnownSessionRef[]>(() =>
    loadKnownSessions(browserStorage("sessionStorage"), connection),
  );
  // Phone remote control (`?view=remote`): "home" is the overview, "session"
  // is an opened conversation reached from it; null is the ordinary app.
  const [remoteView, setRemoteView] = useState<"home" | "session" | null>(() =>
    isRemoteViewUrl(window.location.href) ? "home" : null,
  );
  const remote = remoteView !== null;
  const [remoteFolders, setRemoteFolders] = useState(() =>
    loadRemoteFolders(browserStorage("localStorage"), connection.endpoint),
  );
  const [remoteHandoff] = useState(() =>
    readRemoteHandoff(window.location.href),
  );
  const remoteHandoffImported = useRef(false);
  const [remoteOpening, setRemoteOpening] = useState<string | null>(null);
  // T-0361: at most one phone-initiated session create in flight; a second
  // tap while the open is pending must not mint a parallel empty session.
  const [remoteCreating, setRemoteCreating] = useState<string | null>(null);
  const [remoteTemplateDraft, setRemoteTemplateDraft] = useState(() =>
    loadTemplateLaunch(browserStorage("sessionStorage"), connection),
  );
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [remoteRefresh, setRemoteRefresh] = useState(0);
  const [remoteNow, setRemoteNow] = useState(() => Date.now());
  // The session seam the entry's connect screen drives. Published during
  // render so every call sees this render's closures, and absent entirely
  // while the shell is unmounted (where each of these is a no-op anyway).
  gate.bridgeRef.current = {
    connect: (next: ConnectionDraft) => session.connect(next),
    disconnect: () => {
      setSettingsOpen(false);
      setWorkspacePicker((current) => ({ ...current, open: false }));
      session.disconnect();
    },
    resetIdentity: () => {
      principalRequestRef.current?.abort();
      durableDraftScopeRef.current = null;
      resolvedPrincipalIdentityRef.current = null;
      discoveredSlimWorkspacesRef.current = "";
      setDraftScope(null);
      setDraftPrincipal(null);
      setSessionOrgPrincipal(null);
      pendingDraftEditsRef.current.clear();
      setRecentWorkspaces([]);
      setKnownSessions([]);
      setRemoteTemplateDraft(null);
      setTemplateNotice(null);
      sessionDrafts.clear();
      setDraftRetained(true);
      setDraftSaved(true);
      previousActiveSessionKeyRef.current = null;
      draftRef.current = "";
      setDraft("");
    },
  };

  const [savedLink, setSavedLink] = useState(() => {
    const url = new URL(window.location.href);
    const key = url.searchParams.get("s");
    return key ? { key, reference: parseSavedSessionReference(key) } : null;
  });
  const [groupLink, setGroupLink] = useState(() => {
    const url = new URL(window.location.href);
    return url.searchParams.has("s")
      ? null
      : url.searchParams.get("session_ref");
  });
  useEffect(() => {
    const client = protocol.client;
    if (
      !groupLink ||
      !client ||
      !session.authenticated ||
      !session.capabilities
    )
      return;
    const controller = new AbortController();
    const resolve = supportsMethod(session.capabilities, "catalog/bootstrap")
      ? client.resolveSessionCatalogReference(groupLink, controller.signal)
      : Promise.resolve(null);
    void resolve
      .catch(() => null)
      .then((target) => {
        if (controller.signal.aborted) return;
        const reference = target
          ? parseSavedSessionReference(JSON.stringify(target))
          : null;
        const key = reference
          ? JSON.stringify([
              reference.workspaceRoot,
              reference.profileId,
              reference.sessionId,
            ])
          : groupLink;
        setSavedLink({ key, reference });
        setGroupLink(null);
        if (reference) {
          const url = new URL(window.location.href);
          url.searchParams.delete("session_ref");
          url.searchParams.set("s", key);
          window.history.replaceState(window.history.state, "", url);
        }
      });
    return () => controller.abort();
  }, [groupLink, protocol.client, session.authenticated, session.capabilities]);
  const [savedLinkOpening, setSavedLinkOpening] = useState(false);
  const [savedLinkError, setSavedLinkError] = useState<
    "draft" | "busy" | "gone" | "failed" | null
  >(null);
  const autoLinkAttempted = useRef(false);
  const codingCapabilities = codingProductCapabilities(session.capabilities);
  // WEB-WORKSPACE-BROWSER-CONTRACT-5000 §Gate: null unless the server
  // advertises `onboarding.workspace_browse.v1`, and the picker shows no
  // browsing affordance at all without an adapter.
  const workspaceBrowse = useMemo(
    () => workspaceBrowseAdapter(protocol.client, session.capabilities),
    [protocol.client, session.capabilities],
  );
  const receiptSessionId = session.opened?.session_id;
  const receiptSource = useMemo(
    () =>
      turnReceiptSource(
        protocol.client,
        receiptSessionId,
        session.capabilities,
      ),
    [protocol.client, receiptSessionId, session.capabilities],
  );
  // T-0417: the real workspace tree over session/files.list's tree fields.
  const workspaceTree = useMemo(() => {
    if (!protocol.client || !session.opened) return null;
    const client = protocol.client;
    const sessionId = session.opened.session_id;
    return {
      list: (prefix: string, cursor?: string) =>
        client
          .sessionFilesCommands(sessionId)
          .then((commands) => commands.list(prefix, cursor)),
    };
  }, [protocol.client, session.opened]);
  const localModelClient = supportsMethod(
    models.management.capabilities,
    LOCAL_MODELS_METHOD,
  )
    ? protocol.client
    : null;
  const browseSignedInProfile = Boolean(
    session.authenticated && !session.opened && protocol.client?.isSlim,
  );
  const skillsSettingsAvailable =
    Boolean(protocol.client && session.opened) &&
    (supportsMethod(session.capabilities, APPUI_SKILL_METHODS.LIST) ||
      supportsMethod(session.capabilities, APPUI_SKILL_METHODS.SLIM_LIST));
  const connectorsSettingsAvailable =
    Boolean(protocol.client && session.opened) &&
    supportsMethod(session.capabilities, APPUI_INVENTORY_METHODS.MCP);
  const skillsProfileId =
    session.opened?.active_profile_id?.trim() || protocol.profileId.trim();
  const settingsProfileId =
    session.opened?.active_profile_id?.trim() || protocol.profileId.trim();
  // Downloads for files delivered in the open Session, through the
  // authenticated blob API (`/api/files`) the composer uploads through.
  const attachmentSessionId = session.opened?.session_id ?? "";
  const attachmentProfileId =
    session.opened?.active_profile_id?.trim() || protocol.profileId.trim();
  const attachmentWorkspaceRoot = session.opened?.workspace_root ?? "";
  const attachmentSizeMetadataRef = useRef(new Map<string, number>());
  useMemo(() => {
    const sizes = new Map<string, number>();
    for (const entry of conversation.timeline) {
      for (const [path, sizeBytes] of Object.entries(
        entry.attachmentSizes ?? {},
      )) {
        sizes.set(path, sizeBytes);
      }
    }
    const previous = attachmentSizeMetadataRef.current;
    if (
      previous.size === sizes.size &&
      [...sizes].every(([path, size]) => previous.get(path) === size)
    ) {
      return previous;
    }
    attachmentSizeMetadataRef.current = sizes;
    return sizes;
  }, [conversation.timeline]);
  const attachmentAccess = useMemo((): AttachmentAccess | null => {
    const client = protocol.client;
    const capabilities = session.capabilities;
    if (!client || !capabilities) return null;
    return createSessionAttachmentAccess({
      client,
      capabilities,
      sessionId: attachmentSessionId,
      profileId: attachmentProfileId,
      workspaceRoot: attachmentWorkspaceRoot,
      getSizeMetadata: (reference) =>
        attachmentSizeMetadataRef.current.get(reference),
    });
  }, [
    protocol.client,
    session.capabilities,
    attachmentSessionId,
    attachmentProfileId,
    attachmentWorkspaceRoot,
  ]);
  const notebookUpload = useCallback(
    async (file: File) => {
      if (!protocol.client || !session.opened || !session.capabilities) {
        throw new Error("Session is not connected");
      }
      const media = await protocol.client.mediaCommands(
        session.opened.session_id,
        attachmentProfileId,
        session.capabilities,
      );
      const uploaded = await media.upload(file);
      return { handle: uploaded.path, mime: uploaded.mime };
    },
    [
      protocol.client,
      session.opened,
      session.capabilities,
      attachmentProfileId,
    ],
  );
  const notebook = useNotebook({
    client: protocol.client,
    connected: session.connected,
    sessionId: session.opened?.session_id ?? null,
    capabilities: session.capabilities,
    sessionWorkMode: session.opened?.work_mode,
    canWrite: session.connected && !teamReviewer,
    uploadFile: notebookUpload,
  });
  notebookTurnSelectionRef.current = {
    sessionId: session.opened?.session_id ?? "",
    selection: notebook.turnSelection,
  };
  const [mediaCapabilities, setMediaCapabilities] =
    useState<MediaCapabilities | null>(null);
  const mediaCapableServer = supportsNotebook(session.capabilities);
  useEffect(() => {
    if (!session.authenticated && session.status === "disconnected") {
      setMediaCapabilities(null);
      return;
    }
    if (!protocol.client || !mediaCapableServer) {
      return;
    }
    let active = true;
    const controller = new AbortController();
    void protocol.client
      .mediaProxyCommands()
      .then((proxy) => proxy.capabilities(controller.signal))
      .then((caps) => {
        if (active) setMediaCapabilities(caps);
      })
      .catch(() => {
        // Preserve previously attested capabilities across transient session switches
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    protocol.client,
    mediaCapableServer,
    session.authenticated,
    session.status,
  ]);
  const [deletedSessionIds, setDeletedSessionIds] = useState<readonly string[]>(
    [],
  );
  const [catalogRefreshNonce, setCatalogRefreshNonce] = useState(0);
  useEffect(() => {
    const reopened = session.opened?.session_id;
    if (!reopened) return;
    setDeletedSessionIds((current) =>
      current.filter((sessionId) => sessionId !== reopened),
    );
  }, [session.opened?.session_id]);
  // The server's per-workspace history (`session/list { cwd, profile_id }`),
  // re-listed when the active session changes or a turn finishes so a new
  // conversation or a retitled one shows up without a reload. It is keyed to
  // the profile this connection opens sessions under; before the first open
  // there is nothing to scope it to and the sidebar stays tab-only.
  const [workMode, setWorkMode] = useState<WorkMode>(
    isDotWindow ? "chat" : "code",
  );
  // T-0707 (r9 F-01): before any Session is opened this connection (e.g. a
  // reload that lands on a deleted selection), the profile is unknown and the
  // scoped catalog would never list — the sidebar would sit on placeholders.
  // A single profile shared by every Session this tab opened is
  // unambiguous; mixed profiles still wait for the authoritative one.
  const knownProfiles = new Set(
    knownSessions.map((ref) => ref.profileId).filter(Boolean),
  );
  // The Core's own version, for the diagnostics report.
  const serverVersion = useServerVersion(
    protocol.client,
    session.capabilities,
    protocol.authorityKey,
  );
  // N76: the one-tap diagnostics snapshot shared by Settings, Help, and the
  // recovery banner. Built at click time; tokens, URL queries, home-folder
  // usernames and session content are redacted inside the builder.
  const diagnosticsReport = useCallback(
    (failure?: FailureFacts) =>
      buildDiagnosticsReport({
        serverVersion,
        connection: {
          endpoint: connection.endpoint,
          status: session.status,
          error: session.error ?? null,
          recovery: session.recovery,
        },
        diagnostics: session.diagnostics,
        session: session.opened
          ? {
              session_id: session.opened.session_id,
              active_profile_id: session.opened.active_profile_id ?? null,
              capabilities: session.opened.capabilities ?? null,
            }
          : null,
        failure,
      }),
    [
      serverVersion,
      connection.endpoint,
      session.status,
      session.error,
      session.recovery,
      session.diagnostics,
      session.opened,
    ],
  );
  // N90: every error notice copies this snapshot with its own failure added.
  useDiagnosticsReporter(diagnosticsReport);
  // N83: a fresh tab knows no session yet; the profile its recent workspaces
  // were last used under lists them, when there is exactly one.
  const recentProfiles = new Set(
    recentWorkspaces.flatMap((workspace) =>
      workspace.profileId ? [workspace.profileId] : [],
    ),
  );
  const catalogProfileId =
    session.opened?.active_profile_id?.trim() ||
    protocol.profileId.trim() ||
    (knownProfiles.size === 1 ? [...knownProfiles][0]! : "") ||
    (knownProfiles.size === 0 && recentProfiles.size === 1
      ? [...recentProfiles][0]!
      : "") ||
    (protocol.client?.isSlim ? (draftPrincipal?.trim() ?? "") : "");
  const sessionCatalog = useWorkspaceSessionCatalog({
    client: protocol.client,
    capabilities: session.capabilities,
    profileId: catalogProfileId,
    workspacePaths: recentWorkspaces.map((workspace) => workspace.path),
    // A mode switch re-lists too: switching back reopens a Session only from
    // a listing fetched after the switch (T-0668).
    refreshKey: `${protocol.authorityKey}\n${session.opened?.session_id ?? ""}\n${
      conversation.queue.active?.turnId ?? ""
    }\n${catalogRefreshNonce}\n${workMode}`,
  });
  // Deleted rows stay hidden while the catalog re-lists, so the old listing
  // cannot flash them back into the sidebar.
  const visibleCatalog = useMemo<WorkspaceSessionCatalogSnapshot>(
    () =>
      deletedSessionIds.length === 0
        ? sessionCatalog
        : new Map(
            [...sessionCatalog].map(([path, workspace]) => [
              path,
              {
                ...workspace,
                sessions: workspace.sessions.filter(
                  (row) => !deletedSessionIds.includes(row.sessionId),
                ),
              },
            ]),
          ),
    [deletedSessionIds, sessionCatalog],
  );
  const chatAvailable = twoModes && chatModeSupported(session.capabilities);
  // Each mode's last selection, kept for this tab across reloads (T-0668).
  const [modeSelectionState, setModeSelectionState] = useState(() => ({
    endpoint: connection.endpoint,
    ...loadModeSelections(
      browserStorage("sessionStorage"),
      connection.endpoint,
    ),
  }));
  const modeSelections: ModeSelections =
    modeSelectionState.endpoint === connection.endpoint
      ? modeSelectionState
      : NO_SELECTIONS;
  useEffect(() => {
    setModeSelectionState((current) =>
      current.endpoint === connection.endpoint
        ? current
        : {
            endpoint: connection.endpoint,
            ...loadModeSelections(
              browserStorage("sessionStorage"),
              connection.endpoint,
            ),
          },
    );
  }, [connection.endpoint]);
  useEffect(() => {
    saveModeSelections(
      browserStorage("sessionStorage"),
      modeSelectionState.endpoint,
      { chat: modeSelectionState.chat, code: modeSelectionState.code },
    );
  }, [modeSelectionState]);
  // Switching back waits for the server's listing, then reopens that Session
  // or says it is gone; it never opens another one in its place.
  const [modeRestore, setModeRestore] = useState<{
    mode: WorkMode;
    key: string;
    /** The listing on screen at the switch; only a newer one decides. */
    before: unknown;
  } | null>(null);
  const [modeRestoreGone, setModeRestoreGone] = useState<WorkMode | null>(null);
  const [chatCreating, setChatCreating] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  // A chat's panel shows only Outputs and starts closed (T-D); the Code
  // panel's remembered layout is left alone.
  const [chatPanelOpen, setChatPanelOpen] = useState(false);
  const chatCatalog = useChatSessionCatalog({
    client: protocol.client,
    profileId: catalogProfileId,
    enabled: chatAvailable,
    refreshKey: `${protocol.authorityKey}\n${session.opened?.session_id ?? ""}\n${
      conversation.queue.active?.turnId ?? ""
    }\n${catalogRefreshNonce}\n${workMode}`,
  });
  const chatSessions = useMemo(
    () =>
      chatCatalog.sessions.filter(
        (row) => !deletedSessionIds.includes(row.sessionId),
      ),
    [chatCatalog.sessions, deletedSessionIds],
  );
  // The sidebar already receives the server catalog separately. Pass the
  // tab's own references here so the same server rows aren't merged twice.
  const sidebarKnownSessions = useMemo(() => {
    const retained = !twoModes
      ? [
          ...workspaceProduct.backgroundTurns,
          ...chatSessions.map((row) => ({ ...row, workMode: "chat" as const })),
        ]
      : workspaceProduct.backgroundTurns;
    return mergeConfirmedRetainedSessions(knownSessions, retained).filter(
      (ref) => !deletedSessionIds.includes(ref.sessionId),
    );
  }, [
    knownSessions,
    workspaceProduct.backgroundTurns,
    chatSessions,
    twoModes,
    deletedSessionIds,
  ]);
  const navigableSessions = useMemo(() => {
    const catalogRefs = [...visibleCatalog.values()].flatMap(
      (workspace) => workspace.sessions,
    );
    return mergeConfirmedRetainedSessions(knownSessions, [
      ...workspaceProduct.backgroundTurns,
      ...catalogRefs,
      // Tagged, so Code's list and "continue" leave them out.
      ...chatSessions.map((row) => ({ ...row, workMode: "chat" as const })),
    ]).filter((ref) => !deletedSessionIds.includes(ref.sessionId));
  }, [
    knownSessions,
    visibleCatalog,
    chatSessions,
    workspaceProduct.backgroundTurns,
    deletedSessionIds,
  ]);
  const recentOutputSessions = useMemo((): RecentOutputSession[] => {
    if (!recentOutputsRouteActive && !paletteOpen) return [];
    const rows = new Map<string, RecentOutputSession>();
    for (const [workspaceRoot, workspace] of visibleCatalog.entries()) {
      const workspaceLabel = workspaceName(workspaceRoot);
      for (const row of workspace.sessions) {
        if (row.profileId !== catalogProfileId || rows.has(row.sessionId))
          continue;
        rows.set(row.sessionId, {
          sessionId: row.sessionId,
          profileId: row.profileId,
          workspaceRoot: row.workspaceRoot,
          workspaceLabel,
          workMode: "code",
          title: row.title,
          updatedAt: row.updatedAt,
        });
      }
    }
    if (twoModes) {
      for (const row of chatSessions) {
        if (row.profileId !== catalogProfileId || rows.has(row.sessionId))
          continue;
        rows.set(row.sessionId, {
          sessionId: row.sessionId,
          profileId: row.profileId,
          workspaceRoot: row.workspaceRoot,
          workspaceLabel: t("Chat"),
          workMode: "chat",
          title: row.title,
          updatedAt: row.updatedAt,
        });
      }
    }
    for (const ref of navigableSessions) {
      if (ref.profileId !== catalogProfileId || rows.has(ref.sessionId))
        continue;
      const refMode = ref.workMode === "chat" ? "chat" : "code";
      if (refMode === "chat" && !twoModes) continue;
      rows.set(ref.sessionId, {
        sessionId: ref.sessionId,
        profileId: ref.profileId,
        workspaceRoot: ref.workspaceRoot,
        workspaceLabel:
          refMode === "chat" ? t("Chat") : workspaceName(ref.workspaceRoot),
        workMode: refMode,
        title: null,
        updatedAt: ref.lastOpenedAt,
      });
    }
    const current = session.opened;
    if (
      current &&
      !deletedSessionIds.includes(current.session_id) &&
      !rows.has(current.session_id)
    ) {
      const currentProfile =
        current.active_profile_id?.trim() || catalogProfileId;
      const currentMode = current.work_mode === "chat" ? "chat" : "code";
      if (currentMode === "code" || twoModes) {
        rows.set(current.session_id, {
          sessionId: current.session_id,
          profileId: currentProfile,
          workspaceRoot: attachmentWorkspaceRoot,
          workspaceLabel:
            currentMode === "chat"
              ? t("Chat")
              : workspaceName(attachmentWorkspaceRoot),
          workMode: currentMode,
          title: null,
          updatedAt: Number.MAX_SAFE_INTEGER,
        });
      }
    }
    return [...rows.values()];
  }, [
    recentOutputsRouteActive,
    paletteOpen,
    visibleCatalog,
    chatSessions,
    navigableSessions,
    twoModes,
    catalogProfileId,
    session.opened,
    deletedSessionIds,
    attachmentWorkspaceRoot,
    t,
  ]);
  // ---- Phone remote control -------------------------------------------
  const remoteServerLink = remoteLink(session.server);
  const chatPrompt = conversation.timeline.find(
    (entry) => entry.kind === "user" && entry.body.trim(),
  )?.body;
  const selectedWaiting = Boolean(
    interactions.approval || interactions.question,
  );
  const selectedState = useMemo(
    () =>
      conversation.turnRecovery &&
      conversation.turnRecovery.turnId === conversation.queue.active?.turnId &&
      conversation.turnRecovery.phase !== "checking"
        ? "failed"
        : backgroundSessionState(
            conversation.queue,
            selectedWaiting,
            conversation.timeline,
          ),
    [
      conversation.turnRecovery,
      conversation.queue,
      conversation.timeline,
      selectedWaiting,
    ],
  );
  const selectedLive = useMemo<LiveSessionSnapshot | null>(
    () =>
      session.opened?.workspace_root && session.opened.active_profile_id
        ? {
            sessionId: session.opened.session_id,
            profileId: session.opened.active_profile_id,
            workspaceRoot: session.opened.workspace_root,
            firstPrompt: chatPrompt ?? null,
            state: selectedState,
            waitingFor: interactions.approval
              ? {
                  kind: "approval",
                  title: interactions.approval.title,
                  toolName: interactions.approval.toolName || null,
                }
              : interactions.question
                ? {
                    kind: "question",
                    title: interactions.question.title,
                    toolName: null,
                  }
                : null,
          }
        : null,
    [
      session.opened,
      chatPrompt,
      selectedState,
      interactions.approval,
      interactions.question,
    ],
  );
  const sidebarBackgroundTurns = useMemo(
    () =>
      workspaceProduct.backgroundTurns.filter(
        (
          turn,
        ): turn is typeof turn & {
          state: Exclude<typeof turn.state, "idle">;
        } => turn.state !== "idle",
      ),
    [workspaceProduct.backgroundTurns],
  );
  const liveSessions = useMemo(
    () =>
      selectedLive
        ? [...workspaceProduct.backgroundTurns, selectedLive]
        : workspaceProduct.backgroundTurns,
    [workspaceProduct.backgroundTurns, selectedLive],
  );
  const activityRows = useMemo(() => {
    if (!session.authenticated || remoteServerLink.kind !== "online") return [];
    const needsAttention = liveSessions.some(
      (row) =>
        row.state === "waiting" ||
        row.state === "running" ||
        row.state === "failed",
    );
    if (
      !needsAttention &&
      !chatSessions.some((row) => row.activeTurn) &&
      ![...visibleCatalog.values()].some((workspace) =>
        workspace.sessions.some((row) => row.activeTurn),
      )
    )
      return [];
    const live = new Map(liveSessions.map((row) => [remoteKey(row), row]));
    const catalog = [...visibleCatalog.values()]
      .flatMap((workspace) => workspace.sessions)
      .concat(chatSessions);
    return sessionOverviewRows(catalog, live).flatMap((row) => {
      if (
        row.profileId !== catalogProfileId ||
        deletedSessionIds.includes(row.sessionId)
      )
        return [];
      // The retained stream can settle before the directory refresh arrives.
      const state = live.get(row.key)?.state ?? row.state;
      return state === "waiting" || state === "running" || state === "failed"
        ? [{ ...row, state }]
        : [];
    });
  }, [
    session.authenticated,
    remoteServerLink.kind,
    liveSessions,
    visibleCatalog,
    chatSessions,
    catalogProfileId,
    deletedSessionIds,
  ]);
  useAppBadge(
    activityRows
      .filter((row) => row.state === "waiting")
      .map((row) => JSON.stringify([connection.endpoint, row.key])),
  );
  const remoteBackgroundKey = workspaceProduct.backgroundTurns
    .map((turn) => `${turn.sessionId}:${turn.state}`)
    .join("|");
  const remoteCatalog = useRemoteCatalog({
    client: remote && session.authenticated ? protocol.client : null,
    profileId: catalogProfileId,
    folders: remoteFolders.map((folder) => folder.path),
    refreshKey: `${protocol.authorityKey}\n${remoteRefresh}\n${
      conversation.queue.active?.turnId ?? ""
    }\n${remoteBackgroundKey}`,
  });
  const remoteOverviewState = useMemo(
    () =>
      remoteOverview({
        catalog: [...remoteCatalog.values()].flatMap(
          (folder) => folder.sessions,
        ),
        live: liveSessions,
      }),
    [remoteCatalog, liveSessions],
  );
  const remoteListedAt = (() => {
    const times = [...remoteCatalog.values()]
      .map((folder) => folder.listedAt)
      .filter((value): value is number => value !== null);
    return times.length ? Math.min(...times) : null;
  })();
  const remoteUnwatchedKey = remoteOverviewState.unwatched
    .map(remoteKey)
    .join("|");
  useEffect(() => {
    if (!remote || remoteServerLink.kind !== "online") return;
    if (!remoteOverviewState.unwatched.length) return;
    void workspaceProduct.watchSessions(remoteOverviewState.unwatched);
    // The key is the identity of the unwatched set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remote, remoteServerLink.kind, remoteUnwatchedKey]);
  useEffect(() => {
    if (remoteView !== "home") return;
    // Other clients start and finish work too: re-list while the overview is
    // on screen, and keep its relative times honest.
    const timer = window.setInterval(() => {
      setRemoteNow(Date.now());
      setRemoteRefresh((value) => value + 1);
    }, REMOTE_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [remoteView]);
  useEffect(() => {
    setRemoteFolders(
      loadRemoteFolders(browserStorage("localStorage"), connection.endpoint),
    );
  }, [connection.endpoint]);
  useEffect(() => {
    if (
      !session.authenticated ||
      remoteHandoff.kind !== "valid" ||
      remoteHandoffImported.current
    )
      return;
    remoteHandoffImported.current = true;
    if (!handoffMatchesEndpoint(remoteHandoff, connection.endpoint)) {
      setRemoteError(
        t(
          "The phone link is for a different server. Browse this server's folders instead.",
        ),
      );
      return;
    }
    const storage = browserStorage("localStorage");
    for (const path of [...remoteHandoff.folders].reverse())
      rememberRemoteFolder(storage, connection.endpoint, path);
    setRemoteFolders((current) => {
      const paths = [
        ...new Set([
          ...remoteHandoff.folders,
          ...current.map((folder) => folder.path),
        ]),
      ];
      return paths.map((path) => ({
        id: path,
        name: workspaceName(path),
        path,
        lastOpenedAt: Date.now(),
      }));
    });
    const url = new URL(window.location.href);
    url.hash = "";
    window.history.replaceState(window.history.state, "", url.href);
  }, [session.authenticated, connection.endpoint, remoteHandoff, t]);
  const setRemoteViewInUrl = (next: "home" | "session" | null) => {
    setRemoteView(next);
    window.history.replaceState(
      window.history.state,
      "",
      withRemoteView(window.location.href, next !== null),
    );
  };
  // The overview hides the conversation, so a session opened from over it (the
  // drawer) has to take its place.
  const revealRemoteSession = () => {
    if (remoteView !== "home") return;
    setRemoteError(null);
    setRemoteView("session");
    if (compact) setSidebarCollapsed(true);
  };
  const openRemoteRow = async (row: RemoteRow) => {
    setRemoteError(null);
    const opened = session.opened;
    if (
      opened?.session_id === row.sessionId &&
      opened.workspace_root === row.workspaceRoot
    ) {
      setRemoteView("session");
      return;
    }
    setRemoteOpening(row.key);
    try {
      const outcome = await workspaceProduct.openSession({
        sessionId: row.sessionId,
        cwd: row.workspaceRoot,
        profileId: row.profileId,
        resolveLaunch: false,
      });
      if (outcome === "opened") setRemoteView("session");
      else setRemoteError(t("This session could not be opened. Try again."));
    } finally {
      setRemoteOpening(null);
    }
  };
  // -----------------------------------------------------------------------

  // The pairing card stays up until the connect it started settles, so a
  // paired operator is never shown a box asking for a token they already have.
  const pairingClaiming = gate.panel.pairing;
  const setPairingClaiming = gate.setPairingClaiming;
  useEffect(() => {
    if (!pairingClaiming) return;
    if (session.authenticated || session.error) setPairingClaiming(false);
  }, [
    pairingClaiming,
    setPairingClaiming,
    session.authenticated,
    session.error,
  ]);

  // A Connect pressed on the entry's connect screen while this chunk was
  // still in flight. The entry parked the draft rather than dropping it.
  useEffect(() => {
    if (pendingConnectClaimedRef.current) return;
    pendingConnectClaimedRef.current = true;
    const pending = gate.takePendingConnect();
    if (pending) session.connect(pending);
    return () => {
      // React StrictMode mounts, unmounts and remounts in development, and the
      // session's own cleanup tears this connect's socket down in between.
      // Undo the claim and hand the draft back so the remount connects it.
      // Without this the remount finds the claim already taken and the draft
      // already consumed, and `pnpm dev` never connects to anything. The shell
      // is never unmounted in production — the entry only ever arms it — so
      // there this runs only when the page itself goes away.
      pendingConnectClaimedRef.current = false;
      if (pending) gate.returnPendingConnect(pending);
    };
    // Mount only: the entry hands over at most one parked connect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // changeConnection parks this ref false while THIS mount is connecting.
    // A later shell remount — React StrictMode replays mounts in dev — is a
    // new mount: re-read the persisted autoConnect, or a remount after a
    // completed wizard drops the tab on the workspace picker with its
    // Session gone.
    if (loadAutoConnect(browserStorage("sessionStorage"))) {
      restoreConnectionRef.current = true;
    }
    // Mount only: re-arms once per mount, never after this mount connects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (restoreAttemptedRef.current) return;
    // A pairing link drives its own connect; nothing else may race it — but
    // only while that claim is in flight. Once the claimed connect settled
    // (the gate clears its claim state), a shell remount — React StrictMode
    // replays mounts in development — must restore the work instead of
    // dropping the tab on the workspace picker with its Session gone.
    const pairingClaimInFlight = pairingLink !== null && gate.panel.pairing;
    if (pairingClaimInFlight) return;
    if (!restoreConnectionRef.current) return;
    const timer = window.setTimeout(() => {
      if (restoreAttemptedRef.current) return;
      restoreAttemptedRef.current = true;
      const start = autoStartKind({
        pairingLink: pairingClaimInFlight,
        restoreConnection: restoreConnectionRef.current,
        endpoint: connection.endpoint,
        sessionId: connection.sessionId,
      });
      if (start !== "restore") return;
      if (savedLink) {
        const rememberedKey = workspaceSessionKey(
          connection.cwd,
          connection.profileId,
          connection.sessionId,
        );
        // A new link takes precedence over the tab's previous selection.
        if (savedLink.key !== rememberedKey) {
          session.connect(connection);
          return;
        }
        // The existing restore path already opens this exact reference.
        autoLinkAttempted.current = true;
      }
      session.restore(connection);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [connection, session]);

  // T-0707 (r9 F-01): the startup restore hit a Session the server no longer
  // has (its delete raced this reload). Clear the stale persisted selection
  // (so the next reload does not retry it), forget the id locally, and reload
  // the authoritative listing — the sidebar settles from the server, no
  // unknown-session banner, no resurrected row. Only Core's typed
  // `unknown_session` lands here; real errors keep their restoreRejected path.
  useEffect(() => {
    const gone = session.restoreGoneSessionId;
    if (!gone) return;
    setConnection((current) => ({ ...current, sessionId: "" }));
    setKnownSessions((current) =>
      current.filter((ref) => ref.sessionId !== gone),
    );
    forgetKnownSession(browserStorage("sessionStorage"), connection, gone);
    setCatalogRefreshNonce((nonce) => nonce + 1);
    session.clearRestoreGone();
  }, [session, connection]);

  useEffect(() => {
    if (session.authenticated) {
      setAutoConnect(browserStorage("sessionStorage"), true);
    }
  }, [session.authenticated]);

  useEffect(() => {
    if (!session.authenticated) return;
    const identityKey = `${connection.endpoint}\n${connection.token}`;
    if (
      resolvedPrincipalIdentityRef.current === identityKey &&
      durableDraftScopeRef.current !== null
    ) {
      return;
    }
    const request = new AbortController();
    principalRequestRef.current = request;
    void resolveDraftPrincipal(
      connection.endpoint,
      connection.token,
      request.signal,
    )
      .catch(() => null)
      .then((principal) => {
        if (request.signal.aborted) return;
        if (!principal) {
          if (sessionDrafts.size) setDraftSaved(false);
          return;
        }
        const migrateTabDrafts = draftPrincipalRef.current === null;
        tabRecentsAreUsersRef.current =
          migrateTabDrafts || draftPrincipalRef.current === principal;
        draftPrincipalRef.current = principal;
        resolvedPrincipalIdentityRef.current = identityKey;
        rememberDraftPrincipal(
          browserStorage("sessionStorage"),
          connection,
          principal,
        );
        const scope = durableDraftScope(connection.endpoint, principal);
        durableDraftScopeRef.current = scope;
        setDraftScope(scope);
        setDraftPrincipal(principal);
        // N78: browser-local templates share the drafts' server+user scope,
        // narrowed to the workspace (T-0882 rework): one shelf per workspace,
        // nothing copied across.
        myTemplatePrincipalRef.current = {
          endpoint: connection.endpoint,
          principal,
        };
        setSessionOrgPrincipal({
          endpoint: connection.endpoint,
          principal,
        });
        const stored = loadDurableDrafts(scope);
        if (!stored) {
          if (sessionDrafts.size) setDraftSaved(false);
          return;
        }
        const edited = new Set(pendingDraftEditsRef.current);
        const pending = sessionDrafts.snapshot();
        const key = previousActiveSessionKeyRef.current;
        const existing = new Map(stored);
        sessionDrafts.clear();
        let saved = true;
        // Stored drafts enter first so a fresh edit is always the newest
        // entry: at capacity the oldest stored draft is evicted, never the
        // text the user is typing right now. Re-entering stored drafts must
        // not delete their durable copies — an overflowing scope (another
        // tab's drafts) stays readable until a real save evicts from it.
        suppressDurableEvictionRef.current = true;
        try {
          for (const [key, text] of stored) {
            if (!edited.has(key)) sessionDrafts.set(key, text);
          }
        } finally {
          suppressDurableEvictionRef.current = false;
        }
        for (const [key, text] of pending) {
          if (edited.has(key) || (migrateTabDrafts && !existing.has(key))) {
            sessionDrafts.set(key, text);
            if (saveDurableDraft(scope, key, text)) {
              pendingDraftEditsRef.current.delete(key);
            } else {
              pendingDraftEditsRef.current.add(key);
              saved = false;
            }
          }
        }
        // An input cleared while identity was loading must also stay cleared.
        for (const editedKey of edited) {
          if (pending.some(([pendingKey]) => pendingKey === editedKey))
            continue;
          if (editedKey === key && draftRef.current) {
            saved = false;
            continue;
          }
          sessionDrafts.set(editedKey, "");
          if (saveDurableDraft(scope, editedKey, "")) {
            pendingDraftEditsRef.current.delete(editedKey);
          } else saved = false;
        }
        if (key && !edited.has(key)) {
          const restored = sessionDrafts.get(key) ?? existing.get(key) ?? "";
          draftRef.current = restored;
          updateDraft(restored);
          setDraftRetained(sessionDrafts.set(key, restored));
        }
        if (key && edited.has(key)) {
          const retained =
            sessionDrafts.get(key) === (draftRef.current || undefined);
          setDraftRetained(retained);
          if (!retained) saved = false;
        }
        setDraftSaved(saved);
        if (saved) {
          saveComposerDrafts(browserStorage("sessionStorage"), connection, []);
        }
      });
    return () => request.abort();
  }, [
    session.authenticated,
    protocol.authorityKey,
    connection.endpoint,
    connection.token,
  ]);

  useEffect(() => {
    if (!session.authenticated || !session.restoreRejected) return;
    if (
      savedLink?.key ===
      workspaceSessionKey(
        connection.cwd,
        connection.profileId,
        connection.sessionId,
      )
    ) {
      setSavedLink(null);
      const url = new URL(window.location.href);
      url.searchParams.delete("s");
      window.history.replaceState(null, "", url);
    }
    setConnection((current) =>
      current.cwd || current.profileId
        ? {
            ...current,
            sessionId: initialConnection.sessionId,
            profileId: "",
            cwd: "",
          }
        : current,
    );
  }, [session.authenticated, session.restoreRejected]);

  useEffect(() => {
    const opened = session.opened;
    if (!session.connected || !opened) return;
    setConnection((current) => {
      const next = {
        ...current,
        sessionId: opened.session_id,
        profileId: opened.active_profile_id ?? current.profileId,
        cwd: opened.workspace_root ?? current.cwd,
      };
      return next.sessionId === current.sessionId &&
        next.profileId === current.profileId &&
        next.cwd === current.cwd
        ? current
        : next;
    });
  }, [session.connected, session.opened]);

  useEffect(() => {
    if (
      settingsSection === "models" &&
      !models.state.available &&
      !models.management.available
    ) {
      setSettingsSection("general");
    }
  }, [models.management.available, models.state.available, settingsSection]);

  useEffect(() => {
    // v1 persisted session ids/titles in localStorage. Remove that data rather
    // than migrating it into the product: Core is the session authority.
    clearRecentWorkspaces(browserStorage("localStorage"), connection.endpoint);
  }, [connection.endpoint]);

  useEffect(() => {
    const opened = session.opened;
    const path = opened?.workspace_root?.trim();
    if (!session.connected || !opened || !path) return;
    // A chat's own folder is not a project workspace (two-modes flag).
    // N83: every open counts as use, so the recent list orders by real use;
    // once per session opened, not on every update of it.
    const touched = `${recentsNamespace}\n${path}\n${opened.session_id}`;
    if (
      !(twoModes && opened.work_mode === "chat") &&
      touchedRecentRef.current !== touched
    ) {
      touchedRecentRef.current = touched;
      changeRecents((storage, namespace) =>
        touchWorkspace(
          storage,
          namespace,
          path,
          opened.active_profile_id ?? "",
        ),
      );
    }
    setKnownSessions(
      rememberKnownSession(
        browserStorage("sessionStorage"),
        connection,
        opened,
      ),
    );
  }, [
    changeRecents,
    recentsNamespace,
    connection.endpoint,
    connection.token,
    session.connected,
    session.opened,
    twoModes,
  ]);

  // Alt+A "show approval" (reference-TUI keymap.rs:1). The interaction ledger
  // already holds the OLDEST pending approval of the active Session and
  // ApprovalPanel mounts it, so this only REVEALS that surface; with nothing
  // pending it is a no-op that announces through the live region below.
  // Ctrl+R is the browser's own reload and is deliberately NOT bound
  // (see KEYBOARD_PARITY_SHORTCUTS).
  const [approvalShortcutHint, setApprovalShortcutHint] = useState<
    string | null
  >(null);
  useEffect(() => {
    const onShowApprovalKeyDown = (event: KeyboardEvent) => {
      if (matchKeyboardParityShortcut(event)?.id !== "show-approval") return;
      const dialog = document.querySelector<HTMLElement>(
        '[aria-labelledby="approval-title"]',
      );
      // §8: never steal a chord a text control or dialog owns. The APPROVAL
      // surface is this chord's own target, so focus already inside it is not
      // a steal — re-revealing it is exactly what Alt+A is for (TUI parity).
      // The text half still holds, even within that surface.
      if (shortcutTargetIsTextInput(event.target)) return;
      const insideApproval =
        dialog !== null &&
        event.target instanceof Node &&
        dialog.contains(event.target);
      if (!insideApproval && shortcutTargetSuppressed(event.target)) return;
      event.preventDefault();
      if (!dialog) {
        setApprovalShortcutHint(t("No approval is waiting in this Session."));
        return;
      }
      setApprovalShortcutHint(null);
      document.getElementById("approval-title")?.focus();
    };
    window.addEventListener("keydown", onShowApprovalKeyDown);
    return () => window.removeEventListener("keydown", onShowApprovalKeyDown);
  }, [t]);

  // Alt+P toggles the PeerDock fold (reference-TUI event_loop.rs:1544-1551,
  // `peer_dock_collapsed`). The TUI's Ctrl+L alias is deliberately DROPPED:
  // Ctrl+L focuses the browser's own location bar on Chromium/Firefox/Safari,
  // so it would be UA-swallowed. Like show-approval, the matcher requires Alt
  // Cmd/Ctrl+K opens the search palette (N86); "/" in the composer still
  // lists the commands.
  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      // §8 suppression exists to keep SINGLE-key shortcuts (like `?`)
      // out of text controls. Ctrl/Meta chords type nothing, so they are
      // welcome inside text controls (the composer is the default focus
      // after opening a session) — but they must never yank focus or state
      // out of a modal dialog, and a held chord must not auto-repeat a
      // toggle. Search is additionally session-scoped: with no open
      // session there is nothing to attach the bar to.
      const inDialog =
        event.target instanceof Element &&
        event.target.closest('[role="dialog"]') !== null;
      const isTextInput = shortcutTargetIsTextInput(event.target);
      if (inDialog) return;
      if (!event.metaKey && !event.ctrlKey && isTextInput) return;
      if (event.repeat && (event.metaKey || event.ctrlKey)) return;
      if (
        isAppWindow() &&
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        !event.isComposing &&
        event.key === ","
      ) {
        event.preventDefault();
        setSettingsSection("general");
        setSettingsOpen(true);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        openSearchPalette(() => setPaletteOpen(true));
      }
      if ((event.metaKey || event.ctrlKey) && event.key === "f") {
        event.preventDefault();
        if (!sessionOpenForShortcuts) return;
        // N93: search whatever tab is open — Code timelines and Chat alike.
        setSearchOpen(true);
      }
      // `?` (Shift+/) opens the shortcuts help — only outside text
      // inputs and dialogs, matching the sibling handlers' §8 rule.
      if (event.key === "?" && !event.metaKey && !event.ctrlKey) {
        if (shortcutTargetSuppressed(event.target)) return;
        event.preventDefault();
        setShortcutHelpOpen(true);
      }
    };
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionOpenForShortcuts]);

  const [permissionRetryBusyTurnId, setPermissionRetryBusyTurnId] = useState<
    string | null
  >(null);
  const [readOnlyNoticeDismissed, setReadOnlyNoticeDismissed] = useState<
    string | null
  >(null);
  const [readOnlyNoticeError, setReadOnlyNoticeError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  function openHistory(mode: HistoryMode, editMessage?: EditMessage) {
    const authorityKey = protocol.authorityKey;
    void protocol
      .historyBinding(
        (scope, text) => {
          const key = workspaceSessionKey(
            scope.workspaceRoot,
            scope.profileId,
            scope.sessionId,
          );
          if (previousActiveSessionKeyRef.current === key) {
            if (draftRef.current.trim()) return false;
            draftRef.current = text;
            setDraft(text);
          } else {
            const scope = durableDraftScopeRef.current;
            const existing =
              sessionDrafts.get(key) ??
              (scope && !pendingDraftEditsRef.current.has(key)
                ? loadDurableDrafts(scope)?.find(
                    ([storedKey]) => storedKey === key,
                  )?.[1]
                : undefined);
            if (existing?.trim()) return false;
            if (!sessionDrafts.set(key, text)) return false;
            pendingDraftEditsRef.current.add(key);
            setDraftSaved(persistDraft(key, text));
          }
          return true;
        },
        (opened, origin) => {
          setKnownSessions(
            rememberKnownSession(
              browserStorage("sessionStorage"),
              connection,
              opened,
              Date.now(),
              origin,
            ),
          );
        },
      )
      .then((binding) => {
        if (
          protocolAuthorityRef.current === authorityKey &&
          binding.isCurrent()
        )
          setHistoryView({
            binding,
            mode,
            authorityKey,
            ...(editMessage ? { editMessage } : {}),
          });
      })
      .catch((error: unknown) => {
        conversation.setTimeline((current) =>
          addSystemMessage(
            current,
            `history-unavailable:${randomUUID()}`,
            t("History unavailable"),
            bindingFailureBody(
              error,
              "The Session authority changed. Reopen history from its current connection.",
              t,
            ),
            "error",
            failureFacts(error),
          ),
        );
      });
  }
  const editHistoryRef = useRef(openHistory);
  editHistoryRef.current = openHistory;
  const editUserMessage = useCallback(
    (entry: EditMessage) => editHistoryRef.current("rewind", entry),
    [],
  );
  const managedChat = session.opened?.work_mode === "chat";
  const forkHistoryAvailable =
    Boolean(session.opened) &&
    !managedChat &&
    supportsMethod(session.capabilities, CORE_UI_METHODS.SESSION_FORK) &&
    supportsMethod(session.capabilities, CORE_UI_METHODS.SESSION_OPEN) &&
    supportsMethod(session.capabilities, CORE_UI_METHODS.SESSION_HYDRATE);
  const editHistoryAvailable =
    forkHistoryAvailable &&
    supportsMethod(session.capabilities, CORE_UI_METHODS.SESSION_ROLLBACK);
  const latestRecoveryTimeline = useRef(conversation.timeline);
  latestRecoveryTimeline.current = conversation.timeline;
  const selectedDraftSkills = draftSkills(draft);
  const strictSkillConflict =
    notebook.active &&
    notebook.groundingMode === "strict_sources" &&
    selectedDraftSkills.length > 0;
  const latestSubmit = useRef<typeof submit>(null);
  const submit = async (
    override?: string | RecoveryPrompt | { held: HeldMessage },
    options: PromptSubmissionOptions = {},
  ): Promise<void> => {
    if (teamReviewer || (override === undefined && strictSkillConflict)) return;
    const held =
      typeof override === "object" && "held" in override ? override.held : null;
    const recovery =
      typeof override === "object" && !("held" in override) ? override : null;
    if (recovery && !canRecoverTurn) return;
    const text = (
      typeof override === "string"
        ? override
        : (held?.text ?? recovery?.text ?? draftRef.current)
    ).trim();
    // T-0753: a command picked from the Ctrl+K palette runs with an override,
    // while the composer may hold unrelated text. Only the draft that IS the
    // command (typed `/…`, or the prompt path) is consumed by dispatching it;
    // a plain-text draft survives fork/rewind and any other palette command.
    const consumesDraft =
      !held &&
      (override === undefined || draftRef.current.trimStart().startsWith("/"));
    const attachedFiles = held
      ? []
      : (conversation.attachments?.getSnapshot().entries ?? []);
    if (!text) {
      if (attachedFiles.length)
        noteAttachment(t("Tell Octos what to do with the attached files."));
      return;
    }
    if (offlineHold && options.expectedSteerTurn) return;
    if (offlineHold && override === undefined) {
      holdComposerDraft(text, attachedFiles);
      return;
    }
    const opened = session.opened;
    if (
      !session.connected ||
      !opened ||
      !activeSessionKey ||
      !text ||
      tabLock.state.kind === "held-elsewhere" ||
      mutationLeases.current!.held(profileMutationScope) ||
      workspaceProduct.transitioning
    )
      return;

    const intent = resolveComposerIntent(
      text,
      opened.capabilities,
      conversation.dispatchingTurnId
        ? null
        : (conversation.queue.active?.turnId ?? null),
    );
    if (
      intent.kind === "empty-command" ||
      ((recovery || held) && intent.kind !== "prompt")
    )
      return;
    if (
      permissionDefaultGate &&
      (intent.kind === "prompt" || intent.kind === "native-review")
    )
      return;
    if (intent.kind === "prompt" && conversation.turnRecovery) return;
    if (
      intent.kind === "prompt" &&
      attachedFiles.some((file) => file.status !== "ready")
    ) {
      noteAttachment(
        t(
          "Some files aren't uploaded yet. Wait for them, or retry or remove them, then send.",
        ),
        { untilUploaded: true },
      );
      return;
    }
    if (intent.kind === "prompt" && !codingCapabilities.turnStartAvailable)
      return;
    if (
      intent.kind === "prompt" &&
      shouldEnforceTemplateReadOnly({
        templateAccess: appliedTemplate?.access,
        currentMode: currentPermission?.mode,
        pendingDefaultMode:
          permissionDefaultGate?.mode ??
          pendingPermissionDefaultRef.current?.defaults.permissionMode,
        permissionOverridden: Boolean(
          templateNotice?.kind === "applied" &&
          templateNotice.sessionKey === activeSessionKey &&
          templateNotice.permissionOverridden,
        ),
        userManuallySelectedPermission:
          manualPermissionSessionsRef.current.has(activeSessionKey),
      })
    ) {
      const confirmed = await ensureTemplateReadOnly(
        appliedTemplate!,
        activeSessionKey,
      );
      if (!confirmed) {
        if (activeSessionKeyRef.current === activeSessionKey) {
          setCommandError(readOnlyPermissionError());
        }
        return;
      }
      // Another submit may have consumed the draft while both awaited SET.
      if (draftRef.current.trim() !== text) return;
    }
    if (
      intent.kind === "prompt" &&
      appliedTemplate?.access === "write" &&
      currentPermission?.mode === "read_only"
    ) {
      setCommandError(
        t("This template needs write permission. Switch before sending."),
      );
      return;
    }
    // T-0666: nothing that can start model work runs while this Session's
    // permission change is unconfirmed; the draft stays and the composer
    // notice says why. Read live: the template branch above may have awaited
    // its own receipt.
    if (
      safety.permissionHeld(opened.session_id) &&
      (intent.kind === "prompt" || intent.kind === "native-review")
    )
      return;
    if (intent.kind === "prompt") {
      const research = override === undefined && notebook.composingResearch;
      let accepted: boolean;
      if (held) {
        accepted = dispatchHeld(held);
      } else if (recovery) {
        accepted = conversation.redoRequest(intent.text, recovery.media);
      } else if (research) {
        const plan = planNotebookGeneration(
          { kind: "deep_research", prompt: intent.text },
          {
            language: preferences.language,
            currentGroundingMode: notebook.groundingMode,
            selectedSourceIds: notebook.selectedSourceIds,
          },
        );
        if (plan.kind !== "submit_chat_turn") return;
        notebookTurnSelectionRef.current = {
          sessionId: opened.session_id,
          selection: {
            groundingMode: plan.groundingMode,
            sourceIds: notebook.selectedSourceIds,
          },
        };
        accepted = conversation.enqueuePrompt(
          plan.prompt,
          studioNoteSubmissionOptions(plan.autoSaveNote, plan.queueOnly),
        );
        if (accepted) notebook.setGroundingMode(plan.groundingMode);
      } else {
        accepted = conversation.enqueuePrompt(intent.text, options);
      }
      if (!accepted) return;
      noteAttachment(null);
    }

    if (appliedTemplate && !held) {
      setTemplateNotice(null);
      templatePermissionOriginRef.current = null;
      templatePermissionRequestRef.current = null;
      setTemplatePermission(null);
    }
    if (consumesDraft) {
      draftRef.current = "";
      setDraft("");
    }
    setCommandError(null);

    // Capture the originating timeline and immutable projection before loading
    // optional report formatting. It never submits work or rebinds to selection.
    const showLocalReport = (report: LocalReport) => {
      const append = conversation.setTimeline;
      const id = `${report.kind}:${randomUUID()}`;
      void import("../features/commands/local-report.ts")
        .then(({ localCommandReport }) => {
          const message = localCommandReport(report, t);
          append((current) =>
            addSystemMessage(
              current,
              id,
              message.title,
              message.body,
              message.error ? "error" : "info",
              message.failure,
            ),
          );
        })
        .catch((error: unknown) => {
          // A failed local-command chunk must NEVER fall through to model
          // dispatch, and the operator must get their text back: the command
          // was consumed from the composer but never completed.
          if (!draftRef.current) {
            draftRef.current = text;
            setDraft(text);
          }
          setCommandError(
            t(
              "The command could not be loaded, so nothing was sent. Try it again; if OctoSpace was just updated, reload the page.",
            ),
          );
          append((current) =>
            addSystemMessage(
              current,
              id,
              t("Command display unavailable"),
              t("Nothing was sent to the model. Retry the local command."),
              "error",
              failureFacts(error),
            ),
          );
        });
    };

    switch (intent.kind) {
      case "prompt":
        jumpToLatest();
        return;
      case "theme":
      case "language":
        setSettingsSection("general");
        setSettingsOpen(true);
        return;
      case "set-language":
        preferences.setLanguage(intent.value);
        return;
      case "vim-mode":
        preferences.setVimMode(!preferences.vimMode);
        return;
      case "save-config":
        showLocalReport({ kind: "save-config", saved: preferences.save() });
        setSettingsSection("general");
        setSettingsOpen(true);
        return;
      case "set-steer":
        conversation.setSteeringEnabled(intent.value);
        return;
      case "cost":
      case "approval-scopes":
        setSettingsSection("general");
        setSettingsOpen(true);
        return;
      case "resume": {
        const authorityKey = protocol.authorityKey;
        void protocol
          .resumeBinding()
          .then((binding) => {
            if (
              protocolAuthorityRef.current === authorityKey &&
              binding.isCurrent()
            )
              setResumeView({ binding, query: intent.query, authorityKey });
          })
          .catch((error: unknown) => {
            conversation.setTimeline((current) =>
              addSystemMessage(
                current,
                `resume:${randomUUID()}`,
                t("History browsing unavailable"),
                bindingFailureBody(
                  error,
                  "The Session authority changed. Reopen the history picker.",
                  t,
                ),
                "error",
                failureFacts(error),
              ),
            );
          });
        return;
      }
      case "interrupt":
        void conversation.interrupt();
        return;
      case "context":
        setContextOpen(true);
        return;
      case "thinking":
        setReasoningOpen(true);
        return;
      case "set-thinking":
        conversation.setReasoningEffort(intent.value);
        return;
      case "attach":
        openAttachmentPicker();
        return;
      case "undo":
      case "rewind":
      case "fork": {
        openHistory(intent.kind);
        return;
      }
      case "native-review": {
        const authorityKey = protocol.authorityKey;
        void protocol
          .reviewBinding()
          .then((binding) => {
            if (
              protocolAuthorityRef.current === authorityKey &&
              binding.isCurrent()
            )
              setNativeReview({ binding, authorityKey, prompt: intent.prompt });
          })
          .catch((error: unknown) =>
            conversation.setTimeline((current) =>
              addSystemMessage(
                current,
                `review-unavailable:${randomUUID()}`,
                t("Review unavailable"),
                bindingFailureBody(
                  error,
                  "The Session authority changed. Reopen native review from its current connection.",
                  t,
                ),
                "error",
                failureFacts(error),
              ),
            ),
          );
        return;
      }
      case "skills":
        setProfileExtensionsMode(intent.kind);
        return;
      case "tools":
      case "mcp":
        setInventoryMode(intent.kind);
        return;
      case "models":
        setSettingsSection("models");
        setSettingsOpen(true);
        return;
      case "sessions":
        setSidebarCollapsed(false);
        setSessionSearchRequest((current) => current + 1);
        return;
      case "help": {
        const available = commandSuggestions("/", opened.capabilities);
        showLocalReport({ kind: "help", commands: available });
        return;
      }
      case "process-status":
        showLocalReport({
          kind: "process-status",
          turn: conversation.queue.active?.turnId ?? null,
          pending: conversation.queue.pending.length,
        });
        return;
      case "status": {
        const profileDefault = models.state.models.find(
          (model) => model.selected,
        );
        const currentPermission = safety.permission.result?.current;
        showLocalReport({
          kind: "status",
          workspace: opened.workspace_root ?? undefined,
          sessionModel: opened.model,
          route: profileDefault?.route_label,
          profileDefault: profileDefault?.title ?? profileDefault?.model,
          permission: currentPermission
            ? {
                mode: currentPermission.mode,
                network: currentPermission.network,
              }
            : null,
          working: Boolean(conversation.queue.active),
        });
        return;
      }
      case "copy": {
        const lastReply = conversation.timeline.findLast(
          (entry) => entry.kind === "assistant" && entry.body,
        );
        if (!lastReply) {
          showLocalReport({ kind: "copy", outcome: "empty" });
          return;
        }
        try {
          void navigator.clipboard
            .writeText(lastReply.body)
            .then(() => showLocalReport({ kind: "copy", outcome: "copied" }))
            .catch((reason: unknown) =>
              showLocalReport({
                kind: "copy",
                outcome: "failed",
                reason: errorMessage(reason),
              }),
            );
        } catch {
          showLocalReport({ kind: "copy", outcome: "failed" });
        }
        return;
      }
      case "local-shell-unavailable":
      case "unsupported-command":
        showLocalReport(intent);
        return;
      default:
        return assertNever(intent, "composer intent");
    }
  };

  latestSubmit.current = submit;

  const switchToWriteAndContinue = async (denial: ReadOnlyDenial) => {
    if (permissionRetryBusyTurnId || !safety.permission.editable) return;
    const client = protocol.client;
    const opened = session.opened;
    const option = writeOption;
    if (!client || !opened || !option) return;
    const retryKey = activeSessionKey;
    const noticeKey = `${opened.session_id}:${denial.turnId}`;
    const ownerIsCurrent = () =>
      activeSessionClientRef.current === client &&
      openedSessionIdRef.current === opened.session_id &&
      activeSessionKeyRef.current === retryKey;
    setPermissionRetryBusyTurnId(denial.turnId);
    setReadOnlyNoticeError(null);
    try {
      // Through the Session's dispatch gate: nothing else starts until the
      // receipt is verified and read back (T-0666).
      const confirmed = await safety.gatePermissionSet(
        client,
        opened.session_id,
        async () => {
          const result = await client.setPermissionProfile({
            session_id: opened.session_id,
            update: { mode: "workspace_write", network: option.network },
          });
          if (
            !result.applied ||
            result.session_id !== opened.session_id ||
            result.current.mode !== "workspace_write" ||
            result.current.network !== option.network
          ) {
            throw new Error(
              t("The server did not apply workspace write permission."),
            );
          }
        },
      );
      if (!ownerIsCurrent()) return;
      if (!confirmed) throw new Error(permissionUnconfirmedError());
      // Queued, not steered: a steer would feed the running response, which
      // keeps its read-only access. Stopping it starts the queued request.
      if (!conversation.redoRequest(denial.prompt, denial.media)) {
        throw new Error(
          t("Switched to write, but your request could not be sent again."),
        );
      }
      await conversation.sendPendingNow();
      if (ownerIsCurrent()) composerRef.current?.focus();
    } catch (reason) {
      setReadOnlyNoticeError({
        key: noticeKey,
        message: errorMessage(reason),
      });
    } finally {
      setPermissionRetryBusyTurnId(null);
    }
  };

  const activeTurnId = conversation.queue.active?.turnId ?? null;
  // 美-9: the steering note only matters mid-turn with a draft; the
  // inconclusive latch carries an action, so it stays up on its own.
  const steerDraft = Boolean(activeTurnId && draft.trim());
  const turnStarting = Boolean(
    activeTurnId && conversation.dispatchingTurnId === activeTurnId,
  );
  const activityLabel = timelineActivity(conversation.timeline, activeTurnId);
  const activeTurnWaitRef = useRef<{
    turnId: string;
    startedAtMs: number;
    lastActivityAtMs: number;
    hasProgress: boolean;
    lastSig: string;
  } | null>(null);
  const [waitNow, setWaitNow] = useState(() => Date.now());
  if (activeTurnId) {
    const lastEntry = conversation.timeline.at(-1);
    const sig = `${conversation.timeline.length}:${lastEntry?.id ?? ""}:${lastEntry?.body.length ?? 0}:${lastEntry?.status ?? ""}:${activityLabel ?? ""}`;
    const turnStartedAtMs = conversation.timeline.find(
      (entry) =>
        entry.turnId === activeTurnId && entry.turnStartedAtMs !== undefined,
    )?.turnStartedAtMs;
    const hasObservedTurnActivity = conversation.timeline.some(
      (entry) =>
        entry.turnId === activeTurnId &&
        (entry.kind === "tool" ||
          entry.kind === "reasoning" ||
          entry.kind === "assistant" ||
          entry.turnHasModelActivity === true),
    );
    if (activeTurnWaitRef.current?.turnId !== activeTurnId) {
      const now = Date.now();
      activeTurnWaitRef.current = {
        turnId: activeTurnId,
        startedAtMs:
          turnStartedAtMs !== undefined && turnStartedAtMs <= now
            ? turnStartedAtMs
            : now,
        lastActivityAtMs: now,
        hasProgress: hasObservedTurnActivity,
        lastSig: sig,
      };
    } else {
      if (
        turnStartedAtMs !== undefined &&
        turnStartedAtMs < activeTurnWaitRef.current.startedAtMs
      ) {
        activeTurnWaitRef.current.startedAtMs = turnStartedAtMs;
      }
      if (hasObservedTurnActivity && !activeTurnWaitRef.current.hasProgress) {
        activeTurnWaitRef.current.hasProgress = true;
      }
      if (activeTurnWaitRef.current.lastSig !== sig) {
        activeTurnWaitRef.current.lastSig = sig;
        activeTurnWaitRef.current.lastActivityAtMs = Date.now();
        activeTurnWaitRef.current.hasProgress = true;
      }
    }
  } else activeTurnWaitRef.current = null;
  useEffect(() => {
    if (!activeTurnId) return;
    const timer = window.setInterval(() => setWaitNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [activeTurnId]);
  const longWait = activityLabel
    ? waitingFeedback({
        activityLabel,
        turnStarting,
        elapsedMs: activeTurnWaitRef.current
          ? waitNow - activeTurnWaitRef.current.startedAtMs
          : 0,
        silentMs: activeTurnWaitRef.current
          ? waitNow - activeTurnWaitRef.current.lastActivityAtMs
          : 0,
        hasProgress: activeTurnWaitRef.current?.hasProgress ?? false,
      })
    : null;
  const localizedActivityLabel = activityLabel
    ? activityLabel.startsWith("Running ") && activityLabel.endsWith("…")
      ? t("Running {value0}…", {
          value0: activityLabel.slice("Running ".length, -1),
        })
      : t(activityLabel)
    : null;
  const waitDuration = longWait
    ? longWait.elapsedSeconds >= 60
      ? t("{value0}m {value1}s", {
          value0: Math.floor(longWait.elapsedSeconds / 60),
          value1: longWait.elapsedSeconds % 60,
        })
      : t("{value0}s", { value0: longWait.elapsedSeconds })
    : "";
  const hasUnfinishedWork = Boolean(
    activeTurnId ||
    conversation.queue.pending.length ||
    workspaceProduct.backgroundTurns.some(
      (turn) => turn.state === "running" || turn.state === "waiting",
    ),
  );
  useEffect(() => {
    if (!hasUnfinishedWork && draftSaved && !cleanupFailed) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasUnfinishedWork, draftSaved, cleanupFailed]);
  const navigationPending = workspaceProduct.pendingNavigation;
  const suggestedCommands =
    commandPaletteDismissed || navigationPending
      ? []
      : commandSuggestions(draft, session.opened?.capabilities);
  const chooseCommand = (command: WebCommandSpec) => {
    submit(`/${command.name}`);
  };
  // A server-accepted turn may keep running on its owner socket while this
  // tab focuses another Session. Browser-local queued prompts cannot: they
  // still belong to the current controller and therefore block navigation.
  const draftCapacityBlocked = !draftRetained && draft.length > 0;
  const navigationBlocked =
    workspaceProduct.transitioning || draftCapacityBlocked;
  const runtimeMutationBlocked = Boolean(
    profileMutationBusy ||
    conversation.queue.active ||
    conversation.queue.pending.length ||
    workspaceProduct.transitioning,
  );
  const activeWorkspacePath =
    session.opened?.workspace_root?.trim() ||
    workspaceProduct.launch.cwd?.trim() ||
    "";
  // A team workspace shows its name; its folder on the server stays hidden.
  const activeSharedWorkspace = sharedWorkspaceFor(
    sharedByRoot,
    activeWorkspacePath,
  );
  const activeWorkspaceName =
    activeSharedWorkspace?.label ?? workspaceName(activeWorkspacePath);
  const activeConversationTitle =
    session.opened && !revokedActiveSession
      ? visibleCatalog
          .get(activeWorkspacePath)
          ?.sessions.find(
            (row) =>
              row.sessionId === session.opened?.session_id &&
              row.profileId === settingsProfileId,
          )
          ?.title?.trim()
      : undefined;
  // 0555: during a history mutation (fork receipt) `session.opened` can be
  // transiently absent; the sidebar selection key must survive that window
  // ("Your selection was not changed") instead of unselecting every row.
  const activeSessionKey = resolveActiveSessionKey(
    session.opened,
    activeWorkspacePath,
    previousActiveSessionKeyRef.current,
    historyView !== null,
  );
  const [timelineFolds, setTimelineFolds] = useTimelineFolds(
    connection.endpoint,
    activeSessionKey,
  );
  const activeSessionKeyRef = useRef(activeSessionKey);
  const activeSessionClientRef = useRef(protocol.client);
  const openedSessionIdRef = useRef(session.opened?.session_id);
  activeSessionKeyRef.current = activeSessionKey;
  activeSessionClientRef.current = protocol.client;
  openedSessionIdRef.current = session.opened?.session_id;
  // The open Session's own mode (server `work_mode`; absent reads as Code).
  const openedMode: WorkMode =
    chatAvailable && session.opened?.work_mode === "chat" ? "chat" : "code";
  const mode: WorkMode | undefined = twoModes
    ? chatAvailable
      ? workMode
      : "code"
    : undefined;
  // A different Session opening (a row, a link, a reload, a notification)
  // brings its own mode; switching modes alone never reopens anything.
  const modeSessionId = session.opened?.session_id;
  useEffect(() => {
    if (modeSessionId) setWorkMode(openedMode);
  }, [modeSessionId, openedMode]);
  useEffect(() => {
    if (!modeSessionId || !activeSessionKey) return;
    setModeSelectionState((current) => ({
      endpoint: connection.endpoint,
      ...rememberSelection(
        current.endpoint === connection.endpoint ? current : NO_SELECTIONS,
        openedMode,
        activeSessionKey,
      ),
    }));
  }, [modeSessionId, openedMode, activeSessionKey, connection.endpoint]);
  const chatKeys = useMemo(
    () =>
      new Set(
        [
          ...chatSessions,
          ...knownSessions.filter((ref) => ref.workMode === "chat"),
        ].map((ref) =>
          workspaceSessionKey(ref.workspaceRoot, ref.profileId, ref.sessionId),
        ),
      ),
    [chatSessions, knownSessions],
  );
  // A mode with no Session of its own on screen shows its home instead; the
  // other mode's Session stays open behind it.
  const modeHomeActive =
    mode !== undefined &&
    productRoute === null &&
    remoteView !== "home" &&
    (mode === "chat"
      ? openedMode !== "chat"
      : Boolean(session.opened) && openedMode === "chat");
  // A chat on screen reads as one (T-D): no folder, read-only with no
  // network, steps folded into Activity, and a panel with only Outputs.
  const chatOnScreen = mode === "chat" && openedMode === "chat";
  // The sidebar's name for the same chat: the server's title, else its first
  // prompt.
  const chatTitle =
    chatSessions.find((row) => row.sessionId === session.opened?.session_id)
      ?.title ??
    (chatPrompt ? sessionTitleFromPrompt(chatPrompt) : t("New chat"));
  const newChatAvailable =
    chatAvailable &&
    codingCapabilities.sessionCreationAvailable &&
    supportsMethod(session.capabilities, CHAT_CREATE_METHOD);
  // Code's templates on a server with chats; office and general work is
  // what Chat is for (proposal §3).
  const templateCatalog = chatOnScreen
    ? CHAT_TEMPLATES
    : chatAvailable
      ? TASK_TEMPLATES.filter((template) => template.category === "code")
      : TASK_TEMPLATES;
  const openingSession = workspaceProduct.openingSession;
  const tabLock = useTabSessionLock(
    activeSessionKey
      ? JSON.stringify([connection.endpoint, activeSessionKey])
      : null,
  );

  // N79: while the open session waits for Octos to come back, the composer
  // keeps working and Send holds the message here. Held messages share the
  // drafts' server-and-user scope; only the user's Send dispatches one.
  const offlineHold =
    !session.connected &&
    Boolean(session.opened) &&
    !session.closed &&
    session.recovery.phase !== "healthy";
  const heldStorageScope = draftScope ? heldScope(draftScope) : null;
  /** Only what this browser refused to store; storage is the shared copy. */
  const heldMemoryRef = useRef(new Map<string, HeldMessage[]>());
  const [heldStored, setHeldStored] = useState(true);
  const [heldRevision, setHeldRevision] = useState(0);
  const readHeld = (key: string) =>
    heldMemoryRef.current.get(key) ??
    (heldStorageScope ? loadHeldMessages(heldStorageScope, key) : []);
  const writeHeld = (key: string, messages: HeldMessage[]) => {
    const stored =
      heldStorageScope !== null &&
      saveHeldMessages(heldStorageScope, key, messages);
    if (stored) heldMemoryRef.current.delete(key);
    else heldMemoryRef.current.set(key, messages);
    setHeldStored(stored);
    setHeldRevision((value) => value + 1);
  };
  const heldMessages = useMemo(
    () =>
      activeSessionKey
        ? (heldMemoryRef.current.get(activeSessionKey) ??
          (heldStorageScope
            ? loadHeldMessages(heldStorageScope, activeSessionKey)
            : []))
        : [],
    [activeSessionKey, heldStorageScope, heldRevision],
  );
  useEffect(() => {
    if (!heldStorageScope) return;
    // Another tab sent, edited or discarded one of them.
    const changed = (event: StorageEvent) => {
      if (event.key?.startsWith(heldStorageScope))
        setHeldRevision((value) => value + 1);
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [heldStorageScope]);
  const holdMessage = (
    key: string,
    message: Pick<HeldMessage, "text" | "media" | "uncertain">,
  ) =>
    writeHeld(key, [
      ...readHeld(key),
      { id: randomUUID(), heldAt: Date.now(), ...message },
    ]);
  /** Send with Octos unreachable: keep the text and uploaded files, send nothing. */
  const holdComposerDraft = (
    text: string,
    files: readonly { status: string }[],
  ) => {
    const opened = session.opened;
    if (!opened || !activeSessionKey || tabLock.state.kind === "held-elsewhere")
      return;
    if (
      resolveComposerIntent(text, opened.capabilities, null).kind !== "prompt"
    ) {
      setCommandError(
        t("Commands need Octos. Run it again after it reconnects."),
      );
      return;
    }
    let media: HeldMessage["media"];
    if (files.length) {
      const attachments = conversation.attachments;
      try {
        if (!attachments || files.some((file) => file.status !== "ready"))
          throw new Error("not uploaded");
        media = attachments.takeForTurn(attachments.scope);
      } catch {
        noteAttachment(
          t(
            "Some files aren't uploaded yet. Wait for them, or retry or remove them, then send.",
          ),
          { untilUploaded: true },
        );
        return;
      }
    }
    holdMessage(activeSessionKey, {
      text: notebook.composingResearch ? researchRequest(text) : text,
      ...(media ? { media } : {}),
    });
    if (notebook.composingResearch) notebook.setGroundingMode("hybrid");
    noteAttachment(null);
    setCommandError(null);
    draftRef.current = "";
    setDraft("");
  };
  /** Back into an empty message box, files included; the held copy goes. */
  const editHeld = async (message: HeldMessage) => {
    const key = activeSessionKey;
    if (!key || draftRef.current.trim()) return;
    if (message.media?.length) {
      const store =
        conversation.attachments ?? (await conversation.prepareAttachments());
      let restored = false;
      try {
        restored = store?.restoreUploaded(message.media) ?? false;
      } catch {
        restored = false;
      }
      if (!restored) {
        noteAttachment(
          t(
            "Its files can't go back into the message box now. Send it, or edit it after Octos reconnects.",
          ),
        );
        return;
      }
    }
    if (activeSessionKeyRef.current !== key || draftRef.current.trim()) return;
    writeHeld(
      key,
      readHeld(key).filter((entry) => entry.id !== message.id),
    );
    draftRef.current = message.text;
    setDraft(message.text);
    composerRef.current?.focus();
  };
  const discardHeld = (message: HeldMessage) => {
    if (!activeSessionKey) return;
    writeHeld(
      activeSessionKey,
      readHeld(activeSessionKey).filter((entry) => entry.id !== message.id),
    );
    composerRef.current?.focus();
  };
  const unconfirmedTurn = conversation.queue.active;
  const unconfirmedMessage =
    conversation.turnRecovery &&
    !conversation.turnRecovery.acknowledged &&
    unconfirmedTurn &&
    (unconfirmedTurn.origin ?? "local") === "local" &&
    !unconfirmedTurn.kind &&
    unconfirmedTurn.text.trim()
      ? {
          text: unconfirmedTurn.text,
          ...(unconfirmedTurn.media?.length
            ? { media: unconfirmedTurn.media }
            : {}),
          uncertain: true,
        }
      : null;
  /** Dispatch one held message once; another tab may already have sent it. */
  const dispatchHeld = (message: HeldMessage): boolean => {
    const key = activeSessionKey;
    if (!key || !readHeld(key).some((entry) => entry.id === message.id)) {
      setHeldRevision((value) => value + 1);
      return false;
    }
    if (!conversation.redoRequest(message.text, message.media ?? []))
      return false;
    writeHeld(
      key,
      readHeld(key).filter((entry) => entry.id !== message.id),
    );
    return true;
  };

  // N77: archiving hides sessions from the lists in this browser only; the
  // list shares the drafts' server-and-user scope. Another tab's change
  // arrives as a storage event.
  const archivedStorageScope = draftScope ? archivedScope(draftScope) : null;
  const [archivedRevision, setArchivedRevision] = useState(0);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const archivedSessions = useMemo(
    () =>
      archivedStorageScope ? loadArchivedSessions(archivedStorageScope) : [],
    [archivedStorageScope, archivedRevision],
  );
  const archivedKeys = useMemo(
    () => new Set(archivedSessions.map((entry) => entry.key)),
    [archivedSessions],
  );
  // N83: the recent workspaces for the home and the folder picker, most
  // recently used first: this browser's last open there, or the server's
  // newest session, whichever is later. Only sessions the lists already hold,
  // and only while one of those surfaces shows them.
  const recentsShown =
    !session.opened ||
    workspacePicker.open ||
    (modeHomeActive && mode === "code");
  const recentEntries = useMemo<RecentWorkspacePath[]>(() => {
    if (!recentsShown) return [];
    const code = knownSessions.filter((ref) => ref.workMode !== "chat");
    return recentWorkspaces
      .map((workspace) => {
        const listed = visibleCatalog.get(workspace.path);
        const attested =
          listed?.status === "loaded" || listed?.status === "error";
        // Each session once: the server's title, the later of its time and
        // this tab's last open of it.
        const sessions = new Map<
          string,
          { title: string | null; at: number }
        >();
        for (const row of attested ? listed.sessions : [])
          sessions.set(
            workspaceSessionKey(workspace.path, row.profileId, row.sessionId),
            { title: row.title ?? row.lastPrompt, at: row.updatedAt ?? 0 },
          );
        for (const ref of code) {
          if (ref.workspaceRoot !== workspace.path) continue;
          const key = workspaceSessionKey(
            workspace.path,
            ref.profileId,
            ref.sessionId,
          );
          const listedRow = sessions.get(key);
          sessions.set(key, {
            title: listedRow?.title ?? null,
            at: Math.max(listedRow?.at ?? 0, ref.lastOpenedAt),
          });
        }
        let newest: { key: string; title: string | null; at: number } | null =
          null;
        for (const [key, row] of sessions)
          if (!archivedKeys.has(key) && (!newest || row.at > newest.at))
            newest = { key, ...row };
        return {
          id: workspace.id,
          name: workspace.name,
          path: workspace.path,
          lastUsedAt: Math.max(
            workspace.usedAt ?? workspace.lastOpenedAt,
            newest?.at ?? 0,
          ),
          // null: the lists say there is none; absent: nobody has said yet.
          ...(newest
            ? {
                latestSession: {
                  key: newest.key,
                  title: newest.title ?? t("New session"),
                },
              }
            : attested || sessions.size
              ? { latestSession: null }
              : {}),
        };
      })
      .sort((left, right) => right.lastUsedAt - left.lastUsedAt);
  }, [
    archivedKeys,
    knownSessions,
    recentWorkspaces,
    recentsShown,
    t,
    visibleCatalog,
  ]);
  useEffect(() => {
    if (!archivedStorageScope) return;
    const changed = (event: StorageEvent) => {
      if (event.key === archivedStorageScope)
        setArchivedRevision((value) => value + 1);
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [archivedStorageScope]);
  const archiveRows = (rows: readonly BulkRow[]): string | null => {
    if (!archivedStorageScope) return t("Could not archive these sessions.");
    const current = loadArchivedSessions(archivedStorageScope);
    const known = new Set(current.map((entry) => entry.key));
    const now = Date.now();
    const next = [
      ...current,
      ...rows
        .filter((row) => !known.has(row.id))
        .map((row) => ({
          key: row.id,
          title: row.title,
          workspace: row.workspace,
          archivedAt: now,
        })),
    ];
    if (!saveArchivedSessions(archivedStorageScope, next))
      return t("This browser could not save the archive.");
    setArchivedRevision((value) => value + 1);
    return null;
  };
  const restoreArchived = (keys: readonly string[]) => {
    if (!archivedStorageScope) return;
    const restored = new Set(keys);
    saveArchivedSessions(
      archivedStorageScope,
      loadArchivedSessions(archivedStorageScope).filter(
        (entry) => !restored.has(entry.key),
      ),
    );
    setArchivedRevision((value) => value + 1);
  };

  // The session panel (T-0011). Desktop keeps it as a column whose open state,
  // tab and width are a display preference. The drawer is its overlay form:
  // phones always use it, and a review asked for from a modal (an approval)
  // uses it everywhere so it stacks above that modal. It starts closed.
  const [panelLayout, setPanelLayout] = useState(() =>
    readPanelLayout(browserLocalStorage()),
  );
  const [panelDrawerOpen, setPanelDrawerOpen] = useState(false);
  const panelSelection = usePanelSelection(
    browserStorage("sessionStorage"),
    JSON.stringify([connection.endpoint, activeSessionKey]),
  );
  useEffect(() => {
    writePanelLayout(browserLocalStorage(), panelLayout);
  }, [panelLayout]);
  const instructionsAvailable =
    session.connected &&
    Boolean(
      session.opened &&
      supportsMethod(session.opened.capabilities, INSTRUCTIONS_READ),
    );
  const [chatPanelTab, setChatPanelTab] = useState<SessionPanelTab>("outputs");
  const [sidebarRegionTab, setSidebarRegionTab] = useState<
    "sessions" | "sources"
  >("sessions");

  const notebookSourcesInSidebar =
    !compact &&
    Boolean(session.opened) &&
    notebook.available &&
    !productRoute &&
    !modeHomeActive;

  const openSidebarSources = () => {
    setSidebarCollapsed(false);
    setSidebarRegionTab("sources");
  };

  const panelOnlyTabs =
    notebookSourcesInSidebar && !compact
      ? chatOnScreen
        ? DESKTOP_NOTEBOOK_RIGHT_TABS_CHAT
        : DESKTOP_NOTEBOOK_RIGHT_TABS_CODE
      : chatOnScreen
        ? notebook.available
          ? CHAT_NOTEBOOK_TABS
          : CHAT_PANEL_TABS
        : notebook.active && compact
          ? MOBILE_NOTEBOOK_TABS
          : undefined;

  const selectedPanelTab = chatOnScreen ? chatPanelTab : panelLayout.tab;
  const activePanelTab: SessionPanelTab =
    (selectedPanelTab === "instructions" && !instructionsAvailable) ||
    ((selectedPanelTab === "sources" ||
      selectedPanelTab === "studio" ||
      selectedPanelTab === "notes") &&
      !notebook.available)
      ? chatOnScreen
        ? "outputs"
        : "overview"
      : panelOnlyTabs && !panelOnlyTabs.includes(selectedPanelTab)
        ? (panelOnlyTabs[0] ?? "overview")
        : selectedPanelTab;
  const chatOutputsOnly =
    chatOnScreen && !instructionsAvailable && !notebook.available;
  const panelOpen = compact
    ? panelDrawerOpen
    : chatOnScreen
      ? chatPanelOpen
      : panelLayout.open;
  const showPanel = (tab: SessionPanelTab, overlay = compact) => {
    if (tab === "sources" && !overlay && notebook.available) {
      notebook.activateNotebook();
      openSidebarSources();
      return;
    }
    if (chatOnScreen) {
      const allowedChatTab: SessionPanelTab =
        tab === "instructions" && instructionsAvailable
          ? "instructions"
          : (tab === "sources" || tab === "studio" || tab === "notes") &&
              notebook.available
            ? tab
            : "outputs";
      setChatPanelTab(allowedChatTab);
      if (overlay) setPanelDrawerOpen(true);
      else setChatPanelOpen(true);
      return;
    }
    setPanelLayout((current) => ({
      ...current,
      tab,
      open: overlay ? current.open : true,
    }));
    if (overlay) setPanelDrawerOpen(true);
  };
  useEffect(() => {
    const pendingSid = pendingVoiceNotebookSessionRef.current;
    if (!pendingSid || session.opened?.session_id !== pendingSid) return;
    pendingVoiceNotebookSessionRef.current = null;
    notebook.activateNotebook();
    showPanel("notes");
  }, [session.opened?.session_id, notebook, showPanel]);
  const closePanelColumn = () =>
    chatOnScreen
      ? setChatPanelOpen(false)
      : setPanelLayout((current) => ({ ...current, open: false }));
  const closePanelDrawer = () => setPanelDrawerOpen(false);
  const openChangePreview = (previewId?: string | null, overlay = compact) => {
    showPanel("changes", overlay);
    if (previewId) {
      panelSelection.select(
        safety.changes.find((change) => change.previewId === previewId)?.path ??
          null,
      );
      void safety.openDiffReview(previewId);
    }
  };
  // A plan is dropped when its turn ends; the Overview keeps showing the last
  // one this view saw, marked as ended, until a new plan replaces it. The
  // model's opening "Plan:" checklist counts as a plan too, so the transcript
  // and the panel never disagree about whether there is one.
  const textPlan = useMemo(
    () =>
      latestTextPlan(conversation.timeline, session.opened?.session_id ?? ""),
    [conversation.timeline, session.opened?.session_id],
  );
  const livePlan =
    work.plan ?? (textPlan && !textPlan.ended ? textPlan.plan : null);
  const [lastPlan, setLastPlan] = useState<{
    key: string | null;
    plan: PlanUpdated;
  } | null>(null);
  useEffect(() => {
    if (livePlan) setLastPlan({ key: activeSessionKey, plan: livePlan });
  }, [livePlan, activeSessionKey]);
  const finishedPlan = livePlan
    ? null
    : newerPlan(
        lastPlan?.key === activeSessionKey ? lastPlan.plan : null,
        textPlan?.ended ? textPlan.plan : null,
      );
  const planAvailable = work.planAvailable || Boolean(textPlan);
  // Files Octos sent with its replies (user uploads are inputs, not outputs).
  const deliveredFiles = useMemo(
    () => [
      ...new Set(
        conversation.timeline.flatMap((entry) =>
          entry.kind === "assistant"
            ? (entry.media ?? [])
            : entry.deliveredPath
              ? [entry.deliveredPath]
              : [],
        ),
      ),
    ],
    [conversation.timeline],
  );
  const panelColumn =
    !compact &&
    panelOpen &&
    Boolean(session.opened) &&
    !productRoute &&
    !modeHomeActive;
  // The column's width lives in CSS (AppProduct.module.css); only the
  // remembered value is handed over, as a custom property on the grid.
  const workspaceMainRef = useRef<HTMLElement>(null);
  const panelTriggerRef = useRef<HTMLButtonElement>(null);
  // T-0868: bumped each time the user opens the column panel so the panel
  // moves keyboard focus to its current tab instead of leaving it behind.
  const [panelFocusRequest, setPanelFocusRequest] = useState(0);
  useLayoutEffect(() => {
    workspaceMainRef.current?.style.setProperty(
      "--session-panel-width",
      `${panelLayout.width}px`,
    );
  }, [panelLayout.width, panelColumn, session.opened?.session_id]);
  // T-0433: undo / redo of the latest turn, inside its summary. Offered only
  // to servers that advertise both snapshot methods; whether this turn has an
  // undo point is Core's answer, read by the control itself.
  const turnUndoScope = activeSessionKey
    ? JSON.stringify([connection.endpoint, activeSessionKey])
    : null;
  const turnUndoAvailable =
    supportsMethod(session.capabilities, APPUI_SNAPSHOT_METHODS.LIST) &&
    supportsMethod(session.capabilities, APPUI_SNAPSHOT_METHODS.RESTORE);
  const turnUndoRef = useRef({ protocol, safety });
  turnUndoRef.current = { protocol, safety };
  const turnUndoSource = useCallback(
    () => turnUndoRef.current.protocol.historyBinding(),
    [],
  );
  const refreshChangesAfterRestore = useCallback(() => {
    const { safety } = turnUndoRef.current;
    if (safety.diffReview.active) void safety.openDiffReview();
  }, []);
  const turnUndoAuthority = protocol.authorityKey;
  // Only the latest turn's summary offers undo, and it ends the transcript:
  // following the tail keeps its outcome in view (assigned below).
  const revealLatestRef = useRef<() => void>(() => {});
  const revealTurnUndoOutcome = useCallback(
    () => revealLatestRef.current(),
    [],
  );
  const renderTurnUndo = useCallback(
    (turn: TurnUndoSlot) =>
      turnUndoScope ? (
        <TurnUndoControl
          key={turnUndoAuthority}
          scope={turnUndoScope}
          turnId={turn.turnId}
          latest={turn.latest}
          changed={turn.changed}
          authorityKey={turnUndoAuthority}
          source={turnUndoSource}
          onSettled={refreshChangesAfterRestore}
          revealOutcome={revealTurnUndoOutcome}
        />
      ) : null,
    [
      turnUndoScope,
      turnUndoAuthority,
      turnUndoSource,
      refreshChangesAfterRestore,
      revealTurnUndoOutcome,
    ],
  );
  // The same latest turn Timeline offers undo on: Changes says "undone" only
  // while that turn is the undone one, never after a later turn (T-0465).
  const latestTurnId =
    conversation.timeline.findLast((entry) => entry.turnId !== undefined)
      ?.turnId ?? null;
  const turnUndone = useSessionTurnUndone(turnUndoScope, latestTurnId);

  const [followUpSuggestion, setFollowUpSuggestion] = useState<{
    sessionId: string;
    text: string;
  } | null>(null);
  const activeTurnIdRef = useRef<string | null>(activeTurnId);
  activeTurnIdRef.current = activeTurnId;
  useEffect(() => {
    setFollowUpSuggestion(null);
  }, [session.opened?.session_id]);
  useEffect(() => {
    if (activeTurnId) setFollowUpSuggestion(null);
  }, [activeTurnId]);
  useEffect(() => {
    const client = protocol.client;
    if (!client) return;
    return client.subscribeNotifications((event) => {
      if (
        event.method !== SESSION_TITLE_UPDATED &&
        event.method !== "goal/updated"
      )
        return;
      setCatalogRefreshNonce((current) => current + 1);
    });
  }, [protocol.client]);
  useEffect(() => {
    const client = protocol.client;
    const currentSessionId = session.opened?.session_id ?? null;
    if (!client || !currentSessionId) return;
    return client.subscribeNotifications((event) => {
      if (event.method !== TURN_FOLLOWUP_SUGGESTED) return;
      if (!isRecord(event.params)) return;
      if (event.params.session_id !== currentSessionId) return;
      if (activeTurnIdRef.current) return;
      const body = isRecord(event.params.payload)
        ? event.params.payload
        : event.params;
      const suggestion =
        typeof body.suggestion === "string" ? body.suggestion.trim() : "";
      if (!suggestion) return;
      setFollowUpSuggestion({
        sessionId: currentSessionId,
        text: suggestion,
      });
    });
  }, [protocol.client, session.opened?.session_id]);

  // A workflow can deliver its report while the parent turn is still running.
  // Open the panel once, so closing it while the agent continues is respected.
  const prevTurnForPreviewRef = useRef<{
    sessionId: string | null;
    turnId: string | null;
  }>({ sessionId: null, turnId: null });
  const autoPreviewedTurnRef = useRef<string | null>(null);
  useEffect(() => {
    const currentSessionId = session.opened?.session_id ?? null;
    if (!currentSessionId) {
      prevTurnForPreviewRef.current = { sessionId: null, turnId: null };
      return;
    }
    if (prevTurnForPreviewRef.current.sessionId !== currentSessionId) {
      prevTurnForPreviewRef.current = {
        sessionId: currentSessionId,
        turnId: activeTurnId,
      };
    }
    const turnId = activeTurnId ?? prevTurnForPreviewRef.current.turnId;
    prevTurnForPreviewRef.current.turnId = activeTurnId;
    if (compact || !turnId || autoPreviewedTurnRef.current === turnId) {
      return;
    }
    const terminal = conversation.timeline.find(
      (entry) => entry.id === `terminal:${turnId}`,
    );
    if (
      terminal &&
      (terminal.latestTurnOutcome === "failed" ||
        terminal.latestTurnOutcome === "interrupted")
    ) {
      return;
    }
    const deliverable = pickAutoPreviewDeliverable(
      conversation.timeline,
      turnId,
      activeWorkspacePath,
      activeTurnId ? "running" : "finished",
    );
    if (!deliverable) return;
    autoPreviewedTurnRef.current = turnId;
    panelSelection.select(deliverable);
    showPanel("outputs", false);
  }, [
    activeTurnId,
    activeWorkspacePath,
    compact,
    conversation.timeline,
    session.opened?.session_id,
  ]);

  const composeResearch = () => {
    notebook.setGroundingMode("research");
    closePanelDrawer();
    requestAnimationFrame(() => composerRef.current?.focus());
  };

  const studioNoteSubmissionOptions = (
    autoSaveNote?: { titlePrefix: string; fallbackTitle: string },
    queueOnly = true,
  ): PromptSubmissionOptions => ({
    queueOnly,
    ...(autoSaveNote
      ? {
          onCompleted(turnId, timeline) {
            const note = studioNoteForTurn(
              timeline,
              turnId,
              autoSaveNote.titlePrefix,
              t(autoSaveNote.fallbackTitle),
            );
            if (!note) return;
            const deliverable = pickAutoPreviewDeliverable(
              timeline,
              turnId,
              activeWorkspacePath,
            );
            void notebook.saveNote(note).then((saved) => {
              if (
                !saved ||
                activeSessionKeyRef.current !== activeSessionKey ||
                activeSessionClientRef.current !== protocol.client
              )
                return;
              if (!deliverable) showPanel("studio");
            });
          },
        }
      : {}),
  });

  // Single unified submission path for EVERY Notebook generation entry point:
  // StudioTab presets, NotesTab synthesis & preset actions, NotebookGuide
  // questions & quick studio, and Podcast/Video Studio handoffs.
  const runNotebookGeneration = (action: NotebookGenerationAction) => {
    const plan = planNotebookGeneration(action, {
      language: preferences.language,
      currentGroundingMode: notebook.groundingMode,
      selectedSourceIds: notebook.selectedSourceIds,
    });
    if (plan.kind === "noop") return;
    if (plan.kind === "open_media_studio") {
      if (plan.target === "podcast") {
        setPodcastStudioSeed(plan.seed);
        setProductRoute("podcast");
      } else {
        setVideoStudioSeed(plan.seed);
        setProductRoute("video");
      }
      setSettingsOpen(false);
      return;
    }
    if (!session.opened || activeTurnId) return;
    if (action.kind !== "grounded_question" && !notebook.canWrite) return;
    notebook.activateNotebook();
    if (plan.kind === "compose_research") {
      composeResearch();
      return;
    }
    if (plan.kind === "insert_skill_draft") {
      notebook.setGroundingMode(plan.groundingMode);
      closePanelDrawer();
      updateSkillDraft(
        setDraftSkill(
          draftRef.current,
          plan.skillName,
          preferences.language,
          true,
        ),
      );
      return;
    }
    notebook.setGroundingMode(plan.groundingMode);
    notebookTurnSelectionRef.current = {
      sessionId: session.opened.session_id,
      selection: {
        groundingMode: plan.groundingMode,
        sourceIds: notebook.selectedSourceIds,
      },
    };
    void submit(
      plan.prompt,
      studioNoteSubmissionOptions(plan.autoSaveNote, plan.queueOnly),
    );
  };

  const handleGenerateStudioPreset = (preset: StudioPreset) =>
    runNotebookGeneration({ kind: "studio_preset", preset });

  const handleSynthesizeNotes = (
    selectedNotes: readonly import("@octos-org/octospace-client/protocol").NotebookNoteRecord[],
  ) =>
    runNotebookGeneration({ kind: "synthesize_notes", notes: selectedNotes });

  const handleAskNotebookQuestion = (prompt: string) =>
    runNotebookGeneration({
      kind: "grounded_question",
      prompt,
      groundingMode:
        notebook.groundingMode === "strict_sources"
          ? "strict_sources"
          : "hybrid",
    });

  const handleCreatePodcastFromNotes = (
    selectedNotes: readonly import("@octos-org/octospace-client/protocol").NotebookNoteRecord[],
  ) => {
    if (!selectedNotes.length) return;
    runNotebookGeneration({
      kind: "media_handoff",
      target: "podcast",
      notes: selectedNotes,
    });
  };

  const handleCreateVideoFromNotes = (
    selectedNotes: readonly import("@octos-org/octospace-client/protocol").NotebookNoteRecord[],
  ) => {
    if (!selectedNotes.length) return;
    runNotebookGeneration({
      kind: "media_handoff",
      target: "video",
      notes: selectedNotes,
    });
  };

  const handleOpenStudioWithNotes = (
    selectedNotes: readonly import("@octos-org/octospace-client/protocol").NotebookNoteRecord[],
  ) => {
    if (!selectedNotes.length || !notebook.canWrite) return;
    void (async () => {
      for (const note of selectedNotes) {
        await notebook.promoteNote(note.id);
      }
      if (
        activeSessionKeyRef.current !== activeSessionKey ||
        activeSessionClientRef.current !== protocol.client
      ) {
        return;
      }
      notebook.activateNotebook();
      showPanel("studio");
    })();
  };

  const handleRunStudioPresetOnNotes = (
    preset: StudioPreset,
    selectedNotes: readonly import("@octos-org/octospace-client/protocol").NotebookNoteRecord[],
  ) =>
    runNotebookGeneration({
      kind: "studio_preset",
      preset,
      notes: selectedNotes,
    });

  const handleSaveOutputToNote = async (title: string, markdown: string) => {
    if (!notebook.available || !notebook.canWrite) return;
    const saved = await notebook.saveNote({
      title,
      contentMarkdown: markdown,
    });
    if (
      saved &&
      activeSessionKeyRef.current === activeSessionKey &&
      activeSessionClientRef.current === protocol.client
    ) {
      notebook.activateNotebook();
      showPanel("notes");
    }
  };

  const sessionPanel = (presentation: "column" | "drawer") => (
    <SessionPanelHost
      key={
        activePanelTab === "notes" && protocol.sessionScopeKey
          ? protocol.sessionScopeKey
          : protocol.authorityKey
      }
      presentation={presentation}
      className={productStyles.panelSlot}
      tab={activePanelTab}
      only={panelOnlyTabs}
      chat={chatOnScreen}
      headerNote={chatFileOutputsControl}
      onCompose={
        !offlineHold && interactions.approval
          ? null
          : () => {
              if (presentation === "drawer") closePanelDrawer();
              requestAnimationFrame(() => {
                const input = composerRef.current;
                if (input && !input.disabled) input.focus();
                else conversationScrollRef.current?.focus();
              });
            }
      }
      width={panelLayout.width}
      availableWidth={() =>
        workspaceMainRef.current?.clientWidth ?? window.innerWidth
      }
      onTabChange={(tab) => {
        if (chatOnScreen) setChatPanelTab(tab);
        else setPanelLayout((current) => ({ ...current, tab }));
      }}
      onWidthChange={(width) =>
        setPanelLayout((current) => ({ ...current, width }))
      }
      onClose={presentation === "drawer" ? closePanelDrawer : closePanelColumn}
      returnFocusRef={panelTriggerRef}
      focusRequest={panelFocusRequest}
      workspaceRoot={activeWorkspacePath}
      selectedPath={panelSelection.path}
      onSelectPath={panelSelection.select}
      tree={workspaceTree}
      changes={safety.changes}
      changesUndone={turnUndoAvailable && turnUndone}
      branchAtOpen={branchAtSessionOpen(
        session.opened?.panes,
        activeWorkspacePath,
      )}
      turnCommit={
        session.connected &&
        session.opened &&
        !chatOnScreen &&
        session.opened.work_mode !== "chat" &&
        !conversation.interruptible &&
        !turnUndone &&
        !teamReviewer &&
        !safety.permission.transition &&
        safety.permission.result?.session_id === session.opened.session_id &&
        latestTurnId &&
        ["workspace_write", "danger_full_access"].includes(
          safety.permission.result?.current.mode ?? "",
        )
          ? (protocol.client?.turnCommitCommands(
              session.opened.session_id,
              latestTurnId,
              session.capabilities,
            ) ?? null)
          : null
      }
      diffReview={safety.diffReview}
      onOpenPreview={(previewId) => void safety.openDiffReview(previewId)}
      onRefreshChanges={() => void safety.openDiffReview()}
      onChangesScope={(scope) => void safety.openDiffReview(undefined, scope)}
      planAvailable={planAvailable}
      plan={livePlan}
      finishedPlan={finishedPlan}
      oaspClient={protocol.client}
      sessionId={session.opened?.session_id ?? null}
      canWrite={!teamReviewer}
      mediaCapabilities={mediaCapabilities}
      onOpenPodcastStudio={
        mediaCapabilities?.podcast || mediaCapabilities?.tts
          ? (seed) =>
              runNotebookGeneration({
                kind: "media_handoff",
                target: "podcast",
                seed,
              })
          : undefined
      }
      onOpenVideoStudio={
        mediaCapabilities?.video
          ? (seed) =>
              runNotebookGeneration({
                kind: "media_handoff",
                target: "video",
                seed,
              })
          : undefined
      }
      onOpenForkedSession={(forked) => {
        void moveToProductSession(
          workspaceSessionKey(
            forked.workspace_root,
            forked.profile_id,
            forked.session_id,
          ),
        );
      }}
      onBranchSwitched={() => protocol.rehydrateActiveSession()}
      onInsertCommand={(slashCommand) => {
        changeComposerDraft(slashCommand);
        requestAnimationFrame(() => composerRef.current?.focus());
      }}
      delivered={deliveredFiles}
      editCommands={deliveredTextCommands}
      mayEdit={mayEditDeliveredText}
      editBusy={Boolean(activeTurnId)}
      editScope={JSON.stringify([protocol.authorityKey, editSession])}
      access={attachmentAccess}
      notebook={notebook}
      sourcesRailOpen={notebookSourcesInSidebar}
      language={preferences.language}
      turnRunning={Boolean(activeTurnId)}
      onGenerateStudioPreset={handleGenerateStudioPreset}
      loadStudioSkills={skillsCapabilities ? loadSkills : undefined}
      onSynthesizeNotes={handleSynthesizeNotes}
      onCreatePodcastFromNotes={
        mediaCapabilities?.podcast || mediaCapabilities?.tts
          ? handleCreatePodcastFromNotes
          : undefined
      }
      onCreateVideoFromNotes={
        mediaCapabilities?.video ? handleCreateVideoFromNotes : undefined
      }
      onOpenStudioWithNotes={
        notebook.canWrite ? handleOpenStudioWithNotes : undefined
      }
      onRunStudioPresetOnNotes={
        notebook.canWrite ? handleRunStudioPresetOnNotes : undefined
      }
      onSaveOutputToNote={
        notebook.available && notebook.canWrite
          ? handleSaveOutputToNote
          : undefined
      }
      onJumpToSource={(sourceId) => {
        notebook.inspectSource(sourceId);
        if (!compact) openSidebarSources();
        else showPanel("sources");
      }}
      onSelectCitation={(citation, list) => {
        notebook.openCitation(citation, list);
        if (!compact) openSidebarSources();
        else showPanel("sources");
      }}
      instructions={
        instructionsAvailable && protocol.client && session.opened
          ? {
              client: protocol.client,
              sessionId: session.opened.session_id,
              chat: chatOnScreen,
              canWrite:
                supportsMethod(
                  session.opened.capabilities,
                  INSTRUCTIONS_UPDATE,
                ) &&
                !teamReviewer &&
                !safety.permission.loading &&
                !safety.permission.busy &&
                !safety.permission.transition &&
                (safety.permission.result?.current.mode === "workspace_write" ||
                  safety.permission.result?.current.mode ===
                    "danger_full_access"),
            }
          : null
      }
    />
  );

  // #131: settings panels are code-split; the first click otherwise waits
  // on the chunk fetch. Pull the settings-surface chunks in during idle
  // (capped, so it never competes with real interaction work).
  useEffect(() => {
    const preload = () => {
      // Best-effort: a failed preload is fine (the click-time loader
      // surfaces the recovery UI); swallow so it never becomes an
      // unhandled rejection.
      modelManagementSettingsLoader().catch(() => {});
      profileExtensionsDialogLoader().catch(() => {});
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(preload, { timeout: 5_000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(preload, 3_000);
    return () => clearTimeout(timer);
  }, []);
  const openingSessionKey = openingSession
    ? workspaceSessionKey(
        openingSession.cwd,
        openingSession.profileId,
        openingSession.sessionId,
      )
    : null;
  const attentionSession = useMemo(
    () =>
      session.opened
        ? {
            workspaceRoot: activeWorkspacePath,
            profileId: session.opened.active_profile_id ?? "",
            sessionId: session.opened.session_id,
          }
        : null,
    [session.opened, activeWorkspacePath],
  );
  useLayoutEffect(() => {
    const previous = previousActiveSessionKeyRef.current;
    if (previous === activeSessionKey) return;
    if (
      previous &&
      !sessionDrafts.set(previous, draftRef.current) &&
      !activeSessionKey
    ) {
      // Keep the current uncached text through a transport/session loss. Only
      // an explicit identity change/Forget clears it; reconnecting the same
      // Session restores this exact input without borrowing another scope.
      return;
    }
    const scope = durableDraftScopeRef.current;
    const restored = activeSessionKey
      ? (sessionDrafts.get(activeSessionKey) ??
        (scope && !pendingDraftEditsRef.current.has(activeSessionKey)
          ? loadDurableDrafts(scope)?.find(
              ([key]) => key === activeSessionKey,
            )?.[1]
          : undefined) ??
        "")
      : "";
    draftRef.current = restored;
    updateDraft(restored);
    setDraftRetained(
      !activeSessionKey || sessionDrafts.set(activeSessionKey, restored),
    );
    if (restored && !durableDraftScopeRef.current) setDraftSaved(false);

    setCommandError(null);
    previousActiveSessionKeyRef.current = activeSessionKey;
    // Keep the URL addressable: a selected session survives a bookmark or
    // share. replaceState only — no history spam, and the parameter is
    // stripped again when the selection clears.
    if (savedLink && savedLink.key !== activeSessionKey) return;
    const url = new URL(window.location.href);
    if (activeSessionKey) {
      url.searchParams.set("s", activeSessionKey);
    } else {
      url.searchParams.delete("s");
    }
    window.history.replaceState(null, "", url);
  }, [activeSessionKey]);

  const {
    viewState: conversationViewState,
    scrollRef: conversationScrollRef,
    contentRef: conversationContentRef,
    onScroll: syncConversationFollow,
    onDisclosureInteraction,
    showJumpLatest,
    jumpToLatest,
    revealTurn,
    revealEntry,
  } = useConversationScroll(
    connectionIdentity,
    activeSessionKey,
    "chat",
    // The empty Session's template home reads from the top.
    conversation.timeline.length === 0,
  );
  revealLatestRef.current = jumpToLatest;

  // N88: Prev/Next navigation strictly over the active session's user messages.
  const userMessageTargets = useMemo(
    () =>
      conversation.timeline.flatMap((entry, itemIndex) =>
        entry.kind === "user"
          ? [{ id: entry.id, itemIndex, preview: entry.body }]
          : [],
      ),
    [conversation.timeline],
  );
  const [activeUserMessageId, setActiveUserMessageId] = useState<string | null>(
    null,
  );
  const [revealUserEntry, setRevealUserEntry] = useState<{
    id: string;
    seq: number;
  } | null>(null);
  const [highlightedUserEntryId, setHighlightedUserEntryId] = useState<
    string | null
  >(null);
  const [userJumpNotice, setUserJumpNotice] = useState("");
  const lastUserCountRef = useRef(0);

  useEffect(() => {
    setActiveUserMessageId(null);
    setRevealUserEntry(null);
    setHighlightedUserEntryId(null);
    setUserJumpNotice("");
    lastUserCountRef.current = 0;
  }, [activeSessionKey]);

  // When a brand-new user message arrives while the reader was at the tail,
  // advance the active anchor to the new latest message.
  useEffect(() => {
    const count = userMessageTargets.length;
    if (count > lastUserCountRef.current && activeUserMessageId !== null) {
      const previousLatest = userMessageTargets[lastUserCountRef.current - 1];
      if (!previousLatest || activeUserMessageId === previousLatest.id) {
        setActiveUserMessageId(null);
        setHighlightedUserEntryId(null);
      }
    }
    lastUserCountRef.current = count;
  }, [activeUserMessageId, userMessageTargets]);

  const userNavState = useMemo(
    () => userMessageNavState(userMessageTargets, activeUserMessageId),
    [activeUserMessageId, userMessageTargets],
  );

  useEffect(() => {
    if (!revealUserEntry) return;
    if (revealEntry(revealUserEntry.id)) {
      setRevealUserEntry(null);
      return;
    }
    // Timeline expands its incremental window in useLayoutEffect; retry on the
    // next frame once the older message has mounted into the DOM.
    const frame = requestAnimationFrame(() => {
      if (revealEntry(revealUserEntry.id)) {
        setRevealUserEntry(null);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [conversation.timeline, revealEntry, revealUserEntry]);

  const stepUserMessage = useCallback(
    (direction: "previous" | "next"): "previous" | "next" | null => {
      const currentIndex = resolveUserMessageIndex(
        userMessageTargets,
        activeUserMessageId,
      );
      const target = stepUserMessageTarget(
        userMessageTargets,
        currentIndex,
        direction,
      );
      if (!target) return null;
      const targetIndex =
        direction === "previous" ? currentIndex - 1 : currentIndex + 1;
      setActiveUserMessageId(target.id);
      setHighlightedUserEntryId(target.id);
      setRevealUserEntry((prev) => ({
        id: target.id,
        seq: (prev?.seq ?? 0) + 1,
      }));
      const snippet = userMessageSnippet(target.preview);
      setUserJumpNotice(
        snippet
          ? t("My message {index} of {total}: {snippet}", {
              index: targetIndex + 1,
              total: userMessageTargets.length,
              snippet,
            })
          : t("My message {index} of {total}", {
              index: targetIndex + 1,
              total: userMessageTargets.length,
            }),
      );
      if (direction === "previous" && targetIndex === 0) return "next";
      if (direction === "next" && targetIndex === userMessageTargets.length - 1)
        return "previous";
      return null;
    },
    [activeUserMessageId, t, userMessageTargets],
  );

  const jumpToLatestAndSyncUserNav = useCallback(() => {
    setActiveUserMessageId(null);
    setHighlightedUserEntryId(null);
    setRevealUserEntry(null);
    jumpToLatest();
  }, [jumpToLatest]);
  // The run's Session may still be loading; if the turn never renders (too old
  // for the loaded window) the reader stays at the latest output.
  useEffect(() => {
    if (!revealTurnId) return;
    if (revealTurn(revealTurnId)) {
      setRevealTurnId(null);
      return;
    }
    const giveUp = window.setTimeout(() => setRevealTurnId(null), 8_000);
    return () => window.clearTimeout(giveUp);
  }, [conversation.timeline, revealTurn, revealTurnId]);
  const conversationSearch = useConversationSearch(conversationScrollRef);

  useEffect(() => {
    if (!activeSessionKey || compact) return;
    const frame = requestAnimationFrame(() => {
      const el = conversationScrollRef.current;
      if (el && el.scrollHeight - el.scrollTop - el.clientHeight >= 48) {
        return;
      }
      composerRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [activeSessionKey, compact, conversationScrollRef]);

  // The approval card takes the composer's place, so closing it remounts the
  // composer with nothing focused. A phone composer does not take focus on
  // mount (that would raise the on-screen keyboard), so land it here: in the
  // text box after a keyboard decision, else on the composer itself.
  const lastInputRef = useRef<"keyboard" | "pointer">("pointer");
  useEffect(() => {
    const keyboard = () => (lastInputRef.current = "keyboard");
    const pointer = () => (lastInputRef.current = "pointer");
    document.addEventListener("keydown", keyboard, true);
    document.addEventListener("pointerdown", pointer, true);
    return () => {
      document.removeEventListener("keydown", keyboard, true);
      document.removeEventListener("pointerdown", pointer, true);
    };
  }, []);
  const approvalId = interactions.approval?.approvalId ?? null;
  const shownApprovalRef = useRef(approvalId);
  useEffect(() => {
    const closed = shownApprovalRef.current !== null && approvalId === null;
    shownApprovalRef.current = approvalId;
    if (!closed || !compact) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    if (lastInputRef.current === "keyboard") composerRef.current?.focus();
    else composerBoxRef.current?.focus();
  }, [approvalId, compact]);

  // Starter templates. A template only fills the composer; the user edits
  // and sends it. Chosen before any Session is open, it waits and fills the
  // next opened Session, unless that Session already has text or history.
  const [templateNotice, setTemplateNotice] = useState<
    | {
        kind: "pending";
        templateId: string;
        launchId?: string;
        sampleFile?: string;
      }
    | {
        kind: "applied";
        templateId: string;
        sessionKey: string;
        text: string;
        previousDraft: string;
        sampleFile?: string;
        permissionOverridden?: boolean;
      }
    | null
  >(() => {
    const saved = loadTemplateLaunch(
      browserStorage("sessionStorage"),
      connection,
    );
    if (saved && findTaskTemplate(saved.templateId))
      return {
        kind: "pending",
        templateId: saved.templateId,
        launchId: saved.sessionId,
      };
    const id = new URL(window.location.href).searchParams.get("template");
    return id && findTaskTemplate(id)
      ? { kind: "pending", templateId: id }
      : null;
  });
  useEffect(() => {
    // Only the public catalog selection survives a pre-session reload.
    const url = new URL(window.location.href);
    if (templateNotice?.kind === "pending" && !templateNotice.launchId) {
      url.searchParams.set("template", templateNotice.templateId);
    } else {
      url.searchParams.delete("template");
    }
    window.history.replaceState(null, "", url);
  }, [templateNotice]);
  const [templatePermission, setTemplatePermission] = useState<{
    sessionKey: string;
    action: "read" | "restore";
    busy: boolean;
    error: string | null;
  } | null>(null);
  const templatePermissionRequestRef = useRef<{
    key: string;
    promise: Promise<boolean>;
  } | null>(null);
  const templatePermissionOriginRef = useRef<{
    sessionKey: string;
    selection: PermissionProfileSelection;
  } | null>(null);
  // Sessions where the user explicitly changed permission; starter templates
  // must never silently downgrade an explicit user permission choice.
  const manualPermissionSessionsRef = useRef<Set<string>>(new Set());
  const readOnlyPermissionError = () =>
    t(
      "Read-only permission is not confirmed. Current permission is still workspace write; sending is blocked.",
    );
  const restorePermissionError = () =>
    t("Could not restore the permission from before this template.");
  const permissionUnconfirmedError = () =>
    t(
      "The server didn't confirm the permission change. Re-read it before sending.",
    );
  const ensureTemplateReadOnly = (
    template: TaskTemplate,
    sessionKey: string,
  ): Promise<boolean> => {
    const key = `read:${sessionKey}:${template.id}`;
    const existing = templatePermissionRequestRef.current;
    if (existing?.key === key) return existing.promise;
    const previous = existing?.promise;
    if (!previous && currentPermission?.mode === "read_only") {
      setTemplatePermission(null);
      return Promise.resolve(true);
    }
    const client = protocol.client;
    const opened = session.opened;
    if (
      !client ||
      !opened ||
      !supportsMethod(
        opened.capabilities,
        CORE_UI_METHODS.PERMISSION_PROFILE_SET,
      )
    ) {
      setTemplatePermission({
        sessionKey,
        action: "read",
        busy: false,
        error: readOnlyPermissionError(),
      });
      return Promise.resolve(false);
    }
    setTemplatePermission({
      sessionKey,
      action: "read",
      busy: true,
      error: null,
    });
    const promise = (async () => {
      const ownerIsCurrent = () =>
        activeSessionClientRef.current === client &&
        activeSessionKeyRef.current === sessionKey &&
        templatePermissionRequestRef.current?.key === key;
      if (previous) await previous;
      try {
        const confirmed = await safety.gatePermissionSet(
          client,
          opened.session_id,
          () => applyTemplateReadOnly(client, opened.session_id),
        );
        if (!ownerIsCurrent()) return false;
        if (!confirmed) throw new Error(permissionUnconfirmedError());
        templatePermissionRequestRef.current = null;
        setTemplatePermission(null);
        return true;
      } catch {
        if (ownerIsCurrent()) {
          templatePermissionRequestRef.current = null;
          setTemplatePermission({
            sessionKey,
            action: "read",
            busy: false,
            error: readOnlyPermissionError(),
          });
        }
        return false;
      }
    })();
    templatePermissionRequestRef.current = { key, promise };
    return promise;
  };
  const restoreTemplatePermission = (
    template: TaskTemplate,
    sessionKey: string,
  ): Promise<boolean> => {
    const origin = templatePermissionOriginRef.current;
    if (!origin || origin.sessionKey !== sessionKey)
      return Promise.resolve(true);
    const key = `restore:${sessionKey}:${template.id}`;
    const existing = templatePermissionRequestRef.current;
    if (existing?.key === key) return existing.promise;
    const previous = existing?.promise;
    if (
      !previous &&
      currentPermission?.mode === origin.selection.mode &&
      currentPermission.network === origin.selection.network
    ) {
      templatePermissionOriginRef.current = null;
      setTemplatePermission(null);
      return Promise.resolve(true);
    }
    const client = protocol.client;
    const opened = session.opened;
    if (
      !client ||
      !opened ||
      !supportsMethod(
        opened.capabilities,
        CORE_UI_METHODS.PERMISSION_PROFILE_SET,
      )
    ) {
      setTemplatePermission({
        sessionKey,
        action: "restore",
        busy: false,
        error: restorePermissionError(),
      });
      return Promise.resolve(false);
    }
    setTemplatePermission({
      sessionKey,
      action: "restore",
      busy: true,
      error: null,
    });
    const promise = (async () => {
      const ownerIsCurrent = () =>
        activeSessionClientRef.current === client &&
        activeSessionKeyRef.current === sessionKey &&
        templatePermissionRequestRef.current?.key === key;
      if (previous) await previous;
      try {
        const confirmed = await safety.gatePermissionSet(
          client,
          opened.session_id,
          () =>
            applyTemplatePermission(
              client,
              opened.session_id,
              origin.selection,
            ),
        );
        if (!ownerIsCurrent()) return false;
        if (!confirmed) throw new Error(permissionUnconfirmedError());
        templatePermissionOriginRef.current = null;
        templatePermissionRequestRef.current = null;
        setTemplatePermission(null);
        return true;
      } catch {
        if (ownerIsCurrent()) {
          templatePermissionRequestRef.current = null;
          setTemplatePermission({
            sessionKey,
            action: "restore",
            busy: false,
            error: restorePermissionError(),
          });
        }
        return false;
      }
    })();
    templatePermissionRequestRef.current = { key, promise };
    return promise;
  };
  const heroPickerRef = useRef<HTMLDivElement>(null);
  const applyTemplate = (
    template: TaskTemplate,
    sessionKey: string,
    sampleFile?: string,
  ) => {
    const prompt = template.copy[preferences.language].prompt;
    const blank = sampleFile && firstTemplateBlank(prompt);
    const text = blank
      ? prompt.slice(0, blank.start) + sampleFile + prompt.slice(blank.end)
      : prompt;
    const previousDraft = draftRef.current;
    draftRef.current = text;
    setDraft(text);
    const enforceReadOnly = shouldEnforceTemplateReadOnly({
      templateAccess: template.access,
      currentMode: currentPermission?.mode,
      pendingDefaultMode:
        permissionDefaultGate?.mode ??
        pendingPermissionDefaultRef.current?.defaults.permissionMode,
      permissionOverridden: false,
      userManuallySelectedPermission:
        manualPermissionSessionsRef.current.has(sessionKey),
    });
    const permissionOverridden =
      template.access === "read" &&
      !enforceReadOnly &&
      currentPermission?.mode !== "read_only";
    setTemplateNotice({
      kind: "applied",
      templateId: template.id,
      sessionKey,
      text,
      previousDraft,
      ...(sampleFile ? { sampleFile } : {}),
      ...(permissionOverridden ? { permissionOverridden: true } : {}),
    });
    if (enforceReadOnly) {
      if (!templatePermissionOriginRef.current && currentPermission) {
        templatePermissionOriginRef.current = {
          sessionKey,
          selection: { ...currentPermission },
        };
      }
      void ensureTemplateReadOnly(template, sessionKey);
    } else if (
      template.access !== "read" &&
      templatePermissionOriginRef.current
    ) {
      void restoreTemplatePermission(template, sessionKey);
    } else if (!templatePermissionRequestRef.current) {
      setTemplatePermission(null);
    }
  };
  useLayoutEffect(() => {
    if (
      templateNotice?.kind !== "applied" ||
      templateNotice.sessionKey !== activeSessionKey
    )
      return;
    const input = composerRef.current;
    if (!input || input.value !== templateNotice.text) return;
    // The draft is in the textarea now. Select before the next keystroke or paste.
    const blank = firstTemplateBlank(input.value);
    input.focus();
    input.setSelectionRange(
      blank?.start ?? input.value.length,
      blank?.end ?? input.value.length,
    );
    input.scrollTop = 0;
  }, [activeSessionKey, templateNotice]);
  const chooseTemplate = (template: TaskTemplate, by: TemplateUseSource) => {
    // Only a person's choice counts as use; restoring a pending pick does not.
    preferences.recordTemplateUse(template.id);
    if (session.opened && activeSessionKey) {
      // A second click on the template already in the box changes nothing,
      // so Undo still returns to the text from before the first click.
      if (
        templateNotice?.kind === "applied" &&
        templateNotice.templateId === template.id &&
        templateNotice.sessionKey === activeSessionKey &&
        draftRef.current === templateNotice.text
      )
        return;
      applyTemplate(template, activeSessionKey);
      return;
    }
    setTemplateNotice({ kind: "pending", templateId: template.id });
    // A click keeps the page where it is: scrolling to the folder field would
    // put "Change server" under the second click of a double click.
    heroPickerRef.current
      ?.querySelector<HTMLElement>(
        "input:not([disabled]), button:not([disabled])",
      )
      ?.focus({ preventScroll: by === "pointer" });
  };
  useEffect(() => {
    if (
      templateNotice?.kind !== "pending" ||
      !session.opened ||
      !activeSessionKey
    )
      return;
    if (templateNotice.launchId) {
      if (launchMatch(session.opened, templateNotice.launchId) !== "exact")
        return;
      if (
        !saveTemplateLaunch(browserStorage("sessionStorage"), connection, null)
      )
        setCommandError(
          t(
            "Could not save the template launch. Check this tab's storage and retry.",
          ),
        );
      setRemoteTemplateDraft(null);
    }
    const template = findTaskTemplate(templateNotice.templateId);
    if (!template || draftRef.current || conversation.timeline.length > 0) {
      setTemplateNotice(null);
      return;
    }
    applyTemplate(template, activeSessionKey, templateNotice.sampleFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateNotice, session.opened, activeSessionKey]);
  const templateHomeNotice: TemplateNotice | null =
    templateNotice?.kind === "pending"
      ? {
          kind: "pending",
          templateId: templateNotice.templateId,
          onCancel: () => setTemplateNotice(null),
        }
      : templateNotice?.kind === "applied" &&
          templateNotice.sessionKey === activeSessionKey
        ? {
            kind: "applied",
            templateId: templateNotice.templateId,
            sampleFile: templateNotice.sampleFile,
            permissionOverridden: templateNotice.permissionOverridden,
            // Undo only while the box still holds the untouched template.
            onUndo:
              draft === templateNotice.text
                ? () => {
                    draftRef.current = templateNotice.previousDraft;
                    setDraft(templateNotice.previousDraft);
                    const template = findTaskTemplate(
                      templateNotice.templateId,
                    );
                    if (template) {
                      void restoreTemplatePermission(
                        template,
                        templateNotice.sessionKey,
                      );
                    }
                    setTemplateNotice(null);
                    composerRef.current?.focus();
                  }
                : undefined,
          }
        : null;
  const templateShortcuts = {
    shortcuts: preferences.templates,
    shortcutsUnsaved: preferences.templatesError !== null,
    onToggleFavorite: preferences.toggleFavoriteTemplate,
  };
  // N78 "My templates": browser-local rows under the drafts' scope. Save
  // opens from a user turn's menu; using a row fills the composer only.
  const [myTemplates, setMyTemplates] = useState<MyTemplate[]>([]);
  const myTemplatePrincipalRef = useRef<{
    endpoint: string;
    principal: string;
  } | null>(null);
  const [sessionOrgPrincipal, setSessionOrgPrincipal] =
    useState<SessionOrganizationPrincipal | null>(null);
  const myTemplateScopeRef = useRef<string | null>(null);
  // One template shelf per workspace: switching workspaces reloads the rows,
  // and the same user's other workspace never sees them (T-0882 rework).
  const myScope = myTemplatePrincipalRef.current
    ? myTemplateScope(
        myTemplatePrincipalRef.current.endpoint,
        myTemplatePrincipalRef.current.principal,
        activeWorkspacePath,
      )
    : null;
  useEffect(() => {
    myTemplateScopeRef.current = myScope;
    setMyTemplates(myScope ? loadMyTemplates(myScope) : []);
  }, [myScope]);
  const [saveTemplateEntry, setSaveTemplateEntry] = useState<{
    prompt: string;
  } | null>(null);
  const saveEntryAsTemplate = useCallback(
    (entry: { body: string }) => setSaveTemplateEntry({ prompt: entry.body }),
    [],
  );
  const myTemplateHandlers = {
    onUse: (my: MyTemplate, by: TemplateUseSource) =>
      chooseTemplate(myTemplateToTaskTemplate(my), by),
    onRename: (id: string, name: string) => {
      const scope = myTemplateScopeRef.current;
      if (scope && renameMyTemplate(scope, id, name)) {
        setMyTemplates(loadMyTemplates(scope));
      }
    },
    onDelete: (id: string) => {
      const scope = myTemplateScopeRef.current;
      if (scope && deleteMyTemplate(scope, id)) {
        setMyTemplates(loadMyTemplates(scope));
      }
    },
  };
  const saveTemplateFromDialog = (
    draft: Omit<MyTemplate, "id" | "createdAt">,
  ) => {
    const scope = myTemplateScopeRef.current;
    if (!scope) {
      setSaveTemplateEntry(null);
      return;
    }
    const template: MyTemplate = {
      ...draft,
      prompt: draft.prompt.slice(0, MY_TEMPLATE_TEXT_LIMIT),
      id: randomUUID(),
      createdAt: Date.now(),
    };
    if (saveMyTemplate(scope, template)) {
      setMyTemplates(loadMyTemplates(scope));
    }
    setSaveTemplateEntry(null);
  };
  // Composer settings row: choosing another folder starts a new session
  // there and carries the unsent text along; a cancelled picker drops it.
  const carryDraftRef = useRef<{ text: string; fromKey: string | null } | null>(
    null,
  );
  useEffect(() => {
    const carry = carryDraftRef.current;
    if (!carry || !session.opened || activeSessionKey === carry.fromKey) return;
    carryDraftRef.current = null;
    if (draftRef.current || conversation.timeline.length > 0) return;
    draftRef.current = carry.text;
    setDraft(carry.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSessionKey, session.opened]);
  const [composerDropping, setComposerDropping] = useState(false);
  const [composerFocused, setComposerFocused] = useState(false);
  const composerWrapRef = useRef<HTMLDivElement>(null);
  const releaseComposerFocus = useCallback(() => {
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      composerWrapRef.current?.contains(active) &&
      !active.closest('[data-dock="true"]')
    ) {
      active.blur();
    }
    setComposerFocused(false);
  }, []);
  useEffect(() => {
    if (showJumpLatest) releaseComposerFocus();
  }, [showJumpLatest, releaseComposerFocus]);
  const handleConversationScroll = useCallback(() => {
    syncConversationFollow();
    const el = conversationScrollRef.current;
    if (
      showJumpLatest &&
      composerFocused &&
      el &&
      el.scrollHeight - el.scrollTop - el.clientHeight >= 48
    ) {
      releaseComposerFocus();
    }
  }, [
    syncConversationFollow,
    conversationScrollRef,
    showJumpLatest,
    composerFocused,
    releaseComposerFocus,
  ]);
  const [attachNotice, setAttachNotice] = useState<{
    sessionKey: string | null;
    text: string;
    /** Answers a send that came too early, so it ends with the uploads. */
    untilUploaded?: boolean;
    officeName?: string | undefined;
  } | null>(null);
  const resumeSession = navigableSessions.reduce<
    (typeof navigableSessions)[number] | undefined
  >((latest, ref) => {
    if (ref.lastOpenedAt <= 0) return latest;
    // With Chat / Code on, only offer a Session of the mode on screen.
    if (mode && (ref.workMode ?? "code") !== mode) return latest;
    if (
      workspaceSessionKey(ref.workspaceRoot, ref.profileId, ref.sessionId) ===
      activeSessionKey
    )
      return latest;
    return !latest || ref.lastOpenedAt > latest.lastOpenedAt ? ref : latest;
  }, undefined);
  const resumeTarget: ResumeTarget | null =
    resumeSession && !navigationBlocked
      ? {
          workspace: workspaceName(resumeSession.workspaceRoot),
          lastOpenedAt: resumeSession.lastOpenedAt,
          onOpen: () =>
            void moveToProductSession(
              workspaceSessionKey(
                resumeSession.workspaceRoot,
                resumeSession.profileId,
                resumeSession.sessionId,
              ),
            ),
        }
      : null;

  // Interrupted and unsent inputs return to their owning Session. Wait for
  // newer text and image selections to clear before consuming a saved restore.
  const interruptedPrompt = conversation.interruptedPrompt;
  const attachmentSnapshot = conversation.attachments?.getSnapshot();
  useEffect(() => {
    if (
      !interruptedPrompt ||
      draftRef.current ||
      attachmentSnapshot?.entries.length
    )
      return;
    const restored = conversation.takeInterruptedPrompt();
    if (restored === null) return;
    draftRef.current = restored;
    setDraft(restored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interruptedPrompt, draft, activeSessionKey, attachmentSnapshot]);

  /** Resolves whether `productSessionId` ended up the active session. */
  const moveToProductSession = async (
    productSessionId: string,
    keepNavigation = false,
  ): Promise<boolean> => {
    setProductRoute(null);
    return openProductSession(productSessionId, keepNavigation);
  };
  /** keepNavigation: a phone's drawer stays open (N77 batch delete). */
  const openProductSession = async (
    productSessionId: string,
    keepNavigation = false,
    listedOutput?: RecentOutputRecord,
  ): Promise<boolean> => {
    const target =
      listedOutput ??
      navigableSessions.find(
        (item) =>
          workspaceSessionKey(
            item.workspaceRoot,
            item.profileId,
            item.sessionId,
          ) === productSessionId,
      );
    if (!target || productSessionId === openingSessionKey) return false;
    if (productSessionId === activeSessionKey) {
      workspaceProduct.cancelPendingNavigation();
      if (workspaceProduct.transitioning) workspaceProduct.cancelLaunch();
      return true;
    }
    if (
      draftCapacityBlocked &&
      productSessionId !== previousActiveSessionKeyRef.current
    )
      return false;
    const outcome = await workspaceProduct.openSession({
      sessionId: target.sessionId,
      cwd: target.workspaceRoot,
      profileId: target.profileId,
      resolveLaunch: false,
    });
    if (outcome === "gone") {
      // T-0707 (r9 F-01): the server no longer has this Session (its delete
      // raced this tab's reload, or another tab deleted it). Drop the stale
      // persisted selection for this mode, forget the id locally, and reload
      // the authoritative listing — other rows' titles settle from the
      // server, and nothing re-opens the deleted id. Real errors never take
      // this arm; only Core's typed `unknown_session` does.
      setKnownSessions(
        forgetKnownSession(
          browserStorage("sessionStorage"),
          connection,
          target.sessionId,
        ),
      );
      if (mode)
        setModeSelectionState((current) => ({ ...current, [mode]: null }));
      setCatalogRefreshNonce((nonce) => nonce + 1);
      return false;
    }
    if (outcome !== "opened") return false;
    if (compact && !keepNavigation) setSidebarCollapsed(true);
    return true;
  };
  const openRecentOutputSession = async (
    record: RecentOutputRecord,
  ): Promise<boolean> => {
    const key = workspaceSessionKey(
      record.workspaceRoot,
      record.profileId,
      record.sessionId,
    );
    if (key !== activeSessionKey && (navigationBlocked || activeTurnId))
      return false;
    const moved = await openProductSession(key, false, record);
    if (!moved) return false;
    if (twoModes) setWorkMode(record.workMode);
    setRevealTurnId(record.turnId);
    setProductRoute(null);
    setSettingsOpen(false);
    revealRemoteSession();
    return true;
  };
  const openGoalSession = async (goal: Goal) => {
    const key = workspaceSessionKey(
      goal.workspaceRoot,
      goal.profileId,
      goal.sessionId,
    );
    // The goal's session may not be listed yet (a new goal, a fresh tab).
    const opened = navigableSessions.some(
      (item) =>
        workspaceSessionKey(
          item.workspaceRoot,
          item.profileId,
          item.sessionId,
        ) === key,
    )
      ? await openProductSession(key)
      : !navigationBlocked &&
        !activeTurnId &&
        (await workspaceProduct.openSession({
          sessionId: goal.sessionId,
          profileId: goal.profileId,
          cwd: goal.workspaceRoot,
          resolveLaunch: false,
        })) === "opened";
    if (!opened) return;
    if (twoModes) setWorkMode("code");
    setProductRoute(null);
    setSettingsOpen(false);
    revealRemoteSession();
  };
  const goalCommands = useMemo(
    () => (goalsRouteActive ? protocol.client?.goalCommands() : undefined),
    [goalsRouteActive, protocol.client],
  );
  const goalImCommands = useMemo(
    () => (goalsRouteActive ? protocol.client?.imChannelCommands() : undefined),
    [goalsRouteActive, protocol.client],
  );
  const dismissSavedLink = () => {
    setSavedLink(null);
    setSavedLinkError(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("session_ref");
    if (activeSessionKey) url.searchParams.set("s", activeSessionKey);
    else url.searchParams.delete("s");
    window.history.replaceState(null, "", url);
  };
  const openSavedLink = async () => {
    const reference = savedLink?.reference;
    if (!reference || !session.authenticated || savedLinkOpening) return;
    if (
      navigationBlocked ||
      activeTurnId ||
      conversation.queue.pending.length
    ) {
      setSavedLinkError(draftCapacityBlocked ? "draft" : "busy");
      return;
    }
    setSavedLinkOpening(true);
    setSavedLinkError(null);
    try {
      const outcome = await workspaceProduct.openSession({
        sessionId: reference.sessionId,
        profileId: reference.profileId,
        cwd: reference.workspaceRoot,
        resolveLaunch: false,
        requireExactWorkspace: true,
      });
      if (outcome === "opened") {
        setSavedLink(null);
        if (compact) setSidebarCollapsed(true);
      } else setSavedLinkError(outcome === "gone" ? "gone" : "failed");
    } finally {
      setSavedLinkOpening(false);
    }
  };
  useEffect(() => {
    if (
      !savedLink ||
      !session.authenticated ||
      session.status !== "connected" ||
      navigationBlocked
    )
      return;
    if (savedLink.key === activeSessionKey) {
      setSavedLink(null);
      return;
    }
    if (activeTurnId || autoLinkAttempted.current) return;
    if (
      !knownSessions.some(
        (item) =>
          workspaceSessionKey(
            item.workspaceRoot,
            item.profileId,
            item.sessionId,
          ) === savedLink.key,
      )
    )
      return;
    autoLinkAttempted.current = true;
    void openSavedLink();
  }, [
    savedLink,
    session.authenticated,
    session.status,
    navigationBlocked,
    activeTurnId,
    activeSessionKey,
    knownSessions,
  ]);
  const workspaceError =
    workspaceProduct.state.error === null
      ? null
      : t(workspaceProduct.state.error);
  const workspaceErrorKind = workspaceProduct.state.errorKind;
  // A launch surface shows the failure beside its exact Session retry action;
  // the sidebar would announce the same failure a second time.
  const launchSurfaceShowsError =
    Boolean(workspaceProduct.launch.decision) ||
    (codingCapabilities.sessionCreationAvailable &&
      (workspacePicker.open || !session.opened));
  const sidebarError = launchSurfaceShowsError ? null : workspaceError;
  const savedLinkPanel = savedLink ? (
    savedLink.reference ? (
      <SurfaceBoundary
        fallback={<DeferredSurface label="Loading saved conversation…" />}
      >
        <SavedSessionLinkPanel
          reference={savedLink.reference}
          serverOrigin={connection.endpoint}
          opening={savedLinkOpening}
          error={
            savedLinkError
              ? {
                  draft: t(
                    "Send or clear this input before opening another conversation. Copy it first if you want to keep it.",
                  ),
                  busy: t(
                    "Finish the current response and remove queued messages before opening this conversation.",
                  ),
                  gone: t(
                    "This conversation is no longer available on this server.",
                  ),
                  failed:
                    workspaceError ??
                    t("This session could not be opened. Try again."),
                }[savedLinkError]
              : workspaceError
          }
          onOpen={() => void openSavedLink()}
          onDismiss={dismissSavedLink}
        />
      </SurfaceBoundary>
    ) : (
      <section className={productStyles.sessionUnavailable} role="alert">
        <strong>{t("This conversation link is invalid")}</strong>
        <p>
          {t(
            "It does not contain a complete server workspace and conversation reference.",
          )}
        </p>
        <button type="button" onClick={dismissSavedLink}>
          {t("Dismiss link")}
        </button>
      </section>
    )
  ) : null;
  const onDesktopWorkspaceCreated = useRef<((id: string) => void) | null>(null);
  const sessionCreationRef = useRef<{
    connection: typeof connectionIdentity;
    path: string;
    id: string;
    pending: boolean;
  } | null>(null);
  const createSessionInWorkspace = async (
    workspacePath: string,
    template?: TaskTemplate,
    options?: { preferExisting?: boolean; worktree?: boolean },
  ): Promise<WorkspaceOpenOutcome | null> => {
    if (
      !codingCapabilities.sessionCreationAvailable ||
      navigationBlocked ||
      sessionCreationRef.current?.pending ||
      !workspacePath.trim()
    )
      return null;
    const path = workspacePath.trim();
    const preferExisting =
      options?.preferExisting === true &&
      !onDesktopWorkspaceCreated.current &&
      !template &&
      templateNotice?.kind !== "pending" &&
      !carryDraftRef.current;
    let attempt = sessionCreationRef.current;
    if (attempt?.connection !== connectionIdentity || attempt.path !== path) {
      const saved = loadTemplateLaunch(
        browserStorage("sessionStorage"),
        connection,
      );
      attempt = {
        connection: connectionIdentity,
        path,
        id:
          saved?.workspacePath === path ? saved.sessionId : freshWebSessionId(),
        pending: false,
      };
      sessionCreationRef.current = attempt;
    }
    attempt.pending = true;
    try {
      if (template) {
        const launch = {
          sessionId: attempt.id,
          workspacePath: path,
          templateId: template.id,
        };
        if (
          !saveTemplateLaunch(
            browserStorage("sessionStorage"),
            connection,
            launch,
          )
        ) {
          setRemoteError(
            t(
              "Could not save the template launch. Check this tab's storage and retry.",
            ),
          );
          return null;
        }
        setRemoteTemplateDraft(launch);
      } else if (
        loadTemplateLaunch(browserStorage("sessionStorage"), connection)
          ?.sessionId === attempt.id
      ) {
        if (
          !saveTemplateLaunch(
            browserStorage("sessionStorage"),
            connection,
            null,
          )
        ) {
          setRemoteError(
            t(
              "Could not save the template launch. Check this tab's storage and retry.",
            ),
          );
          return null;
        }
        setRemoteTemplateDraft(null);
        setTemplateNotice(null);
      }
      const outcome = await openSessionWithDefaults(
        attempt.id,
        path,
        preferExisting,
      );
      if (outcome !== "opened" && outcome !== "awaiting_choice") {
        return outcome;
      }
      if (template)
        setTemplateNotice({
          kind: "pending",
          templateId: template.id,
          launchId: attempt.id,
        });
      if (!template && !preferExisting)
        onDesktopWorkspaceCreated.current?.(attempt.id);
      sessionCreationRef.current = null;
      if (outcome === "opened" && compact) setSidebarCollapsed(true);
      setWorkspacePicker((current) => ({ ...current, open: false }));
      revealRemoteSession();
      if (outcome === "opened") {
        requestAnimationFrame(() => composerRef.current?.focus());
      }
      return outcome;
    } finally {
      // A failed open can already exist on the server; retry that same ID.
      attempt.pending = false;
    }
  };
  // T-0361: a phone starts a fresh session inside a folder it already
  // watches. One create at a time, and a refused open says so instead of
  // pretending a session exists.
  const newRemoteSession = async (
    workspacePath: string,
    template?: TaskTemplate,
  ) => {
    if (remoteCreating || sessionCreationRef.current?.pending) return;
    setRemoteError(null);
    setRemoteCreating(workspacePath);
    try {
      const outcome = await createSessionInWorkspace(workspacePath, template);
      if (outcome !== "opened" && outcome !== "awaiting_choice") {
        setRemoteError(
          (current) => current ?? t("Could not create the session. Try again."),
        );
      }
    } finally {
      setRemoteCreating(null);
    }
  };
  /**
   * §4.4 creation-only defaults (case 22): the sandbox draft rides the open
   * seam; the permission mode is applied ONCE, when the created session is
   * open (the effect below), via the same permission/profile/set path the
   * pane's Permissions section uses. Re-opening an existing session never
   * enters this function, and the per-launch marker blocks a second apply.
   */
  const openSessionWithDefaults = async (
    sessionId: string,
    workspacePath: string,
    preferExisting = false,
  ): Promise<WorkspaceOpenOutcome> => {
    const defaults = sessionDefaults;
    if (defaults && !appliedDefaultsForSession.current.has(sessionId))
      pendingPermissionDefaultRef.current = { launchId: sessionId, defaults };
    return workspaceProduct.openSession({
      sessionId,
      cwd: workspacePath,
      ...(preferExisting ? { preferExisting: true } : {}),
      ...(defaults?.sandbox.enabled
        ? {
            sandbox: {
              enabled: true,
              network_access: defaults.sandbox.networkAccess,
              read_allow_paths: defaults.sandbox.readAllowPaths,
            },
          }
        : {}),
    });
  };

  /**
   * One permission/profile/set for a created session (§7 New-session
   * defaults). The session stays gated until the server confirms it: no
   * connection, an error, `applied: false` or another session's reply all
   * leave it failed, with a retry, never marked applied.
   */
  const applyPermissionDefault = (
    sessionId: string,
    gate: Pick<PermissionDefaultGate, "mode" | "network">,
  ) => {
    const applying = { mode: gate.mode, network: gate.network };
    setPermissionDefaultGates((gates) => ({
      ...gates,
      [sessionId]: { ...applying, phase: "applying" },
    }));
    // The CREATED session id, never the render's previously selected one.
    void confirmPermissionDefault(protocol.client, sessionId, applying)
      .then(() => {
        setPermissionDefaultGates((gates) =>
          withoutPermissionDefaultGate(gates, sessionId),
        );
        if (openedSessionIdRef.current === sessionId)
          return safety.refreshPermission();
      })
      .catch(() =>
        setPermissionDefaultGates((gates) =>
          // Cleared meanwhile (the server reported the default in effect).
          gates[sessionId]
            ? { ...gates, [sessionId]: { ...applying, phase: "failed" } }
            : gates,
        ),
      );
  };
  // The created session is open: apply its defaults once, under the id the
  // server opened it with (the launch id bound to its resolved profile).
  useEffect(() => {
    const pending = pendingPermissionDefaultRef.current;
    const opened = session.opened;
    if (!pending || !opened) return;
    const match = launchMatch(opened, pending.launchId);
    if (match === "none") return;
    pendingPermissionDefaultRef.current = null;
    if (appliedDefaultsForSession.current.has(pending.launchId)) return;
    appliedDefaultsForSession.current.add(pending.launchId);
    const gate = {
      mode: pending.defaults.permissionMode,
      network: pending.defaults.network,
    };
    // The launch opened under another profile: never send the default to
    // that id; the session stays blocked instead.
    if (match === "other-profile")
      setPermissionDefaultGates((gates) => ({
        ...gates,
        [opened.session_id]: { ...gate, phase: "other-profile" },
      }));
    else applyPermissionDefault(opened.session_id, gate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.opened]);
  // A gated session whose server-confirmed permission already is the default
  // (set by hand, or the server's own) needs nothing more.
  useEffect(() => {
    const result = safety.permission.result;
    const gate = result ? permissionDefaultGates[result.session_id] : undefined;
    if (
      result &&
      gate &&
      result.current.mode === gate.mode &&
      result.current.network === gate.network
    )
      setPermissionDefaultGates((gates) =>
        withoutPermissionDefaultGate(gates, result.session_id),
      );
  }, [safety.permission.result, permissionDefaultGates]);
  // T-0666: this Session's permission change is not confirmed yet.
  const permissionTransition = safety.permission.transition;
  const openedSessionId = session.opened?.session_id;
  // Opened, but the apply effect above has not run yet: same matching.
  const pendingLaunchMatch =
    session.opened && pendingPermissionDefaultRef.current
      ? launchMatch(
          session.opened,
          pendingPermissionDefaultRef.current.launchId,
        )
      : "none";
  const permissionDefaultGate =
    openedSessionId === undefined
      ? undefined
      : (permissionDefaultGates[openedSessionId] ??
        (pendingPermissionDefaultRef.current && pendingLaunchMatch !== "none"
          ? ({
              mode: pendingPermissionDefaultRef.current.defaults.permissionMode,
              network: pendingPermissionDefaultRef.current.defaults.network,
              phase:
                pendingLaunchMatch === "exact" ? "applying" : "other-profile",
            } satisfies PermissionDefaultGate)
          : undefined));
  const sessionWorkspaces = recentWorkspaces.filter(
    (workspace, index, workspaces) =>
      workspaces.findIndex((candidate) => candidate.path === workspace.path) ===
      index,
  );
  /** N83: back to a recent workspace's newest session, else one there. */
  const openRecentWorkspace = async (workspace: RecentWorkspacePath) => {
    if (
      !onDesktopWorkspaceCreated.current &&
      workspace.latestSession &&
      (await moveToProductSession(workspace.latestSession.key))
    ) {
      setWorkspacePicker((current) => ({ ...current, open: false }));
      return;
    }
    await createSessionInWorkspace(workspace.path, undefined, {
      preferExisting: true,
    });
  };
  /** N83: off this browser's recent list; nothing changes on the server. */
  const removeRecentWorkspace = (workspace: RecentWorkspacePath) =>
    changeRecents((storage, namespace) =>
      forgetWorkspace(storage, namespace, workspace.path),
    );
  const applyActiveTeamEffect = (
    effect: "none" | "downgrade" | "revoke" | "restore_editor",
  ) => {
    if (effect === "revoke") {
      for (const item of conversation.queue.pending) {
        conversation.cancelQueuedPrompt(item.turnId);
      }
      conversation.setTimeline(() => []);
      setDraft("");
      setLiveSeatOverride(null);
      setRevokedSession({
        sessionId: teamOpenedSessionId,
        workspaceRoot: teamOpenedWorkspaceRoot,
      });
      setTeamRevocationNotice("revoked");
    } else if (effect === "downgrade") {
      for (const item of conversation.queue.pending) {
        conversation.cancelQueuedPrompt(item.turnId);
      }
      setLiveSeatOverride({
        sessionId: teamOpenedSessionId,
        workspaceRoot: teamOpenedWorkspaceRoot,
        seat: "reviewer",
      });
      setTeamRevocationNotice("downgraded");
    } else if (effect === "restore_editor") {
      setLiveSeatOverride(null);
      setRevokedSession(null);
    }
  };
  const forgetRevokedWorkspace = (target: RecentTarget) => {
    removeRecentWorkspace(target);
    const matching = knownSessions.filter((ref) =>
      pathMatchesRoot(ref.workspaceRoot, target.path),
    );
    for (const ref of matching) {
      if (ref.sessionId !== teamOpenedSessionId) {
        workspaceProduct.evictSession(ref.sessionId);
      }
      setKnownSessions(
        forgetKnownSession(
          browserStorage("sessionStorage"),
          connection,
          ref.sessionId,
        ),
      );
    }
  };
  const teamReconcileRef = useRef({
    applyActiveTeamEffect,
    forgetRevokedWorkspace,
    recentWorkspaces,
    teamOpenedSessionId,
    teamOpenedWorkspaceRoot,
    openedHasTeamSeat: Boolean(seatOfOpened(session.opened)),
    teamSeat,
  });
  teamReconcileRef.current = {
    applyActiveTeamEffect,
    forgetRevokedWorkspace,
    recentWorkspaces,
    teamOpenedSessionId,
    teamOpenedWorkspaceRoot,
    openedHasTeamSeat: Boolean(seatOfOpened(session.opened)),
    teamSeat,
  };
  useEffect(() => {
    if (sharedWorkspaces.status !== "ready") return;
    const ctx = teamReconcileRef.current;
    const reconciled = reconcileWorkspacesSnapshot({
      previousKnownById: knownTeamWorkspacesRef.current,
      workspaces: sharedWorkspaces.workspaces,
      pendingEvents: pendingTeamRevocationsRef.current,
      recentWorkspaces: ctx.recentWorkspaces,
      openedSessionId: ctx.teamOpenedSessionId,
      openedWorkspaceRoot: ctx.teamOpenedWorkspaceRoot,
      openedHasTeamSeat: ctx.openedHasTeamSeat,
      currentSeat: ctx.teamSeat,
    });
    knownTeamWorkspacesRef.current = reconciled.nextKnownById;
    setKnownTeamWorkspaces(new Map(reconciled.nextKnownById));
    setSharedByRoot(reconciled.activeByRoot);
    if (pendingTeamRevocationsRef.current.length > 0) {
      pendingTeamRevocationsRef.current = [];
      setPendingTeamRevocations([]);
    }
    for (const target of reconciled.removeRecents) {
      ctx.forgetRevokedWorkspace(target);
    }
    ctx.applyActiveTeamEffect(reconciled.activeEffect);
  }, [sharedWorkspaces]);
  useTeamGrantRevocations(teamClient, (event) => {
    setMembershipRevision((revision) => revision + 1);
    const resolution = resolveRevocationEvent({
      event,
      knownById: knownTeamWorkspacesRef.current,
      recentWorkspaces,
      openedSessionId: teamOpenedSessionId,
      openedWorkspaceRoot: teamOpenedWorkspaceRoot,
      openedHasTeamSeat: Boolean(seatOfOpened(session.opened)),
    });
    for (const target of resolution.removeRecents) {
      forgetRevokedWorkspace(target);
    }
    if (
      event.workspace_id &&
      knownTeamWorkspacesRef.current.has(event.workspace_id)
    ) {
      const updated = new Map(knownTeamWorkspacesRef.current);
      const current = updated.get(event.workspace_id)!;
      if (!event.new_seat) {
        updated.delete(event.workspace_id);
      } else {
        updated.set(event.workspace_id, { ...current, seat: event.new_seat });
      }
      knownTeamWorkspacesRef.current = updated;
      setKnownTeamWorkspaces(new Map(updated));
      setSharedByRoot(sharedWorkspacesByRoot(updated.values()));
    } else if (!event.workspace_id && !event.new_seat) {
      knownTeamWorkspacesRef.current = new Map();
      setKnownTeamWorkspaces(new Map());
      setSharedByRoot(new Map());
    }
    if (resolution.deferEvent) {
      const nextPending = [
        ...pendingTeamRevocationsRef.current,
        resolution.deferEvent,
      ];
      pendingTeamRevocationsRef.current = nextPending;
      setPendingTeamRevocations(nextPending);
    }
    applyActiveTeamEffect(resolution.activeEffect);
  });
  const switchWorkMode = (next: WorkMode) => {
    if (next === mode) return;
    setWorkMode(next);
    setProductRoute(null);
    setModeRestoreGone(null);
    const target = modeSelections[next];
    const root = target ? selectionScope(target)?.workspaceRoot : undefined;
    setModeRestore(
      target
        ? {
            mode: next,
            key: target,
            before:
              next === "chat"
                ? chatCatalog
                : root === undefined
                  ? undefined
                  : sessionCatalog.get(root),
          }
        : null,
    );
  };
  const sessionOrg = useSessionOrganization(sessionOrgPrincipal, mode);
  /** Deletes one session row; resolves to its error, or null once deleted.
      A batch (N77) reads the session lists again once, at its end. */
  /**
   * batch (N77): the bar refreshes the list once at the end, and a phone's
   * drawer stays open on the batch's report.
   */
  const deleteSessionRow = async (
    rowKey: string,
    batch = false,
  ): Promise<RowError | null> => {
    const reference = parseSavedSessionReference(rowKey);
    if (!reference) return t("Could not delete this session.");
    const sessionId = reference.sessionId;
    // Another tab or client may be running it; the server
    // would keep writing to a conversation shown as gone.
    const running = [...sessionCatalog.values()].some((workspace) =>
      workspace.sessions.some(
        (row) => row.sessionId === sessionId && row.activeTurn,
      ),
    );
    if (running) return t("Stop this session’s work first.");
    const outcome = await workspaceProduct.deleteSession(sessionId);
    if (outcome.kind === "done") {
      if (session.opened?.session_id === sessionId && resumeSession) {
        await moveToProductSession(
          workspaceSessionKey(
            resumeSession.workspaceRoot,
            resumeSession.profileId,
            resumeSession.sessionId,
          ),
          batch,
        );
      }
      workspaceProduct.evictSession(sessionId);
      setKnownSessions(
        forgetKnownSession(
          browserStorage("sessionStorage"),
          connection,
          sessionId,
        ),
      );
      setDeletedSessionIds((current) =>
        current.includes(sessionId) ? current : [...current, sessionId],
      );
      sessionOrg.pruneDeleted(rowKey);
      if (!batch) setCatalogRefreshNonce((current) => current + 1);
      return null;
    }
    return outcome.kind === "failed"
      ? {
          message: t("The server did not delete this session. Try again."),
          failure: failureFacts(outcome.error),
        }
      : t("Could not delete this session.");
  };
  /** N77: one conversation in Export conversation's Markdown; "" when empty. */
  const exportSessionMarkdown = async (rowKey: string, title: string) => {
    const reference = parseSavedSessionReference(rowKey);
    const client = protocol.client;
    if (!reference || !client)
      throw new Error("Could not export this session.");
    const { loadTranscript, transcriptMarkdown } =
      await import("../features/transcript-export/transcript.ts");
    const transcript = await loadTranscript({
      client,
      sessionId: reference.sessionId,
    });
    return transcript.sections.length || transcript.files.length
      ? transcriptMarkdown(transcript, title, t)
      : "";
  };
  // A batch awaits each delete: it calls the newest closure, which knows
  // which session is open after the previous one moved away.
  const deleteSessionRowRef = useRef(deleteSessionRow);
  deleteSessionRowRef.current = deleteSessionRow;
  // The server's listing that would hold the remembered Session, fetched after
  // the switch; null while it is on its way.
  const restoreListing = (restore: {
    mode: WorkMode;
    key: string;
    before: unknown;
  }) => {
    if (restore.mode === "chat") {
      if (!chatAvailable) return [];
      return chatCatalog.status === "off" || chatCatalog === restore.before
        ? null
        : chatSessions;
    }
    // Without the server's listing only this tab's own Sessions are known.
    if (!supportsWorkspaceSessionCatalog(session.capabilities))
      return navigableSessions;
    const root = selectionScope(restore.key)?.workspaceRoot;
    const listing = root === undefined ? undefined : sessionCatalog.get(root);
    if (!listing)
      return recentWorkspaces.some((workspace) => workspace.path === root)
        ? null
        : [];
    if (catalogListing(listing)) return null;
    // A server that lists no scope for this workspace: what this tab knows.
    if (listing.status === "unscoped") return navigableSessions;
    return listing === restore.before
      ? null
      : listing.sessions.filter(
          (row) => !deletedSessionIds.includes(row.sessionId),
        );
  };
  useEffect(() => {
    if (!modeRestore) return;
    // The user moved on, or that mode already shows one of its Sessions.
    if (
      mode !== modeRestore.mode ||
      (openedMode === modeRestore.mode && activeSessionKey !== null)
    ) {
      setModeRestore(null);
      return;
    }
    const verdict = modeRestoreVerdict(
      modeRestore.key,
      restoreListing(modeRestore),
      catalogProfileId,
    );
    if (verdict === "wait") return;
    setModeRestore(null);
    if (verdict === "open") {
      void moveToProductSession(modeRestore.key);
      return;
    }
    const gone = modeRestore.mode;
    setModeSelectionState((current) => ({ ...current, [gone]: null }));
    setModeRestoreGone(gone);
    // The server's own listing no longer has it (deleted in another tab, for
    // one): this tab stops offering it as well.
    const scope = selectionScope(modeRestore.key);
    if (scope?.profileId === catalogProfileId)
      setKnownSessions(
        forgetKnownSession(
          browserStorage("sessionStorage"),
          connection,
          scope.sessionId,
        ),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    modeRestore,
    mode,
    openedMode,
    activeSessionKey,
    navigableSessions,
    sessionCatalog,
    chatCatalog,
  ]);
  const openNotifiedSession = (scope: BackgroundTurnSessionScope) => {
    const key = workspaceSessionKey(
      scope.workspaceRoot,
      scope.profileId,
      scope.sessionId,
    );
    void moveToProductSession(key).then((moved) => {
      if (!moved) return;
      if (twoModes) setWorkMode(chatKeys.has(key) ? "chat" : "code");
      setSettingsOpen(false);
      revealRemoteSession();
      if (compact) setSidebarCollapsed(true);
    });
  };
  const activity = activityRows.length ? (
    <SessionActivity
      rows={activityRows}
      onOpen={openNotifiedSession}
      disabled={workspaceProduct.transitioning}
    />
  ) : null;
  /**
   * A new chat: the server makes its folder, then it opens like any Session,
   * gated until the server confirms read-only with no network.
   */
  // T-0731 (T-0720 F-02): a fresh tab without any opened Session has no
  // profile id in scope (opened/profile/known-Session fallbacks are all
  // empty), and a silent no-op was the button's only answer. Resolve the
  // server's default profile the same way a launch does: `launch/resolve`
  // against the remembered workspace — or, when this tab remembers none, the
  // server's own current folder (the directory the chooser is showing).
  const resolveChatProfile = async (
    client: NonNullable<typeof protocol.client>,
  ): Promise<string | null> => {
    if (!supportsMethod(session.capabilities, CORE_UI_METHODS.LAUNCH_RESOLVE))
      return null;
    let cwd =
      activeWorkspacePath || connection.cwd || recentWorkspaces[0]?.path || "";
    if (!cwd) {
      if (!supportsMethod(session.capabilities, "onboarding/workspace_list"))
        return null;
      // N90: a failed read throws, so it is not reported as "no setup".
      const listed = await client.listWorkspaceFolders({ path: null });
      cwd = listed.canonical_path;
    }
    const decision = await client.resolveLaunch({ cwd });
    return decision.decision === "resume" || decision.decision === "activate"
      ? (decision.resolved_profile ?? null)
      : null;
  };
  /** With a template, the new chat opens with it in the message box. */
  const createChat = async (template?: TaskTemplate) => {
    const client = protocol.client;
    if (!newChatAvailable || !client || chatCreating || navigationBlocked)
      return;
    const fail = (text: string) =>
      chatOnScreen ? setCommandError(text) : setChatError(text);
    setChatCreating(true);
    setChatError(null);
    // A missing profile is RESOLVABLE, not a silent no-op (F-02); when the
    // server genuinely has none, the guidance says what to do next.
    let profileId: string | null = catalogProfileId;
    if (!profileId) {
      try {
        profileId = await resolveChatProfile(client);
      } catch {
        setChatCreating(false);
        fail(
          t(
            "Could not read this server's model setup, so no chat was started. Try again; if it keeps failing, copy the diagnostics from Help.",
          ),
        );
        return;
      }
    }
    if (!profileId) {
      setChatCreating(false);
      fail(
        t(
          "No usable model setup yet. Open a Code session once to finish setup, then start a chat.",
        ),
      );
      return;
    }
    const launchId = freshWebSessionId();
    const sessionId = bindWebSessionIdToProfile(launchId, profileId);
    try {
      const created = await client.createChat({
        session_id: sessionId,
        profile_id: profileId,
      });
      if (created.session_id !== sessionId || created.profile_id !== profileId)
        throw new Error("The server created another chat");
      pendingPermissionDefaultRef.current = {
        launchId,
        defaults: CHAT_PERMISSION_DEFAULTS,
      };
      setWorkMode("chat");
      setProductRoute(null);
      const outcome = await workspaceProduct.openSession({
        sessionId,
        cwd: created.workspace_root,
        profileId,
        resolveLaunch: false,
      });
      if (outcome !== "opened") {
        pendingPermissionDefaultRef.current = null;
        fail(t("Could not open the new chat. Try again."));
        return;
      }
      if (compact) setSidebarCollapsed(true);
      // Filled only into this chat, never the Code session behind it.
      if (template)
        setTemplateNotice({
          kind: "pending",
          templateId: template.id,
          launchId,
        });
      requestAnimationFrame(() => composerRef.current?.focus());
      return sessionId;
    } catch {
      fail(t("Could not start a new chat. Try again."));
    } finally {
      setChatCreating(false);
    }
  };
  // File launches also work on the standard workspace UI without Chat mode.
  const desktopFolder =
    session.opened?.workspace_root ||
    activeWorkspacePath ||
    recentWorkspaces[0]?.path;
  const desktopCanStart =
    newChatAvailable ||
    Boolean(codingCapabilities.sessionCreationAvailable && desktopFolder);
  const createDesktopSession = async (): Promise<string | undefined> => {
    if (newChatAvailable) return createChat();
    if (
      !desktopFolder ||
      !codingCapabilities.sessionCreationAvailable ||
      navigationBlocked
    )
      return;
    const id = freshWebSessionId();
    const opened = await openSessionWithDefaults(id, desktopFolder);
    if (opened !== "opened" && opened !== "awaiting_choice") return;
    revealRemoteSession();
    return id;
  };
  const matchesDesktopSession = (id: string) => {
    const opened = session.opened;
    return Boolean(opened && launchMatch(opened, id) === "exact");
  };
  const requestNewSession = (workspaceId?: string, forcePicker = false) => {
    if (mode === "chat") {
      void createChat();
      return;
    }
    if (!codingCapabilities.sessionCreationAvailable || navigationBlocked)
      return;
    if (compact) setSidebarCollapsed(true);
    // Default to the active or most recently used Code workspace so starting a
    // session is one click instead of re-picking the same folder every time.
    const rememberedPath =
      (openedMode !== "chat" ? activeWorkspacePath : null) ||
      recentWorkspaces[0]?.path ||
      null;
    const workspace = workspaceId
      ? sessionWorkspaces.find((candidate) => candidate.id === workspaceId)
      : forcePicker
        ? null
        : ((rememberedPath
            ? sessionWorkspaces.find(
                (candidate) => candidate.path === rememberedPath,
              )
            : null) ??
          sessionWorkspaces[0] ??
          null);
    if (workspace) {
      createSessionInWorkspace(workspace.path);
      return;
    }
    if (workspaceId && workspaceId === activeWorkspacePath) {
      createSessionInWorkspace(activeWorkspacePath);
      return;
    }
    if (!forcePicker && rememberedPath) {
      createSessionInWorkspace(rememberedPath);
      return;
    }
    setWorkspacePicker({ open: true, view: "choose" });
  };
  const initialPermissionsRef = useRef(
    new Map<string, PermissionProfileSelection>(),
  );
  const defaultPermission = useMemo(() => {
    const result = safety.permission.result;
    if (!activeSessionKey || !result) return undefined;
    const key = `${protocol.authorityKey}:${activeSessionKey}`;
    const initial = initialPermissionsRef.current.get(key);
    if (initial) return initial;
    initialPermissionsRef.current.set(key, result.current);
    return result.current;
  }, [
    activeSessionKey,
    protocol.authorityKey,
    safety.permission.result?.session_id,
  ]);
  const currentPermission = safety.permission.result?.current;
  const editSession = session.opened?.session_id;
  const deliveredTextCommands = useMemo(() => {
    if (
      !session.connected ||
      !protocol.client ||
      !editSession ||
      !session.capabilities
    )
      return null;
    return protocol.client.deliveredTextCommands(
      editSession,
      session.capabilities,
    );
  }, [
    protocol.client,
    protocol.authorityKey,
    session.connected,
    editSession,
    session.capabilities,
  ]);
  const mayEditDeliveredText = Boolean(
    editSession &&
    !teamReviewer &&
    !remote &&
    tabLock.state.kind !== "held-elsewhere" &&
    !navigationBlocked &&
    !permissionDefaultGate &&
    !permissionTransition &&
    !safety.permission.busy &&
    !safety.permission.error &&
    safety.permission.result?.session_id === editSession &&
    (currentPermission?.mode === "workspace_write" ||
      currentPermission?.mode === "danger_full_access"),
  );
  // T-0359: a phone may follow up on a session it opened, but only honestly —
  // the server must be able to start turns and the session must be writable.
  // The phone may never widen access (the permission filter below), so a
  // read-only session shows this reason instead of an inviting composer.
  // N175: a reviewer seat reads and downloads but never sends work; the
  // composer explains instead of inviting a prompt the server would deny.
  const reviewerBlockedReason = teamSeatIsReviewer
    ? t(
        "You have a read-only reviewer seat in this workspace. Ask an editor to make changes.",
      )
    : teamPendingLock
      ? t("Checking workspace access…")
      : null;
  const phoneSendBlockedReason = remote
    ? !codingCapabilities.turnStartAvailable
      ? t("This server cannot start coding turns")
      : currentPermission?.mode === "read_only"
        ? t(
            "This session is read-only. A phone cannot send work; switch it to write access from the computer.",
          )
        : null
    : null;
  const canRecoverTurn =
    !teamReviewer &&
    session.connected &&
    codingCapabilities.turnStartAvailable &&
    !activeTurnId &&
    !conversation.queue.pending.length &&
    !conversation.turnRecovery &&
    !phoneSendBlockedReason &&
    !navigationPending &&
    !workspaceProduct.transitioning &&
    !profileMutationBusy &&
    tabLock.state.kind !== "held-elsewhere" &&
    !draft &&
    !attachmentSnapshot?.entries.length &&
    !interactions.approval &&
    !interactions.question &&
    !permissionDefaultGate &&
    !safety.permissionHeld(session.opened?.session_id ?? "");
  const projectedPermissionOptions = permissionOptions(
    safety.permission.result,
    defaultPermission,
  )
    // The phone may narrow a session's access, never widen it; raising
    // permissions stays on the computer.
    .filter(
      (option) =>
        !remote ||
        (option.mode === currentPermission?.mode &&
          option.network === currentPermission.network) ||
        !isPermissionEscalation(option, currentPermission),
    )
    .map((option) => ({
      ...option,
      modeLabel: t(option.modeLabel),
      networkLabel: t(option.networkLabel),
    }));
  const projectedModelGroups = modelGroups(models.state.models);
  const modelFactSources = useModelFactSources({
    client: protocol.client,
    capabilities: session.capabilities,
    profileId: catalogProfileId,
    models: models.state.models,
  });
  const currentProfileModel = selectedModel(models.state.models);
  const selectedProfileEntry = models.state.models.find(
    (model) => model.selected,
  );
  const profileModelLabel = selectedProfileEntry
    ? selectedProfileEntry.title || selectedProfileEntry.model
    : null;
  const runtimeModelLabel = session.opened?.model ?? null;
  const selectModel = async (selection: ModelSelection) => {
    const target = findModel(models.state.models, selection);
    if (!target) return;
    await models.select(target);
  };
  const permissionControl = safety.permission.available
    ? {
        state: permissionControlState(safety.permission),
        options: projectedPermissionOptions,
        allowReselect: permissionDefaultGate?.phase === "failed",
        selectedId: currentPermission
          ? permissionOptionId(
              currentPermission.mode,
              currentPermission.network,
            )
          : null,
        busy: safety.permission.busy || permissionTransition === "applying",
        locked:
          runtimeMutationBlocked ||
          (Boolean(permissionTransition) &&
            permissionTransition !== "applying") ||
          (templatePermission?.sessionKey === activeSessionKey &&
            templatePermission.busy) ||
          !safety.permission.editable,
        labels: translateLabels(PERMISSION_LABELS, t),
        riskCopy: translateLabels(PERMISSION_RISK_COPY, t),
        onSelect: (option: (typeof projectedPermissionOptions)[number]) => {
          const selectedSessionKey = activeSessionKey;
          const selectedSessionId = session.opened?.session_id;
          void safety
            .updatePermission({
              mode: option.mode,
              network: option.network,
            })
            .then((applied) => {
              if (!applied) return;
              if (selectedSessionKey) {
                manualPermissionSessionsRef.current.add(selectedSessionKey);
                if (
                  templatePermissionOriginRef.current?.sessionKey ===
                  selectedSessionKey
                ) {
                  templatePermissionOriginRef.current = null;
                }
                setTemplatePermission((current) =>
                  current?.sessionKey === selectedSessionKey ? null : current,
                );
                setTemplateNotice((current) =>
                  current?.kind === "applied" &&
                  current.sessionKey === selectedSessionKey
                    ? { ...current, permissionOverridden: true }
                    : current,
                );
              }
              if (selectedSessionId) {
                setPermissionDefaultGates((gates) =>
                  gates[selectedSessionId]?.phase === "failed"
                    ? withoutPermissionDefaultGate(gates, selectedSessionId)
                    : gates,
                );
              }
            });
        },
        onRetry: () => void safety.rereadPermission(),
      }
    : null;
  // T-E: a chat's file outputs. Only offered where the server lets this tab
  // SET the open chat's permission (negotiated + editable + not the phone);
  // everywhere else the chat keeps inline drafts and no control is shown.
  const renderChatFileOutputs = (afterDeniedWrite = false) =>
    chatOnScreen &&
    safety.permission.available &&
    safety.permission.editable &&
    !remote ? (
      <ChatFileOutputsControl
        afterDeniedWrite={afterDeniedWrite}
        permission={safety.permission}
        error={safety.permission.error}
        disabled={runtimeMutationBlocked}
        onEnable={() => void safety.updatePermission(FILE_OUTPUTS_ENABLE)}
        onRevoke={() => void safety.updatePermission(FILE_OUTPUTS_REVOKE)}
        onRefresh={() => void safety.rereadPermission()}
      />
    ) : null;
  const chatFileOutputsControl = renderChatFileOutputs();
  const recoverFileOutput =
    chatFileOutputsControl &&
    currentPermission?.mode === "read_only" &&
    latestChatWriteDenied(conversation.timeline, activeTurnId);
  // Only what the server proves about each model; see model-facts.ts.
  const factsFor = (model?: ProfileLlmModel): ModelFacts =>
    model && modelFactSources
      ? modelFacts(model, modelFactSources.catalog, modelFactSources.config)
      : {};
  const modelLocale = preferences.language === "zh" ? "zh-CN" : "en-US";
  const labelsFor = (facts: ModelFacts) =>
    modelFactLabels(facts, t, modelLocale);
  const defaultModelFacts = factsFor(selectedProfileEntry);
  const modelGroupsWithFacts = projectedModelGroups.map((group) => ({
    ...group,
    models: group.models.map((option) => {
      const model = models.state.models.find(
        (entry) =>
          entry.provider === group.id && modelOptionId(entry) === option.id,
      );
      const facts = factsFor(model);
      return {
        ...option,
        facts: [
          ...labelsFor(facts),
          ...modelPriceLabels(facts, defaultModelFacts, t, modelLocale),
        ],
      };
    }),
  }));
  // A session model override uses the active route, even when another route
  // advertises the same name. Never borrow that other route's limits.
  const servingFacts = factsFor(
    runtimeModelLabel
      ? models.state.models.find(
          (entry) =>
            entry.route === selectedProfileEntry?.route &&
            entry.provider === selectedProfileEntry?.provider &&
            entry.model === runtimeModelLabel,
        )
      : selectedProfileEntry,
  );
  const modelControl: ModelControlProps = {
    state: modelControlState(models.state),
    groups: modelGroupsWithFacts,
    selected: currentProfileModel,
    locked: runtimeMutationBlocked || models.state.busy,
    labels: translateLabels(MODEL_LABELS, t),
    onSelect: (selection: ModelSelection) => void selectModel(selection),
    onRetry: () => void models.refresh(),
  };
  // A template that edits files offers (never forces) leaving read-only.
  const appliedTemplate =
    templateNotice?.kind === "applied" &&
    templateNotice.sessionKey === activeSessionKey
      ? findTaskTemplate(templateNotice.templateId)
      : undefined;
  // Write access at the current network policy, from the same list as the
  // permission menu: a server need not advertise every mode and network pair.
  const writeOption = safety.permission.editable
    ? projectedPermissionOptions.find(
        (option) =>
          option.mode === "workspace_write" &&
          option.network === currentPermission?.network,
      )
    : undefined;
  const templateWriteProfile =
    appliedTemplate?.access === "write" &&
    currentPermission?.mode === "read_only"
      ? writeOption
      : undefined;
  // Code offers to redo the request. Chat has its own file outputs control.
  const readOnlyDenial =
    currentPermission?.mode === "read_only" &&
    !chatOnScreen &&
    writeOption &&
    !remote &&
    tabLock.state.kind !== "held-elsewhere" &&
    session.opened &&
    !session.closed &&
    session.recovery.phase === "healthy"
      ? latestReadOnlyDenial(conversation.timeline)
      : null;
  const readOnlyNoticeKey = readOnlyDenial
    ? `${session.opened?.session_id}:${readOnlyDenial.turnId}`
    : null;
  const readOnlyNotice = (embedded: boolean) =>
    readOnlyDenial && readOnlyNoticeDismissed !== readOnlyNoticeKey ? (
      <ReadOnlyDeniedNotice
        stopsResponse={conversation.interruptible}
        busy={permissionRetryBusyTurnId === readOnlyDenial.turnId}
        error={
          readOnlyNoticeError?.key === readOnlyNoticeKey
            ? readOnlyNoticeError.message
            : null
        }
        embedded={embedded}
        onSwitch={() => void switchToWriteAndContinue(readOnlyDenial)}
        onDismiss={() => setReadOnlyNoticeDismissed(readOnlyNoticeKey)}
      />
    ) : null;
  const permissionModeLabel = currentPermission
    ? t(
        currentPermission.mode === "read_only"
          ? "Read only"
          : currentPermission.mode === "workspace_write"
            ? "Workspace write"
            : "Full access",
      )
    : null;
  // §4.1 strip state, derived from live interaction/turn/peer facts.
  const sessionStripState: SessionStripState =
    session.error && session.opened && !session.recoveryPending
      ? { kind: "retry-needed" }
      : !session.connected
        ? { kind: "reconnecting" }
        : session.recovery.phase !== "healthy"
          ? { kind: "reconnecting" }
          : interactions.approval
            ? { kind: "waiting-approval" }
            : interactions.question
              ? { kind: "waiting-answer" }
              : conversation.queue.active
                ? conversation.queue.active.origin === "adopted" ||
                  conversation.queue.active.origin === "unknown"
                  ? { kind: "session-running" }
                  : { kind: "responding" }
                : conversation.serverResuming
                  ? { kind: "server-resuming" }
                  : { kind: "ready" };
  // T-0924: model management is connection-level (profile/llm/*), so the
  // Models section also opens before any session — that is exactly the
  // recovery surface for a profile saved without a model.
  const showModelsSettings = Boolean(
    models.management.available || (session.opened && models.state.available),
  );
  // §5.1: the picker's FIRST entry, ALWAYS present when a session is open —
  // even on a fresh profile with no recents (walkthrough 4200 defect 2: the
  // empty state must never replace the first entry). Absent workspace_root
  // renders the "(path not reported)" disabled variant; no session at all
  // renders no entry (the connect/pick flow has not run).
  const serverWorkingDirectory = session.opened
    ? serverWorkingDirectoryEntry(
        session.opened.workspace_root?.trim() || null,
        session.opened.workspace_root !== undefined,
      )
    : null;
  // A bookmarked Space can open before the tab restores its last session.
  // Explicit session navigation also closes the page in moveToProductSession.
  const routeSession = useRef(activeSessionKey);
  useEffect(() => {
    const restoring = !routeSession.current;
    routeSession.current = activeSessionKey;
    setProductRoute((route) =>
      restoring && route === "recent-outputs" ? route : null,
    );
  }, [activeSessionKey]);

  // The Space bookmark carries no session identifier or file path.
  useEffect(() => {
    if (remote || !session.authenticated) return;
    const url = new URL(window.location.href);
    if (recentOutputsRouteActive) {
      url.searchParams.set("view", "space");
      url.searchParams.delete("s");
    } else if (url.searchParams.get("view") === "space") {
      url.searchParams.delete("view");
      if (activeSessionKey) url.searchParams.set("s", activeSessionKey);
    }
    if (url.href !== window.location.href)
      window.history.replaceState(window.history.state, "", url);
  }, [
    recentOutputsRouteActive,
    activeSessionKey,
    remote,
    session.authenticated,
  ]);
  useEffect(() => {
    if (
      settingsOpen ||
      workspacePicker.open ||
      resumeView ||
      nativeReview ||
      profileExtensionsMode ||
      inventoryMode ||
      savedLink
    ) {
      setProductRoute((route) =>
        route === "discover" &&
        ((settingsOpen &&
          (settingsSection === "connectors" || settingsSection === "skills")) ||
          profileExtensionsMode === "skills")
          ? route
          : null,
      );
    }
  }, [
    settingsOpen,
    settingsSection,
    workspacePicker.open,
    resumeView,
    nativeReview,
    profileExtensionsMode,
    inventoryMode,
    savedLink,
  ]);
  const restartPending = models.state.restartHint;
  const pendingProfileDefault = restartPending
    ? (profileModelLabel ?? t("saved model"))
    : undefined;
  // The context as the server last described it: the open-time read, then
  // whatever `context/*` notifications have said since, kept per session so
  // coming back to a session keeps its latest report and window.
  const live = useLiveContext(
    protocol.client,
    session.opened?.session_id,
    undefined,
  );
  const liveContext = live.snapshot;
  const contextWindowUsage =
    session.opened?.session_id && live.window !== null
      ? { sessionId: session.opened.session_id, contextWindow: live.window }
      : workspaceProduct.state.tokenCost;
  const contextPercent = contextUsage(liveContext, contextWindowUsage).percent;
  // T-0364: the pre-send estimate follows the draft after a short pause, and
  // only for the session the draft was typed in; it is never stored.
  const estimateSessionId = session.opened?.session_id ?? null;
  const [estimateInput, setEstimateInput] = useState<{
    sessionId: string;
    text: string;
  } | null>(null);
  useEffect(() => {
    if (!estimateSessionId || !draft.trim()) {
      setEstimateInput(null);
      return;
    }
    const timer = window.setTimeout(
      () => setEstimateInput({ sessionId: estimateSessionId, text: draft }),
      DRAFT_ESTIMATE_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [draft, estimateSessionId]);
  const draftHint =
    estimateInput &&
    estimateInput.sessionId === estimateSessionId &&
    draft.trim()
      ? draftEstimate({
          sessionId: estimateInput.sessionId,
          text: estimateInput.text,
          snapshot: liveContext,
          usage: contextWindowUsage,
          attachments:
            conversation.attachments?.getSnapshot().entries.length ?? 0,
        })
      : null;
  const composerUsage = sessionUsage(
    session.opened?.session_id,
    undefined,
    workspaceProduct.state.tokenCost,
  );
  const skillsCapabilities =
    protocol.client &&
    session.opened?.capabilities &&
    (supportsMethod(session.opened.capabilities, APPUI_SKILL_METHODS.LIST) ||
      supportsMethod(
        session.opened.capabilities,
        APPUI_SKILL_METHODS.SLIM_LIST,
      ))
      ? { client: protocol.client, capabilities: session.opened.capabilities }
      : null;
  const [installedSkills, setInstalledSkills] = useState<InstalledSkill[]>([]);
  const loadSkills = async () => {
    if (!skillsCapabilities) return [];
    const commands = await skillsCapabilities.client.skillCommands(
      skillsProfileId,
      skillsCapabilities.capabilities,
    );
    return commands.list();
  };
  const canListComposerSkills = Boolean(
    protocol.client &&
      session.capabilities &&
      (supportsMethod(session.capabilities, APPUI_SKILL_METHODS.LIST) ||
        supportsMethod(session.capabilities, APPUI_SKILL_METHODS.SLIM_LIST)),
  );
  useEffect(() => {
    if (!canListComposerSkills || !protocol.client || !session.capabilities) {
      setInstalledSkills([]);
      return;
    }
    if (discoverRouteActive || settingsOpen || profileExtensionsMode === "skills") {
      return;
    }
    let active = true;
    void protocol.client
      .skillCommands(skillsProfileId, session.capabilities)
      .then((commands) => commands.list())
      .then((list) => {
        if (active) setInstalledSkills(list);
      })
      .catch(() => {
        // Keep previously loaded skills if a transient error occurs.
      });
    return () => {
      active = false;
    };
  }, [
    canListComposerSkills,
    protocol.client,
    session.capabilities,
    skillsProfileId,
    discoverRouteActive,
    settingsOpen,
    profileExtensionsMode,
  ]);
  const researchRequest = (text: string) =>
    buildDeepResearchPrompt(text, preferences.language);
  const skillSelected = (name: string) =>
    (notebook.composingResearch && name === DEEP_RESEARCH_PRESET.skillName) ||
    selectedDraftSkills.includes(name);
  const openComposerConnectors = () => {
    setSettingsSection("connectors");
    setSettingsOpen(true);
  };
  const composerConnectorsAvailable =
    connectorsSettingsAvailable &&
    supportsMcpConnectorManagement(session.capabilities);
  const updateSkillDraft = (next: string) => {
    draftRef.current = next;
    setDraft(next);
    requestAnimationFrame(() => {
      const input = composerRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(next.length, next.length);
    });
  };
  const askForSkill = (name: string) => {
    const text = draftRef.current;
    const selected = draftSkills(text).includes(name);
    const next = setDraftSkill(text, name, preferences.language, !selected);
    if (
      notebook.active &&
      notebook.canWrite &&
      name === DEEP_RESEARCH_PRESET.skillName
    ) {
      if (selected) updateSkillDraft(next);
      if (notebook.composingResearch) notebook.setGroundingMode("hybrid");
      else if (!selected) composeResearch();
      return;
    }
    updateSkillDraft(next);
  };
  const chooseOtherFolder = () => {
    carryDraftRef.current = draftRef.current.trim()
      ? { text: draftRef.current, fromKey: activeSessionKey }
      : null;
    requestNewSession(undefined, true);
  };
  const followUp = Boolean(
    steerDraft &&
    !offlineHold &&
    session.opened &&
    resolveComposerIntent(draft, session.opened.capabilities, activeTurnId)
      .kind === "prompt",
  );
  const steerFollowUp =
    followUp && !notebook.composingResearch && conversation.canSteerInput;
  const sendLabel = offlineHold
    ? t("Keep to send after reconnecting")
    : steerFollowUp
      ? t("Add to this turn")
      : followUp
        ? t("Queue for next turn")
        : t("Send prompt");
  const followUpOptions = (): PromptSubmissionOptions =>
    steerFollowUp && activeTurnId
      ? { expectedSteerTurn: activeTurnId }
      : { queueOnly: followUp };
  const canPromoteQueued = Boolean(
    activeTurnId &&
    session.connected &&
    !offlineHold &&
    !profileMutationBusy &&
    !workspaceProduct.transitioning &&
    !navigationPending &&
    !permissionDefaultGate &&
    !conversation.turnRecovery &&
    !phoneSendBlockedReason &&
    tabLock.state.kind !== "held-elsewhere" &&
    !sendingNow,
  );
  const attachmentsAvailable =
    session.connected && codingCapabilities.turnStartAvailable;
  const queuedPrompts = (
    <QueuedPrompts
      active={conversation.queue.active}
      prompts={conversation.queue.pending}
      canSteer={(turn) => canPromoteQueued && conversation.canSteerQueued(turn)}
      onSteer={(turnId) => {
        if (
          canPromoteQueued &&
          activeTurnId &&
          session.opened &&
          !safety.permissionHeld(session.opened.session_id) &&
          !mutationLeases.current!.held(profileMutationScope)
        ) {
          conversation.steerQueued(turnId, activeTurnId);
        }
      }}
      canFollowUp={(turn) =>
        canPromoteQueued && conversation.canFollowUpQueued(turn)
      }
      onFollowUp={(turnId) => {
        if (
          canPromoteQueued &&
          activeTurnId &&
          session.opened &&
          !safety.permissionHeld(session.opened.session_id) &&
          !mutationLeases.current!.held(profileMutationScope)
        ) {
          conversation.followUpQueued(turnId, activeTurnId);
        }
      }}
      onRemove={(turnId) => conversation.cancelQueuedPrompt(turnId)}
    />
  );
  const changeComposerDraft = (value: string) => {
    draftRef.current = value;
    setDraft(value);
    if (!value && appliedTemplate && activeSessionKey) {
      void restoreTemplatePermission(appliedTemplate, activeSessionKey);
      setTemplateNotice(null);
    }
    setAttachNotice(null);
    setSelectedCommandIndex(0);
    setCommandPaletteDismissed(false);
  };
  const noteAttachment = (
    text: string | null,
    options: { untilUploaded?: boolean; officeName?: string | undefined } = {},
  ) =>
    setAttachNotice(
      text ? { sessionKey: activeSessionKey, text, ...options } : null,
    );
  function openAttachmentPicker(kind: "files" | "photos" = "files") {
    const input = attachInputRef.current;
    if (!input) return;
    input.accept = kind === "photos" ? "image/*" : "";
    input.click();
  }
  /** Picked, dropped and pasted files all land in this Session's tray. */
  const attachFiles = async (
    files: readonly File[],
    source: "files" | "clipboard" = "files",
  ) => {
    noteAttachment(null);
    if (files.length === 0) return;
    const store = await conversation.prepareAttachments();
    if (!store) {
      noteAttachment(t("Files can't be attached to this Session right now."));
      return;
    }
    try {
      const rejected = store.selectFiles(files, source);
      noteAttachment(attachmentRejectionNotice(rejected, t), {
        officeName: rejected.find((file) => file.reason === "office")?.name,
      });
      requestAnimationFrame(() => composerRef.current?.focus());
      await store.uploadSelected();
    } catch (reason) {
      noteAttachment(errorMessage(reason));
    }
  };
  const retryAttachment = (id: string) => {
    void conversation.attachments
      ?.uploadSelected(id)
      .catch((reason: unknown) => noteAttachment(errorMessage(reason)));
  };
  const [newChatDrop, setNewChatDrop] = useState<{
    sessionId: string;
    files: readonly File[];
  } | null>(null);
  const droppedFiles = useRef<readonly File[] | null>(null);
  const desktopDrop = useRef<((files: readonly File[]) => void) | null>(null);
  const openForDrop = async (files: readonly File[]) => {
    if (droppedFiles.current) {
      droppedFiles.current = droppedFiles.current.concat(files);
      return;
    }
    droppedFiles.current = files;
    try {
      const sessionId = await createDesktopSession();
      if (sessionId) setNewChatDrop({ sessionId, files: droppedFiles.current });
    } finally {
      droppedFiles.current = null;
    }
  };
  desktopDrop.current =
    !navigationBlocked && !productRoute && remoteView !== "home"
      ? attachmentsAvailable && session.opened && !modeHomeActive
        ? attachFiles
        : desktopCanStart && !chatCreating
          ? openForDrop
          : null
      : null;
  const attachToCurrent = useRef(attachFiles);
  attachToCurrent.current = attachFiles;
  useEffect(() => {
    if (
      !newChatDrop ||
      !attachmentsAvailable ||
      !session.opened ||
      bindWebSessionIdToProfile(
        newChatDrop.sessionId,
        session.opened.active_profile_id ?? "",
      ) !== session.opened.session_id
    )
      return;
    setNewChatDrop(null);
    void attachToCurrent.current(newChatDrop.files);
  }, [newChatDrop, attachmentsAvailable, session.opened]);
  // A missed drop would otherwise navigate away and lose the Session view.
  useEffect(() => {
    const refuseDrop = (event: DragEvent) => {
      if (
        event.defaultPrevented ||
        !event.dataTransfer?.types.includes("Files") ||
        (event.target instanceof HTMLInputElement &&
          event.target.type === "file")
      )
        return;
      event.preventDefault();
      const attach =
        isAppWindow() && !document.querySelector('[aria-modal="true"]')
          ? desktopDrop.current
          : null;
      event.dataTransfer.dropEffect = attach ? "copy" : "none";
      if (attach && event.type === "drop")
        void attach([...event.dataTransfer.files]);
    };
    document.addEventListener("dragover", refuseDrop);
    document.addEventListener("drop", refuseDrop);
    return () => {
      document.removeEventListener("dragover", refuseDrop);
      document.removeEventListener("drop", refuseDrop);
    };
  }, []);

  // Stop and Send now both interrupt the running turn; once one is on its
  // way the buttons say so and stop taking clicks.
  const stopping = Boolean(conversation.interruptingTurnId);
  const recoveryStop = conversation.interruptible ? (
    <button
      type="button"
      disabled={stopping}
      aria-busy={stopping || undefined}
      onClick={() => void conversation.interrupt()}
    >
      {stopping ? t("Stopping…") : t("Stop")}
    </button>
  ) : null;
  const sendPendingNow = () => {
    if (sendingNow) return;
    setSendingNow(true);
    void conversation.sendPendingNow().finally(() => setSendingNow(false));
  };

  const showProductShell = Boolean(
    session.authenticated || workspaceProduct.launch.decision,
  );
  const needsModelSetup = Boolean(
    session.opened &&
    session.authenticated &&
    shouldRouteNoModelSetup(models.state),
  );
  useEffect(() => {
    if (needsModelSetup) {
      setSettingsSection("models");
      setSettingsOpen(true);
    }
  }, [needsModelSetup]);

  const [tokenRejected, setTokenRejected] = useState(false);
  useEffect(() => {
    setTokenRejected(false);
    if (
      !session.error ||
      classifyConnectFailure(session.error)?.kind !== "unreachable" ||
      !gate.panel.value.token.trim()
    )
      return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4_000);
    void probeRejectedToken(
      connection.endpoint,
      gate.panel.value.token,
      controller.signal,
    ).then((rejected) => {
      if (!controller.signal.aborted) setTokenRejected(rejected);
    });
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [
    connection.endpoint,
    gate.panel.value.token,
    session.error,
    session.status,
  ]);

  const executionEnvironmentAvailable =
    supportsFeature(
      session.opened?.capabilities,
      SESSION_EXECUTION_ENVIRONMENT_FEATURE,
    ) &&
    supportsMethod(
      session.opened?.capabilities,
      SESSION_EXECUTION_ENVIRONMENT_READ,
    );
  const executionEnvironmentRead = useExecutionEnvironment({
    client: protocol.client,
    sessionId: session.opened?.session_id ?? null,
    profileId: session.opened?.active_profile_id ?? null,
    available: executionEnvironmentAvailable,
    enabled: sessionConfigOpen,
  });
  const executionEnvironment = executionEnvironmentRead;

  // The settings dialog and the search palette (N86) find the same sections.
  const settingsAvailable: SettingsAvailability = {
    notifications: Boolean(attentionSettings),
    mute: Boolean(attentionSettings?.sessionMute),
    workspace: openedMode === "chat" || Boolean(activeWorkspacePath),
    chat: openedMode === "chat",
    profile:
      Boolean(session.opened?.active_profile_id) && openedMode !== "chat",
    sessionLink: Boolean(
      session.opened?.active_profile_id && session.opened.workspace_root,
    ),
    stopServer:
      session.status === "connected" &&
      supportsMethod(session.capabilities, APPUI_SERVER_METHODS.SHUTDOWN),
    defaults: models.state.available,
    providers: models.management.available,
  };
  const teamManagementClient =
    session.authenticated &&
    session.status === "connected" &&
    canManageTeam(session.capabilities)
      ? protocol.client
      : null;
  // The owner-only roster must not flicker open for members: probe the
  // account's seat list once per connection and offer the entry to an owner
  // seat, or to an account with no team workspace yet (a new owner).
  const [teamManageable, setTeamManageable] = useState(false);
  useEffect(() => {
    setTeamManageable(false);
    if (!teamManagementClient) return;
    let current = true;
    void probeTeamManagement(teamManagementClient).then((manageable) => {
      if (current) setTeamManageable(manageable);
    });
    return () => {
      current = false;
    };
  }, [teamManagementClient, protocol.authorityKey, membershipRevision]);
  const settingsShown: Record<SettingsSectionId, boolean> = {
    general: true,
    connectors: connectorsSettingsAvailable,
    team: Boolean(teamManagementClient) && teamManageable,
    models: showModelsSettings,
    skills: skillsSettingsAvailable,
    users: admin.status === "admin",
  };
  // The palette searches the rows the sidebar lists for this mode, projected
  // only while it is open.
  const paletteSessions = useMemo(() => {
    if (!paletteOpen) return [];
    const firstPrompt = conversation.timeline.find(
      (entry) => entry.kind === "user" && entry.body.trim(),
    )?.body;
    return withoutArchived(
      projectSessionWorkspaces(
        {
          recentWorkspaces: sidebarWorkspaces,
          knownSessions: navigableSessions,
          sessionCatalog: visibleCatalog,
          activeWorkspacePath,
          opened: session.opened,
          collapsedWorkspaceIds: new Set(),
          backgroundTurns: [],
          openingSessionId: null,
          selectedSessionId: activeSessionKey,
          workMode: mode,
          chatSessions,
          activeStatus: {},
          activePromptTitle: firstPrompt
            ? sessionTitleFromPrompt(firstPrompt)
            : null,
        },
        t,
      ),
      archivedKeys,
      activeSessionKey,
    ).flatMap((workspace) =>
      workspace.sessions.map((row) => {
        const updatedAt =
          typeof row.updatedAt === "string"
            ? Date.parse(row.updatedAt)
            : row.updatedAt;
        return {
          key: row.id,
          title: row.title,
          lastPrompt: row.lastPrompt ?? null,
          workspaceLabel: workspace.label,
          workspacePath: workspace.path,
          updatedAt: Number.isFinite(updatedAt) ? updatedAt : undefined,
        };
      }),
    );
  }, [
    paletteOpen,
    conversation.timeline,
    sidebarWorkspaces,
    navigableSessions,
    visibleCatalog,
    activeWorkspacePath,
    session.opened,
    activeSessionKey,
    mode,
    chatSessions,
    archivedKeys,
    t,
  ]);

  if (!showProductShell) {
    const gateStatus =
      session.status === "connected" ? "connecting" : session.status;
    // §5.1: a classified connect failure replaces the raw handshake error
    // with its own message + destination; anything else stays verbatim.
    const transportFailure = session.error
      ? classifyConnectFailure(session.error)
      : null;
    const classified =
      tokenRejected && transportFailure?.kind === "unreachable"
        ? ({ kind: "rejected-token" } as const)
        : transportFailure;
    const failureCopy = classified
      ? connectFailureCopy(classified, connection.endpoint)
      : null;
    const failureActions = failureCopy?.actions;
    return (
      <>
        <SurfaceBoundary
          name="Connection"
          fallback={<DeferredSurface label="Loading connection…" />}
        >
          <ConnectionPanel
            {...gate.panel}
            status={gateStatus}
            error={failureCopy ? failureCopy.message : session.error}
            focusTokenField={failureCopy?.focusTokenField === true}
            // §5.1 "unreachable" is the HANDSHAKE failure, which the browser
            // cannot tell apart from a rejected token: keep the panel's token
            // half so an empty-token connect is not mis-diagnosed as a bad
            // address.
            handshakeAmbiguous={classified?.kind === "unreachable"}
            {...(failureActions !== undefined ? { failureActions } : {})}
          />
        </SurfaceBoundary>
      </>
    );
  }

  const openVoiceNotebookSession = (sid: string, wsRoot?: string) => {
    const targetRoot =
      wsRoot ??
      session.opened?.workspace_root ??
      studioWorkspaceRootRef.current ??
      "";
    const targetProfile =
      session.opened?.active_profile_id ?? catalogProfileId ?? "";
    const openNotes = () => {
      setProductRoute(null);
      setSettingsOpen(false);
      revealRemoteSession();
      notebook.activateNotebook();
      showPanel("notes");
    };
    if (sid && sid !== session.opened?.session_id) {
      pendingVoiceNotebookSessionRef.current = sid;
      setProductRoute(null);
      setSettingsOpen(false);
      void workspaceProduct
        .openSession({
          sessionId: sid,
          cwd: targetRoot,
          ...(targetProfile
            ? {
                profileId: targetProfile,
                resolveLaunch: false,
              }
            : {}),
        })
        .then((outcome) => {
          if (outcome === "opened") {
            setCatalogRefreshNonce((n) => n + 1);
            revealRemoteSession();
            notebook.activateNotebook();
            showPanel("notes");
          }
        });
    } else {
      openNotes();
    }
  };

  if (standaloneVoiceWindow) {
    if (mediaCapabilities && !mediaCapabilities.voice_duplex) {
      return (
        <div className="app-shell">
          <DeferredSurface
            label={
              preferences.language === "zh"
                ? "当前服务器不支持实时语音通话"
                : "Real-time voice is unavailable on this server"
            }
          />
        </div>
      );
    }
    return (
      <div className="app-shell">
        {stableStudioClient && mediaCapabilities?.voice_duplex ? (
          <Suspense fallback={<DeferredSurface label="Loading Voice…" />}>
            <VoiceCallView
              client={stableStudioClient}
              workspaceRoot={
                voicePopupInit?.workspaceRoot ??
                session.opened?.workspace_root ??
                studioWorkspaceRootRef.current
              }
              activeSessionId={voicePopupInit?.sessionId}
              initialVoice={voicePopupInit?.voice}
              initialSpeechLang={voicePopupInit?.speechLang}
              initialWebSearch={voicePopupInit?.webSearch}
              initialPersona={voicePopupInit?.persona}
              autoStart={voicePopupInit?.autoStart}
              standalone
              language={preferences.language}
              onExitStandalone={() => {
                setStandaloneVoiceWindow(false);
                const nextUrl = new URL(window.location.href);
                nextUrl.searchParams.delete("view");
                nextUrl.searchParams.delete("autostart");
                window.history.replaceState(null, "", nextUrl.href);
              }}
              onOpenNotebookSession={(sid, wsRoot) => {
                setStandaloneVoiceWindow(false);
                const nextUrl = new URL(window.location.href);
                nextUrl.searchParams.delete("view");
                nextUrl.searchParams.delete("autostart");
                window.history.replaceState(null, "", nextUrl.href);
                openVoiceNotebookSession(sid, wsRoot);
              }}
            />
          </Suspense>
        ) : (
          <DeferredSurface label="Connecting to Octo Live Voice…" />
        )}
      </div>
    );
  }

  return (
    <div className="app-shell">
      <DesktopLaunch
        ready={session.authenticated && !navigationBlocked}
        canStart={desktopCanStart && !chatCreating}
        matchesSession={matchesDesktopSession}
        onWorkspaceCreated={onDesktopWorkspaceCreated}
        createSession={createDesktopSession}
        openSearch={() => openSearchPalette(() => setPaletteOpen(true))}
        openSettings={() => {
          setSettingsSection("general");
          setSettingsOpen(true);
        }}
      />
      {session.authenticated ? (
        <SurfaceBoundary name="Notifications" fallback={null}>
          <AttentionBridge
            endpoint={connection.endpoint}
            identity={connectionIdentity}
            turns={workspaceProduct.attentionTurns}
            selectedSession={attentionSession}
            activeTurnId={activeTurnId}
            waitingTurnId={
              interactions.approval?.turnId ??
              interactions.question?.turnId ??
              null
            }
            timeline={conversation.timeline}
            onSettingsChange={setAttentionSettings}
            onOpenSession={openNotifiedSession}
          />
        </SurfaceBoundary>
      ) : null}
      <a className={productStyles.skipLink} href="#workspace-main">
        {t("Skip to content")}
      </a>
      <div className="workspace-grid">
        <NavigationSurface
          compact={compact}
          open={!sidebarCollapsed}
          onClose={() => setSidebarCollapsed(true)}
        >
          <SurfaceBoundary
            name="Sessions"
            inlineErrorClassName={productStyles.failedSidebar}
            actions={
              compact ? (
                <button type="button" onClick={() => setSidebarCollapsed(true)}>
                  {t("Close")}
                </button>
              ) : null
            }
            fallback={
              <aside
                className={productStyles.sidebarFallback}
                aria-label={t("Product navigation")}
                aria-busy="true"
              >
                <SkeletonRows rows={5} />
                <span className="sr-only">{t("Loading sessions…")}</span>
              </aside>
            }
          >
            <SessionSidebar
              historyClient={
                supportsMethod(session.capabilities, SESSION_HISTORY_SEARCH)
                  ? protocol.client
                  : null
              }
              historyProfile={catalogProfileId}
              historyAuthority={protocol.authorityKey}
              activity={activity}
              collapsed={sidebarCollapsed}
              language={preferences.language}
              onToggleLanguage={() =>
                preferences.setLanguage(
                  preferences.language === "zh" ? "en" : "zh",
                )
              }
              darkTheme={resolveEffectiveTheme(theme) === "dark"}
              onToggleTheme={() =>
                setTheme(
                  resolveEffectiveTheme(theme) === "dark" ? "light" : "dark",
                )
              }
              sourcesTab={
                notebookSourcesInSidebar ? sidebarRegionTab : undefined
              }
              onSourcesTabChange={
                notebookSourcesInSidebar ? setSidebarRegionTab : undefined
              }
              sourcesBadge={
                notebookSourcesInSidebar
                  ? `${notebook.selectedSourceIds.length}/${notebook.sources.length}`
                  : undefined
              }
              sourcesContent={
                notebookSourcesInSidebar ? (
                  <SurfaceBoundary
                    key={`nb-sources:${activeSessionKey}`}
                    name="Notebook sources"
                    onDismiss={() => setSidebarRegionTab("sessions")}
                    fallback={<DeferredSurface label="Loading sources…" />}
                  >
                    <Suspense
                      fallback={<DeferredSurface label="Loading sources…" />}
                    >
                      <SourcesTab
                        notebook={notebook}
                        access={attachmentAccess}
                        onOpenWorkspaceFile={(path) => {
                          panelSelection.select(path);
                          showPanel("outputs", false);
                        }}
                      />
                    </Suspense>
                  </SurfaceBoundary>
                ) : undefined
              }
              recentWorkspaces={sidebarWorkspaces}
              knownSessions={sidebarKnownSessions}
              sessionCatalog={visibleCatalog}
              activeWorkspacePath={activeWorkspacePath}
              opened={session.opened}
              collapsedWorkspaceIds={collapsedWorkspaceIds}
              backgroundTurns={sidebarBackgroundTurns}
              timeline={conversation.timeline}
              hasPendingInteraction={Boolean(
                interactions.approval || interactions.question,
              )}
              recoveryPhase={conversation.turnRecovery?.phase ?? null}
              activeTurnId={activeTurnId}
              turnStarting={turnStarting}
              selectedSessionId={
                activeSessionKey ??
                (workspaceError && savedLink ? savedLink.key : null)
              }
              openingSessionId={openingSessionKey}
              sessionError={workspaceProduct.state.error}
              loading={workspaceProduct.state.loading}
              error={sidebarError}
              settingsActive={settingsOpen}
              discoverActive={discoverRouteActive}
              notebookActive={notebook.active && !productRoute && !settingsOpen}
              notebookBusy={Boolean(hasUnfinishedWork || turnStarting)}
              onNotebook={
                session.opened && notebook.available
                  ? () => {
                      setProductRoute(null);
                      setSettingsOpen(false);
                      notebook.activateNotebook();
                      if (compact) {
                        setSidebarCollapsed(true);
                        showPanel("sources");
                      } else {
                        openSidebarSources();
                      }
                    }
                  : undefined
              }
              voiceAvailable={Boolean(
                protocol.client && mediaCapabilities?.voice_duplex,
              )}
              voiceActive={voiceRouteActive}
              voiceLive={voiceCallActive}
              onVoice={
                protocol.client && mediaCapabilities?.voice_duplex
                  ? () => {
                      setProductRoute("voice");
                      setSettingsOpen(false);
                      if (compact) setSidebarCollapsed(true);
                    }
                  : undefined
              }
              podcastAvailable={Boolean(
                protocol.client &&
                (mediaCapabilities?.podcast || mediaCapabilities?.tts),
              )}
              podcastActive={podcastRouteActive}
              podcastBusy={podcastBusy}
              podcastLiveLabel={
                podcastLiveStatus
                  ? preferences.language === "zh"
                    ? `${podcastLiveStatus.phase === "synthesizing" ? "语音合成中" : "撰写脚本中"} · ${podcastLiveStatus.title} (${podcastLiveStatus.elapsedSec}s)`
                    : `${podcastLiveStatus.phase === "synthesizing" ? "Synthesizing" : "Drafting"} · ${podcastLiveStatus.title} (${podcastLiveStatus.elapsedSec}s)`
                  : undefined
              }
              podcastPlaying={podcastPlaying}
              onPodcast={
                protocol.client &&
                (mediaCapabilities?.podcast || mediaCapabilities?.tts)
                  ? () => {
                      setPodcastStudioSeed(null);
                      setProductRoute("podcast");
                      setSettingsOpen(false);
                      if (compact) setSidebarCollapsed(true);
                    }
                  : undefined
              }
              videoAvailable={Boolean(
                protocol.client && mediaCapabilities?.video,
              )}
              videoActive={videoRouteActive}
              videoBusy={videoBusy}
              onVideo={
                protocol.client && mediaCapabilities?.video
                  ? () => {
                      setVideoStudioSeed(null);
                      setProductRoute("video");
                      setSettingsOpen(false);
                      if (compact) setSidebarCollapsed(true);
                    }
                  : undefined
              }
              onDiscover={() => {
                setDiscoveryChoice(null);
                setProductRoute("discover");
                setSettingsOpen(false);
                if (compact) setSidebarCollapsed(true);
              }}
              onSharedWorkspaces={
                sharedWorkspaces.status === "ready" &&
                sharedWorkspaces.workspaces.length
                  ? () => setSharedSelection({})
                  : undefined
              }
              sharedByRoot={sharedByRoot}
              recentOutputsAvailable={Boolean(
                protocol.client &&
                session.authenticated &&
                (session.opened ||
                  (protocol.client.isSlim &&
                    supportsMethod(
                      session.capabilities,
                      CORE_UI_METHODS.SESSION_LIST,
                    ))) &&
                (supportsMethod(
                  session.capabilities,
                  CORE_UI_METHODS.SESSION_HYDRATE,
                ) ||
                  supportsMethod(
                    session.capabilities,
                    CORE_UI_METHODS.SESSION_FILES_LIST,
                  )),
              )}
              recentOutputsActive={recentOutputsRouteActive}
              goalsAvailable={Boolean(
                protocol.client &&
                supportsMethod(session.capabilities, GOAL_METHODS.LIST),
              )}
              goalsActive={goalsRouteActive}
              onGoals={() => {
                if (compact) setSidebarCollapsed(true);
                setProductRoute("goals");
                setSettingsOpen(false);
              }}
              onRecentOutputs={() => {
                if (compact) setSidebarCollapsed(true);
                setRecentOutputPick(null);
                setProductRoute("recent-outputs");
                setSettingsOpen(false);
              }}
              sessionCreationAvailable={
                codingCapabilities.sessionCreationAvailable
              }
              viewMode={mode === "chat" ? "flat" : sidebarView}
              orderMode={mode === "chat" ? "updated" : sidebarOrder}
              workMode={mode}
              chatSessions={chatSessions}
              chatCatalogError={
                chatCatalog.status === "error" ? chatCatalog.error : undefined
              }
              chatMode={mode === "chat"}
              onNewChat={newChatAvailable ? () => void createChat() : undefined}
              cloudAddress={isDotWindow ? connection.endpoint : undefined}
              modeSwitch={
                mode && (!isDotWindow || chatAvailable) ? (
                  <WorkModeSwitch
                    mode={mode}
                    chatAvailable={chatAvailable}
                    onModeChange={switchWorkMode}
                  />
                ) : null
              }
              onCollapsedChange={(collapsed) => {
                setSidebarCollapsed(collapsed);
              }}
              searchRequest={sessionSearchRequest}
              onNewSession={requestNewSession}
              onAddWorkspace={() => {
                if (compact) setSidebarCollapsed(true);
                setWorkspacePicker({ open: true, view: "add" });
              }}
              onViewModeChange={setSidebarView}
              onOrderModeChange={setSidebarOrder}
              onWorkspaceExpandedChange={(workspaceId, expanded) => {
                setCollapsedWorkspaceIds((current) => {
                  const next = new Set(current);
                  if (expanded) next.delete(workspaceId);
                  else next.add(workspaceId);
                  return next;
                });
              }}
              onSessionSelect={(sessionId) => {
                void moveToProductSession(sessionId).then((moved) => {
                  if (moved) revealRemoteSession();
                });
              }}
              withOrganization={sessionOrg.withOrganization}
              {...(sessionOrg.enabled
                ? {
                    onTogglePin: sessionOrg.togglePin,
                    onAddTag: sessionOrg.addTag,
                    onRenameTag: sessionOrg.renameTag,
                    onRemoveTag: sessionOrg.removeTag,
                  }
                : {})}
              onSessionRename={
                workspaceProduct.state.renameAvailable
                  ? async (rowKey, title) => {
                      const reference = parseSavedSessionReference(rowKey);
                      if (!reference)
                        return t("Could not rename this session.");
                      const outcome = await workspaceProduct.renameSession(
                        reference.sessionId,
                        title,
                      );
                      if (outcome.kind === "done") {
                        setCatalogRefreshNonce((current) => current + 1);
                        return null;
                      }
                      if (outcome.kind !== "failed")
                        return t("Could not rename this session.");
                      const failure = failureFacts(outcome.error);
                      return {
                        // Gone on the server: trying again cannot work.
                        message:
                          failure.kind === "unknown_session"
                            ? t(
                                "This session is no longer on the server; another tab or device may have deleted it.",
                              )
                            : t(
                                "The server did not rename this session. Try again.",
                              ),
                        failure,
                      };
                    }
                  : undefined
              }
              onSessionDelete={
                workspaceProduct.state.deleteAvailable
                  ? (rowKey) => deleteSessionRow(rowKey)
                  : undefined
              }
              onSessionExport={
                protocol.client &&
                supportsMethod(
                  session.capabilities,
                  CORE_UI_METHODS.SESSION_HYDRATE,
                )
                  ? (rowKey, title) => {
                      const reference = parseSavedSessionReference(rowKey);
                      if (!reference) return;
                      setExportTarget({
                        sessionId: reference.sessionId,
                        workspaceRoot:
                          reference.workspaceRoot || activeWorkspacePath,
                        title: title.trim() || t("Conversation"),
                      });
                    }
                  : undefined
              }
              bulk={
                remote
                  ? undefined
                  : {
                      ...(workspaceProduct.state.deleteAvailable
                        ? {
                            remove: (rowKey: string) =>
                              deleteSessionRowRef.current(rowKey, true),
                          }
                        : {}),
                      ...(archivedStorageScope ? { archive: archiveRows } : {}),
                      ...(protocol.client &&
                      supportsMethod(
                        session.capabilities,
                        CORE_UI_METHODS.SESSION_HYDRATE,
                      )
                        ? { exportMarkdown: exportSessionMarkdown }
                        : {}),
                      finished: () =>
                        setCatalogRefreshNonce((current) => current + 1),
                    }
              }
              archivedKeys={archivedKeys}
              archivedCount={archivedSessions.length}
              onOpenArchived={() => setArchivedOpen(true)}
              // Help opens over the phone drawer rather than closing it, so
              // closing Help returns focus to its button.
              onHelp={() => setShortcutHelpOpen(true)}
              // Over the phone drawer too, so Escape returns to this entry.
              onSearchEverything={() =>
                openSearchPalette(() => setPaletteOpen(true))
              }
              onSettings={() => {
                if (compact) setSidebarCollapsed(true);
                setSettingsOpen(true);
              }}
              {...(!session.recoveryPending
                ? {
                    onRetry: () => {
                      void session.retryRecovery();
                    },
                  }
                : {})}
            />
          </SurfaceBoundary>
        </NavigationSurface>

        <main
          id="workspace-main"
          ref={workspaceMainRef}
          className={`${productStyles.workspaceMain} ${
            panelColumn ? productStyles.workspaceMainWithPanel : ""
          }`}
          tabIndex={-1}
        >
          <section
            className="conversation"
            hidden={
              productRoute !== null || remoteView === "home" || modeHomeActive
            }
            {...(attachmentsAvailable || (notebook.active && notebook.canWrite)
              ? {
                  onDragOver: (event: ReactDragEvent) => {
                    if (!event.dataTransfer.types.includes("Files")) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "copy";
                    setComposerDropping(true);
                  },
                  onDragLeave: (event: ReactDragEvent) => {
                    if (
                      !event.currentTarget.contains(
                        event.relatedTarget as Node | null,
                      )
                    )
                      setComposerDropping(false);
                  },
                  onDrop: (event: ReactDragEvent) => {
                    setComposerDropping(false);
                    if (!event.dataTransfer.files.length) return;
                    event.preventDefault();
                    const dropped = [...event.dataTransfer.files];
                    if (notebook.active && notebook.canWrite) {
                      void notebook.addFiles(dropped);
                    } else if (attachmentsAvailable) {
                      void attachFiles(dropped);
                    }
                  },
                  onPaste: (event: ReactClipboardEvent) => {
                    if (
                      event.defaultPrevented ||
                      !event.clipboardData.files.length
                    )
                      return;
                    event.preventDefault();
                    if (attachmentsAvailable) {
                      void attachFiles(
                        [...event.clipboardData.files],
                        "clipboard",
                      );
                    }
                  },
                }
              : {})}
          >
            <h1 className="sr-only">
              {isDotWindow ? t("Octo workspace") : t("OctoSpace workspace")}
            </h1>
            <header className="conversation-header">
              <div className={productStyles.titleCluster}>
                {remoteView === "session" ? (
                  <button
                    type="button"
                    className={productStyles.navigationTrigger}
                    aria-label={t("Back to remote control")}
                    data-tip={t("Back to remote control")}
                    data-tip-side="bottom"
                    onClick={() => {
                      setRemoteError(null);
                      setRemoteView("home");
                    }}
                  >
                    <ArrowLeftIcon size={20} />
                  </button>
                ) : compact ? (
                  <button
                    type="button"
                    className={productStyles.navigationTrigger}
                    aria-label={t("Open sessions")}
                    data-tip={t("Open sessions")}
                    data-tip-side="bottom"
                    aria-haspopup="dialog"
                    aria-expanded={!sidebarCollapsed}
                    onClick={() => setSidebarCollapsed(false)}
                  >
                    <MenuIcon size={20} />
                  </button>
                ) : null}
                <div className={productStyles.titleGroup}>
                  {chatOnScreen ? (
                    <div className="workspace-title">
                      <span>{chatTitle}</span>
                      <small className="chat-subtitle">
                        {t("Shared model and memory · its own folder")}
                      </small>
                    </div>
                  ) : (
                    <div
                      className="workspace-title"
                      title={
                        revokedActiveSession || activeSharedWorkspace
                          ? undefined
                          : activeWorkspacePath
                      }
                    >
                      <span>
                        {revokedActiveSession || !activeWorkspacePath
                          ? t("Workspace")
                          : activeConversationTitle || activeWorkspaceName}
                      </span>
                      {teamSeat ? (
                        <span className="team-seat-chip" data-seat={teamSeat}>
                          {teamSeat === "reviewer"
                            ? t("Reviewer seat")
                            : t("Editor seat")}
                        </span>
                      ) : null}
                      {!revokedActiveSession && activeConversationTitle && (
                        <small>{activeWorkspaceName}</small>
                      )}
                    </div>
                  )}
                  {session.connected && session.opened && (
                    <SessionBranches
                      catalog={visibleCatalog.get(
                        session.opened.workspace_root ?? "",
                      )}
                      active={session.opened}
                      sessions={navigableSessions}
                      disabled={Boolean(
                        openingSessionKey || draftCapacityBlocked,
                      )}
                      sessionTitle={(ref) =>
                        visibleCatalog
                          .get(ref.workspaceRoot)
                          ?.sessions.find(
                            (row) =>
                              row.sessionId === ref.sessionId &&
                              row.profileId === ref.profileId,
                          )?.title || knownSessionTitle(ref.sessionId, t)
                      }
                      onSelect={moveToProductSession}
                    />
                  )}
                  {!compact &&
                  !revokedActiveSession &&
                  session.opened?.active_profile_id &&
                  session.opened.workspace_root ? (
                    <CopySessionLinkButton
                      key={session.opened.session_id}
                      reference={{
                        workspaceRoot: session.opened.workspace_root,
                        profileId: session.opened.active_profile_id,
                        sessionId: session.opened.session_id,
                      }}
                    />
                  ) : null}
                </div>
              </div>
              <div className="header-actions">
                <button
                  ref={helpButtonRef}
                  data-header-help
                  className={
                    compact
                      ? (productStyles.compactReview ?? "")
                      : (productStyles.headerAction ?? "")
                  }
                  type="button"
                  aria-label={t("Help")}
                  data-tip={t("Help")}
                  data-tip-side="bottom"
                  onClick={(event) => {
                    event.currentTarget.focus();
                    setShortcutHelpOpen(true);
                  }}
                >
                  <HelpIcon size={compact ? 20 : 16} />
                </button>
                {session.opened && notebook.available ? (
                  <button
                    className={`${
                      compact
                        ? productStyles.compactReview
                        : productStyles.headerAction
                    }${notebook.active ? ` ${productStyles.headerActionActive}` : ""}`}
                    type="button"
                    aria-label={
                      notebook.active
                        ? t("Exit Notebook workspace")
                        : t("Open Notebook workspace")
                    }
                    aria-pressed={notebook.active}
                    data-tip={
                      notebook.active
                        ? t("Exit Notebook workspace")
                        : t("Open Notebook workspace")
                    }
                    data-tip-side="bottom"
                    onClick={(event) => {
                      event.currentTarget.focus();
                      if (notebook.active) {
                        notebook.deactivateNotebook();
                        setSidebarRegionTab("sessions");
                        if (
                          activePanelTab === "sources" ||
                          activePanelTab === "studio" ||
                          activePanelTab === "notes"
                        ) {
                          if (compact) closePanelDrawer();
                          else closePanelColumn();
                        }
                      } else {
                        notebook.activateNotebook();
                        if (!compact) openSidebarSources();
                        showPanel(!compact ? "studio" : "sources");
                        setPanelFocusRequest((count) => count + 1);
                      }
                    }}
                  >
                    <BookOpenIcon size={compact ? 18 : 15} />
                    {!compact && (
                      <span className={productStyles.actionText}>
                        {t("Notebook")}
                      </span>
                    )}
                    {notebook.sources.length > 0 ? (
                      <span
                        className={productStyles.panelBadge}
                        aria-hidden="true"
                      >
                        {" "}
                        {notebook.sources.length}
                      </span>
                    ) : null}
                  </button>
                ) : null}
                {session.opened ? (
                  <button
                    ref={panelTriggerRef}
                    className={
                      compact
                        ? productStyles.compactReview
                        : productStyles.headerAction
                    }
                    type="button"
                    aria-label={
                      chatOutputsOnly
                        ? t("Outputs")
                        : !chatOnScreen && safety.changes.length
                          ? t("Session panel, {count} changed", {
                              count: !chatOnScreen && safety.changes.length,
                            })
                          : t("Session panel")
                    }
                    aria-expanded={panelOpen}
                    data-tip={
                      chatOutputsOnly ? t("Outputs") : t("Session panel")
                    }
                    data-tip-side="bottom"
                    onClick={(event) => {
                      // Safari does not focus buttons on pointer activation.
                      // Give the drawer a stable focus target to restore.
                      event.currentTarget.focus();
                      if (!panelOpen) {
                        showPanel(activePanelTab);
                        setPanelFocusRequest((count) => count + 1);
                      } else if (compact) closePanelDrawer();
                      else closePanelColumn();
                    }}
                  >
                    <PanelRightIcon size={compact ? 20 : 16} />
                    {!compact && (
                      <span className={productStyles.actionText}>
                        {chatOutputsOnly ? t("Outputs") : t("Panel")}
                      </span>
                    )}
                    {!chatOnScreen && safety.changes.length ? (
                      <span
                        className={productStyles.panelBadge}
                        aria-hidden="true"
                      >
                        {" "}
                        {safety.changes.length}
                      </span>
                    ) : null}
                  </button>
                ) : null}
                <ConversationActionsMenu
                  key={JSON.stringify([
                    protocol.authorityKey,
                    activeSessionKey,
                  ])}
                  shareSource={
                    protocol.client &&
                    session.opened &&
                    session.capabilities &&
                    supportsSnapshotShares(session.capabilities)
                      ? {
                          client: protocol.client,
                          capabilities: session.capabilities,
                          sessionId: session.opened.session_id,
                          files: deliveredFiles,
                        }
                      : undefined
                  }
                  // Keep Help in the overflow menu only on narrow layouts where
                  // the header hides its standalone Help button.
                  onOpenHelp={
                    compact ? () => setShortcutHelpOpen(true) : undefined
                  }
                  triggerClassName={
                    compact
                      ? (productStyles.compactReview ?? "")
                      : (productStyles.headerAction ?? "")
                  }
                  phoneHandoff={
                    !compact && session.opened
                      ? {
                          endpoint: connection.endpoint,
                          folders: [
                            // A chat's own folder is no project to watch.
                            ...(chatOnScreen ? [] : [activeWorkspacePath]),
                            ...recentWorkspaces.map((folder) => folder.path),
                            ...remoteFolders.map((folder) => folder.path),
                          ],
                        }
                      : undefined
                  }
                  onOpenRemote={
                    compact ? () => setRemoteViewInUrl("home") : undefined
                  }
                />
              </div>
            </header>
            {cleanupFailed ? (
              <p className="recovery-banner recovery-error" role="alert">
                {STORAGE_CLEAR_WARNING}
              </p>
            ) : null}
            <div
              ref={conversationScrollRef}
              className="conversation-scroll"
              role="region"
              aria-label={t("Conversation")}
              aria-busy={Boolean(openingSession)}
              tabIndex={0}
              onScroll={handleConversationScroll}
            >
              <div
                ref={conversationContentRef}
                className={productStyles.conversationContent}
                onClickCapture={onDisclosureInteraction}
                onKeyDownCapture={onDisclosureInteraction}
              >
                {workspaceProduct.launch.decision ? (
                  <SurfaceBoundary
                    fallback={<DeferredSurface label="Loading launch…" />}
                  >
                    <LaunchDecisionPanel
                      state={workspaceProduct.launch}
                      onboarding={workspaceProduct.onboarding}
                      key={protocol.authorityKey}
                      localModelClient={localModelClient}
                      error={workspaceError}
                      onSubmitOnboarding={(submission) =>
                        void workspaceProduct.submitOnboarding(submission)
                      }
                      onRetryOnboarding={() =>
                        void workspaceProduct.retryOnboarding()
                      }
                      onChooseProfile={(profileId) =>
                        void workspaceProduct.chooseLaunchProfile(profileId)
                      }
                      onCancel={workspaceProduct.cancelLaunch}
                      onChangeFolder={() => {
                        workspaceProduct.cancelLaunch();
                        setWorkspacePicker({ open: true, view: "browse" });
                      }}
                    />
                  </SurfaceBoundary>
                ) : !session.opened && savedLink ? (
                  savedLinkPanel
                ) : !session.opened ? (
                  <div className={productStyles.newSessionHero}>
                    {activity}
                    {codingCapabilities.sessionCreationAvailable &&
                    resumeTarget ? (
                      <ResumeSessionLink
                        language={preferences.language}
                        target={resumeTarget}
                      />
                    ) : null}
                    {codingCapabilities.sessionCreationAvailable ? (
                      !workspacePicker.open ? (
                        <div
                          ref={heroPickerRef}
                          className={productStyles.heroPickerSlot}
                        >
                          <SurfaceBoundary
                            fallback={
                              <DeferredSurface label="Loading workspaces…" />
                            }
                          >
                            <NewSessionWorkspacePicker
                              presentation="hero"
                              cancelLabel={t("Change server")}
                              workspaces={recentEntries}
                              primaryAction="open"
                              onOpen={(workspace) =>
                                void openRecentWorkspace(workspace)
                              }
                              onRemove={removeRecentWorkspace}
                              {...(serverWorkingDirectory
                                ? { serverWorkingDirectory }
                                : {})}
                              {...(workspaceBrowse
                                ? { browse: workspaceBrowse }
                                : {})}
                              error={workspaceError}
                              errorKind={workspaceErrorKind}
                              onOpenModelSettings={openModelsSettings}
                              creating={
                                session.status === "connecting" ||
                                workspaceProduct.transitioning
                              }
                              onCancel={disconnect}
                              onCreate={({ workspacePath }) =>
                                createSessionInWorkspace(
                                  workspacePath,
                                  undefined,
                                  { preferExisting: true },
                                )
                              }
                            />
                          </SurfaceBoundary>
                        </div>
                      ) : null
                    ) : (
                      <section
                        className={productStyles.sessionUnavailable}
                        role="status"
                      >
                        <strong>{t("Coding sessions unavailable")}</strong>
                        <p>
                          {t(
                            "This Octos server does not support starting coding sessions in this Web app.",
                          )}
                        </p>
                        <button type="button" onClick={disconnect}>
                          {t("Change server")}
                        </button>
                      </section>
                    )}
                    {codingCapabilities.sessionCreationAvailable ? (
                      <TaskTemplateHome
                        variant="chooser"
                        language={preferences.language}
                        notice={templateHomeNotice}
                        {...templateShortcuts}
                        onUse={chooseTemplate}
                        catalog={templateCatalog}
                        mine={{
                          templates: myTemplates,
                          ...myTemplateHandlers,
                        }}
                      />
                    ) : null}
                  </div>
                ) : (
                  <>
                    {searchOpen ? (
                      <Suspense fallback={null}>
                        <ConversationSearch
                          query={conversationSearch.query}
                          onQueryChange={conversationSearch.setQuery}
                          caseSensitive={conversationSearch.caseSensitive}
                          onCaseSensitiveChange={
                            conversationSearch.setCaseSensitive
                          }
                          matchCount={conversationSearch.matchCount}
                          activeIndex={conversationSearch.activeIndex}
                          onNext={conversationSearch.nextMatch}
                          onPrevious={conversationSearch.previousMatch}
                          onClose={() => {
                            setSearchOpen(false);
                            conversationSearch.setQuery("");
                            composerRef.current?.focus();
                          }}
                        />
                      </Suspense>
                    ) : null}
                    {savedLinkPanel}
                    <SurfaceBoundary
                      key={activeSessionKey ?? undefined}
                      name="Conversation"
                      fallback={
                        <DeferredSurface label="Loading conversation…" />
                      }
                    >
                      <AttachmentAccessContext.Provider
                        value={attachmentAccess}
                      >
                        {teamRevocationNotice && !revokedActiveSession ? (
                          <div
                            className="team-revocation-banner"
                            data-testid="team-revocation-banner"
                            role="alert"
                          >
                            <span>
                              {teamRevocationNotice === "revoked"
                                ? t(
                                    "Access to this shared workspace has ended.",
                                  )
                                : t(
                                    "Your seat in this shared workspace changed to read-only reviewer.",
                                  )}
                            </span>
                            <button
                              type="button"
                              className="button button-sm"
                              onClick={() => setTeamRevocationNotice(null)}
                            >
                              {t("Dismiss")}
                            </button>
                          </div>
                        ) : null}
                        {revokedActiveSession ? (
                          <div
                            className="team-revoked-state"
                            data-testid="team-revoked-state"
                            role="status"
                          >
                            <p>
                              {t("Access to this shared workspace has ended.")}
                            </p>
                          </div>
                        ) : (
                          <>
                            {tabLock.state.kind === "held-elsewhere" ? (
                              <TabLockBanner
                                onTakeOver={() => {
                                  tabLock.takeOver();
                                  // The banner unmounts on the flip; hand
                                  // focus back to the composer instead of
                                  // dropping it on <body>.
                                  requestAnimationFrame(() =>
                                    composerRef.current?.focus(),
                                  );
                                }}
                              />
                            ) : null}
                            <Timeline
                              key={activeSessionKey ?? undefined}
                              chat={chatOnScreen}
                              approval={
                                teamReviewer ? null : interactions.approval
                              }

                              revealEntryId={revealUserEntry?.id ?? null}
                              highlightedEntryId={highlightedUserEntryId}
                              fileOutputRecovery={
                                recoverFileOutput
                                  ? renderChatFileOutputs(true)
                                  : null
                              }
                              onContinueTask={
                                canRecoverTurn
                                  ? (prompt) => void submit(prompt)
                                  : undefined
                              }
                              viewState={conversationViewState}
                              onSaveViewState={syncConversationFollow}
                              entries={
                                conversation.showReasoning
                                  ? conversation.timeline
                                  : conversation.timeline.filter(
                                      (entry) => entry.kind !== "reasoning",
                                    )
                              }
                              connected={session.connected}
                              workspaceFileReadAvailable={supportsMethod(
                                session.capabilities,
                                CORE_UI_METHODS.SESSION_FILES_READ,
                              )}
                              workspaceRoot={attachmentWorkspaceRoot}
                              turnChanges={safety.turnChanges}
                              receiptSource={receiptSource}
                              onEditMessage={
                                editHistoryAvailable &&
                                !teamReviewer &&
                                tabLock.state.kind !== "held-elsewhere"
                                  ? editUserMessage
                                  : undefined
                              }
                              onSaveTemplate={saveEntryAsTemplate}
                              onSelectCitation={
                                notebook.available
                                  ? (citation, list) => {
                                      notebook.openCitation(citation, list);
                                      if (!compact) {
                                        notebook.activateNotebook();
                                        openSidebarSources();
                                      } else {
                                        showPanel("sources");
                                      }
                                    }
                                  : undefined
                              }
                              pinnedEntryIds={notebook.pinnedEntryIds}
                              onForkConversation={
                                forkHistoryAvailable
                                  ? () => openHistory("fork")
                                  : undefined
                              }
                              onPinToNote={
                                notebook.available && notebook.canWrite
                                  ? (entry) => {
                                      const title =
                                        entry.body
                                          .split("\n")
                                          .find((line) => line.trim())
                                          ?.replace(/^#+\s*/, "")
                                          .replace(/[*_`]+/g, "")
                                          .slice(0, 60) || t("Saved answer");
                                      void notebook
                                        .saveNote({
                                          entryId: entry.id,
                                          title,
                                          contentMarkdown: entry.body,
                                          ...(entry.citations?.length
                                            ? { citations: entry.citations }
                                            : {}),
                                        })
                                        .then((saved) => {
                                          if (
                                            saved &&
                                            activeSessionKeyRef.current ===
                                              activeSessionKey &&
                                            activeSessionClientRef.current ===
                                              protocol.client
                                          ) {
                                            showPanel("notes");
                                          }
                                        });
                                    }
                                  : undefined
                              }
                              searchQuery={
                                searchOpen
                                  ? conversationSearch.query
                                  : undefined
                              }
                              editUnavailable={
                                session.connected && !editHistoryAvailable
                                  ? t(
                                      managedChat
                                        ? "This server cannot open a branch of a managed Chat. Editing sent messages is unavailable here."
                                        : "Editing sent messages requires conversation rewind and branching on this server.",
                                    )
                                  : undefined
                              }
                              turnUndo={
                                turnUndoAvailable && !teamReviewer
                                  ? renderTurnUndo
                                  : undefined
                              }
                              showThinking={conversation.showReasoning}
                              folds={timelineFolds}
                              onToggleFold={(id) =>
                                setTimelineFolds(toggleFold(timelineFolds, id))
                              }
                              onSetFold={(id, open) =>
                                setTimelineFolds(
                                  setFold(timelineFolds, id, open),
                                )
                              }
                              // A chat keeps its steps folded (T-D): no bar.
                              onExpandAll={
                                chatOnScreen
                                  ? undefined
                                  : () =>
                                      setTimelineFolds(
                                        expandAll(timelineFolds, [
                                          ...conversation.timeline
                                            .filter(
                                              (entry) =>
                                                entry.kind === "reasoning" ||
                                                entry.kind === "tool",
                                            )
                                            .map((entry) => entry.id),
                                          ...stepGroupIds(
                                            conversation.timeline,
                                          ),
                                          ...conversation.timeline.flatMap(
                                            (entry) =>
                                              entry.kind === "assistant" &&
                                              parseTextPlan(entry.body)
                                                ? [`plan:${entry.id}`]
                                                : [],
                                          ),
                                        ]),
                                      )
                              }
                              onCollapseAll={
                                chatOnScreen
                                  ? undefined
                                  : () =>
                                      setTimelineFolds(
                                        collapseAll(timelineFolds),
                                      )
                              }
                              emptyState={
                                conversation.timeline.length === 0 &&
                                !openingSession &&
                                session.recovery.phase === "healthy" ? (
                                  notebook.active ? (
                                    <Suspense fallback={null}>
                                      <NotebookGuide
                                        notebook={notebook}
                                        language={preferences.language}
                                        onAskQuestion={
                                          handleAskNotebookQuestion
                                        }
                                        onGeneratePreset={
                                          handleGenerateStudioPreset
                                        }
                                        onOpenSources={(intent) => {
                                          if (intent) {
                                            notebook.requestSourceComposer(
                                              intent,
                                            );
                                          }
                                          if (!compact) {
                                            openSidebarSources();
                                          } else {
                                            showPanel("sources");
                                          }
                                        }}
                                      />
                                    </Suspense>
                                  ) : (
                                    <TaskTemplateHome
                                      variant="session"
                                      activity={activity}
                                      language={preferences.language}
                                      workspaceName={activeWorkspaceName}
                                      resume={
                                        chatOnScreen ? null : resumeTarget
                                      }
                                      chat={chatOnScreen}
                                      catalog={templateCatalog}
                                      notice={templateHomeNotice}
                                      mine={{
                                        templates: myTemplates,
                                        ...myTemplateHandlers,
                                      }}
                                      writeAccess={
                                        templateWriteProfile
                                          ? {
                                              busy:
                                                safety.permission.busy ||
                                                Boolean(permissionTransition) ||
                                                runtimeMutationBlocked,
                                              onAllow: () =>
                                                void safety.updatePermission(
                                                  templateWriteProfile,
                                                ),
                                            }
                                          : null
                                      }
                                      readAccess={
                                        appliedTemplate &&
                                        templatePermission?.sessionKey ===
                                          activeSessionKey
                                          ? {
                                              action: templatePermission.action,
                                              busy: templatePermission.busy,
                                              error: templatePermission.error,
                                            }
                                          : null
                                      }
                                      templatesDisabled={
                                        templatePermission?.sessionKey ===
                                          activeSessionKey &&
                                        templatePermission.busy
                                      }
                                      {...templateShortcuts}
                                      onUse={chooseTemplate}
                                    />
                                  )
                                ) : undefined
                              }
                            />
                          </>
                        )}
                      </AttachmentAccessContext.Provider>
                    </SurfaceBoundary>
                    {conversation.turnRecovery ? (
                      <SurfaceBoundary
                        fallback={
                          <DeferredSurface label="Checking response status…" />
                        }
                      >
                        <TurnRecoveryNotice
                          recovery={conversation.turnRecovery}
                          onRetry={() => void conversation.retryTurnRecovery()}
                          keepsMessage={Boolean(unconfirmedMessage)}
                          onContinue={() => {
                            // N79: Octos may have it, so it is kept, marked,
                            // for the user to send again after checking.
                            if (unconfirmedMessage && activeSessionKey)
                              holdMessage(activeSessionKey, unconfirmedMessage);
                            conversation.continueWithoutTurn();
                          }}
                        />
                      </SurfaceBoundary>
                    ) : null}
                    {session.connected &&
                    activityLabel &&
                    !conversation.turnRecovery &&
                    !interactions.approval &&
                    !interactions.question &&
                    (Boolean(longWait) ||
                      turnStarting ||
                      !(
                        conversation.showReasoning &&
                        activityLabel === "Thinking…" &&
                        conversation.timeline.some(
                          (entry) =>
                            entry.kind === "reasoning" &&
                            entry.status === "running",
                        )
                      )) ? (
                      <div className={productStyles.thinkingIndicator}>
                        <OctopusLogo
                          size={18}
                          className={productStyles.thinkingOctopus}
                        />
                        <span>
                          <span role="status">
                            {turnStarting
                              ? t("Starting…")
                              : localizedActivityLabel}
                          </span>
                          {longWait ? (
                            <small data-waiting-feedback="true">
                              <br />
                              {longWait.phase !== activityLabel ? (
                                <>{t(longWait.phase)} · </>
                              ) : null}
                              {t("Elapsed {value0}", {
                                value0: waitDuration,
                              })}
                              {longWait.stalled ? (
                                <>
                                  <br />
                                  <span aria-live="polite">
                                    {t(
                                      "You can stop this turn, check the connection, or retry.",
                                    )}
                                  </span>
                                </>
                              ) : null}
                            </small>
                          ) : null}
                        </span>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            </div>
            <div
              ref={composerWrapRef}
              className={`composer-wrap${revokedActiveSession || !session.opened || workspaceProduct.launch.decision ? " is-hidden" : ""}`}
              data-tucked={
                showJumpLatest &&
                !composerFocused &&
                !composerDropping &&
                !interactions.approval &&
                !interactions.question &&
                !openingSession &&
                !navigationPending
                  ? "true"
                  : undefined
              }
              onFocusCapture={(event) => {
                if (!event.target.closest('[data-dock="true"]')) {
                  setComposerFocused(true);
                }
              }}
              onBlurCapture={(event) => {
                const next = event.relatedTarget;
                if (
                  !(next instanceof Node) ||
                  !event.currentTarget.contains(next) ||
                  (next instanceof Element &&
                    Boolean(next.closest('[data-dock="true"]')))
                ) {
                  setComposerFocused(false);
                }
              }}
            >
              {showJumpLatest || userNavState.total >= 2 ? (
                <div
                  className={productStyles.composerFloatingDock}
                  data-dock="true"
                >
                  <UserMessageNav
                    state={userNavState}
                    announcement={userJumpNotice}
                    onStep={stepUserMessage}
                  />
                  {showJumpLatest ? (
                    <button
                      type="button"
                      className={productStyles.jumpLatest}
                      onClick={jumpToLatestAndSyncUserNav}
                    >
                      {t("Back to latest ↓")}
                    </button>
                  ) : null}
                </div>
              ) : null}
              {session.opened && openingSession ? (
                <div className={productStyles.pendingNavigation} role="status">
                  <span className={productStyles.pendingNavigationCopy}>
                    <strong>{t("Opening conversation…")}</strong>
                  </span>
                  <button type="button" onClick={workspaceProduct.cancelLaunch}>
                    {t("Cancel")}
                  </button>
                </div>
              ) : null}
              {navigationPending ? (
                <div
                  className={productStyles.pendingNavigation}
                  role="status"
                  aria-live="polite"
                >
                  <span className={productStyles.pendingNavigationCopy}>
                    <strong>
                      {navigationPending.phase === "restoring"
                        ? t("Finishing recovery before navigation")
                        : navigationPending.kind === "new-session"
                          ? t("New Session opens next")
                          : t("Session switch runs next")}
                    </strong>
                    <small title={navigationPending.cwd}>
                      {t(
                        navigationPending.phase === "restoring"
                          ? "Octos accepted the turn. Durable state is syncing before this action continues in {workspace}."
                          : "Octos is accepting the current turn. This action will continue automatically in {workspace}.",
                        { workspace: workspaceName(navigationPending.cwd) },
                      )}
                    </small>
                  </span>
                  <button
                    type="button"
                    aria-label={t("Cancel pending Session navigation")}
                    onClick={workspaceProduct.cancelPendingNavigation}
                  >
                    {t("Cancel")}
                  </button>
                </div>
              ) : null}
              <p className="sr-only" role="status" aria-live="polite">
                {approvalShortcutHint ?? ""}
              </p>
              {(!teamReviewer && interactions.approval) || interactions.question
                ? null
                : readOnlyNotice(false)}
              {offlineHold ? (
                <div
                  className={`recovery-banner recovery-${session.recovery.phase}`}
                  role="status"
                >
                  <span className="recovery-banner-mark">
                    <RefreshIcon size={16} />
                  </span>
                  <span>
                    <strong>
                      {t(
                        session.recovery.phase === "reconnecting"
                          ? "Reconnecting to Octos"
                          : session.recovery.phase === "hydrating"
                            ? "Restoring session state"
                            : "Session recovery required",
                      )}
                    </strong>
                    <small>
                      {t(
                        session.recovery.phase === "reconnecting"
                          ? "The connection to Octos was interrupted. Reconnecting. Keep writing: what you send now waits here until you send it again."
                          : session.recovery.phase === "hydrating"
                            ? "The connection was restored. Reloading the session before accepting more work."
                            : "Octos could not restore this session automatically. This is not something you did. Try again; if it keeps failing, copy the diagnostics for whoever runs the server.",
                      )}
                    </small>
                    {session.recovery.detail ? (
                      <details className="recovery-technical-detail">
                        <summary>{t("Technical details")}</summary>
                        <code>{session.recovery.detail}</code>
                      </details>
                    ) : null}
                    <span className="recovery-actions">
                      {session.recovery.phase !== "reconnecting" &&
                      session.recovery.phase !== "hydrating" &&
                      !session.recoveryPending ? (
                        <button
                          type="button"
                          onClick={() => void session.retryRecovery()}
                        >
                          {t("Try again")}
                        </button>
                      ) : null}
                      {/* N76: the same redacted snapshot Help and Settings offer. */}
                      <CopyDiagnostics report={diagnosticsReport} />
                    </span>
                  </span>
                </div>
              ) : null}
              {!offlineHold && sessionStripState.kind === "retry-needed" ? (
                // N90: the strip only says "Retry needed"; this says why.
                // A request failed; the session itself is still connected,
                // so there is nothing to retry here but that action.
                <ErrorNotice
                  className="conversation-error"
                  title={t("Something went wrong talking to Octos.")}
                  next={t(
                    "Try what you were doing again; if it keeps happening, copy the diagnostics for whoever runs the server.",
                  )}
                  error={session.error}
                  actions={
                    <button type="button" onClick={session.dismissError}>
                      {t("Dismiss")}
                    </button>
                  }
                />
              ) : null}
              {session.connected &&
              protocol.client &&
              session.opened?.active_profile_id &&
              !teamReviewer &&
              !navigationPending &&
              !openingSession &&
              tabLock.state.kind !== "held-elsewhere" &&
              supportsConnectorForm(session.capabilities) ? (
                <ConnectorFieldPrompt
                  key={protocol.authorityKey}
                  client={protocol.client}
                  profileId={session.opened.active_profile_id}
                  sessionId={session.opened.session_id}
                  activeTurnId={activeTurnId}
                  currentTurnId={protocol.currentTurnId}
                  claimRequest={protocol.claimConnectorRequest}
                  composerRef={composerRef}
                />
              ) : null}
              {!teamReviewer && !offlineHold && interactions.approval ? (
                <SurfaceBoundary
                  key={`approval:${interactions.approval.approvalId}`}
                  name="Approval"
                  actions={recoveryStop}
                  fallback={<DeferredSurface label="Loading approval…" />}
                >
                  <ApprovalPanel
                    chatConnectorConsent={
                      mode === "chat" &&
                      supportsChatConnectorConsent(session.capabilities)
                    }
                    approval={interactions.approval}
                    busy={interactions.busy}
                    error={interactions.error}
                    onDecide={(decision, scope, scopeOverride) =>
                      void interactions.respondApproval(
                        decision,
                        remote ? "request" : scope,
                        remote ? undefined : scopeOverride,
                      )
                    }
                    {...(conversation.interruptible
                      ? { onInterrupt: () => void conversation.interrupt() }
                      : {})}
                    onReviewDiff={(previewId) =>
                      openChangePreview(previewId, true)
                    }
                    onceOnly={remote}
                    notice={readOnlyNotice(true)}
                    instructions={
                      canPromoteQueued &&
                      activeTurnId &&
                      !interactions.busy &&
                      !appliedTemplate &&
                      !notebook.composingResearch &&
                      supportsFeature(
                        session.capabilities,
                        TURN_STEER_ACTIVE_ONLY,
                      ) &&
                      (!interactions.approval.turnId ||
                        interactions.approval.turnId === activeTurnId) ? (
                        <div className="approval-followup">
                          {queuedPrompts}
                          {conversation.canSteerInput ? (
                            <TurnInstructionInput
                              draft={draft}
                              onChange={changeComposerDraft}
                              enabled={steerFollowUp}
                              onSubmit={() =>
                                void submit(undefined, {
                                  expectedSteerTurn: activeTurnId,
                                })
                              }
                            />
                          ) : null}
                        </div>
                      ) : undefined
                    }
                  />
                </SurfaceBoundary>
              ) : !offlineHold && interactions.question ? (
                <SurfaceBoundary
                  key={`question:${interactions.question.questionId}`}
                  name="Question"
                  actions={recoveryStop}
                  fallback={<DeferredSurface label="Loading question…" />}
                >
                  <UserQuestionPanel
                    key={interactions.question.questionId}
                    request={interactions.question}
                    busy={interactions.busy}
                    error={interactions.error}
                    onSubmit={(answers) =>
                      void interactions.respondQuestion(answers)
                    }
                    {...(conversation.interruptible
                      ? { onInterrupt: () => void conversation.interrupt() }
                      : {})}
                    notice={readOnlyNotice(true)}
                  />
                </SurfaceBoundary>
              ) : (
                <>
                  {commandError ? <p role="alert">{commandError}</p> : null}
                  {permissionDefaultGate?.phase === "failed" &&
                  permissionDefaultGate.network !==
                    defaultNetworkForPermissionMode(
                      permissionDefaultGate.mode,
                    ) ? (
                    <p className="field-note" role="alert">
                      {t(
                        "This server cannot apply the saved permission and network combination. Choose a permission below for this session and update your defaults in Settings.",
                      )}
                    </p>
                  ) : permissionDefaultGate?.phase === "failed" ? (
                    <p className="field-note" role="alert">
                      {chatOnScreen
                        ? t(
                            "The server hasn't confirmed that this chat is read-only with no network, so sending is blocked in this chat.",
                          )
                        : t(
                            "The server hasn't confirmed your new-session permission default, so sending is blocked in this session.",
                          )}{" "}
                      <button
                        type="button"
                        className="field-note-action"
                        onClick={() =>
                          openedSessionId &&
                          applyPermissionDefault(
                            openedSessionId,
                            permissionDefaultGate,
                          )
                        }
                      >
                        {t("Retry permission default")}
                      </button>
                    </p>
                  ) : permissionDefaultGate?.phase === "other-profile" ? (
                    <p className="field-note" role="alert">
                      {t(
                        "This session's id isn't bound to the profile it opened under, so your new-session permission default was not sent and sending is blocked in this session.",
                      )}
                    </p>
                  ) : permissionDefaultGate ? (
                    <p className="field-note" role="status">
                      {chatOnScreen
                        ? t(
                            "Making this chat read-only with no network. Sending waits until the server confirms it.",
                          )
                        : t(
                            "Applying your new-session permission default. Sending waits until the server confirms it.",
                          )}
                    </p>
                  ) : permissionTransition &&
                    permissionTransition !== "applying" ? (
                    <p className="field-note" role="status">
                      {permissionTransition === "elsewhere"
                        ? t(
                            "Another tab is changing the permission. Sending waits until the server confirms it.",
                          )
                        : t(
                            "The server didn't confirm the permission change, so sending is paused until you re-read it.",
                          )}{" "}
                      {/* A chat re-reads from its file-outputs control. */}
                      {chatFileOutputsControl ? null : (
                        <button
                          type="button"
                          className="field-note-action"
                          onClick={() => void safety.rereadPermission()}
                        >
                          {t("Re-read the server's permission")}
                        </button>
                      )}
                    </p>
                  ) : null}
                  {draftCapacityBlocked ? (
                    <p role="status">
                      {t(
                        "This tab already keeps 50 unsent drafts. Send or clear this input before switching conversations. Copy it first if you want to keep it elsewhere.",
                      )}
                    </p>
                  ) : !draftSaved ? (
                    <p role="status">
                      {t(
                        "Draft changes could not be saved on this device. Copy your text before closing this tab; an older draft may be restored.",
                      )}
                    </p>
                  ) : null}
                  {queuedPrompts}
                  {heldMessages.length ? (
                    <Suspense fallback={null}>
                      <HeldMessages
                        messages={heldMessages}
                        online={session.connected}
                        sendable={
                          session.connected &&
                          !conversation.turnRecovery &&
                          tabLock.state.kind !== "held-elsewhere"
                        }
                        stored={heldStored}
                        editBlocked={Boolean(
                          draft.trim() || attachmentSnapshot?.entries.length,
                        )}
                        onSend={(message) => {
                          void submit({ held: message });
                          composerRef.current?.focus();
                        }}
                        onEdit={(message) => void editHeld(message)}
                        onDiscard={discardHeld}
                      />
                    </Suspense>
                  ) : null}
                  <div
                    ref={composerBoxRef}
                    tabIndex={-1}
                    className={
                      composerDropping
                        ? `composer ${productStyles.composerDropping}`
                        : "composer"
                    }
                  >
                    {conversation.steeringEnabled &&
                    ((!compact && steerDraft) || conversation.steerUnknown) ? (
                      <p className="field-note" role="status">
                        {!steerDraft || compact
                          ? null
                          : steerFollowUp
                            ? t(
                                "Enter adds to this turn with its current settings. Tab queues for later.",
                              )
                            : t(
                                "This message will start after the current response.",
                              )}
                        {conversation.steerUnknown ? (
                          <>
                            {" "}
                            {t(
                              "A steering result was inconclusive; queued prompts are paused.",
                            )}
                            <button
                              type="button"
                              className="field-note-action"
                              onClick={() => conversation.retrySteerDelivery()}
                            >
                              {t("Retry queued delivery")}
                            </button>
                          </>
                        ) : null}
                      </p>
                    ) : null}
                    {conversation.inputError ? (
                      <p role="alert">{t(conversation.inputError)}</p>
                    ) : null}
                    {notebook.active ? (
                      <Suspense fallback={null}>
                        <GroundingBar
                          mode={notebook.groundingMode}
                          composingResearch={notebook.composingResearch}
                          onResearch={
                            notebook.canWrite && skillsCapabilities
                              ? composeResearch
                              : undefined
                          }
                          sources={notebook.sources}
                          selectedCount={notebook.selectedSourceIds.length}
                          totalCount={notebook.sources.length}
                          noteCount={notebook.notes.length}
                          modelLocality={(() => {
                            const m = models.state.models.find(
                              (entry) => entry.selected,
                            );
                            if (!m) return null;
                            const key = (m.family ?? m.provider).toLowerCase();
                            return key === "oasp" ||
                              key === "ollama" ||
                              key === "lmstudio" ||
                              key === "vllm"
                              ? "local_oasp"
                              : "cloud";
                          })()}
                          modelProviderLabel={
                            models.state.models.find((entry) => entry.selected)
                              ?.provider
                          }
                          onModeChange={notebook.setGroundingMode}
                          onOpenSources={() => {
                            if (!compact) {
                              openSidebarSources();
                            } else {
                              showPanel("sources");
                            }
                          }}
                          onOpenStudio={() => showPanel("studio")}
                          onOpenNotes={() => showPanel("notes")}
                          onDeselectSensitive={() =>
                            void notebook.deselectSensitiveSources()
                          }
                          selectedSkills={selectedDraftSkills}
                          onRemoveSkills={() =>
                            updateSkillDraft(
                              removeDraftSkills(draftRef.current),
                            )
                          }
                          readOnlyPermission={
                            currentPermission?.mode === "read_only"
                          }
                        />
                      </Suspense>
                    ) : null}
                    {conversation.attachments ? (
                      <AttachmentTray
                        modelFacts={servingFacts}
                        store={conversation.attachments}
                        onRetry={retryAttachment}
                        onRemoved={() => composerRef.current?.focus()}
                      />
                    ) : null}
                    {attachmentsAvailable ? (
                      <input
                        ref={attachInputRef}
                        type="file"
                        multiple
                        hidden
                        aria-label={t("Choose files to attach")}
                        onChange={(event) => {
                          const files = [...(event.target.files ?? [])];
                          event.target.value = "";
                          void attachFiles(files);
                        }}
                      />
                    ) : null}
                    {suggestedCommands.length > 0 ? (
                      <Suspense fallback={null}>
                        <CommandPalette
                          id={COMMAND_PALETTE_ID}
                          commands={suggestedCommands}
                          selectedIndex={Math.min(
                            selectedCommandIndex,
                            Math.max(0, suggestedCommands.length - 1),
                          )}
                          onSelect={chooseCommand}
                          onSelectedIndexChange={setSelectedCommandIndex}
                          onDismiss={() => {
                            setCommandPaletteDismissed(true);
                            setSelectedCommandIndex(0);
                            composerRef.current?.focus();
                          }}
                        />
                      </Suspense>
                    ) : null}
                    {recoverFileOutput ? null : chatFileOutputsControl}
                    <SurfaceBoundary
                      key={activeSessionKey ?? undefined}
                      name="Message input"
                      actions={recoveryStop}
                      fallback={<DeferredSurface label="Loading composer…" />}
                    >
                      <ComposerInput
                        attachmentNotice={
                          attachNotice?.sessionKey === activeSessionKey &&
                          (!attachNotice.untilUploaded ||
                            conversation.attachments
                              ?.getSnapshot()
                              .entries.some((file) => file.status !== "ready"))
                            ? attachNotice
                            : null
                        }
                        phoneDictation={
                          compact &&
                          Boolean(activeSessionKey) &&
                          !settingsOpen &&
                          !workspacePicker.open &&
                          !workspaceProduct.launch.decision
                        }
                        recordKey={protocol.authorityKey}
                        fileTree={
                          supportsMethod(
                            session.capabilities,
                            CORE_UI_METHODS.SESSION_FILES_LIST,
                          ) &&
                          supportsMethod(
                            session.capabilities,
                            CORE_UI_METHODS.SESSION_FILES_READ,
                          )
                            ? workspaceTree
                            : null
                        }
                        skills={installedSkills}
                        inputRef={composerRef}
                        focusOnMount={
                          !compact && !settingsOpen && !workspacePicker.open
                        }
                        sendBlockedReason={
                          phoneSendBlockedReason ??
                          reviewerBlockedReason ??
                          (permissionDefaultGate
                            ? t("Select a confirmed permission before sending.")
                            : undefined)
                        }
                        value={draft}
                        followUpSuggestion={
                          !notebook.composingResearch &&
                          !activeTurnId &&
                          followUpSuggestion &&
                          followUpSuggestion.sessionId ===
                            session.opened?.session_id
                            ? followUpSuggestion.text
                            : null
                        }
                        onDismissFollowUp={() => setFollowUpSuggestion(null)}
                        onChange={changeComposerDraft}
                        onCommandMove={(delta) =>
                          setSelectedCommandIndex(
                            (current) =>
                              (current + delta + suggestedCommands.length) %
                              suggestedCommands.length,
                          )
                        }
                        onCommandDismiss={() => {
                          // T-0756: both dismiss paths reset the same state.
                          setCommandPaletteDismissed(true);
                          setSelectedCommandIndex(0);
                        }}
                        onSubmit={() => {
                          // Sending pauses while a turn's outcome is uncertain.
                          if (conversation.turnRecovery) return;
                          const selected =
                            suggestedCommands[selectedCommandIndex];
                          if (selected) chooseCommand(selected);
                          else void submit(undefined, followUpOptions());
                        }}
                        {...(activeTurnId
                          ? {
                              onQueue: () =>
                                void submit(undefined, { queueOnly: true }),
                            }
                          : {})}
                        {...(conversation.canSendPendingNow &&
                        // #218: interrupting the running turn to flush
                        // pending input is a dispatch-adjacent action — a
                        // locked-out tab stays fully locked (same as
                        // App.submit's held-elsewhere gate).
                        tabLock.state.kind !== "held-elsewhere"
                          ? {
                              onSendPendingNow: sendPendingNow,
                            }
                          : {})}
                        onInterrupt={() => {
                          if (conversation.interruptible)
                            void conversation.interrupt();
                        }}
                        onTranscribeAudio={
                          protocol.client && mediaCapabilities?.asr
                            ? async (audio, filename, language) => {
                                const proxy =
                                  await protocol.client!.mediaProxyCommands();
                                const res = await proxy.transcribeAudio(
                                  audio,
                                  filename,
                                  language,
                                );
                                return res.text;
                              }
                            : undefined
                        }
                        placeholder={
                          (session.connected || session.opened) &&
                          codingCapabilities.turnStartAvailable
                            ? notebook.active
                              ? notebook.composingResearch
                                ? t(
                                    "What should I research and deliver? Try “Investigate solar power and make a 6-slide PPTX with sources.”",
                                  )
                                : t(
                                    "Ask a grounded question about your sources…",
                                  )
                              : isDotWindow
                                ? t("Message Octo")
                                : chatOnScreen
                                  ? t("Ask Octos anything…")
                                  : t(
                                      "Ask Octos to change, explain, or review code…",
                                    )
                            : session.connected
                              ? t("This server cannot start coding turns")
                              : t("Connect a workspace to begin")
                        }
                        disabled={
                          profileMutationBusy ||
                          !(session.connected || offlineHold) ||
                          workspaceProduct.transitioning ||
                          Boolean(navigationPending)
                        }
                        paletteId={COMMAND_PALETTE_ID}
                        commandCount={suggestedCommands.length}
                        selectedCommandId={
                          suggestedCommands[selectedCommandIndex]
                            ? `${COMMAND_PALETTE_ID}-${suggestedCommands[selectedCommandIndex].name}`
                            : undefined
                        }
                      />
                    </SurfaceBoundary>
                    <div className="composer-footer">
                      {session.opened ? (
                        <SurfaceBoundary
                          fallback={
                            <div
                              className={productStyles.sessionControlsFallback}
                              role="status"
                              aria-label={t("Loading session status")}
                            />
                          }
                        >
                          <ComposerSettingsRow>
                            {!chatOnScreen ||
                            skillsCapabilities ||
                            composerConnectorsAvailable ||
                            attachmentsAvailable ? (
                              <ComposerAddMenu
                                folder={
                                  chatOnScreen
                                    ? null
                                    : {
                                        name: activeWorkspaceName,
                                        path: activeSharedWorkspace
                                          ? activeWorkspaceName
                                          : activeWorkspacePath,
                                        disabled:
                                          navigationBlocked ||
                                          !codingCapabilities.sessionCreationAvailable,
                                        onChoose: chooseOtherFolder,
                                      }
                                }
                                onConnectors={
                                  composerConnectorsAvailable
                                    ? openComposerConnectors
                                    : null
                                }
                                skills={
                                  skillsCapabilities
                                    ? {
                                        load: loadSkills,
                                        isSelected: skillSelected,
                                        onUse: askForSkill,
                                        showWorkflows: true,
                                        onManage: setProfileExtensionsMode,
                                      }
                                    : null
                                }
                                skillActions={
                                  skillsCapabilities && session.opened
                                    ? {
                                        client: skillsCapabilities.client,
                                        profileId: protocol.profileId,
                                        sessionId: session.opened.session_id,
                                        capabilities:
                                          skillsCapabilities.capabilities,
                                      }
                                    : null
                                }
                                onAttachFiles={
                                  attachmentsAvailable
                                    ? openAttachmentPicker
                                    : null
                                }
                              />
                            ) : null}
                            <ModelChip
                              onManage={
                                showModelsSettings
                                  ? openModelsSettings
                                  : undefined
                              }
                              runtimeLabel={runtimeModelLabel}
                              pendingLabel={pendingProfileDefault}
                              control={modelControl}
                              facts={labelsFor(servingFacts)}
                            />
                            {session.connected &&
                            codingCapabilities.turnStartAvailable &&
                            !teamReviewer ? (
                              <EffortChip
                                key={protocol.authorityKey}
                                value={conversation.reasoningEffort}
                                onSelect={conversation.setReasoningEffort}
                              />
                            ) : null}
                            {permissionControl ? (
                              <PermissionControl
                                {...permissionControl}
                                // A chat shows what the server enforces and
                                // offers no wider access here (T-E adds it).
                                {...(chatOnScreen ? { locked: true } : {})}
                              />
                            ) : null}
                          </ComposerSettingsRow>
                        </SurfaceBoundary>
                      ) : null}
                      <div className="composer-actions">
                        {session.opened ? (
                          <Suspense fallback={null}>
                            <SessionStatusStrip
                              compact
                              model={
                                runtimeModelLabel ??
                                (profileModelLabel
                                  ? `${t("Profile model")} ${profileModelLabel}`
                                  : null)
                              }
                              permissionMode={permissionModeLabel}
                              state={sessionStripState}
                              activity={turnActivityState}
                              onOpenPane={() => setSessionConfigOpen(true)}
                            />
                          </Suspense>
                        ) : null}
                        {draftHint || composerUsage ? (
                          <UsageChip
                            estimate={draftHint}
                            usage={composerUsage}
                            contextPercent={contextPercent}
                          />
                        ) : null}
                        <TurnStopButton
                          activeTurnId={activeTurnId}
                          starting={turnStarting}
                          interruptingTurnId={conversation.interruptingTurnId}
                          available={conversation.interruptible}
                          onInterrupt={() => void conversation.interrupt()}
                        />
                        {(conversation.canSendPendingNow || sendingNow) &&
                        !phoneSendBlockedReason &&
                        tabLock.state.kind !== "held-elsewhere" ? (
                          <button
                            type="button"
                            className="button button-sm"
                            title={t(
                              "Interrupt the current response and send pending input",
                            )}
                            disabled={sendingNow}
                            aria-busy={sendingNow || undefined}
                            onClick={sendPendingNow}
                          >
                            {sendingNow
                              ? t("Sending…")
                              : t("Stop and send next (Ctrl+X)")}
                          </button>
                        ) : null}
                        <div
                          className="composer-submit-actions"
                          data-followup={followUp || undefined}
                        >
                          {steerFollowUp && !phoneSendBlockedReason ? (
                            <button
                              type="button"
                              className="button button-sm"
                              disabled={
                                !(session.connected || offlineHold) ||
                                profileMutationBusy ||
                                workspaceProduct.transitioning ||
                                Boolean(navigationPending) ||
                                Boolean(conversation.turnRecovery) ||
                                strictSkillConflict
                              }
                              title={t(
                                "Queue for after the current response (Tab)",
                              )}
                              onClick={() =>
                                submit(undefined, { queueOnly: true })
                              }
                            >
                              {t("Queue for next turn")}
                            </button>
                          ) : null}
                          {(!activeTurnId || draft.trim()) &&
                          !phoneSendBlockedReason ? (
                            <button
                              className={
                                followUp
                                  ? "button button-sm button-primary"
                                  : "send-button"
                              }
                              type="button"
                              onClick={() => {
                                void submit(undefined, followUpOptions());
                                composerRef.current?.focus();
                              }}
                              disabled={
                                profileMutationBusy ||
                                !(session.connected || offlineHold) ||
                                workspaceProduct.transitioning ||
                                Boolean(navigationPending) ||
                                Boolean(conversation.turnRecovery) ||
                                strictSkillConflict ||
                                !draft.trim()
                              }
                              aria-label={sendLabel}
                              data-tip={sendLabel}
                              data-tip-side="top"
                            >
                              {followUp ? sendLabel : "↑"}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                  {conversation.turnRecovery ? (
                    <button
                      className={productStyles.recoveryLink}
                      type="button"
                      onClick={jumpToLatest}
                    >
                      {t("Sending paused · View response status")}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </section>
          {modeHomeActive && mode ? (
            <ModeHome
              activity={activity}
              mode={mode}
              chatCount={chatKeys.size}
              compact={compact}
              sidebarOpen={!sidebarCollapsed}
              onOpenSessions={() => setSidebarCollapsed(false)}
              newSessionAvailable={
                mode === "chat"
                  ? newChatAvailable && !chatCreating
                  : codingCapabilities.sessionCreationAvailable
              }
              onNewSession={() =>
                mode === "chat" ? void createChat() : requestNewSession()
              }
              onDropFiles={
                desktopCanStart && !chatCreating
                  ? (files) => void openForDrop(files)
                  : undefined
              }
              notice={
                (mode === "chat" ? chatError : null) ??
                (modeRestoreGone !== mode
                  ? null
                  : mode === "chat"
                    ? t(
                        "The chat last open here is no longer available, so nothing was opened. Choose one from the list.",
                      )
                    : t(
                        "The session last open in Code is no longer available, so nothing was opened. Choose one from the list.",
                      ))
              }
              navigationTriggerClassName={productStyles.navigationTrigger ?? ""}
              recents={
                mode === "code" && recentEntries.length ? (
                  <Suspense fallback={null}>
                    <RecentWorkspaceList
                      workspaces={recentEntries}
                      browse={workspaceBrowse}
                      creating={
                        session.status === "connecting" ||
                        workspaceProduct.transitioning
                      }
                      onStart={(path) => void createSessionInWorkspace(path)}
                      onOpen={(workspace) =>
                        void openRecentWorkspace(workspace)
                      }
                      onRemove={removeRecentWorkspace}
                    />
                  </Suspense>
                ) : null
              }
              templates={
                mode === "chat" && newChatAvailable ? (
                  <TaskTemplateHome
                    variant="chooser"
                    chat
                    language={preferences.language}
                    catalog={CHAT_TEMPLATES}
                    templatesDisabled={chatCreating || navigationBlocked}
                    {...templateShortcuts}
                    onUse={(template) => {
                      preferences.recordTemplateUse(template.id);
                      void createChat(template);
                    }}
                  />
                ) : null
              }
            />
          ) : null}
          {remoteView === "home" && !productRoute ? (
            <div className="conversation remote-pane">
              <Suspense
                fallback={<DeferredSurface label="Loading remote control…" />}
              >
                <RemoteHome
                  browse={workspaceBrowse}
                  overview={remoteOverviewState}
                  folders={remoteFolders}
                  folderStates={remoteCatalog}
                  link={remoteServerLink}
                  listedAt={remoteListedAt}
                  openingKey={remoteOpening}
                  openError={remoteError}
                  canCreateSession={codingCapabilities.sessionCreationAvailable}
                  createKey={remoteCreating}
                  now={remoteNow}
                  onOpen={(row) => void openRemoteRow(row)}
                  onOpenLink={(reference) => {
                    const key = workspaceSessionKey(
                      reference.workspaceRoot,
                      reference.profileId,
                      reference.sessionId,
                    );
                    const url = new URL(
                      withRemoteView(window.location.href, false),
                    );
                    url.searchParams.set("s", key);
                    window.history.replaceState(window.history.state, "", url);
                    setRemoteView(null);
                    setSavedLinkError(null);
                    setSavedLink({ key, reference });
                  }}
                  language={preferences.language}
                  templateDraft={remoteTemplateDraft}
                  onNewSession={(path, template) =>
                    void newRemoteSession(path, template)
                  }
                  onAddFolder={(path) =>
                    setRemoteFolders(
                      rememberRemoteFolder(
                        browserStorage("localStorage"),
                        connection.endpoint,
                        path,
                      ),
                    )
                  }
                  onRemoveFolder={(path) =>
                    setRemoteFolders(
                      forgetRemoteFolder(
                        browserStorage("localStorage"),
                        connection.endpoint,
                        path,
                      ),
                    )
                  }
                  onRefresh={() => {
                    setRemoteNow(Date.now());
                    setRemoteRefresh((value) => value + 1);
                  }}
                  onOpenSessions={() => setSidebarCollapsed(false)}
                  onOpenFull={() => setRemoteViewInUrl(null)}
                />
              </Suspense>
            </div>
          ) : null}
          {discoverRouteActive && (
            <div className="conversation discovery-pane">
              <Suspense
                fallback={<DeferredSurface label="Loading registry…" />}
              >
                <DiscoveryPage
                  key={JSON.stringify([
                    protocol.authorityKey,
                    settingsProfileId,
                    session.opened?.session_id,
                  ])}
                  client={protocol.client}
                  capabilities={session.capabilities ?? undefined}
                  profileId={settingsProfileId}
                  sessionId={session.opened?.session_id ?? ""}
                  {...(activeWorkspacePath
                    ? { workspaceRoot: activeWorkspacePath }
                    : {})}
                  canViewSkills={
                    skillsSettingsAvailable ||
                    (browseSignedInProfile &&
                      supportsMethod(
                        session.capabilities,
                        APPUI_SKILL_METHODS.SLIM_LIST,
                      ))
                  }
                  canViewConnectors={
                    connectorsSettingsAvailable ||
                    (browseSignedInProfile &&
                      supportsMethod(
                        session.capabilities,
                        APPUI_INVENTORY_METHODS.MCP,
                      ))
                  }
                  refresh={settingsOpen || profileExtensionsMode === "skills"}
                  onBack={onBackFromProductRoute}
                  onManage={(group) => {
                    setDiscoveryChoice(null);
                    setSettingsSection(
                      group === "skill" ? "skills" : "connectors",
                    );
                    setSettingsOpen(true);
                  }}
                  onOpenGoals={() => setProductRoute("goals")}
                  canReviewSkills={
                    skillsSettingsAvailable &&
                    supportsMethod(
                      session.capabilities,
                      APPUI_SKILL_METHODS.INSTALL,
                    )
                  }
                  canAddConnectors={
                    connectorsSettingsAvailable &&
                    supportsMcpConnectorManagement(session.capabilities)
                  }
                  onSelect={(target) => {
                    setDiscoveryChoice({
                      authority: protocol.authorityKey,
                      target,
                    });
                    if (target.kind === "skill")
                      setProfileExtensionsMode("skills");
                    else {
                      setSettingsSection("connectors");
                      setSettingsOpen(true);
                    }
                  }}
                  onSkillSource={() => {
                    setDiscoveryChoice(null);
                    setProfileExtensionsMode("skills");
                  }}
                  onConnectorSource={() => {
                    setDiscoveryChoice({
                      authority: protocol.authorityKey,
                      target: { kind: "connector-source" },
                    });
                    setSettingsSection("connectors");
                    setSettingsOpen(true);
                  }}
                />
              </Suspense>
            </div>
          )}
          {goalsRouteActive ? (
            <div className="conversation recent-outputs-pane">
              {goalCommands ? (
                <Suspense fallback={<DeferredSurface label="Loading goals…" />}>
                  <GoalsPage
                    key={protocol.authorityKey}
                    commands={goalCommands}
                    imCommands={goalImCommands ?? null}
                    client={protocol.client}
                    language={preferences.language}
                    workspaceRoot={activeWorkspacePath || null}
                    workspaceName={activeWorkspaceName}
                    onOpenSession={(goal) => void openGoalSession(goal)}
                    onCreated={() =>
                      setCatalogRefreshNonce((nonce) => nonce + 1)
                    }
                    onBack={onBackFromProductRoute}
                    onOpenImSettings={() => setProductRoute("discover")}
                    onOpenConnectors={() => {
                      setSettingsSection("connectors");
                      setSettingsOpen(true);
                    }}
                  />
                </Suspense>
              ) : (
                <p className="product-route-note">
                  {t("Connect to a server to see goals.")}
                </p>
              )}
            </div>
          ) : null}
          {recentOutputsRouteActive ? (
            <div className="conversation recent-outputs-pane">
              {protocol.client &&
              session.authenticated &&
              session.capabilities ? (
                <Suspense
                  fallback={<DeferredSurface label="Loading library…" />}
                >
                  <RecentOutputsPage
                    key={JSON.stringify([
                      protocol.authorityKey,
                      catalogProfileId,
                      recentOutputPick,
                    ])}
                    client={protocol.client}
                    capabilities={session.capabilities}
                    sessions={recentOutputSessions}
                    profileId={catalogProfileId}
                    onBack={onBackFromProductRoute}
                    catalog={templateCatalog}
                    workspaceName={activeWorkspaceName}
                    canCreate={Boolean(
                      (session.opened &&
                        codingCapabilities.turnStartAvailable &&
                        !teamReviewer) ||
                      (!session.opened &&
                        codingCapabilities.sessionCreationAvailable),
                    )}
                    onUseTemplate={(template, by) => {
                      setProductRoute(null);
                      if (activeSessionKey && draftRef.current.trim()) {
                        updateSkillDraft(
                          [
                            draftRef.current.trimEnd(),
                            template.copy[preferences.language].prompt,
                          ].join("\n\n"),
                        );
                      } else {
                        chooseTemplate(template, by);
                      }
                    }}
                    onOpenSourceSession={openRecentOutputSession}
                    onOpenMediaStudio={(kind) => {
                      setProductRoute(kind);
                      setSettingsOpen(false);
                    }}
                    initialSelectedId={recentOutputPick ?? undefined}
                  />
                </Suspense>
              ) : (
                <p className="product-route-note">
                  {t("Connect to a server to open Library.")}
                </p>
              )}
            </div>
          ) : null}
          {voiceMounted || voiceRouteActive ? (
            <div
              className="conversation recent-outputs-pane"
              hidden={!voiceRouteActive}
              aria-hidden={!voiceRouteActive || undefined}
            >
              {stableStudioClient && mediaCapabilities?.voice_duplex ? (
                <Suspense fallback={<DeferredSurface label="Loading Voice…" />}>
                  <VoiceCallView
                    key={
                      session.opened?.workspace_root ??
                      studioWorkspaceRootRef.current
                    }
                    client={stableStudioClient}
                    workspaceRoot={
                      session.opened?.workspace_root ??
                      studioWorkspaceRootRef.current
                    }
                    language={preferences.language}
                    onCallActiveChange={setVoiceCallActive}
                    onOpenNotebookSession={openVoiceNotebookSession}
                  />
                </Suspense>
              ) : null}
            </div>
          ) : null}
          {podcastMounted || podcastRouteActive ? (
            <div
              className="conversation recent-outputs-pane"
              hidden={!podcastRouteActive}
              aria-hidden={!podcastRouteActive || undefined}
            >
              {stableStudioClient &&
              (mediaCapabilities?.podcast || mediaCapabilities?.tts) ? (
                <Suspense
                  fallback={<DeferredSurface label="Loading Podcast Studio…" />}
                >
                  <PodcastStudioView
                    client={stableStudioClient}
                    sessionHost={protocol.backgroundSessions}
                    workspaceRoot={
                      session.opened?.workspace_root ??
                      studioWorkspaceRootRef.current
                    }
                    language={preferences.language}
                    active={podcastRouteActive}
                    canCloneVoice={Boolean(
                      mediaCapabilities?.voice_clone && !teamReviewer,
                    )}
                    composerConfig={{
                      modelControl,
                      runtimeModelLabel,
                      pendingProfileDefault,
                      modelFacts: labelsFor(servingFacts),
                      onManageModels: showModelsSettings
                        ? openModelsSettings
                        : undefined,
                      permissionProfiles: safety.permission.result?.profiles,
                      initialPermission: currentPermission,
                      permissionEditable:
                        safety.permission.editable && !teamReviewer,
                    }}
                    initialSeed={podcastStudioSeed}
                    focusStudioNonce={podcastFocusStudioNonce}
                    onBusyChange={setPodcastBusy}
                    onLiveStatusChange={setPodcastLiveStatus}
                    onPlayingChange={setPodcastPlaying}
                    onBack={onBackFromProductRoute}
                  />
                </Suspense>
              ) : (
                <p className="product-route-note">
                  {t(
                    "Connect to a server with Qwen3-TTS podcast synthesis enabled.",
                  )}
                </p>
              )}
            </div>
          ) : null}
          {videoMounted || videoRouteActive ? (
            <div
              className="conversation recent-outputs-pane"
              hidden={!videoRouteActive}
              aria-hidden={!videoRouteActive || undefined}
            >
              {stableStudioClient && mediaCapabilities?.video ? (
                <Suspense
                  fallback={<DeferredSurface label="Loading Video Studio…" />}
                >
                  <VideoStudioView
                    client={stableStudioClient}
                    sessionHost={protocol.backgroundSessions}
                    workspaceRoot={
                      session.opened?.workspace_root ??
                      studioWorkspaceRootRef.current
                    }
                    language={preferences.language}
                    active={videoRouteActive}
                    composerConfig={{
                      modelControl,
                      runtimeModelLabel,
                      pendingProfileDefault,
                      modelFacts: labelsFor(servingFacts),
                      onManageModels: showModelsSettings
                        ? openModelsSettings
                        : undefined,
                      permissionProfiles: safety.permission.result?.profiles,
                      initialPermission: currentPermission,
                      permissionEditable:
                        safety.permission.editable && !teamReviewer,
                    }}
                    initialSeed={videoStudioSeed}
                    onBusyChange={setVideoBusy}
                    onBack={onBackFromProductRoute}
                  />
                </Suspense>
              ) : (
                <p className="product-route-note">
                  {t(
                    "Connect to a server with MiniMax-H3 video generation enabled.",
                  )}
                </p>
              )}
            </div>
          ) : null}
          {panelColumn ? (
            <SurfaceBoundary
              key={activeSessionKey}
              name="Session panel"
              inlineErrorClassName={productStyles.panelSlot}
              onDismiss={closePanelColumn}
              fallback={<DeferredSurface label="Loading session panel…" />}
            >
              {sessionPanel("column")}
            </SurfaceBoundary>
          ) : null}
        </main>
        {podcastLiveStatus && !podcastRouteActive ? (
          <button
            type="button"
            className={productStyles.podcastLiveDock}
            data-podcast-floating-live="true"
            data-podcast-live-phase={podcastLiveStatus.phase}
            data-tip={
              preferences.language === "zh"
                ? "点击返回播客工作室查看实时生成进度"
                : "Click to return to Podcast Studio"
            }
            data-tip-side="top"
            onClick={() => {
              setPodcastStudioSeed(null);
              setProductRoute("podcast");
              setSettingsOpen(false);
              setPodcastFocusStudioNonce((n) => n + 1);
            }}
          >
            <span
              className={productStyles.podcastLiveDockDot}
              aria-hidden="true"
            />
            <span className={productStyles.podcastLiveDockBody}>
              <span className={productStyles.podcastLiveDockPhase}>
                {podcastLiveStatus.phase === "synthesizing"
                  ? preferences.language === "zh"
                    ? "播客语音合成中"
                    : "Synthesizing podcast"
                  : preferences.language === "zh"
                    ? "播客脚本生成中"
                    : "Drafting podcast"}
              </span>
              <span className={productStyles.podcastLiveDockTitle}>
                {podcastLiveStatus.title}
              </span>
            </span>
            <span className={productStyles.podcastLiveDockTimer}>
              {podcastLiveStatus.elapsedSec}s
            </span>
          </button>
        ) : null}
      </div>
      {session.opened && sessionConfigOpen ? (
        <Suspense
          fallback={<DeferredSurface label="Loading session settings…" />}
        >
          <SessionConfigPane
            open
            onClose={() => setSessionConfigOpen(false)}
            model={{
              state: modelControlState(models.state),
              groups: projectedModelGroups,
              selected: currentProfileModel,
              locked: runtimeMutationBlocked || models.state.busy,
              labels: translateLabels(MODEL_LABELS, t),
              onSelect: (selection: ModelSelection) =>
                void selectModel(selection),
              onRetry: () => void models.refresh(),
            }}
            modelSection={{
              control: modelControl,
              savedProfileModel: profileModelLabel,
              runtimeModel: runtimeModelLabel,
              turnModel:
                conversation.queue.active && runtimeModelLabel
                  ? runtimeModelLabel
                  : null,
              notice: pendingProfileDefault
                ? t(
                    "Saved. The server keeps running {value0} until it restarts",
                    { value0: runtimeModelLabel ?? t("the previous model") },
                  )
                : models.state.noticeBoard.notices.length > 0
                  ? (({ kind, model, ...said }) =>
                      noticeMessage(
                        {
                          disposition: kind,
                          savedModel: model,
                          runningModel: said.runningModel,
                          condition: said.condition,
                          runtimeError: said.runtimeError,
                          reason: said.reason,
                        },
                        { t },
                      ))(models.state.noticeBoard.notices.at(-1)!)
                  : null,
              saving: models.state.noticeBoard.saving === true,
              externalChange: models.state.noticeBoard.externalChange === true,
            }}
            permissionsSection={{
              permission: permissionControl,
              ...(permissionDefaultGate &&
              permissionDefaultGate.phase !== "applying"
                ? {
                    saveState: {
                      kind: "failed" as const,
                      message: t(
                        "Couldn't apply the new-session permission default",
                      ),
                    },
                  }
                : {}),
              approvalPolicyReadback: null,
              approvalPolicyUnverified: true,
            }}
            sandboxSection={{
              supported: supportsFeature(
                session.opened?.capabilities,
                CORE_UI_FEATURES.SESSION_SANDBOX_V1,
              ),
              executionEnvironment,
              effective: {
                enabled: true,
                networkAccess: null,
                readAllowPaths: null,
              },
              onNewSessionWith: () => {
                setSettingsSection("general");
                setSettingsOpen(true);
              },
            }}
            savedProfileModel={profileModelLabel}
            turnModel={
              conversation.queue.active && runtimeModelLabel
                ? runtimeModelLabel
                : null
            }
            notice={
              pendingProfileDefault
                ? t(
                    "Saved. The server keeps running {value0} until it restarts",
                    { value0: runtimeModelLabel ?? t("the previous model") },
                  )
                : null
            }
            permission={permissionControl}
            approvalPolicyReadback={null}
            sandbox={{
              supported: supportsFeature(
                session.opened?.capabilities,
                CORE_UI_FEATURES.SESSION_SANDBOX_V1,
              ),
              summary: null,
            }}
            advancedOpen={advancedOpen}
            onAdvancedOpenChange={setAdvancedOpenRemembered}
            showThinking={conversation.showReasoning}
            onShowThinkingChange={(value) => {
              conversation.setShowReasoning(value);
              const storage = browserLocalStorage();
              if (storage) writeShowThinking(storage, value);
            }}
            advanced={{ present: false }}
          />
        </Suspense>
      ) : null}
      {codingCapabilities.sessionCreationAvailable && workspacePicker.open ? (
        <SurfaceBoundary
          name="Workspaces"
          onDismiss={() =>
            setWorkspacePicker((current) => ({ ...current, open: false }))
          }
          fallback={<DeferredSurface label="Loading workspaces…" />}
        >
          <NewSessionWorkspacePicker
            open
            initialView={workspacePicker.view}
            workspaces={recentEntries}
            onOpen={(workspace) => void openRecentWorkspace(workspace)}
            onRemove={removeRecentWorkspace}
            {...(serverWorkingDirectory &&
            !sessionWorkspaces.some(
              (workspace) => workspace.path === serverWorkingDirectory.path,
            )
              ? { serverWorkingDirectory }
              : {})}
            {...(activeWorkspacePath
              ? { selectedWorkspaceId: activeWorkspacePath }
              : {})}
            {...(workspaceBrowse ? { browse: workspaceBrowse } : {})}
            error={workspaceError}
            errorKind={workspaceErrorKind}
            onOpenModelSettings={openModelsSettings}
            creating={
              session.status === "connecting" || workspaceProduct.transitioning
            }
            onCancel={() => {
              carryDraftRef.current = null;
              setWorkspacePicker((current) => ({ ...current, open: false }));
            }}
            onCreate={({ workspacePath }) =>
              createSessionInWorkspace(workspacePath, undefined, {
                preferExisting:
                  workspacePicker.view !== "choose" &&
                  !recentWorkspaces.some(
                    (workspace) => workspace.path === workspacePath.trim(),
                  ),
              })
            }
          />
        </SurfaceBoundary>
      ) : null}
      {paletteOpen && searchPaletteModule ? (
        <searchPaletteModule.SearchPalette
          sessions={paletteSessions}
          outputs={
            protocol.client &&
            session.opened &&
            supportsMethod(
              session.capabilities,
              CORE_UI_METHODS.SESSION_HYDRATE,
            )
              ? {
                  client: protocol.client,
                  sessions: recentOutputSessions,
                  mode,
                }
              : undefined
          }
          templates={myTemplates.filter(
            (my) => my.mode === (mode === "chat" ? "chat" : "code"),
          )}
          settings={{
            sections: (
              Object.keys(settingsShown) as SettingsSectionId[]
            ).filter((section) => settingsShown[section]),
            available: settingsAvailable,
            labels: translateLabels(SETTINGS_LABELS, t),
          }}
          searchMessages={
            protocol.client &&
            supportsMethod(session.capabilities, "session/search")
              ? protocol.client.searchSessions.bind(protocol.client)
              : undefined
          }
          commandsFor={(query) =>
            session.opened && !navigationPending
              ? commandSuggestions(`/${query}`, session.opened.capabilities)
              : []
          }
          onSession={(key) => {
            void moveToProductSession(key).then((moved) => {
              if (moved) revealRemoteSession();
            });
          }}
          onOutput={(record) => {
            if (compact) setSidebarCollapsed(true);
            setRecentOutputPick(record.id);
            setProductRoute("recent-outputs");
          }}
          onTemplate={(my) => {
            if (compact) setSidebarCollapsed(true);
            setProductRoute(null);
            myTemplateHandlers.onUse(my, "keyboard");
          }}
          onSetting={(setting) => {
            if (compact) setSidebarCollapsed(true);
            setSettingsSection(setting.section);
            setSettingsFocus({ section: setting.section, id: setting.id });
            setSettingsOpen(true);
          }}
          onCommand={(command) => {
            if (compact) setSidebarCollapsed(true);
            setProductRoute(null);
            chooseCommand(command);
          }}
          onClose={() => setPaletteOpen(false)}
        />
      ) : null}
      <div ref={exportPrintHostRef} hidden />
      {exportTarget && protocol.client ? (
        <Suspense fallback={null}>
          <ConversationExportDialog
            source={{
              client: protocol.client,
              sessionId: exportTarget.sessionId,
              workspaceRoot: exportTarget.workspaceRoot,
            }}
            printHost={exportPrintHostRef}
            title={exportTarget.title}
            onClose={() => setExportTarget(null)}
          />
        </Suspense>
      ) : null}
      {shortcutHelpOpen ? (
        <ShortcutHelp
          chat={twoModes}
          compact={compact}
          diagnosticsReport={diagnosticsReport}
          onClose={() => setShortcutHelpOpen(false)}
        />
      ) : null}
      {saveTemplateEntry ? (
        <SaveMyTemplateDialog
          prompt={saveTemplateEntry.prompt}
          mode={chatOnScreen ? "chat" : "code"}
          permission={
            currentPermission?.mode === "read_only"
              ? "read_only"
              : "workspace_write"
          }
          existingNames={myTemplates.map((my) => my.name)}
          onSave={saveTemplateFromDialog}
          onClose={() => setSaveTemplateEntry(null)}
        />
      ) : null}
      {inviteToken &&
      session.authenticated &&
      session.capabilities &&
      teamCommands ? (
        <Suspense fallback={null}>
          <TeamInviteDialog
            token={inviteToken}
            commands={teamCommands}
            caps={session.capabilities}
            onAccepted={(acceptance) => {
              setInviteToken(null);
              if (!sharedCommands) return;
              setMembershipRevision((revision) => revision + 1);
              setSharedSelection({ workspaceId: acceptance.workspace_id });
            }}
            onDismiss={() => setInviteToken(null)}
          />
        </Suspense>
      ) : null}
      {sharedSelection && session.authenticated && !inviteToken ? (
        <Suspense fallback={null}>
          <SharedWorkspaces
            list={sharedWorkspaces}
            selection={sharedSelection}
            commands={sharedCommands}
            endpoint={connection.endpoint}
            revision={membershipRevision}
            onPick={setSharedSelection}
            onClose={closeSharedWorkspace}
            {...(codingCapabilities.sessionCreationAvailable
              ? {
                  onEdit: async (workspace) => {
                    const outcome = await createSessionInWorkspace(
                      workspace.root,
                      undefined,
                      { preferExisting: true },
                    );
                    if (outcome !== "opened" && outcome !== "awaiting_choice")
                      return false;
                    closeSharedWorkspace();
                    return true;
                  },
                }
              : {})}
          />
        </Suspense>
      ) : null}
      {archivedOpen ? (
        <Suspense fallback={null}>
          <ArchivedSessionsDialog
            sessions={archivedSessions}
            onRestore={restoreArchived}
            onClose={() => setArchivedOpen(false)}
          />
        </Suspense>
      ) : null}
      {settingsOpen ? (
        <SurfaceBoundary
          name="Settings"
          loadingSize="settings"
          onDismiss={() => setSettingsOpen(false)}
          fallback={<DeferredSurface label="Loading settings…" wide />}
        >
          <SettingsDialog
            open
            activeSection={settingsSection}
            focusRequest={settingsFocus}
            labels={translateLabels(SETTINGS_LABELS, t)}
            available={settingsAvailable}
            slots={{
              ...(teamManagementClient && teamManageable
                ? {
                    team: (
                      <Suspense fallback={<DeferredSurface label="Loading…" />}>
                        <TeamManagementSettings
                          key={protocol.authorityKey}
                          client={teamManagementClient}
                          loginLinkEnabled={canIssueMemberLoginLink(
                            session.capabilities,
                          )}
                          onRosterChanged={() =>
                            setTeamRosterRevision((revision) => revision + 1)
                          }
                        />
                      </Suspense>
                    ),
                  }
                : {}),
              ...(admin.status === "admin"
                ? {
                    users: (
                      <Suspense fallback={<DeferredSurface label="Loading…" />}>
                        <AdminUsers
                          key={protocol.authorityKey}
                          commands={admin.commands}
                          access={admin.access}
                          onMakeTeamOwner={
                            protocol.client &&
                            canSetTeamOwner(session.capabilities)
                              ? (userId) =>
                                  protocol
                                    .client!.teamManagementCommands()
                                    .setOwner(userId)
                              : undefined
                          }
                        />
                      </Suspense>
                    ),
                  }
                : {}),
              general: (
                <>
                  <section data-settings-group="">
                    <h2>{t("Personal preferences")}</h2>
                    <AppearanceSettings value={theme} onChange={setTheme} />
                    <BrowserPreferencesSettings
                      transfer={{
                        appearance: theme,
                        onAppearanceChange: setTheme,
                        account: sessionOrgPrincipal,
                        onScopedUpdated: () => {
                          const scope = myTemplateScopeRef.current;
                          setMyTemplates(scope ? loadMyTemplates(scope) : []);
                          sessionOrg.reload();
                        },
                      }}
                    />
                    {attentionSettings && (
                      <NotificationSettings
                        attentionSettings={attentionSettings}
                      />
                    )}
                  </section>
                  {models.state.available ? (
                    <section data-settings-group="">
                      <h2>{t("Defaults")}</h2>
                      <Suspense
                        fallback={<DeferredSurface label="Loading defaults…" />}
                      >
                        <SettingsDefaultsSection
                          open
                          modelList={{
                            control: (
                              <ModelsSettingsContent
                                state={modelControlState(models.state)}
                                groups={projectedModelGroups}
                                selected={currentProfileModel}
                                sessionModel={runtimeModelLabel}
                                route={selectedProfileEntry?.route_label}
                                restartRequired={restartPending}
                                selectionEnabled={models.state.editable}
                                locked={
                                  runtimeMutationBlocked || models.state.busy
                                }
                                onRefresh={() => void models.refresh()}
                                onSelect={(selection) =>
                                  void selectModel(selection)
                                }
                              />
                            ),
                          }}
                          savedModelName={profileModelLabel}
                          defaults={sessionDefaults}
                          onDefaultsChange={(next) => {
                            setSessionDefaults(next);
                            const storage = browserLocalStorage();
                            if (storage)
                              saveSessionDefaults(
                                next,
                                storage,
                                connection.endpoint,
                              );
                          }}
                        />
                      </Suspense>
                    </section>
                  ) : null}
                  <section data-settings-group="">
                    <h2>{t("Server and workspace")}</h2>
                    <GeneralSettingsContent
                      {...(session.opened?.active_profile_id &&
                      session.opened.workspace_root
                        ? {
                            sessionReference: {
                              workspaceRoot: session.opened.workspace_root,
                              profileId: session.opened.active_profile_id,
                              sessionId: session.opened.session_id,
                            },
                          }
                        : {})}
                      serverOrigin={connection.endpoint}
                      connectionStatus={session.status}
                      workspaceLabel={
                        activeWorkspacePath ? activeWorkspaceName : null
                      }
                      workspacePath={
                        activeSharedWorkspace
                          ? null
                          : activeWorkspacePath || null
                      }
                      displayProfile={session.opened?.active_profile_id ?? null}
                      chat={openedMode === "chat"}
                      locked={
                        workspaceProduct.transitioning ||
                        Boolean(navigationPending)
                      }
                      onDisconnect={() =>
                        hasUnfinishedWork || draftCapacityBlocked
                          ? setLeaveConnectionAction("disconnect")
                          : disconnect()
                      }
                      onForgetConnection={() =>
                        hasUnfinishedWork || draftCapacityBlocked
                          ? setLeaveConnectionAction("forget")
                          : forgetConnection()
                      }
                      canStopServer={supportsMethod(
                        session.capabilities,
                        APPUI_SERVER_METHODS.SHUTDOWN,
                      )}
                      onStopServer={async () => {
                        const client = protocol.client;
                        if (!client) throw new Error("Not connected");
                        await client.stopServer();
                        disconnect();
                      }}
                      onCopyDiagnostics={() =>
                        navigator.clipboard.writeText(diagnosticsReport())
                      }
                    />
                  </section>
                </>
              ),
              ...(showModelsSettings
                ? {
                    models: (
                      <>
                        {models.state.available ? (
                          <ModelsSettingsContent
                            state={modelControlState(models.state)}
                            groups={projectedModelGroups}
                            selected={currentProfileModel}
                            sessionModel={runtimeModelLabel}
                            route={selectedProfileEntry?.route_label}
                            restartRequired={restartPending}
                            selectionEnabled={models.state.editable}
                            locked={runtimeMutationBlocked || models.state.busy}
                            onRefresh={() => void models.refresh()}
                            onSelect={(selection) =>
                              void selectModel(selection)
                            }
                          />
                        ) : null}
                        <SurfaceBoundary
                          name="Model management"
                          fallback={
                            <DeferredSurface label="Loading model management…" />
                          }
                        >
                          <ModelManagementSettings
                            key={models.management.authorityKey}
                            client={models.management.client}
                            localModelClient={localModelClient}
                            profileId={models.management.profileId}
                            capabilities={models.management.capabilities}
                            profileDefaultKey={`${currentProfileModel?.providerId ?? ""}:${currentProfileModel?.modelId ?? ""}`}
                            locked={runtimeMutationBlocked}
                            onConfiguredModelsChange={models.refresh}
                          />
                        </SurfaceBoundary>
                      </>
                    ),
                  }
                : {}),
              ...(skillsSettingsAvailable && protocol.client && session.opened
                ? {
                    skills: (
                      <Suspense
                        fallback={<DeferredSurface label="Loading skills…" />}
                      >
                        <SkillsSettingsContent
                          key={JSON.stringify([
                            protocol.authorityKey,
                            skillsProfileId,
                            session.opened.session_id,
                          ])}
                          client={protocol.client}
                          profileId={skillsProfileId}
                          sessionId={session.opened.session_id}
                          capabilities={session.opened.capabilities!}
                          onManage={() => {
                            setSettingsOpen(false);
                            setProfileExtensionsMode("skills");
                          }}
                        />
                      </Suspense>
                    ),
                  }
                : {}),
              ...(connectorsSettingsAvailable &&
              protocol.client &&
              session.opened
                ? {
                    connectors: (
                      <Suspense
                        fallback={
                          <DeferredSurface label="Loading connectors…" />
                        }
                      >
                        <ConnectorsSettingsContent
                          initialConnector={
                            discoverRouteActive &&
                            discoveryTarget?.kind === "connector-source"
                              ? null
                              : productRoute === "discover" &&
                                  (discoveryTarget?.kind === "connector" ||
                                    discoveryTarget?.kind === "stdio")
                                ? discoveryTarget
                                : undefined
                          }
                          chatMode={mode === "chat"}
                          client={protocol.client}
                          profileId={settingsProfileId}
                          sessionId={session.opened.session_id}
                          capabilities={session.capabilities!}
                        />
                      </Suspense>
                    ),
                  }
                : {}),
            }}
            onSectionChange={(next, entered) => {
              setSettingsSection(next);
              entered?.();
            }}
            onClose={() => setSettingsOpen(false)}
          />
        </SurfaceBoundary>
      ) : null}
      {leaveConnectionAction ? (
        <SurfaceBoundary
          name="Connection confirmation"
          onDismiss={() => setLeaveConnectionAction(null)}
          fallback={
            <DeferredSurface label="Loading connection confirmation…" />
          }
        >
          <LeaveConnectionDialog
            action={leaveConnectionAction}
            unsavedDraft={draftCapacityBlocked}
            onCancel={() => setLeaveConnectionAction(null)}
            onConfirm={() => {
              const action = leaveConnectionAction;
              setLeaveConnectionAction(null);
              if (action === "forget") forgetConnection();
              else disconnect();
            }}
          />
        </SurfaceBoundary>
      ) : null}
      {panelDrawerOpen && session.opened ? (
        <SurfaceBoundary
          key={activeSessionKey}
          name="Session panel"
          onDismiss={closePanelDrawer}
          fallback={<DeferredSurface label="Loading session panel…" />}
        >
          {sessionPanel("drawer")}
        </SurfaceBoundary>
      ) : null}
      {contextOpen && protocol.client && session.opened?.capabilities ? (
        <Suspense fallback={<DeferredSurface label="Loading context…" />}>
          <ContextDialog
            key={protocol.authorityKey}
            client={protocol.client}
            sessionId={protocol.sessionId}
            capabilities={session.opened.capabilities}
            initialSnapshot={liveContext}
            usage={workspaceProduct.state.tokenCost}
            turnBusy={runtimeMutationBlocked}
            canWrite={!teamReviewer}
            onOpenForkedSession={(forked) => {
              void moveToProductSession(
                workspaceSessionKey(
                  forked.workspace_root,
                  forked.profile_id,
                  forked.session_id,
                ),
              );
            }}
            onClose={() => setContextOpen(false)}
          />
        </Suspense>
      ) : null}
      {reasoningOpen && session.connected ? (
        <Suspense
          fallback={<DeferredSurface label="Loading thinking controls…" />}
        >
          <ReasoningDialog
            key={protocol.authorityKey}
            sessionId={protocol.sessionId}
            value={conversation.reasoningEffort}
            showReasoning={conversation.showReasoning}
            onShowReasoningChange={conversation.setShowReasoning}
            disabled={!codingCapabilities.turnStartAvailable}
            onSelect={conversation.setReasoningEffort}
            onClose={() => setReasoningOpen(false)}
          />
        </Suspense>
      ) : null}
      {historyView &&
      historyView.authorityKey === protocol.authorityKey &&
      session.authenticated &&
      session.status === "connected" ? (
        <Suspense fallback={<DeferredSurface label="Loading history…" />}>
          <HistoryDialog
            mode={historyView.mode}
            binding={historyView.binding}
            editMessage={historyView.editMessage}
            editBlocked={
              historyView.editMessage && tabLock.state.kind === "held-elsewhere"
                ? t("This conversation is read-only in this tab.")
                : null
            }
            onEditReady={(fork) => {
              const { workspaceRoot, profileId } = historyView.binding.scope;
              void moveToProductSession(
                workspaceSessionKey(workspaceRoot, profileId, fork),
              ).then((moved) => {
                if (moved) {
                  setHistoryView(null);
                  requestAnimationFrame(() => composerRef.current?.focus());
                }
              });
            }}
            onOpenFork={(fork) => {
              const { workspaceRoot, profileId } = historyView.binding.scope;
              void moveToProductSession(
                workspaceSessionKey(workspaceRoot, profileId, fork),
              ).then((moved) => {
                if (moved) {
                  setHistoryView(null);
                  requestAnimationFrame(() => composerRef.current?.focus());
                }
              });
            }}
            onClose={() => setHistoryView(null)}
          />
        </Suspense>
      ) : null}
      {resumeView &&
      resumeView.authorityKey === protocol.authorityKey &&
      session.connected ? (
        <Suspense
          fallback={<DeferredSurface label="Loading historical Sessions…" />}
        >
          <ResumeDialog
            binding={resumeView.binding}
            initialQuery={resumeView.query}
            onClose={() => setResumeView(null)}
            onResumed={(record) => {
              if (
                resumeView.binding.isCurrent() &&
                protocol.selectResumed(record)
              )
                setResumeView(null);
            }}
          />
        </Suspense>
      ) : null}
      {nativeReview &&
      nativeReview.authorityKey === protocol.authorityKey &&
      session.connected ? (
        <Suspense fallback={<DeferredSurface label="Loading native review…" />}>
          <NativeReviewDialog
            binding={nativeReview.binding}
            initialPrompt={nativeReview.prompt}
            onClose={() => setNativeReview(null)}
          />
        </Suspense>
      ) : null}
      {profileExtensionsMode &&
      protocol.client &&
      session.opened?.capabilities ? (
        <Suspense
          fallback={<DeferredSurface label="Loading Profile settings…" />}
        >
          <ProfileExtensionsDialog
            key={protocol.authorityKey + ":" + profileExtensionsMode}
            mode={profileExtensionsMode}
            sessionId={protocol.sessionId}
            onDraft={(instruction) => {
              setProfileExtensionsMode(null);
              const prior = draftRef.current;
              updateSkillDraft(
                prior ? prior + "\n" + instruction : instruction,
              );
            }}
            initialSource={
              productRoute === "discover" && discoveryTarget?.kind === "skill"
                ? discoveryTarget
                : undefined
            }
            onMutationStart={() =>
              mutationLeases.current!.acquire(profileMutationScope)
            }
            client={protocol.client}
            profileId={protocol.profileId}
            capabilities={session.opened.capabilities}
            profileBusy={
              runtimeMutationBlocked ||
              workspaceProduct.backgroundTurns.some(
                (turn) =>
                  turn.profileId === protocol.profileId &&
                  (turn.state === "running" || turn.state === "waiting"),
              )
            }
            onClose={() => setProfileExtensionsMode(null)}
          />
        </Suspense>
      ) : null}
      {inventoryMode && protocol.client && session.opened?.capabilities ? (
        <Suspense
          fallback={<DeferredSurface label="Loading runtime inventory…" />}
        >
          <InventoryDialog
            key={`${protocol.authorityKey}:${inventoryMode}`}
            mode={inventoryMode}
            chatMode={mode === "chat"}
            client={protocol.client}
            sessionId={protocol.sessionId}
            profileId={protocol.profileId}
            capabilities={session.opened.capabilities}
            onClose={() => setInventoryMode(null)}
          />
        </Suspense>
      ) : null}
    </div>
  );
}

function DeferredSurface({ label, wide }: { label: string; wide?: boolean }) {
  const t = useUiText();
  return (
    <div
      className={`${productStyles.deferredSurface} ${wide ? productStyles.settingsLoading : ""}`}
      role="status"
    >
      {wide ? (
        <div className={productStyles.settingsLoadingNav}>
          <SkeletonRows rows={4} />
        </div>
      ) : null}
      <SkeletonRows rows={wide ? 6 : 3} />
      <span className="sr-only">{t(label)}</span>
    </div>
  );
}

const PERMISSION_LABELS = {
  menu: "Permission",
  loading: "Loading access…",
  unavailable: "Permission unavailable",
  select: "Permission",
  empty: "No permission presets are available.",
  retry: "Retry",
} as const;

const MODEL_LABELS = {
  menu: "Model",
  loading: "Loading models…",
  unavailable: "Model unavailable",
  select: "Select a model",
  empty: "No models are configured for this profile.",
  retry: "Retry",
} as const;

const PERMISSION_RISK_COPY = {
  title: "Enable full access?",
  description:
    "Octos can read and modify files outside the workspace and use the network without the normal sandbox boundary.",
  accessLabel: "Filesystem access",
  networkLabel: "Network access",
  acknowledgement:
    "I understand that this session can make unrestricted changes.",
  hint: "Tick the box above to enable this button.",
  cancel: "Cancel",
  confirm: "Enable full access",
} as const;

const SETTINGS_LABELS = {
  title: "Settings",
  navigation: "Settings sections",
  general: "General",
  models: "Models",
  skills: "Skills",
  connectors: "Connectors",
  team: "Team management",
  users: "Users",
  close: "Close settings",
} as const;

function browserLocalStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function knownSessionTitle(
  sessionId: string,
  t: ReturnType<typeof useUiText>,
): string {
  const wireLeaf = sessionId.split(":").at(-1)?.trim() || sessionId.trim();
  const compact = wireLeaf.length > 10 ? wireLeaf.slice(-8) : wireLeaf;
  return t("Session {id}", { id: compact || t("unknown") });
}

function translateLabels<T extends Record<string, string>>(
  labels: T,
  t: ReturnType<typeof useUiText>,
): { [K in keyof T]: string } {
  return Object.fromEntries(
    Object.entries(labels).map(([key, value]) => [key, t(value)]),
  ) as { [K in keyof T]: string };
}

/** The more recently updated of two plans (either may be absent). */
function newerPlan(
  left: PlanUpdated | null,
  right: PlanUpdated | null,
): PlanUpdated | null {
  if (!left || !right) return left ?? right;
  return right.updatedAtMs > left.updatedAtMs ? right : left;
}
