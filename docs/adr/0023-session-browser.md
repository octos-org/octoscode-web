# ADR 0023: A browser a Session owner can watch and take over

- Status: Proposed
- Date: 2026-12-01

The first delivery for N107 lets a person see the page an existing browser task
is using. Later deliveries let the owner sign in privately and hand the same
page back to the task. Each delivery requires its own acceptance checks.

## Starting point

The Web runtime pin is Core v2.0.3 (`fca32c458`). That release compiles the
headless `BrowserTool` and registers it in the standard tool registry. The agent
crate's default `browser` feature gates a search backend. The Linux x86_64
bundle pinned by Web contains the compiled tool description. The tool still
needs a usable browser executable and permission to run in the selected session.
[Web runtime pin](../../packages/client/core-runtime.json) ·
[Release crate features](https://github.com/octos-org/octos/blob/fca32c45845abefdf6729ddff081c5083553289a/crates/octos-agent/Cargo.toml)
·
[Tool registration](https://github.com/octos-org/octos/blob/fca32c45845abefdf6729ddff081c5083553289a/crates/octos-agent/src/tools/registry.rs#L1546)

The tool launches Chrome with a temporary data directory. Its screenshot action
saves a PNG and returns a server-local path. Core also has a person-facing
browser profile for research. Reusing that profile would carry one person's
logins across tasks. The current AppUI inventory has no session browser stream
or control contract. Web already has a session panel with a desktop column and a
mobile drawer, and a separate approval panel for pending server decisions.
[Browser tool](https://github.com/octos-org/octos/blob/fca32c45845abefdf6729ddff081c5083553289a/crates/octos-agent/src/tools/browser.rs)
·
[Research browser](https://github.com/octos-org/octos/blob/2a0be53609bd0d69d61e701cc64060e0ac6d1713/crates/octos-research/src/browser.rs)
·
[Core wire inventory](https://github.com/octos-org/octos/blob/2a0be53609bd0d69d61e701cc64060e0ac6d1713/api/OCTOS_UI_PROTOCOL_WIRE_INVENTORY_2026-05-24.md)
· [Session panel](../../apps/web/src/features/side-panel/SessionPanel.tsx) ·
[Approval panel](../../apps/web/src/features/approval/ApprovalPanel.tsx)

## Who owns the browser and the login

Core resolves a browser from the authenticated server, profile, authorized Chat
or Code workspace, and canonical session identity. One session owns one browser
profile and one active page. Opening another tab of the Web client can attach to
that same browser, subject to the same authorization. A fork, another session in
the same workspace, or an imported conversation starts with a fresh profile.
Core rechecks the binding on attach, resume, each control request and permission
change.

The first delivery uses disposable storage. Persistent sign-in comes later, with
an explicit **Remember login for this session** choice. Core then stores the
browser profile, including cookies and site storage, on a private server volume
under a generated session key. The browser process can use that volume.
Workspace tools, session file readers, exports and ordinary backups must be
unable to read it. Persistent sign-in stays unavailable on deployments that
cannot provide this isolation. Web keeps only the visible frame in memory.
Session transcripts, analytics, task artifacts and model inputs receive neither
credentials nor private login frames.

**Forget browser data** terminates the browser, invalidates viewers and control,
and deletes the profile. Deleting the session does the same. An access
revocation immediately detaches the affected client. Account removal or loss of
the session's owning binding also retires the profile. A failed deletion leaves
the profile inaccessible and queued for cleanup. After a restart, Core may
reopen an unexpired remembered profile only for the same owner. All former
streams, control leases and action approvals expire.

## Watching the current page

1. Offer **Browser** for the confirmed foreground session when Core advertises
   the viewing protocol and authorizes the caller to view the live page. A
   transcript share grants no live access. Opening the panel never launches
   Chrome, navigates a page or starts a turn. Show “No browser running in this
   session” when idle. A supported server with a disabled backend or missing
   executable returns an unavailable reason. Older servers keep the existing
   panel tabs.
2. Core publishes viewport images over an authenticated, session-scoped stream.
   The initial status identifies the browser generation, page generation,
   capture sequence, viewport dimensions, capture time and a display-safe
   origin. Omit URL paths, queries and page titles from status and logs. The
   UPCR must define transport authorization and termination for the stream. The
   browser's debugging endpoint stays local to the worker.
3. Web displays the latest authorized frame and origin in the existing column or
   drawer. At 390 × 844 the frame fits the width. Zoom and pan in this delivery
   affect only the local picture. Keyboard and screen-reader users can open and
   close the panel, read origin and freshness, and return focus to the opener. A
   frame is an image with a status description.
4. A slow viewer drops intermediate frames. Navigating to a new page generation
   clears the old picture. Session switch, revoked access, disconnection and
   private sign-in clear the canvas and release buffered frames. Reconnect
   requests fresh authorization and a fresh frame. Unavailable capture shows its
   reason. The panel never uses an artifact URL, a cached screenshot or a
   guessed local file path as a live view.

The watch stage adds observation only to a browser task already admitted by Core
policy. It has no remote input, credential persistence or download delivery.
Roll out first on an operator-enabled, isolated browser and a designated
read-only test site. Keep general browsing disabled for this managed mode until
Core can enforce the action rules below on every path to the page, including
existing tool calls.

## Taking control and returning it to the task

**Take control** is available to the session owner with control permission. Core
pauses the model's browser work, waits for any in-flight action to settle, then
grants a short exclusive lease. A second tab or phone can view permitted frames
but cannot type or displace the controller silently. Show the controller and
**Return to task** on desktop and in the full-height mobile drawer. On mobile,
request a fresh frame after rotation or zoom before accepting a tap. Forward
input only for the current controller, page generation and viewport. The mobile
keyboard sends composed text after IME composition finishes.

**Sign in privately** suspends model access to the page, clears other viewers
and gives the owner a private live view. Passwords and verification codes go
directly from that controller to the browser over the authorized channel.
Disable frame recording, input logging, clipboard synchronization and model
observation during this handoff. The owner explicitly ends private mode and
confirms the page origin before any new frame reaches the task. Disconnect,
lease expiry and a lost acknowledgement leave the task paused. Reconnect shows
authoritative status and offers an explicit resume.

| Action                                   | Required decision                                                                                                                                                                                                         | On denial, expiry or uncertainty                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Sign in, complete MFA, grant site access | The owner approves the displayed origin and enters private control. A new origin requires confirmation.                                                                                                                   | Keep the page paused. The owner can cancel or forget the profile.                                                             |
| Submit a form or make an external change | Pause before submission. Show the destination, action and a nonsecret summary in the existing approval surface. One approval binds one pending action, session, turn and page generation.                                 | Invalidate on page change. If delivery is uncertain, show “Outcome unknown” and require a state check before another attempt. |
| Download a file                          | Approve the source, filename, advertised size if known and destination within the authorized workspace. Core enforces the byte limit while receiving and publishes the completed file through the existing artifact path. | Discard partial bytes. Read-only sessions cannot save a download. Nothing opens or runs automatically.                        |

Actions Core cannot classify safely pause for the owner. Ordinary page content
cannot grant a lease, approve an action or widen the session's network and
filesystem permissions. Audit metadata records the actor, session, action class,
sanitized origin, time and outcome. It excludes page contents, form values,
pixels and cookies. The existing approval service remains authoritative across
clients. [Approval boundary](0007-coding-safety-surfaces.md) ·
[Scoped approval store](https://github.com/octos-org/octos/blob/2a0be53609bd0d69d61e701cc64060e0ac6d1713/crates/octos-cli/src/contracts/approvals.rs)

## Proposed operating limits

| Resource           | Initial limit and behavior                                                                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Processes          | One browser per session, two live sessions per server. At capacity, keep current sessions running and tell the requester the limit was reached.                                                                           |
| Frames             | Up to 1280 × 720, 2 frames/s, 192 KiB/frame, two viewers per session, one pending frame per viewer. Reduce image quality or dimensions to fit. Suspend capture when no viewer is attached.                                |
| Lifetime           | Stop the process after five idle minutes. Watching alone does not extend the lifetime. Expire control after 60 seconds without a controller heartbeat.                                                                    |
| Storage and memory | 256 MiB per profile, 1 GiB total profile storage per server, 768 MiB process-tree memory per browser. At a hard limit stop the affected browser and report the cause. Expire remembered logins after seven inactive days. |
| Downloads          | One file at a time, 25 MiB per file within the workspace's remaining quota. Enforce both limits on received bytes even when the site omits a size.                                                                        |

These are proposed defaults for measurement on a small self-hosted server. The
operator may lower them or disable the facility. Core advertises its effective
limits. A capture failure or browser crash ends this browser operation and
leaves the session history available.

## Delivery and acceptance

### 1. Watch only

Core first lands a reviewed UI Protocol Change Request (UPCR) for discovery,
authorized streams, status and revocation. An admitted task opens a local page
that changes visibly. Verify the change with real Core and Web on desktop and
390 × 844 mobile in English and Chinese. Two sessions visiting the same site
must show different pictures and keep separate storage. Opening the panel must
send zero input and start zero processes.

Exercise a permitted read-only viewer and a transcript-only reader. Switch
sessions, revoke access, and reconnect. Check idle and unavailable states,
including a missing executable. Measure the process and frame limits and verify
fallback on an older Core.

### 2. Human handoff

A separate UPCR covers exclusive control, private mode, pause/resume and
optional stored login. Compete for control from two clients. Only the lease
holder can type. Test mobile rotation and IME, disconnect during login, explicit
return, fork, restart, expiry and deletion. Check logs, model context, artifacts
and ordinary workspace reads for a synthetic login marker.

### 3. Approved external effects

Review the mappings to existing approvals and artifact delivery before enabling
submissions and downloads. A fixture counts submissions. Verify denial, a
changed page, revoked control and an expired approval leave the count unchanged.
Reconnecting after a lost acknowledgement must not submit again. Test
interrupted and oversized downloads and a read-only workspace.

Merging this design records the proposal. Each stage requires Core security and
protocol review, negotiated Web support and the evidence above before its
capability can be enabled.
