## Nov 5 Windows publication provenance correction

Release-operation helpers now accept the Windows packager's complete source commit without
inventing missing gitHead/dirty fields. Every tracked runtime/build input still must match the
pinned Git tree, allowing only exact UTF-8 LF/CRLF representations on Windows. The sole generated
terminal helper additionally requires its existing compiler/source/output receipt and matching
local compiler hash; unknown generated inputs and content differences still fail. Accepted app,
archive, installer and embedded provenance stay unchanged. Corresponding-source export uses the
accepted provenance and retains generated runtime bytes and their manifest. A maintenance helper
commit may differ from the frozen application pin; it never authorizes rebuilding a different tip.

# Named releases and distribution

Build Mac is the source of truth, release authority and publisher signer for **all** platforms.
Windows/Linux builders return immutable tested artifacts, matching source companions and unsigned
payloads. They hold no publisher key and never sign or publish. Signing/publication must not depend
on a builder being online. The operator chose a new Mac-generated key for Nov 5; transition
signatures use the legacy key only after protected one-time custody transfer to Build Mac.
Both public keys remain bundled during verified rollout; retire legacy trust only when compatible
consumers have installed the transition. Private key paths and receipts stay in the private ledger.


## Signing an accepted payload on the publisher host

When a native builder and publisher use different platforms, preserve the exact accepted payload
bytes, including its target and dates. `scripts/sign-desktop-payload.mjs` accepts absolute
`--payload`, `--key` and new `--out` paths, the payload's `--sha256` and full `--source-commit`.
It checks the byte hash and source pin, uses the authority’s private Ed25519 key outside the source
checkout, and runs the normal updater verifier with the native target and bundled publisher trust
before writing an exclusive envelope. The CLI cannot select another trust store. Do not use this
helper as evidence of native acceptance: retain the builder's package/source receipts separately.
A release-operation helper can have a later maintenance commit without changing the frozen
application/source-companion pin or rebuilding accepted application bytes.

## November 1 operator contract

Name new releases with their short date, for example **Nov 1**. The ISO date remains the stable
record ID/date; `release.mjs open` derives the short name if `--name` is omitted. The reserved
version carries `releaseDate` and `releaseName`; Home displays version plus the release date on
desktop, web and iOS. Rebuilds retain the release identity and get distinct source/build hashes.

A release begins with the bug/feature register and ends with verified deployment to every included
desktop, web and iOS target unless the operator explicitly defers one. A local build authorization
does not lift an explicit wider-rollout hold. At release completion, do the PR/commit/push/sync/
merge-to-main and verified branch/worktree/backup/temp closeout below without additional prompts
for those routine steps. Preserve unrelated work and report concrete exceptions.

Device names, host IDs, designated build machines, private routing and operating directories belong
in the operator's private project record, outside synchronized source. Use one designated builder
per OS/architecture. Build missing targets once; every compatible consumer downloads the accepted
signed binary from downloads.proteus.example. A failed catalog read cannot trigger an implicit source build.

### Coordinated build versus installation

Use `proteus_chats create` with `purpose:build` for authorized OS-specific implementation/build
work in the designated builder's existing source project. The destination captures its saved
Engine Room update provider/model/intensity/speed, or validates explicit build-model options
against refreshed metadata. Context, source folders and approvals remain ordinary project
authority. A build chat gets no automatic installation-tool grant. Its durable task receipt is
observed for questions, source/PR synchronization, native acceptance and immutable artifact pins.
The destination must advertise `chat.build-coordinator.v1`; older clients fail clearly rather
than substituting default execution options.

After exact artifact publication/HTTPS verification, use the existing `purpose:update` path on
each receiving device, with `updateRelease` selected from that destination's current catalog.
This path always captures the destination's saved update defaults and remains unassigned.
The local Update button uses the same start/session factory. Never pass build overrides into an
installation chat, reuse a completed update chat, or mistake dispatch for installed acceptance.

Use compatible consumers in parallel once the shared artifact is accepted; observe each durable
task independently and carry its own preservation/migration/restart/checkpoint result in the release
ledger. Platform implementation failures do not make consumers builders. Mac/Linux source work
uses the existing native source/package workflow; the owner `build-release` operation remains
Windows-specific. All three platforms reuse published signed releases through the owner updater.

This is the standing Proteus release process. A release has a human name, one reserved application
version, repository documents and a per-machine rollout ledger. The coordinating Mac owns the
release; each destination owns its installation, data, credentials, migrations and acceptance.

### Release storage for build and upgrade chats

Controllers and builders already stage package bytes and transfer tickets in a private directory beside the live Proteus data home. The owner resolves `Proteus Release Transfers/<data-home key>/<transfer ID>` under the parent of its actual data home. This keeps large artifacts outside the live profile copied for update recovery. The usual parent on each desktop platform is shown below. A custom Proteus data home determines its own parent. [Data-home selection](../src/shared/files.js) · [Transfer directory](../src/services/updates/release-transfer.js)

| Platform | Default parent directory |
| --- | --- |
| macOS | `~/Library/Application Support` |
| Windows | `%LOCALAPPDATA%` |
| Linux | `$XDG_DATA_HOME`, normally `~/.local/share` |

**Standing instruction for every build and upgrade chat.** Include this direction in the task sent to the destination so an unassigned coordinator also receives it.

> Use this computer’s Proteus-managed storage for the authorized release. The controller pushes pinned source and pulls verified packages over the pairing with **Transfer release packages** enabled. Reuse that grant across chats and supply the exact transfer ID for each artifact. Build in the worker’s job directory where available. For a source build that needs direct checkout access, reuse the designated build workspace’s saved working folder. On an upgrade, use the owner updater’s staging for the selected signed release. If a required owner operation or permission is missing, identify that step on that computer.

On the builder, enable **Transfer release packages** once for the named controller in **Engine Room → Connections**. On Windows, the build worker already owns its per-job source, artifacts and private temporary files. The current pack, ticket preparation, export and non-Windows checkout activation procedures below still take explicit paths. A fresh update coordinator’s installation authorization excludes transfer commands. The Nov 30 plan covers owner operations for those file steps and reuse of release-storage permission. The OS and the Proteus owner enforce access. [Windows build setup](windows-distribution.md#windows-test-fixture-storage) · [Nov 30 acceptance](2026-11-30-release-plan.md#n30-14--complete-a-controller-to-builder-release-exchange-without-github)

### Transfer frozen source and return native artifacts

Use the encrypted paired desktop connection for an enabled builder with the Nov 27 release-transfer capability. On the builder, grant **Transfer release packages** to the named controller under Engine Room → Connections. The same authenticated connection supports pushing source and pulling results. Keep the source pin, device identities and the transfer staging outside synchronized source. Use a new transfer ID for each artifact. A retry of the same bytes uses the existing pin and ID.

1. Freeze a clean release checkout on Build Mac. Run `node scripts/release-transfer.mjs pack --checkout ABS_CHECKOUT --commit FULL_COMMIT --file ABS_PACK --pin ABS_PIN`. The pack contains the selected commit, tree and blobs. The pin records version, byte count and SHA-256. Send the pin and source identity to the designated build chat. Use the two device IDs from their existing connection.
2. On each owner, prepare the exact ticket using `node scripts/release-transfer.mjs prepare --home ABS_DATA_HOME --pin ABS_PIN --peer PAIRED_ID --direction receive`. On the sending endpoint select `--direction send --file ABS_ARTIFACT`. On the controller the peer is the destination host. On the builder it is the controller's incoming device ID. The sender stages a verified immutable copy.
3. From the controller call `proteus_update transfer-start` with the destination host ID and transfer ID. Poll `transfer-status` until the receiver reports verified and the expected byte count and digest. After a disconnect, read status and resume the same transfer. A hash failure keeps the bytes quarantined. Prepare a new pin and ticket for an intentional replacement. Each chunk rechecks the device grant. A transfer alone never runs a build or installs a package.
4. On a designated Windows builder, use `build-release` with version, source commit, operation ID, receiving transfer ID and the paired device ID in `hostId`. On another native builder, export the incoming ticket with `node scripts/release-transfer.mjs export --home ABS_DATA_HOME --peer PAIRED_ID --pin ABS_PIN --destination ABS_PACK` and run `activate --pin ABS_PIN --file ABS_PACK --destination UNUSED_CHECKOUT` with the same script. Activation independently verifies the pack, commit, Git tree, package version and clean detached checkout before making it available. Build and run the platform's acceptance suite there.
5. For a native package or publisher payload use `node scripts/release-transfer.mjs pin --kind native-package --file ABS_OUTPUT --version VERSION --commit FULL_COMMIT --pin ABS_PIN`. Use `publisher-payload` for the unsigned manifest or `pack --kind builder-changes` for a clean reviewed builder commit. Reverse the ticket directions and use the same controller connection. Export into unused private paths on Build Mac. Review builder changes as a Git diff against the frozen base. Verify archives, source contents, package provenance and native acceptance before signing and publishing. Preserve the platform's actual Authenticode or Apple signing status in the receipt.
6. Consumers select the published signed package from their current catalog. Start one unassigned `purpose:update` coordinator per receiving computer. Observe the job through restart and record its running identity, navigation and recovery receipts. A prepared conflict can be reviewed with `review-navigation`. The owner may grant **Review signed update conflicts** to its controller. A human in the controlling chat can then authorize one decision bound to that owner, job, window, revision and conflict digest. Recheck and hand off the same prepared job. Build, transfer and conflict permissions are independent.

For Windows, use the designated owner's build worker. Each operation has sibling directories for source, toolchain, artifacts and private temporary files. For a source-editing chat, save the checkout in the build workspace's **Configuration → Working folders** once. Keep the owner build root, tests, live app and recovery data outside that chat grant. The [Windows setup and preflight](windows-distribution.md#windows-test-fixture-storage) cover older owners and manual bootstraps.

Qualify both transfer directions with the real release sizes. Activate the source pack at the pinned commit, then return an accepted native archive and compare the receiver's bytes and SHA-256. Current desktops negotiate a separate encrypted binary connection when the owning relay and both endpoints support it. The ordinary paired connection authorizes a single immutable artifact. Binary data has no time-window rate ceiling. TCP backpressure and the signed byte count bound its work. Revoking the release grant or disconnecting the pairing stops the transfer. Older owners or relays use the paced chunk protocol and resume from the same verified receiver offset. A short synthetic transfer checks permissions and retries. Large-package acceptance records its byte count, elapsed time, digest and any relay disconnect separately.

Older builders can bootstrap from the authenticated private draft in the release repository. Confirm repository visibility, release draft ID, asset ID, browser profile and the controller's independent source pin. Download the asset in that authorized profile. For a source companion, the controller runs `scripts/release-source-import.mjs pin` with `--checkout`, `--commit`, `--repository`, `--draft-id`, `--asset-id`, `--file` and `--pin`. The builder runs `import` with the observed repository/draft/asset IDs, `--file`, `--pin` and an unused `--destination`. The importer checks bytes before extraction and independently compares all file paths, modes and Git blob identities to the controller's tree digest. Generated native components require platform-specific provenance. Keep the private draft unpublished. The public publisher download directory serves accepted consumer binaries.

## Open a named release once

Keep the canonical plan in the Proteus repository at `docs/YYYY-MM-DD-release-plan.md`.
Add it to [planned updates](planned-updates.md) during intake. At version reservation,
`docs/releases/current.json` points to the plan and to the release's implementation, rollout,
and closeout records. Keep previous plans in Git alongside their dated release records.
Worktrees are checkouts of that history. When a planning branch is ready for implementation,
bring its commits into the canonical checkout and retire its clean worktree after checking
that no active work refers to it.

Use a separate working area for disposable builds, tests, and demos. Put each release's
temporary outputs in a single directory beneath a shared work folder. Keep private receipts
grouped by release and outside Git. At closeout keep the evidence needed to establish what
shipped and preserve the accepted artifacts under the applicable recovery policy. Retire
reproducible build outputs, redundant copies, and retired worktrees after verifying their
replacements. Keep reusable scripts and tests in the repository.

Run `node scripts/release.mjs status` before starting release work. To open a new release:

```sh
node scripts/release.mjs open --id 2026-10-30 --name "October thirtieth release" \
  --date 2026-10-30 --plan docs/2026-10-30-release-plan.md
```

Opening reserves the next patch version in package.json and package-lock.json, creates the release
record, implementation notes and rollout ledger, and updates `docs/releases/current.json`.
Repeating the same open operation returns the same version. Builds, retries and additional native
platform packages do not increment it. A different named release requires closing the current one.
Changes to an already signed package produce a distinct build/hash within the open version.

The October thirtieth release is **0.2.39**. The operator subsequently authorized R1–R14 and
all intended platform rollouts after Work Mac's verified installation. Earlier collection holds are
historical. The release remains open until the final corrective packages, publication and device
acceptance are reconciled in its implementation and rollout records.

Every release keeps these repository records:

- Plan: requested scope, accepted changes, held work and acceptance criteria.
- `docs/releases/<id>/release.json`: name, version, state and document references.
- `implementation.md`: implemented source, validation, package identities and limitations.
- `rollout.md`: each intended machine, requested version, stage, actual installed build, tests,
  migrations, verified preservation and remaining work. Non-secret machine labels are sufficient.
- `closeout.md`: final main/source pin, PR/branch/worktree disposition, public retention and deferred
  installations. Small historical documents stay in Git; binary payloads and private receipts do not.

## Build once for each native target

Deploy only packages signed with the production identity for the target platform, regardless of
channel or destination. On macOS use the enrolled publisher Developer ID Application identity and
verify notarization and the stapled ticket. Keep development, preview-identity and ad hoc builds
in isolated test environments. An existing installation from a different signing team requires
a separate, verified migration that preserves its data and Keychain access. Keep the updater’s
same-identity check in force. Routine macOS updates must preserve the bundle identifier, signing
team and designated requirement that macOS uses to match existing privacy grants. A signing
migration may require the operator to grant access to the new identity in System Settings.

Default `package:mac`, `package:linux` and `package:windows` outputs live under the operating
system's user cache directory in `Proteus/DesktopPackages`, shared across worktrees and preview
flavors. Read the exact output path from the package receipt; do not assume checkout-local `dist`.
The locked cache retains one verified development package. A new build preserves it until native
package verification finishes, then removes the superseded generated output. Failed builds remove
their own partial output; the next build reclaims a recognizable interrupted generation after its
process exits. Unknown entries, invalid receipts, linked generations and running packages stop
retirement. Close an older development application before building its replacement.

Use an explicit `PROTEUS_PACKAGE_OUTPUT` for a frozen release or updater candidate. Explicit
outputs are locked against concurrent packaging but are never pruned by development retention;
their existing publication/update acceptance and two-generation recovery workflow owns retirement.
Do not leave additional historical app copies in development outputs. Existing checkout `dist`
folders are not automatically adopted: inventory and retire those exact reproducible artifacts
after verifying their replacement and confirming that no process or pending updater uses them.
Mac icon compilation now stays with its output instead of creating another checkout-local cache.
Pass the emitted bundle path explicitly to `test/packaged-mac.mjs`.

Before preparing another version, reconcile a superseded nonterminal job. An agent-bound job
can be cancelled by its original update chat, not a new coordinator. Have the authorized command
center request limited cancellation there and verify the owner result; keep the new coordinator
responsible for the new installation. Do not move ownership by editing a journal or reopen an
older release's implementation. The desktop Updates screen is the operator's cancellation path.

Returned task feedback to a different chat is data, not a new human update-cancellation request.
It must retain the checkpoint while its queued/running work still blocks idle. Real user input,
or any new input into the updating chat itself, requires a reviewed handoff. On a downlevel
command center with the old all-input guard, keep final local handoff feedback non-notifying and
end the originating turn normally; do not force idle or cancel unrelated work. Verify the owner
and resumed coordinator after restart rather than treating a pre-restart task report as success.

1. Freeze a full repository commit for the requested version and record it. Synchronize the
   designated native builder directly from the authorized repository using its own existing
   authentication. Fetch and check out that exact commit in an isolated checkout; preserve its
   existing work. Never build from an unspecified branch tip or substitute source after acceptance.
2. Check the destination's signed platform/architecture catalog for that exact version and source.
   Reuse a matching package. A failed HTTP, authentication or signature check is a distribution
   failure, not evidence that a package is absent.
3. If the package is genuinely absent, only the designated first builder for that target builds.
   Windows uses the existing owner `build-release` operation and private configured toolchain/source
   references. Linux and Mac builders use the repository's native package and acceptance commands
   in their authorized source environment. Configure only the actual source/build access needed;
   consumer installations need no source checkout, compiler, Node/npm or build toolchain.
4. Run source/static checks, native packaging, official extraction and exact-package acceptance.
   Check migrations and rollback compatibility. Export the accepted unsigned payload with
   `scripts/create-desktop-payload.mjs`, record its SHA-256 and preserve matching source provenance.
   Build Mac signs those exact bytes with `scripts/sign-desktop-payload.mjs` after receipt review. Source tests and model completion
   do not prove that a package was installed or that its live workflow passed.
5. Return exact package/manifest hashes and accepted native artifacts to the command center.
   Publish them once. Subsequent machines download those bytes rather than rebuilding. A late
   Windows/Linux package is added to the same named/versioned release.

Use a new unassigned `purpose:update` coordinator for each destination installation. Its saved
Engine Room defaults are resolved on that destination. A native build can be coordinated before
the package exists; installation starts only from a verified package. iOS stays on the guided Mac
workflow and uses the release version when its next native build is prepared.

## Publish one current generation on downloads.proteus.example

Each target retains one current package generation. Windows' installer and update archive are
different required delivery formats. For first-time macOS installations, publish a Developer ID
signed, notarized, and stapled disk image with `Proteus.app` at the volume root and a shortcut to
Applications. Use the same accepted app bundle as the signed update archive. Mount the image
read-only to check the bundle, architecture, signing, and exact package hash. Give the image the
primary link on the matching architecture's download page. The owner updater uses its existing
signed catalog and archive. All of these formats belong to the same package generation. Keep no old versions,
duplicate upload archives, source checkouts or build intermediates on the public server.

For a Mac updater archive, archive the app's `Contents` directory at the root. For example, run `COPYFILE_DISABLE=1 tar --no-xattrs -czf "$archive" -C "$bundle" Contents` on the Mac. The publisher payload exporter now runs the consumer's hash, archive extraction and package identity checks before writing a Mac payload. A disk image keeps the complete `Proteus.app` directory so Finder can copy it into Applications.

On Linux, `package:linux` produces a portable archive containing the application directory. Create the updater archive with `tar -czf "$archive" -C "$bundle" .` so `proteus` and `resources/` are at its root. The payload exporter extracts that archive with the consumer's verifier and checks the installed file identity before writing the unsigned payload.

The signed envelope carries the complete source commit used by exact-version resolution. For
older Mac provenance with only a short Git revision, `sign-desktop-release.mjs --source-commit`
accepts the full pin only after checking every recorded runtime/build input against that immutable
Git tree. A matching prefix alone is insufficient; dirty or changed source fails publication.

```sh
node scripts/stage-desktop-distribution.mjs /absolute/new-public-staging \
  /absolute/mac-signed-release /absolute/linux-signed-release /absolute/windows-signed-release
```

For each current stable Mac target include the notarized `Proteus-VERSION-mac-arm64.dmg` or `Proteus-VERSION-mac-intel.dmg` alongside the signed updater. Staging verifies the image and app signatures, notarization, executable architecture and correspondence to the signed package. The architecture download page links to that disk image. The entry in the update catalog still identifies the updater archive. Staging streams or clones large files and moves verified artifacts into place.

Save its JSON output as a private distribution receipt outside the public staging tree. Supply
all currently available targets for the open version. When a later native package becomes ready,
include the existing same-version packages again in the staging set; reuse verified identical
immutable server files rather than making another copy. Staging rejects mixed versions and
duplicate platform, architecture and channel combinations. Its output contains the signed public
artifacts, catalogs and download pages.

Inventory both stable and preview catalogs for every architecture. Pass each prior signed
release that still serves a consumer through its own `--retain` argument, including a preview
on the same architecture as a stable release. Each channel keeps its own signed selection.
The architecture's first-install page links to stable when both channels exist. The retirement
planner checks public catalog envelopes against the distribution receipt before removing a
superseded release.

Deploy through the existing publisher website operations owner: immutable files first, then platform
catalogs and `downloads/proteus/current.json`, then pages. Verify hashes and actual HTTPS downloads
before retiring prior release directories. For a pending platform, supply its exact previous signed release folder with
`--retain /absolute/prior-signed-release` (repeat for each pending target). Inventory the currently
published target catalogs first; every previously available target must be either replaced or
explicitly retained. Retained inputs are signature/hash/expiry checked and must have an older
version; the original envelopes/artifacts remain byte-identical. Pending catalogs state the new
version and the available previous version, and Updates requires an explicit previous-release
selection. A target with no prior package has a pending empty catalog. Retention keeps each
pending target's previous generation until its replacement is published. The public current descriptor advertises the release name,
version and available targets; signed platform manifests remain the installation trust boundary.

Transfer packages with the configured deployment SSH account. Verify its documented identity and
credential-provider options before diagnosing authentication failure. Provision the necessary
scoped deployment access through the authorized administrator workflow when access is missing;
do not replace that repair with browser uploads or chunked browser transfers. Delegate writes only
to public Proteus downloads and private agent staging. Protected hosting verification can use a
fixed read-only audit command; retain the existing bounded website updater. Keep exact account,
key references, permission receipts and hosting commands in the private deployment workspace.

### Server access and root operations

Release work reaches the server over the deployment SSH alias; the Webmin browser session is a
fallback, not the routine path.

- **SSH reliability.** The alias must carry the macOS Keychain options (`UseKeychain yes`,
  `AddKeysToAgent yes`) so a plain `ssh ALIAS` works without per-call flags. The key's
  passphrase lives in the login Keychain, so a locked Mac screen produces
  `Permission denied (publickey)`. Check that the Mac is unlocked before diagnosing anything
  else, and never work around it by weakening the key.
- **Root-only work** (retention, recovery rotation, relay container upgrade, inventories of
  root-owned areas) runs through an audited root wrapper over SSH and `sudo`, not by driving the
  Webmin UI. Stage a helper in agent staging, compute its SHA-256 locally, then run the wrapper
  with the helper name and that hash. The wrapper copies the helper to a root-only directory,
  verifies the hash on the copy, runs one operation at a time, and appends every start, end and
  refusal to a root-owned audit log. Destructive helpers must print a plan first and apply only
  against that plan's digest, after the plan has been reviewed. An authorized administrator
  installs the wrapper once (through Webmin); deleting its sudoers file revokes it. The wrapper,
  its installer and exact paths stay in the private deployment workspace.
- **Reading output.** Webmin's Command Shell ignores everything after a leading `cd`, shows no
  command output in the page, and rejects direct URLs (open it through the menu). When it is
  unavoidable, use absolute paths, redirect output to a file the agent can read over SSH, and
  verify the effect over SSH. A browser tab renders at zero width unless it is visible in the
  app window, which fails clicks and screenshots with "fetch failed"; ask for the tab to be
  shown rather than retrying. Page snapshots of Webmin are very large; avoid repeating them.
- **Windows owner update calls are single-flight.** The owner rejects an update call while another
  one (including a maintenance inspection of 25 to 60 seconds or more) is running, with
  "Another update operation is running", and the Codex provider shows only "dynamic tool request
  failed". An update coordinator must make `proteus_update` calls one at a time and wait for a
  yielded cell before the next call. `status` does not show the busy flag.
- **Windows build jobs have private temporary storage.** The designated worker sets `TEMP`,
  `TMP` and `TMPDIR` for its child processes. The owner-private job directory must have a
  checkout-free ancestry. A manually launched distribution runner uses its invoking process's
  temporary directory unless supplied with `--test-temp`. Keep fixture setup and cleanup local
  to each test so a failed startup closes any listening relay.

After recovery verification and upload, use the server's exact public root and the distribution
receipt to inspect and apply current-only package retention:

```sh
node scripts/desktop-publication.mjs /absolute/public-root /absolute/distribution-receipt.json
node scripts/desktop-publication.mjs /absolute/public-root /absolute/distribution-receipt.json \
  --apply EXACT_PLAN_DIGEST
```

The planner verifies every new public file and fingerprints obsolete payloads. Applying rejects
changed plans and removes only superseded directories under `downloads/proteus/releases`.
It does not clean website backups or other server content. Verify that obsolete downloads are
gone and that current catalogs/downloads still work. A short in-flight replacement overlap ends
as soon as the new generation has verified; it is not a second retained release on the server.

## Push and observe from the command center

Owners that advertise managed updates can use **Install managed updates** for the named controller
under **Computer Connections**. With the target packages published, preview the exact source commit
and devices using `proteus_managed_updates`, then approve the returned rollout digest. Status and
feedback stay with the originating chat. Use the same operation to start a fallback chat when an
owner encounters an exception. A corrected package follows the same build, transfer, signing and
publication checks and needs a new approved digest. [Managed update and backup rules](desktop-updates.md#dec-2--managed-rollouts-and-ai-recovery)

1. Discover current computer IDs and obtain the applicable chat access scope. Select the intended
   targets explicitly; a paired or online computer is not automatically an update target.
2. Call `proteus_chats` with `action:update-releases`, destination `hostId` and channel. This
   returns that machine's platform/architecture and its verified available releases.
3. Call `create` with `purpose:update`, the same destination, a stable UUID `operationId`, and
   `updateRelease:{releaseId,manifestDigest,channel}` from the selection. Include any required
   migration/acceptance instructions in `prompt`. Omit provider/model overrides. Set `notify:true`
   when the originating chat should continue automatically on returned feedback.
4. Keep the task receipt. Use `wait` with its taskId and returned cursor through preflight,
   active-work holds, download/test, restart, same-chat continuation and final checks. Never retry
   an uncertain dispatch with a new operation ID or start a second coordinator to force progress.
5. The destination updater verifies signer/target/hash/compatibility and backs up its own data.
   It waits for unrelated work, performs replacement and resumes the same coordinator. That chat
   completes the checkpointed migration/test/preservation work and reports real outcomes.
6. Update the rollout ledger. `update.packageVerified` means the owner verified package health;
   it does not certify every migration or workflow. Model completion alone never means installed
   or live verified. Preserve blocked, rollback, offline and deferred outcomes accurately.

Older clients without `chat.update-release.v1` require the documented bootstrap rather than a
silent fallback. Do not cancel unrelated work or replace an existing prepared job to test this flow.

## Recovery monitoring and idle decisions

Use the [Nov 8 release review](releases/2026-11-08/review.md) for the current lessons and outstanding
acceptance matrix. For subsequent update attempts:

- Record the candidate fingerprint, installed baseline and durable job/task IDs once. After a
  failure, read the actual category, startup stage timing and preservation outcome before retry.
  Repeated identical verification failures require diagnosis and a concrete correction or an
  explicit reviewed retry decision. Preserve each original failure receipt.
- Keep recovery request deadlines within the remaining overall verification budget. Validate
  healthy slow responses and reject late success. Exercise representative restored windows and
  preservation work in disposable helper/restart/rollback acceptance.
- After handoff, the parent and coordinator release their desktop control and end their turns.
  The owner/helper supplies progress through restart. Agent turns should resume for a concrete
  decision, failure or post-restart verification. Refresh phase/revision after real user input
  and review the checkpoint if the owner has returned the job to prepared.
- Present exact idle blockers and what the operator can decide. Future schedule permission edits
  do not answer captured approvals. Stopping named work requires explicit authorization for that
  work. Record inability to expose a direct decision action as an interface gap.
- Reconcile planned recovery survivors and retirement with the actual owner retention capability
  before shutdown. A prose checkpoint does not create a retention hold. Any exception must have
  supported enforcement, a space budget and a defined release condition.
- Update one current rollout/acceptance matrix after restart. Distinguish installed identity,
  health and navigation receipts from independently exercised histories, drafts, sources,
  pairings, model options and real workflow outcomes. Carry old qualifications forward until
  later evidence resolves them.

## Retention limits

| Location | Steady-state limit |
| --- | --- |
| Public desktop downloads | One current release generation per platform/architecture; no back versions |
| Local native application artifacts | At most two verified generations per platform/architecture; one app per generation, no duplicate staging/rollback/transfer copies |
| Installed-device recovery | At most two verified full generations per distinct installation/data home or physical device, following the existing updater rules |
| Website on its server | One live site and at most one verified recovery backup; no second backup tier or duplicate old deployment trees |
| Local website recovery | At most two verified complete recovery generations, including code, database and required uploads/configuration recovery references |
| iOS simulators | Reuse the shared phone/tablet pool across Proteus and Mnemosyne; no per-project duplicate devices/runtimes |

These Proteus limits supersede older broader website retention defaults and dated instructions
that kept two website backups on the server. Retire superseded copies only after the retained
replacement is verified. Inventory all relevant roots first, preserve active work and incomplete
recovery evidence, and report actual free-space change. Any temporary exception needs a named
reason and a deletion condition; an unresolved exception must be reported, not called cleanup.
Do not create a full live-data backup for build-only tests.

Before simulator testing, inventory existing devices and installed runtimes and reuse a compatible
shared iPhone/iPad. Keep unique required runtime/device coverage only. Inventory and retire unused
test-created duplicates and obsolete build products during closeout; preserve other applications,
pairings and active tests. Do not erase a shared simulator or create copies to isolate a project
without a specific need.

## Private evidence, temporary outputs and dependency ownership

Use one current private release index and date-scoped `release-records/<release-id>/` folders
outside Git. Keep device routing, raw logs, operation receipts, transfer pins and historical notes
there. Source-owned plans, implementation/rollout/closeout and reusable tests stay in this repository.
Do not create another full app/profile/container copy merely to preserve a test or a note.

When normalizing old notes, preserve the original bytes and record source/destination hashes.
Replace stale top-level status documents with concise links to the current source-owned release
record and unchanged private history. Preserve qualifications and failed attempts; an old hold,
handoff request or deletion command is historical, not a current instruction. Do not accumulate
contradictory CURRENT sections or put frontmatter below an added status heading.

Retain minimal test summaries, failure/pass logs and immutable artifact/source identity receipts.
After a completed run, retire its disposable DerivedData, extracted packages, dependency caches
and merged worktree copies when eligible. Keep unique failed-state evidence until diagnosed;
neither a successful build nor an aggregate pass count proves a live workflow succeeded. Avoid
repeating builds/tests merely for closeout when existing exact-source results remain applicable.

Before removing a worktree, inspect ignored files and dependency links from every retained checkout,
including web dependencies. A symlink into an obsolete worktree is still a live dependency. Move
the required dependency set once to a stable versioned build-dependency location and atomically
update its consumers; do not delete it with the worktree or create another copy. Preserve active
processes, unique source edits, user state and owner-managed recovery data. A local cleanup helper
must not bypass the updater's recovery policy.

Use the operator's latest cleanup scope: standing release cleanup authorization applies unless
the operator requests a full-path review. For such a review, show exact paths, allocation, retained
copies/evidence and holds before deletion; refresh identities and active-use checks immediately
before acting. Record a durable per-item intent/result, verify survivors, and report measured
free-space change separately from logical/allocated bytes. APFS clones, retained dependencies
and background writes mean those values need not match.

## Close means integrate and move on

When the operator finishes/closes a release, perform this workflow without asking again for its
routine integration and cleanup:

1. Reconcile all release-related implementation branches, PRs, worktrees and dirty changes. Run
   required local validation. Merge the validated PRs/branches into main, resolve conflicts and
   preserve other agents' work. Never merge obsolete binary transfer histories into source.
2. Fetch/synchronize and push main using the repository's verified account; verify the remote main
   contains the release commits. GitHub Actions remain disabled. Do not claim this step from a
   local commit or a dispatched remote chat.
3. Record rollout outcomes, remaining limitations and deferred targets. The operator may close a
   release with deferred device installation; deferred rollout does not reopen that release.
4. Verify current-only public retention and the backup/simulator limits, or record a precise
   external-access blocker without destructive guesses. Remove merged release branches and
   release worktrees after their work is safely in main; keep the primary checkout and active work.
5. Write the closeout, set the release record to `closed` with the final source pin and close date,
   commit/push the closeout and verify local/remote main again. A closed release is historical.
   Further work belongs to a new named release and gets the next version once.

Repository records contain non-secret operational status. Keep credentials, host IDs, private
paths, raw chat content, full backups and private machine/recovery receipts outside Git.
