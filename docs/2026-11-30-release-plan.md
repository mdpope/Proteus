# Nov 30 release plan

Nov 30 (0.2.49) includes the Dec 1 New Chat refresh item as N30-31. The operator authorized the combined build, performance checks, public desktop distribution, production web deployment and installation on all five paired desktops and both enrolled mobile devices. [Implementation and verification](releases/2026-11-30/implementation.md) · [Rollout](releases/2026-11-30/rollout.md)

All eight Nov 28 items and their acceptance criteria are carried forward below under their original IDs. Nov 27 (0.2.48) closed on Nov 29. [Nov 28 intake](2026-11-28-release-plan.md) · [Nov 27 closeout](releases/2026-11-27/closeout.md)

**First priority.** Switching browser tabs on iPad can lose an unfinished form. Verify that ordinary tabs stay live up to the configured capacity on iPad and iPhone. [N30-05](#n30-05--keep-ios-browser-tabs-and-unfinished-forms-live-when-switching)

## Performance acceptance

Profile each implemented feature on a built client with isolated data. Compare the same device, fixture and workload with the pre-change revision. Record idle CPU, memory and process counts before first use and after closing the feature. Measure the main-thread delay during repeated interactions and the renderer's response to input. Record the worst stall as well as percentiles. The existing desktop release limit is 100 ms for the longest measured main-loop delay.

For Instant Messages and Remote Desktop, measure disabled, enabled and idle, active, and disconnected states separately. Include message and attachment bursts, thread switches, viewer input, and whether capture, sockets, child processes or timers survive teardown. For mobile browser residency, measure the memory cost at the configured tab limit, confirm an unfinished form survives a switch, and verify eviction under pressure. Record the platform, build and sample duration with the results. Track unfinished features and unavailable hardware separately so a passing shell benchmark cannot stand in for them.

## N30-01 — Choose context before starting a chat in a workspace or project on iOS

In screenshot #1, New Chat on iPad shows the **Context** menu for model capacity. The desktop source picker is missing. The native form hides its existing source picker when the workspace is fixed. It also clears the restored selection during setup and omits the source IDs, agent and defaults choice from the start request. [Native New Chat](../ios/Proteus/Features/Chats/Views/ChatViews.swift) · [Source picker](../ios/Proteus/Features/Workspaces/Views/ContextViews.swift)

Match desktop project chats. Offer **Instructions, skills, agents & MCPs** when creating a chat in an iPhone or iPad project, and make the source choices reachable from the resulting chat’s details as on desktop. Start with that workspace’s defaults, let the user choose sources and the agent for this chat, and show the effective selection before sending. Keep the destination fixed when the user starts in a project.

**Acceptance.** Open New Chat from a project on iPad and iPhone. Compare its choices with desktop for the same owner and workspace. Check both workspace defaults and a custom selection. Switch tabs, reopen the draft and send it. Verify the first turn’s captured sources and agent in chat details. Check that the existing chat’s context controls work as on desktop and that the workspace defaults still apply to the next fresh chat. Also check the ordinary New Chat entry point.

## N30-02 — Use the active Proteus colors throughout Connections and device scanning

Screenshot #2 shows the iPad Add computer sheet, #3 shows its Connections list, and #6 shows Add computer on iPhone. The saved-computer list, pairing confirmation and sheets use gray surfaces alongside the green app theme. Use the current Proteus theme throughout Connections, including the controls around the **Scan pairing QR code** camera view. Read the active colors from the same palette as the rest of the app so a theme change reaches these screens too. [Theme conventions](feature-navigation.md)

**Acceptance.** On iPhone and iPad, open Connections, Add computer and the QR scanner, then cancel back to the list. Compare backgrounds, cards, text, dividers, buttons and status indicators with adjacent app screens. Repeat after changing the theme and overriding its colors. Keep the camera preview legible and the pairing status and disabled controls distinguishable.

## N30-03 — Open the photo the user selected

Tapping an attachment in a new chat can open the first photo regardless of which photo was tapped. The photos in this report all arrived with the display name `Photo.png`. Open each preview at the tapped attachment’s ID and use the displayed order for previous and next.

**Acceptance.** Attach three visually distinct photos with the same filename. Open the last and then the middle photo, closing the viewer between taps. Check the image itself on first display, step to its neighbors and reopen a different photo. Repeat from the sent message so both the draft and conversation can be reviewed in order.

## N30-04 — Show photo thumbnails in Selected files and remove only with ×

Use the existing chat composer’s photo previews in New Chat. Tapping a thumbnail, filename or file row opens the preview. Give the **×** its own target that removes just that attachment from the draft.

**Acceptance.** On iPhone and iPad, attach several photos. Tap the thumbnail, name and row, dismiss the preview, and check that the same photos remain in the same order. Include a pointer click on iPad. Tap the middle photo’s **×** and verify that only that photo disappears. Send the draft and verify the remaining photos and their order.

## N30-05 — Keep iOS browser tabs and unfinished forms live when switching

On iPad, switching to another browser tab repeatedly leaves the previous page unloaded. Returning to the same URL can lose text already entered in a form. Honor **Ordinary tabs kept loaded**, which defaults to seven on iOS. Keep the actual pages alive across foreground switches within that setting on iPad and iPhone, up to what the device can sustain.

The native browser keeps a WebKit view per tab ID. It also has separate paths for pruning older pages, trimming background views, handling memory warnings or a terminated WebKit process, and applying navigation from the owning computer. Trace which path discards or reloads the page on a foreground switch. [Browser state](../ios/Proteus/Services/State/SharedAppStore.swift) · [Browser view](../ios/Proteus/Features/Browser/Views/TeamToolsView.swift)

**Acceptance.** On a physical iPad, type into an unsubmitted form and switch A → B → A. Repeat with seven ordinary tabs at the default setting, including project browser tabs. Check the typed text, selected options, scroll position and a page-load counter. Returning to a retained page must keep the same live document without a new load. Repeat on iPhone and with a different configured limit. Check actual backgrounding and memory pressure separately, and record the supported tab count on a device that reclaims pages early.

## N30-06 — Keep focus in the iPad project chat message box

In screenshot #1’s project New Chat, tapping or clicking the message box can make it flash without leaving a usable insertion point. Check the prompt editor’s focus handling as the surrounding form and its context or model controls update. [Native prompt editor](../ios/Proteus/Features/Chats/Views/NativeGrowingReplyEditor.swift)

**Acceptance.** Open a project New Chat on iPad and tap the message box once. Type, move the caret and continue typing through a background refresh. Repeat with a pointer and hardware keyboard, then after using the context picker. The caret stays where the user placed it, the first keystroke registers, and the box and keyboard stay steady. Check iPhone and an existing project chat using the same editor.

## N30-07 — Use Home-style headings on iPhone feature lists

Screenshots #4 and #5 show an empty tab-shaped highlight, Tab overview and a generic tab **+** above Chats. Give the Chats list a plain **Chats** heading and the same sidebar button as Home. Check Internet Searches, Schedules, Workspaces and the other top-level feature lists for the same phantom tab. Use the Home pattern wherever the screen is a single feature page. Keep navigation for actual resource tabs within their containers.

On the Workspaces list, show one **+** that opens **New workspace**. Match the Workspaces sidebar button to Home and check the corresponding buttons on the other feature pages for the same icon, size, placement and tap behavior. [Native feature headers](../ios/Proteus/Shared/Design/NativePhonePreview.swift) · [Workspace list](../ios/Proteus/Features/Workspaces/Views/ContextViews.swift)

**Acceptance.** Starting at Home on iPhone, open each named list, scroll it and return through the sidebar. Verify the visible feature name and consistent sidebar control. A single-page list has no tab-shaped selection, tab overview or generic new-tab action. On Workspaces, tap **+**, verify **New workspace** opens, and cancel without adding a tab. Check a real multi-tab project as a control and compare iPad where it shares these components.

## N30-08 — Correct stale Working statuses on iPhone

Screenshots #4 and #5 also show older chats marked **Working** after processing has stopped. Reconcile each chat card with current execution state on its owning computer. Use the same result for the badge, spinner, active runtime and membership in **Active & needs attention**. When only cached history is available, identify its status as last known. [Native Chats list and cards](../ios/Proteus/Shared/Navigation/NativeShell.swift)

**Acceptance.** Compare the iPhone list with the owner for a genuinely running chat, a finished chat with a cached running record, and a chat awaiting input. Repeat after iPhone background/foreground and owner disconnect/reconnect. A confirmed ongoing turn stays active even if it is old. A stopped turn’s timer stops, the false Working badge clears, and its grouping reflects the owner’s result. Verify the same outcome in the row and card views.

## N30-09 — Put Agents in the chat header before the run status

In screenshot #10 on iPad, **Agents 1** takes up a row beneath the chat header. Move the existing agent-count control into the header, immediately before **Running** or the current run status. Keep its action for opening the agents list. [Native chat header](../ios/Proteus/Features/Chats/Views/ChatViews.swift)

**Acceptance.** With a subagent active, verify that **Agents 1** and **Running** appear in that order on the header line and the transcript begins without the extra Agents row. Open the agent and return to the parent chat. Check a narrow header, a status change and a chat without subagents.

## N30-10 — Show the usual Google experience in the iOS browser

Opening google.com on iOS shows a basic layout. Proteus uses Apple’s embedded web view with the default WebKit browser identity and content mode. Its Google address-bar search constructs a regular search URL with the query. Google may serve a different version to an embedded browser. The trigger on the reported device still needs verification. [Native browser configuration and search URLs](../ios/Proteus/Services/State/SharedAppStore.swift)

**Acceptance.** Compare the Google home page and the results for the same search in Proteus and Safari on the same iPhone and iPad under comparable sign-in, language and display settings. Record the final URL, user agent, effective content mode and whether the page’s scripts and resources load. Isolate what triggers the basic layout, then verify the usual device-appropriate Google interface through both direct navigation and an address-bar search.

## N30-11 — Theme the chat controls and guide iPhone users through model choices

On iPad and iPhone, make the **Provider**, **Model**, **Level**, **Context** and **Speed** controls follow the active chat theme in both New Chat and existing conversations. Use the composer’s colors for the controls at rest and the app’s menu colors for the open picker, including text, selection marks and focus. The Nov 27 composer follow-up already changed parts of this picker, and its deployment was held. [Native composer picker](../ios/Proteus/Features/Chats/Views/ToolActivityView.swift) · [Nov 27 composer status](releases/2026-11-27/implementation.md)

On iPhone, open a fresh New Chat with **Provider** already expanded. Selecting a provider opens **Model**, including when the user taps the currently selected provider. After the model choice, expand and focus **Level** if it is supported and unset. Keep a valid saved level and advance to **Context**, then **Speed**, for each choice the selected model offers. Keep the pop-up open between steps. In an existing chat, choosing a model in the pop-up follows the same sequence for its available turn options. Reopening a draft preserves the user’s choices.

Use the executing computer’s provider and model catalog. When model context size or speed has no selectable options, omit that field from the pop-up, compact summary and provider details. This includes a fixed context window, “capacity not reported” and a default-only speed. After the last applicable choice, let the user type in the message box. Workspace source selection is covered by N30-01.

**Acceptance.** On iPhone, use one model with selectable Level, Context and Speed and one with neither Context nor Speed. Verify the starting menu and focus order, including a model with Level already set. Changing providers or models must recompute the remaining choices. With an unsupported field, check that its label and fallback message are both absent. On both iPhone and iPad, compare the controls and open menus in New Chat and an existing chat with the surrounding composer in light, dark and customized themes. Verify the next turn receives the chosen supported values.

## N30-12 — Resolve recurring Claude sign-outs

The Nov 15–16 report concerned Claude Code repeatedly losing its sign-in on macOS. Nov 22 added an optional macOS Keychain setup token for Proteus while Terminal keeps its usual Claude Code login. Synthetic authentication checks passed. Nov 27 (0.2.48) still listed the live sign-in pilot as open. The cause of the recurring drops and a lasting fix remain unverified. [Nov 22 trial](2026-11-22-release-plan.md#n22-22--try-a-separate-setup-token-for-claude-on-macos) · [Nov 27 rollout](releases/2026-11-27/rollout.md)

The sign-in panel rebuilt its disclosure on each status poll, which closed it and lost keyboard focus. In the follow-up source, **Sign in to Claude** launches an interactive login and the optional token controls stay in place through status and model refreshes. Desktop tests exercised the button, browser handoff, retry, cancel and stable disclosure with synthetic state. The staged Nov 30 packages predate this correction. [Claude provider behavior](providers.md#claude-code)

On the affected computer, compare the actual Claude CLI sign-in status with an authenticated Proteus turn when the problem occurs. Check whether the same CLI and credential profile are in use before and after restart. Overlapping Terminal and Proteus sessions refreshing the same login is one hypothesis. Also distinguish a model-list or usage-limit lookup failure from an expired session. Record the outcome and timing without collecting credential values.

**Acceptance.** Verify the normal login through overlapping Proteus and Terminal turns, a credential refresh or idle interval that previously triggered the problem, and a Proteus restart. Confirm that a later turn and the original Terminal session both work without another sign-in. Exercise the optional setup-token mode separately on an opted-in Mac and record its result independently. Close the recurring sign-out report once the affected workflow has passed across the recurrence interval.

## N30-13 — Offer Workspace files throughout iPhone and iPad navigation

The iOS workspace overview already opens the native file browser, and the main New Tab page offers **Workspace files**. Desktop also offers Files alongside Scratch and Reminders inside workspaces, projects and other containers. Make Files reachable from every corresponding iOS entry point, using the computer and workspace that own the files. The **+** on the Workspaces list continues to create a workspace under N30-07. [Desktop resource menu](../public/shared/navigation/add-tab-menu.js) · [iOS workspace navigation](../ios/Proteus/Features/Workspaces/Views/ContextViews.swift) · [Navigation conventions](feature-navigation.md#default-integration-contract-for-new-tab-types-and-feature-areas)

**Acceptance.** Compare the desktop workspace, project, chat and feature menus with iPhone and iPad on the same owner. Wherever desktop offers Files, open it on each device, browse an authorized folder and open a document. Switch away and return. Verify the computer, containing workspace or project, selected folder and document, and the owner's existing view or edit access. Include a project on a paired computer.

## N30-14 — Complete a controller-to-builder release exchange without GitHub

Nov 27 added paired transfer in both directions. The controller can send source pinned to a Git commit, and the builder can return native packages, publisher payloads and reviewed source changes. A source pack and a 349 MB archive passed on a single computer, and the binary relay was deployed. The release closed with the physical two-computer transfer still open. [Transfer procedure](release-process.md#transfer-frozen-source-and-return-native-artifacts) · [Rollout evidence](releases/2026-11-27/rollout.md)

**Reuse release storage across chats.** Use each controller’s and builder’s existing private application-data area on macOS, Windows and Linux. Have the owner pack the authorized source, pin build outputs, prepare tickets, activate verified source and export verified packages into managed job directories. Reuse the saved location and release-storage permission across authorized build and upgrade chats, including local and remote starts and restarts. Bind each operation to its computer, release, role and, for transfers, the named pairing and artifact pin. Give the chat the operation and receipt. Keep any direct source-editing grant confined to the editable checkout. Include the storage instructions in the built-in guidance these chats receive. [Standing instructions and platform paths](release-process.md#release-storage-for-build-and-upgrade-chats) · [Current coordinator permissions](../src/services/updates/update-permissions.js)

Validate storage as the OS account that runs Proteus. Use the default automatically when writable, private and large enough. If a particular builder needs a different local volume, let its operator choose and authorize one dedicated private directory once, check it and save the binding on that computer. Report a revoked grant, an inaccessible directory or an OS policy denial with the affected path and operation.

**Acceptance.** Use two physical computers with the **Transfer release packages** grant for their pairing. Send a real source pack, verify and activate its pinned commit, build from that checkout, and return the resulting native package and publisher payload over the same pairing. Use a clean build context without GitHub credentials or a GitHub connection for source or artifact handoff. Verify byte counts and SHA-256 at the receiving end in both directions. Record which transport each designated builder supports and any remaining bootstrap step for an older installation.

Repeat the storage steps from fresh build and upgrade chats after restarting the owner. Verify routine file operations use the saved location without a folder picker, a new chat folder grant or an OS consent prompt. Exercise the default on each designated desktop platform and check revocation on a test pairing. Record file-access prompts separately from approval to build, sign, publish or install the release.

## N30-15 — Approve a desktop upgrade once on the controller and resolve blockers there

The controller can start and follow a signed update for a named computer. With **Review signed update conflicts** enabled on a compatible target, the original controller can present **Preserve both**, **Keep saved history** or **Defer update** for a specific tab. Nov 27 verified history preservation across a packaged restart. The reported upgrade on an older installation used its local notification, and a full conflict decision from a paired update chat through restart is still open. The updater reports active work that is holding a restart. The rollout did not establish that a hung chat or shell can always be cleared from the command computer. [Controller workflow](release-process.md#push-and-observe-from-the-command-center) · [Tab decisions](desktop-updates.md#nov-27--browser-history-decisions-from-the-controlling-chat) · [Reported upgrade](2026-11-27-release-plan.md)

**Acceptance.** With the required pairing grants in place, approve one signed release for the chosen targets on the command computer. On an idle target, carry that approval through preflight, install, restart and verification. Record the prompts on both computers. On a test target, exercise a hung chat, a shell command that holds restart, and competing tab histories. Show the exact computer and affected work in the controlling chat. Let the user wait, explicitly stop the named chat or interrupt the named command, or choose the reviewed tab outcome there. Recheck whether the blocker still exists before acting. Verify that stopping one blocker leaves unrelated work running and that deferring keeps the staged job available. Resume the same job after resolution and verify the installed version, expected histories and original update-chat continuation.

## N30-16 — Give chat agents access to every Proteus setting and action

Inventory every Proteus setting, resource and operation across the owner services and the desktop, web, iPhone and iPad interfaces. Match each to the tools an ordinary chat agent can actually discover and call. Include account and Engine Room settings, device preferences, workspace and project configuration, provider and chat controls, tabs, files, terminals, schedules, integrations, Life and Team Tools. Include read-only information such as usage, logs and live status. Implement the missing reads and actions and apply the same requirement to every new feature. [Standing product requirement](decisions.md#2026-11-29--chat-access-to-every-proteus-setting-and-action) · [Engine Room sections](../public/features/settings/engine-room.js)

For each option, expose the current value, available choices or limits, and where the value comes from when inherited. Offer the app's set, clear and restore-default actions wherever they apply. For each resource, identify the account, computer, device, workspace or project that owns it and expose its supported operations. Reuse the owner's permissions and saved grants. Let the user approve additional access in the chat and let the agent read back the actual result.

| App control | Existing chat capability | Confirmed gap |
| --- | --- | --- |
| Ordinary tabs kept loaded | Agents can load, unload and persist individual tabs. | The device's limit needs a direct read and change action. [Desktop preference](../public/features/browser/browser-preferences.js) · [iOS preference](../ios/Proteus/Features/EngineRoom/Views/EngineRoomView.swift) |
| Create paused schedule | Agents can inspect and edit an existing schedule and start a test run. | The app offers creation of a paused schedule. The schedule tool needs that action. [Schedule UI](../public/app.js) · [Schedule tools](../src/services/scheduling/schedule-control-tools.js) |
| Update coordinator defaults | Agents can select a release and start an update with the target's saved defaults. | Agents need to inspect and change the provider and model defaults themselves for the chosen computer. [Coordinator preferences](../public/features/settings/update-coordinator-preferences.js) |
| Sharing with a connected computer | Connections offers individual switches for workspace files, Scratchpad, live browsers, chat documents, terminals, release packages and update review. | A chat needs to read the effective grants and request that the user turn a specific one on or off for a named pairing. [Connections controls](../public/services/remote/remote.js) |

**Acceptance.** Record the owning service, required permissions, registered chat operations and verification for every inventory entry. Check tool discovery for each supported chat provider with the same grants. Verify each operation from a chat and confirm the result on the correct owner. Apply these checks when a feature adds a setting or action. Include the workspace and project operations in N28-02 and N28-03 and the controller decisions in N30-15.

- From an iPad chat running on a paired computer, read that iPad's loaded-tab limit, set it to seven and verify it on the iPad. Change it in the iPad interface and read the new value from chat. Check that the computer's own preference retains its value.
- Create a paused schedule from chat, verify its identity and state in the app, and read a subsequent app edit from chat. Retrying an interrupted creation must resolve to one schedule.
- Exercise read-only, authorized write, denied and revoked access. Verify that a protected change reaches the user for a decision and that the agent can continue after approval. Keep outstanding operations visible as gaps until their chat workflow passes.
- From a chat, request enabling and disabling a sharing feature. The approval names the computer doing the sharing, the receiving device, the capability, the current and proposed values, and the duration where applicable. The authorized human can approve or decline from a trusted Proteus surface, and the sharing computer enforces the decision. Show the effective result from that computer. An agent cannot approve its own request. Test denial, expiry, a concurrent manual change, a retry, and revocation during use. The user can stop sharing directly at any time. Apply the same rule to future remote support, with separate choices for screen viewing, input and unattended access.

## N30-17 — Restore the last project and tab when returning to an iPad workspace tab

On iPad, open a tab inside a project, switch to another top-level tab, then tap the original workspace tab. The app shows the workspace’s Projects list. The tab handler calls the same function as an explicit workspace-name tap in the sidebar. That function saves the previous project, clears the current selection and selects Projects. The Nov 27 UI test taps an already active workspace tab and expects Projects. It does not exercise returning from a different tab. [iPad tab handler](../ios/Proteus/Shared/Navigation/NativeShell.swift) · [Workspace selection](../ios/Proteus/Features/Workspaces/Views/ContextViews.swift) · [Existing navigation test](../ios/ProteusUITests/RemoteUITests.swift)

Match desktop when returning to an open workspace tab. Restore the last selected project and its exact chat, browser, document or other tab for that workspace on its owning computer. If the user last viewed the project home or a workspace page, return to that view. Keep the sidebar workspace name as an explicit way to open Projects. [Desktop workspace behavior](workspaces.md#october-22--return-to-the-remembered-workspace-page)

**Acceptance.** On iPad, leave workspace A on a project chat with a draft and workspace B on a project browser tab. Switch A → B → A → B using the top tab strip, then visit Engine Room and return. Verify the same project and tab in each workspace on the first tap. Explicitly open Projects, switch away and verify that returning now shows Projects. Repeat after the last child tab has been closed or hidden and verify the nearest available view in that workspace opens without recreating the child.

## N30-18 — Select the primary workspace folder in new Files tabs

Desktop and web already select the first available folder in a fresh Files view, normally the workspace’s primary folder. On iPhone and iPad a fresh view can instead restore the last folder visited in that workspace. Each platform’s folder picker lists the workspace’s configured folders and disables unavailable entries. [Desktop and web picker](../public/features/workspaces/file-browser.js) · [iPhone and iPad picker](../ios/Proteus/Features/Workspaces/Views/NativeFileBrowser.swift)

On desktop, web, iPhone and iPad, select the workspace’s current primary folder when opening a new **Workspace files** tab from the workspace or any project inside it. Use the existing folder setting on the owning computer. If the primary folder is unavailable, select the first available folder in the picker, or show the empty state when none is available. Returning to an open tab keeps its current directory. Explicit file and folder links open their targets. [iOS entry points](#n30-13--offer-workspace-files-throughout-iphone-and-ipad-navigation)

**Acceptance.** In a workspace with two folders, open a fresh Files tab from the workspace and from a project. Verify that both start in the primary folder and the picker offers the other folder. Select the other folder, browse into a subfolder, switch tabs and return to the same location. Close Files and reopen it to verify the primary folder is selected again. Change the workspace’s primary folder and repeat on desktop, web, iPhone and iPad, including a paired desktop viewing the owning computer’s workspace.

## N30-19 — Load reminders on scroll and choose the sort direction

Desktop, web, iPhone and iPad currently show 100 reminders per page with **Previous** and **Next**. A fresh list sorts by **Due date** ascending, with undated reminders last. **Date added** also sorts ascending (oldest first). **Title** and **List** sort alphabetically by title and list name respectively. [Desktop and web controls](../public/features/tools/life-reminders.js) · [iOS controls](../ios/Proteus/Features/Life/Views/LifeRemindersView.swift) · [Service ordering](../web/app/Services/LifeReminders.php)

Load the next batch automatically when the user reaches the bottom of a reminder list. Append it in place and preserve the scroll position and any open draft. Replace the page buttons and page count throughout Reminders, including workspace and project views. Changing the list, filter, sort field or direction starts a fresh result. Apply the chosen order to all matching reminders before loading the first batch, including when combining status filters or reading cached reminders.

Keep **Due date** as the initial sort field. Let the user choose **Ascending** or **Descending** for each field. When switching fields, use the defaults below. Remove **List** from the **All Items** sort menu and keep the existing list filter. A saved All Items view previously sorted by List falls back to Due date ascending. Expose sort direction in reminder queries from authorized chats as well. [Agent controls](#n30-16--give-chat-agents-access-to-every-proteus-setting-and-action)

| Sort field | Default direction | Order |
| --- | --- | --- |
| Due date | Ascending | Most overdue first, then upcoming from soonest to latest. Undated reminders stay last in either direction. |
| Date added | Descending | Newest creation time first. |
| Title | Ascending | A to Z. |

**Acceptance.** Use more than 200 reminders across two lists, including date-only, timed and undated reminders and equal sort values at batch boundaries. Scroll through the final item and back on all four clients. Verify every matching reminder appears once in the chosen order. Reverse each field, then switch fields and verify the new default. Change filters while a batch is loading and check that only the new results appear. Repeat with cached data and combined status filters.

## N30-20 — Close a desktop browser tab after its page disappears

A user confirmed that a tab labeled **New Tab** could not be closed in a project on Mac. Its window still listed the copied tab ID as unloaded, with no title or URL. The available record identifies its Mac window and project. It has no field identifying the device that opened it.

An isolated test on macOS with Electron 44.11.5 closed a disposable page while its view remained registered. Selecting the tab left it unloaded. Both attempts to close it recorded the project tab as closed or already closed, then failed while checking the missing page. The window still listed the tab. A normally unloaded tab closed successfully, and its neighbor stayed open. The renderer supplies the **New tab** label when a registered page has no title. [Native close, reload and state](../desktop/browser/browser.cjs) · [Project close](../desktop/browser/logical-close.js) · [Tab strip](../public/app.js)

Make Close finish removing the window entry when its page has already disappeared, including after a previous close reached the project. Keep project close revision checks and preserve retry behavior. Resolve the ID from **Copy tab ID** to its window and saved project identity when the user or an authorized chat inspects it. If a page disappears while its project tab is still open, retain any saved URL and history for recovery.

**Acceptance.** In a second Mac window, close a project tab after its native page disappears. Verify the tab leaves the strip, resource inventory and project, stays closed after sync and restart, and a repeat close succeeds harmlessly. Repeat with a tab opened on iPhone and mirrored to Mac, a normal unloaded tab, and a project whose owner rejects the close. Check that the neighboring tab and its unfinished form survive.

<a id="n30-21--evaluate-remote-support-inside-proteus"></a>

## N30-21 — Integrate MeshCentral Remote Desktop with Proteus

MeshCentral is the selected engine. Proteus owns the branded computer list, settings, invitations, session notifications and viewer tabs. Review the interactive design before product implementation. [Design demo](design/2026-11-30/remote-desktop.html) · [Comparison and upstream sources](2026-11-30-remote-support-options.md)

**Hosting and sign-in.** Run MeshCentral as an independent service alongside the Proteus relay. The proposed hosted address is `https://meshcentral.proteus.example`, alongside `relay.proteus.example`. Store the full MeshCentral service URL separately from the Life server URL in deployment configuration. A self-hoster can use any trusted HTTPS host or subdomain. On rollout, supply the hosted value to clients of our Life deployment when the setting is empty. Preserve explicit values. Bind each enrolled endpoint to its Life deployment, account and device identity. One account can enroll multiple computers. Sign-in makes the feature available. The device owner enables incoming support.

**Sharing.** The owner can turn Remote Desktop off or choose **Ask each time** or **Managed computer**. Invite a specific email address to **request a support session** or **manage remotely**. A matching verified Life account receives an actionable notification and must accept. Bind the grant to that account and device. Ordinary users enter an address or use an admin invitation. Only the Life deployment administrator can browse the full user directory. Sending an invitation gives a uniform acknowledgement regardless of account existence. A technician can also request one session or ongoing management by known address or invitation. The owner chooses the computer, sees the technician and requested rights, and can decline, allow once or approve management. Show pending invitations, accepted people and their rights in the desktop app. Stop ends the session. Revoke removes the named grant and terminates its live access. Keep clipboard, files, terminal and elevation independently permissioned.

**Chats.** Apply the same computer mode and named technician grant to authorized chat agents. For attended access, identify the technician and acting chat in the session approval. An accepted management grant on a managed computer allows that technician’s authorized chat to operate it without another endpoint prompt. A request-only grantee still needs session consent. A remote chat can propose enabling, disabling or changing sharing. The authorized owner can approve the exact device, person and change in Life or in chat, including a chat opened from another computer. Apply the decision through the owner service and report its acknowledgement. Give the owner a visible session indicator and Stop control. Opening a tab, moving it or accepting ordinary chat pairing conveys no device rights. [Agent settings and approvals](#n30-16--give-chat-agents-access-to-every-proteus-setting-and-action)

**Navigation.** Add **Remote Desktop** to the sidebar. Pin **Computers** and **Configuration** in its secondary strip. Other resource types and individual sessions share that strip. Offer **New tab → Remote Desktop** at app, feature, workspace and project level. Show **Managed computers**, **Ask each time**, online status, requests and a link to configuration. Connect or double-click to turn the picker into the viewer in place. A request from Support chat to open Linux laptop opens or focuses a viewer beside that chat in its project. Switching tabs keeps the session and releases input capture. **Fill window** hides the Proteus chrome, with a visible exit and Escape. Closing the viewer ends that session. Reopening checks current rights. [Shared tab conventions](feature-navigation.md)

**Endpoint and upgrade.** Bundle a signed, separately updatable support companion. Start it with Proteus when Remote Desktop is enabled and Life enrollment is valid. Show actual service status and **Start**, **Stop** and **Restart** in Proteus system tray settings. An explicit tray **Quit Proteus** stops both processes. During a Proteus upgrade, update the enabled support service first when needed, verify its running version and reachability, then leave it available through the app shutdown. If the support update fails, restore the working service and keep Proteus running. If the app update fails, an already authorized technician can reconnect for recovery. Respect an owner's opt-out or explicit stop during upgrade. Keep recovery independent of the main app executable and its rollback. OS installation, screen-recording and accessibility permissions still apply.

**Upstream compatibility.** Start with pinned upstream releases, the embedded device-desktop view and a version-tested Proteus adapter. Keep machine management, branding and chat controls in Proteus. Preserve licenses and notices and restrict the native administration console to service operators. MeshCentral already offers per-device grants. Life advertises OAuth endpoints today and needs a compatible identity provider or scoped server integration for single sign-on. The documented embed supplies the human viewer. Test the Proteus adapter for chat-scoped screen observation and input against each adopted upstream version. Keep account credentials and live session secrets out of saved tabs. [Embedded viewer](https://docs.meshcentral.com/meshcentral/#embedding-options) · [Device rights](https://github.com/Ylianst/MeshCentral/blob/master/meshctrl.js) · [MeshCentral OIDC](https://docs.meshcentral.com/meshcentral/openidConnectStrategy/) · [Life endpoints](../web/app/Http/Controllers/NativeClientController.php)

MeshCentral can automatically update connected agents. Coordinate that policy with the signed Proteus companion updater on the dedicated service so one tested release controls each endpoint upgrade. Verify that an upstream update respects tray Quit, the user's opt-out and the last working recovery version. [Upstream update configuration](https://github.com/Ylianst/MeshCentral/blob/master/meshcentral-config-schema.json)

**Acceptance before rollout**

- Use two Life accounts and physical Windows and Mac targets. Verify exact-email invitation acceptance, request-only and management rights, denial, expiry, one-time access, revocation during a live session, and owner-confirmed changes from a remote chat. Check that an unrelated user cannot discover a device or reuse a revoked session.
- Open a viewer in the app strip, Remote Desktop, a workspace and a project chat. Exercise switching, fill/exit and closing in desktop, web and iPad. Verify independent Life and MeshCentral domains on WebKit, including sign-in with normal privacy settings. Force the relay path between two networks.
- Test tray Start, Stop, Restart and Quit. Fail the companion update before app shutdown, then fail the app upgrade after the companion is healthy. Verify actual recovery access from a second machine and honor disabled sharing throughout. Test iPhone/iPad as viewers, physical GNOME and KDE Wayland targets, Android screen viewing and input separately, and user-started iOS screen sharing. Deployment remains on hold.

## N30-22 — Restore access to America First sign-in on Mac

On Nov 30, America First’s public banking page loaded in Proteus on macOS. Before showing the **User ID** field, the bank returned HTTP 403 to three automatic sign-in requests and displayed “The authentication service is currently unavailable.” A fresh Electron 44.11.5 session with no Proteus extensions or content blocker produced the same error and blocked zero requests locally. Safari on the same Mac displayed **User ID** and **Login**. The bank lists Safari in its browser FAQ. The 403 responses did not identify the exact compatibility issue. [Public sign-in](https://secure.americafirst.com/#/) · [America First browser FAQ](https://www.americafirst.com/about/help/faq/faq.html)

Two tests with disposable Mac profiles checked user-agent switching against a local page. Both **Default** and **Request desktop site** sent a Chrome version in the HTTP user-agent string. Desktop mode removed the Proteus and Electron names, and the page’s separate browser-brand list reported Chromium. Switching back to Default restored the original string, but the brand list became empty and stayed empty after a reload. A fresh tab on the same site reported Chromium again. The bank’s 403 also occurred before any mode switch. Whether the bank uses the user-agent string in that decision remains unknown. [Site mode handling](../desktop/browser/browser.cjs)

Restore the engine’s original browser-brand metadata when returning to Default. Check whether a supported change to the embedded browser lets the sign-in form load with normal protections enabled. Also make the existing **Open Link in [browser]** action available from the already-open banking tab, where the user has no working sign-in link to click. On an explicit request, open the bank’s public entry URL in the chosen system browser with its own session. [Existing desktop link action](../desktop/browser/browser-actions.cjs)

**Acceptance.** At a local test page, switch from Default to Desktop and back. Compare the HTTP user-agent string and the page’s `navigator.userAgentData.brands` with a fresh Default tab, both immediately and after reload. For the bank, open the public entry on the same Mac in a fresh Proteus profile, an existing profile, Safari and genuine Google Chrome when available. Record whether each displays the User ID field. Verify the external action opens the public entry once, including when Proteus handles system links, and keeps the original project tab available. Use the local test page to verify that credentials, session data and callback parameters stay out of the handoff. Record in-app compatibility and the external workaround separately. The live check ends when the form appears.

## N30-23 — Highlight clickable app buttons on hover

The browser toolbar shows which button is under the pointer. The app and project tab strips in the screenshot lack that feedback on controls such as **Tab overview** and **Add tab** (+). The window styles give these controls a transparent background. Some Add tab controls use a `<summary>` menu trigger, which the palette’s general button hover rule misses. [Window styles](../public/desktop-preview.css) · [Palette hover rule](../public/palette.css)

Use the browser toolbar’s theme hover color across enabled app buttons and equivalent menu triggers that lack a visible hover state. The desktop and web renderer already exposes this color as `--proteus-control-hover`. Highlight the full clickable area, including the space around an icon. Keep a pressed toggle or selected tab recognizable while hovered. Disabled controls and empty toolbar space should stay at their resting appearance.

**Acceptance.** Move the pointer between **Tab overview** and **Add tab** on both strips, the project **Follow** button when enabled, and a browser toolbar button. Verify that the highlight follows only the current target and clears on exit. Repeat on a feature strip and on representative icon and text buttons elsewhere in the app. Check light, dark and a custom hover color, visible keyboard focus, independent tab-title and close targets, and stable button and strip dimensions. Check desktop and web with a mouse and iPad with a trackpad. [Shared navigation conventions](feature-navigation.md#tab-strips)

## N30-24 — Pause before a two-finger swipe changes tabs or browser history

The previous desktop gesture acted after 150 ms without wheel input. A quick lift at the edge of a remote screen could therefore navigate or close a tab. Operator approved the pause-and-lift demo and selected a **100 ms** default. The source implementation covers desktop app tabs and embedded pages. [Shared gesture recognizer](../desktop/windows/tab-swipe-preload.cjs)

**Engine Room → Application → Navigation** accepts a whole number from **50 to 400 ms**. The saved value applies to open windows and tabs. A permitted chat can read or change it with `proteus_navigation`. [Setting and agent tool](../src/services/settings/navigation.js)

At a horizontal scroll edge, travel 140 pixels, hold still until the cue says **Lift**, then lift to navigate once. A quick lift, reversal, focus or tab change cancels the gesture. On Windows, Linux, or a connection such as Remote Desktop or Deskflow that supplies only horizontal wheel events, pause until the cue says **Nudge**, then move a little farther in the same direction. Enter is an optional alternative. The common recognizer accepts pixel, line and page wheel deltas. Browser history has priority over closing or reopening a tab. [Mac trackpad demo](design/2026-11-30/Swipe%20Pause.command) · [Interactive browser demo](design/2026-11-30/swipe-pause.html)

**Release status.** The gesture is implemented in source and included in the Nov 30 build scope. The isolated Electron preview exercised the setting, both history directions, closes and restores, Mac-format lift messages and scrolling without contact data. Hardware acceptance is pending on Mac, Windows and Linux and through Remote Desktop and Deskflow. Check equivalent two-finger input on web and iPad with a trackpad during all-platform acceptance.

**Validation.** The Node suite passed 2,050 tests with four skipped. Static checks, a syntax check of the Mac contact observer and the dedicated desktop gesture test passed. The older combined browser test stopped in its separate synthetic chat setup with “Run not found.” Its gesture scenarios ran independently in the disposable desktop preview. [Gesture tests](../test/tab-swipe.test.js) · [Desktop acceptance](../test/tab-swipe-ui.mjs)

## N30-25 — Keep expired notifications in history and stop banner replay

Work Mac showed old Slack messages with **Open website** and **Mark read**. The desktop announcement code skips notifications in its first snapshot, then treats any unfamiliar unread ID as eligible for a banner. A local synthetic test initialized with an empty list and introduced a three-day-old unread website notification on the next refresh. It produced the two buttons in the screenshot. The toast queue times out from when the renderer queues an item. The website adapter also stamps a notification when Proteus receives it, which can obscure the original time of a delayed site event. The exact route of the Work Mac message is unverified. [Announcement logic](../public/features/chats/attention.js) · [Toast queue](../public/shared/ui/toast.js) · [Website event storage](../src/services/telemetry/activity.js)

Only deliver a transient banner or system alert while its original event is fresh and actionable. Preserve the original event time or expiry where available. Treat startup, wake, reconnect, history sync and read-state refresh as history updates. Recheck eligibility before showing a queued banner and retain older unread records on the Notifications page. Reuse the existing five-minute freshness ceiling for routine notifications as a starting point and honor any earlier expiry, read or resolution time. A pending approval can remain actionable in its owning view.

A second local fixture combined 1,000 prior-day notifications with five other attention items. The renderer remembers only 1,000 IDs. Each of two successive refreshes submitted five old notifications for banners even though nothing had changed.

**Acceptance.** Replay yesterday’s unread history after an initial empty snapshot, resume after sleep, reconnect a paired computer and open a second window. Include more than 1,000 attention items. Verify zero stale banners or OS alerts, continued history access, and one alert for a genuinely new eligible event. Test read or expired items already in the queue and a site that supplies an original timestamp. Queued for implementation.

## N30-26 — Open notifications in a right-side overlay on desktop and web

Place one **Notifications** button only in the app’s top navigation bar, immediately to the left of the app-level **Tab overview** button. It opens a right-aligned panel over the current tab with recent notifications, their applicable actions and an accessible **×** to clear each item. Clearing dismisses the item from the panel and retains its history on the Notifications page. Use the existing notification actions and route them to the originating resource, tab and computer. [Desktop notification actions](../public/features/chats/attention.js) · [Web notification actions](../web/resources/js/remote.js)

Clicking back into Proteus dismisses the panel, including a click in an embedded website. Support Escape and keyboard focus return. Preserve the active tab, its dimensions, scroll position and drafts while the panel is open. Opening the panel leaves items available until individually handled. Scope this new control to desktop and web.

**Acceptance.** On desktop and web, visit a workspace, a project and a feature with its own tab strip. Verify one Notifications button immediately left of Tab overview in the app’s top bar and zero Notifications buttons in each secondary bar. Open and dismiss the overlay over a chat with an unsent draft, an embedded browser form and a full-width web tab. Verify that content stays in place, the first outside click dismisses, each action targets the right item, and clearing one item survives refresh. Queued for implementation.

## N30-27 — Add Life Instant Messages across desktop, web and iOS

Enable **Instant Messages** in Life settings to reveal a dedicated sidebar feature, its pinned inbox, and an IM choice in every new-tab menu. Keep individual conversations, private groups and **Message yourself** open independently in app, feature, workspace or project tabs. Accept friends by email invitation and change availability in place through a popup menu. Engine Room reflects the same setting. A fresh message can alert each enabled device with a distinct sound where the OS permits. **Open message** opens the sidebar inbox at the original message or thread. [Interactive layout preview](design/2026-11-30/instant-messages.html)

Use Chats’ bubbles and send button in both conversations and threads, honoring the current Proteus theme and color overrides. Each composer formats text, inline code and fenced code directly where the user is typing. Choosing inline code or a code block immediately shows its dark background, even at an empty caret. Two Shift+Enters at the end of a code block return to prose. The **Source** toolbar icon toggles the same editable box between live formatting and raw Markdown, preserving the draft, selection, undo history and attachments. Include formatting buttons, emoji and GIPHY. Enter sends and Shift+Enter adds a line. Pasting or uploading files and images shows removable previews. The **+** menu also offers **Insert Scratch** for an inline Markdown or rich text document, **Attach from Scratchpad** and **Attach from Workspace Files**. The author can click a composed Scratch and choose **Edit** in its preview, including after sending. Source pickers follow their original hierarchies and attach read-only copies. Use Proteus’ image and PDF viewers and provide platform open or download actions for other formats. [Composer and attachment design](2026-11-30-instant-messages.md#writing-messages-and-attaching-files)

Automatically expire computer-sourced attachments **30 days after successful send**. Show days remaining on each file, including an attached Scratchpad or workspace file. At expiry the relay deletes the attachment data and derivatives. The chat shows **Attachment expired** beside the filename. Inline Scratches composed as messages stay in history. [Retention and deletion](2026-11-30-instant-messages.md#thirty-day-retention-for-computer-attachments)

Route the Mac Screenshots tray’s chat button to the selected IM draft, including thread replies and IM tabs in projects or workspaces. Stage the image for preview, removal and explicit sending. Keep it in the tray if the destination changes during attachment. Verify the installed tray against both IM and AI chats. [Screenshot routing and demo](2026-11-30-instant-messages.md#screenshots-from-the-proteus-tray)

The chosen trust model allows a newly signed-in Life device to retrieve its authorized history. The proposed Life service stores encrypted messages and attachments and checks membership before decrypting. The configured Proteus relay pushes delivery events immediately. The self-hoster keeps the master key and decrypt authorization separate from Life and relay files and backups. Native Life messaging is recommended after comparing Matrix and XMPP. [Design, engine comparison and key management](2026-11-30-instant-messages.md)

**Acceptance.** Check independent one-to-one, group and self tabs on desktop, web, iPhone and iPad. Exercise thread navigation, group membership changes, new-device history, offline catch-up and fresh alerts without duplicates. Test expiry at the 30-day boundary, cleanup after downtime and restoring a backup containing expired files. Recover authorized history with the key service and verify that a copy of server files and backups alone cannot decrypt content. The [release record](releases/2026-11-30/implementation.md) tracks implementation and test coverage.

## N30-28 — Look up words anywhere in Proteus

Add **Lookup [text]** to the existing context menu wherever Proteus displays or edits text. With no selection, right-clicking *lantern* offers **Lookup lantern**. When the click lands inside a selection, use the entire selected word, phrase or sentence. A click on a different word uses that word. Shorten long menu labels visually while retaining the complete selection for search. Include embedded websites, chat transcripts and drafts, Instant Messages, file names and contents, selectable PDF text, Scratchpad editors and previews, sidebar labels and system screens. On iPhone and iPad expose the same action through the touch selection menu and support a secondary pointer click where available. Keep existing link, editing, spelling and file actions.

Choosing **Lookup** opens a small themed popover anchored to the text. Show the word or phrase, part of speech, definition and source. Clicking or tapping outside dismisses it. Escape dismisses it and restores keyboard focus. Keep the original selection, scroll position and unsent edits. Present the popover above native browser content without moving the page. Capture the text and originating view before the first menu takes focus. For a remotely displayed browser page, resolve the text in the owning page and frame through its existing authorized connection. [Desktop page menu](../desktop/browser/browser-actions.cjs) · [Desktop overlay](../desktop/browser/browser-page-menu.cjs) · [Web menus](../web/resources/js/context-menu.js) · [iOS browser menus](../ios/Proteus/Features/Browser/Views/TeamToolsView.swift)

Use **Free Dictionary API** for the initial English dictionary. Its public API is intended for use in applications. Live checks returned entries for *lantern* and *ice cream*, with Wiktionary source URLs and a CC BY-SA 3.0 license. Show the source and license supplied by each entry. Request only the chosen word or phrase after the user chooses Lookup. Exclude password fields. For a sentence, offer **Search Google** immediately. Show **No dictionary entry** for a miss and **Dictionary unavailable** for a service error. Keep the Google action in both cases and discard responses that arrive after dismissal. [API documentation](https://dictionaryapi.dev/) · [Example phrase and license](https://api.dictionaryapi.dev/api/v2/entries/en/ice%20cream)

**Search Google** opens and selects one Proteus browser tab immediately to the right of the originating tab, in the same window and workspace, project or feature strip. For a system feature, use the top application strip beside that feature. Use the captured view ID for placement and preserve the source browser’s profile and Incognito mode. Pass the full original text as the encoded Google search query, including punctuation and Unicode. Only this action sends the query to Google. If the originating view closes, dismiss the popover. [Adjacent browser tab creation](../desktop/browser/browser.cjs) · [Navigation conventions](feature-navigation.md#tab-strips)

**Acceptance.** On desktop, web, iPad and iPhone, look up an unselected word on a website, a selected phrase in a chat draft and a sentence in a file or Scratch. Verify outside-click and keyboard dismissal, including while a lookup is pending. Exercise a dictionary miss and an offline response. Search a selection containing quotes, an ampersand and accented text. Check the exact query, a single adjacent results tab, the originating browser profile and the preserved draft. Repeat from a project, workspace, feature strip and top-level system screen with a different window open.

## N30-29 — Read sub-agent progress without losing your place

Open **Agents** in the chat header to read the selected agent’s latest activity. Show replies and prompts with normal chat formatting, including Markdown lists, links and code. Keep long tool results collapsed until opened and give expanded output the same vertical scrollbar as the transcript. Place **Latest** in the reader toolbar so it stays reachable while reading older output.

Follow incoming messages while the reader is at the bottom. Scrolling up holds the visible message and line as new text arrives or earlier history loads. Show messages in conversation order, including replies that start streaming before a tool finishes. Keep the draft and parent reading position on return. Apply the behavior on desktop, web, iPhone and iPad.

**Acceptance.** Open a running child. Scroll up, expand a long tool result, receive a new event and load earlier messages. Verify the expanded result, position and later replies survive. Choose **Latest**, receive another update, then return to the parent. Check ordering, legacy owner records and the cost of reading a busy transcript. [Chat rendering](chat-rendering.md#parent-scoped-agent-conversations-and-clipboard-input)

## N30-30 — Connect DeepSeek and choose which providers appear in chat

This source follow-up was requested after the Nov 30 packages were frozen. Connect the owner's DeepSeek API key in Providers. Offer the models and controls DeepSeek currently advertises to the account. Show peak and off-peak USD rates, account for cached input and tool rounds, and distinguish reported, estimated, partial and unavailable chat costs. Use the executing computer’s provider order and visibility in desktop, web and iOS chat pickers. Keep every provider reachable in configuration and preserve a saved chat’s provider.

**Acceptance.** Verify key setup, replacement and removal, supported and unavailable model controls, a tool round and a later user turn, UTC tariff boundaries and Chinese holidays, interrupted billing and missing usage. Change provider order and visibility, reopen the picker and check the selected owner on each client. Use a fixture for repeatable checks. A live billed turn requires a configured account. [DeepSeek provider and pricing](providers.md#deepseek) · [Verified source and client checks](releases/2026-11-30/implementation.md#build-identity)

## N30-31 — Refresh changed instructions from New Chat

A New Chat tab with a long unsent message showed `Instructions changed. Refresh context before starting: Proteus`. The user tried **↻ Refresh sources** inside **Instructions, skills, agents & MCPs** and still could not start the chat. This carries forward the October 15 queue item and includes fixing the refresh itself. [BF-2026-10-15-06](planned-updates.md#bf-2026-10-15-06--clear-changed-source-alert-with-a-working-refresh-sources-action) · [New Chat composer](../public/app.js) · [Source picker](../public/shared/ui/features.js)

The installed Mac 0.2.48 source and prepared Nov 30 Mac 0.2.49 source both use a workspace-scoped refresh from the local composer. The owner checks the file’s current hash against its discovery catalog during Send. A source discovered under a different workspace’s root can be part of the draft’s context through an explicit selection, a saved default selection or **Every chat**. In disposable tests, refreshing the draft’s workspace returned successfully with the original hash in all three cases. Capture still raised the same error. Refreshing the source’s registered workspace or all owner workspaces picked up the edit and preserved the original selections. The composer’s scoped refresh also worked for a source discovered under the draft’s own workspace root. The reported draft’s exact cause remains unverified. [0.2.48 rollout](releases/2026-11-27/rollout.md) · [0.2.49 rollout](releases/2026-11-30/rollout.md) · [Owner source validation](../src/services/workspaces/context.js)

For a local desktop draft affected by the scoped scan, leave New Chat open. On its owning computer, open **Engine Room → Accounts & Integrations → Other MCP configurations → Refresh source files**. That button rescans the owner’s workspace sources and source library. Return to the same draft when **Source inventory** shows the new refresh time, then send when ready. The disposable owner test verified that the scan picks up an edited shared favorite used as a saved default while keeping both settings. The composer’s **Sources and why they load** shows the source file path and loading reason if the changed source needs to be identified. The workaround is verified at the owner operation level. [Engine Room menu](../public/features/settings/engine-room.js) · [Refresh source files](../public/features/settings/integrations.js) · [Owner endpoint](../src/server.js)

Paired clients can also retry the same Send request after the owner has recorded a rejection. A disposable owner command test reproduced the stale-instruction rejection being replayed under the original request ID even after the catalog had the updated hash. A fresh request with the same selections and payload captured the updated source, and repeating that request ID returned the same chat. Verify the failure and the recovery through the paired clients’ actual forms. [Owner request journal](../src/services/remote/remote-command-journal.js) · [Paired desktop client](../public/services/remote/remote-desktops.js)

Name the changed source in the warning, including a source loaded through workspace defaults. Use copy such as “Proteus changed on disk. Refresh context to load the latest instructions.” Add a **Refresh context** button to the warning and keep the same action visible beside Send in the affected New Chat composer until the problem is resolved, even after the warning fades. Use the native inline warning on clients that already show the error there. Both actions refresh the draft’s owning computer and selected workspace. A warning action is tied to the originating draft and its scope, including after navigation. Show **Refreshing context…**, then **Context refreshed** when the owner confirms the refresh and the selected sources are usable. If any selection needs attention, name it and make the source picker reachable from the message. Keep feedback beside the composer and announce progress and results to assistive technology. The user sends explicitly after reviewing the draft.

Refresh sources in place through the existing local or paired-owner boundary. Have the owner refresh and validate the effective sources the next Send will capture, including selected, default and **Every chat** sources discovered outside the draft workspace’s roots. Check those hashes and relevant scan results before reporting success. Keep the same tab and draft, including text, caret and scroll position, attachments and workspace file references, chat name, provider route, model and run options, starting folder and added folders, selected sources, main agent and the workspace defaults option. Update the source picker and its preview while retaining its filter and reading position. Reconcile selections by ID against the refreshed catalog, keep unavailable selections visible for review and respect disabled sources. Apply the existing owner permission and context checks and keep any shared-draft conflict available for resolution. [Context loading rules](context-loading.md)

Combine repeated clicks for the same pending refresh. Apply the response only to the draft, owner and workspace that requested it, preserving changes made while the request was pending. A disconnected or older owner, denied request, failed scan or still-stale source leaves the draft intact and shows the reason with **Retry refresh** when retry is available. After the owner confirms the earlier Send was rejected before chat creation and refresh succeeds, the next explicit Send uses a fresh request ID with the draft’s existing selections and choices. If Send delivery is uncertain, resolve it through the original request receipt before creating any new Send intent. Refreshing alone creates zero chats and sends zero messages. [Paired owner operations](../src/services/remote/remote.js) · [Existing recapture safeguards](../src/services/chats/recapture-create.js)

**Acceptance.**

- On desktop, open New Chat in a project, enter a multiline draft, add attachments and a workspace file reference, and choose a provider, model options and custom sources. Change a loaded instruction on its owner and press Send to reproduce the warning. Use the notification action. Repeat with another edit, let the notification disappear, and use the composer action. On each path, confirm the draft and its choices stay in place, then send once and verify one chat with the updated instruction snapshot and the original payload. Repeat with workspace defaults and from ordinary New Chat.
- Repeat with an instruction registered under another workspace’s root on the same owner. Cover an explicit favorite, a default selection and **Every chat**. Verify a successful refresh has the current hash for the effective source, even if the draft’s own workspace scan completed earlier. Exercise the picker’s **↻ Refresh sources** control as well. Confirm that the same untouched draft can then be sent once with the original selections. Check a partial scan that returns a catalog but leaves the effective source stale.
- Verify the same recovery from paired desktop, web, iPhone and iPad New Chat. Confirm the refresh reaches the selected owner even when another computer is selected elsewhere. Exercise the compact mobile composer and verify the action and feedback remain reachable with the keyboard open. [Paired desktop](../public/services/remote/remote-desktops.js) · [Web](../web/resources/js/remote.js) · [iPhone and iPad](../ios/Proteus/Features/Chats/Views/ChatViews.swift)
- Simulate a failed scan, an offline owner and an unavailable selected source. Check the reason, preserved draft and applicable retry or review action. Double-click refresh, type while it runs and switch to a New Chat tab on another owner before the response. Verify one refresh request, no lost edits and no update to the other draft. Edit the instruction again before sending to confirm the warning can recur. Exercise a paired Send with a settled pre-create rejection, a successful refresh and an explicit Send using a new request ID with the same draft. Drop a Send acknowledgement separately and verify that recovery reconciles the original request without duplicating the chat.

## Open design question — A default memory vault for ordinary chats

Proteus lets workspaces supply folders and operating instructions. Scratchpad has its own storage folder, and Life Ask can file an explicit personal memory. Ordinary chats have no app-wide setting for where to store ongoing context. Consider whether Proteus should offer an optional default Obsidian vault or Markdown folder, how a workspace would select its own destination, and when a chat would save context there. [Workspace context](context-loading.md) · [Scratchpad storage](scratchpad.md) · [Life Ask filing](life-ask.md)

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

On Nov 30, opening `2026-11-30-release-plan.md` from its project chat returned
the existing tab ID, and the user saw the same `startsWith` notice. The pane
was blank on the Mac running 0.2.48. Refreshing that tab with **F5** displayed
the **Nov 30 release plan** heading and its opening paragraph. The current
agent-open test checks project placement and tab identity. It can pass with
an empty document pane. [Agent-open UI test](../test/preview-agent-resources-ui.mjs)

### Acceptance

- Open the release plan through the chat tool and verify that **Nov 30 release
  plan** and its first paragraph appear before any manual refresh. Open the
  same file again through the tool. Verify that the same tab shows the text on
  both opens without the error notice. Assert the fixture's heading and body
  in the packaged UI regression test as well.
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
