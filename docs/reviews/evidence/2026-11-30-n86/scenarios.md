# N86 against a real Octos

Setup:

- Octos 2.1.0 (48a1a68dc) with a stub model, and the production build of this
  branch. Two modes (Chat and Code) are on.
- Seed, once: two Code workspaces under `home/ws/`, `n86-red` and `n86-blue`.
  Each session asked the model to deliver a file it had written, and Core
  delivered it with its own `send_file` tool (`red-report.md`, `blue-data.csv`).
  A turn in red was saved as the My template "Red weekly". One chat was asked
  about "red tea".
- Each run copies the seeded browser profile, so the tab knows the recent
  workspaces as a returning user's would, and connects with no session open.

## Scenario `n86-palette`

Run in EN and ZH, at 1440px (Ctrl+K) and 390px (sidebar drawer → **Search
everything**); all 4 runs agree.

| Step                      | Result                                                                                                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No session open, "n86"    | Sessions: blue and red, newest first, as the sidebar lists them. No Recent outputs and no Commands: nothing is open to read them from or run them in.                       |
| "n86-red", Enter          | Lands in red's session.                                                                                                                                                     |
| "report"                  | Recent outputs: `red-report.md · n86-red`. The first query reads the newest sessions once (6 `session/hydrate` here); the other groups show while it reads.                 |
| Escape                    | The palette closes and focus is back where it was: the composer on desktop, **Search everything** in the phone drawer.                                                      |
| Reopen, "red-report"      | Same result, 0 requests: the read is reused.                                                                                                                                |
| Enter on the output       | Recent outputs opens with `red-report.md` in its preview. 0 more `session/hydrate`: the page uses the palette's read. On the phone the preview fills the screen.            |
| "Red weekly" in red       | My templates: "Red weekly". Enter fills the composer with its prompt and focuses it. The red session also matches, by its last prompt.                                      |
| "Red weekly" in blue      | No My templates group: templates stay in the workspace they were saved in.                                                                                                  |
| "dark" (ZH "深色"), Enter | Settings opens on General with **Light / dark appearance** focused.                                                                                                         |
| "comp"                    | Settings (Interface density, Browser notifications) and Commands (`/context`, by its alias). Commands this Core does not offer are left out, as in the composer's "/" list. |
| "zzqq"                    | "No matching results." (ZH "没有匹配的结果。")                                                                                                                              |
| Switch to Chat, "red"     | Sessions: only the chats (two, both about red tea). The Code sessions in `n86-red` and `red-report.md` are not offered.                                                     |
| Requests                  | While typing: none. The only requests the palette makes are the one read of Recent outputs' newest sessions.                                                                |
