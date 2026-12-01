import { useId, useMemo, useRef, useState } from "react";
import type { ThemePreference } from "../../app/use-theme.ts";
import { downloadText } from "../../shared/download-text.ts";
import { CloseButton } from "../../ui/CloseButton.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import {
  applyPreferencesImport,
  buildPreferencesImportPreview,
  exportPreferencesBundle,
  parsePreferencesBundle,
  PREFERENCES_IMPORT_MAX_BYTES,
  readCurrentAppearance,
  rollbackPreferencesImport,
  type PreferencesAccountContext,
  type PreferencesBundleV1,
  type PreferencesImportMode,
  type PreferencesImportProblem,
  type PreferencesPreviewStatus,
  type PreferencesRollbackSnapshot,
} from "./preferences-bundle.ts";
import { usePreferences } from "./preferences.tsx";
import { useUiText, type UiText } from "./ui-text.tsx";
import styles from "./PreferencesTransfer.module.css";

const EXPORT_FILENAME = "octoscode-preferences.json";

export interface PreferencesTransferProps {
  readonly appearance?: ThemePreference;
  readonly onAppearanceChange?: (next: ThemePreference) => void;
  readonly account?: PreferencesAccountContext | null;
  readonly onScopedUpdated?: () => void;
  readonly headingLevel?: 3 | 4;
}

function problemText(problem: PreferencesImportProblem, t: UiText): string {
  switch (problem.code) {
    case "too_large":
      return t(
        "The preferences file is {size} KiB; at most {max} KiB can be imported.",
        {
          size: Math.ceil(problem.bytes / 1024),
          max: Math.floor(PREFERENCES_IMPORT_MAX_BYTES / 1024),
        },
      );
    case "empty":
      return t("The selected preferences file is empty.");
    case "not_utf8":
      return t("The file isn't valid UTF-8 text.");
    case "invalid_json":
      return t("The file isn't valid JSON.");
    case "invalid_schema":
      return t("This isn't a valid Octos preferences export file.");
    case "unsupported_version":
      return t("This preferences file version isn't supported.");
    case "forbidden_field":
      return t(
        "This file contains forbidden credentials or session content ({field}) and was rejected.",
        { field: problem.field },
      );
    case "unknown_field":
      return t(
        "This file contains an unsupported field ({field}) and was rejected.",
        { field: problem.field },
      );
    case "invalid_value":
      return t("This file has an invalid value for {field}.", {
        field: problem.field,
      });
  }
}

function formatScalarValue(value: string, t: UiText): string {
  switch (value) {
    case "system":
      return t("Follow system");
    case "light":
      return t("Light");
    case "dark":
      return t("Dark");
    case "terminal":
      return t("Terminal");
    case "codex":
      return "Codex";
    case "claude":
      return "Claude";
    case "slate":
      return "Slate";
    case "solarized":
      return "Solarized";
    case "en":
      return "English";
    case "zh":
      return "简体中文";
    case "small":
      return t("Small");
    case "medium":
      return t("Medium");
    case "large":
      return t("Large");
    case "extra-large":
      return t("Extra large");
    case "comfortable":
      return t("Comfortable");
    case "compact":
      return t("Compact");
    case "reduce":
      return t("Off (reduce motion)");
    case "on":
      return t("On");
    case "off":
      return t("Off");
    default:
      return value;
  }
}

function statusBadgeText(status: PreferencesPreviewStatus, t: UiText): string {
  switch (status) {
    case "add":
      return t("Add");
    case "overwrite":
      return t("Overwrite");
    case "conflict":
      return t("Conflict");
    case "unchanged":
      return t("Unchanged");
    case "skipped":
      return t("Sign in required");
  }
}

/**
 * N94: Export and import browser preferences (theme, density, shortcuts,
 * My templates, and pinned sessions/tags) with strict validation, item-by-item
 * change preview, Merge/Replace mode, and rollback.
 */
export function PreferencesTransferSection({
  appearance,
  onAppearanceChange,
  account = null,
  onScopedUpdated,
  headingLevel = 4,
}: PreferencesTransferProps) {
  const t = useUiText();
  const preferences = usePreferences();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState<{
    readonly fileName: string;
    readonly bundle: PreferencesBundleV1;
  } | null>(null);
  const [mode, setMode] = useState<PreferencesImportMode>("merge");
  const [rollback, setRollback] = useState<PreferencesRollbackSnapshot | null>(
    null,
  );

  const currentAppearance = appearance ?? readCurrentAppearance();
  const applyAppearance = (next: ThemePreference) => {
    if (onAppearanceChange) {
      onAppearanceChange(next);
      return;
    }
    if (typeof document !== "undefined") {
      if (next === "system")
        document.documentElement.removeAttribute("data-theme");
      else document.documentElement.setAttribute("data-theme", next);
    }
  };

  const buildCurrentBundle = () =>
    exportPreferencesBundle({
      appearance: currentAppearance,
      display: preferences.getSavedDisplay(),
      templateShortcuts: preferences.templates,
      account,
    });

  const handleExport = () => {
    setError(null);
    const bundle = buildCurrentBundle();
    downloadText(
      `${JSON.stringify(bundle, null, 2)}\n`,
      EXPORT_FILENAME,
      "application/json;charset=utf-8",
    );
    setStatus(t("Exported preferences to {file}.", { file: EXPORT_FILENAME }));
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setError(null);
    if (file.size > PREFERENCES_IMPORT_MAX_BYTES) {
      setError(problemText({ code: "too_large", bytes: file.size }, t));
      return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = parsePreferencesBundle(bytes);
      if (!parsed.ok) {
        setError(problemText(parsed.problem, t));
        return;
      }
      setMode("merge");
      setPending({ fileName: file.name, bundle: parsed.bundle });
    } catch {
      setError(
        t(
          "This browser could not start reading the file. Reload the page, then choose it again.",
        ),
      );
    }
  };

  const previewPlan = useMemo(() => {
    if (!pending) return null;
    const current = exportPreferencesBundle({
      appearance: currentAppearance,
      display: preferences.getSavedDisplay(),
      templateShortcuts: preferences.templates,
      account,
    });
    return buildPreferencesImportPreview(
      current,
      pending.bundle,
      mode,
      account,
    );
  }, [account, currentAppearance, mode, pending, preferences]);

  const handleConfirmImport = () => {
    if (!previewPlan) return;
    const result = applyPreferencesImport(previewPlan, {
      currentAppearance,
      currentDisplay: preferences.getSavedDisplay(),
      currentTemplateShortcuts: preferences.templates,
      account,
      applyAppearance,
      applyDisplay: preferences.applyImported,
      ...(onScopedUpdated ? { onScopedUpdated } : {}),
    });
    setPending(null);
    if (!result.ok) {
      setError(t(result.error));
      return;
    }
    setError(null);
    setRollback(result.rollback);
    setStatus(t("Preferences imported."));
  };

  const handleUndoImport = () => {
    if (!rollback) return;
    const restored = rollbackPreferencesImport(rollback, {
      applyAppearance,
      applyDisplay: preferences.applyImported,
      ...(onScopedUpdated ? { onScopedUpdated } : {}),
    });
    if (!restored) {
      setError(t("Previous preferences could not be restored."));
      return;
    }
    setRollback(null);
    setError(null);
    setStatus(t("Previous preferences restored."));
  };

  return (
    <div className={styles.section} data-setting="preferences-transfer">
      {headingLevel === 3 ? (
        <h3 className={styles.sectionTitle}>
          {t("Export & import preferences")}
        </h3>
      ) : (
        <h4 className={styles.sectionTitle}>
          {t("Export & import preferences")}
        </h4>
      )}
      <p className={styles.description}>
        {t(
          "Export your theme, text size, density, shortcuts, templates, and pinned sessions or tags to a file, or import one in another browser. Tokens and conversation content are never included.",
        )}
      </p>
      <div className={styles.buttonRow}>
        <button type="button" className={styles.button} onClick={handleExport}>
          {t("Export preferences")}
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => fileInputRef.current?.click()}
        >
          {t("Import preferences…")}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          tabIndex={-1}
          accept=".json,application/json"
          className={styles.fileInput}
          aria-label={t("Choose preferences file")}
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            event.target.value = "";
            void handleFileChange(file);
          }}
        />
      </div>

      {error ? (
        <p role="alert" className={styles.alert}>
          {error}
        </p>
      ) : null}

      {status || rollback ? (
        <div className={styles.statusBar}>
          <p role="status" className={styles.statusText}>
            {status ?? ""}
          </p>
          {rollback ? (
            <button
              type="button"
              className={styles.button}
              onClick={handleUndoImport}
            >
              {t("Undo import")}
            </button>
          ) : null}
        </div>
      ) : null}

      {pending && previewPlan ? (
        <PreferencesImportDialog
          fileName={pending.fileName}
          bundle={pending.bundle}
          plan={previewPlan}
          mode={mode}
          onModeChange={setMode}
          onCancel={() => setPending(null)}
          onConfirm={handleConfirmImport}
        />
      ) : null}
    </div>
  );
}

function PreferencesImportDialog({
  fileName,
  bundle,
  plan,
  mode,
  onModeChange,
  onCancel,
  onConfirm,
}: {
  readonly fileName: string;
  readonly bundle: PreferencesBundleV1;
  readonly plan: ReturnType<typeof buildPreferencesImportPreview>;
  readonly mode: PreferencesImportMode;
  readonly onModeChange: (next: PreferencesImportMode) => void;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}) {
  const t = useUiText();
  const titleId = useId();
  const descId = useId();
  const modeName = useId();

  const exportedDate = useMemo(() => {
    try {
      return new Date(bundle.exportedAt).toLocaleString();
    } catch {
      return bundle.exportedAt;
    }
  }, [bundle.exportedAt]);

  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.dialog!}
      labelledBy={titleId}
      describedBy={descId}
      onEscape={onCancel}
      closeOnBackdrop
    >
      <header className={styles.header}>
        <h2 id={titleId}>{t("Preview preferences import")}</h2>
        <CloseButton label={t("Close import preview")} onClick={onCancel} />
      </header>

      <p id={descId} className={styles.meta}>
        {bundle.scope.kind === "account" && bundle.scope.serverOrigin
          ? t(
              "{file} · schema v{version} · exported {date} · {origin} ({workspaces} workspaces)",
              {
                file: fileName,
                version: bundle.version,
                date: exportedDate,
                origin: bundle.scope.serverOrigin,
                workspaces: bundle.scope.workspaceCount,
              },
            )
          : t("{file} · schema v{version} · exported {date} · browser scope", {
              file: fileName,
              version: bundle.version,
              date: exportedDate,
            })}
      </p>

      {plan.originMismatch &&
      bundle.scope.serverOrigin &&
      plan.currentOrigin ? (
        <p className={styles.notice}>
          {t(
            "Exported from {origin}. Templates, pins, and tags will import into your current account on {currentOrigin}.",
            {
              origin: bundle.scope.serverOrigin,
              currentOrigin: plan.currentOrigin,
            },
          )}
        </p>
      ) : null}

      <div
        className={styles.modeGroup}
        role="radiogroup"
        aria-label={t("Import strategy")}
      >
        <label
          className={styles.modeOption}
          data-selected={mode === "merge" ? "true" : undefined}
        >
          <input
            type="radio"
            name={modeName}
            value="merge"
            checked={mode === "merge"}
            onChange={() => onModeChange("merge")}
          />
          <span className={styles.modeCopy}>
            <span className={styles.modeTitle}>{t("Merge")}</span>
            <span className={styles.modeHint}>
              {t(
                "Keep existing local templates, pins, and tags; add new items and update display settings.",
              )}
            </span>
          </span>
        </label>
        <label
          className={styles.modeOption}
          data-selected={mode === "replace" ? "true" : undefined}
        >
          <input
            type="radio"
            name={modeName}
            value="replace"
            checked={mode === "replace"}
            onChange={() => onModeChange("replace")}
          />
          <span className={styles.modeCopy}>
            <span className={styles.modeTitle}>{t("Replace")}</span>
            <span className={styles.modeHint}>
              {t(
                "Replace local preferences, templates, pins, and tags with this file.",
              )}
            </span>
          </span>
        </label>
      </div>

      <div className={styles.summaryRow} aria-label={t("Import summary")}>
        <span className={styles.summaryPill}>
          {t("Add: {count}", { count: plan.counts.add })}
        </span>
        <span className={styles.summaryPill}>
          {t("Overwrite: {count}", { count: plan.counts.overwrite })}
        </span>
        <span className={styles.summaryPill}>
          {t("Conflict: {count}", { count: plan.counts.conflict })}
        </span>
        <span className={styles.summaryPill}>
          {t("Unchanged: {count}", { count: plan.counts.unchanged })}
        </span>
        {plan.counts.skipped > 0 ? (
          <span className={styles.summaryPill}>
            {t("Sign in required: {count}", { count: plan.counts.skipped })}
          </span>
        ) : null}
      </div>

      <ul
        className={styles.previewList}
        aria-label={t("Planned changes")}
        tabIndex={0}
      >
        {plan.items.map((item) => {
          const label = t(item.labelKey, item.labelParams);
          const detail = item.detailKey
            ? t(item.detailKey, item.detailParams)
            : item.currentValue !== undefined && item.nextValue !== undefined
              ? item.status === "unchanged"
                ? formatScalarValue(item.currentValue, t)
                : `${formatScalarValue(item.currentValue, t)} → ${formatScalarValue(item.nextValue, t)}`
              : null;
          return (
            <li
              key={item.id}
              className={styles.previewItem}
              data-preview-status={item.status}
            >
              <span className={styles.itemCopy}>
                <span className={styles.itemTitle}>{label}</span>
                {detail ? (
                  <span className={styles.itemDetail}>{detail}</span>
                ) : null}
              </span>
              <span className={styles.badge} data-status={item.status}>
                {statusBadgeText(item.status, t)}
              </span>
            </li>
          );
        })}
      </ul>

      <footer className={styles.footer}>
        <button type="button" className={styles.button} onClick={onCancel}>
          {t("Cancel")}
        </button>
        <button
          type="button"
          className={`${styles.button} ${styles.primaryButton}`}
          onClick={onConfirm}
        >
          {t("Confirm import")}
        </button>
      </footer>
    </ModalSurface>
  );
}
