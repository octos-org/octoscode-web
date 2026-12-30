import { useCallback, useEffect, useState } from "react";
import type { OctosUiClient } from "@octos-org/octospace-client/protocol";
import type {
  ImChannelCommands,
  ImChannelView,
  ImCredentialsInput,
  ImPermissionProfile,
  ImProvider,
  TestImChannelResult,
} from "@octos-org/octospace-client/im-channels";
import { useUiLanguage } from "../preferences/ui-text.tsx";
import styles from "./ImChannelsSection.module.css";

interface ImChannelsSectionProps {
  client: OctosUiClient | null;
  workspaceRoot?: string;
}

interface ProviderMeta {
  id: ImProvider;
  code: string;
  badgeClass: string;
  titleZh: string;
  titleEn: string;
  modeZh: string;
  modeEn: string;
  descZh: string;
  descEn: string;
  defaultNameZh: string;
  defaultNameEn: string;
}

const PROVIDERS: readonly ProviderMeta[] = [
  {
    id: "feishu",
    code: "FS",
    badgeClass: styles.badgeFeishu ?? "",
    titleZh: "飞书 / Lark",
    titleEn: "Feishu / Lark",
    modeZh: "Webhook 签名",
    modeEn: "Signed Webhook",
    descZh: "企业自建应用事件订阅，支持单聊与群聊 @提及。",
    descEn: "Custom app events for DMs and group @mentions.",
    defaultNameZh: "飞书助手",
    defaultNameEn: "Feishu Bot",
  },
  {
    id: "wecom",
    code: "WC",
    badgeClass: styles.badgeWecom ?? "",
    titleZh: "企业微信",
    titleEn: "WeCom",
    modeZh: "SHA-1 回调",
    modeEn: "SHA-1 Callback",
    descZh: "接收消息回调与主动应用消息回复。",
    descEn: "Callback URL verification and enterprise app replies.",
    defaultNameZh: "企业微信助手",
    defaultNameEn: "WeCom Bot",
  },
  {
    id: "slack",
    code: "SL",
    badgeClass: styles.badgeSlack ?? "",
    titleZh: "Slack",
    titleEn: "Slack",
    modeZh: "HMAC-SHA256",
    modeEn: "HMAC-SHA256",
    descZh: "Events API 签名验证，自动按线程回复。",
    descEn: "Events API signing check with automatic thread replies.",
    defaultNameZh: "Slack Bot",
    defaultNameEn: "Slack Bot",
  },
  {
    id: "telegram",
    code: "TG",
    badgeClass: styles.badgeTelegram ?? "",
    titleZh: "Telegram",
    titleEn: "Telegram",
    modeZh: "内网长轮询",
    modeEn: "Long Polling",
    descZh: "默认支持无需公网域名的长轮询，也可切换 Webhook。",
    descEn: "Works behind NAT via long polling, or via secret webhook.",
    defaultNameZh: "Telegram Bot",
    defaultNameEn: "Telegram Bot",
  },
];

function providerMeta(id: ImProvider): ProviderMeta {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0]!;
}

interface FormState {
  editingId: string | null;
  provider: ImProvider;
  name: string;
  workspaceRoot: string;
  permissionProfile: ImPermissionProfile;
  requireMentionInGroups: boolean;
  pollingEnabled: boolean;
  allowedSenders: string;
  appId: string;
  appSecret: string;
  botToken: string;
  signingSecret: string;
  verificationToken: string;
  encryptKey: string;
  agentId: string;
  apiBaseUrl: string;
}

function createInitialForm(
  provider: ImProvider,
  zh: boolean,
  defaultWorkspace: string,
): FormState {
  const meta = providerMeta(provider);
  return {
    editingId: null,
    provider,
    name: zh ? meta.defaultNameZh : meta.defaultNameEn,
    workspaceRoot: defaultWorkspace,
    permissionProfile: "sandbox",
    requireMentionInGroups: true,
    pollingEnabled: provider === "telegram",
    allowedSenders: "",
    appId: "",
    appSecret: "",
    botToken: "",
    signingSecret: "",
    verificationToken: "",
    encryptKey: "",
    agentId: "",
    apiBaseUrl: "",
  };
}

function formFromChannel(ch: ImChannelView): FormState {
  return {
    editingId: ch.id,
    provider: ch.provider,
    name: ch.name,
    workspaceRoot: ch.workspace_root,
    permissionProfile: ch.permission_profile,
    requireMentionInGroups: ch.require_mention_in_groups,
    pollingEnabled: ch.polling_enabled,
    allowedSenders: ch.allowed_senders.join(", "),
    appId: ch.credentials.app_id ?? "",
    appSecret: "",
    botToken: "",
    signingSecret: "",
    verificationToken: "",
    encryptKey: "",
    agentId: ch.credentials.agent_id ?? "",
    apiBaseUrl: ch.credentials.api_base_url ?? "",
  };
}

export function ImChannelsSection({
  client,
  workspaceRoot = "",
}: ImChannelsSectionProps) {
  const language = useUiLanguage();
  const zh = language === "zh";

  const [commands, setCommands] = useState<ImChannelCommands | null>(null);
  const [channels, setChannels] = useState<ImChannelView[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testMessage, setTestMessage] = useState(
    zh
      ? "请用一句话介绍你能帮团队处理哪些日常工作？"
      : "In one sentence, how can you help our team day to day?",
  );
  const [testSendOutbound, setTestSendOutbound] = useState(false);
  const [testRunning, setTestRunning] = useState(false);
  const [testResults, setTestResults] = useState<
    Record<string, TestImChannelResult>
  >({});

  useEffect(() => {
    let active = true;
    if (!client) {
      setCommands(null);
      setChannels([]);
      return;
    }
    void client.imChannelCommands().then((cmd) => {
      if (active) setCommands(cmd);
    });
    return () => {
      active = false;
    };
  }, [client]);

  const reload = useCallback(async () => {
    if (!commands) return;
    setLoading(true);
    setError(null);
    try {
      const list = await commands.list();
      setChannels(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [commands]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const openCreate = (provider: ImProvider) => {
    setError(null);
    setForm(createInitialForm(provider, zh, workspaceRoot));
  };

  const openEdit = (ch: ImChannelView) => {
    setError(null);
    setForm(formFromChannel(ch));
  };

  const submitForm = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!commands || !form) return;
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setError(zh ? "请填写通道名称。" : "Channel name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const allowedSenders = form.allowedSenders
        .split(/[,，\n]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const credentials: ImCredentialsInput = {};
      const assignIfPresent = (
        key: keyof ImCredentialsInput,
        value: string,
        isSecret: boolean,
      ) => {
        const trimmed = value.trim();
        if (trimmed) {
          credentials[key] = trimmed;
        } else if (!form.editingId && !isSecret) {
          // omit empty on create
        } else if (form.editingId && !isSecret) {
          credentials[key] = "";
        }
      };

      assignIfPresent("app_id", form.appId, false);
      assignIfPresent("agent_id", form.agentId, false);
      assignIfPresent("api_base_url", form.apiBaseUrl, false);
      assignIfPresent("app_secret", form.appSecret, true);
      assignIfPresent("bot_token", form.botToken, true);
      assignIfPresent("signing_secret", form.signingSecret, true);
      assignIfPresent("verification_token", form.verificationToken, true);
      assignIfPresent("encrypt_key", form.encryptKey, true);

      const ws = form.workspaceRoot.trim();
      if (form.editingId) {
        const updated = await commands.update(form.editingId, {
          name: trimmedName,
          ...(ws ? { workspace_root: ws } : {}),
          permission_profile: form.permissionProfile,
          require_mention_in_groups: form.requireMentionInGroups,
          polling_enabled:
            form.provider === "telegram" ? form.pollingEnabled : false,
          allowed_senders: allowedSenders,
          ...(Object.keys(credentials).length > 0 ? { credentials } : {}),
        });
        setChannels((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
      } else {
        const created = await commands.create({
          provider: form.provider,
          name: trimmedName,
          enabled: true,
          ...(ws ? { workspace_root: ws } : {}),
          permission_profile: form.permissionProfile,
          require_mention_in_groups: form.requireMentionInGroups,
          polling_enabled:
            form.provider === "telegram" ? form.pollingEnabled : false,
          allowed_senders: allowedSenders,
          credentials,
        });
        setChannels((prev) => [created, ...prev]);
      }
      setForm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (ch: ImChannelView) => {
    if (!commands) return;
    setError(null);
    try {
      const updated = await commands.update(ch.id, { enabled: !ch.enabled });
      setChannels((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const rotateSecret = async (ch: ImChannelView) => {
    if (!commands) return;
    setError(null);
    try {
      const updated = await commands.update(ch.id, {
        rotate_webhook_secret: true,
      });
      setChannels((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const deleteChannel = async (id: string) => {
    if (!commands) return;
    setError(null);
    try {
      await commands.remove(id);
      setChannels((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
      if (testingId === id) setTestingId(null);
      if (form?.editingId === id) setForm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const copyWebhook = async (ch: ImChannelView) => {
    if (!commands) return;
    const url = commands.resolveWebhookUrl(ch.webhook_path);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(ch.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === ch.id ? null : current));
      }, 1800);
    } catch {
      setError(
        zh ? `请手动复制回调地址：${url}` : `Copy webhook URL manually: ${url}`,
      );
    }
  };

  const runTestTurn = async (ch: ImChannelView) => {
    if (!commands || !testMessage.trim()) return;
    setTestRunning(true);
    setError(null);
    try {
      const result = await commands.test(ch.id, {
        message: testMessage.trim(),
        send_outbound: testSendOutbound,
      });
      setTestResults((prev) => ({ ...prev, [ch.id]: result }));
      void reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTestRunning(false);
    }
  };

  const editingExisting = form?.editingId
    ? channels.find((c) => c.id === form.editingId)
    : undefined;

  if (!client) {
    return (
      <div className={styles.emptyState}>
        {zh
          ? "连接 Octos 服务器后即可配置 IM 通道。"
          : "Connect to an Octos server to configure IM channels."}
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.intro}>
        <div className={styles.introText}>
          <strong>
            {zh
              ? "原生 IM 通道桥接（无需额外中间件）"
              : "Native IM Channel Bridge"}
          </strong>
          <p>
            {zh
              ? "直接将飞书、企业微信、Slack 与 Telegram 接入 OctoSpace。每个聊天自动绑定独立会话与工作区权限，所有密钥仅保存在服务端 0600 配置文件中且永不回显。"
              : "Connect Feishu, WeCom, Slack, and Telegram directly into OctoSpace. Every chat maps to a workspace-scoped Octos session with cryptographic webhook verification and owner RBAC."}
          </p>
        </div>
      </div>

      <div className={styles.providerGrid}>
        {PROVIDERS.map((provider) => (
          <button
            key={provider.id}
            type="button"
            className={styles.providerCard}
            data-active={
              form !== null && !form.editingId && form.provider === provider.id
                ? "true"
                : "false"
            }
            onClick={() => openCreate(provider.id)}
          >
            <div className={styles.providerHead}>
              <span
                className={`${styles.providerBadge} ${provider.badgeClass}`}
              >
                {provider.code}
              </span>
              <span className={styles.providerMode}>
                {zh ? provider.modeZh : provider.modeEn}
              </span>
            </div>
            <strong>{zh ? provider.titleZh : provider.titleEn}</strong>
            <span>{zh ? provider.descZh : provider.descEn}</span>
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className={styles.errorBanner}>
          {error}
        </div>
      )}

      {form && (
        <form className={styles.formCard} onSubmit={(e) => void submitForm(e)}>
          <div className={styles.formHeader}>
            <h3>
              {form.editingId
                ? zh
                  ? `编辑 ${providerMeta(form.provider).titleZh} 通道`
                  : `Edit ${providerMeta(form.provider).titleEn} Channel`
                : zh
                  ? `新增 ${providerMeta(form.provider).titleZh} 通道`
                  : `Add ${providerMeta(form.provider).titleEn} Channel`}
            </h3>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={() => setForm(null)}
            >
              {zh ? "取消" : "Cancel"}
            </button>
          </div>

          <div className={styles.formGrid}>
            <div className={styles.field}>
              <label htmlFor="im-name">
                {zh ? "通道名称" : "Channel Name"}
              </label>
              <input
                id="im-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={zh ? "例如：飞书研发助理" : "e.g. Ops Assistant"}
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="im-perm">
                {zh ? "权限档案" : "Permission Profile"}
              </label>
              <select
                id="im-perm"
                value={form.permissionProfile}
                onChange={(e) =>
                  setForm({
                    ...form,
                    permissionProfile: e.target.value as ImPermissionProfile,
                  })
                }
              >
                <option value="sandbox">
                  {zh ? "沙箱模式 (推荐)" : "Sandbox (Recommended)"}
                </option>
                <option value="read_only">
                  {zh ? "只读模式" : "Read-only"}
                </option>
                <option value="full">
                  {zh ? "完全权限 (仅管理员)" : "Full (Admin only)"}
                </option>
              </select>
            </div>

            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label htmlFor="im-ws">
                {zh ? "绑定工作区目录" : "Bound Workspace Directory"}
              </label>
              <input
                id="im-ws"
                value={form.workspaceRoot}
                onChange={(e) =>
                  setForm({ ...form, workspaceRoot: e.target.value })
                }
                placeholder={
                  workspaceRoot ||
                  (zh ? "留空使用服务端默认工作区" : "Default server workspace")
                }
              />
            </div>

            {form.provider === "feishu" && (
              <>
                <div className={styles.field}>
                  <label htmlFor="im-app-id">App ID</label>
                  <input
                    id="im-app-id"
                    value={form.appId}
                    onChange={(e) =>
                      setForm({ ...form, appId: e.target.value })
                    }
                    placeholder="cli_a1b2c3..."
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="im-app-secret">App Secret</label>
                  <input
                    id="im-app-secret"
                    type="password"
                    value={form.appSecret}
                    onChange={(e) =>
                      setForm({ ...form, appSecret: e.target.value })
                    }
                    placeholder={
                      editingExisting?.credentials.has_app_secret
                        ? zh
                          ? "已保存（留空保持不变）"
                          : "Saved (leave blank to keep)"
                        : "••••••••"
                    }
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="im-verify-tok">
                    Verification Token ({zh ? "事件校验" : "Event Token"})
                  </label>
                  <input
                    id="im-verify-tok"
                    type="password"
                    value={form.verificationToken}
                    onChange={(e) =>
                      setForm({ ...form, verificationToken: e.target.value })
                    }
                    placeholder={
                      editingExisting?.credentials.has_verification_token
                        ? zh
                          ? "已保存（留空保持不变）"
                          : "Saved (leave blank to keep)"
                        : "v_token_..."
                    }
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="im-encrypt-key">
                    Encrypt Key (
                    {zh ? "可选，签名校验" : "Optional signature key"})
                  </label>
                  <input
                    id="im-encrypt-key"
                    type="password"
                    value={form.encryptKey}
                    onChange={(e) =>
                      setForm({ ...form, encryptKey: e.target.value })
                    }
                    placeholder={
                      editingExisting?.credentials.has_encrypt_key
                        ? zh
                          ? "已保存（留空保持不变）"
                          : "Saved (leave blank to keep)"
                        : zh
                          ? "未开启加密可留空"
                          : "Optional"
                    }
                  />
                </div>
              </>
            )}

            {form.provider === "wecom" && (
              <>
                <div className={styles.field}>
                  <label htmlFor="im-corp-id">CorpID</label>
                  <input
                    id="im-corp-id"
                    value={form.appId}
                    onChange={(e) =>
                      setForm({ ...form, appId: e.target.value })
                    }
                    placeholder="ww..."
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="im-corp-secret">CorpSecret</label>
                  <input
                    id="im-corp-secret"
                    type="password"
                    value={form.appSecret}
                    onChange={(e) =>
                      setForm({ ...form, appSecret: e.target.value })
                    }
                    placeholder={
                      editingExisting?.credentials.has_app_secret
                        ? zh
                          ? "已保存（留空保持不变）"
                          : "Saved (leave blank to keep)"
                        : "••••••••"
                    }
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="im-agent-id">AgentId</label>
                  <input
                    id="im-agent-id"
                    value={form.agentId}
                    onChange={(e) =>
                      setForm({ ...form, agentId: e.target.value })
                    }
                    placeholder="1000002"
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="im-wecom-token">
                    {zh ? "接收消息 Token (SHA-1 验签)" : "Callback Token"}
                  </label>
                  <input
                    id="im-wecom-token"
                    type="password"
                    value={form.verificationToken}
                    onChange={(e) =>
                      setForm({ ...form, verificationToken: e.target.value })
                    }
                    placeholder={
                      editingExisting?.credentials.has_verification_token
                        ? zh
                          ? "已保存（留空保持不变）"
                          : "Saved (leave blank to keep)"
                        : "callback_token"
                    }
                  />
                </div>
              </>
            )}

            {form.provider === "slack" && (
              <>
                <div className={styles.field}>
                  <label htmlFor="im-slack-token">Bot User OAuth Token</label>
                  <input
                    id="im-slack-token"
                    type="password"
                    value={form.botToken}
                    onChange={(e) =>
                      setForm({ ...form, botToken: e.target.value })
                    }
                    placeholder={
                      editingExisting?.credentials.has_bot_token
                        ? zh
                          ? "已保存（留空保持不变）"
                          : "Saved (leave blank to keep)"
                        : "xoxb-..."
                    }
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="im-slack-secret">Signing Secret</label>
                  <input
                    id="im-slack-secret"
                    type="password"
                    value={form.signingSecret}
                    onChange={(e) =>
                      setForm({ ...form, signingSecret: e.target.value })
                    }
                    placeholder={
                      editingExisting?.credentials.has_signing_secret
                        ? zh
                          ? "已保存（留空保持不变）"
                          : "Saved (leave blank to keep)"
                        : "signing_secret"
                    }
                  />
                </div>
              </>
            )}

            {form.provider === "telegram" && (
              <>
                <div className={styles.field}>
                  <label htmlFor="im-tg-token">Bot Token</label>
                  <input
                    id="im-tg-token"
                    type="password"
                    value={form.botToken}
                    onChange={(e) =>
                      setForm({ ...form, botToken: e.target.value })
                    }
                    placeholder={
                      editingExisting?.credentials.has_bot_token
                        ? zh
                          ? "已保存（留空保持不变）"
                          : "Saved (leave blank to keep)"
                        : "123456:ABC-DEF..."
                    }
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="im-tg-secret">
                    Webhook Secret Token (
                    {zh ? "仅 Webhook 模式可选" : "Optional"})
                  </label>
                  <input
                    id="im-tg-secret"
                    type="password"
                    value={form.verificationToken}
                    onChange={(e) =>
                      setForm({ ...form, verificationToken: e.target.value })
                    }
                    placeholder={
                      editingExisting?.credentials.has_verification_token
                        ? zh
                          ? "已保存（留空保持不变）"
                          : "Saved (leave blank to keep)"
                        : "X-Telegram-Bot-Api-Secret-Token"
                    }
                  />
                </div>
              </>
            )}

            <div className={styles.field}>
              <label htmlFor="im-senders">
                {zh
                  ? "允许的发送者 ID（可选，逗号分隔）"
                  : "Allowed Sender IDs (Optional, comma-separated)"}
              </label>
              <input
                id="im-senders"
                value={form.allowedSenders}
                onChange={(e) =>
                  setForm({ ...form, allowedSenders: e.target.value })
                }
                placeholder={zh ? "留空则允许所有成员" : "Leave empty for all"}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="im-base-url">
                {zh
                  ? "私有化 API 地址（可选）"
                  : "Custom API Base URL (Optional)"}
              </label>
              <input
                id="im-base-url"
                value={form.apiBaseUrl}
                onChange={(e) =>
                  setForm({ ...form, apiBaseUrl: e.target.value })
                }
                placeholder={
                  form.provider === "feishu"
                    ? "https://open.feishu.cn"
                    : form.provider === "wecom"
                      ? "https://qyapi.weixin.qq.com"
                      : form.provider === "slack"
                        ? "https://slack.com/api"
                        : "https://api.telegram.org"
                }
              />
            </div>
          </div>

          <div className={styles.toggleRow}>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={form.requireMentionInGroups}
                onChange={(e) =>
                  setForm({
                    ...form,
                    requireMentionInGroups: e.target.checked,
                  })
                }
              />
              {zh
                ? "群聊中仅在 @机器人 时触发"
                : "Require @mention in group chats"}
            </label>

            {form.provider === "telegram" && (
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={form.pollingEnabled}
                  onChange={(e) =>
                    setForm({ ...form, pollingEnabled: e.target.checked })
                  }
                />
                {zh
                  ? "启用内网长轮询（无需公网 Webhook）"
                  : "Enable long polling (no public webhook required)"}
              </label>
            )}
          </div>

          <div className={styles.formActions}>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={() => setForm(null)}
            >
              {zh ? "取消" : "Cancel"}
            </button>
            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={saving}
            >
              {saving
                ? zh
                  ? "保存中…"
                  : "Saving…"
                : form.editingId
                  ? zh
                    ? "保存修改"
                    : "Save changes"
                  : zh
                    ? "创建通道"
                    : "Create channel"}
            </button>
          </div>
        </form>
      )}

      <section className={styles.listSection}>
        <div className={styles.listHeader}>
          <h3>
            {zh
              ? `已配置的 IM 通道 (${channels.length})`
              : `Configured IM Channels (${channels.length})`}
          </h3>
          <button
            type="button"
            className={styles.ghostBtn}
            onClick={() => void reload()}
            disabled={loading}
          >
            {loading
              ? zh
                ? "刷新中…"
                : "Refreshing…"
              : zh
                ? "刷新"
                : "Refresh"}
          </button>
        </div>

        {channels.length === 0 ? (
          <div className={styles.emptyState}>
            {zh
              ? "还没有配置 IM 通道。点击上方飞书、企业微信、Slack 或 Telegram 卡片即可快速接入。"
              : "No IM channels configured yet. Pick Feishu, WeCom, Slack, or Telegram above to get started."}
          </div>
        ) : (
          <div className={styles.channelList}>
            {channels.map((ch) => {
              const meta = providerMeta(ch.provider);
              const webhookUrl = commands
                ? commands.resolveWebhookUrl(ch.webhook_path)
                : ch.webhook_path;
              const testRes = testResults[ch.id];
              const secretBadges = [
                ch.credentials.has_app_secret && "App Secret",
                ch.credentials.has_bot_token && "Bot Token",
                ch.credentials.has_signing_secret && "Signing Secret",
                ch.credentials.has_verification_token && "Verify Token",
                ch.credentials.has_encrypt_key && "Encrypt Key",
              ].filter(Boolean) as string[];

              return (
                <article key={ch.id} className={styles.channelCard}>
                  <div className={styles.channelTop}>
                    <span
                      className={`${styles.providerBadge} ${meta.badgeClass}`}
                    >
                      {meta.code}
                    </span>
                    <div className={styles.channelTitle}>
                      <div className={styles.channelTitleRow}>
                        <strong>{ch.name}</strong>
                        <span
                          className={`${styles.statusPill} ${
                            ch.enabled ? styles.statusOn : styles.statusOff
                          }`}
                        >
                          {!ch.enabled
                            ? zh
                              ? "已停用"
                              : "Paused"
                            : ch.stats.polling_active
                              ? zh
                                ? "长轮询在线"
                                : "Polling active"
                              : zh
                                ? "运行中"
                                : "Active"}
                        </span>
                      </div>
                      <span
                        className={styles.metaLine}
                        title={ch.workspace_root}
                      >
                        {zh ? meta.titleZh : meta.titleEn} · {ch.workspace_root}
                      </span>
                    </div>
                  </div>

                  <div className={styles.chipRow}>
                    <span className={styles.chip}>
                      {zh ? "权限：" : "Profile: "}
                      {ch.permission_profile}
                    </span>
                    <span className={styles.chip}>
                      {ch.require_mention_in_groups
                        ? zh
                          ? "群聊需 @提及"
                          : "Group @mention"
                        : zh
                          ? "群聊全量响应"
                          : "All group messages"}
                    </span>
                    {ch.allowed_senders.length > 0 && (
                      <span className={styles.chip}>
                        {zh
                          ? `白名单 ${ch.allowed_senders.length} 人`
                          : `${ch.allowed_senders.length} allowed senders`}
                      </span>
                    )}
                    {secretBadges.map((label) => (
                      <span key={label} className={styles.chip}>
                        ✓ {label}
                      </span>
                    ))}
                  </div>

                  <div className={styles.webhookRow}>
                    <code title={webhookUrl}>{webhookUrl}</code>
                    <button
                      type="button"
                      className={styles.compactBtn}
                      onClick={() => void copyWebhook(ch)}
                    >
                      {copiedId === ch.id
                        ? zh
                          ? "已复制"
                          : "Copied"
                        : zh
                          ? "复制 Webhook"
                          : "Copy Webhook"}
                    </button>
                    <button
                      type="button"
                      className={styles.compactBtn}
                      onClick={() => void rotateSecret(ch)}
                    >
                      {zh ? "轮换路径" : "Rotate"}
                    </button>
                  </div>

                  {ch.stats.last_error && (
                    <div className={styles.errorBanner}>
                      {zh ? "最近错误：" : "Last error: "}
                      {ch.stats.last_error}
                    </div>
                  )}

                  <div className={styles.channelFooter}>
                    <span className={styles.statsText}>
                      {zh
                        ? `已收 ${ch.stats.messages_received} 条 · 已回 ${ch.stats.replies_sent} 条`
                        : `${ch.stats.messages_received} received · ${ch.stats.replies_sent} replied`}
                    </span>

                    <div className={styles.actionRow}>
                      <button
                        type="button"
                        className={styles.ghostBtn}
                        onClick={() =>
                          setTestingId(testingId === ch.id ? null : ch.id)
                        }
                        disabled={!ch.enabled}
                      >
                        {zh ? "测试对话" : "Test"}
                      </button>
                      <button
                        type="button"
                        className={styles.ghostBtn}
                        onClick={() => void toggleEnabled(ch)}
                      >
                        {ch.enabled
                          ? zh
                            ? "停用"
                            : "Pause"
                          : zh
                            ? "启用"
                            : "Enable"}
                      </button>
                      <button
                        type="button"
                        className={styles.ghostBtn}
                        onClick={() => openEdit(ch)}
                      >
                        {zh ? "编辑" : "Edit"}
                      </button>
                      {confirmDeleteId === ch.id ? (
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          onClick={() => void deleteChannel(ch.id)}
                        >
                          {zh ? "确认删除" : "Confirm delete"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          onClick={() => setConfirmDeleteId(ch.id)}
                        >
                          {zh ? "删除" : "Delete"}
                        </button>
                      )}
                    </div>
                  </div>

                  {testingId === ch.id && (
                    <div className={styles.testPanel}>
                      <div className={styles.testRow}>
                        <input
                          value={testMessage}
                          onChange={(e) => setTestMessage(e.target.value)}
                          placeholder={
                            zh
                              ? "输入模拟 IM 消息，调用真实 Octos 模型验证会话桥接"
                              : "Enter a simulated IM message to run a real Octos turn"
                          }
                        />
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          disabled={testRunning || !testMessage.trim()}
                          onClick={() => void runTestTurn(ch)}
                        >
                          {testRunning
                            ? zh
                              ? "对话中…"
                              : "Running…"
                            : zh
                              ? "发送测试"
                              : "Send test"}
                        </button>
                      </div>
                      <label className={styles.checkboxLabel}>
                        <input
                          type="checkbox"
                          checked={testSendOutbound}
                          onChange={(e) =>
                            setTestSendOutbound(e.target.checked)
                          }
                        />
                        {zh
                          ? "同时向外部 IM 平台发送真实出站回复（需先配置有效凭证）"
                          : "Also deliver outbound reply to the IM platform (requires valid credentials)"}
                      </label>
                      {testRes && (
                        <div className={styles.testReply}>
                          <div>{testRes.reply}</div>
                          <div className={styles.testReplyMeta}>
                            session={testRes.session_id} · turn=
                            {testRes.turn_id}
                            {testRes.delivered_outbound
                              ? " · outbound=delivered"
                              : ""}
                            {testRes.outbound_error
                              ? ` · outbound_error=${testRes.outbound_error}`
                              : ""}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
