import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octospace-client/protocol";
import {
  supportsMcpConnectorManagement,
  supportsMcpConnectorTest,
  supportsChatConnectorConsent,
  supportsMcpOAuth,
  type McpConnectorMutation,
  type McpConnectorTestResult,
  type McpStdioAllowlistEntry,
  type RuntimeMcp,
  type RuntimeMcpServer,
} from "@octos-org/octospace-client/inventory";
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronDownIcon,
  ConnectorsIcon,
  EyeIcon,
  GlobeIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from "../../ui/Icon.tsx";
import { errorMessage } from "../../shared/errors.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "../settings-lists/SettingsLists.module.css";
import local from "./ConnectorsSettingsContent.module.css";
import { ConnectorSignIn } from "./ConnectorSignIn.tsx";
import {
  connectorOAuthState,
  knownToUseOAuth,
  needsSignIn,
  noteConnectorServerStatus,
  oauthSettled,
  oauthVersion,
  rememberConnectorOAuth,
  subscribeConnectorOAuth,
} from "./connector-oauth.ts";
import {
  afterMutation,
  readSavedConnectors,
  withoutListed,
  writeSavedConnectors,
  type SavedConnector,
} from "./saved-connectors.ts";
import { validConnectorUrl } from "./connector-url.ts";
import type { DiscoveryTarget } from "../discovery/registry.ts";
import {
  OfficialExtensionsSection,
  useOfficialExtensions,
} from "../discovery/OfficialExtensionsSection.tsx";

interface ConnectorsSettingsContentProps {
  initialConnector?:
    | Extract<DiscoveryTarget, { kind: "connector" | "stdio" }>
    | null
    | undefined;
  chatMode: boolean;
  client: OctosUiClient;
  profileId: string;
  sessionId: string;
  capabilities: UiProtocolCapabilities;
}

type HttpAuthMode = "none" | "bearer" | "header";

type Editor = {
  mode: "add" | "edit";
  transport: "http" | "stdio";
  connectorId?: string;
  name: string;
  url: string;
  authMode: HttpAuthMode;
  bearerToken: string;
  headerName: string;
  headerValue: string;
  clearAuth: boolean;
  entryId: string;
  nameTouched: boolean;
};

const PERMISSION_ERROR =
  /forbidden|permission denied|not authorized|unauthorized|session ingress|host-managed|profile.*write/i;
const NOT_FOUND_ERROR = /mcp[_ ]connector not found/i;

function manageUnavailableText(
  reason: string | undefined,
  t: ReturnType<typeof useUiText>,
): string {
  switch (reason) {
    case "requires_profile_write":
      return t(
        "Management is disabled because this access can read sessions but cannot change the profile.",
      );
    case "external_session":
      return t(
        "This session is controlled by an external app, so its connectors can't be changed here.",
      );
    case "feature_disabled":
      return t("Connector management is turned off on this server.");
    case "profile_unavailable":
      return t("This profile can't be changed right now.");
    default:
      return t("Connector management isn't available right now.");
  }
}

function addEditor(
  transport: "http" | "stdio",
  allowlist: readonly McpStdioAllowlistEntry[],
): Editor {
  const first = transport === "stdio" ? allowlist[0] : undefined;
  return {
    mode: "add",
    transport,
    name: first?.displayName ?? "",
    url: "",
    authMode: "none",
    bearerToken: "",
    headerName: "X-API-Key",
    headerValue: "",
    clearAuth: false,
    entryId: first?.entryId ?? "",
    nameTouched: false,
  };
}

function connectorName(server: RuntimeMcpServer): string {
  return server.displayName?.trim() || server.id;
}

function compactUrl(raw: string | undefined): string {
  if (!raw) return "";
  return raw.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

function localStdioSubtitle(
  name: string,
  t: ReturnType<typeof useUiText>,
): string {
  switch (name.trim().toLowerCase()) {
    case "web-tools":
      return t("Official search, crawl & browser engine");
    case "office":
      return t("Official GridCraft, WordCraft, PdfCraft & DeckCraft");
    case "media":
      return t("Official FilmCraft, SoundCraft & EffectCraft");
    case "creative":
      return t("Official FigCraft, PhotoCraft & VectorCraft");
    case "feishu":
      return t("Feishu / Lark OpenAPI local connector");
    default:
      return t("Local MCP service");
  }
}

function ActivityPulseIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M1.5 8h3l2-5 3 10 2-5h3" />
    </svg>
  );
}

function PowerIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 2v5.5" />
      <path d="M4.6 4.2a5.2 5.2 0 1 0 6.8 0" />
    </svg>
  );
}

function ToolsSection({
  tools,
  topDivider,
}: {
  tools: readonly string[];
  topDivider?: boolean;
}) {
  const t = useUiText();
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const INITIAL_CAP = 12;
  const visible = showAll ? tools : tools.slice(0, INITIAL_CAP);
  const remaining = tools.length - visible.length;

  return (
    <div
      className={`${local.toolsSection} ${
        topDivider ? local.toolsSectionDivider : ""
      }`}
    >
      <button
        type="button"
        className={local.toolsToggle}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronDownIcon
          size={13}
          className={open ? local.chevronOpen : undefined}
        />
        <span>{t("Tools ({count})", { count: tools.length })}</span>
      </button>
      {open ? (
        <div
          className={`${local.toolsGrid} ${
            showAll && tools.length > 24 ? local.toolsGridScroll : ""
          }`}
        >
          {visible.map((tool) => (
            <span key={tool} className={local.toolChip}>
              {tool}
            </span>
          ))}
          {remaining > 0 ? (
            <button
              type="button"
              className={local.toolExpandBtn}
              onClick={() => setShowAll(true)}
            >
              + {t("Show {count} more tools", { count: remaining })}
            </button>
          ) : showAll && tools.length > INITIAL_CAP ? (
            <button
              type="button"
              className={local.toolExpandBtn}
              onClick={() => setShowAll(false)}
            >
              {t("Show fewer")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function savedConnectorText(
  row: SavedConnector,
  t: ReturnType<typeof useUiText>,
): string {
  if (!row.enabled) return t("Saved as disabled, won't run");
  switch (row.takesEffect) {
    case "restart":
      return t("Saved, takes effect after the server restarts");
    case "next_turn":
      return t("Saved, takes effect from the next turn");
    default:
      return t("Saved, not in effect yet");
  }
}

function DiagnosticStrip({
  result,
  unsaved,
  onDismiss,
}: {
  result: McpConnectorTestResult;
  unsaved?: boolean;
  onDismiss: () => void;
}) {
  const t = useUiText();
  const toneClass =
    result.state === "connected"
      ? local.diagOk
      : result.state === "auth_required"
        ? local.diagWarn
        : local.diagError;
  const headline =
    result.state === "connected"
      ? t("Connection OK · {count} tools · {ms} ms", {
          count: result.toolCount,
          ms: result.latencyMs,
        })
      : result.state === "auth_required"
        ? unsaved
          ? t(
              "Endpoint reachable, OAuth sign-in required (save then click Sign in) · {ms} ms",
              { ms: result.latencyMs },
            )
          : t("Endpoint reachable, OAuth sign-in required · {ms} ms", {
              ms: result.latencyMs,
            })
        : t("Connection test failed · {ms} ms", { ms: result.latencyMs });

  return (
    <div
      className={`${local.diagnosticStrip} ${toneClass}`}
      role={result.state === "error" ? "alert" : "status"}
      data-test-state={result.state}
    >
      <div className={local.diagMain}>
        <span className={local.diagHeadline}>
          {result.state === "connected" ? (
            <CheckIcon size={14} />
          ) : (
            <AlertTriangleIcon size={14} />
          )}
          <span>{headline}</span>
        </span>
        {result.error && result.state === "error" ? (
          <p className={local.diagDetail}>{result.error.slice(0, 320)}</p>
        ) : null}
        {unsaved && result.tools.length > 0 ? (
          <details className={local.toolsDisclosure}>
            <summary>
              {t("Discovered tools ({count})", { count: result.tools.length })}
            </summary>
            <div className={local.toolsGrid}>
              {result.tools.slice(0, 24).map((tool) => (
                <span key={tool} className={local.toolChip}>
                  {tool}
                </span>
              ))}
              {result.tools.length > 24 ? (
                <span className={local.toolChip}>
                  +{result.tools.length - 24}
                </span>
              ) : null}
            </div>
          </details>
        ) : null}
      </div>
      <button
        type="button"
        className={local.diagDismiss}
        aria-label={t("Dismiss")}
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
}

export function ConnectorsSettingsContent({
  initialConnector,
  chatMode,
  client,
  profileId,
  sessionId,
  capabilities,
}: ConnectorsSettingsContentProps) {
  const t = useUiText();
  const [state, setState] = useState<RuntimeMcp | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [manageDenied, setManageDenied] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [revealEditorSecret, setRevealEditorSecret] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [editorTest, setEditorTest] = useState<McpConnectorTestResult | null>(
    null,
  );
  const [rowTests, setRowTests] = useState<
    Record<string, McpConnectorTestResult>
  >({});
  const [saved, setSaved] = useState(() =>
    readSavedConnectors(client, profileId),
  );
  const [restartNotice, setRestartNotice] = useState<string | null>(null);
  const generation = useRef(0);
  const addEditorRef = useRef<HTMLFormElement>(null);
  const entryDescriptionId = useId();
  const extensionsId = useId();

  const chatConsent = chatMode && supportsChatConnectorConsent(capabilities);
  const managementAvailable = supportsMcpConnectorManagement(capabilities);
  const draftTestAvailable =
    managementAvailable && supportsMcpConnectorTest(capabilities);
  const serverDenied = state?.management?.canManage === false;
  const factsInvalid = Boolean(state?.invalidFacts?.length);
  const managementDisabled =
    !managementAvailable || manageDenied || serverDenied || factsInvalid;
  const allowlist = factsInvalid ? undefined : state?.stdioAllowlist;
  const [picked, setPicked] = useState(false);

  useEffect(() => {
    if (
      initialConnector === undefined ||
      picked ||
      !state ||
      managementDisabled
    )
      return;
    setPicked(true);
    if (!initialConnector) {
      setEditor(addEditor("http", []));
      return;
    }
    if (
      initialConnector.kind === "stdio" &&
      !state.stdioAllowlist?.some(
        (entry) => entry.entryId === initialConnector.entryId,
      )
    ) {
      setError(t("This connector is not on the server’s stdio allowlist."));
      return;
    }
    const transport = initialConnector.kind === "stdio" ? "stdio" : "http";
    setEditor({
      ...addEditor(transport, state.stdioAllowlist ?? []),
      name: initialConnector.name,
      nameTouched: true,
      url: initialConnector.kind === "connector" ? initialConnector.url : "",
      entryId:
        initialConnector.kind === "stdio" ? initialConnector.entryId : "",
    });
  }, [initialConnector, managementDisabled, picked, state, t]);

  const signInAvailable = managementAvailable && supportsMcpOAuth(capabilities);
  useSyncExternalStore(
    useCallback(
      (listener: () => void) =>
        subscribeConnectorOAuth(client, profileId, listener),
      [client, profileId],
    ),
    () => oauthVersion(client, profileId),
  );
  const settled = oauthSettled(client, profileId);
  const allowlistEntry = (entryId: string) =>
    allowlist?.find((entry) => entry.entryId === entryId);

  const updateSaved = useCallback(
    (
      change: (rows: readonly SavedConnector[]) => readonly SavedConnector[],
      visible: boolean,
    ) => {
      const next = change(readSavedConnectors(client, profileId));
      writeSavedConnectors(client, profileId, next);
      if (visible) setSaved(next);
    },
    [client, profileId],
  );

  const refreshRef = useRef<() => void>(() => {});
  const officialExt = useOfficialExtensions(chatMode ? null : client, () => {
    refreshRef.current();
  });

  const refresh = useCallback(async () => {
    const ticket = ++generation.current;
    setRefreshing(true);
    setError(null);
    setErrorDetail(null);
    try {
      const commands = await client.inventoryCommands(
        sessionId,
        profileId,
        capabilities,
      );
      const result = await commands.mcp();
      if (ticket === generation.current) {
        setState(result);
        updateSaved((rows) => withoutListed(rows, result.servers), true);
        for (const server of result.servers) {
          noteConnectorServerStatus(
            client,
            profileId,
            server.id,
            server.status,
          );
        }
      }
    } catch (reason) {
      if (ticket === generation.current)
        setError(errorMessage(reason).slice(0, 512));
      setErrorDetail(null);
    } finally {
      if (ticket === generation.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [capabilities, client, profileId, sessionId, updateSaved]);
  refreshRef.current = () => {
    void refresh();
  };

  useEffect(() => {
    setState(null);
    setLoading(true);
    setManageDenied(false);
    setEditor(null);
    setEditorTest(null);
    setExpandedId(null);
    setRowTests({});
    setConfirmDelete(null);
    setBusy(null);
    setRestartNotice(null);
    setSaved(readSavedConnectors(client, profileId));
    void refresh();
    return () => {
      generation.current += 1;
    };
  }, [client, profileId, refresh]);

  const seenSettled = useRef(settled);
  useEffect(() => {
    if (settled === seenSettled.current) return;
    seenSettled.current = settled;
    void refresh();
  }, [refresh, settled]);

  async function runMutation(
    key: string,
    operation: (
      commands: Awaited<ReturnType<typeof client.inventoryCommands>>,
    ) => Promise<McpConnectorMutation>,
    connectorId?: string,
  ) {
    if (busy || refreshing || managementDisabled) return;
    const ticket = ++generation.current;
    const savedRow = saved.some((row) => row.id === connectorId);
    setBusy(key);
    setError(null);
    setErrorDetail(null);
    setRestartNotice(null);
    try {
      const commands = await client.inventoryCommands(
        sessionId,
        profileId,
        capabilities,
      );
      const mutation = await operation(commands);
      rememberConnectorOAuth(client, profileId, mutation);
      const open = ticket === generation.current;
      updateSaved((rows) => afterMutation(rows, mutation, connectorId), open);
      if (!open) return;
      setEditor(null);
      setEditorTest(null);
      setConfirmDelete(null);
      if (mutation.runtime?.restartRequired && connectorId && !savedRow) {
        setRestartNotice(
          t(
            "Saved. This server only loads connector changes when it restarts, so this list still shows what is running now.",
          ),
        );
      }
      const result = await commands.mcp();
      if (ticket !== generation.current) return;
      setState(result);
      updateSaved((rows) => withoutListed(rows, result.servers), true);
      if (key === "add" && mutation.connector?.id) {
        setExpandedId(mutation.connector.id);
      }
    } catch (reason) {
      if (ticket !== generation.current) return;
      const message = errorMessage(reason).slice(0, 512);
      if (savedRow && NOT_FOUND_ERROR.test(message)) {
        updateSaved(
          (rows) => rows.filter((row) => row.id !== connectorId),
          true,
        );
        setConfirmDelete(null);
        setEditor(null);
        setError(t("This connector is no longer in the saved setup."));
        setErrorDetail(null);
      } else if (
        /private or loopback MCP endpoints are refused|outbound requests to loopback, private/i.test(
          message,
        )
      ) {
        setError(
          t(
            "This connector uses a private or loopback address, which the server refuses. Use an approved public HTTP(S) endpoint.",
          ),
        );
        setErrorDetail(message);
      } else if (PERMISSION_ERROR.test(message)) {
        setManageDenied(true);
        setError(
          t("You do not have permission to manage this profile's connectors."),
        );
        setErrorDetail(message);
      } else {
        setError(message);
        setErrorDetail(null);
      }
    } finally {
      if (ticket === generation.current) setBusy(null);
    }
  }

  async function changeChatAccess(
    server: RuntimeMcpServer,
    forgetTool?: string,
  ) {
    if (
      busy ||
      refreshing ||
      !chatConsent ||
      !server.chatAccess ||
      state?.sessionId !== sessionId ||
      state.profileId !== profileId
    )
      return;
    const ticket = ++generation.current;
    setBusy(`chat:${server.id}`);
    setError(null);
    setErrorDetail(null);
    try {
      const commands = await client.inventoryCommands(
        sessionId,
        profileId,
        capabilities,
      );
      if (ticket !== generation.current) return;
      const access =
        forgetTool === undefined
          ? await commands.setChatConnectorAccess(
              server.id,
              !server.chatAccess.enabled,
            )
          : await commands.forgetChatConnectorTool(server.id, forgetTool);
      if (ticket === generation.current)
        setState(
          (current) =>
            current && {
              ...current,
              servers: current.servers.map((row) =>
                row.id === server.id ? { ...row, chatAccess: access } : row,
              ),
            },
        );
    } catch (reason) {
      if (ticket === generation.current) {
        setError(
          t(
            "Chat access could not be confirmed. Refresh to check its current state.",
          ),
        );
        setErrorDetail(errorMessage(reason).slice(0, 512));
        setState(null);
      }
    } finally {
      if (ticket === generation.current) setBusy(null);
    }
  }

  async function testEditorConnection() {
    if (!editor || editor.transport !== "http" || busy || refreshing) return;
    const url = editor.url.trim();
    if (editor.mode === "add" && !validConnectorUrl(url)) {
      setError(t("Enter a valid HTTP(S) URL without embedded credentials."));
      setErrorDetail(null);
      return;
    }
    if (url && !validConnectorUrl(url)) {
      setError(t("Enter a valid HTTP(S) URL without embedded credentials."));
      setErrorDetail(null);
      return;
    }
    const headers = buildEditorHeaders(editor, t);
    if ("error" in headers) {
      setError(headers.error);
      setErrorDetail(null);
      return;
    }
    const connectorId =
      editor.mode === "edit" ? editor.connectorId : undefined;
    const server = connectorId
      ? state?.servers.find((row) => row.id === connectorId)
      : undefined;
    const savedRow = connectorId
      ? saved.find((row) => row.id === connectorId)
      : undefined;
    const effectiveUrl =
      url ||
      (editor.mode === "edit" && (headers.headers || editor.clearAuth)
        ? (server?.url ?? savedRow?.url ?? "")
        : "");
    const ticket = ++generation.current;
    setBusy("test:editor");
    setError(null);
    setErrorDetail(null);
    setEditorTest(null);
    try {
      const commands = await client.inventoryCommands(
        sessionId,
        profileId,
        capabilities,
      );
      const result = await commands.testConnector({
        ...(connectorId ? { connectorId } : {}),
        ...(effectiveUrl ? { url: effectiveUrl } : {}),
        ...(headers.headers ? { headers: headers.headers } : {}),
        ...(editor.clearAuth ? { clearHeaders: true } : {}),
      });
      if (ticket !== generation.current) return;
      setEditorTest(result);
    } catch (reason) {
      if (ticket !== generation.current) return;
      setEditorTest({
        ok: false,
        state: "error",
        latencyMs: 0,
        toolCount: 0,
        tools: [],
        error: errorMessage(reason).slice(0, 512),
      });
    } finally {
      if (ticket === generation.current) setBusy(null);
    }
  }

  async function testSavedRow(server: RuntimeMcpServer) {
    if (busy || refreshing || managementDisabled) return;
    const ticket = ++generation.current;
    setBusy(`test:${server.id}`);
    setError(null);
    setErrorDetail(null);
    try {
      const commands = await client.inventoryCommands(
        sessionId,
        profileId,
        capabilities,
      );
      const result = await commands.testConnector({ connectorId: server.id });
      if (ticket !== generation.current) return;
      setRowTests((prev) => ({ ...prev, [server.id]: result }));
      if (!result.ok) {
        setExpandedId(server.id);
      }
      if (server.enabled) {
        const refreshed = await commands.mcp();
        if (ticket === generation.current) {
          setState(refreshed);
          updateSaved((rows) => withoutListed(rows, refreshed.servers), true);
        }
      }
    } catch (reason) {
      if (ticket !== generation.current) return;
      setRowTests((prev) => ({
        ...prev,
        [server.id]: {
          ok: false,
          state: "error",
          latencyMs: 0,
          toolCount: 0,
          tools: [],
          error: errorMessage(reason).slice(0, 512),
        },
      }));
      setExpandedId(server.id);
    } finally {
      if (ticket === generation.current) setBusy(null);
    }
  }

  function saveEditor() {
    if (!editor || busy || refreshing) return;
    const name = editor.name.trim();
    const url = editor.url.trim();
    if (!name) {
      setError(t("Enter a connector name."));
      setErrorDetail(null);
      return;
    }
    if (editor.mode === "add" && editor.transport === "stdio") {
      const entryId = editor.entryId;
      if (!allowlistEntry(entryId)) {
        setError(t("Choose an entry from the server's allowlist."));
        return;
      }
      void runMutation("add", (commands) =>
        commands.createStdioConnector(name, entryId),
      );
      return;
    }
    if (editor.mode === "add" && !validConnectorUrl(url)) {
      setError(t("Enter a valid HTTP(S) URL without embedded credentials."));
      setErrorDetail(null);
      return;
    }
    if (url && !validConnectorUrl(url)) {
      setError(t("Enter a valid HTTP(S) URL without embedded credentials."));
      setErrorDetail(null);
      return;
    }
    if (editor.mode === "add") {
      const headers = buildEditorHeaders(editor, t);
      if ("error" in headers) {
        setError(headers.error);
        setErrorDetail(null);
        return;
      }
      void runMutation("add", (commands) =>
        commands.createHttpConnector(name, url, headers.headers),
      );
      return;
    }
    if (!editor.connectorId) return;
    const connectorId = editor.connectorId;
    const server = state?.servers.find((row) => row.id === connectorId);
    const savedRow = saved.find((row) => row.id === connectorId);
    const currentName = savedRow?.name ?? (server && connectorName(server));
    const isHttp = (savedRow ?? server)?.transport === "http";
    const patch: {
      name?: string;
      url?: string;
      headers?: Record<string, string>;
      clearHeaders?: boolean;
    } = {};
    if (name !== currentName) patch.name = name;
    if (isHttp && url && url !== (server?.url ?? savedRow?.url)) {
      patch.url = url;
    }
    if (isHttp) {
      if (editor.authMode === "none" && editor.clearAuth) {
        patch.clearHeaders = true;
        if (!patch.url && (server?.url || savedRow?.url)) {
          patch.url = server?.url ?? savedRow?.url ?? "";
        }
      } else if (editor.authMode !== "none") {
        const headers = buildEditorHeaders(editor, t);
        if ("error" in headers) {
          setError(headers.error);
          setErrorDetail(null);
          return;
        }
        if (headers.headers) {
          patch.headers = headers.headers;
          if (!patch.url && (server?.url || savedRow?.url)) {
            patch.url = server?.url ?? savedRow?.url ?? "";
          }
        }
      }
    }
    if (!patch.name && !patch.url && !patch.headers && !patch.clearHeaders) {
      setEditor(null);
      return;
    }
    void runMutation(
      `edit:${connectorId}`,
      (commands) => commands.updateConnector(connectorId, patch),
      connectorId,
    );
  }

  function openEditor(
    connectorId: string,
    name: string,
    transport: string | undefined,
    currentUrl?: string,
    initialAuthMode: HttpAuthMode = "none",
  ) {
    setError(null);
    setErrorDetail(null);
    setEditorTest(null);
    setConfirmDelete(null);
    setExpandedId(connectorId);
    setEditor({
      mode: "edit",
      transport: transport === "http" ? "http" : "stdio",
      connectorId,
      name,
      url: currentUrl ?? "",
      authMode: initialAuthMode,
      bearerToken: "",
      headerName: "X-API-Key",
      headerValue: "",
      clearAuth: false,
      entryId: "",
      nameTouched: true,
    });
  }

  const formBusy =
    busy === "add" ||
    busy === "test:editor" ||
    busy?.startsWith("edit:") === true;
  const managementLocked = managementDisabled || Boolean(busy) || refreshing;

  function renderEditorForm(isInline: boolean) {
    if (!editor) return null;
    return (
      <form
        ref={isInline ? undefined : addEditorRef}
        className={isInline ? local.inlineEditor : local.editor}
        aria-label={editorTitle(editor, t)}
        data-connector-editor={editor.mode}
        onSubmit={(event) => {
          event.preventDefault();
          saveEditor();
        }}
      >
        <h3>{editorTitle(editor, t)}</h3>
        {editor.mode === "add" && editor.transport === "stdio" ? (
          <label className={local.field}>
            <span>{t("Allowlist entry")}</span>
            <select
              value={editor.entryId}
              disabled={formBusy || managementDisabled || refreshing}
              aria-describedby={
                allowlistEntry(editor.entryId)?.description
                  ? entryDescriptionId
                  : undefined
              }
              onChange={(event) => {
                const entry = allowlistEntry(event.target.value);
                setEditor((current) =>
                  current
                    ? {
                        ...current,
                        entryId: event.target.value,
                        name:
                          current.nameTouched || !entry
                            ? current.name
                            : entry.displayName,
                      }
                    : current,
                );
              }}
            >
              {(allowlist ?? []).map((entry) => (
                <option key={entry.entryId} value={entry.entryId}>
                  {entry.displayName}
                </option>
              ))}
            </select>
            {allowlistEntry(editor.entryId)?.description ? (
              <small id={entryDescriptionId}>
                {allowlistEntry(editor.entryId)?.description}
              </small>
            ) : null}
          </label>
        ) : null}

        {/* Full-width stacked fields so long HTTP URLs never clip mid-character */}
        <label className={local.field}>
          <span>{t("Connector name")}</span>
          <input
            value={editor.name}
            disabled={formBusy || managementDisabled || refreshing}
            maxLength={200}
            placeholder="github-mcp"
            autoComplete="off"
            onChange={(event) =>
              setEditor((current) =>
                current
                  ? {
                      ...current,
                      name: event.target.value,
                      nameTouched: true,
                    }
                  : current,
              )
            }
          />
        </label>
        {editor.transport === "http" ? (
          <label className={local.field}>
            <span>{t("HTTP URL")}</span>
            <input
              type="url"
              value={editor.url}
              disabled={formBusy || managementDisabled || refreshing}
              placeholder="https://example.com/mcp"
              autoComplete="off"
              onChange={(event) => {
                setEditorTest(null);
                setEditor((current) =>
                  current ? { ...current, url: event.target.value } : current,
                );
              }}
            />
          </label>
        ) : null}

        {editor.transport === "http" ? (
          <>
            <div className={local.field}>
              <span>{t("Authentication")}</span>
              <div
                className={local.segmented}
                role="group"
                aria-label={t("Authentication")}
              >
                {(
                  [
                    ["none", "Auto / OAuth"],
                    ["bearer", "Bearer token"],
                    ["header", "Custom header"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={local.segBtn}
                    aria-pressed={editor.authMode === mode}
                    disabled={formBusy || managementDisabled || refreshing}
                    onClick={() => {
                      setEditorTest(null);
                      setEditor((current) =>
                        current
                          ? { ...current, authMode: mode, clearAuth: false }
                          : current,
                      );
                    }}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
              {editor.authMode === "none" ? (
                <small>
                  {t(
                    "Use for public endpoints or services that sign in with OAuth after saving.",
                  )}
                </small>
              ) : null}
            </div>

            {editor.authMode === "bearer" ? (
              <label className={local.field}>
                <span>{t("Bearer token")}</span>
                <div className={local.secretInputWrap}>
                  <input
                    type={revealEditorSecret ? "text" : "password"}
                    value={editor.bearerToken}
                    disabled={formBusy || managementDisabled || refreshing}
                    placeholder={
                      /github/i.test(editor.url || editor.name)
                        ? "ghp_… / github_pat_…"
                        : t("Paste Bearer token / access token")
                    }
                    autoComplete="new-password"
                    onChange={(event) => {
                      setEditorTest(null);
                      setEditor((current) =>
                        current
                          ? { ...current, bearerToken: event.target.value }
                          : current,
                      );
                    }}
                  />
                  <button
                    type="button"
                    className={local.secretRevealBtn}
                    aria-label={
                      revealEditorSecret ? t("Hide secret") : t("Show secret")
                    }
                    onClick={() => setRevealEditorSecret((v) => !v)}
                  >
                    <EyeIcon size={14} />
                  </button>
                </div>
                <small>
                  {editor.mode === "edit" &&
                  !needsSignIn(
                    state?.servers.find((s) => s.id === editor.connectorId)
                      ?.error,
                  ) &&
                  state?.servers.find((s) => s.id === editor.connectorId)
                    ?.authorization !== "required"
                    ? t("Leave blank to keep existing credentials.")
                    : t("Stored encrypted on the Octos server.")}
                </small>
              </label>
            ) : null}

            {editor.authMode === "header" ? (
              <>
                <div className={local.headerPair}>
                  <label className={local.field}>
                    <span>{t("Header name")}</span>
                    <input
                      type="text"
                      value={editor.headerName}
                      disabled={formBusy || managementDisabled || refreshing}
                      placeholder="X-API-Key"
                      autoComplete="off"
                      onChange={(event) => {
                        setEditorTest(null);
                        setEditor((current) =>
                          current
                            ? { ...current, headerName: event.target.value }
                            : current,
                        );
                      }}
                    />
                  </label>
                  <label className={local.field}>
                    <span>{t("Header value")}</span>
                    <input
                      type="password"
                      value={editor.headerValue}
                      disabled={formBusy || managementDisabled || refreshing}
                      placeholder="••••••"
                      autoComplete="new-password"
                      onChange={(event) => {
                        setEditorTest(null);
                        setEditor((current) =>
                          current
                            ? { ...current, headerValue: event.target.value }
                            : current,
                        );
                      }}
                    />
                  </label>
                </div>
                <small className={local.subtitle}>
                  {t("Stored encrypted on the Octos server.")}
                </small>
              </>
            ) : null}

            {editor.mode === "edit" && editor.authMode === "none" ? (
              <label className={local.checkboxField}>
                <input
                  type="checkbox"
                  checked={editor.clearAuth}
                  disabled={formBusy || managementDisabled || refreshing}
                  onChange={(event) =>
                    setEditor((current) =>
                      current
                        ? { ...current, clearAuth: event.target.checked }
                        : current,
                    )
                  }
                />
                <span>{t("Clear saved credentials")}</span>
              </label>
            ) : null}
          </>
        ) : null}

        {editorTest ? (
          <DiagnosticStrip
            result={editorTest}
            unsaved={editor.mode === "add"}
            onDismiss={() => setEditorTest(null)}
          />
        ) : null}

        <div className={local.formActions}>
          {editor.transport === "http" && draftTestAvailable ? (
            <button
              type="button"
              className={`${local.btn} ${local.btnSecondary} ${local.formActionsLeft}`}
              disabled={formBusy || managementDisabled || refreshing}
              onClick={() => void testEditorConnection()}
            >
              <ActivityPulseIcon />
              {busy === "test:editor" ? t("Testing…") : t("Test connection")}
            </button>
          ) : null}
          <button
            type="button"
            className={`${local.btn} ${local.btnGhost}`}
            disabled={formBusy}
            onClick={() => {
              setEditor(null);
              setEditorTest(null);
            }}
          >
            {t("Cancel")}
          </button>
          <button
            type="submit"
            className={`${local.btn} ${local.btnPrimary}`}
            disabled={formBusy || managementDisabled || refreshing}
          >
            {busy === "add" || busy?.startsWith("edit:")
              ? t("Saving…")
              : t("Save connector")}
          </button>
        </div>
      </form>
    );
  }

  // Compute concise, non-zero summary counts
  const serverList = state?.servers ?? [];
  let connectedCount = 0;
  let pendingAuthCount = 0;
  let failedCount = 0;
  let disabledCount = 0;
  for (const srv of serverList) {
    if (!srv.enabled) {
      disabledCount += 1;
    } else if (
      (srv.authorization && srv.authorization !== "authorized") ||
      needsSignIn(srv.error)
    ) {
      pendingAuthCount += 1;
    } else if (srv.status === "connected") {
      connectedCount += 1;
    } else if (srv.status === "failed") {
      failedCount += 1;
    }
  }

  return (
    <div
      className={local.page}
      aria-busy={loading || refreshing || Boolean(busy)}
    >
      <header className={local.header}>
        <div className={local.headerTitle}>
          <h2>{t("Connectors")}</h2>
          {state ? (
            <p className={local.summaryStrip}>
              {connectedCount > 0 ? (
                <span className={local.summaryPill}>
                  <span className={`${local.dot} ${local.dotOk}`} />
                  {t("{count} connected", { count: connectedCount })}
                </span>
              ) : null}
              {pendingAuthCount > 0 ? (
                <span className={local.summaryPill}>
                  <span className={`${local.dot} ${local.dotWarn}`} />
                  {t("{count} pending auth", { count: pendingAuthCount })}
                </span>
              ) : null}
              {failedCount > 0 ? (
                <span className={local.summaryPill}>
                  <span className={`${local.dot} ${local.dotError}`} />
                  {t("{count} failed", { count: failedCount })}
                </span>
              ) : null}
              {disabledCount > 0 ? (
                <span className={local.summaryPill}>
                  <span className={`${local.dot} ${local.dotMuted}`} />
                  {t("{count} disabled", { count: disabledCount })}
                </span>
              ) : null}
              {serverList.length === 0 && saved.length === 0 ? (
                <span>
                  {t("Connect external MCP tools and services to Octos.")}
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
        <div className={local.headingActions}>
          <button
            type="button"
            className={`${local.btn} ${local.btnSecondary}`}
            disabled={loading || refreshing || Boolean(busy)}
            onClick={() => void refresh()}
          >
            {refreshing ? t("Refreshing…") : t("Refresh")}
          </button>
          {managementAvailable && allowlist?.length ? (
            <button
              type="button"
              className={local.btn}
              disabled={
                managementDisabled || Boolean(busy) || loading || refreshing
              }
              onClick={() => {
                setError(null);
                setConfirmDelete(null);
                setEditor(addEditor("stdio", allowlist));
              }}
            >
              {t("Add stdio connector")}
            </button>
          ) : null}
          {managementAvailable ? (
            <button
              type="button"
              className={`${local.btn} ${local.btnPrimary}`}
              disabled={
                managementDisabled || Boolean(busy) || loading || refreshing
              }
              onClick={() => {
                setError(null);
                setErrorDetail(null);
                setEditorTest(null);
                setConfirmDelete(null);
                setEditor(addEditor("http", []));
                requestAnimationFrame(() =>
                  addEditorRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "nearest",
                  }),
                );
              }}
            >
              <PlusIcon size={14} />
              {t("Add connector")}
            </button>
          ) : null}
        </div>
      </header>

      {!managementAvailable ? (
        <p className={styles.notice}>
          {t(
            "This server provides read-only connector status. Management is unavailable.",
          )}
        </p>
      ) : factsInvalid ? (
        <p className={styles.error} role="alert">
          {t(
            "The server sent connector management details this page can't read, so management is turned off. Refresh, or check the server version.",
          )}
        </p>
      ) : serverDenied || manageDenied ? (
        <p className={styles.notice} role="status">
          {serverDenied
            ? manageUnavailableText(state?.management?.reason, t)
            : t(
                "Management is disabled because this access can read sessions but cannot change the profile.",
              )}
        </p>
      ) : null}

      {chatMode ? (
        <p className={styles.notice}>
          {chatConsent
            ? t(
                "Choose which connectors this chat can use. Each tool asks for approval unless you remember it.",
              )
            : t("This chat can't use connectors. Switch to Code to use them.")}
        </p>
      ) : null}

      {error ? (
        <div className={styles.error} role="alert">
          <p>{error}</p>
          {errorDetail ? (
            <details>
              <summary>{t("Technical details")}</summary>
              <code>{errorDetail}</code>
            </details>
          ) : null}
        </div>
      ) : null}
      {restartNotice ? (
        <p className={styles.notice} role="status">
          {restartNotice}
        </p>
      ) : null}
      {loading ? <p role="status">{t("Waiting for the server…")}</p> : null}

      {editor && editor.mode === "add" ? renderEditorForm(false) : null}

      {serverList.length > 0 || saved.length > 0 ? (
        <div className={local.list}>
          {serverList.map((server) => {
            const name = connectorName(server);
            const rowBusy = busy?.endsWith(`:${server.id}`) === true;
            const signIn = connectorOAuthState(client, profileId, server.id);
            const usesOAuth =
              server.oauth === true ||
              knownToUseOAuth(client, profileId, server.id);
            const signInNeeded =
              needsSignIn(server.error) ||
              (server.status === "failed" && usesOAuth);
            const needsAuthorization = Boolean(
              (server.authorization &&
                server.authorization !== "authorized") ||
                (signInNeeded && signIn?.kind !== "authorized"),
            );
            const isOAuthAuthorized =
              server.authorization === "authorized" ||
              signIn?.kind === "authorized";
            const showSignIn =
              signInAvailable &&
              server.transport === "http" &&
              (needsAuthorization || isOAuthAuthorized || Boolean(signIn));
            const isEditingRow =
              editor?.mode === "edit" && editor.connectorId === server.id;
            const isExpanded =
              expandedId === server.id ||
              isEditingRow ||
              confirmDelete === server.id;
            const testResult = rowTests[server.id];
            const isHttp = server.transport === "http";
            const dotTone = !server.enabled
              ? local.dotMuted
              : needsAuthorization
                ? local.dotWarn
                : server.status === "connected"
                  ? local.dotOk
                  : local.dotError;

            const subtitleText = !server.enabled
              ? t("Disabled")
              : needsAuthorization
                ? isHttp && server.url
                  ? compactUrl(server.url)
                  : t("Pending auth")
                : server.error
                  ? server.error.slice(0, 120)
                  : isHttp && server.url
                    ? compactUrl(server.url)
                    : localStdioSubtitle(name, t);

            return (
              <article
                key={server.id}
                className={`${local.card} ${isExpanded ? local.cardExpanded : ""} ${
                  !server.enabled ? local.cardDisabled : ""
                }`}
                aria-busy={rowBusy}
                data-connector-id={server.id}
              >
                <div className={local.cardHeader}>
                  <button
                    type="button"
                    className={local.cardHeaderBtn}
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedId((cur) =>
                        cur === server.id ? null : server.id,
                      )
                    }
                  >
                    <span
                      className={`${local.iconBadge} ${
                        isHttp ? local.iconBadgeHttp : ""
                      }`}
                      aria-hidden="true"
                    >
                      {isHttp ? (
                        <GlobeIcon size={16} />
                      ) : (
                        <ConnectorsIcon size={16} />
                      )}
                      <span className={`${local.statusDotCorner} ${dotTone}`} />
                    </span>
                    <span className={local.identity}>
                      <span className={local.titleRow}>
                        <strong>{name}</strong>
                        <span className={local.chip}>
                          {isHttp ? "HTTP" : t("Local")} ·{" "}
                          {t("{count} tools", { count: server.toolCount })}
                        </span>
                        {server.enabled && needsAuthorization ? (
                          <span className={`${local.chip} ${local.chipWarn}`}>
                            {t("Pending auth")}
                          </span>
                        ) : server.enabled && server.status === "failed" ? (
                          <span className={`${local.chip} ${local.chipError}`}>
                            {t("failed")}
                          </span>
                        ) : null}
                      </span>
                      {subtitleText ? (
                        <span
                          className={`${local.subtitle} ${
                            server.enabled &&
                            !needsAuthorization &&
                            server.error
                              ? local.subtitleError
                              : ""
                          }`}
                          title={server.url ?? subtitleText}
                        >
                          {subtitleText}
                        </span>
                      ) : null}
                    </span>
                  </button>

                  <div className={local.headerControls}>
                    {managementAvailable && !isExpanded ? (
                      needsAuthorization && server.enabled ? (
                        <button
                          type="button"
                          className={`${local.btn} ${local.btnSm} ${local.btnPrimary}`}
                          disabled={managementLocked}
                          onClick={() => setExpandedId(server.id)}
                        >
                          {t("Sign in")}
                        </button>
                      ) : !server.enabled ? (
                        <button
                          type="button"
                          className={`${local.btn} ${local.btnSm} ${local.btnSecondary}`}
                          disabled={managementLocked}
                          onClick={() =>
                            void runMutation(
                              `enabled:${server.id}`,
                              (commands) =>
                                commands.setConnectorEnabled(server.id, true),
                              server.id,
                            )
                          }
                        >
                          {busy === `enabled:${server.id}`
                            ? t("Updating…")
                            : t("Enable")}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`${local.btn} ${local.btnSm} ${local.btnSecondary} ${local.hoverRevealBtn} ${
                            busy === `test:${server.id}`
                              ? local.hoverRevealVisible
                              : ""
                          }`}
                          disabled={managementLocked}
                          onClick={() => void testSavedRow(server)}
                        >
                          <ActivityPulseIcon />
                          {busy === `test:${server.id}`
                            ? t("Testing…")
                            : t("Test connection")}
                        </button>
                      )
                    ) : null}

                    {testResult && !isExpanded ? (
                      <span
                        className={`${local.testPill} ${
                          testResult.state === "connected"
                            ? local.testPillOk
                            : testResult.state === "auth_required"
                              ? local.testPillWarn
                              : local.testPillError
                        }`}
                        data-test-state={testResult.state}
                      >
                        {testResult.state === "connected" ? (
                          <CheckIcon size={12} />
                        ) : (
                          <AlertTriangleIcon size={12} />
                        )}
                        {testResult.state === "connected"
                          ? `${testResult.latencyMs} ms`
                          : testResult.state === "auth_required"
                            ? t("Pending auth")
                            : t("failed")}
                      </span>
                    ) : null}

                    <button
                      type="button"
                      className={`${local.chevron} ${
                        isExpanded ? local.chevronOpen : ""
                      }`}
                      aria-label={isExpanded ? t("Collapse") : t("Expand")}
                      onClick={() =>
                        setExpandedId((cur) =>
                          cur === server.id ? null : server.id,
                        )
                      }
                    >
                      <ChevronDownIcon size={15} />
                    </button>
                  </div>
                </div>

                {isExpanded ? (
                  <div className={local.drawer}>
                    {testResult ? (
                      <DiagnosticStrip
                        result={testResult}
                        onDismiss={() =>
                          setRowTests((prev) => {
                            const next = { ...prev };
                            delete next[server.id];
                            return next;
                          })
                        }
                      />
                    ) : server.error && !needsAuthorization ? (
                      <DiagnosticStrip
                        result={{
                          ok: false,
                          state: "error",
                          latencyMs: 0,
                          toolCount: 0,
                          tools: [],
                          error: server.error,
                        }}
                        onDismiss={() => void testSavedRow(server)}
                      />
                    ) : null}

                    {showSignIn && !isEditingRow ? (
                      <ConnectorSignIn
                        client={client}
                        profileId={profileId}
                        sessionId={sessionId}
                        capabilities={capabilities}
                        connectorId={server.id}
                        connectorName={name}
                        connectorUrl={server.url}
                        oauthProvider={server.oauthProvider}
                        oauthReadyMode={server.oauthReadyMode}
                        state={signIn}
                        needsSignIn={needsAuthorization}
                        isAuthorized={isOAuthAuthorized}
                        onUseBearerToken={
                          managementAvailable && isHttp
                            ? () =>
                                openEditor(
                                  server.id,
                                  name,
                                  server.transport,
                                  server.url,
                                  "bearer",
                                )
                            : undefined
                        }
                        serverError={signInNeeded ? server.error : undefined}
                        locked={managementLocked}
                      />
                    ) : null}

                    {chatConsent &&
                    state?.sessionId === sessionId &&
                    state.profileId === profileId &&
                    server.chatAccess ? (
                      <div className={local.chatConsentBox}>
                        <label className={local.checkboxField}>
                          <input
                            type="checkbox"
                            checked={server.chatAccess.enabled}
                            disabled={
                              Boolean(busy) ||
                              refreshing ||
                              (!server.enabled && !server.chatAccess.enabled)
                            }
                            onChange={() => void changeChatAccess(server)}
                          />
                          {t("Allow {name} in this chat", { name })}
                        </label>
                        {server.chatAccess.alwaysAllowedTools.map((tool) => (
                          <button
                            type="button"
                            className={`${local.btn} ${local.btnSm}`}
                            key={tool}
                            disabled={Boolean(busy) || refreshing}
                            onClick={() => void changeChatAccess(server, tool)}
                          >
                            {t("Ask again for {tool}", { tool })}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {server.tools.length > 0 && !isEditingRow ? (
                      <ToolsSection
                        tools={server.tools}
                        topDivider={showSignIn}
                      />
                    ) : null}

                    {isEditingRow ? (
                      renderEditorForm(true)
                    ) : confirmDelete === server.id ? (
                      <div className={local.confirm} role="alert">
                        <span>
                          {t(
                            "Delete {name}? Its tools will no longer be available.",
                            { name },
                          )}
                        </span>
                        <div className={local.signInActions}>
                          <button
                            type="button"
                            className={`${local.btn} ${local.btnSm} ${local.btnDangerSolid}`}
                            disabled={managementLocked}
                            onClick={() =>
                              void runMutation(
                                `delete:${server.id}`,
                                (commands) =>
                                  commands.deleteConnector(server.id),
                                server.id,
                              )
                            }
                          >
                            {busy === `delete:${server.id}`
                              ? t("Deleting…")
                              : t("Confirm delete")}
                          </button>
                          <button
                            type="button"
                            className={`${local.btn} ${local.btnSm}`}
                            disabled={Boolean(busy)}
                            onClick={() => setConfirmDelete(null)}
                          >
                            {t("Cancel")}
                          </button>
                        </div>
                      </div>
                    ) : managementAvailable ? (
                      <div className={local.drawerFooter}>
                        <div className={local.footerLeft}>
                          <button
                            type="button"
                            className={`${local.btn} ${local.btnSm} ${local.btnSecondary}`}
                            disabled={managementLocked}
                            onClick={() => void testSavedRow(server)}
                          >
                            <ActivityPulseIcon />
                            {busy === `test:${server.id}`
                              ? t("Testing…")
                              : t("Test connection")}
                          </button>
                          <button
                            type="button"
                            className={`${local.btn} ${local.btnSm} ${local.btnSecondary}`}
                            disabled={managementLocked}
                            onClick={() =>
                              openEditor(
                                server.id,
                                name,
                                server.transport,
                                server.url,
                              )
                            }
                          >
                            <PencilIcon size={12} />
                            {t("Edit")}
                          </button>
                          <button
                            type="button"
                            className={`${local.btn} ${local.btnSm} ${local.btnSecondary}`}
                            disabled={managementLocked}
                            onClick={() =>
                              void runMutation(
                                `enabled:${server.id}`,
                                (commands) =>
                                  commands.setConnectorEnabled(
                                    server.id,
                                    !server.enabled,
                                  ),
                                server.id,
                              )
                            }
                          >
                            <PowerIcon />
                            {busy === `enabled:${server.id}`
                              ? t("Updating…")
                              : server.enabled
                                ? t("Disable")
                                : t("Enable")}
                          </button>
                        </div>
                        <button
                          type="button"
                          className={`${local.btn} ${local.btnSm} ${local.btnDanger}`}
                          disabled={managementLocked}
                          onClick={() => {
                            setEditor(null);
                            setConfirmDelete(server.id);
                          }}
                        >
                          <TrashIcon size={12} />
                          {t("Delete")}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}

          {saved.map((row) => {
            const isEditingRow =
              editor?.mode === "edit" && editor.connectorId === row.id;
            return (
              <article
                key={row.id}
                className={`${local.card} ${local.cardExpanded}`}
                aria-busy={busy?.endsWith(`:${row.id}`) === true}
                data-connector-id={row.id}
                data-connector-saved
              >
                <div className={local.cardHeader}>
                  <div className={local.cardHeaderBtn}>
                    <span
                      className={`${local.iconBadge} ${
                        row.transport === "http" ? local.iconBadgeHttp : ""
                      }`}
                    >
                      {row.transport === "http" ? (
                        <GlobeIcon size={16} />
                      ) : (
                        <ConnectorsIcon size={16} />
                      )}
                      <span
                        className={`${local.statusDotCorner} ${
                          row.enabled ? local.dotWarn : local.dotMuted
                        }`}
                      />
                    </span>
                    <span className={local.identity}>
                      <span className={local.titleRow}>
                        <strong>{row.name}</strong>
                        <span className={local.chip}>
                          {row.enabled
                            ? t("Waiting to take effect")
                            : t("disabled")}
                        </span>
                      </span>
                      <span className={local.subtitle}>
                        {savedConnectorText(row, t)}
                        {row.url ? ` · ${compactUrl(row.url)}` : ""}
                      </span>
                    </span>
                  </div>
                </div>
                <div className={local.drawer}>
                  {signInAvailable &&
                  row.transport === "http" &&
                  row.url?.startsWith("https://") ? (
                    <ConnectorSignIn
                      client={client}
                      profileId={profileId}
                      sessionId={sessionId}
                      capabilities={capabilities}
                      connectorId={row.id}
                      connectorName={row.name}
                      connectorUrl={row.url}
                      state={connectorOAuthState(client, profileId, row.id)}
                      needsSignIn={false}
                      isAuthorized={false}
                      locked={managementLocked}
                    />
                  ) : null}
                  {isEditingRow ? (
                    renderEditorForm(true)
                  ) : confirmDelete === row.id ? (
                    <div className={local.confirm} role="alert">
                      <span>
                        {t("Delete {name}? Its saved setup will be removed.", {
                          name: row.name,
                        })}
                      </span>
                      <div className={local.signInActions}>
                        <button
                          type="button"
                          className={`${local.btn} ${local.btnSm} ${local.btnDangerSolid}`}
                          disabled={managementLocked}
                          onClick={() =>
                            void runMutation(
                              `delete:${row.id}`,
                              (commands) => commands.deleteConnector(row.id),
                              row.id,
                            )
                          }
                        >
                          {busy === `delete:${row.id}`
                            ? t("Deleting…")
                            : t("Confirm delete")}
                        </button>
                        <button
                          type="button"
                          className={`${local.btn} ${local.btnSm}`}
                          disabled={Boolean(busy)}
                          onClick={() => setConfirmDelete(null)}
                        >
                          {t("Cancel")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className={local.drawerFooter}>
                      <div className={local.footerLeft}>
                        <button
                          type="button"
                          className={`${local.btn} ${local.btnSm}`}
                          disabled={managementLocked}
                          onClick={() =>
                            openEditor(row.id, row.name, row.transport, row.url)
                          }
                        >
                          <PencilIcon size={12} />
                          {t("Edit")}
                        </button>
                        <button
                          type="button"
                          className={`${local.btn} ${local.btnSm} ${local.btnGhost}`}
                          disabled={managementLocked}
                          onClick={() =>
                            void runMutation(
                              `enabled:${row.id}`,
                              (commands) =>
                                commands.setConnectorEnabled(
                                  row.id,
                                  !row.enabled,
                                ),
                              row.id,
                            )
                          }
                        >
                          {busy === `enabled:${row.id}`
                            ? t("Updating…")
                            : row.enabled
                              ? t("Disable")
                              : t("Enable")}
                        </button>
                      </div>
                      <button
                        type="button"
                        className={`${local.btn} ${local.btnSm} ${local.btnDanger}`}
                        disabled={managementLocked}
                        onClick={() => {
                          setEditor(null);
                          setConfirmDelete(row.id);
                        }}
                      >
                        <TrashIcon size={12} />
                        {t("Delete")}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      {!chatMode ? (
        <div className={local.extensionsDivider}>
          <OfficialExtensionsSection
            extensions={officialExt.extensions}
            canManage={officialExt.canManage}
            loading={officialExt.loading}
            supported={officialExt.supported}
            error={officialExt.error}
            actionError={officialExt.actionError}
            busyNames={officialExt.busyNames}
            onInstall={officialExt.install}
            onRemove={officialExt.remove}
            onRetry={officialExt.retry}
            compact
            headingId={extensionsId}
          />
        </div>
      ) : null}
    </div>
  );
}

function buildEditorHeaders(
  editor: Editor,
  t: ReturnType<typeof useUiText>,
): { headers?: Record<string, string> } | { error: string } {
  if (editor.authMode === "none") return {};
  if (editor.authMode === "bearer") {
    const raw = editor.bearerToken.trim();
    if (!raw) {
      return editor.mode === "edit"
        ? {}
        : {
            error: t("Enter a Bearer token or switch authentication to None."),
          };
    }
    const token = raw.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return {
        error: t("Enter a Bearer token or switch authentication to None."),
      };
    }
    return { headers: { Authorization: `Bearer ${token}` } };
  }
  const key = editor.headerName.trim();
  const value = editor.headerValue.trim();
  if (!key && !value && editor.mode === "edit") return {};
  if (!/^[A-Za-z0-9-]+$/.test(key)) {
    return {
      error: t("Enter a valid HTTP header name (letters, digits, hyphens)."),
    };
  }
  if (!value) {
    return { error: t("Enter a value for the custom header.") };
  }
  return { headers: { [key]: value } };
}

function editorTitle(editor: Editor, t: ReturnType<typeof useUiText>): string {
  if (editor.mode === "edit") return t("Edit connector");
  return editor.transport === "stdio"
    ? t("Add stdio connector")
    : t("Add HTTP connector");
}
