# N83 on the N70 dataset: 1,000 sessions in 200 workspaces, 20 of them recent

Setup:

- Same Octos 2.1.0 state and scripts as the N70 evidence (`../2026-11-30-n70/`).
- The production builds of main (695b24c) and of this branch were served one
  after the other, against the same Core instance.
- Desktop is 1440×960, unthrottled. Phone is 390×844 at 4× CPU slowdown.
- Times are page-clock ms, from the input event (or navigation start) to the
  first animation frame that shows the result.
- Every run is a fresh browser context: the tab is seeded with the 20 largest
  workspaces, as the app records them, then reloaded.
- The first desktop run of each build was a cold Core and is left out.

## N70 unchanged

|                                              | main              | this branch       |
| -------------------------------------------- | ----------------- | ----------------- |
| Desktop: first screen (conversation shown)   | 560, 582          | 540, 552, 555     |
| Desktop: 100 rows listed                     | 789, 814          | 746, 750, 758     |
| Desktop: search "billing" / "e"              | 127–128 / 138–142 | 126–128 / 136–137 |
| Desktop: switch session (6 switches)         | 91–119            | 89–113            |
| Phone: first screen                          | 927, 931, 939     | 915, 938, 964     |
| Phone: drawer, 100 rows listed               | 2027, 2042, 2056  | 2035, 2045, 2079  |
| Phone: drawer, tap to rows                   | 198–216           | 201–208           |
| Phone: switch session                        | 195–339           | 200–345           |
| Phone: long tasks on the first screen, total | 205–259           | 217–270           |

- The sidebar still lists sessions with one `session/list` per recent workspace.
- Initial JS is 305545 B, against 306217 B on main (−672 B): the
  recent-workspace list code left the initial chunk. Only the storage key and
  Forget's clearing stay there.
- **Two fixes made the phone numbers match.** An earlier build of this branch
  was about 60 ms slower on the phone drawer:
  - Recording a use re-projected the 1,000 sidebar rows. The sidebar's input now
    changes only when the list's order does.
  - The recent-workspace summary was recomputed as each of the 20 listings
    arrived. It is now computed only while the home, the picker or the Code home
    shows it, with one pass per workspace.

## The folder picker with 20 recent workspaces

**New session** opens the picker.

|                                        | main       | this branch                                  |
| -------------------------------------- | ---------- | -------------------------------------------- |
| Desktop: click to 20 rows shown        | 23.0, 23.3 | 29.1, 33.0                                   |
| Phone: click to 20 rows shown          | 95.7, 95.7 | 99.0, 118.7                                  |
| Frames sent in the 3 s after the click | none       | 20 `onboarding/workspace_list`, nothing else |

- Each row now carries its last use, its newest session, Open or New, and
  Remove.
- The 20 `onboarding/workspace_list` calls are the one check per showing of
  whether each folder still lists. Nothing repeats while the picker stays open.
- Reordering the rows when a session finishes does not check again; only a
  change in the set of folders does.
