# N79 protocol frames (T-0877)

Frames the page sent to a real Octos 2.1.0 build (48a1a68dc) through a proxy
that can cut the network. Every run started with one `hello` turn. Captured with
Playwright `framesent`; tokens never appear in frames.

| Scenario                           | en desktop | en 390px | zh desktop | zh 390px | turn/start                                        |
| ---------------------------------- | ---------- | -------- | ---------- | -------- | ------------------------------------------------- |
| s1 network drop, reload, Send      | 2          | 2        | 2          | 2        | hello, then the held message once after its Send  |
| s2 Core restart, reload, Send      | 2          | 2        | 2          | 2        | hello, then the held message once after its Send  |
| s3c dead link, Continue without it | 2          | 2        | 2          | 2        | hello, then the lost start once; never sent again |

s4 (file, Edit, a second session, a second tab), en and zh: tab 1 sent 2
turn/start (sessions A and B), tab 2 sent 1, the held message with its file; tab
1 never sent it.

## Order of events

`s1-en-desktop`:

1. session/open
2. session/hydrate
3. turn/start "hello 1796050707"
4. (socket closed)
5. session/open
6. session/hydrate
7. turn/start "Summarise notes.md in one line (sent while offline)"
8. session/open
9. session/hydrate

`s3c-en-desktop`:

1. session/open
2. session/hydrate
3. turn/start "hello 1796050752"
4. turn/start "Half-open link: rename notes.md to todo.md"
5. (socket closed)
6. session/open
7. session/hydrate
8. turn/state/get
9. session/open
10. session/hydrate
