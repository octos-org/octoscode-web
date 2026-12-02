/**
 * Settings trigger and two-column shell adapted from DeepSeek Harness'
 * SettingsRoot at revision b150a551b8d465e31e418e1b2eaf5e79bbb7d28e.
 * Copyright (c) 2026 DeepSeek, MIT License. See THIRD_PARTY_NOTICES.md.
 */
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { SurfaceBoundary } from "../error/SurfaceBoundary.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import {
  ConnectorsIcon,
  ExpertsIcon,
  FileIcon,
  GearIcon,
  FolderIcon,
  MemoryIcon,
  ModelsIcon,
  ShieldIcon,
  SkillsIcon,
  SearchIcon,
  UsageIcon,
} from "../../ui/Icon.tsx";
import { CloseButton } from "../../ui/CloseButton.tsx";
import { settingsNavigationIntent } from "./selection-policy.ts";
import type {
  SettingsLabels,
  SettingsSectionId,
  SettingsSlots,
} from "./types.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  findSettings,
  type SettingsAvailability,
} from "./settings-directory.ts";
import styles from "./SettingsDialog.module.css";
import shell from "../../ui/SettingsSurface.module.css";

export interface SettingsTriggerProps {
  label: string;
  open: boolean;
  compact?: boolean;
  onOpen: () => void;
}

export interface SettingsDialogProps {
  open: boolean;
  activeSection: SettingsSectionId;
  labels: SettingsLabels;
  slots: SettingsSlots;
  actions?: ReactNode;
  available: SettingsAvailability;
  /** Open at this setting (What's new, N74); a new object asks again. */
  focusRequest?: { section: SettingsSectionId; id: string } | null;
  onSectionChange: (section: SettingsSectionId, entered?: () => void) => void;
  onClose: () => void;
}

/** Sidebar-footer trigger; deliberately separate from the controlled dialog. */
export function SettingsTrigger({
  label,
  open,
  compact = false,
  onOpen,
}: SettingsTriggerProps) {
  return (
    <button
      type="button"
      className={
        compact ? `${styles.trigger} ${styles.compact}` : styles.trigger
      }
      aria-label={compact ? label : undefined}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onOpen}
    >
      <GearIcon size={compact ? 14 : 16} />
      {compact ? null : <span className={styles.triggerLabel}>{label}</span>}
    </button>
  );
}

/**
 * Controlled settings shell. General and Models content are slots supplied by
 * capability-aware features; this shell owns only product navigation chrome.
 */
export function SettingsDialog({
  open,
  activeSection,
  labels,
  slots,
  actions,
  available,
  focusRequest = null,
  onSectionChange,
  onClose,
}: SettingsDialogProps) {
  const titleId = useId();
  const navId = useId();
  const t = useUiText();
  const closeRef = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
  const [destination, setDestination] = useState<{
    section: SettingsSectionId;
    id: string;
  } | null>(focusRequest);
  const [requested, setRequested] = useState(focusRequest);
  if (requested !== focusRequest) {
    setRequested(focusRequest);
    if (focusRequest) setDestination(focusRequest);
  }
  const groups: { title: string; sections: SettingsSectionId[] }[] = [
    {
      title: t("Workspace"),
      sections: ["general", "rules", "connectors", "storage"],
    },
    { title: t("Assistant"), sections: ["models", "skills", "memory"] },
    {
      title: t("Administration"),
      sections: ["setup", "users", "audit", "metrics", "operator-tasks"],
    },
  ];
  const sections = groups.flatMap((group) =>
    group.sections.filter((section) => slots[section] !== undefined),
  );
  const effectiveSection = sections.includes(activeSection)
    ? activeSection
    : "general";
  const showGeneralShortcuts = effectiveSection === "general";
  const activeButtonId = navId + "-" + effectiveSection;
  const searching = Boolean(query.trim());
  const matches = searching ? findSettings(query, sections, available, t) : [];
  const icons = {
    general: GearIcon,
    models: ModelsIcon,
    skills: SkillsIcon,
    memory: MemoryIcon,
    connectors: ConnectorsIcon,
    rules: ShieldIcon,
    storage: FolderIcon,
    setup: ShieldIcon,
    users: ExpertsIcon,
    audit: FileIcon,
    metrics: UsageIcon,
    "operator-tasks": FileIcon,
  };

  useLayoutEffect(() => {
    const container = panel.current;
    if (!container || !destination || destination.section !== effectiveSection)
      return;
    const focus = () => {
      const target =
        destination.id === destination.section
          ? container
          : container.querySelector<HTMLElement>(
              `[data-setting="${destination.id}"]`,
            );
      if (!target) return false;
      const node = target.matches(":disabled")
        ? (target.closest("label") ?? target)
        : (target.querySelector<HTMLElement>("[data-setting-focus]:enabled") ??
          target);
      if (
        !node.hasAttribute("tabindex") &&
        !node.matches("input,select,button,a[href]")
      )
        node.tabIndex = -1;
      node.focus({ preventScroll: true });
      if (node === container) container.scrollTop = 0;
      else {
        // Scroll the options pane only. Moving the dialog would hide its close button.
        const bounds = node.getBoundingClientRect();
        container.scrollTop +=
          bounds.top -
          container.getBoundingClientRect().top -
          (container.clientHeight - bounds.height) / 2;
      }
      setDestination(null);
      return true;
    };
    if (focus()) return;
    // The requested settings surface can still be loading inside Suspense.
    const observer = new MutationObserver(() => {
      if (focus()) observer.disconnect();
    });
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [destination, effectiveSection]);
  if (!open) return null;

  function openMatch(item: { section: SettingsSectionId; id: string }) {
    const entered = () => {
      setQuery("");
      setDestination(item);
    };
    if (item.section === effectiveSection) entered();
    else onSectionChange(item.section, entered);
  }
  return (
    <ModalSurface
      backdropClassName={shell.overlay!}
      dialogClassName={`${shell.frame} ${styles.panel}`}
      labelledBy={titleId}
      initialFocusRef={closeRef}
      closeOnBackdrop
      onEscape={onClose}
    >
      <nav className={styles.nav} aria-label={labels.navigation}>
        <div id={titleId} className={styles.navTitle}>
          {labels.title}
        </div>
        <label className={styles.search}>
          <SearchIcon size={16} />
          <input
            type="search"
            aria-label={t("Search settings")}
            placeholder={t("Search settings")}
            value={query}
            onChange={(e) => {
              setDestination(null);
              setQuery(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter" && matches.length) {
                e.preventDefault();
                openMatch(matches[0]!);
              }
            }}
          />
        </label>
        {searching ? (
          <div className={styles.results}>
            {matches.length ? (
              matches.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={styles.result}
                  onClick={() => openMatch(item)}
                >
                  <span>{item.label}</span>{" "}
                  <small>{labels[item.section]}</small>
                </button>
              ))
            ) : (
              <p role="status">{t("No matching settings")}</p>
            )}
          </div>
        ) : (
          <div className={styles.navList}>
            {groups.map((group) => {
              const visible = group.sections.filter((section) =>
                sections.includes(section),
              );
              return (
                visible.length > 0 && (
                  <div
                    key={group.title}
                    className={styles.group}
                    role="group"
                    aria-label={group.title}
                  >
                    <div className={styles.groupTitle}>{group.title}</div>
                    <div className={styles.groupButtons}>
                      {visible.map((section) => {
                        const Icon = icons[section];
                        return (
                          <button
                            key={section}
                            id={navId + "-" + section}
                            type="button"
                            className={
                              effectiveSection === section
                                ? `${styles.navCell} ${styles.active}`
                                : styles.navCell
                            }
                            aria-current={
                              effectiveSection === section ? "page" : undefined
                            }
                            onClick={() => {
                              setDestination(null);
                              const next = settingsNavigationIntent(
                                activeSection,
                                section,
                              );
                              if (next) onSectionChange(next);
                            }}
                          >
                            <Icon />
                            <span className={styles.navLabel}>
                              {labels[section]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )
              );
            })}
          </div>
        )}
      </nav>
      <div className={styles.content}>
        <div className={styles.header}>
          <div className={styles.actions}>{actions}</div>
          <CloseButton
            buttonRef={closeRef}
            label={labels.close}
            onClick={onClose}
          />
        </div>
        <section
          className={styles.options}
          role="tabpanel"
          ref={panel}
          tabIndex={-1}
          aria-label={searching ? labels[effectiveSection] : undefined}
          aria-labelledby={searching ? undefined : activeButtonId}
          data-settings-section={effectiveSection}
        >
          {showGeneralShortcuts && (
            <div
              className={styles.shortcuts}
              role="group"
              aria-label={t("Jump to setting")}
            >
              {available.sessionLink && (
                <button
                  type="button"
                  onClick={() => openMatch({ section: "general", id: "link" })}
                >
                  {t("Jump to conversation link")}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  openMatch({ section: "general", id: "diagnostics" })
                }
              >
                {t("Jump to diagnostics")}
              </button>
            </div>
          )}
          <SurfaceBoundary
            key={effectiveSection}
            name={labels[effectiveSection]}
          >
            {slots[effectiveSection]}
          </SurfaceBoundary>
        </section>
      </div>
    </ModalSurface>
  );
}
