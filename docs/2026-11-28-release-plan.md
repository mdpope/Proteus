# Nov 28 release plan

Planning only. Nov 27 (0.2.48) closed on November 29. [Nov 27 closeout](releases/2026-11-27/closeout.md)

All eight items and their acceptance criteria are now in the [Nov 30 release plan](2026-11-30-release-plan.md). Record further issues there.

## N28-01 — Animate the desktop tab into its overview card

Desktop 0.2.48 opens Tab overview with a 140 ms fade on the dialog. On iOS, the
visible tab shrinks from its position on screen into its card. Use that transition
for both the desktop trackpad pinch and the Tab overview button. [iOS reference](2026-11-22-release-plan.md#n22-23--start-the-tab-overview-zoom-at-the-content-bounds)

Start with the content the user is looking at, at its current scroll position and
visible bounds. As it shrinks into the preview area of its card, fade the rest of
the window, including the sidebar, toolbars and tab strips, into the overview
background. Use Proteus green in the default theme and follow the active palette
when colors change. Let a pinch control the movement and let a click play the
same transition automatically.

### Acceptance

- Exercise the button on macOS, Windows and Linux, and the pinch on a physical
  trackpad where supported. Use a scrolled browser page and a chat. Compare the
  first, middle and final frames. The first matches the visible
  content, the middle shows it shrinking as the surrounding window fades, and
  the last lands on the matching card in the invoked app or project overview.
  The live page stays covered throughout, with no flash or second full-size copy.
- Cancel a partial pinch and confirm the same tab returns at the same scroll
  position. Zooming a page back to 100% still requires a fresh pinch to open
  the overview.
- Check the default green and a customized theme. With Reduce Motion enabled or
  no eligible preview available, use a simple fade. Keep unloaded tabs asleep
  and preserve the existing Incognito preview protections.

## N28-02 — Let agents manage workspace folders and sources with approval

An agent can already request a lasting read or read/write folder grant for its
current workspace. Extend this so it can inspect a named workspace on its owning
computer, show the user a proposed change, and apply the approved changes together.
Cover adding, removing or changing working folders, choosing the starting folder,
and selecting instructions, skills, agents and MCP servers. Offer **Default for
new chats**, **Match working folders**, **Choose per chat** and **Off**, as in
Workspace Configuration.

Show which settings are saved and which the running chat actually captured. If a
new source folder needs registering or rescanning in the owner-wide Source
Library, show that scope explicitly. Keep folder access, source selection and
permission to use a connected tool independently reviewable. [Workspace context](context-loading.md)

### Acceptance

- From desktop, web and mobile, review the owning computer, workspace, folder
  access and individual source changes before approving. Verify the saved
  configuration and a new chat’s effective sources for all four source types.
  An active turn keeps its captured access and required Proteus instructions.
- Test two workspaces that use the same source folder. Turning a source off in
  one leaves it available in the other. A denied or stale request changes
  neither workspace. After an interrupted approval or lost reply, the agent
  can check whether the requested change was saved before trying again.

## N28-03 — Give agents the project controls available in the app

Agents can already list and create projects and move them between workspaces on
the same computer. Add inspection of project membership, order and default status,
plus rename, reorder, set default and delete through the existing project service.
For deletion, show the receiving default project and the affected chats and tabs
before asking the user to approve. [Workspace projects](workspaces.md)

### Acceptance

- Exercise the actions against the same owner from desktop, web and mobile.
  Verify names are unique within a workspace, the new order and default survive
  reopening, and an outdated review cannot overwrite a newer change.
- Move a project containing an active chat and a browser tab. Verify its chat
  session, captured permissions and tab history survive. Delete a nondefault
  project and verify its resources appear in the reviewed default project.
  Require a replacement default before deleting the current one. Retrying a
  completed request produces one change.

## N28-04 — Fix the blank project tab when a chat opens Markdown

Reproduced on macOS desktop 0.2.48. Selecting the existing release-plan tab
left the pane empty. The file on disk contained its heading and text. In a
disposable profile, the installed app returned `opened: true` for a synthetic
project document, rendered zero characters and displayed the native notice
`Cannot read properties of undefined (reading 'startsWith')`. In the same
tab, **View → Refresh Current Tab** loaded the file and displayed its heading.

The chat document opener passes the authorized reader’s result to the file
viewer. That result includes the text and relative path but omits `mediaType`.
The viewer calls `mediaType.startsWith(...)` before drawing its header or body.
The failure reproduces by opening the document directly, without invoking Tab
overview. The Markdown picker’s Open and New actions also hand the viewer a
record from this reader or creator. [Document opener](../src/services/chats/document-tools.js) · [File viewer](../public/features/workspaces/file-browser.js)

### Acceptance

- Open a Markdown file from a project chat in the packaged desktop app and via
  the Markdown picker. Check the actual rendered heading and body. Exercise New,
  an older record without a media type, and switching away and back. Reopening
  from the same chat reuses the tab in its project and retains reading position.
- Supply a consistent Markdown media type and handle older records safely.
  When a file cannot be read or displayed, show the filename, reason and a
  Retry action in the pane. Verify recovery after the file becomes available
  again and that a file outside the authorized workspace stays inaccessible.

## N28-05 — Open linked PDFs in their project viewer

The macOS 0.2.48 project tab can show the PDF filename and **Find in PDF** above
an empty pane. In a disposable profile, the same one-page PDF opened and its
text was searchable through **Workspace files → Open in tab**. The project link
also worked for the primary folder of the default workspace.

A link in another workspace
looked for the PDF in the default workspace and never requested the file. A
link to a library folder in the default workspace used the library root’s
synthetic workspace ID to request the PDF and received HTTP 400. The saved
project-tab descriptor also labels PDFs as Markdown. The viewer should use the
file’s authorized source workspace, root and relative path from link selection
through refresh and restore. [Project document routing](../public/app.js) · [Workspace file references](../src/services/workspaces/workspace-explorer.js)

The reported project tab matched the original file path, which lay outside
the workspace’s configured Files folders. In a disposable project, the installed
viewer loaded both pages of a byte-for-byte copy through Workspace files. With
the folder available only to the chat, the same package returned HTTP 200 for
document metadata, raised `PDF folder is no longer available` and made zero
requests for PDF bytes. The pane displayed only the filename and search box.

### Acceptance

- Open the same sample from a chat link and from Workspace files in a project.
  Exercise default and nondefault workspaces, including a configured library
  folder. Verify the page renders and the viewer finds text on it. Refresh the
  tab and reopen the project after restarting the app.
- Preserve the source binding when moving the tab and identify PDFs as
  `application/pdf` in the project catalog. Exercise an existing saved tab.
- If the file is missing or outside the authorized folders, show the reason
  and a Retry action in the pane. Cover a chat that can read the file while
  its project viewer lacks folder access. Verify that opening or moving the
  tab cannot grant access to another workspace’s files.

## N28-06 — Save Reolink camera grids in Security Camera tabs

Add **Security Camera** to the optional Life features. When enabled, it appears
in the ordinary **+** menu wherever Proteus can open a resource tab. It opens
in the chosen location, independently of the Life page. Use the existing
Gaming & Emulation TV setup inventory to match camera names and IDs to the
configured SD and HD feeds. Its template lists ten cameras with distinct main
and substream references. The quality matrix records five H.264 and five HEVC
main streams, including portrait and ultrawide feeds. Start with the documented
per-camera grid choices.

The Proteus Life web server owns the camera catalog and saved arrangements for
each Life account. Every authorized desktop, web, iPhone or iPad instance signed
into that account can view and edit both, even when the device that created
them is offline. Each camera has a stable ID, its user-entered name, the NVR
address and channel, SD/HD stream settings and a reference to its Bitwarden
item. Store addresses without embedded credentials. Each grid refers to camera
IDs and stores its name, order, quality and relative tile positions and sizes.
Each device keeps its own open tabs and starts playback only when visible.

Use the existing authenticated Life API and account permissions. Give writes
revision checks so two devices editing the same layout can review a conflict
without losing either edit. A device can edit the list before connecting to
Bitwarden. To play a feed, resolve its login through the connection described
in N28-07. The username and password live in Bitwarden.

Inside each Security Camera tab, use Life’s third-level tab strip. Keep
**Configuration** first. Named grids, single-camera views and other supported
tab types can sit beside it, with the usual **+** and **Tab overview** controls.
[Feature navigation](feature-navigation.md) · [Life configuration](life.md)

- **Configuration.** The left column always lists all named cameras. Check one
  or more to open the selection in a new view. The right column starts with the
  saved arrangements. Selecting an arrangement replaces just that column with
  its ordered camera list. Add or remove cameras from the left, reorder them on
  the right, and use Back to return to the list of arrangements.
- **Saved arrangements.** Save and rename an arrangement, open it as a named
  tab, and load it in another Security Camera tab. In the live grid, drag feeds
  to reorder or reposition them and resize each tile. Save the order, each
  tile’s size and position relative to the window, and its SD/HD choice.
  Reordering in either view updates the same arrangement.
- **Playback.** Support H.264 and H.265 from the NVR and let each tile select
  its configured SD or HD stream. Double-click a feed or a stitched grid to
  expand it using Proteus’s video picture-in-picture presentation. It should
  fill the exact bounds of the originating Proteus window. Double-click again
  or use the visible **×** to return to the same tab and layout.
- **Visible camera views only.** Open streams when their camera view becomes
  visible. Leaving a single-camera view or grid unloads it immediately,
  including when the parent tab, project or window is hidden. Close unused
  stream connections and release players, decoders, frame buffers and GPU
  surfaces. Returning opens the saved arrangement at its selected qualities.
  A visible picture-in-picture or stitched view keeps only the feeds it shows.
  Each window tracks its own visibility. Other tab types in the same strip
  retain their normal loading and persistence rules.

### Acceptance

- Toggle the feature in Life settings and verify the **+** menu follows it.
  Open a single camera and a multi-camera grid outside Life, add a different
  resource beside the grids, and switch between all three through Tab overview.
- With playback running, switch to Configuration, a sibling tab and another
  project. Hide or minimize the window, background the mobile app, and restore
  a session with an unselected camera tab. Check that hidden camera views have
  no active streams, decoders or rendering work. Tab overview must not wake
  them. Returning restores the layout and opens each required feed once.
  Leave a second window showing the same camera and verify its playback
  continues. Exercise an ordinary sibling tab under its existing unload policy.
- Save and rename a grid. Add and remove cameras with both columns visible,
  reorder from the list and the live grid, and resize two tiles independently.
  Reopen the named layout in another project and a differently sized window
  after restart. Verify membership, order, relative geometry and quality.
- Create cameras and a grid on desktop. With that desktop offline, edit the
  grid from a second signed-in device. Verify the edits on web, iPhone and iPad,
  then reopen the desktop. Exercise conflicting saves from two clients and
  a second Life account that cannot read or change the first account’s cameras.
  A client without vault access can still edit layouts and sees what it needs
  to play a feed.
- Verify the actual configured SD and HD streams, including H.264 and H.265,
  on each supported playback client. Check the displayed stream when switching
  quality. A client that cannot decode a stream must explain the playback
  failure in its tile.
- With two differently positioned Proteus windows, expand one feed and then
  a stitched grid. Check the overlay against the originating window’s bounds
  and exercise both exit controls. Repeat with the equivalent touch gesture
  and confirm that the original tile positions and sizes are restored.

## N28-07 — Configure Bitwarden for cameras and approved agent actions

Desktop already has a credential broker backed by the official Bitwarden CLI.
It can check the server and account of a configured CLI profile, unlock or lock
it, and fill a specific Login item on its allowed HTTPS site. An organization
binding verifies both the organization ID and the collection ID. Its 15-minute
in-memory unlock session is separate from the camera credential cache proposed
here. Desktop browser extensions and iOS Password AutoFill handle interactive
website sign-in. [Existing credential broker](credentials.md)

- **Connection setup.** Extend Engine Room’s Account & Security settings with
  a Bitwarden connection. Let the user enter their self-hosted Bitwarden or
  Vaultwarden HTTPS URL, sign in and unlock, verify the server and account,
  and choose an organization and collection by name. Retain their stable IDs
  and display effective use and write permissions. Setup must work on a fresh
  installation independently of external workspace scripts. A desktop user can
  also adopt a matching local CLI profile explicitly. Protect local sign-in
  material with the platform credential store. Each device authorizes its own
  vault connection or uses a playback device the user has explicitly authorized.
- **Agent access.** The user chooses which workspace or agent may use which
  connection, collection and actions. A grant can allow use of a bound item
  for a named operation, such as connecting to a camera. Creating or changing
  a vault item needs write permission. Agents receive the operation result.
  The broker supplies the credential directly to the approved consumer.
  Keep existing browser-fill permissions and exact-site checks.
- **Camera names and items.** Use the name the user enters for the camera as
  the Bitwarden Login item name. Look for an exact match in the selected
  organization and collection. Offer to link a matching item or create a
  missing one through a private credential form. Resolve ambiguous matches
  with the user. Save the verified item ID with its vault and collection
  reference so a later lookup reaches the same item. On a camera rename,
  retain the ID and update the bound item’s name with write permission.
  Surface a failed rename for retry. Retrying an interrupted save must
  reuse the item already created.
- **Playback and cache.** On the first visible use, the authorized playback
  device reads the camera username and password into process memory. Grids,
  windows, quality switches and reopening a tab reuse one lookup per item
  during that unlocked run, including concurrent first opens. Check the
  binding against the approved NVR destination before every use. An address
  change needs a matching binding before credentials can go to the new host.
  Clear cached values on exit, lock or expiration, sign-out, revocation and
  changes to the account or binding. Evict a rejected or rotated credential
  before retrying. The cache keeps no stream or decoder running.
- **Web and mobile.** Use a supported local vault integration or an explicitly
  authorized playback device that can reach the NVR. In the latter case the
  client receives the authorized stream. Keep the camera login and vault
  session on the resolving device, out of Life records, client URLs, chat
  results, logs, and persistent browser storage. If playback is unavailable,
  keep the grid editable and show the connection needed.

### Acceptance

- Connect a self-hosted test vault and select a collection. Put identically
  named Login items in two collections. Verify lookup, creation and rename
  affect only the selected item. Test a read-only collection, a same-collection
  duplicate, a lost create response and a changed NVR address. A scoped agent
  can perform its approved operation and cannot read a password, use a
  different collection or write through a use-only grant.
- Count vault reads for one camera opened simultaneously in two windows, then
  hidden, reopened and switched between SD and HD. Expect one read during the
  unlocked run and zero background streams while hidden. Repeat after locking,
  rotating the login, changing accounts and restarting Proteus. Verify a fresh
  authorized lookup and check that the synthetic credentials appear in none
  of the saved records, URLs, tool results or logs.
- Play the same saved arrangement on a second authorized instance. Exercise
  web and mobile playback with the resolving device connected, locked and
  offline. Verify the website can serve and edit the layout in all three cases.

## N28-08 — Capture a selected screen area directly into the Screenshots tray

Press **Command+Shift+E** on Mac or **Super+Shift+E** on other devices (the
Windows logo key on Windows). While the desktop app is running, the shortcut
works system-wide, including when another app is in front. Use the selection
gesture from Apple’s **Command+Shift+4**. The pointer becomes a crosshair.
Drag to select a rectangle, hold Space during the drag to reposition it, and
release to capture. Escape cancels. Keep the screen being captured in front
until the selection is complete.

On release, immediately show the cropped image as the newest item in Proteus’s
existing floating **Screenshots** tray. Capture works with no chat open and
requires no Share menu, file picker or clipboard step. From the tray the user
can preview, copy, drag or attach the image when ready. The current desktop
tray is wired only on macOS. Make the same tray available on Windows and Linux
and keep **Send to Proteus** working on Mac.
[Screenshot tray](../public/features/tools/screenshot-tray.js)

### Acceptance

- Invoke the shortcut over Proteus and over another app. On release, verify
  exactly one tray thumbnail appears and its full-size preview matches the
  selected pixels. Check a second display and mixed display scaling. Measure
  release-to-tray time in the packaged app. Escape and an empty selection
  leave the tray, clipboard and chat draft as they were.
- With two Proteus windows open, capture twice and verify two distinct items
  in the shared tray. Attach one to a chosen draft and drag the other to a
  supported destination. Capturing alone leaves the clipboard and drafts intact.
- Exercise the global shortcut on macOS, Windows, Linux X11 and Wayland using
  the platform’s screen-capture and shortcut permissions. Check first use,
  denied permission and a shortcut already claimed by the OS. Show the
  relevant setup or conflict when capture is unavailable. On other clients
  with a hardware keyboard, verify OS support before advertising global capture.
