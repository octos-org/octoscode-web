# Team workspaces on a self-hosted server

**Proposed for review · N110.** A small team prepares a quarterly report. Its
owner invites an editor to work on the files and a reviewer to read the result.
Removing the reviewer closes their live view. When the editor's weekly update
runs overnight, its cost appears against the editor and that job.

## What exists today

- Core already has named accounts, OTP login and deployment-wide Admin/User
  roles. A user's ID also names their profile. Profile authorization includes
  owned subaccounts and gives deployment admins broader access. Preserve this
  account system. N111 owns the existing deployment administration screens for
  users, tokens, audit and metrics.
  [User store](https://github.com/octos-org/octos/blob/2a0be53609bd0d69d61e701cc64060e0ac6d1713/crates/octos-store/src/user_store.rs)
  ·
  [Profile authorization](https://github.com/octos-org/octos/blob/2a0be53609bd0d69d61e701cc64060e0ac6d1713/crates/octos-cli/src/api/auth_handlers.rs)
- The workspace and session catalogs live under each profile. A workspace path,
  session link or profile selection is insufficient evidence of a human member's
  grant. The web client already resolves a user identity when scoping private
  drafts.
  [Workspace registry](https://github.com/octos-org/octos/blob/2a0be53609bd0d69d61e701cc64060e0ac6d1713/crates/octos-cli/src/api/workspace_registry.rs)
  · [Draft identity](adr/0021-user-scoped-durable-composer-drafts.md)
- The admin audit API supports queries by actor, action, target and date. The
  usage ledger records a profile, session and run with a cost source. The web
  spending controls read costs and warn before sending. Shared sessions need
  durable attribution to the person who authorized each run and a server-side
  spending decision.
  [Admin audit](https://github.com/octos-org/octos/blob/2a0be53609bd0d69d61e701cc64060e0ac6d1713/crates/octos-cli/src/api/admin_audit.rs)
  ·
  [Usage ledger](https://github.com/octos-org/octos/blob/2a0be53609bd0d69d61e701cc64060e0ac6d1713/crates/octos-store/src/usage_ledger.rs)
  · [Web spending controls](../apps/web/src/features/usage/spending-limits.ts)

## Join a team and open a workspace

Start with one opt-in team per deployment, within a single tenant. A shared
bootstrap token can configure the deployment; joining a team requires a named
account. A deployment admin designates a named owner. The owner creates a new
team workspace with a managed root, then selects **Invite** and enters an email,
workspace and seat. The confirmation names the workspace, the access it grants
and the expiry. The first version can let the owner copy the invitation link for
delivery through an existing channel.

The recipient signs in or completes account setup with the invited address and
sees the workspace and seat before accepting. Core stores a digest of a
single-use invitation secret, its intended recipient, grant, expiry and issuer.
Acceptance must atomically consume the invitation and create the grant for the
verified account. A repeated acceptance by the same account can show its
existing membership. Concurrent redemption, expiry, cancellation, a different
account or an issuer who has lost authority cannot create a grant. Resending
replaces the previous invitation. Remove the secret from the browser URL on
arrival and exclude it from logs and referrers.

Keep at most one active membership per team and account. Give it an immutable ID
bound to the account's lifetime. Key each workspace grant by that membership and
workspace, with one seat and a revision. Deleting and recreating an account with
the same email or slug requires a fresh invitation. A roster lists pending
invitations, active seats and their workspace scopes. The owner can revoke an
invitation, change a seat or remove a member. Ownership transfer needs an active
named successor and atomic acceptance before the last owner may leave.

| Action                                                                           | Team owner                                  | Workspace editor                                           | Read-only reviewer      |
| -------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------- | ----------------------- |
| Discover workspaces                                                              | All team workspaces                         | Assigned workspaces                                        | Assigned workspaces     |
| Read shared workspace files, delivered artifacts and shared conversation content | Yes                                         | Yes                                                        | Yes, including download |
| Run a turn, edit, create a schedule or request a file change                     | Yes, subject to execution policy            | Yes, in assigned workspace and subject to execution policy | Denied                  |
| Resolve tool approvals                                                           | Only when designated by the approval policy | Only when designated by the approval policy                | Denied                  |
| Invite, revoke, change seats or member limits, inspect team audit                | Yes                                         | Denied                                                     | Denied                  |
| Inspect usage                                                                    | Team and individual totals                  | Own totals                                                 | Own totals              |

An owner assigns a seat **per workspace**. An editor in Reports can be a
reviewer in Finance. The web workspace switcher shows the seat beside the
workspace name. Reviewers get a readable timeline, file previews and downloads.
The composer explains that an editor seat is required to submit changes. Hiding
an action in the browser accompanies a matching Core authorization check. A
download already saved by a recipient remains in their possession after
revocation.

## Scope and revocation

A new team workspace starts empty. Its member-visible content includes files
under its managed root and sessions explicitly created as shared there. Label
that audience before the first prompt or upload. A shared timeline exposes
user-visible messages and deliveries. Credentials, private drafts, raw tool
payloads and private Chat sessions stay outside that read surface. A user may
deliberately copy a reviewed file into the shared workspace. Existing profile
roots and transcripts retain their original audience.

Core resolves the authenticated actor, tenant, workspace and grant for each
request. The execution permission ceiling is the intersection of the seat,
session policy, sandbox and any required approval. Check lists, search, live
events, replay, preview, download, exports, writes and approval decisions
against the same grant. A shared session must not lend its creator's personal
profile, connectors or remembered approvals to a colleague. The initial release
can support team-scoped execution with explicitly configured resources only.

Use stable workspace IDs and separate team storage. Every path into that
storage, including a personal session, legacy client, CLI or background worker,
must enforce the same boundary. Enable team mode only where Core can confine
file access to the authorized roots. Treat host operators and deployment admins
as privileged under the existing deployment trust model.

On downgrade or removal, invalidate the membership revision, stop delivering
workspace events, invalidate outstanding preview/download authorizations and
recheck pending mutations at commit. Stop or suspend affected queued/running
work before its next protected action. Already committed work stays attributed
to its actor. Key browser caches by server, member and workspace. Clear
team-scoped caches and previews on sign-out, account switch or revocation. A
stale tab reopening a deep link must show access has ended without revealing a
workspace name or transcript to an unauthorized account.

## Audit, usage and caps

Core records the actor and effective membership, UTC time, workspace, action,
target ID, outcome and correlation ID for invitations, grants, revocation,
edits, artifact access, approvals and budget overrides. Record both the
initiating member and the executing job for unattended work. Keep tokens, invite
secrets, prompt text and file contents out of these records. Commit privilege
and budget changes with a durable audit record or reject the change. The team
owner sees a team-scoped audit view with filters and pagination. Deployment
administrators retain the existing administrative view.

Use the server budget contract proposed by N105/T-0813. Derive the charged
member from the authenticated initiator at admission. Scheduled jobs retain the
member and job ID; IM requires an existing verified account binding. A delegated
worker or retry inherits the charge identity. Revoking the member pauses their
jobs; transferring a job requires explicit acceptance and affects future charges
only. Historical records that cannot identify a member show **Unattributed**.
Unpriced work shows **Unknown** separately from known totals.

Before a provider call, reserve against every applicable member, UTC-day,
session and scheduled-job limit. Settle once against actual usage using a
durable attempt ID, including separately billable retries. Concurrent runs and
restarts must preserve reservations and avoid double settlement. If a cap is
reached, or a capped call cannot be priced within a bound, pause before spending
and request an explicit, bounded override from the team owner. Show the charged
member, affected limits, remaining allowance and amount or uncertainty. An
override can release a call only when Core can enforce its authorized maximum.
Otherwise offer a priced model or keep it paused. A retry or unattended trigger
reuses the pending decision. Rejection keeps the run paused or allows
cancellation. N101 may notify the owner; Core checks their current authority
when they respond.

## Delivery and acceptance

The design decision precedes implementation tickets. Core maintainers review a
UPCR for authenticated membership and workspace identity, effective grants,
revocation events, scoped reads/writes, audit and budget attribution. Wire names
and storage migrations belong in that review. The web client gates each surface
on advertised capabilities and server-confirmed grants. Existing installs stay
in solo mode. Once team data exists, disabling the feature suspends shared
access and jobs while preserving the stored grants, files and audit history. An
older server must never mount the team root as personal data.

| Slice after design approval     | Acceptance in an isolated deployment                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Membership and sharing          | An invited editor and reviewer accept with their respective accounts. A forwarded invite used by a different account, an expired invite and a revoked invite grant no access. Two simultaneous acceptances create one membership. A third account sees an empty result when searching for the team's file.                                                                        |
| Read-only review and revocation | The reviewer opens a shared report and downloads it. Direct write, run, approval and schedule requests are denied. A member with different seats in two workspaces can edit only one. Downgrade during an open tab and a queued job takes effect on the next action. Reconnect, restart and old preview links respect the new grant.                                              |
| Ownership and audit             | The last owner can transfer to an active member without leaving the team ownerless. Account recreation restores no grants. Audit identifies the actor of a change and a denied attempt, survives restart and reveals neither content nor other teams' records.                                                                                                                    |
| Spend and compatibility         | Two editors share a session and are billed separately. Interactive, IM and scheduled runs contending for one member's remaining allowance cannot spend it twice. Exercise rejection, bounded approval, an unknown price and restart during settlement. A solo install upgrades with private history intact; an older client cannot open shared material through a personal route. |

**Decisions for review.** Start with owner-managed invitations, one team per
deployment, new managed roots, and read-only seats that can download. Decide
retention and operator export policy before enabling audit in production. Enable
unattended team spending only after the N105 admission and attribution contract
is available.
