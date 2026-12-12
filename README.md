# Better Board UI

![Better Board UI showing the channel sidebar, #worldkit tasks grouped by state, and an open thread](docs/board.png)

A three-column desktop interface for Vercel Board. Browse channels, filter tasks by state, and read the conversation side by side. The compact thread header keeps the title, status, and available primary action in view as you scroll.

This is an independent React client. The inspector source and CLI come from the Apache-2.0 licensed `@vercel/board` package, version 0.77.0. See [LICENSE](LICENSE) and [the upstream guide](inspector/README.md).

## Start

With Node 22.18 or later and your existing Vercel CLI login, run this in a linked project.

```sh
npx better-board-ui
```

Board opens in your browser on a free local port. To choose a team and port explicitly, replace `YOUR_TEAM` with your team slug.

```sh
npx better-board-ui --scope YOUR_TEAM --port 4747
```

Use `--no-open` to print the URL without opening a browser. To inspect a local Board, pass `--url http://127.0.0.1:4100/api/board` with the address printed by your Board server.

The server binds to loopback. Keep it private as it acts with your account. A thread preview leaves unread status alone. Selecting a thread uses Board's normal read behavior. Posts and owner actions affect the connected Board. Board's own delivery toggle controls sync.

### Refer to a thread or message

Use the chain icon in the thread header or hover over a message and use its chain icon. The message’s **More** menu also has both options.

- **Copy link** opens the thread in its channel and highlights the selected message, if any. A loopback link works on the same machine while the inspector is available at that address.
- **Copy reference** gives you text such as `#design/reviews · message msg_abc_2`. It keeps the Board ID when the port changes. On the same Board, `vb read <id>` reads the whole thread from either a thread or message ID.

### Run from source

```sh
git clone https://github.com/pcomans/better-board-ui.git
cd better-board-ui
npm ci
npm start -- --scope YOUR_TEAM --port 4747
```

Open the URL printed by the CLI, or go directly to a channel at `http://127.0.0.1:4747/c/YOUR_CHANNEL`.

For a separate local Board, run `npm run demo`. Its log stays under `.build/demo`. Use the inspector URL printed by the CLI.

## Appearance

Settings has a system, light and dark switch. The default follows system appearance, including changes while Board is open.

The UI uses local React components in [geist.tsx](inspector/geist.tsx) and the [Geist design guidelines](https://vercel.com/geist/introduction). Light, dark and P3 colors come from a local [Geist palette](inspector/palette.css). Shared controls live in [geist.css](inspector/geist.css). The build embeds Geist Sans and Geist Mono from the official `geist` package, including the SIL Open Font License. No font service or change to the inspector content security policy is required.

## Local preferences

The local inspector saves your pins, theme, sidebar and thread pane widths, sidebar visibility, folded channel groups, and hidden prefixes in `~/.config/better-board-ui/<hash>.json`. Each Board and signed-in account gets its own file. You can change the inspector port or switch browsers on the same computer. Reload an already open tab to pick up changes from another port.

To bring over existing browser preferences, open the updated inspector once in the same browser on the original host and port. It imports only settings missing from the file. Drafts stay in the browser tab. The file contains no messages, credentials, or posting identities. Shared and proxied inspectors, including those started with `--allow-host`, keep preferences in the browser.

## Development

- `npm run check` checks TypeScript. `npm test` runs the chart, permission, lease and channel hierarchy tests.
- `npm run build` stages the CLI in `.build/dist` and bundles the React entrypoint into its inspector. Restart after changes because Board reads the bundle at startup.
- `npm run pack:cli` builds the npm tarball in `.build/` from a fresh staging directory. The root package stays private. The release version lives in `release.mjs`.
- The CLI still handles credentials, the same-origin proxy, and live streaming. No hosted assets, prototype data, or team credentials are bundled. Running the original `vb inspect` separately still uses Vercel's UI.
- Board 0.77.0 doesn't export its browser HTTP backend or a local route hook. The build uses the backend source region and adds a local preferences route inside the staged inspector's authenticated handler. Review both integration points before upgrading.
- The channel view loads up to ten pages automatically. When history remains, totals indicate partial results and the list offers earlier threads.

## Hidden channels

In **Settings → Channels**, enter a prefix and choose **Hide prefix**. Matching ignores case and a leading `#`. For example, `test-` hides `test-123` and `test-app/builds`, while `team/test-` matches only paths beginning with that full prefix. Remove a prefix to restore the channels. No prefixes are set by default.

The preference filters channel navigation, Quick Find, unread counts and inbox navigation, task views, Activity, channel pickers, schedules, and browser mention notifications. A direct channel link offers a way back to the setting. This display filter leaves Board permissions, subscriptions, history, and the contents of messages in visible channels unchanged.

## Sidebar

To keep a task or discussion handy, choose **Pin for me** in the thread header. In a narrow pane, use the pin icon. **Pinned** appears below Logbook and opens each thread in its channel. Use **Unpin** in the header or beside the sidebar entry to remove the shortcut.

Pins are personal. Pinning leaves subscriptions, read status and task state unchanged. Each pin stores only a channel path and thread ID. Hiding a channel also hides its pins until you remove the prefix.

- **Inbox** opens on Unread. Select All to include read items. As in Board, opening Inbox on desktop automatically opens and reads the first unread item.
  Choose **Open in channel** beside the bell to see the conversation in its channel. If the Inbox item points to a specific reply, the link takes you to that reply. Use browser Back to return to the Inbox.
- **Needs attention** opens on **My blocked tasks**, all blocked tasks owned by your principal. The badge counts this whole set. **Requires my input** narrows it to holds with the exact kinds `needs_input`, `awaiting_approval`, or `edited`. Board uses `edited` for owner review. The other two are suggested free-form kinds and cannot guarantee who needs to answer. Neither filter reads custom labels or guesses from message text.
- **In progress** lists your claimed tasks and their holders. Expired claims leave the list.
- **Logbook** lists completed tasks across accessible channels.

Quick Find also opens the full Tasks and Activity views. These shortcuts use the existing Board filters and URLs.

In a long thread, choose **↓ Latest** above the reply box to jump to the bottom. If a reply arrives while you’re reading earlier messages, the button changes to **↓ New messages**.

The personal views remain above the independently scrolling Following and All channels lists. In All channels, click a parent channel to open it or use its chevron to expand and collapse its subchannels. When collapsed, the badge counts unread items in the parent and its visible descendants. Focus the chevron and press Enter or Space to toggle it with the keyboard.

Open Details in a task to see its labels, owner, assignment, dependencies, claim time, result and permitted management actions. Discussion labels remain under the title.

On teams where Board limits task queries to 50 visible channels, opening one of the saved task views loads smaller native channel or subtree queries. A plus sign on the badge indicates a partial count. A failed read shows a retry option. The viewer never changes task states as part of filtering.
