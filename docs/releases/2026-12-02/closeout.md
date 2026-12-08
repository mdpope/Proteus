# Dec 2 closeout

Proteus 0.2.51 is closed with a partial rollout. Dec 2 builds reached both Mac installations, the Linux laptop and the physical iPhone and iPad. The Life Remote Desktop gateway went live. The latest Build Mac candidate rolled back to an earlier Dec 2 build. Windows stable stayed on the Dec 1 version. The [rollout ledger](rollout.md#final-disposition) records the exact verified results and their limits.

The previous Dec 2 source line ends at `a8249159`. The combined retained source ends at `d54e5d357be2b509b3441e70fc8784f05d79f27c`, which contains the earlier release line and the later mobile, relay, Windows build and Remote Desktop fixes. This pin identifies the combined source, while the rollout ledger records the differing binaries on each device. Production receipts, private build artifacts and rollback evidence stay with their originating owners.

All unfinished implementation, platform coverage, remediation and acceptance move to [Dec 7](../../2026-12-07-release-plan.md#carryover-from-dec-2). The [combined audit](implementation.md#combined-plan-audit) preserves the original cases and completed evidence. The successor must address the Mac update and recovery timeouts, unfinished Windows qualification, installed Remote Desktop checks, camera/Bitwarden workflows, messaging, Reminders, Lookup, and the remaining provider, schedule and client checks.

Further deployment belongs to the successor release. Keep unique failed-state evidence, accepted packages and active worktrees available until their verified replacements exist. Public catalog retention and owner recovery cleanup are tracked in the successor plan where they still require verification.
