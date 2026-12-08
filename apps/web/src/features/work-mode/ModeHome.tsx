import {
  useState,
  type DragEvent as ReactDragEvent,
  type ReactNode,
} from "react";
import type { WorkMode } from "@octos-org/octoscode-client/protocol";
import { useUiLanguage, useUiText } from "../preferences/ui-text.tsx";
import { WORK_MODE_NAMES } from "./work-mode.ts";
import { MenuIcon } from "../../ui/ShellIcons.tsx";
import styles from "./ModeHome.module.css";

interface ModeHomeProps {
  mode: WorkMode;
  /** Chats the list shows. */
  chatCount: number;
  compact: boolean;
  sidebarOpen: boolean;
  onOpenSessions: () => void;
  /** New session in Code, New chat in Chat. */
  newSessionAvailable: boolean;
  onNewSession: () => void;
  /** Drop files onto the empty home surface to start a conversation with them. */
  onDropFiles?: ((files: readonly File[]) => void) | undefined;
  /** Why starting one just failed. */
  notice?: string | null | undefined;
  navigationTriggerClassName: string;
  /** Examples under the button; picking one starts with it filled in. */
  templates?: ReactNode;
  activity?: ReactNode;
  /** N83: Code's recent workspaces, one click from their newest session. */
  recents?: ReactNode;
  sample?: ReactNode;
}

/**
 * What a mode shows when it has no Session of its own selected. The Session
 * that was open stays open behind it, untouched, for the other mode.
 */
export function ModeHome({
  mode,
  chatCount,
  compact,
  sidebarOpen,
  onOpenSessions,
  newSessionAvailable,
  onNewSession,
  onDropFiles,
  notice,
  navigationTriggerClassName,
  templates,
  activity,
  recents,
  sample,
}: ModeHomeProps) {
  const t = useUiText();
  const title = WORK_MODE_NAMES[useUiLanguage()][mode];
  const [dropping, setDropping] = useState(false);
  return (
    <div
      className={`conversation ${styles.pane}`}
      data-dropping={dropping ? "true" : undefined}
      {...(onDropFiles
        ? {
            onDragOver: (event: ReactDragEvent) => {
              if (!event.dataTransfer.types.includes("Files")) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
              setDropping(true);
            },
            onDragLeave: (event: ReactDragEvent) => {
              if (
                !event.currentTarget.contains(
                  event.relatedTarget as Node | null,
                )
              )
                setDropping(false);
            },
            onDrop: (event: ReactDragEvent) => {
              setDropping(false);
              if (!event.dataTransfer.files.length) return;
              event.preventDefault();
              onDropFiles([...event.dataTransfer.files]);
            },
          }
        : {})}
    >
      <header className="conversation-header">
        {compact ? (
          <button
            type="button"
            className={navigationTriggerClassName}
            aria-label={t("Open sessions")}
            aria-haspopup="dialog"
            aria-expanded={sidebarOpen}
            onClick={onOpenSessions}
          >
            <MenuIcon size={20} />
          </button>
        ) : null}
      </header>
      <section
        className={styles.body}
        data-templates={templates ? "" : undefined}
        aria-labelledby="mode-home-title"
      >
        <h1 id="mode-home-title">{title}</h1>
        <p>
          {mode === "code"
            ? t("Choose a session from the list, or start a new one.")
            : !newSessionAvailable
              ? chatCount > 0
                ? t("Choose a chat from the list.")
                : t("No chats yet.")
              : chatCount > 0
                ? t("Choose a chat from the list, or start a new one.")
                : t("No chats yet. Start one to draft, summarize or plan.")}
        </p>
        {notice ? <p role="alert">{notice}</p> : null}
        {newSessionAvailable ? (
          <button type="button" onClick={onNewSession}>
            {mode === "chat" ? t("New chat") : t("New session")}
          </button>
        ) : null}
        {recents}
        {activity}
        {sample}
        {templates}
      </section>
    </div>
  );
}
