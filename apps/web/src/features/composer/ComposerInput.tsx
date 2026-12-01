import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { usePreferences } from "../preferences/preferences.tsx";
import { useUiLanguage, useUiText } from "../preferences/ui-text.tsx";
import {
  PEER_READONLY_HINT,
  peerReadonlySlug,
  type PeerReadonlyRow,
} from "./peer-readonly.ts";
import { clearVimPending, reduceVimEdit, resetVimMode } from "./vim-edit.ts";
import { PhoneDictation } from "./PhoneDictation.tsx";
import {
  useFileMentions,
  WorkspaceReferencePicker,
  type MentionTree,
} from "./use-file-mentions.tsx";
import styles from "./ComposerInput.module.css";

interface ComposerInputProps {
  recordKey: string;
  phoneDictation?: boolean;
  fileTree?: MentionTree | null;
  attachmentNotice?: { text: string; officeName?: string | undefined } | null;
  /**
   * The captured parent keeps a handle on the textarea so it can return the
   * keyboard to the composer (session attach, a takeover dialog closing). The
   * composer still owns the element; this only mirrors it outward.
   */
  inputRef?: RefObject<HTMLTextAreaElement | null> | undefined;
  /**
   * A takeover (approval / question) replaces the composer rather than
   * overlaying it, so finishing one REMOUNTS this component. Claiming the
   * keyboard on mount is what hands the operator straight back to their draft
   * instead of dropping focus on <body>.
   */
  focusOnMount?: boolean | undefined;
  value: string;
  disabled: boolean;
  placeholder: string;
  /**
   * Peer roster rows for the Session being viewed (audit row 7). When
   * `peerSessionId` is one of these peer identities the composer refuses plain
   * prompts: a dim status row names the peer and the textarea is disabled.
   */
  peerRoster?: readonly PeerReadonlyRow[] | undefined;
  peerSessionId?: string | null | undefined;
  onReturnToMaster?: (() => void) | undefined;
  /**
   * Honest refusal to send (T-0359): on the phone remote, a session the
   * server cannot run or that is read-only replaces the textarea with this
   * reason instead of inviting a prompt that would fail or silently no-op.
   * Already translated by the caller; peer read-only takes precedence.
   */
  sendBlockedReason?: string | null | undefined;
  paletteId: string;
  commandCount: number;
  selectedCommandId: string | undefined;
  onChange(value: string): void;
  onCommandMove(delta: number): void;
  onCommandDismiss(): void;
  onSubmit(): void;
  onQueue?(): void;
  onSendPendingNow?(): void;
  onInterrupt(): void;
}

/** Cold, browser-only editing. The captured parent still owns all admission. */
export function ComposerInput(props: ComposerInputProps) {
  const { vimMode } = usePreferences();
  const t = useUiText();
  const language = useUiLanguage();
  // Audit row 7: a focused peer is a read-only watch surface. Exact identity-set
  // membership (never a `peer-` topic prefix), matching the TUI predicate.
  const readOnlyPeerSlug = peerReadonlySlug(
    props.peerRoster ?? [],
    props.peerSessionId ?? null,
  );
  const commandMode =
    props.commandCount > 0 || props.value.trimStart().startsWith("/");
  const textarea = useRef<HTMLTextAreaElement>(null);
  // a11y review 0800 §1: unmounting a FOCUSED textarea drops focus to <body>.
  // Keep a legal landing (the status row) and the intent to use it — focus is
  // only moved on the read-only EDGE, so an unfocused composer is never stolen.
  const statusRow = useRef<HTMLDivElement>(null);
  const focusedAtFlip = useRef(false);
  const peerReadOnly = useRef(false);
  const mode = useRef({
    ...resetVimMode(),
    enabled: vimMode,
    recordKey: props.recordKey,
  });
  const [, renderMode] = useState(0);
  const selection = useRef<{
    recordKey: string;
    text: string;
    start: number;
    end: number;
    direction: "forward" | "backward" | "none";
  } | null>(null);
  const mentionTree =
    props.disabled ||
    readOnlyPeerSlug !== null ||
    props.sendBlockedReason ||
    commandMode ||
    (vimMode && mode.current.mode !== "insert")
      ? null
      : (props.fileTree ?? null);
  const replace = (text: string, caret: number) => {
    selection.current = {
      recordKey: props.recordKey,
      text,
      start: caret,
      end: caret,
      direction: "none",
    };
    textarea.current?.focus();
    props.onChange(text);
  };
  const mentions = useFileMentions(mentionTree, props.value, replace);
  // Reconcile before rendering/handling keys, not in a delayed effect after a
  // newly selected record could inherit the previous record's operator.
  if (mode.current.enabled !== vimMode) {
    mode.current = {
      ...resetVimMode(),
      enabled: vimMode,
      recordKey: props.recordKey,
    };
  } else if (mode.current.recordKey !== props.recordKey) {
    mode.current = {
      ...mode.current,
      ...clearVimPending(mode.current),
      recordKey: props.recordKey,
    };
    selection.current = null;
  }
  useLayoutEffect(() => {
    if (!props.focusOnMount) return;
    const frame = requestAnimationFrame(() => textarea.current?.focus());
    return () => cancelAnimationFrame(frame);
    // Mount only: a later render must never steal the keyboard back.
  }, []);
  useLayoutEffect(() => {
    const caret = selection.current;
    const target = textarea.current;
    selection.current = null;
    if (
      caret &&
      target &&
      document.activeElement === target &&
      caret.recordKey === props.recordKey &&
      caret.text === props.value
    ) {
      target.setSelectionRange(caret.start, caret.end, caret.direction);
    }
  });
  // a11y review 0800 §1: when the session flips peer-readonly while the operator
  // was typing, unmounting the textarea would drop focus to <body>. Land it on
  // the status row instead — on the EDGE only (a stable read-only re-render must
  // not re-steal focus), and only if the composer's textarea actually held focus
  // at the flip. Read that while rendering the flip, like the reconcile above:
  // the browser blurs the focused textarea while React removes it, before any
  // effect runs, so by then neither `onBlur` state nor `activeElement` knows.
  // A Session switch remounts this input straight into read-only; the textarea
  // it replaces is then the one the shared `inputRef` still names.
  const peerReadOnlyNow = readOnlyPeerSlug !== null;
  if (peerReadOnlyNow && !peerReadOnly.current) {
    const node = textarea.current ?? props.inputRef?.current ?? null;
    focusedAtFlip.current =
      node !== null && node.ownerDocument.activeElement === node;
  }
  useLayoutEffect(() => {
    const was = peerReadOnly.current;
    const focused = focusedAtFlip.current;
    peerReadOnly.current = peerReadOnlyNow;
    focusedAtFlip.current = false;
    if (peerReadOnlyNow && !was && focused) statusRow.current?.focus();
  }, [peerReadOnlyNow]);
  const notice = props.attachmentNotice && (
    <p className="field-note" role="status">
      {props.attachmentNotice.text}
    </p>
  );
  if (readOnlyPeerSlug !== null) {
    return (
      <>
        {notice}
        <div
          ref={statusRow}
          role="status"
          tabIndex={-1}
          className={styles.peerReadonly}
        >
          <span>{t(PEER_READONLY_HINT, { slug: readOnlyPeerSlug })}</span>
          {props.onReturnToMaster ? (
            <button
              type="button"
              className={styles.returnToMaster}
              onClick={props.onReturnToMaster}
            >
              {t("Return to master")}
            </button>
          ) : null}
        </div>
      </>
    );
  }
  if (props.sendBlockedReason) {
    return (
      <>
        {notice}
        <div role="status" tabIndex={-1} className={styles.peerReadonly}>
          <span>{props.sendBlockedReason}</span>
        </div>
      </>
    );
  }
  return (
    <>
      {notice}
      {mentionTree &&
        props.attachmentNotice?.officeName &&
        !props.value.trimStart().startsWith("!") && (
          <WorkspaceReferencePicker
            key={props.attachmentNotice.officeName}
            tree={mentionTree}
            fileName={props.attachmentNotice.officeName}
            onCancel={() => textarea.current?.focus()}
            onPick={(reference) => {
              const text =
                props.value +
                (props.value && !/\s$/.test(props.value) ? " " : "") +
                reference +
                " ";
              replace(text, text.length);
            }}
          />
        )}
      {mentions.menu}
      <textarea
        ref={(node) => {
          textarea.current = node;
          if (props.inputRef) props.inputRef.current = node;
        }}
        value={props.value}
        disabled={props.disabled || readOnlyPeerSlug !== null}
        placeholder={props.placeholder}
        aria-label={t("Message Octos")}
        data-vim-mode={vimMode ? mode.current.mode : "off"}
        onChange={(event) => {
          mentions.update(event.currentTarget);
          props.onChange(event.currentTarget.value);
        }}
        onSelect={(event) => mentions.update(event.currentTarget)}
        onBlur={() => {
          mentions.dismiss();
          mode.current = {
            ...mode.current,
            ...clearVimPending(mode.current),
          };
          selection.current = null;
        }}
        onKeyDown={(event) => {
          if (
            event.defaultPrevented ||
            document.activeElement !== event.currentTarget
          )
            return;
          // Native IME owns commit/cancel, including Safari's composing keyCode.
          if (event.nativeEvent.isComposing || event.keyCode === 229) {
            mode.current = {
              ...mode.current,
              ...clearVimPending(mode.current),
            };
            return;
          }
          if (mentions.keyDown(event)) return;
          if (
            props.commandCount &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey &&
            ["ArrowDown", "ArrowUp", "Escape"].includes(event.key)
          ) {
            event.preventDefault();
            mode.current = {
              ...mode.current,
              ...clearVimPending(mode.current),
            };
            if (event.key === "Escape") props.onCommandDismiss();
            else props.onCommandMove(event.key === "ArrowDown" ? 1 : -1);
            return;
          }
          const target = event.currentTarget;
          if (
            !props.commandCount &&
            !event.repeat &&
            !event.metaKey &&
            !event.altKey &&
            !event.shiftKey
          ) {
            if (
              event.ctrlKey &&
              event.key.toLowerCase() === "x" &&
              target.selectionStart === target.selectionEnd &&
              props.onSendPendingNow
            ) {
              event.preventDefault();
              props.onSendPendingNow();
              return;
            }
            if (
              !event.ctrlKey &&
              event.key === "Tab" &&
              props.value.trim() &&
              props.onQueue
            ) {
              event.preventDefault();
              props.onQueue();
              return;
            }
          }

          const edit = reduceVimEdit(
            {
              ...mode.current,
              text: props.value,
              selectionStart: target.selectionStart,
              selectionEnd: target.selectionEnd,
              selectionDirection: target.selectionDirection,
            },
            event,
          );
          if (
            edit.mode !== mode.current.mode ||
            edit.pending !== mode.current.pending
          )
            renderMode((n) => n + 1);
          mode.current = {
            ...mode.current,
            mode: edit.mode,
            pending: edit.pending,
          };
          if (edit.consumed) {
            event.preventDefault();
            selection.current = {
              recordKey: props.recordKey,
              text: edit.text,
              start: edit.selectionStart,
              end: edit.selectionEnd,
              direction: edit.selectionDirection,
            };
            props.onChange(edit.text);
            // Pure motions may leave the controlled text unchanged.
            target.setSelectionRange(
              edit.selectionStart,
              edit.selectionEnd,
              edit.selectionDirection,
            );
            renderMode((n) => n + 1);
            return;
          }
          if (
            (event.key === "Enter" && event.altKey) ||
            (event.key.toLowerCase() === "j" && event.ctrlKey)
          ) {
            event.preventDefault();
            const start = target.selectionStart;
            const next = `${props.value.slice(0, start)}\n${props.value.slice(target.selectionEnd)}`;
            selection.current = {
              recordKey: props.recordKey,
              text: next,
              start: start + 1,
              end: start + 1,
              direction: "none",
            };
            props.onChange(next);
          } else if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.ctrlKey &&
            !event.metaKey
          ) {
            event.preventDefault();
            props.onSubmit();
          } else if (
            event.key === "Escape" &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey
          ) {
            event.preventDefault();
            props.onInterrupt();
          }
        }}
        aria-autocomplete={commandMode || mentions.active ? "list" : undefined}
        aria-haspopup={commandMode || mentions.active ? "listbox" : undefined}
        aria-controls={
          mentions.active
            ? mentions.listId
            : props.commandCount > 0
              ? props.paletteId
              : undefined
        }
        aria-activedescendant={mentions.selectedId ?? props.selectedCommandId}
        rows={3}
      />
      {props.phoneDictation && !props.disabled && (
        <PhoneDictation
          key={JSON.stringify([props.recordKey, language])}
          language={language === "zh" ? "zh-CN" : "en-US"}
          onText={(text) => {
            const draft = textarea.current?.value;
            if (draft !== undefined)
              props.onChange(
                draft + (draft && !/\s$/.test(draft) ? "\n" : "") + text,
              );
          }}
        />
      )}
      {vimMode && readOnlyPeerSlug === null ? (
        <small className="field-note" aria-live="polite">
          {t(mode.current.mode === "insert" ? "Vim · Insert" : "Vim · Normal")}
        </small>
      ) : null}
    </>
  );
}
