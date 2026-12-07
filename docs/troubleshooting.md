# Troubleshooting

## Reading an error message

An error message says what did not happen first, then what to do next. When the
next step is yours, it names the place to fix it. When the cause is the server,
the connection or something Octoscode cannot tell, the message does not ask you
to change your input; it offers **Try again** when trying again can work, and
points to the diagnostics.

- **Try again** repeats the request that failed. For a turn it reads **Retry
  this turn** or **Continue from here**, and says when retrying could repeat
  work.
- **Technical details** opens with a click, or with Enter or Space from the
  keyboard. It holds what the server or the browser said, unchanged except for
  redaction, and whatever identifies the failure: the error code, the server's
  reason (kind), the request method and its ID on this connection, and the turn
  ID. The turn ID is the one in the server's session history.
- **Copy diagnostics**, inside Technical details, copies a JSON report: the web
  and server versions, the browser, the connection state, and this failure. Home
  folder names and token-like values are replaced, and the access token is never
  included. Paste it into a bug report or send it to whoever runs the server.
  **Help › Copy diagnostics** copies the same report without a failure.

## The browser cannot connect

- Confirm `octos serve` is running and `/health` responds from the browser's
  network location.
- Use `https://` for a remote endpoint; the client derives `wss://`.
- Configure the Web origin in `OCTOS_APPUI_ALLOWED_ORIGINS`.
- Confirm the reverse proxy forwards `Upgrade` and `Connection` for
  `/api/ui-protocol/ws`; serving the static page successfully does not prove the
  WebSocket route works.
- Re-enter the token if the tab was closed. It survives a refresh in the same
  tab but is intentionally absent from `localStorage`.

The connection gate asks only for server origin and token. If it reports “Could
not connect,” fix authentication or network reachability there; Workspace and
Session choices appear only after the product opens.

## A workspace path does not open

Open **Add workspace** from the left sidebar and enter a path on the
`octos serve` host, not on the browser computer. Core's Workspace-root and
filesystem policy remains authoritative. A recent Workspace may also have moved
or been deleted since the browser remembered it. There is currently no
individual edit/remove action for a recent path. Enter the corrected path with
**Add workspace**; **Forget server** clears the whole tab-scoped recent list
when you need a full reset.

Typing a path in Chat does not select a Workspace. Absolute paths containing a
directory separator remain ordinary prompt text. A slash-shaped command that is
not in the Web command registry fails closed and is never sent to the model;
recognized `/commands` are resolved locally.

## Workspaces or Sessions are missing from the sidebar

Current Core builds do not provide a complete server-wide Workspace catalog.
When `session/list` returns a Workspace/Profile-attested response, the sidebar
shows that Workspace's Session history and merges references confirmed in this
tab. Two Sessions with the same Workspace path remain separate rows. An older or
unscoped response falls back to tab-confirmed references only. Core rc.9 can
route an unscoped/admin `session/list({cwd})` through `_main` instead of the
Workspace's coding Profile, or silently ignore cwd, without reporting the
effective scope. The Web rejects those rows instead of placing them under the
wrong Workspace. A new tab begins with no Workspace recents or confirmed Session
refs even though the durable server has other work; only the endpoint survives.

Use **Add workspace** with the server path. This creates a fresh Session and
makes the path available as a recent navigation hint; it does not import a
client-side Workspace object or guarantee discovery of older Sessions. Do not
copy browser storage between deployments. A complete server-owned catalog is
tracked in [octos#2146](https://github.com/octos-org/octos/issues/2146).

Changing `appui.sessions_in_cwd` cannot make the current response authoritative:
the setting is not returned to the client and the list has no effective scope.
This wire-contract gap is tracked in octos#2146.

## A new session does not open

**New session** first asks for a recent Workspace path. Choosing it creates a
fresh Web Session; **Add workspace** does the same after accepting a new server
path. There is no user-entered Session identity and neither action means “resume
the canonical TUI coding Session.” The adapter waits for Core's Profile decision
before forming the profile-routable Web identity. If creation is rejected,
verify that the server path remains accessible and has a usable Octos coding
profile. An empty server may open onboarding or fall back to the terminal setup;
see [Onboarding falls back to the TUI](#onboarding-falls-back-to-the-tui).

Older clients that opened a bare `web-*` identity through an unscoped admin
credential may have created a Session that Core can open but cannot hydrate. The
browser cannot safely guess a Profile and migrate that history; the Core
resolver defect is tracked in
[octos#2162](https://github.com/octos-org/octos/issues/2162).

If Core returned an unambiguous `activate` decision for a fresh Web Session, the
browser opens it automatically. `cross_profile` still asks which Profile to use;
`no_profile` still requires onboarding or the TUI fallback.

Switching and creating Sessions no longer waits for a source turn ACK or an
empty FIFO. Each confirmed record retains its own queue while another Session is
selected. A destination still needs a valid server path/Profile and a successful
scoped open/hydrate; a failed destination does not replace the source view.
Mutation/recovery locks may still disable unsafe actions.

## An older build reports an eight-connection limit

That message belongs to the superseded per-owner-socket implementation. The
retained-record candidate multiplexes Sessions over one authenticated physical
WebSocket and has no eight-Session navigation limit. Verify the served build
identity and reload the current static bundle; do not disconnect healthy running
work merely to free a supposed Session socket slot.

## A background turn stopped after navigation or refresh

Selecting another Session does not close the shared WebSocket or move the source
queue. Check for a socket/proxy failure, daemon restart, or explicit interrupt
if a background turn stops. An empty Session is idle, not completed; only a
retained canonical turn terminal supplies a completed/failed work badge.

Core rc11 still interrupts connection-owned work when the pooled socket closes,
including a `connection_closed` terminal on ordinary connection teardown.
Refresh, tab close, network/proxy loss, and **Disconnect** cannot preserve that
execution. Daemon restart also requires authoritative reconciliation, not a
claim that old work kept running. Ordinary reconnect retains local pending
prompts in memory and pauses dispatch until each Session recovers; it does not
blindly retry an ambiguous sent turn. While the page waits for Octos you can
keep typing: **Send** keeps the message and its uploaded files under **waiting
to send** in this browser, and nothing goes out until you press its **Send**
after the reconnect. If Octos cannot confirm a message it may have received,
**Continue without it** keeps that message there too, marked so that you check
the conversation first. Waiting messages and the message box survive a reload;
queued prompts and files not yet sent with a message do not. Confirmed refs can
survive a same-tab refresh or Disconnect, but are only navigation hints.
**Forget server** or changing endpoint/token identity clears them. Durable
detached execution needs a Core contract, not browser storage.

## Full access cannot be selected

The composer shows only complete permission and network combinations advertised
for the selected Session. Full access is absent or disabled when the server does
not allow it; the browser cannot promote its own authority. When available,
selecting it requires explicit risk acknowledgement. Durable policy and
authenticated administration are tracked in
[octos#2147](https://github.com/octos-org/octos/issues/2147).

## Chat mode is disabled or missing

From octoscode-web 1.0, **Work mode** with **Code** and **Chat** is at the top
of the sidebar unless this browser opted out with the `octoscode-web.two-modes`
value `off`; see [Turn Chat mode off](getting-started.md#turn-chat-mode-off).
Releases up to v0.22 have no Chat mode, and builds of `main` before 1.0 show it
only with the tester preview on; see
[Before 1.0](getting-started.md#before-10-the-chat-preview).

**Chat** is disabled and says the server cannot give every chat its own folder
when the connection lacks `session.work_mode.v1` or `session.chat_workspace.v1`.
Octos v2.1.0 is the first release with both; an older server always shows this.
Upgrade the server
([Upgrade the Octos server](upgrading.md#upgrade-the-octos-server)). It is not a
connection fault, and Code mode is unaffected. The page never falls back to a
shared folder to make Chat work.

**Allow file outputs** appears only in a chat whose permission this tab may
change and whose current permission is read-only, or workspace write with the
network blocked. It is not offered when viewing a chat remotely from a phone, or
when the chat's permission is anything else, such as full access or network
allowed.

After **Allow file outputs** or **Turn off file outputs**, sending waits until
the server confirms the change. Every way of sending waits: Enter, the send
button, and queued messages. If the confirmation never comes, for example when
the request times out or you move to another chat first, the chat says the
server has not confirmed its permission change. Choose **Re-read the server's
permission**: the page shows what the server actually holds, and sending
resumes. Another tab of the same browser changing that chat's permission also
pauses sending in this tab until that change settles.

## A model is missing or Profile default differs from Session runtime

The composer reports the effective model from the selected Session's runtime; it
is not a Session-level selector. **Settings → Models** separately reads the
configured provider/model/routes and, when each Core method is advertised,
offers Test, Fetch models, Save, Delete, and Profile-default selection. Missing
controls mean that operation was not advertised; the Web does not infer it from
another model capability.

**Fetch models** is only provider discovery. Some compatible inference routes do
not expose a model catalog, so an empty or unavailable result does not prove
that the API key is wrong. Keep the manually entered model id and use **Test**
to verify the exact draft. For GLM-5.3-Flash, the exact id is `glm-5.3-flash`.

A saved API key is intentionally never displayed again. A blank field with a
configured indicator means Core has a value; leave it blank to reuse that key,
or enter a new key to replace it. The Web never stores it in browser storage and
Core returns only `has_api_key`. This does not imply that Core encrypts the
server-side value.

If Settings says a restart is required, the saved Profile default and the model
served by the current Octos process are intentionally shown as different values.
Restart Octos before expecting new turns to use the default. A true
Session-scoped override is tracked in
[octos#2148](https://github.com/octos-org/octos/issues/2148).

Core removed the legacy WiseModel defaults for `kimi-k2.5` in
`instruction_strong` and `kimi-k2.6` in `fast_chat`. Lane preferences apply to
matching Session topics when `config.adaptive_routing.enabled` is `true`. To
keep either preference, keep the model in the Profile's chain and add its
provider/model pair under `config.lane_routing.lane_models` in the server's
Profile JSON. Use the configured provider family in each pair. For example, for
Kimi models configured through a `custom` WiseModel route, merge this fragment
into the existing Profile:

```json
{
  "config": {
    "lane_routing": {
      "lane_models": {
        "instruction_strong": [["custom", "kimi-k2.5"]],
        "fast_chat": [["custom", "kimi-k2.6"]]
      }
    }
  }
}
```

Each nonempty list replaces that lane's defaults. Include any other candidates
you want to keep in the same list. If none matches, Core uses the Profile's
normal model chain. Restart Octos to load the change.

Web and the pinned TUI have no inference-override editor. Core rc11 nevertheless
supports typed per-model `temperature`, `top_p`, `context_window`, reasoning
defaults, and compatibility hints; Web preserves those configured values while
editing a provider. If an entry contains fields this editor cannot preserve,
edit it through Core configuration instead. `max_output_tokens` belongs to the
Profile gateway and is rejected by the model upsert contract. The separate
`/thinking` control snapshots reasoning effort into new and queued Session
turns.

If using GLM Coding Plan, confirm that your tool is in Z.AI's
[official supported-tool list](https://docs.z.ai/devpack/tool/others). Octos is
not currently named there; use the normal API endpoint unless Z.AI has granted
separate authorization.

## Recovery is stuck

The app pauses prompts until hydrate and durable cursor replay agree. A gap,
lossy replay signal, or wrong-session envelope causes another authoritative
hydrate instead of continuing with partial state. When it cannot restore the
session by itself, the banner says so and offers **Try again**, which asks the
server for the session again, and **Copy diagnostics**. If that keeps failing,
verify server availability and disconnect/reconnect explicitly. Clearing browser
storage cannot repair the server ledger and can remove saved unsent drafts,
navigation references, and preferences.

## Onboarding falls back to the TUI

Browser onboarding appears only if the server advertises the complete solo
onboarding method set; the client does not guess missing provider APIs. Without
it the page shows **This server cannot onboard from the Web** and tells you to
run **`octos init`** on the server, then reconnect. For a server on your own
machine, you can instead restart `octos serve --solo` and finish setup in the
Web. Upgrade Core if it is older than v2.0.3.

## A slash or bang command is unavailable

Unknown slash commands fail closed. `!` executes on the TUI host and therefore
cannot be emulated safely by a browser. Use the TUI for host shell commands.

The expanded parity surface is still a candidate. **Refresh blackboard** in
`/peer` is deliberately read-only. `/gather [all|slug…]` instead reads peer
results and queues a synthesis prompt in its originating Session; empty results
create no turn. A blocked/stale receipt does not silently retry. A blackboard
read is not synthesis completion; see [Feature parity](feature-parity.md) for
current acceptance and remaining gaps.

## A transcript image shows only alt text

Remote model-authored images are not loaded automatically because they can leak
the browser's network identity without a user gesture. Explicit HTTPS links
remain clickable.
