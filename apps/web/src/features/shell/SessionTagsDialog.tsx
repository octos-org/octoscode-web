import {
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { CloseButton } from "../../ui/CloseButton.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_SESSION,
  normalizeTagLabel,
} from "./session-organization.ts";
import styles from "./SessionTagsDialog.module.css";

const isComposing = (event: ReactKeyboardEvent) =>
  event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229;

export interface SessionTagsDialogProps {
  title: string;
  tags: readonly string[];
  availableTags: readonly string[];
  onAddTag: (tag: string) => void;
  onRenameTag: (oldTag: string, newTag: string) => void;
  onRemoveTag: (tag: string) => void;
  onClose: () => void;
}

/**
 * N91: Manage browser-local tags for one session (add, rename, remove).
 * Tags live only in browser preferences and never alter Core session data.
 */
export function SessionTagsDialog({
  title,
  tags,
  availableTags,
  onAddTag,
  onRenameTag,
  onRemoveTag,
  onClose,
}: SessionTagsDialogProps) {
  const t = useUiText();
  const titleId = useId();
  const descriptionId = useId();
  const addInputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [notice, setNotice] = useState("");

  const lowerAssigned = new Set(tags.map((tag) => tag.toLocaleLowerCase()));
  const suggestions = availableTags.filter(
    (tag) => !lowerAssigned.has(tag.toLocaleLowerCase()),
  );
  const atLimit = tags.length >= MAX_TAGS_PER_SESSION;

  const submitAdd = (raw: string) => {
    const label = normalizeTagLabel(raw);
    if (!label) {
      setNotice(t("Enter a tag name."));
      return;
    }
    if (lowerAssigned.has(label.toLocaleLowerCase())) {
      setNotice(t("Tag “{tag}” is already on this session.", { tag: label }));
      return;
    }
    if (atLimit) {
      setNotice(
        t("A session can have up to {count} tags.", {
          count: MAX_TAGS_PER_SESSION,
        }),
      );
      return;
    }
    onAddTag(label);
    setDraft("");
    setNotice(t("Added tag “{tag}”.", { tag: label }));
    addInputRef.current?.focus();
  };

  const commitEdit = (oldTag: string) => {
    const next = normalizeTagLabel(editDraft);
    if (!next) {
      setNotice(t("Enter a tag name."));
      return;
    }
    if (next !== oldTag) {
      onRenameTag(oldTag, next);
      setNotice(t("Renamed tag to “{tag}”.", { tag: next }));
    }
    setEditingTag(null);
    setEditDraft("");
  };

  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.dialog!}
      labelledBy={titleId}
      describedBy={descriptionId}
      initialFocusRef={addInputRef}
      closeOnBackdrop
      onEscape={onClose}
    >
      <header className={styles.header}>
        <h2 id={titleId}>{t("Manage tags")}</h2>
        <CloseButton label={t("Close tags")} onClick={onClose} />
      </header>
      <p id={descriptionId} className={styles.description}>
        {t("Tags for “{title}” are saved only in this browser.", { title })}
      </p>

      <form
        className={styles.addRow}
        onSubmit={(event) => {
          event.preventDefault();
          submitAdd(draft);
        }}
      >
        <input
          ref={addInputRef}
          type="text"
          className={styles.input}
          aria-label={t("New tag name")}
          placeholder={t("Add tag…")}
          maxLength={MAX_TAG_LENGTH}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            if (notice) setNotice("");
          }}
        />
        <button type="submit" className={styles.addButton} disabled={atLimit}>
          {t("Add")}
        </button>
      </form>

      {tags.length > 0 ? (
        <ul className={styles.tagList} aria-label={t("Session tags")}>
          {tags.map((tag) => {
            const isEditing = editingTag === tag;
            return (
              <li key={tag} className={styles.tagItem}>
                {isEditing ? (
                  <div
                    className={styles.editRow}
                    onKeyDown={(event) => {
                      if (event.key !== "Escape" || isComposing(event)) return;
                      event.preventDefault();
                      event.stopPropagation();
                      setEditingTag(null);
                      setEditDraft("");
                    }}
                  >
                    <input
                      type="text"
                      className={styles.editInput}
                      aria-label={t("Edit tag {tag}", { tag })}
                      maxLength={MAX_TAG_LENGTH}
                      autoFocus
                      value={editDraft}
                      onChange={(event) => setEditDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (isComposing(event)) return;
                        if (event.key === "Enter") {
                          event.preventDefault();
                          commitEdit(tag);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className={styles.smallButton}
                      onClick={() => commitEdit(tag)}
                    >
                      {t("Save")}
                    </button>
                    <button
                      type="button"
                      className={styles.smallButton}
                      onClick={() => {
                        setEditingTag(null);
                        setEditDraft("");
                      }}
                    >
                      {t("Cancel")}
                    </button>
                  </div>
                ) : (
                  <>
                    <span className={styles.tagLabel}>{tag}</span>
                    <div className={styles.tagItemActions}>
                      <button
                        type="button"
                        className={styles.smallButton}
                        aria-label={t("Edit tag {tag}", { tag })}
                        onClick={() => {
                          setEditingTag(tag);
                          setEditDraft(tag);
                          setNotice("");
                        }}
                      >
                        {t("Edit")}
                      </button>
                      <button
                        type="button"
                        className={`${styles.smallButton} ${styles.dangerButton}`}
                        aria-label={t("Remove tag {tag}", { tag })}
                        onClick={() => {
                          onRemoveTag(tag);
                          setNotice(t("Removed tag “{tag}”.", { tag }));
                        }}
                      >
                        {t("Remove")}
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={styles.empty}>{t("No tags on this session yet.")}</p>
      )}

      {suggestions.length > 0 && !atLimit ? (
        <div className={styles.suggestions}>
          <span className={styles.suggestionsLabel}>{t("Existing tags")}</span>
          <div className={styles.suggestionChips}>
            {suggestions.map((tag) => (
              <button
                key={tag}
                type="button"
                className={styles.suggestionChip}
                aria-label={t("Add existing tag {tag}", { tag })}
                onClick={() => submitAdd(tag)}
              >
                <span aria-hidden="true">+ </span>
                {tag}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <p role="status" className={styles.status}>
        {notice}
      </p>

      <footer className={styles.footer}>
        <button type="button" className={styles.doneButton} onClick={onClose}>
          {t("Close")}
        </button>
      </footer>
    </ModalSurface>
  );
}
