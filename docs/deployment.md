# Deployment contract

`octoscode-web` is a static browser client. The release archive contains the
contents of `apps/web/dist`, the Apache-2.0 license, adapted-source notices,
generated production dependency licenses, and this deployment contract. It does
not contain or start an Octos runtime.

## Discovery registry

Opening Discover reads the Octos Hub's `discovery.json`. On a Hub revision that
returns HTTP 404 for that file, Web reads the existing `registry.json` skill
array. Other errors leave the source-based actions available. The browser sends
no credentials. To use a private registry, set the `content` of the
`octos-discovery-registry` meta tag in the served `index.html` to its JSON URL.
This also works with a prebuilt release. Serve the file at the same origin or
allow its URL in the page's `connect-src` policy and enable CORS. Set Core's
`OCTOS_SKILLS_REGISTRY_URL` to the corresponding skill registry for reviewed
installation.

A discovery file is a JSON array. Each row needs `kind` (`skill`, `connector` or
`team`), `name`, `description`, `repo`, a full `source_commit` and an ISO
`reviewed_at` date. Include `permissions` and `review_summary` as plain text.
Existing skill rows may omit `kind`. Their recorded review date and commit are
shown even if a permission summary was never published. Connector and team rows
require both summaries. HTTP connectors specify `transport: "http"` and `url`;
stdio connectors specify `transport: "stdio"` and the server allowlist
`entry_id`. Expert teams reference a built-in Web `template` ID. The server
rechecks skill identities and connector permissions during setup. The public
mixed directory can be published alongside the existing skill registry so older
Core clients can keep reading that registry.

## Build and release identity

Every build emits `/octoscode-web-build.json` with:

- the Web release and source-revision fields (local builds intentionally use
  `dev` / `unknown`; the release workflow injects the exact tag and commit);
- the UI Protocol version;
- the exact Octos Core revision and protocol blob used by the generated
  vocabulary and checked payload fixtures;
- the exact released Core tag/revision exercised by the checksummed runtime
  smoke, including required base/onboarding capabilities and known optional
  forward methods.

Release tags must look like `v0.1.0` or `v0.1.0-rc.1`. The release workflow
repeats all checks, Chromium product tests, and the checksummed pinned-Core
runtime smoke, builds with the tag and commit, then passes the exact archive to
a separate publish job. The publish job produces GitHub build-provenance
attestations and refuses to replace an existing release. It publishes
`octoscode-web-<tag>.tar.gz` and its SHA-256 file. A tag is the release
identity; moving release tags is unsupported.

An automatic main-branch deployment must also identify its build. Pass the
checked-out commit into the build process, including through a container's
environment when applicable:

```sh
OCTOSCODE_WEB_RELEASE=main \
OCTOSCODE_WEB_REVISION="$(git rev-parse HEAD)" pnpm build
```

After activation, compare the served manifest's `source_revision` with that
commit and verify the referenced hashed assets. A release directory named after
a commit does not establish the identity reported by its contents.

To build for an absolute subpath, set a slash-terminated base path:

```sh
OCTOSCODE_WEB_BASE_PATH=/octoscode/ pnpm build
```

Root deployments use the default `/`. A malformed base path fails the build.

## Hosting requirements

Serve the extracted directory over HTTPS and route unknown application paths to
`index.html`. Use these cache policies:

- `index.html` and `octoscode-web-build.json`: `no-cache`;
- stable favicon, launcher-icon, and Web app manifest filenames: `no-cache`;
- hashed files under `assets/`: `public, max-age=31536000, immutable`;
- `LICENSE`, `THIRD_PARTY_NOTICES.md`, `THIRD_PARTY_LICENSES.md`, and
  `DEPLOYMENT.md`: `no-cache`.

Set at least `X-Content-Type-Options: nosniff`, a restrictive `Referrer-Policy`,
and a deployment-specific Content Security Policy. The CSP must allow WebSocket
connections to the intended Octos origins through `connect-src`; do not use a
blanket `connect-src *` in production.

`deploy/nginx.conf` is the checked root-path, same-origin reference. It ships
with the release archive and includes SPA fallback, immutable hashed-asset
caching, security headers, WebSocket proxying, and a privacy access-log format
that omits query strings. Replace its public host/origin assumptions and set
`OCTOS_APPUI_ALLOWED_ORIGINS` on Octos before production use. Its CSP assumes
the browser connects through the same `/api/` proxy; direct cross-origin WSS
requires an explicit deployment-specific `connect-src` origin. Enable its HSTS
line only after the public host is HTTPS-only.

For read-only snapshot sharing, bind a second HTTPS hostname to the viewer
listener at `127.0.0.1:8081`. Set Core's public share URL to that hostname. Use
host-only application cookies and exclude the viewer origin from AppUI's allowed
origins. Route only the viewer hostname to this listener. It serves the
standalone files under `dist/share/` and sends anonymous snapshot reads to
Core's dedicated reader at `127.0.0.1:50081`. Configure the listener and
upstream ports for your installation. Keep the application hostname on
port 8080. The viewer serves no application entry point, service worker or
management endpoints.

On the public HTTPS edge, overwrite `X-Real-IP` with the edge's validated client
address (for nginx, `proxy_set_header X-Real-IP $remote_addr;`). The viewer
listener trusts this header only from the local proxy. Keep that listener
private, and only trust the exact forwarding peer if it runs on another host.
The viewer proxy limits `/api/shared/read` per client address at 120 requests
per minute, with an initial burst up to 120. Core independently limits the whole
installation to 600 reads per minute. Custom ingress must preserve both limits
and must never use an address header supplied by a client.

The reference enables compression, hides the nginx version, bounds request
bodies, and uses a CSP with no inline script/style allowance. Settled code
highlighting is converted from Shiki's closed inline-style vocabulary to static
classes. Remote transcript images are blocked, so `img-src` does not grant
arbitrary HTTPS origins. CI runs both the semantic deployment verifier (against
comment-stripped configuration) and `nginx -t`.

Scanned PDFs are read locally in the browser on request: Tesseract.js runs in a
worker from `assets/ocr-<hash>/`, whose WebAssembly needs `'wasm-unsafe-eval'`.
The reference grants it only in `location ^~ /assets/ocr-`. A dedicated worker
runs under its own script's policy, so pages and every other asset keep
`script-src 'self'`. Custom ingress must carry that location over; without it
the app reports that text recognition is unavailable on this server. The
reference also compresses `application/wasm`. pdf.js's decoders for
black-and-white (CCITT, JBIG2) and JPEG 2000 scans are plain JavaScript in
`assets/pdfjs-<hash>/` and need no policy change. Its predefined Adobe CMaps,
which Chinese, Japanese and Korean PDF text often needs, are binary files in
`assets/cmaps-<hash>/` (about 1.2 MB; a page fetches only the ones it names) and
also need no policy change.

Authenticated file transfer retains Core's blob REST routes. Uploads use a
Bearer header and confirmed Profile header; downloads also bind the confirmed
Session. Tokens are never added to blob URL queries. The reference proxy keeps
the general 1 MiB body limit and allows 51 MiB only at exact `/api/upload`, for
one Core-limited 50 MiB file plus multipart framing. Request buffering is
disabled there. The image composer has a stricter 20 MiB per-image limit.
Preserve these route-specific settings in custom ingress configurations or
otherwise valid images larger than 1 MiB will be rejected before reaching Core.

### Existing admin bookmarks on an intranet

The reference ingress serves the Web bundle for `/admin` and `/admin/…`. The app
removes the query and fragment before processing sign-in links. After sign-in,
Web opens the bookmarked Settings section if Core grants admin portal access.
Regular accounts return to the app’s home URL.

| Old dashboard path                                                       | Web destination                                                                               |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `/admin/`, `/admin/setup`, `/admin/setup/welcome`, `/admin/setup/wizard` | Settings → Server setup                                                                       |
| `/admin/login`                                                           | Connect screen, or Settings → Server setup → Email sign-in when signed in as an administrator |
| `/admin/token`, `/admin/setup/rotate-token`                              | Settings → Server setup → Admin token                                                         |
| `/admin/users`                                                           | Settings → Users                                                                              |
| `/admin/audit`                                                           | Settings → Audit log                                                                          |
| `/admin/server`                                                          | Settings → Server metrics                                                                     |

Other legacy paths open Server setup with a migration notice. Preserve this Web
rewrite in custom ingress configurations, pointing it at the Web bundle's
`index.html`. The rewrite uses Web’s static files and continues to work after
Core removes its embedded dashboard. Bookmarks must use the Web ingress origin;
a separately exposed Core origin continues to serve its own routes.

### Retaining legacy `/app/` bookmarks

Keep the full Core distribution that serves the bundled `/app/` while
transitioning to octoscode-web. Configure redirects on the old ingress only when
the new public Web URL and its connection to the same Core are ready. If the old
origin depends on a catch-all route for the bundled app, leave that route in
place so its login, assets and unmapped bookmarks still work.

Start with the two exact home paths shown below. To migrate a specific
conversation bookmark, open it in the old app and locate the same conversation
under the correct Workspace and Profile in octoscode-web. Copy its URL using
**Copy conversation link** beside the conversation title. In a fresh tab,
confirm that signing in and selecting **Open conversation** opens the same
history. Only then add an exact match for the old pathname. The example Studio
bookmark maps its conversation. Keep bookmarks that depend on the old Studio
tools on the old app.

On Core v2.0.3, a legacy conversation created without a Workspace binding can
live in the profile's global history while Web looks in the project history. An
existing `appui.default_session_cwd` may have bound the old conversation to a
project at creation time. Changing that setting later leaves the prior history
in its original store. Use the fresh-tab check above to decide which bookmarks
to map.

```nginx
# Add to the old origin's server block. Replace the example destinations.
location = /app {
  add_header Cache-Control "no-store" always;
  add_header Referrer-Policy "no-referrer" always;
  return 302 https://code.example.com/;
}

location = /app/ {
  add_header Cache-Control "no-store" always;
  add_header Referrer-Policy "no-referrer" always;
  return 302 https://code.example.com/;
}

location = /app/studio/web-example {
  add_header Cache-Control "no-store" always;
  add_header Referrer-Policy "no-referrer" always;
  return 302 "https://code.example.com/?s=%5B%22%2Fsrv%2Fworkspace%22%2C%22_main%22%2C%22web-example%22%5D";
}
```

Use the fixed URL from the authorized Web tab for each verified bookmark. The
redirect omits the original query string. The browser still authenticates
against Core and requests the saved conversation under the confirmed scope. The
`Location` header exposes the Workspace, Profile and Session identifiers to
anyone who can reach that redirect. Add a conversation mapping only where those
identifiers may be disclosed to that ingress's audience. Leave other bookmarks
on Core, including links that need their original query.

Rehearse with the old Core distribution before rollout. Open the old home and
each migrated bookmark in a fresh browser, complete the Web connection, and
refresh the destination. Check an unmapped bookmark using the old UI. To roll
back, restore the previous ingress configuration and reload it. The original
bookmarks then reach the bundled app again.

## Octos runtime boundary

Run a compatible `octos serve` separately: Octos v2.0.3 or newer for Code mode,
v2.1.0 or newer for Chat mode. Upgrade and roll it back as in the
[Octos upgrade guide](https://github.com/octos-org/octos/blob/main/docs/UPGRADE-v2.1.0.md);
an older Octos cannot see chats that v2.1.0 created. The connection gate asks
for its origin and, when configured, an auth token. Workspace selection happens
after authentication: New session chooses a known Workspace, while Add workspace
accepts a path on the server host and creates a fresh Web Session. Session
identity is never an operator-facing login field. Same-origin reverse proxying
is recommended because it simplifies TLS, origin policy, and CSP. A cross-origin
deployment requires the Octos endpoint or reverse proxy to accept the Web
application's `Origin`.

A Workspace/Profile-attested `session/list({cwd})` response supplies that
Workspace's Session history to the sidebar. Older or unscoped responses fall
back to tab-confirmed references only. Core rc.9 can lose the target Profile on
an unscoped/admin known-path list and scan `_main` instead, without reporting
the effective scope; octoscode-web rejects those rows rather than placing them
under the wrong Workspace. This is not a server-wide Workspace catalog. The
remaining contract work is tracked in
[octos#2146](https://github.com/octos-org/octos/issues/2146).

Connection storage writes only the server endpoint to `localStorage`. Display
preferences, including theme, browser notification opt-in and per-session mute,
also use local storage. Browsers that require persistent notifications use the
same-origin `notification-worker.js` in secure contexts. The worker connects
each notification click to the tab that displayed it. Delivery pauses when the
browser suspends the page or the tab closes.

The connection envelope binds the auth token, auto-connect marker, active
Session/Workspace/Profile restore hints, and recent Workspace paths to that
endpoint in the current tab's `sessionStorage`. The same
endpoint-and-token-bound envelope also keeps the minimal
Workspace/Profile/Session tuples that this tab has successfully opened. Those
refs are incomplete navigation memory, not a server-wide catalog, and contain no
titles, prompts, transcript, or model output. Refresh can restore the selected
Session; closing the tab discards its credential and navigation hints.
Disconnect preserves tab navigation refs but closes live transports; Forget or
an endpoint/token change clears the refs. Provider API keys are never persisted
in browser storage.

Unsent composer text uses separate localStorage entries scoped to the server,
the user id confirmed by REST `/api/auth/me`, and the exact
Workspace/Profile/Session. These entries contain no token or connection
envelope. A new tab must authenticate before restoring them; a rotated token for
the same user can restore that user's drafts. Forget removes the confirmed
user's drafts, including after an offline reload using the principal remembered
in sessionStorage. This is not cross-device storage or a transcript database.
Drafts and queued work are never automatically submitted on reload. Rejected
saves and deletions show a warning.

A reverse proxy must preserve the one long-lived pooled WebSocket used by all
retained Sessions. Switching among running, starting, queued, waiting, and
native peer Sessions does not require a new physical connection or wait for a
turn ACK. The old eight-owner-connection budget no longer applies.

Core rc11 still interrupts connection-owned work when that socket closes.
Refresh, tab close, proxy/network loss, daemon restart, and manual Disconnect
must not be advertised as detached continuation. Ordinary reconnect retains
in-memory queues but pauses dispatch until each record's hydrate/replay is
reconciled; reload loses queued prompts and attachment drafts. Reverse-proxy
timeouts or rolling restarts can therefore affect several simultaneous Sessions
at once. Preserve the full hashed asset set for cold feature/receipt loading.

The current UI Protocol transports the auth token in the WebSocket URL query, so
HTTPS/WSS is mandatory outside loopback and reverse proxies must redact query
strings from access logs. Treat captured URLs as credentials.

Compatibility is capability-gated at runtime. The build manifest records the
contract verified during release, but it is not a promise that every future or
older server is compatible. Unsupported required methods or features fail closed
in the connection surface.

The expanded parity work is not a blanket production/parity or live-soak
acceptance. Historical rc.9/rc.11 evidence is separate from the current
downloadable runtime baseline in
[`core-runtime.json`](../packages/client/core-runtime.json), currently `v2.0.3`;
see [Feature parity](feature-parity.md).

## Rollback and health

Keep the preceding immutable archive available. Rollback consists of serving the
preceding extracted bundle; server-owned sessions and task state are not stored
in the static deployment and are therefore unaffected. Rolling back from 1.0 to
v0.22 removes Chat mode from the page; chats and their files stay on the server.
To keep 1.0 and hide Chat in one browser only, that browser can opt out instead
([Turn Chat mode off](getting-started.md#turn-chat-mode-off)). A deployment is
healthy when `index.html`, one hashed asset, and `octoscode-web-build.json`
return successfully and a browser can complete capability negotiation with its
target Octos server.

### Swarm workspace

Open **Swarm orchestration** in the sidebar using a connection with access to
the Core admin REST API. Configure a Swarm backend on that Core to author
dispatches. The browser reads the dispatch index, subtask results, review
decision and cost ledger from that connection. Harness events trigger fresh
reads. A dispatch link contains its ID; opening it or refreshing the page only
reads the server. For contracts over the browser’s 64 KiB keepalive limit, the
submit button opens a separate window to keep the request alive during a
workspace reload. Keep that window open until Core responds. The current Core
keeps the dispatch index in process memory, so a missing snapshot can also mean
the server restarted.

The web app accepts the legacy `/swarm/` path through its SPA fallback and
normalizes it to `?swarm=`. To migrate a separately hosted Core dashboard,
configure the **old origin** to redirect its exact `/swarm/` entry to the web
app's public base URL plus `?swarm=`. Configure the destination explicitly
without forwarding credentials or the original query. Leave the Core REST and
harness event paths routed to Core.
