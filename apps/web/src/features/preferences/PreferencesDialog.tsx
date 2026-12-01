import { useId, useState } from "react";
import type { ThemePreference } from "../../app/use-theme.ts";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import {
  DISPLAY_THEMES,
  isDisplayTheme,
  isUiLanguage,
  isTextSize,
  isInterfaceDensity,
  isMotionPreference,
} from "./model.ts";
import { usePreferences } from "./preferences.tsx";
import { PreferencesTransferSection } from "./PreferencesTransfer.tsx";
import { useUiText } from "./ui-text.tsx";
import styles from "./PreferencesDialog.module.css";
import { CloseButton } from "../../ui/CloseButton.tsx";

const themeLabels = {
  terminal: "Terminal",
  codex: "Codex",
  claude: "Claude",
  slate: "Slate",
  solarized: "Solarized",
} as const;

/** Shared by the standalone dialog and Settings › General. */
export function BrowserPreferencesContent() {
  const preferences = usePreferences();
  const t = useUiText();
  const [saved, setSaved] = useState(false);
  return (
    <>
      <p className={styles.note}>
        {t(
          "Display settings apply immediately. Save remembers them only in this browser; no server configuration, credentials or conversations are stored.",
        )}
      </p>
      <div className={styles.fields}>
        <label>
          {t("Language")}
          <select
            data-setting="language"
            value={preferences.language}
            onChange={(event) => {
              if (isUiLanguage(event.target.value))
                preferences.setLanguage(event.target.value);
            }}
          >
            <option value="en">English</option>
            <option value="zh">简体中文</option>
          </select>
        </label>
        <label>
          {t("Theme")}
          <select
            data-setting="theme"
            value={preferences.theme}
            onChange={(event) => {
              if (isDisplayTheme(event.target.value))
                preferences.setTheme(event.target.value);
            }}
          >
            {DISPLAY_THEMES.map((theme) => (
              <option key={theme} value={theme}>
                {t(themeLabels[theme])}
              </option>
            ))}
          </select>
        </label>
        <p className={styles.note}>
          {t(
            "Terminal follows your browser’s light or dark appearance. Named palettes also update code highlighting.",
          )}
        </p>
        <label>
          {t("Text size")}
          <select
            data-setting="text-size"
            value={preferences.textSize}
            onChange={(event) => {
              if (isTextSize(event.target.value))
                preferences.setTextSize(event.target.value);
            }}
          >
            <option value="small">{t("Small")}</option>
            <option value="medium">{t("Medium")}</option>
            <option value="large">{t("Large")}</option>
            <option value="extra-large">{t("Extra large")}</option>
          </select>
        </label>
        <label>
          {t("Interface density")}
          <select
            data-setting="density"
            value={preferences.density}
            onChange={(event) => {
              if (isInterfaceDensity(event.target.value))
                preferences.setDensity(event.target.value);
            }}
          >
            <option value="comfortable">{t("Comfortable")}</option>
            <option value="compact">{t("Compact")}</option>
          </select>
        </label>
        <label>
          {t("Interface animations")}
          <select
            data-setting="motion"
            value={preferences.motion}
            onChange={(event) => {
              if (isMotionPreference(event.target.value))
                preferences.setMotion(event.target.value);
            }}
          >
            <option value="system">{t("Follow system")}</option>
            <option value="reduce">{t("Off (reduce motion)")}</option>
          </select>
        </label>
        <p className={styles.note}>
          {t(
            "Follow system respects your operating system's reduced-motion setting. Choose Off to turn off transitions and loading animations in this browser.",
          )}
        </p>
        <label className={styles.toggle}>
          <input
            type="checkbox"
            data-setting="vim"
            checked={preferences.vimMode}
            onChange={(event) => preferences.setVimMode(event.target.checked)}
          />
          {t("Vim editing")}
        </label>
        <p className={styles.note}>
          {t("Use Vim-style normal and insert modes in the composer.")}
        </p>
      </div>
      {preferences.error && <p role="alert">{t(preferences.error)}</p>}
      <p role="status" className={styles.note}>
        {preferences.dirty
          ? t("Unsaved browser preferences.")
          : saved
            ? t("Browser preferences saved.")
            : ""}
      </p>
      <footer className={styles.actions}>
        <button type="button" onClick={() => setSaved(preferences.save())}>
          {t("Save browser preferences")}
        </button>
      </footer>
    </>
  );
}

/** Imported lazily by the application; no rendering/highlighter code in the hot store. */
export function PreferencesDialog({
  onClose,
  appearance,
  onAppearanceChange,
}: {
  onClose: () => void;
  appearance?: ThemePreference;
  onAppearanceChange?: (next: ThemePreference) => void;
}) {
  const t = useUiText();
  const id = useId();
  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.dialog!}
      labelledBy={`${id}-title`}
      onEscape={onClose}
      closeOnBackdrop
    >
      <header className={styles.header}>
        <h2 id={`${id}-title`}>{t("Browser preferences")}</h2>
        <CloseButton label={t("Close preferences")} onClick={onClose} />
      </header>
      <BrowserPreferencesContent />
      <PreferencesTransferSection
        {...(appearance !== undefined ? { appearance } : {})}
        {...(onAppearanceChange ? { onAppearanceChange } : {})}
        headingLevel={3}
      />
    </ModalSurface>
  );
}

export default PreferencesDialog;
