# Nov 22 closeout

Proteus 0.2.47 closed on November 27, 2026. The operator accepted the release as published and deferred unfinished installation, maintenance, and acceptance to Nov 27. The canonical private source pin is `a40308605944610844a255a7430e03cd6e9871d1`. Each published package retains its own exact build and source identity. See [implementation](implementation.md) and [rollout](rollout.md) for verification by target.

## Deployment at closeout

- The stable catalog serves Apple silicon Mac, Intel Mac, Linux x64, and Windows x64. The compatible Apple silicon preview remains available for its staged update. The Windows installer remains Authenticode unsigned, with the accepted archive and installer hashes bound to the signed publisher manifest.
- Build Mac and Linux laptop reported verified health and navigation. The signed iPhone and iPad builds were installed and launched. The production website passed its post-activation endpoint audit. Intel installation was reported by the operator, with clean-install Codex setup and live Intel acceptance still open.
- The work Mac update remains prepared at its browser-history preservation gate. The Windows consumer handed off before its relay disconnected, with no verified install or rollback receipt. The Windows builder produced the accepted package and still reported 0.2.46. All three outstanding installation outcomes are deferred.

## Integration and deferred work

- The private source incorporates the release branch, older browser-fix history and the exact Windows qualification commit. The distribution uses a sanitized source snapshot on the existing GitHub `main` history. Hosted validation stays disabled.
- The release inventory found four older stable package directories alongside the current stable and preview packages. Public retirement and any still-held owner recovery cleanup are deferred. The compatible preview and current download catalogs remain available for the outstanding installs.
- [N27-05](../../2026-11-27-release-plan.md#n27-05--finish-nov-22-rollout-and-live-acceptance) carries the remaining device installations, live feature and preservation checks, schedule validation, and maintenance. [N27-01](../../2026-11-27-release-plan.md#n27-01--resolve-a-browser-history-conflict-from-the-update-chat) tracks the work Mac conflict. [N27-03](../../2026-11-27-release-plan.md#n27-03--set-up-codex-on-a-clean-intel-mac) tracks first-install Codex on Intel.
