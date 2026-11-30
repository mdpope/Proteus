# Nov 27 closeout

Proteus 0.2.48 closed on November 29, 2026. All seven rollout devices run the release, and the hosted web client serves 0.2.48. The private source integrated at `38fc3b618ceb8f5805777985715a2a82ed6bfa13`. GitHub received the sanitized release on its existing main branch. [Implementation](implementation.md) · [Rollout evidence](rollout.md) · [Test and performance review](test-review.md)

| Target | Running release |
| --- | --- |
| Both Apple silicon Macs | `fd3be9d71d12+src.f7a61a6176e5` |
| Both Windows x64 computers | `windows.829540d5c6a8`, from `fd3be9d7` |
| Linux x64 laptop | `4be086e2010e+src.4ff3b5cc954e` |
| iPhone and iPad | `2611.27.5`, from `72753e07` |
| Production web | `6eeeb5e8` |

## Windows laptop

The old supervisor allowed 15 seconds for an integrity check that took 27 seconds even on a warm pass. The operator chose the standalone installer. The owner cancelled the timed-out job after the separate launcher was ready. The launcher made one verified cold recovery, ran setup with exit code 0 and relaunched the registered app. Its package hash and source fingerprint matched the signed release. The rollback app and all 169 data files in the recovery passed verification.

Both snapshots contained 10 tabs and two shared-draft rows. Workspace, project, tab-scope, window-session and reading-entry counts also matched. Of 42 selected first-party files, 38 matched byte for byte, four differed and none were missing. Both pairing metadata files matched. Full browser histories, individual reading positions and migration-specific results remain unverified. Maintenance found two verified managed recoveries in addition to the standalone fallback.

## Downloads and recovery

The download server and its local deployment copy retained five signed selections. Both stable Mac catalogs continue to offer 0.2.47. The Apple silicon preview, Linux stable and Windows stable catalogs offer 0.2.48. The server rehashed all 34 current files. External HTTPS checks verified 27 metadata hashes, seven binary lengths, all five signatures and the removal of five superseded URLs.

Website rotation verified one server recovery and two local website recoveries. Closeout removed 29 redundant desktop package files after comparing their hashes with retained copies. It also retired 50 compiler cache directories, four superseded iOS apps, two Mac rehearsal apps, and the merged release worktree and branch. The shared iPhone and iPad simulator pool remains available. Historical owner recoveries and the evidence for unfinished first-install checks stay with their original owners.

## Held deployment and remaining acceptance

The composer changes from `4ee53996` were built for desktop, web and mobile. Deployment remains on hold. The Windows and Linux composer packages remain unpublished.

Physical Intel first use and upgrade, the Apple silicon first-install image ticket, a transfer between two physical owners, and the live provider permission test on the later Linux candidate remain open. Historical Windows and controller Mac recovery cases, full saved-state comparisons on some devices, the physical iPhone disk-write measurement, and the paired and scheduled workflow checks retain the qualifications in the rollout record. [Detailed results](rollout.md) · [Nov 28 planning](../../2026-11-28-release-plan.md)
