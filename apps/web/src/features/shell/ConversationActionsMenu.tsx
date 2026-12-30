import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useOutsideDismiss } from "../product-controls/SessionControlBar.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { CopyConversationButton } from "../transcript-export/CopyConversationButton.tsx";
import type { ConversationCopySource } from "../transcript-export/copy-conversation.ts";
import { MoreIcon } from "../../ui/ShellIcons.tsx";
import { PhoneHandoffDialog } from "../remote/PhoneHandoffDialog.tsx";
import styles from "./ConversationActionsMenu.module.css";

import type { ShareDialogSource } from "../public-share/ShareDialog.tsx";

const ShareDialog = lazy(() => import("../public-share/ShareDialog.tsx"));

const ConversationExportDialog = lazy(
  () => import("../transcript-export/ConversationExportDialog.tsx"),
);

interface ConversationActionsMenuProps {
  exportTitle: string;
  shareSource?: ShareDialogSource | undefined;
  copySource?: ConversationCopySource | undefined;
  /** Open the conversation fork dialog from a touch-reachable menu. */
  onForkConversation?: (() => void) | undefined;
  /** Offered on phones: switch to the remote-control overview. */
  onOpenRemote?: (() => void) | undefined;
  /** Open the shared Help dialog; offered on phones from the header menu. */
  onOpenHelp?: (() => void) | undefined;
  phoneHandoff?: { endpoint: string; folders: readonly string[] } | undefined;
  onViewRememberedApprovals?: (() => void) | undefined;
  /** A new count opens the export dialog (What's new, N74). */
  exportRequest?: number;
  triggerClassName: string;
}

/** Secondary conversation actions leave the header's primary space to Panel. */
export function ConversationActionsMenu({
  copySource,
  shareSource,
  onForkConversation,
  exportTitle,
  onOpenRemote,
  onOpenHelp,
  onViewRememberedApprovals,
  exportRequest = 0,
  phoneHandoff,
  triggerClassName,
}: ConversationActionsMenuProps) {
  const t = useUiText();
  const [open, setOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const printHost = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  // Requests made before this mount (a remount per Session) stay handled.
  const [exportHandled, setExportHandled] = useState(exportRequest);
  if (exportHandled !== exportRequest) {
    setExportHandled(exportRequest);
    if (copySource) setExportOpen(true);
  }
  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) queueMicrotask(() => triggerRef.current?.focus());
  };
  useOutsideDismiss(open, rootRef, () => close());

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (handoffOpen || exportOpen || shareOpen) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key === "Tab" && open) close();
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (!open) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }
    event.preventDefault();
    const items = [
      ...(menuRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? []),
    ];
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const direction = event.key === "ArrowDown" ? 1 : -1;
    const next =
      current < 0
        ? direction > 0
          ? 0
          : items.length - 1
        : (current + direction + items.length) % items.length;
    items[next]?.focus();
  };

  if (
    !shareSource &&
    !copySource &&
    !onForkConversation &&
    !onOpenRemote &&
    !phoneHandoff &&
    !onViewRememberedApprovals
  )
    return null;
  return (
    <div ref={rootRef} className={styles.root} onKeyDown={onKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClassName}
        aria-label={t("More actions")}
        data-tip={t("More actions")}
        data-tip-side="bottom"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreIcon size={20} />
      </button>
      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          className={styles.menu}
          role="menu"
          aria-label={t("Conversation actions")}
        >
          {copySource ? (
            <CopyConversationButton
              key={copySource.sessionId}
              source={copySource}
              className={styles.menuItem ?? ""}
              role="menuitem"
            />
          ) : null}
          {copySource ? (
            <button
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                close();
                triggerRef.current?.focus();
                setExportOpen(true);
              }}
            >
              {t("Export conversation…")}
            </button>
          ) : null}
          {shareSource && (
            <button
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                close();
                triggerRef.current?.focus();
                setShareOpen(true);
              }}
            >
              {t("Read-only sharing")}
            </button>
          )}
          {onForkConversation ? (
            <button
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                close();
                triggerRef.current?.focus();
                onForkConversation();
              }}
            >
              {t("Fork conversation…")}
            </button>
          ) : null}
          {onViewRememberedApprovals ? (
            <button
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                close();
                triggerRef.current?.focus();
                onViewRememberedApprovals();
              }}
            >
              {t("Remembered approvals")}
            </button>
          ) : null}
          {phoneHandoff ? (
            <button
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                close();
                setHandoffOpen(true);
              }}
            >
              {t("Continue on phone")}
            </button>
          ) : null}
          {onOpenHelp ? (
            <button
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                // Focus the trigger before the Help dialog captures its opener,
                // so closing Help returns to the menu the item came from.
                close();
                triggerRef.current?.focus();
                onOpenHelp();
              }}
            >
              {t("Help")}
            </button>
          ) : null}
          {onOpenRemote ? (
            <button
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                close();
                onOpenRemote();
              }}
            >
              {t("Remote control")}
            </button>
          ) : null}
        </div>
      ) : null}
      <div ref={printHost} hidden />
      {shareOpen && shareSource && (
        <Suspense fallback={null}>
          <ShareDialog
            source={shareSource}
            onClose={() => setShareOpen(false)}
          />
        </Suspense>
      )}
      {exportOpen && copySource ? (
        <Suspense fallback={null}>
          <ConversationExportDialog
            source={copySource}
            printHost={printHost}
            title={exportTitle}
            onClose={() => setExportOpen(false)}
          />
        </Suspense>
      ) : null}
      {handoffOpen && phoneHandoff ? (
        <PhoneHandoffDialog
          {...phoneHandoff}
          onClose={() => {
            setHandoffOpen(false);
            triggerRef.current?.focus();
          }}
        />
      ) : null}
    </div>
  );
}
