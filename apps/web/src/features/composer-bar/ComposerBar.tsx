import { useSkillsList, type SkillsLoad } from "../skills/use-skills-list.ts";
import {
  SkillActionsContent,
  useSkillActionsState,
  type SkillActionsStateProps,
} from "./SkillActionsChip.tsx";
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { RotaryArcDial, type RotaryDialStop } from "../../ui/RotaryArcDial.tsx";
import dialStyles from "../../ui/RotaryArcDial.module.css";
import type { InstalledSkill } from "@octos-org/octospace-client/skills";
import {
  ChevronDownIcon,
  FolderIcon,
  LinkIcon,
  PlusIcon,
  ArrowLeftIcon,
  FileIcon,
  UsageIcon,
  StarIcon,
} from "../../ui/Icon.tsx";
import { svgProps } from "../../ui/svg-props.ts";
import {
  ModelMenu,
  useOutsideDismiss,
  type ModelControlProps,
} from "../product-controls/SessionControlBar.tsx";
import controlStyles from "../product-controls/SessionControlBar.module.css";
import { useUiText } from "../preferences/ui-text.tsx";
import { REASONING_CHOICES, type ReasoningEffort } from "../reasoning/model.ts";
import { usePreferences } from "../preferences/preferences.tsx";
import {
  formatTokenCount,
  formatUsd,
  type SessionUsage,
} from "./session-usage.ts";
import type { DraftEstimate } from "./draft-estimate.ts";
import styles from "./ComposerBar.module.css";

/**
 * The composer's settings row: where the next message runs (folder), who
 * answers (model), how much to reason, what it may do, and which skills to use.
 * Every chip shows its current value and is a plain button or menu button.
 */
export function ComposerSettingsRow({ children }: { children: ReactNode }) {
  const t = useUiText();
  return (
    <div className={styles.row} role="group" aria-label={t("Message settings")}>
      {children}
    </div>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <ChevronDownIcon
      size={12}
      className={open ? controlStyles.chevronOpen : controlStyles.chevron}
    />
  );
}

/** Popover plumbing shared by the chips: outside click and Escape close it. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) queueMicrotask(() => triggerRef.current?.focus());
  };
  useOutsideDismiss(open, rootRef, close);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  };
  return { open, setOpen, close, rootRef, triggerRef, onKeyDown };
}

/** Five monotonic intensity stops evenly spaced every 45° along the 180° arc:
 *  0 = Off (180°), 1 = Low (135°), 2 = Medium (90° apex), 3 = High (45°), 4 = Max (0°).
 *  Profile default (`value === undefined`) lives on a dedicated "Auto" reset pill at the base. */
const DIAL_CHOICES = REASONING_CHOICES.slice(1); // none, low, medium, high, max
const DIAL_STOPS = DIAL_CHOICES.length;

const STOP_ACCENT: readonly string[] = [
  "#64748b", // Off
  "#0ea5e9", // Low
  "#6366f1", // Medium
  "#8b5cf6", // High
  "#a855f7", // Max
];

const DIAL_SHORT_LABEL: Record<string, string> = {
  none: "Off",
  low: "Low",
  medium: "Med",
  high: "High",
  max: "Max",
};

/** Small live semicircular gauge icon inside the composer trigger button. */
function EffortDial({
  step,
  isDefault,
}: {
  step: number;
  isDefault: boolean;
}) {
  const deg = isDefault
    ? 0
    : -90 + (Math.max(0, Math.min(DIAL_STOPS - 1, step)) / (DIAL_STOPS - 1)) * 180;
  const active = !isDefault && step > 0;
  return (
    <svg {...svgProps(15, "0 0 16 16", styles.dial)}>
      <path
        d="M2.2 12a5.8 5.8 0 0 1 11.6 0"
        strokeWidth={1.55}
        opacity={active ? 0.3 : 0.7}
      />
      {active ? (
        <path
          d="M2.2 12a5.8 5.8 0 0 1 11.6 0"
          strokeWidth={1.8}
          strokeDasharray={18.22}
          strokeDashoffset={18.22 * (1 - step / (DIAL_STOPS - 1))}
          className={styles.dialMiniArc}
        />
      ) : null}
      <g
        className={styles.dialMiniNeedle}
        style={{ transform: `rotate(${deg}deg)` }}
      >
        <path d="M8 11.6V6.6" strokeWidth={1.6} />
      </g>
      <circle cx="8" cy="11.6" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * Hover-blooming semicircular rotary dial for Thinking effort.
 * Powered by the shared `RotaryArcDial` widget.
 */
export function EffortChip({
  value,
  onSelect,
}: {
  value: ReasoningEffort | undefined;
  onSelect: (value: ReasoningEffort | undefined) => void;
}) {
  const t = useUiText();
  const isDefault = value === undefined;
  const activeDialIdx = isDefault
    ? -1
    : Math.max(
        0,
        DIAL_CHOICES.findIndex((item) => item.value === value),
      );
  const defaultChoice = REASONING_CHOICES[0];
  const activeChoice = isDefault
    ? defaultChoice
    : (DIAL_CHOICES[activeDialIdx] ?? defaultChoice);
  const activeTriggerLabel = isDefault
    ? t("Default")
    : t(DIAL_SHORT_LABEL[activeChoice.value] ?? activeChoice.label);
  const activeFullLevel = isDefault ? t("Default") : t(activeChoice.label);
  const title = t("Thinking effort · {level}", { level: activeFullLevel });

  const stops: RotaryDialStop[] = DIAL_CHOICES.map((item, i) => ({
    id: item.value,
    rimLabel: t(DIAL_SHORT_LABEL[item.value] ?? item.label),
    title: t(item.label),
    hint: t(item.hint),
    accent: STOP_ACCENT[i] ?? "#64748b",
    lit: i > 0,
  }));

  return (
    <RotaryArcDial
      ariaLabel={t("Thinking effort")}
      stops={stops}
      activeIndex={activeDialIdx}
      autoCopy={{ title: t("Default"), hint: t(defaultChoice.hint) }}
      gradient={["#38bdf8", "#6366f1", "#a855f7"]}
      triggerClassName={styles.effortTrigger ?? ""}
      triggerAriaLabel={title}
      triggerDataTip={title}
      triggerDataAttrs={{
        "data-effort-tier": isDefault ? "auto" : value,
        "data-effort-set": value ? "true" : undefined,
        "data-dial-tinted":
          !isDefault && value !== "none" ? "true" : undefined,
      }}
      triggerContent={
        <>
          <EffortDial step={Math.max(0, activeDialIdx)} isDefault={isDefault} />
          <span className={styles.effortTriggerBadge}>{activeTriggerLabel}</span>
        </>
      }
      onSelectIndex={(idx) => {
        const picked = DIAL_CHOICES[idx];
        if (!picked) return;
        const nextEffort = picked.value || undefined;
        if (nextEffort !== value) onSelect(nextEffort);
      }}
      baseFooter={
        <button
          type="button"
          aria-pressed={isDefault}
          className={dialStyles.basePill}
          onClick={() => onSelect(undefined)}
        >
          {isDefault ? t("Auto (Default)") : t("Reset to auto")}
        </button>
      }
    />
  );
}

export function ModelChip({
  onManage,
  runtimeLabel,
  pendingLabel,
  control,
  facts,
}: {
  onManage?: (() => void) | undefined;
  /** Explicit session override. Otherwise the chip follows the profile. */
  runtimeLabel: string | null;
  /** A saved Profile default the server has not started using yet. */
  pendingLabel?: string | null | undefined;
  control: ModelControlProps;
  /** What the server can prove about the model the chip names. */
  facts?: readonly string[] | undefined;
}) {
  const t = useUiText();
  const popover = usePopover();
  const menuId = useId();
  const selectedName = control.groups
    .find((group) => group.id === control.selected?.providerId)
    ?.models.find((model) => model.id === control.selected?.modelId)?.name;
  const label =
    runtimeLabel ??
    selectedName ??
    (control.state.status === "loading"
      ? control.labels.loading
      : control.labels.select);
  return (
    <div
      ref={popover.rootRef}
      className={controlStyles.control}
      onKeyDown={popover.onKeyDown}
    >
      <button
        ref={popover.triggerRef}
        type="button"
        className={`${controlStyles.trigger} ${styles.modelTrigger}`}
        aria-label={
          pendingLabel
            ? t("Model: {model}. {pending} after the server restarts", {
                model: label,
                pending: pendingLabel,
              })
            : t("Model: {model}", { model: label })
        }
        data-tip={facts?.length ? [label, ...facts].join(" · ") : label}
        data-tip-side="top"
        aria-haspopup="menu"
        aria-expanded={popover.open}
        aria-controls={popover.open ? menuId : undefined}
        disabled={control.locked || control.state.status === "unavailable"}
        onClick={() => popover.setOpen((value) => !value)}
      >
        <span className={controlStyles.triggerLabel}>{label}</span>
        {pendingLabel ? (
          <span className={controlStyles.pendingDot} aria-hidden="true" />
        ) : null}
        <Chevron open={popover.open} />
      </button>
      {popover.open ? (
        <ModelMenu
          menuId={menuId}
          className={styles.leftMenu}
          note={
            control.groups.length
              ? t(
                  "Changes the profile default from the next turn. Sessions with a model override keep it.",
                )
              : undefined
          }
          footer={
            onManage ? (
              <button
                type="button"
                role="menuitem"
                className={`${controlStyles.option} ${styles.menuFooter}`}
                onClick={() => {
                  popover.close(false);
                  onManage();
                }}
              >
                {t("Manage models…")}
              </button>
            ) : null
          }
          state={control.state}
          groups={control.groups}
          selected={control.selected}
          locked={control.locked}
          labels={control.labels}
          onChoose={(providerId, model) => {
            popover.close(true);
            if (
              control.selected?.providerId === providerId &&
              control.selected.modelId === model.id
            )
              return;
            control.onSelect({ providerId, modelId: model.id });
          }}
          {...(control.onRetry ? { onRetry: control.onRetry } : {})}
        />
      ) : null}
    </div>
  );
}

/** Keep the selected skills visible and editable in the draft. */
function SkillsMenuItems({
  list,
  isSelected,
  onUse,
  showWorkflows,
  onManage,
}: {
  list: SkillsLoad;
  isSelected: (name: string) => boolean;
  onUse: (name: string) => void;
  showWorkflows: boolean;
  onManage: (mode: "workflows" | "skills") => void;
}) {
  const t = useUiText();
  return (
    <>
      {showWorkflows && (
        <button
          type="button"
          role="menuitem"
          className={controlStyles.option}
          onClick={() => onManage("workflows")}
        >
          {t("Skill workflows")}
        </button>
      )}
      <p className={controlStyles.status}>
        {t(
          "Select a skill to add its instruction to the draft. Select it again to remove it.",
        )}
      </p>
      {list.status === "loading" ? (
        <p className={controlStyles.status}>{t("Loading skills…")}</p>
      ) : null}
      {list.status === "error" ? (
        <p className={controlStyles.status} role="alert">
          {t("Couldn't load this Profile's skills.")}
        </p>
      ) : null}
      {list.status === "ready" && list.skills.length === 0 ? (
        <p className={controlStyles.status}>
          {t("No skills are installed in this Profile.")}
        </p>
      ) : null}
      {list.status === "ready"
        ? list.skills.map((skill) => (
            <button
              key={skill.name}
              type="button"
              role="menuitemcheckbox"
              aria-checked={isSelected(skill.name)}
              className={controlStyles.option}
              onClick={() => onUse(skill.name)}
            >
              <span className={controlStyles.optionCopy}>
                <span className={controlStyles.optionName}>
                  {isSelected(skill.name) && "✓ "}
                  {skill.name}
                </span>
                <span className={controlStyles.optionDescription}>
                  {[
                    skill.version ? `v${skill.version}` : null,
                    skill.toolCount > 0
                      ? t("{count} tool(s)", { count: skill.toolCount })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </button>
          ))
        : null}
      <button
        type="button"
        role="menuitem"
        className={`${controlStyles.option} ${styles.menuFooter}`}
        onClick={() => onManage("skills")}
      >
        {t("Manage skills…")}
      </button>
    </>
  );
}

const attachmentLimits = "Files up to 50 MiB · Images up to 20 MiB";

/** The "+" menu's skill-actions section; hooks stay unconditional here. */
function AddMenuSkillActions({
  props,
  listening,
  headingId,
}: {
  props: SkillActionsStateProps;
  listening: boolean;
  headingId: string;
}) {
  const t = useUiText();
  const state = useSkillActionsState({ ...props, listening });
  // A server without the surface gets no section at all (T-0422).
  if (!state.actionsAvailable) return null;
  return (
    <div role="group" aria-labelledby={headingId} className={styles.addSection}>
      <p id={headingId} className={styles.addHeading}>
        {t("Skill actions")}
      </p>
      <SkillActionsContent state={state} />
    </div>
  );
}

/** Files, the working folder and optional tools share the same menu on every screen. */
export function ComposerAddMenu({
  folder,
  onConnectors,
  skills,
  skillActions,
  onAttachFiles,
}: {
  skills: {
    load: () => Promise<InstalledSkill[]>;
    isSelected: (name: string) => boolean;
    onUse: (name: string) => void;
    showWorkflows: boolean;
    onManage: (mode: "workflows" | "skills") => void;
  } | null;
  folder?: {
    name: string;
    path: string;
    disabled: boolean;
    onChoose: () => void;
  } | null;
  onConnectors: (() => void) | null;
  skillActions: SkillActionsStateProps | null;
  onAttachFiles: ((kind?: "files" | "photos") => void) | null;
}) {
  const t = useUiText();
  const popover = usePopover();
  const menuId = useId();
  const limitsId = useId();
  const skillsHeadingId = useId();
  const [skillsOpen, setSkillsOpen] = useState(false);
  const skillsRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const showMain = () => {
    setSkillsOpen(false);
    requestAnimationFrame(() => skillsRef.current?.focus());
  };
  const actionsHeadingId = useId();
  const list = useSkillsList(
    popover.open && skillsOpen && skills !== null,
    () => (skills ? skills.load() : Promise.resolve([])),
  );
  return (
    <div
      ref={popover.rootRef}
      className={controlStyles.control}
      onKeyDown={(event) => {
        if (event.key === "Escape" && popover.open && skillsOpen) {
          event.preventDefault();
          event.stopPropagation();
          showMain();
        } else popover.onKeyDown(event);
      }}
    >
      <button
        ref={popover.triggerRef}
        type="button"
        className={`${controlStyles.trigger} ${styles.iconTrigger}`}
        aria-label={t("Add skills or files")}
        data-tip={t("Add skills or files")}
        data-tip-side="top"
        aria-haspopup="menu"
        aria-expanded={popover.open}
        aria-controls={popover.open ? menuId : undefined}
        onClick={() => {
          setSkillsOpen(false);
          popover.setOpen((value) => !value);
        }}
      >
        <PlusIcon size={19} />
      </button>
      {popover.open ? (
        <div
          id={menuId}
          className={`${controlStyles.menu} ${styles.leftMenu} ${styles.addMenu}`}
          role="menu"
          aria-label={t("Add")}
          aria-busy={list.status === "loading"}
        >
          {skillsOpen && skills ? (
            <div
              role="group"
              aria-labelledby={skillsHeadingId}
              className={styles.addSection}
            >
              <button
                id={skillsHeadingId}
                type="button"
                role="menuitem"
                ref={backRef}
                className={`${controlStyles.option} ${styles.addOption}`}
                onClick={showMain}
              >
                <ArrowLeftIcon size={16} />
                {t("Skills")}
              </button>
              <SkillsMenuItems
                list={list}
                isSelected={skills.isSelected}
                onUse={(name) => {
                  popover.close(false);
                  skills.onUse(name);
                }}
                showWorkflows={skills.showWorkflows}
                onManage={(mode) => {
                  popover.close(false);
                  skills.onManage(mode);
                }}
              />
            </div>
          ) : (
            <>
              {onAttachFiles ? (
                <>
                  <small id={limitsId} className={styles.fileLimits}>
                    {t(attachmentLimits)}
                  </small>
                  <button
                    type="button"
                    role="menuitem"
                    className={`${controlStyles.option} ${styles.addOption}`}
                    onClick={() => {
                      popover.close(false);
                      onAttachFiles();
                    }}
                    aria-describedby={limitsId}
                  >
                    <PaperclipIcon />
                    <span>{t("Attach files")}</span>
                  </button>
                </>
              ) : null}
              {onAttachFiles ? (
                <button
                  type="button"
                  role="menuitem"
                  className={`${controlStyles.option} ${styles.addOption}`}
                  onClick={() => {
                    popover.close(false);
                    onAttachFiles("photos");
                  }}
                >
                  <FileIcon size={16} /> {t("Choose photos")}
                </button>
              ) : null}
              {folder && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={folder.disabled}
                  title={folder.path}
                  aria-label={t(
                    "Folder {path}. Start a new session in another folder",
                    { path: folder.path },
                  )}
                  className={`${controlStyles.option} ${styles.addOption}`}
                  onClick={() => {
                    popover.close(false);
                    folder.onChoose();
                  }}
                >
                  <FolderIcon size={16} />
                  <span className={controlStyles.triggerLabel}>
                    {t("Change folder")} · {folder.name}
                  </span>
                </button>
              )}
              {skills && (
                <button
                  ref={skillsRef}
                  type="button"
                  role="menuitem"
                  className={`${controlStyles.option} ${styles.addOption}`}
                  onClick={() => {
                    setSkillsOpen(true);
                    requestAnimationFrame(() => backRef.current?.focus());
                  }}
                >
                  <StarIcon size={16} />
                  <span>{t("Skills")}</span>
                  <ChevronDownIcon className={styles.submenuIcon} />
                </button>
              )}
              {onConnectors && (
                <button
                  type="button"
                  role="menuitem"
                  className={`${controlStyles.option} ${styles.addOption}`}
                  onClick={() => {
                    popover.close(false);
                    onConnectors();
                  }}
                >
                  <LinkIcon size={16} />
                  {t("Connectors")}
                </button>
              )}
              {skillActions ? (
                <AddMenuSkillActions
                  props={skillActions}
                  listening={popover.open}
                  headingId={actionsHeadingId}
                />
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** One control for the current draft estimate and the session's reported usage. */
export function UsageChip({
  usage,
  contextPercent,
  estimate,
}: {
  usage: SessionUsage | null | undefined;
  estimate: DraftEstimate | null;
  contextPercent: number | null;
}) {
  const t = useUiText();
  const { language } = usePreferences();
  const locale = language === "zh" ? "zh-CN" : "en-US";
  const popover = usePopover();
  const panelId = useId();
  const summary = usage
    ? [
        t("{count} tokens", {
          count: formatTokenCount(
            usage.inputTokens + usage.outputTokens,
            locale,
          ),
        }),
        usage.plan
          ? t("Included in plan")
          : usage.costUsd
            ? `≈${formatUsd(usage.costUsd)}`
            : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const count = estimate ? formatTokenCount(estimate.draftTokens, locale) : "";
  const label = estimate ? t("This message ≈{count} tokens", { count }) : "";
  const nearlyFull = estimate?.reachesThreshold;
  const description = [
    label &&
      (nearlyFull
        ? t("{label}, estimated. The server will compact first.", { label })
        : t("{label}, estimated", { label })),
    summary && t("This session used {summary}", { summary }),
  ]
    .filter(Boolean)
    .join(" · ");
  const exact = (value: number) => new Intl.NumberFormat(locale).format(value);
  return (
    <div
      ref={popover.rootRef}
      className={controlStyles.control}
      onKeyDown={popover.onKeyDown}
      data-draft-estimate={estimate ? true : undefined}
    >
      <button
        ref={popover.triggerRef}
        type="button"
        className={`${controlStyles.trigger} ${styles.usage}`}
        data-tone={nearlyFull ? "attention" : undefined}
        aria-label={description}
        title={description}
        aria-expanded={popover.open}
        aria-controls={popover.open ? panelId : undefined}
        onClick={() => popover.setOpen((value) => !value)}
      >
        <span className={styles.usageLabel}>{label || summary}</span>
        <span className={styles.usageCompact} aria-hidden="true">
          <UsageIcon size={16} />
          {count && <span>≈{count}</span>}
        </span>
      </button>
      {popover.open ? (
        <div
          id={panelId}
          className={`${controlStyles.menu} ${styles.rightMenu} ${styles.usagePanel}`}
          role="group"
          aria-label={estimate ? t("Before sending") : t("Session usage")}
          tabIndex={0}
        >
          {estimate && (
            <section>
              <strong>{t("Before sending")}</strong>
              <dl>
                <div>
                  <dt>{t("This message")}</dt>
                  <dd>≈{exact(estimate.draftTokens)}</dd>
                </div>
                <div>
                  <dt>{t("Context so far")}</dt>
                  <dd>
                    {estimate.contextTokens !== null
                      ? `≈${exact(estimate.contextTokens)}`
                      : t("Not reported")}
                  </dd>
                </div>
                {estimate.afterPercent !== null && estimate.window !== null ? (
                  <div>
                    <dt>{t("After sending")}</dt>
                    <dd>
                      {t("≈{percent}% of {window}", {
                        percent: estimate.afterPercent,
                        window: exact(estimate.window),
                      })}
                    </dd>
                  </div>
                ) : null}
                {estimate.attachments > 0 ? (
                  <div>
                    <dt>{t("Attachments")}</dt>
                    <dd>{t("Not counted")}</dd>
                  </div>
                ) : null}
              </dl>
              {nearlyFull && estimate.threshold !== null ? (
                <p className={styles.estimateWarning}>
                  {t(
                    "With this message the context reaches the server’s compaction threshold of about {threshold}, so it will compact older messages first.",
                    { threshold: exact(estimate.threshold) },
                  )}
                </p>
              ) : null}
              <p>
                {[
                  t(
                    "Estimated from the character count, the same way the server estimates its context. The model’s own count will differ.",
                  ),
                  estimate.contextSource === "prompt"
                    ? t(
                        "The context is the server’s most recently reported estimate, instructions and tool definitions included; it updates when the change passes a threshold, so it can lag.",
                      )
                    : estimate.contextSource === "transcript"
                      ? t(
                          "The context is the server’s estimate of the conversation so far; instructions and tool definitions sent with every request are not in it.",
                        )
                      : t(
                          "This server has not reported the context for this session.",
                        ),
                  estimate.window === null
                    ? t(
                        "The context window is known once this session replies while this page is open.",
                      )
                    : null,
                  t(
                    "Not included: the reply, and this turn’s tool calls and their output.",
                  ),
                  estimate.attachments > 0
                    ? t(
                        "{count} attachments are not counted; their size is only known once sent.",
                        { count: estimate.attachments },
                      )
                    : null,
                  t(
                    "Usage and the server’s estimated cost for this turn appear after the reply.",
                  ),
                ]
                  .filter(Boolean)
                  // Chinese sentences run on without a space after 。
                  .join(language === "zh" ? "" : " ")}
              </p>
            </section>
          )}
          {usage && (
            <section>
              <strong>{t("Session usage")}</strong>
              <dl>
                <div>
                  <dt>{t("Input tokens")}</dt>
                  <dd>{exact(usage.inputTokens)}</dd>
                </div>
                <div>
                  <dt>{t("Output tokens")}</dt>
                  <dd>{exact(usage.outputTokens)}</dd>
                </div>
                {usage.cachedTokens > 0 ? (
                  <div>
                    <dt>{t("Cached input tokens")}</dt>
                    <dd>{exact(usage.cachedTokens)}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>{t("Estimated cost")}</dt>
                  <dd>
                    {usage.plan
                      ? t("Included in plan")
                      : usage.costUsd !== undefined
                        ? formatUsd(usage.costUsd)
                        : t("Not reported")}
                  </dd>
                </div>
                {contextPercent !== null ? (
                  <div>
                    <dt>{t("Context window used")}</dt>
                    <dd>{contextPercent}%</dd>
                  </div>
                ) : null}
              </dl>
              <p>
                {t(
                  "Totals for this session as reported by the server. Cost is the server’s estimate from its price table, not a bill.",
                )}
              </p>
            </section>
          )}
        </div>
      ) : null}
    </div>
  );
}

function PaperclipIcon() {
  return (
    <svg {...svgProps(14, "0 0 16 16", undefined)}>
      <path d="m13.25 7.5-5.4 5.4a3.18 3.18 0 0 1-4.5-4.5l5.6-5.6a2.12 2.12 0 0 1 3 3L6.4 11.35a1.06 1.06 0 0 1-1.5-1.5L10 4.75" />
    </svg>
  );
}
