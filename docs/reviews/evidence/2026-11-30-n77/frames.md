# N77 against a real Octos: protocol frames

Setup:

- Octos 2.1.0 (48a1a68dc) with a stub model, and the production build of this
  branch.
- A small proxy sits between the page and Octos and can cut the network.
- Frames were logged from the page's WebSocket. Only the method name and time
  were kept, never the params.

| Run                                             | `session/delete` | What happened                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| s1 (EN desktop, EN 390px, ZH desktop, ZH 390px) | 0                | **Select all 9** picks 9 sessions. The delete dialog lists the 8 idle ones and leaves out the running one; it was cancelled. Export of 3 sessions sends 3 `session/hydrate` and saves one `octos-3-conversations.md` in N35's format (sample: `export-zh-phone-3-conversations.md`). Archive with the running session picked: "Archived 2 of 2. Skipped 1". The archive dialog finds an entry by search, and Restore lists it again. Picking and archiving send nothing to Core. |
| s2 (EN desktop, EN 390px, ZH desktop)           | 5 per run        | **Delete 3**, including the open session, sends 3 deletes, the open one last. The page then opens a surviving session (`?s=`), and the list refreshes once (one `session/list` per open workspace). With the network cut, **Delete 2** reports "Deleted 0 of 2" and lists both failures. **Retry failed**, once the network is back, sends 2 deletes: "Deleted 2 of 2". On a phone the drawer stays open on the report.                                                          |
| k1 (EN desktop, keyboard only)                  | 0                | Covered in the table below.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

Keyboard walk (k1):

| Action                       | Result                                                                             |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| Enter on **Select sessions** | Selecting turns on (`aria-pressed`).                                               |
| Tab                          | Moves through the bar's enabled buttons to the tree. Disabled actions are skipped. |
| Space or Enter on a row      | Toggles it: `aria-selected`, on a tree with `aria-multiselectable`.                |
| Shift+Tab                    | Reaches **Archive**. Enter on it gives "Archived 2 of 2."                          |
| **Done selecting** (×)       | Focus returns to **Select sessions**.                                              |
| Open the archive             | Focus starts in its search box. Tab reaches **Restore ‹title›**.                   |
| Enter on **Restore ‹title›** | Restores it, and focus goes back to the search box.                                |
| Escape                       | Closes the dialog, and focus returns to **Archived sessions**.                     |
