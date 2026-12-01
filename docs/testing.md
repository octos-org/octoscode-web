# Testing and verification

Use the smallest gate that proves the change while developing, then run the
complete gate before review. A fixture pass is not live Core or model evidence.

| Gate                  | Command                                         | Proves                                                                             |
| --------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------- |
| Unit                  | `pnpm test`                                     | parsers, reducers, ownership state machines, and components                        |
| Types and lint        | `pnpm typecheck && pnpm lint`                   | package boundaries and exhaustive cases                                            |
| Repository policy     | `pnpm policy:verify`                            | UI tokens, style ownership, and ADR metadata                                       |
| Product browser       | `pnpm test:e2e`                                 | production browser behavior against the deterministic fixture                      |
| Cross-browser smoke   | `pnpm test:e2e:cross-browser`                   | Firefox/WebKit connect, send, durable history, drafts, theme and keyboard Settings |
| Fixture soak          | `node scripts/soak-fixture-e2e.mjs`             | synthetic multiplexed protocol and durable fixture contract                        |
| Live model (opt-in)   | `pnpm test:e2e:live`                            | real Core, runtime model, tools, turns, and tab restore                            |
| Generated contract    | `pnpm contract:verify`                          | Core vocabulary matches the immutable source pin                                   |
| Released Core runtime | `OCTOS_BINARY=/abs/octos pnpm integration:core` | a matching released Core completes the critical flow                               |
| Deployment            | `pnpm build && pnpm deploy:verify`              | artifact, CSP, nginx contract, and size budgets                                    |
| Complete local gate   | `pnpm check`                                    | all deterministic non-browser gates                                                |

The deployment verifier measures uncompressed bytes in the production build. It
counts JS and CSS linked by `index.html` (including module preloads) and
separately sums every file in `apps/web/dist`, including lazy chunks, fonts,
workers and data files. Each limit allows 5% above its measured baseline.

| Scope              | Baseline (bytes) | Limit (bytes) |
| ------------------ | ---------------: | ------------: |
| Initial JavaScript |          285,103 |       299,358 |
| Initial CSS        |           26,046 |        27,348 |
| Full distribution  |       15,726,214 |    16,512,524 |

If a build exceeds a limit, reduce the assets or explain in the PR why the
additional bytes are necessary and propose a new limit for review.

[`apps/web/TESTS-KEPT.md`](../apps/web/TESTS-KEPT.md) lists the apps/web unit
tests that stay; apps/web unit tests not on it are slated for deletion.

Install Chromium once with `pnpm exec playwright install chromium`. The browser
gate defaults to bundled Chromium; opt into an installed release channel with
`OCTOSCODE_E2E_CHANNEL=chrome` or `msedge`.

Product tests build and serve a fixed production artifact through Vite preview,
not HMR. Set `OCTOSCODE_E2E_SKIP_BUILD=1` only after building the intended
`apps/web/dist` artifact. The gate owns both fixture and preview ports and
refuses to reuse an existing server. Override occupied ports with
`OCTOSCODE_E2E_FIXTURE_PORT` and `OCTOSCODE_E2E_WEB_PORT`; the fixture origin is
injected during the build. A prebuilt artifact must match the desired connection
defaults, although tests explicitly enter their fixture origin.

Install Firefox and WebKit with `pnpm exec playwright install firefox webkit`
for the small continuous smoke lane. Its separate config keeps the Chromium-only
Long Animation Frames gate in the main suite. The default fixture hydrates a
fixed durable transcript; smoke verifies that known history and unsent drafts
reopen. It does not prove that every newly generated fixture response was
persisted. Scenario-specific recovery tests and the real Core gate supply that
evidence. Keyboard and accessibility assertions do not claim real VoiceOver,
NVDA or physical-mobile coverage.

## Test growth ratchet

The `check` job runs `scripts/test-growth.mjs`, which fails a pull request or
merge group that adds test lines on net; a push to main only reports.
`node scripts/test-growth.mjs --base origin/main` shows the same numbers
locally.

1. Offset new test lines inside the same pull request first: delete duplicated
   setup or assertions, or tests the keep list no longer holds. Do not weaken
   assertions or drop key guards to pass the ratchet.
2. When growth cannot be offset, the pull request description lists what each
   added test guards and why it cannot be offset.
3. A human author's own `test-growth-approved` label does not count (shu,
   11-27). A reviewer other than the author (another person, or `anantheparty`
   on someone else's pull request) may approve any growth; removing the label
   withdraws the approval, a bot's label never counts, and a missing PR author
   fails closed.
4. On agent pull requests (authored by `anantheparty`), up to 150 test lines on
   net lead-web reviews the justification and adds `test-growth-approved` as
   `anantheparty`, then re-runs the job. Above 150 lines, `anantheparty`'s label
   does not count on its own pull requests (shu, 11-25): only another person's
   label counts, so such a pull request goes back to its author to cut the
   growth to 150 or less.
5. Only lead-web adds this label on agent pull requests. No agent adds it to its
   own pull request. Every agent works as `anantheparty`, so the script cannot
   tell lead-web from any other agent; this rule is procedure, not code.

`scripts/test-growth.test.mjs`, run by `pnpm test`, pins who may approve at the
150-line boundary.

## Multi-Session browser gate

The fixture tracks exact Session/Profile/Workspace bindings, opened socket
membership, active turn owners, persisted messages, turns, and pending
interactions. One pooled socket may own many Sessions. A wrong profile,
workspace binding, unknown socket membership, concurrent start on one Session,
or invalid/reused turn UUID must fail admission.

The browser suites prove:

1. Confirmed Sessions survive sibling creation and refresh. Selecting a healthy
   retained record changes focus immediately without another open or hydrate.
2. A/B/C turns and timelines remain independent through rapid selection. Unsent
   per-record FIFO work drains in order even while another record is selected;
   refocusing never replays an admitted turn.
3. A held start acknowledgement does not block New session or retained-record
   selection. Starting is not acceptance: Stop is absent and `/stop` sends no
   interrupt. Rejecting A's start leaves B selected and reports the error only
   when A is selected. A failed B candidate leaves A's source record intact.
4. With A1 accepted server-side but its reply held, A2/A3 queued, and B
   selected, loss interrupts A1. Reopen/hydrate reconciles A before ready admits
   A2; A3 starts only after A2's terminal. A1 is never sent again.
5. Approval/question payloads remain owned by their exact Session and request
   IDs. B cannot display A's request; returning to A restores it, and a response
   resolves exactly that request and produces only A's terminal.
6. Twelve browser turns plus three native peers are simultaneously active. The
   test uses the browser's `/peer` command and `peer/prepare`, then observes
   three exact `profile:local:tui#peer-slug` opens and three UUID-backed kickoff
   prompts on the same socket. Duplicate staged delivery produces no duplicate
   opens/starts. No HTTP control fabricates active peers. Closing a selected
   peer retains its read-only transcript and focus; a later disconnect recovers
   the other records without reopening that closed peer.
7. Unknown commands fail closed; `/sessions` and Activity open their actual
   product surfaces without starting a prompt or stealing Session ownership.
8. Fork, rewind, and workspace undo keep their confirmation receipts while the
   owning Session's canonical refresh is explicitly held. Fork opens and
   hydrates the exact child in the background; rewind restores the selected
   checkpoint's prompt draft; workspace undo leaves the conversation intact.
   Each mutation is sent once to its exact owner.
9. A captured native stream order—partial deltas, a full persisted segment, more
   deltas for that same segment, then terminal—keeps canonical text exact and
   settled. The next queued turn remains independent while B is selected.
   Contiguous fixture counters and an unchanged source-hydrate count prevent
   recovery from masking a live rendering failure.
10. `/gather` captures its source record, reads a filtered native blackboard,
    and queues one bounded TUI-shaped synthesis there even if B becomes selected
    while the reply is held. Duplicate invocations share one read; an empty
    result sends no model input. The panel's “Refresh blackboard” stays
    read-only.
11. A topicless Session rejects foreign-topic approvals and questions even when
    their base Session, turn, and request IDs exactly match its own. Foreign
    approval decisions and canonical terminals cannot settle the owner; a
    foreign cursor cannot trigger another hydrate or leak output. The genuine
    owner remains answerable exactly once, and its never-sent queued turn then
    drains on the same Session with a new UUID. Native peer lifecycle events
    retain their distinct originating-Session routing semantics.

The fixture's explicit acknowledgement and terminal barriers avoid using short
delays as proof of admission or concurrency. Controls include
`/__test__/turn-start/{hold-next,state,admit,release,reject,reset}`,
`/__test__/terminal/{hold-next,state,release,reset}`, `/__test__/disconnect`,
and `/__test__/replay-lossy`. Controls are fixture-only and are not product
RPCs.

History tests use `/__test__/history/{hold-refresh,state,release,reset}` to
pause only the post-mutation canonical hydrate, not the initial history read.
The fixture's native-shaped history results model protocol state only; its
snapshot restore does not modify real workspace files.

Gather ownership tests use `/__test__/gather/{hold-next,state,release,reset}` to
hold an exact Session's native reply without staging synthetic active peers.

Topic ownership tests use `/__test__/scope/inject` only for an active synthetic
topicless approval or question probe. It sends conflicting wire frames without
changing the owner's canonical log, followed by a valid-owner warning receipt.
The later valid interaction and FIFO completion prove the owner remains usable;
no timing delay substitutes for a protocol receipt.

Socket loss records interrupted `connection_closed` terminals for every turn
owned by the lost transport and suppresses their pending success callbacks. It
must not fabricate uninterrupted completion.

## Canonical fixture hydration and synthetic soak

Browser and native-peer Sessions persist user/assistant messages and completed
turn outcomes. `session/open` replays canonical envelopes after the supplied
cursor. `session/hydrate` returns the full persisted `messages`, `turns`, and
exact pending interactions; tool envelopes are separate. It does not replay
ordinary user/assistant text as a second hydrate transcript. Messages carry
stable IDs and thread IDs matching their turns, as Core does.

A Session with no turns hydrates empty. Demo Sessions retain their static demo
transcript. `session/delete` drops the Session's stored state. The replay log is
bounded to the latest 500 events per Session. Context state uses the native
estimate fields, not billing usage presented as model-window occupancy.

Run the synthetic runner directly:

```sh
node scripts/soak-fixture-e2e.mjs --rounds 4 --sessions 4 --port 62111
```

It launches its own loopback fixture and checks shared-socket concurrent
admission, independent active hydrate, exact transcript/replay identity,
per-thread sequences, cross-scope rejection, observer isolation, reconnect
cursors, deletion, all-owner interruption, and exact interaction resolution. It
neither launches a browser nor proves the native browser peer host or live Core
behavior. Its printed assertion count describes only that synthetic run.

## Opt-in shared-session collision gate

`pnpm test:e2e:collision` runs only the shared-session test. It requires an
isolated local Core, a writable fixture workspace, and its `main` Profile
configured to use `stub-model` at a separately launched
`node e2e-live/support/stub-llm.mjs <port>` OpenAI-compatible endpoint. Supply
`OCTOSCODE_LIVE_PROXY_TARGET`, `OCTOSCODE_LIVE_PROXY_ORIGIN`,
`OCTOSCODE_LIVE_TOKEN`, `OCTOSCODE_LIVE_WORKSPACE`, and the local
`OCTOSCODE_LIVE_CORE_PORT`. `OCTOSCODE_LIVE_WEB_PORT` optionally overrides the
preview port. Do not point this test at a shared model Profile.

A second client occupies the Session, the browser queues a prompt, and the
holder interrupts its own turn through Core. The gate waits for the browser's
exact queued turn to complete. This proves shared-session ownership and FIFO
behavior against real Core with a stub provider; it is separate from the real
model gate below and does not imply external-driver support.

## Restoring tool results after reload

Run `node scripts/run-live-e2e.mjs hydrated-tool-outcomes.spec.ts` with the live
connection and workspace variables below, a Core with UPCR-2026-086, and a model
that can call `exec_command`. Use a disposable Python workspace with a passing
`python3 -m unittest -v` suite. The browser runs two identical failing commands
and the suite in one turn, then compares the three tool cards with their
restored identities, names, outcomes and full output.

## Opt-in live model gate

The live gate consumes a real provider and mutates the explicitly supplied
server workspace. It creates a fresh opaque Web Session, requires the effective
runtime model to match `OCTOSCODE_LIVE_EXPECTED_MODEL` (default
`glm-5.3-flash`), performs a bounded file edit/read turn, and reloads to prove
same-tab restore and durable hydrate. It also checks a background turn while a
sibling Session is selected. It does not change or infer the Profile default.
Supply an empty workspace for each run: titled Sessions left by earlier runs
break the sidebar count and title assumptions.

Configure the Profile through Core and restart Octos when required before
running. Supply the server, trusted origin, token, and workspace explicitly:

```sh
OCTOSCODE_LIVE_PROXY_TARGET=http://127.0.0.1:18031 \
OCTOSCODE_LIVE_PROXY_ORIGIN=https://octoscode-web.example \
OCTOSCODE_LIVE_TOKEN='<ephemeral server token>' \
OCTOSCODE_LIVE_WORKSPACE=/absolute/path/on/server \
OCTOSCODE_LIVE_EXPECTED_MODEL=glm-5.3-flash \
pnpm test:e2e:live
```

The gate disables traces, screenshots, video, and failure-page accessibility
snapshots so a tab-scoped token cannot enter test artifacts. Do not put tokens
in proxy variables, shell history, or committed configuration.

The live gate builds `apps/web/dist` and serves it through Vite preview.
`OCTOSCODE_DEV_PROXY_TARGET` and `OCTOSCODE_DEV_PROXY_ORIGIN` configure only the
local preview proxy, not a deployed static host. The origin must be trusted by
Core; an untrusted origin is expected to fail its handshake.

Model settings need deterministic capability-gated read/edit, exact-draft
Test/Save, discovery/manual fallback, delete, Profile-default, and secret
non-retention tests. These use a fake provider; only the opt-in live gate may
spend a real credential.

## Flake triage

Do not weaken an invariant because it failed once. Re-run the smallest test on a
fixed artifact, inspect `test-results/` and `playwright-report/`, and
distinguish product ownership from incidental markup. Prefer role/text
assertions to syntax-highlighter span boundaries. CI retains Playwright failure
artifacts for seven days.

### OUP reducer fixtures across repositories

The seven scenarios under `apps/web/src/test-fixtures/oup/fixtures/` and their
types are byte-for-byte copies of Core's `crates/octos-web/src/state/__tests__`
fixture inputs at `2154fd1c1e92a439260f046f3a2838dc8ae9e64f`. They exercise
interleaved prompts, background and recovery output, reconnection, failed tool
retries and same-named files under different paths. The assertions come from
Core's replay suite. The client feeds wire events through its live ordering
gate, timeline fold and canonical hydrate. The reconnect scenario retransmits
the original sequences after restoring the snapshot.

Run `bash scripts/check-oup-replay.sh /path/to/isolated/core-checkout` from the
web checkout after `pnpm install --frozen-lockfile`. It compares the complete
fixture collection, round-trips notifications through that Core checkout's Rust
RPC codec, then runs the same assertions on the emitted notifications. A fixture
difference or an incompatible frame fails the job.

The web CI contract job pins the Core revision. For the reverse direction, the
existing Core `.github/workflows/web-reducer-fixtures.yml` job can invoke
`octos-org/octoscode-web/.github/actions/oup-replay@<full web commit SHA>` after
checking out its own PR merge commit. Use a hosted Linux runner with read-only
contents permissions and the Core CI Rust toolchain. The action uses the web
revision from that single pin and the Core checkout from the caller, including
pull requests from forks. The Core cleanup PR should link the web migration and
switch the fixture comparison to the new source when it retires the Core copies.
