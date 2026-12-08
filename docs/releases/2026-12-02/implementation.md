# Dec 2 implementation

Version: 0.2.51

## December 4 continuation

Claude's final Mac UUID and idle Cua Driver change was already committed. The exact prior
source passed 2,178 tests with four skipped. The background thumbnail fixture passed with
the agent tab never selected: Tab Overview's cached JPEG contained the actual page, and the
same preview survived unload. The owner history tool requires explicit approval, and the
ordinary browser observations omit navigation stacks. The desktop Remote Desktop tool
opens a Life-authorized private viewer in the originating project. The iPhone and iPad
viewer compiled on both shared simulator families.

Opening a link previously withheld the new tab until Electron finished loading the page.
The native regression fixture now holds the HTTP response open and verifies that Proteus
selects one adjacent loading tab before any page bytes arrive. The test observed the tab
26 ms after the menu callback. Cached Ghostery rules remain available during refresh.

Managed-rollout fixtures exercised one approval, the pinned destination release, automatic
failure feedback, versioned migration re-entry and rollback, and an exact restore from
compressed recovery. The updated desktop suite passed 2,184 with four skipped. The Life
Remote Desktop endpoint passed six tests including Windows enrollment and the platform
constraint. Platform packaging and live installation are recorded separately in the rollout.

## Source reconciliation

- Started from Dec 1 source `4bd50edbd6363353ba80a766db73ce53c411302e`. Merged Dec 1 Windows source `6d5662190c30a88dfe6f3ba067712ee0c07ccad2` and private main `29d03658af2adcf54248e94cc90f1f7081456296`. The merge preserves the Nov 30 Windows child `PATHEXT` fix and its regression test, four Nov 30 closeout documents and the three Dec 1 working-copy iOS edits.
- The Dec 3 cleanup rechecked that Dec 2 contains the installed Dec 1 base, the Dec 1 desktop and Windows tips, and the separately deployed Life and relay commit `4140305d8353192b8ee80875f190a9cb8a7208dc`. All three Dec 1 iOS working files matched the consolidation commit `a763e28f` byte for byte. The D01 acceptance cases below remain part of Dec 2.
- Dec 2 is the sole open release branch. Historical install evidence and update receipts remain on file. The Nov 30 Windows packaged-launch timeout has an undetermined cause.
- The configured public `origin` advertised sanitized main `5696450b1e3ce32305ca77af2e727f9565212914` on December 3. Local private main still points at the integrated Nov 30 closeout. The original checkout's local planning documents are preserved.

## Scheduled command approvals

Ten recent Work Mac scheduled chat runs showed four manual decisions across two hourly mailbox runs. Two meeting digest runs reused saved action grants 53 times. The chat records identify the decision types. The schedule owner did not grant access to review the underlying saved overlay, so the specific command changes behind the recent prompts remain unverified.

The Dec 2 source adds an explicit schedule-only approval for typed data argument positions. The fixture verified reuse after host restart, including later invocations that omit the declaration, and fresh review for changed fixed arguments and executable sources. Twenty-five focused tests passed. This source has yet to run against an installed Work Mac schedule. [Approval contract](../../schedule-access-overlay.md)

A subsequent meeting transcript run reproduced the missing folder request path. Its hosted Slack search and ordinary questions worked. The Dec 2 source lets an active scoped run ask for a temporary owner folder grant and request a durable grant for the same schedule through a separate explicit decision. The provider transport forwards captured Chats, Schedules and Folder Access tools to their owner checks so discovery and scope requests can reach the correct gate. The Mac fixture started with a read-only repair folder, presented a folder request followed by a distinct command decision, wrote a synthetic file and verified the next run could not write to the folder. 118 focused provider, approval and sandbox tests passed. The linked live Work Mac run still needs an installed candidate and owner-approved access.

## Source verification in progress

| Scope | Result |
| --- | --- |
| D02-02 | Desktop UI fixture passed a two-file drop into an existing draft. Physical Finder acceptance is pending. |
| D02-03 | Specialized Life Ask pairing UI fixture passed. |
| D02-04 | Electron page context menu tests passed for editable web content, frames, themes, keyboard and dismissal. |
| D02-05 | Updated the Shared Inference card layout. UI rehearsal reached its sharing controls, then timed out at a provider selector. |
| D02-06 | Project tab strips retain separate scroll positions. Geometry checks passed for left and right clipping and a fully visible tab. The broader desktop fixture stopped at an outdated New Tab menu interaction, so the reported workspace switch still needs packaged verification. |
| D02-15 and D02-17 | macOS registration and native selection code added. Packaged Share delivery and physical shortcut tests are pending. |
| D02-18 | Desktop New Tab fixture passed delayed settings, failed first read and recovery. Original messaging acceptance remains open. |
| D02-19 | Electron profile fixture passed opening beside the original using an independent session, preserving its form and history. |

The December 3 combined source suite passed 2,138 tests with four skipped. This verifies combined source behavior. Packaging, device acceptance and the remaining implementation are tracked in the [Dec 2 release plan](../../2026-12-02-release-plan.md).

### Corrective Build Mac candidate

The first corrective candidate compiled source `ab25290a3d81ac73d12a8c665a31fe075388205e` using the production publisher Developer ID. Startup, the packaged conversation editor, the element picker, publisher-scoped Fox filtering and the browser move into a project passed. A later packaged run caught an address field being replaced by a routine New Tab redraw. The updated renderer retains the same New Tab view when its tab, account and profile still match. The test forces a redraw and checks both the address and the original editor node.

In a fresh desktop source profile with newly downloaded Ghostery lists, Fox News displayed its homepage and a live article. Its 22 visible article paragraphs remained available after scrolling, with no Admiral dialog in the sampled run. Synthetic native tests exercise the two observed loader hosts, the detector-bait exception and the content-filtering controls separately.

The task-specific macOS source workflows, iPhone and iPad messaging draft and attachment relaunch workflows, iPhone and iPad Reminders workflows, and 63 Life API tests passed. The shared Life web assets built successfully. The web camera catalog and optional profile-name migrations remain source work awaiting their own Life service deployment.

The replacement candidate uses source `80ccc462261ed9a00566a6f5e68e57a96d53d5e1` and build `80ccc462261e+src.10e2668ed08a`. The source suite passed 2,143 tests with four skipped. The exact arm64 package passed signature, startup and bundled Copilot checks, plus New Tab input preservation, self, direct and group messaging, browser filtering and project tab drag. These package fixtures use synthetic accounts and mock Keychain storage. Live owner and migration checks are recorded separately in the [rollout](rollout.md).

The live corrective update rolled back after both boots failed navigation preservation. The cold backup matches the complete saved navigation inventory. Update health now waits for the restored renderer to acknowledge readiness in every saved window before taking its preservation comparison. The owner retains separate private comparisons for the candidate and fallback and continues to provide the latest comparison through its existing status path. All 48 targeted updater tests passed. The Electron rehearsal preserved 504 canonical tabs and six saved window checkpoints across a cold restart. The Build Mac failure remains unreproduced in that fixture.

The next Dec 2 build also retains Instant Messages references in desktop window and Team sessions. Its saved view ID reconnects the conversation and thread drafts after reload. Session records carry the Life account binding and conversation reference.

## MeshCentral service staging

MeshCentral 1.3.2 runs on the relay host independently of the existing Proteus relay. It is bound to loopback, keeps new accounts disabled and tracks the TLS proxy's certificate through `certUrl`. Its only account belongs to the Proteus gateway, which was created through the loopback form so the password never appeared in a command line.

The gateway runs in a read-only container from the same pinned MeshCentral image, as `nobody`, with no capabilities and 128 MB of memory. Apache routes `meshcentral.proteus.example` only to the gateway's public listener. The admin listener is loopback-only and accepts only HMAC-signed Life requests. The provisioning run passed 33 checks:

- Each listener is bound to loopback only.
- MeshCentral's console, sign-in, control socket, file transfer and agent downloads are denied over HTTP and WebSocket.
- Forged, expired, wrong-kind and other-deployment tickets are denied, as are forged viewer cookies.
- Stale, proxied and foreign admin signatures are rejected.
- A synthetic enrollment downloaded valid settings and the arm64 agent through a ticket and was then removed.

The same denials held from the public internet after ingress was enabled. Life release `20261204T070309Z` supplies the session and agent endpoints and stores the gateway URL and secret in its protected runtime configuration.

A live self-test on Build Mac ran the ad hoc signed MeshAgent in user-mode `connect` with the companion's minimal environment. It enrolled over public ingress and connected a viewer through the gateway at about 65 ms latency. Ending the share closed the live session and its capture process, and reconnecting was refused. No agent processes or files remained afterward. Its launching app lacked Screen Recording, so the viewer showed only the wallpaper. The service row now reports and opens Proteus's Screen Recording and Accessibility settings. The real test is the companion under the installed signed Proteus build.

## macOS arm64 package

The Developer ID build uses frozen source `ebbd50d7adf83f1d485d61396306b221b9b02190` and build revision `ebbd50d7adf8+src.f951a8e87c7c`. Native smoke passed startup, synthetic cookie persistence and the bundled Copilot model catalog. Apple accepted and stapled the app. The disposable update from the stable 0.2.49 package verified code replacement, renderer health, the original chat's one-time continuation, and preserved configuration, events and browser history. The disposable Build Mac 0.2.50 update hit the updater’s same-signing-team guard. A development-signed test build was produced locally before the production-signing rule was set, and was excluded from signing for distribution, publication and installation.

Apple accepted and stapled the Developer ID disk image. The mounted app matched the installed-package hash `1051fe6d32d0a665bab202e2a8b5c6d08e4754c0927a079a093638ba4f831e71`. The stable catalog publishes release `0.2.51-darwin-arm64-1051fe6d32d0a665bab202e2`, manifest digest `dd4f8cf7e3b318f9176963ea1c10265ccd2967cadc28b312785127ac3013141a`, and updater archive SHA-256 `02fd9487bcd2e0228f9d1bb807d7f7d1f98747607fdfe37eb08276793be9d6ed`. The publisher verified all 35 HTTPS files, and Work Mac and Build Mac both verified the signed catalog. [Stable macOS arm64 download](https://downloads.proteus.example/downloads/proteus/mac/arm64/)

## Combined plan audit

The 79 numbered rows cover the Nov 27, Nov 28, Nov 30, Dec 1 and Dec 2 plans. Nov 28 also appears verbatim in the Nov 30 plan. The Nov 27 closeout commit is an ancestor of the Dec 2 branch. Each row retains its original acceptance criteria. The first stable package covered startup, signing and migration, with feature gaps still open. The next Build Mac package needs a recorded disposition and supporting evidence for each item before it can represent the combined plan.

| Plan item | Evidence and work outstanding |
| --- | --- |
| [N27-01](../../2026-11-27-release-plan.md#n27-01--resolve-a-browser-history-conflict-from-the-update-chat) | Current owner tests pass for paired, revision-bound decisions, private URLs, stale and missing scopes, preservation of both histories and receipt replay. The previous Work Mac update completed using its local notification flow. The original live paired update-chat conflict and separate repair-instance trial remain open. |
| [N27-02](../../2026-11-27-release-plan.md#n27-02--verify-private-source-transfers-in-the-signed-in-browser) | Nov 27 verified the browser asset download and archived the evidence privately. Current tests verify matching filename rejection, exact Git source activation, peer binding and resumed package return. Recheck the physical paired exchange under N30-14. |
| [N27-03](../../2026-11-27-release-plan.md#n27-03--set-up-codex-on-a-clean-intel-mac) | Guided runtime installation and native artifact checks are in source. The archived Intel package started the provider under Rosetta. Finder discovery at both paths and a clean physical Intel subscription sign-in, first chat and restart remain open. |
| [N27-04](../../2026-11-27-release-plan.md#n27-04--keep-related-incognito-tabs-in-the-same-session) | Current disposable Electron checks pass for session inheritance, separate sessions, cleanup and cold restart. Earlier iPad tests cover the corresponding WebKit path. Electron rejects extensions in in-memory partitions. A private Bitwarden runtime meeting the per-session opt-in, unlock, autofill and purge cases remains unimplemented. |
| [N27-05](../../2026-11-27-release-plan.md#n27-05--finish-nov-22-rollout-and-live-acceptance) | Historical installations completed. The latest Build Mac preservation evidence is in the Dec 2 rollout. Physical paired Live Browser Follow, Windows terminal workloads, mobile attachments and push, authenticated web, unattended digest and the opt-in Claude pilot still need their original live checks. |
| [N28-01](../../2026-11-30-release-plan.md#n28-01--animate-the-desktop-tab-into-its-overview-card) | Review tab transition against the original animation and reduced-motion cases. |
| [N28-02](../../2026-11-30-release-plan.md#n28-02--let-agents-manage-workspace-folders-and-sources-with-approval) | Folder request and scoped source repair exist. Verify the remaining workspace-folder and source management actions and approval cases. |
| [N28-03](../../2026-11-30-release-plan.md#n28-03--give-agents-the-project-controls-available-in-the-app) | Existing create and move are joined by project membership, order and default inspection plus approved rename, reorder, default and delete. Current source checks stale deletion reviews, receiving project, affected chats and tabs, preserved chat context and browser tabs, denial and replay. Verify the installed owner from desktop, web and mobile. |
| [N28-04](../../2026-11-30-release-plan.md#n28-04--fix-the-blank-project-tab-when-a-chat-opens-markdown) | Nov 30 Electron fixture passed Markdown open and cold restore. Recheck the signed Mac path. |
| [N28-05](../../2026-11-30-release-plan.md#n28-05--open-linked-pdfs-in-their-project-viewer) | On the current source, disposable Electron loaded authorized PDF bytes and found text in the native PDF. Nondefault and library project link placement, legacy restore and denial remain separate checks. Native PDF Lookup is tracked under D02-24. |
| [N28-06](../../2026-11-30-release-plan.md#n28-06--save-reolink-camera-grids-in-security-camera-tabs) | Saved camera grids and playback acceptance remain open. See D02-21. |
| [N28-07](../../2026-11-30-release-plan.md#n28-07--configure-bitwarden-for-cameras-and-approved-agent-actions) | Camera vault selection, credential linking and approved actions remain open. See D02-22. |
| [N28-08](../../2026-11-30-release-plan.md#n28-08--capture-a-selected-screen-area-directly-into-the-screenshots-tray) | Mac shortcut and tray source exist. Verify platform and device acceptance under D02-17. |
| [N30-01](../../2026-11-30-release-plan.md#n30-01--choose-context-before-starting-a-chat-in-a-workspace-or-project-on-ios) | Trace native new-chat context selection and recheck iPhone and iPad acceptance. |
| [N30-02](../../2026-11-30-release-plan.md#n30-02--use-the-active-proteus-colors-throughout-connections-and-device-scanning) | Recheck theme overrides through existing Connections and scanning surfaces. |
| [N30-03](../../2026-11-30-release-plan.md#n30-03--open-the-photo-the-user-selected) | Verify real selected photo is opened on device. |
| [N30-04](../../2026-11-30-release-plan.md#n30-04--show-photo-thumbnails-in-selected-files-and-remove-only-with-) | Verify native file previews, targeting and removal behavior. |
| [N30-05](../../2026-11-30-release-plan.md#n30-05--keep-ios-browser-tabs-and-unfinished-forms-live-when-switching) | Nov 30 simulator fixtures exercised retained WebKit forms and eviction. Recheck changed native source. |
| [N30-06](../../2026-11-30-release-plan.md#n30-06--keep-focus-in-the-ipad-project-chat-message-box) | Verify iPad focus and keyboard ownership after switching tabs. |
| [N30-07](../../2026-11-30-release-plan.md#n30-07--use-home-style-headings-on-iphone-feature-lists) | Review feature-list headings on iPhone against the specified layouts. |
| [N30-08](../../2026-11-30-release-plan.md#n30-08--correct-stale-working-statuses-on-iphone) | Review iPhone Working projection and verify foreground, disconnect and stale reconciliation cases. |
| [N30-09](../../2026-11-30-release-plan.md#n30-09--put-agents-in-the-chat-header-before-the-run-status) | Nov 30 iPad reader fixture verified Agents placement. Check current native build. |
| [N30-10](../../2026-11-30-release-plan.md#n30-10--show-the-usual-google-experience-in-the-ios-browser) | Verify standard Google results in the native browser against the plan. |
| [N30-11](../../2026-11-30-release-plan.md#n30-11--theme-the-chat-controls-and-guide-iphone-users-through-model-choices) | Verify native picker, theme and compact composer across required model settings. |
| [N30-12](../../2026-11-30-release-plan.md#n30-12--resolve-recurring-claude-sign-outs) | Nov 30 provider tests passed. Recurring sign-out on the affected Claude account remains unverified. |
| [N30-13](../../2026-11-30-release-plan.md#n30-13--offer-workspace-files-throughout-iphone-and-ipad-navigation) | Audit Workspace Files entry points and remembered owners on iPhone and iPad. |
| [N30-14](../../2026-11-30-release-plan.md#n30-14--complete-a-controller-to-builder-release-exchange-without-github) | Verify complete controller-builder transfer, including private folder grants and exact returned pins. |
| [N30-15](../../2026-11-30-release-plan.md#n30-15--approve-a-desktop-upgrade-once-on-the-controller-and-resolve-blockers-there) | Mac migration and compatible update have separate verified paths. Audit approval reuse and controller-side blocker resolution. |
| [N30-16](../../2026-11-30-release-plan.md#n30-16--give-chat-agents-access-to-every-proteus-setting-and-action) | The owner now accepts approved paused schedule creation from chat, deduplicates retries and lets the originating chat read subsequent edits to that schedule. The new project changes are covered under N28-03. Verify installed tool discovery and UI approval from paired clients. The full action inventory, device-wide loaded-tab limit, update coordinator defaults and per-pairing sharing switches remain open. |
| [N30-17](../../2026-11-30-release-plan.md#n30-17--restore-the-last-project-and-tab-when-returning-to-an-ipad-workspace-tab) | Nov 30 iPad fixture restored the last selected project and browser tab. Recheck current native build. |
| [N30-18](../../2026-11-30-release-plan.md#n30-18--select-the-primary-workspace-folder-in-new-files-tabs) | Verify root, project and chat Files tabs select the proper primary folder. |
| [N30-19](../../2026-11-30-release-plan.md#n30-19--load-reminders-on-scroll-and-choose-the-sort-direction) | Implemented in the release checkout. See D02-23 for desktop, service and simulator results. |
| [N30-20](../../2026-11-30-release-plan.md#n30-20--close-a-desktop-browser-tab-after-its-page-disappears) | Nov 30 two-window Electron regression passed. Recheck packaged Mac close when its page disappeared. |
| [N30-21](../../2026-11-30-release-plan.md#n30-21--integrate-meshcentral-remote-desktop-with-proteus) | Server, DNS, TLS and public denial verified. Life membership, enrollment, grant and session paths remain open. See D02-20. |
| [N30-22](../../2026-11-30-release-plan.md#n30-22--restore-access-to-america-first-sign-in-on-mac) | The affected Default profile still received the bank's authentication-unavailable page. The Electron fixture confirms that returning to Default restores Chromium's native identity, including user-agent data. **Open site in system browser** opens the site origin without forwarding the active page address or session. Live sign-in still needs verification. |
| [N30-23](../../2026-11-30-release-plan.md#n30-23--highlight-clickable-app-buttons-on-hover) | Nov 30 hover fixture passed. Recheck actual desktop and web interaction in both themes. |
| [N30-24](../../2026-11-30-release-plan.md#n30-24--pause-before-a-two-finger-swipe-changes-tabs-or-browser-history) | Configurable swipe pause exists. Verify required input devices and native client paths. |
| [N30-25](../../2026-11-30-release-plan.md#n30-25--keep-expired-notifications-in-history-and-stop-banner-replay) | Nov 30 synthetic expired and fresh notice checks passed. Recheck live data and restart behavior. |
| [N30-26](../../2026-11-30-release-plan.md#n30-26--open-notifications-in-a-right-side-overlay-on-desktop-and-web) | Nov 30 Electron and web overlay fixtures passed. Recheck packaged desktop placement and draft preservation. |
| [N30-27](../../2026-11-30-release-plan.md#n30-27--add-life-instant-messages-across-desktop-web-and-ios) | Core messaging shipped. The revised renderer and all remaining original behavior are tracked under D02-16 and D02-18. |
| [N30-28](../../2026-11-30-release-plan.md#n30-28--look-up-words-anywhere-in-proteus) | Desktop and web text Lookup exist. Finish native and frame coverage under D02-24. |
| [N30-29](../../2026-11-30-release-plan.md#n30-29--read-sub-agent-progress-without-losing-your-place) | Nov 30 paired Electron and authenticated web transcript fixtures passed. Recheck delivered surfaces. |
| [N30-30](../../2026-11-30-release-plan.md#n30-30--connect-deepseek-and-choose-which-providers-appear-in-chat) | DeepSeek setup, one live Flash request and provider-picker fixtures verified on Nov 30. Recheck current packages. |
| [N30-31](../../2026-11-30-release-plan.md#n30-31--refresh-changed-instructions-from-new-chat) | Draft refresh and Send reconciliation have combined Nov 30 Mac, web and iOS fixture evidence. See D01-01. |
| [D01-01](../../2026-12-01-release-plan.md#d01-01--refresh-changed-instructions-from-new-chat) | Combined Nov 30 and Dec 1 fixtures cover draft-specific source refresh. Recheck exact packaged owner. |
| [D01-02](../../2026-12-01-release-plan.md#d01-02--open-a-browser-link-in-a-chosen-project) | Dec 1 source includes project link picker. Verify account, profile and placement in the packaged desktop app. |
| [D01-03](../../2026-12-01-release-plan.md#d01-03--show-where-a-link-opens-and-support-shiftclick) | Dec 1 source includes link hints and adjacent Shift+click. Verify packaged behavior and source profile retention. |
| [D01-04](../../2026-12-01-release-plan.md#d01-04--remember-schedule-folders-and-command-variations-across-runs) | Typed schedule command approval and temporary repair grants passed focused fixtures. Verify the actual Work Mac schedule and saved authorization cases. |
| [D01-05](../../2026-12-01-release-plan.md#d01-05--make-right-click-menus-consistent-across-proteus) | Use the shared menu and verify the remaining renderer surfaces, edit roles and platform keyboard cases. |
| [D01-06](../../2026-12-01-release-plan.md#d01-06--browse-scratchpad-trash-and-restore-a-scratch) | Scratch recovery and cold restart fixture evidence exists. Recheck the current restore UI and owner. |
| [D01-07](../../2026-12-01-release-plan.md#d01-07--repair-stale-tab-records-that-block-mac-updates) | Dec 1 stale Team Tools restoration fixture passed. Recheck updater navigation reconciliation on a current candidate. |
| [D01-08](../../2026-12-01-release-plan.md#d01-08--show-and-copy-the-incoming-device-id-in-connections) | Incoming device ID shipped in Dec 1 source. Verify both ends and copy behavior in the packaged Mac. |
| [D01-09](../../2026-12-01-release-plan.md#d01-09--save-internet-search-defaults-independently-for-each-provider) | Independent Internet Search provider defaults shipped in Dec 1. Verify changes and reload against packaged settings. |
| [D01-10](../../2026-12-01-release-plan.md#d01-10--ship-life-instant-messages) | Messaging scope and remaining acceptance are tracked under D02-16 and D02-18. |
| [D02-01](../../2026-12-02-release-plan.md#d02-01--end-terminals-that-block-an-update) | Added the exact blocking IDs and confirmation in update settings and chat. Owner regression verified protected sessions and stale requests. Packaged acceptance remains open. |
| [D02-02](../../2026-12-02-release-plan.md#d02-02--attach-files-dragged-from-finder-into-a-chat) | Desktop UI fixture passed two-file drop. Verify actual Finder drop on Build Mac. |
| [D02-03](../../2026-12-02-release-plan.md#d02-03--restore-the-computer-connections-page) | Life Ask pairing fixture passed. Verify Connections entry and real paired-device acceptance. |
| [D02-04](../../2026-12-02-release-plan.md#d02-04--fit-browser-context-menus-to-their-visible-items) | Browser context menu fixture passed. Recheck keyboard, fit and palette on the exact package. |
| [D02-05](../../2026-12-02-release-plan.md#d02-05--align-cards-on-the-providers-page) | Shared Inference layout source changed. Verify the full Providers page and sharing controls. |
| [D02-06](../../2026-12-02-release-plan.md#d02-06--keep-the-active-project-tab-visible-when-returning-to-a-workspace) | Project strip preservation and clipping checks passed. Published return-to-workspace workflow still needs acceptance. |
| [D02-07](../../2026-12-02-release-plan.md#d02-07--preselect-the-last-project-the-user-worked-in-for-incoming-links) | The link picker reads the project with the most recent user interaction. Verify on Build Mac with multiple windows and workspaces. |
| [D02-08](../../2026-12-02-release-plan.md#d02-08--drag-a-top-nav-tab-into-a-project) | The native packaged test moved a top-strip browser at the indicated project position, keeping the same browser view and profile. Test a live terminal session and the complete packaged workflow. |
| [D02-09](../../2026-12-02-release-plan.md#d02-09--guide-claude-setup-token-sign-in-from-the-provider-card) | Setup now checks the exact login Keychain item and distinguishes missing credentials from other access errors. The documented Terminal commands generate the token using a temporary configuration. Update recovery verifies the saved mode and detects a missing previously observed item. The planned in-app user-only shell and live acceptance remain open. |
| [D02-10](../../2026-12-02-release-plan.md#d02-10--keep-claude-chats-usable-when-a-selected-mcp-needs-sign-in) | Claude turns continue when a selected MCP is awaiting sign-in or unavailable. The permission hook remains required and the affected server is shown. Provider-neutral login and account reuse remain open. |
| [D02-11](../../2026-12-02-release-plan.md#d02-11--diagnose-the-windows-packaged-launch-acceptance-timeout) | Packaged Windows launch timeout remains a diagnostic with unknown cause. Preserve first-failure evidence. |
| [D02-12](../../2026-12-02-release-plan.md#d02-12--report-claude-allowance-for-the-active-sign-in) | The selected Claude Code 2.1.334 reported signed out while still advertising five models. The dedicated setup-token item currently returns item not found in the login Keychain. The pre-migration app-data snapshot did not contain the setup-token selection, and the Keychain is outside those backups. The cause of the missing item remains unknown. Source now clears unverified model and allowance choices and rejects chats before sending a prompt when the runtime reports signed out. Live setup-token chat and usage need rechecking after the item is restored. |
| [D02-13](../../2026-12-02-release-plan.md#d02-13--verify-the-dec-1-windows-source-test-corrections) | Dec 1 source corrections are merged. Combined Windows failure-set rerun is outstanding. |
| [D02-14](../../2026-12-02-release-plan.md#d02-14--release-windows-build-workspace-grants-and-diagnose-blocked-update-storage) | Verify Windows exact private build and update folder availability with the source owner. |
| [D02-15](../../2026-12-02-release-plan.md#d02-15--register-send-to-proteus-for-macos-screenshots-after-install-and-update) | PlugInKit lists the Build Mac installation's signed Share extension and older test registrations. The synthetic tray receipt passes. Fresh install, in-place update, physical screenshot delivery and Work Mac remain open. |
| [D02-16](../../2026-12-02-release-plan.md#d02-16--bring-instant-messages-in-line-with-the-design-preview) | Verified the two short self-messages in a desktop project tab, real editor clicks under the desktop CSP, inbox draft retention, and separate conversation and thread drafts and attachments after narrowing the window. Packaged side-by-side comparison remains open. |
| [D02-17](../../2026-12-02-release-plan.md#d02-17--capture-a-screen-selection-directly-into-the-screenshots-tray) | Mac capture now offers a native Screen Recording prompt when blocked. The fixture verified Return and Escape assignments, an exact settings link and prompt deduplication. Physical hotkey, permissions, displays and Windows/Linux package acceptance remain open. |
| [D02-18](../../2026-12-02-release-plan.md#d02-18--show-instant-messages-on-new-tab-and-finish-the-original-messaging-requirements) | Verified delayed desktop New Tab recovery. Cursor pagination, group invite responses, optional profile names, native rich messages and desktop image galleries are implemented. Original cross-client delivery, privacy, composer and retention acceptance remains open. |
| [D02-19](../../2026-12-02-release-plan.md#d02-19--open-the-current-browser-tab-in-a-chosen-profile) | Electron profile fixture passed isolation. Verify the signed package in the intended profiles and strips. |
| [D02-20](../../2026-12-02-release-plan.md#d02-20--ship-meshcentral-remote-desktop) | Private MeshCentral staging is verified and the public HTTPS route still returns 403. Desktop sharing, Life device grants, and relay sessions remain open. Verify phone and tablet viewers against those same grants on physical devices. |
| [D02-21](../../2026-12-02-release-plan.md#d02-21--ship-saved-reolink-camera-grids) | The Life API saves a private camera catalog and named layouts with revision checks, stable references, stream metadata and tile geometry. Service tests cover isolation, stale edits and invalid camera references. Client views, broker playback and device acceptance remain open. |
| [D02-22](../../2026-12-02-release-plan.md#d02-22--connect-cameras-and-approved-agent-actions-to-bitwarden) | Camera Bitwarden link and approval workflows remain open. |
| [D02-23](../../2026-12-02-release-plan.md#d02-23--ship-reminders-continuous-scrolling-and-sort-direction) | Implemented continuous loading and global sort direction in the shared desktop/web client and native iOS client. Verified the desktop fixture, 225-record service and replica cases, and iPhone and iPad simulator workflows. Packaged client and authenticated website acceptance remain open. |
| [D02-24](../../2026-12-02-release-plan.md#d02-24--finish-dictionary-lookup) | Desktop test verified six themed Lookup cycles, draft focus and selection restoration, and one adjacent same-profile private search. iOS, native PDF and standalone web frames remain open. |
| [D02-25](../../2026-12-02-release-plan.md#d02-25--block-a-page-element-with-a-preview) | Native desktop fixtures verified all three observed loader hosts, suppression of both rotating prompts, reload, wheel scrolling, ordinary dialog protection, and site/profile controls. **Block this element** is near **Inspect Element**. The picker test verifies capturing and hiding a linked ad without navigating, plus preview, Undo, rule persistence and profile/site/frame isolation. Live verification of the bundled rule and linked-ad menu remains pending in the next package. |

### Nov 27 unnumbered follow-ups

| Requirement | Evidence and remaining verification |
| --- | --- |
| Releases from the controller and builder health | Current release transport tests verified owner and peer admission, opposite transfer directions, replay and exact source. Physical builders and Windows workspace prompts are tracked under N30-14 and D02-14. |
| Scoped project names, agent browser placement, per-window sidebar pin and geometry, chat-card menu | Nov 27 implementation records cross-client name handling and the Electron restart and input checks. Current workspace project tests cover duplicate validation and owner identity. Exact current client checks and live paired interaction remain open. |
| Remote computer sidebar disclosure | The desktop fixture verified clicking the computer name and chevron, pressing Enter, and preserving nested workspace and project expansion. |
| Remote terminal robot indicator | A paired Electron client showed the lit robot after the owner shared a live shell and cleared it after revocation. The pairing's terminal grant still controls access to the view. The owner retains control of agent sharing. |
| Shell tabs requested in chat | The shell approval shows its destination and the result records verified tab placement. The terminal test checked the approved project and confirmed that an identical retry returns the same session without opening a second shell. |
| Search Proteus over a website | The Electron fixture verified that the search popup receives focus and shows results while the same native website remains visible. Escape closes the popup and leaves the original tab selected. |
| Mobile composing, filters, settings, approval navigation and attachments | Nov 27 records simulator navigation and provider controls and the original held composer packages. Subsequent composer and messaging changes have separate Dec 2 evidence. Verify the affected physical iPhone route through its actual approval notification, Files, and drawer. |
| Visible sibling selection on close | Implementation records desktop, web and iOS support. Cross-client and physical mixed-strip selection require current verification. |
| Mobile tab journal and sustained browser performance | The Nov 27 changes reuse unchanged journal/cache data and include representative synthetic evidence. The physical write-volume counter and paired sustained-scroll measurements remain open. |
| Linked image commands, floating screenshot tray and moved resource visibility | Nov 27 packaged Mac image/tray and Mac/Linux move results exist. D02-08 includes current packaged drag evidence. Physical browsing, tray and resource moves remain part of the applicable target checks. |

The memory vault paragraph on Nov 30 is an open design question. The Nov 30 Windows launch timeout is a diagnostic and its cause remains unverified.
