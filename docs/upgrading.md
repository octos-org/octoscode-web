# Upgrade to octoscode-web 1.0

[中文](upgrading.zh-CN.md)

This guide moves an install of octoscode-web v0.22 and Octos v2.0.3 to
octoscode-web 1.0 and Octos v2.1.0, and back again if you need to. The
[release notes](release-notes-1.0.md) list what changes.

> **Neither release is published yet.** The `v1.0.0` tag and the Octos `v2.1.0`
> bundle do not exist yet, so the commands that name them fail until they do.
> The release dates are not set. Every other step was run in an isolated
> environment, from v0.22.0 and Octos v2.0.3. That run used `main` (`d09a154`)
> in place of `v1.0.0`, and an Octos build from `main` in place of v2.1.0.

## Order

1. Back up and note your versions ([Before you start](#before-you-start)).
2. Upgrade the app ([The app](#upgrade-the-app)). The app runs on Octos v2.0.3
   in Code mode, so it does not need the new server to start.
3. Export any sessions whose workspace is your home folder, if you have them
   ([Sessions in your home folder](#sessions-in-your-home-folder)).
4. Upgrade Octos to v2.1.0 ([The Octos server](#upgrade-the-octos-server)). Chat
   mode and the entries that ask for a newer Octos need it.
5. [Check that it worked](#check-that-it-worked).

Do the app first. v0.22 still offers your home folder as a workspace, and Octos
v2.1.0 refuses it with an error that v0.22 cannot explain.

## What is kept

The app stores nothing that an upgrade has to move. Octos keeps the data on the
server and does not rewrite it when its binary changes.

| What                                                                                                                                           | Where it lives                                                                | Upgrade                                                                    | Rollback                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Sessions and their history, chats, files in your folders, model setup and API keys, memory, skills, connectors, scheduled tasks, usage records | The Octos server: `~/.octos` and your project folders                         | Kept                                                                       | Kept. Octos older than v2.1.0 cannot see chats made by v2.1.0; they come back when you upgrade again |
| Server address, unsent drafts, theme, text size and density, permission defaults, spending limits, notification setting                        | This browser, for the app's address                                           | Kept when you open the app at the **same address** (scheme, host and port) | Kept; v0.22 ignores the settings it does not know                                                    |
| Access token                                                                                                                                   | This browser tab only                                                         | Enter it again in a new tab, as before                                     | The same                                                                                             |
| ChatGPT history you imported                                                                                                                   | Your export file. Chromium-based browsers also remember which file you picked | Kept                                                                       | v0.22 has no imported history                                                                        |

A different address, for example a new port, starts with an empty browser
storage. Your server data is unaffected, but unsent drafts and browser settings
stay with the old address.

## Before you start

1. Note the versions you run now.
   - The app, from a checkout: run `git describe --tags` in it.
   - The app, from a release archive: the `release` field of
     `octoscode-web-build.json` in the served directory.
   - Octos: `~/.octos/bin/octos --version`.
2. Send or copy any draft you care about. Drafts survive the upgrade at the same
   address, but a copy costs nothing.
3. Keep your ChatGPT export file if you imported one.
4. Optionally, while `octos serve` is stopped, copy `~/.octos` and the `.octos`
   folder inside each project folder, where sessions are kept. The upgrade does
   not need these copies.

## Upgrade the app

### From a checkout

Stop the preview (Ctrl+C), then in the checkout:

```sh
git fetch --tags
git checkout v1.0.0
pnpm install --frozen-lockfile
pnpm build
```

Start the preview again with the same two variables and the same port, as in
[step 3 of the README](../README.md#run-locally). Reload any open tab.

### From a release archive

Unpack the new release next to the one you serve, then point the web server at
the new directory. Keep the old directory: rolling back means serving it again.

```sh
TAG=v1.0.0
mkdir "octoscode-web-$TAG" && cd "octoscode-web-$TAG"
curl -fLO "https://github.com/octos-org/octoscode-web/releases/download/$TAG/octoscode-web-$TAG.tar.gz"
curl -fLO "https://github.com/octos-org/octoscode-web/releases/download/$TAG/octoscode-web-$TAG.tar.gz.sha256"
sha256sum -c "octoscode-web-$TAG.tar.gz.sha256"
gh attestation verify "octoscode-web-$TAG.tar.gz" -R octos-org/octoscode-web
tar -xzf "octoscode-web-$TAG.tar.gz"
```

The archive has no top-level folder, which is why it is unpacked inside its own
one. On a Mac, check it with `shasum -a 256 -c` instead. The
[deployment contract](deployment.md#rollback-and-health) lists the health
checks.

### After the app upgrade

- A tab that was open reconnects after a reload.
- In a new tab, the sidebar starts with "Choose a project folder to load its
  existing sessions." Choose the folder again: its newest session opens with
  your unsent draft. Nothing was lost; v0.22 also forgot folders when a tab
  closed.
- On Octos v2.0.3, **Chat** is disabled and says the server cannot give every
  chat its own folder. Entries that need a newer Octos say which release.

## Sessions in your home folder

Octos v2.1.0 refuses a workspace that is your home folder, or any folder that
contains its data folder `~/.octos`. Sessions you started there stay on disk,
but they cannot be opened while v2.1.0 runs. Before you upgrade Octos, open each
one you want to keep with the upgraded app:

1. Select **Enter path manually**, type your home folder's full path under
   **Server workspace path**, and select **Start session**. On v2.0.3 this still
   works. Then open the session from the sidebar.
2. In the session, select **More actions › Export conversation… › Download
   Markdown**.

Afterwards, work in a project subfolder instead.

## Upgrade the Octos server

The
[Octos upgrade guide](https://github.com/octos-org/octos/blob/main/docs/UPGRADE-v2.1.0.md)
is the full reference, including installs that run as a service. For the install
in the README, which runs `octos serve` in a terminal:

1. Stop `octos serve` (Ctrl+C).
2. Keep a copy of the current binaries:

   ```sh
   cp -a ~/.octos/bin ~/.octos/bin-previous
   ```

3. Install v2.1.0 with the commands in
   [step 1 of the README](../README.md#run-locally), with `VERSION=v2.1.0`. They
   download the bundle, check it and unpack it over `~/.octos/bin`.
4. Check the version, then start the server the way you did before:

   ```sh
   ~/.octos/bin/octos --version
   export OCTOS_AUTH_TOKEN=my-local-token
   ~/.octos/bin/octos serve --host 127.0.0.1 --port 50080 --solo
   ```

Your sessions and settings stay where they were. When v2.1.0 opens a session in
a project folder, it records the folder's profile in a new format in
`.octos/active-profile`; see [rolling back Octos](#octos).

## Check that it worked

- `~/.octos/bin/octos --version` prints 2.1.0.
- The app connects, and choosing a project folder opens its newest session.
- **Work mode** shows **Code** and **Chat**, and **Chat › New chat** starts a
  chat that is **Read only · Network blocked**. Until 1.0 is released, builds of
  `main` need the [Chat preview](getting-started.md#before-10-the-chat-preview)
  for this.
- **Help** opens from the header.

## Roll back

Roll back the part that has the problem. The other part can stay: the app 1.0
runs on Octos v2.0.3, and v0.22 runs on Octos v2.1.0.

### The app

From a checkout, stop the preview and run the same commands with the previous
tag:

```sh
git checkout v0.22.0
pnpm install --frozen-lockfile
pnpm build
```

From a release archive, point the web server back at the previous directory.

v0.22 has no **Work mode**: chats are hidden until you upgrade again. When you
choose a folder, v0.22 starts a new empty session. Your earlier sessions are
listed under the folder in the sidebar.

To keep 1.0 but hide Chat in one browser, turn Chat off there instead
([Turn Chat mode off](getting-started.md#turn-chat-mode-off)).

### Octos

Stop `octos serve`, put the previous binaries back, and start it again:

```sh
rm -rf ~/.octos/bin && mv ~/.octos/bin-previous ~/.octos/bin
~/.octos/bin/octos --version
```

- Code sessions work as before. Chats made by v2.1.0 stay on disk but are
  hidden, and **Chat** is disabled. They come back when you upgrade again.
- With app v0.22, choosing a folder that v2.1.0 used may open **Choose this
  workspace's profile** with an option that shows raw text such as
  `{"version":1,"profile_id":"coding",…}`. Select **Start new session with
  coding** (your profile's name); the folder's earlier sessions are then listed.
  App 1.0 does not ask.
