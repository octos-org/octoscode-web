# octoscode-web 1.0 release notes

[中文](release-notes-1.0.zh-CN.md)

> **1.0 has not been released.** These notes cover what `main` has delivered
> since v0.22.0, as of commit `d09a154` (2026-11-30), and are the text the 1.0
> release will use. The release date is not set. So is the exact Octos release
> it pairs with: it is planned as Octos v2.1.0, which is not published yet
> either. Until both are published, [installing](../README.md#run-locally) gives
> you v0.22.0. To move an existing install, see the
> [upgrade guide](upgrading.md).
>
> Two changes happen only when the release is cut. Chat mode becomes on by
> default; on `main` it is still an opt-in preview, see
> [Before 1.0](getting-started.md#before-10-the-chat-preview). The version
> becomes 1.0.0.

Each item says where to find it in the app, written as **Sidebar › Usage**.
Links go to the pull requests; the [last section](#where-each-item-comes-from)
maps them to their accepted tasks.

## Which Octos you need

| Octos server                       | Code mode | Chat mode                             | Entries that ask for a newer Octos                                                                                                                        |
| ---------------------------------- | --------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| v2.1.0 (planned, not yet released) | Yes       | Yes                                   | None                                                                                                                                                      |
| v2.0.3 (current stable release)    | Yes       | No: **Chat** is disabled and says why | Creating and deleting scheduled tasks, managing connectors, **Settings › Memory**, the execution environment, reviewed skill installs, the **Files** tree |
| Older than v2.0.3                  | No        | No                                    | Not supported                                                                                                                                             |

On a server that is too old for an entry, the entry names the Octos release it
needs and the version the server runs. It links to
[How to update Octos](https://github.com/octos-org/octos/blob/main/docs/UPGRADE-v2.1.0.md).
Before, such entries were hidden, greyed out, or said only "not supported"
([#571]).

Some features are already in the app but need an Octos change that is not
merged, or not in a release yet. Until it is, the app shows what the server can
do:

| Feature                                                 | Today                                                                | Waits for                   |
| ------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------- |
| Image and tool support shown for each model ([#512])    | Every model reads "Image support unknown" and "Tool support unknown" | [octos#3410]                |
| Complete history in conversation exports ([#519])       | Exports the history already loaded, and says so                      | [octos#3413]                |
| Scheduled tasks that run when new files arrive ([#530]) | The **When new files arrive** option is not offered                  | [octos#3421]                |
| Finding Ollama and LM Studio models ([#531])            | **Find models on the Octos computer** is not offered                 | [octos#3422]                |
| Branches made in another tab or client ([#535])         | **Branches** lists only forks made in this tab                       | [octos#3425]                |
| Revoking one remembered approval ([#564])               | The list says "This server cannot revoke individual approvals."      | [octos#3437] (merged 11-30) |

## What's new

### Work in Code or Chat

- **Switch between Code and Chat.** Use **Work mode** at the top of the sidebar
  (on a phone, in the drawer). Each mode lists its own sessions and reopens the
  one you last had open, also after a reload. Switching changes no permission
  ([#446], [#460], [#464]).
- **Start a chat without picking a folder.** Go to **Chat › New chat**. The
  server gives each chat a folder of its own, and the page never shows its path.
  A new chat is **Read only · Network blocked**, and nothing can be sent until
  the server confirms that. In a fresh tab, a chat finds your model setup by
  itself ([#447], [#484]).
- **Let a chat save files, then turn it off.** Select **Allow file outputs**
  above the message box. The chat can then write in its own folder; the network
  stays blocked. Files appear under **Outputs** with preview and download.
  **Turn off file outputs** goes back to read-only. If a read-only chat was
  refused a write, the reply offers **Allow file outputs** right there ([#455],
  [#457], [#515]).
- **Start from an example.** The Chat home has examples and **More office
  templates**: notices, sales totals, meeting minutes, one-page briefs and
  policy lookups. **Preview** shows the materials needed, any web access and an
  example result. **Use template** puts the request in the message box and sends
  nothing ([#500], [#517], [#537]).
- **Know what a chat shares.** In a chat, **Settings › General** shows **This
  chat's folder**. **Settings › Connectors** says that chats cannot use
  connectors ([#502], [#507]).

### Get started and connect

- **Pick a model service faster.** In **Set up your coding assistant**, Kimi
  Coding Plan sits next to Z.ai Coding Plan. Step 2 links to the provider's key
  page and shows the default address. The key field has **Show**, and pasted
  spaces are trimmed. A failed test says what to do: copy the key again,
  recharge, or check the address. A custom OpenAI-compatible endpoint can be
  saved without a key ([#469], [#503], [#504]).
- **Your home folder is not offered as a workspace.** Octos v2.1.0 refuses a
  folder that holds its own data. When the server refuses a folder, the page
  explains why and offers **Choose a different folder** ([#486], [#492]). See
  the [known issues](#known-issues-and-workarounds) for one case where nothing
  is shown.
- **A new browser finds your sessions.** Choose a project folder, and its newest
  existing session opens. Before, the page created an empty one ([#485]).
- **Faster first load.** The connect screen makes 10 requests instead of 22. On
  a slow 3G profile it is ready in about 6.5 s instead of 10.5 s ([#526]).

### Get help in the app

- **Help on every screen.** Use **Help** in the header, the sidebar, or the
  phone's **More actions** menu. It covers **Start a task**, **Get files back**
  and **Connect your first model**, then the keyboard shortcuts ([#488], [#497],
  [#509]).
- **Empty pages say what to do next.** Empty **Outputs**, search, memory,
  scheduled tasks and session lists each say what belongs there and offer a next
  step ([#539]).

### Write a request

- **Mention a file with @.** Type `@` in the message box to search the
  workspace's files, then pick one to insert its path ([#546]).
- **Attach images and files with clear limits.** The attach control shows
  **Files up to 50 MiB · Images up to 20 MiB**. Each upload shows its progress,
  and a failed file can be retried on its own. Pasted screenshots no longer
  merge, and images show a thumbnail. On a phone, **+ › Choose photos** opens
  the photo picker ([#533], [#544]).
- **Dictate on a phone.** Hold **Hold to talk**; the recognized text is added to
  the draft for you to edit. Nothing is sent until you press send ([#529]).
- **Commands keep your draft.** Running `/fork` or `/rewind` from the command
  palette (⌘K / Ctrl+K) keeps unsent text. After Escape, an unknown command no
  longer opens code review ([#494], [#496]).

### Read and steer a conversation

- **Long turns stay readable.** Ordinary tool calls fold into **Ran N steps**.
  Failed steps and the reply stay visible. Code highlighting runs off the main
  thread, so typing does not lag in long sessions ([#549], [#511]).
- **A summary under each finished reply.** The **Turn complete** line opens to
  show changed and delivered files, with usage and timing. A changed file opens
  its diff, and in Code undo and redo sit here too ([#551]).
- **Better code blocks.** Replies' code blocks have **Line numbers** and
  **Copy**. Copy drops `$ ` and `>>>` prompts. In Code, blocks of 20 lines or
  more can be folded ([#543]).
- **See where a link goes.** Links in replies show their real host, for example
  `(example.com)`. A link to a workspace file opens its preview ([#559]).
- **Search a conversation.** Press ⌘F / Ctrl+F. Choosing a Chinese or Japanese
  input-method candidate no longer jumps to the next match ([#553]).
- **Export a conversation.** Use **More actions › Export conversation… ›
  Download Markdown** or **Print / Save PDF** ([#519]).
- **Edit a sent message.** Use **Edit and resend › Edit in new branch**. The
  original conversation stays under **Branches**, which shows each fork and the
  turn it started after ([#548], [#535]).
- **Context in plain words.** In `/context`, compaction states read in your
  language and the session ID moved under **Technical details** ([#495],
  [#513]).

### Recover when something fails

- **Retry a failed turn without repeating work.** Below a failed turn, the
  reason is shown with **Retry this turn**, or **Continue from here** once tools
  have already run ([#560], [#510]).
- **One broken area does not take the app down.** If the conversation, the
  sidebar, the panel or a Settings section fails to draw, only that area shows
  **Retry** and a copyable, redacted report ([#538]).
- **Reconnects and reloads stay truthful.** After a reconnect, your own running
  turn is no longer shown as "Another client". A reload keeps turns in order.
  Deleting a session, even with a reload in between, no longer brings it back or
  leaves the page stuck. Finished peers stay out of the session list ([#451],
  [#475], [#474], [#480], [#470], [#472]).

### Files and outputs

- **Richer previews.** In **Panel › Outputs**, JSON and YAML show foldable
  structure with **Copy source**, and logs and text files can be searched. Audio
  and video play. Chinese PDFs that rely on standard fonts now show their text
  ([#547], [#506]).
- **See what was already in the folder.** **Outputs** lists the folder's own
  files under **Already in this folder**. A file that was written and then sent
  counts once ([#476], [#454], [#456]).

### Find your sessions

- **In progress at a glance.** **In progress** in the sidebar, and on the home
  page, lists sessions that are running, waiting for you, or failed. It sits
  below the session list, so rows do not jump ([#554], [#567]).
- **Search by what you asked.** **Search sessions** also matches each session's
  latest prompt ([#508]).
- **Fast with a thousand sessions.** Search results and long lists show 50 rows
  with **Show 50 more**, and the open session is always listed ([#570]).
- **Notifications from a background tab.** **Settings › General › Browser
  notifications**: a tab that stays open can tell you when a task finishes,
  fails or needs you. Clicking the notification opens that session. A single
  session can be muted ([#518]).
- **Read your ChatGPT history here.** **Search sessions › Imported history ›
  Import ChatGPT history** opens the `conversations.json` from a ChatGPT export.
  It stays in this browser, read-only and searchable; nothing goes to the server
  ([#527]).

### Approvals and permissions

- **See remembered approvals.** Use **More actions › Remembered approvals**, or
  **Settings › General › View remembered approvals**. **Revoke decision**
  removes one, on a server that supports it ([#550], [#564]).
- **Nothing is sent while a permission change is unconfirmed.** Until the server
  confirms and the page reads it back, sending waits. If the result is unknown,
  **Re-read the server's permission** resumes ([#463]).
- **Honest undo.** When the server's automatic snapshots are off, a note above
  the message box says this turn's file changes have no undo point ([#499]).

### Memory

On Octos v2.0.3, **Settings › Memory** is off and says which release it needs;
use v2.1.0.

- **Search and filter.** **Settings › Memory › Search memories** returns up to
  50 results. Results can be filtered by source and type, and **Clear search**
  resets them ([#481], [#569]).
- **Edit reference documents in place**, and leave an edit without losing it by
  accident: the page asks first ([#569], [#481]).
- **Choose what to import.** The import preview has a checkbox per record and
  warns which records will be overwritten ([#479]).
- **Export long-term memory and daily notes** as JSON or Markdown, and see when
  long-term memory last changed ([#482]).
- **Know where a memory goes.** **Add to memory** says where each kind goes and
  where to find it. Errors appear next to the action that caused them ([#453],
  [#471], [#473]).

### Skills, connectors and automation

- **Skill reviews explain themselves.** **Settings › Skills › Review skill
  sources** says once what installing runs. It says why a source cannot be
  installed and what to do, and brings the confirmation into view ([#452],
  [#524], [#516]).
- **Loops show their schedule.** **Panel › Automation › Loops** shows when a
  loop last triggered and when it runs next. A paused loop shows **Not
  scheduled** ([#505]).
- **Background task details in plain language.** Task details name the state and
  source in your language. They tell a failed read apart from an empty result
  ([#501], [#558]).

### Usage, spending and storage

- **Daily spending by model.** **Sidebar › Usage › Daily spending by model**
  shows 30 days. Select a day to list the sessions behind it ([#545]).
- **Spending limits.** **Settings › General › Spending limits** sets an optional
  daily or per-session limit in USD. At 80% the message box shows it, and at the
  limit each send asks first ([#520]).
- **Storage per session.** **Settings › Storage** shows, for one session, the
  size of its files and its number of restore points ([#562]).

### Settings and appearance

- **Search settings.** **Settings › Search settings** finds a setting by name or
  keyword, in English or Chinese, for example "budget" or "MCP". General is
  regrouped by intent ([#532]).
- **Text size and density.** **Settings › General › Browser preferences** offers
  four text sizes and a comfortable or compact density, saved in this browser
  ([#552]).
- **Readable in every theme.** Field hints are readable in dark mode, and
  selections stay visible in high-contrast mode ([#540]).
- **One name per thing.** The interface says "the server" instead of "Core".
  Chinese uses one term for each concept, such as 产物 for outputs and 访问令牌
  for the access token ([#498], [#487]).

### Keyboard and screen readers

- Approval cards read their risk, impact and command, and read a command once.
  Choosing a permission keeps focus on the control ([#525], [#557]).
- Escape closes the session panel, and focus returns to the button that opened
  it. The elapsed-time counter is no longer announced every second ([#514]).
- Opening the panel moves focus into it. **Changes** rows read as "operation:
  path" ([#568]).
- On a phone, focus returns to the message area after an approval. Download
  buttons keep focus. Preview buttons name their file ([#542], [#534], [#493]).

## Verified in the 1.0 candidate

On web `a72a49b` and Octos `2a0be53`, a desktop Chat delivered a Markdown file
that matched the downloaded copy byte for byte. Searching for the filename
opened its preview in **Recent outputs**. Returning to the source Chat restored
the unsent draft. A message held during a Core restart survived a page reload
and went out once when the user chose **Send**.

In Code, the assistant repaired a sample project and all three project tests
passed. A separate 390 px touch browser reopened the same session, showed its
diff and stopped an active desktop turn. A browser-fixture check also combined a
saved template, output search, bulk archive and restore, and an offline draft in
one session-switching workflow.

## Upgrade from v0.22

Upgrade the app first, then Octos. The app needs no Octos upgrade to start: on
v2.0.3 it runs Code mode and labels what needs a newer server. The app moves
nothing on the server:

- Sessions, chats and their files stay on the server.
- Unsent drafts and preferences stay in the browser, as long as you open the app
  at the same address.

The [upgrade guide](upgrading.md) has the commands, a backup checklist and the
rollback steps.

## Known issues and workarounds

- **Chat mode needs Octos v2.1.0, which is not published.** On an older server,
  **Chat** is disabled and says why. Code mode works on v2.0.3.
- **Not tested on a real phone or in Safari.** Phone checks used Chromium and
  WebKit at 390 × 844 in automated browsers. The Safari check before release is
  still open. If something misbehaves on an iPhone or a Mac, use Chrome, Edge or
  Firefox, and report it with **Settings › General › Copy diagnostics**.
- **Screen readers are partly verified.** Keyboard use was walked in Chat and in
  Code's panel. A real Orca run was not possible on the test machine; the Code
  checks read the accessibility tree instead. NVDA, JAWS and VoiceOver were not
  tried. If you can't read a diff with your reader, attach the
  [terminal client](../README.md#share-a-session-with-the-terminal) to the same
  session and review it there.
- **Choosing a folder can fail silently.** This happens on Octos v2.1.0 with a
  folder that contains the Octos data folder (`~/.octos`) but is not your own
  home folder. An example is a home directory under `/data`. Selecting **Use
  this folder** for it does nothing. Choose a project subfolder instead, or type
  the path under **Enter path manually**, which shows the reason.
- **Sessions in your home folder can't be opened on v2.1.0.** Sessions you
  started with your home folder as the workspace stay on disk. Export the ones
  you need before upgrading Octos; the [upgrade guide](upgrading.md) has the
  steps.
- **Snapshots are off by default, so changes have no undo point.** To turn them
  on, edit the profile file on the server, `~/.octos/profiles/<profile>.json`.
  Under `config`, add `"snapshots": { "enabled": true }`, then restart
  `octos serve`. Reopening the session is not enough.
- **Performance has measured limits.** With 1,000 sessions in 200 workspaces,
  the first switch to a session in a fresh phone page took 281–307 ms at 4× CPU
  slowdown. The desktop's first screen showed the conversation at about 526 ms.
  A 360-turn session took about 3 s to open before [#511] and [octos#3408], and
  about 1.5 s with both; the Octos half is not merged yet. Right after Octos
  restarts, opening it can still take more than 2 s. Larger histories were not
  measured. To get there faster, use **Search sessions** instead of scrolling,
  and delete sessions you no longer need: **More actions › Delete…** on the
  session row.
- **Nothing can be installed from the default skill registry.** Its entries do
  not record a reviewed commit, so reviews show why. On the server, set
  `OCTOS_SKILLS_REGISTRY_URL` to a registry that records reviewed commits.
- **Office files can't be attached.** Save them as PDF or CSV first.
- **Chats can't use connectors.** Switch to Code for work that needs one.
- **Dictation needs the browser's speech recognition.** Without it there is no
  **Hold to talk** button; use the phone keyboard's dictation instead.
- **Notifications arrive only while the tab stays open and connected.** There
  are no push notifications.
- **Spending limits are kept in this browser.** They warn only in this browser;
  other browsers and the terminal are not limited.
- **Some memory isn't editable here.** Daily notes are read-only. Reference
  documents and entities can't be deleted from the page. Search stops at 50
  results.
- **ChatGPT imports have limits.** The reader takes one file of up to 64 MiB, in
  the ChatGPT format only. Browsers with only a standard file picker ask for the
  file again after a reload, so keep the export file.
- **Chats can't edit a sent message.** **Edit and resend** is unavailable in a
  chat, because the server can't branch a managed chat. Start a new chat
  instead.
- **Local builds don't identify themselves.** A build made from a checkout
  reports `dev` / `unknown` in `octoscode-web-build.json`. Deploy a release
  archive to know exactly what is served.

## Where each item comes from

Every pull request below is merged into `main`. "Accepted" means lead-web
verified the task. "Waiting" means the web part is merged and the task is held
for the Octos change or another check named in it.

| Pull requests                                                  | Task                                                           | Status                                               |
| -------------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------- |
| [#446], [#447], [#460], [#464], [#484]                         | T-0597, T-0599, T-0635, T-0668, T-0731                         | Accepted                                             |
| [#455], [#457], [#463], [#515]                                 | T-0620, T-0630, T-0666, T-0805                                 | Accepted                                             |
| [#500], [#517], [#537], [#502], [#507]                         | T-0762, T-0810, T-0836, T-0767, T-0784                         | Accepted                                             |
| [#469], [#503], [#504], [#486], [#492], [#485], [#526]         | T-0676, T-0776, T-0781, T-0730, T-0740, T-0734, T-0825         | Accepted                                             |
| [#488], [#497], [#509], [#539]                                 | T-0736, T-0759, T-0769, T-0839                                 | Accepted                                             |
| [#546], [#533], [#544], [#529], [#494], [#496]                 | T-0846, T-0832, T-0843, T-0826, T-0753, T-0756                 | Accepted                                             |
| [#549], [#551], [#543], [#559], [#553], [#548], [#495], [#513] | T-0848, T-0849, T-0842, T-0860, T-0854, T-0847, T-0755, T-0804 | Accepted                                             |
| [#511]                                                         | T-0790                                                         | Waiting for [octos#3408]                             |
| [#519], [#535]                                                 | T-0809, T-0833                                                 | Waiting for [octos#3413], [octos#3425]               |
| [#560], [#510], [#538]                                         | T-0861, T-0792, T-0837                                         | Accepted                                             |
| [#451], [#475], [#474], [#480], [#470], [#472]                 | T-0612, T-0693, T-0691, T-0707, T-0682, T-0687                 | Accepted                                             |
| [#547], [#506], [#476], [#454], [#456]                         | T-0845, T-0786, T-0695, T-0613, T-0629                         | Accepted                                             |
| [#554], [#567], [#508], [#570], [#518], [#527]                 | T-0852, T-0864, T-0791, T-0865, T-0811, T-0827                 | Accepted                                             |
| [#550], [#564], [#499]                                         | T-0850, T-0763                                                 | Accepted                                             |
| [#481], [#569], [#479], [#482], [#453], [#471], [#473]         | T-0711, T-0867, T-0704, T-0710, T-0613, T-0685, T-0688         | Accepted                                             |
| [#452], [#524], [#516], [#505], [#501], [#558]                 | T-0613, T-0823, T-0803, T-0783, T-0768, T-0859                 | Accepted                                             |
| [#545], [#520], [#532], [#552], [#498], [#487]                 | T-0844, T-0812, T-0831, T-0853, T-0758, T-0735                 | Accepted                                             |
| [#562]                                                         | T-0863                                                         | Waiting for an Octos storage-cleanup proposal        |
| [#540]                                                         | T-0838                                                         | Waiting for the IM status page to be checked         |
| [#525], [#557], [#514], [#568], [#542], [#534], [#493]         | T-0821, T-0857, T-0802, T-0868, T-0840, T-0822, T-0743         | Accepted                                             |
| [#571]                                                         | T-0866                                                         | Accepted                                             |
| [#512], [#530], [#531]                                         | T-0798, T-0828, T-0829                                         | Waiting for [octos#3410], [octos#3421], [octos#3422] |

The other merged changes are tests, CI and documentation: #448–#450, #458, #459,
#466–#468, #477, #478, #483, #490, #541, #556, #563, #565 and #566.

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
