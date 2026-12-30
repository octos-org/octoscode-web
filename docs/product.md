# Product scope

octoscode-web is the browser sibling of the Octoscode TUI. It is a focused Web
workspace for work an agent does in a server folder: coding, and office
deliverables such as reports, cleaned-up tables, and slide outlines. A request
goes in, the agent works in that folder, and the result comes back as files the
user can check. It preserves Octoscode's command and state semantics; Octos Core
remains the runtime and source of durable truth.

Office work widens who the product is for, not what the browser owns. The
browser still runs no agent, tool, or document pipeline; it presents what the
server does in the chosen folder.

## Product principles

1. **Same action, same meaning.** Launch, commands, prompt queueing,
   interruption, approvals, questions, and session transitions follow Octoscode
   rather than inventing a second browser dialect.
2. **The server owns work.** Sessions, permissions, diffs, plans, tasks,
   artifacts, cost, and replay are projections of `octos serve` state.
3. **Capabilities are runtime truth.** Optional controls appear only when the
   connected server advertises them. Safety-bearing ambiguity fails closed.
4. **Recovery is a product invariant.** Reconnect includes hydrate, cursor
   replay, deduplication, session scoping, and gap handling.
5. **A focused surface wins.** The app does not inherit the voice, home,
   learning, Studio, slides, sites, admin, or cloud shell from `octos-web`.
6. **Behavior from Octoscode, product language from DSH.** DeepSeek Harness is
   the audited visual and browser-product reference, not the runtime base.
7. **Authentication is not work selection.** Connecting identifies an Octos
   server; Workspace and Session choices happen inside the product shell.

## Code and Chat modes

The product is moving to two modes in one app, switched at the top of the
sidebar (also in the phone drawer). Chat mode is not the Chat view below, which
shows a Session's conversation in either mode. Switching back to a mode reopens
the Session it last had selected in this tab, also after a reload, once the
server's list shows it is still there. If the server no longer lists it, nothing
is opened and the mode's home says so.

- **Code** is the product described on this page: pick a folder on the server,
  then work in it under the Session's permission, network setting, and
  approvals. It needs Octos v2.0.3 or newer.
- **Chat** is for everyday work that needs no folder, such as a weekly report or
  a cleaned-up list. Each chat gets a folder that the server assigns to it
  alone; the page never asks for or shows a path. A new chat starts read-only
  with the network blocked, answers stay inline, and the side panel shows only
  Outputs. Saving files takes an explicit **Allow file outputs**, which asks the
  server to make that one Session workspace-write with the network still
  blocked, and **Turn off file outputs** returns it to read-only. Either way the
  chat sends nothing until the server has confirmed the change and the page has
  read it back. If no answer comes, the chat stays paused until you re-read the
  server's permission; the change is never sent again on its own.

From octoscode-web 1.0, both modes are on by default; a browser can opt out with
the `octoscode-web.two-modes` value `off`
([how](getting-started.md#turn-chat-mode-off)). **1.0 has not been released
yet**: releases up to v0.22 have Code mode only, and builds of `main` before 1.0
keep Chat behind a per-browser preview flag that is off by default. Chat also
needs a Core that offers `session.work_mode.v1` and `session.chat_workspace.v1`
to this page, which Octos v2.1.0 is the first release to do. Without both, the
page shows a disabled Chat button that says the server cannot give each chat its
own folder; it never falls back to a shared folder. Core reports only the
features a connection asks for: a page with Chat on asks for both when it
connects, and with Chat off it asks for neither. Before Chat mode can open to
users:

- Core must ship the per-chat folder (T-B,
  [octos#3256](https://github.com/octos-org/octos/pull/3256)), the Session
  ownership check on permission changes
  ([octos#3284](https://github.com/octos-org/octos/pull/3284)), and read-only
  that survives a Core restart
  ([octos#3285](https://github.com/octos-org/octos/pull/3285)). The Session
  work-mode field (T-A,
  [octos#3255](https://github.com/octos-org/octos/pull/3255)) is already in Core
  main.
- A permission safety review (T-0623) of the merged Core and Web must pass on a
  real Core, then the [flag drill](release-1.0-flag-drill.md) must be run in a
  designated test environment with evidence.

Chat mode's full flow, file outputs included, has passed against the
repository's protocol fixture (simulated files) and, since the Core
preconditions merged, on an isolated real Core build from main where the server
really writes and really refuses files. The permission path has also passed an
independent real-Core security review. Neither run proves real model quality,
and neither opens Chat to users: the flag stays off until the release gate below
is cleared. Chat sources reuse the existing attachments (pasted text, images,
Markdown, CSV, PDF; no Office files), and the network stays blocked in Chat
mode. The release that opens it to users is planned as octoscode-web 1.0; its
[release notes](release-notes-1.0.md) are written but not yet published.

## Supported surface

| Area          | Current behavior                                                                                                                  |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Modes         | Code is the surface below. Chat is a preview behind a per-browser flag and two Core features; see Code and Chat modes above.      |
| Connection    | Origin/token authentication gate, durable origin only, same-tab selected-Session restore, and Settings disconnect/forget.         |
| Start         | Empty Session home: code/general templates fill the composer (never sent, never raise permission); last-Session link.             |
| Navigation    | Workspace/Session sidebar with search, tab-confirmed Session refs, grouped or flat views, create, switch, and Settings.           |
| Onboarding    | Two-step provider setup with domestic recommendations, advanced identity, custom endpoints, test-before-save, and TUI fallback.   |
| Conversation  | Durable Chat with readable tool steps, per-turn file/token summaries, prominent failures, safe GFM, and streaming Markdown.       |
| Trajectory    | Session-local plan, runtime policy, task lifecycle, bounded output, cancellation, and paged artifact/file previews.               |
| Decisions     | Approvals with action/impact/risk, explicit deny/session/once choices, questions, and one-click write on a read-only denial.      |
| Coding safety | Server-confirmed permission/network choices beside the composer, dangerous-access acknowledgement, and diff review.               |
| Session panel | Beside the chat (a drawer on phones): live plan, folders plus files this Session changed, non-modal diffs, and outputs.           |
| Models        | Effective Session runtime status in the composer; capability-gated provider configuration and Profile defaults in Settings.       |
| Skills        | Capability-gated installed-skill list, reviewed install and remove, typed action invocation, and background job progress/results. |
| Memory        | Capability-gated overview, search, ingest, export/import, and per-entry edit/delete; request/promote only when advertised.        |
| Connectors    | Manage HTTP and allowlisted stdio MCP connectors, sign them in with OAuth; saved-but-not-loaded ones stay visible.                |
| Scheduled     | Sidebar page: preset schedules, task templates, Cron under advanced; next run, last real result, jump to it.                      |
| Expert teams  | Sidebar page: built-in teams of three run side by side as peer sessions; per-member state, results, stop, merge into the chat.    |
| Workspace     | Folder-first picker with manual path fallback, server-confirmed paths, same-cwd Sessions, and per-Session drafts.                 |
| Usage         | Context, token, and cost from typed server state; a labelled pre-send token estimate, never a pre-send price.                     |
| Recovery      | Hydrate, cursor resume, dedupe, replay-loss detection, gap repair, reconnect, and explicit uncertain or interrupted state.        |

Skills install only as reviewed. When Core advertises
`profile.skills.reviewed_install.v1`, the page shows what the server reports
about a source (origin, version, permissions, code that will run) and offers
Install only when Core can pin the reviewed commit and content digest; the
server installs exactly that and refuses if the source changed. Sources that
cannot be pinned, including the default public registry entries today, can be
reviewed but not installed, and the page says why. The browser itself never
installs executable tools or dependencies, and the older branch-following
install method is not used.

Memory entries can be edited and deleted (with confirmation) when Core
advertises `memory/entries`, `memory/edit`, and `memory/delete`; every change is
read back from the server, and a version conflict keeps the draft. Older Cores
stay read-only and say so. Remember-this uses the explicit ingest RPC; accepted
request/promote responses are described as accepted or staged, never as
completed writes.

Delivered files, supervised-task artifacts, and files explicitly written by
`write_file`/`edit_file` share an inline preview component. Tool arguments must
carry the path; result prose is never scraped to invent an artifact. PDF and CSV
parsers load only on demand; PDF pages, CSV rows, and long text are bounded
rather than dumped into one DOM. HTML and SVG previews use opaque-origin frames
with scripts, forms, external requests, and credential access disabled. For
PPTX, Play opens the presentation full screen or fills the browser window when
fullscreen is unavailable. DeckCraft renders the slides locally on demand. Click
builds show their end states. Continuous transitions and embedded media playback
are unsupported. Unsupported or oversized files offer Download. File bytes come
from the authenticated Session blob API, and copy-path/download controls never
put the server token in a URL.

A connector signs in through Core's `mcp/oauth/*` methods. Core runs the OAuth
exchange and keeps the tokens; the page opens the provider's sign-in page in a
window cut off from it (`opener` cleared before the provider loads) and hands
Core the address the provider returns to. That address arrives at
`/oauth/mcp/callback` on this origin, is taken off the address bar before the
first render, and reaches the waiting page over a same-origin
`BroadcastChannel`, matched by its OAuth `state`. If Core refuses this origin as
the return address, or the app is not served at the origin root, the person
pastes the address instead (Core's `manual_callback_url`).

An expert team is one `peer/prepare` with a named member per expert, then the
ordinary `session/open` and `turn/start` for each member; the page invents no
team protocol. Every member stages the same team brief, whose first line names
the template and the team, and is started with its own angle. The team is read
back from `peer/gather` alone (member names, results, `last_outcome`), so it
survives a refresh; live states come from the members this tab opened. A member
stopped before its turn ends leaves no record on the server, so after a refresh
it shows "No result yet" rather than a guessed state. Merging reuses the gather
turn in the current conversation, limited to members with a result and naming
the rest. Members are asked, not forced, to only read files.

`mcp/status/list` only shows what the running server loaded, and on a profile
loaded at startup a change waits for a restart, even though Core also sends
`effective_from: "next_turn"`. So the connector page keeps a saved connector in
memory, says what it is waiting for, and hands over once the server lists it. A
page refresh loses the row until then, because nothing lists saved config.

A scheduled task's `last_status` only says its Session accepted the run, so the
list reads the outcome from the turn that run started. Turns do not record which
job started them; the list pairs them by time, so a person's turn started in the
same moment could be read as the run. A task that only delivers text (`notify`)
shows nothing in a web Session, so the page does not offer it.

The expanded candidate also exposes capability-gated native peers and gather,
agents/goals/loops/monitors, context/cache/compaction, snapshot undo,
rewind/fork, native review, tool/MCP inventory, skills, and research lanes.
`/thinking` captures per-Session reasoning effort in new queued turns; files
dropped, pasted or picked (also `/attach`) upload straight away and wait in the
composer: up to ten per message, four of them images (20 MiB each), the rest
PDF, CSV, Markdown or plain text (50 MiB each). Office files are refused with an
explanation. These controls do not imply full TUI parity or a passed live soak;
acceptance is tracked in [Feature parity](feature-parity.md).

Transcript rows are a bounded browser rendering projection, not the durable
history store. When older rows fall outside that window the first visible row
states how many were omitted and points back to server hydrate. Model-authored
remote images render as alt text rather than making an automatic cross-origin
request; explicit links remain user-initiated.

The connection gate asks only which Octos server to authenticate to. Inside the
product, the user-facing hierarchy is **Workspace → Session**. Workspace is the
coding object: it groups durable Sessions by a path on the Octos server. There
is no separate generic “Object” type or browser-owned session database. The
selected Session owns its Chat and Trajectory views and its permission control.
The composer also reports the model served by that Session's runtime; it does
not present a Session-only model override.

Current Core builds do not expose a complete server-wide Workspace/Session
catalog. The browser remembers a bounded list of recent server paths and the
minimal `(workspace_root, active_profile_id, session_id)` references that this
tab has successfully opened. A local last-opened timestamp orders those rows. It
does not cache Session titles, prompts, transcripts, model output, or other
durable projections. Multiple confirmed Sessions may share one Workspace path
without replacing each other.

When `session/list` returns a Workspace/Profile-attested response, the sidebar
shows that Workspace's Session history and merges the tab-confirmed references.
Older or unscoped responses fall back to tab-confirmed references only. Core
rc.9 can silently ignore the requested cwd and lose the target Profile for some
unscoped/admin `session/list({cwd})` calls; its response does not echo either
effective scope, so the Web rejects those rows. A new tab can reopen an exact
saved conversation link after authenticating, but cannot browse a complete
server-wide Session directory. The remaining scoped-catalog work is tracked in
[octos#2146](https://github.com/octos-org/octos/issues/2146).

## Session navigation and running turns

Each confirmed Session retains one controller, FIFO, interaction ledger, cursor,
and bounded transcript projection in the current tab. Several Sessions may run
simultaneously, and switching or creating a Session is independent of another
Session's queued prompts or pending start acknowledgement. The source queue
drains on its own terminal events, not on selection. Returning selects that
retained projection; reconnect still requires authoritative hydrate/replay. An
unresolved turn-recovery state still blocks navigation until the user checks its
status, so ambiguous dispatch evidence is not abandoned.

Approvals and questions remain attached to their exact Session and generation. A
background waiting badge does not resolve them in the selected Session.
Running/waiting states take precedence over retained terminal evidence; an empty
or metadata-only Session has no completed-work badge. Candidate open failure
leaves the source view intact. Stop and other mutations still require their own
current authority and readiness checks. A fresh unambiguous `activate` decision
opens automatically; `cross_profile` and `no_profile` remain explicit choices.

All retained Sessions share one physical authenticated WebSocket. The old
eight-owner-connection cap and ACK navigation guard no longer govern this
candidate. Native peers use server-staged identities and the same record engine;
hosting a background master's peer does not change focus. **Refresh blackboard**
reads Profile-wide peer results. `/gather [all|slug…]` additionally composes a
bounded synthesis prompt in the originating master's FIFO, not an invented
browser agent fleet.

Core rc11 still interrupts connection-owned work on transport loss. Refresh, tab
close, network/proxy loss, and manual **Disconnect** are not detached
continuation. Ordinary reconnect preserves in-memory queues but suspends
dispatch until each record is rehydrated and reconciled; a failed/interrupted
turn is not blindly resubmitted. Reload loses queued prompts and image drafts.
Disconnect retires records but keeps confirmed navigation refs. **Forget
server** or changing endpoint/token identity clears those refs, recent Workspace
paths, and tab-scoped drafts. The downloadable runtime baseline is defined by
[`core-runtime.json`](../packages/client/core-runtime.json); feature acceptance
requires its own evidence.

Unsent composer drafts survive refresh and tab close. After authenticating
again, opening the same Session restores its text for the server-confirmed user.
Drafts are browser editing state, not server transcript history, and are never
automatically submitted on restore. Forget clears that user's saved drafts;
changing credentials clears the current editing view without deleting another
user's saved text. Pending queued messages are still tab-runtime state and are
not restored after a full reload. Storage failures preserve in-memory editing
and show a warning; an older persisted draft can remain when the browser refuses
an update or deletion. Forgetting reports failure if the browser refuses to
clear saved data. When inserting a new nonempty draft at the cache's 50-entry
threshold, the cache evicts its oldest insertion and attempts to remove the
saved copy. Updating an existing entry does not reorder it. Restore suppresses
durable deletion while rebuilding the cache. See
[ADR 0021](adr/0021-user-scoped-durable-composer-drafts.md) for storage scope,
restoration, and cleanup.

The tab title counts unseen background responses that complete or need input.
General Settings offers an explicit desktop-notification opt-in. Notifications
contain generic status text, not prompts, file paths or output; replaying
history does not notify again. A hidden current Session uses explicit turn
terminal events, never the disappearance of a local queue, to detect completion.

Settings opens from the bottom of the sidebar. General shows the active server
and Workspace and provides Disconnect and Forget server. When the server
advertises `server/shutdown` (a local `octos serve --solo`), General also offers
a confirmation-guarded Stop server that disconnects the tab on success. Models
distinguishes the Session runtime model from the active Profile default. It
reads Core's configured primary and fallback models and, when the corresponding
methods are advertised, can add, edit, test, discover, save, select, or delete a
provider/model/route entry. The editable route fields are label, base URL,
credential environment name, and protocol. Provider discovery supplies model id
suggestions; it does not remove the manual model-id path.

The provider API-key field is write-only. Its value exists only in the current
open editor and request, and is sent to Core for Test, Fetch models, or Save.
Core owns the saved credential and returns only `has_api_key`; the Web does not
retrieve it or claim anything about Core's storage encryption. Leaving the field
blank for a configured route preserves and reuses the Core-owned key. Save tests
the exact draft before mutating the Profile, and Delete requires confirmation.

Changing the Profile default affects every Session using that Profile and can
require an Octos restart; it is not a Session-scoped choice. The inspected rc11
AppUI contract supports typed per-model `temperature`, `top_p`,
`context_window`, reasoning defaults, and compatibility hints. Neither the
pinned TUI nor Web offers an editor for those overrides. Web preserves known
configured values when editing a provider and blocks edits it cannot preserve
safely. The separate `/thinking` control captures per-turn reasoning.
`/activity` searches confirmed Sessions and reads their task snapshots in
batches of four while its dialog is open. It refreshes ten seconds after each
scan completes and stops polling when closed; it never opens Sessions to
discover work. See [ADR 0022](adr/0022-activity-for-confirmed-sessions.md).
Tool/MCP, skills/research, context, history, and peer controls open scoped
product panels rather than a raw RPC console.

## Deliberate non-goals

- Running an agent, model, tool, sandbox, plugin, or durable store in the
  browser.
- Importing the DSH/Cordis host runtime or the old `octos-web` application.
- Voice, camera, smart home, Learn, Studio, slides, sites, or administration.
- PTY terminal emulation, a full code editor, or a general repository filesystem
  API.
- Loading arbitrary third-party JavaScript into the client.
- Guessing unsupported capabilities or reconstructing server truth from prose.

## Forward work

The current self-hosted slice has bounded recovery and execution guarantees. The
expanded product is an acceptance candidate, not a blanket parity pass. Fixture
results and limited real-Core checks must remain distinct from the
multi-Session/native-peer live soak. Broader parity also depends on explicit
Core contracts rather than more client-side inference:

- Generate request, result, and event payload types from a machine-readable Core
  schema
  ([tracking issue #1](https://github.com/octos-org/octoscode-web/issues/1)).
- Add a persistent Core Workspace/Session object model with globally addressable
  descriptors ([octos#2146](https://github.com/octos-org/octos/issues/2146)).
- Make durable Session policy/full-access administration and Session-scoped
  model choice explicit Core contracts
  ([octos#2147](https://github.com/octos-org/octos/issues/2147),
  [octos#2148](https://github.com/octos-org/octos/issues/2148)).

These are upstream contract boundaries, not invitations to add a transcript
store or a second event dialect. The current decisions are
[retained Sessions](adr/0020-retained-sessions-on-a-shared-transport.md),
[durable drafts](adr/0021-user-scoped-durable-composer-drafts.md), and
[on-demand Activity](adr/0022-activity-for-confirmed-sessions.md). The
[ADR index](adr/README.md) links their historical predecessors.
