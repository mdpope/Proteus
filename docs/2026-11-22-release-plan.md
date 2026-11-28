# Nov 22 release plan

The operator authorized implementation of all 25 items and review on the isolated Proteus
demo and the existing iPhone and iPad simulators. The reserved version is 0.2.47. Track
results in the [implementation record](releases/2026-11-22/implementation.md) and
[review rollout](releases/2026-11-22/rollout.md). Production and physical devices are outside
this review rollout.

The four items from the [Nov 20 release plan](2026-11-20-release-plan.md) carry forward with their
original IDs and approval statuses.

## N20-01 — Review and reset saved schedule permissions

**Status.** Accepted for Nov 22 scope.

The schedule editor tells owners to review or revoke stale saved access but currently
offers per-grant revoke without an adjacent review action. Owners need to see what
changed before deciding which useful access to retain.

- Put a visible **Review schedule permissions** button beside the stale saved-access
  warning. Show what changed and the effect on every saved folder, tool, exact
  command, and managed-connection grant. Identify grants eligible to keep, grants
  that require fresh consent, and grants that are unavailable or no longer eligible.
- Let the owner explicitly confirm which eligible grants to keep or reconfirm for
  future runs. Revalidate the reviewed identities and revisions on confirmation.
  Changed authorization requires the applicable fresh consent. Opening or
  completing review never silently carries changed authorization forward or
  auto-approves it.
- Offer a separate **Reset saved permissions** action. Preview which grants it
  clears and which configured policy future runs will use. Require an explicit
  confirmation, then clear only this schedule’s saved grants. Preserve schedule
  settings, selected resources and connections, configured policy, and run history.

The schedule editor manages saved access for future runs. In an interrupted
schedule-run chat, **Review access** and **Keep verified access for this turn**
review the captured access for that turn.

### Acceptance

- Open a schedule editor with a stale saved-access warning. Open the review beside
  the warning and verify it explains mixed eligible, changed, and unavailable grants
  across all four kinds of access.
- Confirm eligible access and verify the next run can use the confirmed grants.
  Require fresh consent for changed grants. Cancel a review and retry a
  confirmation after a concurrent resource or permissions change. Verify both
  paths leave unconfirmed access blocked.
- Preview, cancel, and then confirm a reset. Verify that only the selected
  schedule’s saved grants are cleared and that a future run follows its configured
  policy. Compare the schedule’s settings, previous runs, and another schedule’s
  saved grants before and after reset.
- Open the existing failed-run chat review and verify that keeping verified access
  there applies to the captured turn.

This planning entry records scope. Build, publication, and installation are
separate release steps.

## N20-02 — Keep a verified Windows update usable when recovery cleanup fails

**Status.** Accepted for Nov 22 scope.

On the Nov 17 Windows desktop, 0.2.46 relaunched and passed app health and
preservation checks. The updater then failed while retiring an older recovery
generation and held the app behind its update barrier. The supported
**Resume ordinary work** action restored access. Windows reported `EPERM`
during deletion. The process or access condition responsible for the denial
remains unconfirmed.

- Finish the verified installation and release the update barrier when the only
  remaining failure is retirement of an older eligible recovery. Require verified
  live identity, health, preservation, and protection of the new recovery and the
  surviving generation before doing so. Deliver the original chat continuation
  once and show recovery cleanup as a separate outstanding status.
- Preserve the retirement intent, completed steps, and error. Show which generation
  is affected, whether its removal is incomplete, and what maintenance can verify
  before resuming. Record the Windows error code and failing operation without
  exposing user paths in shared diagnostics.
- Keep existing recovery-path, ownership, receipt, and disk-space checks. Review
  a partial removal against its original intent and the surviving verified copies
  before taking any further action. Keep unresolved historical recoveries held.

### Acceptance

- Inject a Windows sharing or access-denied failure while removing an older
  generation after a verified install. Verify the new build is usable, the
  continuation is delivered once, and the cleanup error and retirement intent
  remain visible after reopening the app.
- Test a denial before deletion and partway through deletion. Verify later
  maintenance can identify the completed steps, revalidate surviving recoveries,
  and resume only the eligible retirement when the blocking condition clears.
  Repeat with the helper stopped and restarted during retirement.
- Test an installation, preservation, or current-recovery verification failure.
  Verify the existing recovery safeguards still hold before the live app can
  resume ordinary work.

## N20-03 — Let agents create projects, and carry workspace/project through reminder import

**Status.** Accepted for Nov 22 scope.

Real-world evidence (Nov 20 migration of about 1,380 reminders from Microsoft To Do and Apple
Reminders). The operator wanted each imported reminder placed in a Proteus workspace and project
that matched the old lists. The `proteus-reminders-1` importer accepts only list and item fields
(`id`, `title`, `notes`, `createdAt`, `completed`, `completedAt`, `dueKind`, `dueDate`, `dueAt`,
`timeZone`, `extras`) and rejects any other key, so imported reminders always arrive without a
workspace or project. Placement then required one `update` call per reminder:

- 1,379 individual updates, each needing the account ID, a stable operation ID, the current
  revision, and both `workspaceId` and `projectId` (a project alone is refused with "A project needs
  its workspace"). There is no bulk update, and listing returns at most 100 reminders per page, so
  an agent must page through about 14 results to find them.
- Running these calls in parallel made the website answer "The website is busy" for roughly one
  third of the first pass, and the effort used several agent sessions and hit a provider usage
  limit before it finished. A required, ordinary step of a migration cost hours of agent time.
- Items also had to be moved between lists in the same step (merging two imported "Work" lists into
  an existing one), which is only possible per reminder.
- The agent had no tool to create the destination projects. Twelve projects were created by driving
  the desktop app through accessibility automation, which was fragile: the file chooser and select
  controls needed special handling and screenshots lagged behind the UI.

Requested behavior:

- Let `proteus-reminders-1` items carry an optional `workspaceId` and `projectId` (and an optional
  destination list mapping on each source list, so a source list can merge into an existing list
  instead of creating `Name (Imported)`). Validate every pair against the importing account's
  catalog, including projects owned by other paired computers; reject a project without its
  workspace; show unknown or unroutable targets in the preview; never create a project as a side
  effect. Re-importing the same source IDs must still skip existing reminders without changing
  their routing.
- Let the preview show the routing summary (reminders per workspace/project) and the list merge
  plan before anything is written, and report source fields Proteus cannot store (priority,
  recurrence, alarms, attachments) instead of dropping them silently.
- Add a revision-checked, idempotent bulk update to the existing reminders tool, for example up to
  100 reminders per call, each with its own revision and the same `operationId` receipt rules. Return
  per-item results, throttle server work instead of failing parallel calls with "busy", and let an
  agent resume safely after a partial failure.
- Add a host-owned, approval-gated agent action to create a project in a named workspace with an
  exact name, returning its ID and catalog revision. Reuse the tab/chat catalog revision checks, a
  stable `operationId` and receipt, and ordinary approvals. Do not allow rename, move, delete or
  workspace creation without separate explicit scopes. A project on another computer needs that
  computer's own grant.

### Acceptance

- Import a mixed file with valid, unknown and cross-computer project IDs and a list that merges
  into an existing list; verify the preview, the stored routing and list membership, and that a
  repeated import changes nothing.
- Import at least 1,000 reminders with routing applied by one import, with no per-reminder agent
  calls, and verify counts per project match the preview.
- Apply a 100-reminder bulk update while another client reads; verify no "busy" failures, per-item
  revision conflicts are reported individually, and retrying the same `operationId` changes nothing.
- Create a project through the agent tool in a test workspace; verify its ID, duplicate-name refusal,
  approval prompt, single creation on retry, and that a missing scope or unavailable computer fails
  without any desktop-automation fallback.

## N20-04 — Keep the Import reminders dialog on screen

**Status.** Accepted for Nov 22 scope.

On the Build Mac desktop at its normal window size, the Import reminders dialog grows
taller than the window once an account is chosen and its lists are listed. The preview
counts and the final **Import reminders** button fall below the visible area, and the dialog
does not scroll, so the operator had to zoom out to reach them. A large source such as a
29-list Microsoft To Do export makes it worse.

The preview also reported a rejected item only by position (`lists.7.items.50.timeZone`)
because Apple's legacy `US/Mountain` zone name is not accepted. The operator could not tell
which reminder was affected without inspecting the export.

- Give the dialog a bounded height with its own scrolling body and a pinned footer, so
  the actions and the preview summary are always reachable at any window size and zoom.
  Keep list checkboxes, counts and results in the scrolling area and keep focus order and
  keyboard operation intact.
- Name the rejected item (list name and title) in validation errors, and accept or
  normalize legacy time-zone aliases such as `US/Mountain` to the canonical IANA name
  before validation, reporting the substitution in the preview.
- Keep the chosen file readable after a failed preview: choosing the same path again after
  the operator corrects it must re-read the file, not reuse the earlier parsed copy.

### Acceptance

- Open the dialog in an 800-pixel-tall window with a source containing at least 30 lists and
  verify the preview summary and Import button are reachable without changing zoom,
  including with keyboard only and at larger text sizes.
- Import a file containing `US/Mountain` and an invalid zone; verify the alias is
  normalized with a visible note, the invalid item is identified by list and title, and
  nothing is written until the operator confirms.
- Correct a file after a failed preview, choose it again, and verify the new contents
  are previewed.

## N22-01 — Stay in the source project after moving a chat tab

**Status.** Requested for Nov 22 scope.

When a chat tab moves to another project, keep the current window on the source project so the
operator can move several tabs in succession. For a successful move of the selected chat tab,
select the nearest visible tab to its left in the source strip. If there is no tab on the left,
select the nearest visible tab to the right. If the strip has no remaining tabs, show the source
project overview. Moving a background chat tab keeps the current selection.

Apply the selection change after the move succeeds. Respect any selection or navigation the
operator makes while the move is pending. The moved chat is available in the destination project
with its session, history, draft and child tabs intact.

### Acceptance

- Open a source project with tabs A, B, C and D in that order. Select C and move it to another
  project. Verify B becomes active in the original window and D stays in place. Move B and verify
  A becomes active without any return trip from the destination project.
- Move the leftmost selectable tab, then the last tab in a source project. Verify the right-hand
  fallback in the first case and the source project overview in the second. Move a background
  chat tab and verify the selected tab stays active.
- Cancel a move or simulate a failed save and verify the original placement and selection. Change
  selection during a pending move and verify it is respected on completion. Open the destination
  manually and verify there is one moved chat with the same session, history, draft and child tabs.

## N22-02 — Name reminder tabs after the selected list

**Status.** Requested for Nov 22 scope.

On desktop and iOS, a reminder list tab shows the selected list's name while no reminder is
selected. Use **All Items** when that view is selected. On iOS a named list can currently show
**All Items** in its tab even when the page shows the correct list. Desktop currently uses
**Reminders** until an item is selected. Keep the desktop behavior that changes the tab to the
reminder's title when an item is selected. Keep iOS reminder detail tabs titled after the item.

### Acceptance

- On desktop and iOS, switch between **All Items** and named lists and verify the tab follows
  the current list. Open two lists in separate tabs and verify each shows its own name.
- Select a reminder on desktop and verify the tab shows its title. Clear the item selection and
  verify the list title returns. On iOS, open a reminder detail and return to its named list tab.

## N22-03 — Save reminder due-date changes on iOS

**Status.** Requested for Nov 22 scope.

Changing the date of a timed reminder through the iOS picker can fail on Save with a `dueAt`
format validation error. Make the date and time picker save a valid due date and time with the
correct offset and time zone. Keep date-only edits as calendar dates. Present any remaining
validation error in plain language and keep the draft available for correction.

### Acceptance

- Change the date of an existing timed reminder on iPhone while leaving the selected time alone.
  Save, reopen, and verify the new date and the same local time. Verify the saved result on
  desktop. Repeat across a Mountain daylight-saving offset change.
- Change a date-only reminder on iOS, save, and verify it reopens with the selected calendar
  date and its date-only setting.

## N22-04 — Show readable reminder dates in the user's time zone

**Status.** Requested for Nov 22 scope.

Show readable dates in reminder lists, the overview, and reminder details on desktop and iOS.
Display timed reminders with a 12-hour time and AM or PM in the user's time zone. For the
operator, use Mountain time (`America/Denver`) with the applicable daylight-saving offset.
Display date-only reminders as calendar dates. Use raw timestamps only for storage and exchange.

### Acceptance

- With Mountain time configured, verify that `2026-11-25T01:30:00+00:00` appears as
  **Nov 24, 2026, 6:30 PM** in the overview, list and detail. Verify a summer timestamp uses
  the correct Mountain daylight time and check the same data with a different user time zone.
- Verify a date-only reminder shows the same calendar date in each time zone without a time.

## N22-05 — Show every eligible workspace in the reminder picker

**Status.** Requested for Nov 22 scope.

The iOS reminder editor's **Workspace** dropdown reportedly omits **Personal** on **Build Mac**
while showing other workspaces from that computer. Compare the dropdown with the account's
authorized workspace catalogs and make every eligible workspace reachable. Keep computer labels
for workspaces from different owners, including when names repeat. Refresh the choices as catalogs
change and use the selected workspace to determine the available projects.

### Acceptance

- Compare the dropdown with the workspace catalogs for the connected computers. Verify
  **Personal · Build Mac** is reachable and selectable when eligible. Exercise a long catalog
  and duplicate names from different computers.
- Save a reminder to the selected workspace, with an eligible project if chosen, and reopen it
  to verify both selections. Verify the available projects follow the selected workspace.

## N22-06 — Label the iOS Chats tab for the current page

**Status.** Requested for Nov 22 scope.

The active tab above the chat dashboard can appear blank. Show **Chats**, **Scheduled Chats**,
or **Internet Searches** in the shared navigation tab, according to the current page.

### Acceptance

- Switch among all three pages and verify the active tab shows the matching title on iPhone and
  iPad. Check direct entry and return navigation, including on a narrow iPhone layout.

## N22-07 — Use standard iPhone navigation for Schedules

**Status.** Requested for Nov 22 scope.

Use the shared iPhone feature header and sidebar button for Schedules. Label the active tab
**Schedules**. Hide the **+** tab button on this screen because it suggests schedule creation,
which the iPhone app currently does not support.

### Acceptance

- Open Schedules on iPhone and compare its header and sidebar control with a standard feature.
  Verify the **Schedules** label, open and close the sidebar, and confirm the **+** tab button
  is absent. Verify a schedule still opens from the list and Back returns to Schedules.

## N22-08 — Open Obsidian note links from Proteus

**Status.** Requested for Nov 22 scope.

Make `obsidian://open?vault=…&file=…` links clickable in chat messages, reminder notes,
and rendered Markdown. Support Markdown link text and pasted URLs. When the user clicks or taps
the link, hand it to Obsidian on the device they are using, even when the chat or note is hosted
on another computer. Preserve the encoded vault name and note path, including nested folders
and spaces. The link should remain copyable if Obsidian cannot open it. Report a missing app
when the client can detect that condition.

### Acceptance

- Put `obsidian://open?vault=Example%20Vault&file=Projects%2FTest%20Notes%2FCheck-in%20Questions`
  in a chat message, a reminder note, and a Markdown document. Verify that a labeled link and
  a pasted URL both open the exact note in the test vault on desktop and iOS. Check web handoff
  through the current browser and record any client limits.
- Open a link shown in a remotely hosted chat and verify Obsidian opens on the viewing device.
  Check that ordinary web links still follow the existing browser preference and that an
  unavailable Obsidian handler leaves the link copyable.

## N22-09 — Diagnose missing permissions and tools in scheduled runs

**Status.** Requested for Nov 22 scope.

The operator reports that scheduled runs still fail to get the tools and permissions they need.
Start with the supplied Build Mac run, retained in the project Scratchpad note **Nov 22
reproduction — scheduled permissions and tools**. Compare it with the reported Work Mac cases and
the earlier [saved-access review](2026-11-17-release-plan.md#n17-10--actionable-saved-access-review-and-chat-continuation)
and scoped continuation work. Establish where the configuration diverges before assigning a cause.

- On the owning computer, compare the saved schedule, effective workspace and referenced sources,
  selected tools and managed connections, preflight result, and captured run configuration.
  Compare those with the tools actually exposed to the provider and the permission decision for
  a needed tool call. Trace manual tests, recurring runs, and continuation where relevant.
- Fix the stage that loses a tool selection or applicable grant. Make the remaining blocker
  visible in the schedule editor or run chat, with the action the owner can take. Distinguish a
  missing tool, an unavailable connection, stale saved access, and fresh consent that is still
  required. Coordinate permission review for future runs with N20-01.

### Acceptance

- Reproduce the Build Mac report with sanitized fixtures and compare the failure stage with
  the available Work Mac evidence. Verify the affected provider receives the configured tools and
  can perform a harmless, explicitly permitted action in an actual recurring run. Compare that
  outcome with a manual test of the same configuration.
- Exercise a run with a required tool absent, a stale grant, and a request needing fresh consent.
  Verify each shows its own next action. Verify reviewed authorization applies to the intended
  future run or captured continuation, and continuation resumes once with completed work intact.

## N22-10 — Standardize file and chat headers in three rows

**Status.** Revised header design requested for Nov 22 scope.

Use the same three-row structure on desktop, iOS, and web. In particular, Markdown opened
through Workspace Files and an agent-opened Markdown tab should show the same file header.
Place the header and its tools directly on the page background. Keep the existing boxed
document or chat content below it.

1. **Location.** Show the full authorized path from the file owner's system root to the
   filename with its extension. Use the owner's `/` or `\` separators. Each folder opens
   Workspace Files at that folder in a new tab beside the viewer, on the same owner. The
   filename opens its containing folder and brings the file into view. If a folder falls
   outside the browsable scope, explain why it cannot open. Put a subtle **Copy path**
   button to the right. Use workspace and project breadcrumbs for chats, with **Open in
   project** alongside them. On wide layouts, show **Move**, **Archive**, **Delete**, and
   the current turn status at the right. At narrow widths, the path can scroll horizontally
   with Copy path in view. Keep chat actions accessible from the compact row.
2. **Title and controls.** Show the filename without its extension or the chat title. On
   wide layouts, put **Edit**, **Document size** with its slider, current percentage and
   **100%** reset, and **Wrap** at the right of a Markdown file title. In edit mode keep the
   existing Save and Discard controls. Put **Chat size**, its slider, current percentage and
   **100%** reset at the right of a chat title. Keep Find and other viewer-specific tools
   where available. Use a compact size button on narrow layouts to open the same slider
   and reset, and group secondary actions in an accessible overflow menu.
3. **Details.** Start with **Created** and **Modified** for files, then file type and size.
   For chats, show **Created** and **Last message**, then provider and model, with draft-sync
   status at the right. The last-message time comes from the chat transcript. Use readable
   local dates and times. Keep the chat ID and other technical details accessible from the
   header. Use the file owner's timestamps where available.

Adapt the rows to the actual source. Attachments and HTML previews can have a chat or owner
label in place of a filesystem path. Keep preview script controls, Markdown editing and save
controls, viewer sizing or pagination, chat actions, and pending decisions reachable. Review
Scratchpad, paired files, previews, and supported document types for controls or identity
details that need room. Keep the shared header at three rows on narrow screens.

### Acceptance

- Open the same Markdown file from Workspace Files and through an agent. Compare its title,
  path, dates, type, size, and tools across desktop, iOS, and web. Also check PDF, image,
  text, and attachments without a path. Verify existing actions stay reachable.
- Check macOS/Linux and Windows paths, including long paths and filenames with several
  periods. Open a parent and a deeper folder from the path, and verify the correct owner,
  directory, and new-tab placement. Select the filename and verify it reveals the file.
  Copy the path and compare it with the full source path.
- Open a chat on desktop, iOS, and web. Check the breadcrumbs, title, created and last
  message times, provider/model, and draft status with a narrow window and long titles.
  Verify draft updates and background refreshes leave the last-message timestamp unchanged.
- On wide layouts, verify the chat actions and current turn status are visible, and the file
  and chat sizing controls show their sliders, current values, and reset buttons. Verify
  reset and Wrap work, and that the compact controls expose the same actions on iOS and
  narrow web or desktop windows. Verify the title, details, and tools sit on the page
  background above the boxed content.
- Keep the chat actions and size controls aligned with the right edge of the content.
  Changing the third-row draft status must leave both sets of controls in place.

## N22-11 — Fix unreliable previews of uploaded attachments on iPad

**Status.** Reported on iPad for uploaded attachments. Photo and screenshot previews are
the confirmed examples.

Tapping a PNG screenshot attachment in the chat composer opens the preview with its filename,
size, navigation arrows, and close control. The image area stays blank even though attachment
thumbnails are visible in the composer. Uploaded attachment previews should show their contents
reliably. Trace loading and rendering in the draft composer and in sent messages, including
chats hosted on another computer. Check whether other supported attachment types are affected.

### Acceptance

- Upload photos and screenshots into a chat draft on iPad. Open and reopen each thumbnail.
  Verify the correct full image renders when multiple attachments have the same filename.
  Move between attachments with the gallery arrows and return to the composer with the
  draft intact.
- Check the same image types in sent messages, including after reconnecting to the chat's owner.
  Show loading feedback while contents are being retrieved. If an attachment cannot be shown,
  explain the error and offer an available recovery action.

## N22-12 — Fill the available screen space in iOS HTML previews

**Status.** Requested for Nov 22 scope after reviewing the working preview on iPad.

The static and interactive HTML preview should fill the available page beneath the app's
navigation on iPhone and iPad. The working iPad demo used a short viewport with substantial
unused space below it. Use one compact viewer row for the title, Find, and the interactive
preview control. On narrow screens, put secondary controls in the row's overflow menu.
Keep version, source, dates, and the full interactive access explanation reachable in Details.
Keep the current script state and an applicable **Enable interactive preview** or **Stop scripts**
action easy to find. Use the preview's own scroll area for content that exceeds the viewport.

### Acceptance

- Open the same design preview on iPhone and iPad. Check both static and interactive modes,
  portrait and landscape, and a narrow iPad split-view window. Verify the preview fills the
  remaining height, resizes with the window, and scrolls its content within that area.
- Check a long title and larger text. Verify the title and tools share the header row,
  the script control stays reachable, and the details are available without a permanent
  metadata block. Confirm a new preview version still requires the normal script consent.

## N22-13 — Insert a newline with Enter in the iPad chat composer

**Status.** Requested for Nov 22 scope.

Plain Enter or Return in the iPad chat composer inserts a newline at the cursor. Use the
explicit **Send** button to submit a message. This replaces the previous iPad behavior for
Return in the chat composer. Apply it to both the on-screen keyboard and a connected keyboard.

### Acceptance

- Type a draft on iPad and press Return on the on-screen keyboard and Enter on a connected
  keyboard. Verify each adds a newline and leaves the message in the composer.
- Edit the resulting multiline draft and tap **Send**. Verify it submits once and preserves
  the line breaks.

## N22-14 — Keep the full iPad viewport with a floating keyboard

**Status.** Requested for Nov 22 scope.

Focusing a field on the iPad New Tab page with the floating keyboard open reserves a large
blank strip at the bottom of the app. Keep the page and sidebar at their available height
when the floating keyboard opens or moves. Reserve bottom space for a docked keyboard where
it covers the app and keep the focused control usable.

### Acceptance

- Focus the address and search fields on iPad. With the floating keyboard visible, verify
  the page and sidebar extend to the bottom of the viewport. Move the keyboard and confirm
  the app does not add bottom padding.
- Switch between floating and docked keyboards while editing. Verify the docked keyboard
  leaves the focused field reachable and the extra inset clears when the keyboard floats or
  dismisses. Check portrait and landscape.

## N22-15 — Show a space bar in the iPad URL and search field

**Status.** Requested for Nov 22 scope.

The iPad keyboard for the combined URL and search field shows a `.com` shortcut and no space
bar. Use a keyboard layout with a space bar so users can type multiword searches. The `.com`
shortcut can be dropped to make the space bar available. Keep the field usable for both
web addresses and searches.

### Acceptance

- On iPad, focus the combined field in the address bar and on the New Tab page. Verify the
  space bar is available on both floating and docked keyboards. Type and submit a multiword
  query, then type and open a web address.

## N22-16 — Match the desktop Workspace Files layout on iPad

**Status.** Requested for Nov 22 scope.

Use the desktop Workspace Files view as the reference for the iPad header, toolbar, file list,
and preview pane. Reduce the oversized headings, buttons, and spacing. Use compact controls
with desktop-aligned icons, order, and grouping while preserving usable touch targets. Apply the
active Proteus theme consistently to the toolbar, filter, file list, rows, and preview pane.
The reported iPad view shows black file-list and filter surfaces that clash with the theme.

Add a **Select** button to enter multi-selection mode. Show selection circles in that mode and
reclaim their column space on exit. In ordinary browsing, tapping a file continues to preview it.

### Acceptance

- Compare desktop and iPad with the same workspace, folder, and theme. Verify the compact
  header and toolbar grouping, readable list density, and consistent colors in light, dark,
  and custom themes. Check touch controls in a narrow iPad window.
- Open Workspace Files and verify rows have no selection circles by default. Tap **Select**,
  select multiple files, and verify the existing applicable actions are available. Exit selection
  mode and verify the circles disappear and ordinary file preview works.

## N22-17 — Complete the iPad Workspace Files folder picker

**Status.** Requested for Nov 22 scope.

The Workspace Files folder picker on iPad omits some expected folders. Compare its options with
the desktop picker for the same workspace, project, and owner. List every configured folder the
iPad is authorized to browse and make the full list reachable. Verify that each choice opens the
corresponding folder. Use the active Proteus theme for the picker and selected option.

### Acceptance

- Compare desktop and iPad pickers for a workspace with several configured roots, then repeat
  in a project and on a paired owner. Verify each eligible root appears and opens the same
  folder. Check that long lists remain usable and reflect a refreshed folder catalog.

## N22-18 — Automatically show Live Browser during Playwright activity on iOS

**Status.** Requested for Nov 22 scope.

On iOS, **Follow agent** currently selects the active desktop tab inside an already open
Live Browser view. Opening Live Browser from the conversation is a manual action today.

- When the chat on screen starts using Playwright on a shareable desktop browser tab, switch
  that chat to Live Browser once the view is available. Use actual browser activity tied to
  the current chat. Respect the device's browser-viewing grant and the tab's sharing state.
- If the user is typing, reading older messages, or has an approval or question open, keep
  the current view and show a **Watch live** action. A manual return to Chat pauses automatic
  switching for the rest of that browsing activity. Keep a clear one-tap way back to Chat.
- Let the browser image use the remaining viewport on iPhone and iPad. Fit the whole page
  initially and make zoom reachable without a permanent slider row. Group the tab picker,
  freeze, and zoom controls into one compact toolbar. Reveal the instruction composer when
  the user wants to send an instruction, and keep pending questions and permission decisions
  reachable. Preserve both chat and Live Browser drafts when changing views.

### Acceptance

- On iPhone and iPad, watch a chat start Playwright on its owning desktop. Verify one switch
  to the correct live tab, then follow additional actions without repeated navigation.
- Start browser work while editing a draft, reading earlier history, or answering a question.
  Verify the current view and state persist and the watch action is reachable. Return to Chat
  manually and verify it stays selected during the same activity. Exercise an unrelated chat,
  an offline owner, and a device without browser-viewing access.
- Compare portrait, landscape, and split view. Verify the image receives the available space,
  zoom and freeze remain usable, and reconnecting restores only the eligible live view.

## N22-19 — Give the iOS Markdown editor full height and inline preview

**Status.** Requested for Nov 22 scope. The short editing viewport was reported on iPad.

The iOS workspace-file editor uses a short, internally scrolling Markdown area with unused
page space below it. Make the editor fill the space below the compact file header on iPhone
and iPad. Scroll the document inside that space and keep **Save** and **Discard** within reach.
Resize around a docked keyboard and use the full viewport when the keyboard floats.

Offer **Live Preview** and **Source** in the editor header. Reuse the inline Markdown editing
behavior already available in iOS Scratchpad. In Live Preview, render headings, emphasis,
lists, and links as the user types. Reveal the Markdown syntax where the user is editing it.
Both modes edit the same draft and should preserve the caret, selection, undo history, and
scroll position when switching. Saving writes the Markdown source through the file owner.

### Acceptance

- Open an editable Markdown file on iPhone and iPad. Verify the editor uses the available
  height in portrait, landscape, and iPad split view. Check that typing near the bottom of a
  long document keeps the caret visible with both docked and floating keyboards.
- Type and edit headings, bold text, lists, and links in Live Preview. Verify they render inline,
  switch to Source and back at the same editing position, and undo an edit. Save and reopen
  the file to verify the exact Markdown source. Check Discard and an owner save failure.

## N22-20 — Preserve the chat draft across multiple windows

**Status.** Reported for Nov 22 scope.

Opening the same chat in more than one window can wipe out text in the composer. Key the
shared draft to the chat and its owner. When a fresh window opens, read the saved draft and
its revision before treating an empty composer as an edit. Retain text typed while that
read is pending. Use the existing periodic draft refresh so idle windows show the latest
saved text. Preserve both edits if two windows change the draft before reconciling. Clear
only a draft the user deliberately clears or the exact draft successfully sent.

### Acceptance

- Type an unsent draft, open the same chat in a second window, and verify both converge on
  the saved text. Repeat after reloading one window, with a delayed first read and with a
  window reopened from cached state. Verify the sent conversation stays available.
- Edit one window and wait for the other to refresh. Edit both during a sync delay and verify
  both versions can be recovered. Clear or send a draft in one window and verify a stale
  window neither resurrects it nor clears a newer edit. Check desktop windows and a paired
  web or iOS view when available.

## N22-21 — Open screenshots from the tray in the shared image preview

**Status.** Requested for Nov 22 scope.

Click or keyboard-activate a thumbnail in the macOS Screenshots tray to open its full image
in the existing preview. Use the tray's visible order for **Previous** and **Next**. Include
left and right arrow keys, the shared zoom controls, and **Close**. Clicking the backdrop or
pressing Escape returns focus to the tray. Keep drag, Copy, and Remove independently usable.

### Acceptance

- Open the middle image in a tray of three. Verify the full image, zoom, left and right
  buttons and keys, and navigation at either end of the gallery.
- Close using the close button, backdrop, and Escape. Verify the tray remains available and
  the thumbnails can still be dragged, copied, and removed.

## N22-22 — Try a separate setup token for Claude on macOS

**Status.** Approved for trial after the Nov 22 review scope was set.

Let the owner choose between the normal Claude Code login and a dedicated `claude setup-token`
entry in the Mac login Keychain. Apply the token to Proteus-launched Claude processes only.
Retain Claude Code session continuity. Both credentials may draw from the same subscription.

Verify with a synthetic credential that settings and MCP configuration exclude the token.
With a real token, run a small Proteus turn and a parallel Terminal Claude Code turn, then
verify the Terminal session can continue under its existing login. The actual cause of the
earlier login drops remains unconfirmed.

## N22-23 — Start the tab overview zoom at the content bounds

On iPhone and iPad, shrink the visible tab content from its on-screen position to the
overview card. The surrounding UI fades as the overview appears. Capture the browser's
current viewport at the start of the transition so a cached thumbnail cannot enlarge the page.

### Acceptance

- On iPad with the sidebar and address bar visible, open the overview from a scrolled page.
  The first animated frame aligns with the page's visible edges and then shrinks into its card.
- Verify pinch and button entry, dismissal, and the Reduce Motion fade.

## N22-24 — Identify unavailable draft attachments

Check the selected files before starting an upload. If a file is unavailable, keep the draft and
all attachment chips, identify the affected chip, and let the user remove it or attach a fresh
copy. Verify recovery in a disposable desktop profile by deleting a selected file from disk,
removing its chip, and submitting the rest through the normal consent flow.

## N22-25 — Transfer files between Files windows

Space the Move dialog controls and dismiss the Files context menu with an outside click or Escape.
Use the Files folder glyph and current folder for the tab. On desktop and web, support Copy, Cut,
Paste into folder, and drag moves across Files windows for the same owner. Check identity and
access at the source and destination, and preserve existing destination items. Verify native
cross-window dragging separately from the transfer request.

## N22-26 — Align schedule approval choices

Present the owner's schedule-specific approval options on desktop and iOS. Keep exact command
approval prominent and explain command variations in a confirmation. Honor an explicit saved
write grant for the same inherited folder and preserve narrower read-only grants. Verify live
scheduled work after the Work Mac update and repair of the selected Slack connection.

## N22-27 — Paste file and folder references into chat

**Status.** Implemented in source. Read-only references use the owner’s exact file identity and
remain scoped to the accepting chat. A queued message delivers its references on the next turn.

Design an owner-validated read-only reference for a specific chat. Folder chips use the existing
Files folder glyph and reopen the matching Files tab or open it in the current project. File
chips use the existing file-type glyphs and open the shared document or image overlay. Authorize
the selected references on send and preserve the normal owner and file-access checks when read.

## N22-28 — Condense Chat Details and explain missing tool connections

Keep usage and the connection manager easy to reach. Use expandable sections for permissions,
loaded sources, files and exports, continuation, model, and diagnostics. Keep paths, versions,
and the original controls available inside their sections. Show previous provider observations
for tools missing from the current selection. Start sign-in only for a supported remote tool
in the current chat configuration.

## N22-29 — Open project search results and copy screenshots

Selecting a project in Search Proteus opens the matching project through its owner's normal
navigation. Screenshot Copy uses the Mac clipboard with a PNG fallback when the image writer
fails. Report clipboard failures in plain language and retain the screenshot for retry.

Each Screenshots tray thumbnail offers **Attach to this chat**. Target the message composer
visible in that window, preserve its draft and other attachments, and remove the tray item
only after it joins the draft. A closed or changed destination leaves the item available.
Use the shared copy icon and explain each thumbnail action on hover and to assistive technology.

## N22-30 — Deduplicate website alerts and restore native sidebar recents

Coalesce matching origin, title, message and tag within 30 seconds on the same browser profile
before recording or forwarding a website notification. Preserve the first alert's target, distinct
content and profiles, later repeats, and deliberate same-tab renotifications. Check with two
browser tabs plus a distinct control message.

Give iOS chat, scheduled run, search, scratch, and reminder recents shared readable rows. Align
icons and status, include owner and age where applicable, provide full-size tap targets, and show
seven entries with **More** when available. Deduplicate repeated references by owner and record ID
while retaining separate runs with the same title.

## N22-31 — Reconcile iOS attachment delivery after reconnecting

Persist the originating draft scope and message identifier before submitting attachments.
Match owner acknowledgements by identifier when history returns, including history deltas.
Clear only acknowledged attachment records and preserve files added since the send. Keep
the draft removal action available for files whose local bytes are missing, and distinguish
that warning from a failure to load a sent attachment preview.

The iPhone simulator passed the restored-draft acknowledgement test and the UI test for
removing an unavailable draft attachment while preserving typed text. Device rollout is pending.

## N22-32 — Clear the accepted desktop chat draft before it can return

When a user sends during the draft sync delay, clear the saved draft revision associated with
that submission. Preserve any newer revision from another window and any edits that follow
the click. Use an isolated two-window chat to submit additional keystrokes before draft sync
and verify that the accepted message appears with an empty composer in both windows.

## N22-33 — Use the keyboard to confirm attachment sends

Focus **Cancel** when the send confirmation opens. Right Arrow focuses **Confirm Send**
and Left Arrow returns to **Cancel**. Enter activates the focused action. Escape closes
the confirmation and keeps the message and attachments in the draft.

## N22-34 — Find the browser-history notification from a blocked update

Name the affected tab group and direct the user to **Needs Attention → Notifications → Browser**
to search for **Browser history needs attention**. After recovery, retry the existing update
handoff to run a fresh preservation check. Verify that preserving the pending page lets the
tab synchronization checkpoint complete.

## N22-35 — Request lasting working folder access for a workspace

**Status.** Implemented in source. Tests verify explicit approval, revision and directory
identity checks, and recovery of the saved workspace receipt.

Add a supported owner-side folder request for the requesting chat’s current execution
workspace. Keep the existing chat-only request available with its current behavior.
Use the same human approval flow on desktop, web, and mobile. Show the canonical path,
owning computer, workspace name, access mode (**Read only** or **Read & write**), and
reason before the human approves. The workspace choice must be explicit. Explain that
it saves a working folder for the workspace until removed and applies wherever that
workspace configuration is used.

Resolve the workspace from the owner’s captured chat context. Persist the approved
folder through the same revision-checked configuration save used by **Configuration →
Working folders → Add folder**. Recheck the workspace and folder identity at approval.
Bind the operation ID to the exact scope, folder, access mode, and revision. Provide
status and replay that return the existing receipt without another prompt or save.
Keep other working folders, source selections, and approvals intact. Explain both
request scopes and the manual UI path in the tool description and injected Proteus
guidance. The manual UI defaults to **Read & write**. Agent requests state the exact
mode for human approval.

### Acceptance

- Approve a chat-only read in one chat and verify a second chat inherits only the
  configured workspace access.
- Approve workspace read and read/write requests separately. Verify each saved grant in
  Working folders and in a fresh chat under that workspace. Verify source selection and
  provider sandbox changes occur only through their existing mechanisms.
- Deny a request, switch placement while it is pending, replace the target directory,
  and race a workspace configuration edit. Verify a stale or mismatched approval has
  no saved effect, and another workspace never receives the grant.
- Restart or reconnect after a save with an uncertain response. Verify one saved entry,
  an observable receipt, and no repeated approval. Exercise the owner-side tool without
  desktop automation.

## N22-36 — Review and reset saved schedule access from an owner chat

Reuse the schedule editor's future-run review and save path through `proteus_schedules`.
Bind the reset to one schedule, its revision, the review digest, and a stable operation ID.
Require a separate decision from the owner identifying the schedule and what will clear.
Reject active schedules and stale reviews. Preserve configured permissions, source selections,
cadence, provider overrides, and past runs. Test denial, a concurrent edit, explicit approval,
and replay after a later grant. The manual action remains under **Saved workflow access**.

## N22-37 — Render Obsidian Bases in the Markdown viewer

Display read-only tables from inline `base` blocks, standalone `.base` files, and embeds
with optional view names. Match the private notes project and register filters, column names,
column order, and row links. Read from the current authorized workspace root and refresh
from disk on request. Keep the original Markdown and YAML for sharing with Obsidian.
Verify local and paired file access, refresh, row navigation, and unsupported view handling.

## N22-38 — Find running terminals in Search Proteus

Search the local desktop’s active terminal sessions by name, terminal keywords, or starting
folder. Select the existing view in its window or reconnect a live session whose view disappeared.
Verify that search reuses the same shell and can locate it from another window.

## N22-39 — Show newly paired devices without leaving Connections

Refresh Paired devices from the owner’s existing connection check. Keep the pairing link,
configuration drafts, and existing device controls in place as devices are added or removed.

## N22-40 — Make Run details easier to scan and use

Restore separate runtime, input token, and output token rows with smaller figures. Keep
permission controls and Add folder visible. Group context, connections, and model details
separately from run tools, exports, and diagnostics. Show reported context usage without
deriving it from cumulative token totals. Preserve the existing actions and detailed records.

## N22-41 — Use terminals on a paired desktop

Give each paired device an explicit owner-granted right to enter commands, read live PTY output,
and start configured profiles. Recheck the grant for each operation. Keep closing a remote tab
separate from ending the owning shell and preserve the independent robot setting.

Use a single header row for the profile, starting folder, editable tab name, robot and Profiles.
Keep the terminal border on every edge and remove the recurring footer text. Use Enter to save
and Tab to reach Cancel in the Rename tab dialog.

## N22-42 — Save terminal transcripts and narrow schedule command consent

Add **Save transcript** to the owning desktop's terminal and **Transcripts** to the project after
**Reminders**. Preserve available output and continue capturing the same PTY into the saved record.
Keep saved transcript storage independent of the recent terminal list. Reuse the scoped approval
card on desktop and let commands accept bounded JSON stdin under separate exact consent. The organization workflows
digest uses the fixed command and validates the receipt fields in its existing ledger workflow.

## N22-43 — Approve agent terminal history, launch and control

Give an ordinary desktop-owned chat a human approval for an exact saved terminal output record,
for launching one configured profile in its workspace, or for controlling one running terminal.
Read access is bounded to the output already captured. Live control uses the existing observation
and input receipts and expires at turn end. Keep existing human robot sharing and exclude scheduled
and delegated work from the new approval path.

## N22-44 — Keep tab tooltips above the live browser

Use a nonfocusable, click-through desktop child for title and address hints that overlap an
embedded browser. Keep the page visible and retain the shared renderer hint elsewhere.

## N22-45 — iPhone photo delivery and folder reviews

Show a review button for a pending folder approval while reading the conversation.
Route fresh Codex folder requests through the owner MCP bridge with time for a human decision.
Send bounded image previews for verified oversized photos and recognized HEIC/HEIF files with
a supported desktop decoder, while preserving exact bytes and provider consent for the original.
Carry the approved attachment batch into the same provider's next turn after a chat-only folder
approval. Restore it from verified chat history after the temporary files are closed.

## N22-46 — Keep long desktop terminal sessions usable

Use durable, bounded receipts for snapshot-issued input and preserve them across sharing changes.
Page earlier terminal output from disk without restarting the shell. Reduce repeated terminal
payloads in provider activity, incremental chat saves, and paired chat reads. Preserve legacy
chat records and recover committed changes after an interrupted atomic write. Record process
memory and renderer failure details. Verify 4,701 snapshots, 6,318 chat polls, receipt retries
and compaction, and a real renderer failure in a disposable desktop. Windows crash attribution
and native workload acceptance require Windows evidence.

## N22-47 — Keep the Chats tab visible and stabilize the photo picker

Use a visible selected label for the Chats index and show the current filter in the tab.
Present the attachment picker once from its menu and preserve the draft through cancellation.
Verify both on phone and tablet. Deploy the signed native follow-up to iPhone, iPad,
Build Mac, and Work Mac through the existing preservation workflows.

## N22-48 — Refine iPad layout and previews after device review

Keep the app at full height with a floating keyboard and keep the composer above a docked
keyboard. Retain screenshots for visited pages in the tab overviews, and cover the live browser
with the themed background while its viewport snapshot shrinks. Define chat cards with borders
and status icons, and compact sidebar recents while prioritizing computer names. Give iPad chat
attachments a centered viewer at 80% of the window’s width and height. Tap outside to close it.
Support zoom and pan on iPhone and iPad.

## N22-49 — Honor the chosen profile on an adjacent New Tab

Selecting Browser – Default or another profile on the desktop New Tab page uses that profile
for the first address or search. Keep the blank tab's position in its original strip, and hold
keyboard input while the selected profile opens. Verify against separate native browser sessions.

## N22-50 — Desktop history, photo previews, and paired Workspace Files

- Apply Back and Forward menu selections through same-tab redraws. Discard menus when the user changes tabs or the underlying history changes. Keep the chosen entry and Forward list if the site redirects to sign-in, and show the reason the live page returned to sign-in.
- Fit large chat previews inside 80% of the window in both dimensions. Preserve image proportions, natural size for small images, zoom, and click-outside dismissal.
- Route Files requests through the paired desktop bridge and the owner's existing workspace access checks. Fit the folder icon inside the desktop tab's icon slot.

## N22-51 — Open a website alert in its most recently used tab

Keep one forwarded event for matching alerts reported by tabs in the same website origin and browser profile on one computer. On a tap, use the most recently used matching tab and dispatch its own page event when available. Keep separate computers independent and keep duplicate tab references on the owner.

## N22-52 — Keep remote chats where the reader left them

Default desktop windows to independent selection and reading position. Offer an explicit Follow toggle in the project or workspace strip. Preserve the viewing window's tab order for paired owners while sharing membership and content. Capture the latest local reading position just before a remote chat refresh replaces its controls.

## N22-53 — Keep the iPad tab strip in place

Keep the strip at its current position when a visible tab is tapped. Reveal tabs opened from a Tabs page, tab overview, or link by scrolling only enough to fit them at the nearest edge. Offer New tab to right in browser tab menus and use the existing adjacent insert slot.

## N22-54 — Align iPhone and iPad browser tab menus

Use shared browser actions in the tab strip, drawer, overview, and phone browser menu. Add left and right insertion, rename, move and copy, and browser-only bulk close where the surrounding menu does not already manage the full strip. Preserve the source profile and Incognito state for adjacent tabs. Use the owner's current order when positioning a new shared tab. Keep the existing hide and restore controls in the workspace Tabs page. Desktop keeps its per-tab audio mute.

## N22-55 — Unlock a new chat after signing in to its provider

An open new chat captured provider availability when it was created. After signing in from the
Engine Room, the models appeared but **Start** stayed disabled because the selected route still
reported the provider as unavailable. Recompute route availability from current provider status
after each catalog load and whenever owner state reports a provider change, and offer **Retry**.
Web and iOS already derive routes from live status.

## N22-56 — Remove main-thread stalls behind desktop browser scroll hitches

The owner runs in the Electron main process, which also routes input to embedded pages. With a
paired device watching a running chat, each streamed batch rebuilt and diffed the full 1.6 MB
remote state (about 75 ms synchronous) up to every 400 ms, and staggered window refreshes each
rebuilt the desktop state. Publish only the watched chat for stream-only changes, space stream
publishes to at most about 12% of the main thread, and let windows share a 2 s state snapshot.
Non-stream changes still clear that snapshot and publish complete state immediately.

## N22-57 — Never close Proteus for an update the helper abandoned

A Build Mac handoff armed the helper, which waits 60 s for the owner's stopping phase, before
the owner hashed every chat history for its preservation receipt. That took more than a minute,
so the helper exited, the owner still quit, and Proteus stayed closed with the installation
unchanged. The helper (which runs from the candidate bundle) now waits up to 10 minutes, and the
owner returns the job to prepared and stays open if the armed helper is no longer running.

## N22-58 — Keep the desktop responsive during update verification and live chat refreshes

After the second Build Mac install, the new owner froze its main thread for 72 s twice while
recovery verification rehashed every chat history synchronously; a window draft difference then
failed the check, and the helper's retry repeated the full hash. The helper timed out and could not
stop the frozen app for rollback, leaving the new build running with its job in attention.
Verify navigation first, hash histories in 12 ms slices, and let concurrent requests share one
in-flight hash while every new request still rehashes. Measure `/api/chat-view` assembly and space
stream-only refreshes of a visible running chat by at least 250 ms or four times their last cost.

## N22-59 — Preserve and verify 6 GB of chat history without blocking the desktop

The third Build Mac install (`23e18247f9b0`) rolled back after its owner blocked for 38 s:
reading `run.events` for a paged-out chat parses its whole file, and verification touched all
775 histories (6.4 GB) in one synchronous pass before hashing. The old owner's pre-shutdown
receipt took about two minutes the same way. Build the receipt and verify it one chat at a time
with yields, capture navigation last before shutdown and check it first after restart, build the
receipt before arming the helper, and allow 10 minutes for post-restart verification.

## N22-60 — Profile unexplained desktop owner stalls

After `945e044a961b`, Build Mac still stalled about 388 ms/s with roughly 400 MB heap swings,
and measured phases explained only about 70 ms/s. The desktop owner now records garbage-collection
pauses by kind and, when four stalls occur within 10 s, captures a 20 s in-process CPU profile and
allocation-sampling heap profile at most every 30 minutes, keeping four captures. Files hold only
function names and source locations, are private to the owner, and are disabled in previews.

## N22-61 — Stop retrying failed chat-control tasks every 1.5 seconds

The first owner profile (20 s) attributed about 5.5 s of main-thread time to the chat-control poll.
Nine completed tasks had undelivered feedback; six failed each poll with an unconfirmed delivery
that requires human review, and each attempt paged the originating chat's full history (up to
39 MB) back from disk. Back off each failing task from 1.5 s, doubling to 10 minutes for feedback
delivery and 1 minute for live status polling, and reset after success. Delivery safety checks
are unchanged. The renderer workspace-session IPC (about 11%) and state assembly (about 8%)
remain the next measured costs.

## N22-62 — Hold undeliverable task feedback and let the operator decide

Finished tasks must not keep the owner polling. When a completed task's feedback cannot be
delivered, hold it, stop all automatic retries, and post one system message in the originating
chat with **Retry** and **Abandon**. Only the operator can resolve a held delivery; Retry attempts
delivery once and holds it again on failure, and Abandon marks the pending feedback as never
delivered. Deliveries that had already failed load as held without posting to their finished
chats. Live task status polling keeps its one-minute backoff. The local desktop chat shows the
buttons; web, iOS and paired-desktop views show the message text.

## N22-63 — Batch full owner state refreshes during agent activity

After N22-61 and N22-62, Build Mac recorded few stalls over 100 ms, but full-state work of
65 to 100 ms ran about 50 times a minute for windows and about 41 times a minute for paired
devices while an agent used tools. Each drops several frames of scrolling. Space non-stream
window change notices and full remote publishes by at least one second; streaming paths and the
5-second paired-state scan are unchanged.

## N22-64 — Refresh full state only in the focused window

Every open desktop window rebuilt full owner state after each durable change, although only a
minimized window was skipped. Background windows now keep a visible running chat streaming,
refresh the rest through the existing 15 s fallback, and refresh immediately when focused.

## N22-65 — Attach screenshots to a new chat before choosing a provider

The screenshot tray reported "Open a chat with an available message composer" for a new chat
whose provider was not yet selected, and Add files was disabled. A new chat now accepts tray,
drag and Add files attachments when any provider accepts files; delivery still applies the
chosen provider's media types at send time.

## N22-66 — Show Follow as an icon

Replace the Follow text in the project and workspace strip with a two-screen link icon, keep the
accessible name Follow, and explain in its hint that it mirrors tab selection and scrolling with
other windows showing the project.

## N22-67 — Start and stop Follow from either computer

The project or workspace owner holds one shared Follow state. Turning it on makes that window
the controller and updates the icon on other computers showing the same scope. A follower's
local tab selection cannot move the controller. Either computer can turn Follow off. Open and
hidden scopes keep their own selection; a visible scope catches up when it is shown again.
