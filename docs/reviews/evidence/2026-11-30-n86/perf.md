# N86 on the N70 dataset: 1,000 sessions in 200 workspaces

Setup:

- Same Octos 2.1.0 state and scripts as the N70 evidence (`../2026-11-30-n70/`).
- The production builds of main (03ed81a) and of this branch were served one
  after the other, interleaved, against the same Core instance.
- Desktop is 1440×960, unthrottled. Phone is 390×844 at 4× CPU slowdown.
- Times are page-clock ms, from the input event (or navigation start) to the
  first animation frame that shows the result.
- Every run is a fresh browser context, seeded with the 20 largest workspaces as
  the app records them, then reloaded. Main's first, cold-Core run is left out.

## The palette

Three runs per viewport, after the first screen settled. A session is open, so
all five groups can answer.

|                                                  | Desktop              | Phone (4× CPU)       |
| ------------------------------------------------ | -------------------- | -------------------- |
| Ctrl+K / **Search everything** to the open input | 17–21                | 95–145               |
| "e" to its results (13 rows over 1,000 sessions) | 6–9                  | 41–43                |
| "billing" to its results                         | 4–5                  | 15–17                |
| Arrow key to the next row                        | 2–3                  | 4–6                  |
| Enter to the palette closed                      | 19–21                | 90–110               |
| Recent outputs read, from opening                | 2,660–2,670          | 2,920–2,990          |
| Requests before the pick                         | 24 `session/hydrate` | 24 `session/hydrate` |
| Long tasks before the pick                       | 0                    | 55–74                |

- The palette loads its code on the first Ctrl+K and renders without a Suspense
  boundary. With `React.lazy` the first open took 312 ms: React holds a new
  boundary's reveal for 300 ms.
- **The only requests are Recent outputs' own read**: the newest 24 sessions,
  once, on the first query. The Recent outputs page then uses the same read, and
  reopening the palette sends nothing. Typing never sends anything. The phone's
  long tasks are that read's replies being parsed, the same work the page does.
- Groups that need no request show at once. Recent outputs come last, so the row
  Enter picks does not move when they arrive.

## N70 unchanged

|                                            | main              | this branch                          |
| ------------------------------------------ | ----------------- | ------------------------------------ |
| Desktop: first screen (conversation shown) | 546–573 (11 runs) | 559–577 (4 runs)                     |
| Desktop: 100 rows listed                   | 739–783           | 770–787                              |
| Desktop: search "billing" / "e"            | 125–128 / 136–138 | 125–126 / 135–136                    |
| Desktop: switch session (6 switches a run) | 93–121            | 92–114                               |
| Phone: first screen                        | 943–985           | 924–984 (7 runs, both branch builds) |
| Phone: drawer, 100 rows listed             | 2,068–2,113       | 2,053–2,085                          |
| Phone: drawer, tap to rows                 | 199–218           | 201–215                              |
| Phone: search "billing" / "e"              | 135–138 / 180–183 | 135–138 / 180–183                    |
| Phone: switch session                      | 202–345           | 212–355                              |

- Desktop first screen and 100 rows read about 10 ms later on this branch,
  inside the spread of either build. On the phone, where 4× CPU would make any
  added script work four times as long, the two builds match.
- One of the branch's phone runs had a slow stretch (switches of 338–355 ms).
  The other five branch phone runs, before and after the last change, did not.
- The sidebar still lists sessions with one `session/list` per recent workspace.
  The palette searches the rows the sidebar already has.
- Initial JS is 306008 B against 305895 B on main (+113 B: the focus rules in
  the shared modal surface). The palette is its own chunk, loaded on first use.
