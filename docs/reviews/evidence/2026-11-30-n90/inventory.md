# N90 error messages: source × before × after

A sweep of `apps/web/src` (tests excluded) found about 180 places that show, or
should show, a failure. This lists every one N90 changed, the ones that already
did the job and were kept, and the ones left for later, by the nine kinds the
task names.

Every changed message now has the same shape (`ErrorNotice`): one sentence on
what did not happen, one on what to do, **Try again** when a retry can work, and
**Technical details** with the raw words and whatever identifies the failure:
error code, Core's reason (`data.kind` / `data.reason`), request method and ID,
turn ID. **Copy diagnostics** inside it copies the app's redacted report with
this failure added. Server, permission and unknown failures say "copy the
diagnostics for whoever runs the server", not "check your input".

Before N90, the raw message was either the whole text, or hidden in a tooltip,
or dropped. Codes reached the screen in two places, and request IDs in none.
`OctosUiProtocolError` now keeps the method and request ID of the request it
answers.

**Real Core** marks a row whose failure was made to happen against a real Octos,
in EN and ZH at 1440px and 390px; see [scenarios.md](scenarios.md).

## Connection and protocol

| Source                                                        | Before                                                                                                                         | After                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Session error after open (`session.error`)                    | Only the strip label "Retry needed"; the reason was in diagnostics alone. Stop failures and id-less protocol errors went here. | "Something went wrong talking to Octos." / "Try what you were doing again; if it keeps happening, copy the diagnostics for whoever runs the server." **Dismiss**, details. No Try again: the session is still connected, and only the failed action can be repeated. **Real Core: Stop with Core's replies lost.** |
| Recovery banner                                               | "Session recovery required … retry the connection", but no retry button; Copy diagnostics only.                                | "Octos could not restore this session automatically. This is not something you did. Try again; …" **Try again** (asks Core for the session again), details, Copy diagnostics.                                                                                                                                      |
| Inspection / History / History browsing / Review fail to load | "The Session authority changed…" for any failure, including a chunk that did not download. Raw dropped.                        | The authority sentence only when Core said so. Otherwise "Its controls could not be loaded. Check the connection and try again; if Octoscode was just updated, reload the page." Details. **Real Core: chunk blocked.**                                                                                            |
| A local command's code does not load                          | "Command unavailable. Nothing was sent. Try the command again when the connection is stable."                                  | "The command could not be loaded, so nothing was sent. Try it again; if Octoscode was just updated, reload the page." Details on the timeline row.                                                                                                                                                                 |
| "Origin not allowed" copy                                     | Offered "Open Settings › Providers", which the connect screen cannot reach.                                                    | No action offered; the sentence already names who fixes it (the server owner).                                                                                                                                                                                                                                     |
| Connect screen, pairing links, phone links                    | Typed copy, handshake details.                                                                                                 | Kept: already says what failed and what to do.                                                                                                                                                                                                                                                                     |

## Permission and approval

| Source                             | Before                                           | After                                                                                                                                                           |
| ---------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Approval answer not confirmed      | The raw RPC message as the whole text, no alert. | "Your answer was not confirmed." / "Choose again. If it keeps failing, copy the diagnostics for whoever runs the server." Details. **Real Core: replies lost.** |
| Question answer not confirmed      | Same.                                            | Same.                                                                                                                                                           |
| Permission menu cannot read or set | Raw message plus Retry.                          | "Permissions could not be read or changed." Retry, details.                                                                                                     |

## Model and turn

| Source                                                      | Before                                                                                                   | After                                                                                                                                                                                                                   |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Turn failed (timeline and turn summary)                     | Raw text under details; Core's code and the turn ID not shown.                                           | Details list Error code (`turn_failed`), Turn ID and the provider's words. **Real Core: model HTTP 500.**                                                                                                               |
| Turn rejected / review rejected                             | Body was the raw RPC message; code and data dropped.                                                     | "Octos did not accept this message, so nothing ran. Your text was kept; its reason is under Technical details." Code, kind, request, turn in details.                                                                   |
| Turn start timed out / unconfirmed / review outcome unknown | Fixed copy, raw dropped.                                                                                 | Same copy; details carry the raw words and the turn ID.                                                                                                                                                                 |
| Response status check failed                                | Generic text; the failure was dropped.                                                                   | Details with the failure and the turn ID.                                                                                                                                                                               |
| Model menu cannot read or set                               | Raw message plus Retry.                                                                                  | "Models could not be read or changed." Retry, details.                                                                                                                                                                  |
| Model change refused / runtime did not start                | Rebuilt without Core's reason or runtime error.                                                          | The notice keeps Core's reason and runtime error.                                                                                                                                                                       |
| Provider test / fetch / save fails (Settings › Models)      | Fixed copy only, because a provider's answer can echo the key.                                           | Same fixed copy; Core's answer (including a test that ran and failed, which used to read "The provider test did not pass.") is under Technical details with the typed key removed. **Real Core: unreachable endpoint.** |
| New chat when the model setup cannot be read                | "No usable model setup yet. Open a Code session once to finish setup" (blamed setup for an RPC failure). | "Could not read this server's model setup, so no chat was started. Try again; if it keeps failing, copy the diagnostics from Help." The setup sentence stays for the real case.                                         |

## Upload, download and preview

| Source                                   | Before                                                                                | After                                                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preview read fails                       | "This preview could not be loaded. Try again or download the file." Raw in a tooltip. | "This preview could not be loaded." / "Try again, or download the file to open it elsewhere." Try again, details. **Real Core: unreadable file.** |
| Download fails                           | Shown as the preview failure; its Try again reloaded the preview.                     | "The download did not finish." / "Nothing was saved. Try again." Try again repeats the download. Details. **Real Core.**                          |
| Image lightbox download fails            | "This file could not be loaded."                                                      | "The download did not finish. Try again."                                                                                                         |
| Sandboxed preview fails                  | "Try again or download the file", with no Try again button.                           | "This preview could not be shown." / "Download the file to open it elsewhere." Details.                                                           |
| Upload fails (attachment tray)           | "Upload failed" with Retry / Remove.                                                  | Kept. The raw text stays hidden on purpose: transport messages can carry secrets or private paths.                                                |
| Delivered file whose size cannot be read | "This file's size couldn't be verified. Download it to open it in another app."       | Kept: says what and what next. Seen on real Core for an unreadable delivered file.                                                                |

## Sessions: delete, rename, restore

| Source                                    | Before                             | After                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rename refused                            | The raw message as the whole text. | "The server did not rename this session. Try again." Details. If Core says `unknown_session`: "This session is no longer on the server; another tab or device may have deleted it." Leaving the field to read the details no longer sends the rename again, and Escape from there closes it. **Real Core: deleted from another tab.** |
| Delete refused                            | The raw message as the whole text. | "The server did not delete this session. Try again." in the confirm dialog, details.                                                                                                                                                                                                                                                  |
| Bulk delete / export, per row             | "{title}: {raw}".                  | The row's sentence plus details.                                                                                                                                                                                                                                                                                                      |
| A workspace's session list cannot be read | Raw message, no action.            | "This workspace's sessions could not be read." **Try again**, details.                                                                                                                                                                                                                                                                |
| Recovery banner                           | See Connection.                    |                                                                                                                                                                                                                                                                                                                                       |

## Import and export

| Source                                       | Before                                                                    | After                                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Export dialog cannot read the conversation   | Raw message through `t()`, Close only.                                    | "This conversation could not be read for export." / "Nothing was exported. Try again." Try again, details. **Real Core: replies lost.** |
| Archive search: the reader cannot start      | "Could not read this file. Choose it again." (as if the pick were wrong). | "This browser could not start reading the file. Reload the page, then choose it again."                                                 |
| Archive search: saved file no longer allowed | Same sentence.                                                            | "This browser did not allow reading the saved file. Choose it again."                                                                   |
| Memory import batches                        | Refused vs uncertain, raw inline, per-batch retry actions.                | Kept: already says what was written and what to do.                                                                                     |

## Storage, memory and skills

| Source                            | Before                     | After                                                                                                                                          |
| --------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage file list / snapshot list | "File list failed: {raw}". | "The server did not list the files." (snapshots likewise) / "Refresh to ask again." Details. **Real Core: replies lost.**                      |
| Installed skills / skill actions  | Raw message.               | "Installed skills could not be read." / "Skill actions could not be read." Try again, details. **Real Core (installed skills): replies lost.** |
| A skill action is not confirmed   | Raw message.               | "The action was not confirmed. Check its result before running it again." (it may have run). Details.                                          |
| Memory overview                   | Raw message.               | "Memory could not be read." Try again, details. **Real Core: replies lost.**                                                                   |

## Clipboard

| Source                                | Before                                                       | After                                                                                                                             |
| ------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `/copy` refused by the browser        | "Copy failed" with the browser's exception text as the body. | "This browser did not allow copying. Select the reply and copy it by hand." Browser's words in details. **Real browser refusal.** |
| Copy path in a preview                | Announced to screen readers only; nothing visible.           | "Could not copy the path." / "This browser did not allow it. Select the path and copy it manually."                               |
| Code block, session link, diagnostics | Fixed copy with a manual fallback.                           | Kept.                                                                                                                             |

## Unknown exceptions

| Source                                | Before                                                       | After                                                                                                            |
| ------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Error boundaries (view and app)       | Summary, redacted details, Retry / Reload, Copy diagnostics. | Kept: they were the model for `ErrorNotice`.                                                                     |
| Anything that reaches `session.error` | Invisible in the app (see Connection).                       | The session notice above; the report holds the failure.                                                          |
| Copy diagnostics report               | Versions, browser, connection state; no codes or IDs.        | Adds `failure`: message, code, kind, method, request ID, turn ID. Redacted as before; the token never enters it. |

## Not covered by N90

These still show the raw text alone, or nothing. Each needs its own state or
action, not a copy change:

- **Swallowed failures:**
  - Approving or denying a blocked peer's approval in the peer dock
    (`use-octos-session.ts`, respond `.catch(() => undefined)`): the row needs
    an error state.
  - `recoveryNotice` ("N Sessions could not be recovered") is published but
    never rendered.
  - `restoreArchived` ignores a failed save, so a failed un-archive looks done.
  - Workspace recovery treats a failed `listSessions` as "no history" and opens
    an empty session.
  - Remote Home and Mode Home open/create failures.
  - Scheduled-task polling and run-outcome reads.
  - `externalDriverCommands` load (peer control, resume chat).
  - OAuth cancel.
  - Expert team member files and usage reads.
- **Raw text as the whole message:** peers panels, history fork/rewind outcomes,
  resume dialog, context dialog, connectors, research, inventory, autonomy,
  supervision, scheduled tasks, memory search/detail/save, native review dialog,
  read-only-denied notice, chat file outputs control.
- **Codes still dropped:**
  - The interaction ledger keeps only the message string of a refused answer.
  - JSON-RPC errors without an id become a plain `Error`.
  - Usage reads drop the HTTP status.
  - A failed request reported to the session (Stop, a rejected frame) keeps only
    its message, such as "turn/interrupt timed out".
- **Preview tooltips:** CSV, PDF, Markdown images and attachment cards still
  keep the raw words in a tooltip.

Found in Core while testing, not changed here: an unreadable workspace file is
reported as `workspace_file_escape` (-32120) or `workspace_file_not_found`
(-32170), not as a permission problem. The web's message does not depend on that
kind.
