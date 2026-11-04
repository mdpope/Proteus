# R37 — rollout complete; release closed

Application source is frozen at `4bbec8cadc9c24916cc7514ead9b1b53f5a6051d`.
Mac, Linux and Windows packages passed their platform qualification, source integrity and original publisher-signature checks. Windows transition checks use simulated installer calls and retain the prior qualification of the unchanged installer recipe; its installer is Authenticode unsigned.

Build Mac and Linux run the final R37 builds with verified owner health and independent installed package hashes. A fresh host macOS strict signature check passes; the earlier restricted-check trust failure remains recorded. Mac drafts, permissions, sources, pairings and window layouts compare identically; no prior navigation tab, history-entry or navigation-receipt IDs are missing. Source-library scan metadata refreshed; three reading-position records changed after restart and remain separately classified. Linux's six changed browser view IDs explicitly map to the same durable tab IDs, saved histories and logical selections. The final Linux database comparison also passed: all six navigation keys and selected entries match, and all 61 prior history rows are identical in relative order. Three reading-position changes retain an unresolved cause; no product regression is established.

All three final desktop releases are published: 32 files match the publication receipt, all 22 activated catalogs/pages match HTTPS hashes, and the immutable Windows artifacts passed independent HTTPS hashes alongside the unchanged Mac/Linux verification witness. Both Windows targets now run that exact release with verified owner health. The primary Windows installed package independently matches across 7,389 files; all five history tabs, 20 entries and 65 receipts match, as do inspected projects, drafts, sources, permissions and pairing bytes. All 62 prior reading keys remain, with three new keys and some changed values; all four prior scope IDs and eight prior tab memberships remain, with one new scope and membership. Closed identities and draft maps match in the original scopes. The changed window ID belongs to the added scope; complete logical selection preservation is not separately established. Its audit mistakenly opened an original recovery SQLite database and created two sidecar files, invalidating that recovery’s inventory. An in-memory comparison proved every original receipt-covered file unchanged. The two exact extras were quarantined under exclusive native file access, and the original recovery receipt and both retained recoveries verify again. The original failed audit and quarantine records remain preserved; no baseline or journal was rewritten. The secondary Windows independent audit matched all 7,390 candidate entries; its only extra file is the expected installation uninstaller. Projects, layouts, selections, sources, permissions, pairing and reading files match, and both copies of the navigation tables contain zero prior rows. No shared draft file or legacy browsing-history file exists in either captured or current app home. Both saved window-session files and all four layout snapshots are byte-identical, including stored history and selection fields. Two verified recoveries remain. Its Cua Driver remains absent; the operator explicitly deferred setup and desktop-control verification to [Nov 3](../../2026-11-03-issues.md#windows-desktop-control-setup), removing this item from Nov 2 closeout requirements. The secondary Mac now runs the final release with verified owner health, two verified recoveries, a clean applied maintenance plan, and a successful Cua window observation with both required permissions. All 9,504 installed file/link records match and normal host strict signature verification passes after confirming the Mac is unlocked. All 11 projects, memberships and ordered tab IDs across 66 scopes are retained; all 2,389 history-entry rows match and all ten saved window-session files retain identical drafts. The two selected-tab rows changed revision only, retaining selected entries. Logical selections match after view-ID mapping; no logical tabs are missing. Nine source-library changes are scan completion times; source catalog refresh/root-status fields changed. Reading retains its 200-entry bound, replacing the oldest key and changing two positions. One of 321 comparable saved-history objects changed for an unresolved reason; full migration acceptance remains unverified. All prior navigation-entry rows are retained exactly. The restricted-context trust failure remains recorded separately.

The final web build is unchanged after qualification. Its first capture stopped at the server recovery-retention guard before activation. Verified superseded payloads have now been retired while retaining the current site, shared data, the verified server recovery and the local recovery pair. A separate retry namespace preserves the failed attempt and runs the normal deployment guards. The final web build activated and all fourteen endpoint checks plus six served-asset hashes passed. Ordinary isolated restore failed; the existing fixed captured-state verification passed before activation. The authenticated session displayed the existing test reply without resending, then another disconnect occurred. That limited result does not establish sustained stability; the residual connection issue remains a Nov 3 follow-up.

Both physical iOS devices and shared Preview simulators retain build `2611.2.10`; they have not been reinstalled. General membership matched the owner in the completed comparison. The actual iPhone test message arrived, but the operator reports poor performance, missing composer growth and one residual disconnect. Those issues and the Mnemosyne redesign are explicitly deferred to Nov 3; see the linked issue and design handoff records. No sustained-stability claim is made.

Public retention now contains only the final Mac, Linux and Windows release directories. Seven signed superseded releases were retired after digest-bound inventory review and verification of every current file; approximately 2.76 GB was reclaimed. Minimal audit envelopes and receipts remain. Catalog recovery retains the two newest verified dates. Device recovery inventories are separate and were not altered by public cleanup. A separate local duplicate-publication cleanup removed 84 verified staging/upload files (2.88 GB logical; 2.87 GB observed free-space gain), retaining and re-verifying the complete final 32-file distribution plus minimal prior metadata and every operation receipt.

A transitional 381-second sample measured approximately 2.94 MB/s outbound, 583 B/s inbound, no congestion events and no recorded closes. Some consumers still ran the prior build during that sample; it is not steady-state traffic acceptance or proof that sustained stability is fixed.

A final 113-second transport sample with the five intended desktop installations updated measured about 1.95 MB/s outbound and 118 B/s inbound, zero new recorded closes or congestion, and zero context.get replies. About 197 MB was pushed state. This remains a short observation, not sustained-stability acceptance; the bandwidth work continues in Nov 3.

The historical sections below retain earlier evidence; they do not supersede this final status. All intended installations are complete. PR 29 merged as `9aa0752cabb10662ee5d4558172b3a3167c2afc3`, remote main was verified, and the operator’s Nov 2 closeout request is complete with the qualified limits and active-use cleanup hold recorded in [closeout.md](closeout.md).

## Historical R37 qualification checkpoint

Final source `4bbec8c` passes 1,489 source tests (four skipped), static checks, 34 focused updater regressions and disposable Electron interaction checks. Its signed Mac candidate passes all ten exact-package UI checks, official extraction and corresponding-source verification. Windows and Linux builders are qualifying the same immutable source. These are package acceptance results, not installed outcomes. Native 2611.2.10 remains installed on both physical devices.

The R36 Mac package is published with verified immutable and mutable HTTPS hashes. Work Mac has handed it off but waits for an older pending approval and browser operation; nothing was cancelled to force restart. the secondary Windows laptop reports Windows and awaits the final Windows package. The web received one acceptance request and the owner produced its exact acknowledgement, but the old web client disconnected before showing the reply. Preserve that failed return path for comparison after the final web deployment. The operator's new iOS performance, composer and residual disconnect observations are explicitly in the Nov 3 queue.

## R36 installed and independently verified; compatible-consumer rollout

The Mac R36 runtime and exact installed tree match the accepted signed package; strict Apple signing verification passes. The owner completed the update and resumed its coordinator. The pre-resume receipt verifies 112 runs, 130,109 events, eight workspaces, 18 projects, 55 scopes, 239 tabs and three windows. Independent cold-to-current comparison retains all prior 494 navigation tabs, 2,518 history entries and 6,524 navigation receipts. Permissions, pairings, source selection and saved layouts are unchanged. All prior shared drafts remain; new reading positions evict only the five oldest entries under the established 200-view limit. Post-restart usage changes are distinguished from migration loss.

Both physical clients retain build 2611.2.10; no repeat installation occurred. Nine signed Mac package UI checks and four source-mode UI qualifiers on each native builder pass. Final Linux/Windows packages and their exact-package acceptance remain open. Authenticated mobile/web sends and incoming traffic must still be checked with updated consumers. Historical updater attention records remain preserved. Mnemosyne redesign is queued for [Nov 3](../../2026-11-03-mnemosyne-handoff.md).

# Historical R36 source freeze and packaging checkpoint

Linux qualification proved that a supported extension-created blank tab can be removed by the first authoritative main-scope read before its creation intent is published. R36 carries intent from actual creation through active/background registration and preserves it across an older snapshot while retaining owner close/move authority. Source validation passes 1,486 tests with four skipped and static checks; the focused regressions and the source extension, authentication and two-window sidebar UI fixtures pass. The controlled native regression now passes both read orderings, inactive selection and owner close/move authority. Replacement-package acceptance remains pending. R35 packages do not contain R36. Source is frozen at `9faf4e1947e07ff47f5bfb80f38850bcb0637e81`. Signed Mac candidate packaging has started; Linux and Windows are qualifying that source before another package build. No publication or repeat physical-device installation is claimed.

The local Mac remains on independently verified R35; both physical mobile clients retain build2611.2.10. Final consumer rollout, sustained native/web transport and message acknowledgements, R25 after full local acceptance, recovery reconciliation, retention and main closeout remain open. Broader Mnemosyne implementation remains deferred.

# R35 local Mac acceptance checkpoint

The local Mac runs `2a5525e8d539+src.5970f442e5bb`. Its owner completed installation, health and navigation preservation with the durable continuation delivered. Independent installed-filesystem hashing and strict deep Apple signature verification match the accepted artifact and original identity. Two current registered recoveries verify. Independent comparison retains all prior history and navigation receipt identities; permissions, shared text drafts, pairings, profile configuration, source selections and saved window layouts match byte for byte. Current reading state reflects ordinary use and the existing 200-view limit: four new views displaced only the four oldest views. Live reading restoration and sustained authenticated transport/message acceptance remain separate checks.

Both physical devices and shared Preview simulators retain native build `2611.2.10`; no repeat installation is required. Linux and Windows packages remain pinned to `a1cf6d4c`, while later test-only harness commits qualify their unchanged bytes. Linux fallback and authentication pass, but intermittent extension-process exit and disappearing synthetic-tab observations block full extension acceptance. Windows passed its source/static, extraction, packaged smoke and publisher checks; its release-specific UI qualification needs ACL-aware disposable fixtures. Its installer is Authenticode unsigned. Neither platform is promoted from these partial results.

The verified signed Mac distribution is staged locally, not yet published. Compatible desktop consumers must receive the sidebar correction before incoming traffic can establish the intended reduction. Final web/native publication, consumer acceptance, historical recovery reconciliation, retention and main merge/closeout remain open. R25 stays held pending full local acceptance; the broader Mnemosyne implementation remains deferred.

Earlier entries below are historical checkpoints.

# R34 installed / R35 consumer correction pending

The attribution owner update completed and reports verified health with its durable continuation delivered. Its first recorded 75-second sample attributes roughly 275 MB to sync/context replies. Source R35 removes the renderer-triggered refetch pair using the owner’s existing authenticated push snapshot. Verification must include updated desktop consumers because the redundant requests originate there; a host-only update cannot remove requests generated by older consumers. Existing native10 installations remain intact. R25 remains held until full local acceptance, and the wider Mnemosyne work remains deferred. Final platform publication, distribution, retention and main merge/closeout are still open.

# R33 installed / R34 diagnostics pending

The corrected R33 Mac update completed with verified owner health and its durable continuation delivered. Independent strict signature verification and fresh installed-package hashing match the accepted artifact and source. Desktop observation succeeded; Accessibility and Screen Recording are granted. Both physical clients run native build10; a fresh comparison finds the same 13 ordered General tab IDs and revision 3572 on phone, tablet and owner. No mobile reinstall is needed.

Sustained transport acceptance is open. The recorded R33 interval averages 4.36 MB/s, primarily replies/state, with no host close/congestion during that sample. R34 diagnostic attribution is in validation before a targeted correction. Historical attention/unregistered recovery records remain preserved; broader deployment, R25 usability after full acceptance, final web/OS distribution, merge and closeout remain unfinished.

# R33 current installation status

The physical iPad follow-up is now authorized and complete on **0.2.41 / 2611.2.10**, reusing the accepted native artifact. All **199 protected files** matched before first launch; four saved destinations, selection and original signing/keychain groups remain. Two verified recoveries are retained. Oldest accepted recovery retirement removed 138,825,276 logical bytes, with observed free space +139,239,424 bytes. The incomplete earlier build8 copy was retired separately after proving it had no completed capture or install intent; failure receipts remain.

The iPhone and both Preview simulators already run build10; no repeat installation occurred. The latest Mac candidate and rollback both failed live recovery verification. The previous Mac runtime responds, but full rollback health/acceptance remains incomplete. R33 addresses the final-checkpoint/association discrepancy and adds bounded timeout reasons. Replacement acceptance, sustained authenticated mobile/web connectivity, other desktop updates and release closeout remain open. Wider Mnemosyne remains deferred and R25 usability remains held until full local acceptance.

# R32 local device completion / Mac idle handoff

The physical iPhone is now **0.2.41 / 2611.2.10**, installed and launched in place. All **320
current protected files** match before first launch; four saved destinations, selection and
original signing/keychain access groups are preserved. Two verified recoveries remain. Retention
removed 167,365,050 logical bytes; observed free-space change was +167,284,736 bytes.

A fresh build10 authenticated General read matches the desktop's **12 ordered IDs and revision
3562**, including the three hidden entries. That scope reports received, zero pending edits and
no active retry envelope. Stable chat sending and sustained connection traffic remain separate
post-Mac-update acceptance work.

Both shared simulators retain exactly one current Preview / build 10, with saved data/destinations
verified and completed test apps removed. The physical iPad remains explicitly deferred on build 7.
The corrected signed Mac candidate is accepted and handed off, waiting only for this release turn
to finish. Its prior completed-update coordinator was cancelled only to release an obsolete
read-permission probe; no pending approval was granted and no unrelated work or update job was
cancelled. The current Mac is still R29 until the owner reports the new installation and health.

The never-accepted first Mac staging bundle was removed only after exact hash/no-running-process
checks and verified corrected-candidate acceptance. Its failure/build receipts remain. Removal
covered 650,194,569 logical bytes; observed free-space change was +683,806,720 bytes. No recovery,
installed app, phone/iPad data or corrected candidate was removed.

Release closeout and wider target deployment remain unfinished. Updater usability stays held
until full local Mac acceptance, and broader Mnemosyne work remains deferred.

Earlier entries below are historical checkpoints.

# R32 deployment checkpoint — local Mac waiting for idle

The corrected Mac candidate is accepted from source `e7e2d4e`, build
`e7e2d4e4094b+src.ba30fe27c849`. All seven exact-package UI checks, official extraction,
original Apple signing identity and corresponding source verification pass. Its new owner
coordinator has handed off the update and waits for this release turn to finish. Installation
and post-restart preservation/connection acceptance remain pending; do not repeat the completed
R29 installation. The obsolete R29 coordinator's read-permission probe was stopped through a
separate exact-chat cancellation grant, without approving its tool or changing its completed job.

Both shared simulators now have exactly one **Proteus Preview / 2611.2.10**. Their 3,231 phone /
2,668 tablet files were compared before launch, with no durable changes and both saved destinations
and selection retained. Four completed test/runner apps were removed after a fresh inventory.
No simulator reset, new pairing or full data backup was created.

The physical iPhone remains on accepted **2611.2.9**, whose General owner read matches the
desktop's 12 ordered IDs and revision3535. Signed **2611.2.10** is frozen and ready; two fresh
device checks still require a passcode, so capture and installation have not started. Its frozen
native source remains `8d2e0df`; all 57 native inputs are byte-identical to final Mac source
`e7e2d4e`, whose later correction affects owner replay and test synchronization only. The existing
native artifact was neither rebuilt nor relabeled. The physical iPad remains explicitly deferred
on build7. Wider target rollout, sustained authenticated traffic/chat-send acceptance, updater
usability after full local acceptance, public retention and final merge/closeout remain open.
Broad Mnemosyne implementation stays deferred.

Earlier entries below are historical checkpoints.

# R31 live iPhone General comparison / R32 in validation

The iPhone runs **0.2.41 / 2611.2.9**, frozen source `9199518`. Installation and launch
completed with all **307 protected files** matching before first launch, four saved destinations,
selection and existing signing/keychain access groups preserved. Two verified recoveries remain.
The operator opened Personal → General; a fresh device owner-read receipt matches all **12 ordered
tab IDs at revision 3535** with the desktop, including its three hidden entries. No pending tab
mutations remain in that scope. This verifies membership, not sustained connection or chat-send
reliability. It does not independently prove the earlier mismatch's precise cause.

The local Mac's R29 owner update completed with verified runtime health; R30 draft-header and R32
traffic source changes have not yet been packaged/installed there. Web and relay R29 deployments
completed; production authenticated web stability and final retention remain open. Preview apps
remain build7 pending final refresh. The physical iPad remains explicitly deferred on build 7;
do not operate it for this follow-up. Other desktop deployment and final release closeout remain.

R32 source isolates client watch modes, stops hidden native chat watches and sends negotiated
indexed updates. Bounded packet-kind byte counters support the next live bandwidth comparison.
Source tests cannot establish production bandwidth or remote authenticated acceptance.

Earlier entries below are historical checkpoints.

# Operator deferral — physical iPad follow-up

The operator explicitly deferred the physical iPad build8 update until later because it cannot
be closed now. Leave it on the accepted **0.2.41 / 2611.2.7** installation. The changed-data
capture stopped before installation; build8 is not installed or accepted on that device.
Both verified existing recovery generations remain intact. Record this device as deferred at
release closeout; do not block otherwise completed target deployment solely on this deferral.

# R29 rollout checkpoint — November 3

The operator authorized all configured devices and web deployment after the connection fixes.
The broader Mnemosyne implementation remains deferred. Release closeout is still pending.

The frozen application source is `a14aeac0b5ca107cb89ea0f1a7577dde7b7bfe8e`.
Both physical iPhone and iPad now run **0.2.41 / 2611.2.7**. All 302/199 protected files
matched before launch; each device retained its four destinations, selection and signing identity.
Two verified recovery generations remain per device. Live gestures and sustained authenticated
reconnect are separate acceptance work; the bounded iPhone sample still did not include General,
so its membership is not yet verified. The earlier iPad General comparison matched the Mac's 12 IDs.

The relay is updated to the frozen source and passes internal and public HTTPS health checks.
The first image failed under the production user because copied code retained private permissions;
automatic rollback restored the prior service. The corrected packaging explicitly makes code
readable and checks UID 999 before activation. Registration credentials are unchanged, and the
prior container/image are retained for rollback. This is not yet proof of sustained client stability.

The accepted Mac package is prepared in a new owner update job; installation remains pending.
Historical pre-install attention jobs cannot use the current post-install-only reconciliation guard.
Their evidence is preserved. Maintenance cleanup is blocked; ordinary handoff has its own owner
checks. The coordinator currently awaits a human-only approval to read its acceptance receipt.

Validation: Node 1,463 pass / four skip; native 179 pass; final phone reconnect tests pass;
six current packaged Mac UI tests pass; web PHP 106 tests / 926 assertions pass; direct browser
connection loss/recovery and pairing race checks pass. The legacy full Mac and web harnesses
stop at obsolete hidden-input locators and are not claimed passing. Website packaging/deployment,
other desktops, simulator refresh, stable live connectivity, updater usability after local acceptance,
and final Git/public retention closeout remain outstanding.

Earlier entries below are historical checkpoints.

# R27/R28 — local physical and emulator update complete

Both physical clients and both Preview simulators run **0.2.41 / 2611.2.6** from frozen source
`7f66c66`. The phone's 302 and tablet's 199 protected files match before first launch; each retains
four destinations and its selected destination. Exactly two verified recoveries remain per device.
Both Preview identities preserve data and selection; exactly one Preview remains per simulator.
Post-launch successful owner reads are observed, but the exact General membership comparison on
both devices and sustained connection stability remain open. See [mobile project tabs](mobile-project-tabs.md).
The Mac candidate and wider distribution/Mnemosyne/updater-usability holds remain unchanged.

Earlier entries below are historical checkpoints.

# R26 — native correction installed locally

Both physical devices and both shared Preview simulators run **0.2.41 / 2611.2.5** from frozen
native source `dd4b7db`. The paid artifact is
`739b3fdbf07ceefe186ce34133d6d3575338e200fec832ee8a8b3b1471138272`.
Phone/tablet simulator gesture, history prepend, reopen, cold-launch and question-card interaction
acceptance pass; all 174 native unit tests, the required Node suite (1,454 pass/four skip) and static
checks pass. See [native chat scrolling](native-chat-scrolling.md) for causes, measurements and limits.

The phone's 302 protected files match before first launch. The tablet's 199 match a full cold
readback after an independently observed launch during verification; that qualified timing remains
explicit in its receipt. Saved destinations/selection and running builds verify; exactly two recovery
generations remain per device. Retention removes 154,025,735/123,515,080 logical bytes for phone/tablet;
observed free-space changes are +33,198,080/+122,748,928 bytes amid concurrent work. No keychain
material was exported, pairing reset, certificate changed or app uninstalled on a physical device.

Older simulator app identities and completed test runners are removed. Each simulator contains
one current Proteus Preview. The existing Preview identities and protected data are preserved;
launch snapshots and simulator container-path changes are recorded separately.

The local Mac's R23 owner update has completed with verified runtime health and the accepted package.
Independent preservation comparisons cover navigation/history, permissions, selected sources and
drafts; live visible restoration and authenticated iOS/web stability remain separate, incomplete
acceptance. Repeated relay disconnects have been observed after restart. Keep updater usability held;
do not promote installation or a later quiet interval as proof of stable remote connectivity.
Wider distribution and the broad Mnemosyne implementation remain held.

Earlier entries below are historical checkpoints.

# R23 — physical devices verified; local desktop waiting for idle

Both physical clients now run **0.2.41 / 2611.2.3**, using the accepted artifact below. The iPhone's 300 protected files and iPad's 198 protected files all match recovery hashes before first launch. Running processes and each device's four saved connections/selection verify afterward. Established bundle, signing/profile and keychain entitlements remain unchanged. Exactly two verified recovery generations remain per device. Retention removes 150,625,440 logical bytes for phone and 109,338,600 for tablet; observed free-space changes are +14,671,872 and -23,019,520 bytes respectively while concurrent work continues, not an isolated allocation measurement.

An interruption stopped the first iPad attempt before any install intent. Its data subsequently differed from the cold capture; the helper correctly refused installation. A fresh current snapshot replaced that invalidated in-flight payload after both accepted predecessors verified; compact original evidence remains. The partial iPhone capture resumed its verified files rather than starting another full copy. Both successful installation requests were issued once.

The local Mac remains on 0.2.40. Its same prepared owner job has been handed off again and waits for this chat and browser activity to become idle; no desktop installation or preservation result is inferred. Wider distribution and broad Mnemosyne implementation remain held. The operator now reports persistent iOS/web reconnecting/offline against this Mac; authenticated stability remains unresolved despite preserved pairing records. Verify the updated owner/relay path after restart, then continue R24 investigation.

# R23 — targeted local/physical update now authorized

The operator explicitly requests this local desktop plus physical iPhone/iPad after scheduler fixes.
The prior simulator-only hold is lifted for these targets. Wider desktop/website distribution and
broader Mnemosyne implementation remain held. Source and signed local package acceptance pass;
installation remains pending owner/device preservation receipts. Use one
new frozen Mac package and one signed iOS artifact, preserving each target's data and two recovery
generations. Do not promote earlier accepted payloads as the current source.

R23 is frozen at `e973d4c117d326e7652d9ee2b409e4bbacfccaab` and synchronized to the Nov 2 branch. The local Mac developer candidate is `e973d4c117d3+src.02d89ba0e88a`, package hash `5562ac9edafa6049ef26b9f9b3a372398ba4a875747808e86d4cbc593f00fc67`. Strict Apple signature/provenance, official extraction/source correspondence and six actual signed-package UI checks pass. The new unassigned owner update coordinator has prepared and handed it off; the owner is waiting for idle while other work/browser activity remains active. Handoff is not installation. Two historical attention journals and an unregistered recovery remain preserved; their maintenance plan is not clean.

One paid iOS artifact, **0.2.41 / 2611.2.3**, passes exact signature/profile/device coverage and unchanged-entitlement checks, hash `cbd77c7cf3986d2e7a49029c68e39a004fe5154194d01a162ea5effa5ae78053`. The current iPad is passcode-locked and the iPhone became unavailable to device operations. Neither new capture nor installation has begun. Both retain their two verified prior recovery generations. Physical gesture/reconnect/push and iPad rotation acceptance remain separate from source/build checks.

The initial Mac attempt failed signing because duplicate certificate display names were ambiguous; it was never accepted or installed. Selecting the existing valid certificate by fingerprint produced the verified candidate without certificate/account changes. The failed staging bundle was retired with compact evidence; observed free space increased by 819,200,000 bytes. This does not retire unresolved owner recoveries or promote any public payload.

# R17 — source-only scrolling correction

Required local suite (1,436 pass/four skip), static checks, web build and focused actual Electron
acceptance pass. Controlled workload reduces synchronous profile projection and input-dispatch
stalls. No desktop release package, website activation or physical-device build/install is performed
for R17. Both previously refreshed Preview simulators remain available; native source is unchanged.
The live 0.2.40 desktop still needs post-install scrolling acceptance after the review hold is lifted.

# R15/R16 — refreshed simulator review

Both distinct Preview apps are updated with ghost address completion and saved history icons.
Installed executable hashes match the staged apps; prior destination metadata remains retained.
The simulator can relocate a data container during installation, so path equality is not the
preservation criterion.
The current synthetic review owner is added as another connection without resetting previous
pairings, so earlier preview connections and drafts remain retained. Normal simulator identities,
physical devices and desktop installations are unchanged. Source tests and fixture acceptance do
not imply that the running 0.2.40 desktop has these new controls. Review precedes any further
physical build or desktop release package/publication/rollout.

R17 implements the scrolling correction in source, with a controlled before/after benchmark.
The separate scrolling report preserves the live baseline; no live performance update is deployed. Original failure and earlier review receipts remain private and distinct.

# R13/R14 — simulator review and desktop source changes

R13 adds shared setup/reply text to the clarified R12 navigation. R14 adds desktop audio controls
and audits page notification/sound routing. Both Preview simulator identities are updated separately
for operator review; no physical build/install or desktop package/publication/rollout is authorized
until that review. Synthetic owner data contains a desktop-authoritative General metadata snapshot
and a Design review setup/reply text demonstration. It does not change the live desktop owner.
Live Slack notification/sound and service-worker ingestion remain unverified acceptance items.

# R12 — retained review hold

Review hold: both shared simulator Preview apps must be reviewed before any new physical-device
build/installation, desktop release package, publication or rollout. Old accepted packages retain
their historical identity and cannot be promoted as R12. Related superseded Windows/Linux builder
turns are verified cancelled; queued old-source requests remain retained and require reconciliation
before reuse. No unrelated work was cancelled.

Physical apps remain R1–R8 / 2611.2.1. Signed R9 / 2611.2.2 was built before the hold and is not
installed. Normal simulator apps/data remain separate from the Preview identities. The historical
ledger below does not describe R12 distribution. Latest deployed website is R9: activation/file/
endpoint audit passed; ordinary restore failed; captured-state verification passed with live-state
comparison not performed. Final served-asset/retention closeout remains open.

---

# Nov 2 rollout

Version: 0.2.41

| Machine or target | Platform | Requested version | Stage | Evidence and remaining work |
| --- | --- | --- | --- | --- |
| Primary Mac | macOS arm64 | 0.2.41 | staged | Apple-signed package accepted; exact-package UI, extraction, integrity and corresponding source verify. Original publisher signature required before publication/update coordination. |
| Secondary Mac | macOS arm64 | 0.2.41 | not started | Browser/Outlook installed-source diagnostics complete. Reuse the exact accepted Mac package after publication; installed Outlook/vault acceptance remains. |
| Primary Windows | Windows | 0.2.41 | blocked | Designated native build chat awaits its ordinary destination-owned preflight approval; clean application/source pin queued. |
| Secondary Windows | Windows | 0.2.41 | not started | Must reuse accepted compatible Windows artifact. |
| Primary Linux | Linux | 0.2.41 | blocked | Designated native build chat awaits its ordinary destination-owned preflight approval; clean application/source pin queued. |
| Website | Web | 0.2.41 | installed | Frozen-source deployment activated and audited: 9,221 file hashes, nine served HTTPS assets, fourteen endpoints, schema/runtime/protected-data preservation and ordinary isolated recovery restore pass. Final retention verifies two local recovery dates, one server recovery and two code generations. Real inference and authenticated browser workflows remain separate. |
| iPhone | iOS | 0.2.41 | installed | Frozen R1–R8 build 2611.2.1 installed in place and launched; all 350 protected files matched before first launch, four saved destinations retained, signing/keychain entitlements unchanged. Two verified recovery generations remain. Later R9 is not included. |
| iPad | iPadOS | 0.2.41 | installed | Same frozen R1–R8 artifact installed in place and launched; all 186 protected files matched before first launch, four saved destinations retained, signing/keychain entitlements unchanged. Two verified recovery generations remain. Later R9 is not included. |

Stages: not started, building, published, dispatched, staged, installed, live verified, blocked, deferred.
Keep secrets, machine IDs, private paths and raw receipts outside Git.

Frozen application/source pin: `f75f98f7f2e623acdb77adedb2a0da7e09785fa7`.
The validation-only harness correction and later release records do not relabel that artifact.
Subsequent R9 source is under validation for a replacement candidate; earlier desktop promotion
is held. Existing website/mobile installations retain the earlier pin and do not acquire R9 from
these source edits.
The release remains open; package acceptance and simulator results do not establish installed
desktop behavior, real Bitwarden authentication or physical mobile acceptance.
