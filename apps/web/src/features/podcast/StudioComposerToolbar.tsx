import { useEffect, useMemo, useRef } from "react";
import type { PermissionProfileSelection } from "@octos-org/octospace-client/protocol";
import {
  ComposerSettingsRow,
  EffortChip,
  ModelChip,
} from "../composer-bar/ComposerBar.tsx";
import { PermissionControl } from "../product-controls/SessionControlBar.tsx";
import {
  permissionOptionId,
  permissionOptions,
} from "../shell/permission-projection.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import { GlobeIcon } from "../../ui/Icon.tsx";
import type { ReasoningEffort } from "../reasoning/model.ts";
import type { StudioComposerConfig } from "./use-studio-agent.ts";
import styles from "./StudioComposerToolbar.module.css";

const FALLBACK_PROFILES: readonly PermissionProfileSelection[] = [
  { mode: "read_only", network: "deny" },
  { mode: "workspace_write", network: "deny" },
  { mode: "danger_full_access", network: "allow" },
];

export interface StudioComposerToolbarProps {
  language: "en" | "zh";
  composerConfig?: StudioComposerConfig | undefined;
  effort: ReasoningEffort | undefined;
  onEffortChange: (next: ReasoningEffort | undefined) => void;
  permission: PermissionProfileSelection;
  permissionBusy: boolean;
  permissionError: string | null;
  onPermissionSelect: (next: PermissionProfileSelection) => void;
  deepResearch: boolean;
  onDeepResearchChange: (next: boolean) => void;
  disabled?: boolean;
  compact?: boolean;
}

/**
 * Shared Notebook-grade Composer control bar for Podcast Studio & Video Studio:
 * reuses the exact same `ModelChip`, `EffortChip`, and `PermissionControl`
 * (including `Network allowed` / `Network blocked` & escalation confirmation),
 * paired with Notebook's `Deep Research` workflow toggle (`deep-research` skill).
 */
export function StudioComposerToolbar({
  language,
  composerConfig,
  effort,
  onEffortChange,
  permission,
  permissionBusy,
  permissionError,
  onPermissionSelect,
  deepResearch,
  onDeepResearchChange,
  disabled = false,
  compact = false,
}: StudioComposerToolbarProps) {
  const t = useUiText();
  const zh = language === "zh";
  const rootRef = useRef<HTMLDivElement>(null);

  // Float any open Composer dropdown (`ModelChip`, `EffortChip`, `PermissionControl`)
  // in viewport-fixed coordinates so scrollable Studio panels (`overflow-y: auto`)
  // never clip or crop the menu on any edge.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const positionMenus = () => {
      const menus = root.querySelectorAll<HTMLElement>(
        '[role="menu"], [data-composer-popover="true"]',
      );
      const margin = 12;
      const gap = 8;
      for (const menu of menus) {
        const trigger =
          menu.parentElement?.querySelector<HTMLElement>(
            'button[aria-expanded="true"]',
          ) ??
          menu.parentElement?.querySelector<HTMLElement>(
            "button[aria-haspopup]",
          );
        if (!trigger) continue;
        menu.setAttribute("data-studio-floating-menu", "true");
        const tr = trigger.getBoundingClientRect();
        const mr = menu.getBoundingClientRect();
        const width = Math.min(mr.width || 280, window.innerWidth - margin * 2);
        const spaceAbove = tr.top - gap - margin;
        const spaceBelow = window.innerHeight - tr.bottom - gap - margin;
        const openAbove =
          spaceAbove >= Math.min(mr.height || 220, 260) ||
          spaceAbove >= spaceBelow;
        const availH = Math.max(140, openAbove ? spaceAbove : spaceBelow);
        const maxH = Math.min(380, Math.floor(availH));
        const usedH = Math.min(mr.height || maxH, maxH);
        const top = openAbove
          ? Math.max(margin, tr.top - gap - usedH)
          : Math.min(window.innerHeight - margin - usedH, tr.bottom + gap);
        const left = Math.max(
          margin,
          Math.min(tr.left, window.innerWidth - margin - width),
        );
        menu.style.setProperty("--studio-menu-left", `${Math.round(left)}px`);
        menu.style.setProperty("--studio-menu-top", `${Math.round(top)}px`);
        menu.style.setProperty("--studio-menu-max-h", `${maxH}px`);
      }
    };

    positionMenus();
    const mo = new MutationObserver(() => {
      positionMenus();
      requestAnimationFrame(positionMenus);
    });
    mo.observe(root, { childList: true, subtree: true });
    window.addEventListener("resize", positionMenus);
    window.addEventListener("scroll", positionMenus, true);
    return () => {
      mo.disconnect();
      window.removeEventListener("resize", positionMenus);
      window.removeEventListener("scroll", positionMenus, true);
    };
  }, []);

  const projectedPermissionOptions = useMemo(() => {
    const profiles =
      composerConfig?.permissionProfiles &&
      composerConfig.permissionProfiles.length > 0
        ? composerConfig.permissionProfiles
        : FALLBACK_PROFILES;
    return permissionOptions(
      {
        session_id: "studio",
        current: permission,
        profiles: [...profiles],
      },
      composerConfig?.initialPermission ?? undefined,
    ).map((opt) => ({
      ...opt,
      modeLabel: t(opt.modeLabel),
      networkLabel: t(opt.networkLabel),
    }));
  }, [
    composerConfig?.initialPermission,
    composerConfig?.permissionProfiles,
    permission,
    t,
  ]);

  const permissionLabels = useMemo(
    () => ({
      menu: t("Permission"),
      loading: t("Loading access…"),
      unavailable: t("Permission unavailable"),
      select: t("Permission"),
      empty: t("No permission presets are available."),
      retry: t("Retry"),
    }),
    [t],
  );

  const permissionRiskCopy = useMemo(
    () => ({
      title: t("Enable full access?"),
      description: t(
        "Octos can read and modify files outside the workspace and use the network without the normal sandbox boundary.",
      ),
      accessLabel: t("Filesystem access"),
      networkLabel: t("Network access"),
      acknowledgement: t(
        "I understand that this session can make unrestricted changes.",
      ),
      hint: t("Tick the box above to enable this button."),
      cancel: t("Cancel"),
      confirm: t("Enable full access"),
    }),
    [t],
  );

  const networkBlockedWhileResearch =
    deepResearch && permission.network === "deny";

  return (
    <div
      ref={rootRef}
      className={compact ? styles.wrapCompact : styles.wrap}
      data-studio-composer-toolbar="true"
    >
      {networkBlockedWhileResearch ? (
        <div
          className={styles.networkWarn}
          role="status"
          data-studio-network-warn="true"
        >
          <span>
            {zh
              ? "已开启「深度调研」，但当前权限为禁止联网；请将权限切换为「完全访问 · 允许联网」以运行 Deep Research 工作流。"
              : 'Deep Research is on, but current permission blocks network access. Switch Permission to "Full access · Network allowed" to run the deep-research workflow.'}
          </span>
        </div>
      ) : null}

      <div className={styles.row}>
        <ComposerSettingsRow>
          {composerConfig?.modelControl ? (
            <div className={styles.modelWrap}>
              <ModelChip
                onManage={composerConfig.onManageModels}
                runtimeLabel={composerConfig.runtimeModelLabel ?? null}
                pendingLabel={composerConfig.pendingProfileDefault}
                control={composerConfig.modelControl}
                facts={composerConfig.modelFacts}
              />
            </div>
          ) : null}

          <EffortChip value={effort} onSelect={onEffortChange} />

          <div className={styles.permissionWrap}>
            <PermissionControl
              state={
                permissionError
                  ? { status: "error", message: permissionError }
                  : permissionBusy
                    ? { status: "loading" }
                    : { status: "ready" }
              }
              options={projectedPermissionOptions}
              selectedId={permissionOptionId(
                permission.mode,
                permission.network,
              )}
              busy={permissionBusy}
              locked={
                disabled ||
                composerConfig?.permissionEditable === false
              }
              labels={permissionLabels}
              riskCopy={permissionRiskCopy}
              onSelect={(option) =>
                onPermissionSelect({
                  mode: option.mode,
                  network: option.network,
                })
              }
            />
          </div>

          <button
            type="button"
            className={
              deepResearch
                ? `${styles.webChip} ${styles.webChipActive}`
                : styles.webChip
            }
            data-studio-deep-research-toggle="true"
            aria-pressed={deepResearch}
            disabled={disabled}
            title={
              zh
                ? "开启后，Octos 会调用 deep-research 技能（workflow_run）做多轮深度联网调研，再基于查证结果撰写脚本（需允许联网权限）"
                : "When enabled, Octos invokes the deep-research skill (workflow_run) to research the topic before writing (requires network allowed)"
            }
            onClick={() => onDeepResearchChange(!deepResearch)}
          >
            <GlobeIcon size={14} />
            <span>{zh ? "深度调研" : "Deep Research"}</span>
          </button>
        </ComposerSettingsRow>
      </div>
    </div>
  );
}
