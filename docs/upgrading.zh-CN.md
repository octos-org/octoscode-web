# 升级到 octoscode-web 1.0

[English](upgrading.md)

本指南把 octoscode-web v0.22 和 Octos v2.0.3 升级到 octoscode-web 1.0 和 Octos
v2.1.0，需要时也能退回去。有哪些变化见[发布说明](release-notes-1.0.zh-CN.md)。

> **两个版本都还没有发布。** `v1.0.0` 标签和 Octos `v2.1.0`
> 的安装包现在还不存在，用到它们的命令在发布前会失败；发布日期也还没定。其余每一步都在隔离环境里从
> v0.22.0 和 Octos v2.0.3 实际走过一遍：用 `main`（`d09a154`）代替
> `v1.0.0`，用 `main` 上构建的 Octos 代替 v2.1.0。

## 顺序

1. 备份，记下现在的版本（[开始之前](#开始之前)）。
2. 升级网页（[升级网页](#升级网页)）。网页在 Octos
   v2.0.3 上可以用编码模式，不用等服务器升级。
3. 如果有以 home 目录为工作区的会话，先导出（[home 目录里的会话](#home-目录里的会话)）。
4. 把 Octos 升级到 v2.1.0（[升级 Octos 服务器](#升级-octos-服务器)）。对话模式和那些提示“需要更新的 Octos”的入口都需要它。
5. [检查是否成功](#检查是否成功)。

先升级网页。v0.22 还会把 home 目录当作工作区提供给你，而 Octos
v2.1.0 会拒绝它，v0.22 解释不了这个错误。

## 哪些数据会保留

网页没有需要在升级时搬动的数据。Octos 的数据在服务器上，换程序文件时不会改写。

| 数据                                                                                          | 存在哪里                                                    | 升级后                                               | 回退后                                                              |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------- |
| 会话和历史、对话、文件夹里的文件、模型设置和 API 密钥、记忆、技能、连接器、定时任务、用量记录 | Octos 服务器：`~/.octos` 和你的项目文件夹                   | 保留                                                 | 保留。低于 v2.1.0 的 Octos 看不到 v2.1.0 创建的对话，再升级后会回来 |
| 服务器地址、没发送的草稿、主题、字号和密度、权限默认值、花费上限、通知设置                    | 这个浏览器，按网页的地址分开存                              | 用**同一个地址**（协议、主机和端口都相同）打开时保留 | 保留；v0.22 会忽略它不认识的设置                                    |
| 访问令牌                                                                                      | 只在这个浏览器标签页里                                      | 新标签页里要重新输入，和以前一样                     | 同左                                                                |
| 导入的 ChatGPT 历史                                                                           | 你的导出文件；Chromium 内核的浏览器还会记住你选的是哪个文件 | 保留                                                 | v0.22 没有导入历史的功能                                            |

换一个地址（例如换了端口）打开网页时，浏览器里的存储是空的。服务器上的数据不受影响，但没发送的草稿和浏览器设置留在旧地址下。

## 开始之前

1. 记下现在的版本。
   - 从源码运行的网页：在仓库目录里运行 `git describe --tags`。
   - 用发布包部署的网页：看所部署目录里 `octoscode-web-build.json` 的 `release`
     字段。
   - Octos：`~/.octos/bin/octos --version`。
2. 在意的草稿先发送或复制一份。同一个地址下草稿会保留，多存一份也不费事。
3. 导入过 ChatGPT 历史的话，保留导出文件。
4. 可选：在 `octos serve` 停止时，复制一份
   `~/.octos`，以及每个项目文件夹里存放会话的 `.octos`
   文件夹。升级本身用不到这些副本。

## 升级网页

### 从源码运行

停掉预览（Ctrl+C），然后在仓库目录里运行：

```sh
git fetch --tags
git checkout v1.0.0
pnpm install --frozen-lockfile
pnpm build
```

再按
[README 第 3 步](../README.zh-CN.md#快速开始)用同样的两个变量和同一个端口启动预览，刷新已经打开的标签页。

### 用发布包部署

把新版本解压到现在所部署目录的旁边，再让网页服务器指向新目录。旧目录保留：回退就是重新指向它。

```sh
TAG=v1.0.0
mkdir "octoscode-web-$TAG" && cd "octoscode-web-$TAG"
curl -fLO "https://github.com/octos-org/octoscode-web/releases/download/$TAG/octoscode-web-$TAG.tar.gz"
curl -fLO "https://github.com/octos-org/octoscode-web/releases/download/$TAG/octoscode-web-$TAG.tar.gz.sha256"
sha256sum -c "octoscode-web-$TAG.tar.gz.sha256"
gh attestation verify "octoscode-web-$TAG.tar.gz" -R octos-org/octoscode-web
tar -xzf "octoscode-web-$TAG.tar.gz"
```

压缩包里没有顶层文件夹，所以要先建一个目录再在里面解压。Mac 上改用
`shasum -a 256 -c`
校验。健康检查见[部署说明](deployment.md#rollback-and-health)（英文）。

### 网页升级之后

- 已经打开的标签页刷新后会重新连接。
- 新标签页的侧栏一开始显示“选择项目文件夹以加载已有会话。”重新选一次文件夹，就会打开它最新的会话，没发送的草稿也在。没有丢东西：v0.22 关掉标签页后同样不记得文件夹。
- 在 Octos
  v2.0.3 上，**对话**按钮灰掉，并说明服务器不能为每个对话单独分配文件夹；需要新版本的入口会写明需要哪个版本。

## home 目录里的会话

Octos v2.1.0 会拒绝以 home 目录、或任何包含 Octos 数据目录 `~/.octos`
的文件夹作为工作区。在这些地方开始的会话还在磁盘上，但 v2.1.0 运行时打不开。升级 Octos 之前，用升级后的网页把想保留的会话逐个打开：

1. 点**手动输入路径**，在**服务器工作区路径**里填 home 目录的完整路径，点**开始会话**。在 v2.0.3 上这样还能打开。然后在侧栏里打开那个会话。
2. 在会话里点**更多操作 › 导出会话… › 下载 Markdown**。

之后请在项目子文件夹里工作。

## 升级 Octos 服务器

完整说明，包括作为系统服务运行的安装方式，见
[Octos 升级指南](https://github.com/octos-org/octos/blob/main/docs/UPGRADE-v2.1.0.md)（英文）。按
README 安装、在终端里运行 `octos serve` 的话：

1. 停掉 `octos serve`（Ctrl+C）。
2. 保留一份现在的程序文件：

   ```sh
   cp -a ~/.octos/bin ~/.octos/bin-previous
   ```

3. 用 [README 第 1 步](../README.zh-CN.md#快速开始)的命令安装 v2.1.0，把
   `VERSION`
   设为 `v2.1.0`。这些命令会下载安装包、校验，并解压覆盖到 `~/.octos/bin`。
4. 查看版本，然后按原来的方式启动服务器：

   ```sh
   ~/.octos/bin/octos --version
   export OCTOS_AUTH_TOKEN=my-local-token
   ~/.octos/bin/octos serve --host 127.0.0.1 --port 50080 --solo
   ```

会话和设置都在原处。v2.1.0 在某个项目文件夹里打开会话时，会用新格式把该文件夹的配置档案写进
`.octos/active-profile`，回退时的影响见[回退 Octos](#回退-octos)。

## 检查是否成功

- `~/.octos/bin/octos --version` 显示 2.1.0。
- 网页能连上；选择项目文件夹后打开它最新的会话。
- **工作模式**里有**编码**和**对话**，**对话 › 新对话**新建的对话是**只读 · 禁止联网**。1.0 发布之前，`main`
  的构建要先打开[对话预览](getting-started.md#before-10-the-chat-preview)（英文）才会这样。
- 顶栏的**帮助**能打开。

## 回退

哪一部分出问题就回退哪一部分，另一部分可以不动：网页 1.0 能在 Octos
v2.0.3 上运行，v0.22 也能在 Octos v2.1.0 上运行。

### 回退网页

从源码运行的，停掉预览，用上一个标签运行同样的命令：

```sh
git checkout v0.22.0
pnpm install --frozen-lockfile
pnpm build
```

用发布包部署的，让网页服务器重新指向之前的目录。

v0.22 没有**工作模式**：对话会隐藏，再升级后回来。v0.22 在你选择文件夹时会新建一个空会话；之前的会话列在侧栏里这个文件夹下面。

如果想保留 1.0、只在某个浏览器里隐藏对话，在那个浏览器里关掉对话模式即可（[Turn Chat mode off](getting-started.md#turn-chat-mode-off)，英文）。

### 回退 Octos

停掉 `octos serve`，换回之前的程序文件，再启动：

```sh
rm -rf ~/.octos/bin && mv ~/.octos/bin-previous ~/.octos/bin
~/.octos/bin/octos --version
```

- 编码会话照常可用。v2.1.0 创建的对话还在磁盘上，但会隐藏，**对话**按钮也会灰掉；再升级后它们会回来。
- 如果网页是 v0.22，选择 v2.1.0 用过的文件夹时，可能会出现**选择此工作区的配置档案**，其中一个选项显示一段原始文本，例如
  `{"version":1,"profile_id":"coding",…}`。选另一个**新会话使用 coding**（coding
  是你的配置档案名），之后这个文件夹以前的会话就会列出来。网页 1.0 不会问。
