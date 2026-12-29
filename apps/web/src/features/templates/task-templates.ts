import type { UiLanguage } from "../preferences/model.ts";

/**
 * Starter templates for an empty Session ("填入示例"). Keep the public ID
 * index in public-template-ids.ts in sync when adding or removing entries.
 *
 * A template only fills the composer. The user edits the bracketed parts and
 * sends it themselves. `access` is the least permission the work needs; the
 * home offers a one-click switch when the Session has less, and never raises
 * permission on its own. The model stays a Profile setting (there is no
 * Session-scoped model choice in Core yet, octos#2148).
 *
 * `example` is an illustrative excerpt of a typical result, shown as such. It
 * is not read from the server.
 */
export type TaskTemplateCategory = "code" | "office" | "general";
/** `draft`: the answer is written in the conversation; no file, no SET. */
export type TaskTemplateAccess = "read" | "write" | "draft";

interface TaskTemplateCopy {
  title: string;
  summary: string;
  materials: string;
  prompt: string;
  example: string;
}

export interface TaskTemplate {
  id: string;
  category: TaskTemplateCategory;
  output?: "research" | "slides" | "site";
  access: TaskTemplateAccess;
  network: "none" | "ask" | "sources";
  copy: Readonly<Record<UiLanguage, TaskTemplateCopy>>;
}

const SPACE_TEMPLATES = [
  {
    id: "research-report",
    output: "research",
    category: "general",
    access: "write",
    network: "ask",
    copy: {
      en: {
        title: "Research report",
        summary: "A cited Markdown report with a short summary.",
        materials:
          "Describe a research question and the scope of the evidence you need.",
        prompt:
          "Use the deep-research skill.\nResearch [topic or decision] for [audience]. Compare reliable sources, cite each major claim, and explain uncertainty. Save one Markdown report in a dedicated research folder. Summarize the findings and link to the report.",
        example:
          "Research report.md\nSummary · Key findings · Limitations · References",
      },
      zh: {
        title: "调研报告",
        summary: "生成带引用的 Markdown 报告和简短摘要。",
        materials: "说明你关心的问题和调研范围。",
        prompt:
          "使用 deep-research 技能。\n围绕【调研主题或待决策的问题】，为【目标读者】开展深度调研。对比可靠来源，为关键观点标注出处，说明尚不确定的部分。在独立调研目录中保存一份 Markdown 报告，回复时概括结论并附报告链接。",
        example: "调研报告.md\n摘要 · 关键发现 · 局限 · 参考资料",
      },
    },
  },
  {
    id: "presentation-deck",
    output: "slides",
    category: "office",
    access: "write",
    network: "none",
    copy: {
      en: {
        title: "Presentation",
        summary: "Build an editable PowerPoint deck from your material.",
        materials:
          "Give a topic, audience, slide count and your report or other source material.",
        prompt:
          "Use the pptx skill.\nCreate an editable PowerPoint deck on [topic] for [audience], with [slide count] slides. Use [report or material] as the source. Include citations where relevant and check the rendered slides. Deliver the .pptx file.",
        example:
          "Presentation.pptx\nOpening · Findings · Comparison · Next steps",
      },
      zh: {
        title: "演示文稿",
        summary: "根据已有资料制作可编辑的 PowerPoint 演示文稿。",
        materials: "提供主题、听众、页数和用作依据的报告或资料。",
        prompt:
          "使用 pptx 技能。\n以【已有报告或资料】为依据，围绕【演示主题】为【目标听众】制作【页数】页可编辑 PowerPoint。在需要处标注来源，检查渲染后的每页排版，交付 .pptx 文件。",
        example: "演示文稿.pptx\n开场 · 核心发现 · 对比 · 下一步",
      },
    },
  },
  {
    id: "single-page-site",
    output: "site",
    category: "code",
    access: "write",
    network: "none",
    copy: {
      en: {
        title: "Website",
        summary: "A responsive HTML site you can preview in Space.",
        materials:
          "Describe the purpose and give any text, images or other material to include.",
        prompt:
          "Build a responsive, accessible site about [topic] for [audience] using [provided material]. Save it as a self-contained index.html in a new folder under site. Check desktop and mobile layout. Return the file for preview without publishing it.",
        example:
          "site/project/index.html\nIntroduction · Highlights · Resources",
      },
      zh: {
        title: "网站",
        summary: "制作可在空间内预览的自适应 HTML 网站。",
        materials: "说明网站用途，提供希望使用的文字、图片或其他资料。",
        prompt:
          "根据【已提供的资料】，围绕【网站主题】为【目标受众】制作适配手机和桌面的无障碍网站。在 site 下的新目录内保存独立可用的 index.html。检查排版，返回文件供预览，不要对外发布。",
        example: "site/project/index.html\n简介 · 亮点 · 资料",
      },
    },
  },
] as const satisfies readonly TaskTemplate[];

export const TASK_TEMPLATES = [
  {
    id: "explain-repository",
    category: "code",
    access: "read",
    network: "none",
    copy: {
      en: {
        materials:
          "Open the repository with its README, source and configuration. You can name a module to focus on.",
        title: "Understand this repository",
        summary: "A guided tour: purpose, structure, how to run it.",
        prompt:
          "Read through this repository and give me a guided tour, focusing on [the part you want to understand, or leave blank]:\n1. What it does and the main technologies.\n2. The directory layout and what each key module is responsible for.\n3. How to run it locally and run the tests, as the README or config says.\n4. The five files a newcomer should read first.\nRead only: don't run commands, edit files, install dependencies or use the network. Say what you have not verified.",
        example:
          "Purpose: browser workspace for coding agents\nStack: React 19 · Vite · TypeScript\nRead first: src/app/App.tsx, packages/client/…",
      },
      zh: {
        materials:
          "打开含 README、源码和配置文件的仓库。可以指定想了解的模块。",
        title: "读懂这个仓库",
        summary: "一份导览：做什么、怎么组织、怎么跑起来。",
        prompt:
          "通读这个仓库，给我一份导览，重点关注【想深入了解的部分，可以留空】：\n1. 它是做什么的，主要用到哪些技术；\n2. 目录结构和关键模块，各自负责什么；\n3. 按 README 或配置里写明的方式，怎么在本地跑起来、怎么跑测试；\n4. 新人最该先读的 5 个文件。\n只读不改：不执行命令、不改文件、不安装依赖、不联网；没验证过的内容请标明。",
        example:
          "用途：浏览器里的编程工作台\n技术：React 19 · Vite · TypeScript\n先读：src/app/App.tsx、packages/client/…",
      },
    },
  },
  {
    id: "fix-bug",
    category: "code",
    access: "write",
    network: "ask",
    copy: {
      en: {
        materials:
          "Open the affected project. Bring the steps that trigger the problem, what happened and what you expected.",
        title: "Fix a bug",
        summary: "Find the cause, make the smallest fix, add a test.",
        prompt:
          "Help me fix a bug.\nWhat happens: [what you see]\nHow to trigger it: [steps]\nExpected: [what should happen]\nFind the cause first, make the smallest change that fixes it, and add a test that would catch it again. Don't install dependencies, use the network, commit or push without asking me first. Tell me which files you changed and what you verified.",
        example:
          "Cause: retry() never clears its timer after a timeout\nChanged: src/net/retry.ts (+6 −2), retry.test.ts (+1 case)\nTests: 48 passed",
      },
      zh: {
        materials: "打开出现问题的项目，准备触发步骤、实际现象和预期结果。",
        title: "修一个 bug",
        summary: "先找原因，再做最小修改，补一个测试。",
        prompt:
          "帮我修一个 bug。\n现象：【描述你看到的问题】\n怎么触发：【复现步骤】\n期望：【应该是什么样】\n先找到原因，再做最小的修改，并补一个能防止复发的测试。不要擅自安装依赖、联网、提交或推送，需要时先问我。改完告诉我改了哪些文件、验证了什么。",
        example:
          "原因：retry() 超时后没有清掉计时器\n改动：src/net/retry.ts（+6 −2）、retry.test.ts（+1 个用例）\n测试：48 个通过",
      },
    },
  },
  {
    id: "review-changes",
    category: "code",
    access: "read",
    network: "none",
    copy: {
      en: {
        materials:
          "Open a Git repository with uncommitted changes or recent commits to review.",
        title: "Review recent changes",
        summary: "Issues ranked by severity, with file and line.",
        prompt:
          "Review the recent changes in this repository (uncommitted edits and the last few commits). List problems by severity: likely bugs, edge cases, security risks, readability. Give the file and line for each, and how you would fix it. If there are no problems or no changes to compare, say so; don't invent findings. Review only: don't edit files, install dependencies or use the network.",
        example:
          "High · api/upload.ts:42 no size check on uploads\nMedium · Sidebar.tsx:118 no empty state for an empty list\nLow · two duplicate date formatters",
      },
      zh: {
        materials: "打开有未提交改动或近期提交的 Git 仓库。",
        title: "审一遍最近的改动",
        summary: "按严重程度列问题，写清文件和行号。",
        prompt:
          "审查这个仓库最近的改动（未提交的修改和最近几次提交）。按严重程度列出问题：可能的 bug、边界情况、安全隐患、可读性。每条写清文件和行号，以及建议怎么改。没有问题或没有可比较的改动也请说明，不要编造。只审不改：不改文件、不安装依赖、不联网。",
        example:
          "高 · api/upload.ts:42 上传没有校验文件大小\n中 · Sidebar.tsx:118 列表为空时没有空状态\n低 · 两处重复的日期格式化",
      },
    },
  },
  {
    id: "repository-health",
    category: "code",
    access: "read",
    network: "ask",
    copy: {
      en: {
        materials:
          "Name the module or workflow to check. Its source, configuration and existing tests should be in the project.",
        title: "Check repository health",
        summary: "Find concrete risks and missing tests without changing code.",
        prompt:
          "Check the health of [the module or workflow to examine] in the selected workspace.\nRead its implementation, configuration and tests. Prioritize concrete bugs, error handling gaps and untested boundaries. For each finding give a file and line, a reproducible example or supporting evidence, its impact and a suggested fix. Do not edit files or install dependencies. Ask before running commands that write data or access the network. State what you could not verify; do not invent findings.",
        example:
          "High · import.ts:42 malformed rows abort the entire import\nEvidence: the parser throws before the per-row error handler\nSuggested test: valid row followed by a malformed row",
      },
      zh: {
        materials:
          "指出要检查的模块或流程，并准备项目中相关的源码、配置和已有测试。",
        title: "代码体检",
        summary: "找出有证据的风险和测试缺口，只审不改。",
        prompt:
          "为当前工作区的【要检查的模块或流程】做一次代码体检。\n阅读相关实现、配置和测试，优先检查真实 bug、错误处理和未覆盖的边界。每条问题写清文件与行号、复现示例或证据、影响和修改建议。不要改文件或安装依赖；需要写入数据或联网的命令先问我。说明哪些结论尚未验证，不要编造问题。",
        example:
          "高 · import.ts:42 一行格式错误会中断整批导入\n证据：解析器在逐行错误处理之前抛错\n建议用例：正常行后接一行错误数据",
      },
    },
  },
  {
    id: "weekly-report",
    category: "office",
    access: "write",
    network: "none",
    copy: {
      en: {
        materials:
          "Attach this week’s figures or notes, or name the source file in the working folder. The report is saved there.",
        title: "Write a weekly report",
        summary: "Turn data or notes into a report.",
        prompt:
          "Using [the data or notes: drop a file here or name one in this folder, e.g. sales.csv], write this week's report and save it as weekly-report.md.\nInclude: highlights (3–5 points), a table of the key numbers, problems and risks, and next week's plan. Every number must match the source files. Use only facts supplied by the user or the referenced materials. Clearly label any inference or recommendation, and never present unknown information as decided or confirmed.",
        example:
          "Week 43 report\n• Revenue $184,300, +12.4% week over week\n• 37 new customers, 9 from online channels",
      },
      zh: {
        materials:
          "上传本周的数据或记录，也可以写出工作文件夹里的源文件名。周报会保存在该文件夹。",
        title: "写周报",
        summary: "把数据或记录整理成一份周报。",
        prompt:
          "根据【数据或记录文件，可以拖进来，也可以写这个文件夹里的文件名，例如 sales.csv】，写一份本周周报，存成 周报.md。\n包括：本周概况（3–5 条要点）、关键数据表格、问题与风险、下周计划。所有数字都要能在原始文件里对得上。只使用用户或参考资料中提供的事实；推测和建议必须明确标注，不能把未知信息写成已确定或已确认。",
        example:
          "第 43 周周报\n• 销售额 ¥1,284,300，环比 +12.4%\n• 新客户 37 家，其中 9 家来自线上",
      },
    },
  },
  {
    id: "tidy-spreadsheet",
    category: "office",
    access: "write",
    network: "none",
    copy: {
      en: {
        materials:
          "Attach the spreadsheet or name it in the folder. Choose the sort column. Allow room for a separate cleaned copy.",
        title: "Clean up a spreadsheet",
        summary: "Dedupe, fix formats, save a cleaned copy.",
        prompt:
          "Clean up [the spreadsheet: drop it here or name it, e.g. customers.csv]: remove duplicate rows, make dates and amounts consistent, fix obvious typos, and sort by [column]. Leave the original untouched and save the result as a new file. Tell me what changed and which rows you were unsure about. Use only facts supplied by the user or the referenced materials. Clearly label any inference or recommendation, and never present unknown information as decided or confirmed.",
        example:
          "Removed 23 duplicates · normalized 410 dates\n3 rows need a look\nSaved as customers-cleaned.csv",
      },
      zh: {
        materials:
          "上传表格或写出文件夹里的表格名，指定排序列。整理结果将另存为新文件。",
        title: "整理表格",
        summary: "去重、统一格式，另存一份干净的。",
        prompt:
          "整理【表格文件，可以拖进来，也可以写文件名，例如 客户名单.csv】：去掉重复行，统一日期和金额格式，修正明显的错别字，按【排序依据】排序。原文件不动，结果另存为一个新文件，并告诉我改了什么、哪些行拿不准。只使用用户或参考资料中提供的事实；推测和建议必须明确标注，不能把未知信息写成已确定或已确认。",
        example:
          "去重 23 行 · 统一日期 410 处\n有 3 行拿不准，请确认\n已另存为 客户名单_整理.csv",
      },
    },
  },
  {
    id: "research-topic",
    category: "general",
    access: "read",
    network: "sources",
    copy: {
      en: {
        materials:
          "State the question and decision. Provide the source documents, public links or both.",
        title: "Research a topic",
        summary: "Compare sources and separate evidence from open questions.",
        prompt:
          "Research [topic and the decision this should inform] using [provided materials or public links].\nSummarize the key findings, compare the options in a table and cite a source for each factual claim. Distinguish facts, inferences and recommendations, including dates where relevant. Use only the materials I identify and available public sources; do not search private folders. If web access or a source is unavailable, say so and ask for the missing material. Reply here without changing files.",
        example:
          "Option A: lower setup cost (source, date)\nOption B: supports offline work (source, date)\nStill unknown: support response time",
      },
      zh: {
        materials: "写明调研问题和要支持的决策，提供参考文档、公开链接或两者。",
        title: "调研一个主题",
        summary: "对照资料列出结论、出处和待确认的问题。",
        prompt:
          "围绕【调研主题和要支持的决策】，使用【提供的资料或公开链接】做一份调研。\n先总结关键发现，再用表格比较方案，每条事实标明出处，必要时注明日期。区分事实、推测和建议。只使用我指定的材料和可访问的公开来源，不搜索私有目录；无法联网或读取来源时明确说明，并向我索取缺少的材料。在回复里给出结果，不修改文件。",
        example:
          "方案 A：初始成本较低（来源、日期）\n方案 B：支持离线使用（来源、日期）\n待确认：支持服务的响应时间",
      },
    },
  },
  {
    id: "polish-writing",
    category: "office",
    access: "write",
    network: "none",
    copy: {
      en: {
        materials:
          "Paste or attach the draft, or name its file in the folder. Identify the audience and desired tone.",
        title: "Polish a draft",
        summary:
          "Improve structure and clarity while keeping your facts intact.",
        prompt:
          "Polish [the text pasted here, attached file or named file in this workspace] for [audience and tone].\nImprove its structure, clarity and wording while preserving the author's meaning, numbers and quotations. Flag unsupported claims or missing information instead of inventing details. Save a separate polished copy in this workspace without overwriting the original, and summarize the main edits. Read only the materials I specify.",
        example:
          "Structure: lead with the request, then give context\nWording: shorten repeated explanations\nNeeds confirmation: the delivery date",
      },
      zh: {
        materials:
          "粘贴或上传原稿，也可写出文件夹里的文件名。说明读者和希望采用的语气。",
        title: "文稿打磨",
        summary: "理顺结构、改进表达，保留事实和原稿。",
        prompt:
          "打磨【粘贴的正文、附件或当前工作区里的文件名】，面向【读者和希望的语气】。\n调整结构、精简表达，保留作者原意、数字和引文。缺少依据或信息时标注待确认，不编造细节。在当前工作区另存一份润色稿，不覆盖原稿，并简述主要修改。只读取我指定的材料。",
        example:
          "结构：先说明诉求，再补充背景\n表达：删去重复解释，缩短长句\n待确认：交付日期",
      },
    },
  },
  {
    id: "slide-outline",
    category: "office",
    access: "write",
    network: "none",
    copy: {
      en: {
        materials:
          "Gather the source material in the folder and specify the topic, audience and number of slides.",
        title: "Draft a slide outline",
        summary: "Slide-by-slide titles, points, and charts.",
        prompt:
          "Draft a slide outline on [topic, e.g. Q4 review] for [audience], about [number] slides. For each slide give a title, at most three points, and a suggested chart or image. Use the related material in this folder and save it as slide-outline.md. Use only facts supplied by the user or the referenced materials. Clearly label any inference or recommendation, and never present unknown information as decided or confirmed.",
        example:
          "1. Q4 review\n2. Bottom line: revenue +18%, margin flat\n3. Results by region (bar chart)",
      },
      zh: {
        materials: "把参考资料放进文件夹，说明主题、听众和页数。",
        title: "写演示提纲",
        summary: "逐页写标题、要点和建议的图表。",
        prompt:
          "为【主题，例如 第四季度复盘】写一份演示提纲，面向【听众】，大约【页数】页。每页写：标题、不超过 3 条要点、建议配的图或表。参考这个文件夹里的相关资料，存成 演示提纲.md。只使用用户或参考资料中提供的事实；推测和建议必须明确标注，不能把未知信息写成已确定或已确认。",
        example:
          "1. 第四季度复盘\n2. 一页结论：收入 +18%，利润率持平\n3. 分区表现（柱状图）",
      },
    },
  },
  ...SPACE_TEMPLATES,
] as const satisfies readonly TaskTemplate[];

export const TASK_TEMPLATE_CATEGORIES: readonly TaskTemplateCategory[] = [
  "code",
  "office",
  "general",
];

/**
 * The Chat home's templates (two-modes proposal §3, behind the two-modes
 * flag). A chat is read-only with no network, so each asks for a draft
 * written here in the conversation from what the user pastes or uploads, and
 * none promises a saved file. `access: "draft"` keeps the template flow from
 * changing the chat's permission either way.
 */
export const CHAT_TEMPLATES = [
  {
    id: "chat-summarize-document",
    category: "general",
    access: "draft",
    network: "none",
    copy: {
      en: {
        materials: "Paste the text or attach the document you want summarized.",
        title: "Summarize a document",
        summary: "Key points and to-dos from material you paste or upload.",
        prompt:
          "Summarize [the material I paste or upload] for me: what it covers, 3–5 key points, and any to-dos it states. Every number and conclusion must match the original; mark owners, dates or conclusions it does not state as unconfirmed. Reply only here in the chat. Don't create files, use the network or search other folders.",
        example:
          "Covers: Q3 supplier review\n• Two suppliers missed delivery dates\nTo-do: confirm the new contract terms (owner unconfirmed)",
      },
      zh: {
        materials: "粘贴需要概括的正文，或上传原文档。",
        title: "读懂一份材料",
        summary: "从你粘贴或上传的材料里提炼要点和待办。",
        prompt:
          "请根据【我粘贴或上传的材料】给我一份简短摘要：主要内容、3–5 条要点，以及材料明确写出的待办事项。数字和结论要能对应原文；没有说明的负责人、日期或结论标为待确认。只在对话里回复，不创建文件、不联网，不搜索其它文件夹。",
        example:
          "主要内容：第三季度供应商评估\n• 两家供应商延期交货\n待办：确认新合同条款（负责人待确认）",
      },
    },
  },
  {
    id: "chat-weekly-report",
    category: "general",
    access: "draft",
    network: "none",
    copy: {
      en: {
        materials:
          "Paste or attach this week’s notes and the figures you want included.",
        title: "Draft a weekly report",
        summary: "Turn pasted or uploaded notes into a report.",
        prompt:
          "Using [this week's notes I paste or upload], draft this week's report here in the chat: highlights, key numbers, open problems, and next week's plan marked as a suggestion. Use only facts from the material; mark numbers, owners and dates without a source as unconfirmed. Don't create files or use the network.",
        example:
          "Week 43 report\n• Revenue $184,300, +12.4% week over week\n• 37 new customers, 9 from online channels",
      },
      zh: {
        materials: "粘贴或上传本周工作记录，以及要写入周报的数据。",
        title: "把记录整理成周报",
        summary: "把粘贴或上传的记录整理成周报。",
        prompt:
          "根据【我粘贴或上传的本周记录】，在对话里起草周报：本周要点、关键数字、未解决的问题，以及单独标为建议的下周计划。只使用材料中的事实；没有依据的数字、负责人和日期标为待确认。不要创建文件或联网。",
        example:
          "第 43 周周报\n• 销售额 ¥1,284,300，环比 +12.4%\n• 新客户 37 家，其中 9 家来自线上",
      },
    },
  },
  {
    id: "chat-tidy-csv",
    category: "general",
    access: "draft",
    network: "none",
    copy: {
      en: {
        materials:
          "Upload a CSV with column headers and name the column to sort by.",
        title: "Clean up a CSV table",
        summary:
          "Upload a CSV with headers and choose a sort column. If you need a download, specify CSV or Excel (.xlsx) when you ask for the file.",
        prompt:
          "Clean up [the CSV table I upload]: remove only rows that are exact duplicates, make dates and amounts consistent where the format is clear, and sort by [column]. Keep any value you are unsure about and list it for me to confirm. Put the cleaned table and a list of changes here in the chat. Don't change the original file, create files or use the network.",
        example:
          "Removed 23 duplicates · normalized 410 dates\n3 rows need a look",
      },
      zh: {
        materials: "上传带表头的 CSV，写明排序列。",
        title: "整理一张表格（CSV）",
        summary:
          "上传带列名的 CSV，指出按哪列排序。如需下载，在索取文件时写明要 CSV 还是 Excel（.xlsx）。",
        prompt:
          "整理【我上传的CSV表格】：只删除完全重复的行，统一可以明确判断的日期和金额格式，按【列名】排序。无法确定的值保留并列出请我确认。把整理结果和修改说明直接放在对话里，不改原文件、不创建文件、不联网。",
        example: "去重 23 行 · 统一日期 410 处\n有 3 行拿不准，请确认",
      },
    },
  },
  {
    id: "chat-slide-outline",
    category: "general",
    access: "draft",
    network: "none",
    copy: {
      en: {
        materials:
          "Paste or upload the source material. Give the topic, audience and slide count.",
        title: "Outline a presentation",
        summary: "Slide-by-slide titles, points and image ideas.",
        prompt:
          "Using [the material I paste or upload], outline a [number]-slide presentation on [topic] for [audience]. For each slide give a title, at most three points and an optional image idea. Don't invent numbers or conclusions the material lacks; label suggestions as suggestions. Reply here in the chat. Don't create files or use the network.",
        example:
          "1. Q4 review\n2. Bottom line: revenue +18%, margin flat\n3. Results by region (bar chart)",
      },
      zh: {
        materials: "粘贴或上传参考资料，写明主题、听众和页数。",
        title: "列一份演示提纲",
        summary: "逐页写标题、要点和可选的配图建议。",
        prompt:
          "参考【我粘贴或上传的材料】，为【听众】列一份关于【主题】的【页数】页演示提纲。每页写标题、最多 3 条要点和可选的配图建议；材料没有的数字或结论不要编造，建议标明为建议。直接在对话里回复，不创建文件、不联网。",
        example:
          "1. 第四季度复盘\n2. 一页结论：收入 +18%，利润率持平\n3. 分区表现（柱状图）",
      },
    },
  },
  {
    id: "chat-revise-notice",
    category: "office",
    access: "draft",
    network: "none",
    copy: {
      en: {
        materials:
          "Paste the original notice. Specify who will read it and the desired length.",
        title: "Rewrite a notice",
        summary: "Paste the original notice and tell me who will read it.",
        prompt:
          "Rewrite [original notice] for [readers] in a polite, direct tone. Keep it within [length]. Preserve dates, times, contact details and instructions. Give me the revised text here, ready to copy.",
        example:
          "Please save your work by 5 p.m. on Friday, before the power goes off.",
      },
      zh: {
        materials: "粘贴原通知，说明发给谁看，以及期望字数。",
        title: "改写一则通知",
        summary: "贴出原通知，写明发给谁看。",
        prompt:
          "把【原通知】改写成发给【读者】的通知，语气客气、直接，控制在【字数】以内。保留原文的日期、时间、联系方式和要做的事。在对话里给我一份可以直接复制的正文。",
        example: "请在周五下午五点停电前保存文件并关机。",
      },
    },
  },
  {
    id: "chat-sales-totals",
    category: "office",
    access: "draft",
    network: "none",
    copy: {
      en: {
        materials:
          "Paste or attach sales rows with product names, quantities, prices and discounts.",
        title: "Total sales by product",
        summary:
          "Supply quantities, unit prices and discounts. To get a file afterward, enable “Allow file outputs” if available and ask for CSV or Excel (.xlsx).",
        prompt:
          "Use [sales rows with product, quantity, unit price and any discount] to total sales by product. Show each product’s units and sales after discounts, then the grand total. Reconcile the subtotals with the source rows. Flag missing prices or unclear discounts before including them. Put the table here in the chat.",
        example: "Notebooks · 10 × $8.00 with 10% off = $72.00",
      },
      zh: {
        materials: "粘贴或上传销售明细，列出商品、数量、单价和折扣。",
        title: "按商品汇总销售额",
        summary:
          "准备数量、单价和折扣。如需下载，在可用时打开「允许生成产物」，再指明要 CSV 还是 Excel（.xlsx）。",
        prompt:
          "根据【含商品、数量、单价和折扣的销售明细】，按商品汇总销量和折后销售额，最后给出总额。用原始明细核对小计和总额，缺价格或折扣含义不清的行先单列出来请我确认。在对话里给我表格。",
        example: "笔记本 · 10 本 × 8 元 × 九折 = 72 元",
      },
    },
  },
  {
    id: "chat-meeting-minutes",
    category: "office",
    access: "draft",
    network: "none",
    copy: {
      en: {
        materials:
          "Paste the meeting notes or chat messages, including later corrections and assigned follow-ups.",
        title: "Turn notes into meeting minutes",
        summary:
          "Paste the notes, including corrections. To share a PDF afterward, enable “Allow file outputs” if available and ask for a PDF attachment.",
        prompt:
          "Turn [meeting notes or chat messages, including corrections] into minutes I can copy from this chat. Separate decisions from open questions. List each action with its owner and due date. Use the latest corrections and mark any missing owner or date as unconfirmed.",
        example:
          "Decision pending: choose the venue. Alex will send two quotes by Friday.",
      },
      zh: {
        materials: "粘贴会议笔记或群消息，包括后续更正和已分派的待办。",
        title: "把记录整理成会议纪要",
        summary:
          "贴出会议记录和后续更正。如需转发 PDF，在可用时打开「允许生成产物」，再明确要求 PDF 附件。",
        prompt:
          "把【会议记录或群消息，包括后续更正】整理成可以从对话里复制的会议纪要。分开列出已定事项和待讨论的问题。每项待办写清负责人和期限，以最新更正为准，没定的人选或时间标为待确认。",
        example: "待定：会议地点。小陈周五前提供两份场地报价。",
      },
    },
  },
  {
    id: "chat-one-page-brief",
    category: "office",
    access: "draft",
    network: "none",
    copy: {
      en: {
        materials:
          "Bring the report or results table and describe the decision your reader needs to make.",
        title: "Brief a manager in one page",
        summary:
          "Bring a report or results table and name the decision your reader faces.",
        prompt:
          "Turn [report or results table] into a one-page brief for [reader and decision]. Lead with the main finding. Include the figures that support it, the main risks and the decisions still needed. Keep units and comparison periods with each number. Label any recommendation and write the brief here.",
        example:
          "Returns rose from 3% to 4% this quarter. Decision needed: extend the pilot?",
      },
      zh: {
        materials: "提供报告或业绩表，说明读者需要作出的决策。",
        title: "给领导写一页简报",
        summary: "准备报告或业绩表，写明读者要据此做什么决定。",
        prompt:
          "把【报告或业绩表】整理成一页简报，给【读者，以及需要拍板的事】看。先写最重要的结论，再写支撑数字、主要风险和待拍板事项。数字带上单位和比较周期，有建议就单独标明。在对话里给我正文。",
        example: "本季度退货率从 3% 升到 4%。待拍板：是否延长试点？",
      },
    },
  },
  {
    id: "chat-check-policy",
    category: "office",
    access: "draft",
    network: "none",
    copy: {
      en: {
        materials:
          "Attach the policy, dated amendments and the question you need answered.",
        title: "Check what a policy covers",
        summary:
          "Attach the policy and any updates with their effective dates.",
        prompt:
          "Using only [policy documents and dated updates], answer [my question about this situation]. Cite the document and clause or page for each part of the answer. Explain which version applies. If a detail is missing or the rules conflict, identify what I need to confirm. Reply here in the chat.",
        example:
          "Taxi receipts are required under Travel Policy §4. The policy gives no airport exception.",
      },
      zh: {
        materials:
          "上传制度原文和注明生效日期的补充条款，并写明想问的具体问题。",
        title: "按条款查一项规定",
        summary: "上传制度原文和后续通知，附上各自的生效日期。",
        prompt:
          "只根据【制度原文和带生效日期的补充通知】，回答【我遇到的具体问题】。逐项注明文件名、条款或页码，并说明适用哪个版本。材料没写清楚或条款冲突的地方，列出我需要确认什么。在对话里回答。",
        example:
          "《差旅规定》第四条要求提供打车凭证。机场行程是否例外，文件未说明。",
      },
    },
  },
] as const satisfies readonly TaskTemplate[];

export function findTaskTemplate(id: string): TaskTemplate | undefined {
  return [...TASK_TEMPLATES, ...CHAT_TEMPLATES].find(
    (template) => template.id === id,
  );
}

/** The first bracketed blank (`[…]` or `【…】`) the user should fill in. */
export function firstTemplateBlank(
  text: string,
): { start: number; end: number } | null {
  const match = /【[^】\n]*】|\[[^\]\n]*\]/u.exec(text);
  return match
    ? { start: match.index, end: match.index + match[0].length }
    : null;
}
