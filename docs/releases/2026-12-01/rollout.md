# Dec 1 rollout

Version: 0.2.50

| Machine or target | Platform | Requested version | Stage | Evidence and remaining work |
| --- | --- | --- | --- | --- |
| Production Life and relay | Web services | 0.2.50 | Live verified | Two additive migrations, an isolated recovery restore, 14 endpoint checks and 70 public asset checks passed. A synthetic recipient received an authenticated event through the public TLS WebSocket. The Life site account verified encryption and decryption. The hourly upload-expiry command passed. Sign in and enable Instant Messages in Life Features. GIF search uses the self-hoster’s configured GIPHY key. |
| Build Mac | macOS arm64 | 0.2.50 | Installed and verified | The owner verified package health and matched 474 tabs and six windows after restart. The signed package from `b18d43c1b72c` also passed the disposable upgrade and rollback rehearsals. |
| Windows builder | Windows x64 | 0.2.50 | Installed and verified | The builder verified the signed `windows.e8abaa49a3f3` package, running build and health, and matched 37 tabs. [Installed verification](../2026-11-30/rollout.md) |

The signed Mac scroll tests observed maximum main-loop gaps of 140 and 218 ms in separate 0.2.50 runs against a 100 ms target. The same fixture on the signed 0.2.48 baseline observed 266 ms. Browser frames stayed smooth on the affected scenarios. The fixture samples after scrolling ends as well as during the gesture, so it cannot locate the largest pause within the gesture. In a separate web test, an open idle conversation used 4 ms of renderer task time and made one request over 20 seconds.

Stages: not started, building, published, dispatched, staged, installed, live verified, blocked, deferred.
Keep secrets, machine IDs, private paths and raw receipts outside Git.
