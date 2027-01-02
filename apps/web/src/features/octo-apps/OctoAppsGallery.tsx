import type { Goal, GoalCommands } from "@octos-org/octospace-client/goals";
import type { ImChannelView } from "@octos-org/octospace-client/im-channels";
import { useMemo, useState, type FormEvent } from "react";
import { detectBrowserTimezone } from "../goals/goal-schedule.ts";
import {
  OCTO_APPS,
  defaultValuesForApp,
  preferredOnlineChannel,
  resolveMcpDependency,
  type OctoAppCategory,
  type OctoAppConnectorInfo,
  type OctoAppIconKind,
  type OctoAppRecipe,
} from "./catalog.ts";
import styles from "./OctoAppsGallery.module.css";

export interface OctoAppsGalleryProps {
  goalCommands: Promise<GoalCommands> | GoalCommands | null;
  goals: readonly Goal[];
  connectors: readonly OctoAppConnectorInfo[];
  channels: readonly ImChannelView[];
  workspaceRoot: string | null;
  zh: boolean;
  /** Optional external search filter (e.g. from DiscoveryPage's top search bar). */
  searchQuery?: string;
  onEnabled?: (created: Goal) => void;
  onOpenConnectors?: () => void;
  onOpenImSettings?: () => void;
  onOpenGoals?: () => void;
}

function AppIcon({ kind }: { kind: OctoAppIconKind }) {
  switch (kind) {
    case "github-pr":
      return (
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="5.5" cy="5" r="2" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="5.5" cy="15" r="2" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="14.5" cy="15" r="2" stroke="currentColor" strokeWidth="1.5" />
          <path
            d="M5.5 7v6M14.5 13V8.2a2.5 2.5 0 0 0-2.5-2.5H9.5m0 0L11.5 3.7M9.5 5.7l2 2"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "calendar":
      return (
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <rect x="3" y="4.5" width="14" height="12.5" rx="2.2" stroke="currentColor" strokeWidth="1.5" />
          <path d="M6.5 2.8v3M13.5 2.8v3M3 8.5h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="10" cy="12.5" r="1.4" fill="currentColor" />
        </svg>
      );
    case "mail":
      return (
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <rect x="2.8" y="4.5" width="14.4" height="11" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <path d="m3.5 5.8 6.5 5 6.5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "webhook":
      return (
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M11 3.2 5.2 11h4.6l-1 5.8L14.8 9h-4.6L11 3.2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case "im":
      return (
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M4.2 5.2h11.6a1.6 1.6 0 0 1 1.6 1.6v6.4a1.6 1.6 0 0 1-1.6 1.6H8.8l-3.6 2.5v-2.5H4.2a1.6 1.6 0 0 1-1.6-1.6V6.8a1.6 1.6 0 0 1 1.6-1.6Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case "news":
      return (
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <rect x="3" y="4" width="14" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <path d="M6.5 8h7M6.5 11.5h4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "trend":
      return (
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M3.5 14l4.2-4.2 3 2.8L16.5 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12.5 6h4v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "doc":
      return (
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M6 3.5h5.5L15 7v9.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M7.5 10.5h5M7.5 13.5h3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}

function accentClass(accent: OctoAppRecipe["accent"]): string {
  switch (accent) {
    case "blue":
      return styles.accentBlue ?? "";
    case "green":
      return styles.accentGreen ?? "";
    case "orange":
      return styles.accentOrange ?? "";
    case "purple":
      return styles.accentPurple ?? "";
  }
}

export function OctoAppsGallery({
  goalCommands,
  goals,
  connectors,
  channels,
  workspaceRoot,
  zh,
  searchQuery = "",
  onEnabled,
  onOpenConnectors,
  onOpenImSettings,
  onOpenGoals,
}: OctoAppsGalleryProps) {
  const [category, setCategory] = useState<OctoAppCategory>("all");
  const [activeApp, setActiveApp] = useState<OctoAppRecipe | null>(null);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [deliverToIm, setDeliverToIm] = useState(true);
  const [channelId, setChannelId] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdGoal, setCreatedGoal] = useState<Goal | null>(null);
  const [copiedKey, setCopiedKey] = useState<"url" | "secret" | null>(null);
  const [runningTest, setRunningTest] = useState(false);

  const browserTz = useMemo(() => detectBrowserTimezone(), []);
  const defaultChannel = useMemo(
    () => preferredOnlineChannel(channels),
    [channels],
  );

  const visibleApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return OCTO_APPS.filter((app) => {
      if (category !== "all" && app.category !== category) return false;
      if (!q) return true;
      return (
        app.nameZh.toLowerCase().includes(q) ||
        app.nameEn.toLowerCase().includes(q) ||
        app.taglineZh.toLowerCase().includes(q) ||
        app.taglineEn.toLowerCase().includes(q) ||
        app.badgeZh.toLowerCase().includes(q) ||
        app.badgeEn.toLowerCase().includes(q)
      );
    });
  }, [category, searchQuery]);

  const openSetup = (app: OctoAppRecipe) => {
    setActiveApp(app);
    setValues(defaultValuesForApp(app, zh));
    const pref = defaultChannel;
    setDeliverToIm(Boolean(pref) || Boolean(app.requiresImSource));
    setChannelId(pref?.id ?? channels[0]?.id ?? "");
    setFormError(null);
    setCreatedGoal(null);
    setCopiedKey(null);
    setRunningTest(false);
  };

  const closeSetup = () => {
    if (saving) return;
    setActiveApp(null);
    setCreatedGoal(null);
    setFormError(null);
  };

  const activeDep = useMemo(
    () => (activeApp ? resolveMcpDependency(activeApp, connectors) : null),
    [activeApp, connectors],
  );

  const selectedChannel = useMemo(
    () => channels.find((c) => c.id === channelId) ?? null,
    [channels, channelId],
  );

  const handleEnable = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeApp || !goalCommands) return;
    const validationErr = activeApp.validate?.(values, zh) ?? null;
    if (validationErr) {
      setFormError(validationErr);
      return;
    }
    if (activeApp.requiresImSource && !channelId) {
      setFormError(
        zh
          ? "请先配置并选择一个飞书 / Telegram IM 通道。"
          : "Configure and select an IM channel first.",
      );
      return;
    }
    const useIm = (deliverToIm || Boolean(activeApp.requiresImSource)) && Boolean(channelId);
    const draft = activeApp.compile({
      values,
      connector: activeDep?.connector ?? null,
      deliveryChannelId: useIm ? channelId : null,
      deliveryChatId:
        useIm && selectedChannel?.recent_chats?.[0]?.chat_id
          ? selectedChannel.recent_chats[0].chat_id
          : null,
      workspaceRoot,
      timezone: browserTz,
      zh,
    });

    setSaving(true);
    setFormError(null);
    try {
      const api = await goalCommands;
      const created = await api.create(draft);
      setCreatedGoal(created);
      onEnabled?.(created);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRunCreatedNow = async () => {
    if (!createdGoal || !goalCommands || runningTest) return;
    setRunningTest(true);
    setFormError(null);
    try {
      const api = await goalCommands;
      const updated = await api.runNow(createdGoal.id);
      setCreatedGoal(updated);
      onEnabled?.(updated);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunningTest(false);
    }
  };

  const copyText = (text: string, key: "url" | "secret") => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    });
  };

  return (
    <div className={styles.root} data-octo-apps-gallery>
      <div className={styles.filterRow}>
        <div className={styles.pills} role="tablist" aria-label={zh ? "筛选应用分类" : "Filter app category"}>
          {(
            [
              ["all", zh ? "全部应用" : "All apps"],
              ["dev", zh ? "研发协作" : "Dev & GitHub"],
              ["workspace", zh ? "日程与邮件" : "Workspace"],
              ["im", zh ? "群聊守护" : "IM Watchers"],
              ["briefing", zh ? "简报与出版" : "Briefings"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={category === key}
              className={`${styles.pill} ${category === key ? styles.pillActive : ""}`}
              onClick={() => setCategory(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.grid}>
        {visibleApps.map((app) => {
          const dep = resolveMcpDependency(app, connectors);
          const runningCount = goals.filter(
            (g) =>
              (g.status === "active" || g.status === "waiting_approval") &&
              app.matchesGoal(g),
          ).length;
          const imReady = !app.requiresImSource || channels.some((c) => c.enabled);
          const depReady = (dep ? dep.connected : true) && imReady;

          return (
            <article
              key={app.id}
              data-octo-app-card={app.id}
              className={`${styles.card} ${runningCount > 0 ? styles.cardRunning : ""}`}
            >
              <div className={styles.cardTop}>
                <span className={`${styles.iconTile} ${accentClass(app.accent)}`}>
                  <AppIcon kind={app.icon} />
                </span>
                <div className={styles.cardHeadBody}>
                  <div className={styles.cardTitleRow}>
                    <span className={styles.cardTitle}>
                      {zh ? app.nameZh : app.nameEn}
                    </span>
                    {runningCount > 0 ? (
                      <span className={`${styles.badge} ${styles.badgeLive}`}>
                        {zh ? `运行中 · ${runningCount}` : `Active · ${runningCount}`}
                      </span>
                    ) : (
                      <span className={styles.badge}>
                        {zh ? app.badgeZh : app.badgeEn}
                      </span>
                    )}
                  </div>
                  <p className={styles.tagline}>
                    {zh ? app.taglineZh : app.taglineEn}
                  </p>
                </div>
              </div>

              <div className={styles.cardFooter}>
                <span className={styles.depChip}>
                  <span
                    className={`${styles.dot} ${depReady ? styles.dotOk : styles.dotWarn}`}
                  />
                  <span>
                    {dep
                      ? dep.connected
                        ? zh
                          ? `${dep.requirement.labelZh} 已就绪`
                          : `${dep.requirement.labelEn} ready`
                        : zh
                          ? `需先连接 ${dep.requirement.labelZh}`
                          : `Requires ${dep.requirement.labelEn}`
                      : app.requiresImSource
                        ? imReady
                          ? zh
                            ? "IM 通道已就绪"
                            : "IM channel ready"
                          : zh
                            ? "需先配置 IM 通道"
                            : "Requires IM channel"
                        : zh
                          ? "开箱即用 · 无需额外授权"
                          : "Ready out of the box"}
                  </span>
                </span>

                <button
                  type="button"
                  className={`${styles.btn} ${
                    runningCount > 0 ? styles.btnTinted : styles.btnPrimary
                  }`}
                  disabled={!goalCommands}
                  onClick={() => openSetup(app)}
                >
                  {runningCount > 0
                    ? zh
                      ? "+ 再启用一个"
                      : "+ Add another"
                    : zh
                      ? "一键开启"
                      : "Enable app"}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* 1-Step App Setup Modal */}
      {activeApp ? (
        <div
          className={styles.backdrop}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeSetup();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="octo-app-modal-title"
            className={styles.modal}
            data-octo-app-modal={activeApp.id}
          >
            <div className={styles.modalHead}>
              <div className={styles.modalHeadLeft}>
                <span className={`${styles.iconTile} ${accentClass(activeApp.accent)}`}>
                  <AppIcon kind={activeApp.icon} />
                </span>
                <div>
                  <h3 id="octo-app-modal-title" className={styles.modalTitle}>
                    {zh ? activeApp.nameZh : activeApp.nameEn}
                  </h3>
                  <p className={styles.modalSub}>
                    {zh ? activeApp.taglineZh : activeApp.taglineEn}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnGhost}`}
                onClick={closeSetup}
                aria-label={zh ? "关闭" : "Close"}
              >
                ✕
              </button>
            </div>

            {createdGoal ? (
              <div className={styles.modalBody}>
                <div className={styles.successBox} data-octo-app-created>
                  <span className={styles.successTitle}>
                    {zh
                      ? `✓ 已开启「${createdGoal.title}」`
                      : `✓ Enabled "${createdGoal.title}"`}
                  </span>
                  {createdGoal.webhookPath ? (
                    <>
                      <span className={styles.modalSub}>
                        {zh
                          ? "复制下方签名地址到 GitHub 仓库 Settings → Webhooks（Content type 选 application/json）："
                          : "Copy this signed URL into GitHub Repo Settings → Webhooks (Content type: application/json):"}
                      </span>
                      <div className={styles.codeRow}>
                        <code className={styles.codeBox}>
                          {`${window.location.origin}${createdGoal.webhookPath}`}
                        </code>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnTinted}`}
                          onClick={() =>
                            copyText(
                              `${window.location.origin}${createdGoal.webhookPath}`,
                              "url",
                            )
                          }
                        >
                          {copiedKey === "url"
                            ? zh
                              ? "已复制"
                              : "Copied"
                            : zh
                              ? "复制 URL"
                              : "Copy URL"}
                        </button>
                      </div>
                      {createdGoal.webhookSecret ? (
                        <div className={styles.codeRow}>
                          <code className={styles.codeBox}>
                            {`Secret: ${createdGoal.webhookSecret}`}
                          </code>
                          <button
                            type="button"
                            className={styles.btn}
                            onClick={() =>
                              copyText(createdGoal.webhookSecret!, "secret")
                            }
                          >
                            {copiedKey === "secret"
                              ? zh
                                ? "已复制"
                                : "Copied"
                              : zh
                                ? "复制 Secret"
                                : "Copy secret"}
                          </button>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <span className={styles.modalSub}>
                      {zh
                        ? "后台已自动开始监听/调度，无新变化时零 Token；命中事件后会自动分析并推送结果。"
                        : "Running quietly in the background with zero idle tokens; will notify you as soon as an event matches."}
                    </span>
                  )}
                </div>

                {formError ? (
                  <div className={styles.errorBox}>{formError}</div>
                ) : null}

                <div className={styles.modalFooter} style={{ padding: 0, border: 0 }}>
                  {!createdGoal.webhookPath ? (
                    <button
                      type="button"
                      className={styles.btn}
                      disabled={runningTest}
                      onClick={() => void handleRunCreatedNow()}
                    >
                      {runningTest
                        ? zh
                          ? "正在试跑…"
                          : "Running test…"
                        : zh
                          ? "立即试跑一次"
                          : "Test run now"}
                    </button>
                  ) : null}
                  <div className={styles.footerRight}>
                    {onOpenGoals ? (
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnPrimary}`}
                        onClick={() => {
                          closeSetup();
                          onOpenGoals();
                        }}
                      >
                        {zh ? "查看运行中的应用 →" : "View active apps →"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnPrimary}`}
                        onClick={closeSetup}
                      >
                        {zh ? "完成" : "Done"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleEnable(e)}>
                <div className={styles.modalBody}>
                  {/* Dependency Status Strip */}
                  {activeDep ? (
                    <div
                      className={`${styles.depStrip} ${
                        !activeDep.connected ? styles.depStripWarn : ""
                      }`}
                    >
                      <span className={styles.depChip}>
                        <span
                          className={`${styles.dot} ${
                            activeDep.connected ? styles.dotOk : styles.dotWarn
                          }`}
                        />
                        <span>
                          {activeDep.connected
                            ? zh
                              ? `已自动绑定 ${activeDep.connector?.name ?? activeDep.requirement.labelZh}`
                              : `Auto-bound to ${activeDep.connector?.name ?? activeDep.requirement.labelEn}`
                            : zh
                              ? `尚未连接 ${activeDep.requirement.labelZh}（连接后即可生效）`
                              : `${activeDep.requirement.labelEn} is not connected yet`}
                        </span>
                      </span>
                      {!activeDep.connected && onOpenConnectors ? (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnTinted}`}
                          onClick={() => {
                            closeSetup();
                            onOpenConnectors();
                          }}
                        >
                          {zh ? "去连接 / 授权 →" : "Connect →"}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {formError ? (
                    <div className={styles.errorBox} role="alert">
                      {formError}
                    </div>
                  ) : null}

                  {/* 1-2 Human-Friendly Fields */}
                  {activeApp.fields.map((field) => {
                    if (field.kind === "checkbox") {
                      return (
                        <label key={field.key} className={styles.checkRow}>
                          <input
                            type="checkbox"
                            checked={Boolean(values[field.key])}
                            onChange={(e) =>
                              setValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.checked,
                              }))
                            }
                          />
                          <span>{zh ? field.labelZh : field.labelEn}</span>
                        </label>
                      );
                    }
                    if (field.kind === "select") {
                      return (
                        <label key={field.key} className={styles.field}>
                          <span className={styles.fieldLabel}>
                            {zh ? field.labelZh : field.labelEn}
                          </span>
                          <select
                            className={styles.select}
                            value={String(values[field.key] ?? field.defaultValue)}
                            onChange={(e) =>
                              setValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                          >
                            {(field.options ?? []).map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {zh ? opt.labelZh : opt.labelEn}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    }
                    return (
                      <label key={field.key} className={styles.field}>
                        <span className={styles.fieldLabel}>
                          {zh ? field.labelZh : field.labelEn}
                        </span>
                        <input
                          type={field.kind === "time" ? "time" : "text"}
                          className={styles.input}
                          required={field.required}
                          value={String(values[field.key] ?? "")}
                          placeholder={
                            zh ? field.placeholderZh : field.placeholderEn
                          }
                          onChange={(e) =>
                            setValues((prev) => ({
                              ...prev,
                              [field.key]: e.target.value,
                            }))
                          }
                        />
                      </label>
                    );
                  })}

                  {/* Simple IM Delivery Selector */}
                  <div className={styles.imRow}>
                    <div className={styles.imRowHead}>
                      <span>
                        {activeApp.requiresImSource
                          ? zh
                            ? "监听与汇报 IM 通道"
                            : "Watched IM channel"
                          : zh
                            ? "自动推送到手机 IM"
                            : "Deliver notifications to IM"}
                      </span>
                      {!activeApp.requiresImSource ? (
                        <input
                          type="checkbox"
                          checked={deliverToIm}
                          onChange={(e) => setDeliverToIm(e.target.checked)}
                          aria-label={zh ? "开启 IM 推送" : "Enable IM delivery"}
                        />
                      ) : null}
                    </div>
                    {deliverToIm || activeApp.requiresImSource ? (
                      channels.length > 0 ? (
                        <select
                          className={styles.select}
                          value={channelId}
                          onChange={(e) => setChannelId(e.target.value)}
                        >
                          {channels.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              {ch.name}
                              {ch.recent_chats?.[0]?.last_sender_name
                                ? ` · ${ch.recent_chats[0].last_sender_name}`
                                : ""}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className={styles.depStrip}>
                          <span>
                            {zh
                              ? "尚未连接 Telegram / 飞书通道"
                              : "No Telegram / Feishu channel connected yet"}
                          </span>
                          {onOpenImSettings ? (
                            <button
                              type="button"
                              className={styles.btn}
                              onClick={() => {
                                closeSetup();
                                onOpenImSettings();
                              }}
                            >
                              {zh ? "去配置 IM →" : "Setup IM →"}
                            </button>
                          ) : null}
                        </div>
                      )
                    ) : null}
                  </div>
                </div>

                <div className={styles.modalFooter}>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={closeSetup}
                    disabled={saving}
                  >
                    {zh ? "取消" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    disabled={
                      saving ||
                      (Boolean(activeDep?.requirement.required) &&
                        !activeDep?.connected)
                    }
                  >
                    {saving
                      ? zh
                        ? "正在开启…"
                        : "Enabling…"
                      : zh
                        ? "一键开启应用"
                        : "Enable app"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
