import { useId, useState } from "react";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { CloseButton } from "../../ui/CloseButton.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { MY_TEMPLATE_TEXT_LIMIT, type MyTemplate } from "./my-templates.ts";
import styles from "./SaveMyTemplateDialog.module.css";

/**
 * N78: "Save as my template" from a user turn. The dialog starts from the
 * turn's prompt and lets the person edit name, prompt, materials, permission
 * and network before saving. Permission options never widen the Session's
 * current permission. Nothing is uploaded; the record stays in this browser.
 */
export interface SaveMyTemplateDialogProps {
  /** The user message this template is saved from. */
  prompt: string;
  mode: "code" | "chat";
  /** Caps the permission choices: the open Session's own mode. */
  permission: "read_only" | "workspace_write" | "full_access";
  /** Existing names, so a duplicate is rejected before saving. */
  existingNames: readonly string[];
  onSave: (draft: Omit<MyTemplate, "id" | "createdAt">) => void;
  onClose: () => void;
}

export function SaveMyTemplateDialog({
  prompt,
  mode,
  permission,
  existingNames,
  onSave,
  onClose,
}: SaveMyTemplateDialogProps) {
  const t = useUiText();
  const titleId = useId();
  const [name, setName] = useState(
    prompt.trim().slice(0, 40) || t("My template"),
  );
  const [promptText, setPromptText] = useState(prompt.trim());
  const [materials, setMaterials] = useState("");
  // Default never widens the Session's permission: read-only stays read.
  const [access, setAccess] = useState<MyTemplate["access"]>(
    mode === "chat" ? "draft" : permission === "read_only" ? "read" : "read",
  );
  const [network, setNetwork] = useState<MyTemplate["network"]>("none");
  const [error, setError] = useState<string | null>(null);

  const accessOptions =
    mode === "chat"
      ? (["draft"] as const)
      : permission === "read_only"
        ? (["read"] as const)
        : (["read", "write"] as const);

  const save = () => {
    const trimmedName = name.trim();
    const trimmedPrompt = promptText.trim();
    if (!trimmedName || !trimmedPrompt) {
      setError(t("Name and prompt are both required."));
      return;
    }
    if (
      existingNames.some(
        (other) =>
          other.toLocaleLowerCase() === trimmedName.toLocaleLowerCase(),
      )
    ) {
      setError(t("A template with this name already exists."));
      return;
    }
    onSave({
      name: trimmedName,
      prompt: trimmedPrompt.slice(0, MY_TEMPLATE_TEXT_LIMIT),
      materials: materials.trim(),
      access,
      network,
      mode,
    });
  };

  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.card!}
      labelledBy={`${titleId}-title`}
      onEscape={onClose}
      closeOnBackdrop={false}
    >
      <div className={styles.header}>
        <h2 id={`${titleId}-title`} className={styles.title}>
          {t("Save as my template")}
        </h2>
        <CloseButton label={t("Close")} onClick={onClose} />
      </div>
      <div className={styles.body}>
        <label className={styles.field}>
          <span className={styles.label}>{t("Name")}</span>
          <input
            className={styles.input}
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>{t("Prompt")}</span>
          <textarea
            className={styles.input}
            value={promptText}
            onChange={(event) => setPromptText(event.target.value)}
            rows={5}
            maxLength={MY_TEMPLATE_TEXT_LIMIT}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>
            {t("What to prepare (optional)")}
          </span>
          <textarea
            className={styles.input}
            value={materials}
            onChange={(event) => setMaterials(event.target.value)}
            rows={2}
            maxLength={500}
          />
        </label>
        <div className={styles.rowGroup}>
          <span className={styles.label}>{t("Permission")}</span>
          <div role="radiogroup" aria-label={t("Permission")}>
            {accessOptions.map((option) => (
              <label key={option} className={styles.choice}>
                <input
                  type="radio"
                  name={`${titleId}-access`}
                  checked={access === option}
                  onChange={() => setAccess(option)}
                />
                <span>
                  {option === "read"
                    ? t("Read only")
                    : option === "write"
                      ? t("Edits files")
                      : t("Draft in chat")}
                </span>
              </label>
            ))}
          </div>
        </div>
        <div className={styles.rowGroup}>
          <span className={styles.label}>{t("Web access")}</span>
          <div role="radiogroup" aria-label={t("Web access")}>
            {(["none", "ask", "sources"] as const).map((option) => (
              <label key={option} className={styles.choice}>
                <input
                  type="radio"
                  name={`${titleId}-network`}
                  checked={network === option}
                  onChange={() => setNetwork(option)}
                />
                <span>
                  {option === "none"
                    ? t("No network needed")
                    : option === "ask"
                      ? t("Ask before going online")
                      : t("Needs public links")}
                </span>
              </label>
            ))}
          </div>
        </div>
        <p className={styles.note}>
          {t(
            "Saved only in this browser for this server and your account. It is never uploaded, and it fills the message box without sending.",
          )}
        </p>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={save}>
            {t("Save template")}
          </button>
          <button type="button" className={styles.secondary} onClick={onClose}>
            {t("Cancel")}
          </button>
        </div>
      </div>
    </ModalSurface>
  );
}
