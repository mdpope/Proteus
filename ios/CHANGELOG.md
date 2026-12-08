## Dec 6 — Instant Messages, iPad keyboard, and Remote Desktop

- Instant Messages opens conversations in tabs. The Conversations button returns to the list and retains the conversation draft.
- The conversation uses the active Proteus palette and aligns messages from the signed-in account on the right.
- An iPad floating keyboard leaves the composer at the window bottom. A docked keyboard still moves the composer above the keys.
- Remote Desktop loads the viewer supported by the compact Proteus controls on iPhone and iPad. Viewer readiness and live picture delivery are checked separately.
- The Remote Desktop keyboard types into the focused control on the host. Remote Desktop options offers Trackpad mode and lists monitors when the host supports switching.
- Two fingers scroll vertically at any zoom level and still pinch to zoom. Three fingers pan the picture. In Trackpad mode, a zoomed picture follows the pointer until it reaches an edge.
- In Trackpad mode, hold and move to drag from the pointer. The pointer is black with a white outline.
- New Tab, iPhone drawer tabs and iPad tab strips use green tab symbols and white labels in the default palette.
- In iPhone landscape, tab controls extend to the sides. Browser and chat content keep the system’s safe side insets.
- Workspace and project New Tab menus include Workspace files, Remote Desktop, Markdown, Scratch and Reminders alongside browser, terminal and chat tabs. The drawer uses the selected and inactive icon colors consistently.
- Workspace Files uses a compact iPhone toolbar, wraps long file names, and opens the selected file in its own tab. The folder picker can switch to other workspaces already shared with the phone.

## Dec 6 — iPhone browser history, zoom, and scrolling

- Back, Forward, and the navigation history sheet fall back to the live WebKit history when a tab has no matching saved step. The project stays open while the tab can still go back.
- New tabs start at 100%. Page scale adjustments stay with the tab, including after reopening it.
- Browser updates combine overlapping WebKit notifications, defer automatic page archives, and avoid an extra SwiftUI scroll gesture over the webpage.
- Opening a project fills missing browser previews from a paired desktop that has enabled sharing. Locally captured previews can stay visible after switching tabs and unloading the page.

## Dec 5 — iPad window layout, photo paste, and Live Browser

- The iPad sidebar and chat composer fill the bottom of the window. The composer controls leave room for the window gesture, and a docked keyboard still keeps them above the keys.
- Pasting an image or file from the system keyboard stages it as a chat attachment for review.
- The Live Browser tab selector fits on one toolbar row, and the captured page starts at the top of the viewer.

## Dec 5 — iPhone and iPad workspace folders and stable menus

- Workspace Configuration adds and removes working folders, and New workspace creates one. Folders come only from the computer's source library, or a folder inside a registered one. Chat "Trust a folder" uses the same picker. Registration stays on the computer; each workspace or chat still sets its own access. Projects use their workspace's folders.
- `NativeStableMenu` rebuilds a menu's rows only when its key changes. The chat composer attachment menu, chat actions, model picker, agent picker, question attachments, file browser, Life attachments and computer picker use it.
- Not yet checked on a device: chat folder picker, New workspace, and whether the attachment menu still flashes while a chat streams.

## Dec 5 — iPhone and iPad palette and browser menu

- Secondary text, sheets, lists, forms, bars and composer surfaces use the active Proteus palette.
- The browser More menu and shared tab actions keep their state while background activity updates the app.
- Chat, shell and Team Tools poll less often and pause polling when the app leaves the foreground. Off-screen browser pages suspend media, and the default for ordinary loaded browser tabs is four.

## Nov 27 — iPhone and iPad

- Workspace names open Projects. Project names restore the last open project tab or open its overview. Expansion controls work independently.
- Project editors retain the name and explain a naming conflict inside the sheet. New Project and Life editors follow the active palette.
- New Chat has a larger multiline editor and compact provider and model controls. Return adds a line in new chats and replies. Press Send to submit.

Nov 11 continuation: account-bound SQLite Reminder replica and recents; independent Scratchpad computer selectors and owner-specific workspace/project filters. Clean scratch contents remain transient, with protected unsent draft recovery.

## Nov 11 continuation — Life Ask (source only)

- Keep saved destination files unchanged on restoration/reselection; failed saves retain the previous owner and can retry. Background transitions suspend only loaded owners, and prewarmed inactive scenes do not start ordinary relay connections.
- Browser title/history/scroll updates no longer trigger shell membership reconciliation. Batch removals preserve source-adjacent placement and avoid repeated overview publications.
- Add Life → Ask history with account/owner checks and ordinary chat navigation for answers,
  recordings and follow-ups. Answer notifications open the exact bound chat.
- Simulator account/routing checks and Ask navigation pass; physical paired acceptance and
  rollout remain pending.

## Nov 3 — 0.2.42 source validation

- Faster heterogeneous state decoding and section-level chat observation.
- Keep shell badges, workspace identities, attention rows and attention titles subscribed to the values they display; skip redundant drawer/chrome publications while preserving live updates.
- Project sidebar run metadata separately from streamed events/progress and resolve browser aliases once per recent-items calculation; record completed baseline/current whole-app Release traces and SDK launch/scroll measurement limits.
- Index large tab projections and reuse bounded chat timestamp formatting instead of repeating list scans and formatter creation.
- Admit message WebKit renderers from the native visible range and keep stale history-window bookmarks from hiding a nonempty conversation.
- Negotiate versioned incremental owner state with a separate wire baseline, full recovery after gaps and debounced cache writes.
- Soft-wrapped message drafts grow within the existing composer height budget.
- Ignore packets decoded across connection generations; retain offline browser navigation and resume pending intent after history hydration.
- Await replacement-connection state before releasing coalesced refresh callers.
- Adopt acknowledged browser revisions, including owner rebases across other clients' title updates; retain ordered successor intent without predicting revisions.
- Keep owner-mirrored redirects and titles local indefinitely until trusted page interaction or explicit navigation. Delayed SPA routes after a touch publish normally; the address bar retains the real landed URL.
- Simulator evidence and remaining acceptance: `docs/releases/2026-11-03/ios-performance.md`.

# Native follow-up, October 29, 2026 — main-thread smoothness

Applying the desktop main-thread review to iOS: Time Profiler traces of the preview app while
navigating the real Build Mac's workspaces, projects and tabs found sidebar and Home data being
rebuilt on the main thread on every redraw. Recent-item sorting created an ISO-8601 formatter per
comparison, each of ~1,000 attention items searched the full chat list for its title, and the
project catalog re-validated on every lookup. These now reuse cached parsers, compute each date
once per sort, build one title index per host, and keep one validated catalog per host state.
Encrypted browser-history and document-tab saves moved to a shared serial background writer;
reads wait for it. On iPhone, potential hangs in the same 75-second walkthrough fell from 32
(250–590 ms) to 0, and app main-thread samples fell about twelvefold. iPad also measured no
hangs. Simulator debug builds only; physical-device profiling remains to be done. Method, tools and
next checks: [iOS main-thread profiling](../docs/2026-10-29-ios-main-thread-profiling.md).

# Native follow-up, October 29, 2026 — simulator validation

Paired with the real Build Mac (0.2.33) in both preview simulators. Relay messages up to 8 MB are
accepted; the 1 MiB URLSession default had kept real hosts offline. Chats have no header: chat actions
are on the chat tab's press-and-hold menu and the sidebar button leads the project bar on iPhone and
iPad. The project home tab scrolls with its tabs. Edge swipes are interactive in browsers, project
tabs/homes and iPad workspaces: the page follows the finger over an image of the destination and
edge swipes take priority over scrolling. Exhausted history returns to the project home, and
forward swipes reopen the last tab/project/workspace. Tab overviews start each project with a Project
home card. Simulator UI tests for project tabs, chat menus, swipes and overview pass on iPhone and
iPad; no physical device was updated.

# Native follow-up, October 28, 2026 — simulator validation

0.2.32 / 2610.28.1 opens every associated chat as a named tab inside its project on iPhone and iPad, with one saved selection per project so switching chats from Chats, the sidebar or the tab strip always shows the chosen conversation. The drawer and iPad sidebar list the active project's open tabs while the top tab strips remain. Relay payloads decode off the main thread and host state uses per-property observation for smoother scrolling while chats stream. Tabs rows fit one line; chat attachments open in Quick Look; failed agent selections offer turn-off-and-retry; notification banners show real chat text and the source computer.

# Native follow-up, October 27, 2026 — installed

0.2.31 / 2610.27.2 permits queued attachment steering when the owning provider advertises support. Native simulator compilation and all 153 units pass. Physical iPhone/iPad installs preserve all 290/260 protected files before launch; both processes launch and all four saved destinations/selection remain per device. Two verified full recovery generations remain each. Physical gestures, reconnect authentication and push delivery are not inferred from installation checks. The original paid identity and explicit push-capable profile remain unchanged.

# Native follow-up, October 22, 2026 — staged source

Project navigation now follows the current store selection while a project destination is open.
Phone browser controls remain inside the bottom safe area; nested website scrolling hides and
reveals the top navigation. Computer actions wrap as readable buttons and label the selected host.
Chat / Live browser mode links sit opposite Connected without a standalone toolbar or extra
editor, preserving both drafts. Messages use a colored left edge. Simulator acceptance is recorded
in PARITY-VALIDATION.md; no physical app update occurred in this round.

# Native follow-up, October 21, 2026

0.2.28 / 2610.21.1 displays owning-file Created/Modified metadata in authorized Markdown views,
uses owner capability for steering controls, and clears stale workspace project selection after
a same-ID owner move while retaining stable resource scopes. Simulator compilation is separate
from physical installation and live paired-owner acceptance. See the desktop 0.2.28 release ledger.

# Native follow-up, October 20, 2026

0.2.27 / 2610.20.6 consolidates the separate iPad app overview, newly inserted tab reveal, persistent mirrored-load protection through redirect/KVO chains, and deliberate link/form/history/SPA navigation. iPhone browser controls remove the extra footer padding and nested bottom safe-area gap, retaining 48-point touch targets. Build, simulator and physical acceptance are tracked separately.

0.2.27 / 2610.20.5 adds an independent App tabs overview immediately left of + in iPad's main strip. It lists the device's top-level roots across connected hosts and keeps workspace/content pinch overview separate. The shared renderer retains iPhone's existing defaults.

0.2.27 / 2610.20.4 adds automatic expansion when a workspace or project name is selected. The full label row responds to taps, including its spacing around short names. Chevron actions still collapse explicitly. This follows the installed 2610.20.3 browser-selection, tab-underline, workspace spacing/divider and plain Engine Room navigation corrections. Source, UI and physical acceptance are recorded separately in PARITY-VALIDATION.md.
## Nov 14 workbench review

- Combine native Open/Completed/Deleted status toggles, hide timezone fields, and keep save feedback beside the editor heading with compact save/cancel/delete/completion actions.
- Keep Items and Details proportional, bound narrow tablet content to its own column, and append new feature tabs. Palette lightness now selects system-control appearance.
- Enable synthetic Life in the separate simulator preview launcher and provide interactive reminder fixtures. Physical installation remains a separate rollout step.


## Nov 22 follow-up

- Jump directly to a pending folder review from the chat.
- Recognize HEIC and HEIF when adding an image from Files.

## Nov 22 follow-up

- Keep the title visible when switching between Chats, Scheduled Chats, and Internet Searches.
- Open the photo picker from the attachment menu without a delayed presentation or an extra keyboard focus change. Cancelling keeps the draft.

## Nov 22 — iPad review follow-up

- Keep the composer at the window bottom with the floating keyboard and above a docked keyboard.
- Keep screenshots for visited browser tabs and use the app background behind the overview transition.
- Give chat cards clearer borders and status icons. Keep computer names visible in a shorter sidebar list.
- Center chat image previews at 80% of the iPad window’s width and height. Tap outside to close.
  Pinch or double-tap to zoom on iPhone and iPad.
