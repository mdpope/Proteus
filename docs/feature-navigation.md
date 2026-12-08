# Feature and navigation conventions

These are the shared product rules for new features and corrections to existing ones.
Use Projects and Team Tools as reference implementations; reuse shared navigation controls
instead of copying a feature-specific variation. Platform differences must preserve these rules.

## Desktop two-finger navigation

App tabs and embedded websites share the pause configured in **Engine Room → Application → Navigation**. The default is **100 ms**, adjustable from **50 to 400 ms**. At a horizontal scroll edge, continue until the arrow fills, hold still and lift when prompted. When a device or remote connection sends only wheel events, nudge farther in the same direction at the cue. Enter also confirms. In browser tabs, Back and Forward follow page history first. At the end of history, Back closes the tab and Forward can reopen a swipe-closed tab. [Gesture and demo](2026-11-30-release-plan.md#n30-24--pause-before-a-two-finger-swipe-changes-tabs-or-browser-history)

## Containers and resource views

- A browser tab opened by an ordinary agent chat belongs to its current project by default, including when a different window has focus. Explicit placement takes precedence. Display placement preserves the chat’s execution and access scope.
- Each desktop window stores its sidebar pin state with its session. On iPhone and iPad, choosing a workspace name in the sidebar opens Projects. Choosing a project restores its previous tab when available. Returning to an open workspace tab on iPad should restore its last valid project and tab or its explicitly selected workspace page, as on desktop. [Planned iPad correction](2026-11-30-release-plan.md#n30-17--restore-the-last-project-and-tab-when-returning-to-an-ipad-workspace-tab)
- Project creation, renaming and moves into a workspace compare names after trimming, Unicode NFC normalization and case-insensitive comparison. An existing project keeps its ID and content when another project receives a naming error.

- A resource type (scratch, reminder, browser, document, terminal) is independent of placement.
  A root tab stays at the root; project, workspace, chat and feature tabs stay in their container.
  Never infer placement from resource type, its associated project or the last sidebar selection.
- Reminders and Scratchpad are organization areas with persistent overview tabs. Opening an
  item from their overviews opens/focuses a resource view in that feature's secondary strip.
  Opening the same resource in another container does not move its existing view.
- A view has a stable ID distinct from the resource ID. Reopening a resource focuses its existing
  view in the requested container. File selection can change a scratch view's resource and title.
- Closing a view never completes/deletes its resource. Moving a view preserves execution owner,
  session, permission boundary, draft, history and retry identity. Project association is metadata.

## Tab strips

- Closing the selected tab opens the next visible tab to its right in the same strip. At the right edge, open the nearest visible tab on the left. If the strip is empty, show its parent or overview. Closing a background tab preserves the current selection. Use the displayed order after reordering, including when another client closes several tabs.

- Ordinary creation appends to the end of the initiating container's strip. Explicit Add left/right,
  drag reorder and owner-supplied link placement are intentional exceptions, not new defaults.
- The planned **Lookup → Search Google** action uses adjacent placement. Open the result immediately to the right of the view that supplied the text, in its window and strip. System features open the result on the top application strip. [Nov 30 Lookup plan](2026-11-30-release-plan.md#n30-28--look-up-words-anywhere-in-proteus)
- Choosing a type on New Tab replaces that placeholder in its existing slot. Selecting an existing
  tab never reorders it. Keep fixed overview tabs first. Restore saved owner order without a second
  feature-local ordering cache. Desktop views of a paired computer keep their window's saved
  order. Owner membership changes can still open, close, or move a shared resource.
- On iPad, selecting a tab directly in its strip preserves the horizontal offset. Opening
  a tab from the Tabs page, overview, or a link reveals it only as far as needed at the
  nearest edge. New tabs open in their assigned slot and leave the strip still if they fit.
- iPhone and iPad share browser tab actions across the strip, drawer, overview and browser
  menu. Adjacent creation keeps the source profile and Incognito mode. The menu can close
  visible browser siblings when the container does not provide its own bulk close actions.
- Plus and double-clicking empty strip space open the shared New Tab selector in that strip.
  Overview uses the shared tab overview. Keep shared icon metrics, borders and close controls;
  do not substitute dropdown menus. Feature resource choices may exclude chat as Team Tools does.
- Use the platform's tab icon colors for every resource type, including Remote Desktop.
  Website favicons keep their original colors when available.
  On iOS, the tab strips, iPhone drawer tab rows and New Tab choices use the palette accent
  for tab symbols and the light tab title color for labels.
- In iPhone landscape, the tab strip and its controls use the full horizontal viewport. Page
  content and the drawer keep the system’s side insets around the camera cutout and display corners.
- The title/select region and close X are separate buttons with separate hover highlights.
  Hovering a title must not highlight the X. Full-title/URL hints use the shared local hint controller.
  On desktop a hint overlapping an embedded browser uses a nonfocusable, click-through child
  above the live page. The renderer hint remains available for ordinary content and web.
  Use the platform's canonical root/project title inset and icon size, including the website's
  supplied favicon and ordinary fallback. Both hit regions fill the existing tab content height.
  Adding hover colors must not change strip
  dimensions or separator geometry; verify root as well as nested strips with pixel measurements.
- The Nov 30 plan extends the browser toolbar’s hover color to enabled app buttons and menu triggers, including Overview and Add tab on the main and nested strips. [Planned button hover behavior](2026-11-30-release-plan.md#n30-23--highlight-clickable-app-buttons-on-hover)
- Strips are flush with their parent navigation/content edges. Put margins inside page contents.
  Retain the global header/sidebar control, and restore each project's last selected view.
- Desktop workspace/project and feature strips use the shared metrics in
  `public/shared/navigation/feature-tabs.css`. Life uses that same geometry for
  both levels and shares its section icons with the sidebar. On iOS use the
  native controls and section metadata for tab and sidebar icons, with the native
  list and form palette for content panels. The Chats dashboard scope strip is a
  Chats-only presentation.

## Feature surfaces and editing

- Native setup uses `NativeForm` or `NativeList` for themed backgrounds and rows. Apply the
  shared editor appearance to setup sheets, including computer pairing and relay editing.
- Use the existing Proteus palette tokens, typography, icons and controls in both themes and
  with user color overrides. A native popup that ignores those colors needs a shared themed control.
- Use a fixed-width list rail and proportional content columns by default. Resize preferences
  retain their intended units: pixels for the rail and a fraction for the remaining width.
  Workbench dividers reach the bottom of the available viewport. Columns scroll independently;
  measure the actual mounted offset rather than subtracting a guessed navigation height.
- Item-card selection covers the card and remains highlighted while its record is open;
  completion/delete controls retain independent hit targets.
  Keyboard users get equivalent named controls. Hover and selection remain visibly distinct.
- Feature sidebar recents use the shared item treatment: resource icon, title/full-title hint,
  owner computer for machine-owned resources, and activity age. Account-owned reminders never
  have a computer label. Show seven initially, reveal four more per More action, and reset
  expansion on feature changes. Closing a tab retains the recent entry. History is metadata only,
  bound to its account/owner/storage root; opening still checks current resource access.
  A section without recents takes no extra space. Fetch and observe its data from the feature
  row or container so the list only allocates rows for visible items.
- Reminders belong to the Life account on the server. Desktop, browser and native clients keep
  local SQLite replicas of its revisioned change feed, including tombstones. Local caches grant
  no authority and never independently commit an effect. Scratchpad belongs to a computer's
  configured folder: choose the owner explicitly, refresh its workspace/project catalog and bind
  tabs, drafts and requests to that same owner/root. Device selection must not retarget open tabs.
- Keep edit/save feedback beside the editor heading. Changes are explicit where Save is present;
  Cancel restores the saved record. Preserve unsaved drafts and unconfirmed operation IDs across
  navigation/reload, and confirm before discarding. Never use navigation to commit a destructive action.

Offline/error/loading pages must retain owner selection and global navigation. Compact reminder
details support an edge swipe back to Items without closing the resource or committing edits.
Place selected files, workspace references and upload progress above the message editor. Reserve
their height inside the composer when the keyboard is visible. Keep Attach and Send in the footer.
Model controls use the executing computer’s catalog and show adjustable choices for the selected
model. Their resting backgrounds blend into the composer. Compact layouts use one options menu.

## Review and verification

Before adding another renderer/controller, inspect the shared navigation, viewers and controls.
Test root/project/feature placement, append and replacement order, restore, separate title/X hover,
both themes and user palette overrides. Include keyboard and small-window behavior. Use isolated
demo data and bounded Electron cleanup; test completion alone does not prove its process exited.
Record platform gaps honestly; a shared-renderer pass does not establish native/mobile parity.

### Default integration contract for new tab types and feature areas

Every ordinary new resource tab uses the common placement, close, universal selection page,
overview and bounded screenshot-preview lifecycle. Feature areas own their nested tab group;
sidebar return restores that group's last selected tab. Explicitly choosing its master remembers
the master instead. Global overview shows the same feature membership without duplicating these
tabs under the app root. Resource type never determines placement or changes access/owner.
Workspace Files is available alongside Scratch and Reminders in applicable shared selectors.

Screenshot previews apply to ordinary resource types and new feature areas by default, including
Scratch, Reminders and Files. Keep captures bounded, account/owner scoped and off the UI hot path.
Incognito always uses its privacy icon and must never capture, persist or relay a screenshot.
No new tab type is complete until placement, overview grouping, selection restoration, preview,
close/reopen and narrow-screen behavior are qualified; deviations require an explicit instruction.
