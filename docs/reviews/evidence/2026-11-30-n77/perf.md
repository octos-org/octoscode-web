# N77 on the N70 dataset: 1,000 sessions in 200 workspaces

Setup:

- Same Octos 2.1.0 state and scripts as the N70 evidence (`../2026-11-30-n70/`).
- The production builds of main (d713bad) and of this branch were served one
  after the other, against the same Core instance.
- Desktop is 1440×960, unthrottled. Phone is 390×844 at 4× CPU slowdown.
- Times are page-clock ms, from the input event (or navigation start) to the
  first animation frame that shows the result.

## N70 unchanged

The first desktop run on main was a cold Core (1472 ms) and is left out.

|                                            | main       | this branch       |
| ------------------------------------------ | ---------- | ----------------- |
| Desktop: first screen (conversation shown) | 528        | 527, 536          |
| Desktop: 100 rows listed                   | 726        | 719–734           |
| Desktop: search "billing" / "e"            | 126 / 137  | 126–127 / 136–137 |
| Desktop: switch session (6 switches)       | 84–110     | 81–113            |
| Phone: first screen                        | 931, 954   | 946, 967          |
| Phone: drawer, 100 rows listed             | 2001, 2048 | 1996, 2019        |
| Phone: drawer, tap to rows                 | 194, 195   | 193, 193          |
| Phone: switch session                      | 191–318    | 199–295           |

- The sidebar still lists sessions with one `session/list` per workspace.
- Picking, archiving and restoring send nothing to Core. There is no per-session
  polling.
- Initial JS is 304637 B, against 304445 B on main (+192 B). The batch bar, the
  archive dialog, the delete dialog and the Markdown export load on first use.

## Picking with 523 rows listed

Select all picks every listed row of the 20 open workspaces, folded ones
included.

| Step                                            | Desktop | Phone (4×) |
| ----------------------------------------------- | ------- | ---------- |
| Select sessions → boxes and bar shown           | 34      | 89–96      |
| Select all 523                                  | 13      | 66–68      |
| Toggle one row                                  | 9       | 50–54      |
| Archive 522                                     | 13      | 66–67      |
| Open the archive (522 entries, first 100 shown) | 326     | 378–380    |
| Search key in the archive                       | 5       | 19–20      |
| Clear the search (100 rows back)                | 16      | 67–68      |
| Select all in the archive                       | 6–7     | 29–31      |
| Restore 522                                     | 27–29   | 114–118    |

- **Select sessions:** the first try took 317 ms on desktop. A newly mounted
  `React.lazy` boundary holds its reveal for 300 ms (React 19's Suspense
  throttle), so the bar trailed the checkboxes. The bar's module is now loaded
  directly, and fetched as soon as the pointer is over the button.
- **Opening the archive:** that 300 ms is the same throttle that every lazy
  dialog in the app pays on its first open.
- **The archive list:** it shows 100 entries at a time, with "Show 100 more".
  When all 522 entries rendered at once, opening it took 559 ms on the phone.
