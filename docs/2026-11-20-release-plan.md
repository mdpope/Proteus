# Nov 20 release plan

Planning only. Nov 20 has no reserved version.

## N20-01 — Review and reset saved schedule permissions

**Status.** Accepted for Nov 20 scope.

The schedule editor tells owners to review or revoke stale saved access but currently
offers per-grant revoke without an adjacent review action. Owners need to see what
changed before deciding which useful access to retain.

- Put a visible **Review schedule permissions** button beside the stale saved-access
  warning. Show what changed and the effect on every saved folder, tool, exact
  command, and managed-connection grant. Identify grants eligible to keep, grants
  that require fresh consent, and grants that are unavailable or no longer eligible.
- Let the owner explicitly confirm which eligible grants to keep or reconfirm for
  future runs. Revalidate the reviewed identities and revisions on confirmation.
  Changed authorization requires the applicable fresh consent. Opening or
  completing review never silently carries changed authorization forward or
  auto-approves it.
- Offer a separate **Reset saved permissions** action. Preview which grants it
  clears and which configured policy future runs will use. Require an explicit
  confirmation, then clear only this schedule’s saved grants. Preserve schedule
  settings, selected resources and connections, configured policy, and run history.

The schedule editor manages saved access for future runs. In an interrupted
schedule-run chat, **Review access** and **Keep verified access for this turn**
review the captured access for that turn.

### Acceptance

- Open a schedule editor with a stale saved-access warning. Open the review beside
  the warning and verify it explains mixed eligible, changed, and unavailable grants
  across all four kinds of access.
- Confirm eligible access and verify the next run can use the confirmed grants.
  Require fresh consent for changed grants. Cancel a review and retry a
  confirmation after a concurrent resource or permissions change. Verify both
  paths leave unconfirmed access blocked.
- Preview, cancel, and then confirm a reset. Verify that only the selected
  schedule’s saved grants are cleared and that a future run follows its configured
  policy. Compare the schedule’s settings, previous runs, and another schedule’s
  saved grants before and after reset.
- Open the existing failed-run chat review and verify that keeping verified access
  there applies to the captured turn.

This planning entry records scope. Build, publication, and installation are
separate release steps.

## N20-02 — Keep a verified Windows update usable when recovery cleanup fails

**Status.** Accepted for Nov 20 scope.

On the Nov 17 Windows desktop, 0.2.46 relaunched and passed app health and
preservation checks. The updater then failed while retiring an older recovery
generation and held the app behind its update barrier. The supported
**Resume ordinary work** action restored access. Windows reported `EPERM`
during deletion. The process or access condition responsible for the denial
remains unconfirmed.

- Finish the verified installation and release the update barrier when the only
  remaining failure is retirement of an older eligible recovery. Require verified
  live identity, health, preservation, and protection of the new recovery and the
  surviving generation before doing so. Deliver the original chat continuation
  once and show recovery cleanup as a separate outstanding status.
- Preserve the retirement intent, completed steps, and error. Show which generation
  is affected, whether its removal is incomplete, and what maintenance can verify
  before resuming. Record the Windows error code and failing operation without
  exposing user paths in shared diagnostics.
- Keep existing recovery-path, ownership, receipt, and disk-space checks. Review
  a partial removal against its original intent and the surviving verified copies
  before taking any further action. Keep unresolved historical recoveries held.

### Acceptance

- Inject a Windows sharing or access-denied failure while removing an older
  generation after a verified install. Verify the new build is usable, the
  continuation is delivered once, and the cleanup error and retirement intent
  remain visible after reopening the app.
- Test a denial before deletion and partway through deletion. Verify later
  maintenance can identify the completed steps, revalidate surviving recoveries,
  and resume only the eligible retirement when the blocking condition clears.
  Repeat with the helper stopped and restarted during retirement.
- Test an installation, preservation, or current-recovery verification failure.
  Verify the existing recovery safeguards still hold before the live app can
  resume ordinary work.

## N20-03 — Let agents create projects, and carry workspace/project through reminder import

**Status.** Proposed for Nov 20 scope; awaiting operator acceptance.

Real-world evidence (Nov 20 migration of about 1,380 reminders from Microsoft To Do and Apple
Reminders). The operator wanted each imported reminder placed in a Proteus workspace and project
that matched the old lists. The `proteus-reminders-1` importer accepts only list and item fields
(`id`, `title`, `notes`, `createdAt`, `completed`, `completedAt`, `dueKind`, `dueDate`, `dueAt`,
`timeZone`, `extras`) and rejects any other key, so imported reminders always arrive without a
workspace or project. Placement then required one `update` call per reminder:

- 1,379 individual updates, each needing the account ID, a stable operation ID, the current
  revision, and both `workspaceId` and `projectId` (a project alone is refused with "A project needs
  its workspace"). There is no bulk update, and listing returns at most 100 reminders per page, so
  an agent must page through about 14 results to find them.
- Running these calls in parallel made the website answer "The website is busy" for roughly one
  third of the first pass, and the effort used several agent sessions and hit a provider usage
  limit before it finished. A required, ordinary step of a migration cost hours of agent time.
- Items also had to be moved between lists in the same step (merging two imported "Work" lists into
  an existing one), which is only possible per reminder.
- The agent had no tool to create the destination projects. Twelve projects were created by driving
  the desktop app through accessibility automation, which was fragile: the file chooser and select
  controls needed special handling and screenshots lagged behind the UI.

Requested behavior:

- Let `proteus-reminders-1` items carry an optional `workspaceId` and `projectId` (and an optional
  destination list mapping on each source list, so a source list can merge into an existing list
  instead of creating `Name (Imported)`). Validate every pair against the importing account's
  catalog, including projects owned by other paired computers; reject a project without its
  workspace; show unknown or unroutable targets in the preview; never create a project as a side
  effect. Re-importing the same source IDs must still skip existing reminders without changing
  their routing.
- Let the preview show the routing summary (reminders per workspace/project) and the list merge
  plan before anything is written, and report source fields Proteus cannot store (priority,
  recurrence, alarms, attachments) instead of dropping them silently.
- Add a revision-checked, idempotent bulk update to the existing reminders tool, for example up to
  100 reminders per call, each with its own revision and the same `operationId` receipt rules. Return
  per-item results, throttle server work instead of failing parallel calls with "busy", and let an
  agent resume safely after a partial failure.
- Add a host-owned, approval-gated agent action to create a project in a named workspace with an
  exact name, returning its ID and catalog revision. Reuse the tab/chat catalog revision checks, a
  stable `operationId` and receipt, and ordinary approvals. Do not allow rename, move, delete or
  workspace creation without separate explicit scopes. A project on another computer needs that
  computer's own grant.

### Acceptance

- Import a mixed file with valid, unknown and cross-computer project IDs and a list that merges
  into an existing list; verify the preview, the stored routing and list membership, and that a
  repeated import changes nothing.
- Import at least 1,000 reminders with routing applied by one import, with no per-reminder agent
  calls, and verify counts per project match the preview.
- Apply a 100-reminder bulk update while another client reads; verify no "busy" failures, per-item
  revision conflicts are reported individually, and retrying the same `operationId` changes nothing.
- Create a project through the agent tool in a test workspace; verify its ID, duplicate-name refusal,
  approval prompt, single creation on retry, and that a missing scope or unavailable computer fails
  without any desktop-automation fallback.

## N20-04 — Keep the Import reminders dialog on screen

**Status.** Proposed for Nov 20 scope; awaiting operator acceptance.

On the Build Mac desktop at its normal window size, the Import reminders dialog grows
taller than the window once an account is chosen and its lists are listed. The preview
counts and the final **Import reminders** button fall below the visible area, and the dialog
does not scroll, so the operator had to zoom out to reach them. A large source such as a
29-list Microsoft To Do export makes it worse.

The preview also reported a rejected item only by position (`lists.7.items.50.timeZone`)
because Apple's legacy `US/Mountain` zone name is not accepted. The operator could not tell
which reminder was affected without inspecting the export.

- Give the dialog a bounded height with its own scrolling body and a pinned footer, so
  the actions and the preview summary are always reachable at any window size and zoom.
  Keep list checkboxes, counts and results in the scrolling area and keep focus order and
  keyboard operation intact.
- Name the rejected item (list name and title) in validation errors, and accept or
  normalize legacy time-zone aliases such as `US/Mountain` to the canonical IANA name
  before validation, reporting the substitution in the preview.
- Keep the chosen file readable after a failed preview: choosing the same path again after
  the operator corrects it must re-read the file, not reuse the earlier parsed copy.

### Acceptance

- Open the dialog in an 800-pixel-tall window with a source containing at least 30 lists and
  verify the preview summary and Import button are reachable without changing zoom,
  including with keyboard only and at larger text sizes.
- Import a file containing `US/Mountain` and an invalid zone; verify the alias is
  normalized with a visible note, the invalid item is identified by list and title, and
  nothing is written until the operator confirms.
- Correct a file after a failed preview, choose it again, and verify the new contents
  are previewed.
