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
  /** The connected Core's version: undefined until known, null when unreported. */
}

type HttpAuthMode = "none" | "bearer" | "header";

type Editor = {
  mode: "add" | "edit";
  transport: "http" | "stdio";
  connectorId?: string;
  name: string;
  url: string;
  /** HTTP auth configuration (encrypted on server; never echoed back). */
  authMode: HttpAuthMode;
  bearerToken: string;
  headerName: string;
  headerValue: string;
  clearAuth: boolean;
  /** stdio add: the chosen allowlist entry. */
  entryId: string;
  /** stdio add: the name follows the entry until the user edits it. */
  nameTouched: boolean;
};

const PERMISSION_ERROR =
  /forbidden|permission denied|not authorized|unauthorized|session ingress|host-managed|profile.*write/i;
const STDIO_STARTUP_ERROR =
  /^(?:failed to spawn MCP server|MCP initialize failed|MCP handshake timed out)\b/i;
const NOT_FOUND_ERROR = /mcp[_ ]connector not found/i;

/** Why the server says this access cannot manage connectors (T-0056). */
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
      // An unknown reason says nothing about permissions; don't guess.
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

function ConnectorError({
  message,
  enabledStdio,
}: {
  message: string;
  enabledStdio: boolean;
}) {
  const t = useUiText();
  return (
    <>
      <p className={styles.error}>{message.slice(0, 512)}</p>
      {enabledStdio && STDIO_STARTUP_ERROR.test(message) ? (
        <p className={styles.meta}>
          {t(
            "Check that the connector service can start on the Octos server. If it still fails, ask your administrator to check its startup logs.",
          )}
        </p>
      ) : null}
    </>
  );
}

function ConnectorTestBanner({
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
      ? local.testOk
      : result.state === "auth_required"
        ? local.testWarn
        : local.testError;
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
      className={`${local.testResult} ${toneClass}`}
      role={result.state === "error" ? "alert" : "status"}
      data-test-state={result.state}
    >
      <div className={local.testHeader}>
        <strong>{headline}</strong>
        <button
          type="button"
          className={local.testDismiss}
          aria-label={t("Dismiss")}
          onClick={onDismiss}
        >
          ×
        </button>
      </div>
      {result.error && result.state !== "connected" ? (
        <p className={local.testMeta}>{result.error.slice(0, 400)}</p>
      ) : null}
      {result.tools.length > 0 ? (
        <details>
          <summary>
            {t("Discovered tools ({count})", { count: result.tools.length })}
          </summary>
          <ul className={local.testTools}>
            {result.tools.slice(0, 20).map((tool) => (
              <li key={tool}>{tool}</li>
            ))}
            {result.tools.length > 20 ? (
              <li>
                {t("… and {count} more", { count: result.tools.length - 20 })}
              </li>
            ) : null}
          </ul>
        </details>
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
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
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
  // A server with the T-0056 facts says up front whether this access may
  // manage; an older one is only learned from a refused mutation.
  const serverDenied = state?.management?.canManage === false;
  // Facts the server sent but in a broken shape (T-0138): management stays
  // off and the page says why, instead of passing for an older server.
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
  // Sign-ins outlive this page: one can finish while settings are closed.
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

  // Written through to the store: the server has saved it whether or not this
  // page is still open when the answer arrives.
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
        // The server's structured status decides what a remembered "Signed
        // in" may still claim (T-0430): failed clears a live one, connected
        // settles a restart-pending one. Error text is never parsed here.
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

  // A finished sign-in or revocation changed what the server runs.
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
    // The buttons are already disabled; this also holds for a form left open.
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
      setConfirmDelete(null);
      // A listed row keeps showing what runs now, so the page has to say why.
      if (mutation.runtime?.restartRequired && connectorId && !savedRow) {
        setRestartNotice(
          key.startsWith("reconnect:")
            ? t("This server only reconnects connectors when it restarts.")
            : t(
                "Saved. This server only loads connector changes when it restarts, so this list still shows what is running now.",
              ),
        );
      }
      const result = await commands.mcp();
      if (ticket !== generation.current) return;
      setState(result);
      updateSaved((rows) => withoutListed(rows, result.servers), true);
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
    if (isHttp && url) patch.url = url;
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
  ) {
    setError(null);
    setErrorDetail(null);
    setEditorTest(null);
    setConfirmDelete(null);
    setEditor({
      mode: "edit",
      transport: transport === "http" ? "http" : "stdio",
      connectorId,
      name,
      url: currentUrl ?? "",
      authMode: "none",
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
        <label className={local.field}>
          <span>{t("Connector name")}</span>
          <input
            value={editor.name}
            disabled={formBusy || managementDisabled || refreshing}
            maxLength={200}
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
          <>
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
              {editor.mode === "edit" ? (
                <small>{t("Leave blank to keep the current URL.")}</small>
              ) : null}
            </label>
            <label className={local.field}>
              <span>{t("Authentication")}</span>
              <select
                value={editor.authMode}
                disabled={formBusy || managementDisabled || refreshing}
                onChange={(event) => {
                  const nextMode = event.target.value as HttpAuthMode;
                  setEditorTest(null);
                  setEditor((current) =>
                    current
                      ? { ...current, authMode: nextMode, clearAuth: false }
                      : current,
                  );
                }}
              >
                <option value="none">{t("None / OAuth sign-in")}</option>
                <option value="bearer">{t("Bearer token / PAT")}</option>
                <option value="header">{t("Custom header")}</option>
              </select>
              <small>
                {editor.authMode === "none"
                  ? t(
                      "Use for public endpoints or services that sign in with OAuth after saving.",
                    )
                  : editor.mode === "edit"
                    ? t("Leave blank to keep existing credentials.")
                    : t("Stored encrypted on the Octos server.")}
              </small>
            </label>
            {editor.authMode === "bearer" ? (
              <label className={local.field}>
                <span>{t("Bearer token")}</span>
                <input
                  type="password"
                  value={editor.bearerToken}
                  disabled={formBusy || managementDisabled || refreshing}
                  placeholder="ghp_… / Bearer token"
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
              </label>
            ) : null}
            {editor.authMode === "header" ? (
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
          <ConnectorTestBanner
            result={editorTest}
            unsaved={editor.mode === "add"}
            onDismiss={() => setEditorTest(null)}
          />
        ) : null}
        <div className={local.actions}>
          {editor.transport === "http" && draftTestAvailable ? (
            <button
              type="button"
              disabled={formBusy || managementDisabled || refreshing}
              onClick={() => void testEditorConnection()}
            >
              {busy === "test:editor" ? t("Testing…") : t("Test connection")}
            </button>
          ) : null}
          <button
            type="submit"
            className={local.primary}
            disabled={formBusy || managementDisabled || refreshing}
          >
            {busy === "add" || busy?.startsWith("edit:")
              ? t("Saving…")
              : t("Save connector")}
          </button>
          <button
            type="button"
            disabled={formBusy}
            onClick={() => {
              setEditor(null);
              setEditorTest(null);
            }}
          >
            {t("Cancel")}
          </button>
        </div>
      </form>
    );
  }
  return (
    <div
      className={styles.page}
      aria-busy={loading || refreshing || Boolean(busy)}
    >
      <header className={styles.heading}>
        <div>
          <h2>{t("Connectors")}</h2>
          <p>
            {managementAvailable
              ? t("Manage MCP connectors for this profile.")
              : t("Read-only MCP server status for this Session.")}
          </p>
          {state && !state.servers.length && !saved.length ? (
            <p>
              {t(
                "No connectors are loaded. Connectors make tools from other services available to Octos.",
              )}
            </p>
          ) : null}
          {chatMode && (
            <p>
              {chatConsent
                ? t(
                    "Choose which connectors this chat can use. Each tool asks for approval unless you remember it.",
                  )
                : t(
                    "This chat can't use connectors. Switch to Code to use them.",
                  )}
            </p>
          )}
        </div>
        <div className={local.headingActions}>
          <button
            type="button"
            disabled={loading || refreshing || Boolean(busy)}
            onClick={() => void refresh()}
          >
            {refreshing ? t("Refreshing…") : t("Refresh")}
          </button>
          {managementAvailable && allowlist?.length ? (
            <button
              type="button"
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
              className={local.primary}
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
              {t("Add HTTP connector")}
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
        // Only the reason: "you can add…" next to greyed-out buttons would
        // contradict it.
        <p className={styles.notice} role="status">
          {serverDenied
            ? manageUnavailableText(state?.management?.reason, t)
            : t(
                "Management is disabled because this access can read sessions but cannot change the profile.",
              )}
        </p>
      ) : allowlist === undefined ? (
        <p className={styles.notice}>
          {t(
            "HTTP connectors can be added here. stdio connectors require an operator-configured server allowlist.",
          )}
        </p>
      ) : allowlist.length ? (
        <p className={styles.notice}>
          {t(
            "Add HTTP connectors, or stdio connectors from the server's allowlist.",
          )}
        </p>
      ) : (
        <p className={styles.notice}>
          {t(
            "No stdio connectors can be added: an operator needs to configure the server allowlist first.",
          )}
        </p>
      )}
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

      {state || saved.length ? (
        <>
          {state ? (
            <p className={styles.meta}>
              {t(
                "{connected} connected · {connecting} connecting · {failed} failed · {disabled} disabled",
                {
                  connected: state.summary.connected,
                  connecting: state.summary.connecting,
                  failed: state.summary.failed,
                  disabled: state.summary.disabled,
                },
              )}
              {saved.length
                ? ` · ${t("{count} waiting to take effect", {
                    count: saved.length,
                  })}`
                : ""}
            </p>
          ) : null}
          <div className={styles.rows}>
            {(state?.servers ?? []).map((server) => {
              const name = connectorName(server);
              const rowBusy = busy?.endsWith(`:${server.id}`) === true;
              const signIn = connectorOAuthState(client, profileId, server.id);
              // The server's row says the connector signs in (Core #3145), so
              // a fresh page knows it too; this page's own sign-ins still
              // count while a restart-pending runtime reports the old config.
              const usesOAuth =
                server.oauth === true ||
                knownToUseOAuth(client, profileId, server.id);
              // A failed OAuth connector needs sign-in whatever the error's
              // wording (T-0430); the text match stays only as the fallback
              // for a server that never says the connector uses OAuth.
              const signInNeeded =
                needsSignIn(server.error) ||
                (server.status === "failed" && usesOAuth);
              const needsAuthorization =
                (server.authorization &&
                  server.authorization !== "authorized") ||
                (signInNeeded && signIn?.kind !== "authorized");
              const showSignIn =
                signInAvailable &&
                server.transport === "http" &&
                (signInNeeded ||
                  Boolean(needsAuthorization) ||
                  usesOAuth ||
                  Boolean(signIn));
              const isEditingRow =
                editor?.mode === "edit" && editor.connectorId === server.id;
              return (
                <article
                  key={server.id}
                  className={styles.row}
                  aria-busy={rowBusy}
                  data-connector-id={server.id}
                >
                  <div className={styles.rowHeading}>
                    <strong>{name}</strong>
                    <span
                      data-status={server.enabled ? server.status : "disabled"}
                    >
                      {!server.enabled
                        ? t("disabled")
                        : needsAuthorization
                          ? t("Authorization required")
                          : t(server.status)}
                    </span>
                  </div>
                  <p className={styles.meta}>
                    {server.transport === "http"
                      ? t("HTTP")
                      : (server.transport ?? server.id)}
                    {server.url ? ` · ${server.url}` : ""}
                    {" · "}
                    {t("{count} tools", { count: server.toolCount })}
                  </p>
                  {server.error && !(showSignIn && signInNeeded) ? (
                    <ConnectorError
                      message={server.error}
                      enabledStdio={
                        server.enabled &&
                        server.transport === "stdio" &&
                        server.status === "failed"
                      }
                    />
                  ) : null}
                  {chatConsent &&
                  state?.sessionId === sessionId &&
                  state.profileId === profileId &&
                  server.chatAccess ? (
                    <div>
                      <label>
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
                          key={tool}
                          disabled={Boolean(busy) || refreshing}
                          onClick={() => void changeChatAccess(server, tool)}
                        >
                          {t("Ask again for {tool}", { tool })}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {showSignIn ? (
                    <ConnectorSignIn
                      client={client}
                      profileId={profileId}
                      sessionId={sessionId}
                      capabilities={capabilities}
                      connectorId={server.id}
                      connectorName={name}
                      state={signIn}
                      needsSignIn={Boolean(needsAuthorization)}
                      serverError={signInNeeded ? server.error : undefined}
                      usesOAuth={usesOAuth}
                      locked={managementLocked}
                    />
                  ) : null}
                  {server.tools.length ? (
                    <details>
                      <summary>{t("Tools")}</summary>
                      <p className={styles.meta}>
                        {t(
                          "When a tool returns an interactive card, expand the tool step to read its text result. Card controls are unavailable in this web app.",
                        )}
                      </p>
                      <ul>
                        {server.tools.map((tool) => (
                          <li key={tool}>{tool}</li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  {rowTests[server.id] ? (
                    <ConnectorTestBanner
                      result={rowTests[server.id]!}
                      onDismiss={() =>
                        setRowTests((prev) => {
                          const next = { ...prev };
                          delete next[server.id];
                          return next;
                        })
                      }
                    />
                  ) : null}
                  {managementAvailable ? (
                    <div className={local.actions}>
                      <button
                        type="button"
                        disabled={
                          managementDisabled || Boolean(busy) || refreshing
                        }
                        onClick={() => void testSavedRow(server)}
                      >
                        {busy === `test:${server.id}`
                          ? t("Testing…")
                          : t("Test connection")}
                      </button>
                      <button
                        type="button"
                        disabled={
                          managementDisabled || Boolean(busy) || refreshing
                        }
                        onClick={() =>
                          openEditor(
                            server.id,
                            name,
                            server.transport,
                            server.url,
                          )
                        }
                      >
                        {t("Edit")}
                      </button>
                      <button
                        type="button"
                        disabled={
                          managementDisabled || Boolean(busy) || refreshing
                        }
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
                        {busy === `enabled:${server.id}`
                          ? t("Updating…")
                          : server.enabled
                            ? t("Disable")
                            : t("Enable")}
                      </button>
                      <button
                        type="button"
                        disabled={
                          managementDisabled ||
                          Boolean(busy) ||
                          refreshing ||
                          !server.enabled
                        }
                        title={
                          !server.enabled
                            ? t("Enable the connector before reconnecting.")
                            : undefined
                        }
                        onClick={() =>
                          void runMutation(
                            `reconnect:${server.id}`,
                            (commands) =>
                              commands.reconnectConnector(server.id),
                            server.id,
                          )
                        }
                      >
                        {busy === `reconnect:${server.id}`
                          ? t("Reconnecting…")
                          : t("Reconnect")}
                      </button>
                      <button
                        type="button"
                        className={local.danger}
                        disabled={
                          managementDisabled || Boolean(busy) || refreshing
                        }
                        onClick={() => {
                          setEditor(null);
                          setConfirmDelete(server.id);
                        }}
                      >
                        {t("Delete")}
                      </button>
                    </div>
                  ) : null}
                  {isEditingRow ? renderEditorForm(true) : null}
                  {confirmDelete === server.id ? (
                    <div className={local.confirm} role="alert">
                      <p>
                        {t(
                          "Delete {name}? Its tools will no longer be available.",
                          { name },
                        )}
                      </p>
                      <div className={local.actions}>
                        <button
                          type="button"
                          className={local.danger}
                          disabled={
                            managementDisabled || Boolean(busy) || refreshing
                          }
                          onClick={() =>
                            void runMutation(
                              `delete:${server.id}`,
                              (commands) => commands.deleteConnector(server.id),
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
                          disabled={Boolean(busy)}
                          onClick={() => setConfirmDelete(null)}
                        >
                          {t("Cancel")}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
            {saved.map((row) => (
              <article
                key={row.id}
                className={styles.row}
                aria-busy={busy?.endsWith(`:${row.id}`) === true}
                data-connector-id={row.id}
                data-connector-saved
              >
                <div className={styles.rowHeading}>
                  <strong>{row.name}</strong>
                  <span data-status={row.enabled ? "waiting" : "disabled"}>
                    {row.enabled ? t("Waiting to take effect") : t("disabled")}
                  </span>
                </div>
                <p className={local.savedState} role="status">
                  {savedConnectorText(row, t)}
                </p>
                <p className={styles.meta}>
                  {row.transport === "http"
                    ? t("HTTP")
                    : (row.transport ?? row.id)}
                  {row.url ? ` · ${row.url}` : ""}
                </p>
                {row.error ? (
                  <ConnectorError
                    message={row.error}
                    enabledStdio={row.enabled && row.transport === "stdio"}
                  />
                ) : null}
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
                    state={connectorOAuthState(client, profileId, row.id)}
                    needsSignIn={false}
                    usesOAuth={knownToUseOAuth(client, profileId, row.id)}
                    locked={managementLocked}
                  />
                ) : null}
                <p className={styles.meta}>
                  {t(
                    "It isn't running yet. This row is only kept on this page: after a page refresh it won't show until the connector loads, but the saved setup stays.",
                  )}
                </p>
                <div className={local.actions}>
                  <button
                    type="button"
                    disabled={managementLocked}
                    onClick={() =>
                      openEditor(row.id, row.name, row.transport, row.url)
                    }
                  >
                    {t("Edit")}
                  </button>
                  <button
                    type="button"
                    disabled={managementLocked}
                    onClick={() =>
                      void runMutation(
                        `enabled:${row.id}`,
                        (commands) =>
                          commands.setConnectorEnabled(row.id, !row.enabled),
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
                  <button
                    type="button"
                    className={local.danger}
                    disabled={managementLocked}
                    onClick={() => {
                      setEditor(null);
                      setConfirmDelete(row.id);
                    }}
                  >
                    {t("Delete")}
                  </button>
                </div>
                {editor?.mode === "edit" && editor.connectorId === row.id
                  ? renderEditorForm(true)
                  : null}
                {confirmDelete === row.id ? (
                  <div className={local.confirm} role="alert">
                    <p>
                      {t("Delete {name}? Its saved setup will be removed.", {
                        name: row.name,
                      })}
                    </p>
                    <div className={local.actions}>
                      <button
                        type="button"
                        className={local.danger}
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
                        disabled={Boolean(busy)}
                        onClick={() => setConfirmDelete(null)}
                      >
                        {t("Cancel")}
                      </button>
                    </div>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </>
      ) : null}

      {!chatMode ? (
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
