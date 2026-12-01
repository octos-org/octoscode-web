# Documentation

This directory explains the product as a browser client, how to work on it, and
why its durable boundaries exist. Start with the shortest document that answers
your question.

## Use and operate

| Document                                    | Purpose                                                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| [Getting started](getting-started.md)       | Install, connect, choose a Workspace, use Chat mode, configure Kimi, upgrade or roll back.                    |
| [Product scope](product.md)                 | Supported workflows, Code and Chat modes, principles, and non-goals.                                          |
| [Deployment contract](deployment.md)        | Build identity, hosting, security headers, health, and rollback.                                              |
| [Troubleshooting](troubleshooting.md)       | Connection, recovery, onboarding, and command diagnostics.                                                    |
| [1.0 release notes](release-notes-1.0.md)   | What 1.0 adds, which Octos it needs, and known issues; not released yet ([中文](release-notes-1.0.zh-CN.md)). |
| [Upgrade to 1.0](upgrading.md)              | Upgrade steps, what is kept, and rollback ([中文](upgrading.zh-CN.md)).                                       |
| [1.0 flag drill](release-1.0-flag-drill.md) | Turning Chat mode on and off in a test environment (Chinese).                                                 |
| [Security policy](../SECURITY.md)           | Supported versions and private vulnerability reporting.                                                       |

## Understand and change

| Document                                                                     | Purpose                                                                   |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [Architecture](architecture.md)                                              | Runtime ownership, dependency direction, state, and extension boundaries. |
| [Protocol integration](protocol.md)                                          | Capability negotiation, projections, Core pins, and compatibility gates.  |
| [ADR index](adr/README.md)                                                   | Accepted decisions, grouped by concern.                                   |
| [Product shell ADR](adr/0018-dsh-aligned-product-shell.md)                   | Authentication, Workspace/Session navigation, and controls.               |
| [Session execution ADR](adr/0020-retained-sessions-on-a-shared-transport.md) | Retained Session controllers, shared transport, and recovery.             |
| [Draft storage ADR](adr/0021-user-scoped-durable-composer-drafts.md)         | User-scoped unsent text, restoration, and cleanup.                        |
| [Activity ADR](adr/0022-activity-for-confirmed-sessions.md)                  | On-demand task inspection across confirmed Sessions.                      |
| [Contributing](../CONTRIBUTING.md)                                           | Development workflow and review expectations.                             |
| [Testing](testing.md)                                                        | Unit, browser, contract, runtime, and deployment verification.            |
| [Releasing](releasing.md)                                                    | Immutable publication, provenance, and rollback procedure.                |
| [Agent guide](../AGENTS.md)                                                  | Non-negotiable repository rules for coding agents.                        |

## Project records

- [Proposed team workspaces](team-workspaces.md) — invitations, workspace
  access, review seats, audit and member spending for a self-hosted team.
- [Frontend baseline](frontend-baseline.md) — interaction, motion, and usability
  acceptance rules, with TasteSkill and 21st.dev references.
- [September 2026 product audit](reviews/2026-09-14-product-audit.md) —
  reproduced issues, implemented repairs, browser evidence, and remaining Core
  limits.
- [Follow-up usability and recovery audit](reviews/2026-09-14-followup-audit.md)
  — uncertain turn recovery, saved conversations, mobile controls, and modal
  focus.
- [Final audit and repairs](reviews/2026-09-15-final-audit.md) — final runtime,
  keyboard, long-history, resource-failure and production verification.
- [Changelog](../CHANGELOG.md) — release-level user and operator changes.
- [Third-party notices](../THIRD_PARTY_NOTICES.md) — copied or adapted source
  attribution, including the DSH visual reference.
- [Production dependency licenses](../THIRD_PARTY_LICENSES.md) — generated
  license material for the shipped JavaScript graph.
- [Release history](https://github.com/octos-org/octoscode-web/releases) —
  immutable archives, checksums, and release notes.

## Documentation conventions

- Guides describe the current system. Update them in the same change as the
  behavior they document.
- ADRs record durable decisions and rejected alternatives. Do not rewrite an
  accepted decision to make history look current; supersede it with a new ADR.
- Machine-readable compatibility truth belongs in
  `packages/client/contract-source.json` and
  `packages/client/core-runtime.json`, not in prose version claims.
- Security-sensitive examples must not contain real tokens, API keys, private
  repository paths, or credential-bearing WebSocket URLs.
