/**
 * zh for the session panel (Overview, Files, Changes, Outputs) and its header
 * toggle. Merged into the loaded catalog by ui-text's loader.
 */
export const SESSION_PANEL_ZH_COPY: Readonly<Record<string, string>> =
  Object.freeze({
    "Session panel": "会话面板",
    "Session panel, {count} changed": "会话面板，{count} 个文件有改动",
    Panel: "面板",
    "Loading session panel…": "正在加载会话面板…",
    "Close session panel": "关闭会话面板",
    "Resize session panel": "调整会话面板宽度",
    Overview: "概览",
    Files: "文件",
    Outputs: "产物",
    Browser: "浏览器",
    Instructions: "说明",
    // Browser (N112 Phase 1 read-only live view / UPCR-2026-R7BCE8E32)
    Live: "实时",
    "Reset view": "复位视图",
    "Read-only": "只读",
    "Delayed frame": "画面延迟",
    "Access revoked": "权限已收回",
    "Session deleted": "会话已删除",
    "View ended": "查看已结束",
    "Updated just now": "刚刚更新",
    "Updated {seconds}s ago": "{seconds} 秒前更新",
    "Delayed — last frame {seconds}s ago": "画面延迟 — 上一帧为 {seconds} 秒前",
    "{count} skipped frames": "已跳过 {count} 帧",
    "No browser running in this session": "此会话没有运行中的浏览器",
    "When a task opens a page in this session, its read-only view appears here. Opening this tab never starts a browser.":
      "任务在本会话中打开页面后，只读画面会显示在这里。打开此标签不会启动浏览器。",
    "Disconnected — live view cleared.": "连接已断开 — 实时画面已清除。",
    "Reconnecting will request fresh authorization and a new frame.":
      "重新连接后将重新请求授权并获取最新画面。",
    "Connecting to session browser…": "正在连接会话浏览器…",
    "Could not attach to the session browser.": "无法连接到会话浏览器。",
    "Waiting for a fresh frame…": "正在等待新画面…",
    "Read-only live browser view of {origin}": "{origin} 的只读实时浏览器画面",
    "Read-only live browser view": "只读实时浏览器画面",
    "Browser viewport (local zoom and pan only)":
      "浏览器画面（仅本地缩放和平移）",
    "Local view controls": "本地视图控制",
    "Read-only view. Zoom and pan affect only this screen.":
      "只读查看。缩放和平移仅影响本机画面。",
    "Access to the live browser view was revoked. Previous frames have been cleared.":
      "实时浏览器查看权限已被收回，旧画面已清除。",
    "This session was deleted. Previous frames have been cleared.":
      "此会话已删除，旧画面已清除。",
    "Session browser viewing was disabled on this server. Previous frames have been cleared.":
      "服务器已停用会话浏览器查看功能，旧画面已清除。",
    "Live viewing moved to a newer browser watch in this connection.":
      "实时查看已切换至当前连接中的新观看会话。",
    "The server is stopping. Live view cleared.":
      "服务器正在停止，实时画面已清除。",
    "You do not have permission to view this session's live browser.":
      "你没有查看此会话实时浏览器的权限。",
    "No browser executable is available on this server.":
      "此服务器上没有可用的浏览器程序。",
    "Session browser viewing is disabled on this server.":
      "此服务器已禁用会话浏览器查看功能。",
    "This session's tool policy does not permit the browser tool.":
      "当前会话的工具策略不允许使用浏览器工具。",
    "This server has reached its concurrent browser limit.":
      "此服务器已达到并发浏览器上限。",
    "This session has reached its concurrent viewer limit.":
      "此会话已达到同时观看人数上限。",
    "The session browser stopped unexpectedly. Your session history is unaffected.":
      "会话浏览器意外停止，你的会话历史不受影响。",
    "Frame capture failed. Live viewing stopped rather than showing a stale picture.":
      "画面捕获失败。已停止实时查看，避免继续显示过期画面。",
    "The session browser stopped after reaching its memory limit.":
      "会话浏览器因达到内存上限而停止。",
    "The session browser stopped after reaching its storage limit.":
      "会话浏览器因达到存储上限而停止。",
    "The live browser view is currently unavailable.":
      "实时浏览器画面当前不可用。",
    "Take control": "接手控制",
    "Sign in privately": "私密登录",
    "Return to task": "交还任务",
    Pause: "暂停",
    "Resume task": "继续任务",
    "Forget browser data": "清除浏览器数据",
    "Confirm origin": "确认来源",
    "Waiting for the current site before continuing.":
      "正在等待当前站点，确认来源后可继续。",
    "Confirm page origin before entering private sign-in: {origin}":
      "进入私密登录前请确认页面来源：{origin}",
    "Confirm page origin before returning to the task: {origin}":
      "交还任务前请确认当前页面来源：{origin}",
    "Type into browser page": "向浏览器页面输入内容",
    "Type password or code (private, not logged)…":
      "输入密码或验证码（私密通道，不记录日志）…",
    "Type text into the focused field…": "向当前焦点输入框输入文字…",
    Enter: "回车",
    Backspace: "退格",
    "Remember login for this session": "为此会话记住登录状态",
    "Private sign-in in progress": "正在进行私密登录",
    "Private sign-in in progress — frames are hidden from other viewers.":
      "正在私密登录 — 其他查看者的画面已隐藏。",
    "Controlled by {controller}": "由 {controller} 控制中",
    "another viewer": "其他查看者",
    "You have control": "你正在控制",
    "Private sign-in": "私密登录中",
    Paused: "已暂停",
    "Task paused — take control or explicitly resume when ready.":
      "任务已暂停 — 可重新接手或确认来源后继续任务。",
    "Updating viewport — waiting for a fresh frame before accepting taps.":
      "视口已变化 — 正在等待新画面后再接受点击。",
    "Browser data was forgotten and the browser stopped.":
      "已清除浏览器数据并停止浏览器。",
    "Another client currently controls this browser.":
      "另一个客户端正在控制此浏览器。",
    "Your control lease ended. Take control again to type or click.":
      "控制租约已结束，请重新接手后再输入或点击。",
    "The page changed. Waiting for a fresh frame before accepting input.":
      "页面已变化，正在等待新画面后再接受输入。",
    "The page origin changed. Confirm the current origin before continuing.":
      "页面来源已变化，请确认当前来源后再继续。",
    "No browser is running in this session.": "此会话没有运行中的浏览器。",
    "Browser control is disabled on this server.":
      "此服务器未开启浏览器接手控制。",
    "Persistent login storage is unavailable on this server.":
      "此服务器不支持持久化保存登录状态。",
    "Browser control request failed.": "浏览器控制请求失败。",
    "Interactive view. Tap or type to control the browser.":
      "交互模式。点击画面或使用输入框即可控制浏览器。",
    "Outcome unknown": "操作结果未知",
    "The previous browser action may have been sent ({summary}). Check the page before retrying.":
      "上一次浏览器操作可能已提交（{summary}）。请先检查页面状态后再决定是否重试。",
    "The previous browser action may have been sent. Check the page before retrying.":
      "上一次浏览器操作可能已提交。请先检查页面状态后再决定是否重试。",
    "Check page state": "检查页面状态",
    "Downloading {name}…": "正在下载 {name}…",
    "Downloading file…": "正在下载文件…",
    "Awaiting approval for file download": "等待批准文件下载",
    "Awaiting approval for form submission": "等待批准表单提交",
    "Agent clicked": "代理已点击",
    "Agent hovered": "代理已悬停",
    "Agent scrolled": "代理已滚动",
    "Agent pressed key": "代理已按键",
    "Agent typed": "代理已输入",
    "Agent inspected viewport": "代理已查看画面",
    "Agent paused after reaching the step limit ({used}/{max})":
      "代理达到单轮步数上限（{used}/{max}）后已暂停",
    "Review the page, then take control or resume the task to continue.":
      "请查看当前页面，确认后可接手控制或继续任务。",
    "Workspace instructions ({file})": "工作区说明（{file}）",
    "Instructions for this chat ({file})": "当前对话的说明（{file}）",
    "The file changed before saving. Read the saved version to compare.":
      "文件在保存前已更改。请读取已保存版本进行对照。",
    "Instructions for all chats in this profile": "此身份的所有对话共用的说明",
    "Loading instructions…": "正在加载说明…",
    "Could not read the instructions for this session.":
      "无法读取此会话的说明。",
    "No instruction sources are available to this session.":
      "此会话没有可访问的说明来源。",
    "No instructions yet. This file can specify formatting, how to address you, or which language to use.":
      "还没有说明。这里可以约定格式、希望怎么称呼你，或使用哪种语言。",
    "Your draft": "你的草稿",
    "Read saved version": "读取已保存版本",
    "Keep editing from this revision": "以这个版本为基础继续编辑",
    "Edit instructions": "编辑说明",
    "Add instructions": "添加说明",
    "Saved. These instructions apply from the next turn.":
      "已保存，将从下一轮起使用这些说明。",
    "Save was not confirmed. Read the saved version before trying again.":
      "保存未获确认。请先读取已保存版本再重试。",
    "The server has this version.": "服务器上已保存这个版本。",
    "The saved version has not changed.": "已保存版本没有变化。",
    "The saved version changed. Compare it with your draft.":
      "已保存版本有变化，请与草稿对照。",
    "Could not read the saved version. Your draft is still here.":
      "无法读取已保存版本。草稿仍在这里。",
    "This workspace has no Git repository.": "这个工作区没有 Git 仓库。",
    "Git cannot isolate this turn’s changes for a commit.":
      "Git 无法单独提取本轮改动进行提交。",
    "This turn has no recorded changes to commit.":
      "本轮没有可提交的已记录改动。",
    "The files or branch changed. Review this turn again.":
      "文件或分支已变化，请重新核对本轮改动。",
    "This session does not have permission to commit.":
      "当前会话没有提交权限。",
    "That branch already exists. Choose a new name.":
      "该分支已存在，请换个名称。",
    "Enter a valid Git branch name.": "请输入有效的 Git 分支名称。",
    "Enter a commit message of at most 4 KiB.":
      "请填写不超过 4 KiB 的提交说明。",
    "Configure your local Git name and email, then try again.":
      "请配置本地 Git 用户名和邮箱后重试。",
    "Commit status is unknown. Retry to retrieve the result.":
      "尚未确认提交结果。请重试以获取结果。",
    "Could not load the commit review. Try again.":
      "未能读取待提交的改动，请重试。",
    "Committed {commit} on {branch}.": "已在 {branch} 提交 {commit}。",
    "Git branch when this session opened: {branch}":
      "打开会话时的 Git 分支：{branch}",
    "Local Git commit": "本地 Git 提交",
    "Review this turn for commit": "核对本轮改动并准备提交",
    "Recorded changes in the latest turn": "最近一轮记录的改动",
    "Patch for {path}": "{path} 的补丁",
    "Based on {branch} at {head}": "基于 {branch} 的 {head}",
    "Commit message": "提交说明",
    "Commit to": "提交到",
    "Current branch ({branch})": "当前分支（{branch}）",
    "New local branch": "新建本地分支",
    "New branch name": "新分支名称",
    "Your checkout stays on {branch}.": "工作区会留在 {branch} 分支。",
    "Retry confirmation": "重试确认",
    "Confirm local commit": "确认本地提交",
    // Overview
    "This server doesn't share plans with the Web app.":
      "这个服务器不向网页端提供计划。",
    "Working on it": "进行中的计划",
    "Last plan": "上一个计划",
    "Its turn has ended. A new plan replaces it.":
      "这一轮已经结束。有新计划时会替换它。",
    "No plan yet. When Octos plans a task, its steps and progress show here.":
      "还没有计划。Octos 规划任务后，步骤和进度会显示在这里。",
    // Files
    "Workspace folder": "工作区",
    "Loading folders…": "正在加载文件夹…",
    "More folders here than the server lists at once.":
      "这里的文件夹比服务器一次能列出的多。",
    "No folders here.": "这里没有文件夹。",
    "Nothing changed here yet.": "这里还没有改动。",
    "Outside this folder": "工作区之外",
    "{count} changed": "{count} 个有改动",
    "Show the change to {name}": "查看 {name} 的改动",
    "Shows folders and this session's changed files, not a complete workspace file tree.":
      "这里显示文件夹和本会话里改过的文件，并非工作区的完整文件树。",
    "Shows this session's changed files. This server cannot list workspace folders.":
      "这里显示本会话里改过的文件。服务器不支持列出工作区文件夹。",
    // Changes
    "Uncommitted (Git)": "未提交（Git）",
    "The latest turn's file changes were undone. This list is what Octos recorded in this session; Uncommitted (Git) shows the files as they are now.":
      "最后一轮的文件改动已撤销。这里列的是 Octos 在本会话记录的改动，「未提交（Git）」里才是文件现在的样子。",
    "The latest turn's file changes were undone. This list is what Octos recorded in this session, not the files as they are now.":
      "最后一轮的文件改动已撤销。这里列的是 Octos 在本会话记录的改动，不是文件现在的样子。",
    "Changed in this session": "本会话改过的文件",
    "Files Octos changes in this session show here.":
      "本会话里 Octos 改过的文件会显示在这里。",
    "The server kept no diff for this change.":
      "服务器没有保留这次改动的差异。",
    Written: "写入",
    Edited: "修改",
    Deleted: "删除",
    Renamed: "重命名",
    "Current workspace file": "当前工作区文件",
    "Current version in this folder": "此文件夹中的当前版本",
    "Selected file": "选中的文件",
    "View changes": "查看改动",
    "Preview file": "预览文件",
    "Clear selection": "清除选择",
    "This file is no longer in the session's retained files. Select another file.":
      "会话保留的文件记录里已没有这个文件，请选择其他文件。",
    "This file was deleted. You can still review its retained diff.":
      "这个文件已删除，仍可查看保留的改动。",
    "This server cannot preview this file. You can review its retained diff if available.":
      "服务器无法预览这个文件；如有保留的改动，仍可查看。",
    // Outputs
    "Write a request": "编写请求",
    "Nothing yet. Files Octos writes or sends in this session show here.":
      "还没有产物。本会话里 Octos 写出或发给你的文件会显示在这里。",
    "Written in this folder": "写在这个文件夹里",
    "Already in this folder": "文件夹里已有",
    "Not written by Octos": "非本会话生成",
    "Sent to you": "发给你的",
    "Also written in this folder": "也写在这个文件夹里",
    "From background tasks": "后台任务产物",
    "All outputs": "全部产物",
    "Loading preview…": "正在加载预览…",
  });
