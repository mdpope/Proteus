# Dec 2 release plan

**Historical release, 0.2.51.** Dec 2 was deployed in stages. See the [closeout](releases/2026-12-02/closeout.md) and [rollout](releases/2026-12-02/rollout.md) for the actual installed builds and verification limits. All incomplete work and deferred rollout now belong to the [Dec 7 plan](2026-12-07-release-plan.md#carryover-from-dec-2).

## Build handoff from Dec 1

The Dec 2 worktree starts at Dec 1 source `4bd50edb`, including the installed Build Mac source `b18d43c1`. It integrates the verified Dec 1 Windows source `6d566219` and the private main closeout at `29d03658`. Private main includes the Nov 30 child-process `PATHEXT` correction at `4baa9ef9` and all four closeout documents. [Dec 1 records](releases/2026-12-01/closeout.md) · [Nov 30 closeout](releases/2026-11-30/closeout.md)

Before freezing the candidate, preserve the native IM source-picker changes and run combined tests. Keep production Life and relay evidence, published artifacts and recovery receipts with their original release identities. Reconcile against verified upstream main using the sanitized publication workflow. The Nov 30 Windows packaged launch timeout remains a diagnostic with unknown cause.

## D02-01 — End terminals that block an update

The update chat said “A local terminal process is still attached” without identifying the shell or offering a way to end it. Show the blocking terminals by name and working folder in both the update chat and **Engine Room → Updates**, including shells whose tabs are hidden. Offer **End all blocking terminals** on both screens. Before ending processes, show the affected sessions and explain that running commands will stop. After confirmation, refresh the blocker list and show the next action for the same update job.

**Acceptance.** Start an update with two disposable local shells attached, one in a hidden tab. Verify both screens list the same shells. Cancel once and confirm both commands still run. Confirm from either screen and verify both processes exit and the terminal blocker clears. If a chat still blocks restart, identify it. If the job has returned to Prepared, offer to hand it off again from that screen.

## D02-02 — Attach files dragged from Finder into a chat

Dragging files from Finder into the Build Mac chat did not produce a usable attachment. Trace the drop through the composer, attachment staging and message submission. Keep the draft text and show the usual attachment chip or preview for each accepted file. If a file cannot be attached, identify the file and explain why.

**Acceptance.** In an existing project chat, type a draft, then drop a Finder image and document into the composer together. Verify both appear once, send the message, reopen the chat and open both attachments. Repeat with a single file and compare with the **+** file picker. Check that an unreadable file gives visible feedback and preserves the draft.

## D02-03 — Restore the Computer Connections page

The screenshot shows **Engine Room → Computer Connections** selected with only `Cannot set properties of null (setting 'onclick')` in the content area. Reproduce this independently of the Finder drop and locate the failing event binding.

**Acceptance.** On Build Mac with existing pairings, open Computer Connections, navigate to another section and return. Verify the page renders, paired devices appear and Refresh works without the exception. Repeat with an empty pairing list using a disposable profile.

## D02-04 — Fit browser context menus to their visible items

On Build Mac, right-clicking selected browser text showed “Lookup Reeves” at the top and a large blank area below “Inspect Element.” Size the menu to its visible rows and separators, with even top and bottom padding. Use the tab context menu as the reference for row spacing, shortcut alignment and hover and keyboard focus highlights.

On links, put **Lookup** in a separate section immediately below the link-opening actions, with a separator above it. Keep **Block this element** in the element actions near **Inspect Element**.

**Acceptance.** Right-click selected text in a Proteus browser tab and compare the padding above Lookup with the padding below the last item. Repeat on a link and in an editable text field, including near the bottom of the window. Each menu should fit its own contents and stay within the window. Verify that arrow keys skip disabled items, Enter activates the focused action, and Escape dismisses the menu.

**Link-menu follow-up.** The supplied link menu shows nearly black plus, copy, download and inspect icons on a dark green background, while the blue Incognito and green folder icons stand out. The panel also extends well below **Inspect Element**, and several browser profile labels are truncated. Use the active theme’s foreground color for action icons and keep profile labels distinguishable within the available screen width.

**Link-menu acceptance.** With multiple named browser profiles, open the same link menu in light and dark themes. Check icon contrast in normal, hover and keyboard-focus states. Verify the user can distinguish every destination and that the panel ends with ordinary row padding below the last action.

## D02-05 — Align cards on the Providers page

On Build Mac, **Engine Room → Providers** shows OpenRouter and DeepSeek side by side with a gutter between them, but the full-width **Share local models** card touches the row above. The sharing cards inside that section also touch. Use consistent gaps between sibling cards and align the full-width section with the outer edges of the provider grid.

**Acceptance.** Open Providers with the sidebar expanded and compare the gaps between provider rows, above Share local models, and between its llama.cpp and MTPLX cards. Resize from a wide window to a narrow one. The cards should stack when needed, with visible spacing and all status labels, API key fields and action buttons reachable without horizontal scrolling.

## D02-06 — Keep the active project tab visible when returning to a workspace

Returning to **CIE Platform Services** restored the active **Default shell**, but the project tab bar jumped to the far left and hid the shell tab. Remember each project tab bar’s horizontal scroll position. On return, restore that position. If the active tab is clipped or offscreen, scroll only the distance needed to reveal the whole tab at the nearest edge. Keep an already visible tab in place and avoid automatic centering.

**Acceptance.** Open enough project tabs to overflow the bar, select a shell near the right end, switch workspaces and return. Verify the same shell session is active, its whole tab is visible, and the neighboring tabs retain their positions when no adjustment is needed. Repeat with the active tab clipped at the left edge and at the right edge, including after narrowing the window while away. In each case the bar should move only far enough to expose the hidden edge of the tab, including its close control.

## D02-07 — Preselect the last project the user worked in for incoming links

When Proteus shows the project picker for a system-opened link, including an agent sign-in link, highlight the most recent project the user interacted with across Proteus windows. Selecting a project or working in its chat, terminal or browser counts. Background agent activity, restored tabs and the picker taking focus should leave that choice intact. Today the picker’s “last” mode remembers its previous manual destination. Use project activity for that mode and preserve explicit fixed destinations and routing rules.

**Acceptance.** Choose project A in the picker, then work in a chat or shell in project B in another window without opening a browser tab. Trigger a system link. B should be highlighted and visible when the picker opens, and Enter should open the link there. Verify the user can still choose A manually. If B is no longer available, offer an available destination through the picker.

## D02-08 — Drag a top-nav tab into a project

Allow a user to drag a movable tab from the app’s top bar onto the visible project tab bar. Show the insertion point while dragging. On drop, use the existing **Move to** operation to associate the same tab with that project and place it at the indicated position. Apply the same destination and tab eligibility rules as the menu.

**Acceptance.** With a project open, drag a top-level browser tab between two project tabs. Verify it appears once at the chosen position, disappears from the top bar, and remains in the project after switching away and back. Its browser profile, Back history and any unfinished form should survive. Repeat with a running terminal to verify the same session continues. Cancelling the drag or dropping outside a valid target should leave the original tab in place.

## D02-09 — Guide Claude setup-token sign-in from the provider card

On Build Mac with Claude Code CLI 2.1.334, **Engine Room → Providers → Claude** showed **Connected**. Under **Separate Claude setup token**, clicking **Use setup token** suggested unlocking the login Keychain. The operator reported that `security find-generic-password` returned item not found for service `Proteus Claude Setup Token`, account `claude-code-oauth`.

- When that item is missing, show **No setup token saved yet** with a **Run setup** button. If the Keychain is locked, prompt the user to unlock and retry. If access was denied, explain how to retry and approve access to that item.
- **Run setup** shows instructions and opens a private Proteus shell tab on the owning Mac. Proteus runs `claude setup-token`. The user completes browser sign-in and copies the generated token from the shell. After the CLI exits successfully, the same shell runs `security add-generic-password -U -s "Proteus Claude Setup Token" -a "claude-code-oauth" -w`. The user pastes the token only at the hidden password prompt and presses Return. The operator reported completing this sequence successfully in a shell tab on Dec 2.
- Keep the shell user-only throughout setup. The user can see and copy the CLI output locally. Exclude this session from agent viewing and control, chat, saved transcripts and logs. Supply no token value in command arguments or shell history.
- When the Keychain command finishes, Proteus rechecks the exact service and account and verifies Claude authentication with the saved token. Report success in the provider card and show **Connected · Claude login** or **Connected · Setup token** according to the credential actually in use. If setup fails or is cancelled, retain the working login and show the outcome.

**Acceptance.** Start with a working normal login and no setup-token item. Use **Run setup** with CLI 2.1.334. Confirm the user can finish by signing in and pasting only at the password prompt, both commands are supplied by Proteus, and success appears after the Keychain and authentication checks. Reopen Providers and verify the displayed mode. Test a locked Keychain, denied access, a saved unusable token, and cancelled browser sign-in separately. With a synthetic token, confirm the value never reaches an agent-visible terminal snapshot, chat, saved transcript or log, including on failure.

## D02-10 — Keep Claude chats usable when a selected MCP needs sign-in

An existing chat on Work Mac repeatedly failed to start or continue after Claude sign-in succeeded. After initialization, the Proteus Claude adapter polls `mcp_status` and throws before submitting the user message if any selected server reports `needs-auth`, `failed`, `disabled` or `not-connected`. The reported server was `atlassian`. The operator saw Slack and Zoom marked “Needs authentication” in `claude mcp list`; Atlassian was supplied through Proteus workspace configuration and was absent from that list. [Claude adapter](../src/providers/claude.js)

- Start or resume the turn by default with the available tools. Identify each unavailable server in the chat and MCP panel and give the agent its availability status. Keep disabled servers disabled. If strict blocking is offered, make it an explicit per-server **Required** choice.
- For `needs-auth`, offer **Sign in to Atlassian** (or the affected server’s name) even when the chat has no running turn. Prefer browser OAuth initiated by Proteus on the owning Mac. The CLI documents `claude mcp login <name>`; verify the installed version can bind login to the same private server definition and Claude configuration that Proteus uses with `--strict-mcp-config` for status. If authentication needs a terminal, the button should open a user-approved Proteus terminal on that Mac and launch the verified, correctly scoped command. Keep OAuth credentials out of chat and terminal history. A global server with the same name is a different destination.
- Document the composer behavior by provider. Claude Code’s interactive `/mcp` menu has no handler in a Proteus Claude chat; when a turn runs, that text is an ordinary prompt. Copilot already handles `/mcp auth <server>` as a Proteus action. If a Claude shorthand is added, have it call the same scoped sign-in action as the button, before submitting any model prompt. The button must work on its own. [Current MCP authentication behavior](mcp-auth.md)
- After sign-in, recheck the server and refresh tool availability for the same conversation. If a required server still blocks the turn, show its name, status and recovery action instead of repeatedly offering **Continue this conversation** for an unchanged failure. On the Claude provider card, show the active Claude login method alongside a separate summary of selected MCP health with server-level actions.

**Acceptance.** With Claude as the only provider, select a healthy server and a workspace-supplied Atlassian server requiring OAuth. Start a new chat and continue an existing one. Verify a normal reply and a tool call to the healthy server both work. Cancel Atlassian sign-in once, then complete it from Proteus and verify a read-only Atlassian tool call in the same conversation. Check the chat, MCP panel and provider card agree. Repeat the availability check for failed, disabled and disconnected servers. If **Required** is implemented, verify only an explicitly required unavailable server blocks startup.

Exercise sign-in first with the selected server absent from the global CLI list, then with a different global server of the same name. In both cases verify that the captured workspace server receives the login and that refreshed status identifies that server as connected. Exercise the terminal fallback with the same checks. The user should be able to finish from the button without knowing a slash command or switching providers.

### Reuse a verified managed connection across providers

Work Mac showed a verified managed Atlassian account and site in **Accounts & Integrations** while the chat reported `needs-auth` for a separately named Atlassian MCP. Show which connection the failing chat actually selected: provider-native or Proteus-managed, owning computer, workspace, account/site and supported capabilities. A workspace association alone does not establish that the chat selected the managed connection.

When an authorized managed connection covers the requested account, site and capabilities, offer **Use existing Atlassian connection** in the chat. Show what will change, apply the confirmed selection to the next turn of the same conversation, and keep the existing tool approvals in force. If the managed connection needs consent, open its Proteus-guided Atlassian sign-in on the owner and return to this chat after verification. If the available grant lacks a requested capability, identify it explicitly. Never infer a binding from a similar display name or pass the upstream token to a provider.

**Acceptance.** With managed Atlassian verified and a separate native Atlassian definition requiring sign-in, identify the failing selection and switch this chat to the verified connection. Complete an authorized Jira read with Claude, then with another supported provider using the same managed account and site, without a second Atlassian login. Repeat with expired consent, a different site, and a request for a capability outside the grant. [Managed connection design](managed-mcp-connections.md#provider-bridge-source-checkpoint)

## D02-11 — Diagnose the Windows packaged launch acceptance timeout

The Nov 30 Windows x64 build of 0.2.49 at commit `4baa9ef94e31c64a287c1a3e6ebaeabb029c6acb` passed the source tests, static checks, packaging and official extraction. In packaged acceptance, Playwright’s `electron.launch` timed out at 60 seconds after the debugger attached. Packaged acceptance remains incomplete. The cause is undetermined; the timeout alone does not establish a product startup defect.

**Acceptance.** Retain the original receipt. Compare the extracted candidate and a known-working installed-version package in the same disposable Windows fixture, recording process launch, debugger attachment, Playwright readiness, first window and process exit separately. Compare with ordinary packaged startup. Record the first divergent step before assigning a cause, and keep Dec 1 results tied to their own source and package identities.

## D02-12 — Report Claude allowance for the active sign-in

With the separate Claude setup token selected, **Account allowance** showed an API-key and third-party sign-in explanation. The chat and allowance paths both select the configured Claude environment. Proteus supplies that explanation when Claude Code’s `get_usage` result lacks usable rate limits. The result alone does not identify the credential type or establish whether this CLI version supports allowance reporting with a setup token. [Claude provider](../src/providers/claude.js)

Show the selected sign-in method and what Claude Code actually reported. If allowance is absent, say “Claude Code did not report an allowance for this setup-token session.” Refresh usage when the sign-in method or account changes. Only display cached allowance or a runtime rate-limit event attributable to the active sign-in, with its observation time.

**Acceptance.** Exercise normal Claude login and separate setup-token login on the same CLI version. Compare each structured usage response with the sidebar and **Refresh usage**. Cover a reported quota, an empty result, and a failed request. Switch sign-ins with a cached reading and verify the previous account’s value disappears immediately. Keep credentials out of diagnostics.

## D02-13 — Verify the Dec 1 Windows source-test corrections

Windows received the 0.2.50 source at `b18d43c1b72c1747abbf30155d5313cfdcd91efa` and completed `npm ci`. Distribution stopped at source tests with 2,110 passed, 7 failed and 21 skipped. The original Windows job retained `dec1-native-TKsrZU/artifacts/source-tests.log`. Packaging and installation were never reached. D02-11 tracks a separate Nov 30 packaged launch.

| Failed file | Cases | Observed in the original run | Revised fixture |
| --- | ---: | --- | --- |
| `browser-background-link.test.js` | 2 | Constructing `BrowserActions` attempted to call `.on` on an undefined object. | Supply an Electron `ipcMain` event emitter to both mock browsers. |
| `provider-auth.test.js` | 2 | Claude returned `waiting` on Windows where the fixture expected `starting`. | Reuse the previously validated platform-specific initial expectation and retain the subsequent assertions. |
| `scoped-folder-identity.test.js` | 2 | The executable identity check rejected the path as outside the approved folders and public runtime paths. | Place a real Node executable inside the disposable grant before comparing identities. The underlying cause on the Windows host remains open. |
| `scratch-store.test.js` | 1 | Cleanup reported `EPERM`. | Close every fixture store before removing its directory. The cause of the original Windows error remains open. |

The Windows candidate is `6d5662190c30a88dfe6f3ba067712ee0c07ccad2`, tree `39ff2edc659e8737f2c7a92ed91df4fa23f5968a`. Its only changes are in those four test files. All 52 tests in those files passed on macOS.

**Acceptance.** On Windows x64, run the four files and the full distribution source suite from the revised pin. Retain both receipts. If executable identity or cleanup still fails, capture the resolved path, failing operation and stack in the disposable fixture. A green source suite permits proceeding to packaging, official extraction and packaged launch acceptance. Installation has its own updater receipt.

**Windows builder result.** The builder reported 2,117 passed and 21 skipped on the corrected commit, followed by successful static checks, packaging, official extraction, packaged acceptance and publisher payload generation for `windows.e8abaa49a3f3`. This closes the reported source-test failures on the revised fixture. The causes of the two original executable-identity rejections and the original cleanup error remain undetermined.

**Installer qualification.** Compared the corrected commit with the deployed 0.2.48 Windows source `fd3be9d71d12f3055f782a27b1a914ecb6e1b370` (`windows.829540d5c6a8`). The Windows packager and NSIS include, installer registration checks, replacement and rollback helpers, and locked packaging dependencies match. The added npm install step returns immediately on Windows. The update changes include navigation checkpoint retry, more detailed preservation diagnostics and release-ticket preparation. The prior installer qualification applies. Proceed to independent artifact and payload verification before signing and publication. Verify registered installed bytes, running identity, navigation and health on the destination after the live update. [Windows qualification policy](windows-distribution.md#qualification-and-native-control) · [Deployed baseline](releases/2026-11-27/rollout.md)
## D02-14 — Release Windows build workspace grants and diagnose blocked update storage

**Observed on the Windows builder.** The owner resolved and verified the signed Dec 1 Windows x64 release `0.2.50-win32-x64-23c54519ed996562566f11e1` (source `6d5662190c30a88dfe6f3ba067712ee0c07ccad2`). Staging stopped at the local storage privacy check. The owner reported explicit Allow Modify entries for `PROTEUS\CodexSandboxUsers` and a second sandbox SID on both `C:\Users\matt\AppData\Local\Proteus Updates` and its installation directory `fd0589ebcd674f70f4173441`. The app data home passed its separate owner and ACL check. Both update directories had been selected as writable build roots. The origin of the two ACL entries is unverified.

**Installed behavior.** In the deployed 0.2.48 source (`fd3be9d7`), `src/services/updates/updates.js` calls `ensurePrivateHome` on both directories before using download staging. For an existing directory, `src/shared/private-paths.cjs` checks its identity and permissions without repairing them. The current user must own it. Any nonzero explicit or inherited Allow entry for a principal outside the current user, SYSTEM and local Administrators fails the check. Downgrading a workspace grant to read-only cannot clear an existing ACE.

**Reversible owner workflow on the Windows computer**

1. Let any build using those paths finish. Record the workspace, its starting folder, the exact working roots and access settings, and any matching chat-specific grants. Use a dedicated working directory outside update and recovery storage for future builds.
2. In the build workspace, open **Configuration → Working folders**. If either affected directory is the **Starting folder**, add or select the replacement and make it the starting folder first. Use **×** on each affected root that is listed. Reload the workspace and verify both paths are absent.
3. In **Workspace permissions → Additional folder access**, remove any remaining explicit grant for either exact path and choose **Apply permissions**. Leave **Replace saved chat configuration folder grants and rules with these defaults** unchecked. Inspect the build chat’s own folder access for independently granted paths. Revoke only matching grants and verify the effective roots on a fresh turn if a provider was using them. The previous workspace configuration can be reconstructed from the recorded roots, starting folder and access settings. Re-adding a writable update root can reintroduce the conflict.
4. From an owner session outside both directories, recheck each directory with the installed `hasPrivatePermissions` helper under the signed-in Windows account. Record both results and the owner and Allow ACE SIDs, rights and inheritance. If both pass, the coordinator can retry normal staging of the exact signed release and verify its new receipt. If either fails, keep staging blocked. The installed workspace removal and permission handlers update Proteus configuration and provide no NTFS repair for these existing directories. An owner-reviewed repair of the exact directories would need separate authorization, a restorable security descriptor for each path and an assessment of effects on descendants. The prior single-file approval does not cover this work.

**Dec 2 acceptance.** Exercise the sequence on disposable Windows directories. Report which directory failed and distinguish a saved workspace grant from a surviving NTFS entry. Verify that releasing a grant preserves unrelated folder permissions, jobs and recovery records, and that staging continues to reject any existing directory with an unexpected Allow entry. Track maintenance’s attention jobs and unregistered recoveries separately and retain their evidence.

## D02-15 — Register Send to Proteus for macOS screenshots after install and update

On Work Mac, the owner could not find **Send to Proteus** to enable it as a screenshot sharing destination. Check the installed app for the embedded Share extension in `Contents/PlugIns`, verify its signing identity and shared App Group, then check whether PlugInKit registered the extension from that installed copy. The cause on Work Mac is still open. [Packaged Mac requirements](apple-build.md#packaged-mac-smoke-test-and-keychain-isolation)

Ensure a fresh install registers the extension and an in-place update refreshes registration when needed. Preserve the user’s enablement choice. When macOS requires user action, direct the user to **Share → Edit Extensions**. If the extension is missing from that list, identify the packaging or registration failure and offer the appropriate recovery step.

**Acceptance.** Test a signed app in Applications after a clean install and again after an updater replacement. Verify the installed copy is registered once, **Send to Proteus** appears in **Edit Extensions**, and an enabled entry remains usable after updating. Share a screenshot from the macOS screenshot editor and confirm the image arrives once in the Proteus screenshot tray. Repeat the discovery and delivery checks on Work Mac.

## D02-16 — Bring Instant Messages in line with the design preview

The Build Mac 0.2.50 screenshot of **Message yourself** shows two small messages at the far right of a broad empty timeline. Each has a prominent **Reply in thread** button. The composer spans the window, with stacked disclosure controls, a single-line writing area and a send button far from the text. Use the reviewed preview as the visual reference for self, direct and group conversations. [Interactive preview](design/2026-11-30/instant-messages.html) · [Design notes](2026-11-30-instant-messages.md)

Restore the preview’s narrow conversation list, central timeline and optional thread pane. Use its message widths, theme colors, sender and timestamp hierarchy, and compact reply link or reply count. Give the composer a comfortable multiline writing area with grouped formatting tools, attachment and emoji actions, and a nearby send control. Adapt the panes as the window narrows and keep the conversation and thread drafts independent.

**Acceptance.** Compare the packaged Mac UI and the preview side by side at the same window size and theme. Start with the reported case of two short self-messages and an unsent draft. Then exercise a conversation with incoming and outgoing messages, open a thread, stage an attachment and narrow the window. Verify readable messages, reachable controls and preserved drafts in each layout.

## D02-17 — Capture a screen selection directly into the Screenshots tray

**Open carryover.** N28-08 was scheduled for Nov 28 and carried into Nov 30. Its global shortcut remains unverified in the 0.2.50 Mac build. Complete the original feature and verify it in the packaged desktop apps. [Original scope and acceptance](2026-11-28-release-plan.md#n28-08--capture-a-selected-screen-area-directly-into-the-screenshots-tray)

With Proteus running, press **⌘⇧E** on Mac or **Super+Shift+E** on Windows or Linux, including while another app is in front. Drag the crosshair to select an area, hold Space to reposition it, and release to place the crop directly in the floating **Screenshots** tray. Escape cancels. The user can then preview, copy, drag or attach the image. Capture works with all chats closed.

If macOS blocks the first attempt, show **Open System Settings** and **Not Now** in a keyboard-accessible prompt. Open the Screen Recording privacy pane from the first choice. Escape and **Not Now** dismiss the prompt so the user can try later.

When System Settings already shows Proteus enabled and macOS still denies capture, guide the user to replace the entry with the installed app and reopen Proteus. Routine Mac updates must keep the app's designated signing requirement.

**Acceptance.** On Build Mac, invoke the shortcut over another app and verify exactly one tray thumbnail appears with the selected pixels. Repeat over Proteus and on a second display with different scaling. Test cancellation, first-use permission, denied capture and an occupied shortcut. Exercise two Proteus windows sharing one tray and confirm capture preserves clipboard contents and existing drafts. Run the original packaged checks on Windows, Linux X11 and Wayland, recording the result for each platform.

## D02-18 — Show Instant Messages on New Tab and finish the original messaging requirements

**Scope.** Dec 1 item D01-10 carried forward the full Nov 30 messaging design. The owner reports that Build Mac 0.2.50 can open **Message yourself** from the sidebar but omits **Instant Messages** from the **New Tab** screen. D02-16 covers the visual comparison with the preview. This item covers entry points, behavior and the remaining release checks. Use the original requirements and pilot cases when implementing each row below. [N30-27](2026-11-30-release-plan.md#n30-27--add-life-instant-messages-across-desktop-web-and-ios) · [Full design and pilot acceptance](2026-11-30-instant-messages.md) · [Reviewed preview](design/2026-11-30/instant-messages.html)

### Reproduce and fix the New Tab screen first

The installed Mac navigation, browser-home, Life setup and IM renderer files matched the Dec 1 Mac source at `b18d43c1`. The shared action list and click handler already include IM. Running the installed action-list code showed that a screen built before Life availability resolves omits it, while a freshly built list includes it after enablement. In `public/app.js`, the availability callback refreshes the sidebar and tab strips. The mounted browser-home action grid receives its actions at render time. A failed initial settings read can also leave the account marked as already checked. These are code paths to exercise. The timing of the reported incident is unknown.

1. In packaged Proteus on Build Mac, open an ordinary blank **New Tab** with IM enabled. Inspect the action buttons on the page itself. Repeat during cold launch with a delayed Life response, after enabling IM in another window, and after a failed settings read followed by recovery. Check an already-open blank tab and a newly created one.
2. Update the visible actions when availability resolves or changes. Preserve address/search text, focus and scroll. Make a failed lookup recoverable. Disabling IM or switching accounts must remove access to the previous account’s conversations.
3. Click **Instant Messages** on the page and check that the same tab opens the inbox in its original strip. Exercise the app, feature, workspace and project placements and each corresponding **+** menu. Check mouse and keyboard activation, independent tabs and drafts, and restoration. Preserve existing Incognito isolation. Repeat on the web, iPhone and iPad entry surfaces described in the design.
4. Extend `test/instant-messages-entry-ui.mjs`. Its existing desktop fixture selects the project **+** menu. Add assertions for the visible New Tab action before and after delayed availability, then activate it and verify destination, placement and account. Record a packaged result as well as the fixture result.

### Other discrepancies found in the release source

| Area | Evidence and Dec 2 work |
| --- | --- |
| Timeline and thread | The desktop renderer swaps between inbox, conversation and thread using one body and one composer. Message markup shows the sender and a fixed **Reply in thread** button but omits the preview’s timestamp and reply count. Implement D02-16, including parent context, simultaneous conversation and thread drafts on wide screens, and return to the original message on Back. |
| Availability and invitations | Desktop puts availability in the inbox header. Its Life setup card exposes enablement alone. Reflect the same availability in Engine Room and the conversation-list menu, including **Appear offline**. The desktop pending-group row offers Accept alone. Add Decline and inviter identity, distinguish pending invitees from members, and exercise **Enable and accept** from a Life notification when IM is off. |
| Identity | The Dec 1 registration action takes a single name. Complete the design’s optional given and family names in registration and profile editing. Preserve existing display names, single-name accounts, friendships and history across name or email changes. |
| Long history | The Dec 1 Life messages endpoint caps a page at 500 and supports an `after` cursor. The desktop request builder omits that cursor on history reads. Load subsequent authorized pages and verify message 501, thread history, a new-device read and a notification targeting a later message. |
| Attachment gallery and native presentation | Desktop opens the image viewer with a one-item array even for a message with multiple images. Pass the authorized gallery and selected index. The Dec 1 native Swift bubble renders the message body as plain text. Verify sent rich text, code, attachment previews and opening behavior on iPhone and iPad against the same message on Mac and web. |

### Acceptance still owed across the original scope

The Dec 1 implementation record documents two browser accounts exercising invitations, direct messages, TLS relay delivery, notification opening and history after fresh sign-in. Service tests cover expiry, membership, retry and key-service failure. Reuse that evidence. Run the following through the named client surfaces with disposable accounts and record the build, platform, result and remaining gaps for each.

| Workflow | Required check |
| --- | --- |
| Navigation and appearance | Life settings, sidebar, pinned inbox, ordinary resource tabs inside IM and IM inside other strips. Open self, two direct conversations and a private group. Restore selection, scroll, thread, independent drafts and editor mode after switching tabs or closing a thread. Compare desktop, web, iPad and phone layouts, including live theme overrides, keyboard and touch. |
| People, privacy and groups | Exact-email invite with uniform acknowledgement, crossed invites, accept, decline, withdraw, remove and block. Test all four presence modes across devices, idle and disconnect. With three participants and an unrelated account, test group invite, join, leave, removal and rejoin. Check membership windows for history, quoted parents, files, presence and alerts. |
| Both composers | Exercise every formatting action, emoji, configured GIPHY with attribution, and the unconfigured GIF state. Verify live Markdown at the caret, immediate inline and fenced code styling, Enter, Shift+Enter, double Shift+Enter out of code, and input-method confirmation. Toggle Source twice in the same editor and verify exact text, focus, selection, undo and staged attachments. |
| Files and Scratches | Exercise all four **+** actions and multi-file paste. Verify removable previews, hierarchical multi-select across folders, workspace primary-folder placement, revision/access rechecks, safe rich-text paste and private source paths. Open images, Markdown, PDF and other supported files through the specified viewers or OS actions. Edit an authored Scratch before and after send, including stale edits and cross-device refresh. Attached source copies remain read-only. Check upload progress and retry. |
| Mac screenshot tray | From the floating tray, stage into the last-focused IM draft in every placement, first in a thread and then in its parent. Switch or close the target during the read and verify the tray retains the image. Successful staging creates one removable preview for explicit send. Also check the existing AI-chat destination. D02-15 and D02-17 cover getting screenshots into the tray. |
| Delivery and notifications | Use the configured Life relay. Test offline catch-up, retry, read-state sync, and precisely one fresh alert per permitted device across multiple windows, relay and push. Check **Open message** into the exact message or thread from desktop, app notifications, web push and iOS cold start. Verify chime preview/mute, Focus, quiet self-sync and retrieval on iPhone while the Mac sleeps. |
| Retention and recovery | On a controlled clock verify 30 × 24 hours from accepted send for every computer-sourced file. Cover remaining-day labels, deadline enforcement on prior URLs, thumbnails and open previews, deletion of derivatives, retry after outage and expired files in restored backups. Preserve authored Scratch and text history. Test authorized new-device recovery, key rotation, cold restart and key outage. Copies of server files and backups alone must not decrypt content. |
| Agent access and resource use | Verify the original scoped agent workflows for opening a conversation beside a chat, reading authorized history and acting on explicitly authorized sends, invitations, groups and settings. Verify deployed key status can be inspected without exposing key material. Measure disabled, enabled-idle, active and disconnected clients, message/file bursts, tab switches and teardown of sockets, timers and subscriptions. |

Close each gap against its named entry point. Keep service-test results, preview screenshots and installed-client observations individually identifiable in the release record.

## D02-19 — Open the current browser tab in a chosen profile

In Build Mac 0.2.50, right-clicking a link can open its target in a named browser profile. The browser tab header offers **Duplicate tab** and **Duplicate as Incognito tab**. It lacks a command to open the page already on screen in another named profile. [Earlier link-menu requirement](2026-10-26-release-plan.md)

Add **Open tab in profile…** to the browser tab header menu. Offer Default and the configured named profiles on the owning computer using the existing profile picker or menu conventions. Open the current page URL in an adjacent tab in the same window and navigation strip. Keep the original tab open. The new tab uses the destination profile’s own sign-in, cookies and extensions.

**Acceptance.** On Build Mac, use two profiles signed in to different test accounts on the same site. Right-click an existing tab, choose the other profile and verify the same URL opens once beside it with the other account. Check both the top and project tab strips, including an extension-enabled profile. Verify the original tab retains its account, navigation history and unsent form, and cancelling the picker creates no tab.

## D02-20 — Ship MeshCentral Remote Desktop

Implement the Proteus computer list, enrollment, owner-controlled sharing, invitations, session notifications, viewer tabs and companion lifecycle from N30-21. Use the approved design and the independently configured MeshCentral service. Qualify a connection between two machines, including relay routing, revocation, disabled sharing and recovery following an update. Record results for the desktop, web and mobile roles in the original acceptance list. [Requirements and design](2026-11-30-release-plan.md#n30-21--integrate-meshcentral-remote-desktop-with-proteus)

Remote Desktop is private to verified members of the configured Life deployment. A user can share only a device enrolled to their own Life account. Connecting additionally requires an accepted account-and-device grant and any required session consent. Public signup, guest links, native MeshCentral sign-in and direct public console access must be unavailable. The production hostname can resolve while the service is staged. Keep the server bound to loopback and deny external routes until the Life identity, device grant, and revocation checks pass. Verify unauthenticated HTTP and WebSocket requests, a signed-in but uninvited member, another Life deployment, and a revoked account or device before enabling ingress.

Both iPhone and iPad must connect from Proteus to desktops shared by desktop Proteus. Use the signed-in Life account and the same device grants, approval and revocation checks as desktop. Verify the viewer and touch input on physical iPhone and iPad over the relay, including rotation, closing the session, reconnection, and revocation while connected. Mobile viewing uses the computer's existing share. Open **New Tab → Remote Desktop** and select a shared computer.

Session creation has its own allowance of 60 requests per account per minute. Ordinary Life traffic
uses the service’s general API allowance. When the server returns a retry time, iPhone and iPad
show a countdown and re-enable **Connect** when it expires. Existing sessions do not use this allowance.
Tap to click, drag with one finger, or hold and release for right-click. Pinch to zoom and move
two fingers together to pan while zoomed. The **Pan** control also lets you drag the view with one
finger, mouse or trackpad. The compact header offers **Disconnect**, the host's monitor list,
and zoom controls in 10-percentage-point steps. Use **Fit screen** to return to the entire display.
On iPhone and iPad, tap the toolbar’s **Show keyboard** button to open the on-screen keyboard
and send typed text when the session allows remote input.
The canvas fills the available tab while preserving the remote display's aspect ratio. On desktop,
**Full Screen** fills the current Proteus window. On iOS it hides the application and system chrome.
Reveal the unpinned toolbar from the top handle by hovering, tapping or swiping down. Use **Exit
Full Screen** to return to the tab in the same session, or pin the toolbar in either view.
Zoom changes only the desktop image. On iPad, move the pointer over the remote desktop and pinch on
the trackpad to zoom. Two-finger scrolling still goes to the remote computer. Verify these gestures
on a physical iPad alongside touch and mouse input. The iOS tab overview keeps a recent frame in
memory until the session ends.
Switch tabs freely while sessions stay connected. Remote Desktop tabs are exempt from the browser
retention budget. Use **Disconnect** or close the tab to end a session. Live sessions also follow
the host's access and expiration policy. In Proteus Demo, connect in multiple tabs to try independent
zoom and display selection.

## D02-21 — Ship saved Reolink camera grids

Add the optional Security Camera tab and its Configuration view. Save named grids, stable camera references, quality and tile placement in the owning Life account. Verify edits survive reopening on another authorized device, concurrent edits surface a conflict, and the selected SD and HD feeds play with the documented aspect ratios and codecs. [Camera and playback requirements](2026-11-30-release-plan.md#n28-06--save-reolink-camera-grids-in-security-camera-tabs)

## D02-22 — Connect cameras and approved agent actions to Bitwarden

Implement fresh-install setup, organization and collection selection, item linking and permission-scoped broker actions. Exercise successful playback, a locked vault, ambiguous matches and revoked access. Verify that an authorized agent receives the operation result and that credentials stay with the broker and its approved consumer. [Credential requirements](2026-11-30-release-plan.md#n28-07--configure-bitwarden-for-cameras-and-approved-agent-actions)

## D02-23 — Ship Reminders continuous scrolling and sort direction

Append the next batch in place while preserving the open draft and scroll position. Apply sort direction to the entire result before pagination on desktop, web, iOS and in authorized chat queries. Test more than 100 reminders, equal sort keys, undated reminders, filter changes and saved views using the field defaults and migration rules in N30-19. [Reminders requirements](2026-11-30-release-plan.md#n30-19--load-reminders-on-scroll-and-choose-the-sort-direction)

## D02-24 — Finish dictionary Lookup

Extend the existing desktop and web Lookup to iPhone and iPad selection menus, native PDF text and standalone web frames. Exercise cross-origin content through the owning view’s permitted interfaces. Verify word and phrase selection, attribution, dismissal, focus restoration, password-field exclusion and the documented lookup fallback. [Lookup requirements](2026-11-30-release-plan.md#n30-28--look-up-words-anywhere-in-proteus)

## D02-25 — Block a page element with a preview

Add **Block this element** to the desktop browser page’s right-click menu. Highlight the clicked element and let the user adjust the selection to include the enclosing card or overlay. Show a live preview of what will disappear, including whether the rule would hide multiple elements. **Cancel** or Escape restores the page. **Hide once** lasts until the current document reloads or closes. **Save for this site** remembers the rule for the current site and browser profile. Offer immediate **Undo** for either action and let the user review, disable or remove saved rules in **Browser Preferences → Content Filtering**.

Let the user capture a linked ad and select its enclosing elements without opening the link. Bundle the observed Fox News loader rules and page recovery. Match the two prompts without depending on rotating class names, restore wheel scrolling when Admiral locks both page roots, and preserve scroll locks for ordinary dialogs. Respect site exceptions and the browser profile’s blocking switch. [Browser filtering](browser.md#fox-news-admiral-filtering-n11-71)

Keep selection and preview tied to the clicked frame and document. Prefer stable selectors and show when the page offers only a temporary match. If the selection cannot support a reliable saved rule, offer **Hide once** and let the user adjust the target. Saved rules must apply only to the reviewed site and profile. If a rule no longer matches, leave the page visible. Use the existing cosmetic filtering path so hiding an element leaves network filtering and site exceptions intact.

**Acceptance.** On an ordinary page, right-click a promo card, expand the selection, preview, cancel, then hide it once and undo. Verify a one-time hide clears on reload and a saved rule survives reload and restart in the same profile. Verify that a different profile and site are unaffected, that disabling or removing the rule restores the element, and that navigation cancels a pending preview. Include nested elements, a clicked iframe and a selector that would affect multiple cards. On Fox News, check the visible result while scrolling and verify the article remains readable after hiding the Admiral wall and that Undo restores it. The demo reproduced the wall with current Ghostery lists and observed its class change between sessions. Use that changing element to check that the picker can still offer a one-time hide.

## D02-26 — Capture thumbnails for loaded inactive agent tabs

Fill the Tab Overview cards for previously unseen desktop browser tabs that an agent has loaded.
Capture the first eligible viewport in the background and retain the result through unload. Check
that the selected tab and keyboard focus stay in place. Verify several tabs, a registered unloaded
tab that is later loaded, and navigation or closure while a capture is pending.

## D02-27 — Require approval to read browsing history

Provide a built-in, read-only tool for the owning computer's browser history. An explicit human
decision must identify the requested profile or tab, query scope and time range. Apply the same
privacy boundary to Back and Forward entries in ordinary agent browser results. The human History
screen, site suggestions and privileged app APIs must not offer an alternate built-in agent route
around that decision. Verify deny, allow, off-the-record exclusion and ownership isolation.

## D02-28 — Open a shared Remote Desktop from a chat

Resolve the named computer from the current Life account's authorized device list. Open its
MeshCentral session in a private viewer tab next to the originating chat in its project. Keep
the short-lived viewer ticket inside the owner and preserve the endpoint's attended or managed
sharing mode. Cover ambiguous names, revocation, retries, placement across windows and the
iPhone and iPad viewer on real devices.

## D02-29 — Authorize managed desktop updates once from Build Mac

Let the operator approve one exact signed release and an explicit set of managed devices in the
controller. Extend the owner supervisor to run preflight, wait for idle, update in place, apply
versioned migrations and verify preservation without needing a provider turn. Keep the existing
AI update coordinator and its tools for recovery, diagnostics and unusual migrations. A fallback
must pick up the same owner job and evidence without resetting authorization or retry history.

Qualify copy-on-write recovery where the filesystem supports it, explicit cache exclusions, and a
compressed older generation that can be restored and verified. Keep the immediate rollback app
available. Validate projects, tab IDs and order, Back and Forward history, open and archived chats,
drafts, browser state and settings through restart and a failed migration. Measure disk savings and
retain two verified generations under the existing policy. Exercise Windows, Linux and macOS;
physical iPhone and iPad retain the Mac-coordinated in-place installation flow.

## D02-30 — Show a newly opened link while its page loads

Open the adjacent tab as soon as Proteus has registered it. Show a loading state while the site
responds, and let the user switch away or close it during loading. Continue using the current
Ghostery filters while an update is fetched. If the opener loses selection before a page-triggered
popup registers, keep the new tab in the background.

## Scope reconciliation before release

Carry the full requirements and acceptance cases for N27-01 through N27-05, N28-01 through N28-08, N30-01 through N30-31 and D01-01 through D01-10, including the Nov 27 implementation follow-ups. For each item, link the implementation and acceptance evidence for each required platform. Build missing behavior in Dec 2 and run outstanding checks on existing implementations. Record unmet cases at release review. [Nov 27 plan](2026-11-27-release-plan.md) · [Nov 30 combined plan](2026-11-30-release-plan.md) · [Dec 1 plan](2026-12-01-release-plan.md) · [Combined implementation audit](releases/2026-12-02/implementation.md#combined-plan-audit)

The December 3 review of ten scheduled chat runs found four manual approvals in two hourly runs, even though another recurring workflow automatically reused its saved permissions 53 times across two runs. The chat history identifies the approval choices, and the owner schedule API did not expose the underlying grant comparison. D01-04 should support explicitly reviewed variations for specific entry points and expose which saved rule was considered and which part of the request changed. Keep separate decisions for new folder access, changed executable sources or input contracts, and connector operations.

The follow-up Work Mac meeting transcript run used hosted Slack search successfully and stopped at owner-local file reads and workflow source changes. It could ask an ordinary question, but the folder-access tool rejected scheduled runs and no exact owner folder approval appeared. Let active scoped runs request exact owner folder access for a repair turn and explicitly request lasting access for the same schedule when needed for routine work. Preserve separate host-command consent. Let the registered Chats and Schedules tools reach their own scope approval gates. Test a user-approved document repair, a rerun without the temporary grant, and a separately approved source catalog refresh. Retain a distinct owner decision for any Git publication or scheduled permission changes.

- D02-15 and D02-17 cover macOS screenshot sharing and system-wide region capture. D02-16 and D02-18 carry the original IM design, New Tab discovery, threads, composer and cross-client acceptance. D02-19 covers opening the current tab in a chosen profile.
- Finish D01-04’s recurring command approvals, permission UI and diagnostics beyond the saved-folder identity fix. Verify the Mac tab-record fixes, incoming device ID and independent Internet Search provider defaults on the installed candidate.
- Reconcile Nov 30 iOS context, photos, focus, navigation, styling and status on device. Verify release exchange, controller updates, Files placement, agent controls, linked PDFs, hover and trackpad behavior on the specified surfaces. The original default-memory-vault question remains a design decision.
