# Nov 30 implementation

The combined 0.2.49 source adds New Chat context recovery to the Apple and web changes described below. The earlier Apple packages at `5683775e` include DeepSeek, provider picker preferences and the Claude Code sign-in changes. The earlier web deployment at `fff0954f` includes the project tab synchronization fix. [Installations by device](rollout.md) · [Nov 30 release plan](../../2026-11-30-release-plan.md)

### Combined build at `3be9f67f`

The full Node suite passed 2,095 tests with four skips. The static check, 21 web JavaScript tests and 127 PHP tests passed. The paired Electron fixture interrupted a Send acknowledgement and recovered the single chat created on the owner. Authenticated web automation exercised the same recovery through the encrypted relay. iPhone and iPad simulator tests edited a draft, refreshed its real source selection and sent it successfully. Two additional iPhone regressions covered a multiline composer draft and explicit Send after attachment selection.

The signed native build is `2611.30.3`. The Apple silicon preview has source fingerprint `8f0b0b82936123355724a2c78ed7766c16e8e66b8ce3748e6bc50aacb18e13f4`. Its extracted package passed strict signing checks and started against a disposable profile. The production web deployment passed all 14 endpoint checks and all 52 public asset hash checks. [Current rollout evidence](rollout.md)

Two sustained scrolling runs kept all 220 dormant tabs unloaded throughout 25 samples each. During a concurrent updater rehearsal, the main event loop paused for 321.1 ms. The trace recorded no overlapping owner API call and measured a maximum state flush of 2.4 ms. With package I/O paused, the same signed executable rendered 14,401 frames in two minutes, with a 66.1 ms maximum main-loop delay and zero frames over 50 ms. The cause of the first pause remains open.

## Included in this build

| Item | Behavior | Verification |
| --- | --- | --- |
| N30-31 | Desktop, web, iPhone and iPad offer a draft-specific refresh when instructions change. The selected owner rescans the sources Send will use. A paired client can reconcile a previous Send with the owner before the user sends again. | The release fixtures cover edits to shared instructions, missing selections, scoped Send receipts and preservation of the unsent draft. [New Chat context](../../context-loading.md#refreshing-a-new-chat) |
| N30-29 | A sub-agent opens at its latest message. Scrolling up holds the visible line through live updates and earlier-page loads. Prompts and replies use chat Markdown. Tool output starts collapsed and expands into the transcript. **Latest** resumes following. | Electron and an authenticated web client using a disposable paired owner exercised a 90-event transcript, expanded 120 lines of output, received more progress, loaded earlier history and returned to the parent. Unit coverage includes a reply that starts streaming before a tool finishes and journal retention across page boundaries. |
| N30-05, N30-17 | iOS retains live browser views up to the configured limit. Selecting an iPad workspace returns to its last selected project or tab. | iPhone and iPad simulator tests used seven real WebKit form pages, checked text, selection and scroll, and exercised eviction, a lower configured limit, page loss and simulated memory pressure. The iPad UI also switched between two pages three times and checked that neither reloaded. |
| N30-09 | The native Agents control sits in the chat header before run status. | Checked in the iPad reader UI test. |
| N30-20 | Closing a browser tab succeeds after its native page disappears. An exact tab ID resolves the owning window and project, including stale saved aliases. | Two-window Electron regression checked an already-committed close, rejection and retry, unloaded tabs and a neighboring draft. Ambiguous live matches require an explicit window. |
| N30-23, N30-24 | Clickable controls use the theme hover color. Two-finger back and forward use the app-wide 100 ms pause, configurable from 50 to 400 ms. | Hover checks covered the app and project strips, browser and feature controls, keyboard focus, disabled controls and web touch emulation. The [gesture acceptance](../../2026-11-30-release-plan.md#n30-24--pause-before-a-two-finger-swipe-changes-tabs-or-browser-history) includes real remote input devices. |
| N30-25, N30-26 | Expired notices stay in history. The top-level Notifications button opens a right-side panel with actions and per-item clearing. | Mac Electron and Laravel web tests covered outside click, Escape, stable tab dimensions, retained drafts and clearing across reload. An old website event stayed unread in history. One fresh event opened its originating website. |
| N30-28 | Desktop and web support contextual dictionary lookup with Google search beside the originating tab. | Six native open/dismiss cycles returned to the starting window and renderer counts. Search preserved the complete query, tab placement and Incognito profile. iOS, native PDF selection and standalone cross-origin web frames remain open. |
| N28-04 | Chat-created Markdown tabs recognize current and legacy file records. File errors appear inside the tab with a retry action. | The Electron fixture verified the rendered heading and body, selected the same project document after a cold restart and repeated the authorized Open action. The session retained one document view and its original owner path. |

## Build identity

The follow-up Apple packages use commit `5683775edc61dceb7f26935d33ef827d79ea7fa1`. The signed arm64 Mac build is `5683775edc61+src.d1034361df83`, with updater package SHA-256 `42398760401fa1f3ed782e01b65094fe50b479987debb53109463a3e41a151f2`. It passed isolated packaged startup and the Screenshot Share signature and entitlement checks. The iPhone and iPad share native build `2611.30.2`. Its Release executable SHA-256 is `fbbdfaac95c8226ee3e593f3b99b0b7b86085742ad697a7db17da8fc2951d41f`. The strict signature, provisioning for both devices, push entitlement, native provider controls and matching arm64 debug symbols passed. [Provider follow-ups](../../2026-11-30-release-plan.md#n30-30--connect-deepseek-and-choose-which-providers-appear-in-chat) · [Device rollout](rollout.md)

For those follow-ups, the Node suite passed 2,088 tests with four skips. Desktop and web fixtures exercised provider setup, saved selections and changes in pricing across a tariff boundary. The web production build passed. On an iPhone simulator, all 22 native projection tests and the focused owner picker test passed.

The signed Mac package passed the provider setup and chat picker checks with synthetic accounts. Its disposable in-place upgrade and rollback after an injected health failure each preserved chat events, settings, both directions of browser history and operation receipts. Each resumed the original chat once. All 31 focused provider tests passed serially. One Claude fixture exceeded its 50 ms deadline during a concurrent run.

All six short scrolling scenarios passed on the signed follow-up. The first two-minute run recorded a 145.4 ms main-loop delay in the quiet period after wheel input stopped. A separate two-minute run of the same workload passed the 100 ms limit with a 55.8 ms maximum. Its 14,446 frames had a 9.3 ms p99 and a 10.5 ms maximum. All 220 dormant tabs stayed unloaded across 25 samples. The cause of the first pause remains open.

An isolated Mac profile verified DeepSeek sign-in, reloaded the API key from protected storage and discovered Flash and Pro through the authenticated model catalog. One live Flash chat returned the expected reply. Run Details showed the same estimated USD cost for the turn and the chat using the published off-peak rates. Recurrence of the original Claude sign-out still needs testing on the affected account.

### Earlier Apple candidate at `fff0954f`

The first signed Build Mac build used Electron 44.11.5. Its build revision was `fff0954f5d28+src.d10808c2e2e1` and its source fingerprint was `d10808c2e2e1b8f5300210c8dffa92988860c9e474367dedc199be277313942c`. The packager verified 726 runtime files and embedded the signed Screenshot Share extension. The earlier unsigned performance comparison used build `98ea3ec58e16+src.34ebb29b8807`.

All seven packaged smoke checks passed. The app started in 8.7 seconds and listed 19 models with a synthetic Keychain. The update rehearsal began with a byte-verified copy of the installed 0.2.48 package. The independent helper installed 0.2.49 and confirmed renderer health. A second rehearsal injected a failed health check and restored the prior package. Both retained earlier chat events, settings, full browser Back/Forward history and operation receipts. The original synthetic chat resumed exactly once in each case.

The iPhone and iPad share an arm64 device archive of version 0.2.49, build 2611.30.1, from the same source commit. Its signature, provisioning for both enrolled devices, development push entitlement and matching debug symbols passed. Verification included 105 source and resource inputs and the release notes in the signed app. It supports physical devices running iOS or iPadOS 17 and later.

## Validation scope

The combined source passed 2,095 Node tests with four skips and passed the repository static check. The initial full run used a temporary directory whose Unix socket path exceeded the macOS limit. The affected updater test and the full suite both passed in the normal temporary directory. The local Electron composer and paired desktop fixtures exercised an edited shared instruction, an unavailable source, draft preservation, an explicit Send after refresh and recovery of a deliberately dropped acknowledgement. The paired owner created one chat.

At `fff0954f` the focused tab suite passed all 115 tests. The full repository suite passed 2,064 tests with four skips. Static checks passed. The notification API suite passed 26 tests with 335 assertions. An Electron fixture exercised both desktop notification panels, including rapid reopen, Escape, clicking outside, theme colors, and keeping a form visible underneath the panel. Desktop and web fixtures used synthetic local data. Actual Life delivery, physical iPhone and iPad behavior, and Windows and Linux packages require separate verification.

The owner routes a Proteus-managed child’s stream to clients watching its parent. A loopback test with fallback polling disabled verified the desktop event and the web delta. An unrelated watcher received zero frames. The iPad reader UI test exercised Markdown, collapsed output, earlier pages, a swipe away, **Latest** during scroll deceleration, and return to the parent. An iPhone simulator regression verified the owner’s streaming sequence format, ordering of older journals and preservation of newer message text when a delayed history page overlaps it.

Life Instant Messages and MeshCentral Remote Desktop are still design and implementation items. Their idle, active and teardown costs need measurement once the services exist. The remaining items in the release plan retain their individual acceptance criteria.

## Performance measurements

The comparison uses an isolated preview profile, synthetic chat history and the same ten-core arm64 Mac running macOS 27.3. CPU is a percentage of one core. Process working sets include shared pages, so their sum can exceed unique physical memory. The idle fixture counts windows and web contents before and after the workload. It samples CPU and memory outside the event-loop measurement.

To repeat the measurements, set `PROTEUS_TEST_EXECUTABLE` to the built app’s executable and run these commands one at a time from the repository root. For an isolated two-minute measurement of project tab synchronization, use `--sustained-only --api-timing --content-timing --assert` as the scrolling test’s options after the executable path. Adding `--long-frame-profile` records the scripts Chromium associates with slow shell frames.

```sh
node test/feature-resource-profile.mjs --executable "$PROTEUS_TEST_EXECUTABLE" --agents --notifications --assert
node test/scroll-smoothness-profile.mjs --executable "$PROTEUS_TEST_EXECUTABLE" --sustained --assert
```

The frozen reference at `c65191da` spent 2.77% of a core in Electron main during the first 60-second Home interval and 2.99% after 12 Chats/Home switches. Across surviving Electron processes the values were 3.14% and 3.57%. The working sets at the end of those intervals were 684 MiB and 597 MiB. The first idle interval’s longest main-loop delay was 55 ms. The second reached 112 ms, above the 100 ms release limit.

A repeat of the frozen reference overlapped other work on the build Mac. Its main-loop maxima were 433 ms before navigation, 194 ms during navigation and 420 ms afterward. These runs show substantial variation on this host. A separate two-minute reference scroll kept 220 dormant tabs unloaded, with a 9.3 ms page-frame p99 and a 69.3 ms maximum main-loop delay.

An intermediate Mac package recorded 427 ms of main-loop delay in the browser-feed scenario. That interval included zero browser state flushes, zero thumbnail writes and zero page long tasks. The same scenario in a separate CPU-profiler run reached 29.8 ms. The main and host renderer profiles both spent most of their samples idle. Two other scenarios in that diagnostic reached 114.7 ms and 112.7 ms. The samples do not establish the cause of the outliers. The intermediate two-minute fixed-content scroll had a 9.3 ms frame p99 and an 83.8 ms main-loop maximum with all 220 dormant tabs still unloaded.

In the first complete feature profile, reading a 90-event agent conversation, expanding output, receiving live updates and inserting earlier history produced a 24.1 ms maximum main-loop delay. Opening and closing Notifications 12 times on Home reached 175.8 ms when each opening created a native window. That measurement prompted a change to use the app’s existing renderer on Home and other app-rendered screens.

The revised package passed the 100 ms main-loop limit in every phase of the feature profile. Home, Chats and the agent reader used the existing app window. With a website visible, Notifications opened a native overlay to keep the embedded page in place.

| Mac workload on the revised package | Main-loop p99 | Longest main-loop delay |
| --- | ---: | ---: |
| Home idle for 60 seconds | 12.4 ms | 27.9 ms |
| Switch between Chats and Home 12 times | 14.7 ms | 16.8 ms |
| Open and dismiss Notifications on Home 12 times | 18.0 ms | 38.4 ms |
| Open and dismiss Notifications over an embedded browser six times | 53.2 ms | 63.8 ms |
| Read live agent updates, expand a tool, load older messages and jump to Latest | 12.1 ms | 15.2 ms |
| Return Home and idle for 60 seconds | 12.9 ms | 44.5 ms |

Before using these features, Electron main averaged 2.75% of one core and all surviving app processes averaged 3.14%. During the final Home interval they averaged 2.73% and 3.23%. The two idle intervals ended at 669 and 608 MiB of summed working sets. Both ended with one app window, one web content and four Electron processes.

A separate run left a running child’s transcript open for 60 seconds with no incoming messages. The reader made zero additional transcript requests. Electron main used 2.62% of one core with the reader open and 2.72% on Home before opening it. All app processes together used 3.29% and 3.13%, respectively. The working set ended at 593 MiB with the transcript visible and returned to 498 MiB after closing it, matching that run’s initial Home sample. The live reading and paging test in this run reached 16.4 ms. Every phase passed the main-loop limit.

In the sustained scrolling suite on the revised package, all six short chat and browser scenarios passed. The two-minute fixed article had a 10.3 ms frame p99 and a 32.0 ms maximum main-loop delay. Five of its 14,304 frames exceeded 50 ms, above the allowance of two. The longest took 91.5 ms. The page recorded zero long JavaScript tasks. All 220 dormant tabs stayed unloaded for all 25 samples. The eight sampled Electron processes went from 1,860 to 1,387 MiB of summed working sets.

An independent repeat on the same package passed every existing limit. All 14,400 fixed-article frames finished within 10.4 ms. The page-frame p99 was 10.2 ms and the longest main-loop delay was 50.5 ms. All 220 dormant tabs stayed unloaded. The first run’s frame hitch remains an intermittent release finding.

The app renderer behind the browser also recorded 18 long tasks on the reference build and on each candidate run. On the candidate repeat these lasted 230–256 ms. Their completion times matched the app renderer’s slow frames while the embedded page continued scrolling smoothly. A third run enabled Chromium’s Long Animation Frames attribution. It observed 19 slow shell frames and associated 18 with the continuation following `response.json()` in the desktop API helper. The longest attributed script lasted 259 ms and reported zero forced layout. The trace led to the project tab synchronization measurements below. The embedded article rendered 14,400 frames in this diagnostic run, with zero above 50 ms and a longest main-loop delay of 47.7 ms. [Desktop API helper](../../../public/app.js#L394)

### Project tab synchronization follow-up

The project tab list returned 225 records, including 220 dormant browsers. Parsing the 161 KB response took 0.2–0.3 ms. Applying it in the app renderer repeatedly scanned the local tab list to find each owner ID, rebuilding browser metadata and normalizing URLs along the way. Four steady updates took 233–249 ms each. Each update performed 26,553 identity lookups and 26,778 full tab projections.

The revised renderer indexes tab identities and their local aliases once per pass. It checks for a concurrent move before applying the owner’s order. Seven steady updates in the same fixture took 3.3–7.3 ms, with 452 identity lookups and 231 full tab projections per update. The short run recorded zero app-renderer long tasks and kept all 220 browsers unloaded at all 11 samples. The scrolling page recorded 5,759 frames with a 10.2 ms p99 and a 10.4 ms maximum. A separate 127 ms delay in Electron’s main process occurred after the scroll phase and exceeded the 100 ms whole-run limit.

### Signed Build Mac performance

All six standard scrolling scenarios passed on the signed `fff0954f` app. Browser pages had frame p99s of 10.2–10.3 ms, zero frames over 50 ms and main-loop maxima of 19.7–39.6 ms. Streaming chat had a 48.5 ms maximum frame and a 14.9 ms main-loop maximum. The static chat had two slow frames of 209.9 and 224.8 ms, reaching the test’s allowance of two. Its renderer reported zero long tasks and its longest main-loop delay was 49.7 ms. The timing data did not establish the cause of those two frames.

The signed two-minute test passed. The article produced 14,406 frames with a 10.3 ms p99 and an 11.8 ms maximum. Both the page and app renderer recorded zero long tasks. Electron main reached 79.2 ms. All 25 samples found all 220 dormant tabs unloaded. Five Electron processes used 1,111 MiB of summed working sets at the start and 1,113 MiB at the end. An owner rename updated the correct dormant tab, preserved the active article and kept all 220 native pages unloaded.

Fourteen steady updates of the 225 project tabs took 3.6–7.1 ms each. Every update used 452 tab identity lookups and 231 full projections. The initial asynchronous update took 275.8 ms of elapsed time and the app renderer recorded zero long tasks during it. In a separate 38-second probe, the rename and tab checks passed and Electron main reached 104.1 ms, above the 100 ms limit.

A 48-second diagnostic correlated V8 main-thread stacks with timer delays on the signed app. Its longest main-loop delay was 39.6 ms, the longest embedded frame was 10.4 ms and the shell recorded zero long tasks. The earlier 104.1 and 127 ms delays did not recur in that trace. Their cause remains open.

All seven feature and idle phases passed on the signed app. Opening Notifications 12 times on Home reached 32.3 ms of main-loop delay. Six openings over a browser reached 46.3 ms. Live agent updates, history loading and **Latest** reached 12.5 ms. The idle agent reader made zero transcript requests in 60 seconds. Returning Home restored one window, one web content and four Electron processes.

| Signed app during each 60-second idle interval | Main CPU, % of one core | All surviving app processes, % of one core | Ending summed working sets | Longest main-loop delay |
| --- | ---: | ---: | ---: | ---: |
| Home before interaction | 2.56% | 2.89% | 702 MiB | 37.3 ms |
| Agent reader with no incoming messages | 2.82% | 3.53% | 551 MiB | 44.6 ms |
| Home after interaction | 2.64% | 3.06% | 518 MiB | 42.2 ms |

### Web deployment package

The web client passed 19 JavaScript tests and the web application passed 127 PHP tests with 1,233 assertions. The production build at `fff0954f` identified the complete source commit, resolved all 51 asset references in its manifest and loaded 96 application routes with the 111 production PHP dependencies from the lockfile.

The site's standard builder produced an 8,558,992-byte archive from that pin. All 9,279 manifest hashes matched the archived files. The archive met the receiver's size, path and member-count limits and contained the same 18 migrations as the last deployed web source. A fresh unpack passed Laravel's configuration, route and view cache commands with disposable SQLite data. The health and login pages returned HTTP 200, a protected page redirected to login, and the JavaScript response matched the compiled asset byte for byte.

### iPad browser memory

On the iPad Pro 13-inch (M5) simulator, a fresh XCTest process measured its own memory before opening seven WebKit forms, immediately after loading them, and immediately after each trim.

| Resident browser views | App physical footprint | App resident set |
| --- | ---: | ---: |
| Before opening | 45.5 MiB | 376.2 MiB |
| Seven loaded | 56.6 MiB | 432.9 MiB |
| Limit reduced to three | 56.7 MiB | 433.4 MiB |
| Two after simulated pressure | 56.8 MiB | 433.5 MiB |

View eviction released the expected tabs. The process retained its allocated memory during these immediate samples. The figures include XCTest overhead and exclude WebKit’s separate content, network and GPU processes. Total memory cost on physical hardware is still open.
