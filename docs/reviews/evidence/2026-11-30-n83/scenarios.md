# N83 against a real Octos

Setup:

- Octos 2.1.0 (48a1a68dc) with a stub model, and the production build of this
  branch.
- The folders live on the server under `home/ws/`:
  - `alpha` and `beta`;
  - two folders both named `app` (`one/app`, `two/app`);
  - a long nested path;
  - `doomed`, deleted after use;
  - `sealed`, set to `chmod 000` after use.

## Scenario `a1`

Run in EN and ZH, at 1440px and 390px; all 4 runs agree.

The first tab uses every folder, then leaves an unsent draft in alpha. A second
tab of the same browser connects:

| Step                                              | Result                                                                                                                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The home lists the recent workspaces              | Order follows last use: alpha, beta, sealed, doomed, the long path, `two/app`, `one/app`. That is not the order the folders were added in. Each row shows its path, last use and newest session. |
| Folders that no longer open                       | `sealed` shows "No permission to open this folder" and `doomed` shows "Folder not found on the server". Both have Open disabled.                                                                 |
| Remove `doomed`                                   | The row goes. 0 `session/delete` are sent.                                                                                                                                                       |
| Open `beta` from the home                         | Lands in beta's session.                                                                                                                                                                         |
| **New session** → **Open** alpha's newest session | Lands in alpha, and its unsent draft is still there.                                                                                                                                             |
| Folders named alike                               | Paths are cut from the start, so the two `app` rows read `…/ws/one/app` and `…/ws/two/app`, even at 390px.                                                                                       |
| Where the list is kept                            | In localStorage under `account:["<server origin>","<user>"]`. Forget clears it.                                                                                                                  |

## Scenario `a2`

| Check                                                                    | Result                                                                                            |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Same browser, another server origin (`localhost` instead of `127.0.0.1`) | 0 recent rows. The home falls back to its existing empty state, the folder browser.               |
| Keyboard                                                                 | Tab moves row → New → Remove → next row. Enter on a row opens its newest session.                 |
| Two modes on, Code home while a chat is open                             | The home lists the recent workspaces. A click opens beta's Code session, and Code stays selected. |

## Before and after

`before-desktop-en-picker.png` is main's picker for comparison: name and path
only, and every click starts a new session.
