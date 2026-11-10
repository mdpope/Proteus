## Nov 8 current continuation — request audit gates deployment

The operator requires verifying the full desktop/web/iPhone/iPad feature scope before another
deployment. Use [the request audit](releases/2026-11-08/request-audit.md), then the implementation
and rollout records. Native file-browser parity is implemented with simulator interaction evidence;
final package checks precede rollout to the authorized Build Mac, web, iPhone and iPad. Earlier
Mac/iPhone candidates are superseded and must not be handed off. Web activated before this gate;
later corrections are source only. Preserve pending human
approvals, unrelated work and the decision to let Time Machine continue. Dated checkpoints below
are historical and do not supersede this gate.

## Nov 6 — all-device build and rollout authorized

The operator explicitly requests building and deploying all current changes to all devices through
the update process. This lifts earlier build/platform/deployment holds for Nov 5 / 0.2.43.
Freeze the implemented source, build once per native target, validate and sign on Build Mac,
publish accepted artifacts, and use fresh unassigned purpose:update coordinators on all included
desktops. Preserve idle barriers, unrelated work, recovery generations and post-install acceptance.
iOS uses the established Mac-coordinated preservation workflow; web uses its release workflow.
Unimplemented guided full-account ADO and standalone Mnemosyne work remain open, not silently
represented as shipped. Source acceptance: 1,677 pass/four skip, static and desktop/web checks pass.

## Mnemosyne operations — implemented in Nov 5 source

The operator lifted the Mnemosyne implementation deferral for this release. Desktop/web now
share Overview, Activity and execution detail, Schedules, Services, Logs and Configuration views.
Core runtime setup remains desktop-only; web receives sanitized read-only status and retains its
existing schedule controls. Native owners and working schedules are unchanged. Bounded receipt
projection preserves claim/event lineage and applied/not-applicable/delegated outcomes.
See [scope, contract and acceptance](mnemosyne-operations.md). Independent native-core extraction,
additional source/watchers and iOS-library expansion remain explicitly open. Deployment is held.

## Nov 5 current checkpoint — site discovery and client features

The operator completed sign-in in the corrected Authentication Preview and confirmed that the
site appears. This establishes live site discovery in that preview; connection confirmation,
managed Jira reads/writes, silent renewal and organization workflows acceptance remain separate checks. Preserve
the open Authentication Preview. No real Jira ticket was modified by these tests.

The file-browser, image-viewer, Markdown properties/wiki links, larger overview, web navigation
and completion-notification corrections are implemented and validated as described in
[the client acceptance matrix](nov5-client-feature-acceptance.md). Full source suite: 1,671 passed, four skipped, zero failed;
static checks pass. Electron file/Connections tests, Chromium and WebKit phone/tablet fixtures,
authenticated Laravel/WebCrypto/two-owner web acceptance and one-tap answer focus on iPhone/iPad
simulators pass. Web assets were rebuilt. Design Preview is open separately.

Deployment remains held. No new packaged Mac candidate was produced by this feature checkpoint;
Linux/Windows/iOS production builds remain deferred. Native workspace-file navigation, physical
APNs delivery, production-network performance and full managed-auth workflow acceptance remain
open; do not label the release fully verified. Earlier checkpoints below are historical.

## Nov 5 managed ADO source checkpoint

Both initial adapters now have owner controls and scoped runtime paths. ADO uses protected MSAL
public-client credentials and the pinned server envvar mode, never a CLI/developer-account fallback.
Exact corporate identity/organization and bounded capability probes are required. Full suite:
1,627 pass/four skip/zero fail; static checks and disposable Electron UI acceptance pass. Real SDK
protocol and server catalog fixtures pass without corporate credentials or business data.
Remaining: dependency advisory qualification, complete remaining release plan, signed candidate,
then actual organization workflows acceptance. Work Mac has no documented approved Entra public-client registration;
owner/admin approval is a live setup prerequisite. No package or installation exists.

## Nov 5 managed selection checkpoint

Chat create and schedule tools now carry explicit named connections and captured workspace bindings.
Older remote owners reject before delivery; send/reply cannot retarget an existing run. Source
recapture retains original bindings. Cached preflight performs no auth/network work. Full suite:
1,609 pass/four skip/zero fail; static checks pass. ADO and remaining full plan work continue.
No package, installation or authenticated HC workflow acceptance is claimed.

## Nov 5 managed Atlassian owner checkpoint

Full suite 1,608 pass/four skip/zero fail; static checks and disposable Electron Connections UI pass.
Owner composition now supplies the shared native broker, protected OAuth flow, actual identity/site
and separate Jira probes, scoped integration API and model-free maintenance. Public authv2 discovery
succeeded without credentials. No actual HC sign-in/data read, package or installation exists.
Next: finish chat-create and schedule-tool selection plumbing, implement/qualify ADO protected
identity and pinned server, complete remaining full release plan, then signed candidate delivery.
Standalone schedules need managedConnectionWorkspaceId in captured sourceWorkspaces; never bind
by folder/default account. New sources and schema are in services/integrations and schemas.

## Nov 5 publisher custody and pending platforms

Build Mac now holds both the new publisher key and imported legacy transition key, with
verified signing proofs and local protected Keychain recovery. Windows active key/reference removal
is verified; its installed old builder fails closed until the unsigned workflow is installed.
Historical backups were not erased. Keep legacy public trust until transition consumer acceptance.
Partial platform publication retains explicitly supplied prior signed packages and labels them
pending; the UI requires explicit old-version selection. Full suite 1,589 pass/four skip, static
checks and disposable Electron acceptance pass. No Nov5 package/publication/install exists.
Continue remaining full plan and managed MCP owner/adapter/UI implementation before freezing.

## Nov 5 sole Mac publisher authority checkpoint

Operator explicitly requires Build Mac source truth and signer for all built software and chose
new-key rotation. New public key 705abc96f9f4d01b07488fac is bundled alongside the legacy trust.
Windows builds now export unsigned accepted payloads/source companions and receive no signing key;
signing CLIs run only on Mac. Protected encrypted legacy custody transfer is in progress, with no
Windows key deletion yet. Full tests 1,586 pass/four skip; static checks pass. Private custody/draft
receipts are outside Git. Do not build before remaining full plan/digest implementation is ready.

## Nov 5 managed broker checkpoint

Managed runtime/HTTP transport, per-run native MCP bridge and Codex/Copilot attachment pass the
full suite (1,583 pass/four skips) and static checks. Owner composition, actual connector setup,
maintenance and UI still remain. No candidate exists. Public discovery confirms Atlassian's two
paths use different issuers; HC reports unknown legacy audience/cache protection and no separately
verified getJiraIssue or server annotations. Preserve working authentication until replacement passes.

Operator selected new Build Mac key rotation, then explicitly required Build Mac to be
source of truth and signer for all built software. Implement that sole-authority transition;
builders only return unsigned tested artifacts. No key custody operation has occurred yet.

## Nov 5 managed MCP foundation checkpoint

Full Work Mac handoff is captured in docs/managed-mcp-connections.md. Added internal registry,
protected encrypted vault and serialized rotation coordinator plus eleven regressions. Full suite
passes 1,563/four skips and static checks; final adapter isolation passes focused tests. These
modules are not wired to runtime, providers, schedules or UI. No package exists.

Next: qualify an ADO route without credential fallback (official 2.11.0 azcli uses a default
credential chain), qualify Atlassian endpoint/OAuth with protected storage, implement shared
per-run broker and actual Codex/Copilot attachment, health lifecycle, configuration UI/tool schema,
then safe HC migration/acceptance. Complete other current Nov5 plan items before freezing.
A signing-key rotation-versus-move choice is pending with the operator; source work can continue.
No HC credentials or business source data are needed on this builder.

## Nov 5 build hold lifted — full plan plus digest requirements

The operator authorizes full current Nov5 scope, consolidated Work Mac digest requirements, signed
release delivery and two-way fix/update/test iterations until workflow acceptance. Additional
unrelated features wait. Nov3 is closed. Contacted the active digest workflow owner for its
consolidated handoff. Source is on the single nov5-release branch; no package has been built.
See the current authorization in [the plan](2026-11-05-release-plan.md). Older hold text below
is historical.

## Nov 3 closed — Nov 5 digest-first preparation

Nov 3 / 0.2.42 is merged to main, published for accepted Mac/Windows targets and closed with
Linux deferred and explicit acceptance limits. See [closeout](releases/2026-11-03/closeout.md).
The [Nov 5 plan](2026-11-05-release-plan.md) retains all carry-over scope; digest source is consolidated
on the primary nov5-release branch. No Nov 5 build or version reservation has started.

## Nov 5 preparation — one release branch

The primary checkout uses nov5-release. Nov 3 is closed and its worktrees/branches are retired.
The Nov 5 plan preserves the carried-over requests and prepared digest controls. The narrow
digest-blocker build scope is first; no version reservation, package or installation has started.
The Linux document-preservation fix is integrated as 63bfa6f in this same branch; source and
disposable Mac restore/reload/restart acceptance pass (1,552 tests, four skips, static checks).
Installed acceptance remains pending. All older local worktrees/clones and unused dependency
caches are retired; only the primary release checkout remains. No additional worktrees are needed outside explicitly delegated work.

## Nov 5 scoped schedule controls — implementation complete, build held

Source now includes manifest/export reconciliation, scoped Codex command execution, true catalog
rescan, owner-proven unsent-create recapture and newest-first bounded status. See the
[configuration guide](schedule-tool-configuration.md) and [release plan](2026-11-05-release-plan.md).
Scoped execution and source reconciliation are explicit hard workflow blockers. Nov 3 is closed;
no Nov 5 build or deployment has started. Real organization workflows acceptance belongs to the workflow owner after authorized update.
Final validation: 1,548 tests pass, four skip, zero fail; npm run check passes. Native Mac
sandbox and MCP-catalog probes use only synthetic data and start no model turn. The sandbox
probe verifies scoped writes and denies outside reads/writes, symlink escape, protected metadata
writes and network access. The catalog probe accepts annotated reads and rejects writes/unknown tools.

## Nov 5 schedule tooling — source only, build held

The automation audit requested supported configuration guidance and missing inspection/preview
capabilities. Its later acceptance handoff confirms scoped execution and source reconciliation as hard workflow blockers. See the
[Nov 5 plan](2026-11-05-release-plan.md) and [tool configuration guide](schedule-tool-configuration.md).
Source work is consolidated on nov5-release in the primary checkout; the digest-blocker scope
is the proposed first package after completed Nov 3 closeout. No live workflow schedules, permissions, enabled states or runs
were changed. P6 passes ten focused tests, the full suite (1,542 pass/four skip) and static checks. P7/P8 are now implemented in the isolated source branch; see the newer checkpoint above. Their installed workflow acceptance remains outstanding.

## R31 live General accepted / R32 traffic validation

The iPhone runs build 2611.2.9 with prelaunch hash preservation of all 307 current protected files,
four saved destinations/selection and signing identity retained. A fresh General owner-read receipt
matches the desktop's exact 12 ordered IDs and revision 3535, including three hidden entries. No
pending operation or retry envelope remains for that scope. The iPad remains explicitly deferred
on build 7; its earlier exact 12-ID comparison stands without a new device operation.

R32 source isolates full/summary/incremental chat watches per transport, releases native hidden
view watches using conditional tokens, and merges indexed patches while preserving retained history
and stale ordering. History/preview/preflight reads are explicitly non-subscribing. Old owners use
full pages; mutation retry identities are unchanged. Fixed packet-kind counters measure encoded
bytes at transmission. See the connection report for validation and production acceptance limits.
Final source checks pass: 1,466 Node tests / four skipped, static checks, 184 native units and
focused phone/tablet subscription, reading and heavy-scroll UI checks. Do not call sustained
remote connectivity or the release closed from source tests alone. R25 updater
usability remains held until full local Mac acceptance; broader Mnemosyne stays deferred.

## R29 — transport stability and visible project owners

The operator reports continued iPad disconnects and an obsolete iPhone General tab cache. A physical
iPad read matches all 12 desktop General IDs in order and revision, independently confirmed by the
operator. The iPhone still displays an older 13-tab cache; no successful General read was captured
in its bounded diagnostic sample. The Mac owner log independently confirms repeated shared relay
transport loss, rather than a conclusion drawn from a client offline label.

A controlled reproduction sends two 3.5 MB plaintext snapshots: each becomes approximately
4.67 MB on the encrypted wire, and the former sender closes the entire shared host socket when
the second frame exceeds its 8 MB buffer ceiling. This demonstrates a failure mechanism, not yet
a measured explanation of every live outage. The installed diagnostics did not record close codes
or byte rates; the new bounded private report counts actual encoded bytes/packets, peak packet and
buffer size, congestion, close-code buckets and twelve ten-second traffic windows. It records no
message text, URLs, titles, request IDs, pairing keys or arbitrary labels.

The host now uses one ordered bounded writer, waits for socket capacity, respects relay byte and
packet windows, and lets other clients proceed when one exhausts its own budget. It retains a
16 MB queue plus a small bounded control reserve. A negotiated relay capability closes only an
overloaded client with temporary code 1013, preserving its pairing. Old relays remain compatible
with ordinary paced traffic, but exceptional isolation requires their upgrade; the fallback is an
explicit temporary host disconnect, never a false authentication rejection. Reconnect sync omits
obsolete full state events because it returns the current state once, while retaining lifecycle
and other replay. No uncertain mutation is automatically restarted under a new identity.

Identical in-flight scope reads share history work without retaining a completed-result cache or
overwriting a different membership revision. Initial remote tab reads carry a 32-entry history window;
existing paging retains access to the full backstack. Native requests allow four concurrent wire
operations and bound pending work, preventing history-worker admission overload. The reconnect
retry set is captured before authentication completes, excluding new requests submitted afterward.
Native request bursts now pace below the relay's 100 packets / 32 MB per ten-second client limit,
with bounded pending requests and checks that expired queued actions cannot transmit. A visible
project can resume its own suspended computer without changing selected-computer state, keys,
drafts or reconnect backoff. Existing host-switch handling for unconfirmed commands remains.

Observed source polling: host state comparison every two seconds (transmit only on change), visible
project refresh every three seconds, main-tab refresh every three seconds, known-scope fallback
roughly once per minute (checked every five seconds), and notifications every five seconds per
connected owner. Live bytes/second must be measured after the instrumented build is installed;
these intervals alone cannot establish bandwidth or the cause of disconnects.

Source checks: final Node suite 1,463 pass / four skip; static checks pass. Actual two-client relay
acceptance proves isolated overload, another client's continued sync, and successful reconnection
with the original device pairing. Native visible-owner and host-switch unit cases plus phone
same-screen tab reconnect pass. The full native suite passes 179 cases, including an actual 110-request burst without a new
authentication generation. Final source checks and all live rollout/stability checks follow; do not report source success as an installed fix.

The operator now authorizes all configured platform deployments and release closeout after these
fixes. Wider distribution hold is lifted; broader Mnemosyne implementation remains deferred.
Updater usability remains separately gated on completed local acceptance.

## R28 — canonical tab scope and reconnect reconciliation

The native workspace tab manager previously merged all projects without an explicit location and
held a view-local snapshot across scope changes/reconnects. Default to the canonical General project,
with an explicit project picker and All projects option; do not delete legitimate items in other
projects. Read through the shared owner boundary, observe child project snapshots, refresh on
connection/catalog/scope changes and keep action revisions with their owning scope. Hide a previous
scope's rows during a new selection, disable host mutations offline and refresh after an uncertain
response without retrying the mutation. Serialized fresh reads can replace an older cache incarnation
only if no newer cache revision arrived while reading; unsolicited stale snapshots remain rejected.
Validation includes a genuine disconnect, owner close/open while offline and reconnect on the same
screen. Both Preview simulators run 0.2.41/2611.2.6 with protected data and destinations retained; both physical clients also run this build with protected files and saved destinations verified. See [mobile tab acceptance](releases/2026-11-02/mobile-project-tabs.md). Existing holds remain unchanged.

## R27 — restore project recents and counts

The operator clarifies that project recents and their right-side counts must remain, matching
desktop. Only the additional open-tab/navigation lists were meant to be removed. Restore the
expandable recent-item shortcuts, paging and project-scoped activation without reinstating those
extra lists. Native summaries include project chats even when their tab is closed, plus visible
resource descriptors, deduplicated and sorted by activity. Fetch metadata only for expanded
workspaces on expansion/catalog change/reconnect; do not restore five-second polling.
Source implementation and phone/tablet/focused desktop validation pass. The combined signed
update is installed on both physical clients with protected data and destinations verified. Incremental phone/tablet
updates remain authorized; wider distribution, updater usability and Mnemosyne holds persist.

## R26 — native review build installed; connection acceptance open

Both physical clients and the single remaining Preview app on each shared simulator run
0.2.41/2611.2.5, frozen source `dd4b7db`. Native question cards stay inside their message surface;
scrolling has one native owner, stable content anchors, momentum guards and durable bookmarks.
Phone/tablet interaction and cold-launch tests, the large-history workload, 174 native unit tests,
the required Node suite and static checks pass. See [native scrolling acceptance](releases/2026-11-02/native-chat-scrolling.md)
and [rollout](releases/2026-11-02/rollout.md). Physical data preservation is verified, with the tablet's
post-independent-launch readback qualification retained. Physical gesture review remains separate.

The local Mac R23 update is installed and healthy; repeated relay disconnects still prevent full
connection acceptance. R24 remains open and updater usability stays held. Broader distribution and
Mnemosyne redesign remain held. Exact device routing, artifact/update/recovery receipts, source
freezes and continuation details remain in the private operator record. Earlier sections are history.

## R23 physical rollout complete; R24 connection stability remains open

Physical iPhone/iPad run 0.2.41/2611.2.3 with all 300/198 protected files hash-matched before launch, four saved destinations/selection each retained and two verified recoveries each. Physical gesture, push and authenticated reconnect are not established. Same local desktop owner job is handed off/waiting for idle; parent must yield for restart. Installed Mac is still 0.2.40 until independent verification. The operator reports repeated reconnecting/offline on both iOS and web against this Mac; do not mistake saved metadata for connection acceptance. Complete desktop preservation/health and trace owner/relay/client connection behavior before claiming resolution. Private recovery/update receipts and continuation routing are in the operator record. Wider distribution/Mnemosyne holds remain.

## R23 — scheduler fixes and local/physical update authorized

The latest operator instruction supersedes the earlier hold only for this desktop and the physical
iPhone/iPad after targeted fixes including owner scheduler control. Wider app distribution and broad
Mnemosyne work remain deferred. `proteus_schedules` passes source/protocol acceptance, with
revision-checked edits, exact owner scopes, durable serial-test start/status/retry/stop and explicit
source refresh. Schedule-specific MCP selection no longer disappears with excluded defaults.
Current runtime/installed versions below are historical until the new exact source/package and
preservation receipts verify. Private source/build/device/update routing is in the operator record.

R23 source is frozen/synchronized at `e973d4c`. Full suite is 1,454 pass/four skip; static checks and six signed-package Mac UI checks pass. One paid iOS artifact 0.2.41/2611.2.3 is verified. A new unassigned local updater has prepared and handed off the accepted developer candidate; the idle barrier protects active work, and actual installation remains unverified. Physical iPad is locked and iPhone unavailable, so neither new capture/install has started. See the [rollout ledger](releases/2026-11-02/rollout.md) for exact artifact identities, retained historical maintenance issues and the unresolved simulator rotation check.

## Mnemosyne boundary clarification received — no implementation authorization

Read the updated product-boundary proposal and UI concept. Desktop/web share one visual and action
design, preserving current web schedule-control scope. Generic Mnemosyne/iOS library must work
without Proteus or vault systems; optional independent filing adapters and additional sources need
staged extraction/acceptance. Preserve actual native job owners and disabled prepared replacements.
Join event IDs to execution claims through source maps, retaining applied/not-applicable/delegated
outcomes. The handoff reports eight mapped/hash-verified audit targets and scoped schedule runs
that still needed continuations; fresh unattended checklist acceptance remains pending and recurring
triggers remain paused. R19 tools remain in scope. Product UI, owner/watcher migration and rollout
holds remain unchanged. Exact private review pointers and reported evidence are in the operator handoff.

## Nov 2 — R21 chat send model controls; R19 schedule tools still pending

The scoped next-turn send repair now carries validated model settings through both controller task
and executing owner, preserving current turns, future schedule definitions and source/permission
snapshots. Receipts expose requested selection; reads expose captured/queued settings. Synthetic
local/paired/restart/registered-stdio acceptance passes; required suite is 1,445 pass/four skip
and static checks pass. Installed source and all rollout holds remain unchanged. The transcript testing
workflow reports newer approved future intake settings, but its earlier captured run remains its
original configuration. No model change on a past send is claimed. Serial triggers stay paused
under that workflow's control; the next genuine test still needs owner start until R19 ships.
Transcription UI still waits for mockup review.

## Mnemosyne prototype handoff received — review pending

The schedule-testing chat supplied a sample-data interactive prototype and an operations/data-
ownership brief. Private review pointers are in the operator handoff. Product UI implementation
still requires Operator's review; R19 schedule-owner capabilities remain in Nov 2 scope. Native health/
execution records belong to Mnemosyne, independently of Proteus. Successful old CLI JSONL/stderr
were deleted; receipt/state projections cannot reconstruct full historical conversations. Bounded,
redacted native event journaling needs design and retention decisions. No deployment or hold change
is authorized by the informational handoff.

## Nov 2 — R20 reviewed question queue controls

Add owner-backed Clear from queue to local/remote/web/native question cards, immediately left of
Send answer. Original events, drafts, pending waits and answer-later remain intact. The action is
human-only, idempotent and capability gated on paired owners. Required suite passes 1,440/four skip;
browser interaction, native model and iPhone clear-then-Return interaction checks pass. See [implementation](releases/2026-11-02/implementation.md)
for final native acceptance. Source-only: existing desktop/website/physical apps and prior simulator
Preview identities have not received R20. R19 owner schedule work remains requested, not implemented;
Transcription UI awaits mockup review. All rollout/review holds remain in force.

## Nov 2 — R18 preview refreshed; R19 requested

R18 removes native overview tile-geometry/state feedback and repeats of initial centering. The
large-history phone overview stability/restore UI test and static checks pass. iPhone Preview is
updated in place with all eight protected files and existing pairings retained; iPad remains R15.
R19 adds requested owner schedule tools, bounded workflow permissions and explicit schedule MCP/
context refresh semantics to the plan. They are not implemented yet. Transcription UI waits for
the separate synthetic mockup review; Mnemosyne remains independent. Current rollout holds remain.

## Nov 2 — R17 scrolling correction validated locally

Profile projection shares one current account read per synchronous operation; reading/scrolling
uses owning-window timestamp IPC; text-only streaming avoids full owner refreshes. Required suite:
1,436 pass/four skip, static checks and web build pass. Actual Electron activity persistence,
visible/offscreen streaming, reading position, drafts, mutation/push-loss fallback and address/icon
controls pass. Controlled maximum input-dispatch gap improves 128 → 30 ms; live desktop remains
0.2.40 and post-install acceptance is pending. See [the report](releases/2026-11-02/scroll-performance.md).
Simulator review hold still blocks packaging/publication/physical builds/installations/rollout.

## Nov 2 — R15/R16 preview and R17 scrolling correction

History-ranked origin ghost completion and cached history-row icons are implemented for desktop,
web address inputs and native browsers. Enter navigates; Tab accepts a trailing slash for a path.
Both Preview simulators are refreshed without resetting their earlier connections/data. Full suite:
1,433 pass/four skip; actual desktop Enter/Tab/icons and native phone/tablet Enter cases pass.
See [implementation](releases/2026-11-02/implementation.md) and the [scrolling correction and measurements](releases/2026-11-02/scroll-performance.md).
Physical and desktop release rollout stays held. The scrolling correction is implemented and measured synthetically; live post-install
acceptance remains open. Private receipts carry exact owner/app/hash/preservation identities.

## Nov 2 — R13 shared drafts / R14 tab audio, simulator review hold

The Nov 2 branch contains clarified mobile navigation, shared project setup/reply text with retained
conflicts, and window-local desktop tab muting/audio indicators. Both shared simulator Preview apps
are updated for review; physical and desktop release rollout remains held. The previous accepted
package pin is historical. Start with the [current implementation](releases/2026-11-02/implementation.md)
and [prior-request audit](releases/2026-11-02/prior-release-audit.md). Page notifications are verified
synthetically; live Slack and background worker inbox delivery remain acceptance gaps. Private
receipts carry exact simulator apps, fixture owner and hashes; do not overwrite real owner data.

## Nov 1 closed; Nov 2 handoff

Nov 1 / 0.2.40 is closed by the operator with deployed outcomes and qualifications in
[the closeout](releases/2026-11-01/closeout.md). All five desktops, the website and both physical
mobile apps received the release. Secondary-Mac maintenance completed with two verified recoveries.
Browser sizing, real vault lifecycle, closed-popup control, machine-specific model choices and
mobile in-tab New chat move to [Nov 2](2026-11-02-release-plan.md), in a new chat.
Do not reopen Nov 1 or relabel installed packages. Approved A/B/C cleanup is complete; minimal
evidence and unchanged private note history remain. Active/dirty worktrees and unreviewed paths
are held separately. Earlier entries below are historical checkpoints.

## November 1 — 0.2.40 rollout authorized, expanded corrections under test

The operator lifted the local hold and requested all-platform rollout plus Work Mac verification.
Nov 1 now reserves 0.2.40. Added work covers iPad canonical tab membership/offline intent replay,
stale notification suppression/five-second expiry, extension window/authentication/autofill and
persisted scoped updater preflight authorization. The earlier accepted 0.2.39 local package is a
historical checkpoint, not the new deployable pin. See the Nov 1 plan and release ledger. Remote
preflight is distinct from building, publication, installation and live preservation verification.

## November 1 — historical local synchronization checkpoint

Local implementation/build is authorized; wider rollout is held for additional bugs. Continue from combined 08db248 plus HC handoff 5f55c75. The isolated Nov 1 branch fixes missing-document scope failure, durable Close/reopen, native browser Close and actual browser-surface geometry, and removes repeated global integration scans with bounded event-loop yields. See [the Nov 1 plan](2026-11-01-release-plan.md) for acceptance and remaining package/HC gates. The existing named 0.2.39 release is still open; no new version or production rollout is claimed.

## November 1 — HC responsiveness diagnosis ready for personal-Mac implementation

Read the [November 1 release plan](2026-11-01-release-plan.md). A targeted live CPU sample and
synthetic inspector profile identify repeated global integration scans in a timer's promise chain.
The 600-chat synthetic case performs 1,201 scans and starves timers; a one-pass yielding control
removes that amplification. The committed probe uses synthetic data only. Production correction,
regressions, signed package and two-interval HC acceptance remain required. Baseline is merged
0.2.39 source `08db248`, not the older main checkout. No installed state was changed.

## October 30 — web and Windows publication complete over SSH

The 0.2.39 website is deployed: 9,221 file hashes, nine public assets and fourteen endpoints pass,
with configuration/schema/nutrition preserved. Ordinary restore failed; the existing isolated
captured-state verifier passed and that qualification remains explicit. Two local recovery
generations and one server generation remain.

Windows `windows.06ac0b603ae1` is installed/healthy and publicly verified. Original full packages
transfer through the working deployment SSH identity. Scoped directory access and a fixed read-only
hosting audit replace browser upload workarounds; private account/key routing stays in the hosting
workspace. All 25 distribution files and 22 public metadata hashes pass. The current descriptor names
the October thirtieth release, missing targets have empty catalogs, and seven old public generations
plus duplicate upload files are retired. Installer Authenticode remains unsigned.

Both physical devices are installed at 0.2.39 / 2610.30.1 with documented preservation/launch timing.
Final corrective Macs still require normal idle and post-restart verification; Linux/secondary Windows laptop await their
destination approvals. Keep this release open. Do not rebuild accepted packages or repeat completed
device/website recovery operations. Private checkpoints carry exact receipts and remaining work.

## October 30 — final native packages accepted, rollout still open

Frozen Mac source `5bcbd89` has an accepted signed package and matching source, with exact-package
TLS/original notice-color fixtures and unchanged hashes. Its public envelope now independently
verifies against the trusted publisher and accepted payload. Both installed Macs still run the
earlier healthy 0.2.39; final corrective coordinators await their normal destination approvals.

Frozen Windows source `3422822` adds serial pinned Electron preparation before parallel tests.
Native acceptance passes that step, 1,351 tests/six skips, static checks, official extraction,
synthetic packaged UI/PTY/restart checks, integrity preservation and publisher verification.
The installer is Authenticode unsigned. The live owner remains 0.2.36, awaiting a normal human
restart before staging/handoff. Prior integrity and failed build evidence remains preserved.

The signed physical iOS 0.2.39/2610.30.1 candidate verifies with existing paid identities, but both
devices require unlocking. Both shared simulators are updated with saved selection preservation;
normal phone authenticated cold reconnect is independently verified. Opt-in menu-touch automation
still fails separately. Website production and current-only public package activation remain pending.
See the release implementation/rollout records and private command-center checkpoint for exact pins.

## October 30 release — R14 browser follow-up and Mac rollout

The operator authorizes R1–R14 implementation and installation on Build Mac and Work Mac,
remaining at 0.2.39. Other-platform builds/deployment still follow verified HC installation.
Current source adds single-label intranet host:port parsing and a direct **Accept certificate and
continue** button on the themed error page. No confirmation dialog or menu is required. Chromium
shares acceptance by browser profile, hostname and exact certificate for the current app session;
changed certificates and other profiles stay blocked, and restart clears acceptance. Error pages
use the saved Emerald Canopy/Daylight/custom palette and update when saved colors change.
Synthetic native acceptance passes custom HTTPS ports, one-click input, script-click rejection,
profile/session boundaries, changed certificate, restart expiry and live theme changes.

Current accepted source is `0a2b6a425c47bd3a704ffb390a1fdcc6bf6fb864`, build
`0a2b6a425c47+src.9af8d6057aac`, full installation hash
`3b100dac4cc38da2d2380560dee3b0bf866ba97e3623275dee0bb0c2111a16bb`.
Source suite 1,347 pass/four skips and static checks pass. Five exact signed/extracted-package
UI fixtures pass, with unchanged app/archive hashes. See the implementation record for all pins.
The broad fixture initially saw transient state-display failures; unchanged package rerun passed
all assertions with owner diagnostics. Private receipts preserve both outcomes.

Build Mac independently prepared this R14 candidate without handoff and remains on 0.2.33.
Its superseded preparations were cancelled through their owner coordinators. HC independently verified all asset/source/signing pins using its documented isolated proteus
context; the initial unscoped CLI failure was not evidence that this context was invalid. It
prepared and handed off the exact candidate. It restarted on the exact accepted 0.2.39 build, with independent package/Apple identity and owner
health verified. Saved settings are byte-identical, notification/browser-profile preferences
match, all prior website records survive and owner preservation covers 577 runs/45,004 events.
Two verified recoveries remain after policy-compliant rotation; no separate migration outcome
is recorded. Installed lifecycle/shared-close/site-delivery checks remain limited as documented. Do not copy credentials
or change global logins. Two recovery
generations and active work remain preserved. Task duplicate/superseded payload retirement freed
1,558,646,784 observed bytes, retaining one accepted app/archive/source set plus receipts.

The installed command-center input guard cancels a waiting handoff when another chat receives
task feedback. Source 24df95f fixes this using private owner-only provenance while preserving
human-input checkpoint review and all queued/running idle barriers. Final Build Mac bootstrap
handoff must use notify:false after other feedback settles, followed by normal command-center
turn completion; no forced idle, unrelated cancellation or journal edits. The new owner observer
continues update monitoring through restart. Verify actual installation and user-profile behavior.

The reported installed-browser intranet failure is ERR_ADDRESS_UNREACHABLE for hostname and IP.
Read-only TCP checks reach the port; verified TLS reports an untrusted issuer. macOS shows Local
Network access enabled; an observed OFF/ON refresh restored that grant but did not resolve the
failure. Root cause and live resolution remain unverified; neither parser tests
nor synthetic TLS acceptance alone establish the reported connection fixed.

R12 shared cache/history/draft tests and R13 actual page-generated notifications pass source and
package fixtures. Real Fusion is unavailable in the refreshed catalog; actual Slack/Web Push,
server APNs and iPhone acceptance remain pending after HC. Preserve canonical main's earlier
uncommitted planning notes during eventual integration. The named release remains open in draft
PR 24; finish all required platform work before merging/syncing/pushing and closing release work.

Earlier entries below are historical checkpoints, not current holds or pending-approval claims.

## October 30 release open as 0.2.39 — distribution implementation

The operator authorizes command-center distribution and codifying named release/version,
repository plan/implementation/rollout records, current-only public packages, native first builders,
main/PR/push closeout and bounded app/site/simulator retention. R1–R10 remain on their collection
hold. See [release process](release-process.md) and [implementation](releases/2026-10-30/implementation.md).
Work is isolated on codex/oct30-update-command-center; no installed app, existing prepared update,
server package or remote target was changed. Final Node validation passes 1,324 tests with four
platform skips; static/diff checks pass. Native package/publication/installation remain unverified.

## October 30 — October 27 release permanently closed

The operator closes this release regardless of device rollout. All implemented source is merged
into main, including the tested 0.2.38 version commit; future R1–R9 planning is committed under
its existing implementation hold. No open PR, active local release effort, development branch
or extra worktree remains. No more builds, installations or recovery mutations are required for
this cycle. Historical status below is evidence, not a standing continuation request.

See [terminal release closeout](2026-10-30-release-closeout.md) for accepted artifact pins,
validation, archived transfer/checkpoint histories, disk cleanup and deferred live-data limits.
The private 0.2.38 candidate and all user/recovery data remain preserved.

## October 30 — shared-window membership/order fix merged, deployment pending

Source implementation `c985e92` reproduces and fixes live order rejection from duplicate chat
aliases, lost typed navigation errors over local HTTP, and duplicate history seeding after native
owner moves. Named restore now materializes missing descriptors in owner order and retrieves
complete history before projecting window presentation. Real concurrent edits, pending operation
identities, intentional closes/moves, independent local selection, drafts and reading positions
remain protected. Historical records and explicit retained-tab recovery remain intact.

Validation: 1,316 Node tests pass, four skip; static checks pass. Disposable real Electron checks
cover concurrent opens, keyboard reorder, inactive workspace adds/moves/closes/reorders, two-window
selection/scroll/drafts, named restoration before hydration, restart, 451-entry Back/Forward
preservation, legacy unregistered chat preservation, native links and explicit owner closes.
The raw HC saved counts were not used as proof of the live root cause. HC remains on its installed
0.2.37; no deployment or live user-data reconciliation occurred. Build/package acceptance and an
authorized update are required before claiming this correction installed anywhere.

## October 30 release collection started October 29

Current work is **request collection only; do not implement yet**. The
[October 30 release plan](2026-10-30-release-plan.md) records Copilot Fusion, the existing green
palette as Emerald Canopy, a white Daylight preset in Colors, preservation of saved themes across
updates, and quieter/accurate/deduplicated notifications with five-second expiry. R7 adds
**Clear all** for Needs attention without opening every chat; acknowledgement persists, new
events can reappear, and pending questions/approvals remain intact. The plan includes 35 current
palette values, source investigation leads and future acceptance criteria. R8 records video
autoplay despite the enabled blocking preference. R9 extends Auto-approve tools and remembered
approvals to Proteus actions such as `proteus_chats`, including owner access gates and persistent
scoped rules. R10 captures visible cross-window divergence in two screenshots: shared project
counts differ at 19 versus 20, and the closed news tab remains in the other window. The visible
version is v0.2.38; exact build and root cause still need diagnosis. Shared tab information must
agree in every window's strip, sidebar and Tabs table, independent of which window is active. Notification/autoplay causes and live Fusion support remain
unverified. No runtime, live settings, version, build or rollout changed. Earlier implementation and release authorizations below retain their own scope.

## October 29 — Windows 0.2.37 installer built and privately delivered

The designated Windows builder accepted exact source `73227b29ddccbcdf4674956bf5ddb9508219f659`,
build `windows.66ee0288ae84`. Native source validation passes 1,305 tests with six skips and no
failures. Static checks, packaging, official extraction, exact extracted UI/PTY/restart acceptance,
unchanged package integrity and the existing publisher signature all pass. The installer remains
Authenticode unsigned, separately from the verified signed release envelope.

The controller received the exact installer, update archive, envelope and receipts through the
operator-authorized SMB handoff and independently checked sizes, SHA-256, publisher signature,
source commit and signed package identity. Private paths/receipts stay outside Git. The original
failed attempt and its confirmed fixture startup rejection remain preserved. All task-created
Windows probe files were moved out of the installed runtime; its complete prior package hash
matched again. No installer ran, pairing changed, public release activated or other platform
was deployed. The operator owns laptop installation and incoming-only setup; actual target
pairing/feedback and the optional exact-executable managed-role exercise remain unverified.

## October 29 — Windows 0.2.37 fixture correction prepared

The original exact-source build remains in source-tests without an accepted package. Approved
diagnostics identify its surviving file as `computer-access.test.js`. An isolated Windows probe
reproduces ordinary temporary-home ACL rejection; the copied fixture using the existing private
directory and reverse-order cleanup helpers passes all four unchanged assertions. The source
correction uses those helpers and registers cleanup as each resource is acquired, so a startup
failure cannot leak the already-started relay. Runtime policy and permission checks are unchanged.
The full local suite passes 1,307 tests with four skips; static checks pass. This does not establish
native full-suite or package acceptance. Keep the original frozen source/job and failure evidence;
a superseding source pin/build requires operator release. The Windows coordinator also needs to
move its task-created probe evidence out of the installed app and reverify the original package.
No installer is accepted or delivered, and no laptop installation is authorized to this chat.

## October 29 — Windows 0.2.37 build authorized for manual installation

The operator authorizes the designated Windows desktop builder to prepare the exact source
including managed-computer change `c344fb9` as a distinct 0.2.37 installer. Use a fresh unassigned
purpose:update coordinator with captured defaults. Source/static, official extraction and exact
extracted-package acceptance/signature/hash verification remain required. Return immutable
installer, archive and signed manifest identities plus an accessible private artifact location.
This authorization does not install on the family laptop or builder, change pairings, reverse-pair
the target to its controller, activate the public feed, or deploy any other platform. The operator
owns laptop installation through their existing remote-support workflow. Build acceptance and
live installation remain separate. Progress/evidence stays in private release receipts.

## October 29 — managed family computers, next-release follow-up

Computer Connections adds a managed role that denies outgoing desktop connections and nonlocal
agent chat access while preserving incoming management. Explicit management invitations grant
resource access only to the newly paired device. Controllers can edit destination roles using
revision-checked durable commands. Ordinary pairing and existing document/live-browser grants
remain unchanged. Shared provider sign-in grants no Proteus computer authority.

Reuse controller-owned task observers for origin-only questions/results; no reverse pairing or
child-selected callback destination is introduced. Policy changes close outgoing sessions and
observers, invalidate pending connection/results even after a quick off/on toggle, and preserve
saved credentials/drafts. Validate policy before starting providers/workers; corrupt records fail
closed without replacement. Passive policy refresh preserves Connections form drafts and focus.

Full Node validation: 1,307 pass / four skips. Static checks and actual disposable Electron
role/invitation UI checks pass, alongside encrypted one-way workspace/project/tab/history and
chat question/result checks. These fixtures do not establish installation on a new family Mac
or Windows laptop. No live policy, pairing, build or deployment changed. Held for next release.
See [remote setup and boundaries](remote.md#october-29--managed-computers-and-one-way-administration-next-release).

## October 29 — shared project windows and recovery, next-release follow-up

The operator reports different Ember tab lists in two HC windows and requests one owner/container
content set, independent local selection/scroll, existing paired-client follow and lazy browser
residency. Open inactive project/workspace roots now receive owner membership/history events.
Dormant Persist mirrors do not allocate another website renderer, including passive updates and
sibling-window restore. The same browser toolbar survives history/loading hydration, retaining
real input nodes and drafts; concurrent tab-table refreshes retain fresh input/focus.

Engine Room → Windows gains an explicit retained-session recovery scan/review. File parsing runs
in a bounded worker. Current worker stacks, including retained closed-descriptor navigation, stay
authoritative; alternative historical branches become separate unloaded logical tabs. Stable
source/revision review and compact intent/result receipts guard partial/uncertain recovery.
Unavailable/moved identities and unknown historical Close provenance are disclosed. Legacy local
views remain recoverable without hiding explicit new navigation from canonical publication.

Disposable Electron acceptance covers inactive project membership/history, independent local
browser scroll, unloaded Persist mirrors, focused drafts/filter, and actual recovery dialog with
Forward history, repeat-scan identity and no website load. The encrypted two-desktop fixture also
passes both-way URL/selection and sustained nested-browser scrolling, independent cookies and
inactive-root presentation isolation. Full Node validation passes 1,301 cases with four skips;
static checks pass. HC's private audit covers 98 retained records and 66 current browser stacks /
830 entries: its questioned stack is retained. Nine original identities and two alternative-history
copies are recovered through the live owner, with prior current stacks unchanged. Visible window
convergence remains unverified on that installed version. Private evidence stays outside Git.
This remains held for the next release; no app redeploy.

## October 29 — native website dialogs and Copy tab ID, source-only follow-up

The operator requests fixing website-originated native modal sheets and adding **Copy tab ID**
above **Persist tab**, with both held for the next release. Remote page/extension creation uses
one documented Electron dialog policy; alert/confirm cannot open native app-window sheets.
Page HTML dialogs and trusted host approvals remain available. Copy uses the clicked tab's
browser-tool ID and the existing clipboard boundary, without altering tab state or access.
Full Node validation passes 1,293 cases with four skips and static checks pass. Disposable
Electron checks cover background/foreground/repeated/frame/extension prompts, interactive shell,
HTML dialogs, unsaved-page protection and the real tab menu/clipboard flow; preceding source
fails its native-dialog preference assertion before a website script can open a native sheet.
See [browser behavior](browser.md) and [decision](decisions.md#october-29--untrusted-page-scripts-cannot-open-native-app-dialogs).
No candidate rebuild or live deployment is authorized for this follow-up.

## October 29 — combined 0.2.36 rollout in progress, HC authorized

The operator requests the combined iOS/desktop/web changes and full physical iPhone/iPad,
Build Mac, Windows and website deployment after the Windows distribution chat finishes.
The Windows gate completed with signed source `66ce6f0`, installed/published 0.2.35
`windows.867dc88cfd12`, 1,261 native passes / six skips, packaged navigation/restart acceptance,
3.35-second helper readiness, preserved views/history/drafts and two verified recoveries.
That exact final source is merged into combined 0.2.36 (native build 2610.29.1).
The operator lifted the HC hold; its prepared update is now included. Web attachment parity,
iOS cache durability, chat-access Auto-approve and passive native notifications are implemented.
The pre-merge suite passes 1,269 Node cases / three skips, static checks, 103 PHP cases and the
full encrypted web workflow. iPhone passes 156 units; iPad passes its 155-case full suite and
three final durability regressions. Final merged Node validation passes 1,293 cases / four skips,
and static/exact Mac package acceptance passes. The website and both simulators are live on
0.2.36; actual-owner simulator pairing and cold reconnect pass. The physical iPhone is installed,
preservation/launch verified and rotated to two recoveries. The iPad is installed with final
qualified historical readback, controlled launch and two verified recoveries; current encrypted
cache equality and physical gestures/reconnect/push remain unverified. HC and Windows 0.2.36 are installed and healthy, with
two verified recoveries each; Windows native visual acceptance passes. Build Mac is still on
0.2.33 with the exact 0.2.36 candidate prepared: new input reset its earlier idle handoff.
Linux 0.2.36 is now installed and healthy: source/native package/update/rollback/failure checks pass,
seven runs and 2,839 event prefixes verify, encrypted peer inventory reads work, and two full
recoveries remain. Its full browser credential/history audit remains qualified. Runtime source is `6903064`;
all obsolete worktrees and redundant local release branches are retired. Website sidebar follow-up
`6903064` is deployed and signed-in colors/asset/endpoints verified; server/local retention is
complete, with an explicit ordinary-restore qualification. See the
[release ledger](2026-10-29-combined-release.md) for current limits and remaining work.

## October 29 — iOS main-thread profiling and smoothness fixes

Simulator preview apps were paired with the real Build Mac and profiled with Time Profiler
during a scripted real-data walkthrough. Sidebar/Home derivations and encrypted cache saves on
the main thread caused 32 potential hangs on iPhone; fixes bring the same walkthrough to none
(iPad also none). Repeat the measurement with `scripts/ios-real-host-profile.sh`. Findings,
caveats and a prioritized list of what to check next if freezes remain are in the
[iOS profiling notes](2026-10-29-ios-main-thread-profiling.md). Simulator Debug builds only;
no physical device was updated or profiled.

## October 29 — source-only execution and Claude continuation corrections

The operator approved replacing the 30-minute host execution limits with a two-hour safeguard
and preserving Claude continuation in the same session. Claude/Copilot active execution and the
no-progress watchdog now use that threshold, excluding human waits. Claude gains typed timeout
recovery and the existing explicit, bounded automatic continuation control. Separate evidence
identified premature native background-task teardown and an orphan notification result that
completed a follow-up before its input was accepted. Input UUID acknowledgment and provider-local
task lifetime tracking now prevent those failures without resending uncertain input.

The final combined Node suite passes 1,260 tests / three skips, static checks pass, and isolated
Electron recovery acceptance passes preference enable/revoke, Continue and enable, session/queue
retention and draft preservation. Regression fixtures cover both native lifecycle failures and
cleanup-before-resume. No new package/install or live paid Claude turn was performed. Concurrent
iOS work and current sessions are preserved. See the [analysis](2026-10-29-claude-continuation.md).

## October 29 — source-only owner-thread correction

The operator requested analysis and a conventional fix for continued HC hangs. A new bounded
state worker performs display filesystem resolution, permission hashing and HTTP serialization;
the owner retains fresh authorization and mutations. Cache revisions reject obsolete worker
results. Worker failure/timeout/shutdown and transfer timing are explicit. Full Node suite:
1,244 pass / three skips; static checks and focused desktop typing/scroll acceptance pass.
The 500-chat Electron fixture measures synchronous assembly 72.58 → 7.52 ms and maximum
owner timer gap 84.55 → 13.13 ms against installed 0.2.33. No new package/install occurred.
Other concurrent iOS edits and prior update receipts are preserved. See the
[analysis and remaining limitations](2026-10-29-main-thread-responsiveness.md).

## October 28 — Build Mac 0.2.33 installed, qualified acceptance

The local supervisor completed job `cacc7323-2d2b-51ac-9dc2-01aa3cad1e1a` with outcome
`updated`, verified health and one delivered same-chat continuation. The installed build is
`262d121f6e51+src.7ef610dae5d5`; its complete bundle hash is
`5bc494117c11446b418a28ef8b7e846f71e0d19f0fd4ff1b0f6528f3fe0c7a54` and strict Apple
signature passes for `org.proteusapp.proteus.desktop` / team `TEAMID0000`. One owner and a separate
document MCP process were observed. The restricted shell initially returned `CSSMERR_TP_NOT_TRUSTED`;
verification outside that restriction passed and the failed result remains in private evidence.

At the restart barrier the owner verified 55 chat histories, 26,539 event prefixes and effective
configurations. Both retained recovery receipts, app bundles and complete recorded data trees
match their hashes, and both app signatures pass. Permissions, browser profiles/access, pairing,
settings, content tabs, desktop windows, layouts and checked history/command databases match the
cold snapshot byte for byte. Four window sessions retain their tab counts, mapped active and child
selections, and drafts; regenerated view IDs reconcile by position. Twelve browser records gained
content IDs. Project changes are scan completion metadata and one scanned-folder count. A fresh post-continuation audit matches all 55 event prefixes and 54 effective configurations;
the coordinator's sole context difference is its supplied timestamp after resumption. One of four
encrypted browser-session files changed, so its logical history is not independently verified.
Raw differences remain in private evidence. No data was restored over current work.

Cua and Peekaboo are installed; Cua Accessibility and Screen Recording are granted. Three restored
windows were enumerated and one observed. Codex continuation works; other-provider operation was
not exercised. A 66-second startup/active diagnostic snapshot showed 32 HTTP state assemblies,
mean 29.12 ms and maximum 104.31 ms; it is not an HC gesture test and does not explain all freezes.
The helper recorded +62,324,736 bytes free across its interval and staging retirement separately
observed +663,334,912 bytes; concurrent activity and APFS sharing limit attribution. The supervisor
retired its candidate, while the exact tested artifact and source remain. No other rollout or
publication is authorized by this update.

## October 29 — Windows bootstrap installed; navigation follow-up

Signed source `6699775` / 0.2.34 `windows.23aae039d780` is installed and healthy
on the designated Windows target. The updater preserved chat history and drafts,
resumed the same chat, verified a new recovery and then rotated to two full
generations. Cua native observation works. Public immutable artifacts pass full
download/signature and actual installed Windows extraction; the stable feed and
page remain held. One previously selected local chat view disappeared during
initial project synchronization, while its chat/history/draft remained intact.

The new disposable Electron regression reproduces that loss on 0.2.34 and passes
with the 0.2.35 source correction. It also verifies selection/draft across reload,
no owner-descriptor resurrection and authoritative owner-close behavior. Native
follow-up packaging/installation and public activation remain separate gates.
The genuine new unassigned coordinator uses the approved captured options, but
its first desktop status call awaits a human tool approval. Do not approve that
request or route desktop work through the older builder to bypass it. See
[Windows evidence](2026-10-29-windows-distribution.md).

## October 29 — Windows distribution repair in source

The new [Windows distribution workflow](windows-distribution.md) adds owner maintenance/reconciliation and a designated per-user native builder. Source is isolated from other ongoing application edits. Native build, bootstrap, publication and live acceptance must be recorded independently. Cua Driver installation on the target is separately verified in private operational receipts; no machine-specific paths belong in source.

The initial 0.2.34 Windows package passed native source/extraction/UI/PTY/restart
checks and the installed 0.2.29 owner's signed import. Its first handoff rejected
the staged package before replacement and verified baseline recovery and automatic
continuation. An extra file / 166 bytes was recorded only by the old owner's
subsequent retirement; its cause remains unclassified. Controlled startup and
readiness reproductions stayed unchanged. Source now verifies before readiness,
retains comparison evidence outside staging and checks post-test immutability.
The second watched attempt passed candidate integrity and captured a verified
recovery, then rolled back later. Its original error was cleared by successful
baseline continuation, so that later cause remains unknown. The helper now keeps
failure receipts outside staging plus journal history and continuation context,
including when an older owner clears its current error after recovery. Receipt
storage failure does not block compatible recovery. These source checks do not
establish a successful Windows installation or publication. Full local validation
now passes 1,250 tests with three skips, plus static checks. Native package
acceptance remains required for the exact corrected source.

The signed follow-up passed native acceptance and 3.82-second legacy readiness,
but preflight found inherited retire-before-capture ordering and cancelled its
prepared job. No installation or public activation occurred. The next source
preserves both existing generations until the new full recovery and live health
verify, then rotates with compact receipts. Focused capture-failure, corrupted-new-
recovery and successful rotation regressions pass. Full local validation passes
1,253 tests with three skips, plus static checks. Native acceptance is required
for this final retention correction.

## October 28 — 0.2.33 follow-up preparing for Build Mac

The operator authorizes building pending changes and installing on this Mac, while reporting
continuing HC typing/scrolling hangs. The source includes the blank-tab correction and a new
inherited-permission display correction: repeated canonical path checks now use the bounded
request-local memo through the whole projection, with fresh actual authorization. HC diagnostics
and a failing regression support this bottleneck; longer unattributed stalls remain unresolved.
Node 1,238 pass / three skips, static and focused permission/tab/focus UI checks pass. Exact
signed `262d121f6e51+src.7ef610dae5d5` package passes signature/source checks, packaged performance
and native early typing. A fresh unassigned saved-default local coordinator owns prepare/handoff
and automatic post-restart acceptance; the subsequent installed result is recorded above. HC receives no new update from
this request. See [follow-up acceptance](2026-10-28-followup-release.md).

## October 28 — HC 0.2.32 installed and verified

The operator explicitly requests HC installation now and authorizes interrupting HC chats as needed. A new unassigned saved-default update coordinator owns this install. The exact accepted Build Mac artifact is privately staged: 0.2.32 / `6e8c4b1236d8+src.734be4e331ab`, source `734be4e331ab…c656`, package hash `b619a43c4dd63fd9c642bdf6a0ba2a5cbe71783f10ef5916ac666927e4a5c1ab`. The archive extracts to the identical 9,412-entry signed package; matching frozen source verifies all 394 runtime files and eight build inputs. The transfer is an unpublished private draft, with no live data or credentials. The newer tab correction remains excluded.

HC now runs the exact 0.2.32 package: matching installed package/source hashes, strict-valid Apple signature, one owner process, supervisor complete/updated, verified health and delivered same-chat continuation. The isolated route to the existing intended GitHub account transferred all four exact assets without a global login change or credential copying. The coordinator reused one supervisor job through new-input protection. The authorized planning-chat cancellation and operator normal quit/reopen cleared the blockers; a later scheduled chat finished normally. No forced exit or journal edit occurred.

The supervisor verifies 507 chats / 35,932 pre-restart events and effective configurations. Two verified recovery generations remain. Selected permissions, profiles, pairings, settings, history database and layout files match the snapshot. Semantic comparison retains all 10 projects, 184 content-tab memberships and 346 window tab records across seven sessions; 106 regenerated window IDs reconcile through stable content identities. URLs, profiles, placement, visibility/persistence, selections and existing drafts match; one empty draft was added. One capped 50-entry browser snapshot rolled forward by one entry, with the oldest retained in recovery; live global-history retention was not established. Two scope revisions and activity timestamps changed without independently proven triggers; nine scan completion times advanced. Raw and corrected logical receipts remain. Codex continuation works; other providers lack authorized model access. Neither Cua nor Peekaboo is installed, so interactive desktop acceptance remains separate. Reported update space change: −1,634,361,344 bytes. Private task/asset receipts stay in the coordinating workspace. This authorization supersedes the earlier HC exclusion below.

Final hygiene verifies both recoveries' complete receipt/app/data trees. The older tree initially had two extra SQLite sidecars: an empty WAL and zero-frame SHM, with no open handles. Their intact bytes/metadata and original failed assessment remain in compact private evidence; moving only those extras restores the exact original tree hash. The supervisor already retired its candidate. Both unused task transport/extraction roots were retired after dependency checks, with a separately observed +1,602,240,512-byte space change (concurrent activity may contribute). The local disposable source checkout and redundant transfer archive were also retired; exact source/artifact and compact receipts remain available privately.

## October 28 — simulator connection acceptance and tab correction

This Mac's supervisor confirms the accepted 0.2.32 package is installed and healthy. On `oct27-release`, a new focused test reproduces the first blank main-strip tab disappearing when initial reconciliation finds an already-populated owner registry. The source fix preserves `pendingOpen` until owner acknowledgement, including when a native state broadcast registered the view before the create reply. Focused UI, early native typing, 1,237 Node tests / three skips, and static checks pass. This correction is not yet packaged or installed.

Existing iPhone/iPad simulators received and launched 0.2.32 / 2610.28.1. Each passes explicit live pairing and a separate normal cold-start reconnect using its saved pairing against this running Mac. Non-secret indexes retain prior destinations and select the real local owner. Apps were relaunched after testing; process/boot checks pass. Post-test owner samples reported the clients offline, so do not claim continuous simultaneous connectivity from these results. No physical device update occurred. HC Jira rendering remains unclassified because its tab is unshared and sharing/developer requests time out; the operator was asked to use that tab's robot button. No Jira/profile/theme state was changed. See [the evidence](2026-10-28-release-evidence.md).

## October 28 — 0.2.32 (October 27 requests) on `oct27-release`

Implementation and validation status is in [the release evidence](2026-10-28-release-evidence.md); design choices are in `decisions.md` (October 28). Authorized installs for this release are this personal Mac (through a normal update coordinator) and the iOS simulators only. The downloads.proteus.example website change for rich push text is source-complete and tested but **not deployed**. Physical iPhone/iPad, Work Mac and other computers are not updated by this release request.

## October 27 — Corrected Mac and native releases installed

The corrected `abac31955b11+src.25f29d666329` Mac package is published and its complete HTTPS archive, installed 0.2.30 verifier, official extraction, all four file hashes and public page pass. Package hash `8f9f53553f7926e31c13ea17741129d78d12351d3db780b0cfdc059b0f6d3a25`; envelope SHA-256 `841a0e6f439bb8e4c3ffb8160d7ea638ee66fb417c7d52d81de1dfa249da0b61`. Private portable source verifies all 391 runtime/eight build-input hashes. The original published release is retained. Site audit preserves 1,140 unrelated files/13 symlinks, with zero new follow-up error-log bytes; verified recovery rotation is complete. See [current evidence](2026-10-27-release-evidence.md).

The NEW unassigned version-named local coordinator used saved defaults, owned prepare/handoff and resumed in the same chat after restart. Build Mac now runs the exact corrected 0.2.31 build above: supervisor `complete` / `updated`, verified live health, delivered continuation and matching installed package hash. All pre-restart chat/event/configuration receipts verify, logical tabs/drafts and checked permissions/profile/peer/settings/schedule state remain, and original receipt rows pass integrity/preservation checks. Expected metadata differences are task status/feedback and `offlineSince`; live relay connectivity remains unverified. Two full recoveries and their receipt hashes verify. Strict signature checks passed twice; one separate `CSSMERR_TP_NOT_TRUSTED` inspection is retained rather than rewritten as success. No signing reset or separate migration was performed. Supervisor space delta is -2,054,074,368 bytes, including concurrent activity. Live native startup/version is observed; the offscreen Updates navigation limits installed page-specific UI acceptance, while exact-package UI checks already pass. See the ledger for limits.

Both physical devices run corrected 0.2.31 / 2610.27.2: 290 phone/260 tablet protected files match before launch, both processes launch, and four saved destinations/selection remain per device. Two verified full recovery generations remain each. Physical gestures/reconnect/push are separate.

Both Macs' existing Proteus copies verify as the HTTP/HTTPS default browser; Personal's choice also survives the app update. Personal used the built-in Make Default action after the operator exposed the control; earlier external-process setter attempts were not repeated. HC used host-local CoreServices APIs because native drivers were unavailable. HC's HTTPS setter returned `-54`, preserved in the original record, while initial and separate fresh read-only acceptance both verify `org.proteusapp.proteus.desktop` for both schemes. No setters were repeated for acceptance. The dated verification receipt stays on HC. Live Windows repair and Apple entitlement review remain separate; neither outcome is implied. Windows fixes are tested in source but not installed in this workflow.

## October 27 — Follow-up source validation (historical checkpoint)

The operator reported a chat selector reverting to “Oct 23”, absent Windows provider defaults, a Windows `ENOENT` for an older completed recovery, and a blanket ban on steering queued attachments. They also requested attachments in inline question answers and making the existing Proteus the default browser on Personal/Work Macs. Source removes the old update-chat selector and manual handoff form. Manual updates now create one new release-named `purpose:update` chat per stable operation, with captured saved provider defaults and no project/workspace membership; that chat owns preparation, checkpoint, restart and post-install checks. Original chats and receipts remain. Update status failure no longer replaces provider configuration; provider catalog races cannot overwrite a newer selection.

Inline native/nonblocking and structured asynchronous answers now reuse exact-file/provider/device consent, with stable retries and current-turn tool reads or native steering/queue delivery. Queued attachment steering checks the provider's advertised media types and forwards verified bytes; ambiguous sends retain an uncertain event and cannot replay. A synthetic turn fixture was updated to include its real cancellation-controller shape, preserving all failure/success assertions.

Historical recovery polling recognizes a missing, absent-directory generation only when two newer eligible receipt hashes verify; existing registered or unresolved missing copies still fail explicitly. The actual Windows historical path needs owner reconciliation; no file was fabricated or backup deleted for this correction. Previously published Mac/iPhone artifacts remain frozen and do not contain these later changes until a new exact package is accepted. Browser preference work is separate from Apple passkey entitlement review: existing installed HTTP/HTTPS declarations are present. HC's narrowly scoped maintenance task awaits a human tool approval/connection; Personal native control is background-only and cannot scroll to the offscreen default-browser button. A request to expose that control is pending; neither handler change is yet verified.

Follow-up validation: full Node suite 1,226 pass/three skip/zero fail; static checks pass. Synthetic update UI verifies provider controls survive a Windows recovery error, rapid provider switches keep the newest catalog, no existing-chat selector remains, and uncertain create retries use the same operation. Inline-question UI verifies screenshot picker/explicit file consent, stable message ID, exact provider and retained composer draft. Real disposable Electron attachment/new-chat/queue/steer UI passes. Native simulator compilation and all 153 units pass. Full-suite initial failure was a synthetic slot lacking a cancellation controller; adding the real slot shape preserves its original failure/success/idempotency assertions. Current signing/build and live installation remain separate gates.

## October 27 — Mac release published; iPhone installed

0.2.31 is [published](https://downloads.proteus.example/downloads/proteus/mac/arm64/). The complete HTTPS archive, publisher envelope, installed 0.2.30 verifier and actual official extractor pass; all four publication hashes and the unchanged original server tree verify. Exact signed package hash is `9475b46754aba01578bd7e0f0440c7a98f344c0ec7278260f89cad90ffb0792c`. Private corresponding source matches all 390 runtime files/eight build inputs, including the frozen changelog. Final Node suite: 1,224 pass, three skip; static checks pass.

Physical iPhone 0.2.31 / 2610.27.1 is installed and launch-verified. All 290 protected files match before launch; four saved destinations/selection remain. Exactly two verified full recovery generations remain. Physical gestures/reconnect/push were not exercised. The iPad remains locked with no new capture/install. This Mac remains on 0.2.30 because creating the required unassigned update coordinator returns “Configure update coordinator defaults in Engine Room → Updates first.” Await saved defaults, then create with `purpose:update` and use the coordinator's own supervisor job through the idle barrier; do not substitute a model or prepare a job in a different run. No other desktop rollout is authorized. See [the evidence ledger](2026-10-27-release-evidence.md).

## October 27 — Implementation checkpoint (superseded deployment status above)

Use the existing `codex/oct26-release` checkout and [current evidence ledger](2026-10-27-release-evidence.md), preserving the [22-item contract](2026-10-26-release-plan.md). Version is 0.2.31. Source implementation is present, with current Codex native child lineage verified against the installed CLI; the root cause was current `subAgentActivity` events arriving before child approvals, while the adapter recognized only older relationship shapes. Unrelated/expired child requests still fail with scope provenance. Provider-neutral children retain captured provider/model/account/context and stop on parent expiry/revocation.

Final Node short-temp suite: 1,223 pass/three skip/zero fail; static passes. Phone/tablet 153-unit suites and corrected actual A→B→A/question-choice UI pass. Initial zero-test selection and offscreen pairing fixture failures remain in private logs; correcting test setup did not weaken product assertions. Real Electron DNS/Retry and rapid page notification/dedup/click acceptance pass. Desktop paste/menu/agent/speech/window checks and measured projection batching evidence are recorded in the ledger. Live Claude/Copilot/MTPLX, real Linux/Windows appearance, audible voice preference, broad resource attribution and physical-device acceptance remain distinct gates.

Eight obsolete local branches and 49 remote development refs were removed with exact head checks; main and 49 signed recovery/transport refs remain. Preserve detached worktrees, prior artifacts and receipts. Concurrent Linux validation documentation was preserved in 10a1970. No other desktop installation is authorized by this deployment. The original request authorizes this Mac and intended iPhone/iPad after acceptance.

Existing Mac signer is retained. Publisher signing must use the existing protected key and trusted public-key match; no key copying or trust replacement. Local/pushed updates use saved-default unassigned coordinators and the supervisor idle barrier. Publication, independent full HTTPS verification, Mac handoff, physical iOS installs and two-generation recovery accounting remain pending. No completed model turn or dispatched task is an installation receipt.

## October 26 — new release planning and branch reconciliation

Continue from `codex/oct26-release`. The operator requested a model switch before feature
implementation. Read [the implementation plan](2026-10-26-release-plan.md) and
[branch audit](2026-10-26-branch-audit.md) first. This planning turn merged Windows recovery
validation at `592d362`, recovered two missing historical Linux reports and confirmed 13
historical feature branches have exact aggregate patch equivalents in main. The 29 focused
link/update tests and static checks pass. Eight obsolete local branch labels were removed;
their commits and detached worktree files remain. Main and this release are the retained local branches.

R1–R22 include the original note/screenshots, a read-only subagent panel inside the parent chat,
and inherited applicable authorization for delegated work. Child read/patch tools failed even
after explicit user authorization; their wording alone does not prove a human refusal.
No feature implementation, package build, publication or installation occurred in this turn.
The original authorized destination scope is this Mac and the intended iPhone/iPad after acceptance.
Original intake and hash-verified copies remain outside Git. Follow the plan's ownership waves,
verification and existing supervisor/device retention requirements after the model switch.

## October 26 — exact Linux Codex update installed and verified

Exact source `4b90654706d79930d6c94cca9ead073c77d0d73f` is installed as `linux.8808ae9c976b`,
whole-package SHA-256 `a7c6699076c49b53dc94f06e1f32a4124e686e7b9af7f4f39bcc4e4116f0a2fa`.
The prepared native supervisor completed after explicit operator download/dialog/automation idle
confirmation and the ordinary owner barrier. One normal owner/lock matches; old owner/helper are
exited, barrier released, no blocker/error. This external bootstrap had no coordinator run ID,
model continuation or replay of the failed frozen396 task. Do not install that older candidate.

Installed Codex discovery now succeeds with eight available, non-stale models and existing sign-in.
The relay and existing encrypted peer are online; pairing bytes and all prior local/peer chat IDs
remain. An initial partial connection observation is retained. The restored Providers screen was
visually verified after the operator unlocked the desktop; locked dark captures remain evidence.

Actual cold/native event/context hashes, original sessions/configuration, saved tabs/drafts/history,
all current cookies and navigation/retry rows verify preserved. Existing historical exceptions were
not restored or extended. Only scan/poll metadata, a reading-position locator and derived peer cache
are qualified. An independent audit's numeric copy-counter interpretation defect is explicitly
classified with original false output retained; actual app/root/copy hashes and complete counters
verify. Exactly two recovery generations remain, including the bounded transcript supplement in
the new generation. Measured free space is 1,934,013,313,024 bytes, down 765,800,448 from preflight.

Source tests/static checks and all three packaged supervisor transitions pass. Broad UI fixtures
remain explicitly incomplete for stale selectors/geometry/close-window expectations; do not claim
all attempted tests passed or infer unexecuted remote stages. See [the artifact report](2026-10-26-linux-030-4b90654.md)
for exact identities, preservation qualification and remaining fixture maintenance. Other computers
and physical mobile installations were not repeated by this Linux rollout.

## October 26 — Linux Codex launch failure; source correction accepted

The user completed Ctrl+Q/reopen. The attempted continuation of the existing Linux coordinator
failed with `spawn codex ENOENT`, before model execution or any prepare/install effect. Do not
retry that old frozen396 deployment task: its package lacks the newly required discovery fix.
The user's working external Linux Codex reports the desktop executable present and runnable at
`/opt/codex-desktop/resources/codex`. This is executable discovery, not evidence of lost sign-in.

The Linux resolver now respects explicit overrides, executable PATH entries and known native
locations, including that desktop bundle. It rejects non-executable automatic matches, supports
symlinks and avoids shell discovery. Existing update environment code already preserves the
override and KDE context; isolated smoke overrides stay authoritative. Mac/Windows default
discovery is unchanged. Six new regressions/29 focused cases pass; full suite: 1,204 passes,
three existing platform skips, zero failures; static checks pass. Baseline failures are retained.
This is Mac-hosted source acceptance, not native Linux package or installed acceptance.

Next use the working external Linux Codex for the bootstrap while internal turns cannot spawn.
Read actual installed status, original-session/current work and recorded local cookie/history
exceptions first. Build/freeze an exact clean candidate including this fix, verify source/runtime
hashes and Linux package/transition gates, then use the supported local native supervisor and
ordinary idle barrier. Preserve current data, previous candidates, failures, retry identities and
two-generation recovery policy. Do not reset credentials, guess backend/environment values,
replace the app outside its supervisor or repeat completed effects. Root has not restarted,
rebuilt or installed Linux during this source correction. Windows remains with its other Codex.

## October 26 — personal Mac installed and independently verified

The authorized working-chat bootstrap completed through the native supervisor. Installed 0.2.30
is the exact accepted c6839fb4b5b1+src.483790a728e3 Mac package, fingerprint
483790a728e3e7dd64b17d2cf88a5d6761ab92270b394aa6d26bb5e756a9d623 and whole-package hash
89de0f7ebd3e76ab0d9d898c945dd51c8a7c9129742f63ce4ceaff543b13c5cd. Fresh inspection verifies
runtime provenance and deep/strict Apple signing with the existing bundle/team identity. The job
is complete/updated, health verified, no blocker/error, barrier released and helper exited.
One owning runner/lock/home matches; the second matching executable is the original Codex's
document-MCP worker, not another owner. One durable continuation resumed this same provider session.

The final cold checkpoint verifies all 42 chats/15,532 event prefixes. Original provider-session
hashes match, and effective configuration is unchanged except this resumed chat's context suppliedAt
timestamp. The early active-turn preflight hash changed before shutdown as work continued; use
the final immutable supervisor receipt/cold snapshot, both of which match exactly. All 135 shared
descriptors and saved logical tabs remain; runtime view IDs remap normally. Four saved session files
retain chat drafts and page selections. The updating chat remains selected in its original window;
the other window has a subsequently observed additional blank tab/selection. This coordinator made
no tab, URL, fullscreen or content mutations. Both restored windows were observed through native
screenshots/accessibility; control was released.

All 1,221 durable navigation entries remain with unchanged URLs; two titles refreshed. All 3,352
prior navigation receipts and 62 SQLite retry receipts are unchanged, as is the legacy retry store.
Settings, permissions, credentials, pairings, browser profiles and access grants match cold bytes.
Project configuration matches after excluding refreshed source-scan metadata. Encrypted active
browser sessions/chat index refresh and bounded reading-position changes are qualified, not claimed
byte-identical. Codex's fresh local catalog reports available/non-stale with eight models; no
credential reset, replacement chat or new authentication flow was used.

Retention now contains exactly the previous recovery plus the new cold baseline recovery, both
freshly verified app/signature/data/receipt hashes. Their cold data trees contain 6,346 and 6,034
files. The eligible oldest generation and supervisor staging were retired normally; prior failed
and completed journals remain. No full after-copy or policy rewrite. Measured free space was
28,498,501,632 bytes, up 1,452,503,040 from preflight; the supervisor's narrower interval reports
-1,936,613,376 bytes, so these are different APFS/time observations, not an exact reclaimed total.
Private compact post-install, semantic-v2 and SQLite receipts preserve the checks and diagnostic
limitations, including sandbox signing, numeric lock, helper classification and legacy no-ID history
comparison corrections. No fixtures, rebuild, remote installation, signing or publication repeated.

This completes the personal Mac bootstrap. The separate Windows Codex owns its reported startup
crash; do not infer current Windows state from historical receipts or dispatch more work there.
Linux's normal KDE relaunch/corrected update and mobile push subscription/live delivery remain
pending. Work Mac, website, iPhone and iPad installations were already completed; do not repeat them.
MTPLX stays preview-only. The installed Mac artifact intentionally remains the accepted c683 build.

## October 26 — personal Mac working-chat bootstrap authorized (completed above)

Operator explicitly authorizes this existing working chat for the personal Mac's one-time bootstrap.
The separate Windows Codex chat now owns a reported Windows startup crash; do not dispatch further
Windows update/repair/account actions from this coordinator or infer its current installed state
from earlier acceptance. Preserve every existing artifact, failure and operation receipt.

Use the retained exact signed c6839fb Mac candidate (483790a728e3, package 89de0f7e...), already
accepted in update/socket, rollback/socket and pre-install-failure rehearsals from this actual
b2da2f baseline. Fresh source proof matches all 377 runtime files/eight build inputs/1,307 source
files and pinned c683 Git blobs. Fresh package inspection/signature and installed-baseline hash
match their prior receipts. The 6,346-file latest recovery and its app reverify; the older eligible
generation's immutable audit/manifest binding remains intact without rerunning its broad audit.

Read-only preflight records 42 chats/15,498 event prefixes, four saved session files and two current
registered windows, with about 27 GB free. Only the updating chat is running. Private compact
preflight/source/recovery receipts are bound to the local-bootstrap staging record. No full live
backup was made; the supervisor must take its consistent cold recovery at the normal idle barrier,
retain two verified generations and resume this same original Codex session exactly once.
Preparation/handoff and installed acceptance must be reported separately. Do not force Quit,
cancel other work, change browser defaults or replay completed remote effects.

## October 26 — Windows ownership package accepted and signed; real installer gates pending

The exact d5dc6c9 Windows candidate is frozen as windows.c6c079eaa341. Complete Windows suite:
1,194 passes/five platform skips/zero failures; static checks pass. All nine exact-package
ownership cases pass, handles 206 → 206, no active transport resources. All eleven package gates
pass after retained fixture corrections. Notice expiry: 5,007 ms; unchanged 400 ms follow gate:
1,330/456 ms maximum gaps and 3/5 descriptor reads. Both installed .29 and candidate verifiers
accept the new signed envelope; root independently verifies its exact bytes, signature and
package/archive/installer identities using the embedded trusted publisher. The installed .29
owner and original checkout remain unchanged. No production staging/install or publication.

Frozen identities (SHA-256):

- Fingerprint: c6c079eaa34103595a774446eb515ca5a371d8317c13f89495a757e433f851e3
- Package: 22f377ce9d621dac55b93cd77af9926eeffd8da0b4339bb4bacef060fbdb9651
- Archive: df3b80292181ebf77f3b37a5a57e86ef369b461b70f35c753b16239501ba758b
- Installer: 254e2c2771e5ec82f5c9fdd8cdcbb568fe8d8c89b1f0e48f6aed099b5ef3a025
- Exact source companion: 79258496bdc0363d81999db10a6e125a1e9768b9a656777b523c9a4a8afef5ea
- Public envelope: 12e7e990cf7226086f66a373288c8f8bcfaaf8fccdc1c3d495cbf18d75524f4e (1,792 bytes)
- 120-file receipt index: b2234e3c9d8bf8bf05baaed9d76538e0486c3bab08061532542b22bdb6379640

All 788 prior indexed files and frozen57c artifacts/signature remain unchanged. Keep the actual
report's fixture qualifications: initial blocker runner launch failure, notice clock anchor and
native Windows app-root conversions. The first clean build lacked desktop/terminal; creating only
that empty directory let the unchanged package script compile its production helper. Root now
corrects directory creation in the preparer, retaining the reproduced failure and passing focused
regressions (10 passes/two Windows-only skips; static checks pass). This is a build-recipe correction,
not a new runtime or permission to rewrite the signed d5 artifact. Windows real-compiler validation
of exact 268eda7 now passes separately: 12 focused tests, zero skips/failures, static checks,
and real compilation from the initially missing directory. The preparer creates a regular
12,288-byte production helper; C# and compiler hashes match before/after. All four file/junction
parent cases refuse before compilation, and the old ENOENT is reproduced with its failure retained.
The frozen candidate still has 380 runtime files, 10 build inputs and 1,339 companion files.
Both frozen candidates and all 908 existing receipt files reverify unchanged.

Separate build-recipe validation identities (not replacement release identities):

- Helper: 99f97ae8e8b82c1da2a1e16061999741ad4f62d82461713de7d2328abc24de63
- Compiler: 46809206887326d2d24db1eff1f3064de972c3451abe766b49111450a5e08e00
- C# source: 4769431c428615535dae87927307ca8f2275c27c1a0f437e84dd539a73fb47ca
- 13-file receipt index: b1f8f1a801ec0667730d3edaf3eb6955453ca071bb8f1a75dcdbc3406130bbe7

This validation performs no packaging, signing, account or production operation. Keep the signed
c6 artifact/source companion bound to d5dc6c9 and its documented empty-directory workaround.

Real NSIS install, update-success, rollback and Windows pre-install-failure gates still require
approved disposable account isolation. No account lifecycle action is authorized yet. The pending
personal-Mac bootstrap choice, Linux normal KDE relaunch and mobile push registration remain
unchanged. Observe original durable tasks; do not replay completed signing/build/install effects.

## October 26 — combined Windows ownership source accepted; package rebuild next

Root reviewed and integrated Windows 87d78ba with packaging and whole-create idle reservations.
Complete combined Node suite: 1,196 passes/three skips/zero failures; static checks pass. Two
new skips are Windows-only compiler mutation cases, which pass on Windows; the other is the
existing Windows reader-lock case. The first Mac run retained its Unix-socket path-limit failure
under the long default temporary directory; the passing run uses established TMPDIR=/tmp with
unchanged assertions. Focused integration: 44 passes, including actual local POSIX PTY I/O.

Windows source acceptance: 1,187 passes/five platform skips; all nine real ownership cases pass,
exact final warmed handles 205 → 205, zero active transport resources. Error paths cover refused,
throwing and unconfirmed termination, actual-close-only lifecycle confirmation and serializable
startup errors. Builder hashes source/compiler before and after compile. Root additionally rejects
dangling output links. Existing framework and two compatible nested-job probes pass on that host;
clean/older framework images and genuine denied-nesting environments remain unverified.

Private Windows report: ownership-hardening/REPORT.md. Final source tip 87d78baea004b21018304e75a647c2e6d9016269;
exact-diff SHA-256 50ce075a0a16687512921f241ec205b3a09e6e95ca25c5f52d40d3e1eaaa86f8;
tested source helper 4f0145eafb1355587efedf1f138a18b7b03b628f8f49cc01093e7cb2fbc9504a;
receipt index 788c59a936972b715d5417a5100105eb2302168eb8c1b186de1461e5d34939c5.
All original failures, 582 prior indexed files and old frozen57c artifacts/signature are preserved.

Next: build from the clean combined source on Windows, use only the exact packaged production
helper for native acceptance, and verify every runtime/build-input/source-companion byte. A new
build requires its own immutable identities and signed envelope; never overwrite/re-sign frozen57c.
Do not install/publish before package and real installer gates. The temporary Windows standard-account
choice, personal-Mac working-chat bootstrap choice and Linux normal KDE relaunch remain pending.
A fresh read-only iPhone check still shows enabled notifications but no saved push subscription;
real background delivery remains unverified. Do not repeat completed mobile/HC/web installations.

## October 26 — Windows ownership integration under validation

Windows source prototype d213502 passes nine real-process cases and its complete source suite
(1,177 passes/five skips). Root reviewed its pre-command anonymous noninheritable Job Object,
bounded pipe protocol and native-handle fallback. Integration remains on a separate source branch;
main and installed Windows .29 are unchanged. A source merge is not package acceptance.

Root adds whole-create reservations (including async imports), capacity/disposal accounting and
TerminalStore-owned update blockers. Startup termination failures keep an unconfirmed blocker until
actual guardian closure; ready-session close failure keeps the running session and cannot resend
termination. A later actual exit permits metadata cleanup. The real supervisor regression waits
through startup and attached-child state, then allows graceful handoff after confirmed close.

Windows packaging compiles a fresh production helper before the snapshot, verifies its build
receipt, includes its bytes in runtime hashes and its C# source/build recipes in build inputs,
and retains compiler/helper hashes outside the package. Generated helpers stay untracked and
native source stays outside Mac/Linux runtime packages. Focused integration checks pass 44 cases,
including real local POSIX PTY input/output, update handoff, history/tmux and packaging failures.
The Windows chat is formatting/hardening its owned modules and adding bounded unconfirmed-close
coverage; merge/retest that returned source before any new package/signature.

Preserve frozen signed 57c, all original failures and receipt indexes. Real Windows installer,
update and rollback acceptance still require the pending human disposable-account authorization
and interactive/elevated setup. No production restart, account action or publication occurred.

## October 26 — Windows suite and signature accepted; PTY lifecycle fix in progress

The corrected Windows source-only run at ee6ff3e passes the complete suite: 1,173 passes,
five explicit platform skips, zero failures; static checks pass. The initial Life privacy
failure remains retained. The passing rerun uses the existing private fixture temp directory,
without changed ACLs/assertions; the first failure's exact cause is not conclusively established.
All frozen 57c artifacts, signature, 377 runtime files/seven inputs and prior receipts match.
Root independently verifies the exact 1,792-byte envelope against the embedded publisher and
expected package/archive/installer identities. No production installation or publication occurred.

Fresh actual .29/.30 PTY comparisons confirm a preexisting real defect: natural shell exit
leaves a synthetic descendant alive through TerminalStore disposal until its 12-second deadline.
Explicit close kills that descendant in both versions. Both share the Windows onExit/child.kill
path. The vendor console helper fails AttachConsole, then its five-second numeric-PID fallback
finds the old shell absent (ESRCH). No actual PID reuse/unrelated kill was observed; do not call
the fallback identity-safe. useConptyDll:true removed the warning but failed natural-exit and
owner-lifetime bounds; preserve those failures and do not use it as a fix.

The authorized Windows chat is building a source-only prototype on a separate branch/worktree
from ee6, using Windows Job Object ownership established before commands run. Required gates:
natural/explicit/crash cleanup of the full owned tree, bounded helper/handle/timer lifetimes,
correct output/input/resize/exit/history/access, failure before startup commands, and no numeric
PID fallback. Root review is required before merging or rebuilding/signing a new candidate.
Preserve frozen 57c and all original failures. No account/elevation/security/production changes
are authorized by that prototype dispatch. The temporary standard test-account approval remains
pending for real installer/update/rollback acceptance; never reuse harness/service accounts.

Late preview hide/show and notice dismiss/display are trusted main-frame calls rejected after
global closing/registry closure. Renderer cleanup catches execute; no unhandled page errors,
late native display or browser command occurs through final teardown. Keep these closing guards;
the diagnostic does not justify a runtime patch or claim empty stderr. Private full reports and
task/operation identities remain in the rollout checkpoint. Do not repeat signing or installs
based on queued older task messages.

## October 26 — Windows signed; native inventory correction accepted

The existing authorized Windows chat built clean 57cde39 into frozen windows.086cb65808ff.
All 1,324 source files, 377 runtime files and seven build inputs match; supported packaged
UI/PTY/history/Team/search/shutdown/notice/provider/follow gates pass. Follow at 400 ms keeps
1,321/453 ms gaps. Preserve original fixture failures and their external-only corrections.
No production prepare, installation, restart or publication occurred.

Private signing with existing publisher 92b49fc0e69763fbd06099e2 passed protected-owner/public-key
checks. Both installed .29 and candidate verifiers accept the immutable envelope:
0.2.30-windows.086cb65808ff-win32-x64, 1,792 bytes, SHA-256
5019ee3ca8d6525828d54b866819a3222d62acfef90b57b8319904f9136edb67.
The private key stays in its original protected Windows location; do not copy it or alter trust.

The original full Windows run excluded a real native-inventory failure; it is not full acceptance.
Two Swift test classes used the same method name. The tablet method now has its unique Tablet
prefix, and the shard regression explicitly requires it in the iPad suite. Focused inventory,
full Node (1,177 passes/one skip), static checks and the actual renamed tablet choice/custom-answer
UI flow pass. This is test-only: frozen runtime packages and installed mobile apps are unchanged.
The first restricted Node run could not create temporary fixtures; retain that sandbox failure
separately from the passing normal-access run. Rerun the full Windows suite with this corrected
test source; do not rebuild or silently replace its frozen package/source companion.

Windows still needs real NSIS/update/rollback tests in a genuine disposable account/guest. Existing
production-registration guards remain; Sandbox/Hyper-V are disabled and no authorized disposable
account is established. Human approval for a temporary standard test account/profile and cleanup
is pending. The account plan/script is preparation only. Current shell is unelevated and actual
UI testing needs interactive sign-in. Windows pre-install-failure injection remains unsupported.
Unclassified AttachConsole/document-preview/notice stderr is being attributed in isolated fresh
diagnostics; do not waive it or change frozen runtime based on speculation. Original observer
setup/cleanup failures are retained. Private task/operation IDs remain in the rollout checkpoint.

## October 26 — both physical clients installed; recovery rotation complete

After the user unlocked the iPad, its existing capture was rebound to the final 77bd05b
artifact without another full copy. Official installation succeeded once; all 259 protected
files matched before launch, and its prior non-system preferences remain equal afterward.
Both devices now independently report 0.2.30/2610.26.1 and launched their installed app once.
Do not repeat the completed installs, launches or retention operations.

Both retained app/data recovery generations were rehashed and their Apple signatures verified:
physical-2610231 and physical-2610261. Only the four reviewed oldest payloads were retired;
all original receipts remain. Rotation retired 159,714,579 logical bytes; measured free-space
change during that operation was -229,376 bytes (concurrent/APFS effects). Superseded 91affe5
staging app/archive and the initial d4c12a7 build app were separately verified then retired,
retaining manifests and failure evidence; measured free space increased 52,326,400 bytes.
No full after-container copy is retained. Final private staging and current recovery apps remain.

Neither mobile client yet has a saved shared push subscription. Notifications status, separate
shared-account consent, real background delivery and physical visual/performance acceptance
remain pending. Simulator/fixture acceptance does not establish those live outcomes.

The user identified Windows chat 59fb2dde on host 3a8b82fd; that host is absent from the fresh
computer catalog. The stale reconnecting 9dda5a16 entry is a different identity. Pair the new
Windows destination through Computer Connections before agent access/dispatch. No pairing tool
is registered; native control still has the existing uncertain-window guard. Do not bypass it.
A reverse pairing is needed for Windows-initiated access, not ordinary update-task feedback.
The one-time local Mac working-chat bootstrap choice was explained and remains unanswered.

## October 26 — final iPhone installed and preserved; iPad unlock pending

Clean 77bd05b produced the final signed 0.2.30/2610.26.1 app. All 17 frozen files,
paid signer, exact two-device push profile and sandbox entitlement verify. The private source
archive SHA-256 is ba90a6a3047d304df054eddbe79b5206f538f84514698f8aad654785eb4d0907.
The final stage is native-2610261-final; older 91affe5 and d4c12a7 artifacts are superseded.

The iPhone's existing capture was explicitly rebound after exact cold metadata/hash checks.
Official installation succeeded once. All 291 protected files matched before the first launch;
the exact installed app process launched once and all prior non-system preferences remain equal.
Private physical-2610261/iphone state and operation receipts establish these effects. Do not
repeat install/launch. No shared push subscription is saved yet; the user was asked for the
Notifications status and any required separate Account & Security consent. Actual background
delivery and physical visual/performance acceptance remain unverified.

The iPad locked before rebinding or installation. It remains 0.2.29/2610.23.1 with its accepted
259-file cold capture intact. Unlock is requested. After unlock, use the final staged helper:
rebind-candidate, install, verify, launch, then minimal post-launch metadata. No second full
capture. Retention is not executed: retire only the reviewed oldest physical payloads after
both new installations and retained recovery generations verify. Keep all receipts.

Work Mac and website are verified updated. Linux's corrected frozen package acceptance passes,
but human normal KDE relaunch remains pending before live peer checks and its next update.
Build Mac's explicit one-time working-chat bootstrap choice remains pending because saved
coordinator defaults are unset and the old app falsely reports Codex signed out. Windows is
still reconnecting. Do not infer answers or repeat completed external operations.

## October 26 — reuse physical captures for final five-second native parity

Both physical clients are paused and cold captures are complete in the same in-flight update
generation: 291 phone files (95,310,891 bytes) and 259 tablet files (77,044,910 bytes), plus the
exact verified current 2610.23.1 signed app. No device installation occurred. Preserve these
captures; do not create another full backup for the final banner correction.

Before installation, source review found native banners still used 15 seconds. The new real-time
regression fails on that baseline and passes after the five-second correction, preserving the next
queued notice. The complete native suite passes all 150 cases. Fresh foreground/in-app UI tests
first stopped before creating a banner because their old fixture omitted current phone Home
navigation; keep those failures. Only fixture navigation is corrected, with all timing/route
assertions retained. The corrected fixtures pass both phone banner flows and the tablet banner
flow. Final signing and explicit private candidate rebinding remain pending. The earlier frozen
91affe5 app must not be installed.

APNs setup, scoped vault recovery, server readiness and minute-worker success are complete;
real registration/background delivery awaits installation. Linux's environment-corrected frozen
package passes all three transitions and original-preservation assertions. Human KDE relaunch is
pending. The local Mac's old Codex status check still falsely rejects sign-in; a one-time working
chat bootstrap choice was requested because saved coordinator defaults remain unset. Windows
is still reconnecting. Do not substitute providers or repeat any completed update/setup operation.

## October 26 — native question fix accepted before physical update

The explicit collapse assertion fails on the baseline, matching the retained screen recording.
The correction passes 149 native units plus phone restoration/overview, full-card composer,
choice/custom answer and foreground/cold/background notification routing. Four iPad UI flows
also pass: restored selection, notification routing, the same choice/custom answer assertions,
and compact composer/Return submission. Static checks pass. Native build number is 2610.26.1;
freeze a newly signed artifact from the committed source before physical capture/install.

APNs server setup is complete and independently confirmed by its receipt, protected key hash,
successful worker/timer and expected Apple invalid-device-token response. Webmin's tool response
timed out after submission; do not repeat the completed setup. The one-time private staging key
was retired after runtime/vault verification. Existing Web Push configuration remains valid.
Real device registration and background delivery still require physical acceptance. Both devices
were freshly reachable/unlocked; all four retained recovery app/data generations verify. No
new physical snapshot or installation has occurred yet. Private receipts remain under .runtime-tests.

## October 26 — iOS provisioning unblocked; native question miss reproduced

The existing signed-in paid Apple portal was usable despite the CLI account problem. Push is
enabled for the unchanged org.proteusapp.review.proteus bundle; the new development profile matches the existing
paid certificate and exact two registered devices, expiring October 26, 2027. A private manual
signing overlay builds/signature-verifies 0.2.30/2610.25.1 without changing canonical settings or
shared certificates. A fresh complete native unit suite passes all 149 cases. That first signed
artifact predates the newly reproduced native question layout fix; do not install it as final.

Fresh phone restoration/overview, full-card composer and notification routing pass. The custom
answer test failed: the question queue stays expanded after selection and obscures answer controls.
Its recording and explicit red collapse assertion are retained. Source now collapses the queue
before selecting and scrolls to the actual question card instead of its shared event. Phone gates
are running; tablet acceptance and a new frozen signed artifact remain required before install.

A new Proteus-only sandbox APNs key is downloaded once, secured outside Git, and post-sync
verified in the existing scoped vault. Protected server configuration and worker readiness pass;
Apple returns expected BadDeviceToken for the synthetic invalid-token probe. The private website
access record owns credential IDs, runtime paths and setup evidence. Never repeat key creation,
download or the completed Webmin setup. Real registration/background delivery are still unverified.
Neither physical device was installed or captured during these build-only checks.

## October 26 — HC installed; Linux corrected-fixture reacceptance dispatched

Fresh read of the existing HC bootstrap confirms job 1c5eb36f completed `updated` and
c6839fb4b5b1+src.483790a728e3 is live. Exact installed package/source/Apple identity,
one owner, original Codex session and once-only continuation verify. All 426 chat event
prefixes (28,503 events), 154 logical tabs, four saved windows, 1,196 navigation entries
and 12,657 navigation receipts are preserved; exactly two recoveries remain. Native
visual inspection was unavailable. Existing workspace/project association fields were
already present in the cold snapshot and remain unchanged; do not call it unassigned.
Do not repeat preparation, handoff or installation based on older queued task messages.

Linux's authorized old chat is rerunning the three transitions with test-only dd5cae6
observation against the unchanged frozen396 candidate. Original failures are retained;
no production restart or installation was dispatched. Both source checkouts are clean,
main is synced, and no open PR or unmerged local branch remains at that checkpoint.

## October 26 — frozen Linux candidate and corrected observation gate

Clean 39692c2 produced Linux candidate linux.76e9537e9226; all runtime/source hashes,
1,177 Node passes/one skip, static checks and fresh core checks pass. Three disposable
transitions completed, then failed an invalid `/proc` environment observation; later
preservation assertions were not reached. The failures and frozen package remain retained.
Test-only correction reads the actual relaunched owner's `process.env` through an ephemeral
loopback inspector after exact PID/executable/home/profile validation. It preserves exact
six-value equality and all subsequent assertions. An isolated real Electron probe passes
and rejects the wrong PID. Linux transition reacceptance is pending; no newer production
installation occurred. Protected-storage round-trip remains qualified, and restoring the
installed owner's lost desktop context still needs a supported graceful desktop relaunch.

## October 26 — Linux desktop context after verified installation

Linux 0.2.30 c683 runtime/source hashes, original Codex session/one continuation, prior event
prefixes, drafts, permissions, tab/window selection, receipts and both recovery generations
verify. Peer access remains qualified: the protected-storage guard fails before decryption,
unchanged encrypted files are retained, and both wallet and Secret Service are unlocked.
Working original-launch evidence includes six desktop-selection variables omitted on helper
relaunch. Their loss is confirmed; the exact running backend remains unobserved.

The helper now preserves those existing values (no inferred desktop/backend or credential
changes). An actual child-process regression fails on the previous helper and passes after
the correction. Full Node suite passes 1,177 with one skip; static checks pass. The disposable
Linux update/rollback fixture also checks the real resumed owner's six values. Private logs:
linux-desktop-env-baseline.log, linux-desktop-env-fixed.log, linux-desktop-env-full.log and
linux-desktop-env-check.log. Real graceful recovery and packaged Linux gates remain pending;
the new allowlist cannot reconstruct values already absent in the installed owner. The existing
authorized remote coordinator is preparing a concrete normal relaunch plan without restarting,
editing live state, changing backend/protection or replaying the completed update job.

## October 26 — frozen combined artifacts and live website

The accepted runtime source is clean c6839fb4b5b18319506c6ecfc2d409a1a98f04cb, synced to
local/private main. Subsequent rollout notes do not change that artifact identity. Full Node
suite: 1,176 passes, one skip; static checks pass. Signed Mac build
c6839fb4b5b1+src.483790a728e3 passes startup/vendor identity, Team close/open, unchanged search,
shutdown IPC, five-second paused-clock notifications, native three-window fullscreen, successful
update/socket, compatible rollback/socket and pre-install failure recovery. All 377 runtime files,
eight build inputs and 1,307 source Git blobs match its corresponding-source archive.

Linux's same clean source passes fresh package gates, unchanged delayed-follow bound, search
zero-error and shutdown IPC tests. Its notice fixture needed a clock-only adapter to avoid a
past pauseAt target; original failure and unchanged timing assertions remain retained. The old
installed owner supports explicit local candidate preparation on both Mac and Linux without
changing publisher trust; Windows still requires its signed installer/envelope. Public downloads.proteus.example
desktop-feed publication remains blocked on the existing publisher-key reference.

HC's existing approved bootstrap downloaded the pinned authenticated private draft assets,
verified the actual installed 490 baseline through all three disposable transition tests, and
prepared the exact private candidate. Its normal idle barrier waits for another permission-waiting
chat; it is not installed yet. Linux's authorized old Codex chat is preserving state and preparing
its accepted local candidate. Never send new input to a handed-off coordinator merely to poll it;
use reads/tasks and preserve once-only continuation identities. The originating Mac's coordinator
creation remains rejected until Engine Room update defaults are saved. Windows is reconnecting;
physical iOS paid provisioning/APNs remains unresolved. No arbitrary provider or signing fallback.

The website is live at release 20261026T162500Z / c6839fb. All 9,221 hashes, nine actual HTTPS
assets, fourteen endpoints and ordinary isolated recovery restore pass; full encrypted synthetic
web acceptance passes. Authenticated production UI sharing timed out and is not a live UI pass.
The first activation rolled back on the three-code-generation retention guard. The documented
retry reused the identical tested archive and verified capture after strict eligible cleanup;
all failure receipts remain. Exactly two server/local recovery generations and two code generations
remain, with private deletion receipts and measured space changes in the deployment workspace.
Do not repeat any completed retirement, capture, upload or activation. Private current checkpoints
and final evidence are .runtime-tests/rollout-030-latest-checkpoint.json and c683-* logs.

## October 26 — shutdown acceptance and recovery retention

Linux retained two failures of the unchanged search/update-notice zero-error fixture. The trace
records trusted hide/overlay requests after before-quit set closing; reload had no rejection.
The main-frame browser bridge now acknowledges only hide/overlay inertly while closing and
still rejects every other action. Fresh actual Electron tests verify no commands dispatch,
create/history/close remain blocked, and the unchanged search fixture passes. The first new
shutdown fixture used an unavailable bare require; its corrected main-module test passes.
Keep the prior failed receipts and require fresh final package acceptance on Linux. The combined
source full suite has 1,176 passes/one skip/zero failures; static checks pass. Private logs are
shutdown-full.log, shutdown-check.log, browser-shutdown-ui-corrected.log and search-shutdown-fix-ui.log.

The obsolete server recovery was retired through the existing authenticated Webmin session
after both retained generations matched independently verified central copies and all hashes.
The complete private retirement receipt is in the deployment project's rollout directory;
451,223,425 logical bytes were removed, with a 451,321,856-byte observed free-space increase.
The server now retains the October 23 22:50 and October 26 04:26 pair. Do not repeat the
retirement, clear the old failed capture, or claim a new capture/deployment has occurred.

## October 26 — notification expiry supersedes frozen 96c0d53

The operator requested five-second notification banners. Shared desktop/web toast duration is
5,000 ms; native NoticeWindow enforces its own matching timer so renderer throttling cannot
leave the overlay above other apps. Dismissal clears its identity/timer; an older asynchronous
action cannot dismiss the next banner. Isolated Electron acceptance with renderer clock paused
passes at 5,039 ms, plus no parent-show resurrection and queued-action preservation. Full Node
suite remains 1,176 passes/one skip and static checks pass. Private receipts are
notice-five-seconds-ui.log, team-notice-full.log and team-notice-check.log. Frozen signed
96c0d53 passed exact Team close/open and startup/signature gates but lacks this latest change;
freeze new packages before installation.

The existing Webmin session is now shared and authenticated at its recorded downloads.proteus.example origin.
Read-only private capture diagnostics establish the web failure: the capture helper retention
guard sees three server recovery generations. The failure is before capture/activation, not
proof that no helper ran (older receipts omit helperPid). Both desired retained dates were
independently reverified locally and on the server. The obsolete raw generation is identified;
the later guarded retirement is recorded above. No capture retry has happened yet. Preserve
the immutable failed job.

## October 26 — Team Tools correction supersedes frozen 568bcb2

All-device installation remains authorized. Before installing, include the new reproduced
Team Tools close/metadata race correction: existing-tab `open` snapshots carry `updateOnly`, and
both rebase and owner mutation refuse to recreate an absent identity. Full suite: 1,176 passes,
one skip, zero failures; static and real Electron close-15/open-four/stale-mirror checks pass.
The read-only HC report identified 15 old plus four new identities, but no incident transaction
or writer. No live tab cleanup was performed. Private receipts: team-close-metadata-baseline.log
(reproduced failure), team-close-full.log, team-close-check.log and team-close-ui.log.

The earlier clean 568bcb2 Mac bundle is now signed with the existing installation identity and
passed isolated startup/vendor/signature checks. Its frozen identity/archive receipts are under
.runtime-tests/568-signed-*. It still lacks this latest correction; do not install it as current.
The Mac is unlocked and SSH access works again. Purpose:update coordinator creation was rejected
because Engine Room update defaults are unset; no coordinator/task was created. The operator was
asked to save those defaults and reconnect Windows. The original failure operation remains
recorded. Existing publisher-key reference is unresolved after scoped credential metadata lookup;
never substitute or rotate trust. iPhone/iPad remain connected on 0.2.29. Existing Xcode account
metadata is present, but the paid profile lacks Push Notifications. Native control remains guarded
by an older closed preview target, so no account/session repair or guard bypass was attempted.
Preserve all earlier installed/recovery/remote task receipts and production capture failures.

## October 25 — Final website question-layout acceptance

The complete encrypted web fixture exposed the queue sharing a docked grid row with the pending
answer form. The queue now stays inside the transcript's clipped scroll bounds, retains expansion
across DOM refresh, and closes its list when jumping to a question. Full encrypted two-owner web
acceptance now passes, including actual ordinary input and permission buttons; shared paged
question/draft/uncertain-operation acceptance also passes. This UI-only correction supersedes
the e12628b source/packages for final release; do not claim the older package includes it.

Both clean local main and private origin/main were synced at e12628b before this correction.
Its unsigned staging build e12628bd9320+src.b453df408dbc passed exact-package tabs/history/Resources,
four-provider Activity and question fixtures. All 377 runtime files and eight build inputs match
the 1,304-file source companion, SHA256
d910b02b7bcd8dfce69b61efa1756a0a4c0c6e6c2689304fcb93e87c843058ff under
dist/combined-update-source/e12628b-clean. It is unsigned staging, not an installable signed release.
The first companion's AppleDouble metadata failed manifest validation; only that task-created
archive was retired after the clean replacement verified. Old signed candidates, live data and
recoveries remain untouched. Source/package receipts are retained under .runtime-tests/e126-*.

HC source review is now complete at its clean isolated e12628b checkout. Both HC and Linux's
installed verifiers need a signed legacy bootstrap manifest without distribution and with
/api/v1/app/releases/<id>/artifact. Both await exact immutable signed artifacts; no staging or
installation was invoked. Linux's new e12628b build task is running. Mac unlock and the existing
publisher-key reference are pending; Windows remains reconnecting. Normal rollout authorization
persists, but do not bypass signing, native uncertainty, production capture or offline-device gates.

## October 25 — Latest Linux and HC coordination

HC preflight is complete in the approved unassigned Codex bootstrap. Its signed installed
490fd629b659+src.615fe38d6371 runtime/home/recovery receipts are intact, no update job is active,
and it awaits the immutable Mac artifact, exact hashes and new source instructions. Its old
checkout lacks 366b2af; no checkout was changed. Do not repeat preflight effects or tool approval.

Linux's narrow follow correction from isolated commit 5ffb80af04db669e1912f7f898fe5b938023587e is
reviewed/integrated with its exact regression source (SHA256
3b00662c0c63961d00b48e351c9a3817d6ecfa65fa9baff06124cc8bb39fbbde, 3,287 bytes).
The unnecessary ignored/empty lease descriptor wait caused the prior stall. All 35 local follow
tests pass; Linux's diagnostic 400 ms gate passes at 1,348 ms / 434 ms without changing its bound.
Final combined regression passes 1,174 with one skip, and static checks pass. Its frozen
366b2af package stays unchanged. Current Mac console is locked (fresh IORegistry flag); Apple
signing/account checks await operator unlock, while unsigned fixture/package work may continue.
The installed old Linux verifier supports offline import-release with a signed legacy Linux
manifest: omit distribution and use /api/v1/app/releases/<id>/artifact. Do not rotate/bypass the
publisher; actual signed-envelope acceptance is still required. A non-secret protected key/item
reference for existing publisher 92b49fc0e69763fbd06099e2 was requested; never request key contents.

## October 25 — Structured questions / task-feedback steering supersede 366b2af

Current implementation preserves Codex agent-message question metadata, provides desktop/web/iOS
unanswered queues and choices/custom answers, and routes native blocking/nonblocking input through
its actual request lifetime. Native server resolution clears the matching request without an
invented answer or timeout. Answers are owner/session-bound; ambiguous/restarted delivery is
retained for inspection. Explicit native async questions notify through the existing privacy-safe
review channel. Returned task feedback now steers capable running origins, with a guarded queue
fallback and stable delivery IDs; it never revives a deliberate stop or approves destination tools.

Question owner/protocol fixtures, paged browser queue/choice/custom/draft/uncertainty UI and actual
encrypted website answers pass. iOS builds, the native question-model test and the actual iPhone choice/custom UI flow pass.
The queue uses separately accessible toggle/row controls and retains its expansion explicitly. Initial website fixture exposed duplicate cards
on live refresh (fixed) and initial phone fixture resumed its generic feedback prompt (corrected
synthetic answer provider). Preserve those failed receipts; do not call them acceptance passes.
Final combined full suite passed 1,171 with one skip; static checks, shared remote controls,
paged browser questions and encrypted web answers pass. Freeze new artifacts before deployment.
Private receipts: questions-feedback-full-final.log, questions-feedback-check-final.log,
questions-feedback-browser-accepted.log, user-questions-web-ui-final.log and
user-questions-ios-tests-explicit-controls.log under .runtime-tests; native xcresult is retained
in /tmp/proteus-apple-xTjzaH. This is synthetic acceptance, not live-provider/device installation.

Both local main and private origin/main were clean/synced at 366b2af before these new changes;
there are zero open PRs and Actions remain disabled. The clean signed Mac candidate under
dist/release-0.2.30-final is the older 366b2af build and MUST NOT be described as including questions.
Linux built that exact source with core package/update preservation acceptance, but full acceptance
failed its unchanged 2,200 ms delayed-follow bound (2,586 ms observed) and its old static Linux
manifest verifier requires a compatible bootstrap. Existing old Codex chat is investigating those
two issues with retained receipts; no installation/publication. HC's explicitly approved unassigned
Codex bootstrap exists but still awaits its human tool approval. Do not approve it through another
agent. Windows remains offline. Physical iOS paid push remains blocked by Xcode No Accounts and
missing APNs profile/server credentials; preserve existing certificates and device apps.

Website 20261026T042545Z remains the last verified live release. The later 045533Z correction
stopped at a recorded failed capture before any helper/activation; preserve that immutable failure
and do not retry under another job ID to evade the fixed wrapper's guard/quota. New question
website assets passed an isolated encrypted owner fixture, but are not live. Private capture and
distribution investigation is retained outside Git. Normal rollout authorization remains active;
finish gates, source sync, exact artifact/signature checks and supervised owner updates.

## October 25 — 0.2.30 rollout authorized; final acceptance in progress

New remote/web context follow-up supersedes the `070549d` package: both clients share advertised
model-control visibility and clear incompatible next-turn options only after an explicit model
change. Remote fixture and actual encrypted two-host web acceptance pass. Final full suite has
1,161 passes / one skip and static checks pass. Rebuild a clean signed candidate before updating.

Latest audit follow-up: the signed `00e90e945951+src.d0f51e3e8295` package verifies bottom native
notices, move/hide/residency/history, Resources and hover previews; Activity and new-chat selection
also pass. A local saved-follow response can still race a newer selection, so the next source
correction rejects local presentation snapshots including the same window's own old actor.
Rebuild before installing; do not install the previous package as if it includes this fix.
The full regression rerun initially exposed a VM fixture missing the new shared helper import;
that fixture is corrected without changing its checkpoint assertions. Final acceptance is pending.

Website `20261026T042545Z` is now deployed: 9,221 manifest files verified, ordinary recovery restore
and 14 endpoint audits pass. Do not repeat its activation or recovery capture. Private receipts
live in the existing website deployment workspace. Current/previous central recovery retention
completed; code-archive and duplicate build-payload retirement still needs its verified inventory.

The operator has completed Design Preview review and explicitly authorized deployment to **all
platforms/devices after build/test/validation**, lifting the Mac hold below. Preserve MTPLX's
preview-only registration. Finish by reconciling open Proteus source branches/PRs into main and
syncing a clean project. GitHub reports zero open PRs; a complete remote fetch is still downloading
large historical artifact branches, so do not repeat it or blindly merge artifact payloads.

The actual retained preview is Activity-only `70b9013065ab+dirty.677bae048f0c`, observed at its
activity-capture executable. Its notice CSS and native child window still anchor at the top.
The combined source has bottom notices, but that is not proof the retained preview received them.
The operator correctly identified this omission. Audit source, frozen package and installed/live
acceptance separately; see the current audit in `2026-10-25-combined-preview.md`.

New source work also trusts Claude working roots like Copilot (including the SessionProvider
boundary), retains Internet Search setup in draft tabs, dismisses terminal update cards durably,
preserves real attention blockers, and adds a first SafariSelector picker option/shortcut 1.
SafariSelector launches by explicit bundle ID, never through the system default HTTP handler.
No default-browser change was requested. Codex status was reproduced live: forced account refresh
returned no account, while ordinary account read authenticated successfully. The corrected probe
loads seven actual models without a turn or sign-in change. Auth verification uses that same read.

Remote desktop/web follow-ups now always use the owner-side idempotent send path. A compatibility
resume carrying a message ID retains it. A synthetic delayed-cleanup/retry test proves one follow-up
wakes without a second send and creates one delivery/turn. This is not a claim that the exact old
HC runtime's cause is established: read-only inspection confirms the two retained user timestamps
and delayed first reply, but its tool projection omits delivery/turn details.

Latest shared full suite: 1,159 passed / one skipped, plus the subsequent single-send test passed.
Static checks passed; final targeted checks and complete native units are running. Web API/PHP
suite passes 103 tests/890 assertions; actual encrypted two-host web renderer acceptance passes
after fixing a new-chat null access, updated attachment/disclosure selectors and no-default
Resources state. Large phone restoration/overview, full-card composer, iPad parity/composer and
foreground/cold/background notification routing pass. The phone schedule notification previously
reached its sheet binding without presenting; it now uses the durable schedule-tab route.

Desktop/physical mobile installation has not happened in this work. Both physical iPhone/iPad are now reachable.
Paid push build remains blocked: Xcode reports No Accounts on an unlocked Mac and the existing
wildcard profile lacks Push Notifications/aps-environment. One allowed provisioning attempt with
the exact existing paid certificate failed; do not reset/recreate/revoke accounts or certificates.
Apple portal sign-in remains pending, and production APNs credentials are not configured.
Windows host remains reconnecting. Linux's old Codex preflight/task receipt is preserved and
read/dispatch/answer access was renewed for that exact chat. HC host access is approved, but its
purpose:update create permanently rejected coordinator support (operation recorded privately);
no task was created. Do not silently substitute an HC provider/chat; Linux alone has an explicit
operator-approved legacy-Codex exception.

## October 25 — iOS performance, cross-platform parity and live push work (earlier scope)

Latest operator instruction authorizes implementing relevant desktop changes in iOS/web,
large-state iOS performance/restoration fixes, identifiable chat names, and deployment to
iOS/web/Linux/Windows after validation. Mac deployment remains on hold. This supersedes the
earlier preview-only rollout hold for those named targets; MTPLX stays a preview-only pilot.
Additional requests: real background phone alerts for connected computers using the paid Apple
account, and tapping the entire message composer card to focus/expand it.

Worktree edits restore saved shell area/tab and phone workspace/chat identity, constrain overview
snapshot widths, asynchronously cache thumbnails, prepare/debounce history search off the UI actor,
suppress unchanged remote state publications, resolve attention rows to known chat titles, expand
the composer from its padding, and carry APNs host/chat/schedule/event identities through delivery.
These are in progress, not deployed. First native unit run passed 143; focused web push/API run
passed 14 tests/177 assertions with disposable in-memory test keys. New targeted UI/large-state
tests and the full parity/rollout acceptance still remain.

Fresh unlocked Mac inspection confirms the existing paid certificate and wildcard profile, but
no installed profile has an APNs entitlement. Developer portal sign-in is pending in this chat's
Apple tab. iPad is available; iPhone was unavailable and operator connection was requested.
Internal read/dispatch/answer grants are approved for Linux laptop and the paired `proteus` host;
Linux is reachable, the other host is offline and its platform is not yet independently verified.
No update coordinator has been dispatched and no external installation/publication has occurred.
Private website access/operations live in the existing proteus.example deployment workspace; its
latest two-generation policy supersedes older generic website retention guidance.

## October 25 — Combined queue implementation, review hold preserved (earlier gate)

The Oct 23 release branch implements items 28–37 on top of merged main `d0a30fd`.
See [combined Design Preview work and acceptance](2026-10-25-combined-preview.md).
Final frozen-runtime tests pass 1,156 with one skip; static checks pass. The stale-catalog
first-move error is reproduced against the previous renderer and fixed in the same disposable
owner/renderer fixture. Synthetic remote controls and native tab/resource/notice/link checks pass.

The final unsigned combined package is `f7d32b4a3aad+src.e41ac3955d99` in
`dist/design-preview-combined-queue`; all 373 runtime hashes and six exact-package UI fixtures pass.
The build, source fingerprint and private evidence receipt are recorded in that document.
Do not treat source completion, a commit or a packaged fixture as approval to replace the installed
app, publish, change defaults or update another device. MTPLX remains preview-only. The retained
preview's normal-Quit request and closed-window desktop uncertainty guard remain respected;
do not claim the retained 11-chat profile runs the new candidate until actually verified.

## October 25 — Full Activity capture review candidate

The operator expanded the scope to actual provider capture and requested Design Preview review
before any installed local update or wider distribution. Source implements default targeted
grouping with no switcher, observable phase timing, source/agent/interruption detail, scoped
optional usage, explicit Codex public summaries, raw-reasoning exclusion and actual-heartbeat
stall tracking. Ordinary assistant updates, questions, warnings, errors and context notices remain
messages. Legacy MTPLX notices retain original text without invented historical timing.

All four adapters are wired to the shared capture boundary. Protocol fixtures prove each mapping;
they do not establish live delivery for every model. Real MTPLX source acceptance passed observed
thinking/response phases, model-request usage (including actual reasoning/cache counts), Activity
drill-down, exact persisted-record restoration and unchanged native MTPLX controls. Four-provider
renderer fixtures pass timing/summary/usage, unknown fields, draft/history preservation, lazy open
disclosures during streaming, no format controls and a real 640px disposable window.

Full suite: 1,142 passed, one skipped; static/diff checks passed. The existing Copilot assistant
test was corrected to select the assistant event instead of assuming it preceded newly recorded
Activity. Its original empty-card, final-text, warning and raw-reasoning-exclusion checks remain.
Review candidate `70b9013065ab+dirty.677bae048f0c` is unsigned local staging in
`dist/design-preview-activity-capture`; all 367 runtime files match source and embedded manifest.
Final exact-package renderer and live-model acceptance both passed. The package's real MTPLX
turn reported 107 reasoning tokens and 4,096 cached input tokens, captured live thinking/response
intervals, preserved the journal through restart and left native controls unchanged. All-provider
UI fixtures passed without model calls; live Copilot/Claude/Codex sessions were not exercised.
Retained-preview restart is pending a normal operator Quit because of the stale desktop guard.

Source integration completed locally at `62180b2` (MTPLX pilot plus full Activity capture),
fast-forwarded into clean `main` from `codex/oct23-next-release`. No remote push, installed-app
replacement, signed/public release or device rollout occurred. The 367-file review package is
frozen before that source commit; its embedded manifest independently matches every runtime file
in the committed source. The Oct 23 release handoff must preserve the latest review hold above.

The operator's earlier merge/handoff instruction is source integration only under the newest
review gate. The named Oct 23 release chat owns the remaining queued items and should build/test
an isolated combined review candidate, preserving this hold. Do not update the installed app,
publish/distribute, or start destination updates until Operator checks the preview and authorizes
that next step. No GitHub Actions, provider/session substitution, approval bypass or source-data
copying. Production MTPLX registration remains deliberately separate from this pilot.

## October 25 — Option 2 real-chat Current / Grouped comparison open (superseded)

The operator requested comparison on actual saved chats and clarification of history versus
display. The preview renderer now offers **Chat view → Current / Grouped activity**. Current
remains the default; the alternate view groups exact MTPLX thinking notices with adjacent tools. Original event text remains drillable, and no extra reasoning,
timing or usage is invented. Ordinary text, unknown status, questions and final answers stay
in the conversation. This is the same saved journal projected two ways, not new model output.

Selection and disclosures are renderer-only, per cached chat, and reset on restart/eviction.
The toggle preserves the composer, draft, loaded history window and reading anchor. Stored
event journals, schedules and provider replay histories are never rewritten. The earlier
MTPLX naming fix is included, including legacy main-agent labels corrected only for display.
Production/remote clients do not show this preview-only comparison control.

Exact unsigned local staging package `70b9013065ab+dirty.2ce0f85a7e10` is in
`dist/design-preview-activity-comparison`. All 365 runtime files match current source and the
embedded manifest. The exact packaged renderer passed MTPLX and Codex saved-chat comparison,
source-file hash preservation, original event drill-down, lazy/open disclosure restoration,
draft/composer stability, independent chat selection, loaded-window retention, streaming updates
without a provider turn, and an actual 640px disposable window. No real provider was called.
Full suite: 1,136 passed, one skipped; static and diff checks passed. A first UI fixture lacked
the required synthetic model; corrected. A narrow test hit the normal 850px native minimum;
only the disposable test window's minimum was reduced before the passing packaged check.

The operator clarified Option 2 and quit the old preview normally. All assistant commentary,
including explicitly tagged Codex messages, stays inline; Option 3 remains deferred. The final
package passed saved MTPLX/Codex UI checks after the test waited for asynchronous lazy expansion.
The ordinary launch boundary reopened the retained profile with the exact tested executable.
Native discovery shows its window; executable inspection confirms the new package. All eleven
retained event journals, schedules, statuses and provider sessions match fresh pre-restart hashes.
Native visual observation remains unavailable due to the stale closed-window guard, without a
bypass. Exact packaged disposable renderer acceptance and preservation hashes are separate proof.
Existing default-production Activity UI also passes its regression check. No production install,
provider turn, remote dispatch or source push. Temporary comparison mode resets to Current on
restart; select Grouped activity on a saved MTPLX chat to compare its actual recorded notices.

## October 24 — Activity study open; behavior decision pending (superseded)

The operator requested options before choosing broader Activity changes. Standalone
[interactive study](design/2026-10-24/activity-details-preview.html) is open beside the current
chat through a loopback-only static server. It compares current, quiet phase/tool grouping and
optional progress notes for all four providers. It includes replay, timeline/usage drill-down,
availability caveats and approval/failure states. All examples are synthetic, with zero provider
calls or app settings changes. Provider adapters were inspected; a retained preview chat was
inspected for metadata/counts only, without copying its contents.

MTPLX's missing name fallback is corrected in source. The renderer also corrects legacy
main-agent “Proteus” display labels without rewriting history or changing custom identities.
These small source changes are not in the running packaged preview yet. Activity grouping,
reasoning collection and automatic progress classification remain unimplemented proposals.
Existing packaged acceptance below refers to that frozen artifact, not current edited source.

Validation: all twelve provider/treatment combinations, drill-down, collapse, visible attention
states, replay, keyboard tabs and 390px layout passed in the actual embedded browser. Identity
checks preserve selected/custom/subagent names and correct legacy MTPLX labels. Static/diff
checks pass. Full suite: 1,132 passed, one skipped, one fixture failed because macOS rejected
its overlong Unix-socket temp path. All ten update-storage tests, including that fixture,
passed with `TMPDIR=/tmp`; no product change was needed. Initial sandboxed test failures were
temporary-directory access restrictions; the suite was rerun with the required permission.

## October 24 — MTPLX reasoning and tool preview accepted

Design Preview now supports provider-advertised reasoning modes and effort, selected MCPs,
existing approved Proteus tools, bounded file helpers and consented PNG/JPEG/WebP input.
Exact unsigned local staging build `70b9013065ab+dirty.6b57b0faeb6b` has 364 runtime files;
all packaged/source hashes match its embedded manifest. It runs from
`dist/design-preview-mtplx-agent` against the retained preview profile. All ten prior chat
IDs, event histories, schedules and provider sessions match pre-restart hashes.

Full validation: 1,133 tests passed, one skipped; static and diff checks passed. Real local
MTPLX with a disposable preview passed On/Low and Off request controls, an approved selected
synthetic MCP call, hashed file read/write, consented image interpretation and restart. Global
MTPLX controls remained unchanged. That live candidate differs from the final package only in
`public/app.js` and `public/features/chats/chat-composer.js`: the final package separately
passed reasoning labels/modes, Off disabling effort, and saved On/Xhigh/draft restoration.
Every adapter/tool/media byte is identical to the live-tested candidate.

Native discovery and executable inspection verify the retained preview's new running package.
A final retained-window screenshot was unavailable: the desktop host preserves an uncertainty
guard for the now-closed prior window after normal Quit, despite discovery confirming no old
windows. No input retry or guard bypass occurred. Packaged synthetic UI screenshots were
inspected; retained-chat preservation is independently verified from hashes.

See [MTPLX contract](mtplx-pilot.md). Existing text-pilot chats must select desired MCP sources
through Details → Refresh / choose context. Safari requires SafariSelector; Proteus browser
tools operate Proteus tabs. Unrestricted shell, MCP OAuth, active steering, native delegation,
production/mobile/remote registration remain deferred. No production install, source push,
global MTPLX setting change or user-data model turn was performed for acceptance.

## October 24 — MTPLX isolated text pilot accepted (superseded)

The operator requested local MTPLX chats with ordinary selected context and phased helpers.
Design Preview now includes a direct loopback text adapter and restricted SVG preview.
Exact unsigned local build `1dbe8f7af6fc+dirty.32c0706debae` has 360 manifest-verified runtime
files and passed real packaged UI checks for selected context, history, SVG, Stop and restart
continuation. Full tests: 1,125 passed, one skipped; static/diff checks passed. It is open with
the retained private preview profile; production remains unchanged.
See [MTPLX pilot](mtplx-pilot.md) for the capability contract, failures/corrections and proposed
image-input/tool/context phases. Tools, MCPs, filesystem access, image input, schedules,
production and remote/mobile enablement remain deferred. No source push or production install.

## Local Mac installation and automatic continuation accepted

The authorized local Mac now runs signed `b2da2f2797b5+src.f7b3a6a8559e`. The installed
complete-bundle hash and Apple signer match the frozen tested candidate. The corrected supervised
job completed with outcome `updated`, verified renderer/owner health, and delivered one automatic
continuation into the original live Codex session. Its provider session and native transcript
location match the cold pre-update record. No installation retry or external action was replayed
on continuation. Publishing, OS defaults and other-device rollout remain held.

Independent post-install checks verify all 6,346 cold recovery entries, the exact previous app,
all 37 earlier chat event prefixes (9,358 events), all 138 logical tabs and their histories/receipts,
and drafts across four saved session files. All three registered window records match exactly;
fresh native observations show three visible rendered windows, including the original chat.
Fresh browser view IDs differ while their logical content IDs, active tabs and selected children
match. The existing associated-chat parent normalization is preserved.

Permissions, browser profiles/access, connection configuration and window layouts match byte for
byte. Settings add the Keep Screen Awake preference; project source-library changes are scan
metadata only, and logical tab changes are title/last-touch refreshes only. All effective run
configurations match. Raw context hashes matched at the restart barrier; after actual Codex
resumption, 36 still match and the updating chat differs only in its normal context-supplied
timestamp. The strict post-resume mismatch is retained with this qualification, not described
as byte equality. One extra Proteus executable is the provider document MCP, not another owner.

Exactly two verified full Electron recoveries remain: the latest prior recovery and this install
recovery. Their receipts verify; the eligible oldest payload was retired, and completed candidate
staging retired normally. Native/mobile recovery sets are separate. Actual available space grew
414,527,488 bytes between preflight and final audit (about 395 MiB); concurrent activity and APFS
sharing prevent attributing that whole change to one deletion. The helper interval alone recorded
-1,515,069,440 bytes before staging retirement; candidate retirement measured +690,540,544 bytes.
Private immutable acceptance, preservation, source and original failure receipts remain locally.
Other providers, unrelated external workflows and physical iOS behavior are separate acceptance.

A minor status-display follow-up remains queued: a completed update card retains its old idle
blocker. The actual job is complete and its helper exited; that stale message is not a live block.

## October 23 local / October 24 UTC — Windows installed and public download checks complete

Windows runs `0.2.29 / windows.a02de6227c89` from frozen runtime `490fd629b659` through the
normal native updater and registered installer, with exact installed payload/installer and actual
UI accepted. Its paused rehearsal remains inactive. The stale waiting description under complete
status remains a UI limitation; no update supervisor is still running.

The operator manually removed the old cached recoveries and ran the narrowly bound native
registration/metadata ownership repairs. No agent deletion retry, approval bypass, profile
migration or re-pairing occurred. Native and cached homes remain distinct. Cached protected files,
five pairings/grants and completed receipts match their baseline; this does not establish full
native-profile byte equality or fresh cross-device connectivity.

The exact release is now live at [publisher Windows downloads](https://downloads.proteus.example/downloads/proteus/windows/).
All six private transfer hashes, 334 runtime files and seven build inputs match. Full HTTPS
installer/archive/manifest hashes and the embedded publisher signature verified before atomic
catalog/page activation; all five live files and actual browser build/links match. Unsigned Windows
installer Authenticode remains the operator's existing choice; manifest trust is independent.

The actual installed Windows client modules downloaded all 393,773,885 public archive bytes,
verified signature/hash and cached installer, safely extracted the package and passed isolated
startup/identity with zero page errors. Native owner UI separately discovers the live release.
No new native-owner preparation job, redundant reinstall or restart was performed; the installed
process and full installation hash remain unchanged. No account credentials/cookies were sent,
and requests rejected redirects. The retained synthetic fixture is not a live-data backup.

Final server audit preserves all 1,127 original files, prior immutable files, thirteen exact
symlinks and Apache/private route configuration, with zero new Apache error bytes. Existing full
recovery was reused; the supplemental two-entrypoint checkpoint pin is released and rotation
removed nothing. The initial publication and remote-message review rejections remain recorded;
both were resolved by exact current human approvals through the same routes. Private receipts
remain in the owning website project. No rebuild, push, GitHub Actions, credentials or trust changes.
All authorized rollout destinations and public-download acceptance are complete; stop this rollout
monitor. Do not repeat accepted installations, captures, cleanup or tests without a new correction.

## October 23 — two-backup policy and website rollout accepted

Keep at most two complete recovery generations in each applicable local/server location: the
latest verified backup and one previous. This supersedes the website's three-generation/calendar
and indefinite migration-pin exceptions. Verify the retained pair, retire older known project
payloads and duplicate code/build copies, keep small receipts, and do not download obsolete
backups merely to delete them. A temporary third lasts only until acceptance; any longer full
exception needs a named reason, size, end condition and fresh operator approval. Unknown or
unrelated backups are excluded.

Website release `20261023T230000Z`, build `5bfcaf6`, is live and accepted. All 9,221 deployed file
hashes, nine served assets and fourteen endpoints pass. The existing authenticated browser shows
the correct build, connected Build Mac, six retained content tabs, workspace catalogs, provider
allowance rows and a loaded Connections page. No provider turn or external workflow is certified.
Web source is unchanged between `5bfcaf6` and the frozen desktop runtime `490fd629b659`.

One new capture `20261023T225009Z` passed central verification and ordinary isolated restore with
matching DDL/native ledger, stable protected state and no production writes. The first activation
stopped during partial extraction near the site's 2 GiB quota; its failed/rolled-back transaction
is retained. After exact operator-approved code cleanup, a distinct transaction installed the
same tested bytes using the same capture. No second capture or application rebuild was used.

Exactly two full website recoveries now remain both locally and on the server: October 23 at
00:08 and 22:50. Every retained file matches its manifest. The server has exactly two code
releases, current plus previous, and local code archives also retain the current and previous
packages. Eight old local recovery sets, sixteen loose archives and four transport folders were
retired with +978,948,096 measured available bytes. Accepted rotation removed another 451,117,890
logical bytes without a separate physical measurement. Retirement of 63 old local code archives
and 28 duplicate/obsolete build payloads removed 1,437,742,518 logical bytes with +295,886,848
observed available bytes; APFS sharing/concurrent activity prevents equating those numbers.

The directly approved 79 server targets and later 109 targets are all retired. Their cleanup
windows recorded +18,775,552,000 and +3,436,179,456 available bytes respectively; final observed
server available space was 24,908,283,904 bytes and `/up` returned 200. These separate cleanup
deltas are not a whole-rollout net-space claim. Earlier 27/18/79/109 questions are resolved or
superseded. No old sensitive backup bulk transfer was retried.

Capture/activation guards count incomplete copies and enforce two existing generations before
an in-flight third. The local builder blocks accumulated archives or unresolved prior build
payloads. Sixteen boundary/storage tests, fourteen client tests, focused preservation fixtures and
project structure checks pass. Runtime history/retry/access guards remain strict; no GitHub builds,
remote source push, credential change or general root cleanup interface was added. Private exact
receipts stay in the owning website project. The MariaDB system-table log flood is unresolved;
all messages in the bounded classification window matched that existing category. The operator
completed the Windows read-only native-owner inspection. Its then-blocked installation state is
superseded by the accepted Windows update above; distinct native/cached homes remain preserved.
Public download publication is now accepted as recorded above. Do not repeat
completed Mac/Linux/mobile/web installs, captures or cleanup.

## October 23 — desktop rollout resumed; local URL correction and web/mobile work

The operator has now requested finishing needed desktop/web updates and deleting expired backups,
releasing the earlier desktop hold. Package and verify the tested URL-follow correction before
replacing the prior accepted Build Mac/Linux/HC builds; Windows needs the same current runtime.
See [follow verification](project-follow.md). Fresh owner/work, recovery and review gates still
apply; this authorization does not bypass the separate Windows cleanup rejection.

Build Mac now runs `490fd629b659+src.615fe38d6371`. All ten exact-package gates pass;
cold verification covers 74,639 files, all three databases and 68 protected retry receipts.
The actual original chat and ordinary website content/address are restored, all three window
identities remain, and the relay is online. Provider metadata is available; no external provider
workflow or Claude sign-in is certified. Twelve native transcript references were already missing
before capture and remain recorded. Strict history/identity guards pass; changed volatile JSON
remains listed separately. Two independently verified full recoveries remain with one app each.
Oldest recovery/duplicate rollback retirement recovered 12,361,728 actual bytes; two matching
generated app duplicates recovered another 3,014,656 bytes. Logical sizes are larger due to APFS
sharing. Private receipts retain exact paths and hashes.

A final audit also removed eight expired external-transcript copies from the retired oldest
generation after proving every original byte remains as an exact prefix in a retained recovery.
Their 347,260,731 logical bytes produced no additional observed space gain (the measured delta
was -28,672 bytes amid other filesystem activity). That retired root now contains receipts only.

Mac exact-package follow at 400 ms and actual-minute recovery pass. Legacy-history and workspace
restart fixtures now use Playwright's normal Quit, which detaches its debugger; raw SIGTERM had
stalled both original and candidate test processes. Both binaries pass the unchanged three-launch
history assertions with clean, unsignalled exits. This fixture-only correction requires no app
rebuild. The explicitly approved private draft transfer is complete with all three server asset
digests matching. HC now runs the same new build with actual connected/browser UI accepted,
399 original chats, 1,819 protected retry receipts and three databases preserved. Initial strict
startup continuity passed; later timestamp-only tab/history changes keep their failed strict
results beside a separate protected-field/history comparison. Do not claim full mutable equality
or successful continuation of its earlier failed native Codex session. The operator approved the
new four-item retirement after review initially blocked it; exactly two verified recoveries
remain and actual free space increased by 1,553,993,728 bytes.

Linux `linux.a9682c3ec027` is installed and live-accepted **with explicit operator exceptions**.
Its first helper launch
omitted desktop-session settings and could not access existing protected credential storage.
One guarded relaunch of the same installed build with the existing desktop environment restored
credential access, the online relay and all 36 remote/five local chats, without changing secrets
or grants. One unexpired cookie is absent. Recorded Back then same-URL/title/profile navigation
replaced one active history entry's IDs; all 16,467 original visits and the saved old session
entry remain intact, but the operation's trigger is unproven. The operator directly accepted
those two browser exceptions and requested moving forward. No restoration, additional restart
or whole-profile overwrite followed. Strict full equality remains false; this acceptance does
not weaken future history/cookie guards. Two verified recoveries remain. The helper window's
observed available-space change is +454,135,808 bytes, not a standalone deletion-space claim.
Windows'
new candidate passes its package gates but remains uninstalled: the visible app has an empty
pairing view while the stored profile retains five pairings, and its prior cleanup review blocker
remains unresolved. Preserve both views; do not copy data or re-pair to conceal the mismatch.

Web recovery/attachment steering is implemented locally and passes focused authenticated UI
checks including a real 60-second retry. Native source compiles, 141 units pass and standalone
system/activity layout passes. Phone and tablet recovery/typing UI checks now pass, including an
actual minute of capacity retry and zero history traversals during 210-character entry across
1/100/1,000 events. The tablet's earlier keyboard-dismissal coordinate tap was a fixture defect;
its corrected interaction keeps the same recovery/draft/queue assertions. See native parity
validation for retained simulator failures and measurement limits. Both physical mobile devices
now run 2610.23.1 with all protected files matched, connected Home/live build verified and two
verified recoveries each. Physical CPU/frame-rate profiling remains unverified after Instruments
failed to attach; local typing results remain separate. The tested web archive is uploaded to
staging only. Capture/activation still waits for the pending server retention decisions. Keep the
monitor active and Windows' separate review blocker
intact. Preserve two native/desktop recoveries per target, without build/test-only snapshots.

## October 22 — hosted builds disabled by operator request

The operator requested no more GitHub build attempts because credits are exhausted and failed-run
emails are disruptive. Cross-platform validation is disabled in GitHub. Removing its automatic source triggers was
prepared but cannot be pushed with the current OAuth credential because it lacks workflow-write
scope; existing SSH trust was not changed. The server-side disable already stops automatic runs.
Do not re-enable it or dispatch hosted jobs without fresh operator authorization. Continue local source, package and device acceptance normally. This workflow/docs
change does not alter the frozen runtime or require rebuilding the accepted desktop artifacts.

## October 22 — combined corrections installed on Build Mac; destination holds remain

The exact signed `ef05d03a1cee+src.c5930b5d16bf` candidate is now installed on Build Mac after
fresh owner/UI idleness and signer checks. Cold-copy verification covers 71,489 files; preservation
checks cover 135 logical tabs, 113 content tabs and all 31 protected retry receipts. The actual
restored browser address/content matches preflight, all three window identities survive, the relay
is online, and Codex/Copilot are ready. Other-window focus cycling was inconclusive; do not claim
an interactive check of each window. Default-profile Claude remains signed out as before.

Both retained full desktop recoveries independently match their cold-file manifests. The oldest
superseded payload and duplicate rollback app were retired, leaving exactly two generations and
one app per generation. Actual free-space gain from that retirement is 29,884,416 bytes; APFS
clones share extents, so this is not their summed directory size. Private receipts retain details.

HC is unlocked but the operator explicitly requested an installation hold in its destination chat.
Windows `windows.225b878e9278` passes its package gates, but automatic review again rejected the
approved oldest-recovery retirement; installation remains held, with no deletion retry/workaround.
Linux `linux.296176b5e0eb` has completed actual UI/normal restart and update/rollback acceptance,
with Codex ready and the relay online. Its source branch points to the already integrated runtime
freeze; no additional Linux runtime merge is needed. Two independently verified full recoveries
remain after retirement; observed available-space gain is 2,934,657,024 bytes on Btrfs.

Linux's strict mutable-file equality results remain false and are retained alongside supplemental
preservation acceptance: refresh timestamps, a source-reproduced workspace-memory addition, new
view locators and website cookie reissuance account for the reviewed differences. Original history,
pairing bytes, receipts and recorded coordinates remain intact. Cookie reissuance is an inference
without a Set-Cookie witness, not proven full cookie equality. Other provider continuity and
physical Mac/iOS workflows were not reverified by this Linux acceptance. Private immutable receipt
pins retain the evidence. Do not count dispatch, staging, private upload or compilation as live acceptance.

## October 22 — combined corrections frozen and signed

See the latest [planning entry](planned-updates.md), [provider behavior](providers.md),
[workspace memory](workspaces.md) and [Connections layout](remote.md). Source now combines
system visibility/explicit chat recovery, per-workspace deep restoration, supported fresh steering
attachments, custom provider-location preservation, and minor Connections/composer layout fixes.
Real desktop checks cover a full minute of retry, one queued follow-up, draft preservation,
workspace return/restart, legacy browser histories and measured responsive Connections widths.
Native steering composition compiles; physical/native delivery remains separate. Runtime source
`ef05d03` is frozen in signed Mac build `ef05d03a1cee+src.c5930b5d16bf`. All 1,070 Node tests pass
(one platform skip), static checks pass, and the exact package passes recovery, workspace return,
legacy history, Connections, attachments, activity, passive-save, notices and unchanged 400 ms
two-desktop follow acceptance. Follow records 47/50 visible updates, 1,293/434 ms maximum gaps and
three descriptor reads each direction. The source and exact signed app are privately transferred
with pinned server-verified digests; destination acceptance remains separate.

The operator reaffirmed agent-created tabs are automatically shared. A focused exact-package
regression verifies immediate access, human refusal/grant, revocation, recreation and real restart;
no runtime change or rebuild is needed. The older broad access UI fixture still assumes implicit
human sharing and, after correcting that fixture in a temporary diagnostic, exposes a zero-size
background page viewport/click timeout on both this candidate and the original installed release.
Keep that baseline issue separate; do not claim the broad fixture passes or relax its assertions.

The initially held chat and the later running chat both finished naturally before the accepted
local installation above. Preserve the same fresh idle/UI guards for remaining destinations.
Retain the HC operator hold and scoped Windows recovery-review blocker. Do not install earlier
candidates. The default-profile Mac Claude
sign-out remains under investigation; the existing native Keychain store/signer was preserved.

## October 22 — redundant descriptor traffic correction accepted on Mac; rollout separate

Linux's combined `88bdfd8` package passes idle-selection and notice semantics but fails the
required sustained-scroll descriptor budget: seven reads against six. One separate instrumented
run proves additional sidebar catalog render → unchanged workspace save → descriptor sync
traffic, alongside normal state refresh and preserved queued reconciliation. It is diagnostic
evidence, not a passing retry or exact attribution of the uninstrumented run's extra request.

`saveWorkspace` now schedules its descriptor pass only when its existing serialized snapshot
comparison finds a change. No-op saves also leave an already scheduled real edit's timer intact.
Periodic/event refreshes, durable outboxes and queued navigation barriers remain unchanged.
All 1,056 source tests pass (one platform skip), and static checks pass. The focused actual-
renderer regression passes with no descriptor reads for unchanged sidebar painting, while a
changed workspace still coalesces one sync and persists. It fails on the prior signed package
with one unwanted read. All prior `88bdfd8` desktop artifacts are superseded for installation
pending their replacements' acceptance. The exact signed Mac `7290ff3+src.6a916327ca1e`
passes focused passive-save and notice UI plus the unchanged 400 ms two-desktop follow test:
47/50 visible updates, maximum gaps 1,295/485 ms, and three tab-descriptor reads each direction.
Complete history, profile isolation and scope checks pass. Windows/Linux replacement acceptance
and installation remain separate. Preserve the local active-chat hold and HC unlock requirement.
The operator explicitly approved retirement of only the previously identified oldest Windows
recovery before its tested update; fresh verification and automatic review still apply.

The new Mac transfer uses fixed assets in an authenticated private draft release, with archive,
source, manifest and server digests pinned in private receipts. This avoids another binary Git
history. Earlier artifact branches remain historical delivery records, not source to merge.

## October 22 — native-helper notice limited to one per app launch

The operator requested that the recurring iCloud Passwords warning appear only once per app
opening. Native-helper failure guidance now uses an in-memory extension-identity set shared
across browser profiles/windows; retries and permissions are unchanged. The guard survives
renderer and browser-host recreation, and resets only with the app process. This runtime change
supersedes the previously staged follow-only candidate for the next update. All 1,056 Node tests
pass (one platform skip), and static checks pass. Signed Mac runtime `88bdfd8+src.7a1569aa645a`
passes actual synthetic native-failure UI checks across dismissal, profiles, shell reload, app
restart and finite expiry. Its combined 400 ms two-desktop follow/history acceptance also passes.
Installation remains separate: preserve the operator's instruction to wait for the active local
chat before any restart. Other desktop artifacts require their own exact-package acceptance.

## October 22 — fresh-input follow correction staged; activation separate

The correction now also brackets explicit asynchronous address navigation, so a pre-navigation
no-op observation cannot consume its input. Final runtime fingerprint `b2ac0ff930f4` is signed
with the existing local Mac identity and matches all source runtime/build-input hashes.
1,055 Node tests pass (one platform skip), and static checks pass. Exact-package 400 ms acceptance passes, including chat stability through refresh/lease renewal,
new remote input, history and scope boundaries. One traffic-budget failure and its unchanged
passing repeat remain distinct. Activation is held while a local chat is running. No live-data backup
or application replacement was performed for the build/test-only work.

The additional native-link/reverse-address probe also fails on the original release. It is
retained as a separate known history race, not hidden by weakening strict history guards.
See [follow verification](project-follow.md) and the latest planning observation.

## October 22 — follow selection requires fresh input

The operator reported chat selection repeatedly returning to a browser while other desktops
were idle. A regression reproduces passive renderer reconciliation publishing its stale selected
tab. Follow now publishes only a fresh input change or the initial seed of an empty scope;
background saves/hydration update the local observation baseline without taking control.
Native local browser navigation is identified from a changed pending entry, preserving link and
Back/Forward following outside the shell's input listeners. Identical normalized owner state
renews a lease without changing its revision or broadcasting another selection.

The regression requires chat selection to survive passive refreshes and a lease renewal, then
requires a new real click on the other desktop to resume following. Complete histories, scopes,
positions and retry identities retain their existing boundaries. Source/packaged/installed
acceptance for this correction is recorded separately from the earlier 0.2.29 rollout.

## October 22 — combined 0.2.29 rollout acceptance

The combined release is built and deployed across the authorized targets. See the
[current per-target acceptance and retention record](2026-10-22-unified-rollout.md).
This record supersedes earlier holds and source-only status below for this release;
physical-device workflow limits remain explicit. Desktop runtime froze at `abad91f`;
later native-view readiness and Windows path-selector changes affect tests only.
No complete browser history or protected retry receipt was pruned.

## October 22 — duplicate redirect metadata correction awaits artifact acceptance

Two clients can observe the same title and submit different redirect operation IDs against
one navigation revision. The shared renderer now settles an already-satisfied selected-entry
metadata intent locally. An explicit stale redirect conflict may hydrate once to prove exact
entry ID/URL/title convergence. It never resubmits that stale operation or fabricates its receipt;
navigation/traversal batches and divergent metadata retain strict conflicts. See
[browser history](browser.md#convergent-selected-entry-metadata) and the latest design decision.
Source tests and packaged acceptance remain separate. The held candidate and installed app
are unchanged; this correction creates no recovery generation.

## October 22 — follow latency correction awaits integrated artifact acceptance

A shared follower source correction addresses deterministic passive-read/remote-position ordering
and continuous-scroll starvation across slow descriptor synchronization. See
[follow-along](project-follow.md) and the latest design decision. Keep the original Linux package
failures and successful diagnostic retries as separate evidence; neither a retry nor clean source
checks alone certify a physical installation. The correction needs unified integration and a new
exact tested artifact before the held Linux update resumes. Existing app/data and protected retry
receipts remain in place; this source-only change captures no recovery generation.

## October 22 — rollout acceptance corrections

A controlled 120 ms content-tab response delay exposed follow presentation arriving before
queued navigation reconciliation completed. Awaiting the queued pass keeps the follow
publication barrier through navigation seeding. The regression also waits for actual native
page readiness before dispatching input; a pending renderer URL is not load completion.

Authenticated web acceptance exposed duplicate parallel destination lookups reaching the
existing rate limit. Account-bound in-flight GET coalescing reduces duplicate requests without
retaining settled authorization/credentials or changing server limits. Connections presents
an explicit retry control instead of remaining at a loading message.

Acceptance: 1,002 Node tests pass (one platform skip), static checks pass, and 101 web
tests pass with 867 assertions. Two isolated desktops pass with 120 ms descriptor latency,
including sustained scroll in both directions (50–51 visible updates; maximum gap 530 ms).
Both corrections require replacement desktop/web artifacts. Native build 2610.22.2 is unchanged;
iPhone and iPad installation, protected-data hashes and launch have passed. Physical camera
orientation and actual post-update pairing remain separate from simulator/UI acceptance.
Private per-device installation and recovery receipts remain outside source.

## October 22 — 0.2.29 full rollout authorized

After the Windows integration chat completed and PR #21 merged, the operator authorized
reconciliation of remaining branches, final build/testing, and updates to both Macs, Windows,
Linux, web, iPhone and iPad. This supersedes the earlier rollout holds for those targets.
Version 0.2.29 and native build 2610.22.2 identify this combined release. Preserve existing
signing/account identities, full browsing history, chats, approvals and retry receipts.

Old open PRs #16–19 contain changes already represented on main and are closed as superseded.
Historical transfer branches remain delivery records, not additional code to remerge. Linux
acceptance documents are being reconciled separately from its already-integrated runtime fixes.
Per-target installation and live verification remain pending and must be recorded separately;
hosted CI remains unavailable because of account billing limits.

## October 22 — preserve Linux release evidence before 0.2.29

The docs-only Linux reconciliation recovers four artifact-specific 0.2.27/0.2.28 acceptance
reports and the bounded external native-transcript recovery procedure. See
[Linux source references and scope](linux-app.md#october-22--linux-acceptance-evidence-reconciled-with-main).
The older reports are historical; their tests do not certify the next candidate. Main's newer
Windows/mobile/updater documentation and runtime remain unchanged. The preflight content audit
finds no missing Linux runtime/build patch to port. Final frozen 0.2.29 source, candidate tests,
current cold recovery and installation acceptance remain separate; installed 0.2.28 stays running.
Navigation receipt growth remains unresolved and protected command receipts must be preserved.

## October 22 — desktop, Windows release, and mobile source integrated

The operator requested all completed changes be pushed, reviewed through a PR, and synchronized
to main. The integration combines the three local desktop/mobile commits through `b0cede3` with
the Windows branch through `f532671`. Earlier notes describing those branches as separate are
historical. The Windows release artifacts remain tied to their exact tested source; merging this
source does not replace published installers or authorize the held desktop/mobile rollout.

Conflict resolution retains worker-based update inspection, provenance checks, resumable recovery,
Windows installation/atomic replacement, and streamed downloads through the shared account session.
The relay retains its standalone Linux container boundary. Integration acceptance passes 1,000
Node tests (one platform skip), static checks, 101 web tests with 867 assertions, the web build,
and isolated browser UI checks including restart persistence. Native pairing source is unchanged
from the previously tested mobile correction; physical installation and camera acceptance remain
pending. Live pairing and release receipts stay in private operator records.

Windows validation additionally exposed a writable-handle requirement for recovery flushes,
plus private-directory and CRLF assumptions in new fixtures. The correction preserves read-only
file modes and registers fixture cleanup before setup awaits. The reported Markdown denial-of-
service advisory is resolved with `markdown-it` 15.0.3 and a rebuilt shared browser/native runtime;
the dependency audit is clear. GitHub Actions cannot start because of the account billing/spending
limit, so local acceptance must be reported separately from hosted CI.

## October 22 — mobile pairing completion corrected in source

The operator reports false refusal after successful phone pairing, silent iPad dismissal to Home,
and wrong landscape camera orientation. The pending native transport now becomes the saved
destination without a socket replacement; authenticated completion closes Add computer and
opens Connections with visible success. QR dismissal precedes pairing, and AVFoundation drives
camera preview rotation. See [native acceptance](../ios/PARITY-VALIDATION.md) and
[remote behavior](remote.md).

Phone/tablet pairing UI, 12 destination tests, refusal-preservation, 979 Node tests and static
checks pass. Physical installation and camera-image acceptance remain separate. Do not bundle
the separately held desktop design-preview rollout into this mobile correction. Live Windows
release and real-device pairing receipts remain in their private operator/deployment records.

## October 22 — browser controls and Home correction ready for review

The retained Design Preview is open at `0fdf5f9dc78c+dirty.19144eb051fb`, containing the
stabilization/follow-along work below plus the operator's additional browser controls. Home's
unrequested URL/search box is removed entirely; Proteus is the primary heading. See
[browser behavior](browser.md) and [exact preview acceptance](desktop-preview.md).

979 Node tests, static checks, exact-package Home/link, browser controls, video gestures and
media/download/window checks pass. Existing preview chats, logical tabs, selection and full
navigation/retry history are preserved; expected favorites migration/scan metadata changes are
recorded separately. The verified snapshot was reused, and only the superseded generated preview
app was retired. Production installation remains held for operator review; physical Windows/Linux
gestures are not yet verified. A fresh upstream-main fetch found no additional changes. Preserve
the separately pending Windows version/update work when integrating it later.

## October 22 — stabilization and scoped follow-along

Start with [the current architecture](architecture.md), [stabilization ledger](stabilization-plan.md),
[project follow-along](project-follow.md), and [account services](account-services.md).
This work builds on `b7701c0`, including the merged agent chat-control feature and 0.2.28 source.
A fresh upstream-main check found no additional commits. The Windows installer/update work is
still separate; preserve its platform-specific fixes when integrating it later. Likely overlap
includes package provenance, updater helpers, build scripts, and release documentation.

The implementation preserves local browser authentication, full navigation history, drafts,
approvals, durable retries, and terminal ownership. Automatic follow applies only to the selected
owner workspace/project. Terminal output remains owner-only by operator choice; the license
also remains unchanged. Source validation is separate from physical-device installation,
website deployment, Apple signing review, and actual provider continuation.

Acceptance: 976 integrated Node tests and recursive static checks pass. Isolated encrypted
two-desktop follow-along, native background-tab focus and link-menu behavior, native browser
and HTML-preview scroll, retained long chat/browser histories, terminal lifecycle, narrow UI,
account/Life and web checks passed. See the ledger for metrics and unverified live boundaries.
No installed app or live backup was changed.

## October 22 — agent chat control integrated into current source

The operator authorized implementation, demo/cross-device tests and integration of feature
commit `2a825a1` into the current source. Installation and deployment remain held. This adds `proteus_chats`, scoped human grants, durable
command/task identities, independent multi-chat observation, and visible/deduplicated feedback.
Internal agents cannot approve destination tools. Automatic origin continuation is explicit
and never resumes a deliberately stopped/interrupted conversation. New owner paging removes
the silent 1,000-chat cutoff; legacy owners retain labeled pagination and project-scoped
mutations require the new owner capability. See [agent chat control](agent-chat-control.md)
for boundaries and tests. Only the feature commit was applied above source checkpoint
`5b8b708`; newer release records are preserved. Installed apps have not been updated.

Merged-source acceptance: all 883 Node tests and `npm run check` pass. Fresh isolated
Electron checks pass for encrypted two-host dispatch/concurrent wait/replies/visible feedback,
peer setup and destination drafts, and the existing message-edge styling. Screenshots inspected.

Pre-merge acceptance: encrypted demo/UI tests and real Codex Mac-to-Linux task/feedback flow pass.
Temporary Linux pairing revoked and synthetic chats archived; existing owner state preserved.
Real local Copilot/Codex tool calls pass. Those real-provider/physical checks were not repeated
for this merge; runtime and test files are byte-identical to the feature commit. Live Claude
and installed-feature rollout remain unverified.
## October 22 — Windows chrome follow-up

The Mac handoff is delivered and Windows build `windows.2cf4ad5cdad6` is now published at
https://downloads.proteus.example/downloads/proteus/windows/ with its signed stable catalog. The Mac verifies all five
public hashes, signature and full binary downloads. The actual installed Windows owner checks
the catalog, and its installed feed client downloads all 393,649,640 bytes from the real endpoint,
verifies/extracts the exact package and passes isolated renderer preparation. The already installed
current build is not redundantly reinstalled. Windows relay registration and online transport
preserve the existing identity/token; bidirectional/device pairing remains pending the supported
live pairing UI. Registration alone is not pairing. Exact private deployment receipts remain in
the deployment workspace. Earlier publication holds and unavailable-host notes below are historical.

The operator requested Windows match Linux's frameless window controls and application menu.
The shared host/renderer implementation now includes Windows; source UI acceptance verifies
native minimize/maximize/restore, menu popup/F10, additional windows and sender ownership.
The Mac connection is restored and the authorized handoff reached Proteus Windows Build.
Publication activation waits for the replacement exact tested Windows artifact/source transfer.

Replacement `windows.2cf4ad5cdad6` passes 887 of 889 tests (two existing POSIX skips), static
checks and the same actual packaged chrome UI checks. Its official signed offline release was
consumed by the existing installed owner: protocol-1 NSIS replacement and restarted renderer health
pass, with exact installed payload, stable identity and current runs/schedules preserved. One
verified recovery generation remains. Prior build6e real-chat update/rollback acceptance was not
repeated for this chrome-only follow-up. Physical window dragging is not claimed.

## October 22 — Windows publisher release acceptance

The latest operator choice selects downloads.proteus.example Windows downloads, an unsigned conventional installer
and signed update manifests. The Windows branch integrates upstream `5b8b708` (0.2.28). Build
`windows.6e46560c3ce5` freezes 308 runtime files. Validation passes 886 of 888 tests with two existing
POSIX skips and static checks. Exact packaged UI, native PTY, provider readiness, rehearsal
persistence and restart pass. Real NSIS checks cover payload equality, URI registration, offline
preparation/cancellation, active-app refusal and uninstall preservation. The final build passes a
real Codex update with the original session automatically resumed once and history/receipts intact.
Its packaged publisher client downloads and verifies the complete locally served publication archive.
An injected health failure also passes compatible rollback with the same real session resumed once.
The final installer is installed locally; the actual renderer, normal restart, stable host identity,
single owner and disabled debugging are verified. The new browser profile inherited extra Windows
ACL grants; after inspection its permissions were restricted without changing contents. The live
home has no chats or enabled schedules and no recovery generations. The separate website service
passes 27 focused release/Life/native-auth tests. See [Windows instructions](windows-app.md).

publisher publication is authorized for this Windows scope and remains staged. The Windows host has no
deployment workspace or signed-in Webmin session; the coordinating Mac chat is not addressable from
its thread tools. The operator authorized the Mac handoff. Actual publisher endpoint/consumer acceptance
and existing relay/device pairing still require the private deployment workflow and registration
record. No Mac/iOS signing identity or existing device data is changed by this Windows work.

## October 22 — source review and repository checkpoint

The operator authorized review, commit and push of the outstanding 0.2.28 work. Fresh validation:
868 Node tests, `npm run check`, the isolated Electron message-edge UI test (screenshot inspected),
and the packaging privacy regression pass. Initial sandbox-only test failures were localhost
`EPERM`; the complete suite passed with test-server access. Earlier native/device and web rollout
acceptance remains recorded below; it was not repeated during this source checkpoint. The known
390px desktop chat-design overflow and outstanding live iCloud integration remain unresolved.

Private Apple links, form payloads, screenshots and signing receipts remain ignored local records;
credentials/private keys stay with their existing secure owner. Desktop packaging now explicitly
excludes all `local-records` directories. The obsolete review-page draft is preserved as a clearly
marked historical template under `docs`, outside deployable web assets. No live app, private hosted
artifact, Apple submission or device deployment is changed by this checkpoint. The current Apple
record contains the ordered response checklist and evaluation-link expiry; do not repeat registration
or submit another entitlement request without reviewing Apple's response and operator direction.

## October 22 — Apple request REQUEST-ID-OMITTED and final download complete

Operator-submitted browser request **REQUEST-ID-OMITTED** is confirmed and awaits Apple review. The publisher
Developer ID app and final DMG are notarized, stapled and Gatekeeper-accepted. Mounted-app browser
acceptance and the entire 299,455,822-byte private downloads.proteus.example download passed. Existing installed app
identities and all 1,127 public website files are preserved. All links, last observed form contents,
receipt/screenshots and steps are in the ignored `local-records/apple-browser-review/` directory.
See [current Apple record](apple-browser-authorization-request.md) for hashes and remaining iCloud
work. Earlier submission/signing holds below are historical. Do not submit a duplicate request.

## October 22 — private Apple delivery and signing preparation

Private evaluation delivery is now on **downloads.proteus.example**, owned by that website project, without public
navigation. All five hosted files match their hashes; the full development DMG download verifies.
The withdrawn proteus.example route and invalid links deny access. Apple draft link/text is updated;
Submit, App ID Register, Developer ID certificate issuance and notarization remain held.
An unlocked signing recheck found no local Developer ID identity. The new CSR/G2 certificate draft
is prepared privately. A separate hardened development clone passed signature/vendor preservation,
WebAuthn, incoming-link and empty-profile browsing checks. Do not call it a notarized distribution
build. See [review packet](apple-browser-authorization-request.md); private publisher project records own
the access URL, signing key, deployment/recovery evidence and remaining signing workflow.

## October 22 — domain-aligned private review and authorized rollout

Current Apple draft/candidate ID: `org.proteusapp.review.proteus.desktop`. The earlier com.wtbtech draft below is
superseded. Public downloads.proteus.example page/download work is held. Register, Submit, notarization and public
hosting remain untouched. Apple permits protected evaluation access; an Apple-accessible evaluation
link is still pending. See [the current review packet](apple-browser-authorization-request.md).

The publisher-development-signed private candidate is `4338f058a3f7+dirty.d96f67cc5450`; DMG checksum,
mounted-image verification, virtual CTAP2, external-link and empty-profile browsing acceptance are
in its generated review directory. Basic browsing needed no additional behavior change.

The separately signed installed-Mac candidate is `4338f058a3f7+dirty.0e5c8b2ac9c6`, 299 runtime files.
It preserves the existing installed signing/Keychain identity. Local installation and visible browser
restoration passed; 30 chats and 4,913 protected retry receipts preserved. Normal website favicon,
activity timestamp and peer title refreshes were recorded separately; navigation identities, history
entries and receipts remain verified. Native build 2610.22.1 is installed on phone/tablet with all
233/222 protected files unchanged before launch. Both device launches verified. The native Mac
running binary matches 2610.22.1; its native UI automation timed out, so visible acceptance is not claimed.

The existing Proteus web service is updated; the public Apple review page was excluded. Initial
activation rolled back at the site quota; retry reused the verified recovery snapshot and passed all
14 endpoint checks. No schema/configuration or nutrition-data change. Authenticated live web chat/composer verified. HC final acceptance confirms 359 chats and 146 restored views, relay online and two recoveries.
Claude needs sign-in there; Codex/Copilot are ready. Linux independently built
`linux.929eeeed2ab8` with all 299 frozen runtime hashes exact, passed 868 tests/static/package/UI
checks, and completed a normal restart with one owner and debugging disabled. Relay and the existing
Mac peer are online; cached identities and read-only inventory passed. Two recovery generations remain.
Lossless history visit-pointer refreshes and catalog timestamps are recorded separately; ongoing
visit/receipt growth is a follow-up observation, not claimed fixed by this rollout. One older
transcript reference was already missing before installation; its chat record remains preserved.
Linux final acceptance and source push are complete. Exact host and deployment records remain
private. Two-generation retention is applied per accepted local installation/device.

## October 22 — Example Publisher review identity and mobile interface corrections

The App ID confirmation and entitlement drafts now use `com.wtbtech.proteus.desktop`.
Register, entitlement submission, notarization and public hosting remain held for operator review.
The exact development candidate is `4338f058a3f7+dirty.c2e1d517acdd`, under
`dist/apple-review-wtbtech-20261022/review/`; its acceptance JSON records hashes and tests.
See [Apple review acceptance](apple-browser-authorization-request.md). The installed legacy
desktop identity and native mobile provisioning were not migrated. No installed apps changed.

Native project destinations now observe current store selection; browser controls use a bottom
safe-area inset and an independent simultaneous pan recognizer for nested website scrolling.
Computer actions use an adaptive grid and explicitly label the selected destination. The operator's
Linux screenshot showed a selected computer, not a failed computer-control capability check.
Native/web chats use Chat / Live browser links beside Connected, with one editor per mode and
separate preserved drafts; there is no standalone Chat tools toolbar or Live Browser child tab.
Desktop/web/native messages again use a colored left edge instead of a full colored outline.

Acceptance: 868 Node tests and static checks pass; the web production build and complete remote
UI suite pass. Native 139-case unit suites pass; project switching passes on phone/tablet, nested
browser scroll and bottom controls pass on phone, and final mode/draft tests pass on both.
Final computer layout and phone/tablet screenshots were reviewed. The targeted real Electron
message-edge test passes. A broader existing desktop chat-design suite still fails a narrow
390px sidebar/composer-attachment overflow check; do not report that suite as passing.
Native results are simulator acceptance, not physical installation or production multi-host checks.

## October 22 — Apple browser prerequisites and staged review packet

The operator authorized WebAuthn testing, prerequisite fixes and preparation of a review page and
build; all Apple submissions remain held for review. Source now registers HTTP/HTTPS and queues
incoming links until the selected window's restoration handshake. Human tabs use the default
profile without agent grants. Desktop Home exposes a website/search field. 868 tests/static checks
pass; real Electron source/candidate acceptance covers simulated CTAP2 registration/assertion,
signature/origin/challenge/RP checks, invalid RP rejection, incoming-link events and Home navigation.
These are virtual-authenticator and injected host-event tests, not physical-key/iCloud or macOS
default-browser acceptance. Bitwarden inline suggestions work in the installed app on KSL; the
existing icon-only preference explains why focusing a field alone did not show the account list.
No credentials were filled or submitted and no extension setting was changed.

See [the current Apple review packet](apple-browser-authorization-request.md). Form answers are
Yes / Yes / Yes (browser/WebAuthn/planned iCloud integration), optional App Store fields blank;
no submission. A separate publisher-development-signed candidate and local review/download are prepared.
Organization explicit App ID and Developer ID/notarization remain pending. No usable local Developer
ID identity exists; never treat the portal's cloud-managed certificate as an available private key.
Notarization also submits to Apple and is held. No installed Mac app, signing identity or live data
was migrated. Public hosting remains staged for operator review. Build-only work created no live-data
recovery backup. Do not repeat the earlier multi-device update as part of this preparation.

## October 21 — Apple authorization request prepared for review

The operator authorized preparing an Apple authorization request and explicitly requires review
before submission. See [the local request draft](apple-browser-authorization-request.md).
Apple's private request page is signed in under the publisher organization. App name/current desktop ID
are prepared, browser eligibility remains unset. The form requires eventual iCloud Keychain
WebAuthn registration and assertion support; it is not a helper-only exception. The organization's
App ID list has no explicit desktop entry (only the existing wildcard and unrelated app IDs).
Nothing was submitted,
published or uploaded, and no signing/capability change occurred. The current build lacks required
HTTP/HTTPS registration; desktop signing still uses the Personal Team rather than the intended
publisher organization applicant. Resolve these facts honestly before any compliance attestation.

## October 21 — iCloud Passwords remains blocked by Apple helper launch policy

The installed 0.2.28 browser still cannot pair with iCloud Passwords. The latest local helper crash
report identifies Proteus as parent/responsible process and records `SIGKILL (Code Signature Invalid)`.
Read-only `codesign -d -vvvv` inspection of Apple's installed helper shows parent launch constraints:
an approved browser signing-identity/team pair or the restricted
`com.apple.developer.web-browser.public-key-credential` entitlement. The installed Proteus identity
is absent from those constraints and its signed entitlements do not contain the alternative grant.
This explains helper termination despite a valid on-disk Apple signature. The EPIPE lifecycle repair
prevents the uncaught main-process exception; it does not grant Apple helper compatibility.

Apple documents the browser inclusion process and OS-delivered constraints in
[Password Manager Resources](https://github.com/apple/password-manager-resources#how-apple-uses-web-browser-extension-distribution-information).
Its [browser credential entitlement](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.web-browser.public-key-credential)
requires a request by the Account Holder of an organization developer account. Supported remediation
requires Apple inclusion or an approved/provisioned entitlement, followed by actual pairing/fill
acceptance. No Apple request was submitted, browser identity spoofed, helper modified or signing
team changed. Installing the extension is not proof of working Apple Passwords support.

Follow-up UI should report the observed compatibility limitation instead of suggesting repeated
installation can repair it. This diagnosis changes documentation only; the tested 80115ff176d2
release remains unchanged and Apple Passwords remains unverified/unavailable on this Mac.

## October 21 — current 0.2.28 rollout acceptance

Build Mac now runs signed build `4338f058a3f7+dirty.80115ff176d2` (298 runtime files).
The earlier aa0b candidate was superseded after HC acceptance found the missing read-only
`integrations.list` desktop peer allowlist entry. The corrected installed Build Mac actually
loads HC's 47 configurations, groups 259 mail session records, and exposes no peer auth/check/
recovery/edit controls. All 865 Node tests and static checks pass; the exact signed artifact
passes package/vendor signing, keep-awake OS assertion, video bounds/player/fade and follow-up UI.

Local preservation checks passed for all 30 chats, original configuration, global favorites and
still-protected retry receipts. The supported owner API moved Sims 3 Install into Gaming &
Emulation: one chat and all three project tab payloads retained, with original execution settings
preserved and only expected membership/move-receipt/timestamp changes. Actual sidebar verified.
This move changes the owner's project; it does not copy independent projects between machines.

Web release `20261022T040425Z` is deployed and its endpoint audit passed; all 83 PHP tests
(741 assertions) pass. Recovery used the established capture-state validation fallback after the
isolated restore check failed; do not describe that as a successful isolated restore rehearsal.
The iPhone runs 0.2.28 / 2610.21.1, with all 94 protected files preserved before launch and its
running process verified. Following the operator’s unlock, the physical iPad also runs
0.2.28 / 2610.21.1: all 215 protected files (44,615,061 bytes) matched before launch, and its
running process was verified. Physical recovery rotation retained two verified generations per
device and reclaimed another 44,953,600 bytes. The separate native Mac
wrapper is installed with its original identity/entitlements; the translocated running executable
matches, but visible UI launch remains unverified and its protected container was not hash-readable.

HC installed and preservation-verified the initial aa0b build, merged its own 14 unique favorites,
and retained saved approvals/1,256 protected receipts. After the operator resolved the approval,
HC installed the corrected artifact and verified Build Mac’s 21 configurations in the read-only
peer panel, with no sign-in/recovery/edit/favorite controls. Its 344 chats, 100 views, 14 favorites,
databases and protected receipts passed preservation checks. Final all-root recovery rotation
retained two verified full generations, retired 26 obsolete items and reclaimed 3,368,284,160 bytes
without another full snapshot or modifying live data. Installed mock-provider MCP approval checks
passed; real external actions were not replayed. HC observed keep-awake default-off; its native
tray interaction remains unexercised because menu automation timed out.
Linux's corrected
`linux.c88e46430428` is installed and verified, including a second restart with debugging disabled.
All 298 runtime files match the frozen source; 865 tests/static checks, package/UI and encrypted
two-host inventory/Refresh checks passed. Its 681 events, 12 tabs, favorites and settings were
preserved, with two verified recoveries retained and no additional full snapshot. Acceptance was
published at `1556e50` on `linux/release-0.2.28-aa0b`. Its production relay remains disabled and
it has no paired computers; fixture acceptance does not establish a live production pairing.

Local recovery/staging cleanup retained two verified generations per updated installation/device
and reclaimed a measured net 2,230,226,944 bytes across the cleanup steps. The corrected
transfer packet remains available for recovery; superseded duplicate transport payloads were retired.

Keep Screen Awake is off at each launch. Use Proteus's menu bar/tray checkbox; the native host
prevents idle display sleep while enabled, including with its windows closed, and releases the
request on Off/Quit. No synthetic input, saved system sleep-setting change or auth action occurs.
Real Touch ID/Apple Passwords pairing, the original Social-profile trigger, real Claude steering
and actual third-party account login workflows remain separate unverified acceptance.

## October 21 — peer integrations acceptance correction

HC live acceptance of the initial 0.2.28 package found the read-only Other computers inventory
blocked by the desktop peer method allowlist. Added only `integrations.list`; recovery/check
mutations stay unavailable through this informational peer view. The paired-host regression now
exercises the actual encrypted peer request and verifies mutation commands remain rejected.
This correction supersedes the aa0b52aee873 desktop package; replacement acceptance is pending.
The preceding package's menu bar keep-awake, local preservation, global favorites, project move,
iPhone installation and web deployment passed their stated checks.

## October 21 — menu bar Keep Screen Awake

The operator requested a tray-controlled idle keep-awake feature. The desktop host now offers
**Keep Screen Awake**, off on launch, using Electron's native `prevent-display-sleep` assertion.
It remains active with windows closed and stops on toggle-off or application quit. It does not
move the pointer, require Accessibility input permission, or change system sleep preferences.
Native protection starts immediately, so it also covers sleep timeouts shorter than a few minutes.
Explicit locking/sleep and OS policy remain in control. The setting is local to this process;
restart/update returns to off. All 865 Node tests and syntax checks pass. Isolated Electron UI acceptance verifies the native
macOS display-sleep assertion, background operation, toggle-off and quit cleanup. Packaging is
in progress; installed apps are unchanged.

## October 21 — all-platform update authorized; final verification in progress

The operator lifted all earlier holds and explicitly authorized stopping Proteus chats and updating
both Macs, Linux and relevant native/web clients. Other-computer integration information must be
read-only under Other computers. Prior queue/hold text below is historical.

Source now implements BF-86 global favorites, BF-87 configuration-grouped MCP inventory with
session evidence and read-only peer inspection, BF-88 menu ordering, BF-89 duplicate tab and the
sidebar load-before-save preservation guard. BF-90 adds a video fullscreen pop-out using the same
Chromium view, matching the originating window's exact screen position and dimensions, with
fading host close/drag controls and existing website playback controls. Isolated video and release
follow-up UI tests pass; full-suite/native/build/deployment acceptance is still in progress.
No new package is installed yet. HC and Linux destination chats completed preflight and await the
frozen tested artifact/source. See the current release ledger. Do not deploy the earlier 0.2.28
artifact: it predates these additional changes.

## October 21 — external auth reviewed; duplicate/sidebar requirements queued

Pulled the clean external hcos main checkout fast-forward from bf8c65a to 652874d at the
operator's request. Its new vault/OAuth helper code supports source-owned authentication;
11 mocked helper tests passed without accessing credentials or external services. Generated
MCP HTTP definitions do not reference the helper, and helper status reports stored credentials,
not verified chat-native connectivity. See integrations-design.md for the recommended status/
receipt boundary and rotation concurrency caveat. No auth/login or external workflow was run.

Queued BF-89 Duplicate browser tab with independent full history and relevant profile/placement
state, and expanded BF-2026-10-19-06 navigation preservation to all features/pages/Engine Room
options and async paths. Original collapse event remains unreproduced. No Proteus runtime edits,
build, installation or live tab action; wait for confirmation to build. BF-87 stays analysis only.

## October 21 — new build hold; MCP configuration management under discussion

Latest operator request queues BF-88 browser menu ordering (Open Link in New Tab first;
Copy/Select immediately above Inspect Element) and explicitly requires HC's own favorites
union during upgrade (BF-86). Wait for confirmation before any new build/package.
No runtime/live state changed during this intake. Earlier build authorization applies to
the existing artifact, not this newly held release scope.

BF-87 remains analysis only. The desired page manages discovered MCP configurations,
auth/setup/recovery ahead of chats, and shared status in workspace/chat source pickers.
See integrations-design.md for compatible credential reuse versus live connections,
provider-specific current limits and external secret-provider ownership. User has not
chosen a combined-machine view or authorized the redesign implementation.

## October 21 — shared favorites implemented; integrations explanation/design

BF-2026-10-21-86 makes source favorites owner-global across existing/new workspaces.
One-time migration unions legacy root/active-workspace lists. Root favorites remain
authoritative; star/unstar uses revision checks and compatibility profile projections.
Bookmarks do not import another workspace's automatic source loading or approvals.
A supported-API merge on the local installed app combined three unique favorites into
seven existing workspace lists; before/after default-context and settings checks matched.
No raw live-data edits, HC changes, new package or installation. Future-workspace/global
star behavior is source-only pending an updated package/install; the previously tested
0.2.28 artifact predates these changes. See context-loading.md.

BF-2026-10-21-87 investigates Accounts & Integrations and proposes a clearer inventory
with per-owner connection evidence; see [design](integrations-design.md). The operator
requested explanation before choosing a combined/default-computer view; no redesign
implementation or choice is claimed. The recurring EPIPE screenshot matches BF-81;
its repair is in the built 0.2.28 artifact, while installed 0.2.27 remains unchanged.

Validation: all 858 Node tests, npm run check, git diff --check and the isolated Electron
favorites UI passed (shared stars across two workspaces, disabled MCP, retained draft and
narrow layout). Real integration account/pairing acceptance remains outstanding.

## October 21 — BF-74–85 implemented; 0.2.28 build authorized

The operator's “build all of this now” lifts the intake hold for this batch. Source implementation
and synthetic/unit/UI verification are complete. The signed 0.2.28 Mac package passed
packaged launch, UI and extension acceptance; no installation has been performed. See the
[current release ledger](2026-10-21-browser-chat-release.md) for scope, evidence and live limits.
The owner service now supports whole-project moves, and selected third-party MCP approvals use
existing eligible rules generically. No installed host or live project has been changed here.

Historical intake follows. Its queue-only/build-hold statements describe the earlier intake,
not the current authorization. Actual Touch ID/Apple pairing, original Social-profile behavior,
real Claude/HC MCP use and the authorized one-time project move remain live acceptance.

## October 21 — HC ADO report matches Codex MCP approval-routing defect; queued

Latest operator clarification makes BF-85 explicitly generic across every selected third-party
MCP server and supported transport. Reuse existing eligible saved chat/workspace approvals with
stable server/tool/action identities through the normal permission decision/receipt path, without
re-prompting, resetting rules or widening their scope. Preserve Ask suspension, revocation, original
permission origin and selected-tool boundaries. Acceptance must include arbitrary server names,
same-named tools on different servers and pre-existing rules through resume/restart/update.
Documentation clarification only; no implementation/grant changes or build, and HC stays untouched.

Operator relays HC's diagnosis that native ADO approval is automatically declined by the Codex
adapter despite prior approval. BF-2026-10-21-85 confirms source behavior: elicitation routing
accepts only the special proteus_app envelope and declines everything else. Local installed/source
adapter bytes match. Synthetic real-adapter/fake-runtime execution approves selected ADO server
enablement, then auto-declines the third-party tool approval without invoking ask. No actual native
runtime/server/tool action occurs. HC's private log and ADO auth were not independently inspected.

Queue normal MCP permission routing for recognized selected-server tool approvals with correct
server/tool/args, active thread/turn/request identity, revocation and exactly-once replies. Keep
proteus_app's bridge separate; no blanket acceptance, native sandbox weakening or duplicate tool
execution. Separate unsupported generic elicitation/OAuth, adapter denial and actual user decline
in feedback. Preserve prior approvals and do not suggest sign-in resets as a repair for this branch.
See planned-updates.md/providers.md/permissions.md. No HC access/change, live Codex/ADO call,
grants/runtime edit or build/install performed; **do not build yet** remains active.

## October 21 — Markdown created/modified dates queued; EPIPE reported again

Operator requests Created and Modified dates in Markdown viewers. BF-2026-10-21-84 queues original
source-file birth/modified metadata through authorized owner readers and a compact readable info
row. Use Unknown for unavailable creation time; never substitute ctime/tab/cache/frontmatter dates.
Keep displayed content/version and dates consistent, source-Mac timestamps on remote clients,
reading position and all current root/version/grant boundaries. No source file or metadata edited.

The attached apparently random exception repeats BF-2026-10-21-81's NativeMessagingHost.send EPIPE
at adapter lines 1936/1920. It does not identify extension/profile/trigger or establish a Markdown
cause. Added the recurrence to BF-81, including delayed/background disconnect/late flush handling,
safe connection attribution and deduplicated failure feedback. No live helper/extension/provider
was invoked or data/runtime changed. See planned-updates.md/markdown-picker.md/browser.md.
Documentation/source review only; **do not build yet** remains active, with no build/install.

## October 21 — Claude steering gap and misleading controls confirmed; queued

Operator asks whether Claude steering failures are a Proteus bug or SDK limitation. BF-2026-10-21-83
confirms source/installed Claude adapter has no `steer` and advertises steering:false; SessionProvider
therefore has no steer method and Engine rejects it before delivery. Real adapter/wrapper in-memory
diagnostic confirms this without starting Claude. Desktop local/paired UI offers steer by run state
without capability checks; owner remote responses already expose actual steering support. Queue
capability-aware controls across clients and supported Claude active-input delivery.

Proteus drives a private native Claude Code CLI through stream-json/control protocol, not the npm
SDK directly. Official upstream streaming input/interrupt support exists, but sequential follow-ups
are not proof of Copilot-equivalent steering. Current adapter sends one user message and cleans up
on the first result; future support must preserve acknowledgment/message identity, turn/result
ownership, active approvals/context, native continuation and no concurrent same-session turns.
See planned-updates.md/providers.md for official references and exact acceptance. No native Claude
process/model call, real-chat interruption, runtime/package change or build performed. Original
reported chat traces were not read. The **do not build yet** hold remains active.

## October 21 — Apple EPIPE and Bitwarden profile loading queued; build held

Latest screenshot shows Apple Passwords setup triggering uncaught main-process `write EPIPE` in
the adapter NativeMessagingHost.send, with its popup still Loading. BF-2026-10-21-81 records the
exact bundled-class synthetic reproduction: fake native child/closed writable causes unhandled
EPIPE. Queue individual stream/host failure containment, bounded request settlement and useful
setup recovery without credential replay/global exception swallowing. Current real helper exit
cause remains unconfirmed; prior signature-kill evidence is separate and signing stays untouched.

BF-2026-10-21-82 records Bitwarden blank after install in Social. Read-only metadata verifies
enabled registration plus manifest/popup/background assets; runtime health is unverified. Found
global openPage lookup keyed only by extensionURL; a synthetic two-session case closes the wrong
profile's popup. Queue session/profile/window-aware identity and actual popup/worker diagnostics;
do not claim this reproduces the original blank-screen cause. Preserve all existing profile/vault/
cookie/grant state. Keep ordinary popup loading separate from BF-78 biometric acceptance.

See planned-updates.md/browser.md for scope and future acceptance. No live extension/helper/vault
was opened, no credentials or account/signing/grants changed, and no runtime implementation,
package installation or build performed. The operator's **do not build yet** hold remains active.

## October 21 — browser output bulk reported; history-preserving reduction queued

Operator relays Claude's browser-tool latency/context report and explicitly retains tab history
for agent context. BF-2026-10-21-80 queues removing repeated base64 favicon text via scoped shared
icon assets/references and a separate model-facing projection. Source/installed files match:
state includes logical history despite includeHistory=false plus inline icons; agent list strips
history already but repeats icons, and ordinary modelToolResult JSON-serializes those bytes.
Existing fetch caching does not deduplicate tool output. Exact reported entry count/provider token
cost/latency was not measured here. Do not log real site traces or activity in this repository.

Keep full-history behavior by default. Evaluate lossless baseline/revision/delta delivery only with
explicit full-history resync/paging and recovery from model compaction/provider change/restart;
sent-once is not an active-context guarantee. Identical icon content can share an asset; similar
URLs need not. Preserve canonical history, UI icons, useful snapshots, actual image transport and
owner/profile/sharing boundaries. See planned-updates.md/browser.md/context-loading.md. Design/
documentation only; no browser/provider call, runtime change, build or live performance claim.
The **do not build yet** hold remains active.

## October 21 — Command+R current-tab refresh queued; build held

Operator requests Command+R refresh the current tab rather than reload the Electron application.
BF-2026-10-21-79 records the confirmed source mismatch: native pages intercept page refresh, but
the app View → Reload Window menu binds Command/Ctrl+R to `recovery.reload()`. Queue one selected-
content refresh path for the initiating window across webpage/address/shell focus, local/paired
scopes and supported non-browser refresh. Keep explicit shell recovery separate and do not fall
back to restarting terminals, submitting messages or rerunning turns/schedules. Actual shortcut,
multiwindow, focus and recovery acceptance remains future work. See planned-updates.md/browser.md
and window-management.md. Documentation only; no live refresh/runtime changes or build/install.
The **do not build yet** hold remains active.

## October 21 — Bitwarden biometric unlock feasibility checked; queued with build held

Operator asks for biometric login in the official extension. BF-2026-10-21-78 queues desktop-backed
biometric unlock after initial sign-in, plus setup/error guidance and missing compatibility repairs
if needed. Source and installed extension adapter 4.9.0 already implement native messaging. Local
read-only inventory finds Bitwarden desktop/proxy/native-host registration and the official enabled
extension's optional native permission. Actual grant/handshake/Touch ID remain unverified; do not
claim a missing bridge or successful unlock. Check optional permission persistence and the current
file-access loading policy against actual Bitwarden requirements. Keep human approval local to
the owning Mac and vault/native-host UI outside agent/relay tools. Current Bitwarden help and its
feature matrix take precedence over older contributing-page platform restrictions.

See planned-updates.md/browser.md for references and acceptance. No native host was launched,
vault unlocked, enrollment attempted, settings/grants changed or runtime modified/built. The
**do not build yet** hold remains active.

## October 21 — one-time project move checked; live project unchanged

Subsequent operator request authorizes a safe one-time move of the reported project and asks about
paired Macs. Read-only current inventory is one chat plus two browser tabs. No whole-project move
owner operation exists. In a synthetic in-memory check, changing only the catalog workspace sends
the unchanged chat to old General and leaves saved local/paired project roots on the old workspace.
This is a shortcut failure, not a reproduction of the earlier alleged update migration. No live
data was edited or moved, and no build was made. BF-76 records the feasibility finding and remains
the required supported reconciliation path; retain the user's specific one-time repair request.

## October 21 — New chat sizing queued; build held

Latest operator request adds BF-2026-10-21-77: tab-hosted New chat contents 30% wider, still able
to shrink for very small windows, and its message box 15% taller. Current card width cap is 820px;
queue 1,066px bounded by available pane width. Verify the editor's actual rendered +15% height
through both CSS and adaptive `mountChatComposer` sizing, retaining short-window reachability,
local/paired setup and draft/attachment state. See planned-updates.md and chat-rendering.md.
Documentation only: no runtime change, UI exercise, build/package or installation. Existing
**do not build yet** hold remains active.

## October 21 — project placement checked; whole-project move queued; build held

The operator reports a project in the wrong workspace and requests Move project carrying all
chats/tabs, with destination workspace defaults for new chats. BF-2026-10-21-75/76 records the
investigation and feature scope. Authenticated live owner metadata confirms the displayed saved
assignment. Both retained October 21 pre-install snapshots have the exact same project record;
its associated chat captured that workspace on October 20 and has no recorded move. No move by
the latest update is demonstrated; original creation/selection cause remains unconfirmed. The
installed project service matches source; 22 existing migration/placement tests pass in disposable
data. Private project/chat metadata and snapshot paths stay outside Git.

Queue one owner-service whole-project move with fresh revisions, durable reconciliation and
complete closed/archived/hidden/unloaded resource coverage across observing windows/clients.
Preserve existing chat configuration, sessions, context/approvals, drafts and live resources;
new chats reset to destination defaults, including retained setup's workspace-owned selections.
Protect both default-project invariants and dependent schedules. See planned-updates.md and
workspaces.md. No live project/chat/tab was changed, no runtime implementation was made, and no
build/package/install was run. The operator's **do not build yet** hold remains active.

## October 21 — next-build URL-bar popup intake; do not build yet

Latest operator request queues BF-2026-10-21-74: the URL-bar recent-history popup must keep the
webpage visible like the compact menus already fixed. Screenshot shows suggestions with a white
page backdrop. Source still sends an `address-recents-*` overlay token from
`public/features/browser/browser-recents.js`; `BrowserTabs.setOverlay` hides the native page. Queue the existing
owner-bound compact popup approach, preserving editing/keyboard/dismissal behavior and stale
window/tab/profile checks. See planned-updates.md for future acceptance. Documentation only:
no runtime changes, UI test, build, packaging or installation performed for this intake. The
operator explicitly says **do not build yet**; prior rollout authorization does not authorize
building this newly queued work.

## October 21 — both Macs/Linux/web rollout and retention complete

The operator now explicitly requests installing the new build on both Macs and Linux, plus web/iOS
if needed. This revokes the previous HC hold. After the old HC chat's approval review could not
read the newer authorization, the operator specifically selected the existing “Wait for Proteus
update” destination chat. That destination now owns HC installation; the older installer is idle.
Do not run concurrent installers or treat a dispatched request as installation acceptance.

Build Mac is installed/live UI verified at signed `4338f058a3f7+dirty.e9e22a05e82d` (281 files).
The installer stopped before replacement when read-only SQLite attempted sidecar access on clean
stopped databases. Resume reused the same verified cold snapshot/staged artifact; immutable reads
were used only with no WAL/SHM, and normal read-only queries used live sidecars. All 43 protected
files, 5,220 original events, 431 navigation entries, 1,337 navigation receipts and 2,679 protected
retry receipts verify. Exact monotonic touch/updated timestamps and same-existing-URL alias /
requestedURL metadata on restored browser records are audited privately; original URLs/titles/
visits/identities/selection remain. Copilot/Codex/Claude ready at 15/7/13 models; no turn submitted.
Both original main roots, App overview, workspace selection and original Workspaces view pass UI.
Two-generation retention is complete against e036 + e9e2; expired b37 data/app and exact duplicate
rollback/prior generated app are retired. Measured free-space increase is 623,808,512 bytes;
106,639,446,016 bytes were free immediately afterward. Reuse current snapshots on any retry.

Web release `20261021T170134Z`, build `e9e22a05e82d`, is deployed: 9,214 file hashes, nine served
assets including manifest and all fourteen endpoints pass. 83 local PHP tests / 741 assertions
pass. Central recovery is verified/registered; ordinary isolated restore failed, existing explicit
capture-state verification passed and activation records that mode. Schema/runtime configuration/
nutrition are preserved. Production sign-in UI renders; authenticated palette interaction remains
unverified in the current signed-out browser. Detailed logs/retention evidence stays in its private
deployment workspace. No website credentials or grants changed.

Physical iPhone and iPad are directly inventoried at 0.2.27 / 2610.20.6 with their existing app ID;
no newer native changes are needed, so no redundant install/backup occurs. Linux candidate
`linux.efadefd11f92` is now installed/live-verified and matches the frozen 281 runtime inputs.
Package recovery/header/palette/windows, terminal/restart and update/rollback checks pass. Live
Codex continuation and second normal restart pass, preserving chats/native sessions/configuration/
tabs/drafts/history/receipts. Two already-expired cookies and one newer payload/timestamp update
with unchanged protection flags are audited; no unexpired cookie key is lost. The isolated secure-
profile restart check lacks a keyring and remains qualified, without changing real keyring/grants.
Linux recovery rotation is complete: two verified full generations remain, with one older full
generation and superseded archive retired. Measured free-space change was zero. The accepted
Linux source/report is published on `linux/release-0.2.27-e86a11f` at `3a9a5cf`.
Linux fingerprint is `efadefd11f9254c7468a5ca561e045064bfb7a0069a22f30f1921e2849ddcbc9`, source
import `262359ecb6d001ddd6d6edf413dd5865062dc363`; all 844 runtime/static checks pass. The final
receipt index is pinned privately. Overall preparation-to-completion free-space change was
−81,768,448 bytes; stage-to-completion change was +720,273,408 bytes. These are broader accounting
windows than the zero measured retention operation. Relay stays disabled; native Wayland control
remains unverified. No unrelated security/grant changes are made.
After the operator directly approved installation in the selected HC chat, exact signed e9e2 is
installed and live UI verified there. All 281 runtime hashes, 328 chats, 100 saved views, 1,190
protected retry receipts and all three databases pass acceptance. Copilot/Codex/Claude are ready,
relay is online, and exactly one owner runs with no update job/barrier or replayed turns/messages.
The same original cold snapshot was reused. Old persistent download-list metadata is intentionally
retired by the session-only download feature; original records remain in recovery. One listed old
Firefox installer is absent without a pre-update file inventory establishing when it disappeared;
the retirement code deletes only metadata. These limits are pinned in private acceptance receipts.
After direct operator approval of the reviewed retention plan in “Wait for Proteus update”, HC
cleanup is complete across all discovered roots. Exactly two byte/database-verified full recovery
generations remain (5fc3 + e9e2), one recovery app each. The 33 retired oldest/redundant items total
6,386,904,442 listed logical bytes; measured actual free space rose 3,156,262,912 bytes, from
446,151,114,752 to 449,307,377,664. Live data was untouched, no new installation/full backup was
created for cleanup, and frozen signed/corresponding source archives remain verified. Installed
runtime validation accepts the two-generation policy. Final live checks still show one owner,
all three providers ready and relay online; the live inventory now contains 331 chats, retaining
the original 328 accepted at installation. Prior review blocks are resolved by direct approval.

## October 21 — renderer crash recovery signed and preview verified

Latest operator asks for a desktop fix before the broad rollout: 0.2.26 on HC reportedly kept
host/scheduler and embedded pages alive after an October 21 1:35 a.m. MDT renderer SIGTRAP;
View Reload did not restore the black window. Original trigger remains unknown. HC is still held.

Source adds per-window RendererRecovery with deferred three-attempt backoff, app-ready generation
ack, 30-second deadlines, one-minute stable reset and a local script-free recovery page with native
View → Reload Window retry. Host/scheduler/turns are never restarted; window-local pending UI
waiters reject without replay. Native pages/form state survive, recovery skips background unload,
stale shell overlays/overview flags clear, and unavailable-window Close/Quit uses durable state.
Brand is centered in the 74–212px fixed gap without moving the first tab or following sidebar size.

Signed normal and isolated preview are `4338f058a3f7+dirty.e9e22a05e82d`, fingerprint
`e9e22a05e82d71d911c4ef719022232b468058deff9569509ed06ccb5122fd1e`, 281 runtime files.
All 844 runtime cases and static/diff checks pass. Source and exact signed actual Electron tests
terminate real renderers with main-browser and Team Tools windows open, verify the same host and
actual scheduler polls, native page IDs/processes/form markers, separate tabs/drafts/reading
positions and pending approval, exercise bounded fallback/untrusted-bridge rejection/native-menu
retry, and finish exactly the original two synthetic turns once without interruption. No real
provider is called. Exact signed header/centering/Enter UI passes; source insertion and ordinary
two-window Quit/restore checks pass. Restored inventories seed insertion tracking so the saved
selected tab remains visible instead of scrolling to the last restored tab.

Final preview is open, visibly centered, with original selection restored and all nine histories /
thirteen protected files matching fresh pre-restart hashes. Exact signed candidate and source are
frozen privately for rollout. The installed local normal app remains e036; HC remains held and
untouched. No production/device installation or full live backup was performed for this build/test
follow-up. Mobile/web changes are not needed for this desktop correction. Preview retention and
measured cleanup are recorded in the current release ledger; older statuses below are historical.

## October 21 — final selection/navigation follow-up installed and preview open

Signed normal and isolated preview `4338f058a3f7+dirty.e03601640bf2`, fingerprint
`e03601640bf22f43f9300ab0ce91168840cd5d881a67c9d50085b31a46fdeda0`, 279 runtime files,
are accepted. The normal app is installed locally; original two main workspace roots, App overview,
selection switching and original selection restoration are visibly verified. All 43 protected
configuration/chat files and original 5,212 events, 431 navigation entries and 1,337 navigation
receipts survive. Initial acceptance verified all 2,459 protected retry receipts; later verification
retains all 2,447 still-protected records and audits twelve completed records naturally passing the
unchanged 24-hour expiry. One exact timestamp-only restored-browser touch is privately pinned.
Copilot/Codex/Claude are available with 15/7/13 models. No provider turn was sent.

The corrected demo is open with all nine chats and thirteen protected files preserved. Actual
browser ↔ workspace switching works; standalone browser/Home pages have no secondary fallback row.
Real scoped rows retain their own overview/+. Both rows use compact matching controls and 40-pixel
tabs under the 52-pixel title strip. All 840 runtime cases/static/diff checks and exact signed header,
selected-text, real link/background/chat/project/Team reveal, notification/log, extension activation/
rapid switching and shared Team/window restore suites pass. Source/full companion hashes remain
frozen privately. Earlier pending b37/d5b/native4 entries below are historical.

Native 2610.20.6 is installed and launch verified on phone/tablet with 73/215 protected files
preserved. Keep native generations 4 and 6. Web palette local config/save/reload/isolation/revision
and Vite build pass, but website deployment remains separate. Work Mac remains explicitly held with
no automatic resume. Physical gesture/autofill, Mac Apple helper and deferred native-Mac/system-
extension investigations are not claimed complete. See the current release ledger for retention.

Recovery rotation is complete: desktop retains b37 + e036 generations, phone/tablet each retain
2610.20.4 + 2610.20.6, and generated previews retain e036 + d5b. Exact rollback apps and cold
hashes verify; older payloads/duplicate candidates are retired, compact receipts and held HC packet
remain. Measured cleanup free-space changes: desktop +1,270,820,864, previews +1,850,736,640 and
mobile +106,110,976 bytes, totaling +3,227,668,480 bytes (3.01 GiB). Final all-root inventory is
private, with 109,574,701,056 bytes free at that measurement.

## October 21 — tab-selection repair and final local follow-up active

Latest operator clarification: top-level pages need no project/workspace/Team lower controls.
Remove the synthetic fallback label row; retain actual scoped rows and the top App overview/+.
Reproduced ignored top-tab clicks while content text was selected. Real background creation also
exposed extension host-bookkeeping echoes replaying stale selection requests; suppress only host
reflection, preserving actual chrome.tabs activation. Source header/selected-text, rapid extension
activation/switching, every-path reveal and shared Team/window restoration UI checks pass.
All 840 runtime cases and static checks pass. Corrected normal/preview packaging is in progress;
do not treat the d5b preview or current installed b37 as containing these final corrections.

Native 2610.20.6 is installed and launch verified on both physical devices, preserving all 73
phone and 215 tablet protected files before launch. It includes iPad App overview, insertion reveal,
mirrored redirect/SPA history protection and compact phone footer. Focused native history and actual
phone footer UI checks pass; broad native profile/speech timeouts remain qualified. Retention now
keeps exactly device generations 4 and 6, retiring obsolete full/duplicate payloads; measured free
space change +106,110,976 bytes. No new native build is required for desktop selection chrome.

Web Engine Room Colors now saves account-scoped browser-local versioned JSON, restores on startup
and observes other web tabs without writing connected-host settings. Unit/isolation/revision tests,
actual save/reload UI and Vite build pass; website deployment remains separate from local/mobile.
Work Mac remains explicitly held, with no automatic install/resume. Unknown system-extension and
native Mac wrapper investigations remain deferred. Mac Apple helper fill/save remains unverified.

## October 20 late follow-up — navigation installed; notification/sync/reveal work active

Latest user requests: restore the separate top app-navigation overview left of +; move browser
load/history-conflict notices out of the page into the notification system; investigate a conflict
after accessing a shared tab from iPad; reveal the complete newly inserted tab in either strip for
every creation path (links/chat/tool actions as well as +), without changing focus for a background
open. Work Mac remains explicitly held with its important chats untouched.

Signed normal `4338f058a3f7+dirty.b37dad945b24` is now installed locally and live UI verified.
The initial helper launch timed out; independent acceptance resumed against the same cold snapshot
without another replacement/restore. All original configuration, tabs/history/navigation/receipts
survive, with two exact monotonic touch-time updates and one existing event's update timestamp
audited (all URL/title/visit/identity content unchanged). All 1,334 protected retry receipts verify.
Desktop retains the 7d78 and b37 recovery generations; final rotation measured +24,887,296 bytes.
Source and exact signed two-window/header/main-vs-content overview/project overview checks pass;
the mirrored Team unload check now waits for its asynchronous surface mount to complete first.
All 838 runtime/static/diff checks pass at b37. The b37 isolated preview is built but not reopened;
the retained live preview is still the previous CSP package, now on the user's selected chat view.

iPhone/iPad still run 2610.20.4. Signed 2610.20.5 contains iPad's independent top app overview,
passes actual iPad root-only overview/browser switching and iPhone content/pinch regression, and
is staged only. A fresh iPad capture under physical-2610205 retains exact 2610.20.4 plus 215 files;
it has not been installed and may be reused if still current. Consolidate the newer fixes before
another mobile installation; avoid duplicate full captures on a retry.

Current source additionally reveals newly inserted tabs at main/child/Team strip boundaries and
fixes a native mirrored-load bug: redirect and repeated finish/KVO callbacks no longer consume the
mirror guard after one observation and publish device-local navigation to the owner. Explicit URL,
link/form/history actions release the guard. The extended native forward-history/redirect-chain/
explicit-navigation regression passes. The exact operator cross-device sequence remains separate.
Notification-system implementation and scroll UI acceptance/build/install remain outstanding.
See BF-68/69 and the release ledger; do not mistake the earlier completed 7d78 ledger for completion
of this newer scope. No system extension was installed; its investigation remains deferred.

## October 20 — 0.2.27 installed locally and on mobile; HC held

The operator explicitly authorizes building and installing the accumulated accepted design and
browser fixes, with chat disruptions approved. This supersedes the earlier "next release only,
do not touch installed instance" hold for this release. Current targets are this Mac and physical
iPhone/iPad; remote HC/Linux/website remain separate from this follow-up.

Permanent actual-app Engine Room Colors, saved portable palettes, download KB/s and certificate
observer fixes are in source. Unified chrome/shared Team/window manager now enable in normal desktop
builds while synthetic preview isolation remains. Corrected signed desktop
`4338f058a3f7+dirty.7d78ff0ece36` (278 runtime files) is installed, UI-verified and twice launched.
All original history rows and 709 protected retry receipts survive, and all three provider catalogs
are available. All 838 runtime cases, static/diff checks and exact-package palette/TLS/window/
downloads/media/sharing/scale/background/navigation/package checks pass. The corrected separate
preview is open at Engine Room → Colors with all nine histories and four configuration records
preserved. Keep corrected and immediately preceding palette previews.

Paid iPhone/iPad 0.2.27 / 2610.20.4 are installed in place and launch/process verified; all 74 phone
and 214 tablet current protected files match before-launch hashes. Native fixes selected browser
content, underlines, workspace gaps/divider, plain Engine Room navigation and automatic workspace/
project expansion with full row touch targets. Phone/tablet expansion and palette UI, restored
iPad browser switching and earlier pinch/Team/label checks pass in simulators. A broader native
run passed 137 cases but timed out in existing system-speech audio progress; no full-suite green or
physical gesture/autofill claim. Device main navigation remains independent, with no window manager.

The latest operator instruction explicitly holds Work Mac while its important chat runs. Its existing
update chat confirms 0.2.26 and both chats remain untouched; the exact corrected packet is staged
only and must not resume automatically. Native Mac wrapper/security confirmation remains deferred.
The unidentified system-extension prompt investigation is explicitly deferred; no extension was
approved or installed by this update. Mac Apple Passwords helper fill/save is still unverified.
Two verified full recovery generations remain per updated installation/device. See the
[release ledger](2026-10-20-palette-release.md) for acceptance, retention and limitations.

## October 20 — browser controls preview open; tab repair deferred to next release

Current isolated preview is open from `dist/design-preview-browser-controls-final`:
`4338f058a3f7+dirty.7d66eb68c37e`, source fingerprint
`7d66eb68c37ef0ffc44707c17c00c1ea03623b8b743c5010afc4a27dfa2f4d13`, 273 runtime files.
All 834 runtime cases/static/diff checks pass. Exact-package real media, explicit sharing/consent,
window-private downloads/pause/resume/restart/nonblanking popup/restart, background screenshot/input/MCP
and root-domain scale/menu acceptance pass. Source Team Find/redirect/draft/mount and wrong-tab
navigation tests pass. The retained preview is reopened with all nine protected histories and
permission/service/context files plus project/source semantics matching private before/after hashes.
The palette draft has independent color pickers and surface lightness/saturation controls; its
288px content fits a 320px viewport. It does not silently change installed colors.

A separate minimal repair starts from exact installed `e350395` runtime (254/254 initial hashes
match). Its signed candidate is `e350395cd6a8+dirty.8e65f01f2fa7`, source fingerprint
`8e65f01f2fa7270705785526dedfed2dd6c414b1f6c2f49f894e5752d9bc13b4`, tree hash
`1e7e46b70425b72aecdb9bdd3fed0c682291691ceb7f9c3fb3b4b501b19ae0a5`.
All 817 baseline cases/static checks and exact signed race/Team/native Find UI checks pass;
full signature and current source hashes verify. The installed-code test reproduces a delayed
navigation reply overwriting another selected tab; corrected source/package pass that same test.
The precise operator flashing/reload sequence is not fully reproduced by that test.

The operator explicitly deferred the installed-Mac repair to the next release and said not to
touch the current Proteus instance. No production app/data/setting/grant was changed or stopped.
The fixes/tests are in this next-release checkout. The separate reproduction worktree is
archived recoverably; its generated app is retired and corresponding source/acceptance evidence
is retained privately. Do not interpret the candidate verification above as permission to install.
No live-data backup was taken. The existing two production recovery generations remain unchanged.

Final acceptance also exercises a real native Close and saved-window Restore with the same window
ID: its old download metadata is absent and fresh downloads work. Retire pending linked-file
download grants for a closed window and reset the download lifetime when that ID is reopened.
All 834 final runtime/static/diff checks and four final exact-package suites (controls/media/downloads/
sharing + restored downloads, background direct/MCP, full window/header/Team sessions, domain scale)
pass. Retained preview histories/configuration still match all private before-receipt hashes.
Keep Final + Continuity; both Followup and the intermediate Browser Controls build are retired,
with measured free-space increases of 631,861,248 and 631,361,536 bytes for those cleanup steps. HC/native/mobile remain unchanged.
Mac Apple credential fill and account-specific YouTube acceptance remain separate.

## October 20 — continuity and Apple popup preview accepted/open

Current isolated preview is `4338f058a3f7+dirty.e9367e201c68` from `dist/design-preview-continuity`;
all 267 runtime files and frozen build inputs match source/bundle. All 831 runtime/static/diff checks
and ten focused exact-package UI suites pass. Includes direct adjacent unified tabs, compact menus,
window-private tab-hosted New chat drafts/local+paired conversion, stale-ack protection, root-domain
page scale, fresh-pinch gating, lighter greens/URL casing, and whole-turn background browser leases.
Actual hidden screenshot pixels and direct/coordinate/Playwright MCP controls work while another
project stays selected; BF-48’s original operator failure remains unreproduced.

Apple’s official extension has setup/open controls and a readable compact popup without duplicate
content title/fading controls; disable/remove/reload closes only its owned profile popups. Mac
pairing/fill/save is unverified: Apple’s helper is killed with a code-signature error even on an
empty-input launch outside Electron, although on-disk signature verification passes. Do not bypass
OS protection or promise that Proteus re-signing fixes it. Native AutoFill settings open/return UI
passes on separate phone/pad simulator identities; both standard simulator previews are updated.
Physical credential flows remain separate. No real credentials or provider turn is submitted.

The actual preview is gracefully reopened with all nine protected histories/status/approvals,
permission/service/context files and project/source-registration semantics matching private receipts;
existing browsing/selection is retained. Keep Continuity + Followup; retired the inactive Windows
generated bundle, measured free-space change +630,419,456 bytes. No live-data backup. Production/HC/
physical apps remain unchanged. See [acceptance details](desktop-preview.md).
The earlier Followup/initial preview entries below are historical.

## October 20 — final follow-up preview open

Isolated `4338f058a3f7+dirty.8e32907009d5` is exact-package accepted and open from
`dist/design-preview-followup`. It includes the fixed 56-pixel drag-brand header and matching
2-pixel underlines, Enter-to-create projects, working human robot pause/resume, live browser …
page-scale controls and distinct leading source-kind icons. All 823 runtime/static/diff checks
and five exact-package UI suites pass. Acceptance also repaired the missing native notification
for shared URL/history updates to an unloaded Team view; the stronger test verifies no extra
website fetch. Nine retained chat/session/history/approval records plus permission/service/context
files and project/source-registration semantics match their private before-receipt. Authentication
remains available; no model turn was sent. Followup and prior Windows bundles remain; Controls was
retired under the two-generation policy (measured free-space change 0 bytes).

The browser/chat control dropout report BF-2026-10-20-48 remains unreproduced and queued for the
normal build. Actual paired-host Enter creation, physical HC/mobile and native drag/fullscreen
acceptance remain separate. Production is unchanged. See [current preview receipt](desktop-preview.md).
The previous initial-preview entries below are historical for this follow-up scope.

## October 20 — initial explorable preview ready

Final isolated desktop `4338f058a3f7+dirty.2201b8f29af0` is packaged, exact-package accepted and
open. Engine Room → Windows exposes the new named/closed/previous layouts. All 821 runtime tests,
static/diff checks, baseline two-window/Quit restoration and current package shared-Team/early
Enter/geometry/reading-position recovery pass. Native 137 units and three iPad UI scenarios pass;
the separate iPad simulator preview is built/open with a synthetic owner. Nine retained desktop
chat histories/status/approvals and existing permission/service/context files remain exact; no model
turn was sent. The old October 18 package script has an obsolete computer-label assertion; do not
claim it passed. See [current preview receipt](desktop-preview.md). Native drag/fullscreen and
physical HC/mobile acceptance remain separate. New Windows and prior Controls bundles remain;
the older generated preview was retired under the two-generation policy. Production is unchanged.

## October 20 — functional window preview authorized

The operator now authorizes the isolated Proteus Design Preview for BF-2026-10-20-39–45.
The previous chat-only/build-hold wording below is historical for this scope. Runtime source
includes shared Team identity/scope repair, Engine Room → Windows and the accepted 64-pixel
integrated header. Overview is now universal at the right of the secondary strip, removed from
the URL bar/top strip; native controls, a 20-pixel upper drag margin and one centered brand remain.
All 821 runtime cases/static checks and disposable Electron shared Team/session acceptance pass.
Native iPad source also addresses pinch/labels/row sizing/Team layout/projection; follow current
validation in [window management](window-management.md). Build/open the separate preview bundle,
preserving its existing data/auth and pending approvals. This is not authorization to replace
production apps, update HC or claim physical iPad acceptance.

## October 20 — next-release multiwindow correction and header design intake

BF-2026-10-20-39–41 records secondary-window Team Tools duplicates/wrong selection, shared owner
content across windows with independent top-level navigation/selection, and Engine Room named
closed/previous window sessions. The last item supersedes explicit-close-forgets restoration.
Source confirms isolated secondary Team scopes and deliberate closed-window forgetting; the exact
duplicate/click sequence and lost-window recovery remain unverified. The operator selects Unified
strip with current top-level ×, underline selection and dividers, preserving the darker background.
Its latest preview adds a matching thin top tab border, retains the current overlapping rectangles
overview button, keeps overview/+ at the right of each strip and joins the sidebar directly to the
title bar beside secondary navigation. Overview and Engine Room window management stay distinct.
The revised chat draft precedes the Proteus demo. BF-42–44 additionally queues reported iOS
regressions: iPad chat pinch-to-overview, labels collapsing to a letter/ellipsis, and missing or
inaccessible Team information/lists with a squished link editor. No data deletion is established;
preserve current accounts/lists/Standup and reproduce before diagnosing. Subsequent iPad landscape
screenshots show Home version 0.2.26 (2610.20.1), H/S/C heading truncation, empty-looking Team/Standup
information, 0 people and a clipped account/control region with a visible reorder-validation error.
The exact error text matches remote `tabs.mutate` projection, but its payload/cause and connection
to missing lists are unverified. Static images do not establish the reported pinch failure.
Relevant generic observations are recorded under BF-42–44; private screenshots stay outside Git.
BF-45 adds the visibly taller Team secondary strip: source uses 46-point Team labels versus
content/padding main-tab sizing. Check compact height/alignment across all secondary scopes;
exact rendered measurements, runtime correction and physical acceptance remain pending.
Documentation/preview only; no runtime fix, build,
install or live-data repair. Start with [window management](window-management.md) for the current
contract and acceptance; keep the completed 0.2.26 rollout evidence below separate.

## October 20 — Linux follow-up installed and live-verified

Exact `e350395` / `linux.8e2611e6ef29` is installed after the operator closed its blocking terminal.
817 runtime/static checks, exact-package isolated X11/PTY/early typing and independent helper
update/rollback acceptance pass. Actual renderer and second normal launch restore protected
state; a manual no-tools continuation preserves the existing native Codex session and prior events.
Configuration/history/receipts/cookies and ended-terminal history are retained with no replay.
Two verified full recovery generations remain. Native Wayland control stays unverified and
existing remote access stays disabled. Mac/web/iOS installations are untouched by this Linux
update. See [exact acceptance and limitations](2026-10-19-linux-followup-e350395.md).

## October 20 — latest signed follow-up installed and accepted


All 817 runtime checks and static checks pass. The operator subsequently adds native strip spacing/dividers, independent plain headings/sidebar
buttons, compact phone footer, reliable hide/reveal, ordered address swipes, browser performance
and matching sidebar backgrounds. See BF-2026-10-20-32–38 and the release ledger. Native 136 units,
phone labels/ordered swipes/footer/scroll recovery, iPad strip spacing and simulator scrolling
CPU/memory measurements pass. Physical smoothness is not inferred from simulator metrics.
Final signed desktop `e350395cd6a8+src.5fc302d30ae5` passes package/signature/provider-byte checks,
native early typing and actual Codex same-session continuation after both successful update and
forced compatible rollback. The helper readiness IPC is detached. Personal is installed, twice
launched and live-verified with all three providers; original history rows and current owner
receipts survive, and the complete current navigation database is exact across the second restart.
Paid iPhone/iPad 2610.20.1 are installed and launched, with 81/86 protected files hash-verified and
two verified full recovery generations per device. HC's same exact packet is installed, twice
launched and live-verified with immediate URL/Enter/first-character input, all providers, native
Find/scroll stability and preserved chats/views/history/receipts. Linux's exact tested follow-up
is installed and independently accepted above. The native Mac security confirmation and further
native follow-up remain explicitly deferred. The intermediate 64a777 package was never installed and its redundant payloads are retired.

## October 20 — corrected 0.2.26 installed; remaining rollout gates

Use the [current target table and acceptance ledger](2026-10-19-next-release.md), rather than the
historical intake holds below. Corrected signed desktop `359c75fc3217+src.bf58ce118fbd` passes
815 runtime cases, static checks, exact package/native focus and actual signed helper update plus
forced rollback, each resuming the same original real Codex session once with complete history
and operation receipts. Personal installation, second restart, original X selection/login form
with Ghostery enabled, all three provider choices/readiness and relay are live-verified. Recovery
is two verified full generations; the updater's all-root inventory is initialized. Protected data
is retained; only bounded website-title/Chat-placeholder hydration differs from the original snapshot.

Paid phone/tablet 0.2.26 /2610.19.1 are installed and launched with 69/72 protected files exact;
two verified full generations remain per physical device. Native 135-unit/simulator acceptance
is separate from unavailable automated physical gestures. Native Mac is installed but its security
confirmation holds visible launch; the operator explicitly deferred approving it until later.

Website 0.2.26 is deployed with 9,214 file hashes, ordinary restore, 14 endpoints and an existing
authenticated session verified. The operator explicitly approved the separate public desktop OAuth
client: provisioning and desktop/mobile discovery verification now pass, with existing mobile and
account grants preserved. The two approved obsolete encrypted transports freed 469,741,568 bytes.
HC's exact corrected artifact is installed and twice launched, with original chats/history/receipts,
all three providers, native Find and stable document scrolling verified. An early first-key race
reported there is fixed in source: 816 runtime tests and delayed-creation/native early URL+Enter
acceptance pass; freeze and verify its final signed desktop artifact before another code-only update.
Reuse the verified recovery generations. Linux main `9114970` is now installed as
`linux.34d37e887ee5`, independently verified with real synthetic Codex, restored UI, second
restart and preserved history/receipts. Two verified recovery generations and the helper
inventory are initialized. Native Wayland control remains unavailable and existing remote
access stays disabled. See [Linux acceptance](2026-10-19-linux-026-install.md). Its installed
checkpoint predates the early-input/color/IPC follow-up; coordinate its next update through the
authorized Linux chat. Widevine stays shelved.
Private receipts stay outside Git.

## October 19 — Combined release implementation and installation authorized

The operator explicitly lifts this chat's build hold: implement its queued changes, audit other
preview-only restrictions, incorporate the accepted native navigation/composer design and tab
overview parity, then build/install on all existing devices. See the live
[release checklist](2026-10-19-next-release.md). The queue-only statuses below are historical intake,
not a current implementation hold. Preserve unrelated active work and current installation data;
follow exact-artifact signing/transfer and two-generation recovery rules.

## October 19 — Next release collected in this chat — original intake

BF-2026-10-19-29 adds the Work Mac New Chat provider-list report. Source and isolated fixtures using
checkout/installed Personal code reproduce Codex/rehearsal only even when all three providers are
available: the shared project UI's `previewEnabled()` triggers leftover preview-only pruning and
forces Codex. Separate project UI from isolated execution policy; restore production provider choices
from the destination owner's real catalogs while preserving defaults/drafts and truthful errors.
HC live state/execution remains uninspected; no provider reset, runtime edit, build or installation.
See [providers](providers.md) and [planned updates](planned-updates.md).

BF-2026-10-19-27 records live X login diagnosis in installed 0.2.25: a stack overflow repeatedly
enters an anonymous function proxy matching cached Ghostery scriptlet code. With operator approval,
pause only x.com and reload: entry form loads without the recursion. Resume and reload: the same
recursion returns. Protection is restored; no credentials submitted, cookies cleared, filters
updated, app restarted or runtime source changed. Precise injection repair and full account login
remain unverified. Existing Ghostery toolbar menu has per-origin/profile Pause/Resume protection.
BF-28 records Page-menu Developer tools doing nothing while right-click Inspect Element works.
Detached DevTools is intended; the disconnected-control guard after an awaited popup is only a
source candidate. Queue both repairs/regressions and preserve the build hold. See [browser](browser.md).

BF-2026-10-19-23/24/25 add three P1s from the operator-supplied installed-0.2.25 failure report:
empty relocated navigation loses its owner revision and conflicts; empty-history resolution loops;
a background conflict globally hides browsers and drops newer selection/bounds. Preserve pending
intent/receipts, full history and optimistic concurrency; scope conflict UI and reconcile the latest
surface. Reported installed-module reproductions are not rerun/verified by this intake. Personal
regressions/UI/exact-signed-package preparation are future acceptance under the build hold; do not
interrupt active HC work, repair live history or install an unapproved artifact. BF-26 records black
rectangles behind UI text separately, with no proven causal link. Original report delivery was
unconfirmed; this records it here without outbound messaging. See [planned updates](planned-updates.md).

BF-2026-10-19-17 queues workspace-header/project-option hierarchy in tab destination pickers,
including each real default project, replacing the ambiguous flat project-name list. Keep other
supported destination groups and stable/revision-checked project targets; no source/UI build yet.
BF-2026-10-19-18 queues Tabs-page multi-select: Command-click or Select exposes a checkbox column;
place Select/Hide/Move/Close on the top right after Workspace configuration. Bulk Move uses BF-17;
preserve typed lifetimes, stable selection and per-item conflict/failure/retry reporting. Queue only.
BF-2026-10-19-19 queues retaining each document's reading position across tab switches, document
refresh, renderer/web-page reload and app restart, including a still-selected document. Source
inspection finds outgoing capture but no local Markdown restore call and only in-memory position
storage. Queue durable per-document/viewer metadata, delayed-layout-safe restore and independent
positions; live/persistence acceptance remains pending. Coordinate with BF-2026-10-15-01/02 source
refresh and BF-11 window restoration without making the single-window fix depend on multiwindow.
BF-2026-10-19-20 queues replacing desktop/web browser Page/More menu slashes with the reference's
thin outlined circle and three horizontal dots, consistent with iOS. Keep actions, placement and
accessibility; BF-10's overview icon remains separate. No implementation, native change or build.
BF-2026-10-19-21 selects the supervised helper-and-handoff approach: fresh runtime/source identity,
an independent helper/verifier and a durable checkpoint that resumes the original updating chat
after exact-artifact installation and verified restart. Current quit aborts turns; the scheduler
worker is not independent. Use a final dispatch/idle barrier, deduplicated continuation receipts,
unchanged permissions and bounded data-compatible recovery under the two-generation policy.
Engine Room Updates and a persistent in-chat card expose real stage/blocker/health/resume status.
See [desktop updates](desktop-updates.md). Design only; no helper, runtime change, build or restart.
The same chat must resume automatically after both healthy restart and successful compatible
rollback without Continue. Keep handoff/delivery claims outside restored data, test the older
recovery build/adapter, automatically recover temporary provider outages and avoid repeated effects
or failed-build reinstall loops. Ordinary unrelated crash recovery remains unchanged.
BF-2026-10-19-22 now selects Cua Driver primary and Peekaboo backup on Mac, superseding the earlier
unselected shortlist. Include the Linux branch in Cua integration/validation, gate other platform
capabilities and keep Peekaboo's community ports out of baseline fallback. Add required compact
tool-purpose/order guidance, lazy catalog/backend startup and idle cleanup under one host arbiter;
keep the existing chat/provider as planner. Switch through fresh same-target observations and
reconcile uncertain effects instead of repeating an action or bypassing permission. Existing browser
list/call wrappers are a pattern, not desktop implementation. Providers differ in schema/reconnect
behavior; unloading a process cannot erase prior model context. Add Engine Room primary/backup,
permission/setup/Test/Stop/resource state. Cursor visibility and universal app/platform behavior
need acceptance. No packages, OS grants, runtime implementation, desktop actions or build yet.

The operator requests future updates/fixes in this chat for the next release and explicitly says
not to build yet. BF-2026-10-19-04 queues moving Inspect Element from the top to the bottom of the
browser right-click link menu. Source ordering is confirmed; implementation and desktop UI
acceptance remain pending. BF-2026-10-19-05 investigates Work Mac's Slack `ERR_ABORTED (-3)` alert
despite a usable page. An unchanged-source, isolated Electron rehearsal reproduces the same false
failure after a page-initiated document replacement; HTTP redirect and same-document controls
stay clear. The promise catch bypasses the event handler's abort filter and can retain a stale
tab error after successful replacement. HC's exact live event sequence remains unverified.
BF-2026-10-19-06 queues retaining workspace/project folder expansion while visiting Engine Room
or other sidebar features, so an exposed project browser tab stays directly clickable. Keep
selection separate from expansion and retain manual collapse controls and the same browser tab.
BF-06's follow-up makes a sidebar workspace/project-name click navigate to its page **and expand**
that branch (never toggle it closed), retaining all other workspace/project and nested/paging state. Switching to other
features must still preserve expansion; chevrons/Collapse all remain explicit manual controls.
BF-2026-10-19-07 confirms the startup/renderer-refresh `desktopPreview` null-state toast:
profiles can arrive before initial application state and call `renderTabs()` with null data.
The exact error/stack reproduces in isolated Electron; state-first control has no matching error
and both eventually reach Home. Queue readiness-safe rendering and preserve early profile data.
BF-2026-10-19-08 clarifies overview scope: all projects in the current workspace, current project
first then others alphabetically by name. Each contributes its unhidden tabs in navigation order;
the reported current project has one chat and three browsers, four cards in that section rather
than a global cap. Inactive projects remain included; hidden entries and fixed navigation-page
cards do not. Synthetic fixtures reproduce duplicate General section identities and legacy
descendant visibility gaps. BF-09 reproduces the first-30-global-descriptors capture limit skipping
loaded browsers behind sleeping tabs. BF-09 now queues cached browser **and chat** thumbnails:
update soon after interaction and periodically while viewed, persist the last good image through
unload/restart, and open overview immediately from cache with type icons as fallback. Do not wake
sleeping pages for capture; cached images do not reveal hidden entries. Live inventory/image causes remain
separate from synthetic source evidence. These fixes are queued; no runtime source change,
build or installation occurred in this intake. BF-2026-10-19-10 adds the delegated desktop/web
overview icon follow-up: two overlapping rounded rectangles with a thin outline, matching the
reviewed reference. Replace overview grid glyphs consistently without changing behavior. Native
iPhone/iPad work stays owned by its existing chat; no iOS files or app builds in this intake.
BF-2026-10-19-11 queues multiple desktop windows: Command+N creates a window, Command+T creates
a tab in the focused window. Individual Close discards that window's restore placement; app Quit
restores all still-open windows with geometry, selected items and reading positions. Preserve one
host/runner and correct per-window resource/IPC ownership. BF-12 queues direct + new-tab pages
with current option blocks across the top on desktop and iPhone/iPad, matching existing web
surfaces. Combine page address/history filtering, focus that field, and use the URL-bar angled
arrow/Enter to open typed input. Existing search/link/history actions and scope/profile rules
remain. BF-2026-10-19-13 records disabled additional-profile guidance and a synthetic saved-account
loading gap with Life off. The operator clarifies Life/Team already work: do not assume unsigned
state or ask for sign-in again; investigate current profile API versus stale mounted control state.
BF-14 queues preferred in-app/system auth browser and return to the originating app/window.
Source forces system browser and shares the mobile-labelled OAuth client/callback scheme; an
iPad consent label is not proof of actual wrong-bundle callback delivery. Preserve working sessions.
BF-15 records Widevine feasibility: a native CDM-capable Electron runtime such as CastLabs ECS
needs compatibility/CDM/production-signing/playback validation; no Web Store extension supplies it.
No live account, OS protocol registration, vendor setup or runtime was changed. No native source
or preview changes are authorized by this intake. BF-2026-10-19-16 queues dragging workspace
cards on the Workspaces collection to set one persistent same-owner manual order shared with
the sidebar. Preserve selection, expansion/paging, defaults and resource identity; do not reorder
other owners or alter BF-08's project overview ordering. No drag implementation/build yet. See
[planned updates](planned-updates.md).

## October 19 — 0.2.25 installed and live-verified on both desktops

The operator approved installing the frozen signed 0.2.25 artifact on both Macs. Personal now runs
build ec8b213d382e+dirty.8dbb06075488 with the same signing identity and all 240 runtime/source
hashes verified. A second graceful restart restores the original selection and preserves 25 chats,
136 saved views, all original content descriptors, seven project defaults, settings/permissions,
profile definitions, original browser history and 28 protected retry receipts. Provider catalogs
are ready and the relay is online. Read-only cookie review distinguishes two naturally expired
cookies and the selected website refreshing its own tokens/icon from a profile reset.

Live Personal acceptance passes the page menu, actual connection certificate, current-site data
filtering and removal of only disposable cookie/local-storage fixtures. Find retains match 3 of
40 and manual scroll for 16.252 seconds while polling continues; Next/Previous work. An unloaded
link makes no request. Test tabs are closed and original navigation restored. The overview contains
only the current workspace; a legacy workspace-root group repeats the current project's caption.
Queue that minor naming correction separately; do not mutate/re-sign the installed artifact.

HC now runs the same exact artifact after local direct approval to stop the blocking turn.
Its second restart and final preservation pass for 267 current chat records, 89 saved views,
46 browser descriptors, original histories, profile definitions, settings/approvals and 50 protected
retry receipts. Inactive browsers restore sleeping while the original chat remains selected.
The authorized chat cancellation preserves earlier events and its completed turn; the exact
reviewed run-file change is pinned privately. No production records were manually rewritten.
All three providers and the relay are ready, with complete local/Personal peer indexes. HC live
Find retains match 2 of 40 and manual scroll for 31 seconds; explicit input/Next, reload,
navigation and close pass. Page-menu filtering and the 18-tab main overview pass. Destructive
site clearing and workspace reordering were not repeated on real user data.

Both Macs retain two verified full recovery generations and one previous app/source per generation.
Personal retirement recorded free-space gains of 57,851,904 and 251,273,216 bytes; HC cleanup freed
1,866,870,784 bytes. HC's bounded idle whole-process RSS was 1,087,815,680–1,117,863,936 bytes with
native browser pages sleeping; this is an observed idle sample, not a peak-memory promise.
The coordinator read HC's completed local receipt; no outbound report message was required.
Keep detailed receipts private and preserve the independent native simulator previews and reusable
desktop preview setup. The original forwarded-stop review failure remains recorded; subsequent
direct user approval in the destination resolved it.

Exact signed acceptance passed 756 runtime cases, nine focused cases, static checks, native site
data/profile isolation, overview/previews/order/close, working-chat spinner, native pinch, Find and
146-view restart. The private transfer is pinned in the [feature ledger](2026-10-19-site-controls.md).

## October 19 — native reply editor and indentation correction

The operator's latest design request supersedes the prior three-line editor minimum. Both native
preview editors start at one line, grow for explicit newlines and scroll wrapped/overflow text;
the composer card reserves space for controls/attachments within half the app window height.
iPhone Return adds a newline without submitting; iPad Return submits and Shift+Return adds a
newline. Pasted text remains text. iPad controls stay visible, while iPhone retains touch-to-expand.
Preview attachment + is visible with disabled choices when its synthetic provider has no upload
capability. Items receive nine points after the project indentation, between the last six- and
twelve-point steps; project nesting stays at six. Final composer/sidebar native cases, two native
unit cases, all 756 runtime cases and static checks pass. Native GUI captures iPad Shift+Return
then Return saving an exact two-line synthetic reply; XCTest's hardware Return injection is
unreliable on this runtime. Deferred keyboard resignation fixes a reproduced iPad main-thread
hang during reading taps; the final dismissal case passes. The editor also respects keyboard
space and does not use text-selection taps to hide phone chrome. Keep the existing paired
simulator identities/fixture and the production/physical build hold.

## October 19 — native preview follow-up verified

Latest source follows the operator's Standup and browser revisions: numbered order, editable
roster/settings, links only on Team Tools, no phone dock/pop-out and an iPad order-only dock
closed with X. Phone controls are Back/Forward/Refresh/Find/More/Overview; tablet Downloads and
History move into More beside overview. Native overview uses the supplied overlapping tab mark,
Team browsers have active underlines, and the sidebar matches desktop palette/icon geometry with
12-point nesting. The phone drawer is constrained to the viewport and preserves expanded state
while hidden; the tablet dock uses a compact scroll stack. Existing service ownership, saved tab
identities and feature actions remain. Desktop/web icon work was delegated to the named release
chat and is queued under BF-2026-10-19-10, with its desktop build hold preserved.

Both separate ad-hoc-signed simulator artifacts build/install/launch. All six focused native UI
cases pass, including final drawer and portrait dock bounds, flexible search, service saves,
Home continuation and browser/chat gestures. The shuffle/zoom unit cases, 756 runtime tests and
static checks pass. Final images are inspected; installed executable hashes/signatures are
checked against build output. Logs, screenshots and the refinement receipt remain private.
A manual project-item check found a missing RemoteStore on a lifted phone project destination.
The destination now carries its existing owner explicitly; opening a workspace clears the main
selection without closing/recreating its browser. The new sixth UI case opens a project chat from
a main browser and verifies its selected sidebar item, covering the reproduced crash.

Six oldest disposable fixture pairings were retired via its existing authenticated owner API
after it hit 20 devices; no fixture/service restart or direct app-data edit. Native checks now
reuse their existing pairings, and new preview invitations bypass HTTP caches. Production and
physical mobile rollout remains held. Private artifacts/receipts stay outside the checkout.

## October 19 — iPhone and iPad design previews ready

The operator's latest requests supersede the prior iPad exclusion and removal of the phone “+”.
Separate Debug simulator apps retain phone main tabs under labelled Open tabs in the drawer and
add Home Open tabs on both devices. Phone keeps “+” beside feature actions; iPad keeps main tabs
above its child tabs and removes sidebar recents/main-tab duplication. Root feature headers use
phone bottom search and iPad inline actions/search. URL display is one constrained fading line,
with multiline editing and one submit icon. Home Recents/Needs Attention page seven at a time.
Team Tools retains website-service ownership, desktop icons and list/link choices, with mobile
link context editing/reordering and in-page Standup settings/docking. No source migration.

Both separate ad-hoc-signed previews build/install/launch on the existing iPhone 17 Pro and iPad
Pro 13-inch (M5), OS 26.5 simulators. Five native UI cases and the zoom arbitration unit case pass;
all 747 runtime tests and static checks pass. Final acceptance covers title visibility, URL bounds,
browser/chat gestures, iPad navigation, independent row buttons and a service link edited on iPad
then read/long-pressed on phone. Pairing setup is serialized because the fixture has one pending
invite. App/test identities and private receipts keep this independent of the desktop rollout.
The shared synthetic owner remains available for review; real-account and physical acceptance
are separate. No dramatic recovery, certificate/account change, live-data backup or physical
installation occurred. See [design and commands](iphone-navigation-design.md), BF-2026-10-19-02
and [native parity status](../ios/PARITY-VALIDATION.md). Production mobile rollout remains queued.

## October 19 — 0.2.24 installed and live-verified on both desktops

The operator authorized installing the exact signed Find follow-up on Personal and HC. Both run
build ec8b213d382e+dirty.249b452ed344, with unchanged signing identity and matching runtime/source
hashes. Both pass a second graceful restart, original chat/tab/settings/profile/history and
protected-receipt preservation, provider readiness and live Find. Personal preserves 25 chats,
137 views and 82 content descriptors; HC preserves 264 chats and 88 views. No active work was
interrupted. Live long-page observations retain match 2 of 40 with manual scroll for 10 seconds
on Personal and over 69 seconds on HC. Explicit input/arrows, reload, navigation and close pass;
only test-owned tabs were closed, and original navigation was restored.

Reviewed differences are ordinary selected-page visibility/title metadata, an authorized peer
history title update, website cookie refresh and source scan metadata; production records were
not rewritten to satisfy comparisons. HC's four nonpersistent Team descriptors/histories remain
saved with lazy native process creation while Team Tools is inactive. Each Mac retains two
verified full recovery generations and one previous app per generation; preview setup is intact.
Retirement steps recorded 56,635,392 plus 251,158,528 bytes of additional free space on Personal,
and 1,732,431,872 bytes on HC. Private receipts retain coverage, exact differences and limits.
The coordinator read HC's local completion receipt; no outbound cross-chat report was needed.

## October 19 — 0.2.24 native Find signed-package acceptance

The operator authorized a signed follow-up for native browser Find jumping to its first result
when unrelated shell updates arrive. The unchanged passive-query guard precedes the request epoch;
current native documents have an ephemeral revision so actual reload/navigation still searches.
Seven focused unit cases pass, covering in-flight results, stale replies, target/close ownership,
explicit arrows/input and passive renderer ranges. All 747 runtime tests and static checks pass.
Real long-page Electron acceptance passes seven
actual polling cycles with no extra find/stop calls, a stable second match and 12,000px manual
scroll. The exact signed package passes five polling cycles with the same result, explicit
input/arrows, same-URL reload, navigation, tab switch and close. Signatures, retained vendor bytes,
launch and a 146-view migration/restart pass. The rehearsal readiness check now waits for saved
IDs to match current native IDs before its deliberate renderer reload; the former count-only
check could reload during startup. No runtime change or second signing was needed for that test
correction. Build ec8b213d382e+dirty.249b452ed344 is frozen and privately transferred at immutable
commit d59bf4d0b79c92b72d7bf6cb9743fd2106896049 on codex/signed-proteus-0224-20261019-find.
TRANSFER-SHA256.json pin: 5d081423b21cbb7599fa76a1af96a098673a2e5f94f9ef2865795822e8a970de.
The remote pin and retained archive/source verified at build delivery. Installation remained
separate in that build task; the subsequently authorized live acceptance is recorded above. Preserve current data and the preview workflow; use fresh destination unlock
and idle checks before any replacement. See BF-2026-10-19-01 and [browser behavior](browser.md).

## October 19 — 0.2.23 signed acceptance and rollout

Normal approval review is working again. The focused Codex suite (14 cases), full runtime suite
(740 cases), static checks and complete synthetic web Projects/Source Library UI pass. Desktop
Source Library UI passes at 1440/850px and web at 1440/390px. Cards have 18px gaps and 22px padding
without overflow. The earlier desktop resize diagnosis was incorrect: the fixture resized the
hidden notice window. It now targets the actual page's BrowserWindow; final acceptance exits
cleanly without manual intervention. The unlock requirement for Apple signing still applies.

The exact retained-identity signed package passes launch/vendor checks, all-profile browser
lifecycle acceptance and the 146-view production migration/restart rehearsal. Build Mac is
installed and live-verified on 0.2.23 after a second graceful restart: original chats, 137 views,
82 content descriptors, 31 protected retry receipts and 4,686 history events remain. Provider
catalogs are ready and the relay is online. Browser visibility time and same-URL history metadata
enrichment were reviewed separately from unchanged meaningful activity and original visit fields.
Default-profile history sync retains its 90-day policy and reports recent successful synchronization
without error. The paired computer is online; a background chat-index snapshot remained marked
loading, so final HC acceptance remains separate. Two verified full desktop recovery generations
remain, one app per generation. The web
release passed fresh capture, verified central recovery, ordinary isolated restore and all 14
deployment endpoint checks. Authenticated Source Library inspection confirms 18px gaps, 22px
padding, current owner data and no horizontal overflow. Initial SSH/capture failures remain in
their original receipts; no keys or recovery gates were reset. Exact duplicate server recovery
copies retired only after central verification. After acceptance, expired transport duplicates
retired against their verified central recoveries; the newest encrypted server transport remains.
Server capture headroom is restored. Private receipts record actual free-space changes.

The private immutable HC packet is transferred and its authorized destination chat has started
staging. HC's fresh console check is locked; installation waits for its local unlock/signing and
idle checks. Do not equate dispatch/staging with installation. Keep the independent preview
workflow, current source companion and two verified full recovery generations per installation.

## October 19 — selected iPhone preview installed and native checks pass

The operator selected Button drawer and authorized a functional iPhone simulator preview of the
current app: remove bottom app-section buttons; full URL at top; Back/Forward/Find/History/one Tabs
button below; circle “…” for existing extras; double-tap page content to toggle top controls.
No new Share/Home redesign, physical installation or iPad navigation change. Phone-only gates
are simulator/Debug scoped; `scripts/iphone-design-preview.mjs` prepares a separate app identity
and synthetic owner. See [phone design](iphone-navigation-design.md) and BF-2026-10-18-02.

The unlocked retry installed and launched the signed preview on the existing iPhone 17 Pro/iOS
26.5 emulator. Both focused native UI cases and the page-zoom arbitration unit case pass; all 740
runtime tests and static checks pass. Native tests exercise full URLs, bottom touch targets and
Back/Forward/History, double-tap chrome, one overview control, real content thumbnails, browser/chat
pinch and native chat edge-back. Fixed masked accessibility identifiers, drawer/control hit areas,
card alignment and a competing legacy SwiftUI drag. UIKit now owns phone app Back; the existing
UIKit scroll observer preserves reading behavior. The final app was relaunched for review.

The operator requested no dramatic recovery. No simulator/service reset, erasure, Apple account/
certificate change, physical installation or iPad navigation change occurred. The launcher uses
simulator ad-hoc signing for Keychain and opens Device Hub when Simulator.app is absent. Private
artifact, test-runner manifest, receipts/screenshots and the disposable fixture remain available.
XcodeGen is absent; the checked-in project has the matching source reference. Physical/iPad and
agent-triggered Live Browser acceptance remain separate. Earlier HTML checks do not validate Swift.

## October 18 — Source Library changes incorporated into pending 0.2.23

The operator authorized the two items from “Queue source spacing fix” (BF-2026-10-18-03/04).
Desktop/web source restores 18px gaps between registered folders and clearer shared availability,
workspace loading, one-time bulk controls and “Configured in” wording. File/tool permissions and
registration/scanning behavior are unchanged. 740 runtime tests and static checks pass.
Synthetic desktop and web normal/narrow UI verify spacing, wrapping and loading help. Exact
signed-package checks pass; the current rollout status is recorded above.
Do not infer authorization for the separate queued mobile design changes from this source intake.

## October 18 — iPhone design preview authorized

BF-2026-10-18-02 records removal of phone bottom app navigation, browser controls in their own
bottom toolbar, no redundant app-page back link, interactive previous-page reveal, better tab
thumbnails and pinch-to-overview motion (also on iPad). The operator requested a local emulated
phone design preview and selected all three app-navigation ideas: Button drawer, Right-edge drawer
and Upper-left pull, each with a Home section hub. Final navigation is undecided. See
[phone navigation design](iphone-navigation-design.md) for the synthetic preview and verification
limits. Production native implementation/build/install are separate from this design authorization.

## October 18 — iOS interface corrections queued

BF-2026-10-18-01 in [planned updates](planned-updates.md) records the operator's screenshot review:
desktop sidebar order/colors, thin horizontal separators, collapse inside Workspaces, two iPad
tab layers without “‹ Workspace”, restored vertical tab dividers, and Live Browser in tab “+”
instead of Chat tools, including an authorized agent loading path. Queue only; no implementation
or build in that intake. BF-02 now tracks the phone exploration; final navigation remains undecided.

## October 18 — browser agent policy correction

The operator authorized unrestricted ordinary website-tab access across configured browser profiles,
including extensions, plus explicit hidden/unloaded lifecycle tools and consistent Engine Room spacing.
Source and isolated Electron acceptance pass; production rollout is pending. See
[browser agent access](2026-10-18-browser-agent-access.md). This supersedes the earlier queued BF-08
profile-gate notes and per-tab browser opt-in guidance.

## October 18 — paid phone/tablet migration accepted

iPhone and iPad now run the paid 0.2.21 / 2610.18.2 build (`org.proteusapp.review.proteus`, team TEAMID0000),
with provisioning through October 16, 2027. Exact durable data, allowlisted Keychain records,
encrypted cache counts, saved destinations and second launch pass on both devices; the iPhone
also reconnected to Build Mac with its original pairing. Original apps remain closed as Proteus Legacy recovery
copies, and two verified backup generations remain per device. The temporary transfer helper is
not part of the product. Use [paid migration](native-paid-account.md) and `ios/PaidAccount.xcconfig`
for future physical mobile builds. Native Mac, Electron desktop and web were unchanged in this pass.
The iPad's live HC reconnection and website-session continuity were not independently observed;
retain that distinction from verified credential/data preservation. See the native parity ledger.

## October 18 — computer grouping and responsiveness follow-up

The latest signed desktop follow-up `ec8b213d382e+dirty.56031cdd7c35` passes 737 tests, source checks
and exact-package 146-view restoration/restart. Personal installation, live navigation and a second
live restart are accepted: 25 chats, 113 logical views, 59 content tabs, 4,642 history events and
13 protected receipts remain. All providers are available, the relay is online and the paired chat
index is complete. Five summary requests have a median of 16.90 ms on Personal; this is not an HC
measurement. HC installed the same exact artifact and passed preservation, second launch, visible
navigation and bounded performance checks: median summary latency is 70.34 ms (original 1,703 ms;
first follow-up 504 ms), with idle main-process CPU approximately 9% instead of 34%. No new
main-loop lag above 100 ms appeared during approximately 55 seconds of idle/navigation sampling.
Its 248 chats, 86 views, history, drafts and 349 retry receipts remain. All 45 browser views were
already unloaded; no bulk unloading was used to improve results. Whole-process RSS remained about
1.1 GB. This bounded result does not establish a limit for every future website or workload.

Saved-run display now reuses its captured context. Bounded synchronous MCP/path projection caches,
request-local project/permission snapshots, debounced scroll persistence and per-scope retry backoff
avoid redundant work while preserving fresh mutation/authorization checks. Never clear the receipt
journal to make diagnostics quiet. Final Personal recovery rotation and superseded staging cleanup
are complete: two verified full generations remain, with current artifact/source and preview intact.
Retirement removed 5,091,637,200 logical bytes; observed free space increased by 1,084,067,840 bytes.
Native/device recovery and live data were outside this cleanup.
HC also retains two verified recovery generations after retiring redundant recovery payloads;
observed free space increased by 3,113,492,480 bytes. Existing uncertain tab-sync requests remain
intact with backoff; their underlying rejection remains unresolved. Both owners are online, the
273-chat index is complete and authorized Default-profile history sync is healthy.

Web Other Computers grouping and left-aligned project headers are deployed and live-verified.
Native workspace/project parity and focused phone/tablet UI checks pass, including cached offline
workspace navigation. Native Mac 0.2.21 / 2610.18.1 is installed and launch-verified with the existing
certificate and a renewed profile. iPhone is installed and launch-verified after operator developer
trust, with 1,675 original file contents and saved destinations retained. iPad is installed with
3,987 accessible file contents retained; its on-device security/trust check and launch acceptance
subsequently passed. That predecessor used the original Personal Team identity, with an October 25
profile. The separate paid phone/tablet migration above now supersedes that signing status.
Native Mac container hashing was unavailable under TCC; do not claim file-level preservation proof
there. See the native parity ledger for exact signing, testing and physical acceptance status.
See the projects release runbook for the latest
preservation evidence and remaining acceptance work. Keep the independent preview workflow.

## October 18 — production projects rollout accepted (0.2.21)

The operator has authorized the reviewed workspace/projects, source-library and permission design
for production desktop and web. Keep the isolated preview workflow and its retained permission
experiment. The corrected signed desktop build passes 717 tests, source checks and the exact
146-view migration/restart rehearsal. Local installation is accepted: all 97 original views retain
identity, order and selections; original chats, schedules, drafts and browser history are preserved
through restart. All three providers are available after the operator renewed the existing Codex
login. Work Mac has installed the exact accepted artifact, passed preservation and restart checks,
and exercised projects, sources, the document viewer, an existing chat and a restored browser.
Reciprocal Default-profile history synchronization passes matching event-ID counts and hashes.
Both installations retain two verified recovery generations after cleanup; private receipts
record exact preservation, restored browser state and observed free-space changes.

Web's additional desktop-parity release is deployed. Backend, bounded logs and authenticated
production UI checks pass, including grouped navigation on Engine Room, fixed workspace tabs,
existing chat history and permission controls, and sidebar width/expansion persistence. Paired
project propagation and the refreshed 273-chat index pass. See
[release and migration runbook](2026-10-18-projects-release.md).

Production uses `src/services/workspaces/workspace-projects.js`; synthetic setup remains in `src/desktop-preview.js`
and `desktop/preview-runtime.cjs`. The catalog is additive: default projects and global source
registration are separate from unchanged chat context, permissions, schedules and provider
sessions. Tab synchronization uses separate host/project scopes. Existing direct workspace
resources stay direct, while legacy workspace chat views move to their default project.
Main quick-reference views must remain main aliases. Paired desktops must forward the same
project/source/membership commands as web through the established owner boundary.

The original rehearsal missed mixed saved registries, duplicate aliases, whole-view order and
inactive selection chains. Those cases are now covered and passed by the final signed package.
Older preview-only status below records its own historical acceptance.

## October 18 — preview source discovery, navigation and permissions

Current source implements Source library scanning on registration, Rescan and per-root result
feedback. Registered entries appear in every workspace Configuration without adding execution
roots or grants; nested library MCP definitions remain Off by default. Folder Load in → Apply to
all writes a one-time mode for every current item in the folder, regardless of search/type filters.
It preserves individual editability, favorites, unrelated settings and revision checks. Future
sources do not inherit this bulk choice. See context-loading.md for discovery details.

Engine Room now scrolls after the workspace tree with separators; only AI allowance stays fixed.
Collapse all clears workspace/project expansion and extra paging without closing resources.
Open data folder lives in Engine Room → App settings. Chat permissions directly expose Use
workspace, Ask, Saved permissions and Auto-approve tools, an independent read-only checkbox,
working-folder Ask/Read/Read and write choices, and scoped remembered-action removal.

Preview Codex Saved permissions can use workspace-write only when the starting folder has an
explicit read/write grant; additions affect the next explicit turn and do not widen the running
sandbox. Ask remains read-only, protected requests still pause, and choosing an MCP server enables
its available tools for the turn rather than individual-call review. Read-only auto-approval
requires provider metadata; it does not classify arbitrary shell commands as safe. See
permissions.md and desktop-preview.md for scope and acceptance evidence.

Verified and open: `dist/design-preview-controls`, revision `ec8b213d382e+dirty.bc584feea48b`.
689 runtime tests, the additional presentation check, source checks, source/permission/navigation
Electron workflows, exact-package acceptance and retained-data checks passed. Real Codex acceptance
created three Permission lab chats and verified Allow once, chat-only remember, workspace remember,
subsequent no-prompt writes, native sandbox transitions and retained drafts. Existing workspace
permissions were unchanged. Current preview contains four workspaces, eight projects/eight chats
and seven browsers, including the new lab. Source matches all 235 runtime files/build inputs.
Keep the controls and prior project-delete bundles; obsolete activity staging was retired.
Production, web and mobile remain held. See desktop-preview.md for full evidence and retention.

## October 17 — project deletion in the desktop preview

Nondefault projects now expose Delete on the workspace Projects page. The review names the
receiving default; all chats and resource tabs move there. Set default is reflected immediately,
so the former General can be deleted. Defaults are protected by stable identity. Deletion uses
an atomic catalog redirect, preserving active run files, approvals, drafts, history and activity.
Session reads/saves, native browser creation/reparenting and renderer reconciliation recover
late placement writes. Document creation resolves placement after awaited persistence while
keeping its originating chat authorization. Do not use browser transfer for this organizational
operation: grants, session views and terminal processes must remain intact. Shared helper:
`public/features/workspaces/preview-project-placement.js`. See desktop-preview.md for validation/package status.
Prior open preview: `dist/design-preview-project-delete`, revision
`ec8b213d382e+dirty.1732b450b708`. 678 tests, source checks, deletion/restart Electron acceptance
and exact-package/live retained-data verification passed. Production, web and mobile remain held.

## October 17 — activity ordering and tab lifecycle in the desktop preview

Selection, focus and scrolling no longer advance recent-item age or order. Preview activity uses
`lastActivityAt`, separate from browser retention's `lastTouchedAt`: new resources, accepted chat
messages, explicit browser navigation/refresh and successful terminal input advance it. Reading,
provider output, title changes and restoration do not. Chat summary/index/view projections expose
accepted-user activity with creation fallback; legacy focus timestamps are not treated as activity.
Projects keep an explicit workspace-local order, edited by title/row drag or Alt+Shift+Up/Down on
the workspace Projects page. The sidebar follows that order. Workspace aggregate Tabs cannot be
reordered; project Tabs retain sibling reorder. Lists validate workspace, project and owning host.

Closing workspace navigation survives passive reconciliation and returns from active descendants.
Closing the final chat view evicts history/render caches, including late fetch results, while
preserving history, drafts, permissions and execution. Browser Hide now unloads in the preview;
Restore reveals without loading; selection loads. Persist/shared status alone does not prevent
Hide, but actual in-flight work/unsaved page state still reports a blocker. Hidden persisted tabs
stay unloaded through restart, with portable navigation identity preserved. Native hide succeeds
before visibility is committed, with conflict checks and rollback on persistence failure.
Production, web and mobile remain held. Prior open preview was `dist/design-preview-activity`,
revision `ec8b213d382e+dirty.6b8a11aaa04a`; 664 tests, source checks, disposable Electron workflows,
exact-package acceptance and retained-data verification passed. See desktop-preview.md for evidence.

## October 17 — sidebar width, overlay and group color refinement

The next isolated desktop preview iteration makes the sidebar resizable, storing width in
application appearance settings for restarts and the collapsed popover. The popover overlays
content without shifting it; native browser panels are temporarily hidden through the existing
overlay mechanism, preserving live page/session state. This is an interim compositing workaround.
The latest supplied reference now controls navigation: sidebar `#121512`, active workspace
`#181d19`, active feature/project `#1d231e`, selected item `#31392c`, accent icons/rounded
selection edge `#bedc93`. Inactive projects blend into their workspace. Preserve icon shapes and
website favicons; selected tab icons use the accent while their titles remain white. Use shallow,
balanced insets and rounded panels. Active feature recents share one panel around heading and items, without a nested list box.
Restore the horizontal divider below Workspaces. Counts stay plain
except for the filled nonzero Needs attention badge. Recent activity below an hour uses minutes (`<1m`, then
`1m`–`59m`). Production, web and mobile remain held; preserve the
private preview's existing experiments. See desktop-preview.md for current validation status.

The operator selected Project panels; do not add vertical hierarchy lines or separate header bands.
Sidebar feature, workspace and project labels now use 14px type; individual chat/resource item
titles, counts and computer metadata retain their existing sizes.

## October 16 — desktop preview iteration

Historical record: October 17 activity rules and October 18 scrolling Engine Room/inline permission
controls supersede the corresponding descriptions below.

The current request adds workspace tab separators, removes collection-level duplicate Chats,
and simplifies permission controls into the existing chat side panel with separate Help. The
operator selected grouped sidebar rows: right-side expanders, two-line chat titles, workspace
groups below a separator after Workspaces, one scrolling feature/tree region above AI allowance,
and Engine Room pinned beneath it. Workspaces start collapsed. Keep expansion and More counts
when changing features; collapsing a project resets its seven-chat list. Preview-only
Codex trust increases no longer abort the current narrower turn; real reductions still stop with
explicit Continue and no replay. Additive remembered rules preserve inherited folders. See
[desktop-preview.md](desktop-preview.md) for verification and limitations. Production, web and
mobile remain held. The private synthetic preview profile and existing experiments must survive
repackaging; check active turns before restarting it.

The latest polish adds shared feature/chat icons, brighter navigation and consistent white
selected tab titles, including browser tabs. Project selection fills the expander background.
Remove the composer Permissions shortcut; retain the existing sidebar. Open tabs supports
title/row drag and Alt+Shift+Up/Down in place of preview arrow buttons, constrained to siblings
under one workspace/project. The operator then selected Workspace panel: existing-color shaded
groups, project headers and brighter selected items, with icons instead of hierarchy lines.
Project recents combine unique chats and all resource types, sort by recorded access, show age
at right and full item counts. Workspace headers show computer beside the name and project count.
Active recent Schedules/Chats/Internet Searches/Needs attention get matching groups without header
expanders. Keep seven initial items; More adds four. Feature departure resets extra paging,
superseding the earlier persistence of loaded counts; expansion remains. Project collapse resets
items and workspace collapse resets project paging. Verify this revision in the isolated preview.

## October 16 — capture-app migration evidence

Operator chose a new paid capture-app bundle ID because the Personal Team prefix could
not be replaced. `org.proteusapp.review.mnemosyne.capture` 0.5.14 (25) is installed and launched
alongside the original on iPad; all 812 migrated durable files verified byte-identical.
Its development profiles expire October 16, 2027, 22:03:20 UTC. The new-bundle
TestFlight route is now verified on iPad; phone/Watch build 27 migration completed
with preserved originals, verified archive/delta copies, new live capture and iCloud
delivery. The original capture app remains installed and paused. This route is not a blanket authorization
to change Proteus identifiers; preserve its running apps and saved data. Shared paid
identity and device registration are ready, but Proteus profiles/builds remain unchanged.

## October 16 — paid team active; shared signing prepared

Example Publisher membership is active (renewal October 16, 2027). Xcode is
signed in. Paid Team ID **TEAMID0000** differs from old Personal Team TEAMID0000.
The existing Mac Keychain now has Apple Development: Proteus Contributor (CERTIFICATE-ID-OMITTED),
SHA-1 `fingerprint omitted`, paid team TEAMID0000,
valid through October 16, 2027, 21:29:35 UTC. Old shared identities were preserved.
Use this paid identity for new paid-team builds; private keys stay on this Mac.
No certificate/private-key export to Proteus or receiving devices is needed.

The iPhone, iPad and Watch are registered under the paid team. The capture app successfully archived and uploaded to internal TestFlight using
its original bundle ID,
with paid development profiles expiring October 16, 2027. This proves the shared
account/signing workflow, **not** new Proteus profiles or a Proteus deployment.
Proteus still needs its own matching App ID/profiles for `org.proteusapp.proteus.mobile`.
Preserve the desktop identifier, signing settings and current release holds.

**Migration issue verified on the capture app's backed-up iPad:** directly installing
a paid-team development build over the old Personal Team build is rejected with
MismatchedApplicationIdentifierEntitlement. Same bundle ID alone does not preserve
upgrade eligibility across team prefixes. Do not uninstall Proteus or revoke its
old certificate to force migration. Validate a preservation-backed distribution
migration before replacing any running Proteus app; its installed seven-day profiles
are not extended by the new membership. TestFlight builds last 90 days.

Terms of Service PDF and acceptance record are saved in the private notes publisher Apple
Developer Program record. This section supersedes the activation-pending preflight
below. No Proteus build, install, app-data or project/signing mutation was made.

## October 16 — shared paid signing preparation, activation pending

Operator requested paid Apple Developer signing preparation for Proteus alongside the
separate pendant capture app. Operator confirms membership payment already made;
the authenticated Apple account still reports organization Pending and a purchase
prompt, with a processing notice of up to 48 hours. Do not pay again from this
presentation. Xcode's cached account showed Personal Team and requested sign-in;
browser sign-in completed, while the separate Xcode password prompt remains pending.
Paid-team ID/prefix, new profiles and distribution access remain unverified.

The designated signing Mac has the current development identity
`0000000000000000000000000000000000000000`, team `TEAMID0000`, valid until
October 2, 2027, 15:17:11 UTC. Freshly decoded capture-app/Watch/widget and Proteus
mobile cached profiles all reference it. The installed Proteus iPad-on-Mac profile
also references it and expires October 18, 2026, 16:38:12 MDT, matching the cached
mobile profile. This does not establish the profiles currently installed on the
physical phone/iPad. Seven-day profiles still need replacement after paid-team
activation; certificate lifetime alone does not extend installations.

Keep native `org.proteusapp.proteus.mobile` and desktop `org.proteusapp.proteus.desktop`.
Use the existing build Mac's Keychain; Proteus and receiving devices do not need
private-key exports. Each app needs its own profile even with a shared certificate.
Refresh the existing Xcode account after activation, compare paid Team ID/prefix
with existing installations, and preserve old identities if a separate paid team
needs a new identity. Never revoke/delete shared certificates as a repair. Another
build Mac would require its own authorized identity or a deliberately encrypted
Xcode identity export outside Git; no transfer is currently needed or performed.
Developer ID/notarization for the desktop remains a separate migration with
Keychain/signature continuity checks. TestFlight builds remain limited to 90 days;
paid development/ad hoc profile expiry must be measured on actual generated assets.

Preparation and documentation only: no build, install, signing/project change,
profile/certificate creation, key export, account removal or revocation. Capture-app
build/install is explicitly held until Operator chooses its new display name; Proteus
release holds and its running apps/data are unchanged.

## October 15 isolated desktop preview — current authorization

The operator authorized building and opening a separate desktop version with synthetic workspaces,
projects and sources, connected to existing Codex sign-in for real chat/approval experiments.
Production replacement, real-data migration and web/mobile implementation remain held. Start with
[desktop-preview.md](desktop-preview.md) for launch/package paths, isolation boundaries, tested
behavior and deferred operations. Preview flags gate the UI/API; never seed production app data.
The earlier design/rehearsal records below are superseded only for this isolated desktop scope.

## October 15 Projects/source/permissions design — original prototype

BF-2026-10-15-10–12 add the [consolidated design](2026-10-15-workspaces-projects-design.md),
[clickable synthetic prototype](design/2026-10-15/projects-workspaces.html) and
[permissions review](design/2026-10-15/permissions-review.md). Engine Room owns a discovery-only
source library; workspaces retain configuration/access; organizational Projects own flat content
tabs. The workspace name appears in top-level app navigation; local Projects/Chats/Tabs/Configuration
are fixed left, followed by optional direct browser/terminal/viewer tabs. No generic Workspace tab.
The Workspaces collection has Workspaces/Chats tabs. Use existing four-box/panel icons for the
collection/workspace and folders for projects nested in the sidebar. Tabs aggregates direct and
project resources. Chat lists retain existing controls with scoped Workspace/Project locks.
Default-project routing applies to new chats. The prototype now opens on inline chat permissions;
Details and composer mode share controls for automation, folders and remembered grants.
Global Chats retains top-level quick views without membership changes. Preserve captured chat
settings on moves and all legacy main/Team/Unhoused/hidden/unloaded/archived resources, schedules,
history, drafts, sessions, grants and retry receipts in any future migration. Proposed bounded
Autopilot requires actual provider enforcement and must not silently replace existing modes.
Documentation and rehearsal only; [prototype UI rehearsal](design/2026-10-15/prototype-validation.md) passed. No application build,
deployment, real-data migration, source import or permission change is authorized by this design.

## October 15 next-release intake — Markdown refresh, alerts and response links, queue only

The operator started a new release bug and feature list and explicitly said not to build yet.
BF-2026-10-15-01 checks the original Markdown source on disk when returning to its tab and
refreshes changed content. BF-2026-10-15-02 adds Refresh to that tab's right-click menu.
Both refresh paths must preserve the user's scroll position without jumping back to the top.
BF-2026-10-15-03 reduces pop-up alert auto-dismissal from 15 seconds to 5 seconds, preserving
pending actions and independent authorization expiry. This is queued only.
BF-2026-10-15-04 makes full paths/URLs in agent responses clickable without hiding their
destinations: folders open Finder, Markdown opens the in-app editor, websites open browser tabs,
and other supported resources use their existing viewer. Activity blocks are outside the required
scope. Preserve owner/source access and user-click opening; this is also queued only.
BF-2026-10-15-05 queues Enter in the new workspace name field submitting the same creation
action as Continue, with existing validation and no duplicate submissions.
BF-2026-10-15-06 queues clear changed-source alert wording and a direct Refresh sources action
that awaits the owning host's refresh, retains the full new-chat draft/selections and leaves
submission to the user after review. Keep version checks and handle stale/failed refreshes.
BF-2026-10-15-07 queues adding/importing browser tabs into a workspace unloaded and/or hidden,
including agent-assisted external browser-tab-group imports. Keep load/visibility independent,
use verified source URLs and owner service operations, retain discoverability and retry safety,
and do not load pages merely to register them. Screenshot connector failures are separate from
the requested Proteus capability; no real import or external authentication repair was performed.
BF-2026-10-15-08 queues removing extension/private profile barriers to authorized agent
creation/loading/reading/control across all profiles, superseding BF-17's extra opt-in. Current
source still has legacy gates; no live settings or tabs were changed.
BF-2026-10-15-09 queues investigating intermittent Claude double-send behavior. The screenshot shows
two delivered queue entries before the next response; it does not establish dropped input or root
cause. Trace message IDs through engine/provider/UI, retaining serialized turns and retry safety.
No live messages or background workflows were altered.
Preserve source/host authorization, version approvals and the existing tab identity. See the
new list at the top of `planned-updates.md`. No implementation, build, installation or deployment
is authorized for this batch; earlier release rollout status below is separate.

## October 15 0.2.20 acceptance — website, personal desktop and phone

Website **0.2.20** is deployed and verified: 9,217 deployed hashes, eight served assets and
14 endpoints pass. Verified central recovery and the fixed capture-state restore gate pass;
the ordinary restore/live-state comparison did not pass and is not claimed. Schema, runtime
configuration and nutrition remain unchanged. The bounded deployment log window has no new
Laravel/relay errors; Apache events are expected environment-file denials and database events
are known column-statistics messages. Detailed private receipts remain in the deployment project.
The SSH failure was the existing key's locked Keychain access; unlocking resolved it without
credential or server-policy changes, and the same release/capture request was resumed.

Personal Electron **0.2.20 /3f2196de3586** is installed/live-verified, including visibly restored
navigation/browser chrome. Native Mac **0.2.20 /2610.14.3** is installed/launch-verified and its
running executable matches; native accessibility inspection remains unavailable and its protected
container was not edited. Physical iPhone has the same native release installed/launched, retaining
all 1,675 accessible original file bytes and saved destinations; four OS snapshot paths renamed.
Backup verification used temporary folder scratch plus hash receipts, with no full after-copy.

The three oldest accepted local Electron/native/phone generations and three byte-identical mobile
after-copies are retired, retaining two full recovery generations per local target and compact
receipts. Redundant native rollback app bytes also match the retained durable copy and are retired.
Measured free-space change during that rotation was -0.03 GiB (concurrent use/APFS sharing); no
positive reclaimed-space claim is made. Website's separately approved current-plus-two-prior
ordinary policy rotated one eligible generation after acceptance; unique pins remain unchanged.

Work Mac and physical iPad remain staged because fresh checks still report locked. The identified
HC waiting-chat interruption remains explicitly authorized; no interruption/replacement occurred
while locked. Do not treat that authorization or a dispatched chat as installation completion.

## October 14 0.2.20 rollout checkpoint — unlock/transport pending

Personal Electron **0.2.20 /3f2196de3586** is installed with backend/preservation verified; visible
restored-UI acceptance awaits Mac unlock. 47,218 cold files, 8,731 protected retry receipts,
90 tab identities/order/ownership/profiles and drafts remain; three SQLite checks and provider/
relay health pass, with no new warning/error logs. Native115 units plus linked-image target
capture and iPhone/iPad menu/open-adjacent UI pass; native2610.14.3 is signed/staged. HC exact
artifact/source transfer is verified, and waiting-chat interruption is expressly authorized;
destination signing/install waits for unlock. Physical device installations also wait for unlock.
Website recovery capture completed but export verification/SSH authentication stopped activation;
production remains0.2.19. Resume the existing durable request rather than recapturing or clearing
receipts. No certificate/account reset or server access-policy change is authorized or needed.
See [release validation and remaining work](2026-10-14-retry-menu-release.md).

## October 14 authorized next-release build — in progress

Current cross-platform acceptance is recorded in [PR #20](https://github.com/mdpope/Proteus/pull/20).
The dated/source-specific checkpoints below retain their original verification scope; later
workflow results supersede their pending/failure status without changing the recorded artifacts.

## October 15 validation follow-up — source `b73c655`

All 626 local Node tests and static checks pass; hosted Linux/Mac desktop and web gates are green.
Hosted run [38693169853](https://github.com/mdpope/Proteus/actions/runs/38693169853) passes all
122 native units. Its complete 67-case UI inventory finishes with 58 passes and nine failures
on the correct families: 62 phone cases and five actual-iPad cases. The next candidate fixes
the observed interactions and browser gesture ownership; complete native revalidation is required.

Installed `linux.fda4ae896542` retains its verified live-Codex checkpoint. Notes-only candidate
`linux.10e75103c337` passes separate isolated UI, native PTY and restart checks; it is not installed
and does not replace that live acceptance. Production Linux relay registration remains blocked
pending private distinct-host provisioning; existing website-to-Mac connectivity is not Linux proof.

Earlier run 38690148311 passes Linux/Mac desktop package/UI, website and 121 native unit tests.
Native UI records 55 passes and 12 failures across 67 cases. The prepared correction fixes
current-workspace Favorites, updates observed interactions and partitions all 67 UI cases into
62 phone cases and five actual-iPad cases. One new regression raises native units to 122.
See apple-build.md and planned-updates.md. The pending/failure statements in the older checkpoints
below apply to their recorded revisions, not the current gates above.

## Historical initial 0.2.20 source refresh — acceptance pending at that checkpoint

The Linux branch now integrates the accepted Mac **0.2.20** source companion from
`codex/signed-proteus-0220-20261015`, transfer commit `418a083`. All **879** source manifest
hashes and archive SHA-256 `beb273dca6e161cb52bf8d6b6d55eb692fcb31e679c25ac9269cea90adae07e5`
were verified before the three-way import. The accepted Mac fingerprint is
`3f2196de3586915fc72f8d0cdebb645c109992306c3735514d0786b0acaf4985`; Linux retains its own
runtime fingerprint. See `linux-upstream-source.json` and `linux-app.md`.

The import retains native link/selection menus, source-workspace link drafts, convergent tab
metadata and persistent retry identities with owner backoff. Native project version is
**0.2.20 / 2610.14.3**; original bundle/signing identities are unchanged. Platform metadata,
neutral labels, protected storage and shared package verification remain additive.

Linux `linux.fda4ae896542` passes exact 231-file inventory, metadata/provenance/private-file
checks, isolated UI/native PTY/restart, and live Codex approvals/files/cancellation/continuation/
local encrypted relay acceptance. All **625 Node tests and static checks** pass. The exact
package is installed/running on this laptop; Codex is ready and the existing chat files and
protected configuration match its verified cold recovery snapshot. Two recovery generations
are retained outside source. No Mac/iOS installation was replaced.

Hosted run [38688832212](https://github.com/mdpope/Proteus/actions/runs/38688832212) passes Mac
tests/unsigned package/UI and web assets/PHP. Linux CI fixture teardown races are corrected for
rerun; iOS acceptance is pending after decomposition of a Swift expression that timed out during
type checking. Full disposable two-host website UI passes, including responsive attachments,
authentication, permissions, documents, recovery and revocation. See [Linux validation](linux-app.md).
The production Linux relay remains disabled pending its private distinct-host registration.
No actual iPhone-to-Linux session or signed production Mac acceptance is claimed.

## Earlier October 14 cross-platform compatibility checkpoint — 0.2.19

Desktop, website and iOS source now treat Linux PCs and Macs as independent execution hosts.
Authenticated state adds `hostPlatform`, canonical `hostPlatformLabel`, `hostArchitecture` and
`host.platform.v1`; protocol 1, `hostName`, host/device IDs, keys, approvals, caches and retry
receipts remain compatible. Keep legacy `defaultMacId`, `paired-mac` and native app identities.
Shared relays require distinct registrations for independent hosts; names/platforms grant no access.

Linux Secret Service lookup supports explicit legacy administrator database profiles while Mac
Keychain lookup stays unchanged. Normal Life remains website-API-only; desktop safeStorage
rejects `basic_text`. Shared packaging checks exact source/copied runtime names and hashes,
copied package metadata and complete final metadata/provenance. Mac signing/vendor identity
checks remain in the Mac entry point; unsigned CI is not signing acceptance.

619 Node checks and static checks passed; PHP
81 tests / 724 assertions, Pint and Vite passed. Actual disposable Linux UI checks cover
attachments, responsive chat/composer, slow MCP sign-in/retry and 2,507-event history paging.
The pre-documentation-freeze Linux stage `6f16217c6a6f` passed 231 runtime hashes, complete
metadata/provenance and private-file exclusion, isolated startup/platform checks, synthetic
feedback with unobserved usage, actual PTY keyboard input and restart history. It is separate
from the live app, which was not replaced. Rebuild after final source/docs freeze; this earlier
stage is not the final current-source artifact. Hosted cross-platform/native CI has not run. Native portability units/UI fixtures are
added and statically reviewed, but Xcode execution, a signed Mac package and real iPhone-to-Linux
pairing remain pending. Existing website-to-Mac connectivity does not verify the Linux path.
See `linux-app.md`, `mobile-destinations.md` and `.github/workflows/cross-platform.yml`.
Earlier release and installation receipts below describe their own tested revisions.

## Historical Linux port of accepted 0.2.19 source

The local Linux branch imports the exact accepted 0.2.19 source companion from transfer commit
`82cd923`, verified against all 877 archive manifest hashes. See `linux-app.md` and
`linux-upstream-source.json`. Linux packaging is separate from Mac signing/iOS builds, rebuilds
the copied PTY for Electron, and records its own runtime fingerprint. The earlier Linux build
from `main` is historical and retained separately. Do not use that old source for current work.


## Historical October 14 authorized next-release build — in progress at that checkpoint

The operator authorized implementing the native link-menu and retry-ledger queue, building and
installing the updates, and explicitly released the website/second-desktop deployment hold.
Candidate version is **0.2.20 / native 2610.14.3**. No target is yet installed on this candidate.
The earlier queue-only and deployment-held entries below are historical.

Native menus resolve the actual pressed anchor in an isolated script world, including linked
images, and add link actions to both WebKit element menus and UIKit editing menus. Native
selection actions remain. New tabs retain source placement/profile/owner; new empty link drafts
inherit the source workspace. Downloads reuse the existing lifecycle and configured folder.

The receipt-capacity investigation identified repeated tab metadata updates from stale runtime
timestamps/icons and history titles. Applying shared state no longer counts as interaction;
known opened timestamps persist, interaction times merge monotonically, and omitted favicons
do not erase known icons. Synchronizers batch metadata, retain wire request identity across
transport retries/restart, back off per owner on capacity refusal, and deduplicate named warnings.
The 10,000-receipt/256 MiB limits, 24-hour settled window and indefinite unresolved protection
remain. Existing full protected ledgers must age naturally; no receipt clearing is authorized.

Focused ledger/synchronization tests and desktop tab-stability UI pass. Full regression, native
menu acceptance, final signed packaging and installations remain in progress. Follow the two-full-
generation recovery policy for each target; keep receipts instead of duplicate validation copies.

## Historical October 14 next-release intake — queue only at that checkpoint

BF-2026-10-14-01 queues native browser link/selection menu parity on iPad/iPhone and native Mac.
BF-2026-10-14-02 queues the remote-command receipt-capacity investigation/fix, preserving retry
safety while addressing tab-sync churn and repeated host-ambiguous warnings. Neither is implemented;
do not build/deploy from this intake. Website/Work Mac remain held.

The personal Mac's two unique migration snapshots are now compacted under explicit operator
authorization. The verified bundle retains baseline/pre-repair tab-state JSON, the exact helper
and repair/install acceptance receipts: 13 copied files totaling 204 KiB. The repair restored
20 entries (7 chats, 12 browsers, 1 terminal); its old full app/profile snapshots are retired,
with two newer verified full desktop recovery generations retained. Measured free-space gain
from this compaction was 1.16 GiB. Private inventory, recovery dependencies and deletion receipts
remain outside the checkout; never automatically replay the historical navigation state.

The update instructions now enforce at most two full verified recovery generations per distinct
installation/data home or physical device. Count nested snapshots, not release directories;
avoid duplicate rollback apps, retry snapshots and full post-install validation mirrors. Resume
partial device copies and keep verification receipts. Temporary in-flight exceptions must be
resolved, and extra full migration exceptions need explicit approval and deletion conditions.
Read `desktop-updates.md` and `apple-build.md` before the next authorized update. This is a
workflow instruction change, not an app feature or automated retention implementation.

## October 14 authorized local backup cleanup

Removed 40 expired Proteus backup/rollback directories after validating the retained desktop
recovery sets and confirming no retired app was running. Actual free-space gain was **8.99 GiB**,
with **10.36 GiB free** afterward; APFS sharing makes nominal backup sizes larger than reclaimed
space. Keep the newest two accepted desktop recovery generations and newest two native/mobile
recovery generations; the former navigation exception is now compact evidence as recorded above.
558 compact audit files and the exact deletion/free-space receipt remain private. Installed
**d94ad06adb5b** remains ready; live app data, current installations and held website/Work Mac
updates were untouched. The disk is still below 1% free, so the capacity display rounds to 100%.

## October 14 attachment composer follow-up — build/test, hold deployment

Personal Electron desktop installation is now **installed and live-verified** on the exact
**0.2.19 / d94ad06adb5b** candidate. The same signing identity and all 227 runtime files match;
85 logical tabs retain order and ownership, drafts and 38 protected configuration/run files
are unchanged, all 45,766 cold data files and 3,842 protected retry receipts are retained, and
all three SQLite checks pass. The restored current chat and composer were visibly observed
without editing or sending anything. All three providers and relay are ready; startup has no
new warning/error. Durable previous-app/data/source backups and private receipts are retained.
Initial installation attempts stopped safely for recovery headroom; only a byte-identical
superseded temporary app duplicate and downloaded test-browser cache were removed. No user
records or durable recovery copies were deleted. **Website and Work Mac remain held.**

The shared desktop/web composer now separates attachments from its bottom controls. Attachment
lists scroll within 100px (or 18% of viewport height), and picker replacement remeasures the
editor. Waiting questions are included in desktop editor sizing so long drafts cannot crowd the
controls below the chat pane. Local, remote desktop and web share attachment chip styling.
Local and remote desktop attachment UI and focused/full built-web UI pass, as do 604 Node tests,
static checks, web compilation and signed packaging. The exact signed candidate
**d94ad06adb5b** passes attachment layout/preview/consent/upload UI, signature verification and
all 227 runtime hash comparisons. An older independent long-history stability fixture could not
load its test history; do not claim that fixture passed.
The website and Work Mac must not be redeployed until the operator
releases this hold. Existing 0.2.19 installation acceptance below describes production.

## October 14 final 0.2.19 acceptance — all authorized installation targets complete

Both desktop hosts have the exact signed **0.2.19 / eb9548dbcce9** installed and live-verified.
604 Node tests/static checks, exact signed Move/title/document placement UI, immediate full-URL
redirect/download UI and bundle/vendor checks pass. The unchanged signed history-log rehearsal
passed on retry after its first polling timeout. Primary preserves 84 logical tabs/drafts/order/
profiles, 45,757 cold data files and 3,892 protected retry receipts; all three SQLite integrity checks
pass, providers and relay are healthy, and no new startup warning/error was logged. Restored UI
and the operator's current draft were visibly observed without editing them; compact/modal UI hid
its footer. The second host visibly verifies 0.2.19, 66 tabs, all 171 run files and both dormant
messages retained, healthy providers/two relay hosts, no new warning/error. Normal Move of the
identified affected chat converges to one destination-workspace descriptor with no main alias and
stays selected across 12 sync samples; Workspace Tabs title activation selects the existing view.

Native Mac, physical iPhone and physical iPad **0.2.19 / 2610.14.2** are installed/launch-verified.
113 native units and two actual history/title UI workflows pass. Existing certificates/profiles/
entitlements remain. The Mac's running executable matches the tested build; its protected container
was not edited and direct hash/AX inspection is unavailable. iPhone retains all 1,933 file contents
(four OS launch-snapshot paths renamed); iPad retains all 3,887 accessible file contents (only 12
unreadable OS launch-snapshot cache files excluded). Both saved destination indexes remain exact.
Device backups/installations were guarded by fresh unlock checks, with prior partial attempts kept.
Physical gestures and real authenticated Microsoft login remain separate from these checks.

Website **0.2.19** is deployed through the existing private route after fresh verified central recovery
and a successful isolated restore. All 9,214 deployable file hashes, 14 endpoints and eight served
assets match; schema, runtime configuration and nutrition remain unchanged. Its current deployment
window has no new Laravel/relay errors; Apache events are expected protected-environment probe
refusals and database events are known column-statistics messages. 81 PHP tests/724 assertions,
two-owner UI, 14 private deployment/retry/retention tests and project structure validation pass.
Central retention keeps current plus two prior ordinary generations and seven unique migration
sets, with a 15 GiB budget. Initial cleanup reclaimed 7.71 GiB, accepted-release rotation removed
one further expired generation, and separately confirmed deletion of exactly four verified expired
server raw/archive copies reclaimed 2.20 GiB. Other server sets and restore evidence were untouched.
The initial failed disk-headroom capture receipt remains; no guard or recovery gate was bypassed.

The scheduled-conversation controls were a functional trigger-classification bug. New run-only
approval now requires its exact current waiting request, and folder trust matches its offered
folder/access; future independent schedule runs keep their own policy. No real approval or
browser-conflict recovery choice was applied. Full standalone-chat subtab retirement stays review
only and SQLite metadata migration stays shelved. Private artifacts, data and receipts remain
outside the application repository.

**Latest October 14 acceptance:** Both desktop hosts run the exact signed **0.2.19 /
eb9548dbcce9**; startup/provider/relay/data checks pass. The second host verified the affected chat
through normal owner Move: one destination-workspace descriptor, no main alias, selected across
12 sync samples, visible navigation and Workspace Tabs title activation. All original run files
and dormant messages remain. Native Mac and physical iPad **2610.14.2** are installed/launch-verified;
iPad retains 3,887 accessible files and saved destinations (12 unreadable OS cache files excluded).
Phone remains staged awaiting fresh unlock after its backup timed out. Website remains staged
pending confirmed cleanup of four verified expired server backups; production is still 0.2.15.

## October 14 0.2.19 rollout checkpoint

Primary desktop **0.2.19 / eb9548dbcce9** is installed. The exact signed package passed Move/title/
document UI, immediate redirect/full URL history/download UI and package/vendor signature checks.
The first signed history-log poll timed out; the unchanged exact artifact passed its repeated full
workflow. All 604 Node/static checks, 81 PHP tests/724 assertions, two-owner web UI, 113 native unit
checks and two actual native history/title UI workflows pass. Cold backup preserved 45,757 files,
3,892 protected retry receipts and three healthy SQLite databases. Twelve post-startup samples retain
84 logical tabs/order/ownership/profiles and drafts; all providers and relay are healthy with no new
warning/error logs. Installed AX inspection currently returns only the shell window, so its visible
footer is not newly verified; exact signed UI rehearsals are separate evidence.

Native Mac **0.2.19 / 2610.14.2** is installed/launch-verified and its running executable matches the
validated build. Container data was not edited; protected-container hash/AX acceptance remains
unavailable. Both physical-device packages are signed with existing profiles/certificate and backups
are running. Second-desktop exact verified installation is underway. Website 0.2.19 is tested/staged;
production remains 0.2.15 because the server recovery capture stopped for insufficient disk space.
Four verified expired ordinary server backup copies are proposed for operator-confirmed deletion;
current plus two previous generations, unique migrations, incomplete sets and restore evidence stay.
Central ordinary cleanup already reclaimed 7.71 GiB; its 15 GiB budget remains unchanged.

## October 14 final follow-up scope — 0.2.19 / native 2610.14.2 candidate

The operator withdrew redirect pausing after Microsoft sign-in failures and explicitly requests full
URL chains on every platform in both navigation and history logs. Remove all countdown/interception
behavior and append each original/redirect/replacement URL, including queries/fragments, rather than
rewriting the selected entry. Native request bodies remain with the browser engine; restart/history
loads never replay POST bodies or serialized page state. The operator's complete-URL retention
choice supersedes earlier login/query redaction for browser history; explicit bookmark validation,
private profile settings and agent/tab sharing grants remain separate. Existing saved records are
preserved; missing historical redirect links cannot be reconstructed.

Workspace Tabs titles now select the existing chat/browser/terminal/viewer, restore hidden
navigation and reveal the selected tab. User Move also selects its destination workspace/chat and
reveals both navigation levels. Scheduled conversations accept only an explicit matching waiting
permission request for new conversation-only auto-approval; new folder trust is limited to the
currently offered folder. Context/revision checks and run-only storage remain, with no grants for
future schedule runs. Broader unrestricted guard removal was rejected by automatic approval review;
the narrower current-request implementation was accepted. No actual operator approval was changed.

604 Node checks, static checks, source desktop navigation/redirect/download rehearsals, 81 PHP
tests (724 assertions) and two-owner web UI pass. All 113 native unit checks plus the actual
SPA-history and Workspace Tabs title/navigation UI workflows pass. Final rebuilt signing and
installation are in progress. Earlier 0.2.19 fingerprint 1760b42c473f was
an uninstalled candidate before these additional requests; never install or transfer it as final.
Website cleanup verified/deleted 21 expired ordinary release sets (7.71 GiB), retains current plus
two previous generations and seven unique migration pins, leaves unknown files intact and preserves
the 15 GiB budget. Automatic expiry occurs only after a new release passes audit. Website deployment
remains pending final source freeze and fresh verified recovery/restore.

## October 14 canonical Move follow-up — 0.2.19 acceptance underway

The second desktop exposed a main-navigation chat descriptor that stayed outside its destination
workspace when browser synchronization was paused. Move now updates canonical owner placement
across main/workspace scopes, converges duplicate chat placements and preserves unrelated tabs and
metadata. A top-level Move selects the destination chat and reveals both workspace/root navigation
and chat/child navigation even when the root bar overflows or the workspace was hidden. Browser
conflict recovery now names the affected tab/URL and uses plain saved-history/pending-page labels.
602 Node tests, static checks and actual desktop UI pass. Signing and per-host installation remain
pending; do not confuse candidate checks with installed acceptance. The operator authorizes retaining
current plus two previous ordinary website recovery generations instead of increasing its 15 GiB
budget. Unique migration pins and unknown/failed files remain protected. The full standalone-chat
subtab retirement and SQLite metadata migration are still review/deferred work.

**October 14 latest acceptance:** Primary desktop 0.2.18 `93697aff6338` installed/live-verified:
601 tests/checks and exact signed UI/package acceptance pass, 76 logical tabs/drafts/order retained,
providers/relay healthy, no new startup warning/error. Second-desktop exact transfer/acceptance is
in progress. Website 0.2.18 is tested/staged but blocked before deployment by the existing protected
15 GiB recovery budget; operator decision requested, no protected backups removed. Native Mac,
iPhone/iPad retain verified 0.2.15 / 2610.14.1. Standalone subtab retirement is review only.
See release ledger; earlier candidate/paused/locked paragraphs are historical.

**October 14 agent-document follow-up:** The operator expects agent-opened viewers next to the
existing workspace chat, not a duplicate top-level chat container. 0.2.18 supersedes the uninstalled
0.2.17 candidate and adds workspace-aware document routing/reuse/authorization retention. Its
checks and rollout are in progress. Retiring standalone chat subtabs is review only.

**October 14 follow-up:** The operator reports tab-move operation-ID errors, narrow Workspace
Tabs titles, disabled chat Move menu, stale workspace chat membership and compact sidebar hidden
behind native browser content. 0.2.17 implementation/verification is underway; do not claim it
installed before per-target acceptance. Earlier 0.2.16 release is verified on both desktops.

**October 14 latest:** Primary desktop 0.2.16 `ea61a6f51465` is installed/live-verified with
legacy navigation recovered; second desktop is also installed/live-verified on the exact artifact.
Its 31 recovered entries and 41 existing entries retained stable order through 60 sync samples.
Native Mac, iPhone and iPad 0.2.15 / 2610.14.1 are installed/launch-verified with saved data and
destinations retained (iPad backup excludes only 12 unreadable OS launch-snapshot cache files).
Website 0.2.15 remains deployed/verified. The earlier paused/locked checkpoints below are historical.
See the [release ledger](2026-10-13-tab-management-release.md) for evidence and limitations.

**October 14 rollout:** Signed 0.2.15 `535c75672ffd` is installed/live-verified on the primary
desktop; native Mac 2610.14.1 is installed/launch-verified. The website is deployed with central
recovery, isolated restore, all 9,214 file hashes, 14 endpoint checks and eight served assets verified.
The second desktop has verified exact signed staging but its operator explicitly paused stopping
Proteus in the destination chat; 0.2.14 and both waiting chats remain untouched. Physical devices
remain staged until a fresh unlocked/reachable check passes; no physical replacement is claimed.
Follow the [release ledger](2026-10-13-tab-management-release.md) for target status and limits.
The earlier locked candidate checkpoint below is historical; SQLite metadata migration stays shelved.

**October 14 candidate ready; signing/install held by lock:** BF-04–20 excluding shelved BF-09
is implemented in 0.2.15 / native 2610.14.1. 592 Node checks, 81 PHP tests, web owner rehearsal,
66 native units and four native UI workflows pass. Unsigned desktop candidate `535c75672ffd`
contains 227 validated runtime files; bundle rehearsals run with disposable homes/mock Keychain.
The coordinator Mac is confirmed locked. Operator unlock is pending before Apple checks/signing
and installation; no production application/data was replaced. The destination chat is doing
read-only preparation, without interruption/rebuild/install. Follow the current
[release ledger](2026-10-13-tab-management-release.md); all older queue-only statements below
are historical. Keep SQLite metadata migration shelved and private evidence outside source.

**October 13 full intake implementation/build/install authorized:** The operator now authorizes
the active October 13 batch BF-04–20, excluding shelved BF-09 storage migration. The queue-only
notes below are historical. Implementation and validation are in progress; no new release is
installed yet. See [current release ledger](2026-10-13-tab-management-release.md). Preserve all
existing edits, private app data and active work; source checks alone do not establish UI acceptance.

**October 13 extension/response intake — historical queue scope:** BF-17 is now explicitly confirmed:
agents can be enabled on extension tabs. BF-18 moves extension controls into the address toolbar
between Go/Overview, replaces overlapping Install UI and resolves raw localization placeholders.
BF-19 fixes blank/fullscreen/undismissable popups with bounded host-owned dismissal/error handling.
BF-20 owner read-only diagnosis is complete: native Copilot events, saved JSON and API agree; the
first explanation was never emitted as a finalized reply, and the later explanation is preserved
inside the feedback question. Queue readable historical question context instead of collapsed
Activity and guidance to explain before dependent follow-up questions. Actual historical UI
rendering remains unverified; the affected chat was not selected. Evidence stays private. No
implementation/build, profile changes, feedback sent or running-chat interruption.
The operator also reports answered Copilot/Claude questions disappear while their replies remain.
BF-20 reopens BF-2026-10-07-07 visible-history acceptance: show complete question/context/choices
with its linked answer; durable system-event capture alone is insufficient. Queue only.

**October 13 developer integrations/profile policy — queued only:** BF-16 records the operator's
choice of default Playwright, optional on-demand Chrome DevTools MCP, and human built-in DevTools/
Inspect on the selected embedded browser tab. Reuse packages through one owner service boundary;
test Electron/private-bridge compatibility and debugger coexistence. BF-17 proposes a configurable
override of the current all-extension-profiles-private rule, retaining per-tab sharing and distinct
developer/Live Browser scopes. No packages installed, settings/grants changed or app build started.
See [build-list scope](planned-updates.md).

**October 13 visual Playwright control — build-list intake only:** BF-2026-10-13-15 extends
existing embedded-tab Playwright with model-visible screenshots and coordinate mouse/drag/keyboard
input for Zoho Assist/canvas interfaces. Text ARIA snapshots cannot expose drawn desktop controls;
browserTools and Codex tool results currently return text, so image transport is part of the change.
Reuse profile/tab permissions and scoped CDP; verify scale/crops/resize, stale observations and
actual remote input. No private session URL/contents recorded, live acceptance or app build.
The operator now authorizes the Zoho session already linked in this chat for future BF-15 tests;
reuse it for reversible visual/input checks and carry this consent forward. Keep session details
private, restore prior state and report expiry if encountered. This does not lift the build hold.
See [queued scope](planned-updates.md).

**October 13 browser downloads — queued only:** BF-2026-10-13-14 requests a Firefox-style
indicator/panel, progress/history/date, per-item Cancel, OS Downloads default, configurable folder
and Open folder in Engine Room Browser Preferences, plus right-click Save As. Existing helper-view
grants support explicit linked-file Save As but reject ordinary page downloads; extend the shared
lifecycle without losing request/profile protections. Native currently uses temporary-file export.
No implementation/build/install or live workflow verification; see [queued scope](planned-updates.md).

**October 13 Delete workspace intake — queued only:** BF-2026-10-13-13 deletes workspace
configuration/navigation and closes all affected tabs, while preserving chats as unhoused or
bulk-moving them to an existing/new same-owner workspace. Include archived/non-open chats;
preserve active turns, effective configuration/approvals and files. Default/final workspace and
schedule dependencies need explicit handling; current context requires a nonempty/default profile.
This is scope intake, not permission to delete data or build. See [queued scope](planned-updates.md).

**October 13 Workspace Tabs design — queued only:** BF-2026-10-13-12 adds Tabs between Chats/
Configuration: every open workspace-nav tab, icon/title/flexible URL/opened/interaction/actions,
hide/restore/reorder/close/move. Browser, terminal and viewer placement must share associations;
preserve PTY/session and document authorization origins independently of display parent. Existing
transfer dialog explicitly rejects non-browser types. Synthetic interactive context is saved in
docs/design/2026-10-13/workspace-tabs.html and workspace-tabs-preview.html. Preview-only actions;
no app implementation/build. See [queued scope](planned-updates.md).

**October 13 agent tab/chat management — queued only:** BF-2026-10-13-11 requests internal/
external agent inventory, filtering, metadata, close/move across chat/workspace/main/Team scopes,
plus chat move/close/archive/unarchive. SafariSelector MCP/report patterns reviewed locally.
Use one host service boundary, durable identities, honest timestamps, real nav moves and separate
management/content grants. AGENTS.md and .github/agents/proteus-tab-manager.agent.md now provide
project guidance; this does not register new tools. BF-04 covers future mandatory runtime guidance.
No runtime implementation/build/install; SQLite remains shelved. See [queued scope](planned-updates.md).

**October 13 attention badge intake — queued fix only:** BF-2026-10-13-10 records 103 versus 5
when switching workspace Configuration/Chats and reported Needs attention navigation. Code shows
full render counts combined chat/non-chat attention, but chat-index callbacks overwrite the badge
with chat-only totals. Unify the global calculation; navigation must not acknowledge/narrow it.
No live item breakdown, implementation or build; see [queued fix](planned-updates.md).

**October 13 storage options — shelved future idea:** BF-2026-10-13-09 compares current JSON
workspace/chat/tab persistence with SQLite. Recommend considering a hybrid: editable configuration/
schedules/export stay JSON; mutable organizational metadata and tab placement may use a separate
worker-owned app-state database. Define field authority and captured execution/approval boundaries
before claiming atomic Move chat; a database transaction cannot atomically update run JSON too.
Full transcript migration is a separate option. The operator shelved this outside the active
update batch. No benchmark, migration decision, implementation or build is authorized.
See [future ideas](planned-updates.md#future-ideas--shelved-outside-the-active-update-batch).

**October 13 Persist browser tab intake — queue only:** BF-2026-10-13-08 requests a Persist tab
toggle: prevent automatic unloading and exclude those tabs before normal retained-set/quota
selection. Desktop currently protects six newest records plus active/agent/audio/download work
and retires older eligible views after an hour. Remember persistence through restore/move,
retain truthful loaded-resource totals and review manual/native/owner-host lifecycle scope.
See [queued scope](planned-updates.md). No implementation/build/rollout authorized.

**October 13 Send tab picker intake — queue only:** BF-2026-10-13-07 requests labelled Workspaces
and Chats sections in the destination picker, each most-recent first, while retaining Application
tabs/Team Tools choices and existing transfer rules. The screenshot/current implementation use
a mixed flat list in tab order. Do not reorder actual tabs or confuse this presentation change
with Move chat membership. See [queued scope](planned-updates.md). No build/runtime changes.

**October 13 Move chat intake — queue only:** BF-2026-10-13-06 requests a Move button immediately
left of Archive, styled like existing lifecycle buttons, with a workspace picker and real chat
membership/tab relocation into the target workspace nav. Desktop/web/mobile parity is required.
Keep effective per-chat run options/configuration; current workspace inheritance and approval
identity mean this is not a tab-parent/ID-only change. Existing Send to workspace only opens the
current workspace. Same-owner destinations by default; no silent execution-host transfer or turn
interruption. See [queued scope](planned-updates.md). No implementation/build/rollout authorized.

**October 13 redirect-history intake — queue only:** BF-2026-10-13-05 records Back/swipe returning
to the same page after ADO adds `view=results`. Current direction is platform-specific: Electron
desktops use the proposed five-second Accept/Reject redirect banner (timeout follows; Back
cancels), while iOS/iPadOS uses history reconciliation without a banner. Native redirects and
replaceState update their existing entry/final URL; real push/filter navigations stay traversable.
Both retain original requested destinations as recoverable provenance, including login deep links.
The old identical native-banner proposal is superseded, not an implementation requirement.
Exact ADO behavior remains unverified. Scope/references/acceptance are in [future intake](planned-updates.md).
No runtime/build/rollout is authorized.

**October 13 future-update intake — queue only:** BF-2026-10-13-04 proposes required, visible
Proteus feature awareness for chat agents, with a compact core/capability index and optional
on-demand feature/tool loading. Review options within the existing context/details interface;
no full redesign or runtime implementation/build/rollout is authorized. Read-only inspection
confirms provider-injected app guidance and partial browser/document/integration tools already
exist independently of workspace files, with provider/runtime differences. The full requested
chat/workspace/approval/log/notification surface is not yet supplied. See [queued scope](planned-updates.md).

**October 13 browser tab stability authorized:** The operator reports title/size flicker,
flashing tab strips and changing order on both Mac desktops. 0.2.14 preserves restored titles,
reconciles unloaded title snapshots, avoids unchanged strip reconstruction and protects a user
reorder during awaited navigation. Mutable navigation snapshots are detached and overlapping
scope applications remain guarded. See [current ledger](2026-10-13-tab-stability.md) for tests
and per-Mac status; both desktops are installed/live-verified on signed `dfad6e187477`. The second Mac’s single
waiting chat was interrupted only after explicit operator approval, with history retained. 580 tests,
checks and signed tab/Team/package acceptance pass. Current data/order/retry receipts survive.

**October 13 logs/browser correction authorized:** The operator approved building the fresh list
with a separate rotating log database and added broken browsing/link clicks. Implemented in
0.2.13: worker-owned SQLite logs (up to 2,000 entries), expandable details/cursor pages and
protection of page-initiated navigation from stale history polling. Primary desktop signed
`61555b94efec` is installed/live-verified, retaining all 17 run files and 5,933 protected retry
receipts with private consistent backups. 579 Node tests/checks, 81 isolated PHP tests, 108 native
unit tests and both native log UI rehearsals pass; final signed log/link/package acceptance passes.
Second desktop rollout completed with 0.2.14; production web and physical-device rollout remain pending. See [current ledger](2026-10-13-logs-browser.md).

**Historical October 13 fresh intake — superseded by approval above:** The operator started a new bug fix / feature list
and instructed **do not build until told to do so**. BF-2026-10-13-01 queues compact log headers,
expandable full diagnostic details and storage/API/UI pagination. Read-only inspection confirms
local activity is currently bounded JSON with 1,000-character messages; a dedicated worker-owned
SQLite activity/log store is proposed, not implemented or approved. See [planned updates](planned-updates.md).
Historical release authorizations below do not authorize implementation/build/rollout of this batch.

**Latest popup correction:** Local desktop `68095bceb17e` includes the Internet Search input-fill fix and prior Team/startup corrections. Signed-package and three-size popup UI checks pass; current data and retry receipts are preserved. HC newest exact transfer dispatched for staging; its work is idle, but destination resume confirmation remains pending after cross-chat evidence lookup failed. See [release ledger](2026-10-12-unified-browser.md).

**October 12 unified browser release — installed acceptance in progress:** The approved design and queued fixes are implemented. Corrected local desktop `88eb46f0db39` is installed and restored-chat UI verified, including the duplicate restored-browser-view startup correction and Team Tools browser preservation. Web release `20261013T063152Z` is live with recovery and parity checks. Physical iPad/iPhone 2610.12.4 are installed and launched; computer-native launch and live owner-history controls are verified. The user resumed HC installation after investigating Team Tools browser flashing on its current build; the old-build observation is saved and final `88eb46f0db39` is fully staged/hash/signature verified there. HC replacement waits on a live Copilot permission turn and destination confirmation after cross-chat authorization lookup failed. Preserve all data and retry protections. The corrected signed desktop/source pair is retained privately; do not install superseded `d2eacd78cf87`. See the [release ledger](2026-10-12-unified-browser.md) for tests and per-target limits. This supersedes historical design holds below.

**Historical October 12 direction — superseded by approval above:** Further fixes, builds and deployments are paused
pending the [unified browser synchronization proposal](browser-sync-design.md). New cross-device
history/unload, physical gesture and account/profile failures are recorded there. The subsequent
website-account-connected reply resolves an earlier sign-in question only; it neither lifts the
hold nor verifies history. Historical authorizations below do not override this direction.

**Historical chat interface intake — now implemented; rollout below:** Add Copy chat link to desktop/web tab
context menus and native long-press menus. Introduce a separate Run files & folders box below
authorization, ordered run record, provider session folder, starting folder, additional folders;
preserve actions and platform parity. See [planned updates](planned-updates.md). Included in the approved unified browser release.

**Historical agent browser placement intake — now implemented:** Workspace chats should open agent-created
browser tabs in their workspace automatically, with discoverable explicit application/workspace/
chat destination support. Inspection confirms the tool has no destination argument and desktop
agent creation defaults to the run ID without workspace resolution. Workspace placement and explicit application placement now pass live Chromium rehearsal. Details and acceptance are in planned updates.

**Historical workspace evidence — corrected in the unified browser release:** Read-only inspection of the operator-specified private
run accounts for four unexpected top-level research tabs; browser results use a run parent ID
despite saved workspace association. Accessibility snapshots read live pages. Separate confirmed
code defect: desktop peer index drops workspaceId required by the workspace chat-list filter,
explaining empty remote lists while workspace tabs synchronize. Preserve these as two linked
issues in planned updates; the approval above authorizes their implementation and rollout.

**October 12 assembly/UI correction — desktops installed:** The user authorized remote-state optimization,
BF-2026-10-12-01–04 and updates on both desktops. The collection-only queue hold is lifted.
Native tab icons plus browser history/gesture follow-up are included. Both desktops are live-verified
on signed `dcb5e9040a88`, with data/retry continuity preserved. HC mean remote-state assembly
improved from 121 to 16 ms; no >1-second stalls appeared in its 140-second sample. Native
2610.12.3 passed 92 unit cases plus focused UI acceptance and is installed on the primary
computer with launch, restored tabs and view navigation verified after operator confirmation.
Foreground acceptance now verifies HC chat connectivity, website navigation, Back/Forward and
unload/reload history. Both physical devices are installed/launch/preservation-verified on .3.
Shared history awaits website-account sign-in; physical gesture acceptance remains with the operator.
Production web is verified on `0.2.12-20261012T210124Z`. The restricted SSH update route is
installed and live read-only/retry/refusal checks pass; use [web updates](web-updates.md). Source changes, tests and rollout status
are tracked in [current ledger](2026-10-12-state-assembly.md). The full periodic
spinning-cursor pause is not yet causally resolved; retain that limitation.

**Scheduler correction installed on both desktops:** Signed 0.2.12 `ec8b213d382e+dirty.b1dd22a19b42` is installed/live-verified on both computers after Codex reconnect restored HC delivery. 502 tests, static checks and signed-package acceptance pass; data/retry continuity and online relay/peers are verified. Scheduler worker failures were zero. Timing instrumentation exposed remaining HC remote-state assembly stalls (~121 ms average slow phase; event-loop delay up to 381 ms during active work), so responsiveness is not declared fully resolved. See [scheduler ledger](2026-10-12-scheduler-performance.md). Separate feature intake remains held.

**Performance follow-up under investigation:** The operator reports periodic spinning-cursor hangs and choppy scrolling on the second desktop despite the journal correction. Read-only tracing found main-process load and subsecond delays, without capturing the full hang. See the [follow-up](2026-10-12-remote-performance.md#follow-up-periodic-desktop-stall-remains-under-investigation); earlier acceptance does not mean all stalls are resolved.

**Desktop update procedure:** Follow [desktop-updates.md](desktop-updates.md) for authorized updates through an existing destination Codex chat: exact signed artifact/source, private transfer, fresh local preflight, durable backups and verified completion.

**October 12 performance correction installed and verified:** Both desktop computers run signed 0.2.12 `ec8b213d382e+dirty.ef08cda12e87`. Worker-owned incremental SQLite receipts retain retry protections and original JSON; normalized tab sync suppresses redundant mutations. History persistence and process polling no longer block the main loop. All 482 Node tests, static checks, desktop/web integration and signed-package migration/restart acceptance pass. Both restored interfaces/relays and saved data passed checks; each idle sample recorded zero journal writes. See [performance ledger](2026-10-12-remote-performance.md) for evidence and recovery boundaries. The separate activity-card design hold is unchanged.

**October 12 missing-folder chat correction:** Missing supplemental folders no longer abort context capture/chat creation; omissions appear as system warnings and configured paths remain intact. Remote starting-folder validation also tolerates missing siblings. 442 Node tests/check, isolated desktop missing-folder rehearsal and signed-package smoke pass. Both computers installed/connected on **bbf0630ac8a7**, with app data and current workspace mappings preserved. See [missing-folder ledger](2026-10-12-missing-folders.md). Web/mobile benefit through the owner host. Starting folder and explicit main-agent checks remain strict.

**October 12 native browser correction:** Build **2610.12.2** is installed on the primary computer. Empty shared-tab placeholders no longer erase local navigation. Both simulators pass 80 native tests and the browser UI regression; 440 Node tests and static checks pass. Installed launch/version and chat browsing verified after macOS approval. Live-host sync acceptance remains limited by a host-confirmation timeout; repeated empty-response sync is covered by simulator UI tests. Desktop/web rollout below remains current. See the [browser correction ledger](2026-10-12-native-browser-sync.md).

**October 12 interface polish — latest desktop/web rollout:** Both computers now run signed
0.2.12 `ec8b213d382e+dirty.f03d25e4cdc1`, with live folder/menu/name/count checks and preserved
configuration, chat data, tabs and pairings. Production web is updated to
`0.2.12-20261012T071849Z`: recovery/restore verified, 14 endpoint checks passed and served assets
match the tested release. Tests: 440 Node, 80 Laravel, 78 native tests on each simulator plus
focused desktop/web/native UI tests. Proteus iPad on the primary computer is installed and
responsive-launch verified on 0.2.12 / 2610.12.1 after restarting a suspended first launch.
Physical devices retain 2610.11.1. Full status is tracked in the
[interface polish ledger](2026-10-12-interface-polish.md). Earlier status notes below are historical.

**October 12 rollout follow-up:** Build Mac now has the corrected 0.2.12 build
`ec8b213d382e+dirty.b0a14294e2c1`: clear expandable folder groups, category buttons above the filter,
scan-count separator and shared 2px navigation underline. Signed package and live UI verified;
65,480 app-data files preserved through replacement. Physical iPad and iPhone **0.2.12 /
2610.11.1** are installed/launch-verified; seven protected files and saved destinations retained
on each device. iPhone connectivity recovered on retry without resetting pairing.
HC upgraded through the existing Codex chat to the same verified build after explicit private-GitHub
transfer approval: both workspaces, 53 tabs, five pairings and approval rules retained; relay online. See the [release ledger](2026-10-11-workspaces-release.md) for current status.

**0.2.12 installed and verified on this Mac (October 12):** The approved Workspaces/backlog
batch is implemented. Proteus iPad was updated first, then desktop Proteus; both are launch-verified.
Node 435, Laravel 80 and native 76 tests per simulator passed, along with UI and signed-package
checks. This initial acceptance preceded the physical-device rollout recorded above; production
web remains unchanged. See the
[current release ledger](2026-10-11-workspaces-release.md) for evidence and limits. Historical
queued/held statements below describe earlier planning and are superseded for this batch.

**October 11 full batch authorized:** The operator approved implementation and tests for the entire
BF-2026-10-10-01–17 backlog, with Workspaces superseding Projects. Preserve existing styling/features.
Add fully configured local workspace Copy and consistent Starting folder labels. Test this Mac,
web and mobile simulators; update Proteus iPad on this Mac first. Physical iPad/iPhone updates
wait for the next instruction. [Current release ledger](2026-10-11-workspaces-release.md) supersedes
historical design/build holds below; distinguish implementation, verification and installation.

# Agent handoff

**October 12 intake item 04 — queued only:** BF-2026-10-12-04 records Proteus alert-banner
**View logs** doing nothing. Expected: open the appropriate Logs page and reveal the related
entry when available; fall back to the page if no exact entry exists. Alert type/client coverage
and cause are unverified. The fresh-release collection-only/build hold remains active.

**October 12 intake item 03 — queued only:** BF-2026-10-12-03 requests **Open in new Proteus
tab** insert the browser tab immediately to the right of its initiating tab, in that tab's
navigation container, instead of at the end. Preserve other tabs' order and existing routing,
profile/session and selection behavior. New-release collection-only/build hold remains active.

**October 12 intake item 02 — queued only:** Remote desktop chats reportedly omit the local
Working spinner/message despite recognizing active work. BF-2026-10-12-02 requests matching
status and queue/steer guidance driven by owner-host turn state, with existing action availability.
Screenshot confirms the local reference; remote reproduction/cause remain unverified. The new
release's collection-only/build hold continues; no application changes.

**October 12 fresh release intake — hold:** The operator started a new bug/feature list and
explicitly withheld builds until further instruction. BF-2026-10-12-01 queues shared desktop/
iPad/iPhone activity presentation: desktop's contained tool/approval entries, linked original
requests, tool-call references and per-tool completion timestamps/durations; native's contiguous
tools/system/approvals grouping between user/model messages, with distinct darker system boxes.
Requested proposed desktop/iPad comparison uses synthetic events. Collection/design only;
the operator clarified message-detail/relationship parity within each platform's existing design,
especially iPhone's different native layout. No full visual redesign or identical styling requested.
No runtime implementation, build, install or deployment. Earlier release approvals do not
authorize this fresh batch. See [new intake](planned-updates.md#october-12-new-release-intake--collection-only).

**October 11 revised Workspaces design — current direction:** The operator rejected the first
preview. Workspaces is a feature page with seven recent sidebar entries and no feature tab.
Opening a workspace creates its named main tab; its pinned Workspace child contains Chats /
Configuration button pages, with expandable configuration sections. Master Chats opens chat tabs
in main navigation; workspace Chats opens them inside the workspace. Same chat identity in both;
right-click Send to workspace deduplicates the workspace representation. Each workspace belongs
to one machine, synced for access elsewhere; another machine gets its own configuration copy.
Preserve existing configuration labels/modes/controls and BF-12 alphabetical folder sections/master
filter. Add per-root Refresh. All normal tools remain available; remove feature enable switches.
See [current design](workspaces-design.md), BF-17, and the current release ledger for implementation/verification.

**October 11 native iPad client on Mac:** The unchanged .5 iPad release is installed as
**Proteus iPad**, alongside the existing desktop app. The operator authorized its first launch
in macOS Security settings and confirmed it running; both processes were independently verified.
The Mac-compatible profile expires October 18 at 16:38 MDT and uses the existing Omi certificate.
No source implementation or certificate change. See `apple-build.md`; relay/account acceptance
is separate, and the feature hold below remains in effect.

**October 11 iPad recovery completed:** The same validated 0.2.11 / 2610.10.5 release is now
installed in place and launch/process-verified on iPad. Seven protected files were byte-identical
before launch and destinations retained afterward. The iPad profile expires October 18 at
16:24 MDT, using the existing Omi certificate. No certificate or Omi/iPhone change. Private
backups/receipts remain outside Git; see `apple-build.md`. The feature batch below remains held.

**October 11 iPhone signing recovery:** Re-signed the validated native 0.2.11 / 2610.10.5 artifact
and installed it in place on iPhone. Launch/process checks passed; seven protected files were
unchanged before launch and destinations retained afterward. Renewed profile expires October 18
at 00:47 MDT, using the same existing certificate as the recent Omi deployment. Omi and iPad
were not changed. Account checks now require Mac unlock first; after unlock, inspect the existing
Xcode account/device before treating CLI “No Accounts” as missing setup. See `apple-build.md`.
This recovery does not authorize the held feature batch below.

**October 10 new planning batch — hold:** The operator started a new issue/feature plan and
explicitly withheld implementation/build authorization. BF-2026-10-10-01–17 cover Ghostery
Browser Preferences opening Resources, Update Ghostery filters appearing to do nothing,
Chrome Web Store installation without manual folder handling, new tabs from menus/links retaining
the source navigation area (same chat, top application navigation, Team as applicable), and choppy
browser scrolling, plus a screenshot-confirmed gap beneath the website chat composer instead of
bottom docking, and an Internet Search dialog 30% wider / 40% taller with added space assigned
to its message box. BF-08 adds recurring main-process exceptions when moving a browser tab to an
Internet Search chat: both `onBeforeRequest` (line 82) and `onHeadersReceived` (line 78) dereference
`tab.view?.webContents.id`. Screenshot/source match is confirmed; lifecycle trigger remains unverified.
The blocking preload wheel listener is a performance lead, not a confirmed scrolling cause.
BF-09 limits link-hover status popups to one line, allowing the full browser width within edge
margins and truncating long addresses with an ellipsis.
BF-10 confirms Claude input accounting drops cache-read/cache-creation fields while labeling
uncached input as total Input tokens. The affected record has nonzero cached metadata; differing
summary scopes require reconciliation before historical backfill. No usage values saved here.
BF-11 records desktop history rapidly shifting up/down while typing; inspect composer sizing and
transcript resize/scroll-following interactions. Cause remains unconfirmed; coordinate with BF-06.
BF-12's operator-selected design is **Folder sections**, with folders/items alphabetical and
the master filter searching all Instructions/Skills/Agents/MCPs sections. The operator explicitly
reaffirmed do not build yet. [The preview](design/2026-10-10/artifact-folders.html) uses synthetic
sources; Folder sidebar remains unselected review history. Browser rehearsal covers filtering,
collapse/type/scope/narrow layouts. Production implementation remains held; no source files
or real loading rules reorganized. Design approval is not implementation/build authorization.
BF-13 adds address-bar filtering of recent history as typed, multiword-query **Search with…**
engine options and Enter using the configured default engine. Search chooser/default persistence
remain queued; preserve the current profile and source container. No application changes authorized.
BF-14 revisits Projects with a [design proposal](projects-design.md) and synthetic desktop/phone
[interactive preview](design/2026-10-10/projects.html). Projects own chats/tabs and inherited setup;
existing Workspaces remain reusable presets. Browser context stays in the project, and cross-device
sync distinguishes portable descriptors/configuration from host-local sessions/permissions.
Design review only; proposal acceptance and all production work remain pending.
The operator has now paused Projects here to continue it separately. BF-15 independently queues
whole-folder trust for one chat. Current pending-request folder trust saves workspace-wide grants;
chat-only auto-approval adds no folder access, and chat details lacks a folder grant editor.
Plan recursive read/read-write grants with continuation/restart persistence and revocation, without
affecting other chats/workspaces. Historical removal is unconfirmed. No permission changes authorized.
BF-16 (October 11) confirms a global discovery counter exhausted by an earlier root immediately
rejects later roots with a misleading 60,000-folder warning. Installed scanner matches source;
isolated scanning of the affected later root succeeds. Dependency/cache/generated copies inflate
earlier traversal. Plan per-root fairness, accurate partial status, configurable exclusions and
background/cached scans; separate mode saves from rescans. Starting-folder choices come from
workspace/chat roots, not the source library or recursive discovery. All runtime changes remain held.
October 11 follow-up: operator accepted BF-16's configurable exclusions and discovery recommendations
but immediately said **wait to build**. Work remains queued; no source implementation/build started.
Drop the proposed Use in this chat feature. Add Set as starting folder to BF-12 source-folder headers,
with an explicit chat/workspace target and unchanged trust/loading modes. Projects remains paused.
Intake, source leads,
feasibility references and acceptance criteria are in [planned updates](planned-updates.md).
Documentation and the explicitly requested standalone design preview only; no production runtime
changes, builds, installs or deployments. Historical release
approvals below do not authorize this batch. Extension-store feasibility is distinct from
verified compatibility of each extension.

**October 10 long-chat follow-up:** Adaptive meaningful-row pagination, ahead-of-scroll cache loading, lazy activity bodies, native composer-inset bottom restoration, one green directional expander, taller desktop/web New chat and stacked dark runtime/token values are implemented. Build Mac, web, iPhone and iPad have verified installations; HC has the latest signed artifact and retains its pending-run hold. See [current evidence](2026-10-10-mobile-history.md). Native .5 is installed on both devices with earlier history preparation; desktop/web paging remains unchanged after favorable operator feedback. Browser errors use a verified transient notification/Logs implementation. The repeated Build Mac command-limit report remains unexplained by the inspected 771-entry receipt log. The 40% size reduction was withdrawn; original sizes remain.

> **Acceptance reopened — October 6 evening:** The operator rejected the delivered UI.
> Read [the complete acceptance audit](2026-10-07-acceptance-audit.md) before relying on
> the historical completion claims below. It reviews all 22 + 28 build items and current reports;
> working-tree corrections are not installed release acceptance.

## October 9 follow-up issue queue

**0.2.11 production integration:** All BF-04–39 changes are included in the current source and fresh packages, including approved composer/details designs and automatic preview bundling. Historical paragraphs saying queued-only are intake evidence, superseded by [the full release ledger](2026-10-10-full-chat-release.md). Verify each actual installation separately.

**Corrected release scope — October 10:** The operator rejected the partial installation and
explicitly required **all changes queued in this whole chat**, including BF-25–37 and BF-39.
The earlier assumption that only BF-04–24 plus typing belonged in the rollout was wrong. The
approved prototypes are now integrated into production desktop/remote/web and native clients;
automatic preview bundling is also included. Track implementation, verification and deployment
separately in [the full-chat release ledger](2026-10-10-full-chat-release.md). Do not treat the
previous 0.2.10 installation receipt as completion of this release.

**Current rollout authorization — October 10:** The operator lifted the build hold and explicitly
approved building/installing on Work Mac, Build Mac, iPad and iPhone if available. The referenced
Codex build thread was read: it confirms 0.2.10 signed/staged and not deployed. Native typing
postdates that build. Current preparation covers BF-04–39, including the approved production designs and automatic previews. Preserve
signing, app data and pairing; install Build Mac last with an external handoff because this
chat's runner is hosted by the app being replaced. Record installed evidence separately from
build receipts. The previous hold and old deployment-separate notes below are historical.

October 10 full release evidence: [current ledger](2026-10-10-full-chat-release.md). Fresh 0.2.11
Mac and native 2610.10.2 packages are signed with the original certificates. Node 404, native 69,
Laravel 80 / 717 assertions and isolated desktop/web/phone/tablet acceptance checks passed.
The historical 0.2.10 physical installations lack this full scope. Build Mac, iPhone and iPad
now have verified 0.2.11 installations. Web release `20261010T160437Z` is deployed with 9,214
file hashes and 14 endpoint checks passed. HC has verified its signed installer but remains on
0.2.9 pending the operator’s choice about one awaiting-input chat and three queued runs.
Native development signing still expires October 10 at 17:29 MDT.

BF-2026-10-09-39 queues automatic sharing of chat-linked localhost previews through the encrypted
relay, including previews opened by a locally originated Mac chat. Proteus owns asset bundling,
versioning and updates; agents should not need custom packaging. See the acceptance contract in
`planned-updates.md`. Production 0.2.11 automatically bundles these previews; the older shared
HTML copies remain design-review history. Static snapshot delivery does not forward host APIs or HMR.

BF-2026-10-09-38 is separately authorized for implementation: native typing lag. `NativeReplyDraft`
and its observing composer child isolate text edits from `ChatView`/loaded-event scans. Quiet
text-draft writes preserve immediate in-memory save; other draft actions still notify. Automatic
cache encoding/encryption now runs on a serial utility queue; lifecycle flush/delete retain order.
Native long-chat typing and persistence verification passed; no physical install claimed.
The final iPhone simulator run passed 33 native unit tests, keyboard Send and both long-history
typing cases. Final iPad testing passed with those same compiled binaries using
`test-without-building`; no new build was started under the hold. 402 Node tests and static checks
passed. Full verification/limits: `2026-10-09-native-typing.md`.

Remote design review: `docs/design/2026-10-09/shared-previews.md` links the self-contained
desktop/web and adaptive mobile HTML documents. The existing encrypted document transport can
carry them without a localhost HTTP proxy; CSS and attachment-picker scripts are bundled into
`desktop-web-composer.shared.html`. Rebuild after design changes with the sibling
`build-shared-preview.mjs`. HTML client support is source-confirmed; installed/physical remote
delivery remains unverified. No relay or application behavior changed.

BF-2026-10-09-25 records the operator's iPad **Choose photos** attachment action doing nothing.
Queued for investigation only; no fix/build/deployment. Both native attachment menus embed
`PhotosPicker` inside `Menu`, a presentation lead rather than a confirmed cause. See
`planned-updates.md` for reproduction gaps and acceptance criteria. This follow-up is separate
from the authorized BF-04–24 combined batch.

BF-2026-10-09-26 queues moving iPhone/iPad chat-level **Working** text and spinner from the top
to the bottom, after current content and above the composer. Source confirms the status row is
currently first in the conversation stack. Preserve reading position and correct run-state changes;
retain tool-specific progress. No implementation/build/deployment for this follow-up.

BF-2026-10-09-27 queues putting the iPhone/iPad attach icon on the model-selection row and
closer to the composer corner to free space. Source confirms separate rows today. Preserve
touch targets, narrow layouts and composer actions; coordinate with BF-25 photo-picker checks.
No implementation/build/deployment for this follow-up.

BF-2026-10-09-28 records the selected Send design on every platform: up-arrow icon inside a
circular button, retaining the current green color. Preserve accessibility, disabled states and
send behavior; coordinate native composer layout with BF-27. Queued only, no build/deployment.

The BF-27 adaptive composer design preview is at `docs/design/2026-10-09/adaptive-composer.html`.
The operator approved iPhone combined options, wide iPad separate Model/Level/Speed controls and narrow
iPad fallback, all in one bottom row. Idle/working toggles and options are interactive; browser
layout rehearsal passes. The latest direction keeps Attach as the old plain + with no circular
background or border, makes Steer, Send/Queue and Stop circular, and preserves existing
composer/text-box colors. Native implementation remains queued.

BF-2026-10-09-29 extends the approved adaptive layout to desktop/web: keep + at the left,
labels over Model/Level/Speed and supported Context, smaller circular actions and local desktop's
text-box colors across all three views. `docs/design/2026-10-09/desktop-web-composer.html` is a full interactive HTML
prototype using production styles and the existing attachment picker, with rendered markup
available for review. Browser rehearsal passes; application integration/build/deployment queued.

BF-30–31 extend that review model with matching local/remote/web Run details, expanded selector
hover areas, centered + hover without moving the glyph, collapsed Explanation paragraphs,
larger runtime/smaller input-output tokens directly beneath it, visible/copyable paths and disabled
remote/web local-file Open. The editor grows upward and scrolls at a measured 60% chat-area cap.
Rehearsal checks pass; production integration remains queued.

BF-32–36 queue the native follow-ups: headings against the nav border, missing Live Browser
divider, unavailable/unreliable reorder, duplicate desktop-origin tabs on refresh, and repeated
native website sign-ins. Source already has reorder and persistent profile stores; affected-device
behavior remains unverified. Same-device/profile session sharing is distinct from cookie sync
across devices. See `planned-updates.md`; no native application edits or device changes here.

BF-2026-10-09-37 queues using the web Home, Workspaces and Internet Searches SVGs on desktop.
The review page includes the exact current web artwork; use the Blade SVGs, not Unicode section
fallbacks. Application integration/build/deployment remains queued.

## October 9 combined update — implementation/build authorized

Current implementation, verification and build status: [October 9 combined ledger](2026-10-09-combined-update.md).
The individual intake notes below are historical and are superseded by that ledger. Deployment remains separate.

Browser design side-chat handoff adds BF-2026-10-09-21–24: authenticated profile definitions,
persistent desktop/native stores, Ghostery, Chrome-extension adapters/GPL-3, Bitwarden extension primary
with preserved CLI fallback, and native AutoFill with custom native extensions/filtering deferred.
The operator directly confirmed **Begin implementation and builds**, lifting the queue-only hold for
BF-04–24. Deployment remains separate. The staged 0.2.10 batch includes isolated per-session execution;
intake notes below are historical diagnostics, not completion claims. Preserve existing dirty changes
and installed 0.2.9 data/signing. See `planned-updates.md` for scope and validation gates.

BF-2026-10-09-20 queues automatic older-message loading on desktop local/remote, web, iPhone and iPad:
fill the viewport plus headroom, prefetch near the top and preserve reading position. Existing partial
auto-load paths need parity; remove normal load-more buttons while retaining error Retry. No build.

BF-2026-10-09-19 queues website sign-ins lost on full restart on Work Mac. The operator explicitly
ruled out disk space for this incident. A persistent Electron partition already exists and no explicit
wipe was found; investigate session-cookie policy, storage-path/flush behavior and actual restart mode.
Cause unconfirmed; no live session inspection.

BF-2026-10-09-18 records the corrected screenshot: Instructions changed / Refresh context refers to
stale source-catalog hashes, not unsaved schedule edits. Existing Refresh sources is inside the
collapsed Instructions, skills, agents & MCPs picker; queue a direct recovery action preserving drafts.
Keep BF-2026-10-09-17 as the earlier separate report. No source refresh or schedule run performed.

BF-2026-10-09-17 queues Run now rejecting a reportedly saved schedule as unsaved. The message is
the frontend dirty-state guard; save/refresh/global-draft races remain leads, not a confirmed cause.
Also reconcile draft JSON versus status badge. No actual schedule was changed or run.

BF-2026-10-09-16 queues directional Pause/Resume in Mac Connections: hide a paused host's remote
content on this Mac and suspend outgoing traffic, while retaining pairing/drafts and the reverse
connection. Existing disconnect suppresses recovery in memory but still exposes cached rows; no live
connection has been changed.

BF-2026-10-09-04 queues the browsing-history disk-full uncaught exception for the next combined
bug/feature update. The operator explicitly deferred building. Investigation confirmed `ENOSPC`
and an unguarded history-save callback; exploratory application edits were removed. Installed
0.2.9 remains unchanged. BF-2026-10-09-05 adds direct document access when the device toggle is on
and one-time desktop approval when off; BF-2026-10-09-06 is the approved 15-second top-center
notification design. BF-2026-10-09-07 adds Needs attention Chats/Notifications tabs, rich actions and
seven mixed recent unresolved sidebar items. Navigation opens lists/details, never replays banners.
Document Details shows the full disk path. BF-2026-10-09-08 reproduces clipboard image rejection
before provider selection and a bottom toast obscured by the modal top layer. BF-2026-10-09-09
queues duplicated Copilot model choices: duplicate IDs pass through current adapter/rendering, while
the affected-host raw catalog/native popup cause remains unconfirmed. BF-2026-10-09-10 queues
Internet Search defaults repeatedly loading/disappearing: source and a synthetic deferred-response
harness support a background-rerender/detached-container race, pending affected-host confirmation.
BF-2026-10-09-11 adds parallel independent chats across all providers/devices without an arbitrary Proteus cap and visible queue reasons. Current
host-wide AI serialization (including input waits) is source/test-confirmed; parallel behavior is not
implemented. Preserve one turn per session and the single runner lock. These remain queued;
BF-2026-10-09-12 queues the pinned-Chat gutter, removal of the top-nav Find icon, working browser
find dismissal and matching chat/top-strip + icons. The find X shares a selector overwritten by
document-wide tab-close binding; CSS gap and font rules also identified. No runtime changes.
BF-2026-10-09-13 queues website notification grants and alerts using the shared notification system;
the operator approved Browser Preferences for site permissions and Notifications for shared delivery/history.
Electron permission hooks are available; actual page/worker alert bridging still needs validation.
BF-2026-10-09-14 queues revealing newly opened tabs in their owning strip without resetting to the
start, preserving pinned Chat, manual scroll during refresh and page focus/drafts.
Design and diagnostic examples use synthetic data. See
`planned-updates.md` for diagnostics and acceptance criteria.

BF-2026-10-09-15 queues a persistent agent browser pointer with smooth position transitions. Current
code clears it 1.2 seconds after each operation and recreates its overlay per point; retain visibility
across tool-call gaps while tying cleanup to actual agent use. No implementation/build.

## October 9 follow-ups — 0.2.9 rollout authorized

The operator likes the native green preview and added content-edge swipes on iPhone/iPad,
desktop two-finger tab close/reopen, and web setup expansion retention. Native swipe and web
setup checks pass; desktop gestures are verified with trusted wheel input. HC's Claude upgrade completed through
its supported updater after execution became idle, without restarting Proteus. Follow-up model
picker discrepancy was stale metadata: the operator confirmed Providers refresh fixes it and declined extra new-chat refresh logic. Both Macs and physical iPhone/iPad updates are authorized, preserving data and signing. Source version is 0.2.9, native build 2610.9.1. Continue from the
[batch ledger](2026-10-08-live-browser-release.md). Build Mac, iPad and iPhone have verified 0.2.9 installations. HC also has a verified 0.2.9 installation from approved artifact commit `a4d6c0ae4417134cb63e918d17cd0f75a44724dc`. Original signer and saved state are preserved; window, relay and all three providers pass readiness checks. Both Macs, iPad and iPhone are now updated.

## October 8 live browser and native design — implementation authorized

The operator authorized implementation/build of BF-2026-10-08-07–16, including the prior queued
fixes, Live Browser viewing, native green styling, iPad navigation, categorized recents/running
indicators and Claude catalog investigation. Preview native styling in simulators before full
integration/device updates. Read [the current ledger](2026-10-08-live-browser-release.md).
Prior 0.2.8 working-tree edits are preserved; installed acceptance remains separate. Source work,
395 Node tests, desktop/web synthetic checks and native previews now exist; consult the ledger
for exact coverage and review gates. Nothing from this batch is installed.

## October 8 account health and chat release

The earlier release request authorized implementation, build and deployment and superseded its
preceding queue-only hold; the newer implementation batch above is now current. Read [the current release ledger](2026-10-08-account-chat-release.md)
for implemented, verified and installed boundaries. Source is 0.2.8; native build is 2610.8.1.
Queue editing, focused Enter-answer dismissal, complete approval options, connection notices and
browser refresh corrections are implemented. Accounts & Integrations now owns MCP consumer
health and context metadata; Providers owns model sign-in, Mac Connections owns device transport,
and Proteus Account & Security owns website identity. Website profiles are read-only, with checks
and supported automatic recovery delegated to the owning Mac.

The account design is only partially implemented: isolated multi-identity credential selection,
independent resource/identity probes, expiry-driven renewal and grouped notifications still need
adapter support. No current adapter advertises isolated switching. Agents can list their chat's
selected consumers and explicit resource metadata and request verification. Do not claim browser
SSO, CLI login and MCP credentials are interchangeable. Native simulator validation is now working;
Build Mac and website are deployed at 0.2.8. The signed native artifact and three focused
simulator flows pass; physical iPhone/iPad 0.2.8 (2610.8.1) installation and launch are verified,
with data/preferences preserved. Work Mac is also installed and running 0.2.8, with original signing,
app-data continuity and all three model-provider readiness checks verified. HC's initial stale
loading/blank display cleared after one idle-guarded restart of the unchanged signed app; the
normal window and original chat are restored. The initial display cause remains undiagnosed.
Actual Jira flicker remains a live check.

## October 7 desktop tab-layout correction

0.2.7 moves the child-tab strip outside view-specific padding and scrolling. Build Mac has a verified 0.2.7 installation; HC has verified staging but awaits an idle terminal and direct approval in its installer chat. Both Mac installations are authorized; [the tab-layout release ledger](2026-10-07-tab-layout-release.md) tracks validation and deployment. HC has now completed its verified 0.2.6 installation.

## October 7 search and chat release

The operator superseded the post-0.2.5 deployment hold with “build it, deploy it, validate it”,
then added approval details, document tabs, rename persistence, Enter-to-send and queued steering.
These changes are implemented in source `cb1d0225`. Build Mac, website, iPhone and iPad
have verified 0.2.6 installations. HC subsequently completed its approved, verified 0.2.6 installation. Start with
[the search release ledger](2026-10-07-search-release.md) for validation and per-target installation
status. Source completion is separate from deployment and live-provider acceptance.

## October 7 follow-up implementation

The operator authorized build and installation of BF-2026-10-07-18–28, including browser resource
cleanup/resumption, incremental history, inactive-tab throttling, remote disconnect layout and
overview selection. Read [the follow-up release ledger](2026-10-07-followup-release.md) for current
validation/install status. Build Mac has a verified 0.2.5 app/data-continuity receipt;
iPhone/iPad are installed at 0.2.5 (2610.7.2), and website release `20261008T003911Z` is live.
HC has independently verified the signed update but still requires confirmation in its own chat
because it cannot access the originating approval. Two live warning observations remain open in the ledger.

## October 7 implementation work

The 0.2.4 source work is tracked in [the implementation ledger](2026-10-07-implementation.md).
Use its verification and deployment columns. Both Macs, website, iPhone and iPad now have
verified 0.2.4 installations (native 2610.7.1). The historical 0.2.3 receipts below describe earlier
baselines. Projects are explicitly deferred by the operator.

## October 7 next-version intake

The operator requested a planning PR containing 17 new queued items and the approved new-chat
design. Start with [the October 7 build handoff](2026-10-07-build-handoff.md) and BF-2026-10-07-01
through BF-2026-10-07-17 in `planned-updates.md`. This checkpoint changes documentation and the
design sample only. Reconcile the installed/current implementation branches before building;
none of these requested fixes is certified implemented or verified by this planning PR.


## October 7 morning verification

The physical iPad installed and launched signed **0.2.3 (2610.6.4)** at 13:30 UTC. Fresh
checks preserved six data files, preferences, both paired Mac identities and selected destination;
installed version and running process were independently confirmed. Private receipt and backups
are retained with `Native-Stability-2610.6.4`. The iPhone remains on 2610.6.3 pending its update.

Build Mac live checks verified the unified Home/version/guide, active sidebar, Standup
name/URL/action table, Resources summary cards, Notifications panels, Copilot popup and actual
Refresh, main/chat browser address autofocus, dated/device-labelled recents, main close-left
and chat-child close back to its chat. Temporary verification tabs were closed without sending
a chat message. HC also passed allowance popup/Refresh, main address autofocus, 20 dated/device
recents and existing Standup table checks. Its remaining UI checks and Claude allowance are open.
The operator asked the HC chat to help with CLI sign-in; that flow is waiting on the remote
chat’s approval gate. Unlock alone does not restore subscription authentication.

## Late native correction — 2610.6.4

Source `684e1cb` fixes the reproduced desktop-sync `New tab` title overwrite; adds the full mobile
Home guide popup; insets iPad Home; highlights active sidebar pages; and reveals newly opened
main/chat/Team tabs while preserving ordinary strip selection offsets. Seven distinct iPad cases,
two iPhone cases, 368 Node tests and static checks pass. The signed 0.2.3 (2610.6.4) artifact
preserves the original signer, profile and entitlements, with 43 source inputs and 18 signed
bundle files verified. The first attempt stopped at the device lock before backup or app
termination. The subsequent successful iPad installation is recorded above; iPhone remains pending.

The immutable app/source, build receipt, guarded installer and simulator screenshots are retained
in the private release-recovery folder `Native-Stability-2610.6.4`, outside Git. Use its installer
after unlock; it checks ancestry plus every packaged source/bundle hash, current profile validity,
paired device, lock state and existing app before replacement, then verifies data and pairing.
Do not rebuild or reset pairing to work around a lock. The Mac checks/HC Claude reminder below
remains deferred to tomorrow. Latest details are in the acceptance audit's late-native section.

## Current October 7 correction rollout

Source `56a074d` (0.2.3) is installed on both Macs; signed runtime and continuity checks passed.
Both physical iPad/iPhone installed and launched native 2610.6.3 with data/preferences/pairing
preserved. Website release 20261007T043636Z passed 14/14 endpoint checks and public asset hashes.
368 Node tests plus static, package and focused desktop/web/native UI checks passed.

The operator deferred locked-Mac hands-on checks to tomorrow. HC Claude remains signed out;
its sign-in and allowance verification are also deferred. Include both in the end-of-session
reminder. Detailed current status, test boundaries and remaining live gates are in the
[acceptance audit](2026-10-07-acceptance-audit.md). Deployment/recovery receipts are private and
outside this repository. Historical 0.2.2/0.2.1 rollout sections below are not the current build.

## October 6 build and deployment

The prior handoff recorded the closed intake and BF-22 as implemented for 0.2.2; the new audit
identifies omissions and regressions in that claim. Read
[October 6 release](2026-10-06-release.md) for verified source checks and actual installation status,
then [the build handoff](2026-10-06-build-handoff.md) for original acceptance and design examples.
Website, both Macs, iPad and iPhone have verified 0.2.2 installations. Both Macs run the final
signed remembered-child correction; populated HC child selection survived restart, and visiting
desktop browser children synchronized live. Read the release record's remaining device/workflow
limits separately from successful installation and source validation.
The earlier 0.2.1 release records below are historical baselines.

Proteus is a local AI scheduler and resumable conversation client. The Mac owns execution,
authorization, files, sessions and browser profiles. iOS is a remote client. A relay transports
encrypted traffic and cannot execute work. organization workflows and other workflow repositories own their policy
and manifests; this repository owns the generic app and provider adapters.

## October 5 next changes implementation and rollout

Current rollout checkpoint: website release **20261006T053613Z** is live with
14/14 endpoint checks passed. Build Mac has the final signed **0.2.1** toolbar
and held-history update, revision `a65d8df542a2+dirty.803bbc240e31`, full fingerprint
`803bbc240e3186e3be7ffd7e935e6a8b2ffb7b4750952b23cd9849f2990a83da`.
Strict/deep signature and embedded source-manifest checks passed. Protected
settings, credentials, pairing, six runs and six schedules remained byte-identical;
all 12 ordered tabs, selected children and the active browser were preserved.
The integrated Node suite passed 343/343 before the final selection/redraw fixes;
those passed focused quit/relaunch (13 checks), toolbar/history and syntax checks.
Native real-gesture long-message reopen/prepend, 100-event responsiveness smoke,
and focused iPhone/iPad counts/composer/browser-history checks pass. The operator
reports iPhone unlocked; its signed **0.2.1 (2610.5.3)** update is now installed
and launched with app data/preferences/two destination identities preserved. The
operator lifted the iPad hold on October 6; iPad is now also installed and running
**0.2.1 (2610.5.3)**. Its six app-data files and preferences were preserved across
installation; both destination identities and the selected destination survived
launch. Signing, profile validity and installed version were freshly verified.
The final app-only signed delta is uploaded to the private artifact branch after
completion of the conditional Mac follow-up. Work Mac’s Codex chat verified it
and completed the in-place replacement, signature and continuity checks. HC→Personal
is online; Personal→HC remains unverified after an offline observation because
Personal is locked. A metadata-sync fallback was rejected by automatic approval
review and not retried; an unlock/status-check question is pending.
Earlier bundles/deltas are superseded. The chronological records below are
historical baselines; `next-changes-release.md` records rollout and limitations.


The operator has lifted the general queue/build hold and authorized implementation
of all 26 next-change items using GPT-6 Sol subagents at medium effort, with updates
installed as ready. Website backups/uploads are approved; iPad, Work Mac and Personal
Mac were reported unlocked. Recheck current state before installation and preserve
app data, pairing, credentials and signing. The separate More actions concept and
unrelated historical deferred scope remain deferred. See `next-changes-release.md`
for current ownership, acceptance and deployment receipts. The installed release
state below remains the baseline until new receipts establish updates.

Before the hold, item 19 produced uncommitted source edits in `public/app.js`,
`public/features/tools/team-tools.js`, `public/style.css`, new `public/features/browser/browser-toolbar.js` and a
new `test/browser-toolbar-ui.mjs`. Main/chat/Team toolbars now share an icon-only
Agent access control inside a lighter address field. Off has no box; on uses an
accent fill and dark icon. Team access state follows browser updates; clicking an
owned but unshared tab's lit control is intended to revoke rather than share it.
No live browser permission was changed by this work.

`npm run check` and 340/340 Node tests passed. Disposable Electron testing used a
mock Keychain, synthetic pages and a separate app-data directory. Main/chat checks
passed before the script failed in Team testing due to elements being replaced
while reading styles/taking screenshots. Final run failed during Team screenshot
capture; full Team toggle/ownership and minimum-width checks remain unverified.
The isolated process has exited. Preserve these edits for the combined change set;
do not describe the partial source work as installed or fully UI-verified.

## Latest release state

The final **0.2.0** Mac/native follow-up build uses
`d24bd8a3904f3370044410b2fb4a306e24f269cd`. It includes 256-file/32-MiB guarded
attachment batches, bounded Claude MCP status settling and website chat-title persistence.
The integrated Node suite passed 340/340, `npm run check` passed, and native follow-up
validation passed 53/53 unit tests plus three focused iPhone/iPad viewer tests. Build Mac
and both physical iOS devices are installed in place from this commit, preserving signing,
app data and destination identities. The original 0.2.0 website release
`20261005T221822Z` and Home correction `20261005T224447Z` passed their separate 14/14
audits. Website release `20261005T232043Z` from `d24bd8a` verified 9,212 files and preserved
configuration, schema and nutrition state; its 23:34:50 UTC audit passed 14/14 checks. The web-only
Activity classifier correction `2355d6bd004d3743bf79566937e1e32697e354bd` then
deployed as `20261005T234233Z`, preserved the same 9,212 files and protected state,
and passed 14/14 health checks at 23:45:35 UTC. The actual HC chat showed five grouped
Activity entries with approval counts and no standalone Auto-approved entry. Work Mac final
reinstall/live Claude readiness check remains pending. Its installer Codex-app task showed
Thinking for roughly twenty minutes; the operator asked to Stop it, with completion not yet
confirmed. The earlier installed 0.2.0/pairing receipts remain valid but do not establish
follow-up acceptance. Read
`content-workspace-release.md` for receipts and remaining gates. Multi-provider orchestration
and Safari-style browser tab groups remain deferred.

The operator approved attachment delivery after reviewing the exact-file/destination/provider
Confirm Send workflow. Uploading is not authorization to execute or send. Durable accepted proof
binds the actual chat, peer, provider, message and file hashes; first-message execution remains
ineligible until that proof is committed. Only synthetic attachments and fake providers are used
in validation. Supported formats are capability-reported, with explicit unsupported-format errors.

Remote documents use host/chat-bound IDs, a separate default-off View chat documents grant and
short-lived trusted-host approval of the exact version for the requesting device. Approval covers
bounded referenced raster assets; relative document links request their own approval. Recheck the
current path/root/grant/content version on every read. Persist descriptors, not content or preview
grants. HTML is static by default; explicit per-version Enable/Stop controls run browser JavaScript
inside isolation without network, app, Node or filesystem authority. Browser previews have no hard
CPU/memory guarantee; a runaway synchronous script may require closing its browser tab.

Cold start opens Home. Main/chat/Team content descriptors and ordering restore; browsers remain
unloaded until explicitly selected. Feature pages are sidebar destinations, not content tabs.
The six most recently touched browser tabs plus all used within one hour supersede immediate
Team unloading. Protect active/unsaved/audible/download/agent work. Optional tmux uses a private
Proteus socket, preserves unrelated sessions and stores bounded terminal output locally. Reattach
on activation or start a fresh shell when typing, never replaying previous/startup commands.
Both Macs already have tmux; no installation was necessary.

The HC login Keychain was reset after a crash. HC 0.2.0 has since launched with app data
preserved. Both desktop pairing directions passed read-only authenticated chat-index checks;
its normal macOS installed-app signature check passed without Keychain or trust changes. The
installed Claude MCP status probe sampled immediately after initialization: Safari showed
connected, while ADO/Atlassian remained pending. The bounded startup-settling source fix is in the final Mac build, but the HC reinstall and
live recheck remain pending; the earlier pending values do not establish server failure.
Separately, a Proteus Codex chat reported `Codex thread/start timed out.` Proteus gives each
Codex app-server RPC, including `thread/start`, a 45-second timeout. Selected MCP configuration
is passed to that request, so slow startup handling is plausible but unproven; the unrelated
Codex-app installer Thinking state must not be treated as the same failure. Build Mac
reported a healthy cached Codex catalog at 23:49 UTC, which says nothing conclusive about
HC. On HC resume, inspect only the failed run's event time/session assignment, selected
server names, cached provider status and app-server process/log state before any retry. No
Claude model turn was used. HC read the saved shared-account identity through `/api/app` at
23:09:32 UTC without changing credentials or scopes. Preserve existing credentials and
unreadable encrypted stores; use supported sign-in/pairing only where needed. Do not reset/delete Keychain items, weaken access controls or
introduce plaintext storage. Existing app data backups and deployment receipts remain private.

The initial Build Mac 0.2.0 install from `74da6f7` preserved ten ordered content tabs,
browser histories, settings, run/schedule files, Life account/session bytes and three incoming
pairings. Its installed UI showed Home and compact navigation, with five main and one Team
browser descriptors unloaded. The final `d24bd8a` Personal reinstall passed the guarded
idle/terminal check and preserved the then-current twelve content descriptors and order,
histories, settings, runs/schedules, Life bytes and four pairings; a later read-only snapshot
showed fourteen tabs after continued app use, not an install-preservation mismatch. Installed
Home displayed version 0.2.0/build `d24bd8a3904f`, rendered release notes and compact chrome.
The five instantiated main browser rows remained unloaded; the Team child browser descriptor
was saved without an eager BrowserView. At 23:32 UTC the authenticated chat index was
`partial:false`: five Personal and fifteen HC records, both host rows online with fresh sync.
Cached read-only allowance showed Copilot 75.1%, Codex 59%, Claude 97% five-hour/100% weekly;
no model turn or forced usage refresh occurred. Incoming-device online indicators varied by
instantaneous connection, while resource/document grants remained off. The signed package,
install and UI receipt are in `content-workspace-release.md`.

Both physical iOS devices were updated in place again from `d24bd8a` as build 2610.5.2,
with original team/profile, protected app data/preferences and both Mac destination identities
preserved. Independent installed-app and running-process checks passed. Build Mac observed
both updated clients online at 23:23:28 UTC. The earlier independent cross-Mac links were
observed at HC 22:48:32 UTC and Personal 22:49:00 UTC; no physical-device chat, upload,
notification tap or provider call was used for the final build.

Website base activation matched 9,212 files and 14/14 health checks while preserving
configuration, schema and nutrition state. The account timezone is now America/Denver, with a live 3:39 PM chat timestamp observed; automatic/device-timezone selection
remains follow-up. The later Home build-ID width correction passed its separate 14/14
post-deploy health audit at 22:49:33.926 UTC. The `d24bd8a` website deployment passed a new
14/14 audit at 23:34:50 UTC. Web-only `2355d6b` then passed 14/14 at 23:45:35 UTC, with
9,212 deploy files and protected state preserved.
The `d24bd8a` archive and live result are recorded in
`/private/tmp/proteus-web-d24-final-verification.json`; final web-only receipt is
pending its private summary. A prior ordinary isolated restore
attempt failed; a user-approved supplemental isolated restore passed, without production writes.
No live backup-state comparison is claimed.
Live Home shows a 12-character build ID with a full-ID tooltip inside the card at a
1280-pixel viewport. The d24 bounded log window had one expected `.env` denial, 18 PHP lifecycle entries,
510 known MariaDB `column_stats` warnings and one unrelated different-account login denial.
The later web-only audit had 18 PHP lifecycle entries, 552 known `column_stats` warnings,
one unrelated different-account localhost connection abort and one expected `.env` denial;
Laravel and relay Apache had no recent errors. All categories are classified, but this is
not an all-clean logs claim.

HC read five Personal and fifteen HC chat metadata records with `partial:false` around 22:52 UTC; Personal refreshed fifteen HC records at 22:54:20 UTC, also `partial:false`. Personal's
new incoming `Proteus on workstation.example.test` identity was online at 22:51:27 UTC with resource and
document grants off. No chat turn or mutation was used. See private receipts in
`content-workspace-release.md`.

## Historical installed baseline (before 0.2.0)

Before 0.2.0, Build Mac and HC ran `17719ea`, including the empty-peer startup fix, message actions,
and visiting-device history metadata. Personal verified all 104 runtime hashes, signing,
13 tabs, three incoming pairings and existing account/data preservation. HC independently
verified 104 hashes, three tabs, three incoming pairings, five disabled schedules and nine local
chats; its relay and all three providers are healthy, with no startup Keychain prompt at that
preflight. Personal → HC is now paired and saved; the desktop shows `workstation.example.test` online and
its Chats count increased from five to fifteen. HC → Personal remains blocked by Keychain
access. The operator approved both final pairing clicks, but that does not establish completion
in the blocked direction. A valid Apple Development-signed artifact of exact runtime `17719ea`
was prepared and privately transferred. At that earlier checkpoint, HC's control check became unreachable again and
no signed-install receipt had been issued. The install hold protected an active digest job; its
later outcome must be read from the subsequent receipt, not inferred from this historical note. Read `release-validation.md`
for receipts and `chat-rendering.md` for speech behavior.

Before 0.2.0, physical iPhone (05:20 UTC) and iPad (05:21 UTC) ran the native build from `1101c3c`,
installed in place with the original signer/team/profile, all 25 native inputs and six Markdown
resources verified. The update includes device-local chat timestamps, authenticated Mac-name
refresh, localized history with visiting-device metadata, and the native browser tab/toolbar
improvements. Four app-data files and preferences stayed byte-identical before launch on each
device; both destination identities and selection survived, and launch/process checks passed.
Both physical clients subsequently refreshed saved Mac names from authenticated host metadata.
At 05:22 UTC, Personal's API observed both phone and iPad online; the closed website client was
offline. Physical iPad shared-Team account consent remains unverified. The operator already
authorized the normal same-account consent flow at Proteus → Team → Connect shared Team tools;
installation and relay connectivity do not establish that acceptance.

Previously, website release `20261005T060541Z` went live, including navigation fix `7975f77`. All 9,209
manifest files matched; schema, runtime configuration and nutrition counts/hashes are unchanged.
The 06:40 UTC audit passed all 14 endpoints. Activation used the existing authenticated in-app
File Manager upload and guarded updater with the approved supplemental recovery gate; SSH key
unlock remained unavailable locally, and no authentication settings changed. The verified
`050326` recovery and previous `051822` code release remain retained. Supplemental verification
matched all 18 protected tables to exact captured SQL without production writes or a live-state
stability claim. Private receipts remain in the deployment workspace.

Live Chats now verifies All Macs with both authorized hosts, authenticated names and records,
all search/destination/provider/status/workspace/schedule/date filters, no inner chat navigation,
and the main New Chat control. The eight-member Standup list was also verified; private names
stay outside Git. Default Mac is now saved as Build Mac through the existing authorized
account API with an identity guard; a readback verified every other preference unchanged.
Website reload confirmed the selection and live Copilot/Codex/Claude allowance. Both host chat
indexes retain authenticated names. At that earlier website audit, Build Mac's screen was locked, so no native UI acceptance was
claimed from it. The later 0.2.0 installed UI receipt is listed above.

The earlier 05:39–05:41 UTC MariaDB window is fully classified: all 664 entries concern the
known `mysql.column_stats` histogram-definition mismatch. The final 06:38–06:40 window contains
7,138 messages for that same definition issue and seven other warning-word entries still
unclassified, from a complete 7,145-entry window under the 15,000-entry cap. Its sole Apache
error is the expected `.env` denial; Laravel remained empty. Server-maintenance work remains
open, and no all-clean log claim is made. Personal shared
scopes and same-account endpoints are healthy; its legacy roster was empty. Historical uploads
before visit-metadata activation are not claimed to have retained those optional fields.

The HC startup fix avoids unnecessary protected-storage access when no encrypted outgoing
state exists. The underlying Keychain item authorization/ACL problem was never modified or
proven repaired: the password unlocked login Keychain, but item authorization previously failed
even with physical input. No Keychain item, password or access rule was changed. App-only
rollback was prepared but not performed after recovery. See `credentials.md` for the boundary.

Disposable Mac tests now use a mock Keychain, isolated from real credentials; production launches
do not. Website account-persistent Mac enrollment still needs the recorded trust/custody review.
Web Push is configured with an active worker; APNs and real push delivery remain pending.
Multi-provider work is deferred. Workflow owners and schedule enablement remain unchanged.

## Read first

1. `AGENTS.md`: invariants and validation expectations.
2. `README.md`: setup, configuration locations and operating behavior.
3. `docs/architecture.md` and `docs/decisions.md`: boundaries and why they exist.
4. `CHANGELOG.md`: recent changes; `docs/planned-updates.md`: the remaining backlog.
5. The feature document relevant to your change: `providers.md`, `schedules.md`, `permissions.md`,
   `context-loading.md`, `workspaces.md`, `browser.md`, `credentials.md`, `chat-rendering.md`,
   `remote.md`, `web-remote.md`, `mobile-destinations.md`, `transcription.md`, `omi.md`,
   `terminals.md`, `markdown-picker.md`, `life.md`, or `apple-build.md`.

Git and merged PRs are the implementation history. These documents explain behavior and decisions;
they do not replace reading the relevant module. Update them when behavior changes. Never assume
that a previous conversation is available to the next agent.

## Code map

| Area | Entry points |
| --- | --- |
| Authenticated loopback API and lifecycle | `src/server.js` |
| Schedule validation, disk reads, revision conflicts | `src/services/scheduling/schedules.js`, `schemas/schedule.schema.json`, `src/cli.js` |
| Serialized AI turns, independent native job lanes, snapshots and journal | `src/engine.js`, `src/providers/turn-waiter.js` |
| Provider execution, model capabilities and refresh | `src/providers/copilot.js`, `src/providers/codex.js`, `src/providers/claude.js`, `src/models/model-catalog.js`, `src/services/telemetry/usage.js` |
| Workspace context, source delivery and tool scopes | `src/services/workspaces/context.js`, `src/services/chats/agent-tools.js`, `public/features/workspaces/context-plan.js` |
| Live tool grants and workspace authorization | `src/services/settings/permissions.js` |
| Mac forms, tabs, chat and shared controls | `public/app.js`, `public/shared/ui/features.js`, `public/features/chats/conversation.js` |
| Tool event normalization and rendering | `src/shared/tool-activity.js`, `public/features/chats/tool-presentation.js`, `ios/Proteus/Features/Chats/Views/ToolActivityView.swift` |
| Shared Markdown | `src/shared/markdown-renderer.js`, `public/markdown/`, `ios/Proteus/Shared/Views/MarkdownView.swift` |
| Electron lifecycle, menu bar and browser bridge | `desktop/main.cjs`, `desktop/browser/browser.cjs`, `src/services/browser/browser-tools.js` |
| Credential fill | `src/services/integrations/credentials.js` (desktop-only boundary) |
| Encrypted remote protocol and relay | `src/services/remote/remote.js`, `src/services/remote/remote-crypto.js`, `relay/` |
| Native UI and remote store | `ios/Proteus/`, `ios/project.yml`, `ios/Proteus.xcodeproj` |
| VS Code companion | `extensions/vscode/` |
| Local Mac package | `scripts/package-mac.mjs` |
| Transcription, Omi and native process execution | `src/services/tools/transcription.js`, `src/services/tools/omi.js`, `src/providers/local-process.js`, `public/features/tools/omi.js` |
| Configured-root Markdown picker | `src/services/workspaces/workspace-files.js`, `public/shared/ui/markdown-picker.js` |
| Ghostty VT terminal profiles and local PTYs | `src/services/tools/terminals.js`, `public/features/tools/terminals.js`, desktop IPC |
| Durable desktop tab descriptors | `desktop/windows/workspace-session.cjs`, `public/app.js` |
| Life and full website application | `src/services/life/life.js`, `public/features/tools/life.js`, `web/` |
| Reproducible Apple simulator builds/tests | `scripts/apple-build.mjs` |

## Safe development and validation

- Inspect branch/status and preserve unrelated edits. Keep changes reviewable; do not overwrite an
  operator's configuration or run an operational schedule as a generic smoke test.
- Use a fresh temporary `PROTEUS_HOME`, `PORT=0`, and a separate Electron `--user-data-dir` for UI
  tests. Packaged Mac smoke tests must also use their test-only mock Keychain switch; temporary
  profiles alone still access the production Safe Storage item. See `apple-build.md`. One process must own each data directory. `npm start` and `npm run desktop` must not both
  run against the same directory.
- Run `npm ci`, `npm test`, `npm run check`. Node integration tests bind localhost and need that
  permission in a restricted execution environment.
- Model settings: `node test/models-ui.mjs`; chat presentation: `node test/chat-ui.mjs`;
  permissions: `node test/permissions-ui.mjs`; context: `node test/context-controls-ui.mjs`.
  These use disposable data and synthetic content; do not substitute the real application home.
- Sidebar visibility/collapse and whole-tab activation: `node test/sidebar-tabs-ui.mjs` uses
  disposable app data and a real isolated restart. `appearance.showProviderUsage` is the Setup
  feature flag; `appearance.providerUsageCollapsed` independently retains the compact sidebar.
  Both save immediately. Existing hidden preferences are preserved; do not globally migrate them.
- Native UI: start `node test/mobile-host.mjs`, then use the checked-in Xcode project and an
  available simulator (`xcrun simctl list devices available`). Run the relevant `ProteusTests`
  and `ProteusUITests`; fixture ports 4328/4329 must be free. Stop the fixture afterward.
- If Markdown sources change, run `npm run markdown:build` and commit the generated bundle.
  If Xcode file/target membership changes, run `npm run ios:generate` and commit the project.
- Build the local Mac bundle with `npm run package:mac`. See `docs/mac-app.md` before installation.
- Before restarting the operator's Mac host, check for active or waiting runs. Stopping an active
  host interrupts those runs. Verify the app and remote connection after restart.
- Describe exactly what was tested, with simulator versus physical-device results distinguished.
  An iOS simulator build does not install the update on an iPhone or iPad.

## Durable state and known limits

App data lives outside Git. Inspect the configured home rather than assuming paths from another
machine. `connection.json` contains a local API bearer token: never print or commit it. Browser
profiles, pairing secrets, provider credentials, private instructions, and real run records also
stay out of commits and test fixtures.

The host serializes AI turns. Each of the three managed Omi native jobs has its own serial lane,
so native control work is not blocked behind transcription or an AI chat. It stays alive after window closure, but quitting the
app or sleeping/shutting down the Mac stops execution. There is no detached always-running daemon.
Existing chats retain schedule snapshots; editing a schedule affects future runs. The composer can
change next-turn model settings in that same chat, retaining the initial snapshot and change history. Updating
a chat's context is explicit; authorization changes apply during active turns. A completed AI
turn does not certify completion of the external workflow.

An organization workflows source manifest is not the same format as the exported Proteus schedule. Export/reconcile
through that repository's supported client workflow; see `docs/schedules.md`. Do not bake organization workflows
paths, ownership or private prompts into this app.

Native signing is machine/account configuration, not repository configuration. Use an appropriate
Apple team on the installation Mac. Do not revoke or recreate certificates as an automatic fix;
coordinate signing across machines. Remote pairing is separate from Apple signing.

See `chat-controls.md` for queue/steer semantics, `mcp-auth.md` for sign-in recovery, and `providers.md` for Codex/Claude compatibility limits. Physical iOS installation remains an explicit operation on the operator’s designated signing Mac; simulator verification does not update devices.


## October 4 — cross-client parity implemented; release acceptance in progress

The operator authorized building the queued scope, accepted Engine Room, removed the tagline,
confirmed roster/URL storage is permitted, and explicitly deferred multi-provider implementation.
Read `parity-release.md` and `ios/PARITY-VALIDATION.md` for code/tests/deployment distinctions.
The current signed native build preserves original signing and requires an unlocked-device update.
Its existing profile lacks APNs entitlement. Native shared tools require new app-scope consent;
old Life credentials are preserved until successful same-account reconsent.

No Omi owner, schedule execution gate, provider configuration, or live workflow was changed by
implementation. Source tests are not evidence of production push, actual account Team interaction,
or installed-device acceptance. Keep those pending until receipts below establish otherwise.

## October 4 daytime continuation — API-only Life and account destinations

The website account-destination release `20261004T175555Z` is deployed with one additive
migration, fresh verified restore point, exact manifest parity and unchanged nutrition hashes.
The operator's Safari profile loads the new account persistence UI. Live enrollment of both Macs
remains pending explicit confirmation of encrypted connection-key custody on the website server;
do not copy nonexportable browser keys or claim an empty browser's connection is fixed.

Build Mac now runs API-only desktop Life and the operator completed website sign-in. The app
reports ready website-api mode; native food pages show 25 items, 219 total, and next-page reads.
The legacy database configuration is archived exactly and never opened by runtime Life. All seven
tabs, three pairings, settings and disabled processing gates were preserved/restored. A migration
visibility bug and idle HTTP shutdown hang were found during acceptance and fixed with regressions.
The Transcription sidebar now uses Omi iCloud's waveform convention. Connected Setup spacing and
pending-auth feedback are installed; final restart verified the same ready API account, seven tabs,
three pairings and graceful shutdown. Native screen capture was unavailable for the final spacing
screenshot; narrow/wide source UI checks passed. See `release-validation.md` for exact evidence.

The authorized HC coordination chat has also installed runtime `68463db` and verified exact
parity, clean restart, shared relay, three pairings and unchanged tabs/settings/five schedules.
Life stays disabled there; no account keys or peer grants were created.

The iPhone was updated in place with the original identity. Its two destinations are correctly
named Work Mac and Build Mac, and its selected Build Mac authenticated connection
was observed online. Life sign-in on that physical device remains unverified. The latest iPad
build is still deferred. No Omi app, recording or processing owner changed.

Final software coverage: 232 Node tests, static checks, 68 Laravel tests/574 assertions, ten
API-backed Life UI groups, 20 web remote groups, seven account/protocol groups and focused real
restart checks. Signed-package launch/catalog passed. These results supersede earlier locked
Build Mac/iPhone installation holds, not the deferred iPad or account-enrollment acceptance.

## October 4 continuation: shared web shell, native mobile Life and desktop peers

This is the current status and supersedes the deployment/pairing statements below. The website
release is live; new Mac and mobile source is implemented and validated. At this checkpoint the
new native builds are prepared, but their in-place installation is pending the unlocked-device
acceptance step. Do not infer installation from a build or simulator test.

- Website uses shared desktop dark theme tokens, responsive sidebar and persistent section tabs.
  Existing account-scoped browser pairings to both Macs survived and each connected after release.
  Website provider meters request quota from the selected host and obey its visibility flag;
  older hosts correctly show unavailable until their provider-usage bridge is updated.
- Production release `20261004T083033Z` matched 9,193 manifest files. A freshly captured recovery
  set was restored into an independent database and verified before deployment. Existing native
  schema-v2 ledgers were checked read-only, and the reviewed additive Laravel migration registered
  them without altering original schemas or nutrition records. All three nutrition pre/post hashes
  and counts matched. A public native PKCE client is configured; it grants no account access alone.
  HTTPS/redirect/authentication/relay checks passed. The only new Apache error was the expected
  protected `.env` denial from the security smoke test. Private receipts/backup details belong to
  the separate domain operations project. Two earlier preflight file-access failures retained the
  old active site and changed no database; the canonical helper now runs a private verified copy.
- Desktop Life has richer Garage/fuel/oil cards and fixed complete-day nutrition periods alongside
  custom date filters. Original food-version references and scoped evidence remain intact. Mobile
  has native views and typed forms for the same Life account, direct website PKCE/MFA sign-in,
  Keychain credentials and retry-safe mutations. Life defaults hidden on mobile until **App setup
  → Show Life**; its account is independent of the selected Mac. Real per-device Life consent and
  production record interaction remain unverified until normal operator sign-in.
- Mobile usage comes from the connected Mac. Exact legacy **My Mac** labels hydrate from that
  authenticated host; custom names stay unchanged. The operator corrected both existing mobile
  relay addresses and confirmed connectivity. Both physical devices were then independently paired
  to Build Mac, with their previous Example Organization destination retained. The two-entry indices
  were read back and verified. Pairing keys were not extracted.
- Desktop can separately pair as a client of other Macs. New Chat defaults to This Mac every time;
  remote selection reloads that Mac's workspaces, folders, agents, skills, instructions and provider
  metadata, clearing prior selections and blocking Start while unavailable. Remote commands never
  fall back locally. History tabs put This Mac first; replies, approvals and pending-answer drafts
  are scoped to host/run/request. Peer keys stay in native safeStorage. Fresh desktop control
  pairing was distinct from already-approved website/mobile pairings and was pending operator
  confirmation at that checkpoint. The verified 0.2.0 desktop pairing outcome is recorded above.
- Browser history now persists URL/title entries and index across actual restart; form/POST state,
  agent grants and common authentication callback URLs are excluded. Hold or right-click Back/
  Forward for a native history list; stale menu selections cannot jump an unrelated entry.
- Independent review reproduced and fixed cross-host pending-answer draft transfer and invalid
  cross-provider model/default inheritance before packaging. Final destination UI tests include
  both cases. Mobile's first Markdown layout now explicitly reports its height so rich content
  appears without relying on a deferred ResizeObserver; subsequent height updates still work.

The independently managed work Mac subsequently installed runtime `14b9819` through its owning
chat and verified actual restart. All 91 runtime files matched; shared relay is online with no
errors. Its host identity, three pairings, two tabs and five schedule files were preserved. Life
remains off, no desktop peer was created, the primary checkout was untouched, and the old relay
and an app rollback remain available. The local Build Mac and physical mobile installation
holds above are still in effect; do not apply the work Mac result to them.

Validation: 212 Node tests and static checks; 59 Laravel tests / 409 assertions; 15 desktop-peer
UI groups plus three peer backend/persistence tests; 17 website remote groups; 12 website shell
checks; 13 actual-restart/history-menu groups; 15 native desktop Life groups. Native mobile has
17 focused iPhone tests (9 destinations, 5 Life, 2 usage, 1 Markdown), 16 core iPad tests, Life and
usage UI on both layouts, mobile opt-in and final pairing/start/reply/rich-code UI regressions.
All test records are disposable. Signed universal mobile build uses the existing identity/profile
and expires October 10, 2026; distribution renewal remains separate. Mac package verification
checks the overall signature, Copilot vendor identities, launch and live catalog.

Current devices became passcode-locked before deployment. Automatic approval review rejected the
physical iPhone/iPad update while locked; do not bypass it. Both signed packages passed final verification; runtime source is frozen at the reviewed feature
commit. Resume only after unlocking, privately
copy and compare each app's destination index/encrypted caches, install in place without uninstall,
then independently verify process/reconnection. The Mac was also locked at the UI check; no active
or waiting runs or terminal shells were observed. Automatic approval review separately rejected
the prepared Mac in-place update while locked as well; do not retry until the operator unlocks it. Preserve its six existing tabs and active
selection during the eventual graceful update. Source and signed packages do not certify actual
installed UI acceptance. Update this checkpoint with precise receipts after deployment.

Projects remain explicitly on hold. Multi-provider delegation remains a design proposal, not an
executor. Original Omi services and Codex schedules remain the processing owners; all five Proteus
replacements remain paused and both execution gates off. The earlier native policy repair timed
out without changing configuration and must not be retried automatically.

## October 4 continuation: Transcription, terminals and remote clients

This section supersedes earlier deployment/timeout statements below. Desktop and physical mobile
updates are installed. Life is active and verified through the installed app; processing ownership
handoff remains held as noted.

- Transcription now separates **Omi** from **private notes & MacWhisper**, with independent execution
  gates and ordinary schedules. Existing five IDs/history remain compatible. Both general schedules
  verify their installed Codex definition against canonical operator workflows manifests, attach explicit policy
  paths, and reject changed/replayed source snapshots. Policy remains in operator workflows; organization workflows is unchanged.
- Fresh observation found all three native LaunchAgents loaded and both source Codex automations
  ACTIVE with canonical parity. Native/general gates and takeover confirmations remain false;
  all five installed replacement schedules remain paused. No processing owner was changed and no
  live transcription workflow ran through Proteus. Existing native semantic retries were traced to
  missing files in the configured independent organization workflows policy checkout; personal policies are present.
  An independent canonical policy checkout is now prepared and verified. A path-only repair was
  attempted under native maintenance locks, but the 300-second drain timed out while original
  audio/MacWhisper work was active. No configuration changed and no worker was interrupted.
  Retry the reviewed repair after a safe idle window; native cutover remains held. Installed replacements were
  refreshed while disabled, with canonical fingerprints on both general jobs and a private rollback
  snapshot. See `transcription.md` for scope and cutover.
- Installed-host Codex is now healthy. A forced catalog refresh returned seven models, including
  both transcript workflow models. Two bounded synthetic turns through the already installed signed
  host verified exact selected instructions, no echo of an unselected disposable AGENTS marker,
  no tool calls, native continuation, and observed usage. A subsequent single-file disposable check
  also verified a real native write approval, one-time approval reply, and exact written content.
  Neither test selected operational vault content. This does not certify transcript filing,
  permissions for real workflow tools, or exclusion of every global instruction source. No runtime,
  security, global AGENTS, source automation or operational vault change was needed to recover it.
- Markdown browsing includes every configured workspace main/additional root, shared repository
  and every-chat folder, with **All folders** navigation. Revoked/retargeted roots are checked again
  on every operation. Folder creation and filenames remain relative to the selected nested folder.
- Interactive terminal tabs use Ghostty VT WebAssembly and local PTYs. Profiles support shell,
  command, starting folder, font and theme; a read-only native Ghostty import maps supported keys.
  Trusted main-frame desktop IPC is the only terminal control path. Tabs retain live shells across
  navigation; process restart restores descriptors with explicit **Resume new shell**, suppressing
  saved startup commands. Renderer failures offer **Reconnect view** without launching a second shell.
- Desktop session restoration now covers tab order/active selection, chats, schedules, feature tabs,
  Markdown and private browser views. Browser native horizontal gestures navigate history while
  preserving horizontal content scrolling; pinch updates bounded zoom. See `browser.md`.
- Website code has been deployed with Proteus remote views. The relay is an independent encrypted
  transport service; live TLS, two-host packet routing and host-isolation checks passed. No nutrition
  migration or production database schema mutation was part of that code deployment. Real paired
  browser/mobile end-to-end usage remains distinct from transport and synthetic client validation.
- Native Life backup restoration verification and the separately approved additive version-2 upgrade
  have completed. Core table schemas/row hashes and the nutrition digest remained unchanged; only
  two native audit ledgers were added. All seven database-referenced original evidence files were
  read and hash-verified through approved SFTP. Keychain access approval is complete. The installed
  app reviewed schema v2 with no migrations, enabled Life, and read all seven sections through its
  actual Keychain resolver and SSH route; activation changed no database records. No production
  evidence upload/test record was created. The four new deployment credentials were explicitly
  approved, saved to the authoritative vault, and verified by exact-content retrieval after sync;
  private item references remain in the website operations project. Personal and work hosts retain
  independent pairing keys, caches and permissions. Both Mac relay hosts are online. The signed-in web client is paired with the personal host and
  has read its schedules; the work host’s separate browser invitation requires its local approval.
  Existing work-host mobile authorizations and its previous container remain available for rollback.

- Live installed Claude allowance now resolves through the authenticated bundled Claude Code
  `/usage` path. Both five-hour and weekly percentages and the available weekly reset were verified
  in the installed UI; missing reset timestamps remain explicitly unavailable. Usage observations
  stay outside Git. Provider metadata still governs available models/effort/speed.
- Both Mac hosts now run the tested usage/tab/relay-editor source revision. The local signed app
  matches all 75 runtime assets, restored five tabs including its terminal descriptor, and retained
  Life and relay connectivity. Collapsed green meters and the Setup feature flag persist separately.
  The work host’s owning chat confirmed its in-place update, restored tabs, unchanged identity,
  both pairings and schedule files, intact Copilot vendor signatures, and online shared relay. Its
  Life feature remains off. The separate work-host browser pairing still awaits local approval.
- Native Manage Macs now offers **Edit relay**, preserving the Mac identity, pairing credentials,
  history and drafts. Eight destination tests plus edit/restart UI checks passed on both iPhone and
  iPad simulators; a synthetic relay verified same-key reconnect.
- The development-signed Mac update restored the existing four tabs and active private browser tab.
  Both physical iPhone and iPad were updated in place and independently observed running. Pairings
  and encrypted cache migration were preserved; real relay commands were not dispatched from them.
  Omi capture applications and their recordings/bookmarks were untouched. See `apple-build.md`.
- Codex Trusted/Autopilot now use exact currently granted canonical workspace roots with no network
  or implicit temporary-directory writes; Ask/Custom remain read-only. Revocation interrupts the
  native turn. Shell approvals remain separate, so this does not establish unattended transcript
  execution. No permission mode or saved operational command rule was changed.

Validation: 199 Node tests and static checks passed. The sidebar/tab regression check passed ten
groups including settings persistence across actual restart, compact meters, and whole-tab selection. The native Codex sandbox smoke test verified
writes to two selected roots, denial of sibling/symlink escapes and network access, and native
approval settings. The full desktop shell passed 21 groups; the signed Ghostty terminal check
passed eight groups including reconnecting a failed renderer to the same PTY. Eleven browser/tab
checks cover restart, transition lifetime and bounded pinch behavior; physical trackpad feel remains
unverified. Signed packaging preserved Copilot vendor bytes/signatures. The production website's
49 Laravel tests (276 assertions), 17 remote protocol checks and 11 browser checks passed before
deployment. Native Life has 19 backend and 14 renderer checks; actual database reads and original
attachment hashes and installed Keychain-backed Life access were separately verified. Real mobile use through the new relay and processing cutover remain outstanding. The work-host
relay cutover is confirmed by its owning chat; its browser pairing is still awaiting local approval. The earlier credential-approval blockers are resolved.

## October 3: Omi, native Life and Claude expansion (earlier snapshot)

- Synced the Source checkout to upstream `1f61b9b`; work is on `codex/omi-life-claude`.
  The separate Mnemosyne checkout is unchanged. Its full 263-file Laravel application is
  incorporated under `web/` with Proteus branding, retaining original migration contents.
- Omi has Overview, Schedules, Runs, Logs and Settings in a persistent tab. Three native
  schedules and two imported Codex transcript schedules use the normal scheduler. All five
  are paused in this Mac's private app data and the global execution gate is disabled.
  No Omi processing was run through Proteus. Three original LaunchAgents and two original
  Codex automations retain ownership. Native capture/mobile review remain separate.
- Life is now native local UI, not a website tab or iframe. Setup explicitly enables the
  feature and installs a local SQLite database or validates a private existing connection.
  Life is absent from navigation until enabled and configured. Versioned, reviewed upgrades
  preserve food versions and nutrition records; existing remote connections default read-only.
  See `life.md` for data scope, schema handling, evidence storage and server-only limitations.
- Live database preflight authenticated SSH but found forwarding to MariaDB administratively
  prohibited. No production SQL was executed. A dedicated read-only access route is awaiting
  operator approval. No production website, nutrition record, schema, relay or server access
  configuration was changed. Do not activate an unverified profile or infer principal IDs.
- Life/Omi tabs survive navigation and reload. New tab actions are icons in the tab strip.
  AI allowance uses hideable green meters with centered percentages and detailed resets.
  Markdown supports configured workspace roots, subfolders and new folders without requiring
  a full path; modal dialogs hide native browser views and reopening a file refreshes it.
- Claude subscription authorization completed. The installed app's bundled runtime returned
  12 models and completed two synthetic turns with native session continuation and observed
  token usage. Runtime speed metadata reported fast mode unavailable. Rate-limit events
  supplied a reset/status but no utilization; the allowance percentage remains unavailable.
  This is distinct from successful model execution and per-turn token accounting.
- The Claude `kill EPERM` crash is fixed: cleanup catches denied group/child termination,
  reports unconfirmed termination and prevents overlapping discovery/turns. Desktop quit
  catches asynchronous cleanup rejection. Regression checks exercised both failures.
- The Mac bundle now uses the existing Apple Development identity, keeping its designated
  requirement stable across updates while preserving GitHub's vendor signatures/bytes.
  Installed-host Codex still timed out during startup file access after earlier macOS iCloud
  approval; direct runtime/node-mode catalog and usage probes succeeded. A new signed-app
  permission prompt, if shown, must be granted by the operator. Global AGENTS exclusion from
  the actual model prompt remains unverified. Do not claim all providers are live on this host.
- Validation before the latest native-Life refinement: 140 Node tests, static checks, isolated
  Electron integration, shutdown regression and package checks passed. All 45 Laravel tests
  passed (251 assertions), Vite/Pint passed, and synthetic desktop/mobile web checks exercised
  nine protected routes. The latest full regression and package result is recorded below.
- iPhone and iPad simulator builds passed. Four native unit tests, all six iPhone UI cases
  (one corrected and rerun), and three targeted iPad UI cases passed. Proteus was installed
  in place on the unlocked iPhone and launched, independently confirmed by process inventory.
  Its encrypted cache remained byte-identical, pairing was retained, and remote reconnection
  was not newly verified. Signing reused the existing certificate with a command-line team
  override; no project-signing setting changed. Profile expires October 10 at 17:29 MDT.
  Physical iPad installation is deferred at the operator's request. See `apple-build.md`.

Final native-Life validation: 164 Node tests and static checks passed; the full Electron shell
passed 20 check groups and the native Life renderer passed 13 checks against disposable SQLite.
The cleanup-failure shutdown regression passed. The development-signed Mac bundle passed its
isolated launch, identity, vendor-signature and byte-preservation checks. All 64 runtime source
files matched the bundle. Installed and launched the final app in place with a rollback copy;
authenticated health confirms zero active runs, Life off/unconfigured, all five Omi schedules
paused, and all three native Omi owners loaded. Copilot reports 19 live models and Claude 12;
Codex still reports its startup timeout. This does not certify live MariaDB or Omi cutover.

At that earlier validation point, live Life access and website/relay deployment were pending. See
the October 4 continuation above for their newer status. Keep the encrypted relay as an independent
supervised service; Docker is optional packaging, not a protocol requirement.

## Previously validated update: chat controls and second provider

- 99 Node regression tests and static checks passed.
- Mac compact-composer, rich-chat, model-picker, browser/control, and packaged launch/signature checks passed using
  disposable data. Draft preservation, queue removal, scrolling, per-provider options and privacy
  toggle behavior were exercised.
- Live Codex synthetic tests verified selected instructions, unselected AGENTS exclusion, native
  continuation with model changes, runtime usage, dynamic browser-tool dispatch and steering during a tool call.
- iPhone simulator: four native tests plus five UI tests passed. iPad simulator: expanded tool
  output and model-capability UI tests passed. No physical-device install or signing changes.
- Copilot OAuth API/command tests verify native delegation and no authorization URL in transcripts.
  Real corporate consent/sign-in is an operator step; report its actual status rather than equating
  browser opening with authenticated tool access.

## Authentication and live-control regression checks

- `node test/mcp-auth-ui.mjs`: synthetic pending sign-in, persistent feedback, automatic connected
  state, sign-in during a slow background check, stable controls, connected-button removal and
  polling cleanup after closing the dialog.
- `node test/chat-ui.mjs`: streaming with a focused permission selector, stable composer/detail DOM,
  queued drafts and independent scroll positions. `node test/composer-ui.mjs` covers next-turn choices.
- `test/packaged-mac.mjs` must validate both Copilot vendor signatures and unchanged binary bytes.
  An app-level ad-hoc signature alone does not prove that provider Keychain identity was preserved.
- iOS `testMCPConnectionRefresh` uses the synthetic mobile host; it never performs real OAuth.
  A live provider status check after installation verifies whether prior authorization survived restart.

Validation for the signing/status/scrolling update: 99 Node tests and static checks passed; Mac
authentication-feedback, chat interaction, composer and packaged-app tests passed. The native MCP
status UI test passed on both iPhone and iPad simulators. The installed Mac build restored existing
selected MCP connections after a cold restart, with no new Keychain prompt observed during the
check. Physical-device installation remains separate.

## Proposed next capability: multi-provider workflows

The operator requested a design for schedules/chats coordinating agents across provider accounts,
with provider-specific company-system access and allowance-aware routing. Read
`multi-provider-workflows.md`. No orchestration, account policy, cross-host delegation pairing or
connector grant has been enabled. The current engine still serializes AI runs; changing that safely
requires explicit parent/child capacity, adapter isolation, data-transfer policy and recovery work.

October 18 browser-agent follow-up: see [browser access and spacing acceptance](2026-10-18-browser-agent-access.md). Build Mac and Work Mac 0.2.22 and web are accepted. HC retained 248 chats, 88 saved views and 367 protected receipts, with two full recovery generations. The separate 0.2.23 existing-Codex-chat catalog correction passes the final guard and full 740-test suite; desktop narrow UI verification and build/signing await Mac unlock. Keep the installed 0.2.22 builds until that correction is verified.
