## October 23 — explicit agent sharing and consistent paste

## Agent requests from an active chat

`proteus_terminal` lists terminal metadata and the current project's saved transcripts. Request
access to one transcript or closed shell, then use `read-history` with the returned byte position.
Approval lets the current turn read output already captured at approval time. Closed shells can
provide only the retained output. File access to another application's shell logs follows its
ordinary owner permissions.

Use `options` to list configured profiles and the chat's workspace roots. `create` asks the human
to approve starting one shell and allowing the requesting turn to interact with it. Its saved
profile startup command is skipped. Use `request-control` to ask for the same live access to an
existing shell. Find new sessions in **Search Proteus**. The robot button can revoke live access.
These permissions expire with the turn, while the shell stays available to the operator. Use
`status` with the same request ID after uncertain delivery. Scheduled and delegated work cannot
use these approvals to gain an ordinary shell.

Each live terminal has a robot button. It starts off and explicitly permits agents to read its
saved output and enter input using that shell's OS permissions. Turning it off blocks the next
read/input. Grants do not survive exit, close, app restart or tmux reattachment; tab moves do not
grant access. The button remains available while the user works in other tabs.

When a user asks for a shell tab, the approved `create` opens its terminal in the current project,
workspace or chat. Confirm the returned tab placement before starting the requested process.

`proteus_terminal` provides metadata inventory, bounded snapshots and exact input on the owning
desktop. Pass the returned `cursor` on the next snapshot to read new output. A snapshot reads up to
8,192 characters by default and reports a gap if it has to skip older scrollback. Use the approved
history reader when a gap matters. Snapshot observations are chat-bound and expire after two
minutes. Use the returned `writeOperationId` with its observation for one input. If delivery is
uncertain, check `receipt` or repeat the exact ID and content. An ambiguous transport failure
keeps an uncertain receipt. An accepted receipt confirms the PTY transport accepted input.
The agent must observe application output to confirm what happened.

The owner keeps recent input receipts across sharing changes. At most the latest 2,048 issued
positions retain a modern receipt as input proceeds. An expired ID cannot send bytes again.
Legacy caller-generated UUIDs have 16,384 retained slots per terminal. New snapshot-issued
IDs can continue on the same running shell when those legacy slots are used.
All three provider adapters and authenticated local stdio MCP use the same host boundary.
The separate human desktop IPC controls local creation, lifecycle, and sharing.

## Paired desktop terminals

On the owning desktop, open **Engine Room → Computer Connections → Paired devices** and turn on
**Use terminal sessions** for the intended device. The grant lets that device view live terminal
output, enter commands with the owner’s OS permissions, and open shells using the owner’s
configured profiles. On the owning desktop, use the individual terminal’s robot button to
manage agent sharing. The paired view lights its robot when the owner has shared that shell
and updates it when the owner revokes access.

On the paired desktop, open **New Tab → Terminal** and choose the owner in **Computer**.
Choose a live session or select a profile and starting folder for a new shell. Closing the
remote view leaves the shell running on its owner. Type `exit` to end the shell. Turning off
the device grant withdraws access to its open terminal views.

On iPhone and iPad, open **New Tab → Terminal on host** on the selected computer or
inside its workspace or project. Choose a live shell or a profile and starting folder.
The viewer includes a touch input field, common terminal keys, and paged output history.
After an interrupted write, inspect the shell before entering the command again.

The compact header shows the profile and starting folder. Type into **Tab name** to rename
the view immediately. A blank name uses the profile’s default tab title. The tab menu’s
**Rename tab** dialog also accepts Enter to save and Tab to reach Cancel.

Native keyboard paste, outer-canvas paste and context-menu paste now all use the renderer's
bracketed-paste support with CRLF/LF normalized to terminal carriage returns. A real message-copy
and native Cmd+V round trip, both focus targets, sharing/input/deduplication/revocation are tested.
The exact user's additional paste symptom remains awaiting an example; these two inconsistent
paths were independently reproduced and corrected.

# Local terminals

On desktop, press **Cmd+P** or **Ctrl+P** and search for `terminal`, a profile name,
or its starting folder. A result under **Terminals** opens the existing view in its window.
If the shell is still running after its view disappeared, the result reconnects to that shell.

October 13 queued BF-2026-10-13-12 in [planned updates](planned-updates.md) requires terminal
association/management parity with browsers/viewers. Workspace Tabs supports list/hide/restore/
reorder/close and same-owner moves without restarting PTY/tmux sessions, changing directory/profile
or replaying startup commands. Hide differs from detach/end; temporary Close versus persistent
detach/end keeps explicit lifecycle. This does not enable remote shell access. Non-transferable
behavior described below remains current until implementation is authorized.

October 7 planning: BF-2026-10-07-15 and BF-2026-10-07-16 in
[planned updates](planned-updates.md) queue terminal-tab navigation spacing fixes and an
investigation of agent terminal integration/defaults. BF-13 covers move/copy semantics for
eligible tabs. These proposals do not change current PTY behavior or configuration.

Proteus embeds **Ghostty VT (WebAssembly)** through `ghostty-web` 0.4.0 and uses `node-pty` 1.1.0 for interactive host shells. This is a Ghostty parser/canvas renderer inside Proteus, not an embedded native Ghostty window. The installed Ghostty application and its settings are untouched.

Use the terminal button in the tab bar to choose a saved profile and configured starting folder. Profiles live under Setup → Terminal profiles and support shell executable, optional startup command, starting directory, font family/size, scrollback, and colors. New terminals explicitly run the profile command; a blank command opens a login shell. Starting folders must resolve inside currently configured workspace, shared repository, or every-chat folder roots. A shell has the ordinary permissions of the Mac user: this starting-folder check is not a command sandbox.

Import Ghostty settings reads the standard user config locations and maps supported font, command, working-directory, and theme/palette values. Unsupported native window, keyboard, clipboard, shell integration, adaptive theme, and included-config behavior is reported rather than silently claimed. The importer only reads bounded files and contained named theme paths; saving creates a separate Proteus profile. Shell defaults to `/bin/zsh` on macOS.

Local terminal access uses desktop IPC checked against the application origin and top frame. Paired desktop terminal access uses the encrypted peer transport and a separate owner grant. The authenticated local agent endpoint is limited to explicitly shared live terminals. The CSP allows WebAssembly compilation (`wasm-unsafe-eval`) without general JavaScript `unsafe-eval`.

Live PTYs survive tab switches. For a temporary process terminal, closing the tab or quitting Proteus terminates the managed shell/process group, with a bounded forced-kill fallback. As with other terminals, an intentionally detached/daemonized process may outlive its shell. Optional persistent tmux sessions run on a dedicated Proteus socket in protected app data and use `/dev/null` instead of the user's `~/.tmux.conf`; the user's default tmux server and unrelated sessions are untouched. Closing a persistent terminal or quitting Proteus detaches its viewer. Only the explicit **End session** action kills the selected Proteus-managed tmux session. A saved appearance profile and a tmux session are separate choices. Each managed session carries an identity tag so a restored tab cannot attach to a same-name replacement after a server restart. An already attached managed session is rejected to avoid an accidental second viewer.

Output is retained under protected app data (0600) up to 512 KiB per session and 32 retained records. It may contain sensitive shell output. Clearing a local terminal tab removes its saved record, while a persistent tmux session remains available until explicitly ended. There are at most 12 active owner shells. Input messages and dimensions are bounded. Profiles are revision guarded and written privately (0600). Remote desktop views receive bounded output increments from the owner as needed.

Workspace restoration saves a tab descriptor (session ID, profile ID, starting-root ID, relative directory, and optional tmux session identity). It never starts a shell. After application restart, a temporary process is dead but its bounded local output remains available; typing into it should open a fresh login shell, suppressing any saved startup command. A persistent tmux tab may reattach only when its managed socket, session name, and identity tag still match. The backend exposes a separate bounded tmux scrollback capture (up to 512 KiB) so output produced while detached can be reviewed without replaying it into the live terminal stream or re-running commands. A missing/revoked starting folder or removed profile must be corrected before a new shell is opened. This backend contract is implemented; the desktop UI's typing and session-management controls require separate acceptance testing before release.

## Output history and saved transcripts

Choose **Output history** in the terminal header, then **Earlier**, **Newer**, or **Latest**.
The reader replaces the current page with up to 64 KiB from the owner's disk. Terminal tabs
open with a recent tail and pull bounded updates while visible. Scrollback in the terminal uses
the profile's line limit. The output history reader leaves the running shell attached.

Output history is available on the owning desktop for retained sessions and on paired desktops
for live sessions the device can use. Choose **Save transcript** for long-term project access.
The output file can contain anything printed or echoed by the terminal, including text entered
at a prompt. Input receipts store hashes and delivery state.

Choose **Save transcript** in a terminal on its owning desktop and select a project.
The project’s **Transcripts** page follows **Reminders**. Open a saved record there to read or
copy its output. Refresh retrieves newer output from the same shell. Closing the shell, removing
its recent history, or restarting Proteus preserves the saved record.

New shells retain a private output file as long as the shell appears in recent history or has a
saved transcript. This keeps scrolled-off output available before Save. Large outputs use disk
space. The reader pages through text and removes terminal control codes for display. Older shells
can contribute only their remaining history. Output produced while a tmux viewer is detached
stays in tmux's separate scrollback. Transcripts are available on the owning desktop.

## Building and verification

The renderer coalesces visible output within a frame-sized 16-ms interval and
hidden output within 250 ms. Each pending batch flushes at 512K code units
(at most 1 MiB of UTF-16 text); it never drops a PTY chunk to meet that
bound. Reattaching a tab immediately flushes its pending output. Hidden tabs keep
their existing shell and renderer buffer; this does not change saved-history or
scrollback retention. Closing the presentation cancels pending callbacks, and
stale asynchronous setup cannot attach to a replacement view with the same tab ID.

Selected-terminal follow state uses Ghostty's line position and follow-bottom flag.
It does not contain output text or screenshots, and applying it only adjusts an
already attached local viewer. It never opens a shell or replays startup commands.

- `npm run terminal:build` bundles Ghostty JavaScript and WASM into `public/terminal/` and repairs the executable mode on the node-pty spawn helper. `postinstall` also applies the narrowly scoped helper-mode repair.
- `npm run package:mac` rebuilds **only node-pty** for Electron in the packager's copied application before signing. It does not change the source checkout's Node ABI or rebuild/resign the vendor-owned Copilot binaries. Packaging verifies the Copilot signatures and byte identity afterward.
- `node --test test/terminals.test.js test/terminal-tmux.test.js` covers profiles, root revocation, explicit startup versus resume, buffer/input/resize limits, local history, exact managed tmux socket/session identity, detach/end separation, read-only Ghostty import, and real interactive PTY exchange. The tmux lifecycle tests use synthetic processes and do not change existing Mac tmux sessions.
- `node test/terminals-ui.mjs` runs an isolated desktop with disposable settings: Ghostty canvas rendering, real typed input/output, preserved live process on tab switch, profile changes, close cleanup, absent HTTP terminal API, and reconnecting a failed renderer to
  the existing shell after a real page reload. The delayed-output case covers Ghostty 0.4.0’s
  zero-length-write edge case; Proteus skips empty initial writes.
- `node test/workspace-ui.mjs` separately verifies process restart restores descriptors without starting terminal commands.

Primary implementation references: [ghostty-web](https://github.com/coder/ghostty-web), [Ghostty configuration](https://ghostty.org/docs/config/reference), [Ghostty themes](https://ghostty.org/docs/features/theme), [node-pty](https://github.com/microsoft/node-pty).

## October 7 provider command views

A local chat can open Agent terminal output. It renders the provider's actual reported shell or
command tool activities, command text, redacted output, status and IDs. It is read-only: providers
do not expose a safe attachable PTY/input channel through the current boundary. Opening/closing
this view neither starts a shell nor stops the agent. Interactive shell and tmux tabs retain their
existing explicit lifecycle; they are not transferable/copyable. Main terminal layout fills the
available area below navigation without chat-content spacing.

## Isolated preview activity and closure — October 17

See [desktop preview](desktop-preview.md) for the preview-only activity/ordering and closure revision.
Selection and restoration do not advance recent activity. Workspace aggregate Tabs is not
reorderable; project order is manual. Browser Hide unloads and Restore waits for selection to
load. Chat view closure preserves durable state and active work while releasing presentation
caches; successful terminal input advances its recent activity. Production rollout remains held.

## Sharing verification

The terminal robot control performs one owner share/revoke operation, then checks the exact terminal's state through a read-only snapshot. The control remains busy during verification and reports mismatch/error. An uncertain operation is not repeated by toggling again. Sharing, navigation placement and shell lifetime remain independent; moves do not replay startup, and close/restart revokes access.
