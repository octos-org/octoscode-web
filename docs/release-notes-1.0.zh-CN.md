# octoscode-web 1.0 发布说明

[English](release-notes-1.0.md)

> **1.0 还没有发布。** 这里写的是 v0.22.0 之后 `main` 上已经交付的内容（截至
> 2026-11-30 的提交
> `d09a154`），发布 1.0 时直接用这份说明。发布日期还没定；配套的 Octos 版本计划是
> v2.1.0，它也还没有发布，以发布时实际的版本为准。两者发布之前，按
> [README](../README.zh-CN.md#快速开始)
> 安装得到的是 v0.22.0。已经装好的，升级方法见[升级指南](upgrading.zh-CN.md)。
>
> 有两处只在发布时才改：对话模式改为默认打开（在 `main`
> 上还是需要手动打开的预览，见
> [Before 1.0](getting-started.md#before-10-the-chat-preview)，英文）；版本号改为
> 1.0.0。

每一条都写了在界面里从哪里进入，写成**侧栏 › 用量**这样的路径。链接指向对应的
PR；每条对应哪个已验收的任务，见英文版末尾的
[对照表](release-notes-1.0.md#where-each-item-comes-from)。

## 需要哪个版本的 Octos

| Octos 服务器               | 编码模式 | 对话模式                           | 会提示“需要更新的 Octos”的入口                                                            |
| -------------------------- | -------- | ---------------------------------- | ----------------------------------------------------------------------------------------- |
| v2.1.0（计划中，尚未发布） | 可用     | 可用                               | 无                                                                                        |
| v2.0.3（当前稳定版）       | 可用     | 不可用：**对话**按钮灰掉并说明原因 | 新建和删除定时任务、管理连接器、**设置 › 记忆**、执行环境、按审查结果安装技能、**文件**树 |
| 低于 v2.0.3                | 不支持   | 不支持                             | 不支持                                                                                    |

服务器版本不够时，对应入口会写明需要哪个 Octos 版本、这台服务器是哪个版本，并给出
[如何更新 Octos](https://github.com/octos-org/octos/blob/main/docs/UPGRADE-v2.1.0.md)
的链接。以前这些入口要么不显示、要么灰掉，要么只说“不支持”（[#571]）。

还有几项功能网页已经做好，但需要的 Octos 改动还没有合入，或还没有进入发布版本。在那之前，网页按服务器实际能做的显示：

| 功能                                           | 现在                                           | 等待                         |
| ---------------------------------------------- | ---------------------------------------------- | ---------------------------- |
| 选模型时显示能否看图、能否调用工具（[#512]）   | 每个模型都显示“看图能力未知”“工具调用能力未知” | [octos#3410]                 |
| 导出会话包含完整历史（[#519]）                 | 只导出已加载的记录，并在导出内容里注明         | [octos#3413]                 |
| 有新文件时运行的定时任务（[#530]）             | 不提供“有新文件时”这个选项                     | [octos#3421]                 |
| 检测本机的 Ollama 和 LM Studio 模型（[#531]）  | 不显示“检测 Octos 所在电脑上的模型”            | [octos#3422]                 |
| 显示在别的标签页或客户端里创建的分支（[#535]） | **分支**只列出在本标签页里创建的分支           | [octos#3425]                 |
| 逐条撤销已记住的审批（[#564]）                 | 列表里写着“此服务器暂不支持逐条撤销审批。”     | [octos#3437]（11-30 已合入） |

## 新功能

### 用编码或对话工作

- **在编码和对话之间切换。**
  用侧栏顶部的**工作模式**（手机上在抽屉里）。两种模式各自列出自己的会话，切回来时打开上次选中的那一个，刷新后也一样。切换不改任何权限（[#446]、[#460]、[#464]）。
- **不用选文件夹就能开始对话。**
  点**对话 › 新对话**。服务器给每个对话分配一个只属于它的文件夹，网页不显示路径。新对话是**只读 · 禁止联网**，服务器确认之前不能发送。在新标签页里，对话会自己找到你的模型设置（[#447]、[#484]）。
- **让对话存文件，也可以随时关掉。**
  点输入框上方的**允许生成产物**，对话就能在自己的文件夹里写文件，网络仍然禁止。文件出现在**产物**里，可以预览和下载。点**关闭生成产物**回到只读。只读对话写文件被拒时，回复下面会直接提供**允许生成产物**（[#455]、[#457]、[#515]）。
- **从示例开始。**
  对话首页有示例和**更多办公模板**：改写通知、按商品汇总销售额、整理会议纪要、写一页简报、按条款查规定。点**预览**可以看要准备的材料、是否需要联网和示例结果；点**使用模板**只把请求填进输入框，不会发送（[#500]、[#517]、[#537]）。
- **清楚对话共用什么。**
  在对话里，**设置 › 通用**显示**本对话的文件夹**；**设置 › 连接器**会说明对话不能使用连接器（[#502]、[#507]）。

### 开始使用和连接

- **更快选好模型服务。**
  在**设置你的编程助手**里，Kimi 编程套餐和 Z.ai 编程套餐排在一起。第 2 步给出服务商拿密钥的页面链接和默认地址；密钥框可以点**显示**，粘贴时自动去掉空格。测试失败时说明该怎么办：重新复制密钥、充值，或检查地址。自定义的 OpenAI 兼容地址可以不填密钥直接保存（[#469]、[#503]、[#504]）。
- **不再把 home 目录当作工作区。** Octos
  v2.1.0 会拒绝包含它自身数据的文件夹。服务器拒绝时，页面说明原因，并提供**更换文件夹**（[#486]、[#492]）。有一种情况页面什么都不显示，见[已知问题](#已知问题和绕法)。
- **新浏览器也能找回会话。**
  选一个项目文件夹，就会打开它最新的已有会话。以前会先新建一个空会话（[#485]）。
- **首次加载更快。**
  连接页的请求从 22 个减到 10 个；在慢速 3G 下，可用时间从约 10.5 秒降到约 6.5 秒（[#526]）。

### 在应用里找帮助

- **每个页面都有帮助。**
  顶栏、侧栏和手机的**更多操作**菜单里都有**帮助**，内容包括**开始一项任务**、**拿到文件**、**第一次连接模型**，然后是快捷键（[#488]、[#497]、[#509]）。
- **空页面会告诉你下一步。**
  产物、搜索、记忆、定时任务和会话列表为空时，说明这里会出现什么，并给出可以点的下一步（[#539]）。

### 写请求

- **用 @ 引用文件。** 在输入框里输入
  `@`，搜索工作区里的文件，选中后插入它的路径（[#546]）。
- **附件上限清楚。** 附件按钮旁写着**文件最大 50 MiB · 图片最大 20
  MiB**。每个文件显示上传进度，失败的可以单独重试。连续粘贴的截图不再合并，图片会显示缩略图。手机上点
  **+ › 从相册选择** 打开相册（[#533]、[#544]）。
- **手机上语音输入。**
  按住**按住说话**，识别出的文字加进草稿，可以修改；按发送之前什么都不会发出（[#529]）。
- **命令不再清掉草稿。** 从命令面板（⌘K / Ctrl+K）运行
  `/fork`、`/rewind`，没发送的文字会保留。按 Escape 关掉面板后，输入未知命令不会再打开代码审查（[#494]、[#496]）。

### 阅读和控制对话

- **长回合也好读。**
  普通的工具调用收成一行**执行了 N 步**，失败的步骤和回复仍然显示。代码高亮放到主线程之外，长会话里打字不卡（[#549]、[#511]）。
- **每条回复下有汇总。**
  点**本轮完成**这一行，可以看改动和交付的文件，以及用量和耗时。点改动的文件可以看差异；编码模式下撤销和重做也在这里（[#551]）。
- **代码块更好用。** 回复里的代码块有**行号**和**复制**，复制时去掉 `$ `、`>>>`
  这类提示符。编码模式下 20 行以上的代码块可以折叠（[#543]）。
- **看清链接去哪里。** 回复里的链接旁边显示真实域名，例如
  `(example.com)`。指向工作区文件的链接会打开预览（[#559]）。
- **搜索对话。** 按 ⌘F /
  Ctrl+F。用中文或日文输入法选候选词时，不会再跳到下一个结果（[#553]）。
- **导出对话。** 点**更多操作 › 导出会话…
  › 下载 Markdown**或**打印 / 保存 PDF**（[#519]）。
- **修改已发送的消息。**
  点**编辑后重发 › 在新分支中编辑**。原来的对话留在**分支**里，那里列出每个分支和它从哪一轮之后分出来（[#548]、[#535]）。
- **上下文说人话。** `/context`
  里的压缩状态用界面语言显示，会话 ID 移到了**技术详情**里（[#495]、[#513]）。

### 出错时恢复

- **失败的一轮可以重来，不重复已做的事。**
  失败的一轮下面写明原因，并提供**重试这一轮**；工具已经运行过时提供**从这里继续**（[#560]、[#510]）。
- **一处出错不会拖垮整个应用。**
  对话、侧栏、面板或某个设置页显示不出来时，只有那一块显示**重试**和一份可以复制、已脱敏的报告（[#538]）。
- **重连和刷新后如实显示。**
  重连后，自己正在运行的一轮不再显示成“另一个客户端”。刷新后各轮顺序正确。删除会话时即使中途刷新，会话也不会回来，页面也不会卡住。已结束的协作会话不会混进会话列表（[#451]、[#475]、[#474]、[#480]、[#470]、[#472]）。

### 文件和产物

- **预览更丰富。**
  在**面板 › 产物**里，JSON 和 YAML 显示可折叠的结构，可以**复制原文**；日志和文本文件可以搜索；音频和视频可以播放。依赖标准中文字体的 PDF 现在能显示文字（[#547]、[#506]）。
- **看到文件夹里原有的文件。**
  产物里的**文件夹里已有**列出文件夹自己的文件。同一轮里写入又发送的文件只算一次（[#476]、[#454]、[#456]）。

### 找到你的会话

- **进行中的会话一眼可见。**
  侧栏和首页的**进行中**列出正在运行、在等你处理或失败的会话。它放在会话列表下方，列表不会跳动（[#554]、[#567]）。
- **按你问过的话搜索。** **搜索会话**也会匹配每个会话最近一次的提问（[#508]）。
- **上千个会话也快。**
  搜索结果和长列表一次显示 50 行，点列表底部的按钮再显示 50 行；当前打开的会话总会列出（[#570]）。
- **后台标签页也能通知。**
  在**设置 › 通用 › 浏览器通知**开启后，开着的标签页在任务完成、失败或需要你处理时发出通知，点通知回到那个会话。单个会话可以静音（[#518]）。
- **在这里读 ChatGPT 历史。**
  **搜索会话 › 导入的历史对话 › 导入 ChatGPT 历史对话**，打开 ChatGPT 导出里的
  `conversations.json`。内容只留在这个浏览器里，只读、可搜索，不会发到服务器（[#527]）。

### 审批和权限

- **查看已记住的审批。**
  点**更多操作 › 已记住的审批**，或**设置 › 通用 › 查看已记住的审批**。服务器支持时，可以用**撤销此决定**逐条撤销（[#550]、[#564]）。
- **权限改动确认之前不发送。**
  服务器确认、页面读回之前，发送会等待。结果不明时，点**重新读取服务器的权限**继续（[#463]）。
- **撤销点如实说明。**
  服务器的自动快照关闭时，输入框上方会提示这一轮的改动没有撤销点（[#499]）。

### 记忆

在 Octos v2.0.3 上，**设置 › 记忆**不可用，并写明需要的版本；请用 v2.1.0。

- **搜索和筛选。**
  **设置 › 记忆 › 搜索记忆**最多返回 50 条，可以按来源和类型筛选，**清除搜索**清空结果（[#481]、[#569]）。
- **直接编辑参考文档。** 有没保存的修改时，离开前会先问你（[#569]、[#481]）。
- **挑选要导入的记录。**
  导入预览里每条记录都可以勾选，并提示哪些会被覆盖（[#479]）。
- **导出长期记忆和每日笔记**为 JSON 或 Markdown，并显示长期记忆的更新时间（[#482]）。
- **清楚记忆去了哪里。**
  **添加记忆**里写明每种方式存到哪里、以后在哪里找；出错时提示就显示在对应操作旁边（[#453]、[#471]、[#473]）。

### 技能、连接器和自动化

- **技能审查说清楚原因。**
  **设置 › 技能 › 审查技能来源**只说一次安装时会运行什么；来源不能安装时说明原因和下一步；确认框会自动滚到眼前（[#452]、[#524]、[#516]）。
- **循环任务显示排期。**
  **面板 › 自动化 › 循环任务**显示上次触发和下次运行的时间；暂停时显示**没有排期**（[#505]）。
- **后台任务详情说人话。**
  任务详情用界面语言显示状态和来源，并区分“读取失败”和“结果为空”（[#501]、[#558]）。

### 用量、花费和存储

- **各模型每日花费。**
  **侧栏 › 用量 › 各模型每日花费**显示最近 30 天；点某一天可以列出当天的会话（[#545]）。
- **花费上限。**
  在**设置 › 通用 › 花费上限**设置每日或每个会话的美元上限（可选）。到 80% 时输入框会提示，到上限后每次发送前先确认（[#520]）。
- **每个会话的存储。**
  **设置 › 存储**显示某个会话的文件大小和恢复点数量（[#562]）。

### 设置和外观

- **搜索设置。**
  **设置 › 搜索设置**可以按名称或关键词找设置，中英文都行，例如“预算”或“MCP”。通用页按用途重新分组（[#532]）。
- **字号和密度。**
  **设置 › 通用 › 浏览器偏好设置**提供四档字号和舒适、紧凑两种密度，保存在这个浏览器里（[#552]）。
- **各种主题下都看得清。**
  暗色下输入框提示文字看得清，高对比度模式下当前选中项仍然可见（[#540]）。
- **一个概念一个叫法。**
  界面里说“服务器”，不说“内核”；中文统一用词，例如“产物”指会话产出的文件，“访问令牌”指连接凭据（[#498]、[#487]）。

### 键盘和读屏

- 审批卡会读出风险、影响和命令，命令只读一遍；选择权限后焦点留在权限控件上（[#525]、[#557]）。
- 按 Escape 关闭会话面板，焦点回到打开它的按钮；读屏不再每秒播报已用时间（[#514]）。
- 打开面板时焦点进入面板；**改动**里每一行读作“操作：路径”（[#568]）。
- 手机上审批结束后焦点回到输入区；下载按钮保持焦点；预览按钮读出文件名（[#542]、[#534]、[#493]）。

## 1.0 候选已验证的流程

在网页 `a72a49b` 和 Octos `2a0be53`
上，桌面对话交付了一份 Markdown 文件，下载内容与原文件逐字节一致。通过全局搜索查找文件名，可以在「最近产物」打开预览，跳回来源对话后，未发送的草稿仍在。内核重启期间暂存的消息经过刷新仍可找回，用户点击发送后只发了一次。

在编码模式中，助手修复了示例项目，三个项目测试全部通过。另一个 390 像素宽的触屏浏览器打开了同一会话，查看了改动，并停止了桌面发起的回合。独立的浏览器夹具还串联验证了复用自存模板、搜索产物、批量归档与恢复，以及跨会话切换后的断网草稿。

## 从 v0.22 升级

先升级网页，再升级 Octos。网页不用等 Octos 升级：在 v2.0.3 上可以用编码模式，需要新版本的入口会写明。网页不会动服务器上的任何东西：

- 会话、对话和其中的文件都在服务器上。
- 没发送的草稿和偏好设置留在浏览器里，只要用同一个地址打开网页就还在。

命令、备份清单和回退步骤见[升级指南](upgrading.zh-CN.md)。

## 已知问题和绕法

- **对话模式需要 Octos v2.1.0，它还没有发布。**
  服务器版本不够时，**对话**按钮灰掉并说明原因；编码模式在 v2.0.3 上可用。
- **没有在真实手机和 Safari 上测过。**
  手机检查用的是自动化浏览器（Chromium 和 WebKit，390 ×
  844）；发布前的 Safari 检查还没做。在 iPhone 或 Mac 上遇到问题时，换用 Chrome、Edge 或 Firefox，并通过**设置 › 通用 › 复制诊断信息**报告。
- **读屏只验证了一部分。**
  键盘操作在对话和编码面板里走过。测试机器上跑不了真实的 Orca，编码部分是读无障碍树核对的；NVDA、JAWS 和 VoiceOver 没有试过。读屏软件读不了差异时，可以把[终端客户端](../README.md#share-a-session-with-the-terminal)接到同一个会话，在终端里看差异。
- **选文件夹可能没有任何反应。** 这发生在 Octos
  v2.1.0 上：文件夹包含 Octos 的数据目录（`~/.octos`），但又不是你自己的 home 目录，例如放在
  `/data`
  下的 home 目录。点**使用此文件夹**之后什么都不显示。请改选一个项目子文件夹，或在**手动输入路径**里输入路径，那里会说明原因。
- **v2.1.0 打不开 home 目录里的会话。**
  以 home 目录为工作区的会话还在磁盘上。升级 Octos 之前，先把需要的导出来，步骤见[升级指南](upgrading.zh-CN.md)。
- **快照默认关闭，所以改动没有撤销点。** 要开启，在服务器上编辑配置档案文件
  `~/.octos/profiles/<配置档案>.json`，在 `config` 里加上
  `"snapshots": { "enabled": true }`，然后重启
  `octos serve`。只重新打开会话不够。
- **性能有实测边界。**
  1,000 个会话、200 个工作区时，在 4 倍 CPU 降速的手机新页面里第一次切换会话用了 281–307 毫秒；桌面首屏约 526 毫秒显示对话。360 轮的会话，在
  [#511] 和 [octos#3408]
  之前打开要约 3 秒，两者都有时约 1.5 秒；Octos 这一半还没合入。Octos 刚重启时，打开仍可能超过 2 秒。更大的数据量没有测过。想更快找到会话，用**搜索会话**代替滚动，并删掉不再需要的会话（会话行的**更多操作 › 删除…**）。
- **默认的技能注册表里没有能安装的技能。**
  它的条目没有记录审查过的提交，审查页会说明原因。可以在服务器上把
  `OCTOS_SKILLS_REGISTRY_URL` 指向记录了审查提交的注册表。
- **不能附加 Office 文件。** 先另存为 PDF 或 CSV。
- **对话不能使用连接器。** 需要连接器的工作请切到编码模式。
- **语音输入需要浏览器的语音识别。**
  浏览器不支持时没有**按住说话**按钮，可以改用手机键盘自带的语音输入。
- **只有标签页开着并保持连接时才会收到通知。** 没有推送通知。
- **花费上限只存在这个浏览器里。**
  只在这个浏览器里提醒，别的浏览器和终端不受限制。
- **部分记忆不能在这里修改。**
  每日笔记只读；参考文档和实体不能在页面上删除；搜索最多 50 条。
- **导入 ChatGPT 历史有限制。** 只支持 ChatGPT 格式的一个文件，最大 64
  MiB。只有标准文件选择器的浏览器，刷新后要重新选文件，所以请保留导出文件。
- **对话里不能修改已发送的消息。**
  服务器不能为托管的对话创建分支，所以对话里没有**编辑后重发**。请新开一个对话。
- **本地构建不标明版本。** 从源码构建的网页，`octoscode-web-build.json` 里写的是
  `dev` / `unknown`。要确切知道部署的是哪个版本，请部署发布包。

[#446]: https://github.com/octos-org/octoscode-web/pull/446
[#447]: https://github.com/octos-org/octoscode-web/pull/447
[#451]: https://github.com/octos-org/octoscode-web/pull/451
[#452]: https://github.com/octos-org/octoscode-web/pull/452
[#453]: https://github.com/octos-org/octoscode-web/pull/453
[#454]: https://github.com/octos-org/octoscode-web/pull/454
[#455]: https://github.com/octos-org/octoscode-web/pull/455
[#456]: https://github.com/octos-org/octoscode-web/pull/456
[#457]: https://github.com/octos-org/octoscode-web/pull/457
[#460]: https://github.com/octos-org/octoscode-web/pull/460
[#463]: https://github.com/octos-org/octoscode-web/pull/463
[#464]: https://github.com/octos-org/octoscode-web/pull/464
[#469]: https://github.com/octos-org/octoscode-web/pull/469
[#470]: https://github.com/octos-org/octoscode-web/pull/470
[#471]: https://github.com/octos-org/octoscode-web/pull/471
[#472]: https://github.com/octos-org/octoscode-web/pull/472
[#473]: https://github.com/octos-org/octoscode-web/pull/473
[#474]: https://github.com/octos-org/octoscode-web/pull/474
[#475]: https://github.com/octos-org/octoscode-web/pull/475
[#476]: https://github.com/octos-org/octoscode-web/pull/476
[#479]: https://github.com/octos-org/octoscode-web/pull/479
[#480]: https://github.com/octos-org/octoscode-web/pull/480
[#481]: https://github.com/octos-org/octoscode-web/pull/481
[#482]: https://github.com/octos-org/octoscode-web/pull/482
[#484]: https://github.com/octos-org/octoscode-web/pull/484
[#485]: https://github.com/octos-org/octoscode-web/pull/485
[#486]: https://github.com/octos-org/octoscode-web/pull/486
[#487]: https://github.com/octos-org/octoscode-web/pull/487
[#488]: https://github.com/octos-org/octoscode-web/pull/488
[#492]: https://github.com/octos-org/octoscode-web/pull/492
[#493]: https://github.com/octos-org/octoscode-web/pull/493
[#494]: https://github.com/octos-org/octoscode-web/pull/494
[#495]: https://github.com/octos-org/octoscode-web/pull/495
[#496]: https://github.com/octos-org/octoscode-web/pull/496
[#497]: https://github.com/octos-org/octoscode-web/pull/497
[#498]: https://github.com/octos-org/octoscode-web/pull/498
[#499]: https://github.com/octos-org/octoscode-web/pull/499
[#500]: https://github.com/octos-org/octoscode-web/pull/500
[#501]: https://github.com/octos-org/octoscode-web/pull/501
[#502]: https://github.com/octos-org/octoscode-web/pull/502
[#503]: https://github.com/octos-org/octoscode-web/pull/503
[#504]: https://github.com/octos-org/octoscode-web/pull/504
[#505]: https://github.com/octos-org/octoscode-web/pull/505
[#506]: https://github.com/octos-org/octoscode-web/pull/506
[#507]: https://github.com/octos-org/octoscode-web/pull/507
[#508]: https://github.com/octos-org/octoscode-web/pull/508
[#509]: https://github.com/octos-org/octoscode-web/pull/509
[#510]: https://github.com/octos-org/octoscode-web/pull/510
[#511]: https://github.com/octos-org/octoscode-web/pull/511
[#512]: https://github.com/octos-org/octoscode-web/pull/512
[#513]: https://github.com/octos-org/octoscode-web/pull/513
[#514]: https://github.com/octos-org/octoscode-web/pull/514
[#515]: https://github.com/octos-org/octoscode-web/pull/515
[#516]: https://github.com/octos-org/octoscode-web/pull/516
[#517]: https://github.com/octos-org/octoscode-web/pull/517
[#518]: https://github.com/octos-org/octoscode-web/pull/518
[#519]: https://github.com/octos-org/octoscode-web/pull/519
[#520]: https://github.com/octos-org/octoscode-web/pull/520
[#524]: https://github.com/octos-org/octoscode-web/pull/524
[#525]: https://github.com/octos-org/octoscode-web/pull/525
[#526]: https://github.com/octos-org/octoscode-web/pull/526
[#527]: https://github.com/octos-org/octoscode-web/pull/527
[#529]: https://github.com/octos-org/octoscode-web/pull/529
[#530]: https://github.com/octos-org/octoscode-web/pull/530
[#531]: https://github.com/octos-org/octoscode-web/pull/531
[#532]: https://github.com/octos-org/octoscode-web/pull/532
[#533]: https://github.com/octos-org/octoscode-web/pull/533
[#534]: https://github.com/octos-org/octoscode-web/pull/534
[#535]: https://github.com/octos-org/octoscode-web/pull/535
[#537]: https://github.com/octos-org/octoscode-web/pull/537
[#538]: https://github.com/octos-org/octoscode-web/pull/538
[#539]: https://github.com/octos-org/octoscode-web/pull/539
[#540]: https://github.com/octos-org/octoscode-web/pull/540
[#542]: https://github.com/octos-org/octoscode-web/pull/542
[#543]: https://github.com/octos-org/octoscode-web/pull/543
[#544]: https://github.com/octos-org/octoscode-web/pull/544
[#545]: https://github.com/octos-org/octoscode-web/pull/545
[#546]: https://github.com/octos-org/octoscode-web/pull/546
[#547]: https://github.com/octos-org/octoscode-web/pull/547
[#548]: https://github.com/octos-org/octoscode-web/pull/548
[#549]: https://github.com/octos-org/octoscode-web/pull/549
[#550]: https://github.com/octos-org/octoscode-web/pull/550
[#551]: https://github.com/octos-org/octoscode-web/pull/551
[#552]: https://github.com/octos-org/octoscode-web/pull/552
[#553]: https://github.com/octos-org/octoscode-web/pull/553
[#554]: https://github.com/octos-org/octoscode-web/pull/554
[#557]: https://github.com/octos-org/octoscode-web/pull/557
[#558]: https://github.com/octos-org/octoscode-web/pull/558
[#559]: https://github.com/octos-org/octoscode-web/pull/559
[#560]: https://github.com/octos-org/octoscode-web/pull/560
[#562]: https://github.com/octos-org/octoscode-web/pull/562
[#564]: https://github.com/octos-org/octoscode-web/pull/564
[#567]: https://github.com/octos-org/octoscode-web/pull/567
[#568]: https://github.com/octos-org/octoscode-web/pull/568
[#569]: https://github.com/octos-org/octoscode-web/pull/569
[#570]: https://github.com/octos-org/octoscode-web/pull/570
[#571]: https://github.com/octos-org/octoscode-web/pull/571
[octos#3408]: https://github.com/octos-org/octos/pull/3408
[octos#3410]: https://github.com/octos-org/octos/pull/3410
[octos#3413]: https://github.com/octos-org/octos/pull/3413
[octos#3421]: https://github.com/octos-org/octos/pull/3421
[octos#3422]: https://github.com/octos-org/octos/pull/3422
[octos#3425]: https://github.com/octos-org/octos/pull/3425
[octos#3437]: https://github.com/octos-org/octos/pull/3437
