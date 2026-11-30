/**
 * N83: the recent workspaces, each with when it was last used and its newest
 * session, one click from that session. Shared by the folder picker and the
 * Code home. Built only from this browser's list and the sessions the server
 * already lists; whether a folder still opens is asked once per showing with
 * the folder browser's own listing (no polling, no index, no disk scan).
 */
import { useEffect, useId, useState, type RefObject } from "react";
import { FolderIcon } from "../../ui/Icon.tsx";
import { CloseIcon } from "../../ui/ShellIcons.tsx";
import { useUiText, type UiText } from "../preferences/ui-text.tsx";
import type { WorkspaceBrowseAdapter } from "./workspace-browse.ts";
import styles from "./NewSessionWorkspacePicker.module.css";

export interface RecentWorkspacePath {
  id: string;
  name: string;
  path: string;
  /** This browser's last open there, or the server's newest session, if later. */
  lastUsedAt?: number;
  /** The newest session there; null when the server lists none there. */
  latestSession?: { key: string; title: string } | null;
}

/** Why a folder cannot be opened; absent while unknown or fine. */
type Unavailable = "missing" | "not-folder" | "denied" | "outside";

const UNAVAILABLE_TEXT: Record<Unavailable, string> = {
  missing: "Folder not found on the server",
  "not-folder": "Not a folder on the server",
  denied: "No permission to open this folder",
  outside: "Outside the folders this server allows",
};

export function RecentWorkspaceRows({
  workspaces,
  selectedWorkspaceId,
  primary,
  creating = false,
  browse = null,
  firstRef,
  onStart,
  onOpen,
  onRemove,
}: {
  workspaces: readonly RecentWorkspacePath[];
  selectedWorkspaceId?: string | undefined;
  /** "open": a click returns to the newest session; "start" begins a new one. */
  primary: "open" | "start";
  creating?: boolean;
  browse?: WorkspaceBrowseAdapter | null | undefined;
  firstRef?: RefObject<HTMLButtonElement | null> | undefined;
  onStart: (path: string) => void;
  onOpen?: ((workspace: RecentWorkspacePath) => void) | undefined;
  onRemove?: ((workspace: RecentWorkspacePath) => void) | undefined;
}) {
  const t = useUiText();
  const id = useId();
  const unavailable = useUnavailableFolders(
    browse,
    workspaces.map((workspace) => workspace.path),
  );
  const now = Date.now();
  return (
    <>
      {workspaces.map((workspace, index) => {
        const selected = workspace.id === selectedWorkspaceId;
        const blocked = unavailable.get(workspace.path);
        const latest = (onOpen && workspace.latestSession) || undefined;
        const open = () => onOpen?.(workspace);
        const start = () => onStart(workspace.path);
        // "open" without a known session still opens the folder: the server
        // returns to its newest session there, or starts one.
        const opens = primary === "open" && onOpen !== undefined;
        return (
          <li key={workspace.id} className={styles.recentRow}>
            <button
              ref={index === 0 ? firstRef : undefined}
              type="button"
              className={`${styles.workspace} ${selected ? styles.selected : ""}`}
              title={
                opens
                  ? t("Open {value0}", {
                      value0: latest?.title ?? workspace.name,
                    })
                  : t("Start a new session in {value0}", {
                      value0: workspace.name,
                    })
              }
              aria-describedby={`${id}-path-${index} ${id}-meta-${index}`}
              aria-current={selected ? "true" : undefined}
              disabled={creating || blocked !== undefined}
              onClick={opens ? open : start}
            >
              <span className={styles.folder} aria-hidden="true">
                <FolderIcon />
              </span>
              <span className={styles.workspaceText}>
                <span className={styles.workspaceName}>{workspace.name}</span>
                {/* Cut from the start: the end tells two "app" folders apart. */}
                <span
                  id={`${id}-path-${index}`}
                  className={`${styles.workspacePath} ${styles.pathTail}`}
                  title={workspace.path}
                  dir="rtl"
                >
                  <bdi>{workspace.path}</bdi>
                </span>
                <span
                  id={`${id}-meta-${index}`}
                  className={styles.workspaceMeta}
                  data-unavailable={blocked ? "" : undefined}
                >
                  {blocked ? (
                    <span>{t(UNAVAILABLE_TEXT[blocked])}</span>
                  ) : (
                    <>
                      {workspace.lastUsedAt ? (
                        <span>
                          {t("Last used {when}", {
                            when: usedAgo(workspace.lastUsedAt, now, t),
                          })}
                        </span>
                      ) : null}
                      {workspace.latestSession !== undefined ? (
                        <span>
                          {workspace.latestSession
                            ? t("Latest: {title}", {
                                title: workspace.latestSession.title,
                              })
                            : t("No sessions yet")}
                        </span>
                      ) : null}
                    </>
                  )}
                </span>
              </span>
              {selected ? (
                <span className={styles.badges} aria-hidden="true">
                  <span className={styles.badge}>{t("Current")}</span>
                </span>
              ) : null}
              <span className={styles.rowAction}>
                {opens ? t("Open") : t("Start")}
              </span>
            </button>
            {latest && !blocked ? (
              <button
                type="button"
                className={styles.rowButton}
                disabled={creating}
                aria-label={
                  opens
                    ? t("Start a new session in {value0}", {
                        value0: workspace.name,
                      })
                    : t("Open {value0}", { value0: latest.title })
                }
                onClick={opens ? start : open}
              >
                {opens ? t("New") : t("Open")}
              </button>
            ) : null}
            {onRemove && !selected ? (
              <button
                type="button"
                className={styles.removeButton}
                disabled={creating}
                aria-label={t("Remove {name} from recent workspaces", {
                  name: workspace.name,
                })}
                title={t(
                  "Remove from recent workspaces. Its sessions stay on the server.",
                )}
                onClick={(event) => {
                  const list = event.currentTarget.closest("ul");
                  onRemove(workspace);
                  // The next row moves up into this place; keep focus there.
                  requestAnimationFrame(() => {
                    const rows = list?.querySelectorAll<HTMLButtonElement>(
                      `li > button.${styles.workspace}:not(:disabled)`,
                    );
                    (rows?.[Math.min(index, rows.length - 1)] ?? null)?.focus();
                  });
                }}
              >
                <CloseIcon size={14} />
              </button>
            ) : null}
          </li>
        );
      })}
    </>
  );
}

/** The Code home's list: the same rows under their own heading. */
export function RecentWorkspaceList(
  props: Omit<Parameters<typeof RecentWorkspaceRows>[0], "primary">,
) {
  const t = useUiText();
  const headingId = useId();
  return (
    <section className={styles.recentSection} aria-labelledby={headingId}>
      <h2 id={headingId}>{t("Recent workspaces")}</h2>
      <ul className={styles.workspaceList}>
        <RecentWorkspaceRows {...props} primary="open" />
      </ul>
    </section>
  );
}

/**
 * Asks the server once per path shown whether the folder still lists. Only a
 * typed refusal marks a row; a failed or unknown answer leaves it usable, and
 * opening it reports the server's own error.
 */
function useUnavailableFolders(
  browse: WorkspaceBrowseAdapter | null,
  paths: readonly string[],
): ReadonlyMap<string, Unavailable> {
  const [found, setFound] = useState<ReadonlyMap<string, Unavailable>>(
    () => new Map(),
  );
  // The set, not the order: rows re-sort as sessions finish.
  const key = [...paths].sort().join("\n");
  useEffect(() => {
    if (!browse || !key) return;
    let live = true;
    for (const path of key.split("\n")) {
      void browse.list(path).then((outcome) => {
        const reason =
          outcome.status === "ok" ? undefined : unavailable(outcome.failure);
        if (!live) return;
        setFound((current) => {
          if (current.get(path) === reason) return current;
          const next = new Map(current);
          if (reason) next.set(path, reason);
          else next.delete(path);
          return next;
        });
      });
    }
    return () => {
      live = false;
    };
  }, [browse, key]);
  return found;
}

function unavailable(failure: string): Unavailable | undefined {
  switch (failure) {
    case "workspace_list_not_found":
    case "workspace_list_invalid_path":
      return "missing";
    case "workspace_list_not_a_directory":
      return "not-folder";
    case "workspace_list_permission_denied":
      return "denied";
    case "workspace_list_root_escape":
      return "outside";
    default:
      return undefined;
  }
}

function usedAgo(at: number, now: number, t: UiText): string {
  const elapsed = Math.max(0, now - at);
  if (elapsed < 60_000) return t("just now");
  if (elapsed < 3_600_000)
    return t("{count} min ago", { count: Math.floor(elapsed / 60_000) });
  if (elapsed < 86_400_000)
    return t("{count} hr ago", { count: Math.floor(elapsed / 3_600_000) });
  if (elapsed < 30 * 86_400_000)
    return t("{count} days ago", { count: Math.floor(elapsed / 86_400_000) });
  return new Date(at).toLocaleDateString();
}
