# Nov 27 release plan

Implementation is open for 0.2.48. See the [implementation record](releases/2026-11-27/implementation.md) and [rollout by target](releases/2026-11-27/rollout.md).

## N27-01 — Resolve a browser-history conflict from the update chat

Work Mac verified and staged a signed update. The first checkpoint returned it to **Prepared** and referred to a **Vulnerability Research** browser notification the user could not find. Desktop observations worked, but the driver refused input before and after an app restart. After restart, the affected project tabs appeared aligned across three windows with no pending navigation, while the job still displayed the earlier error. One handoff of the same job ran the normal preservation checkpoint again and found a conflict in **General**. The operator stopped at **Prepared**, revision 7. The installed build remained `d615fe25b8e2+src.942322162e61`. No installation or post-install checks took place, and no URLs were opened.

- Bind the update chat and its notification to the exact owner-held conflict, owning computer, window, and workspace or project scope. Show the user enough to choose without sending either private URL to the chat, agent, notification, or receipt. Keep active conflicts discoverable from any app window and when notification filters or read status would hide the original alert. Link directly from the job to its conflict review.
- Recheck the current owner state after a restart. Distinguish a current conflict, a previous checkpoint error whose conflict has cleared, a changed conflict, and a check the owner cannot complete. A clean tab list or missing notification cannot establish convergence. Offer an owner-supported recheck of the real checkpoint and report each blocking scope it verifies.
- Offer **Preserve both**, **Keep saved history**, and **Defer update**. Preserve both keeps the existing saved history and preserves both exact destinations in the affected scope. If the user chooses separate copies, create one new tab per distinct destination in that project using the correct profile. Keeping saved history retires only the selected pending action and retains its recovery record. Deferring keeps the conflict and staged package available for review.
- Let a human answer in the local or paired update chat. Bind the choice to the owner, job, exact conflict, and current revisions. Apply it through an owner-side action without desktop input. Keep URLs and recovery records on the owner, and return a durable receipt keyed by a stable operation ID. Reconcile interrupted or repeated decisions without opening duplicate tabs or replaying navigation. Require fresh review if the job or conflict changed.
- Verify that the selected change took effect and the per-window checkpoint converged. Then re-arm the same signed job with a fresh revision and the preserved checkpoint. Keep the normal idle, preservation, restart, and recovery checks. If the checkpoint finds a new conflict, leave the job prepared and request a fresh decision for that conflict before another handoff. Report any unavailable owner window and let the user return to the same review.

### Recovery for the installed Work Mac build

The staged update runs its preservation checkpoint inside the currently installed app. The installed resolver can copy a pending page into the main tab strip from its originating window. It has no paired action to review the exact conflict or copy both destinations into the affected project. The original renderer holds the pending operations and the owner holds saved history. The scope name in a stopped update receipt is insufficient to identify the affected tab or its pages. Notification recording is asynchronous and can fail independently of the checkpoint, so the repair must locate the conflict from the active synchronizer.

- Qualify a separately signed repair session against the exact installed build and a disposable copy of the owner and renderer state. Preserve the app origin and window identities needed to read the existing outbox. Require an idle, clean shutdown and a verified cold recovery copy before any owner-side trial. Keep the installed application and staged job in place. Disable normal background work in the repair session.
- Resolve only the verified project, window and tab identities. Bind the decision to the owner revision and pending operation identities. Save unloaded copies in the affected scope with their original profiles, verify durable owner records and exact selected destinations, and keep the original histories in recovery before retiring the matched pending request. If a copy fails or the conflict changes, keep the pending request available for review.
- Verify a clean exit and reopen of the existing application before re-arming the same staged job. An absent or ambiguous conflict requires a read-only diagnosis. Leave the job prepared if the checkpoint finds another conflict or if either history cannot be recovered. Use normal updater handoff and post-restart verification.
- The signed history fix preserved both complete histories, selected entries, profiles and project placement across a restart of the archived original app on generated data. A missing-entry test retained the unresolved request. A packaged retry after a lost acknowledgement and a cold restart verified the two durable copies. A disposable prepared job also verified that a separately launched full application cannot review a job belonging to the original installation. The remaining qualification covers a repair session supported by that owner and a verified local cold backup. [November 28 qualification](releases/2026-11-27/rollout.md)

The work Mac's original signed 0.2.47 job subsequently completed using the installed app's notification flow and owner-local preservation checks. The owner verified the seven General histories in each set after restart. Acceptance of the separate repair session and paired update-chat flow remains open. [Installed outcome and verification limits](releases/2026-11-27/rollout.md#current-rollout)

### Acceptance

- Reproduce a conflict before restart on a paired owner. Resolve it from the update chat without desktop input. Verify the exact destinations and profile on the owner, original history and recovery records, one tab per requested distinct destination, absence of private URLs in returned data, and the same job reaching post-restart verification.
- Exercise **Keep saved history** and **Defer update**, a missing owner or window, stale revisions, duplicate responses, interrupted apply, and conflicts in multiple scopes. Check discoverability from a different window with filters or read status that hide the original notification. Verify that a restart distinguishes stale and live blockers, a new conflict gets a fresh review, and an unanswered or stale decision leaves the update prepared. Preserve unrelated tabs, histories, and jobs.

## N27-02 — Verify private source transfers in the signed-in browser

The Windows builder downloaded the approved Nov 22 source archive from the newer private draft using its signed-in Proteus browser. The downloaded size and SHA-256 matched the release owner's pin. An older draft used the same filename with a different digest. The verified download establishes the transfer route. Source-content verification and the native build are still separate steps.

- Use the already authorized browser profile and exact private draft when the native builder cannot use its configured scoped CLI login. Match the repository, draft, asset ID, and expected hash from the release owner. Use the browser's ordinary download controls and keep the archive in the builder's private staging area. Keep credentials in their existing profile or credential store.
- Verify the downloaded size and compute SHA-256 locally before extracting. A same-named asset with a different hash must never reach extraction or build. Compare the extracted source and its provenance against the pinned commit before activating an isolated build folder. Record the transfer and source verification separately from native build and acceptance.
- Keep private draft links and transfer receipts in the operator's release record. Continue to use the signed `downloads.proteus.example` release catalog for consumer installations.

### Acceptance

- With the browser already signed in and the scoped CLI unavailable, transfer the exact pinned asset using ordinary permissions. Confirm local size and SHA-256, verified source provenance, and activation only in the isolated builder folder. Confirm a different draft with the same filename, a partial download, and a hash mismatch stop before extraction or build.

## N27-03 — Set up Codex on a clean Intel Mac

A clean Intel Mac with Proteus 0.2.47 and no previous Codex installation reported a generic sign-in failure before any browser page appeared. The shipped x86_64 bundle contains the Proteus adapter and no Codex executable. The adapter tries to start an existing Codex app-server before requesting the ChatGPT sign-in URL. An isolated test using the shipped adapter reproduced the failure and absence of a URL when the executable was missing. The live machine's exact launch error remains unverified.

- Check for a runnable, compatible Codex executable before starting sign-in. On Intel Macs, discover both `~/.local/bin/codex` and `/usr/local/bin/codex` directly, including when Proteus starts from Finder with a limited `PATH`. Reuse a compatible installed or explicitly configured runtime and its existing authentication. Distinguish a missing executable, an incompatible architecture or macOS version, and a launch or protocol error. Give each a specific recovery action without exposing credentials or sign-in URLs in logs.
- When no compatible runtime exists, offer **Download and install Codex CLI** from the Codex provider sign-in screen. With the user's approval, download the official x86_64 artifact for the owning Intel Mac, show progress and retry options, and verify publisher provenance, artifact integrity, and macOS compatibility. Install the CLI in per-user storage and verify app-server startup before continuing to sign-in. The guided route requires neither Homebrew nor a separate Node installation.
- Once the runtime is ready, continue ChatGPT subscription sign-in and open the validated URL through the user's configured browser. Keep an **Open sign-in page** action available if automatic opening fails. Confirm the account and refresh the models after callback completion.

### Acceptance

- Launch the signed Intel app from Finder and test each location independently. With a compatible CLI present only at `~/.local/bin/codex` or only at `/usr/local/bin/codex`, verify that Proteus detects and uses it without prompting for a download.
- Start from the signed Intel installer on a clean Intel macOS account with no Codex, Homebrew, Node, or prior credentials. From the Codex provider screen, verify guided download and installation, browser launch, ChatGPT sign-in, model discovery, and a successful first Codex chat using the subscription. Repeat after restarting Proteus and verify the same working runtime and account are reused.
- Exercise an interrupted download, an invalid or wrong-architecture artifact, and a runtime that fails to launch. Verify practical recovery messages, safe retries, and preservation of an existing working installation and sign-in. Verify the existing Apple silicon sign-in path still works.

## N27-04 — Keep related Incognito tabs in the same session

The current desktop implementation allocates a separate temporary partition for each new Incognito tab. The browser's **Page menu** also requests an extension list before showing its actions. That path hashes the session's storage path, which is `null` for an in-memory partition. A hash call with that input reproduces the reported `ERR_INVALID_ARG_TYPE` toast.

- **+ → Incognito tab** starts a fresh, isolated session each time. **Open Link in Incognito Tab** from an ordinary tab also starts a fresh Incognito session.
- A new tab opened from an Incognito page inherits the originating tab's session. Cover **Open Link in Incognito Tab**, background link opens, and permitted site-opened tabs or pop-ups. Use the tab that initiated the action even if the user selects a tab from another session before the destination opens.
- **Add tab to left** and **Add tab to right** on an Incognito tab create an adjacent Incognito tab in that same session. Keep the insertion slot and originating container. Apply these rules to desktop and the equivalent iPhone and iPad actions.
- Keep the white outlined **Incognito** badge in the desktop browser bar. Replace the green **Incognito** text beside the address with a randomly generated session label such as `ABW571`, formatted as three uppercase letters followed by three digits. Assign it once per session, avoid duplicates among open sessions, and display it on every tab in that session. Treat it as a local display label.
- Share sign-in cookies and site storage among tabs in one session. Keep that session in memory while any of its tabs are open, including unloaded tabs. Clear its data and release its partition or data store when the last tab closes. Keep different Incognito sessions and ordinary profiles isolated, and leave private sessions out of saved tab state and history.
- Open the Incognito **Page menu** with actions supported for its temporary session. Keep page scale and site version available independently of extension discovery. Handle an in-memory session's `null` storage path before calling the persistent extension loader.
- Qualify optional desktop extension support, starting with Bitwarden. Use a per-extension **Allow in Incognito** setting, off by default, in Browser Preferences for the associated profile. Keep an explicitly enabled extension scoped to the Incognito session authorized to use it. The bundled Electron version rejects extension loading in in-memory partitions, so fixing the null-path error alone cannot enable Bitwarden. Investigate a compatible way to run the extension while preserving session isolation and cleanup. Report unsupported extension actions clearly and keep the Page menu usable.

### Acceptance

- Start two sessions separately through **+ → Incognito tab** and verify isolation from each other and an ordinary profile. Verify that the toolbar shows the white outlined badge and a distinct green label for each session. Set a cookie and site-storage marker in one session. Verify that its linked tabs, allowed popup or new tab, and both adjacent placements inherit both the label and the data. Repeat after switching the selected tab to the other session while a creation action is in flight.
- Close the originating tab and verify the remaining tabs still have the session. Close the last tab and verify cleanup. Relaunch the app and confirm that private tabs, history and session state are absent.
- Open the Page menu on loaded Incognito tabs in root, project, and Team Tools containers. Verify that the menu stays over the page, supported actions work, and the reported error does not recur with no extension enabled, with a supported extension enabled, or when an extension is unavailable. Exercise the equivalent native tab creation paths on iPhone and iPad.
- For Bitwarden, qualify opening the popup, unlocking a test vault, and autofilling a test sign-in after explicit opt-in. Verify that revoking access removes the extension from the authorized Incognito context and that its session data does not cross into another session or survive closing the last tab.

## N27-05 — Finish Nov 22 rollout and live acceptance

Nov 22 closes at 0.2.47 with the following work deferred. Use the [Nov 22 rollout record](releases/2026-11-22/rollout.md) and [implementation evidence](releases/2026-11-22/implementation.md) as the baseline. Reuse a compatible signed package if it already meets a deferred installation's requirements.

- The work Mac and both Windows computers reached 0.2.47 and subsequently installed 0.2.48. On the Windows consumer, the standalone setup completed after one verified cold backup. The original supervised job records the earlier timeout and cancellation. [Current rollout receipts](releases/2026-11-27/rollout.md#current-rollout)
- Complete live desktop preservation and performance checks. Verify full Back/Forward history, source selections, reading state, pairings, and desktop control where outstanding. Exercise Shared Follow and remote chat scroll stability on paired Macs and Windows, including independent controller navigation. Measure sustained scrolling and descriptor reads, profile the remaining main-thread stalls, and reconcile the held chat-control deliveries with owner review. Qualify terminal history, input receipts, PTY continuity, transcript access and long noisy workloads on Windows. Keep the original Windows interruption cause open until there is direct evidence.
- Complete physical iPhone and iPad and authenticated web acceptance. Cover attachment and Photos flows across a folder approval and continuation, keyboard and overview transitions, preview zoom and dismissal, browser thumbnails and tab menus, strip positioning, Chats presentation, reconnect and push delivery. Verify the iPad's browser and document restoration, and Slack notification deduplication and routing to the recently used tab across senders. Verify automatic Live Browser Follow during a real Playwright run.
- Review live file and folder references, owner and workspace folder approvals, remote Files and read-only Obsidian Bases, chat headers and cross-client drafts, schedule access reset, terminal grants and launch, and browser controls on the applicable targets. Repeat the mobile new-chat approval and attachment tests through the interaction that the earlier simulator runs could not reach. Qualify first-install Codex on Intel through N27-03 and complete live Intel Follow acceptance.
- Run the scheduled digest unattended. Verify complete connector coverage, prior-day and backlog reconciliation, output propagation, and ordinary saved approvals. Check other affected schedules against their own workflow outputs. Complete the opt-in Claude sign-in and setup-token pilot on an authorized owner account.
- Reconcile any still-held release maintenance in the owning tools. Verify current public download retention, owner recovery limits, and any remaining deployment test or cleanup evidence without discarding active recovery generations or unique records.

## Controller, performance and interface scope requested at implementation

Coordinate native builds from Build Mac. Allow explicitly designated paired machines to exchange pinned source snapshots, native packages and builder changes in both directions. Keep publication on the control machine. Preserve the private draft route and make Windows repository health independently observable. Keep release-only grants separate from ordinary pairing and general tool approval.

Review all unit-test suites and their uncovered live behaviors. Measure browser memory, scrolling and repeated identity work with realistic tab counts. Add All Chats on iOS, align the compact controls with desktop, preserve accessible touch targets and organize Engine Room settings by task.

The physical iPhone also lost the app navigation controls and project tab strip after the operator opened this release chat’s folder-approval notification. Cover a live notification route into the owning project, return to Files, switch tabs and open the drawer in the same session. Include the corrected iOS target in device acceptance.

Close the active tab into the next visible sibling on desktop, iOS and web. At the right edge select the nearest left sibling. Exercise background closes, mixed resources, bulk removal and reordered project tabs.

Reproduce the iPhone performance report by closing project tabs and entering Browser Profiles. Measure writes from the tab journal and remote chat caches, exercise cold recovery of real changes, and verify responsiveness on the affected phone after the guided update.


### Browser and project navigation follow-up

- Add image actions to the native browser context menu and keep link actions available for linked images.
- Float the Mac Screenshots tray over the browser. Keep the webpage dimensions and the controls around the card available while the tray is open or collapsed.
- When a resource moves into a project, reveal its owning workspace in the top strip. Preserve its live identity, existing project selection behavior and the user's location after cancellation or a failed move.
