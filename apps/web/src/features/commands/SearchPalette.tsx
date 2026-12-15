/**
 * N86: one box for everything the app can already find. Each group is an
 * existing search run on the same query (N26 sessions, N82 recent outputs,
 * N78 my templates, N44 settings, the slash commands); nothing is indexed
 * here and nothing new is asked of the server.
 */
import {
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { sessionMatchesQuery } from "../shell/session-search.ts";
import {
  orderSessionsForRecentOutputs,
  RECENT_OUTPUT_SESSION_PAGE,
  searchRecentOutputs,
  type RecentOutputHydrateClient,
  type RecentOutputRecord,
  type RecentOutputSession,
} from "../recent-outputs/recent-outputs-model.ts";
import { loadRecentOutputs } from "../recent-outputs/recent-outputs-cache.ts";
import {
  myTemplateToTaskTemplate,
  type MyTemplate,
} from "../templates/my-templates.ts";
import { templateMatches } from "../templates/TaskTemplateHome.tsx";
import {
  findSettings,
  type SettingsAvailability,
} from "../product-controls/settings-directory.ts";
import type {
  SettingsLabels,
  SettingsSectionId,
} from "../product-controls/types.ts";
import type { WebCommandSpec } from "./registry.ts";
import styles from "./SearchPalette.module.css";

export interface PaletteSession {
  key: string;
  title: string;
  lastPrompt: string | null;
  workspaceLabel: string;
  workspacePath?: string | undefined;
  updatedAt?: number | undefined;
}

export interface PaletteSetting {
  section: SettingsSectionId;
  id: string;
  label: string;
}

type Hit =
  | { kind: "session"; session: PaletteSession }
  | { kind: "message"; session: PaletteSession; snippet: string }
  | { kind: "output"; record: RecentOutputRecord }
  | { kind: "template"; template: MyTemplate }
  | { kind: "setting"; setting: PaletteSetting }
  | { kind: "command"; command: WebCommandSpec };

const SHOWN = 6;

export function SearchPalette({
  sessions,
  outputs,
  templates,
  settings,
  commandsFor,
  searchMessages,
  onSession,
  onOutput,
  onTemplate,
  onSetting,
  onCommand,
  onClose,
}: {
  /** The current mode's session list, as the sidebar shows it. */
  sessions: readonly PaletteSession[];
  /**
   * The Recent outputs page's own sessions and client: the same newest page
   * is read once, on the first query, and shared with that page. Absent when
   * the server cannot hydrate sessions.
   */
  outputs?:
    | {
        client: RecentOutputHydrateClient;
        sessions: readonly RecentOutputSession[];
        mode: "chat" | "code" | undefined;
      }
    | undefined;
  /** This workspace's templates for the current mode. */
  templates: readonly MyTemplate[];
  /** The settings dialog's own sections, availability and labels. */
  settings: {
    sections: SettingsSectionId[];
    available: SettingsAvailability;
    labels: SettingsLabels;
  };
  /** Slash commands for a query; none without an open session. */
  commandsFor: (query: string) => readonly WebCommandSpec[];
  /** The server's full-text session search, where it has one. */
  searchMessages?:
    | ((
        query: string,
      ) => Promise<
        readonly { sessionId: string; inMessage: boolean; snippet: string }[]
      >)
    | undefined;
  onSession: (key: string) => void;
  onOutput: (record: RecentOutputRecord) => void;
  onTemplate: (template: MyTemplate) => void;
  onSetting: (setting: PaletteSetting) => void;
  onCommand: (command: WebCommandSpec) => void;
  onClose: () => void;
}) {
  const t = useUiText();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query.trim());
  const [active, setActive] = useState(0);
  const [found, setFound] = useState<
    readonly RecentOutputRecord[] | "loading" | "failed" | null
  >(null);
  const [messages, setMessages] = useState<{
    query: string;
    hits: readonly { sessionId: string; inMessage: boolean; snippet: string }[];
  } | null>(null);
  // The parent passes a fresh function each render; search once per query.
  const searchRef = useRef(searchMessages);
  searchRef.current = searchMessages;
  const canSearchMessages = Boolean(searchMessages);
  useEffect(() => {
    const search = searchRef.current;
    if (!deferred || !search) return;
    let current = true;
    search(deferred).then(
      (hits) => current && setMessages({ query: deferred, hits }),
      () => current && setMessages({ query: deferred, hits: [] }),
    );
    return () => {
      current = false;
    };
  }, [deferred, canSearchMessages]);
  // Typing right after Ctrl+K lands here, not in the composer. The surface
  // has already noted where focus came from, so it still goes back there.
  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    if (!deferred || !outputs || found !== null) return;
    setFound("loading");
    const { client, sessions, mode } = outputs;
    const page = orderSessionsForRecentOutputs(sessions).slice(
      0,
      RECENT_OUTPUT_SESSION_PAGE,
    );
    loadRecentOutputs(client, page).then(
      (result) =>
        setFound(
          result.records.filter((record) => !mode || record.workMode === mode),
        ),
      () => setFound("failed"),
    );
  }, [deferred, found, outputs]);

  const groups = useMemo(() => {
    const words = deferred;
    const list: { key: string; title: string; hits: Hit[]; total: number }[] =
      [];
    const add = (key: string, title: string, hits: Hit[]) => {
      if (hits.length)
        list.push({
          key,
          title,
          hits: hits.slice(0, SHOWN),
          total: hits.length,
        });
    };
    if (words) {
      add(
        "sessions",
        t("Sessions"),
        sessions
          .filter((session) => sessionMatchesQuery(session, words))
          .sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0))
          .map((session) => ({ kind: "session", session })),
      );
      // Sessions found by their messages, beyond the titles matched above.
      if (messages?.query === words) {
        const byId = new Map(
          sessions.map((session) => [sessionIdOf(session.key), session]),
        );
        add(
          "messages",
          t("In messages"),
          messages.hits.flatMap((hit) => {
            const session = byId.get(hit.sessionId);
            return session && hit.inMessage
              ? [{ kind: "message" as const, session, snippet: hit.snippet }]
              : [];
          }),
        );
      }
      add(
        "templates",
        t("My templates"),
        templates
          .filter((template) =>
            templateMatches(myTemplateToTaskTemplate(template), words),
          )
          .map((template) => ({ kind: "template", template })),
      );
      add(
        "settings",
        t("Settings"),
        findSettings(words, settings.sections, settings.available, t).map(
          (setting) => ({ kind: "setting", setting }),
        ),
      );
    }
    add(
      "commands",
      t("Commands"),
      commandsFor(words.replace(/^\//, "")).map((command) => ({
        kind: "command",
        command,
      })),
    );
    // Outputs arrive after the rest, so they come last and never move the
    // row that Enter would pick.
    if (words && Array.isArray(found))
      add(
        "outputs",
        t("Recent outputs"),
        searchRecentOutputs(found, words, t).map((record) => ({
          kind: "output",
          record,
        })),
      );
    return list;
  }, [
    commandsFor,
    deferred,
    found,
    messages,
    sessions,
    settings,
    t,
    templates,
  ]);
  const hits = groups.flatMap((group) => group.hits);
  const current = Math.min(active, Math.max(0, hits.length - 1));
  useEffect(() => setActive(0), [deferred]);
  useEffect(() => {
    document
      .getElementById(`${id}-option-${current}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [current, id]);

  const choose = (hit: Hit) => {
    onClose();
    // Act once the palette has handed focus back, so the composer or dialog
    // the pick lands on keeps it.
    requestAnimationFrame(() => {
      if (hit.kind === "session" || hit.kind === "message")
        onSession(hit.session.key);
      else if (hit.kind === "output") onOutput(hit.record);
      else if (hit.kind === "template") onTemplate(hit.template);
      else if (hit.kind === "setting") onSetting(hit.setting);
      else onCommand(hit.command);
    });
  };
  const outputsPending =
    Boolean(deferred && outputs) && (found === "loading" || found === null);
  let index = -1;
  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.dialog!}
      labelledBy={`${id}-title`}
      initialFocusRef={input}
      closeOnBackdrop
      onEscape={onClose}
    >
      <h2 id={`${id}-title`} className="sr-only">
        {t("Search and commands")}
      </h2>
      <input
        ref={input}
        className={styles.input}
        type="text"
        role="combobox"
        aria-expanded={hits.length > 0}
        aria-controls={`${id}-results`}
        aria-activedescendant={
          hits.length ? `${id}-option-${current}` : undefined
        }
        aria-label={t("Search sessions, files, templates and settings")}
        placeholder={t("Search sessions, files, templates and settings")}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "k") {
            event.preventDefault();
            onClose();
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!hits.length) return;
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((current + step + hits.length) % hits.length);
          } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            const hit = hits[current];
            if (hit) choose(hit);
          }
        }}
      />
      <div
        id={`${id}-results`}
        role="listbox"
        aria-label={t("Results")}
        className={styles.results}
      >
        {groups.map((group) => (
          <div
            key={group.key}
            role="group"
            aria-labelledby={`${id}-group-${group.key}`}
          >
            <div id={`${id}-group-${group.key}`} className={styles.heading}>
              {group.title}
              {group.total > group.hits.length ? (
                <span>
                  {t("{shown} of {count}", {
                    shown: group.hits.length,
                    count: group.total,
                  })}
                </span>
              ) : null}
            </div>
            {group.hits.map((hit) => {
              index += 1;
              const at = index;
              return (
                <div
                  key={hitKey(hit)}
                  id={`${id}-option-${at}`}
                  role="option"
                  aria-selected={at === current}
                  className={styles.option}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseMove={() => at !== current && setActive(at)}
                  onClick={() => choose(hit)}
                >
                  {describe(hit, t, settings.labels)}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className={styles.status} role="status">
        {outputsPending
          ? t("Looking through recent outputs…")
          : found === "failed" && deferred
            ? t("Recent outputs could not be read.")
            : deferred && !hits.length
              ? t("No matching results.")
              : !deferred && !hits.length
                ? t("Type to search sessions, files, templates and settings.")
                : null}
      </p>
    </ModalSurface>
  );
}

function hitKey(hit: Hit): string {
  switch (hit.kind) {
    case "session":
      return `s:${hit.session.key}`;
    case "message":
      return `m:${hit.session.key}`;
    case "output":
      return `o:${hit.record.id}`;
    case "template":
      return `t:${hit.template.id}`;
    case "setting":
      return `g:${hit.setting.section}:${hit.setting.id}`;
    case "command":
      return `c:${hit.command.name}`;
  }
}

function describe(
  hit: Hit,
  t: ReturnType<typeof useUiText>,
  labels: SettingsLabels,
) {
  const [title, detail] =
    hit.kind === "session"
      ? [hit.session.title, hit.session.workspaceLabel]
      : hit.kind === "message"
        ? [hit.session.title, hit.snippet]
        : hit.kind === "output"
          ? [hit.record.name, hit.record.workspaceLabel]
          : hit.kind === "template"
            ? [hit.template.name, hit.template.materials || hit.template.prompt]
            : hit.kind === "setting"
              ? [hit.setting.label, labels[hit.setting.section]]
              : [`/${hit.command.name}`, t(hit.command.description)];
  return (
    <>
      <strong>{title}</strong>
      <small>{detail}</small>
    </>
  );
}

/** A palette session's key is `[workspace, profile, session id]` as JSON. */
function sessionIdOf(key: string): string | undefined {
  try {
    const parts: unknown = JSON.parse(key);
    return Array.isArray(parts) && typeof parts[2] === "string"
      ? parts[2]
      : undefined;
  } catch {
    return undefined;
  }
}
