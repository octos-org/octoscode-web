import { useCallback, useEffect, useRef, useState } from "react";
import type { OctosUiClient } from "@octos-org/octospace-client/protocol";
import type {
  ImChannelCommands,
  ImChannelView,
  ImCredentialsInput,
  ImPermissionProfile,
  ImProvider,
  QrSvgPayload,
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
    id: "wechat",
    code: "WX",
    badgeClass: styles.badgeWechat ?? "",
    titleZh: "个人微信（扫码直连）",
    titleEn: "WeChat (QR Login)",
    modeZh: "扫码长轮询",
    modeEn: "QR Long Poll",
    descZh: "手机微信扫码即连，无需公网域名，支持语音文字消息与定时推送。",
    descEn:
      "Scan QR with WeChat to connect behind NAT; supports voice/text and scheduled delivery.",
    defaultNameZh: "微信助手",
    defaultNameEn: "WeChat Bot",
  },
  {
    id: "feishu",
    code: "FS",
    badgeClass: styles.badgeFeishu ?? "",
    titleZh: "飞书 / Lark",
    titleEn: "Feishu / Lark",
    modeZh: "WS 长连接",
    modeEn: "WS Long Conn",
    descZh:
      "默认使用免公网 WebSocket 长连接，支持图文语音附件双向收发与卡片回复。",
    descEn:
      "WebSocket long connection by default (no public URL), with media/voice & Markdown cards.",
    defaultNameZh: "飞书助手",
    defaultNameEn: "Feishu Bot",
  },
  {
    id: "telegram",
    code: "TG",
    badgeClass: styles.badgeTelegram ?? "",
    titleZh: "Telegram",
    titleEn: "Telegram",
    modeZh: "内网长轮询",
    modeEn: "Long Polling",
    descZh:
      "默认免公网长轮询，支持语音 OASP ASR 转写、文件/图片双向收发与 HTML 排版。",
    descEn:
      "NAT-friendly long polling with voice ASR, photo/document transfers, and HTML formatting.",
    defaultNameZh: "Telegram Bot",
    defaultNameEn: "Telegram Bot",
  },
  {
    id: "wecom",
    code: "WC",
    badgeClass: styles.badgeWecom ?? "",
    titleZh: "企业微信",
    titleEn: "WeCom",
    modeZh: "SHA-1 回调",
    modeEn: "SHA-1 Callback",
    descZh: "接收企业微信应用消息回调与主动应用消息回复。",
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
];

function providerMeta(id: ImProvider): ProviderMeta {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0]!;
}

function supportsLongConnection(provider: ImProvider): boolean {
  return (
    provider === "feishu" || provider === "telegram" || provider === "wechat"
  );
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

interface QrLoginState {
  channelId: string;
  sessionKey: string;
  qr: QrSvgPayload;
  status: "loading" | "wait" | "scanned" | "confirmed" | "expired" | "error";
  error?: string;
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
    pollingEnabled: supportsLongConnection(provider),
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

function connectionStatusLabel(
  ch: ImChannelView,
  zh: boolean,
): { label: string; tone: "on" | "off" | "warn" | "err" } {
  if (!ch.enabled) {
    return { label: zh ? "已停用" : "Paused", tone: "off" };
  }
  const state = ch.stats.connection_state ?? "";
  if (ch.provider === "wechat" && !ch.credentials.has_bot_token) {
    return { label: zh ? "待扫码登录" : "Awaiting QR scan", tone: "warn" };
  }
  if (state === "connected") {
    return { label: zh ? "WS 已连接" : "WS connected", tone: "on" };
  }
  if (state === "polling" || ch.stats.polling_active) {
    return { label: zh ? "长轮询在线" : "Polling active", tone: "on" };
  }
  if (state === "connecting") {
    return { label: zh ? "连接中…" : "Connecting…", tone: "warn" };
  }
  if (state === "error") {
    return { label: zh ? "连接异常" : "Connection error", tone: "err" };
  }
  if (ch.polling_enabled && supportsLongConnection(ch.provider)) {
    return { label: zh ? "等待连接" : "Waiting", tone: "warn" };
  }
  return { label: zh ? "Webhook 就绪" : "Webhook ready", tone: "on" };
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
  const [testChatId, setTestChatId] = useState("");
  const [testMessage, setTestMessage] = useState(
    zh
      ? "请用一句话介绍你能帮团队处理哪些日常工作？"
      : "In one sentence, how can you help our team day to day?",
  );
  const [testSendOutbound, setTestSendOutbound] = useState(false);
  const [testRunning, setTestRunning] = useState(false);
  const [directSending, setDirectSending] = useState(false);
  const [directSentNote, setDirectSentNote] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, TestImChannelResult>
  >({});
  const [qrLogin, setQrLogin] = useState<QrLoginState | null>(null);
  const [settleUntil, setSettleUntil] = useState(0);
  const qrPollTimerRef = useRef<number | null>(null);
  const qrPollBusyRef = useRef(false);

  const triggerStatusSettle = useCallback(() => {
    setSettleUntil(Date.now() + 9000);
  }, []);

  const stopQrPolling = useCallback(() => {
    if (qrPollTimerRef.current !== null) {
      window.clearInterval(qrPollTimerRef.current);
      qrPollTimerRef.current = null;
    }
    qrPollBusyRef.current = false;
  }, []);

  useEffect(() => {
    return () => stopQrPolling();
  }, [stopQrPolling]);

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

  const hasPendingConnection = channels.some((ch) => {
    if (!ch.enabled || !ch.polling_enabled) return false;
    if (ch.provider === "wechat" && !ch.credentials.has_bot_token) return false;
    const st = ch.stats.connection_state;
    return st === "connecting" || st === "disconnected";
  });

  // Gently poll live connection status while a channel is handshaking or right
  // after creating/updating/toggling a channel so users don't have to click Refresh.
  useEffect(() => {
    if (!commands) return;
    const remaining = settleUntil - Date.now();
    if (!hasPendingConnection && remaining <= 0) return;
    let active = true;
    const silentRefresh = () => {
      if (document.visibilityState !== "visible") return;
      void commands
        .list()
        .then((list) => {
          if (active) setChannels(list);
        })
        .catch(() => {
          // Transient poll errors will retry on the next tick.
        });
    };
    const intervalId = window.setInterval(silentRefresh, 2000);
    const settleTimer =
      remaining > 0
        ? window.setTimeout(() => {
            if (active) {
              silentRefresh();
              setSettleUntil(0);
            }
          }, remaining + 100)
        : null;
    return () => {
      active = false;
      window.clearInterval(intervalId);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
    };
  }, [commands, hasPendingConnection, settleUntil]);

  const startWechatQr = useCallback(
    async (channelId: string) => {
      if (!commands) return;
      stopQrPolling();
      setError(null);
      setQrLogin({
        channelId,
        sessionKey: "",
        qr: { view_box_size: 29, path_d: "" },
        status: "loading",
      });
      try {
        const started = await commands.wechatQrStart(channelId);
        setQrLogin({
          channelId,
          sessionKey: started.session_key,
          qr: started.qr,
          status: "wait",
        });

        const pollOnce = async () => {
          if (qrPollBusyRef.current) return;
          qrPollBusyRef.current = true;
          try {
            const res = await commands.wechatQrPoll(
              channelId,
              started.session_key,
            );
            if (res.status === "scanned") {
              setQrLogin((prev) =>
                prev && prev.channelId === channelId
                  ? { ...prev, status: "scanned" }
                  : prev,
              );
            } else if (res.status === "confirmed") {
              stopQrPolling();
              setQrLogin((prev) =>
                prev && prev.channelId === channelId
                  ? { ...prev, status: "confirmed" }
                  : prev,
              );
              if (res.channel) {
                const updated = res.channel;
                setChannels((prev) =>
                  prev.map((item) => (item.id === updated.id ? updated : item)),
                );
              } else {
                void reload();
              }
            } else if (res.status === "expired") {
              stopQrPolling();
              setQrLogin((prev) =>
                prev && prev.channelId === channelId
                  ? { ...prev, status: "expired" }
                  : prev,
              );
            }
          } catch (pollErr) {
            // Keep polling across transient timeouts unless channel was closed.
            const msg =
              pollErr instanceof Error ? pollErr.message : String(pollErr);
            setQrLogin((prev) =>
              prev && prev.channelId === channelId
                ? { ...prev, error: msg }
                : prev,
            );
          } finally {
            qrPollBusyRef.current = false;
          }
        };

        qrPollTimerRef.current = window.setInterval(() => {
          void pollOnce();
        }, 2000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setQrLogin({
          channelId,
          sessionKey: "",
          qr: { view_box_size: 29, path_d: "" },
          status: "error",
          error: msg,
        });
      }
    },
    [commands, reload, stopQrPolling],
  );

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
      const pollingFlag = supportsLongConnection(form.provider)
        ? form.pollingEnabled
        : false;
      if (form.editingId) {
        const updated = await commands.update(form.editingId, {
          name: trimmedName,
          ...(ws ? { workspace_root: ws } : {}),
          permission_profile: form.permissionProfile,
          require_mention_in_groups: form.requireMentionInGroups,
          polling_enabled: pollingFlag,
          allowed_senders: allowedSenders,
          ...(Object.keys(credentials).length > 0 ? { credentials } : {}),
        });
        setChannels((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
        setForm(null);
        triggerStatusSettle();
      } else {
        const created = await commands.create({
          provider: form.provider,
          name: trimmedName,
          enabled: true,
          ...(ws ? { workspace_root: ws } : {}),
          permission_profile: form.permissionProfile,
          require_mention_in_groups: form.requireMentionInGroups,
          polling_enabled: pollingFlag,
          allowed_senders: allowedSenders,
          credentials,
        });
        setChannels((prev) => [created, ...prev]);
        setForm(null);
        triggerStatusSettle();
        // Immediately kick off QR login for a newly created WeChat channel.
        if (
          created.provider === "wechat" &&
          !created.credentials.has_bot_token
        ) {
          void startWechatQr(created.id);
        }
      }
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
      triggerStatusSettle();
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
      if (qrLogin?.channelId === id) {
        stopQrPolling();
        setQrLogin(null);
      }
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
    setDirectSentNote(null);
    setError(null);
    try {
      const trimmedChat = testChatId.trim();
      const result = await commands.test(ch.id, {
        message: testMessage.trim(),
        ...(trimmedChat ? { chat_id: trimmedChat } : {}),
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

  const runDirectSend = async (ch: ImChannelView) => {
    if (!commands || !testMessage.trim()) return;
    setDirectSending(true);
    setDirectSentNote(null);
    setError(null);
    try {
      const trimmedChat = testChatId.trim();
      const res = await commands.sendDirect(ch.id, {
        message: testMessage.trim(),
        ...(trimmedChat ? { chat_id: trimmedChat } : {}),
      });
      setDirectSentNote(
        zh
          ? `已直接推送到会话 ${res.chat_id}`
          : `Delivered directly to chat ${res.chat_id}`,
      );
      void reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDirectSending(false);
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
              ? "原生 IM 通道桥接（支持内网免公网长连接）"
              : "Native IM Channel Bridge"}
          </strong>
          <p>
            {zh
              ? "支持个人微信扫码、飞书 WebSocket 长连接、Telegram 长轮询以及企业微信/Slack。所有密钥仅保存在服务端 0600 文件中，永不回显；支持语音转写、附件双向收发与 Goals 定时推送。"
              : "Connect WeChat (QR), Feishu (WebSocket), Telegram (long polling), WeCom, and Slack directly into OctoSpace with voice ASR, bidirectional files, and Goal auto-delivery."}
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

            {form.provider === "wechat" && (
              <div className={`${styles.field} ${styles.fieldFull}`}>
                <span className={styles.fieldHint}>
                  {zh
                    ? "点击下方“创建并扫码”后，页面将本地生成微信 iLink 登录二维码，使用手机微信（8.0.70+）扫码确认即可直连，无需填写密钥或公网域名。"
                    : "Click Create & Scan QR below to generate a local WeChat iLink QR code. Scan with WeChat on your phone to connect with no public URL or manual token."}
                </span>
              </div>
            )}

            {form.provider === "feishu" && (
              <>
                <div className={`${styles.field} ${styles.fieldFull}`}>
                  <span className={styles.fieldLabelText}>
                    {zh ? "服务区域" : "Platform Region"}
                  </span>
                  <div className={styles.regionToggle}>
                    <button
                      type="button"
                      className={`${styles.regionBtn} ${
                        !form.apiBaseUrl.trim() ||
                        form.apiBaseUrl
                          .trim()
                          .toLowerCase()
                          .includes("feishu.cn")
                          ? styles.regionBtnActive
                          : ""
                      }`}
                      onClick={() => setForm({ ...form, apiBaseUrl: "" })}
                    >
                      {zh
                        ? "飞书国内版 (open.feishu.cn)"
                        : "Feishu China (open.feishu.cn)"}
                    </button>
                    <button
                      type="button"
                      className={`${styles.regionBtn} ${
                        form.apiBaseUrl
                          .trim()
                          .toLowerCase()
                          .includes("larksuite.com")
                          ? styles.regionBtnActive
                          : ""
                      }`}
                      onClick={() =>
                        setForm({
                          ...form,
                          apiBaseUrl: "https://open.larksuite.com",
                        })
                      }
                    >
                      {zh
                        ? "Lark 海外版 (open.larksuite.com)"
                        : "Lark Global (open.larksuite.com)"}
                    </button>
                  </div>
                </div>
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
                {!form.pollingEnabled && (
                  <>
                    <div className={styles.field}>
                      <label htmlFor="im-verify-tok">
                        Verification Token ({zh ? "Webhook 校验" : "Webhook"})
                      </label>
                      <input
                        id="im-verify-tok"
                        type="password"
                        value={form.verificationToken}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            verificationToken: e.target.value,
                          })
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
                {!form.pollingEnabled && (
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
                )}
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
                  ? "自定义 / 私有化 API 地址（可选）"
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
                    : form.provider === "wechat"
                      ? "https://ilinkai.weixin.qq.com"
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
            {form.provider !== "wechat" && (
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
            )}

            {form.provider === "feishu" && (
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={form.pollingEnabled}
                  onChange={(e) =>
                    setForm({ ...form, pollingEnabled: e.target.checked })
                  }
                />
                {zh
                  ? "启用 WebSocket 长连接（免公网域名，推荐）"
                  : "Use WebSocket long connection (no public URL, recommended)"}
              </label>
            )}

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
                  : form.provider === "wechat"
                    ? zh
                      ? "创建并扫码"
                      : "Create & Scan QR"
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
              ? "还没有配置 IM 通道。点击上方个人微信、飞书或 Telegram 卡片即可免公网快速接入。"
              : "No IM channels configured yet. Pick WeChat, Feishu, or Telegram above to get started behind NAT."}
          </div>
        ) : (
          <div className={styles.channelList}>
            {channels.map((ch) => {
              const meta = providerMeta(ch.provider);
              const statusInfo = connectionStatusLabel(ch, zh);
              const statusClass =
                statusInfo.tone === "on"
                  ? styles.statusOn
                  : statusInfo.tone === "warn"
                    ? styles.statusWarn
                    : statusInfo.tone === "err"
                      ? styles.statusErr
                      : styles.statusOff;
              const webhookUrl = commands
                ? commands.resolveWebhookUrl(ch.webhook_path)
                : ch.webhook_path;
              const showWebhookBar =
                ch.provider !== "wechat" &&
                !(ch.polling_enabled && supportsLongConnection(ch.provider));
              const testRes = testResults[ch.id];
              const activeQr =
                qrLogin && qrLogin.channelId === ch.id ? qrLogin : null;
              const recentChats = ch.recent_chats ?? [];
              const secretBadges = [
                ch.credentials.has_app_secret && "App Secret",
                ch.credentials.has_bot_token &&
                  (ch.provider === "wechat"
                    ? zh
                      ? "已扫码授权"
                      : "QR Authorized"
                    : "Bot Token"),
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
                        <span className={`${styles.statusPill} ${statusClass}`}>
                          {statusInfo.label}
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
                    {ch.provider === "feishu" && (
                      <span className={styles.chip}>
                        {ch.polling_enabled
                          ? zh
                            ? "WS 长连接"
                            : "WebSocket"
                          : "Webhook"}
                      </span>
                    )}
                    {ch.provider === "telegram" && (
                      <span className={styles.chip}>
                        {ch.polling_enabled
                          ? zh
                            ? "长轮询"
                            : "Long Poll"
                          : "Webhook"}
                      </span>
                    )}
                    {ch.provider !== "wechat" && (
                      <span className={styles.chip}>
                        {ch.require_mention_in_groups
                          ? zh
                            ? "群聊需 @提及"
                            : "Group @mention"
                          : zh
                            ? "群聊全量响应"
                            : "All group messages"}
                      </span>
                    )}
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

                  {activeQr && (
                    <div className={styles.qrPanel}>
                      {activeQr.qr.path_d &&
                        activeQr.status !== "confirmed" && (
                          <div className={styles.qrBox}>
                            <svg
                              className={styles.qrSvg}
                              viewBox={`0 0 ${activeQr.qr.view_box_size} ${activeQr.qr.view_box_size}`}
                              shapeRendering="crispEdges"
                              role="img"
                              aria-label={
                                zh ? "微信扫码登录二维码" : "WeChat login QR"
                              }
                            >
                              <path
                                d={activeQr.qr.path_d}
                                fill="currentColor"
                              />
                            </svg>
                          </div>
                        )}
                      <div className={styles.qrMeta}>
                        <strong>
                          {activeQr.status === "loading"
                            ? zh
                              ? "正在获取微信登录二维码…"
                              : "Fetching WeChat QR code…"
                            : activeQr.status === "wait"
                              ? zh
                                ? "请使用手机微信扫描二维码"
                                : "Scan with WeChat on your phone"
                              : activeQr.status === "scanned"
                                ? zh
                                  ? "已扫码，请在手机端点击确认登录…"
                                  : "Scanned — confirm login on your phone…"
                                : activeQr.status === "confirmed"
                                  ? zh
                                    ? "微信登录成功，长轮询已启动！"
                                    : "WeChat connected and polling!"
                                  : activeQr.status === "expired"
                                    ? zh
                                      ? "二维码已过期"
                                      : "QR code expired"
                                    : zh
                                      ? "二维码获取失败"
                                      : "QR login error"}
                        </strong>
                        <p>
                          {activeQr.error
                            ? activeQr.error
                            : activeQr.status === "confirmed"
                              ? zh
                                ? "现在可以直接在微信里给机器人发消息，或前往「目标 / 定时任务」绑定微信推送。"
                                : "Send a message in WeChat or bind this channel to a Goal for scheduled delivery."
                              : zh
                                ? "二维码完全由本地服务端矢量渲染，不经任何第三方接口。需要微信 8.0.70+。"
                                : "Rendered locally as vector SVG with zero third-party requests."}
                        </p>
                        <div className={styles.qrActions}>
                          {(activeQr.status === "expired" ||
                            activeQr.status === "error") && (
                            <button
                              type="button"
                              className={styles.primaryBtn}
                              onClick={() => void startWechatQr(ch.id)}
                            >
                              {zh ? "重新获取二维码" : "Refresh QR"}
                            </button>
                          )}
                          <button
                            type="button"
                            className={styles.ghostBtn}
                            onClick={() => {
                              stopQrPolling();
                              setQrLogin(null);
                            }}
                          >
                            {zh ? "关闭" : "Close"}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {showWebhookBar && (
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
                  )}

                  {recentChats.length > 0 && (
                    <div className={styles.recentChatsRow}>
                      <span className={styles.statsText}>
                        {zh ? "最近会话：" : "Recent chats:"}
                      </span>
                      {recentChats.slice(0, 5).map((rc) => (
                        <button
                          key={rc.chat_id}
                          type="button"
                          className={styles.recentChatBtn}
                          title={rc.chat_id}
                          onClick={() => {
                            setTestingId(ch.id);
                            setTestChatId(rc.chat_id);
                            setTestSendOutbound(true);
                          }}
                        >
                          {rc.title || rc.last_sender_name || rc.chat_id}
                        </button>
                      ))}
                    </div>
                  )}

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
                      {ch.provider === "wechat" && (
                        <button
                          type="button"
                          className={
                            ch.credentials.has_bot_token
                              ? styles.ghostBtn
                              : styles.primaryBtn
                          }
                          onClick={() => void startWechatQr(ch.id)}
                        >
                          {ch.credentials.has_bot_token
                            ? zh
                              ? "重新扫码"
                              : "Re-scan QR"
                            : zh
                              ? "扫码绑定"
                              : "Scan QR"}
                        </button>
                      )}
                      <button
                        type="button"
                        className={styles.ghostBtn}
                        onClick={() => {
                          const next = testingId === ch.id ? null : ch.id;
                          setTestingId(next);
                          setDirectSentNote(null);
                          if (next && recentChats[0]) {
                            setTestChatId(recentChats[0].chat_id);
                          }
                        }}
                        disabled={!ch.enabled}
                      >
                        {zh ? "测试 / 推送" : "Test"}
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
                          value={testChatId}
                          onChange={(e) => setTestChatId(e.target.value)}
                          placeholder={
                            zh
                              ? "目标 Chat ID（留空默认最近活跃会话）"
                              : "Target chat_id (defaults to most recent chat)"
                          }
                        />
                      </div>
                      <div className={styles.testRow}>
                        <input
                          value={testMessage}
                          onChange={(e) => setTestMessage(e.target.value)}
                          placeholder={
                            zh
                              ? "输入消息内容，可运行真实模型测试或直接推送到 IM"
                              : "Enter a message to run a real Octos turn or push directly"
                          }
                        />
                        <button
                          type="button"
                          className={styles.ghostBtn}
                          disabled={directSending || !testMessage.trim()}
                          onClick={() => void runDirectSend(ch)}
                        >
                          {directSending
                            ? zh
                              ? "推送中…"
                              : "Sending…"
                            : zh
                              ? "直接推送"
                              : "Direct send"}
                        </button>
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
                              ? "模型对话测试"
                              : "Test turn"}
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
                          ? "模型对话完成后同步推送真实回复到外部 IM"
                          : "Also deliver model reply to the external IM chat"}
                      </label>
                      {directSentNote && (
                        <div className={styles.directSendStatus}>
                          {directSentNote}
                        </div>
                      )}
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
