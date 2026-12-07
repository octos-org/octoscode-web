import type { UiText } from "../preferences/ui-text.tsx";
import type { SettingsSectionId } from "./types.ts";

export interface SettingsAvailability {
  previousHome: boolean;
  notifications: boolean;
  mute: boolean;
  workspace: boolean;
  chat: boolean;
  profile: boolean;
  sessionLink: boolean;
  stopServer: boolean;
  defaults: boolean;
  providers: boolean;
}

interface Setting {
  id: string;
  section: SettingsSectionId;
  label: string;
  keywords: string;
  requires?: keyof SettingsAvailability;
}

const settings: readonly Setting[] = [
  {
    id: "previous-home",
    section: "general",
    label: "Previous home settings",
    keywords:
      "legacy dashboard city clock profile account 旧首页 旧主页 仪表盘 城市 时钟 档案",
    requires: "previousHome",
  },
  {
    id: "approval-rules",
    section: "rules",
    label: "Approval rules",
    keywords:
      "permission path command domain policy workspace 审批 规则 命令 路径 域名",
  },
  {
    id: "appearance",
    section: "general",
    label: "Light / dark appearance",
    keywords: "theme dark mode light night 主题 外观 深色 暗色 浅色 夜间",
  },
  {
    id: "language",
    section: "general",
    label: "Language",
    keywords: "locale English Chinese 语言 中文 英文 界面",
  },
  {
    id: "theme",
    section: "general",
    label: "Theme",
    keywords: "palette terminal colors code 主题 配色 终端",
  },
  {
    id: "text-size",
    section: "general",
    label: "Text size",
    keywords: "font size 字号 字体大小",
  },
  {
    id: "density",
    section: "general",
    label: "Interface density",
    keywords: "spacing compact comfortable 密度 间距 紧凑 舒适",
  },
  {
    id: "motion",
    section: "general",
    label: "Interface animations",
    keywords:
      "motion animations reduce transitions accessibility 动画 动效 减少动态效果 过渡 关闭动画 无障碍",
  },
  {
    id: "vim",
    section: "general",
    label: "Vim editing",
    keywords: "keyboard editor shortcuts 键盘 编辑 快捷键",
  },
  {
    id: "preferences-transfer",
    section: "general",
    label: "Export & import preferences",
    keywords:
      "export import backup restore preferences theme density shortcuts templates pins tags 导出 导入 备份 恢复 偏好 主题 密度 快捷键 模板 钉住 标签",
  },
  {
    id: "whats-new",
    section: "general",
    label: "What's new",
    keywords:
      "release notes changes new features updates 新功能 更新 发布说明 变化",
  },
  {
    id: "notifications",
    section: "general",
    label: "Browser notifications",
    keywords:
      "alerts reminders approvals completion desktop 浏览器通知 提醒 审批 完成",
    requires: "notifications",
  },
  {
    id: "mute",
    section: "general",
    label: "Mute this session",
    keywords: "notifications silence quiet 静音 关闭会话通知",
    requires: "mute",
  },
  {
    id: "daily",
    section: "general",
    label: "Daily limit (USD, UTC)",
    keywords:
      "daily budget spending limits cost cap money 每日预算 每天 花费上限 预算上限 费用",
  },
  {
    id: "session-limit",
    section: "general",
    label: "Per-session limit (USD)",
    keywords:
      "session budget spending limits cost cap money 会话预算 单会话 花费上限 预算上限 费用",
  },
  {
    id: "permission",
    section: "general",
    label: "Permission mode",
    keywords: "defaults new session read only write 权限模式 默认 只读 写入",
    requires: "defaults",
  },
  {
    id: "sandbox",
    section: "general",
    label: "Sandbox",
    keywords: "default isolation new session 沙箱 隔离 默认",
    requires: "defaults",
  },
  {
    id: "sandbox-network",
    section: "general",
    label: "Sandbox network access",
    keywords: "defaults internet networking new session 沙箱网络访问 联网 默认",
    requires: "defaults",
  },
  {
    id: "server",
    section: "general",
    label: "Octos server",
    keywords: "server address connection status 服务器 地址 连接状态",
  },
  {
    id: "workspace",
    section: "general",
    label: "Current workspace",
    keywords: "folder path directory 工作区 文件夹 路径",
    requires: "workspace",
  },
  {
    id: "profile",
    section: "general",
    label: "Profile",
    keywords: "active workspace profile 配置档案 工作区",
    requires: "profile",
  },
  {
    id: "remembered-approvals",
    section: "general",
    label: "Remembered approvals",
    keywords: "always allow permissions 总是允许 始终允许 授权 审批",
  },
  {
    id: "link",
    section: "general",
    label: "Conversation link",
    keywords: "share copy link session 分享 复制 对话链接 会话链接",
    requires: "sessionLink",
  },
  {
    id: "im-status",
    section: "general",
    label: "Messaging connections",
    keywords:
      "IM Telegram Feishu bot bindings errors 机器人 飞书 即时通信 绑定 最近错误",
  },
  {
    id: "diagnostics",
    section: "general",
    label: "Diagnostics",
    keywords: "debug troubleshooting copy connection logs 诊断 排查 日志",
  },
  {
    id: "connection",
    section: "general",
    label: "Connection",
    keywords: "disconnect forget server sign out 断开 忘记服务器 退出连接",
  },
  {
    id: "stop",
    section: "general",
    label: "Stop server",
    keywords: "shutdown daemon 停止服务器 关闭服务",
    requires: "stopServer",
  },
  {
    id: "profile-model",
    section: "models",
    label: "Profile model",
    keywords: "default model runtime 模型 默认 切换",
    requires: "defaults",
  },
  {
    id: "providers",
    section: "models",
    label: "Model providers",
    keywords: "provider API key endpoint service 模型提供商 服务商 端点 密钥",
    requires: "providers",
  },
  {
    id: "skills",
    section: "skills",
    label: "Skills",
    keywords: "extensions catalog skill 技能 扩展目录",
  },
  {
    id: "memory",
    section: "memory",
    label: "Memory",
    keywords:
      "remember recall forget memories daily notes long-term 记忆 每日笔记 长期记忆 记住 忘记 回忆",
  },
  {
    id: "storage",
    section: "storage",
    label: "Storage",
    keywords: "disk space usage files snapshots 磁盘 占用 空间 文件 快照",
  },
  {
    id: "connectors",
    section: "connectors",
    label: "Connectors",
    keywords: "mcp integrations servers tools OAuth 连接器 集成 工具 授权",
  },
  {
    id: "team",
    section: "team",
    label: "Team management",
    keywords:
      "team members roster invitation workspace seats 团队 成员 名册 邀请 工作区 席位",
  },
  // Administration: listed only when the section is (a server administrator).
  {
    id: "admin-token",
    section: "setup",
    label: "Admin token",
    keywords:
      "bootstrap rotate password replace reset admin token 管理员令牌 引导令牌 轮换 更换 密码",
  },
  {
    id: "email-sign-in",
    section: "setup",
    label: "Email sign-in",
    keywords:
      "login code OTP SMTP mail server self registration 登录 验证码 邮件服务器 邮箱 注册",
  },
  {
    id: "deployment",
    section: "setup",
    label: "Deployment",
    keywords: "deployment mode local tenant cloud 部署模式 本地 租户 云",
  },
  {
    id: "accounts",
    section: "users",
    label: "Accounts",
    keywords:
      "users people roles administrators delete 用户 账号 角色 管理员 删除",
  },
  {
    id: "invitations",
    section: "users",
    label: "Invitations",
    keywords: "invite allowlist allowed emails 邀请 白名单 允许的邮箱",
  },
  {
    id: "audit",
    section: "audit",
    label: "Audit log",
    keywords: "history changes who did actions 审计 日志 操作记录 历史",
  },
  {
    id: "metrics",
    section: "metrics",
    label: "Server metrics",
    keywords:
      "cpu memory disk processes host health 指标 内存 磁盘 进程 主机 资源",
  },
  {
    id: "operator-tasks",
    section: "operator-tasks",
    label: "Background tasks",
    keywords: "harness diagnose failures operator 诊断 调度 任务 失败",
  },
];

export function findSettings(
  query: string,
  sections: SettingsSectionId[],
  available: SettingsAvailability,
  t: UiText,
) {
  const words = query.normalize("NFKC").trim().toLocaleLowerCase().split(/\s+/);
  return settings.flatMap((item) => {
    if (
      !sections.includes(item.section) ||
      (item.requires && !available[item.requires])
    )
      return [];
    const source =
      item.id === "workspace" && available.chat
        ? "This chat's folder"
        : item.label;
    const label = t(source);
    const text = (label + " " + source + " " + item.keywords)
      .normalize("NFKC")
      .toLocaleLowerCase();
    return words.every((word) => text.includes(word))
      ? [{ ...item, label }]
      : [];
  });
}
