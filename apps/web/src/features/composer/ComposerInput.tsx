import {
  lazy,
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import type { InstalledSkill } from "@octos-org/octospace-client/skills";
import { SparkIcon } from "../../ui/Icon.tsx";
import { usePreferences } from "../preferences/preferences.tsx";
import { useUiLanguage, useUiText } from "../preferences/ui-text.tsx";
import {
  extractMentionedSkills,
  removeMentionedSkill,
} from "../skills/draft.ts";
import { clearVimPending, reduceVimEdit, resetVimMode } from "./vim-edit.ts";
import { isDotWindow } from "../connection/dot.ts";
import { PhoneDictation } from "./PhoneDictation.tsx";
import {
  useFileMentions,
  WorkspaceReferencePicker,
  type MentionTree,
} from "./use-file-mentions.tsx";
import styles from "./ComposerInput.module.css";

const VoiceInputBar = lazy(() =>
  import("./VoiceInputBar.tsx").then((m) => ({ default: m.VoiceInputBar })),
);

interface ComposerInputProps {
  recordKey: string;
  phoneDictation?: boolean;
  fileTree?: MentionTree | null;
  skills?: readonly InstalledSkill[] | undefined;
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
  /** Contextual follow-up research prompt shown as ghost placeholder; Tab accepts it. */
  followUpSuggestion?: string | null | undefined;
  onDismissFollowUp?: (() => void) | undefined;
  /**
   * Honest refusal to send (T-0359): on the phone remote, a session the
   * server cannot run or that is read-only replaces the textarea with this
   * reason instead of inviting a prompt that would fail or silently no-op.
   * Already translated by the caller.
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
  onTranscribeAudio?:
    | ((audio: Blob, filename: string, language: string) => Promise<string>)
    | undefined;
}

/** Cold, browser-only editing. The captured parent still owns all admission. */
export function ComposerInput(props: ComposerInputProps) {
  const { vimMode } = usePreferences();
  const t = useUiText();
  const language = useUiLanguage();
  const commandMode =
    props.commandCount > 0 || props.value.trimStart().startsWith("/");
  const textarea = useRef<HTMLTextAreaElement>(null);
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
  const mentionsBlocked =
    props.disabled ||
    Boolean(props.sendBlockedReason) ||
    commandMode ||
    (vimMode && mode.current.mode !== "insert");
  const mentionTree = mentionsBlocked ? null : (props.fileTree ?? null);
  const mentionSkills = mentionsBlocked ? null : (props.skills ?? null);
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
  const mentions = useFileMentions(
    mentionTree,
    mentionSkills,
    props.value,
    replace,
  );
  const installedSkillNames = new Set(
    (props.skills ?? []).map((s) => s.name),
  );
  const mentionedSkills = extractMentionedSkills(
    props.value,
    installedSkillNames,
  );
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
  const notice = props.attachmentNotice && (
    <p className="field-note" role="status">
      {props.attachmentNotice.text}
    </p>
  );
  const activeFollowUp =
    !props.value &&
    !props.disabled &&
    !props.sendBlockedReason &&
    !commandMode &&
    props.followUpSuggestion?.trim()
      ? props.followUpSuggestion.trim()
      : null;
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
      {mentionedSkills.length > 0 ? (
        <div
          className={styles.mentionedSkillsBar}
          aria-label={t("Mentioned skills")}
        >
          <span className={styles.mentionedSkillsLabel}>
            {t("Active skills")}
          </span>
          {mentionedSkills.map((skillName) => {
            const desc = (props.skills ?? []).find(
              (s) => s.name === skillName,
            )?.description;
            return (
              <span
                key={skillName}
                className={styles.mentionedSkillPill}
                title={desc ?? skillName}
              >
                <SparkIcon size={12} />
                <span>{skillName}</span>
                <button
                  type="button"
                  aria-label={t("Remove {name}", { name: skillName })}
                  onClick={() => {
                    const next = removeMentionedSkill(props.value, skillName);
                    replace(next, next.length);
                  }}
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      ) : null}
      <div className={styles.editor}>
        <textarea
          ref={(node) => {
            textarea.current = node;
            if (props.inputRef) props.inputRef.current = node;
          }}
          value={props.value}
          disabled={props.disabled}
          placeholder={activeFollowUp ?? props.placeholder}
          aria-label={isDotWindow ? t("Message Octo") : t("Message Octos")}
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
              activeFollowUp &&
              !event.repeat &&
              !event.ctrlKey &&
              !event.metaKey &&
              !event.altKey &&
              !event.shiftKey
            ) {
              if (event.key === "Tab") {
                event.preventDefault();
                if (vimMode && mode.current.mode !== "insert") {
                  mode.current = {
                    ...mode.current,
                    mode: "insert",
                    pending: null,
                  };
                  renderMode((n) => n + 1);
                }
                replace(activeFollowUp, activeFollowUp.length);
                return;
              }
              if (event.key === "Escape") {
                event.preventDefault();
                props.onDismissFollowUp?.();
                return;
              }
            }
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
          aria-autocomplete={
            commandMode || mentions.active ? "list" : undefined
          }
          aria-haspopup={commandMode || mentions.active ? "listbox" : undefined}
          aria-controls={
            mentions.active
              ? mentions.listId
              : props.commandCount > 0
                ? props.paletteId
                : undefined
          }
          aria-activedescendant={mentions.selectedId ?? props.selectedCommandId}
          rows={1}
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
      </div>
      {activeFollowUp ? (
        <div className={styles.followUpHint}>
          <button
            type="button"
            className={styles.followUpChip}
            onClick={() => replace(activeFollowUp, activeFollowUp.length)}
          >
            <kbd>Tab</kbd>
            <span>{t("Use follow-up suggestion")}</span>
          </button>
        </div>
      ) : null}
      {props.onTranscribeAudio && !props.disabled ? (
        <Suspense fallback={null}>
          <VoiceInputBar
            language={language}
            disabled={props.disabled}
            onTranscribe={props.onTranscribeAudio}
            onTranscript={(text) => {
              const draft = textarea.current?.value ?? props.value;
              props.onChange(
                draft + (draft && !/\s$/.test(draft) ? " " : "") + text,
              );
            }}
          />
        </Suspense>
      ) : null}
      {vimMode ? (
        <small className="field-note" aria-live="polite">
          {t(mode.current.mode === "insert" ? "Vim · Insert" : "Vim · Normal")}
        </small>
      ) : null}
    </>
  );
}
