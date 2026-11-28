## Run details on desktop and web

Run details shows total AI runtime and the provider’s input and output totals in separate
rows. Permissions shows the current mode, inherited settings, and folder action together.
Folder lists and remembered actions expand when needed. Context & tools keeps context
selection and connection management visible. The context gauge uses the latest request and
window size when the provider reports both. The session’s cumulative token totals are separate.
Run tools contains automatic continuation, exports, and diagnostics. Copilot Fusion stays
visible when selected or used. Its availability note lives under Model & session for other runs.

## Send a macOS screenshot to Proteus

Choose **Send to Proteus** from the screenshot thumbnail’s Share menu. Enable
the entry under **Edit Extensions** if macOS has hidden it. Proteus opens a tray
of thumbnails. Drag a thumbnail to a chat composer, an editable Markdown file
or scratch, or the file list or folder in a workspace. The chat composer adds
the image alongside existing draft text and files.

The tray’s minimize button hides it and keeps the images in memory. Click
**Screenshots** to reopen it. The **×** on a thumbnail removes that image from
the tray. Quitting Proteus clears the tray. The extension creates no separate
screenshot file on receipt. The tray accepts
images up to 32 MB. Document embeds and file drops to a paired computer use their
existing 4 MiB limit. If Proteus cannot receive the image, the Share sheet offers
**Try Again** and **Copy Image**.

## R20 — clear reviewed questions from the open queue

Question cards add **Clear from queue** immediately left of **Send answer**. The owner persists
review metadata separately from answer status, so the question disappears from the open queue
across clients/restart while its original transcript card and unsent answer remain. The retained
card can still be answered later through the normal owner/provider path. Clearing sends no answer,
resolves no provider wait, cancels no work and grants no approval. Actual waits/attention remain
accurate; this is not the existing terminal dismissal action. Answer delivery already in progress
cannot be hidden by the button. Old paired owners omit the action until they advertise support.

## Nov 2 — continuation controls

The provider-supported active-time safeguard sits immediately above allowance continuation in
shared Run details and native chat controls. Desktop, remote desktop and website bind the same
versioned owner preference; native uses the advertised capability. Controls disable while a save
is pending and restore the previous value on error. Existing real-chat preferences are unchanged.

## October 25 — Combined preview recovery and remote parity

The combined review candidate shares local/remote permission controls and model/effort/context/
service selectors. Remote choices come from the executing owner's provider catalog, do not
replace the local cache, and keep unsent drafts and selected options through updates. Folder
entry targets the executing computer. Older owners expose clear capability limits.

Under Permissions, **Automatically continue when allowance resets** is initially off and applies
only to that chat and its future continuations. On a recognized allowance failure, a provider-
reported reset enables a one-shot button showing date, time, seconds and timezone. The owner
waits until the latest applicable exhausted window plus five seconds, then refreshes quota.
No reset is guessed from an example, stale metadata or an expected monthly rollover.

Waiting/cancel state survives restart/sleep. Manual input, effective permission/session/context
changes and archive prevent dispatch; update transitions defer it. Unknown or still-exhausted
quota waits with bounded checks. A stable delivery ID prevents repeated sends; uncertain delivery
requires inspection. The existing manual Continue remains available. Remote scheduled chats
continue the same owner session, rather than rerunning the schedule or opening a local chat.

This is source/review behavior, pending combined Design Preview acceptance and operator review;
it is not installed or physical remote-device acceptance.

# Chat presentation, queue and steering

**October 15 design rehearsal — BF-2026-10-15-12:** The [synthetic prototype](design/2026-10-15/projects-workspaces.html)
keeps pending permission requests immediately above the composer, showing action, target, reason
and once/chat/workspace scope. Details → Permissions and the composer mode control share one
surface for captured defaults, overrides, folder access and saved-rule revocation. Decisions
retain drafts and leave Activity receipts; existing grants avoid duplicate prompts. Proposed
Autopilot remains distinct from existing broad Auto-approve tools. No production behavior changed.

**Queued October 15 — BF-2026-10-15-09:** Investigate Claude chats sometimes requiring the
same message to be sent twice. Two visible Queued message delivered entries do not establish
whether input was lost, delayed or processed without visible output. Trace send/queue/steer through
owner persistence, provider input/turn events and rendering; make one accepted message progress
reliably with truthful delivery/Working states and safe retry. Preserve intentional identical-text
messages as distinct sends. See [next release list](planned-updates.md). Planning only; root cause
and live reproduction remain unverified.

October 13 BF-2026-10-13-20 in [planned updates](planned-updates.md) investigates a missing
substantive response before Copilot asks for feedback, with the explanation later embedded in a
reposted question. The authorized read-only owner audit found native events, JSON and API agree:
the first explanation was not emitted as an assistant reply; the later explanation is preserved
inside the feedback question. Queue readable answered-question context instead of collapsed
Activity, with agent guidance to explain before dependent follow-ups. Actual historical UI
verification remains pending. Copilot with a Claude model is still the Copilot adapter. No
feedback, active work or drafts changed; no build/fix yet.

Operator follow-up explicitly reports answered Copilot/Claude questions missing from visible
history while user replies remain. Reopen BF-2026-10-07-07's presentation acceptance: preserve
the full agent question, explanation and choices next to the associated answer in chronological
history, including after paging/reconnect/restart. Saving the question in a system event does not
satisfy that interface requirement. Long details may use a labeled expander; generic Activity
must not be the sole route to the question. This correction is queued under BF-20.

October 13 queued fix: BF-2026-10-13-10 in [planned updates](planned-updates.md) records the
global Needs attention badge switching between combined chat/non-chat totals and chat-only totals
after index refreshes. Use one combined calculation across view changes; keep list subtotals and
filters separate. Code finding only; no implementation/build authorized.

October 12 new intake: BF-2026-10-12-02 in [planned updates](planned-updates.md) queues the local
desktop **Working... you can queue a message or steer this turn.** spinner/message for remote
desktop chats, using owner-host turn state and existing action availability. The remote omission
is operator-reported; cause/state availability remain unverified. Collection only under the new
release's build hold; no runtime implementation.

October 10 planning only: BF-2026-10-10-06 in [planned updates](planned-updates.md) records
the website composer floating above a large unused bottom gap in an operator screenshot.
Dock the message box and controls to the available chat panel bottom while preserving upward
editor growth, transcript scrolling and the existing size cap. Cause and other-client coverage
remain unconfirmed; implementation/build/install/deployment await explicit authorization.

BF-2026-10-10-07 also queues making the Internet Search dialog 30% wider and 40% taller,
allocating the added usable space to its message box while retaining existing control/font sizes
and fitting smaller viewports. This sizing request is planning only under the same hold.

BF-2026-10-10-11 queues desktop history jitter while typing. Composer input sizing and transcript
resize/scroll restoration are investigation leads; preserve steady bottom following and older-message
reading position during draft edits. No cause confirmed or runtime change authorized under the hold.

## Attachment section and fixed controls

Local and visiting desktop chats, and the website, keep selected files in their own section
between the message editor and +/model/action row. The list wraps within its available width,
then scrolls vertically within 100px or 18dvh; it cannot consume the controls' horizontal lane.
Thumbnails, filename/size captions, removal and the + button share the same presentation.
The stable picker host is observed because desktop selection updates replace its strip node.
Editor sizing includes waiting-question/status space while preserving transcript space and draft
text. Wide composers keep labeled model choices; compact composers retain their options menu.
Sending/upload consent and owner routing remain unchanged. Test and stage this correction before
any website or Work Mac redeployment; the operator explicitly holds those deployments.

## Full queued composer release — 0.2.11

Desktop, visiting desktop and website composers share `chat-composer.js`, `chat-design.css`
and the Run details renderer. Wide controls show captions above choices; narrow composers use
one options submenu. Send/Queue/Steer/Stop are accessible circular icons. Attach remains the
plain +, with a centered hover area. Existing submission and attachment handlers are retained.

Editors grow and shrink with content, capped with their controls at 60% of available chat space.
Native drafts stay isolated from transcript observation and reuse unchanged visible-event indices.
PhotosUI presents independently after the attachment menu dismisses, including after cancellation.
Run details share hierarchy: prominent runtime, smaller input/output counts, collapsed Explanation,
visible/copyable paths, and disabled remote local-file Open. Provider options still come from
refreshed metadata. See [release verification and installation](2026-10-10-full-chat-release.md).

Mac and iOS retain a complete assistant answer in Markdown. Tool calls are compact status rows;
expand one to inspect affected paths, commands, progress, readable fields or bounded result tables.
Raw arguments/output remain in a secondary disclosure. Large displays are shortened; the provider
session holds the original payload. Provider media that cannot be displayed has an explicit note.
No client executes tool-result HTML. Both clients use the host's shared presentation shape.

The composer remains available during execution. Its bottom bar contains quiet model/effort/speed
and applicable context-size menus, plus separate Send or Queue, Steer and Stop buttons. Stop
appears only during a running turn (including a turn waiting for input). **Queue next** saves a message immediately and
starts it as a separate turn after the current turn completes. Multiple queued messages execute in
order. Remove a queued message before delivery; its transcript entry remains labeled as removed.
A failed, interrupted or cancelled turn holds the remaining queue until the user continues. Restart
never silently replays active work. Repeated message IDs cannot submit the same message twice.

**Steer now** delivers an update to the active Copilot or Codex turn, without creating a second
concurrent turn. Copilot uses immediate session input; Codex uses `turn/steer` with the expected
active turn ID. If the provider is starting, waiting for input, or the turn ended, steering fails
visibly; queue the message or answer the pending request instead. Delivery failures remain labeled
in the transcript. A successful submission confirms delivery, not that the model acted on it.
Rehearsal supports the queue but does not implement model steering.

Mac drafts/caret and expanded tool rows survive live updates. At the bottom the conversation follows
new output; scrolling up preserves the reading position. The chat and details use the available
viewport with separate scrolling, and narrow windows switch between Chat and Details.

Native existing-chat typing updates only the composer child. The parent retains a scoped draft
controller without subscribing to text edits, so keystrokes do not invalidate loaded conversation
history. Draft values reach the in-memory store immediately; reply and pending-question drafts
remain separate for each Mac/chat. Attachment metadata and external draft actions still notify
their controls. Automatic encrypted-cache work runs away from the UI thread, with ordered
lifecycle flushes preserving the latest draft. BF-2026-10-09-38 records validation/install status.
Bundled Markdown rows share an ephemeral renderer store with separate message bridges, limiting
process overhead in long chats. Inactive Find does not publish zero counts for each message.
Single-Return detection avoids a collection-difference calculation on each keyboard edit.

Browser controls use a compact address bar with Enter navigation, back/forward/reload, site-name
tabs and a pressed **Agent access** toggle. Its tooltip explains private versus shared access.
Agent-owned tabs show that state; an unrelated chat cannot access a private tab.

Model choices apply to the next submitted message in the same provider session. Each queued message
captures its own model, effort, speed and context tier; subsequent edits do not rewrite that queue
entry or the active turn. Steering uses the active turn's settings. Only provider-advertised choices
are accepted, and controls without choices stay hidden in the compact composer. Refresh is available
in the Mac footer and iOS model menu; normal catalog refresh continues at the host.

Changing models preserves the provider session ID, prior messages and selected workspace context.
A smaller context window may require provider compaction or fail if the provider cannot fit it.
The run retains its initial schedule and a model-change history; the source schedule is unaffected.
Submitted choices are shared with other clients and retained on reopening; unsent dropdown changes
are local drafts. Provider switching within an existing chat remains unsupported.

Streaming updates change conversation content and usage in place. They do not detach the composer,
model/permission menus, navigation or detail panels. Changes to pending requests and other control
structure wait until an actively edited field loses focus; the conversation continues streaming.
Expanded detail disclosures survive these less-frequent structural refreshes.

## Approved adaptive layout — October 9 (application integration queued)

Use one bottom control row across native, desktop local/remote and website chats. Keep Attach
as a plain + in its existing left position and use the local desktop's text-box colors across
local desktop, desktop remote and web. Native retains its established palette. With room,
place Model, Level and Speed labels above the selections; retain supported Context and refresh
controls. Collapse model options into one submenu when chat width is constrained. Steer,
Send/Queue and Stop are separate circular icon buttons. The desktop/web HTML model uses
34-pixel pointer buttons and 44-pixel coarse-pointer targets; Send is an up arrow on existing
green, Queue adds a clock badge. Names/tooltips and existing run-state semantics stay intact.
See [the full interactive composer model](design/2026-10-09/desktop-web-composer.html) and
BF-2026-10-09-26–31. These are selected designs with browser rehearsal, not installed behavior.

The review sidebar uses the website's exact Home, Workspaces and Internet Searches SVGs;
BF-2026-10-09-37 queues matching desktop navigation artwork.

The review model now centers + hover on the glyph and enlarges selector hover/focus areas
without moving the +. Instructional prose lives in collapsed Explanation expanders. Run details
starts with larger total runtime, then smaller input/output token counts, including multiline
layout as needed. Local desktop's section order and content apply in all three views. Source,
workspace and session paths remain visible and copyable. Only local-file Open is disabled in
remote/web views; shared in-app document access remains a distinct supported operation.

The message editor grows upward on newlines and wrapped lines, shrinking on deletion. Once the
composer reaches 60% of available chat area it scrolls internally, retaining conversation space
and anchored bottom actions. Verify draft/caret, IME, Enter/Shift+Enter, attachments, resizing,
pending-input visibility and reading-position retention during application integration.

## Approved next increment — October 5 (queued only)

The normal local composer is the reference for remote desktop chats: the same model/effort/
speed/context-size controls from the owning Mac's advertised provider catalog, with identical
Send/Queue/Steer/Stop semantics and preserved drafts. A model context-size setting does not grant
permission to change the chat's loaded workspace/context sources. Provider and destination remain
fixed for an existing session.

Remote details should expose available usage, model history, session-file metadata and captured/
loaded context read-only. Desktop/web use the normal sidebar/adaptive layout; mobile retains its
expandable Chat details and Loaded context and condensed styling. Do not add native remote file Open or
Copy path actions or context-source editing for this increment. The separately queued generated-
document link feature adds authorized read-only in-app viewing, not native filesystem opening. Automatically prepend older remote
history as the reader approaches the top, preserving the viewport, stable event identity, grouping,
expanded details and playback. Failures offer a retry without restarting or replaying the chat.

Paste adds an attachment strip above the composer: image previews and non-image filename tags,
per-item removal, and a modal image viewer with backdrop/X/Escape dismissal. Draft attachments
must remain bound to the account, host and chat, and send only through an explicit supported
submission. Provider capability validation, bounded encrypted delivery to a remote host, safe
previewing and cleanup/retry behavior are requirements, not completed implementations.
See `planned-updates.md` for acceptance coverage.

## October 7 follow-up queue

BF-2026-10-07-24 in [planned updates](planned-updates.md) queues the remote-chat footer
message repeatedly appearing/disappearing and pushing the composer upward, reported on the HC
Mac. Exact message and cause await observation; stable layout across refresh cycles is required.

BF-2026-10-07-18 in [planned updates](planned-updates.md) requests sent/cancelled-message
reuse as an editable draft followed by explicit resubmission. BF-20/21 reopen the new-chat visual
acceptance: compact bottom controls beside Attach/Start chat, minimal routine explanation, and
attachment previews above that bar matching the full-chat composer. These corrections are queued;
the source behavior below is not evidence of accepted visual parity.

## October 7 desktop new chat

The wide dialog groups Run on/Workspace, uses a starting-folder dropdown and expandable folders,
and keeps provider/model controls beside the unboxed attachment picker. Provider starts empty;
its fresh metadata controls the available model/effort/context/speed. Local folder additions are
chat-specific. Remote starts can select an existing configured workspace folder; adding entirely
new remote roots still requires configuration on that Mac. Draft text/title and the attachment
selection survive destination/provider switches, with final destination/provider consent still
required for attachment delivery. Context selections reset when the destination changes.

## October 7 follow-up implementation

Desktop user messages offer Edit and resend, restoring a draft without rewriting history or
sending automatically. Replacing a nonempty different draft or selected files requires confirmation.
Recent same-session attachments can be restored; unavailable files receive explicit feedback.
Attachment consent and provider validation run again on send. Sent-preview retention is bounded.

The new-chat toolbar groups Attach, compact model controls and Start chat, with selected files
above the toolbar. Remote chat refresh keeps structurally unchanged controls mounted; disconnect
feedback sits outside the two-column grid. Completed host history and detached conversation views
use bounded caches; earlier events load on demand and durable history remains intact. Desktop
state polling requests summaries, and selected history uses transient cursors and absolute-index
patches. Legacy remote clients keep compatible page responses and events. See the
[follow-up ledger](2026-10-07-followup-release.md) for validation/install status.

## Search chats and keyboard delivery (0.2.6)

In the desktop and web Chats dashboard, failed, interrupted, and waiting chats become Stale after
72 hours in their current state. Recently finished includes them, and the Stale filter finds them
directly. A waiting chat still accepts its answer, and a failed chat retains its recovery controls.
The Card size slider between Search and the view selector remembers its 75–200% setting on the client.
It scales card dimensions and type together. Completed titles use the standard text color.

Chats has User Chats, Scheduled Tasks and Internet Searches tabs with the same filters. Sidebar
recents show up to seven user chats or searches. Internet Searches starts a normal provider
conversation using the selected workspace and that execution Mac's configured provider defaults.
Engine Room configures model, reasoning effort and speed using refreshed provider metadata.
Promotion beside Archive permanently moves a search into User Chats; it does not fork its session.
Model changes remain available after creation.

Enter sends; Shift+Enter inserts a newline. The native software keyboard's Send key submits the
message; pasted multiline text remains a draft. During active execution the default send queues.
A queued text entry's Steer now action uses the active turn's settings and retains the queue entry
if the provider rejects delivery. Queued attachments cannot be converted to steering.

Approval messages include short intent plus original request details when recorded. Request
payloads are redacted and bounded. File-search patterns remain visible without opening Details.
Closing a chat's main tab unloads its child browser views but retains their URLs and order; reopening
the chat restores unloaded tabs rather than creating duplicate destinations.

Chat child navigation is a fixed-height workspace row above the content panel. Conversation, shell, browser and local/remote document views share the same full-width strip; their padding and scroll positions do not affect its borders or close controls.

## October 10 long-history and usage follow-up

Start at the newest messages; no history is discarded. Native initially mounts twelve meaningful rows within 48 KiB and desktop/web twenty-four within 128 KiB, bounded to 100 events per reveal. A collapsed activity streak counts as one row and is rendered as a summary until opened. One oversized message stays complete. Fetch one older page into cache before reaching the top (two viewport heights and low cache headroom); reveal closer to the boundary, retaining the visible message and inset. User gestures at a stationary top also advance history. Retry remains for failed transport, with no normal Load more button. Native includes the composer safe-area inset when following/returning to the bottom and releases distant Markdown views while retaining measured height.

Shared desktop/web details stack Total AI runtime, Input tokens and Output tokens vertically. Each label sits above a centered value in a dark bordered box; runtime is larger. Native expanded Chat details uses the same hierarchy. Provider-unavailable usage remains an em dash and runtime retains partial/offline status.

Mobile reading now prepares twenty-four older meaningful rows / 96 KiB per later batch, starting within 2.5 viewport heights of the boundary. Transport prefetch begins within six viewport heights with fewer than 72 cached events ahead, and rich Markdown warms within 1.5 viewport heights. Initial presentation remains twelve rows / 48 KiB. Upward pan momentum can authorize the next preparation instead of requiring a second gesture. Desktop/web paging thresholds remain unchanged.


### Internet Search dialog fill correction — October 13

The desktop search input removes the regular composer’s 140px maximum height and fills the available dialog body. The workspace selector, provider buttons and Cancel retain their existing styling and remain outside the scrolling text. Empty status text reserves no space. Disposable Electron UI checks pass at 1440×960, 850×650 and 1100×520, including long-text scrolling, visible actions, no horizontal overflow and Cancel. Signed build `68095bceb17e` passes the same checks and is installed on the primary computer. HC transfer is pending destination acceptance; installation is tracked in the unified release ledger.

## Nov 5 message display and refresh recovery

Accepted composer sends update the chat from the owner receipt before refreshing the overview.
An overview failure reports that the message was accepted, retaining visible history. Concurrent
send clicks coalesce; an uncertain response retains the same message ID/payload for retry within
the current renderer session. A proven pre-delivery rejection releases that attempt for editing;
a recorded uncertain delivery does not. Reload recovery still uses the owner's durable receipt.
Same-view state projections wait for the in-flight generation before capturing a newer one;
renderer refresh callers share one request. Content-free error codes and active queue counts are
exposed in performance diagnostics, distinguishing cache pressure, churn, worker timeout/exit and
assembly failure. The historical live cause remains unproven until installed diagnostics observe it.

### iPhone photos and folder approvals

iPhone Photos and Paste stage PNGs. An image that exceeds the provider's inline limit can
still be uploaded and kept with the chat. macOS and Windows owners can send a bounded JPEG
preview to a provider that accepts JPEG, using the verified attachment. The original remains
available in the chat. iPhone's file picker recognizes HEIC and HEIF; owners use the same
preview path when their image decoder supports the file.

When a folder approval is pending on iPhone or iPad, **Review folder access** jumps to
the current decision in the conversation. Codex uses the owner MCP bridge for folder
requests, with up to 30 minutes to review a pending tool call. Approving still applies
the reviewed scope and the normal next-turn behavior.

After a chat-only folder approval, the next turn can use the verified originals from
the preceding turn's attachment batch. The owner restores them from chat history for
the same provider, including when a queued text message starts the next turn. A fresh
attachment batch takes precedence.
