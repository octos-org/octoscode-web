import type { SettingsSectionId } from "../product-controls/types.ts";

/**
 * N74: the main changes since v0.22, taken from docs/release-notes-1.0.md
 * (T-0871) and grouped by what a user can do. Every item opens where it
 * lives. Only delivered entries appear here; the app hides or explains an
 * item the current server or session cannot offer. Replace this list, and
 * WHATS_NEW_RELEASE, with the next release's notes.
 */
export type WhatsNewTarget =
  | "chat"
  | "help"
  | "composer"
  | "export"
  | "outputs"
  | "search"
  | "approvals"
  | "usage"
  | "scheduled"
  | { section: SettingsSectionId; setting: string };

interface Copy {
  en: string;
  zh: string;
}

export interface WhatsNewItem {
  id: string;
  title: Copy;
  body: Copy;
  target: WhatsNewTarget;
}

export interface WhatsNewGroup {
  title: Copy;
  items: readonly WhatsNewItem[];
}

export const WHATS_NEW_NOTES = {
  en: "https://github.com/octos-org/octoscode-web/blob/main/docs/release-notes-1.0.md",
  zh: "https://github.com/octos-org/octoscode-web/blob/main/docs/release-notes-1.0.zh-CN.md",
};

export const WHATS_NEW_GROUPS: readonly WhatsNewGroup[] = [
  {
    title: { en: "Code and Chat", zh: "编码和对话" },
    items: [
      {
        id: "chat",
        title: {
          en: "Switch between Code and Chat",
          zh: "在编码和对话之间切换",
        },
        body: {
          en: "Chat needs no folder. A new chat is read-only with the network blocked, and Allow file outputs lets it save files in its own folder.",
          zh: "对话不用选文件夹。新对话只读、禁止联网；点“允许生成产物”后，它可以把文件存进自己的文件夹。",
        },
        target: "chat",
      },
    ],
  },
  {
    title: { en: "Help and requests", zh: "帮助和写请求" },
    items: [
      {
        id: "help",
        title: { en: "Help on every screen", zh: "每个页面都有帮助" },
        body: {
          en: "How to start a task, get files back and connect your first model, then the keyboard shortcuts.",
          zh: "怎样开始一项任务、拿到文件、第一次连接模型，然后是快捷键。",
        },
        target: "help",
      },
      {
        id: "composer",
        title: {
          en: "Mention files, attach and dictate",
          zh: "引用文件、附件和语音输入",
        },
        body: {
          en: "Type @ to insert a workspace file's path. Uploads show their limits and progress, and a failed file can be retried alone. On a phone, hold to talk.",
          zh: "输入 @ 插入工作区文件的路径。上传时显示上限和进度，失败的文件可以单独重试。手机上可以按住说话。",
        },
        target: "composer",
      },
    ],
  },
  {
    title: { en: "Conversations and files", zh: "对话和文件" },
    items: [
      {
        id: "export",
        title: { en: "Export a conversation", zh: "导出对话" },
        body: {
          en: "Download it as Markdown, or print it or save it as a PDF.",
          zh: "下载为 Markdown，或打印、保存为 PDF。",
        },
        target: "export",
      },
      {
        id: "outputs",
        title: { en: "Richer previews in Outputs", zh: "产物预览更丰富" },
        body: {
          en: "JSON and YAML fold, logs can be searched, audio and video play, and the folder's own files are listed too.",
          zh: "JSON 和 YAML 可以折叠，日志可以搜索，音频和视频可以播放，文件夹里原有的文件也会列出来。",
        },
        target: "outputs",
      },
    ],
  },
  {
    title: { en: "Find your work", zh: "找到你的工作" },
    items: [
      {
        id: "search",
        title: {
          en: "Search sessions and imported history",
          zh: "搜索会话和导入的历史",
        },
        body: {
          en: "Search also matches each session's latest prompt, and In progress lists work that needs you. Imported history reads a ChatGPT export on this device only.",
          zh: "搜索也会匹配每个会话最近一次的提问；“进行中”列出需要你处理的会话。“导入的历史对话”只在这台设备上读取 ChatGPT 导出。",
        },
        target: "search",
      },
      {
        id: "notifications",
        title: {
          en: "Notifications from a background tab",
          zh: "后台标签页的通知",
        },
        body: {
          en: "An open tab can tell you when a task finishes, fails or needs you. Single sessions can be muted.",
          zh: "开着的标签页可以在任务完成、失败或需要你处理时通知你，单个会话可以静音。",
        },
        target: { section: "general", setting: "notifications" },
      },
    ],
  },
  {
    title: {
      en: "Approvals, memory and skills",
      zh: "审批、记忆和技能",
    },
    items: [
      {
        id: "approvals",
        title: { en: "Remembered approvals", zh: "已记住的审批" },
        body: {
          en: "See which decisions this conversation remembers, and revoke one where the server allows it.",
          zh: "查看这个对话记住了哪些审批决定；服务器支持时可以逐条撤销。",
        },
        target: "approvals",
      },
      {
        id: "memory",
        title: { en: "Memory you can manage", zh: "可以管理的记忆" },
        body: {
          en: "Search with filters, edit reference documents, pick records to import, and export long-term memory and daily notes.",
          zh: "按条件搜索、编辑参考文档、挑选要导入的记录，并导出长期记忆和每日笔记。",
        },
        target: { section: "memory", setting: "memory" },
      },
      {
        id: "skills",
        title: { en: "Skill reviews that explain", zh: "说清原因的技能审查" },
        body: {
          en: "A review says what installing runs, and why a source can't be installed.",
          zh: "审查页说明安装时会运行什么，以及某个来源为什么不能安装。",
        },
        target: { section: "skills", setting: "skills" },
      },
    ],
  },
  {
    title: { en: "Usage and settings", zh: "用量和设置" },
    items: [
      {
        id: "usage",
        title: { en: "Daily spending by model", zh: "各模型每日花费" },
        body: {
          en: "Thirty days of spending per model; select a day to list its sessions.",
          zh: "最近 30 天每个模型的花费；点某一天可以列出当天的会话。",
        },
        target: "usage",
      },
      {
        id: "limits",
        title: { en: "Spending limits", zh: "花费上限" },
        body: {
          en: "Set a daily or per-session limit. The message box warns at 80%, and each send at the limit asks first.",
          zh: "设置每日或每个会话的上限。到 80% 时输入框会提示，到上限后每次发送前先确认。",
        },
        target: { section: "general", setting: "daily" },
      },
      {
        id: "scheduled",
        title: { en: "Scheduled tasks", zh: "定时任务" },
        body: {
          en: "Tasks run on schedule with this page closed, and say which Octos release they need on an older server.",
          zh: "定时任务在页面关闭时也会按时运行；服务器较旧时会写明需要哪个 Octos 版本。",
        },
        target: "scheduled",
      },
      {
        id: "display",
        title: {
          en: "Text size, density and settings search",
          zh: "字号、密度和设置搜索",
        },
        body: {
          en: "Four text sizes and a compact density for this browser. Search settings by name or keyword, such as budget or MCP.",
          zh: "这个浏览器可选四档字号和紧凑密度。可以按名称或关键词搜索设置，例如“预算”或“MCP”。",
        },
        target: { section: "general", setting: "text-size" },
      },
    ],
  },
];
