# N90 against a real Octos

Setup:

- Octos 2.1.0 (48a1a68dc) with a stub model, and the production build of this
  branch. The seeded browser profile and the two Code workspaces of N86
  (`n86-red`, `n86-blue`) are reused; each run copies the profile.
- The page reaches Core through a local proxy that can lose Core's replies (it
  still delivers the page's requests), so a request can go unanswered for real.
- The browser allows clipboard reads, so a run can check what Copy diagnostics
  put there.

Each step makes one failure happen, reads the notice, then focuses its
**Technical details** summary and presses Enter, the way a keyboard user opens
it. Run in EN and ZH, at 1440px and 390px; all 4 runs agree (differences below).

| Step | How it fails                                                                                              | What the page says                                                                                                                                                                                                                                   | Technical details, opened with Enter                                                                                                                                                    |
| ---- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C    | The model answers HTTP 500.                                                                               | **Turn failed** · "This turn failed before it completed." **Retry this turn**.                                                                                                                                                                       | Error code `turn_failed`, Turn ID, the provider's words. Copy diagnostics: the report has `failure`, and not the access token.                                                          |
| A    | The `history-binding` chunk is blocked and the page reloaded; then `/fork`.                               | **History unavailable** · "Its controls could not be loaded. Check the connection and try again; if Octoscode was just updated, reload the page." It used to blame a session change.                                                                 | "Failed to fetch dynamically imported module: …/history-binding-….js".                                                                                                                  |
| H    | The browser refuses the clipboard (`NotAllowedError`); then `/copy`.                                      | **Copy failed** · "This browser did not allow copying. Select the reply and copy it by hand."                                                                                                                                                        | "Write permission denied." (the browser's words, which used to be the whole message).                                                                                                   |
| D    | A reply links a workspace file Core cannot read (mode 000). Open it, then Download.                       | "This preview could not be loaded." / "Try again, or download the file to open it elsewhere." **Try again**. Then "The download did not finish." / "Nothing was saved. Try again."                                                                   | `-32120`, `workspace_file_escape`, `session/files/read`, its request ID, Core's words. The download's own request ID is different.                                                      |
| E    | Another tab deletes the session; this tab renames it.                                                     | "This session is no longer on the server; another tab or device may have deleted it." No retry is offered: it cannot work.                                                                                                                           | `-32100`, `unknown_session`, `session/title.set`. Reading the details does not send the rename again; Escape from them closes the field.                                                |
| M    | Settings › Models › Add provider, Base URL `http://127.0.0.1:9/v1`, a typed API key, **Test connection**. | "Connection failed. Check the endpoint, protocol, model, and credential." (unchanged).                                                                                                                                                               | Core's answer: "… tcp connect error: Connection refused (os error 111)". It used to be "The provider test did not pass." The typed key is in neither the details nor the copied report. |
| R    | A 30 s turn is running; the proxy loses Core's replies; **Stop**.                                         | After the 30 s request timeout: "Something went wrong talking to Octos." / "Try what you were doing again; if it keeps happening, copy the diagnostics for whoever runs the server." **Dismiss**. It used to be only "Retry needed" by the composer. | "turn/interrupt timed out". Dismiss removes the notice.                                                                                                                                 |
| P    | A command waits for approval; the proxy loses Core's replies; **Deny**.                                   | Inside the approval panel: "Your answer was not confirmed." / "Choose again. If it keeps failing, copy the diagnostics for whoever runs the server." The raw RPC text used to be the whole message.                                                  | "approval/respond timed out".                                                                                                                                                           |
| X    | **More actions › Export conversation…** while Core's replies are lost.                                    | "This conversation could not be read for export." / "Nothing was exported. Try again." **Try again**, which reads it again once Core answers. It used to show the raw text with only Close.                                                          | Request `session/hydrate`, "session/hydrate timed out".                                                                                                                                 |
| G    | Settings › Storage, then Memory, then Skills, each opened while Core's replies are lost.                  | "The server did not list the files." (and the snapshots) / "Refresh to ask again."; "Memory could not be read." **Try again**; "Installed skills could not be read." **Try again**. Each used to be the raw text.                                    | Request `session/files.list`, `memory/overview`, `profile/skills/list`, each "timed out".                                                                                               |

## Differences between the runs

- **Same messages, codes and requests** in all four runs, in each run's
  language. Core's own words in the details stay as Core sent them, in English.
- **The phone (390px) differs only in where things are:**
  - Search, Settings and the session list open from the drawer.
  - Notice buttons are 44px tall.
  - The rename refusal and its details wrap inside the drawer row.
  - The approval panel scrolls its details above the answer buttons.
- **Request IDs differ by a few between runs**, as the pages send different
  numbers of requests before each step.
- **Core's reason for the unreadable file varies.** It was
  `workspace_file_escape` in every final run. An earlier run that opened a link
  to an already deleted file got `workspace_file_not_found` (-32170) with the
  same message on the page.

Screenshots in this folder:

- `en-desktop-c-turn-failed`, `zh-desktop-a-chunk`, `en-desktop-h-clipboard`
- `en-desktop-d-download`, `en-phone-d-download`
- `zh-desktop-e-rename`, `en-phone-e-rename`
- `en-desktop-m-provider-test`, `en-phone-r-no-answer`, `zh-phone-p-approval`
- `zh-desktop-x-export`, `en-desktop-g-storage`

The scripts are `n90-errors.py` (C, A, H, D, E, M, R) and `n90-stall.py` (P, X,
G), run from the same harness as N83 and N86. They ran on these builds:

- **C to R:** all four runs on this branch before its rebase onto N85 and before
  the last CSS fixes. Those fixes cover the Storage rows and the notice's button
  and title colors under host styles. The same steps then ran on EN 1440px after
  the rebase, with the same results.
- **P, X and G:** all four runs after the rebase, then on EN 1440px again on the
  final build, which took the Storage screenshot.

## Not exercised on a real Core

These changed, but this setup has no real way to make them fail:

- The recovery banner's **Try again**: it needs a projection gap or a failed
  re-hydrate after reconnect. It calls the same `retryRecovery` as the sidebar's
  existing Retry.
- A refused delete: Core deletes a session that is already gone without an
  error, so the stale-tab case succeeds.
- A question answer, the permission and model menus, a refused turn start, the
  sandboxed preview, the image lightbox and archive search. They use the same
  `ErrorNotice` and `failureFacts` as the steps above; no e2e spec asserts their
  copy.
