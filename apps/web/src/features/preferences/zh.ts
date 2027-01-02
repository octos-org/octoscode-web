/** Cold Simplified Chinese UI catalog. Never applied to model/user/server prose. */

const catalog: Readonly<Record<string, string>> = {
  "Enter ID or fetch models": "填写 ID 或获取可用模型",
  "Manage models…": "管理模型…",
  "Select a model": "选择模型",
  "Model unavailable": "模型不可用",
  "Enter the text": "请输入",
  "Saved routes": "已有线路",
  "New route": "新建线路",
  "Uses the saved endpoint and credentials. Edit the route to change them.":
    "沿用已保存的服务地址和密钥。如需修改，请编辑这条线路。",
  Provider: "提供商",
  "Provider deleted.": "已删除提供商。",
  "The first model becomes the default. Octos saves the key with the endpoint.":
    "首个模型会成为默认模型。Octos 按服务地址保存密钥。",
  "Provider route": "服务线路",
  "Session override": "会话指定模型",
  "No key saved": "未保存密钥",
  "Enter a model ID or fetch the models offered by this endpoint.":
    "可直接填写模型 ID，或从服务地址获取可用模型。",
  "All sessions using this profile follow the selected model from their next turn, unless they specify a model.":
    "此配置档案中的会话从下一轮起使用所选模型，单独指定模型的会话除外。",
  "No models are configured for this profile.": "此配置档案尚未添加模型。",
  "Create a presentation": "创建演示文稿",
  "Start a research report": "开始调研报告",
  "Create a website": "创建网站",
  "File type": "文件类型",
  "Slide outline unavailable": "无法读取幻灯片大纲",
  Play: "放映",
  "Play presentation": "播放幻灯片",
  "Preparing slides…": "正在准备幻灯片…",
  "Previous slide": "上一页幻灯片",
  "Next slide": "下一页幻灯片",
  "Exit presentation": "退出放映",
  "Could not play this presentation. Download the file to open it locally.":
    "无法放映此演示文稿。请下载文件后在本机打开。",
  "Slide outline · {count} slides": "幻灯片大纲 · 共 {count} 页",
  "Embedded first page": "内嵌首页预览",
  "No readable preview. Download the file to open it in DesignCraft.":
    "无法读取首页预览。下载文件后可用 DesignCraft 打开。",
  "Slide {number}": "第 {number} 页",
  "No text on this slide": "此页没有文本",
  "Include source files": "包括源材料",
  Library: "文件库",
  Suggested: "推荐",
  Folders: "文件夹",
  Research: "调研",
  Slides: "演示文稿",
  Sheets: "表格",
  Sites: "网站",
  Templates: "模板",
  "Search templates": "搜索模板",
  "Search library": "搜索文件库",
  "Loading library…": "正在加载文件库…",
  "Connect to a server to open Library.": "连接服务器后即可打开文件库。",
  Create: "创建",
  "Browse all templates": "浏览全部模板",
  "File categories": "文件分类",
  "Sort and filter": "排序和筛选",
  "Newest first": "最近更新",
  "Oldest first": "最早更新",
  "File name": "文件名",
  "All workspaces": "全部工作区",
  "Attached to replies": "仅显示回复中的附件",
  "Reset filters": "重置筛选",
  "Grid view": "网格视图",
  "List view": "列表视图",
  "Just now": "刚刚",
  "Start with a template": "从模板开始",
  "Hide templates": "隐藏模板",
  "Report template": "报告模板",
  "Slides template": "演示文稿模板",
  "Site template": "网站模板",
  "Files in library": "文件库中的文件",
  "Some files could not be listed.": "部分文件无法列出。",
  "No files in this view": "此视图中暂无文件",
  "View all files": "查看全部文件",
  "Reports, slides, sites and other workspace files will appear here.":
    "调研报告、演示文稿、网站和工作区中的其他文件会显示在这里。",
  "Load more files": "加载更多文件",
  "Open workspace": "打开工作区",
  "Loading files…": "正在加载文件…",
  "Open a session to use a skill.": "打开会话后即可使用技能。",
  "Message Octo": "给 Octo 发消息",
  "Octo workspace": "Octo 工作台",
  "File attached": "已附上文件",
  "Requires setup": "需要配置",
  "Audio overview needs speech synthesis on the server.":
    "音频概览需要服务器启用语音合成。",
  "Requires the {name} skill": "需要安装 {name} 技能",
  "Answer from the selected sources.": "根据已选来源回答。",
  "Use selected sources and permitted tools.": "使用已选来源和获准的工具。",
  "Chat without including Notebook sources.": "对话时不附加 Notebook 来源。",
  "Change folder": "切换文件夹",
  "Search plugins": "搜索插件",
  "Search skills": "搜索技能",
  Manage: "管理",
  Filter: "筛选",
  "Manage connectors": "管理连接器",
  "Remove {name} from the composer": "从输入框移除 {name}",
  "Use {name} in the composer": "在输入框使用 {name}",
  "Installed skill": "已安装的技能",
  "Installed plugins could not be read.": "无法读取已安装的插件。",
  "No matches found.": "没有匹配项。",
  "Open a session to see its installed plugins and skills.":
    "打开会话后即可查看已安装的插件和技能。",
  "No items in this view.": "当前筛选下没有结果。",
  Plugins: "插件",
  "IM Channels": "IM 通道",
  More: "更多",
  "Open Octo in a new tab": "在新标签页打开 Octo",
  "Cloud assistant": "云端助手",
  "Connect to Octo": "连接 Octo",
  "Cloud server address": "云端服务地址",
  "Use HTTPS or WSS to connect to a cloud assistant.":
    "请使用 HTTPS 或 WSS 连接云端助手。",
  "Sign in to your cloud Octos server. This tab has its own conversations and files.":
    "登录你的云端 Octos 服务。此标签页的会话与文件独立保存。",
  "Enter the HTTPS or WSS address of your Octos service.":
    "请输入 Octos 服务的 HTTPS 或 WSS 地址。",
  "Build a website": "创建网站",
  "Website presets": "建站预设",
  "Website preset": "建站预设",
  "Site pages": "网站页面",
  Docs: "文档",
  "Template: {template}": "模板：{template}",
  "Website presets are unavailable for this installed skill version.":
    "没有与当前安装的技能版本匹配的建站预设。",
  "Build a website using the {preset} preset from mofa-site, the {template} template, and these pages: {pages}.":
    "请使用 mofa-site 的 {preset} 预设和 {template} 模板创建网站，包含这些页面：{pages}。",
  "Skill workflows": "技能工作流",
  Workflow: "工作流",
  "News brief": "新闻简报",
  "Weather card": "天气卡",
  "Research report": "研究报告",
  "Use news_fetch to write a news brief on [topic], with dates and links to the sources.":
    "用 news_fetch 写一份关于【主题】的新闻简报，附上日期和来源链接。",
  "Use get_weather to make a current weather card for [city].":
    "用 get_weather 制作【城市】的实时天气卡。",
  "Research [question] using search and check the linked sources with deep_crawl. Write a report with citations.":
    "用 search 调研【问题】，用 deep_crawl 核对链接中的资料，写一份注明来源的报告。",
  "Required skills": "所需技能",
  "The skill check failed.": "技能检查失败。",
  "{tool} is unavailable in this session.": "当前会话无法使用 {tool}。",
  "This workflow needs the {name} skill.": "这个工作流需要安装 {name} 技能。",
  "This server does not offer a skill registry.":
    "当前服务器未提供技能注册表。",
  "No reviewed package supplies this skill.":
    "注册表中没有提供此技能的已审查软件包。",
  "Add to draft": "加入草稿",
  "Open OctoSpace in its own desktop window.":
    "在独立的桌面窗口中打开 OctoSpace。",
  "Install app": "安装应用",
  "File preview": "文件预览",
  "File to preview": "选择预览文件",
  "Close preview": "关闭预览",
  "Choose a workspace or finish server setup to preview these files in a new session.":
    "选择工作区或完成服务器设置后，即可在新会话中预览这些文件。",
  Discover: "发现",
  "Search the registry": "搜索目录",
  Category: "类别",
  "All categories": "全部类别",
  "The discovery registry could not be loaded.": "无法加载发现目录。",
  "Loading registry…": "正在加载目录…",
  "0 reviewed entries in this registry.": "此目录有 0 个已审查条目。",
  "{shown} of {total} reviewed entries":
    "显示 {shown} 个，共 {total} 个已审查条目",
  "The registry does not specify permissions.": "注册表未说明所需权限。",
  "No written review summary was published.": "注册表未发布审查摘要。",
  "Review record": "审查记录",
  "Connector URL": "连接器地址",
  "This action is unavailable in the current session.":
    "当前会话不支持此操作。",
  "Add by source": "按来源添加",
  "Review a skill source": "审查技能来源",
  "This session cannot add skills or connectors by source.":
    "当前会话无法按来源添加技能或连接器。",
  "The server registry and the discovery entry identify different commits.":
    "服务器注册表与发现条目记录的提交不同。",
  "This connector is not on the server’s stdio allowlist.":
    "此连接器不在服务器的 stdio 许可名单中。",
  "Select a skill to add its instruction to the draft. Select it again to remove it.":
    "选择技能可将使用说明加入草稿，再选一次即可移除。",
  "Add connector": "添加连接器",
  "Remove member": "移除成员",
  Expired: "已过期",
  Revoked: "已撤销",
  Aborted: "已中止",
  "No skills are installed in this profile. The server may provide tools separately.":
    "这个配置档案尚未安装技能。服务器还可能单独提供工具。",
  "Read-only sharing": "只读分享",
  "What to share": "分享内容",
  "Conversation snapshot": "会话快照",
  "Anyone with the link can read this copy of the selected file.":
    "持有链接的人都能读取所选文件的这份副本。",
  "Anyone with the link can read the user and assistant messages saved so far. Tool output and attachments are excluded.":
    "持有链接的人都能读取目前已保存的用户和助手消息。分享不含工具输出和附件。",
  "Expiry (server default if empty)": "到期时间（留空使用服务器默认值）",
  "Create read-only link": "创建只读链接",
  "Read-only link": "只读链接",
  "My shares": "我的分享",
  "Could not load My shares.": "无法加载我的分享。",
  "No shared snapshots yet.": "还没有分享。",
  "Expires {time}": "到期时间 {time}",
  "Revoke link": "撤销链接",
  "Link expired": "链接已过期",
  "Link revoked.": "链接已撤销。",
  "Link copied.": "链接已复制。",
  "Select and copy the link.": "请选择并复制链接。",
  "The result could not be confirmed. Refresh My shares before trying again.":
    "无法确认结果。请先刷新“我的分享”，再决定是否重试。",
  "This share already exists. Revoke it and create a new link if you lost the original.":
    "此分享已创建。如果已丢失原链接，请先撤销，再创建新链接。",
  "No connectors are loaded. Connectors make tools from other services available to Octos.":
    "当前没有加载连接器。通过连接器，Octos 可以使用其他服务提供的工具。",
  "Chats you start will appear here.": "你开始的对话会显示在这里。",
  "Sessions you start in your project folders will appear here.":
    "你在项目文件夹里开始的会话会显示在这里。",
  "Sessions you start in this folder will appear here.":
    "你在这个文件夹里开始的会话会显示在这里。",
  "No matches": "没有匹配项",
  "Edit and resend": "编辑后重发",
  "Edit in new branch": "在新分支中编辑",
  "Keep this conversation and rewind a new branch to before this turn. Edit the draft there and send it when ready.":
    "保留此对话，在新分支回到这一轮之前。你可以在那里修改草稿，准备好后再发送。",
  "Editing sent messages requires conversation rewind and branching on this server.":
    "此服务缺少回退或分支功能，无法编辑已发送的消息。",
  "This message cannot be matched to a rewindable turn.":
    "无法在可回退的历史中定位这条消息。",
  "Open edited branch": "打开编辑分支",
  "Open fork": "打开新分支",
  "Fork conversation…": "分叉对话…",
  "Conversation fork opened in the background. Your selection was not changed.":
    "已在后台打开对话分支，当前选中会话未变。",
  "Workspace snapshot restored. Conversation history was not changed.":
    "已还原工作区快照，对话历史未变。",
  "Conversation rewound. Workspace files were not restored.":
    "对话已回退，工作区文件未还原。",
  "This conversation is read-only in this tab.": "此会话在本标签页中为只读。",
  "This server cannot open a branch of a managed Chat. Editing sent messages is unavailable here.":
    "当前服务无法打开托管聊天的分支，因此暂不支持编辑已发送的消息。",
  "The full conversation is unavailable to save as a branch.":
    "无法取得完整对话来保存原分支。",
  "The branch copy could not be verified. Your original conversation is intact.":
    "未能核实原分支内容，当前对话仍在原处。",
  Branches: "分支",
  "Session branches": "会话分支",
  "Close branches": "关闭分支列表",
  "Visible branches in this workspace and profile.":
    "当前工作区和配置档案中可见的分支。",
  "Current session": "当前会话",
  "From {parent}": "源自 {parent}",
  "{count} messages copied · turn unknown":
    "已复制 {count} 条消息 · 分叉的一轮未知",
  "Before the first turn": "第一轮之前",
  "After turn {turn}": "第 {turn} 轮之后",
  Off: "关闭",
  "Search settings": "搜索设置",
  "No matching settings": "没有找到匹配的设置",
  "Personal preferences": "个人偏好",
  "Server and workspace": "服务器与工作区",
  "Save changes": "保存修改",
  Annotate: "添加批注",
  "The model returned an incomplete or unusable suggestion. Your annotations are still here.":
    "模型返回的建议不完整或无法读取。你的批注已保留。",
  "Couldn’t request suggestions. Check access and try again.":
    "未能获取建议。请检查访问权限后重试。",
  "Select a cell to annotate": "选择要批注的单元格",
  "Empty cell": "空单元格",
  "Select source text to annotate": "选择要批注的源文本",
  "Requested change": "希望如何修改",
  "This selection already has an annotation.": "这段选区已有批注。",
  "Add annotation": "保存批注",
  "No change": "无改动",
  "Accept change": "接受此处修改",
  "Remove annotation": "移除批注",
  "Apply selected changes": "写入选中的修改",
  "Requesting suggestions…": "正在获取建议…",
  "Request suggestions": "提交批注并获取建议",
  "Line {row}, column {column}": "第 {row} 行，第 {column} 列",
  "The model is working. You can review your annotations when it finishes.":
    "模型正在工作。完成后可以继续处理批注。",
  "The workspace is busy. Try again when the work finishes.":
    "工作区正忙，请等当前工作结束后重试。",
  "Access to this original changed. Your annotations are still here.":
    "原文件的访问权限已变化。你的批注已保留。",
  "Edit original": "编辑原文件",
  "Saved to the workspace and recorded in this conversation.":
    "已保存到工作区，此次修改已记入会话。",
  "Workspace original": "工作区原文件",
  "Markdown text": "Markdown 正文",
  "Edit CSV cells": "编辑 CSV 单元格",
  "Row {row}, column {column}": "第 {row} 行，第 {column} 列",
  "Use UTF-8 text up to 256 KiB.": "请使用 256 KiB 以内的 UTF-8 文本。",
  "The original changed. Your draft is still here. Copy your changes before reloading.":
    "原文件已变更，草稿已保留。重新读取前可先复制你的修改。",
  "The workspace is busy. Try saving again when the work finishes.":
    "工作区正在使用中，等当前任务结束后再保存。",
  "The server refused the edit. Your draft is still here.":
    "服务器拒绝了此次修改，草稿已保留。",
  "Save not confirmed. Retry the same save to check its outcome.":
    "尚未确认保存结果。请重试这次保存以核对结果。",
  "This file’s formatting cannot be preserved by the editor.":
    "编辑器无法完整保留这个文件的格式。",
  "Editing is unavailable. You can copy your draft.":
    "当前无法编辑，你可以复制草稿。",
  "Retry save": "重试保存",
  "Reload original": "重新读取原文件",
  "Couldn’t reopen the workspace original.": "无法重新读取工作区原文件。",
  "Discard this draft and reload the original?":
    "放弃这份草稿并重新读取原文件？",
  "Discard this draft?": "放弃这份草稿？",
  "Work mode": "工作模式",
  Chats: "对话",
  "New chat": "新对话",
  "Chat needs a server that gives every chat its own folder. This server does not yet.":
    "对话需要服务器为每个对话单独分配文件夹，这台服务器还不支持。",
  "Choose a chat from the list.": "从列表里选一个对话。",
  "The session last open in Code is no longer available, so nothing was opened. Choose one from the list.":
    "上次在编码里打开的会话已经不在了，所以什么都没打开。请从列表里选一个。",
  "The chat last open here is no longer available, so nothing was opened. Choose one from the list.":
    "上次打开的对话已经不在了，所以什么都没打开。请从列表里选一个。",
  "No chats yet.": "还没有对话。",
  "No chats yet. Start one to draft, summarize or plan.":
    "还没有对话。新开一个，起草、总结或者做计划都行。",
  "Choose a chat from the list, or start a new one.":
    "从列表里选一个对话，或者新开一个。",
  "Ask Octos anything…": "想问 Octos 什么都可以…",
  "Could not open the new chat. Try again.": "新对话没能打开，请重试。",
  "No usable model setup yet. Open a Code session once to finish setup, then start a chat.":
    "还没有可用的模型配置。先在「编码」里完成一次设置，再回来开对话。",
  "Could not start a new chat. Try again.": "没能新建对话，请重试。",
  "Making this chat read-only with no network. Sending waits until the server confirms it.":
    "正在把这个对话设为只读、禁止联网，服务器确认后才能发送。",
  "The server hasn't confirmed that this chat is read-only with no network, so sending is blocked in this chat.":
    "服务器还没确认这个对话是只读、禁止联网，所以这个对话暂时不能发送。",
  "Changing the permission. Sending waits until the server confirms it.":
    "正在更改权限，服务器确认后才能发送。",
  "Another tab is changing the permission. Sending waits until the server confirms it.":
    "另一个标签页正在更改权限，服务器确认后才能发送。",
  "The server didn't confirm the permission change, so sending is paused until you re-read it.":
    "服务器没有确认这次权限更改，重新读取之前暂停发送。",
  "The server didn't confirm the permission change. Re-read it before sending.":
    "服务器没有确认这次权限更改，请先重新读取再发送。",
  "Another tab is changing this chat's permission.":
    "另一个标签页正在更改这个对话的权限。",
  "The server hasn't confirmed this chat's permission change.":
    "服务器还没确认这个对话的权限更改。",
  "Shared model and memory · its own folder": "共用模型和记忆 · 独立文件夹",
  "Choose a session from the list, or start a new one.":
    "从列表里选一个会话，或者新建一个。",
  "% of": "% /",
  "(attachment prompt)": "（附件请求）",
  ". Existing sessions may still refer to it.": "。现有会话可能仍在使用它。",
  ". Restart Octos to apply the new default.":
    "。重启 Octos 后应用新的默认配置。",
  ". This Octos process is still serving": "。当前 Octos 进程仍在使用",
  "API key": "API 密钥",
  "API key (optional)": "API 密钥（可选）",
  "Leave it empty if your endpoint needs no key. A key is sent only to your Octos server for test and save; never stored by this browser client.":
    "地址不需要密钥就留空。填了的密钥只发给你的 Octos 服务器用于测试和保存，浏览器客户端不会存储。",
  "Included in plan": "套餐内",
  "API protocol": "API 协议",
  Activity: "活动",
  "Add a provider route to make a model available to Octos.":
    "添加提供商路由，让 Octos 可以使用该模型。",
  "Add model provider": "添加模型提供商",
  "Add provider": "添加提供商",
  "Add workspace": "添加工作区",
  "Agent preset": "智能体预设",
  "Agent roster": "智能体概览",
  "Aliases:": "别名：",
  "Applies to Profile": "应用于配置档案",
  "Applying and refreshing the owning Session…": "正在应用并刷新所属会话…",
  "Approval required": "需要批准",
  "Ask Octos to work on this repository": "让 Octos 处理此代码仓库",
  "Access token": "访问令牌",
  "Automatic snapshots are disabled. Existing snapshots remain available.":
    "自动快照已禁用。现有快照仍可使用。",
  "Available from endpoint": "服务端提供的模型",
  "Back to workspaces": "返回工作区",
  Backend: "后端",
  "Backend:": "后端：",
  Available: "可用",
  Missing: "没有",
  Unknown: "未知",
  "Execution environment": "执行环境",
  "Docker image": "Docker 镜像",
  "No isolation": "无隔离",
  "Reading execution environment…": "正在读取执行环境…",
  "Execution environment is not available": "无法读取执行环境",
  "This environment does not support probing": "这个环境不支持探测",
  "Probe failed: {value0}": "探测失败：{value0}",
  "Probed:": "探测时间：",
  "Base URL": "基础 URL",
  "Branch (server default: main)": "分支（服务器默认：main）",
  "Cache epoch": "缓存代次",
  "{connector} needs a response": "{connector} 需要你填写信息",
  "The connector could not accept this value. Edit it or cancel.":
    "连接器未接受这个值。请修改或取消。",
  "The connector response could not be confirmed.":
    "未能确认连接器是否收到回应。",
  Cancel: "取消",
  "Cancel skill change": "取消技能更改",
  "Catalog rows are unverified candidates, not confirmed workspace sessions. The server may return a legacy global list even when a workspace is requested. Bare IDs cannot safely identify a historical conversation.":
    "目录条目是未经验证的候选项，不是已确认的工作区会话。即使请求了指定工作区，服务器也可能返回旧版全局列表。仅凭短 ID 无法安全识别历史对话。",
  Change: "更改",
  "Choose a protocol": "选择协议",
  "Choose a workspace": "选择工作区",
  "Choose this workspace’s profile": "选择此工作区的配置档案",
  "Choose where this coding session will run.": "选择此编程会话的运行位置。",
  Close: "关闭",
  "Close context": "关闭上下文",
  "Close history": "关闭历史记录",
  "Close history picker": "关闭历史选择器",
  "Close inventory": "关闭清单",
  "Close review": "关闭审查",
  "Close search": "关闭搜索",
  "Close skills": "关闭技能",
  "Close thinking effort": "关闭思考设置",
  Code: "代码",
  "Coding workspace": "编程工作区",
  "Collapse sidebar": "收起侧栏",
  Commands: "命令",
  "Compact context": "压缩上下文",
  "Compact this session now? Older context may be summarized. The durable transcript remains on the server.":
    "现在压缩此会话吗？较早的上下文可能会被摘要替代。持久对话记录仍保留在服务器上。",
  "Compacting context ·": "正在压缩上下文 ·",
  "Compaction mode": "压缩模式",
  "Server default (not reported)": "服务器默认（未报告）",
  applied: "已生效",
  "unknown status ({value0})": "未知状态（{value0}）",
  Exact: "精确",
  "Rebuilt from history": "已从历史重建",
  "Unknown state ({value0})": "未知状态（{value0}）",
  manual: "手动",
  automatic: "自动",
  "unknown trigger ({value0})": "未知触发方式（{value0}）",
  "Complete the required provider fields to save.":
    "填写提供商的必填字段后即可保存。",
  "Completed task": "已完成任务",
  "Configure one Octos model identity, endpoint route, and write-only credential.":
    "配置一个 Octos 模型身份、服务端路由和只写凭据。",
  "Configured profile models": "配置档案中的模型",
  "Configured providers": "已配置提供商",
  "Configured. Enter a value only to replace it; the stored key is never read back.":
    "已配置。仅在需要替换时输入新值；已存储的密钥绝不会回读。",
  Confirm: "确认",
  "Confirm compaction": "确认压缩",
  "Confirm context compaction": "确认上下文压缩",
  "Confirm history change": "确认历史更改",
  "Confirm history identity": "确认历史身份",
  "Confirm removal": "确认删除",
  "Confirm skill change": "确认技能更改",
  Connect: "连接",
  "Connect an Octos server": "连接 Octos 服务器",
  "Connect to Octos": "连接 Octos",
  Connection: "连接",
  View: "视图",
  "Session panel": "会话面板",
  Notifications: "通知",
  Approval: "审批",
  Question: "问题",
  "Message input": "消息输入框",
  "Model management": "模型管理",
  "Connection confirmation": "连接确认",
  "Context and cache": "上下文与缓存",
  "Context changes are available when this session is idle.":
    "会话空闲时可以更改上下文。",
  "Context estimate": "上下文估算",
  "Context lifecycle has not been reported by this server.":
    "此服务器尚未报告上下文生命周期。",
  "Context window used": "上下文窗口使用量",
  "Context window used:": "上下文窗口使用量：",
  Continue: "继续",
  "Conversation timeline": "对话时间线",
  Copied: "已复制",
  Copy: "复制",
  Attachments: "附件",
  Download: "下载",
  "Download {name}": "下载 {name}",
  "Downloading…": "正在下载…",
  "This file could not be loaded.": "无法加载此文件。",
  "Choose from current workspace": "从当前工作区选择",
  "Search workspace files": "搜索工作区文件",
  "Workspace files": "工作区文件",
  "Searching workspace files…": "正在搜索工作区文件…",
  "Couldn’t list workspace files.": "无法列出工作区文件。",
  "Showing the first 30 matches. Type more to narrow the list.":
    "已显示前 30 个结果，可继续输入以缩小范围。",
  "No matching files in the folders searched.":
    "已搜索的文件夹中没有匹配文件。",
  "No matching files.": "没有匹配的文件。",
  "Search more folders": "搜索更多文件夹",
  "Copy code block": "复制代码块",
  "Line numbers": "行号",
  "Expand code": "展开代码",
  "Collapse code": "折叠代码",
  "Copy diagnostics": "复制诊断信息",
  "Copy failed": "复制失败",
  "Copy the conversation into a new session in the same workspace. This does not create a Git worktree or a workspace copy.":
    "将对话复制到同一工作区的新会话。这不会创建 Git 工作树或工作区副本。",
  "Octos saves the choice when the next user turn starts. Profile default clears the Session override at that point. Providers may ignore effort for models without reasoning controls.":
    "Octos 在下一轮用户请求开始时保存此选择。选择配置档案默认值会在那时清除会话覆盖设置。不支持推理控制的模型可能忽略此设置。",
  "Octos stores the write-only key under this environment-name reference; the value itself is never read back.":
    "Octos 以此环境变量名称存储只写密钥；密钥值本身绝不会回读。",
  "Could not connect": "连接失败",
  "Use the server address without credentials, query parameters, or a fragment. Enter your access token in its own field.":
    "服务器地址不能包含凭据、查询参数或片段。请在访问令牌输入框中填写凭据。",
  "Access token is required.": "请输入访问令牌。",
  "Re-enter the access token": "重新输入访问令牌",
  "Can't reach {value0}": "连不上 {value0}",
  "check the address": "检查服务器地址",
  "Could not open the Octos UI Protocol connection":
    "无法打开 Octos UI 协议连接",
  "Octos UI Protocol connection closed": "Octos UI 协议连接已关闭",
  "This account can't open the Profile for this folder. Choose another folder, or ask the server admin for access and try again.":
    "此账号无权打开这个文件夹对应的配置档案。请换一个文件夹，或请服务器管理员开通权限后重试。",
  "Could not delete this provider. The configuration was kept; try again.":
    "无法删除此提供商。配置已保留，请重试。",
  "Create conversation fork": "创建对话分支",
  "Create this profile’s coding conversation in the folder":
    "在此文件夹中创建该配置档案的编程对话",
  "Credential configured": "已配置凭据",
  "Credential environment": "凭据环境变量",
  "Credential not configured": "未配置凭据",
  Current: "当前",
  "Current workspace": "当前工作区",
  "This chat's folder": "本对话的文件夹",
  "Every chat has its own folder. Files you let Octos save in this chat go there.":
    "每个对话都有自己的文件夹。你允许 Octos 在本对话里保存的文件会放在这里。",
  "Folder path": "文件夹路径",
  Default: "默认",
  "This template needs write permission. Switch before sending.":
    "此模板需要写入权限，请先切换。",
  "Could not restore the permission from before this template.":
    "无法恢复使用模板前的权限。",
  Delete: "删除",
  "Delete…": "删除…",
  "Delete this session?": "删除这个会话？",
  "Could not delete this session.": "无法删除这个会话。",
  "Could not rename this session.": "无法重命名这个会话。",
  "More actions for {title}": "更多操作：{title}",
  "Enter a title.": "请输入标题。",
  Rename: "重命名",
  "Session actions": "会话操作",
  "Session title": "会话标题",
  "Stop this session’s work first.": "请先停止这个会话的工作。",
  "Switch to another session first.": "请先切换到其他会话。",
  "“{title}” and its conversation will be deleted from the server. This cannot be undone.":
    "服务器上的「{title}」及其对话将被删除，且无法撤销。",
  Del: "Del",
  "Delete model provider?": "删除模型提供商？",
  "Delete provider": "删除提供商",
  "Deleting…": "正在删除…",
  Deterministic: "确定性",
  Disconnect: "断开连接",
  "Disconnect keeps this server remembered. Forget removes the saved server and its tab-scoped credential.":
    "断开连接仍会记住此服务器。忘记服务器会删除已保存的服务器和此标签页中的凭据。",
  "Each new prompt captures this Session’s choice when queued. Changing it does not alter a running turn or already queued prompts.":
    "每条新请求在加入队列时使用此会话的当前设置。更改设置不会影响正在运行或已排队的请求。",
  Edit: "编辑",
  "Edit model provider": "编辑模型提供商",
  "Effort for new prompts": "新请求的思考强度",
  "Enter API key": "输入 API 密钥",
  "Enter a path on the Octos server to start a session.":
    "输入 Octos 服务器上的路径以启动会话。",
  "Esc stops the active turn": "Esc 停止当前轮次",
  "Expand sidebar": "展开侧栏",
  "Expand to load sessions.": "展开以加载会话。",
  "Fetch available models": "获取可用模型",
  "Fetching…": "正在获取…",
  "Filesystem access": "文件系统访问",
  "Forget saved connection": "忘记已保存的连接",
  "Forget server": "忘记服务器",
  "Stop server": "停止服务器",
  "Stops octos serve on this computer, like Ctrl+C in its terminal. Every connected client is disconnected and running turns are cancelled. Start it again from a terminal.":
    "停止本机上的 octos serve，效果等同于在其终端按 Ctrl+C。所有已连接的客户端都会断开，正在运行的那一轮会被取消。需要时请在终端中重新启动。",
  "Stop the Octos server?": "停止 Octos 服务器？",
  "Every client connected to this server — this tab, other tabs, the terminal — is disconnected, and any running turn is cancelled. Conversations are kept on disk. To use Octos again, start octos serve from a terminal.":
    "连接到此服务器的所有客户端（本标签页、其他标签页、终端）都会断开，正在运行的那一轮会被取消。会话保存在磁盘上，不会丢失。要再次使用 Octos，请在终端中启动 octos serve。",
  "Shutdown was not confirmed. Check the server before trying again.":
    "未能确认服务器是否已停止。请先检查服务器状态，再决定是否重试。",
  "Fork:": "分支：",
  "GLM-5.3-Flash guidance": "GLM-5.3-Flash 使用指南",
  "GLM-5.3-Flash recommended settings": "GLM-5.3-Flash 建议设置",
  Generation: "代次",
  "Group by": "分组方式",
  "Group sessions by": "会话分组方式",
  "I confirm this Session should open in Profile":
    "我确认应在以下配置档案中打开此会话",
  Image: "图片",
  "In one list": "统一列表",
  "Incomplete task": "未完成任务",
  "Installed skills": "已安装技能",
  "Installed:": "已安装：",
  "Last cache invalidation": "上次缓存失效",
  "Last compaction:": "上次压缩：",
  "Leave blank to keep the configured key": "留空以保留已配置密钥",
  "Leave empty to review the current project changes.":
    "留空以审查当前项目的更改。",
  "License not reported": "未报告许可证",
  "Line-level diff unavailable for this mutation.":
    "此更改没有可用的逐行差异。",
  "Load more": "加载更多",
  "Load more artifact": "加载更多产物内容",
  "Loading model providers…": "正在加载模型提供商…",
  "Loading models…": "正在加载模型…",
  "Loading recent workspace paths…": "正在加载最近工作区路径…",
  "Loading runtime inventory…": "正在加载运行时清单…",
  "Loading server history…": "正在加载服务器历史…",
  "Loading sessions…": "正在加载会话…",
  "Loading the server snapshot…": "正在加载服务器快照…",
  "Loading workspaces": "正在加载工作区",
  Completed: "已完成",
  "Loading…": "正在加载…",
  "MCP server status": "MCP 服务器状态",
  "Manage the active profile’s provider routes and credentials. Model selection and the current Session runtime remain separate.":
    "管理当前配置档案的提供商路由和凭据。模型选择与当前会话的运行时保持分离。",
  Mode: "模式",
  Model: "模型",
  "Model ID": "模型 ID",
  "Model discovery tests the unsaved endpoint shown here.":
    "模型发现会测试此处尚未保存的服务地址。",
  "Model identity is fixed. Add the new model, switch the profile default, then delete this route.":
    "模型身份不可更改。请添加新模型、切换配置档案默认模型，然后删除此路由。",
  "Model providers": "模型提供商",
  "Model request parameters": "模型请求参数",
  "Model suggestions": "模型建议",
  "Model summary": "模型概览",
  Name: "名称",
  "Native code review": "原生代码审查",
  "Network access": "网络访问",
  New: "新建",
  "New conversation name": "新对话名称",
  "New line": "新行号",
  "Added line": "新增行",
  "Removed line": "删除行",
  "Unchanged line": "未改动行",
  "New session": "新会话",
  "New from template in {name}": "在 {name} 中从模板新建",
  "From template": "从模板新建",
  "Choose a new session template": "选择新会话模板",
  "Close templates": "收起模板",
  "Could not save the template launch. Check this tab's storage and retry.":
    "无法保存模板草稿，请检查此标签页的存储后重试。",
  "New session in {value0}": "在 {value0} 中新建会话",
  "No API key required": "无需 API 密钥",
  "No MCP servers reported by this runtime.": "此运行时未报告 MCP 服务器。",
  "No matching historical candidates.": "没有匹配的历史候选项。",
  "No matching servers.": "没有匹配的服务器。",
  "No packages in the skill registry matched your search. Tools bundled with the server may be absent from this registry.":
    "技能注册表中没有匹配的包。服务器随附的工具可能不在这个注册表中。",
  "No matching tools.": "没有匹配的工具。",
  "No model providers configured": "尚未配置模型提供商",
  "No models are available.": "没有可用模型。",
  "No recent workspace paths": "没有最近工作区路径",
  "Search loaded lines": "搜索已加载的行",
  "Search file text": "搜索文件内容",
  "No matching lines.": "没有匹配的行。",
  "Collapse section": "折叠这一段",
  "Expand section": "展开这一段",
  "Structured preview is unavailable. Showing the original text.":
    "无法显示结构预览，已显示原文。",
  "This file contains a syntax error. The preview preserves its source.":
    "文件含有语法错误，预览中保留了原文。",
  "This browser couldn't play the file. Download it to open it in a media player.":
    "当前浏览器无法播放这个文件。可以下载后用播放器打开。",
  "Previous part of line": "本行上一段",
  "Next part of line": "本行下一段",
  "This text encoding could not be read. Download the original file to open it.":
    "无法读取这种文本编码。请下载后打开原文件。",
  "Copy source": "复制原文",
  "Copy loaded text": "复制已加载的文本",
  "No text content.": "没有文本内容。",
  "No user turns to rewind.": "没有可回退的用户轮次。",
  "No workspace snapshots available.": "没有可用工作区快照。",
  "No workspaces yet.": "暂无工作区。",
  "Not reported": "未报告",
  "Not reported by this server": "此服务器未报告",
  "Octos currently stores model identity, route, and credential only. Request parameters are read-only guidance here until Octos advertises a writable parameter schema.":
    "Octos 当前只存储模型身份、路由和凭据。在 Octos 声明可写参数格式之前，此处的请求参数仅作为只读参考。",
  "Octos needs input": "Octos 需要输入",
  "Octos server": "Octos 服务器",
  "OctoSpace stopped rendering": "OctoSpace 渲染已停止",
  "OctoSpace setup": "OctoSpace 设置",
  "Octoscode setup": "Octoscode 设置",
  "Official guide": "官方指南",
  "Old line": "旧行号",
  "Only the open session is shown.": "仅显示已打开的会话。",
  "Open {value0}": "打开 {value0}",
  "Opening and verifying the selected historical identity…":
    "正在打开并验证所选历史身份…",
  "Opening does not submit a prompt. Canceling prevents later selection but cannot undo an already confirmed server opening.":
    "打开不会发送请求。取消可阻止之后的选中操作，但无法撤销服务器已确认的打开操作。",
  "Opening durable session…": "正在打开持久会话…",
  Other: "其他",
  "Output tokens": "输出 token",
  opening: "正在打开",
  live: "进行中",
  Deny: "拒绝",
  Permission: "权限",
  Permissions: "权限",
  Plan: "计划",
  "Original attachment unavailable": "原始附件不可用",
  "Preview unavailable": "预览不可用",
  Primary: "主要",
  "Product navigation": "产品导航",
  Profile: "配置档案",
  "Profile ID": "配置档案 ID",
  "Profile default": "配置档案默认值",
  "Profile default is": "配置档案默认值为",
  "Profile default model": "配置档案默认模型",
  "Profile default {value0} is pending an Octos restart":
    "配置档案默认模型 {value0} 将在 Octos 重启后生效",
  "Profile defaults are read-only on this server.":
    "此服务器的配置档案默认设置为只读。",
  "Profile model": "配置档案模型",
  "Profile name": "配置档案名称",
  "Profile skills": "配置档案技能",
  Prompt: "提示词",
  "Prompt normalization:": "提示词规范化：",
  "Provider / family ID": "提供商 / 系列 ID",
  "Provider cache read": "提供商缓存读取",
  "Provider cache write": "提供商缓存写入",
  "Provider catalog": "提供商目录",
  "Provider changes update the saved Profile configuration. Restart Octos before relying on route or credential changes in an already bootstrapped runtime.":
    "提供商更改会更新已保存的配置档案。对于已经启动的运行时，请重启 Octos 后再使用新的路由或凭据。",
  "Provider configuration is read-only on this server.":
    "此服务器的提供商配置为只读。",
  "Provider default": "提供商默认值",
  "Provider identity is fixed. Add another provider to change it.":
    "提供商身份不可更改。请添加另一提供商。",
  "Provider settings": "提供商设置",
  "Read-only provider guidance": "只读提供商指南",
  "Read-only status reported by the server. This runtime does not provide tool or MCP configuration editing.":
    "服务器报告的只读状态。此运行时不提供工具或 MCP 配置编辑。",
  "Reading unverified history candidates…": "正在读取未验证的历史候选项…",
  Recent: "最近",
  "Recent workspace paths": "最近工作区路径",
  Recovery: "恢复",
  "Redacted crash diagnostics": "已脱敏的崩溃诊断",
  Refresh: "刷新",
  "Refresh historical candidates": "刷新历史候选项",
  "Refresh inventory": "刷新清单",
  "Refresh skills": "刷新技能",
  "Refreshing recent paths…": "正在刷新最近路径…",
  "Refreshing…": "正在刷新…",
  "Registry query": "注册表查询",
  "Reinstall from the original source to recover the removed skill.":
    "从原始来源重新安装可恢复已移除的技能。",
  "Reload app": "重新加载应用",
  "Reload history": "重新加载历史",
  "Review the decisions remembered for this conversation.":
    "查看仅对此会话生效的审批决定。",
  "This server cannot list remembered approvals.":
    "此服务器无法列出已记住的审批。",
  "Open a conversation to see its remembered approvals.":
    "打开会话后可查看其中已记住的审批。",
  "View remembered approvals": "查看已记住的审批",
  "Tool: {name}": "工具：{name}",
  "Remembered approvals": "已记住的审批",
  Remove: "移除",
  "Remove the selected user-rooted thread and all later user turns, then edit and resend its initial prompt. Workspace files and unthreaded system messages are not restored or removed.":
    "移除所选用户线程及之后的所有用户轮次，然后编辑并重新发送其初始请求。工作区文件和未归属线程的系统消息不会被恢复或移除。",
  "Report this crash ↗": "报告此崩溃 ↗",
  "Repository or server-side path": "仓库或服务器端路径",
  "Requires:": "需要：",
  "Restore server-owned files to a saved snapshot. This can replace workspace changes; conversation messages are not rewound.":
    "将服务器上的文件恢复到已保存快照。这可能覆盖工作区更改；对话消息不会回退。",
  "Restore “{value0}” in this workspace?": "在此工作区恢复“{value0}”？",
  "Results and any errors appear in this Session. You can queue ordinary prompts while review runs, or stop it using the Session's Stop control.":
    "结果和错误会显示在此会话中。审查运行时可以排队普通请求，也可以使用会话的停止控件中止审查。",
  "Results are incomplete.": "结果不完整。",
  "Resume historical conversation": "恢复历史对话",
  Retry: "重试",
  "Retry Session refresh": "重试刷新会话",
  Changes: "改动",
  "Changes scope": "改动范围",
  "Back to conversation": "返回对话",
  "Workspace uncommitted changes": "工作区未提交改动",
  "Includes staged, unstaged and untracked files. Changes may come from other sessions.":
    "包含暂存、未暂存和未跟踪文件，也可能包含其他会话的改动。",
  "This server does not support uncommitted Git changes.":
    "此服务器不支持查看 Git 未提交改动。",
  "This workspace is not a Git repository.": "当前工作区不是 Git 仓库。",
  "Git is not available on this server.": "此服务器未安装可用的 Git。",
  "Working tree has no uncommitted Git changes.":
    "当前工作区没有未提交的 Git 改动。",
  "Git: {branch} · {staged} staged · {unstaged} unstaged · {untracked} untracked":
    "Git：{branch} · 已暂存 {staged} · 未暂存 {unstaged} · 未跟踪 {untracked}",
  "detached HEAD": "分离头指针",
  "unborn branch": "尚无提交",
  "Diff truncated to server size limit.": "差异已按服务器大小上限截断。",
  "Uncommitted changes": "未提交的改动",
  "Uncommitted changes ({branch})": "未提交的改动（{branch}）",
  "Uncommitted changes (detached HEAD)": "未提交的改动（分离头指针）",
  "No session change preview yet. You can also inspect uncommitted Git changes.":
    "暂无会话改动预览，也可以查看 Git 未提交改动。",
  "No session change preview yet.": "暂无会话改动预览。",
  "No session change preview is available. Check the files in your workspace.":
    "暂无会话改动预览，可查看工作区中的文件。",
  "No session change preview is available. Select a changed file above, or check the files in your workspace.":
    "暂无会话改动预览。可选择上方的改动文件，或查看工作区中的文件。",
  "Review changes": "审查更改",
  "Review diff": "审查差异",
  "Review instructions (optional)": "审查要求（可选）",
  "Rewind to checkpoint #{value0}?": "回退到检查点 #{value0}？",
  "Rewound prompt (your existing draft was preserved)":
    "回退后的请求（已保留现有草稿）",
  "Route ID": "路由 ID",
  "Route identity is fixed for existing configurations.":
    "现有配置的路由身份不可更改。",
  "Route label": "路由标签",
  "Run the setup on the server, then reconnect this workspace.":
    "请在服务器上完成初始化，然后重新连接此工作区。",
  "For a server you run on this machine, restart it with `octos serve --solo` instead and finish setup here.":
    "本机自己运行的服务器，可改用 `octos serve --solo` 重新启动，然后在这里完成设置。",
  "Run the server's native review specialists on the current project changes. This starts a Session turn; it is not a diff preview.":
    "使用服务器的原生审查专家检查当前项目更改。这会启动一个会话轮次，而不是仅显示差异预览。",
  "Runtime model: {value0}.{value1} Open Settings.":
    "运行时模型：{value0}。{value1} 打开设置。",
  "Runtime not reported": "未报告运行时",
  "Runtime tools": "运行时工具",
  Save: "保存",
  "Saving…": "正在保存…",
  "Search history": "搜索历史",
  "Search names, status, or tools…": "搜索名称、状态或工具…",
  "Search registry": "搜索注册表",
  "Search runtime inventory": "搜索运行时清单",
  "Assistant reply · {excerpt}": "助手回复 · {excerpt}",
  "Your message · {excerpt}": "你的发言 · {excerpt}",
  "Searching conversation history…": "正在搜索会话正文…",
  "Some conversation history could not be searched.": "部分会话正文未能检索。",
  "Search sessions": "搜索会话",
  "Titles, folders, messages": "标题、文件夹、会话正文",
  "Titles, folders, recent prompts": "标题、文件夹、最近提问",
  "Selected full identity:": "所选完整身份：",
  "Semantic boundary": "语义边界",
  "Sending…": "正在发送…",
  "Sent only to your Octos server for test and save; never stored by this browser client.":
    "仅发送至您的 Octos 服务器用于测试和保存；浏览器客户端不会存储。",
  "Server Profile:": "服务器配置档案：",
  "Server decision": "服务器决定",
  "Server origin": "服务器地址",
  "Server workspace path": "服务器工作区路径",
  Session: "会话",
  "Session context": "会话上下文",
  "Session runtime": "会话运行时",
  "Session search results": "会话搜索结果",
  "Session status": "会话状态",
  "Session usage": "会话用量",
  "Session view options": "会话视图选项",
  Sessions: "会话",
  "Sessions are still loading.": "会话仍在加载。",
  "Sets the default for the active Octos profile and affects every Session using that profile. This is not a Session-only override.":
    "设置当前 Octos 配置档案的默认值，影响使用该档案的所有会话，而非仅覆盖当前会话。",
  Settings: "设置",
  Show: "显示",
  "Show reasoning in this Session’s transcript": "在此会话记录中显示推理内容",
  "Showing sessions confirmed in this tab.": "显示此标签页已确认的会话。",
  "Skill changes are paused while known work is running in this Profile.":
    "此配置档案有已知任务运行时，技能变更已暂停。",
  "Skill registry": "技能注册表",
  "Skills are shared by this Profile, not installed in your browser. An installed skill can run its code on the server, so review and trust the source first.":
    "技能由这个配置档案共享，不会装到浏览器里。装好的技能可以在服务器上运行它的代码，请先审查并信任来源。",
  "Source Session changed. Close and reopen this picker.":
    "来源会话已更改。请关闭并重新打开此选择器。",
  Start: "开始",
  "Start a new session in {value0}": "在 {value0} 中新建会话",
  "Start a session to open a workspace.": "开始会话以打开工作区。",
  "Start a session to open this workspace.": "开始会话以打开此工作区。",
  "Start native review": "开始原生审查",
  "Start new session with": "新会话使用",
  "Starting…": "正在启动…",
  Status: "状态",
  Stop: "停止",
  "Stopping…": "正在停止…",
  "Target Profile:": "目标配置档案：",
  "Target workspace:": "目标工作区：",
  "Task output": "任务输出",
  "Test connection": "测试连接",
  "Test, save & open": "测试、保存并打开",
  "Testing…": "正在测试…",
  "The Octos profile backing this session.": "此会话使用的 Octos 配置档案。",
  "The coding-agent preset used for this session.":
    "此会话使用的编程智能体预设。",
  "The model reported by this Session runtime.": "此会话运行时报告的模型。",
  "The preview is ready, but it contains no changed files.":
    "预览已就绪，但没有变更文件。",
  "The prompt contained attachments; reattach them before resending.":
    "提示包含附件；重新发送前请重新附加。",
  "The server returned an invalid catalog.": "服务器返回了无效目录。",
  "The workspace attached to this session.": "此会话关联的工作区。",
  "Thinking effort": "思考强度",
  Thinking: "思考",
  "Thinking effort · {level}": "思考强度 · {level}",
  "Follow profile settings": "沿用当前配置的默认强度",
  "Direct answers": "直接回答",
  "Quick checks": "快速核对信息",
  "Everyday tasks": "日常问答与写作",
  "Complex problems": "分析复杂问题",
  "Most thorough, takes longer": "深入推理，耗时更长",
  "This Octos server does not advertise profile model management.":
    "此 Octos 服务器未声明支持配置档案模型管理。",
  "This Octos server does not advertise provider management.":
    "此 Octos 服务器未声明支持提供商管理。",
  "This folder is known to more than one profile. Choose which profile should own the new Session.":
    "此文件夹关联多个配置档案。请选择新会话应使用哪个档案。",
  "This provider uses its native or local authentication path.":
    "此提供商使用原生或本地认证方式。",
  "This removes the configured route for": "这将移除以下已配置路由：",
  "This server cannot onboard from the Web": "此服务器不支持从网页完成配置",
  "This session": "此会话",
  "This turn contains": "此轮次包含",
  "Try again": "重试",
  "Couldn't read this folder.": "没能读取这个文件夹。",
  "Nothing here.": "这里什么也没有。",
  "The workspace as the server lists it, one folder at a time.":
    "服务器给出的工作区，按文件夹逐层列出。",
  Type: "类型",
  "Type another answer": "输入其他回答",
  Unavailable: "不可用",
  "Unverified historical candidates": "未经验证的历史候选会话",
  "Up to 50 UTF-8 bytes. No #, :, /, control characters, or the reserved name “default”.":
    "最多 50 个 UTF-8 字节。不能包含 #、:、/、控制字符，也不能使用保留名称“default”。",
  "Updating…": "正在更新…",
  "Files up to 50 MiB · Images up to 20 MiB":
    "文件最大 50 MiB · 图片最大 20 MiB",
  "Files uploaded": "已上传文件数",
  "{ready} of {total} files uploaded": "已上传 {ready}/{total} 个文件",
  "Uploading {name}": "正在上传 {name}",
  "Uploading {size}…": "正在上传 {size}…",
  "{name} ({bytes} B)": "{name}（{bytes} B）",
  "Use as the default local profile": "设为默认本地配置档案",
  "Use this existing profile for a new Session": "使用此现有配置档案新建会话",
  "Verify history and resume": "验证历史并恢复",
  "Version not reported": "未报告版本",
  "Visibility is a browser preference; it does not change stored reasoning or model effort.":
    "显示设置是浏览器偏好，不会更改已存储的推理内容或模型思考强度。",
  "Waiting for the server…": "正在等待服务器…",
  "Working…": "正在工作…",
  "Preparing next step…": "正在准备下一步…",
  "Writing response…": "正在撰写回复…",
  "Thinking…": "思考中…",
  "Running {value0}…": "正在运行 {value0}…",
  "Waiting for the server to accept this turn": "正在等待服务器接受本轮请求",
  "Waiting for the model’s first response": "正在等待模型首个响应",
  "Elapsed {value0}": "已等待 {value0}",
  "You can stop this turn, check the connection, or retry.":
    "你可以停止本轮、检查连接，或稍后重试。",
  "{value0}s": "{value0} 秒",
  "{value0}m {value1}s": "{value0} 分 {value1} 秒",
  "Risk not specified": "未说明风险",
  "Run command:": "运行命令：",
  Workspace: "工作区",
  "Workspace launch": "启动工作区",
  Workspaces: "工作区",
  "Workspaces and sessions": "工作区与会话",
  "Write-only. Sent to Octos only when you test, fetch, or save.":
    "仅写入。仅在测试、获取或保存时发送至 Octos。",
  "Z.AI requires thinking to stay enabled for this model and recommends preserving thinking across coding turns.":
    "Z.AI 要求此模型保持思考功能开启，并建议在编程轮次间保留思考内容。",
  ZAI_API_KEY: "ZAI_API_KEY",
  "and rebuilds its server skill runtime.": "并重建其服务器技能运行时。",
  at: "于",
  "connected ·": "已连接 ·",
  "connecting ·": "正在连接 ·",
  "conversation rewind": "对话回退",
  disabled: "已禁用",
  "dropped.": "已丢弃。",
  "failed ·": "失败 ·",
  from: "来自",
  here: "此处",
  "is marked keyless by the Octos catalog.":
    "在 Octos 目录中被标记为无需密钥。",
  items: "项",
  "its current runtime model": "其当前运行时模型",
  "listed message(s) · unverified": "条所列消息 · 未验证",
  loading: "正在加载",
  "messages;": "条消息；",
  more: "更多",
  "not reported": "未报告",
  out: "输出",
  "repaired;": "已修复；",
  running: "运行中",
  saved: "已保存",
  "server default": "服务器默认值",
  text: "文本",
  "to confirm": "以确认",
  tokens: "token",
  "tokens ·": "token ·",
  tools: "工具",
  "tools reported · Policy": "个已报告工具 · 策略",
  "user messages. They belong to one thread and will be removed together.":
    "条用户消息。它们属于同一线程，将一并移除。",
  "workspace restore": "工作区恢复",
  "{value0} could not be loaded.": "无法加载 {value0}。",
  "{value0} pending.": "{value0} 待处理。",
  "{value0} tokens": "{value0} token",
  "Browser preferences": "浏览器偏好设置",
  "Light / dark appearance": "明暗外观",
  "Choose the shell appearance. This does not change server settings.":
    "选择界面明暗，不修改服务器配置。",
  "Available after the current workspace change finishes.":
    "当前工作区切换完成后可用。",
  "Available after the connection finishes.": "连接完成后可用。",
  "Connect to a server before using connection actions.":
    "连接服务器后才能使用这些操作。",
  Language: "语言",
  Theme: "主题",
  "Vim editing": "Vim 编辑",
  "Save browser preferences": "保存浏览器偏好设置",
  "Close preferences": "关闭偏好设置",
  Terminal: "终端",
  "Browser preferences saved.": "浏览器偏好设置已保存。",
  "Browser preferences could not be saved.": "无法保存浏览器偏好设置。",
  "Unsaved browser preferences.": "浏览器偏好设置尚未保存。",
  "Session {id}": "会话 {id}",
  "Send prompt": "发送提示",
  "Steer prompt": "发送到当前轮次",
  "Update this turn": "补充这一轮",
  "Add to this turn": "追加到本轮",
  "Add instructions for this turn": "补充本轮指令",
  "Your instructions take effect after you decide this request.":
    "补充指令会在你处理当前审批后生效。",
  "Add queued prompt {index} to this turn": "将第 {index} 条排队消息追加到本轮",
  "Use the current turn’s sources, tools and reasoning effort":
    "沿用本轮的来源、工具和思考强度",
  "Enter adds to this turn with its current settings. Tab queues for later.":
    "按 Enter 追加到本轮，沿用本轮设置。按 Tab 排到下一轮。",
  "This message will start after the current response.":
    "本轮回复结束后会发送这条消息。",
  "Stop and send next (Ctrl+X)": "中断并发送下一条 (Ctrl+X)",
  "Queue for next turn": "排到下一轮",
  "Send now (Ctrl+X)": "立即发送（Ctrl+X）",
  "Interrupt the current response and send pending input":
    "中断当前回复并发送等待中的输入",
  "Queue for after the current response (Tab)": "排到当前回复之后（Tab）",
  "Queue prompt": "提示入队",
  "Ask Octos to change, explain, or review code…":
    "让 Octos 修改、解释或审查代码…",
  "Loading composer…": "正在加载输入框…",
  "Vim · Insert": "Vim · 插入",
  "Vim · Normal": "Vim · 普通",
  "Command display unavailable": "命令显示不可用",
  "Nothing was sent to the model. Retry the local command.":
    "未向模型发送任何内容。请重试本地命令。",
  "Save remembers display preferences only in this browser, not server configuration.":
    "保存仅在此浏览器记住显示偏好，不会保存服务器配置。",
  "No foreground turn is active. {count} prompt(s) remain queued.":
    "没有正在运行的前台轮次。仍有 {count} 条提示排队。",
  "Display settings apply immediately. Save remembers them only in this browser; no server configuration, credentials or conversations are stored.":
    "显示设置立即生效。保存仅在此浏览器记住这些设置，不会存储服务器配置、凭据或对话。",
  "Terminal follows your browser’s light or dark appearance. Named palettes also update code highlighting.":
    "终端主题跟随浏览器的浅色或深色外观。命名配色方案也会更新代码高亮。",
  "Use Vim-style normal and insert modes in the composer.":
    "在输入框中使用 Vim 风格的普通模式和插入模式。",
  "History browsing unavailable": "历史浏览不可用",
  "The Session authority changed. Reopen the history picker.":
    "会话授权已更改。请重新打开历史选择器。",
  "History unavailable": "历史不可用",
  "The Session authority changed. Reopen history from its current connection.":
    "会话授权已更改。请从当前连接重新打开历史。",
  "Review unavailable": "审查不可用",
  "The Session authority changed. Reopen native review from its current connection.":
    "会话授权已更改。请从当前连接重新打开原生审查。",
  "Waiting for input": "等待输入",
  Starting: "正在启动",
  Working: "正在工作",
  Finished: "已完成",
  "Technical details": "技术详情",
  "Session ID": "会话 ID",
  "The connection to Octos was interrupted. Reconnecting. Keep writing: what you send now waits here until you send it again.":
    "与 Octos 的连接已中断，正在重连。可以继续写：现在发送的内容会先留在这里，等你再次发送。",
  "The connection was restored. Reloading the session before accepting more work.":
    "连接已恢复，正在重新加载会话，完成后才能继续工作。",
  "Octos could not restore this session automatically. This is not something you did. Try again; if it keeps failing, copy the diagnostics for whoever runs the server.":
    "Octos 没能自动恢复这个会话。这不是你的操作造成的。请重试；如果一直失败，复制诊断信息交给服务器的管理者。",
  "This connector uses a private or loopback address, which the server refuses. Use an approved public HTTP(S) endpoint.":
    "连接器使用了服务器拒绝的私有或回环地址，请改用获准的公网 HTTP(S) 地址。",
  "saved model": "已保存的模型",
  Chat: "聊天",
  Conversation: "对话",
  "Coding sessions unavailable": "编程会话不可用",
  "This Octos server does not support starting coding sessions in this Web app.":
    "此 Octos 服务器不支持在此网页应用中启动编程会话。",
  "Change server": "更换服务器",
  reconnecting: "正在重连",
  "Reconnecting to Octos": "正在重新连接 Octos",
  hydrating: "正在恢复",
  "Restoring session state": "正在恢复会话状态",
  "Session recovery required": "需要恢复会话",
  "Steering enabled for this Session. Eligible mid-turn text is sent to the active turn; other inputs remain queued.":
    "此会话已启用插话。符合条件的轮中输入将发送到当前轮次，其他输入仍会排队。",
  "Steering enabled, but safe steering is unavailable on this server. Inputs remain queued.":
    "已启用插话，但此服务器不支持安全插话。输入仍会排队。",
  "{count} queued": "{count} 条排队中",
  "This server cannot start coding turns": "此服务器无法启动编程轮次",
  "This session is read-only. A phone cannot send work; switch it to write access from the computer.":
    "此会话是只读权限。手机不能续发任务；请在电脑上把它切回可写后再发。",
  "Connect a workspace to begin": "连接工作区以开始",
  "Loading access…": "正在加载权限…",
  "Permission unavailable": "权限不可用",
  "No permission presets are available.": "没有可用的权限预设。",
  "Enable full access?": "启用完全访问权限？",
  "Octos can read and modify files outside the workspace and use the network without the normal sandbox boundary.":
    "Octos 可以读取和修改工作区外的文件，并不受通常的沙箱边界限制地访问网络。",
  "I understand that this session can make unrestricted changes.":
    "我了解此会话可以进行不受限制的更改。",
  "Enable full access": "启用完全访问权限",
  "Tick the box above to enable this button.":
    "请先勾选上方的复选框，才能启用此按钮。",
  "Network allowed": "允许联网",
  "Network blocked": "禁止联网",
  Web: "联网",
  "Turn on network": "开启联网",
  "Turn off network": "关闭联网",
  Med: "中",
  Max: "最高",
  "Auto (Default)": "自动（默认）",
  "Reset to auto": "恢复自动",
  "Read only · Offline": "仅查看文件 · 离线",
  "Read files · Web enabled": "仅查看文件 · 允许联网",
  "Read only · Web": "只读 · 联网",
  "Edit workspace · Offline": "编辑工作区 · 离线",
  "Workspace · Web enabled": "编辑工作区 · 开放网络",
  "Write + Web": "写入+联网",
  "Full access · Online": "完全访问 · 开放网络",
  "Full access · Offline": "完全访问 · 离线",
  "Read files without editing. No network access.":
    "仅可读取文件，无法编辑或联网。",
  "Read files without editing. Network allowed.":
    "仅可读取文件，无法编辑。允许联网。",
  "Edit workspace files. Shell network access is blocked.":
    "可编辑工作区文件。Shell 命令无法访问网络。",
  "Edit workspace files. Network allowed.": "可编辑工作区文件。允许联网。",
  "Edit any file without sandbox limits. No network access.":
    "可编辑任意文件，不受沙箱限制。禁止联网。",
  "Edit any file without sandbox limits. Network allowed.":
    "可编辑任意文件，不受沙箱限制。允许联网。",
  "The server does not support this permission combination.":
    "服务器不支持这种权限组合。",
  "Describe a change, investigate a bug, or ask how the code works.":
    "描述一项更改、排查一个缺陷，或询问代码的工作方式。",
  "Settings sections": "设置分类",
  General: "通用",
  Models: "模型",
  "Close settings": "关闭设置",
  "Working in background": "后台运行中",
  "Completed in background": "后台已完成",
  "Background turn failed": "后台轮次失败",
  empty: "空",
  "Nothing to copy": "没有可复制的内容",
  copied: "已复制",
  "There is no assistant reply in this session yet.": "此会话尚无助手回复。",
  "The last assistant reply is on the clipboard.":
    "最近一条助手回复已复制到剪贴板。",
  "Unsupported slash commands are never sent to the model.":
    "不支持的斜杠命令绝不会发送到模型。",
  "Process status": "进程状态",
  "Foreground turn {turn} is active. {count} prompt(s) queued.":
    "前台轮次 {turn} 正在运行。{count} 条提示排队中。",
  "No foreground turn is active and the prompt queue is empty.":
    "没有正在运行的前台轮次，提示队列为空。",
  "Runtime model": "运行时模型",
  Access: "访问权限",
  Queue: "队列",
  working: "运行中",
  idle: "空闲",
  "Local shell unavailable": "本地命令不可用",
  "Octoscode's ! command runs on the TUI host. A browser cannot execute a local process, so nothing was sent.":
    "Octoscode 的 ! 命令在 TUI 主机上运行。浏览器无法执行本地进程，因此未发送任何内容。",
  "/{command} is unavailable": "/{command} 不可用",
  "This Web build cannot execute that Octoscode command. Nothing was sent to the model.":
    "此网页版本无法执行该 Octoscode 命令。未向模型发送任何内容。",
  "Choose a browser display theme": "选择浏览器显示主题",
  "Choose English or Chinese interface text": "选择英文或中文界面",
  "Toggle the native Vim composer editing subset":
    "切换输入框的原生 Vim 编辑子集",
  "Save display preferences in this browser only": "仅在此浏览器保存显示偏好",
  "Run the server’s native code-review workflow":
    "运行服务器的原生代码审查流程",
  "Restore workspace files from a server snapshot":
    "从服务器快照恢复工作区文件",
  "Rewind this conversation to an earlier user turn":
    "将此对话回退到较早的用户轮次",
  "Copy this conversation to a separate Session": "将此对话复制到独立会话",
  "Toggle mid-turn steering (default on); Tab queues a later turn":
    "切换轮中插话（默认开启）；Tab 将任务排到下一轮",
  "Inspect remembered decisions; Session controls set approval mode":
    "检查已记住的决策；通过会话控制设置批准模式",
  "Set thinking effort for this Session’s new prompts":
    "设置此会话新提示的思考强度",
  "Show foreground and queued work": "显示前台与排队任务",
  Runtime: "运行时",
  "Stop the active foreground turn": "停止当前前台轮次",
  "Show available commands": "显示可用命令",
  Help: "帮助",
  "Copy the last assistant reply": "复制最近一条助手回复",
  "Show session and capability status": "显示会话和功能状态",
  "Inspect reported Session token usage and estimated cost":
    "检查会话报告的 token 用量与估算费用",
  "Show runtime model and Profile model settings":
    "显示运行时模型和配置档案模型设置",
  "Inspect context, cache, and compaction controls":
    "检查上下文、缓存和压缩控制",
  "Browse confirmed sessions in this browser tab":
    "浏览此浏览器标签页中已确认的会话",
  "Inspect server-owned tool availability and policy":
    "检查服务器管理的工具可用性与策略",
  "Inspect server-reported MCP connections": "检查服务器报告的 MCP 连接",
  "Manage installed skills and registry packages in this Profile":
    "管理此配置档案的已安装技能和注册表包",
  "Browse unverified historical candidates and confirm a Session":
    "浏览未经验证的历史候选项并确认会话",
  "Undo workspace changes": "撤销工作区更改",
  "Rewind conversation": "回退对话",
  "Fork conversation": "分叉对话",
  Low: "低",
  "Text size": "字号",
  Small: "小",
  Large: "大",
  "Extra large": "特大",
  "Interface density": "界面密度",
  Comfortable: "舒适",
  Compact: "紧凑",
  Medium: "中",
  High: "高",
  Maximum: "最高",
  "Read only": "只读",
  "Read-only permission is not confirmed. Current permission is still workspace write; sending is blocked.":
    "只读权限尚未确认，当前仍是写入权限；已阻止发送。",
  "Workspace write": "工作区写入",
  "Full access": "完全访问",
  "Session settings": "会话设置",
  Ready: "就绪",
  "Waiting for your approval": "等待你的批准",
  "Waiting for your answer": "等待你的回答",
  Responding: "正在回复",
  "Peers running ({count})": "正在运行的协作者（{count} 个）",
  "Another app is using this session": "另一个应用正在使用此会话",
  "This session is running": "此会话正在运行",
  "The server is resuming this session": "服务器正在接续此会话",
  "External control is enabled": "已启用外部控制",
  "Session busy": "会话忙碌",
  "A turn was already running, so this message was not sent. It was kept for retry and will return when the composer is empty. Send it again when the running turn finishes, or Stop that turn to take over.":
    "当时已有一轮正在运行，因此此消息未发送。消息已保留待重试，将在输入框的文字和图片都清空后恢复。当前回复结束后可再次发送，也可点击“停止”结束该回复后接手。",
  Reconnecting: "正在重新连接",
  "Retry needed": "需要重试",
  "Model, permissions, sandbox": "模型、权限、沙箱",
  "Model not reported": "模型未报告",
  "Permissions not reported": "权限未报告",
  Advanced: "高级",
  "Who controls this session": "谁在控制此会话",
  Nobody: "无人",
  "This response is using:": "本次回复正在使用：",
  "Saved for this profile:": "已为此配置文件保存：",
  "Changing the model changes the shared profile, not just this session.":
    "更改模型会更改共享的配置文件，而不仅是此会话。",
  "Applies from your next message. A response that is already running keeps the permissions it started with.":
    "从你的下一条消息开始生效。已经在运行的回复会保持其启动时的权限。",
  "Set when the session opens — start a new session to change it":
    "会话打开时设定 — 要更改请新建会话",
  "Not supported by this server": "此服务器不支持",
  "Approval policy:": "批准策略：",
  "Current approval policy not verified (as set here)":
    "当前批准策略未验证（为此处所设）",
  "Binding owner": "绑定所有者",
  "Lease expiry": "租约到期",
  "(no model selected)": "（未选择模型）",
  "Loading session status": "正在加载会话状态",
  "Loading session settings…": "正在加载会话设置…",
  "Saved. The server keeps running {value0} until it restarts":
    "已保存。服务器在重启前将继续运行 {value0}",
  Write: "写入",
  "Not connected": "未连接",
  "Resume chat": "恢复聊天",
  "Handing back control…": "正在交回控制…",
  "Resuming chat…": "正在恢复聊天…",
  Disconnected: "已断开",
  "Connection error": "连接错误",
  Sandbox: "沙箱",
  "Choose a provider family.": "请选择提供商系列。",
  "Enter a model ID.": "请输入模型 ID。",
  "This model route already exists. Use Edit instead.":
    "此模型路由已存在。请使用编辑功能。",
  "Enter a route ID.": "请输入路由 ID。",
  "Enter a route label.": "请输入路由名称。",
  "Enter a base URL.": "请输入基础 URL。",
  "Base URL must use http or https.": "基础 URL 必须使用 http 或 https。",
  "Choose an API protocol.": "请选择 API 协议。",
  "Enter a credential environment name.": "请输入凭据环境变量名称。",
  "Optional for OASP. Leave blank for local or trusted cluster endpoints.":
    "OASP 为可选项；本地或受信任集群端点可留空。",
  "Enter an API key.": "请输入 API 密钥。",
  "API key must be a single line.": "API 密钥必须为单行。",
  "Connection succeeded.": "连接成功。",
  "Connection failed. Check the endpoint, protocol, model, and credential.":
    "连接失败。请检查端点、协议、模型和凭据。",
  "{count} available models found.": "找到 {count} 个可用模型。",
  "The endpoint returned no models.": "端点未返回任何模型。",
  "Could not fetch available models. The unsaved provider draft was kept.":
    "无法获取可用模型。已保留未保存的提供商草稿。",
  "Provider saved. Restart Octos before relying on this route or credential change.":
    "提供商已保存。请重启 Octos 后再使用此路由或凭据变更。",
  "Provider saved.": "提供商已保存。",
  "Could not save this provider. The unsaved draft was kept.":
    "无法保存此提供商。已保留未保存的草稿。",
  "Provider deleted. Restart Octos before relying on the updated runtime policy.":
    "提供商已删除。请重启 Octos 后再使用更新后的运行时策略。",
  Description: "描述",
  all: "全部",
  failed: "失败",
  done: "已完成",
  Done: "已完成",
  Idle: "空闲",
  unknown: "未知",
  Epoch: "代次",
  Defaults: "默认值",
  "New sessions": "新会话",
  "for sessions you create from now on": "（仅用于你从现在起创建的会话）",
  "Permission mode": "权限模式",
  "Sandbox network access": "沙箱网络访问",
  "Shared by every session and tab of this profile":
    "由此配置文件的所有会话和标签页共享",
  "Re-opening a session never re-applies these defaults. They apply once, when the session is created.":
    "重新打开会话不会重新应用这些默认值。它们只在创建会话时应用一次。",
  "Server's working directory": "服务器的工作目录",
  "Server's working directory (path not reported)":
    "服务器的工作目录（路径未报告）",
  "The server refused this access token": "访问令牌不对，请重新输入。",
  "Couldn't apply the new-session permission default":
    "无法应用新会话权限默认值",
  "The server hasn't confirmed your new-session permission default, so sending is blocked in this session.":
    "服务器尚未确认新会话权限默认值，此会话暂不能发送。",
  "Choose a permission and network preset": "请选择权限和网络组合",
  "This server cannot apply the saved permission and network combination. Choose a permission below for this session and update your defaults in Settings.":
    "服务器不支持已保存的权限和网络组合。请在下方选择本次会话的权限，并在设置中更新默认值。",
  "Select a confirmed permission before sending.":
    "请先选择权限，待服务器确认后再发送。",
  "Retry permission default": "重试权限默认值",
  "This session's id isn't bound to the profile it opened under, so your new-session permission default was not sent and sending is blocked in this session.":
    "此会话的 id 没有绑定到它打开时所用的 profile，因此未发送新会话权限默认值，此会话暂不能发送。",
  "Applying your new-session permission default. Sending waits until the server confirms it.":
    "正在应用新会话权限默认值，服务器确认后才能发送。",
  "Browse…": "浏览…",
  "Browse server folders": "浏览服务器文件夹",
  "Pick a folder on the Octos server to open existing sessions or start a new one.":
    "选择 Octos 服务器上的文件夹，以加载已有会话或开始新会话。",
  "Back to the workspace path": "返回工作区路径",
  "Back to the path": "返回路径",
  "Go to the parent folder": "转到上一级文件夹",
  "Current folder": "当前文件夹",
  "Loading folders…": "正在加载文件夹…",
  Subfolders: "子文件夹",
  "No subfolders here.": "此处没有子文件夹。",
  "Open folder {value0}": "打开文件夹 {value0}",
  "Use folder {value0}": "使用文件夹 {value0}",
  "Use this folder": "使用此文件夹",
  "The home folder cannot be used directly — pick a subfolder below.":
    "主目录不能直接用作工作区——请在下方选择一个子文件夹。",
  "Choose a different folder": "更换文件夹",
  "This folder contains or belongs to a protected Chat workspace and cannot be used for coding. Choose a different folder — for example a project subfolder.":
    "这个文件夹属于或包含受保护的 Chat 工作区，不能用作编程会话的工作区。请更换文件夹，例如选择一个项目子目录。",
  Use: "使用",
  "New folder": "新建文件夹",
  "New folder name": "新文件夹名称",
  "Create folder": "创建文件夹",
  "Creating…": "正在创建…",
  "Only the first {value0} folders are shown.": "仅显示前 {value0} 个文件夹。",
  "{value0} hidden folders aren't shown.": "有 {value0} 个隐藏文件夹未显示。",
  "Enter a name for the new folder.": "请输入新文件夹的名称。",
  "A folder name can't contain a slash. Enter one name only.":
    "文件夹名称不能包含斜杠，请只输入一个名称。",
  "Enter a folder name other than . or ..": "请输入 . 和 .. 以外的文件夹名称。",
  "A folder name can't contain control characters. Use plain text.":
    "文件夹名称不能包含控制字符，请使用纯文本。",
  "A folder name can't start or end with a space. Trim it.":
    "文件夹名称不能以空格开头或结尾，请删除首尾空格。",
  "That folder name is too long. Use up to 255 bytes.":
    "该文件夹名称过长，最多 255 字节。",
  "That path can't be browsed.": "无法浏览该路径。",
  "Browse from the server's working directory instead.":
    "请改为从服务器的工作目录开始浏览。",
  "That folder is no longer on the server.": "服务器上已不存在该文件夹。",
  "Go up one level and pick a folder that still exists.":
    "请返回上一级，选择仍然存在的文件夹。",
  "That path is a file, not a folder.": "该路径是文件，不是文件夹。",
  "Go up one level and pick a folder.": "请返回上一级并选择一个文件夹。",
  "Octos can't open that folder.": "Octos 无法打开该文件夹。",
  "Pick a folder the Octos server is allowed to read.":
    "请选择 Octos 服务器有权读取的文件夹。",
  "That folder is outside the area Octos may browse.":
    "该文件夹不在 Octos 允许浏览的范围内。",
  "Pick a folder inside your own projects instead.":
    "请改为选择你自己项目目录下的文件夹。",
  "The server rejected that folder name.": "服务器拒绝了该文件夹名称。",
  "Use a single name without slashes, up to 255 bytes.":
    "请使用不含斜杠的单个名称，最多 255 字节。",
  "The folder you're creating in is no longer on the server.":
    "用于创建的上级文件夹已不在服务器上。",
  "Go up one level and try again.": "请返回上一级后重试。",
  "The place you're creating in is a file, not a folder.":
    "用于创建的位置是文件，不是文件夹。",
  "Octos can't create a folder here.": "Octos 无法在此处创建文件夹。",
  "Pick a folder the Octos server is allowed to write to.":
    "请选择 Octos 服务器有权写入的文件夹。",
  "That location is outside the area Octos may write to.":
    "该位置不在 Octos 允许写入的范围内。",
  "Create the folder inside your own projects instead.":
    "请改为在你自己的项目目录下创建文件夹。",
  "A file of that name is already here.": "此处已存在同名文件。",
  "Choose a different folder name.": "请换一个文件夹名称。",
  "This server doesn't offer folder browsing.":
    "此服务器不提供文件夹浏览功能。",
  "Type the workspace path instead.": "请改为直接输入工作区路径。",
  "Couldn't reach the server's folders.": "无法访问服务器上的文件夹。",
  "Try again, or type the workspace path instead.":
    "请重试，或改为直接输入工作区路径。",
  "In progress": "进行中",
  Pending: "待办",
  "{done} of {total} done": "已完成 {done} / {total}",
  "Updated just now": "刚刚更新",
  "Choose one": "请选择一项",
  "Choose one, or write your own": "请选择一项，或自行填写",
  "Choose any that apply": "可多选",
  "Choose any that apply, or write your own": "可多选，或自行填写",
  "Choose an option to continue": "请选择一项后继续",
  "Answer every question to continue": "请回答全部问题后继续",
  "Sending your answer…": "正在发送你的回答…",
  "Sends this answer and resumes the peer": "发送此回答并让协作者继续",
  "Opening your pairing link…": "正在打开配对链接…",
  "That pairing link did not work": "配对链接无法使用",
  "Found Octos on {value0}.": "在 {value0} 发现了 Octos。",
  "Connect to {value0}": "连接到 {value0}",
  "Your access token stays in this browser tab. Your server address is remembered.":
    "访问令牌仅保存在此浏览器标签页中，服务器地址会被记住。",
  "That link was already used. Start the server again for a fresh link.":
    "该链接已被使用。请重新启动服务器以获取新链接。",
  "That link expired. Start the server again for a fresh link.":
    "该链接已过期。请重新启动服务器以获取新链接。",
  "Too many attempts. Restart the Octos server.":
    "尝试次数过多。请重启 Octos 服务器。",
  "That link is malformed. Copy it again from the server.":
    "该链接格式不正确。请从服务器重新复制。",
  "That link points to a server that is not on this computer. Pairing links only work for an Octos server on localhost.":
    "该链接指向的服务器不在本机上。配对链接仅适用于本地 (localhost) 的 Octos 服务器。",
  "That server does not offer pairing links. Enter its token below.":
    "该服务器不提供配对链接。请在下方输入它的访问令牌。",
  "Could not reach that Octos server. Check that it is still running.":
    "无法连接到该 Octos 服务器。请检查它是否仍在运行。",
  "Match case": "区分大小写",
  "Search conversation": "搜索对话",
  "Previous match": "上一个匹配",
  "Next match": "下一个匹配",
  "Keyboard shortcuts": "键盘快捷键",
  "Close help": "关闭帮助",
  "Open this help, outside the message box": "打开本帮助（在输入框外按）",
  "Start a task": "开始一项任务",
  "Pick a template on the home page, or describe the task in your own words. A template only fills in the message box, so you can edit it before sending.":
    "在首页选一个模板，或者直接用自己的话描述任务。模板只会填进输入框，发送前可以修改。",
  "Get files back": "拿到文件",
  "A new chat answers in the conversation and saves no files.":
    "新对话只在对话里回答，不保存文件。",
  "Select {allow} to let this chat save files in its own folder. The network stays blocked, and the chat waits until the server confirms the change.":
    "点{allow}后，这个对话才能把文件存进它自己的文件夹。网络仍然禁止；服务器确认这项改动之前，对话不会发送。",
  "{turnOff} makes the chat read-only again. Files it already saved stay.":
    "点{turnOff}回到只读，已经存下的文件还在。",
  "In Code, Octos works in the folder you chose, with the permission shown under the message box. A change there applies to this session only.":
    "在编码模式里，Octos 在你选的文件夹里工作，权限显示在输入框下方。在那里改权限只影响当前会话。",
  "Octos works in the folder you chose, with the permission shown under the message box. A change there applies to this session only.":
    "Octos 在你选的文件夹里工作，权限显示在输入框下方。在那里改权限只影响当前会话。",
  "Attach files with {files} in the message box, by dragging, or by pasting: text, images, Markdown, CSV and PDF, not Office files. Your attachments and the files Octos sends or saves appear in the conversation with {preview} and {download}. Files from Octos are also listed under {outputs}.":
    "附件可以用输入框里的{files}添加，也可以拖进来或粘贴：支持文本、图片、Markdown、CSV 和 PDF，不支持 Office 文件。你的附件，以及 Octos 发给你或存下的文件，都会显示在对话里，带{preview}和{download}。Octos 给的文件也会列在{outputs}里。",
  "In Code, after a turn finishes in a writable Git workspace, open {panel} in the conversation header (the panel icon on a phone). If your server supports local commits, choose {changes} → {session} → {review}.":
    "在编码模式的可写 Git 工作区完成一轮后，打开会话顶部的「{panel}」（手机上是面板图标）。服务器支持本地提交时，选择「{changes} → {session} → {review}」。",
  "Review the patch and edit the message. Keep the current branch, or choose {branch} to create one without switching. {cancel} closes the review. {confirm} commits only this turn’s recorded changes locally.":
    "查看补丁，编辑提交说明。可提交到当前分支，也可选「{branch}」，工作区会留在原分支。点「{cancel}」关闭预览，点「{confirm}」只把本轮记录的改动提交到本地。",
  "To attach files, select {add} in the message box and choose {attach}, or drag or paste them: text, images, Markdown, CSV and PDF, not Office files. Your attachments and the files Octos sends or saves appear in the conversation with {preview} and {download}. Files from Octos are also listed under {outputs}.":
    "添加附件请点输入框里的{add}，再选「{attach}」，也可以拖进来或粘贴：支持文本、图片、Markdown、CSV 和 PDF，不支持 Office 文件。你的附件，以及 Octos 发给你或存下的文件，都会显示在对话里，带{preview}和{download}。Octos 给的文件也会列在{outputs}里。",
  "While a turn is running": "这一轮运行期间",
  "Search and commands": "搜索和命令",
  "Show approval panel": "显示审批面板",
  "Toggle peer dock": "切换协作者面板",
  "Focus peer dispatch": "聚焦协作者派发",
  "Close dialog / palette; clears search query, then closes":
    "关闭对话框 / 面板；先清空搜索词再关闭",
  "Steer a compatible running turn": "向运行中的一轮插话",
  "Queue the draft for after the turn": "将草稿排到这一轮结束后",
  "Send pending input now": "立即发送待发输入",
  "This session is open in another tab. Sending is disabled here until you take over.":
    "此会话已在另一个标签页中打开。在你接管之前，此处禁止发送。",
  "Take over here": "在此接管",
  "A steering result was inconclusive; queued prompts are paused.":
    "插话结果不确定；排队的提示已暂停。",
  "Retry queued delivery": "重试排队投递",
  "Checking response status": "正在检查回复状态",
  "Response status uncertain": "回复状态不确定",
  Stopped: "已停止",
  "Waiting for approval": "等待审批",
  Skills: "技能",
  "Installed in server Profile {profileId}":
    "服务器配置文件 {profileId} 中安装的技能",
  "This list is only what the server reports. Nobody has inspected the source for you here.":
    "这里只列服务器报告的内容，没有人替你检查过来源本身。",
  "Confirm remove": "确认移除",
  Source: "来源",
  Branch: "分支",
  "main (server default)": "main（服务器默认）",
  Package: "包",
  Version: "版本",
  Author: "作者",
  License: "许可证",
  "Skills included": "包含的技能",
  "Required tools": "需要的工具",
  "Executable tools": "可执行工具",
  "The registry says it provides them": "注册表声明提供",
  "The registry says it provides executable tools": "注册表声明提供可执行工具",
  "Unknown. The registry doesn't say it provides them, which doesn't mean it has none":
    "未知。注册表没有声明提供，不代表没有",
  "Signature or checksum": "签名或校验值",
  "Not reported by the server": "服务器未报告",
  "Already installed": "已安装",
  "Removed {name} from server Profile {profileId}.":
    "已从服务器配置档案 {profileId} 移除 {name}。",
  "Could not confirm the server change. It may have been applied; refresh the Profile before reviewing another attempt.":
    "没能确认服务器上的更改，它可能已经生效。请刷新配置档案后再试。",
  "Source review": "来源审查",
  "This server can install exactly this reviewed commit and its signed artifact, and will refuse if the registry or the download no longer matches.":
    "这台服务器可以安装的就是这个审查过的 commit 及其签名安装包，注册表或下载内容一旦不一致就会拒绝。",
  "Installing runs nothing: the server publishes the reviewed source tree and the signed artifact, and installs no shared dependencies. Once installed, Octos can run this skill's code on the server whenever it uses the skill.":
    "安装这一步不运行任何东西：服务器只发布审查过的源码树和签名安装包，不安装共享依赖。装好以后，Octos 用到这个技能时，可以在服务器上运行它的代码。",
  "Installing isn't offered: this server has no review-bound install, so it couldn't promise to install the commit reviewed below.":
    "这里不提供安装：这台服务器没有与审查绑定的安装能力，无法保证装上的就是下面审查的 commit。",
  "This source does not match a single reviewed registry entry. Ask the registry maintainer for an entry that identifies the reviewed commit.":
    "这个来源无法对应到唯一的已审查条目。请联系注册表维护者，提供注明审查提交版本的条目。",
  "This registry entry is missing a valid reviewed commit. Choose an entry that identifies the exact commit reviewed.":
    "这个注册表条目缺少有效的已审查提交。请选择注明了具体审查提交的条目。",
  "This registry entry has no review date. Choose an entry that includes the reviewed commit and its review date.":
    "这个注册表条目缺少审查时间。请选择注明了审查提交和审查时间的条目。",
  "The server did not report its platform. Ask the server operator to check the platform before you review this source again.":
    "服务器没有报告运行平台。请联系服务器管理员核对平台，然后重新审查来源。",
  "This entry has no binary for the server's platform. Choose a registry entry that supports this platform.":
    "这个条目没有适用于服务器平台的二进制安装包。请选择支持此平台的注册表条目。",
  "The binary for this platform is missing a valid checksum or signature. Choose an entry that provides both.":
    "这个平台的安装包缺少有效的校验值或签名。请选择同时提供两者的条目。",
  "Reviewed commit": "审查的 commit",
  Outputs: "产物",
  "File outputs": "文件产物",
  "Allow file outputs": "允许生成产物",
  "Allow file outputs, then ask Octos to save the file again.":
    "要保存文件，请开启「允许生成产物」，再让 Octos 重试。",
  "Turn off file outputs": "关闭生成产物",
  "File outputs on": "已允许生成产物",
  "File outputs off": "已关闭生成产物",
  "Answers stay inline in this chat. Allow file outputs to let Octos save files you ask for into this chat's own folder — the network stays off.":
    "回答默认留在本次对话里。允许生成产物后，Octos 才能把你要求的文件保存到本对话专属文件夹——网络仍然关闭。",
  "New files this chat produces are saved in its own folder and listed in Outputs.":
    "本次对话新生成的文件会保存到它自己的文件夹，并显示在「产物」里。",
  "Re-read the server's permission": "重新读取服务器的权限",
  "The server has not reported this chat's permission yet.":
    "服务器还没有上报本次对话的权限。",
  "Reviewed at": "审查时间",
  "Install this reviewed object": "安装这个审查过的对象",
  "Confirm reviewed install": "确认安装审查过的对象",
  "The server installs exactly commit": "服务器安装的正是 commit",
  "with signed artifact": "及其签名安装包",
  "and refuses if the registry or download no longer matches.":
    "，注册表或下载内容不一致时拒绝。",
  "Confirm install": "确认安装",
  "Installed {name} at the reviewed commit {commit}.":
    "已按审查的 commit {commit} 安装 {name}。",
  "The server reported an installed object that does not match this review; the refreshed state is shown and nothing was retried.":
    "服务器报告的安装对象与这次审查不一致；已显示刷新后的状态，没有重试。",
  "The server did not confirm this install; it may have been applied. The refreshed state is shown and nothing was retried.":
    "服务器没有确认这次安装，它可能已经生效。已显示刷新后的状态，没有重试。",
  "{name} wasn't installed: the registry changed since this review. Review the source again before installing.":
    "没有安装 {name}：审查之后注册表变了。请重新审查来源再安装。",
  "{name} wasn't installed: its artifact failed the signature or checksum check.":
    "没有安装 {name}：安装包没通过签名或校验值检查。",
  "{name} wasn't installed: the reviewed source or artifact couldn't be fetched.":
    "没有安装 {name}：无法获取审查过的来源或安装包。",
  "{name} wasn't installed: the registry has no artifact for this server's platform.":
    "没有安装 {name}：注册表没有这台服务器平台的安装包。",
  "{name} is already installed from this review.":
    "{name} 已经按这次审查装过了。",
  "{name} wasn't installed: the review-bound installer doesn't support this package's layout.":
    "没有安装 {name}：按审查安装不支持这个包的目录结构。",
  "{name} wasn't installed: the reviewed tree contains links or special files the installer refuses.":
    "没有安装 {name}：审查过的源码树里有安装程序拒绝的链接或特殊文件。",
  "{name} wasn't installed: the server couldn't publish it, so the previous state is unchanged.":
    "没有安装 {name}：服务器没能发布它，之前的状态没有变。",
  "The server's message": "服务器原话",
  "{name} wasn't installed.": "没有安装 {name}。",
  "{name} wasn't installed: the server couldn't rebuild the profile runtime, so it rolled the install back.":
    "没有安装 {name}：服务器没能重建配置档案的运行环境，已撤回这次安装。",
  "Review skill sources": "审查技能来源",
  "Look up a source": "查一个来源",
  "Review source": "审查来源",
  "Review the source of {name}": "审查 {name} 的来源",
  "Couldn't read the server's skill registry.": "读不到服务器的技能注册表。",
  "Installing here needs the server to offer a review-bound install pinned to an immutable commit and checksum, refuse anything else, and report what it installed.":
    "要在这里安装，需要服务器提供与审查绑定的安装：锁定不可变的 commit 和校验值、拒绝其他内容，并返回实际装了什么。",
  "The server's registry has no single entry for this source, so most of what follows is unknown.":
    "服务器的注册表里没有这个来源的唯一条目，下面大多是未知。",
  "This server doesn't offer a skill registry, so most of what follows is unknown.":
    "这台服务器不提供技能注册表，下面大多是未知。",
  "This is a path on the server. No registry entry describes it, so most of what follows is unknown.":
    "这是服务器上的路径，注册表里没有它的条目，下面大多是未知。",
  "Install is only offered when the server can prove it installs exactly the reviewed commit and checksum; everything else is reviewed read-only.":
    "只有当服务器能证明安装的确就是审查过的 commit 和校验值时才提供安装，其余来源一律只读审查。",
  "Description not reported by the server.": "服务器未提供说明。",
  "Source not reported": "服务器未提供来源",
  Actions: "操作",
  "No actions are available.": "没有可用的操作。",
  Background: "后台执行",
  Immediate: "立即执行",
  "This action is unavailable.": "此操作不可用。",
  "Invoking…": "正在调用…",
  Invoke: "调用",
  "Action result": "操作结果",
  "Action jobs": "操作任务",
  "No action jobs yet.": "还没有操作任务。",
  "Result details": "结果详情",
  Queued: "排队中",
  Succeeded: "已完成",
  Cancelled: "已取消",
  Abandoned: "已中断",
  default: "默认",
  Kind: "类型",
  JSON: "JSON",
  Markdown: "Markdown",
  "Clear selection": "清除选择",
  "The file isn't valid UTF-8 text.": "文件不是有效的 UTF-8 文本。",
  "The file isn't valid JSON.": "文件不是有效的 JSON。",
  "Clear filter": "清除筛选",
  Dismiss: "关闭",
  Edited: "已编辑",
  Written: "已写入",
  Deleted: "已删除",
  Renamed: "已重命名",
  "{operation}: {path}": "{operation}：{path}",
  "{status}: {path}": "{status}：{path}",
  "Where to get the key": "去哪里拿密钥",
  "1. Open the plan page and subscribe · 2. Generate a key on the plan page · 3. Paste it below.":
    "① 打开套餐页并订阅；② 在套餐页生成密钥；③ 粘贴到下方。",
  "1. Open the official guide · 2. Create credentials for your project · 3. Paste them below.":
    "① 打开官方指南；② 为你的项目创建凭据；③ 粘贴到下方。",
  "1. Open the key page and sign in · 2. Create a new key · 3. Paste it below.":
    "① 打开密钥页并登录；② 新建一个密钥；③ 粘贴到下方。",
  "Default address: {value0} · usually no need to change":
    "默认地址：{value0}，一般不用改",
  "Required only for self-hosted or proxy services. Paste the http(s)://…/v1 address of your OpenAI-compatible service; the key above becomes optional if this endpoint needs none.":
    "只有自建或代理服务才需要填。粘贴你的 OpenAI 兼容服务的 http(s)://…/v1 地址；如果这个地址不需要密钥，上面的密钥可以留空。",
  "The profile saves this connection under a name; the defaults work for most people.":
    "配置档案保存这次连接的设置；默认值适合大多数人。",
  "This looks like a key from {value0}; if it is not from {value1}, go back and pick its provider instead. Nothing was changed automatically.":
    "这看起来像 {value0} 的密钥；如果不是从 {value1} 拿的，请返回上一步改选对应服务商。没有自动改选。",
  "The key was rejected. Go back to the key page above, copy it again, and make sure there are no extra spaces.":
    "密钥被拒绝：请回到上方的密钥页重新复制，注意别带多余空格。",
  "The provider says the account has no balance or no active plan. Recharge or subscribe on the provider's page, then retry.":
    "服务商提示账户余额不足或套餐未开通：请先到服务商页面充值或开通，再重试。",
  "The model server could not be reached. Check your network, or check the address you entered.":
    "连不上模型服务器：请检查网络，或检查你填的地址。",
  "Your settings are saved as profile": "你的设置已保存为配置档案",
  "in your Octos server. A retry only repeats provider test and save; it does not create it again.":
    "，保存在你的 Octos 服务器。重试只会重复测试与保存，不会重复创建。",
  "Connect your first model": "第一次连接模型",
  "Each provider's official key page: {value0}. For the others, use their official console. The default address is already filled in for the curated providers; only self-hosted or proxy services need a custom endpoint.":
    "各服务商的官方密钥页：{value0}。其他服务商请用其官方控制台。内置服务商的默认地址已经填好；只有自建或代理服务才需要勾「自定义地址」。",
  "Undo points: with automatic snapshots on, Octos records the folder before each turn so a change can be rolled back. They are off by default. To turn them on, set snapshots.enabled to true in the profile's config on the server, then restart octos serve.":
    "撤销点：开启自动快照后，Octos 会在每一轮开始前记录文件夹，改动可以回退。快照默认关闭；要开启，请在服务端的配置档案里把 snapshots.enabled 设为 true，然后重启 octos serve。",
  Overview: "概览",
  enabled: "已启用",
  "(none)": "（无）",
  "A peer you started is using this session": "你启动的协作者正在使用这个会话",
  "Assistant response": "Octos 的回复",
  Back: "返回",
  "Back to latest ↓": "回到最新 ↓",
  "Cancel pending Session navigation": "取消等待中的会话切换",
  "Check status": "检查状态",
  "Check that your server is running and your access token is current.":
    "请确认服务器正在运行，并且访问令牌仍然有效。",
  "Check that your server is running. If it requires authentication, enter its access token above.":
    "请确认服务器正在运行。如果它需要认证，请在上方填写访问令牌。",
  "Checking status…": "正在检查状态…",
  "Checking the last response": "正在检查上一条回复",
  "Checking the session and loading its conversation.":
    "正在核对会话并加载对话。",
  "Checking whether Octos is still working or has finished. Your message will not be sent again.":
    "正在确认 Octos 还在处理还是已经完成。你的消息不会被重复发送。",
  "Choose a project folder to load its existing sessions.":
    "选择项目文件夹以加载已有会话。",
  "Choose a project folder to open existing sessions or start a new one.":
    "选择项目文件夹以加载已有会话或开始新会话。",
  "Clear search": "清除搜索",
  "Client view unavailable": "界面无法显示",
  "Clipboard unavailable. Select and copy the link below.":
    "无法使用剪贴板。请选中下面的链接手动复制。",
  "Connect to your server to open a repository and start working.":
    "连接服务器后，选一个工作文件夹开始工作。",
  "Connect your server, then open a project to start coding.":
    "先连接服务器，再选一个工作文件夹开始工作。",
  "Connecting to your server…": "正在连接服务器…",
  "Connection details": "连接详情",
  "Continue without it": "不等了，继续",
  "Conversation copied as Markdown.": "已把对话复制为 Markdown。",
  "Conversation details": "对话详情",
  "Jump to setting": "跳转到设置项",
  "Jump to conversation link": "跳到对话链接",
  "Jump to diagnostics": "跳到诊断信息",
  "Conversation link": "对话链接",
  "Conversation link copied.": "已复制对话链接。",
  "Copies a redacted snapshot: connection status, recovery detail, and app identity. No credentials.":
    "复制一份脱敏快照：连接状态、恢复详情和应用标识，不含任何凭据。",
  "Copy conversation link": "复制对话链接",
  "This conversation cannot be linked from this browser.":
    "这个会话无法从当前浏览器复制链接。",
  "Copy this conversation as Markdown": "把这段对话复制为 Markdown",
  "Copying…": "正在复制…",
  "Could not copy diagnostics. Check clipboard access and try again.":
    "没能复制诊断信息。请检查剪贴板权限后重试。",
  "Could not copy. Select the code to copy it, or try again.":
    "没能复制。请选中代码手动复制，或者重试。",
  "Current and background work may stop when this connection closes. Queued messages will be discarded.":
    "断开连接后，当前和后台的工作可能会停止，排队的消息会被丢弃。",
  Dark: "深色",
  "Delete {name}": "删除 {name}",
  "Browser notifications": "浏览器通知",
  "Mute this session": "将本会话静音",
  Diagnostics: "诊断信息",
  "Save as my template": "存为我的模板",
  "My template": "我的模板",
  "What to prepare (optional)": "需要准备（可选）",
  "Edits files": "会改文件",
  "Draft in chat": "在对话里起草",
  "No network needed": "不需要联网",
  "Ask before going online": "联网前先询问",
  "Needs public links": "需要读取公开链接",
  "Name and prompt are both required.": "名称和提示词都要填写。",
  "A template with this name already exists.": "已经有同名的模板。",
  "Saved only in this browser for this server and your account. It is never uploaded, and it fills the message box without sending.":
    "只保存在这台浏览器里，只属于这台服务器和你的账号；不会上传，使用时只填入输入框，不会自动发送。",
  "Save template": "保存模板",
  "Open model settings": "打开模型设置",
  "Exit code": "退出码",
  "Exit code {code}": "退出码 {code}",
  "Search output": "搜索输出",
  "Copy output": "复制输出",
  "{count} folded lines — expand all": "已折叠 {count} 行 — 展开全部",
  "Fold output": "折叠输出",
  "{current} of {total}": "{current}/{total}",
  "Compare versions of {name}": "对比 {name} 的交付版本",
  "Compare versions": "对比版本",
  "Web access": "联网需求",
  "Copies app and server versions, browser and connection state, and the recent error. Tokens, your folder names, and conversation content are left out. Nothing is sent anywhere.":
    "复制应用和服务器的版本、浏览器与连接状态，以及最近的错误。不会包含令牌、你的文件夹名称和对话内容，也不会发送到任何地方。",
  "Disconnect from Octos?": "断开与 Octos 的连接？",
  "Dismiss link": "忽略这个链接",
  "Draft changes could not be saved on this device. Copy your text before closing this tab; an older draft may be restored.":
    "草稿没能保存在这台设备上。关闭标签页前请先复制你的文字；下次可能会恢复较早的草稿。",
  "Edit {name}": "编辑 {name}",
  Enable: "开启",
  "Enabling…": "正在开启…",
  "Enter a path on the Octos server, for example /home/you/projects/my-app.":
    "输入 Octos 服务器上的路径，例如 /home/you/projects/my-app。",
  "Failed: {value0}": "失败：{value0}",
  "Finished without text output.": "已完成，没有文字输出。",
  "Finishing recovery before navigation": "正在完成恢复，之后再切换",
  "Fixed order": "固定顺序",
  "Forget this server?": "忘记这个服务器？",
  Hide: "隐藏",
  "Hide access token": "隐藏访问令牌",
  "If the conversation no longer exists, the server may open an empty session. Opening the link does not send a message.":
    "如果这段对话已经不存在，服务器可能会打开一个空会话。打开链接不会发送任何消息。",
  "If the response was lost, for example because the server restarted, continue without confirming its outcome. This does not stop or resend it; queued messages send next.":
    "如果这条回复丢了（比如服务器重启过），可以不等结果直接继续。这样不会停止也不会重发它；排队的消息会接着发送。",
  "It does not contain a complete server workspace and conversation reference.":
    "链接里缺少完整的服务器工作区和对话信息。",
  "It keeps running while you chat. Chat sends hand control back first.":
    "你聊天时它会继续运行；你一发消息，控制权会先交还给你。",
  "Large preview shown as plain text. All lines are included.":
    "预览较大，以纯文本显示，内容完整。",
  "Last opened": "最近打开",
  "Least recently opened": "最早打开",
  Light: "浅色",
  "Loading {name}…": "正在加载{name}…",
  "Hold to talk": "按住说话",
  "Starting microphone…": "正在启动麦克风…",
  "Release to finish": "松开结束",
  "Transcribing…": "正在转写…",
  "Audio stays on this device.": "音频仅在本机处理。",
  "Your browser may send audio to its speech service.":
    "浏览器可能会将音频发送至其语音识别服务。",
  "No speech was recognized. Try again.": "没有识别到语音，请再试一次。",
  "Your browser couldn't reach its speech service. You can type or hold to talk again later.":
    "浏览器连不上语音识别服务。你可以继续打字，或稍后再按住说话。",
  "Microphone access was denied. Check your browser permissions.":
    "麦克风访问被拒绝，请检查浏览器权限。",
  "No microphone was found. Connect a microphone and try again.":
    "未检测到麦克风设备，请连接麦克风后重试。",
  "The microphone is busy or could not be read. Close other apps using it and try again.":
    "麦克风被占用或读取失败，请关闭正在使用它的应用后重试。",
  "Could not start microphone recording. Try again or upload an audio clip instead.":
    "无法开始麦克风录音，请重试或改传音频片段。",
  "Speech recognition is unavailable. You can still type your message.":
    "语音识别暂不可用，可以继续打字。",
  "Message Octos": "给 Octos 发消息",
  "Network: {value0}": "网络：{value0}",
  "Never ask": "从不询问",
  "New Session opens next": "接下来打开新会话",
  "New session with…": "用这些设置开新会话…",
  "No approval is waiting in this Session.": "这个会话里没有等待审批的请求。",
  "No sessions match “{query}”.": "没有和“{query}”匹配的会话。",
  "Octos has not confirmed whether the last response is still running or has finished. Sending is paused so the same work is not started twice.":
    "Octos 还没确认上一条回复是在运行还是已经完成。为了不重复开始同一项工作，发送暂停了。",
  "OctoSpace workspace": "OctoSpace 工作台",
  On: "已开启",
  "On request": "按需询问",
  "Open conversation": "打开对话",
  "Send or clear this input before opening another conversation. Copy it first if you want to keep it.":
    "打开其他对话前，请先发送或清空输入。如需保留，请先复制。",
  "Finish the current response and remove queued messages before opening this conversation.":
    "请等当前回复结束并清空排队的消息，再打开这个对话。",
  "This conversation is no longer available on this server.":
    "这段对话在当前服务器上已不可用。",
  "Open saved conversation": "打开保存的对话",
  "Open sessions": "打开会话列表",
  "Open this conversation on the connected server. Check that the server and workspace match the link you saved.":
    "在已连接的服务器上打开这段对话。请确认服务器和工作区与你保存的链接一致。",
  "Opening conversation": "正在打开对话",
  "Opening conversation…": "正在打开对话…",
  "Opening…": "正在打开…",
  "Paste your access token": "粘贴服务器的访问令牌",
  "Queued messages remain here. You can remove them below.":
    "排队的消息还在，可以在下方移除。",
  "Queued prompts": "排队的消息",
  "Read paths:": "可读路径：",
  "Read paths: {value0}": "可读路径：{value0}",
  "Remove from queue": "移出队列",
  "Remove queued prompt {index}": "移除排队的第 {index} 条消息",
  "Required only if your server uses authentication.":
    "只有服务器开启了认证才需要填写。",
  "Response status is uncertain": "回复状态不确定",
  Running: "运行中",
  "Sandbox: {value0}": "沙箱：{value0}",
  "Save this link to open the conversation in another browser. You will need access to the same Octos server.":
    "保存这个链接，就能在别的浏览器里打开这段对话。前提是能访问同一台 Octos 服务器。",
  "Search includes sessions confirmed in this tab. The server cannot list older sessions.":
    "只能搜到在这个标签页里确认过的会话；服务器还不能列出更早的会话。",
  "Sending paused · View response status": "发送已暂停 · 查看回复状态",
  "Sent in order after the current response": "当前回复结束后按顺序发送",
  "Current turn settings unavailable. Queued prompts will run separately.":
    "无法确认本轮设置，排队消息将单独发送。",
  "Prompts with different sources or reasoning effort run separately.":
    "来源或思考强度不同的消息会单独发送。",
  "Queue prompt {index} on server as follow-up":
    "将第 {index} 条排队消息交给服务器跟进",
  "Continue this turn after the current answer, using its sources and reasoning effort":
    "等当前回答结束后继续本轮，沿用本轮来源和思考强度",
  "Follow up next": "接着跟进",
  Server: "服务器",
  "Session switch runs next": "接下来切换会话",
  "Sessions and workspaces": "会话和工作区",
  "Show access token": "显示访问令牌",
  "Show {count} earlier messages": "显示更早的 {count} 条消息",
  "Skip to content": "跳到主要内容",
  "Sort by": "排序方式",
  "Sort sessions by": "会话排序方式",
  "Start session": "开始会话",
  "Starting your session…": "正在开始会话…",
  Auto: "跟随系统",
  "More actions": "更多操作",
  "Conversation actions": "会话操作",
  "The client could not recover this view. Closing its connection may have stopped running work. Octos keeps persisted history; unsent drafts and queued messages may be lost when you reload.":
    "界面没能恢复。关闭它的连接可能已经停止了正在运行的工作。Octos 会保留已保存的历史；重新加载时，未发送的草稿和排队的消息可能会丢失。",
  "The server stays remembered so you can reconnect later.":
    "服务器地址会保留，之后可以重新连接。",
  "The status check failed. You can try again.": "状态检查失败，可以再试一次。",
  "This also removes the saved server address and this tab’s sign-in details.":
    "同时会删除保存的服务器地址和这个标签页的登录信息。",
  "This conversation does not have a complete saved reference yet.":
    "这段对话还没有完整的保存信息。",
  "This conversation link is invalid": "这个对话链接无效",
  "This input has not been saved. Copy it before leaving this conversation.":
    "这段输入还没保存。离开这段对话前请先复制。",
  "This server does not support checking response status. You can copy your text and manage the connection in Settings.":
    "这个服务器不支持检查回复状态。你可以先复制文字，再到设置里管理连接。",
  "This tab already keeps 50 unsent drafts. Send or clear this input before switching conversations. Copy it first if you want to keep it elsewhere.":
    "这个标签页已经存了 50 份未发送的草稿。切换对话前请先发送或清空这段输入；想留着的话先复制下来。",
  "Something went wrong in this view. Try opening it again here.":
    "这里出错了。可以在此重试。",
  "OctoSpace was updated on the server, so this window can no longer load this view. Reload to use the new version.":
    "OctoSpace 已在服务器上更新，这个窗口无法再加载这个视图。重新加载以使用新版本。",
  "Reloading keeps the drafts and waiting messages this browser saved; queued messages are lost.":
    "重新加载会保留这个浏览器已保存的草稿和等待发送的消息，排队中的消息会丢失。",
  "Thought process": "思考过程",
  "Use this page": "使用当前页面",
  "Usually the address of this page. Change it to use another server.":
    "通常就是当前页面的地址。要连接别的服务器时再修改。",
  "Waiting for tool output…": "正在等待工具输出…",
  allowed: "允许",
  blocked: "已阻止",
  off: "关闭",
  on: "开启",
  "{action} — browser notifications": "{action} — 浏览器通知",
  "{name} unavailable": "{name}无法显示",
  "{value0}. The browser cannot distinguish an unavailable server from a rejected access token. If these are correct, check allowed Web origins and WebSocket proxy forwarding.":
    "{value0}。浏览器无法区分服务器不可用和访问令牌被拒绝。如果这两项都没问题，请检查允许的网页来源和 WebSocket 代理转发。",
  "{seconds} s": "{seconds} 秒",
  now: "刚刚",
  Connected: "已连接",
  "Connecting…": "正在连接…",
  "View diff for {file}": "查看 {file} 的差异",
  "Changed files": "改动文件",
  "1 file changed": "改动 1 个文件",
  "1 file delivered": "已交付 1 个文件",
  "{count} files delivered": "已交付 {count} 个文件",
  "Turn complete": "本轮完成",
  "Turn stopped": "本轮已停止",
  "This turn was stopped before it completed.": "本轮在完成前已停止。",
  "This turn failed before it completed.": "本轮在完成前失败。",
  "Turn failed": "本轮失败",
  "The server restarted before this response finished.":
    "服务器重启了，本次回复未完成。",
  "The model provider is busy. You can continue this task when capacity returns.":
    "模型服务正在限流。稍后可以继续这项任务。",
  "End of the partial reply:": "上次回复的末尾：",
  "The original attachment references are unavailable. Continue in this conversation.":
    "无法还原原始附件，可以在这段对话中继续。",
  "Retry this turn": "重试这一轮",
  "Continue from here": "从这里继续",
  "The model request timed out.": "模型请求超时。",
  "The connection was lost before this response finished.":
    "本轮回复完成前连接已中断。",
  "Retrying could repeat earlier work. Continue with the progress already made.":
    "重试可能重复已做的工作。可以从已有进度继续。",
  "Continue this earlier request from the work already completed: {request}":
    "请基于已完成的工作继续处理这条较早的请求：{request}",
  "Continue the last request from the work already completed in this conversation.":
    "请根据这段对话里已经完成的工作，继续处理上一个请求。",
  "Turn rate limited": "本轮被限流",
  User: "用户",
  Assistant: "助手",
  "Loading conversation…": "正在加载会话…",
  "Export conversation…": "导出会话…",
  "Export conversation": "导出会话",
  "Download Markdown": "下载 Markdown",
  "Print / Save PDF": "打印 / 保存 PDF",
  "Delivered files": "交付文件",
  "There are no messages or delivered files to export.":
    "当前没有可导出的消息或交付文件。",
  "Core returned an incomplete history. Reopen the conversation and try again.":
    "Core 返回的会话记录不完整，请重新打开会话后重试。",
  "This Core can export its loaded history. Earlier archived messages may be missing.":
    "当前 Core 只能导出已加载的记录，较早的归档消息可能缺失。",
  "Copy as Markdown": "复制为 Markdown",
  system: "跟随系统",
  dark: "深色",
  light: "浅色",
  low: "低",
  medium: "中",
  high: "高",
  command: "命令",
  "While this page is open in the background, notify me when a task finishes, fails, or needs input.":
    "此页面在后台保持打开时，接收任务完成、出错和待审批或待答复的通知。",
  "A task finished.": "有一项任务已完成。",
  "A task failed.": "有一项任务出错了。",
  "A task needs your approval or an answer.": "有一项任务需要你审批或答复。",
  "Browser notifications are unavailable here. Tab counts still work.":
    "这里无法使用浏览器通知，标签页计数仍然有效。",
  "Notifications are blocked. Allow them in browser site settings to enable them here. Tab counts still work.":
    "通知被浏览器拦截了。在浏览器的网站设置里允许后，才能在这里开启。标签页计数仍然有效。",
  "Permission was not granted. You can enable notifications later. Tab counts still work.":
    "没有获得通知权限，之后可以再开启。标签页计数仍然有效。",
  "Could not enable browser notifications. Tab counts still work; try again when browser permissions are available.":
    "没能开启浏览器通知。标签页计数仍然有效；等浏览器权限可用后再试。",
  "Notification permission changed. Tab counts still work.":
    "通知权限有变化，标签页计数仍然有效。",
  "This browser could not show the notification. Tab counts still work.":
    "浏览器无法显示这条通知，标签页计数仍然有效。",
  Preview: "预览",
  "Hide preview": "收起预览",
  "Hide preview for {name}": "收起预览 {name}",
  "Preview {name}": "预览 {name}",
  File: "文件",
  "Show in folder": "在文件夹中显示",
  "Copy path": "复制路径",
  "Path copied": "路径已复制",
  "File path copied to clipboard.": "文件路径已复制到剪贴板。",
  "Loading preview…": "正在加载预览…",
  "This server can't read the file for preview.":
    "此服务器无法读取该文件以提供预览。",
  "This file type doesn't have an inline preview.":
    "此文件类型不支持内联预览。",
  "Download it to open it in another app.": "下载后可使用其他应用打开。",
  "This file is too large for safe inline preview. Download it to open it in another app.":
    "文件过大，无法安全地内联预览。请下载后使用其他应用打开。",
  "This file's size couldn't be verified. Download it to open it in another app.":
    "无法确认文件大小。请下载后使用其他应用打开。",
  "No preview or download route is available for this file.":
    "此文件没有可用的预览或下载途径。",
  "Show more": "显示更多",
  "Show {count} more": "再显示 {count} 条",
  "Sandboxed preview of {name}": "{name} 的沙箱预览",
  "Static preview (scripts disabled)": "静态预览（已禁用脚本）",
  "Interactive sandbox (offline)": "交互沙箱（已断网隔离）",
  "Enable interactive mode": "启用交互模式",
  "Switch to static preview": "切回静态预览",
  "Previous page": "上一页",
  "Next page": "下一页",
  Page: "页码",
  "of {count}": "共 {count} 页",
  "The PDF couldn't be rendered. Download it to open it in another app.":
    "无法渲染 PDF，请下载后使用其他应用打开。",
  "Page text": "页面文字",
  "Loading the text recognizer…": "正在加载文字识别…",
  "Recognizing page {page}… {percent}%": "正在识别第 {page} 页… {percent}%",
  "Text recognition progress": "文字识别进度",
  "Low confidence ({confidence}%). Check this text against the page.":
    "置信度低（{confidence}%），请对照页面核对这段文字。",
  "Text recognized on page {page} in this browser ({confidence}% confidence). It may contain errors.":
    "已在本浏览器中识别第 {page} 页的文字（置信度 {confidence}%），可能有误。",
  "No reliable text was recognized on page {page} ({confidence}% confidence). If the page is in another language, choose it and try again.":
    "第 {page} 页没有识别出可靠的文字（置信度 {confidence}%）。如果页面是其他语言，请选择该语言后重试。",
  "Text recognition isn't available on this server.":
    "此服务器不支持本地文字识别。",
  "Text recognition took too long and was stopped.":
    "文字识别耗时过长，已停止。",
  "Text recognition failed.": "文字识别失败。",
  "Text recognition was cancelled.": "已取消文字识别。",
  English: "英文",
  "Chinese and English": "中文和英文",
  "Recognize text on page {page}": "识别第 {page} 页的文字",
  "Runs in this browser; the file isn't uploaded. The first run downloads up to 6 MB.":
    "在本浏览器中识别，文件不会上传。首次使用需下载约 6 MB。",
  "Runs in this browser; the file isn't uploaded. The first run downloads up to 8 MB.":
    "在本浏览器中识别，文件不会上传。首次使用需下载约 8 MB。",
  "This document couldn't be previewed. Download it to open it in another app.":
    "无法预览此文档，请下载后使用其他应用打开。",
  "No previewable content.": "没有可预览的内容。",
  Worksheet: "工作表",
  "Rows {first}–{last} of {total}": "第 {first}–{last} 行，共 {total} 行",
  "0 rows": "0 行",
  "This preview stops at 100,000 rows, 1,000,000 cells or 200 columns, so the file has more than is shown. Download it for all of it.":
    "预览最多显示 100,000 行、1,000,000 个单元格或 200 列，文件里还有没显示的内容。完整内容请下载。",
  "Rows {first}–{last} of the first {total}":
    "第 {first}–{last} 行（只预览了前 {total} 行）",
  "Spreadsheet rows": "电子表格行",
  "Row number": "行号",
  "Previous rows": "上一批行",
  "Next rows": "下一批行",
  "Page {page} of {count}": "第 {page} 页，共 {count} 页",
  "Page {page} of {name}": "{name} · 第 {page} 页",
  Tool: "工具",
  Tools: "工具",
  Connectors: "连接器",
  "Choose which connectors this chat can use. Each tool asks for approval unless you remember it.":
    "选择本对话可用的连接器。每次调用工具都会询问，除非你已对该工具选择始终允许。",
  "Allow {name} in this chat": "允许本对话使用 {name}",
  "Ask again for {tool}": "对 {tool} 恢复逐次询问",
  "Manage this chat’s connector access in Settings.":
    "可在设置里管理本对话的连接器授权。",
  "Allowed in this chat": "本对话已允许",
  "Off in this chat": "本对话未开启",
  "Chat access could not be confirmed. Refresh to check its current state.":
    "未能确认本对话的授权状态，请刷新查看。",
  "Connector: {name}": "连接器：{name}",
  "This connector request cannot be approved here.":
    "无法在此批准这个连接器请求。",
  "You can answer only this request from remote control.":
    "远程控制仅能处理本次请求。",
  "Always allow this tool in this chat": "在本对话中始终允许这个工具",
  "This chat can't use connectors. Switch to Code to use them.":
    "当前对话无法使用连接器。要使用连接器，请切换到编码模式。",
  "Read-only MCP server status for this Session.":
    "此会话的 MCP 服务器状态（只读）。",
  "{connected} connected · {connecting} connecting · {failed} failed · {disabled} disabled":
    "已连接 {connected} · 连接中 {connecting} · 失败 {failed} · 已停用 {disabled}",
  "{count} waiting to take effect": "{count} 个待生效",
  "Waiting to take effect": "待生效",
  "Saved, takes effect after the server restarts": "已保存，重启服务后生效",
  "Saved, takes effect from the next turn": "已保存，下一轮生效",
  "Saved, not in effect yet": "已保存，还没有生效",
  "Saved as disabled, won't run": "已保存为停用，不会运行",
  "It isn't running yet. This row is only kept on this page: after a page refresh it won't show until the connector loads, but the saved setup stays.":
    "它还没有运行。这一行只记在当前页面：刷新页面后，要等连接器加载出来才会再显示，但保存的配置还在。",
  "Delete {name}? Its saved setup will be removed.":
    "删除 {name}？保存的配置会被移除。",
  "Sign in": "授权",
  "Sign in again": "重新授权",
  "Revoke sign-in": "撤销授权",
  "Cancel sign-in": "取消授权",
  "Confirm revoke": "确认撤销",
  "Open the sign-in page": "打开授权页",
  "Open the sign-in page again": "重新打开授权页",
  "Opening the sign-in page…": "正在打开授权页…",
  "Getting the sign-in page…": "正在准备授权页…",
  "Finishing sign-in…": "正在完成授权…",
  "Revoking sign-in…": "正在撤销授权…",
  "This connector needs you to sign in.": "这个连接器需要登录授权。",
  "Finish signing in in the window that opened. This page updates by itself when you're done.":
    "在新打开的窗口里完成授权，完成后这里会自动更新。",
  "The browser blocked the sign-in window. Open it with the link below.":
    "浏览器拦住了授权窗口，请用下面的链接打开。",
  "This server takes the sign-in back by hand: after you allow access, the window stops on a page that doesn't load. Copy that page's full address here.":
    "这台服务要你手动交回授权结果：在授权页同意后，窗口会停在一个打不开的页面，把那个页面的完整地址复制到这里。",
  "Address after signing in": "授权后的地址",
  "Finish signing in": "完成授权",
  "That isn't a web address. Copy the full address from the sign-in window.":
    "这不是一个网址。请从授权窗口复制完整地址。",
  "Signed in.": "已授权。",
  "Signed in. Takes effect after the server restarts.":
    "已授权，重启服务后生效。",
  "Signed in. Not in effect yet.": "已授权，还没有生效。",
  "Sign-in revoked. Sign in again to use this connector.":
    "已撤销授权，要重新授权才能用这个连接器。",
  "Sign-in revoked. The server keeps using it until it restarts.":
    "已撤销授权。这台服务要重启后才会停用它。",
  "Sign-in cancelled. Nothing was saved. You can close the sign-in window.":
    "已取消授权，没有保存任何授权信息。可以关掉授权窗口了。",
  "Only connectors with an https address can sign in.":
    "只有 https 地址的连接器能授权。",
  "This connector's service doesn't offer sign-in (OAuth).":
    "这个连接器的服务没有提供登录授权（OAuth）。",
  "Sign-in didn't finish: the service answered “{reason}”.":
    "授权没有完成：对方返回“{reason}”。",
  "Sign-in didn't finish: the service refused it when Octos exchanged it.":
    "授权没有完成：Octos 向对方换取授权时被拒绝了。",
  "This sign-in is no longer waiting on the server (cancelled, or the server restarted). Sign in again.":
    "服务器上已经没有这次授权了（取消过，或服务重启过）。请重新授权。",
  "This sign-in expired after 10 minutes. Sign in again.":
    "这次授权超过 10 分钟已失效。请重新授权。",
  "Sign-in didn't finish.": "授权没有完成。",
  "Revoke the sign-in for {name}? It stops working until you sign in again.":
    "撤销 {name} 的授权？撤销后要重新授权才能用。",
  "Sign-in handed back": "授权已交回",
  "OctoSpace is finishing it. You can close this window.":
    "OctoSpace 正在完成授权，可以关闭这个窗口了。",
  "No OctoSpace page is waiting for this sign-in":
    "没有 OctoSpace 页面在等这次授权",
  "The page may have been refreshed, or the sign-in was cancelled. Go back to OctoSpace and choose Sign in on the connector again.":
    "可能页面刷新过，或者授权已经取消。回到 OctoSpace，在连接器上重新点“授权”。",
  "This browser can't hand the sign-in back": "这个浏览器没法把授权交回去",
  "Go back to OctoSpace and sign in again from a current version of Chrome, Edge, Firefox or Safari.":
    "回到 OctoSpace，用新版的 Chrome、Edge、Firefox 或 Safari 重新授权。",
  "Handing the sign-in back to OctoSpace…": "正在把授权交回 OctoSpace…",
  "This connector is no longer in the saved setup.":
    "这个连接器已经不在保存的配置里了。",
  "When a tool returns an interactive card, expand the tool step to read its text result. Card controls are unavailable in this web app.":
    "如果工具返回交互卡片，可以展开工具步骤阅读文字结果。当前网页不支持操作卡片。",
  "Check that the connector service can start on the Octos server. If it still fails, ask your administrator to check its startup logs.":
    "先检查连接器服务能否在 Octos 服务器上启动。如果仍然失败，请管理员查看该服务的启动日志。",
  "This server only reconnects connectors when it restarts.":
    "这台服务只有重启时才会重新连接连接器。",
  "Saved. This server only loads connector changes when it restarts, so this list still shows what is running now.":
    "已保存。这台服务要重启才会加载连接器的改动，所以这里显示的还是现在运行的状态。",
  "Write a weekly report": "写周报",
  "just now": "刚刚",
  "{count} min ago": "{count} 分钟前",
  "{count} hr ago": "{count} 小时前",
  "Set up your coding assistant": "设置你的编程助手",
  "Choose a model service, connect it, and start coding in two steps.":
    "选择模型服务、完成连接，两步即可开始编程。",
  "Loading model providers from your server…": "正在从服务器加载模型提供商…",
  "Model setup could not be loaded": "无法加载模型设置",
  "Step 1 of 2 · Model service": "第 1/2 步 · 模型服务",
  "Step 2 of 2 · Connect": "第 2/2 步 · 连接",
  "Choose a provider": "选择提供商",
  "DeepSeek 深度求索": "DeepSeek 深度求索",
  "Kimi 月之暗面": "Kimi 月之暗面",
  "智谱 AI": "智谱 AI",
  通义千问: "通义千问",
  "Reasoning and coding": "擅长推理与编程",
  "Long context and reasoning": "擅长长文本与推理",
  "Multimodal and coding": "擅长多模态与编程",
  "Fast and cost-efficient": "高效、经济",
  "Z.ai Coding Plan": "Z.ai 编程套餐",
  "Kimi Coding Plan": "Kimi 编程套餐",
  "GLM coding and agents": "GLM 编程与智能体",
  "More providers": "更多提供商",
  "Claude models from Anthropic": "Anthropic 的 Claude 模型",
  "Gemini models from Google": "Google 的 Gemini 模型",
  "Low-latency inference from Groq": "Groq 提供的低延迟推理",
  "Local model server": "本地模型服务",
  "A model server on your own machine": "运行在你自己机器上的模型服务",
  "MiniMax models for the China region": "MiniMax 中国站模型",
  "Kimi models for coding": "Kimi 编程模型",
  "Inference with NVIDIA NIM": "通过 NVIDIA NIM 运行推理",
  "Local models": "本地模型",
  "Find models on the Octos computer": "检测 Octos 所在电脑上的模型",
  "Checking local models…": "正在检测本地模型…",
  "Installed model": "已安装的模型",
  "Choose a model": "选择一个模型",
  "Test and save": "测试并保存",
  "Install or start {service} on the computer running Octos, then check again.":
    "请在运行 Octos 的电脑上安装或启动 {service}，然后重新检测。",
  "{service} requires authentication. Use manual provider setup.":
    "{service} 要求身份验证。请手动配置提供方。",
  "{service} returned an unreadable model list. Check its local server.":
    "{service} 返回的模型清单无法读取。请检查本机服务。",
  "Download a chat model in {service}, then check again.":
    "请在 {service} 中下载聊天模型，然后重新检测。",
  "Could not check local models. Try again.": "未能检测本地模型。请重试。",
  "This model is already configured. Edit it in Model settings.":
    "此模型已配置。可在模型设置中编辑。",
  "Model configuration saved.": "模型配置已保存。",
  "Check that the local service is running and the model is still installed.":
    "请检查本机模型服务是否已启动，并确认模型仍已安装。",
  "Check the local service and refresh Model settings before trying again.":
    "请检查本机服务并刷新模型设置，再重试。",
  "Local model discovery is no longer available on this connection.":
    "当前连接已无法检测本地模型。",
  "Local models through Ollama": "通过 Ollama 运行本地模型",
  "GPT models from OpenAI": "OpenAI 的 GPT 模型",
  "Multiple model providers through OpenRouter":
    "通过 OpenRouter 使用多家模型提供商",
  "Custom model service configured as r9s": "配置为 r9s 的自定义模型服务",
  "Models through Google Cloud Vertex AI":
    "通过 Google Cloud Vertex AI 使用模型",
  "An OpenAI-compatible vLLM server": "OpenAI 兼容的 vLLM 服务",
  "Model service supplied by the server catalog": "服务器目录提供的模型服务",
  "An ID and name are generated automatically. Change them only if needed.":
    "ID 和名称已自动生成，仅在需要时修改。",
  "Use a custom OpenAI-compatible endpoint": "使用自定义 OpenAI 兼容地址",
  "Custom OpenAI-compatible base URL": "自定义 OpenAI 兼容基础地址",
  "Creating your workspace profile": "正在创建工作区配置",
  "Testing the connection": "正在测试连接",
  "Saving your provider": "正在保存提供商",
  "Opening your coding session": "正在打开编程会话",
  "Enter path manually": "手动输入路径",
  "High risk": "高风险",
  "Medium risk": "中风险",
  "Low risk": "低风险",
  "Impact: {directory} · {network} · {deletion}":
    "影响范围：{directory} · {network} · {deletion}",
  "Directory {path}": "目录 {path}",
  "Network not specified": "未说明是否联网",
  "May delete files": "可能删除文件",
  "No deletion indicated": "未要求删除",
  "Allow for this session": "本会话都允许",
  "Allow once": "允许一次",
  "Attached files": "已附加的文件",
  ", ": "、",
  "Attach files to this Session’s next prompt": "为此会话的下一条消息附加文件",
  "Choose photos": "从相册选择",
  "Choose files to attach": "选择要附加的文件",
  "Upload failed": "上传失败",
  "Not uploaded": "未上传",
  "Retry uploading {name}": "重新上传 {name}",
  "Remove {name}": "移除 {name}",
  "Files can't be attached to this Session right now.":
    "现在不能给这个会话附加文件。",
  "File controls could not be loaded. Try again.": "文件控件加载失败，请重试。",
  "Upload or remove every selected file before sending. Your draft was kept.":
    "请先上传或移除所选文件再发送。你写的内容还在。",
  "Some files aren't uploaded yet. Wait for them, or retry or remove them, then send.":
    "还有文件没传完。等它传完，或者重试、移除后再发送。",
  "Tell Octos what to do with the attached files.":
    "写一句要 Octos 怎么处理这些文件。",
  "Office files aren't supported: {names}. Save them as PDF or CSV and attach those.":
    "暂不支持 Office 文件：{names}。可以先另存为 PDF 或 CSV 再附加。",
  "This file type can't be attached: {names}. Use CSV, Markdown, text, PDF or images.":
    "这种文件不能附加：{names}。可以用 CSV、Markdown、文本、PDF 或图片。",
  "These files are empty: {names}.": "这些文件是空的：{names}。",
  "Too large to attach: {names}. Files can be up to 50 MiB and images up to 20 MiB.":
    "文件太大，没有附加：{names}。文件最大 50 MiB，图片最大 20 MiB。",
  "Not attached, because one message holds 10 files and 4 images at most: {names}.":
    "没有附加：{names}。一条消息最多 10 个文件，其中图片最多 4 张。",
  "This Session is read only, so Octos can't change files":
    "现在是只读，Octos 改不了文件",
  "This stops the current response, switches to write, and redoes your request. Network access stays the same.":
    "点按钮会停下这一轮，切到写入，再按原要求重做。联网设置不变。",
  "This switches to write and redoes your request. Network access stays the same.":
    "点按钮会切到写入，再按原要求重做。联网设置不变。",
  "Switch to write and continue": "切到写入并继续",
  "Switching to write…": "正在切到写入…",
  "Stay read only": "保持只读",
  "The server did not apply workspace write permission.":
    "服务器没有切换到工作区写入，当前仍是只读。",
  "Run a command": "运行命令",
  "Run command {target}": "运行命令 {target}",
  "Read a file": "查看文件",
  "Read file {target}": "查看文件 {target}",
  "Write a file": "写入文件",
  "Write file {target}": "写入 {target}",
  "Edit a file": "编辑文件",
  "Edit file {target}": "编辑 {target}",
  "Apply a patch": "应用补丁",
  "Find files": "查找文件",
  "Find files {target}": "查找文件 {target}",
  "Search in files": "在文件中搜索",
  "Search files for {target}": "在文件中搜索 {target}",
  "Fetch a web page": "获取网页",
  "Fetch {target}": "获取 {target}",
  "Search the web": "搜索网络",
  "Search the web for {target}": "搜索网络：{target}",
  "Deliver a file": "交付文件",
  "Deliver file {target}": "交付文件 {target}",
  "Turn summary": "本轮汇总",
  "Duration {seconds}s": "用时 {seconds} 秒",
  "{count} files changed": "改动 {count} 个文件",
  "{count} files recorded; other changes not counted":
    "记录到 {count} 个文件，其他改动未统计",
  "Undo this turn": "撤销这一轮",
  "Redo this turn": "恢复撤销",
  "Undoing this turn…": "正在撤销这一轮…",
  "Bringing this turn back…": "正在恢复这一轮的改动…",
  "Confirm undo": "确认撤销",
  "Confirm redo": "确认恢复",
  "Put the workspace files back to how they were before this turn? The conversation stays. Changes made by commands are undone too, including ones not counted above.":
    "把工作区文件恢复到这一轮开始前？对话会保留。命令行做的改动也会一起撤销，包括上面没统计到的。",
  "Bring back this turn's file changes? If a file was edited after the undo, the server refuses instead of overwriting it.":
    "恢复这一轮的文件改动？如果撤销后有文件又被改过，服务器会拒绝恢复，不会覆盖它。",
  "Undo file changes": "撤销文件改动",
  "Bring changes back": "恢复改动",
  "Undone. The files are back to how they were before this turn.":
    "已撤销，文件回到了这一轮开始前的样子。",
  "Done. This turn's file changes are back.": "已恢复这一轮的文件改动。",
  "This turn's file changes were undone.": "这一轮的文件改动已撤销。",
  "This turn's file changes were undone. The conversation is kept.":
    "这一轮的文件改动已撤销，对话保留。",
  "This turn has no undo point on the server.": "服务器上没有这一轮的撤销点。",
  "The server's answer did not single out the state before the undo, so it cannot be brought back here.":
    "服务器的答复里认不出撤销前的那个状态，所以这里没法恢复。",
  "After this turn the workspace got saved states this page did not make (another tab or Session, or a restore whose answer never arrived), so undo is not offered here. Check Changes for the files as they are now.":
    "这一轮之后，工作区里又有了不是本页留下的保存点（另一个标签页或会话，或者一次没收到答复的恢复），所以这里不再提供撤销。文件现在的样子请到「改动」里看。",
  "Not sent: the server lists newer saved states than this page made, so the files may not be what this page last saw. No files were changed.":
    "没有发出：服务器列出了比本页更新、又不是本页留下的保存点，文件可能已经不是本页上次看到的样子。没有改动任何文件。",
  "Not undone: a turn is running in this Session. Let it finish or stop it, then try again.":
    "没有撤销：这个会话里有一轮正在运行。等它结束或先停止，再试一次。",
  "Not brought back: a turn is running in this Session. Let it finish or stop it, then try again.":
    "没有恢复：这个会话里有一轮正在运行。等它结束或先停止，再试一次。",
  "The state before the undo is no longer on the server, so it cannot be brought back.":
    "服务器上已经没有撤销前的状态，没法恢复。",
  "The server said: {detail}": "服务器原话：{detail}",
  "Details: {detail}": "详情：{detail}",
  "Not sent. Wait for running turns, queued prompts and questions in this workspace to finish, then try again.":
    "没有发出。等这个工作区里正在跑的轮次、排队的消息和待回答的问题都结束后再试。",
  "This turn's undo point is no longer on the server. No files were changed.":
    "服务器上已经没有这一轮的撤销点，没有改动任何文件。",
  "The state before the undo is no longer on the server. No files were changed.":
    "服务器上已经没有撤销前的状态，没有改动任何文件。",
  "Not sent, and no files were changed. Check the connection and try again.":
    "没有发出，也没有改动任何文件。检查连接后再试。",
  "Not undone: the server says files changed after its last undo or redo, and it will not overwrite them. The files are as they were.":
    "没有撤销：服务器说上次撤销或恢复之后又有文件被改过，它不会覆盖这些文件，文件保持原样。",
  "Not brought back: files were edited after the undo, and the server will not overwrite them. Your edits are kept.":
    "没有恢复：撤销之后有文件又被改过，服务器不会覆盖它们，你的改动都还在。",
  "The server did not undo this turn. Check the files in Changes.":
    "服务器没有撤销这一轮。去「改动」里看看文件。",
  "The server did not bring this turn back. Check the files in Changes.":
    "服务器没有恢复这一轮的改动。去「改动」里看看文件。",
  "No answer from the server, so it is unknown whether the files changed. Check the files in Changes before trying again; nothing is retried automatically.":
    "没有收到服务器的答复，不知道文件有没有变。先去「改动」里看看文件再决定；这里不会自动重试。",
  "The server finished, but the conversation could not be refreshed. Reload the page to see the latest state.":
    "服务器已完成，但对话没能刷新。重新加载页面就能看到最新状态。",
  "Switched to write, but your request could not be sent again.":
    "已切到写入，但没能重新发送你的请求。",
  "{input} tokens in · {output} tokens out":
    "输入 {input} token · 输出 {output} token",
  "Output files: {files}": "产物文件：{files}",
  "Completed with failed steps": "已完成，但有步骤失败",
  "Ran 1 step": "执行了 1 步",
  "Ran {count} steps": "执行了 {count} 步",
  "Load saved output": "读取已保存的输出",
  "No saved output was found for this call.": "找不到此次调用保存的输出。",
  "Could not load the saved output. Try again.":
    "无法读取已保存的输出，请重试。",
  "1 file recorded; other changes not counted":
    "已记录 1 个文件，其他更改未计入",
  "1 failed step repeated successfully": "1 个失败步骤再次执行成功",
  "{count} failed steps repeated successfully":
    "{count} 个失败步骤再次执行成功",
  "1 step failed": "1 步失败",
  "{count} steps failed": "{count} 步失败",
  "Checkmarks show which steps the model marked complete in this plan update.":
    "勾选状态来自模型更新这份计划时的记录。",
  "Turn ended": "本轮已结束",
  "{count} plan items": "{count} 项",
  "Turn rejected": "本轮未被接受",
  "Turn start unconfirmed": "未确认本轮已开始",
  "Turn start timed out": "启动本轮超时",
  "Turn is still starting": "本轮还在启动",
  "Nothing to stop": "没有可以停止的内容",
  "Native review rejected": "代码审查未被接受",
  "Native review outcome unknown": "代码审查结果未知",
  "Review requested for current project changes.": "已请求审查当前项目的改动。",
  "Steering accepted": "已收到，等待加入本轮",
  "Could not add to this turn": "未能追加到本轮",
  "Your message was returned to the composer.": "消息已退回输入框。",
  "Switched to the fallback model": "已切换到备用模型",
  "Steering queued": "插话已排队",
  "Follow-up queued on server": "跟进消息已在服务器排队",
  "Follow-up returned to local queue": "跟进消息已退回本地队列",
  "Steering returned to queue": "插话已退回队列",
  "Steering outcome unknown": "插话结果未知",
  "Steering delivery not confirmed": "未确认插话送达",
  "Native steering started a new turn": "插话开始了新的一轮",
  "The previous turn ended before your message arrived. Octos started it as a new turn.":
    "上一轮在插话送达前已结束，这段话已作为新的一轮发出。",
  "Steering was not admitted. The text remains ahead of later pending prompts.":
    "插话没有被接受，这段话排在其他待发消息前面。",
  "There is no active foreground turn, so no server command was sent.":
    "当前没有正在运行的任务，所以没有向服务器发送停止。",
  "Octos has not accepted this turn yet, so no interrupt was sent.":
    "Octos 还没有接受这一轮，所以没有发送停止。",
  "The server had accepted the turn after all — no resubmission needed.":
    "服务器其实已经接受了这一轮，不需要重新发送。",
  "The server did not acknowledge the turn. It may still be running — do not resubmit; check its status after reconnecting.":
    "服务器没有确认这一轮，它可能仍在运行。请不要重新发送，重新连接后查看状态。",
  "The turn finished without confirming delivery. Check the final response before deciding whether to send this text again; it was not resent automatically: ":
    "这一轮结束时没有确认插话已送达。请先看最终回复，再决定是否重发；系统不会自动重发：",
  "The request may have been consumed or started a new turn. It will not be resent automatically. Use the Retry queued delivery control above — or reconnect from Settings to restore queued prompt delivery. Submitted text: ":
    "这条插话可能已被使用，也可能开始了新的一轮，系统不会自动重发。请用上方的「重试排队发送」，或在设置里重新连接以恢复排队发送。提交的内容：",
  "Transport changed before consumption could be confirmed. This text will not be resent automatically: ":
    "确认送达前连接发生了变化，这段话不会自动重发：",
  "Manage MCP connectors for this profile.": "管理此配置档案的 MCP 连接器。",
  "This server provides read-only connector status. Management is unavailable.":
    "此服务器仅提供连接器状态，不支持管理操作。",
  "HTTP connectors can be added here. stdio connectors require an operator-configured server allowlist.":
    "这里可以添加 HTTP 连接器；stdio 连接器需要运维先在服务器上配置白名单。",
  "Management is disabled because this access can read sessions but cannot change the profile.":
    "当前权限只能读取会话，不能修改配置档案，管理操作已停用。",
  "You do not have permission to manage this profile's connectors.":
    "你没有管理此配置档案连接器的权限。",
  "Add HTTP connector": "添加 HTTP 连接器",
  "Edit connector": "编辑连接器",
  "Connector name": "连接器名称",
  "HTTP URL": "HTTP URL",
  HTTP: "HTTP",
  "Leave blank to keep the current URL.": "留空则保持当前 URL。",
  "Save connector": "保存连接器",
  "Enter a connector name.": "请输入连接器名称。",
  "Enter a valid HTTP(S) URL without embedded credentials.":
    "请输入有效的 HTTP(S) URL，不要在 URL 中嵌入凭据。",
  "Delete {name}? Its tools will no longer be available.":
    "确定删除 {name} 吗？删除后无法继续使用它的工具。",
  "Confirm delete": "确认删除",
  Disable: "停用",
  Reconnect: "重新连接",
  "Reconnecting…": "正在重新连接…",
  "Connection OK · {count} tools · {ms} ms":
    "连接正常 · 发现 {count} 个工具 · {ms} ms",
  "Endpoint reachable, OAuth sign-in required (save then click Sign in) · {ms} ms":
    "端点可达，需要 OAuth 授权（保存后点击「授权」完成登录）· {ms} ms",
  "Endpoint reachable, OAuth sign-in required · {ms} ms":
    "端点可达，需要 OAuth 授权 · {ms} ms",
  "Connection test failed · {ms} ms": "测试失败 · {ms} ms",
  "This provider requires an OAuth Client ID (it does not support automatic registration). Enter your Client ID below and sign in.":
    "该服务不支持自动动态注册（如 Google / GitHub）。请在下方填写 OAuth Client ID（并在对应后台配置回调地址）后再点击「授权」。",
  "OAuth Client ID (optional, for Google / GitHub)":
    "OAuth Client ID（可选，用于 Google / GitHub 等服务）",
  "Redirect URI / Callback URL:": "回调地址（Redirect URI）：",
  "OAuth Client ID": "OAuth Client ID",
  "OAuth Client Secret (optional)": "OAuth Client Secret（可选）",
  "OAuth Client Secret (required for Web app)":
    "OAuth Client Secret（Google Web 应用必填）",
  "This provider requires an OAuth Client ID (e.g. Google / GitHub).":
    "该服务需要填写 OAuth Client ID（如 Google / GitHub）。",
  "Sign in to authorize tool calls for this connector.":
    "完成浏览器授权后即可调用此连接器的工具。",
  "Authorized via OAuth": "已通过 OAuth 授权",
  "Use Bearer token": "改用 Bearer Token",
  "Callback URL": "回调地址",
  "After allowing access, copy the full callback address from the popup and paste it below.":
    "授权完成后，复制弹窗中的完整回调链接并粘贴到下方。",
  "Finish signing in in the window that opened. This page updates automatically.":
    "请在弹出的窗口中完成登录，完成后页面会自动更新。",
  "None / OAuth": "无 / OAuth",
  "Tools ({count})": "工具列表（{count}）",
  "{count} connected": "{count} 个已连接",
  "{count} pending auth": "{count} 个待授权",
  "{count} failed": "{count} 个失败",
  "{count} disabled": "{count} 个已停用",
  "Local stdio server": "本地 stdio 服务",
  "Connect external MCP tools and services to Octos.":
    "接入外部 MCP 工具与在线服务到 Octos。",
  "Skills and workspace files": "已安装技能与工作区文件",
  "No matching skills or files.": "未找到匹配的技能或文件。",
  "No matching skills.": "未找到匹配的技能。",
  "Mentioned skills": "已通过 @ 调用的技能",
  "Auto / OAuth": "自动 / OAuth",
  Local: "本地",
  "Pending auth": "待授权",
  "Copy the callback URL to your provider console, enter Client ID, then authorize.":
    "先将回调地址填入服务商后台，再输入 Client ID 并点击授权。",
  "Paste Bearer token / access token": "粘贴 Bearer Token 或访问令牌",
  "Paste OAuth Client ID": "粘贴 OAuth Client ID",
  "Paste OAuth Client Secret (if required)": "粘贴 OAuth Client Secret（如需）",
  "Custom OAuth Client ID": "自定义 OAuth Client ID",
  "Save & sign in": "保存并去浏览器授权",
  "Show all {count} tools": "展开全部 {count} 个工具",
  "Show {count} more tools": "展开其余 {count} 个",
  "e.g. {example}": "例如：{example}",
  "Show fewer": "收起",
  "OAuth Client ID (required)": "OAuth Client ID（必填）",
  "Enter an OAuth Client ID first": "请先填写 OAuth Client ID",
  "Show secret": "显示密钥",
  "Hide secret": "隐藏密钥",
  "Installed skills · {count} matched": "已安装技能 · 匹配 {count} 项",
  Navigate: "选择",
  Insert: "插入",
  "Active skills": "已激活技能",
  "Official search, crawl & browser engine": "官方搜索、抓取与浏览器引擎",
  "Official GridCraft, WordCraft, PdfCraft & DeckCraft":
    "官方表格、文档、PDF 与演示套件",
  "Official FilmCraft, SoundCraft & EffectCraft":
    "官方视频、音频与动效制作套件",
  "Official FigCraft, PhotoCraft & VectorCraft":
    "官方 UI、图像与矢量设计套件",
  "Feishu / Lark OpenAPI local connector": "飞书 / Lark 官方本地连接器",
  "Local MCP service": "本地 MCP 工具服务",
  "Discovered tools ({count})": "发现的工具（{count}）",
  "… and {count} more": "… 以及其余 {count} 个工具",
  "Enable the connector before reconnecting.": "请先启用连接器，再重新连接。",
  "Authorization required": "需要授权",
  "{count} tools": "{count} 个工具",
  connected: "已连接",
  connecting: "连接中",
  "Add stdio connector": "添加 stdio 连接器",
  "Allowlist entry": "白名单条目",
  "Choose an entry from the server's allowlist.":
    "请从服务器白名单里选一个条目。",
  "Add HTTP connectors, or stdio connectors from the server's allowlist.":
    "可以添加 HTTP 连接器，或从服务器白名单里选择 stdio 连接器。",
  "No stdio connectors can be added: an operator needs to configure the server allowlist first.":
    "暂时不能添加 stdio 连接器：需要运维先在服务器上配置白名单。",
  "This session is controlled by an external app, so its connectors can't be changed here.":
    "这个会话由外部应用控制，不能在这里修改它的连接器。",
  "Connector management is turned off on this server.":
    "这台服务器关闭了连接器管理。",
  "This profile can't be changed right now.": "这个配置档案暂时不能修改。",
  "Connector management isn't available right now.": "当前无法管理连接器。",
  "The server sent connector management details this page can't read, so management is turned off. Refresh, or check the server version.":
    "服务器返回的连接器管理信息无法识别，已停用管理操作。请刷新，或检查服务器版本。",
  "Continue on phone": "在手机上继续",
  "Copy link": "复制链接",
  "Phone link": "手机接续链接",
  "Phone link copied.": "手机接续链接已复制。",
  "This address works only on this computer. To continue on a phone, open Notebook using a web address and a server address the phone can reach.":
    "当前地址仅限本机访问。要在手机上继续，请使用手机可访问的网页地址和服务器地址打开 Notebook。",
  "Open this link on your phone, enter your server token, then choose the conversation. The link includes the folders below and omits the token.":
    "在手机上打开链接，输入服务器令牌，再选择要继续的对话。链接只包含服务器地址和以下文件夹路径，不含令牌。",
  "Could not create a phone link. Check the server address and the number of folders.":
    "无法生成手机接续链接，请检查服务器地址和文件夹数量。",
  "This phone link is invalid. Copy a new link from your computer.":
    "手机接续链接无效，请从电脑重新复制。",
  "This phone link points to another server, so its address was not filled in. Use this page's server or enter an address you trust.":
    "此手机接续链接指向另一台服务器，未自动填写其中的地址。请使用当前网页的服务器，或自行输入可信地址。",
  "The phone link is for a different server. Browse this server's folders instead.":
    "此链接的文件夹属于另一台服务器，请浏览选择当前服务器的文件夹。",
  "Remote control": "手机遥控",
  "Connected to Octos": "已连接 Octos",
  "Connected to Octos · updated {time}": "已连接 Octos · {time} 更新",
  "Connection lost. Reconnecting (attempt {count})…":
    "连接断了，正在重连（第 {count} 次）…",
  "Can't reach Octos. The server on your computer may be off, or this phone lost its network. Nothing is sent until it is back.":
    "连不上 Octos：电脑上的服务可能没开，或者手机断网了。恢复之前不会发送任何内容。",
  "The list below is from {time}.": "下面的列表停在 {time}。",
  "Pick the folders to watch": "选择要盯的文件夹",
  "Add a project folder from this server. Its running sessions, approvals and recent results then show up here.":
    "添加服务器上的项目文件夹，它里面正在运行的会话、待审批的操作和最近的结果就会显示在这里。",
  "Waiting for you": "等你处理",
  "Nothing is waiting for your approval or answer.": "没有等你批准或回答的事。",
  "No session is running.": "没有正在运行的会话。",
  "Remote control lists sessions from these folders: {folders}":
    "遥控页查询以下文件夹中的会话：{folders}",
  "Open a conversation link": "打开对话链接",
  "Paste the link from your desktop": "粘贴从电脑复制的链接",
  "Paste the full conversation link copied from your desktop.":
    "请粘贴从电脑复制的完整对话链接。",
  "This link is for a different Octos site. Open it on that site.":
    "这个链接来自另一个 Octos 站点，请在对应站点打开。",
  "No recent sessions in these folders.": "这些文件夹里还没有会话。",
  "Open the full workspace": "打开完整版",
  "Untitled session": "未命名会话",
  Review: "去处理",
  Open: "打开",
  Failed: "失败",
  "Asks you: {title}": "在问你：{title}",
  "Watched folders": "盯着的文件夹",
  "Could not list: {reason}": "无法列出：{reason}",
  "Stop watching {name}": "不再盯 {name}",
  "Server folder path": "服务器上的文件夹路径",
  "/path/to/project on the server": "服务器上的路径，如 /srv/project",
  Watch: "盯住",
  "Back to remote control": "返回手机遥控",
  "This session could not be opened. Try again.": "这个会话打不开，请重试。",
  "Could not create the session. Try again.": "新建会话失败，请重试。",
  "Loading remote control…": "正在加载手机遥控…",
  "This asks for more access than the sandbox allows. Decide it on your computer; from the phone you can only deny it.":
    "这一步要的权限超出了沙箱。请回到电脑上处理；在手机上只能拒绝。",
  "From the phone you can allow this one request. To allow it for the whole session or raise permissions, use your computer.":
    "在手机上只能批准这一次。要在整个会话里允许或者提升权限，请回到电脑上操作。",
  deleted: "删除了文件",
  "This image can't be shown. The file may be damaged; download it to check.":
    "这张图片无法显示，文件可能已损坏。下载后检查一下。",
  "This file is larger than {size}, too large to preview here. Download it to open it in another app.":
    "这个文件超过 {size}，太大了，不能在这里预览。下载后用其他应用打开。",
  "Over {size}": "超过 {size}",
  "This page has no text layer. It may be a scanned image, which can't be selected or searched here.":
    "这一页没有文字层，可能是扫描图片，这里无法选中或搜索其中的文字。",
  "Page {page} of {pages}": "第 {page}/{pages} 页",
  "Input tokens": "输入 token",
  "What's new": "新功能",
  "The main changes since v0.22, each with a way to it.":
    "v0.22 之后的主要变化，每一项都能直接前往。",
  "Show what's new": "查看新功能",
  "{count} waiting to send": "{count} 条等待发送",
  "Connected. Nothing is sent until you choose Send.":
    "已连上。你点“发送”才会发出。",
  "Octos can't be reached. Nothing is sent until you choose Send after it reconnects.":
    "现在连不上 Octos。重新连上后，你点“发送”才会发出。",
  "This browser can't save them; keep this tab open.":
    "这个浏览器存不下它们，请不要关闭这个标签页。",
  "Files: {names}": "文件：{names}",
  "Octos may already have this message. Check the conversation above before you send it again.":
    "Octos 可能已经收到这条消息。再次发送前，先看看上面的对话。",
  Discard: "丢弃",
  Send: "发送",
  "Discard waiting message {index}": "丢弃第 {index} 条等待发送的消息",
  "Edit waiting message {index}": "编辑第 {index} 条等待发送的消息",
  "Send waiting message {index}": "发送第 {index} 条等待发送的消息",
  "To edit one, send or clear the message box first.":
    "要编辑其中一条，请先发送或清空输入框。",
  "Commands need Octos. Run it again after it reconnects.":
    "命令需要连上 Octos，重新连上后再运行。",
  "Its files can't go back into the message box now. Send it, or edit it after Octos reconnects.":
    "现在无法把它的文件放回输入框。可以直接发送，或等重新连上 Octos 后再编辑。",
  "Keep to send after reconnecting": "先留着，重新连上后再发送",
  "Your message stays below so you can check the conversation and send it again.":
    "你的消息会留在下方，看过对话后可以再次发送。",
  "Select sessions": "选择会话",
  "Selected sessions": "已选会话",
  "{count} selected": "已选 {count} 个",
  "Select all {count}": "全选 {count} 个",
  Clear: "清除",
  "Done selecting": "完成选择",
  Archive: "归档",
  Export: "导出",
  "Running sessions and those waiting for you are not archived or deleted.":
    "运行中和等你处理的会话不会被归档或删除。",
  "Archiving {done} of {total}": "正在归档第 {done} 个，共 {total} 个",
  "Deleting {done} of {total}": "正在删除第 {done} 个，共 {total} 个",
  "Exporting {done} of {total}": "正在导出第 {done} 个，共 {total} 个",
  "Stop after this one": "做完这个就停",
  "Archived {count} of {total}.": "已归档 {count} 个，共 {total} 个。",
  "Deleted {count} of {total}.": "已删除 {count} 个，共 {total} 个。",
  "Exported {count} of {total} to {file}.":
    "已导出 {count} 个，共 {total} 个，保存为 {file}。",
  "Exported {count} of {total}.": "已导出 {count} 个，共 {total} 个。",
  "Stopped; {count} not started.": "已停下，还有 {count} 个没开始。",
  "Skipped {count}: running or waiting for you.":
    "跳过 {count} 个：正在运行或等你处理。",
  "Failed {count}:": "失败 {count} 个：",
  "Retry failed": "重试失败的",
  "Delete 1 session?": "删除这 1 个会话？",
  "Delete {count} sessions?": "删除这 {count} 个会话？",
  "These sessions and their conversations will be deleted from the server, one at a time. This cannot be undone.":
    "这些会话和其中的对话会逐个从服务器上删除，删除后无法恢复。",
  "Left out because they are running or waiting for you: {count}. Stop their work first.":
    "另有 {count} 个正在运行或等你处理，不在其中；要删除请先停止它们的工作。",
  "Delete {count}": "删除 {count} 个",
  "Archived sessions ({count})": "已归档的会话（{count}）",
  "Archived sessions": "已归档的会话",
  "Close archived sessions": "关闭已归档的会话",
  "Archived in this browser only. They stay on the server, and other browsers still list them.":
    "只在这个浏览器里归档。会话仍保留在服务器上，其他浏览器照常列出。",
  "Search archived sessions": "搜索已归档的会话",
  "Titles and folders": "标题和文件夹",
  "Restore {title}": "恢复“{title}”",
  Restore: "恢复",
  "Restore {count}": "恢复 {count} 个",
  "No archived sessions match “{query}”.": "没有与“{query}”匹配的已归档会话。",
  "Nothing is archived in this browser.": "这个浏览器里还没有归档的会话。",
  "Could not archive these sessions.": "无法归档这些会话。",
  "This browser could not save the archive.": "这个浏览器无法保存归档。",
  "Could not export this session.": "无法导出这个会话。",
  "Recent outputs": "最近产物",
  "Loading recent outputs…": "正在加载最近产物…",
  "Connect to a server to see recent outputs.":
    "连上服务器后才能查看最近产物。",
  "This server does not support reading delivered files across sessions.":
    "这台服务器不支持跨会话读取已交付的产物。",
  "Files Octos delivered across your recent sessions, newest first.":
    "最近会话里 Octos 交付的文件，按时间倒序排列。",
  "Filter by file type": "按文件类型筛选",
  All: "全部",
  Documents: "文档",
  Data: "数据",
  Images: "图片",
  "Audio & video": "音视频",
  Audio: "音频",
  Video: "视频",
  Text: "文本",
  "Time unknown": "时间未知",
  "Could not open this session. It may have been deleted or become unavailable.":
    "无法打开这个会话，它可能已被删除或暂时不可用。",
  "Could not read deliveries from {count} sessions.":
    "有 {count} 个会话的交付记录未能读取。",
  "No delivered files yet. Files Octos sends with its replies across your sessions appear here.":
    "还没有已交付的产物。各会话里 Octos 随回复交付的文件会列在这里。",
  "No delivered files match this type.": "当前类型下没有已交付的产物。",
  "Show all": "查看全部",
  "Load older sessions ({count} more)": "加载更早的会话（还有 {count} 个）",
  "Back to list": "返回列表",
  "Open source session": "跳回来源会话",
  "Select a delivered file to preview it here or jump back to its session.":
    "点选一个已交付的文件，即可在这里预览或跳回原会话。",
  "Recent workspaces": "最近工作区",
  "Return to a recent workspace, or add another.":
    "回到最近用过的工作区，或添加新的工作区。",
  "Last used {when}": "最近使用：{when}",
  "Latest: {title}": "最近会话：{title}",
  "No sessions yet": "还没有会话",
  "{count} days ago": "{count} 天前",
  "Folder not found on the server": "服务器上找不到这个文件夹",
  "Not a folder on the server": "服务器上的这个路径不是文件夹",
  "No permission to open this folder": "没有权限打开这个文件夹",
  "Outside the folders this server allows":
    "不在这台服务器允许使用的文件夹范围内",
  "Remove {name} from recent workspaces": "从最近工作区中移除 {name}",
  "Remove from recent workspaces. Its sessions stay on the server.":
    "从最近工作区中移除。它的会话仍保留在服务器上。",
  "Full screen": "全屏查看",
  "View {name} full screen": "全屏查看 {name}",
  "Close image viewer": "关闭图片查看器",
  "Image viewer: {label}": "图片查看器：{label}",
  "Zoom {percent}%": "缩放 {percent}%",
  "Zoom controls": "缩放控制",
  "Zoom out": "缩小",
  "Zoom in": "放大",
  "{percent}%, reset zoom": "{percent}%，重置缩放",
  "{label} ({width} by {height} pixels)": "{label}（{width} × {height} 像素）",
  "Could not load image {label}.": "无法加载图片 {label}。",
  Contents: "目录",
  "{count} sections": "{count} 节",
  "Reply table of contents": "回复目录",
  "My messages": "我的消息",
  "Previous my message": "上一条我的消息",
  "Next my message": "下一条我的消息",
  "My message {index} of {total}: {snippet}":
    "我的第 {index}/{total} 条消息：{snippet}",
  "My message {index} of {total}": "我的第 {index}/{total} 条消息",
  "My templates": "我的模板",
  Results: "结果",
  "Search everything": "全局搜索",
  "{shown} of {count}": "{shown} / {count}",
  "Search sessions, files, templates and settings":
    "搜索会话、文件、模板和设置",
  "Looking through recent outputs…": "正在查找最近产物…",
  "Recent outputs could not be read.": "无法读取最近产物。",
  "No matching results.": "没有匹配的结果。",
  "Type to search sessions, files, templates and settings.":
    "输入文字即可搜索会话、文件、模板和设置。",
  "Interface animations": "界面动画",
  "Follow system": "跟随系统",
  "Off (reduce motion)": "关闭（减少动态效果）",
  "Follow system respects your operating system's reduced-motion setting. Choose Off to turn off transitions and loading animations in this browser.":
    "跟随系统会尊重操作系统的减少动态效果设置。选择关闭可在此浏览器中单独关闭过渡与加载动画。",
  "Error code": "错误码",
  Request: "请求",
  "Request ID": "请求 ID",
  "Turn ID": "轮次 ID",
  "Something went wrong talking to Octos.": "与 Octos 通信时出错了。",
  "Try what you were doing again; if it keeps happening, copy the diagnostics for whoever runs the server.":
    "请再做一次刚才的操作；如果一直出现，复制诊断信息交给服务器的管理者。",
  "Its controls could not be loaded. Check the connection and try again; if OctoSpace was just updated, reload the page.":
    "它的控件没能加载。请检查连接后重试；如果 OctoSpace 刚更新过，请刷新页面。",
  "The command could not be loaded, so nothing was sent. Try it again; if OctoSpace was just updated, reload the page.":
    "命令没能加载，所以什么都没有发送。请再试一次；如果 OctoSpace 刚更新过，请刷新页面。",
  "Could not read this server's model setup, so no chat was started. Try again; if it keeps failing, copy the diagnostics from Help.":
    "没能读取这台服务器的模型设置，所以没有开始对话。请重试；如果一直失败，从帮助里复制诊断信息。",
  "The server did not rename this session. Try again.":
    "服务器没有重命名这个会话。请重试。",
  "The server did not delete this session. Try again.":
    "服务器没有删除这个会话。请重试。",
  "This session is no longer on the server; another tab or device may have deleted it.":
    "这个会话已不在服务器上，可能已在另一个标签页或设备上删除。",
  "This workspace's sessions could not be read.": "没能读取这个工作区的会话。",
  "Your answer was not confirmed.": "你的回答没有得到确认。",
  "Choose again. If it keeps failing, copy the diagnostics for whoever runs the server.":
    "请重新选择。如果一直失败，复制诊断信息交给服务器的管理者。",
  "Permissions could not be read or changed.": "没能读取或更改权限。",
  "Models could not be read or changed.": "没能读取或更改模型。",
  "Octos did not accept this message, so nothing ran. Your text was kept; its reason is under Technical details.":
    "Octos 没有接受这条消息，所以什么都没有运行。你的文字已保留；原因见“技术详情”。",
  "Octos did not start the review, so nothing ran. Its reason is under Technical details.":
    "Octos 没有开始审查，所以什么都没有运行。原因见“技术详情”。",
  "This preview could not be loaded.": "这个预览没能加载。",
  "Try again, or download the file to open it elsewhere.":
    "请重试，或下载文件用别的程序打开。",
  "The download did not finish.": "下载没有完成。",
  "Nothing was saved. Try again.": "没有保存任何内容。请重试。",
  "The download did not finish. Try again.": "下载没有完成。请重试。",
  "This preview could not be shown.": "这个预览无法显示。",
  "Download the file to open it elsewhere.": "下载文件后用别的程序打开。",
  "Could not copy the path.": "没能复制路径。",
  "This browser did not allow it. Select the path and copy it manually.":
    "这个浏览器不允许复制。请选中路径后手动复制。",
  "This browser did not allow copying. Select the reply and copy it by hand.":
    "这个浏览器不允许复制。请选中回复后手动复制。",
  "This conversation could not be read for export.": "没能读取这段对话来导出。",
  "Nothing was exported. Try again.": "没有导出任何内容。请重试。",
  "This browser could not start reading the file. Reload the page, then choose it again.":
    "这个浏览器没能开始读取文件。请刷新页面后重新选择。",
  "Installed skills could not be read.": "没能读取已安装的技能。",
  "Skill actions could not be read.": "没能读取技能操作。",
  "The action was not confirmed. Check its result before running it again.":
    "这次操作没有得到确认。再次运行前请先查看它的结果。",
  "Part of this session is not shown": "这个会话有一部分没有显示",
  "This session is too long for the server to send in one piece, so it left out messages from the middle. Its start and its newest messages are here.":
    "这个会话太长，服务器无法一次发完，所以省略了中间的消息。这里显示的是开头和最新的消息。",
  Pin: "钉住",
  Unpin: "取消钉住",
  Pinned: "已钉住",
  "Tags…": "标签…",
  "Manage tags": "管理标签",
  "Close tags": "关闭标签",
  "Tags for “{title}” are saved only in this browser.":
    "“{title}”的标签仅保存在此浏览器中。",
  "New tag name": "新标签名称",
  "Add tag…": "添加标签…",
  Add: "添加",
  "Session tags": "会话标签",
  "Edit tag {tag}": "编辑标签 {tag}",
  "Remove tag {tag}": "移除标签 {tag}",
  "No tags on this session yet.": "此会话还没有标签。",
  "Existing tags": "已有标签",
  "Add existing tag {tag}": "添加已有标签 {tag}",
  "Enter a tag name.": "请输入标签名称。",
  "Tag “{tag}” is already on this session.": "标签“{tag}”已在此会话上。",
  "A session can have up to {count} tags.":
    "单个会话最多可添加 {count} 个标签。",
  "Added tag “{tag}”.": "已添加标签“{tag}”。",
  "Renamed tag to “{tag}”.": "已将标签重命名为“{tag}”。",
  "Removed tag “{tag}”.": "已移除标签“{tag}”。",
  "Pinned “{title}”.": "已钉住“{title}”。",
  "Unpinned “{title}”.": "已取消钉住“{title}”。",
  "Filter sessions by tag": "按标签筛选会话",
  "No pinned sessions.": "没有已钉住的会话。",
  "No sessions with tag “{tag}”.": "没有带“{tag}”标签的会话。",
  "Export & import preferences": "导出与导入偏好",
  "Export your theme, text size, density, shortcuts, templates, and pinned sessions or tags to a file, or import one in another browser. Tokens and conversation content are never included.":
    "将主题、字号、密度、快捷键、我的模板以及钉住会话和标签导出为一个文件，或在其他浏览器导入。绝不包含令牌或对话内容。",
  "Export preferences": "导出偏好",
  "Import preferences…": "导入偏好…",
  "Choose preferences file": "选择偏好文件",
  "Exported preferences to {file}.": "已将偏好导出到 {file}。",
  "Preferences imported.": "已导入偏好。",
  "Undo import": "撤销导入",
  "Previous preferences restored.": "已恢复导入前的偏好。",
  "Previous preferences could not be restored.": "未能恢复导入前的偏好。",
  "Preview preferences import": "预览偏好导入",
  "Close import preview": "关闭导入预览",
  "{file} · schema v{version} · exported {date} · {origin} ({workspaces} workspaces)":
    "{file} · schema v{version} · 导出于 {date} · {origin}（{workspaces} 个工作区）",
  "{file} · schema v{version} · exported {date} · browser scope":
    "{file} · schema v{version} · 导出于 {date} · 浏览器级偏好",
  "Exported from {origin}. Templates, pins, and tags will import into your current account on {currentOrigin}.":
    "导出自 {origin}。模板、钉住和标签将导入到当前在 {currentOrigin} 登录的账号。",
  "Import strategy": "导入方式",
  Merge: "合并",
  "Keep existing local templates, pins, and tags; add new items and update display settings.":
    "保留本地已有的模板、钉住和标签，补充新增项并更新显示设置。",
  Replace: "替换",
  "Replace local preferences, templates, pins, and tags with this file.":
    "用此文件替换本地的偏好设置、模板、钉住和标签。",
  "Import summary": "导入变更汇总",
  "Add: {count}": "新增：{count}",
  "Overwrite: {count}": "覆盖：{count}",
  "Conflict: {count}": "冲突：{count}",
  "Unchanged: {count}": "不变：{count}",
  "Sign in required: {count}": "需登录：{count}",
  "Planned changes": "预计变更明细",
  Overwrite: "覆盖",
  Conflict: "冲突",
  Unchanged: "不变",
  "Sign in required": "需登录",
  "Confirm import": "确认导入",
  "The preferences file is {size} KiB; at most {max} KiB can be imported.":
    "该偏好文件大小为 {size} KiB，最多支持导入 {max} KiB。",
  "The selected preferences file is empty.": "所选偏好文件为空。",
  "This isn't a valid Octos preferences export file.":
    "这不是有效的 Octos 偏好导出文件。",
  "This preferences file version isn't supported.":
    "不支持此版本的偏好导出文件。",
  "This file contains forbidden credentials or session content ({field}) and was rejected.":
    "此文件包含禁止导入的凭据或会话内容字段（{field}），已拒绝导入。",
  "This file contains an unsupported field ({field}) and was rejected.":
    "此文件包含不受支持的字段（{field}），已拒绝导入。",
  "This file has an invalid value for {field}.":
    "此文件中的 {field} 字段值无效。",
  "Starter template shortcuts": "入门模板快捷方式",
  "{favorites} starred · {recent} recent":
    "{favorites} 个收藏 · {recent} 个最近使用",
  "My templates ({count})": "我的模板（{count} 个）",
  "Sign in to import workspace templates.": "登录后才可导入工作区模板。",
  "Pinned sessions & tags ({count} workspaces)":
    "钉住会话与标签（{count} 个工作区）",
  "Sign in to import session pins and tags.": "登录后才可导入会话钉住与标签。",
  "Template “{name}” ({workspace})": "模板“{name}”（{workspace}）",
  "Kept local version in Merge (switch to Replace to overwrite).":
    "合并模式下保留本地版本（切换为“替换”可覆盖）。",
  "Replaces existing local template.": "将替换本地已有模板。",
  "Not in import file; will be removed in Replace.":
    "导入文件中未包含此项；替换模式将移除它。",
  "Pins & tags ({workspace})": "钉住与标签（{workspace}）",
  "Not in import file; local pins and tags will be cleared.":
    "导入文件中未包含此工作区；本地钉住与标签将被清空。",
  "Replaces local pins and tags for this workspace.":
    "将替换此工作区本地的钉住与标签。",
  "Merges pins and tags into this workspace.": "将合并钉住与标签到此工作区。",
  "{pins} pinned · {tagged} tagged": "{pins} 个钉住 · {tagged} 个已打标签",
  "Browser storage is unavailable.": "浏览器存储不可用。",
  "Browser storage could not be read.": "无法读取浏览器存储。",
  "Browser preferences could not be saved. Previous settings were restored.":
    "未能保存浏览器偏好，已恢复导入前的设置。",
  Never: "从未",
  Users: "用户",
  "Couldn’t list the accounts on this server": "无法列出这台服务器上的账号",
  Accounts: "账号",
  "Administrators can open these settings. Only the server's admin token can change a role.":
    "管理员可以打开这些设置。只有服务器的管理员访问令牌可以修改角色。",
  "Search accounts": "搜索账号",
  "Search by email or name": "按邮箱或名称搜索",
  "The role was not changed": "角色未修改",
  "No account matches.": "没有匹配的账号。",
  Invitations: "邀请",
  "last signed in: {date}": "上次登录：{date}",
  you: "你",
  "Role of {email}": "{email} 的角色",
  "Only the server's admin token can change a role.":
    "只有服务器的管理员访问令牌可以修改角色。",
  Administrator: "管理员",
  "Filter by role": "按角色筛选",
  "All roles": "全部角色",
  "Email address": "邮箱地址",
  Warning: "警告",
  Process: "进程",
  "Check the connection, then try again.": "请检查连接后重试。",
  "The token needs at least 8 characters, with no spaces at the start or end.":
    "访问令牌至少需要 8 个字符，开头和结尾不能有空格。",
  "The admin token was already replaced. To choose another one, run “octos admin reset-token” on the server first.":
    "管理员访问令牌已经更换过。要再换一个，请先在服务器上运行“octos admin reset-token”。",
  "That email address is already invited.": "这个邮箱已经受邀。",
  "The server no longer accepts this connection as an administrator. Connect again with an administrator account.":
    "服务器不再把这个连接当作管理员。请用管理员账号重新连接。",
  "Only the server's admin token may do this. Connect with the admin token and try again.":
    "只有服务器的管理员访问令牌可以执行此操作。请用管理员访问令牌连接后重试。",
  "This server does not offer it. Update Octos on the server to use it here.":
    "这台服务器不提供此功能。请在服务器上更新 Octos 后再在这里使用。",
  "The server refused this change. Check the values and try again.":
    "服务器拒绝了这项更改。请检查填写的内容后重试。",
  Administration: "管理",
  "Sign in with a code sent to your email instead": "改用邮箱验证码登录",
  "Email me a code": "把验证码发到我的邮箱",
  "Sign in with the code": "用验证码登录",
  "Invited by this server's administrator? Enter your email and you'll get a sign-in code.":
    "受这台服务器的管理员邀请？输入邮箱即可收到登录验证码。",
  "If {email} may sign in to this server, a code is on its way. It works for 5 minutes.":
    "如果 {email} 可以登录这台服务器，验证码已经发出，5 分钟内有效。",
  "Code from the email": "邮件里的验证码",
  "Send a new code": "重新发送验证码",
  "Use another email": "换一个邮箱",
  "Use an access token instead": "改用访问令牌",
  "Enter your email address.": "请输入你的邮箱地址。",
  "Enter the code from the email.": "请输入邮件里的验证码。",
  "Couldn’t reach the server. Check its address, then try again.":
    "无法连接服务器。请检查地址后重试。",
  "This server has no email sign-in. Use an access token instead.":
    "这台服务器不支持邮箱登录，请改用访问令牌。",
  "This server can’t send sign-in emails yet. Ask its administrator to set up its mail server.":
    "这台服务器暂时无法发送登录邮件。请联系管理员设置邮件服务器。",
  "That code is wrong or has expired. Check the email, or send a new code.":
    "验证码不对或已过期。请核对邮件，或重新发送验证码。",
  "Team management": "团队管理",
  "Refresh roster": "刷新名册",
  "Reading team roster…": "正在读取团队名册…",
  "Updating team roster…": "正在更新团队名册…",
  "Could not load the team roster.": "无法读取团队名册。",
  "The team changed. Review the updated roster before trying again.":
    "团队信息已变更。请核对最新名册后再试。",
  "The server did not confirm the change. Refresh the roster before trying again.":
    "服务器未确认改动。请刷新名册后再试。",
  "The previous invitation can no longer be used.": "原邀请已失效。",
  "Invitation revoked.": "已撤销邀请。",
  "Seat updated.": "已更新席位。",
  "Member removed.": "已移除成员。",
  "Invitation link copied.": "已复制邀请链接。",
  "Could not copy automatically. Copy the selected link.":
    "无法自动复制，请手动复制已选中的链接。",
  "Invite to a workspace": "邀请加入工作区",
  "New team workspace": "新建团队工作区",
  "Start with a workspace. It holds the files your team shares, and everyone you invite gets a seat in it.":
    "先建一个工作区：团队共享的文件放在这里，你邀请的每个人都会在其中获得一个席位。",
  "Workspace name": "工作区名称",
  "Make team owner": "设为团队所有者",
  "Team owner": "团队所有者",
  "The team owner was not set": "未能设置团队所有者",
  "Create workspace": "创建工作区",
  "Workspace created. Invite people to it.":
    "工作区已创建，可以邀请成员加入了。",
  "Only the team owner can manage the team. A deployment administrator chooses the owner.":
    "只有团队所有者能管理团队。所有者由部署管理员指定。",
  Email: "邮箱",
  "Workspace seat": "工作区席位",
  "Create invitation": "创建邀请",
  "Invitation ready to share": "可以分享邀请了",
  "One-time invitation link": "一次性邀请链接",
  "Copy invitation link": "复制邀请链接",
  "Copy login link": "复制登录链接",
  "Copy this one-time login link": "复制这个一次性登录链接",
  "Login link copied. It works once, within 24 hours.":
    "登录链接已复制，24 小时内可用一次。",
  "Could not create a login link.": "无法生成登录链接。",
  "No login link was created": "没有生成登录链接",
  "A one-time link that signs this person in, valid 24 hours":
    "让此人直接登录的一次性链接，24 小时有效",
  "Signing you in…": "正在登录…",
  "That link did not sign you in": "这个链接没能让你登录",
  "No access token? Ask your administrator or team owner for a login link.":
    "没有访问令牌？找管理员或团队负责人要一个登录链接。",
  "This server does not support sign-in links.": "这个服务器不支持登录链接。",
  "This link did not work. Ask for a new one.": "这个链接无效，请重新要一个。",
  "Hide invitation link": "隐藏邀请链接",
  "No invitations yet.": "还没有邀请。",
  "Invitation pending": "等待接受",
  "Revoke invitation": "撤销邀请",
  "Resend invitation": "重发邀请",
  "Active members": "活跃成员",
  "No members with workspace seats yet.": "还没有获分配工作区席位的成员。",
  "Save seat": "保存席位",
  "Change seat": "更改席位",
  "Team invitation": "团队邀请",
  "This server does not support team workspaces.": "此服务器不支持团队空间。",
  "Loading invitation…": "正在读取邀请…",
  "Join {workspace} as {seat}?": "以{seat}身份加入 {workspace}？",
  "read-only reviewer": "只读评审",
  editor: "编辑",
  "This invitation expires {when}.": "此邀请将于 {when} 过期。",
  Decline: "拒绝",
  "Accept invitation": "接受邀请",
  "Joining…": "正在加入…",
  "You already belong to this team workspace.": "你已经是该团队工作区的成员。",
  "This invitation has expired. Ask the owner to send a new one.":
    "此邀请已过期，请联系团队所有者重新发送。",
  "This invitation was revoked by the owner.": "此邀请已被所有者收回。",
  "This invitation was sent to a different account. Sign in with the invited address.":
    "此邀请发给了另一个账号，请用受邀邮箱登录。",
  "The server returned an unrecognized invitation.":
    "服务器返回了无法识别的邀请。",
  "The server returned an unrecognized acceptance.":
    "服务器返回了无法识别的接受回执。",
  "Could not load this invitation.": "无法读取此邀请。",
  "The invitation could not be accepted.": "无法接受此邀请。",
  "You have a read-only reviewer seat in this workspace. Ask an editor to make changes.":
    "你在此工作区是只读评审席位，可查看和下载；如需改动请联系编辑。",
  "Read-only access: you can preview and download shared reports. Ask an editor to make changes.":
    "只读访问：你可以预览并下载共享报告；如需改动请联系编辑。",
  "Access to this shared workspace has ended.":
    "你对此共享工作区的访问权限已结束。",
  "Your seat in this shared workspace changed to read-only reviewer.":
    "你在此共享工作区的席位已变更为只读评审。",
  "Checking workspace access…": "正在核验工作区权限…",
  "Reviewer seat": "评审席位",
  "Editor seat": "编辑席位",
  "Start in isolated Git worktree": "在独立 Git 工作树中启动",
  "Fork into isolated Git worktree": "分叉到独立 Git 工作树",
  "Copy the conversation into a new session with its own isolated Git worktree branch.":
    "将对话复制到新会话，并在独立的 Git 工作树分支中运行。",
  "Shared workspaces": "共享工作区",
  "This shared workspace is unavailable or you don’t have access.":
    "此共享工作区不存在，或你没有访问权限。",
  "Loading shared workspaces…": "正在加载共享工作区…",
  "All shared workspaces": "所有共享工作区",
  Owner: "所有者",
  "Open in Code": "在编程模式中打开",
  "Could not open this workspace in Code.": "无法在编程模式中打开此工作区。",
  "Back to shared files": "返回共享文件",
  "Parent folder": "上一级文件夹",
  "Loading shared files…": "正在加载共享文件…",
  "This shared report is unavailable or you don’t have access.":
    "此共享报告不存在，或你没有访问权限。",
  "Shared files": "共享文件",
  "No shared files in this folder.": "此文件夹中没有共享文件。",
  "Model: {model}": "模型：{model}",
  "Route: {route}": "路由：{route}",
  "Estimated max for this request: {amount}": "本次请求预估最高花费：{amount}",
  "{scope}: limit {limit} · used {used} · extra up to {extra}":
    "{scope}：上限 {limit} · 已用 {used} · 预计超出上限 {extra}",
  "One-request bounded override at deployment prices. Provider billing may differ.":
    "按部署单价执行的单次带上限批准，与服务商实际账单可能存在差异。",
  "This spend approval is missing pricing bounds.":
    "该花费审批缺少价格上限信息。",
  "In messages": "消息中",
  Goals: "目标",
  Goal: "目标",
  "Octos works on a goal in its own session, one turn at a time: back to back, every few minutes, or on a cron schedule, until it reports the goal done or reaches the turn limit.":
    "Octos 会在单独的会话里一轮一轮地推进目标：连续执行、每隔几分钟一次或按 cron 计划，直到它报告目标完成或达到轮数上限。",
  "Keep the main branch green": "保持主分支测试全绿",
  "Instructions for each turn": "每一轮的指令",
  "Run the tests, fix the first failure you find, and say GOAL_COMPLETE when everything passes.":
    "运行测试，修复发现的第一个失败；全部通过后回复 GOAL_COMPLETE。",
  When: "何时运行",
  "Back to back until done": "连续运行直到完成",
  "Every few minutes": "每隔几分钟",
  "On a cron schedule": "按 cron 计划",
  "Minutes between turns": "每轮间隔（分钟）",
  "Cron expression": "Cron 表达式",
  "Turn limit": "轮数上限",
  "Server default": "服务器默认",
  "Runs in {workspace}": "在 {workspace} 中运行",
  "Runs in the server's default workspace": "在服务器的默认工作区中运行",
  "Create goal": "创建目标",
  "Loading goals…": "正在加载目标…",
  "No goals yet.": "还没有目标。",
  Active: "进行中",
  Paused: "已暂停",
  "Cron {expression}": "Cron {expression}",
  "Every {minutes} min": "每 {minutes} 分钟",
  "Every {seconds} s": "每 {seconds} 秒",
  "{done} of {limit} turns": "已运行 {done}/{limit} 轮",
  Pause: "暂停",
  Resume: "继续",
  "Running…": "运行中…",
  "Run a turn now": "立即运行一轮",
  "Open session": "打开会话",
  "Connect to a server to see goals.": "连接服务器后即可查看目标。",
  "Official extensions": "官方扩展",
  "Install them on the machine that runs Octos, then refresh this page.":
    "在运行 Octos 的机器上安装，然后刷新本页。",
  Installed: "已安装",
  "Browser automation, web fetch and web search.":
    "浏览器自动化、网页抓取和网络搜索。",
  "Create and read Word, Excel and PowerPoint files.":
    "创建和读取 Word、Excel、PowerPoint 文件。",
  "Text to speech and speech to text.": "文字转语音和语音转文字。",
  "Talk to Octos from Telegram, Discord, Feishu, WeCom or Matrix. Runs as its own bridge, not as a connector.":
    "通过 Telegram、Discord、飞书、企业微信或 Matrix 与 Octos 对话。它作为独立桥接程序运行，不是连接器。",
  Notebook: "知识库",
  Sources: "来源",
  Notes: "笔记",
  "Open Notebook sources and grounding": "打开知识库来源与严格溯源",
  "Cited passage": "引用原文",
  "p. {page}": "第 {page} 页",
  "line {line}": "第 {line} 行",
  "Page {page}": "第 {page} 页",
  "Lines {start}-{end}": "第 {start}-{end} 行",
  "Open citation {index}: {title}": "查看引用 {index}：{title}",
  "Notebook grounding": "知识库溯源",
  "Grounding mode": "溯源模式",
  "Sources only": "仅基于来源",
  "Sources + tools": "来源 + 工具",
  Standard: "标准",
  "{selected} of {total} sources active": "已启用 {selected}/{total} 个来源",
  "Notes ({count})": "笔记（{count}）",
  Citations: "引用",
  "Citation verification": "引用核验",
  "Upload notebook sources": "上传知识库来源",
  "Upload files": "上传文件",
  "Paste text": "粘贴文本",
  "Add URL": "添加网址",
  "Read-only access: you can search and verify sources.":
    "只读权限：你可以检索并核验来源。",
  "Source title (optional)": "来源标题（可选）",
  "Paste document or notes to index…": "粘贴文档或笔记以建立索引…",
  "Add source": "添加来源",
  "Fetch & index": "抓取并索引",
  "Search indexed passages…": "搜索已索引片段…",
  Search: "搜索",
  "Passage search results": "片段搜索结果",
  "{count} matching passages": "找到 {count} 条匹配片段",
  "Sources ({count})": "来源（{count}）",
  "Deselect all": "取消全选",
  "Select all": "全选",
  "Loading sources…": "正在加载来源…",
  "Drop PDF, Markdown, CSV, or text files here, or paste notes and URLs to ground answers with clickable citations.":
    "拖入 PDF、Markdown、CSV 或文本文件，或粘贴笔记与网址，即可基于来源生成可点击引用的回答。",
  "{pages} pages · {words} words": "{pages} 页 · {words} 词",
  "{chunks} chunks · {words} words": "{chunks} 个片段 · {words} 词",
  "New note": "新建笔记",
  "Note title": "笔记标题",
  "Write Markdown notes…": "编写 Markdown 笔记…",
  "Save note": "保存笔记",
  "Save as new note": "另存为新笔记",
  "This note changed or was deleted. Your draft is still here.":
    "原笔记已被修改或删除，当前草稿已保留。",
  "Save grounded answers from the conversation or write research notes here, then promote any note into a searchable source.":
    "将带引用的回答存为笔记，或在此记录研究笔记，并可随时转为可检索来源。",
  "In sources": "已转为来源",
  "Promote to source": "转为来源",
  "Save to notes": "存为笔记",
  "Saved answer": "保存的回答",
  "Use a custom OASP endpoint": "使用自定义 OASP 地址",
  "Custom OASP endpoint URL": "自定义 OASP 服务地址",
  "Base URL must use http, https, ws, wss, or unix.":
    "基础地址必须使用 http、https、ws、wss 或 unix 协议。",
  OASP: "OASP",
  "Stateful Agent Serving Protocol (ws://, wss://, unix://)":
    "有状态智能体推理协议（ws://、wss://、unix://）",
  "OASP (WebSocket / Unix socket)": "OASP（WebSocket / Unix 套接字）",
  "Enter an OASP ws(s)://, http(s)://, or unix:// endpoint without credentials or query parameters.":
    "请输入不含凭据或查询参数的 OASP ws(s)://、http(s):// 或 unix:// 地址。",
  "OASP transport presets": "OASP 传输预设",
  "Local WS": "本地 WS",
  "TLS WSS": "加密 WSS",
  "Unix Socket": "Unix 套接字",
  "Connect to a stateful OASP server over WebSocket (ws://, wss://), Unix socket (unix:///path/to/oasp.sock), or HTTP(S).":
    "通过 WebSocket（ws://、wss://）、Unix 套接字（unix:///path/to/oasp.sock）或 HTTP(S) 连接有状态 OASP 服务。",
  "OASP endpoint guidance": "OASP 接入说明",
  "OASP stateful serving guidance": "OASP 有状态推理说明",
  "Open Agent Serving Protocol": "开放智能体服务协议",
  "Supports ws://, wss://, unix:///path/to/oasp.sock, or http(s):// endpoints.":
    "支持 ws://、wss://、unix:///path/to/oasp.sock 或 http(s):// 服务地址。",
  Transports: "传输协议",
  "ws:// · wss:// · unix:// · http(s)://":
    "ws:// · wss:// · unix:// · http(s)://",
  "Session reuse": "会话复用",
  "Stateful KV-context continuation (ctx_id)": "有状态 KV 上下文延续（ctx_id）",
  Authentication: "身份认证",
  "Optional bearer token (keyless local or TLS gateway)":
    "可选 Bearer 令牌（本地免密或 TLS 网关鉴权）",
  "Notebook privacy": "知识库隐私",
  "Recommended local route for Confidential / Restricted sources":
    "机密或受限来源推荐走本地 / OASP 线路",
  "Collapse sources rail": "收起来源栏",
  "Searching passages…": "正在搜索片段…",
  "{name} appears to be a scanned PDF": "{name} 可能是扫描版 PDF",
  "No embedded text layer was found. Run in-browser OCR to index pages with citations.":
    "未检测到内嵌文字层，可在浏览器中运行 OCR 提取页面文本并支持引用。",
  "Run OCR (browser)": "运行浏览器 OCR",
  "Workspace file": "工作区文件",
  "Default sensitivity": "默认密级",
  Unclassified: "未分级",
  Public: "公开",
  Internal: "内部",
  Confidential: "机密",
  Restricted: "受限",
  "Sensitivity: {level}": "密级：{level}",
  "Source URL": "来源网址",
  "Workspace file path": "工作区文件路径",
  "docs/architecture.md": "docs/architecture.md",
  "Index file": "索引文件",
  "Search scope": "搜索范围",
  "All sources": "全部来源",
  "Active only": "仅已启用来源",
  'No passages matched "{query}".': "未找到匹配“{query}”的片段。",
  "Drop PDF, DOCX, PPTX, XLSX, Markdown, CSV, or text files here, or paste notes and URLs to ground answers with clickable citations.":
    "拖入 PDF、DOCX、PPTX、XLSX、Markdown、CSV 或文本文件，或粘贴笔记与网址，即可基于来源生成可点击引用的回答。",
  "Include {name} in grounding": "将 {name} 纳入溯源",
  "Indexing…": "正在建立索引…",
  "Indexing failed": "索引失败",
  "Local / OASP route": "本地 / OASP 线路",
  "Cloud route: {provider}": "云端线路：{provider}",
  External: "外部",
  Studio: "工作室",
  "No active sources — add or select a source, or switch to Standard.":
    "当前未启用任何来源——请添加或勾选来源，或切换为标准模式。",
  "Add sources": "添加来源",
  "Switch to Standard": "切换为标准模式",
  "Remove skills": "移除技能",
  "Switch to Sources + tools": "切换为来源 + 工具",
  "Sources only disables tools and skills ({skills} cannot load). Switch to Sources + tools or Standard to run this skill.":
    "仅基于来源模式已禁用工具与技能（{skills} 无法加载）。请切换为「来源 + 工具」或「标准模式」以运行该技能。",
  "Read-only permission disables writing files and skill workflows. Switch permission to Sandbox or Full to save reports or PPTX files.":
    "只读权限已禁用文件写入与技能工作流。如需保存报告或 PPTX 文件，请将权限切换为沙箱或完全访问。",
  "{level} sources are active on an external cloud route. Use a local/OASP route or deselect sensitive sources.":
    "已启用“{level}”级别来源，但当前处于外部云端线路。建议切换本地 / OASP 线路或取消勾选敏感来源。",
  "{level} sources are active — external tools or open generation may expose source context.":
    "已启用“{level}”级别来源，开启外部工具或标准模式可能会暴露来源上下文。",
  "Switch to Sources only": "切回仅基于来源",
  "Deselect sensitive sources": "取消勾选敏感来源",
  "Saved note {title}": "已保存笔记：{title}",
  "Copied note Markdown": "已复制笔记 Markdown",
  "Promoted {count} note(s) to sources": "已将 {count} 条笔记转为来源",
  "Selected notes actions": "已选笔记操作",
  "Synthesize {count} notes": "综合 {count} 条笔记",
  "Promote selected": "批量转为来源",
  "Editor mode": "编辑模式",
  "Nothing to preview yet.": "暂无可预览内容。",
  "Discard unsaved changes?": "放弃未保存更改？",
  "Select note {title}": "选择笔记：{title}",
  "Inspect promoted source": "查看已转化的来源",
  "Out of sync": "待同步",
  "Show less": "收起",
  "Export .md": "导出 .md",
  "Synced {title} to sources": "已将 {title} 同步至来源",
  "Re-sync source": "重新同步来源",
  "Synced in sources": "已同步至来源",
  "Notebook guide": "知识库概览",
  "Add sources to ground this notebook": "添加来源，开启可溯源知识库",
  "Upload PDF, DOCX, PPTX, XLSX, Markdown, CSV, or paste notes and URLs. In Sources-only mode, every claim is grounded exclusively in your selected sources with clickable [1] citations.":
    "上传 PDF、DOCX、PPTX、XLSX、Markdown、CSV，或粘贴笔记与网址。在“仅基于来源”模式下，每条结论均严格依据已选来源并附可点击的 [1] 引用。",
  "Upload sources": "上传来源",
  "Fail-closed grounding: no shell, workspace, or web tools run in Sources-only mode.":
    "默认封闭溯源：在“仅基于来源”模式下不会执行终端、工作区或外部网络工具。",
  "{pages} pages": "{pages} 页",
  "{words} words": "{words} 词",
  "Quick Studio": "快速生成产物",
  "Suggested grounded questions": "推荐溯源问题",
  "Line {line}": "第 {line} 行",
  "Click to verify in source": "点击核验原文出处",
  "Studio outputs": "工作室产物",
  "Select at least one source to generate citation-backed deliverables.":
    "请至少勾选一个来源，以生成带引用溯源的结构化文档。",
  "Generate structured deliverables grounded strictly in {count} active source(s).":
    "严格基于当前已启用的 {count} 个来源生成结构化产物。",
  "Studio deliverables": "工作室产物类型",
  "Add or select at least one source first": "请先添加或勾选至少一个来源",
  "Generating grounded deliverable…": "正在基于来源生成产物…",
  "Saved deliverables ({count})": "已保存产物（{count}）",
  "Generated deliverables saved from the conversation appear here with verified citations, Markdown export, and one-click promotion back into Sources.":
    "从对话保存的产物会集中展示在此，支持点击引用核验、导出 Markdown，以及一键回灌为新来源。",
  Collapse: "收起",
  Read: "阅读",
  "Briefing Doc": "高管简报",
  "Executive summary, core themes, cited proof points, and open risks":
    "核心摘要、主题提炼、引用论据与待决风险",
  "Study Guide": "学习指南",
  "Key concepts, glossary table, and review Q&A with citations":
    "核心概念、术语表及带引用的复习问答",
  FAQ: "常见问题",
  "Top stakeholder questions answered directly from your sources":
    "基于来源直接回答干系人最关心的核心问题",
  Timeline: "时间线",
  "Chronological milestones, owners, and impact with citations":
    "按时间梳理里程碑、责任方与影响（附引用）",
  "Comparison Matrix": "对比矩阵",
  "Cross-source table highlighting consensus, deltas, and contradictions":
    "跨来源对比表，突出共识、差异与冲突点",
  "Executive Deck Outline": "演示文稿大纲",
  "Slide-by-slide narrative with talking points and proof points":
    "逐页叙事结构、核心要点与引用支撑",
  "Deck Outline": "演示文稿大纲",
  "Loading source context…": "正在加载来源上下文…",
  "Surrounding source context": "原文上下文",
  "Navigate citations": "切换引用",
  "Previous citation": "上一条引用",
  "Next citation": "下一条引用",
  "Expand reader": "放大阅读",
  "Source inspector": "来源详情",
  "{pages} pages · {chunks} chunks · {words} words":
    "{pages} 页 · {chunks} 个片段 · {words} 词",
  "Source title": "来源标题",
  "Sensitivity classification": "敏感密级",
  "Indexed passages ({count})": "已索引片段（{count}）",
  Previous: "上一页",
  Next: "下一页",
  "Loading indexed passages…": "正在加载已索引片段…",
  "No indexed passages available.": "暂无已索引片段。",
  "Passage {n}": "片段 {n}",
  "Add {name} to Notebook sources": "将 {name} 添加到知识库来源",
  "Saved to notes ✓": "已存为笔记 ✓",
  "Exit Notebook workspace": "退出知识库工作区",
  "Open Notebook workspace": "打开知识库工作区",
  "Ask a grounded question about your sources…":
    "基于已选来源提问（附带可核验引用）…",
  Fit: "适宽",
  Guide: "指南",
  "Confidential+": "机密及以上",
  "Filter by sensitivity": "按密级筛选",
  "1 page · {words} words": "1 页 · {words} 词",
  "1 chunk · {words} words": "1 个片段 · {words} 词",
  "Octos Skill workflows": "Octos 技能工作流",
  "Editable PPTX Deck": "可编辑 PPTX 演示稿",
  "Use installed pptx / office skill to generate a real editable .pptx presentation":
    "调用已安装的 pptx / office 技能生成真正可编辑的 .pptx 文件",
  "Deep Research": "深度调研",
  "What should I research and deliver? Try “Investigate solar power and make a 6-slide PPTX with sources.”":
    "输入主题和交付要求，如“调研太阳能发电，做成 6 页带出处的 PPTX”",
  "Research the web and any selected sources. Ask for a report or an editable PPTX.":
    "结合网页与已选资料调研，可直接要求生成报告或可编辑的 PPTX。",
  "Combine notebook sources with multi-round web deep-research & citations":
    "结合笔记本资料与多轮深度网页调研，生成双源引用报告",
  "Financial Analysis & Model": "财务分析与估值模型",
  "Run statements, variance bridges, cash forecasts, and DCF valuation via financial-analysis skill":
    "调用 financial-analysis 技能完成财报核对、预算差异、现金流预测与 DCF 估值",
  "Runs in Sources + tools mode — deselect Confidential/Restricted sources before running external web research.":
    "将在「来源 + 工具」模式下运行；执行外部网页调研前请先取消勾选机密/绝密来源。",
  "Switch to Chinese": "切换到中文",
  "Switch to English": "切换到英文",
  "Switch to light mode": "切换到浅色模式",
  "Switch to dark mode": "切换到深色模式",
  "Voice input": "语音输入",
  "Voice input (ASR)": "语音输入（ASR 转写）",
  "Stop & transcribe": "停止并转写",
  "Stop recording and transcribe": "停止录音并转写",
  "Audio clip": "导入语音",
  "Transcribe audio clip": "上传音频文件转写",
  "Transcribe an audio file into the prompt": "上传音频文件并转写到输入框",
  "Voice transcription failed": "语音转写失败",
  "Browser microphone recording is unavailable; upload an audio clip instead.":
    "当前浏览器无法调用麦克风录音，请改用上传音频片段。",
  "Audio Overview": "音频播客概览",
  "Audio Overview & Voice Clone": "音频播客与音色克隆",
  "Two-host NotebookLM podcast · Qwen3-TTS voice cloning":
    "双人 NotebookLM 风格播客 · 支持 Qwen3-TTS 音色克隆",
  "Clone voice": "克隆音色",
  "Close clone": "收起克隆",
  "Host A": "主持人 A",
  "Host B": "主持人 B",
  "Voice name (e.g. Executive Host)": "音色名称（如：高管主播）",
  "Voice language": "音色语种",
  Chinese: "中文",
  "Record 5–15s": "录制 5–15 秒",
  "Stop sample": "停止录制",
  "Upload clip": "上传音频样音",
  "Upload voice reference clip": "上传声音克隆参考音频",
  "Register voice": "注册克隆音色",
  "Cloning…": "正在克隆…",
  "Voice cloning failed": "音色克隆失败",
  "Delete voice {name}": "删除音色 {name}",
  "Failed to remove voice": "删除音色失败",
  "Generate podcast": "合成双人播客",
  "Synthesizing MP3…": "正在合成 MP3…",
  "AI full episode": "AI 深度播客",
  "Ask Octos to write a deep cited dialogue script and generate a full podcast via podcast-voice skill":
    "调用 podcast-voice 技能基于来源撰写带引用的双人播客脚本并生成音频",
  Script: "编辑脚本",
  "Hide script": "收起脚本",
  "Podcast dialogue script": "播客对话脚本",
  "Host A: Opening line...\nHost B: Response grounded in sources...":
    "Host A: 开场白...\nHost B: 结合资料的回应...",
  Transcript: "逐字稿",
  "Hide transcript": "收起逐字稿",
  "Notebook Audio Overview": "笔记本音频概览",
  "Select at least one source or enter a dialogue script first.":
    "请先勾选至少一份来源，或输入播客对话脚本。",
  "Dialogue script has no speakable lines.": "对话脚本没有可朗读的台词。",
  "Podcast synthesis failed": "播客合成失败",
  "Server connection is not ready": "服务端连接尚未就绪",
  "Connect OCTOS_TTS_URL to enable instant two-host audio & voice cloning.":
    "配置 OCTOS_TTS_URL 后即可开启双人播客合成与音色克隆。",
  Listen: "听播客",
  "AI Podcast Episode": "AI 深度播客",
  "Read podcast-voice skill to script a grounded two-host episode and render MP3":
    "调用 podcast-voice 技能基于资料撰写双人脚本并合成 MP3",
  "Create an editable PowerPoint with the pptx skill and Office tools":
    "使用 pptx 技能和 Office 工具生成可编辑的演示稿",
  "Editorial report": "专题报告排版",
  "Lay out selected sources as a print PDF and an editable DesignCraft file":
    "将所选资料排版为印刷 PDF 和可编辑的 DesignCraft 文档",
  "Work with a PDF": "处理 PDF",
  "Name a workspace PDF and choose pages to read, extract or rearrange":
    "指定工作区的 PDF，按页阅读、提取或重排",
  "Interactive Website & Publish": "交互网页与发布",
  "Build a cited interactive HTML microsite ready to preview or publish":
    "构建带可点击引用的响应式交互 HTML 网站并支持一键发布",
  "Choose a topic and ask for a cited report or an editable PPTX":
    "输入调研主题，指定带出处的报告或可编辑的 PPTX",
  "Search notebook sources": "检索笔记本来源",
  "Search sources for {target}": "在来源中检索 {target}",
  "Run workflow": "执行工作流",
  "Run workflow {target}": "执行工作流 {target}",
  Retrieving: "检索",
  Searching: "搜索",
  "Reading file": "读文件",
  Reading: "阅读",
  Delivering: "交付",
  Writing: "写入",
  Editing: "编辑",
  Synthesizing: "综合",
  "1 result": "1 条结果",
  "{count} results": "{count} 条结果",
  "1 passage": "1 个片段",
  "{count} passages": "{count} 个片段",
  "{count} lines": "{count} 行",
  "1 match": "1 处匹配",
  "{count} matches": "{count} 处匹配",
  Delivered: "已交付",
  Updated: "已更新",
  "Exit {code}": "退出码 {code}",
  "Searching for {target}": "正在搜索 {target}",
  "Retrieving {target}": "正在检索 {target}",
  "Retrieving from sources": "正在检索资料来源",
  "Reading {target}": "正在阅读 {target}",
  "Reading source": "正在阅读资料",
  "Working on {target}": "正在处理 {target}",
  "Running step": "正在执行步骤",
  "Running workflow {target}": "正在运行工作流 {target}",
  "Running workflow": "正在运行工作流",
  "Running {target}": "正在运行 {target}",
  "Searching across {count} queries": "正在并行搜索 {count} 组关键词",
  "Reading {count} sources in parallel": "正在并行阅读 {count} 份来源",
  "Retrieving from {count} queries": "正在并行检索 {count} 组来源",
  "Running {count} actions": "正在并行执行 {count} 项操作",
  "Running {count} steps in parallel": "正在并行执行 {count} 个步骤",
  "Waiting for the model’s response": "正在等待模型回复",
  "Report · {collected} collected · {cited} cited":
    "报告收集 {collected} 条 · 引用 {cited} 条",
  "1 link found": "发现 1 个链接",
  "{count} links found": "发现 {count} 个链接",
  "{minutes}m {seconds}s": "{minutes} 分 {seconds} 秒",
  "1 source": "1 份来源",
  "{count} sources": "{count} 份来源",
  "1 file": "1 个文件",
  "{count} files": "{count} 个文件",
  "1 step": "1 步",
  "{count} steps": "{count} 步",
  "Turn activity": "本轮执行动态",
  "Hide steps": "收起步骤",
  Details: "详情",
  "Active steps": "执行中的步骤",
  "+{count} earlier steps": "+{count} 个更早步骤",
  "Discovered sources": "已发现的来源",
  "+{count} more": "+{count} 更多",
  "Source preview": "来源预览",
  "Read & verified": "已深读核验",
  "Reading now": "正在阅读",
  "Found in search": "搜索命中",
  "Open source": "打开原文",
  "Inspect step": "查看该步骤详情",
  "KV hit {percent}% · {tokens}": "KV 命中 {percent}% · {tokens}",
  "KV cache {tokens}": "KV 缓存 {tokens}",
  "Anchor {id}": "锚点 {id}",
  "{count} anchors": "{count} 个锚点",
  "OASP context cache": "OASP 上下文缓存",
  "Context window": "上下文窗口",
  "Last output limit": "上次输出上限",
  "Cache details are unavailable for this session.":
    "当前会话暂时没有可用的缓存信息。",
  "Loading cache details…": "正在加载缓存信息…",
  "OASP reuses earlier context so the model can process less text on the next turn.":
    "OASP 会复用已有上下文，减少模型下一轮需要重新处理的内容。",
  "Last request reuse": "最近一次请求复用率",
  "Last turn reuse": "上一轮上下文复用率",
  "{count} tokens reused": "已复用 {count} 个词元",
  "Server checkpoints": "服务器缓存点",
  "Cache checkpoints": "缓存点",
  "Cache details and actions": "缓存详情与操作",
  "This list includes checkpoints from other sessions on this server.":
    "列表可能包含同一服务器上其他会话的缓存点。",
  "Cache actions are available after this turn finishes.":
    "本轮结束后可操作缓存。",
  "No cache checkpoints yet.": "暂无缓存点。",
  "Latest anchor": "最近复用锚点",
  "Prefetch L1": "预热 L1",
  "Prefetching…": "预热中…",
  "Fork branch": "按锚点分叉",
  "Forking…": "分叉中…",
  "Drop anchor": "释放锚点",
  "Dropping…": "释放中…",
  "Show all {count} anchors": "展开全部 {count} 个锚点",
  "Show top {shown} of {total} anchors":
    "展开前 {shown} 个（共 {total} 个锚点）",
  "Show fewer anchors": "收起锚点列表",
  "Promoted {id} to L1 HBM.": "已将锚点 {id} 预热至 L1 显存。",
  "Promoted {id} to L1 HBM ({tokens} tokens · {seconds}s).":
    "已将锚点 {id} 预热至 L1 显存（{tokens} tokens · {seconds}s）。",
  "{id} is already resident in L1 HBM.": "锚点 {id} 已常驻 L1 显存。",
  "Dropped anchor {id}.": "已释放锚点 {id}。",
  "Forked session from {id}.": "已从锚点 {id} 创建分支会话。",
  "Auto-detected": "自动识别",
  "Immutable prefix": "固定前缀",
  "Branch point": "分支点",
  "Tool turn": "工具调用",
  "Reasoning cut": "思考断点",
  "Turn end": "本轮结束",
  Ephemeral: "临时草稿",
  "OASP anchor request failed": "OASP 锚点请求失败",
  "{words} characters": "{words} 字",
  "Live thought stream": "实时思考动态",
  "Thinking milestones": "思考脉络",
  "Use follow-up suggestion": "采纳追问建议",
  "Video Studio": "视频工坊",
  Voice: "语音通话",
  "Voice Call": "实时语音通话",
  Podcast: "播客",
  "Podcast Studio": "播客工作室",
  "Loading Podcast Studio…": "正在加载播客工作室…",
  "Connect to a server with Qwen3-TTS podcast synthesis enabled.":
    "连接已启用 Qwen3-TTS 播客合成的服务器即可使用播客工作室。",
  "Open in Studio": "进 Studio 创作",
  "More Studio": "更多 Studio",
  "Drafting script…": "AI 起草脚本中…",
  "AI draft script": "AI 起草脚本",
  "Select a source, save a note, or enter a dialogue script first.":
    "请先选择来源、保存笔记，或输入对话脚本。",
  "Failed to draft script": "AI 起草脚本失败",
  "Loading Video Studio…": "正在加载视频工坊…",
  "Connect to a server with MiniMax-H3 video generation enabled.":
    "连接已启用 MiniMax-H3 视频生成的服务器即可使用视频工坊。",
  "Failed to load video gallery": "加载视频库失败",
  "Failed to load video file": "加载视频文件失败",
  "Exit full screen": "退出全屏",
  "Full width": "铺满宽度",
  "Reading width": "阅读宽度",
  "Removed unverified citation references that did not match retrieved passages.":
    "已移除无法对应到已检索来源片段的未验证引用编号。",
  "Strict Sources-only reply contained no verified inline citations.":
    "严格「仅基于来源」模式下的回复未包含可验证的行内引用。",
  "No notebook sources are currently selected. Add or select at least one source in the Sources panel to ask grounded questions in Sources-only mode.":
    "当前未选择任何知识库来源。请在「来源」面板添加或勾选至少一个来源，再使用「仅基于来源」模式提问。",
  "Model reasoning stalled. Continuing this turn with reasoning disabled.":
    "模型推理阶段停滞，已临时关闭深度思考并继续完成本轮回答。",
  "Sidebar sections": "侧栏切换",
  Flowchart: "流程图",
  "Sequence diagram": "时序图",
  "State diagram": "状态图",
  "Class diagram": "类图",
  "ER diagram": "ER 图",
  Chart: "图表",
  Diagram: "图表",
  "Showing source (diagram unavailable)": "无法渲染图表，已显示源码",
  "Download SVG": "下载 SVG",
  "Reset zoom": "重置缩放",
  "Copy reply": "复制回复",
  "Saved to notes": "已存为笔记",
  "Export…": "导出…",
  "Deliver results to IM": "完成后推送到 IM",
  "Do not send to IM": "不推送到 IM",
  "Target chat ID": "目标会话 ID",
  "Latest active chat": "默认最近活跃会话",
  "IM delivery: {target}": "IM 推送：{target}",
  "{count} formulas": "{count} 个公式",
  "Copy Markdown": "复制 Markdown",
  "This spreadsheet couldn't be previewed. Download it to open it in another app.":
    "无法预览此电子表格。请下载后使用其他应用打开。",
  "This preview stops at 100,000 rows or 200 columns, so the file has more than is shown. Download it for all of it.":
    "此预览最多显示 100,000 行或 200 列，文件其余内容未完全展示。请下载查看全部内容。",
  "Page view": "页面视图",
  "Text view": "文本视图",
  "Word document page {page}": "Word 文档第 {page} 页",
  "Connected tools (MCP)": "已连接工具插件（MCP）",
  "Tool servers connected to Octos; click any row to inspect its tools.":
    "已接入 Octos 的 MCP 工具服务，点击任意一项可展开查看包含的工具。",
  "All skills below are active automatically in chat; click any row to view full details.":
    "以下技能已在对话中自动生效，点击任意一项可展开查看完整说明。",
  "All skills below are active automatically in chat; click any row to inspect SKILL.md content or manage.":
    "以下技能已在对话中自动生效，支持按功能分组/筛选，点击任意一项可查看 SKILL.md 原文或移除。",
  Robotics: "机器人",
  "Dora, ROS 2, ARP SDK, mobile bases & robot arms":
    "Dora、ROS 2、ARP SDK、移动底盘与机械臂控制",
  "Office & Docs": "办公文档",
  "Documents, spreadsheets, PDFs, slides & editorial layout":
    "Word 文档、表格、PDF、PPT 演示与杂志排版",
  "Media & Creative": "影音与视觉",
  "Video, audio, motion graphics, UI/raster/vector design":
    "视频剪辑、音频制作、动效渲染与 UI/图像/矢量设计",
  "Apps & Services": "协作与服务",
  "Feishu/Lark, WeCom, WeChat MP, Google Workspace & SaaS":
    "飞书/Lark、企业微信、微信公众号、Google Workspace 与外部服务",
  "Web & Research": "搜索与研究",
  "Deep research, web crawling & search workflows":
    "深度研究、网页递归抓取与多引擎检索",
  "Dev & Frontend": "研发与前端",
  "GitHub, React/Vercel, CI/CD & engineering playbooks":
    "GitHub 协作、React/Vercel 前端与工程交付工作流",
  "Custom and general-purpose skills": "自定义与通用技能",
  "Filter skills by feature": "按功能筛选已安装技能",
  "Skill layout": "技能展示方式",
  Grouped: "按功能分组",
  Flat: "平铺",
  "View SKILL.md": "查看 SKILL.md",
  "Hide SKILL.md": "收起 SKILL.md",
  "Copy content": "复制内容",
  "Remove group": "移除整组",
  "Removing group…": "正在移除整组…",
  "Confirm remove ({count})": "确认移除全部（{count}）",
  "Removed {count} skill(s)": "已移除 {count} 个技能",
  "Available to install": "可安装扩展",
  "Manage skills": "管理技能",
  "One-click install official Octos extension bundles (MCP tools + skills) directly from the server.":
    "一键安装或卸载 Octos 官方扩展包（自动编译注册 MCP 工具并安装配套技能）。",
  "Could not load official extensions.": "无法加载官方扩展列表。",
  Bundled: "随包内置",
  "Not installed": "未安装",
  "Fetching fonts…": "正在获取字体包…",
  "Building…": "正在编译安装…",
  "Registering MCP…": "正在注册 MCP…",
  "Installing skills…": "正在安装技能…",
  "Removing…": "正在移除…",
  Install: "安装",
  Reinstall: "重装",
  "Show logs": "查看日志",
  "Hide logs": "隐藏日志",
  "Admin only": "仅管理员可管理",
  "Standalone bridge": "独立桥接",
  "Metasearch (18 engines), deep research workflow, recursive crawl, web fetch & browser (MCP)":
    "18 引擎元搜索、深度研究、递归抓取、网页读取与浏览器（MCP）",
  "GridCraft XLSX, WordCraft DOCX, PdfCraft PDF, DeckCraft PPTX & DesignCraft Editorial (CLI + MCP)":
    "GridCraft 表格、WordCraft 文档、PdfCraft PDF、DeckCraft 演示与排版引擎（CLI + MCP）",
  "FilmCraft video NLE, SoundCraft audio DAW & EffectCraft motion graphics (CLI + MCP)":
    "FilmCraft 视频剪辑、SoundCraft 音频工作站与 EffectCraft 动效引擎（CLI + MCP）",
  "FigCraft UI/UX design, PhotoCraft raster/PSD & VectorCraft SVG authoring (CLI + MCP)":
    "FigCraft 界面设计、PhotoCraft 图像/PSD 与 VectorCraft 矢量创作（CLI + MCP）",
  "OpenAI-compatible & local TTS / STT voice server (MCP)":
    "OpenAI 兼容及本地 TTS / STT 语音服务（MCP）",
  "Standalone IM bridge (Telegram, Discord, Feishu, WeCom, Matrix) over OUP":
    "独立 IM 桥接程序（Telegram、Discord、飞书、企微、Matrix）",
  "Install skill from URL": "从 URL 安装技能",
  "Paste a GitHub repo (owner/repo or URL) or direct SKILL.md URL; multi-skill repos (skills/*/SKILL.md) are installed automatically.":
    "粘贴 GitHub 仓库（owner/repo 或链接）或 SKILL.md 直链；多技能仓库（skills/*/SKILL.md）会自动批量导入。",
  "owner/repo, GitHub URL, or SKILL.md URL":
    "owner/repo、GitHub 链接或 SKILL.md 直链",
  "Installing…": "安装中…",
  "Installed {count} skill(s): {names}": "已安装 {count} 个技能：{names}",
  "None / OAuth sign-in": "无 / OAuth 弹窗登录",
  "Bearer token / PAT": "Bearer Token / 访问令牌（PAT）",
  "Custom header": "自定义请求头",
  "Use for public endpoints or services that sign in with OAuth after saving.":
    "适用于公开服务，或保存后通过 OAuth 弹窗授权登录的服务。",
  "Leave blank to keep existing credentials.": "留空则保留当前已保存凭证。",
  "Stored encrypted on the Octos server.": "将以加密形式存储在 Octos 服务端。",
  "Bearer token": "Bearer Token",
  "Header name": "请求头名称",
  "Header value": "请求头值",
  "Clear saved credentials": "清除已保存的认证凭证",
  "Enter a Bearer token or switch authentication to None.":
    "请输入 Bearer Token，或将身份认证切换为「无 / OAuth 弹窗登录」。",
  "Enter a valid HTTP header name (letters, digits, hyphens).":
    "请输入合法的 HTTP 请求头名称（仅限字母、数字和连字符）。",
  "Enter a value for the custom header.": "请输入自定义请求头的值。",
  "1-click sign-in ready (managed)": "托管一键授权已就绪",
  "1-click device sign-in ready": "设备码一键登录已就绪",
  "Shared {provider} credentials ready": "共享 {provider} 凭证已就绪（一键授权）",
  "Server OAuth credentials ready": "服务端 OAuth 凭证已就绪",
  "Saved OAuth client ready": "已保存 OAuth 客户端（一键授权）",
  "Enter the verification code below in the sign-in window. This page updates automatically.":
    "请在弹出的登录页面输入下方验证码，确认后本页会自动更新。",
  "Client ID or paste GCP client_secret_*.json":
    "填写 Client ID，或直接粘贴 GCP client_secret_*.json 内容",
  "Parsed Google OAuth JSON — credentials will be shared across all Google Workspace connectors.":
    "已自动解析 Google OAuth JSON，授权凭证将自动共享给全部 Google Workspace 连接器。",
  "Verification code": "授权验证码",
  "Waiting for sign-in confirmation…": "等待在浏览器中完成授权确认…",
  "Open verification page": "打开验证页面",
  Apps: "应用",
  "Search apps": "搜索应用",
  "Octo Apps": "Octo 应用",
  "Ready-to-use proactive assistants powered by your plugins and IM channels.":
    "基于已连接插件与 IM 通道的开箱即用主动助理，填 1 个参数即可一键开启。",
};

export default catalog;
