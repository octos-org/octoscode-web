# N89: long tasks in common operations

## Setup

- **Core:** Octos 2.1.0 (48a1a68dc) on an isolated data dir, with a stub
  OpenAI-compatible model. Every turn and tool step below was run by Core
  itself.
- **Dataset**, the same for every run:
  - one Code session of 60 turns: 50 turns of 3 `read_file` steps and 10 of 20
    (350 steps), each ending in a long markdown reply (heading, list, table,
    30-line code block);
  - 122 short Code sessions in 12 workspaces;
  - 30 chats of two turns.

  The long session is past Core's frame cap: Core sends its 820 messages as the
  first and last 205, with a marker between them (opened since #593).

- **Web:** production builds.
  - _before_ is main `e0d9f9e` plus #593 (`8975bd3`), so the long session can be
    opened at all;
  - _after_ adds this change.
  - Both were served as static files.
- **Browser:** Chromium 156.0.8078.4 (Playwright 1.64.1) on an AMD EPYC 7F72
  host.
  - **Desktop:** 1440×960, no throttling.
  - **Phone:** 390×844 mobile emulation (touch, mobile viewport) with Chrome's
    CPU throttling at **4×** and **6×**. This is emulation, not a measured
    physical phone.
- **Runs:** 5 per variant and condition, before and after interleaved, each in a
  fresh browser context. The tab starts in a short Code session, with the long
  session's workspace in the sidebar.

## Method

Each operation is timed from its input event (pointerdown) to the first
animation frame that shows its result. Then the page sits for 1.5 s, and every
long task (Long Tasks API, 50 ms or more) that started in that time is kept,
with the input's Event Timing duration.

1. **Open long session:** click it in the sidebar (on a phone, from the drawer),
   until the newest reply's heading shows.
2. **Expand tool steps:** open the newest turn's step group, until its rows are
   in the page.
3. **Open settings:** until the General section shows.
4. **Switch theme:** Dark, then Light, until `data-theme` changes.
5. **Switch to Chat**, then **back to Code**. Code reopens the long session.

Medians and worst values are shown, never averages. Long tasks from all 5 runs
are pooled for the distribution.

## Before and after

Each cell is before → after. "Longest task" is the longest task in a run, as the
median and the worst of the 5 runs. "Long tasks" counts every long task in all 5
runs. "Done" is input to the result on screen (median). Opening the long session
takes 3.4–4.5 s to show in both variants. Most of that is outside long tasks:
the history request to Core, and short tasks.

### Desktop, no throttling

| Operation            | Longest task, median / worst | Long tasks in 5 runs | Long-task time per run, median | Done, median     |
| -------------------- | ---------------------------- | -------------------- | ------------------------------ | ---------------- |
| Open long session    | 78 / 83 → 70 / 83 ms         | 10 → 5               | 137 → 70 ms                    | 3,426 → 3,415 ms |
| Expand tool steps    | none → none                  | 0 → 0                | 0 → 0 ms                       | 64 → 28 ms       |
| Open settings        | none → none                  | 0 → 0                | 0 → 0 ms                       | 38 → 28 ms       |
| Switch theme (dark)  | none → none                  | 0 → 0                | 0 → 0 ms                       | 57 → 58 ms       |
| Switch theme (light) | none → none                  | 0 → 0                | 0 → 0 ms                       | 54 → 41 ms       |
| Switch to Chat       | 54 / 57 ms → none            | 5 → 0                | 54 → 0 ms                      | 78 → 41 ms       |
| Switch to Code       | 52 / 58 ms → none            | 4 → 0                | 52 → 0 ms                      | 264 → 93 ms      |

### Phone, 4× CPU slowdown

| Operation            | Longest task, median / worst | Long tasks in 5 runs | Long-task time per run, median | Done, median     |
| -------------------- | ---------------------------- | -------------------- | ------------------------------ | ---------------- |
| Open long session    | 359 / 364 → 325 / 334 ms     | 106 → 25             | 1,689 → 733 ms                 | 4,107 → 4,008 ms |
| Expand tool steps    | 108 / 112 → 65 / 70 ms       | 5 → 5                | 108 → 65 ms                    | 160 → 110 ms     |
| Open settings        | 143 / 163 → 81 / 85 ms       | 5 → 5                | 143 → 81 ms                    | 179 → 120 ms     |
| Switch theme (dark)  | 132 / 161 → 80 / 83 ms       | 10 → 5               | 221 → 80 ms                    | 188 → 135 ms     |
| Switch theme (light) | 133 / 140 → 66 / 75 ms       | 5 → 5                | 133 → 66 ms                    | 186 → 113 ms     |
| Switch to Chat       | 218 / 227 → 99 / 106 ms      | 75 → 5               | 1,153 → 99 ms                  | 354 → 166 ms     |
| Switch to Code       | 219 / 252 → 119 / 167 ms     | 75 → 5               | 1,164 → 119 ms                 | 366 → 207 ms     |

### Phone, 6× CPU slowdown

| Operation            | Longest task, median / worst | Long tasks in 5 runs | Long-task time per run, median | Done, median     |
| -------------------- | ---------------------------- | -------------------- | ------------------------------ | ---------------- |
| Open long session    | 520 / 556 → 463 / 470 ms     | 92 → 24              | 2,547 → 1,018 ms               | 4,484 → 4,342 ms |
| Expand tool steps    | 162 / 193 → 97 / 108 ms      | 5 → 5                | 162 → 97 ms                    | 222 → 165 ms     |
| Open settings        | 210 / 216 → 129 / 145 ms     | 6 → 5                | 213 → 129 ms                   | 252 → 178 ms     |
| Switch theme (dark)  | 201 / 227 → 102 / 118 ms     | 6 → 5                | 201 → 102 ms                   | 270 → 170 ms     |
| Switch theme (light) | 198 / 219 → 106 / 111 ms     | 5 → 5                | 198 → 106 ms                   | 270 → 172 ms     |
| Switch to Chat       | 325 / 343 → 140 / 175 ms     | 75 → 5               | 1,754 → 140 ms                 | 523 → 228 ms     |
| Switch to Code       | 322 / 363 → 176 / 198 ms     | 75 → 5               | 1,649 → 176 ms                 | 508 → 296 ms     |

The full table, with the pooled median and p90 of every long task, is
`results/summary.md` in the raw material.

After rebasing onto main `fd2327b`, which adds #592's command output, the
rebased build was compared with the after build: 3 more interleaved runs each,
on a 4× phone and on desktop. The medians matched within 10 ms. The worst values
were the same, apart from one 53 ms theme task on desktop in one rebased run.

## Where the time went (CPU profiles, 4× phone)

The call stacks come from CPU profiles of the same steps on an unminified build
of each variant, sampled every 0.2 ms.

| Operation                                    | Before: what the long tasks were doing                                                                                                                                                                                                              |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open long session                            | Markdown parsing (react-markdown → mdast) 1,113 of 2,031 busy ms. Hydrating the timeline (`timelineFromCanonicalHydrate`, 334 ms), most of it folding 700 replayed tool events, each scanning every entry (`hasTerminal` 115 ms).                   |
| Switch to Chat / Code                        | Markdown parsing 707 of 1,171 ms (Chat) and 650 of 1,102 ms (Code): every visible reply re-parsed on a re-render whose text did not change.                                                                                                         |
| Open settings, switch theme, expand steps    | The same markdown re-parse under a whole-tree re-render (45–55% of the busy time). Then React and style work.                                                                                                                                       |
| Switch to Code (left after the markdown fix) | `toolTargetFull` reading each tool row's target on every render. A row whose start was lost passes its whole output: not JSON, so it was scanned with a new `RegExp` per key. Also `formatTokenCount`, which built an `Intl.NumberFormat` per call. |

## The changes

1. **Markdown is parsed once per text.** `markdown-cache.ts`:
   - react-markdown's `Markdown` is a pure function of its options, so the
     element tree of a finished reply is kept by renderer and text;
   - least recently used goes first after 300 entries, and texts over 200 KB are
     never kept;
   - streaming text is never cached;
   - a reply's contents (headings with ids) are part of the renderer key, so the
     output is the same as before.
2. **Hydrating a long session folds cheaper.**
   - `hasTerminal` builds its fence id once per call, not once per entry.
   - `startTool` looks its entry up once.
   - `upsert` replaces one slot of a copy instead of mapping every entry through
     a closure.
   - Same results; the fold is still linear per event (see below).
3. **Tool rows and usage labels stop recomputing.**
   - `toolTargetFull` remembers each arguments text per key list (up to 2,000)
     and compiles each key's pattern once.
   - `formatTokenCount` and `formatUsd` reuse their `Intl.NumberFormat`.

## Same page before and after

The same views were taken in both builds, unthrottled, with `shot89.py`: the
long session's newest reply on desktop, and its expanded steps on a phone.

- `before-desktop-reply.png` and `after-desktop-reply.png` differ only in the
  sidebar's "52m" / "53m" age of one session, because they were taken a minute
  apart.
- `before-phone-steps.png` and `after-phone-steps.png` are identical pixel for
  pixel.

## Over 50 ms after the change, and why

| Condition | Operation         | Longest task, median / worst | Why it is still there                                                                                                                                                                                                                                                                                                              |
| --------- | ----------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop   | Open long session | 70 / 83 ms                   | First parse of the visible replies plus hydrating 820 messages and 700 tool events.                                                                                                                                                                                                                                                |
| 4× / 6×   | Open long session | 325 / 334, 463 / 470 ms      | The same, slowed down. Hydrating folds each replayed tool event into a new copy of the entry list (quadratic in a long session). Making it linear means changing the fold the live notifications use too, which is beyond a minimal fix. Total long-task time is down by more than half, and the trailing 50–85 ms tasks are gone. |
| 4× / 6×   | Switch to Code    | 119 / 167, 176 / 198 ms      | Reopening the long session re-renders its timeline rows and the whole shell (sidebar projection, model facts). No single app function stands out any more.                                                                                                                                                                         |
| 4× / 6×   | Switch to Chat    | 99 / 106, 140 / 175 ms       | The shell re-render.                                                                                                                                                                                                                                                                                                               |
| 4× / 6×   | Open settings     | 81 / 85, 129 / 145 ms        | Mounting the dialog: React plus layout.                                                                                                                                                                                                                                                                                            |
| 4× / 6×   | Switch theme      | 66–83, 102–118 ms            | The whole page restyles, because the theme is CSS variables on the root.                                                                                                                                                                                                                                                           |
| 4× / 6×   | Expand tool steps | 65 / 70, 97 / 108 ms         | Mounting the group's rows. In this session each step is listed twice (below), so 40 rows.                                                                                                                                                                                                                                          |

## Found on the way

- **Long sessions could not be opened** ("session/hydrate returned an invalid
  result"). Fixed separately in #593.
- **Not changed here:** with a shortened history, an expanded step group lists
  each step twice: a "Tool output" row from a replayed result whose start was
  not replayed, and the named "Read file …" row. A short session lists each step
  once.
- **Not changed here:** in a shortened history, Core also cuts long text ("[3075
  bytes truncated]", see `after-desktop-reply.png`). The newest replies of this
  session show cut mid-list, and their tables and code blocks are lost. Both
  variants show the same text.

## No regression in N70 and N59

T-0865's N70 sidebar test ran unchanged (`measure.py`, 1,000 sessions in 120
workspaces, Core 2.1.0), with the same two builds alternating, three cold runs
each. Medians, before → after:

| Operation                                                            | Desktop      | Phone, 4×    |
| -------------------------------------------------------------------- | ------------ | ------------ |
| First screen: conversation shown                                     | 562 → 560 ms | 988 → 946 ms |
| First screen: sidebar complete (desktop) / drawer first open (phone) | 772 → 764 ms | 214 → 207 ms |
| Show all 138 sessions of one workspace                               | 29 → 29 ms   | 124 → 133 ms |
| Back to the grouped view                                             | 51 → 41 ms   | 164 → 159 ms |
| Search "e" (523 matches): key → results                              | 137 → 135 ms | 184 → 185 ms |
| Switch session: tap → conversation shown                             | 102 → 105 ms | 224 → 224 ms |
| Scrolling the tree, list or expanded tree: slowest frame             | 17 → 17 ms   | see below    |

Both builds sent the same protocol requests. On a phone, scrolling the expanded
tree dropped more frames in the 3 after runs (5–13 of 74) than in the 3 before
runs (0–1). Re-running that scroll alone, 10 times per build in ABBA order, gave
a median of 4.5 dropped frames before and 3 after.

- A rendering trace of each build shows the same work per scroll: 74 style
  recalculations, 187 paints and 73 layer updates, for 1.14–1.28 s of paint.
- Paint at 4× is about 16 ms per frame, so whether a frame slips depends on the
  host, not the build.
- No script runs during that scroll except React's scroll event dispatch, 50–75
  ms in both builds.

T-0865's N59 In progress test (`n59.py`) could not run on this host's Core. Core
2.1.0 refuses the approval step's command because there is no sandbox, so the
session never asks for approval. That happens with both builds.

A copy without that step (`n59-lite.py`) ran twice per build on desktop. In it,
B is a second slow turn. On this Core the stub's slow turns end as Failed too,
so only these checks could run:

- **Rows appear:** the three sessions show as Running when their turns start, in
  both builds.
- **Rows turn Failed:** a row turns Failed 7–17 ms after Core's turn-end frame.
  - Before: 7.4–16.8 ms.
  - After: 7.1–11.0 ms.
- **Home page:** a new session's home page lists the same rows.

The phone copy stopped at the New session dialog in both builds.

This change touches none of the In progress code, which is `SessionActivity`.

## Raw material

Outside the repository, in `/data2/kamico/octos-T-0891/`:

- `results/<variant>/<condition>/run-*.json`: every run's rows.
- `results/<variant>/trace-phone-4x/trace-0.json`: Chrome Performance traces of
  one run each; they open in the DevTools Performance panel.
- `results/<variant>/profile-phone-4x-0/*.cpuprofile`: CPU profiles per
  operation, from the unminified builds.
- `results/n70-summary.md`, `results/n59-summary.md`, `results/n59/`: the N70
  and N59 runs. N70's run files are with T-0865's instance, in
  `/data2/kamico/octos-T-0884/n70/n89-{before,after}/`.
- `results/scroll70/`: the expanded-tree scroll runs, with their CPU profiles
  and traces (`abba.log` for the 10 + 10 runs).
- `results/head-check/`: the after build against the rebased build.
- `scripts/`: the seed, measurement, profile, trace and summary scripts.
- `dataset.json`: session ids.
