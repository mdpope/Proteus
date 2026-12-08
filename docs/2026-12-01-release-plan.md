# Dec 1 release intake

Dec 1 source and outstanding acceptance now belong to the [Dec 2 release](2026-12-02-release-plan.md). Follow the [combined implementation record](releases/2026-12-02/implementation.md) for each D01 item.

## D01-01 — Refresh changed instructions from New Chat

The operator moved this item and its acceptance criteria into **Nov 30 (0.2.49)**. Implementation, testing and rollout are tracked with that release. [N30-31 in the Nov 30 plan](2026-11-30-release-plan.md#n30-31--refresh-changed-instructions-from-new-chat)

## D01-02 — Open a browser link in a chosen project

Add **Open in project** to the link context menu in the desktop Proteus browser. It should open the same searchable workspace/project picker used for links clicked outside Proteus. An explicit request to choose a project should always show the picker, even when an incoming-link rule or default would usually skip it. The original tab stays on its page. Open one browser tab in the selected project when the user confirms.

**Acceptance.** Right-click a link in one project and open it in another workspace's project using the keyboard or pointer. Verify its URL, owning computer, workspace and project, including when another Proteus window gains focus. Test a configured default, Escape, and a destination that disappears before confirmation. Cancelling creates no tab. Retain the existing restrictions on where an Incognito link can open. [Existing destination picker](../desktop/link-routing/picker.cjs) · [Existing link routing](../desktop/link-routing/controller.cjs)

## D01-03 — Show where a link opens and support Shift+click

Keep the URL visible in the browser's bottom hover status. Prefix it with **This tab** or **New tab** according to what an ordinary click will do. Use the actual destination when Proteus knows the link is a download or an external app link. If a site determines the action in script at click time, show a neutral **Link** label.

**Shift+click** on a web link should open one foreground tab immediately beside the source tab, in the same Proteus window, tab strip and browser profile. In Incognito, use the same private session. The source page keeps its current URL, history and form input. Pressing or releasing Shift while hovering should update the hint without moving the pointer.

**Acceptance.** On macOS, Windows and Linux, compare the hint with the result for ordinary links, same-page anchors, links targeting a new tab, and a page that decides the action in script. Shift+click from a named non-default profile and from Incognito. Check that exactly one tab opens, the expected session is active, and the source page retains a typed draft. Downloads and external protocols keep their existing handling. [Current hover status](../desktop/browser/browser-preload.cjs) · [Browser tab routing](../desktop/browser/browser.cjs)

## D01-04 — Remember schedule folders and command variations across runs

A recurring schedule asked for command variations after the owner had already saved that choice. The owning computer showed the **same sandbox fingerprint and different source fingerprints**, so the earlier grant did not match the later command. Variation records retain only those two hashes. The available exact-command records could not identify the historical file or declared input that changed. The configured folder grants were already covering reads and writes. Listing terminal session metadata was a separate, explicitly saved tool action.

The 0.2.48 and 0.2.49 builds use the same command matcher. It fingerprints the sandbox policy and source files, including scripts and dependency manifests under the schedule's working directory. In a macOS fixture, changing a date argument preserved the variations grant. Reordering the same folders or editing an unrelated script under the working directory invalidated it. Changing an ordinary state file preserved the grant unless the caller declared the file as a source input. Commands that accept changing JSON on stdin have a separate exact-command approval. [Command identity](../src/services/scheduling/host-scoped-executor.js) · [Grant matching](../src/services/scheduling/scoped-command-tools.js)

For an existing schedule that starts at the root of a general-purpose repository, the workflow owner can review a narrower working directory containing the entry point and its dependencies. Keep other required data roots at their current access levels, declare executable dependencies outside that directory explicitly, and test relative paths before adopting the change.

- At a scheduled approval, show **This run only** and the available **Remember for this schedule** choices. For a file request, show the resolved folder and offer its applicable read or read/write mode. For a command, show the working directory, approved folders and whether the choice covers the exact command, changing JSON input or variations inside its sandbox. A saved permission should appear immediately in **Saved workflow access**.
- Match folders by canonical identity and effective access. Give equivalent folder lists a stable representation across runs and restarts. Preserve nested restrictions, including a read-only child of a writable folder. A changing date or filename inside an approved folder should reuse the matching folder grant.
- Let the owner approve recurring arguments for a specific command or workflow entry point. Bind that choice to the executable, reviewed scripts and dependencies, effective folder access and input contract. Treat dates, IDs and declared data handled by that entry point as variable. Keep the wider source check for whole-sandbox command variations and for a workflow whose executable dependencies cannot be identified reliably.
- Keep an owner-local list of reviewed source paths and their hashes for new grants. Link the permission decision to its saved grant and show the changed folder, access mode, source or input contract in both the prompt and run history. For older grants with only hashes, show which fingerprint changed. The current review can label a variation grant eligible without comparing its source fingerprint with a proposed command. Use the execution matcher when a command is known and label grants awaiting comparison accordingly. Link directly to **Saved workflow access**. Keep private argument values and message contents out of these diagnostics. [Saved access review](../src/services/scheduling/access-overlay.js)

**Acceptance.** Run a synthetic hourly workflow twice, restart the owner and run it again. Vary the date, previously approved data files and their contents, and folder ordering. Verify that an explicitly saved folder and command variation are reused. Exercise a new writable root, a read-only child, a changed executable source, a revoked grant, a separate connector operation and an exact command accepting JSON. Each new boundary should produce one intelligible decision. Verify that a chat-only choice expires with its run and an ordinary folder approval grants no shell or connector access. [Existing schedule access contract](schedule-access-overlay.md)

## D01-05 — Make right-click menus consistent across Proteus

Use the tab right-click menu as the reference for all Proteus-owned context menus. Start with the Scratchpad and workspace file trees, embedded browser pages and links, and editable text in chats, files and scratches. Present commands as flat menu rows with aligned icons and shortcut labels. Use the active theme and color overrides for pointer hover and a visible keyboard focus highlight. Group related actions with separators and expose unavailable actions as disabled to assistive technology.

Support right-click and keyboard invocation (Shift+F10 or the Menu key where available). Up/Down move between enabled commands, Home/End jump to the first/last, Enter or Space activates, and Escape dismisses and restores focus. Support Left/Right in submenus. Clicking outside dismisses without firing a command.

Use the same presentation for Proteus menus over embedded pages and text fields. Chromium supplies the clicked frame, selection and edit capabilities. Keep commands targeted to that original frame or editor when the menu takes focus, including undo/redo, clipboard actions, spelling suggestions and link/profile actions. Preserve password-field restrictions. Websites that supply their own menus and system-owned mobile text-selection controls keep their platform behavior.

On a scratch row, wire **Move to trash** to the editor’s **Delete scratch** action, including its confirmation, pending edits and Scratchpad’s `.Trash` destination. Preserve the separate system Trash action for ordinary workspace files.

**Acceptance.** Exercise a tab, scratch row, workspace file, embedded link, selected page text and editable field with pointer and keyboard. Check theme overrides, focus return, shortcut labels and disabled actions. Verify browser menus appear above page content, and an edit action applies to the original selection. Cancel trashing a disposable scratch, then confirm from the tree and verify the same result as deleting it from the editor. [Scratchpad editor and tree](../public/features/scratchpad/scratchpad.js) · [File tree menu](../public/features/workspaces/file-browser.js) · [Desktop editor menu](../desktop/main.cjs) · [Browser context actions](../desktop/browser/browser-actions.cjs)

## D01-06 — Browse Scratchpad Trash and restore a scratch

Show a **Trash** folder with a trash-can icon as the last row of the Scratchpad file list, regardless of sort order. Keep the row visible when empty. Opening it lists deleted scratches by their original titles and shows where they came from. Offer **Restore** in the list and its keyboard-accessible context menu.

When either trash action moves a scratch to `.Trash`, save its exact path relative to the Scratchpad root, including the filename, in the Markdown frontmatter as `original_path`. Preserve the scratch ID, workspace and project IDs, body and other frontmatter. Restore the same scratch at that location, clear the trash metadata on success, and refresh both tree locations. Validate the destination against the current registered Scratchpad folders and the user's access.

If the filename is occupied or the original folder is unavailable, offer a folder or filename choice and keep the item in Trash until restore succeeds. For scratches deleted before this change, use the original path from a matching deletion record when available, otherwise offer the same destination picker.

**Acceptance.** Trash a scratch whose filename differs from its title, restart Proteus, then restore from the bottom Trash row. Verify its exact path, identity, content and project association. Repeat after moving and trashing it again. Cover empty Trash, a filename collision, an unavailable project and an older item without path frontmatter. Verify that cancelling or retrying restore preserves both the scratch and any file already at the destination. [Scratchpad store](../src/services/scratchpad/scratch-store.js)

## D01-07 — Repair stale tab records that block Mac updates

Two installed 0.2.48 Macs stopped before replacing the app with 0.2.49. Build Mac reported an undefined browser object while checking `isDestroyed` in General, with the same project unavailable in two windows. Work Mac reported a closed or unavailable browser in Team Tools. Its inventory could identify the window but could not name the pending tab. Investigate each failure independently and capture which operation and tab record failed.

Reconcile saved tabs, pending changes and live browser views when a view closes, unloads or reopens in another window. Show the computer, window, workspace or feature, tab title when available, and failed operation in Updates. Offer **Retry tab sync** and, when the operator accepts losing that tab’s pending changes, **Use saved tab state and continue update**. Make the same scoped choice available from the controller. Show exactly which state will be discarded. Record the choice against the reviewed job, window and tab revision. Keep unrelated tabs, drafts and running work intact.

**Acceptance.** Reproduce both failures using disposable copies of the installed version. Include a genuinely closed tab, an unloaded tab with valid history, two windows on the same General project, and a Team Tools view with no live browser. Verify automatic reconciliation when the saved state is unambiguous. Exercise the scoped override and a stale approval. Complete the same signed update job, verify restart and rollback, and compare unrelated tabs, histories and drafts after each. [Nov 30 rollout](releases/2026-11-30/rollout.md)

**Post-restart verification.** Work Mac subsequently verified 534 tabs across seven windows. On Build Mac the pre-install review cleared all six windows, but verification timed out after replacement and again after rollback. The comparison expected 471 tabs and found 473, and reported a state change for every window. Capture the first differing tab identities, placements and window fields at each stage. Exercise this case with other jobs already in attention and two verified recoveries. Verify that the original coordinator can inspect the differences and determine a recovery action while preserving both recoveries and the failure receipts.

## D01-08 — Show and copy the incoming device ID in Connections

In **Engine Room → Connections → Paired devices**, show the full **Incoming device ID** on each incoming computer’s card beside its name and pairing date. Add a keyboard-accessible **Copy device ID** action. Use the public UUID assigned by this receiving computer to that specific pairing (`device.id`), which the release-transfer helper expects when preparing a receive ticket. Keep it visible when the computer is offline or its hostname changes.

**Acceptance.** On a Windows builder, find the controller’s incoming device ID in Connections, copy it without developer tools, and use it to prepare the pinned receive ticket. Verify the controller can read back the ticket over that pairing. Check two similarly named devices and confirm each copy action returns the UUID for its own card, including via keyboard and screen reader.

## D01-09 — Save Internet Search defaults independently for each provider

In Engine Room → Internet Searches, allow **Save defaults** after editing a single provider. Validate and save only providers the user edited. An untouched provider can be signed out, lack a model catalog, or have no default model. Preserve its saved settings. Show any validation error beside the provider that needs attention.

**Acceptance.** With Claude signed out and OpenRouter’s model blank, change only Codex’s model and thinking effort, then save. Reopen settings and start a Codex Internet Search. Verify the search uses the saved choices and that Copilot, Claude and OpenRouter retain their previous settings.

## Related open Nov 30 item — Build folder prompts

N30-14 still owns the work to eliminate repeated folder prompts for routine release transfers. The 0.2.49 build uses owner-managed staging, but preparing a receive ticket still requires a path-based helper. In the physical Windows build, the operator granted read access to an earlier job and Windows subsequently denied the directory read. The incoming pairing's release-package permission is a separate setting. Verify the fix by preparing a ticket and completing a real transfer and return from a fresh build chat after restart, using the saved staging location without opening an old job folder or requesting a new folder grant. [N30-14 and acceptance](2026-11-30-release-plan.md#n30-14--complete-a-controller-to-builder-release-exchange-without-github) · [Rollout evidence](releases/2026-11-30/rollout.md)

Both builders subsequently accepted the controller's transfer permission. Have the receiving owner resolve the named, authorized pairing to its public device ID and prepare the exact pinned ticket in managed storage. On Windows, exercise the private-directory access check in the installed owner's normal execution context. The physical test found that the build chat's constrained PowerShell could read the directory owner but could not perform the helper's ACL check. A technician should be able to select the paired controller by name and see whether preparation, transfer and receiver verification succeeded.

## D01-10 — Ship Life Instant Messages

Carry forward the full [N30-27 scope](2026-11-30-instant-messages.md). The Nov 30 source includes the design preview only. Test the production feature through Life settings, the sidebar and a project’s new-tab menu. Send a message between two distinct authorized test accounts and retrieve it after a fresh sign-in. Exercise the pilot acceptance before marking the feature shipped.
