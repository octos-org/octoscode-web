# N111: Administration in Settings (T-0909, RFC octos#3456)

Taken 2026-12-01 against a real Core, Octos 2.1.0 (`octos serve` on 127.0.0.1,
own data dir), with this branch's `pnpm build` served beside it. Chromium;
desktop is 1440 × 960, phone is 390 × 844 at 2×; English from an `en-US`
browser, Chinese from `zh-CN`. Accounts on that Core: the bootstrap admin token,
`chen@example.com` (promoted to Administrator), `wang@` and `zhang@` (User),
`li@` invited only. The mail server is a placeholder (`smtp.example.com`, no
real credential). Images are palette-quantized PNGs.

## Administrator, connected with the admin token

|                | English                                                                                               | 中文                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Server setup   | `en-desktop-setup-1.png`, `en-desktop-setup-2.png`, `en-phone-setup-1.png`                            | `zh-desktop-setup-1.png`, `zh-phone-setup-1.png`     |
| Users          | `en-desktop-users-1.png`, `en-desktop-users-delete.png` (delete confirmation), `en-phone-users-1.png` | `zh-desktop-users-1.png`, `zh-phone-users-1.png`     |
| Audit log      | `en-desktop-audit.png`, `en-phone-audit.png`                                                          | `zh-desktop-audit.png`, `zh-phone-audit.png`         |
| Server metrics | `en-desktop-metrics-1.png`, `en-desktop-metrics-2.png` (busiest processes), `en-phone-metrics-1.png`  | `zh-desktop-metrics-1.png`, `zh-phone-metrics-2.png` |

Replacing the admin token: `en-desktop-setup-replaced.png` is right after
**Replace admin token** (the old token stopped working at once, and the tab
reconnected with the new one); `en-desktop-setup-after-reload.png` is the same
tab after a reload, still connected, now told the token was chosen.

## Not an administrator

`wang@example.com` (role User), signed in through Core's email-code login
(`/api/auth/verify`, with a fixed test code set in Core's `dashboard_auth`):

- `en-desktop-member-settings.png`, `en-phone-member-settings.png`: no
  Administration group in Settings.
- `en-desktop-member-search.png`, `zh-desktop-member-search.png`: searching
  Settings for "audit" / "审计" finds nothing.

The web has no address for these pages, so the only direct way in is Core's API.
`en-desktop-direct-access.png` is a harness panel (not part of the app) that
called it from the same tab, tokens sent as Bearer headers and not shown:

| Signed in as                  | Request                                        | Core answered |
| ----------------------------- | ---------------------------------------------- | ------------- |
| wang (User)                   | `GET /api/admin/users`                         | 401           |
| wang (User)                   | `GET /api/admin/audit?limit=5`                 | 401           |
| wang (User)                   | `GET /api/admin/system/metrics`                | 401           |
| wang (User)                   | `POST /api/admin/allowed-emails`               | 401           |
| wang (User)                   | `POST /api/admin/token/rotate`                 | 401           |
| no token                      | `GET /api/admin/users`                         | 401           |
| chen (Administrator by email) | `GET /api/admin/users`                         | 200           |
| chen (Administrator by email) | `PATCH /api/admin/users/wang {"role":"admin"}` | 403           |

The last row is Core's rule that only the admin token may change a role; the
Users page says so and disables the role menus for any other administrator.

## Signing in with an emailed code (connect screen)

`li@example.com` was invited and had never signed in. The connect screen asks
Core (`/api/auth/status`) whether email sign-in is on and, since it is, offers
it under the access token. Core's `send-code` answers the same for any address;
the code itself came from the fixed test code in Core's `dashboard_auth` (no
mail was sent), and `verify` returned a session token the tab connected with.
Afterwards Core lists li's invitation as registered.

- `en-desktop-signin-offer.png`, `en-phone-signin-offer.png`,
  `zh-phone-signin-offer.png`: the offer under the access token.
- `en-desktop-signin-wrong-code.png`, `zh-desktop-signin-wrong-code.png`,
  `zh-phone-signin-wrong-code.png`: the code step, after a wrong code.
- `en-desktop-signin-done.png`, `zh-phone-signin-done.png`: connected as li.
