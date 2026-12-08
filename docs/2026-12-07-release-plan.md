# Dec 7 release plan

The account and settings redesign, chat question-count fix, release workspace improvements, and permissioned agent controls are queued for review. The current Remote Desktop demo only needs a usable viewer entry and accurate sign-in status.

## D07-01 — Make relay and Life setup understandable

The desktop preview showed **Website account · Connected** without an account name or website. The operator could see **Sign out**, but could not use it to recover from that state. **Authorize shared features** opened browser sign-in. Returning to Proteus gave no clear completion message or indication of the access just granted. Enabling Life then asked for a local workspace folder during a task that only needed to view a shared computer. The operator chose a folder without knowing whether it was required for Remote Desktop. **Instant Messages is unavailable on this Life service** added another unexplained state.

Review the full journey from disconnected to relay-only to Life and shared features. Show the verified account and website when known. Distinguish a saved sign-in from a verified connection, and distinguish relay eligibility, relay connection, and shared-feature authorization. Name the capabilities the user is choosing and give a clear result when sign-in, authorization, or sign-out finishes or fails. Lead with the next action for the current state. Request a Life workspace folder when a feature needs local storage and explain what will be stored there.

**Acceptance.** Use fresh and existing profiles. Exercise relay-only, opting into Life later, keeping Life disabled, finishing or cancelling browser sign-in, expired sessions, sign-out and account switching, an unsupported feature, and deferring the local folder. Confirm which actions are available in each state and which account, computer and workspace they affect.

## D07-02 — Rework Engine Room account and connection navigation

The operator looked in **App settings**, **Proteus Account & Security**, **Accounts & Integrations**, **Computer Connections**, and the top-right **+** for Remote Desktop. These labels gave no clear indication which page controlled the Proteus sign-in, the relay, optional Life features, or external service connections. The preview offered no visible Remote Desktop entry in Engine Room.

Review the names and responsibilities of **App settings**, **Proteus Account & Security**, **Accounts & Integrations**, and **Computer Connections** together. Make the Proteus account and security actions easy to find, give providers and third-party integrations clear labels, and make Remote Desktop viewing discoverable independently of hosting and sharing. Use the same terms in the app, browser sign-in return, and help text. Review the information architecture before adding or renaming sections.

**Acceptance.** From a signed-out desktop, users can find sign-in, explain what relay-only enables, add Life later, and find the shared computer list from a signed-in state. Compare the viewer and host paths on desktop and check the resulting terminology on iPhone and iPad.

## D07-03 — Hide the question count when no question can be answered

The operator reported **Questions to answer (1)** on the Dec 4 release chat with no question visible to answer. A live owner read showed the chat running with no pending question. The source of the displayed count is unverified.

Trace the badge and the question list to the owning chat's current request state. Use the same eligibility rules and request identities for the count and visible items. Remove a request from both after it is answered, dismissed, or otherwise settled. Reconcile the two after reconnecting to the owner, including when another client settles the request.

**Acceptance.** A chat with no answerable questions shows neither a count nor an empty question panel. A real question appears once with a matching count and can be answered. Check late replies, cancellation, reconnects, and resolution on a different client while the first still shows the chat.

## D07-04 — Reuse an approved working folder for builds and upgrades

Routine release work has repeatedly stopped for folder approvals when agents chose staging paths outside the workspace's saved **Working folders**. Give each build or upgrade computer a dedicated, private working root outside the Proteus installation and live app data. Let the owner approve read/write access to that root once for the release workflow. Use separate job folders under it for source checkouts, build output, temporary files, and upgrade inputs.

Update the release instructions and coordinator prompts to check the owning computer's effective workspace folders before choosing paths or requesting access. Use the approved release root when it fits the task, and report the exact missing folder and operation when it does not. Define how an unassigned upgrade coordinator binds to its owner's approved root. Keep installation, managed transfers, recovery data, and credentials under their existing owner controls.

Update general agent instructions and release coordinator prompts to use `tmp/` under the active workspace's approved writable root as the default for temporary scripts, scratch files, and intermediate work. Use a job-specific subdirectory and pass it to child tools that support an explicit temporary directory. Request access to a system temporary directory such as `/tmp` only when a tool or OS requirement makes the workspace path unsuitable.

**Acceptance.** After one setup approval on a test computer, start separate build and upgrade jobs and verify both reuse the approved root for routine work. Verify that an ordinary agent task and a release job can write and run a temporary script under their workspace `tmp/` without requesting system temporary directory access. Check that each job gets a separate directory, that an operation outside the approved scope still needs its normal authorization, and that removing the saved folder grant takes effect on subsequent runs.

## D07-05 — Give agents permissioned control of Proteus

During the Linux Remote Desktop trial, the agent could inspect service status, but the operator had to use Engine Room to start and stop the service. Expose **Status**, **Start**, **Stop**, and **Restart** through the same owner controls Engine Room uses. Apply the same model across Proteus. Inventory user-facing actions in settings, connections, workspaces, projects, tabs, chats, schedules, updates, and other app features. Reuse existing tools where they cover those actions and add owner controls for the gaps. Make available actions and their permission requirements discoverable to the agent.

Let the operator grant access for the specific action, resource, and owning computer, using one-time or saved permissions where supported. The owner enforces the grant and the same checks the app applies, including any required OS consent. Show the operator the target and any impact on active sessions when approval is needed. Return an operation receipt and the observed result so the agent can distinguish a submitted action from a service that actually started or stopped.

**Acceptance.** On a test computer, have an agent read Remote Desktop status, start it, stop it, and restart it through approved Proteus actions. Verify the actual service state and check whether a restart or stop ends an existing session. Repeat representative actions in settings, tabs, chats, and schedules. Check that denied, revoked, and wrong-computer grants block execution, and that retrying an action with an uncertain result reconciles the original receipt before submitting another operation.

## D07-06 — Attach screenshots to the selected question answer

With the **Your answer** field selected in a chat question, the operator clicked **Add screenshot to chat**. The screenshot appeared in the main chat composer while the question’s attachment area stayed empty.

Capture the selected composer when the screenshot action starts. Route the image to that question’s draft even if the capture picker or another window takes focus. If the request settles before capture completes, keep the screenshot available and ask the operator where to attach it.

**Acceptance.** Focus a question’s **Your answer** field, add a screenshot, and verify its attachment chip appears in that question. Send the answer and verify the image accompanies it. Repeat with two pending questions and with the main composer selected. Check that changing tabs during capture and settling the target question do not redirect the image to another draft.

## D07-07 — Copy files to the system clipboard

Add **Copy file to clipboard** to the right-click menu for every open file-backed tab, including documents, code, PDFs, images, and attachments. Copy the whole file associated with the clicked tab, even when a different tab is active. Use the operating system’s native clipboard format for copying files so the result pastes the same way as a file copied in Finder, File Explorer, or KDE Dolphin.

Offer the same **Copy file to clipboard** action in the Proteus file browser’s context menu. Keep **Copy** for the existing file browser **Paste** workflow. Writing a file to the system clipboard leaves any pending file browser copy available for internal paste.

For files open from a paired computer, use the existing authorized file access to stage a local copy before writing it to the clipboard. Keep the staged file available if the tab closes. If a file has unsaved edits, make clear which version will be copied. If the file cannot be read, report the failure and preserve the existing clipboard.

**Acceptance.** On macOS, Windows, and KDE Wayland, copy from representative file tabs and the file browser and paste into the native file manager, the Proteus attachment composer, and a website that supports file paste. Verify the filename and contents after pasting, including a filename with spaces or Unicode, a tab clicked while inactive, and a file from a paired computer after its tab closes. In the file browser, use **Copy** on one file and **Copy file to clipboard** on a second file. Verify file browser **Paste** pastes the first file and an external app pastes the second.

## D07-08 — Copy and paste text in Remote Desktop

Add two-way text clipboard transfer to a connected Remote Desktop session. A person should be able to paste local text into a remote app and copy text from a remote app into a local one. Use the same actions on macOS, Windows, Linux, iPhone and iPad viewers. Check the native clipboard on Windows, macOS, Linux X11 and KDE Wayland hosts. Keep file and rich clipboard formats as separately testable capabilities.

Bind transfers to the active computer and the host's control grant. Require a user action per transfer, preserve the local clipboard if a transfer fails, and stop on disconnect or revocation. A reconnect starts a fresh session in the same tab.

**Acceptance.** Copy and paste multiline Unicode text both ways on each supported host and viewer. Verify that denied consent, view-only access, and a closed or replaced session cannot transfer clipboard data. Confirm that empty, large, or unsupported data produces a clear result and that switching between two connected computers never sends text to the wrong computer.

## D07-09 — Bring the DeepSeek chat composer up to par with Claude and Codex

In **Start a new chat**, choosing DeepSeek squeezes the Provider and Model values down to “De…” and truncates the Reasoning value. The provider controls are staggered, and the pricing line adds a second row beneath some controls. The result is harder to scan and use than the Claude and Codex composers.

Use the shared chat composer layout for DeepSeek. Keep provider and model names readable and align the selectors and send button. Check the composer in both a new draft and an existing chat.

**Acceptance.** Compare DeepSeek, Claude, and Codex at the same regular and narrow window widths. Select each provider with a multiline draft open. Confirm the selected provider and model are readable, every available selector and the send button are reachable, and switching providers preserves the draft. Send a DeepSeek message and verify the follow-up composer keeps the same layout.

### Move DeepSeek rates to Run details

The DeepSeek composer shows the off-peak rate tier and per-million-token prices. Move the rate tier and cached input, uncached input, and output rates to the right-hand **Run details** panel beside the estimated run cost. Label the quoted rates separately from the cost accumulated by the run. Apply this placement to new chats and follow-up messages.

Round displayed DeepSeek costs to four decimal places in **Run details**, including the run total and **Costs by turn**. Keep full precision in the underlying cost records and calculations. Preserve the **estimated** and **partial** status labels.

**Acceptance.** Open a DeepSeek chat and verify that the right-hand panel shows the applicable model rates, units, and rate tier. Send a message and confirm the composer stays clear of pricing copy while the rates and estimated run cost remain available in **Run details**. Verify that a total of `$0.10513064` displays as **$0.1051 USD** and that the expanded per-turn rows use the same rounding.

### Attribute DeepSeek replies to DeepSeek

DeepSeek replies currently show **PROTEUS** as the transcript author even though the chat header identifies DeepSeek. Use the same provider naming and header treatment as Claude and Codex. Resolve the author from the provider recorded for each reply so historical turns retain their attribution. Keep the **Proteus** label for app-generated notices.

**Acceptance.** Verify that a DeepSeek reply shows **DeepSeek** while streaming and after completion and reopening. Check an existing DeepSeek transcript with recorded provider metadata, then confirm that Claude, Codex, and Proteus notices use their own labels.

### Continue DeepSeek chats at the tool-round limit

When DeepSeek reaches its per-turn tool-round limit, show an **Automatically continue at the tool-round limit** checkbox and a **Continue with automatic continuation** button on the limit message, following the Claude continuation controls. Save the checkbox for this chat. The button enables that setting and starts the next turn immediately.

Resume the same chat from its completed work with the current model, reasoning, tools, and permissions. Use the existing bounded continuation safeguards. Stop and pending user input take precedence.

**Acceptance.** Reach the tool-round limit with the setting off and verify that the chat waits. Click **Continue with automatic continuation** and verify that one new turn starts, completed tool calls are preserved, and the checkbox stays on after reopening the chat. Trigger the limit again to verify automatic continuation, then turn it off and confirm the next limit waits for the user.

### Deliver queued DeepSeek messages when the chat continues

In the reported DeepSeek chat, the turn hit its tool-round limit and Proteus marked it **Failed**. The shared queue advances only after a turn marked **Completed**, so the queued follow-up stayed in the composer. Sending a new draft into a failed chat can also start that draft ahead of the older queued message.

Give the tool-round limit a distinct recovery state. When the user continues or the saved continuation setting resumes the chat, start with the oldest queued message before a new draft or a generated continuation prompt. Keep queue order, attachments, and per-message model settings. For other failures that require review, show why the queue is paused and provide a way to send the next queued message after review.

**Acceptance.** Queue multiple messages during a DeepSeek turn and reproduce the tool-round limit. Test both manual and opted-in automatic continuation. Verify FIFO delivery exactly once, no replay of completed tools, and clear queue status after a genuine failure or Stop. Confirm that a newer draft cannot silently pass a waiting message and that normal completion still drains the queue.

### Add DeepSeek steering where supported

The DeepSeek adapter currently reports steering as unavailable. Verify which DeepSeek API and adapter combinations can apply a user update during an active turn. Offer **Steer** only where the update can reach that turn through a supported mechanism. Keep **Queue** available for a subsequent turn.

**Acceptance.** Send a steering update while a supported DeepSeek turn is running. Verify that it is delivered once to the active turn, with the current model settings and any pending approvals preserved. For unsupported combinations, verify that the composer offers **Queue** and that queued text reaches the next turn.

### Keep DeepSeek questions in the chat flow

Proteus currently waits for the answer to DeepSeek’s `ask_user` call before advancing its serial tool loop. Claude also waits for answers to blocking questions. Codex can additionally mark a question as nonblocking and let Proteus leave it open in the conversation.

Use the same inline question card and question queue for DeepSeek. Let the user answer in context and resume the same chat with its draft, model settings, and completed work intact. Check whether the DeepSeek tool-call protocol and adapter can leave explicitly nonblocking questions open while independent work proceeds. Wait at any step that needs the answer, including the next model request if it requires the tool result.

**Acceptance.** Test a required question and confirm that dependent work waits, the answer is attached to the correct question, and the chat resumes once. Where background questions are supported, confirm that independent work proceeds and the question remains answerable. Check cancellation and reopening, and verify that completed tools are never repeated just to deliver an answer.

## D07-10 — Show the target in every approval request

The compact approval card can show **Allow app action?** and the tool name alone. In the folder-access example, the path, requested mode, and scope are needed to make a decision. The same issue applies when a search or connected tool supplies its target as an argument.

Show the requested action and the target directly above the approval buttons. Include the resolved folder or file, search query, resource or website, and affected computer or workspace when the request supplies them. Show access mode and scope for folder requests and explain the reach of a remembered choice. Use the same request summary on desktop and mobile and keep credentials and unrelated arguments out of it.

**Acceptance.** Compare folder read and read/write access, an MCP search, an MCP resource read, a website request, and a command across providers and clients. Verify that the operator can identify the target and scope before allowing the call. Check escaped text, credential-bearing URLs, and requests where the provider supplies only an action. Approval decisions and saved permission matching should keep their existing behavior.

## D07-11 — Show Claude’s context window meter

Claude saves the CLI’s per-model usage report, while the shared **Context & tools** meter expects the active model’s context window and usage for the latest request in a common format. The Claude report is not currently translated into that format, so the meter stays hidden.

Normalize Claude’s reported context capacity and latest-request token count for the shared meter. Include cached input when Claude reports it, and keep cumulative run usage in **Run details**. Refresh the meter for the model and context tier actually used on each turn. If the capacity is known and latest-request usage is missing, show the window size without a filled meter.

**Acceptance.** Open a Claude chat and verify that **Context & tools** shows the window size and a meter once Claude reports the latest request’s usage. Compare it with the Codex and DeepSeek meters. Check a cached request, a multi-step tool turn, a model or context-tier change, and reopening the chat. Verify that the meter follows the latest request and that missing data never produces a guessed fill.

## D07-12 — Identify and recover navigation blockers during an update

A Linux update remained staged because its navigation checkpoint reported `window-unavailable`. The report could not establish whether the window was restoring, had crashed, or timed out while saving. A normal app restart cleared the Linux checkpoint and the update then passed its navigation comparison. A separate update review reported `synchronization-incomplete` for an untitled browser tab that was absent from the live inventory, with `open` and `browser-redirect` operations pending.

Show the affected device, window, and project in the update review. When a live tab is involved, show its current title and offer a way to locate it. Distinguish a live tab from a saved label or a stale pending operation. Support an owner-verified retry for unavailable windows and a scoped way to reconcile orphaned navigation operations while preserving open work and valid drafts.

**Acceptance.** Exercise a restoring window, a checkpoint timeout, and a pending browser open or redirect whose tab is absent from the live inventory. Verify that the review identifies the right device and location, gives the operator a recovery action they can perform, and lets the same staged update proceed once the checkpoint passes. Confirm that recovery preserves unrelated tabs, drafts, and history.

## Carryover from Dec 2

Dec 2 is the historical 0.2.51 release. The [original criteria](2026-12-02-release-plan.md), [implementation audit](releases/2026-12-02/implementation.md#combined-plan-audit) and [rollout ledger](releases/2026-12-02/rollout.md) are the baseline. Every case that lacks a passing receipt for its required build, device or platform carries forward, including inherited Nov 27, Nov 28, Nov 30 and Dec 1 cases. Reuse exact-build results for the parts they verified.

| Dec 7 work | Dec 2 and inherited scope | Outstanding work |
| --- | --- | --- |
| D07-13 — Complete successor rollout and repair update verification | D02-01, D02-11, D02-13, D02-14, D02-29, D01-07, D01-08, N30-14 and N30-15 | Extend D07-12 to cover post-restart owner timeouts, navigation preservation after replacement and rollback, and recovery with six windows and hundreds of tabs. Investigate Windows packaged launch and rerun the original source failure set. Verify owner-managed transfer, update storage, terminal blockers, device ID and managed rollout on physical owners. Qualify each deferred platform and sign and install only its accepted successor. Reconcile current publication, recovery and simulator retention through owner inventories. |
| D07-14 — Finish live Remote Desktop acceptance | D02-20, D02-28 and N30-21 | Verify real picture, input, monitor switching and reconnect on each supported host and viewer. Cover native Linux KDE Wayland through the installed Life-authorized app, macOS Screen Recording and Accessibility, Windows display changes and black-screen recovery, and physical iPhone/iPad gestures and reconnect. Use separate monitor selections for independent Wayland streams. Verify disabled sharing, revocation, notifications, scoped agent entry and recovery after update. Track clipboard under D07-08 and viewer latency from the recorded parking-lot report. |
| D07-15 — Finish camera, Reminders, Lookup and messaging work | D02-16, D02-18, D02-21 through D02-24, D01-10, N28-06, N28-07, N30-19, N30-27 and N30-28 | Complete Reolink grid clients, authorized SD/HD playback and scoped Bitwarden setup, linking and broker behavior. Finish packaged and authenticated web Reminders tests. Finish Lookup on physical iOS, native PDF and web frames. Run the full original messaging table for desktop, web, iPhone and iPad, including entry placement, composer and thread parity, presence, invites, files and Scratch, screenshot staging, relay/push, retention and recovery. |
| D07-16 — Validate desktop and mobile workflow fixes | D02-02 through D02-08, D02-15, D02-17, D02-19, D02-25 through D02-27 and D02-30 | Finish physical Finder attachment and screenshot Share/shortcut tests. Verify packaged Connections, menus, Providers layout, project tab restoration, incoming links, drag/move with a live shell, profile isolation, inactive thumbnails, approved browser-history reads and immediate opening of slow links. Qualify the element picker and Linux browser navigation and notification regressions. Carry forward mobile browser navigation, scrolling, zoom, Tab Overview previews, workspace folders, protected attachment delivery, and physical performance and desktop-to-mobile acceptance that still lack receipts. |
| D07-17 — Finish provider, schedule and cross-client acceptance | D02-09, D02-10, D02-12, D01-04 and D01-09, plus remaining rows of the inherited audit | Verify live Claude setup token, login, allowance and continuation. Finish provider-neutral MCP authentication and account reuse. Verify scope-safe scheduled folder and command approvals on the live owner and provider-independent Internet Search defaults. Reuse the original cases for Files placement, linked PDFs, agent controls, hover/trackpad and other incomplete rows. The default memory-vault question remains a design decision. |

Retain the original exact-build receipts and branch identities for the deferred work. Carry forward any source work in progress, including provider work, without treating a dirty checkout as a tested build. The Dec 7 version is reserved when the new release is opened.

Include the reported agent-opened browser viewport defect in D07-16. At a displayed zoom of 100%, the page rendered in a small rectangle and click coordinates did not match the picture. Check embedded view bounds, zoom and input coordinates when an agent opens or transfers control of a tab, and provide a recovery that keeps the tab open. Include the Linux duplicate **Agents** header after reconnect from the parking lot in the same client verification.

## Private evidence

Four original Dec 7 screenshots are saved in the operator's workspace under `account-setup-evidence`. They show the Engine Room navigation, the generic Connected badge, the Life workspace folder prompt, and the account card before the folder prompt appeared. The screenshot files contain local context and belong with the private release evidence.

The screenshot under `question-screenshot-evidence` shows the focused **Your answer** field and the attachment chip in the main chat composer.
