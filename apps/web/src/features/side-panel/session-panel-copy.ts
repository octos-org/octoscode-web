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
    Instructions: "说明",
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
