# A shortened session history opens

Octos 2.1.0 (48a1a68dc) with a stub model. One Code session of 60 turns and 350
`read_file` steps, made through the real protocol. Its `session/hydrate` frame
is over Core's size cap, so Core drops the middle of the largest array (820
messages → the first 205 and the last 205) and puts one marker in their place:
`{"__octos_preview_omitted__": {"count": 410, "head_kept": 205, "tail_kept": 205}}`
(UPCR-2026-R66A2FE31).

- `before-main.png`: main. Clicking the session leaves the tab where it was; the
  sidebar says "session/hydrate returned an invalid result". Retry fails the
  same way: the session cannot be opened at all.
- `after-gap-row.png`: this change. The session opens with its newest turns;
  after "Show earlier messages", one row marks where the middle was left out.
