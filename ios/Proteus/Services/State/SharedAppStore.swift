import Foundation
import SwiftUI
import UIKit
import WebKit
import CryptoKit
import Security
import ImageIO
#if DEBUG
let nativeFixtureHTTPOrigin = ProcessInfo.processInfo.environment["PROTEUS_TEST_HTTP_ORIGIN"] ?? ProcessInfo.processInfo.environment["TEST_RUNNER_PROTEUS_TEST_HTTP_ORIGIN"] ?? "http://127.0.0.1:4329"
let nativeFixtureRelayOrigin = ProcessInfo.processInfo.environment["PROTEUS_TEST_RELAY_ORIGIN"] ?? ProcessInfo.processInfo.environment["TEST_RUNNER_PROTEUS_TEST_RELAY_ORIGIN"] ?? "ws://127.0.0.1:4328"
#else
let nativeFixtureHTTPOrigin = ""
let nativeFixtureRelayOrigin = ""
#endif
/// Account-scoped app data uses its own explicit OAuth consent, never a host's credentials.
@MainActor final class SharedAppStore: ObservableObject {
    @Published var scheduleRunsRequest: JSON = .null
    // App-session presentation survives drawer/view recreation; never sync it to an owner.
    @Published var sidebarWorkspaces = Set<String>()
    @Published var sidebarProjects = Set<String>()
    @Published var sidebarOtherComputers = false
    @Published var expandedQuestionQueues = Set<String>()
    struct ChatInputRequest: Equatable {
        let token = UUID()
        let hostID: String
        let chatID: String
        var questionID = ""
    }
    @Published var chatInputRequest: ChatInputRequest?

    @Published var snapshot: JSON = .null
    @Published var error: String?
    @Published var busy = false
    @Published var profilesEnabled = false { didSet { if !restoring { UserDefaults.standard.set(profilesEnabled, forKey: profilePreferenceKey); for tab in browserTabs where !profileAvailable(tab.profileId) { unload(tab.id, force: true) } } } }
    @Published private(set) var accountConnected = false
    @Published private(set) var profilesVerified = false
    private var profilePreferenceKey: String { "proteus.browser-profiles." + SHA256.hash(data: Data(account.utf8)).map { String(format: "%02x", $0) }.joined() }
    var browserProfiles: [JSON] { [.object(["id": .string("default"), "name": .string("Default")])] + (profilesEnabled && profilesVerified ? snapshot["browserProfiles"].array.filter { UUID(uuidString: $0["id"].string) != nil } : []) }
    func profileAvailable(_ id: String) -> Bool { browserProfiles.contains { $0["id"].string == id } }
    func browserLabel(_ tab: BrowserDescriptor) -> String { (tab.customTitle ?? (tab.title.isEmpty ? "New tab" : tab.title)) + " [" + (tab.incognito ? "Incognito" : profileName(tab.profileId)) + "]" }
    func profileName(_ id: String) -> String { browserProfiles.first { $0["id"].string == id }?["name"].string ?? "Unavailable profile" }
    static func persistentProfileStoreID(account: String, id: String) -> UUID { let bytes = Array(SHA256.hash(data: Data((account + "\0" + id).utf8)).prefix(16)); return UUID(uuid: (bytes[0],bytes[1],bytes[2],bytes[3],bytes[4],bytes[5],bytes[6],bytes[7],bytes[8],bytes[9],bytes[10],bytes[11],bytes[12],bytes[13],bytes[14],bytes[15])) }

    @Published var browserTabs: [BrowserDescriptor] = [] { didSet {
        let previous = oldValue.filter { !$0.incognito }, current = browserTabs.filter { !$0.incognito }
        if previous != current {
            if !appliedWorkspaceTabProjections.isEmpty {
                let previousByScope = Dictionary(grouping: previous, by: \.scope)
                let currentByScope = Dictionary(grouping: current, by: \.scope)
                for scope in appliedWorkspaceTabProjections.keys where previousByScope[scope] != currentByScope[scope] {
                    appliedWorkspaceTabProjections[scope] = nil
                }
            }
            saveBrowsers(); contentTabsChanged()
        }
    } }
    @Published private(set) var currentTeamOwner: String?
    @Published var selectedBrowser: String?
    @Published var selectedMainBrowser: String?
    @Published private(set) var mainBrowserSelectionRequest: MainBrowserSelectionRequest?
    @Published var scopedSelection: [String: String] = [:]
    @Published private(set) var workspaceContentDescriptors: [String: [JSON]] = [:]
    @Published private(set) var documentTabs: [NativeDocumentDescriptor] = []
    @Published private(set) var chatSelectedChildren: [String: String] = [:]
    @Published private(set) var chatChildOrder: [String: [String]] = [:]
    @Published var draftAttachments: [String: [NativeDraftAttachment]] = [:]
    var chatScrollLocations: [String: NativeChatScrollLocation] = [:]
    // Reading metadata stays local to this account/device. Persist on a completed
    // gesture or lifecycle transition, never on each scroll-frame callback.
    private var chatPositionNamespace = ""
    private var chatPositionKey: String { "proteus.chat-positions." + SHA256.hash(data: Data((chatPositionNamespace + ":" + account).utf8)).map { String(format: "%02x", $0) }.joined() }
    private func chatPositionID(_ key: String) -> String { SHA256.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined() }
    private func storedChatPositions() -> [String: NativeChatReadingRecord] {
        guard let data = UserDefaults.standard.data(forKey: chatPositionKey), data.count <= 512 * 1024,
              let rows = try? JSONDecoder().decode([String: NativeChatReadingRecord].self, from: data) else { return [:] }
        return rows.filter { $0.value.location.valid && $0.value.touchedAt.isFinite }
    }
    func chatScrollLocation(for key: String) -> NativeChatScrollLocation? {
        if let location = chatScrollLocations[key] { return location }
        guard !account.isEmpty, let row = storedChatPositions()[chatPositionID(key)] else { return nil }
        chatScrollLocations[key] = row.location
        return row.location
    }
    func persistChatScrollLocation(for key: String) {
        guard !account.isEmpty, let location = chatScrollLocations[key], location.valid else { return }
        var rows = storedChatPositions()
        rows[chatPositionID(key)] = NativeChatReadingRecord(location: location, touchedAt: Date().timeIntervalSince1970)
        let retained = rows.sorted { $0.value.touchedAt > $1.value.touchedAt }.prefix(200)
        if let data = try? JSONEncoder().encode(Dictionary(uniqueKeysWithValues: retained.map { ($0.key, $0.value) })) { UserDefaults.standard.set(data, forKey: chatPositionKey) }
    }
    func clearChatScrollLocation(for key: String) {
        chatScrollLocations.removeValue(forKey: key)
        var rows = storedChatPositions()
        guard rows.removeValue(forKey: chatPositionID(key)) != nil else { return }
        if let data = try? JSONEncoder().encode(rows) { UserDefaults.standard.set(data, forKey: chatPositionKey) }
    }
    var documentScrollOffsets: [String: CGFloat] = [:]
    private var documentPositionKey: String { "proteus.document-positions." + SHA256.hash(data: Data(account.utf8)).map { String(format: "%02x", $0) }.joined() }
    private var pendingDocumentPositions: [String: [String: Double]] = [:]
    private var documentPositionTask: Task<Void, Never>?
    private func documentPositionID(_ key: String) -> String { SHA256.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined() }
    func documentScrollOffset(for key: String) -> CGFloat? {
        if let cached = documentScrollOffsets[key] { return cached }
        let entries = UserDefaults.standard.dictionary(forKey: documentPositionKey)?["entries"] as? [String: [String: Double]]
        guard let value = entries?[documentPositionID(key)]?["offset"], value.isFinite, value >= 0, value <= 50_000_000 else { return nil }
        return CGFloat(value)
    }
    func rememberDocumentScrollOffset(_ offset: CGFloat, for key: String) {
        guard offset.isFinite, offset >= 0, offset <= 50_000_000 else { return }
        documentScrollOffsets[key] = offset
        if documentScrollOffsets.count > 200 { for old in documentScrollOffsets.keys.sorted().filter({ $0 != key }).prefix(documentScrollOffsets.count - 200) { documentScrollOffsets.removeValue(forKey: old) } }
        pendingDocumentPositions[documentPositionID(key)] = ["offset": Double(offset), "at": Date().timeIntervalSince1970]
        documentPositionTask?.cancel()
        documentPositionTask = Task { [weak self] in
            do { try await Task.sleep(for: .milliseconds(250)) } catch { return }
            self?.flushDocumentScrollPositions()
        }
    }
    func flushDocumentScrollPositions() {
        documentPositionTask?.cancel(); documentPositionTask = nil
        guard !pendingDocumentPositions.isEmpty else { return }
        var saved = UserDefaults.standard.dictionary(forKey: documentPositionKey) ?? ["schemaVersion": 1]
        var entries = saved["entries"] as? [String: [String: Double]] ?? [:]
        entries.merge(pendingDocumentPositions) { _, current in current }; pendingDocumentPositions = [:]
        if entries.count > 200 { for old in entries.sorted(by: { ($0.value["at"] ?? 0) < ($1.value["at"] ?? 0) }).prefix(entries.count - 200) { entries.removeValue(forKey: old.key) } }
        saved["entries"] = entries; UserDefaults.standard.set(saved, forKey: documentPositionKey)
    }
    var draftMessageIDs: [String: String] = [:]
    var draftSessionIDs: [String: String] = [:]
    private var documentContents: [String: String] = [:]
    private var previewVersions: [String: String] = [:]
    private var documentSessions: [String: NativeDocumentSession] = [:]
    @Published var selectedTeamListID = ""
    @Published var standupOrders: [String: [JSON]] = [:]
    @Published var standupCompleted: [String: Set<String>] = [:]
    @Published var unloadedBrowsers = Set<String>()
    @Published private(set) var browserNavigation: [String: BrowserNavigationState] = [:]
    @Published var linkChatDraft: BrowserChatDraft?
    @Published var exportFile: BrowserExportFile?
    @Published var blockVideoAutoplay = UserDefaults.standard.bool(forKey: "proteus.block-video-autoplay")
    @Published var loadedTabLimit = max(1, min(256, UserDefaults.standard.object(forKey: "proteus.loaded-tab-limit") as? Int ?? 4)) {
        didSet {
            UserDefaults.standard.set(max(1, min(256, loadedTabLimit)), forKey: "proteus.loaded-tab-limit")
            scheduleBrowserPrune()
        }
    }
    func pageScale(_ tab: BrowserDescriptor) -> Int { min(500, max(25, tab.pageScalePercent ?? 100)) }
    private func applyPageScale(_ tab: BrowserDescriptor, to view: WKWebView) {
        let zoom = CGFloat(pageScale(tab)) / 100
        if view.pageZoom != zoom { view.pageZoom = zoom }
    }
    func adjustPageScale(_ id: String, delta: Int) {
        guard let index = browserTabs.firstIndex(where: { $0.id == id && $0.url != nil }) else { return }
        let scale = delta == 0 ? 100 : min(500, max(25, pageScale(browserTabs[index]) + delta))
        guard scale != pageScale(browserTabs[index]) else { return }
        browserTabs[index].pageScalePercent = scale == 100 ? nil : scale
        if let view = browserViews[id] { applyPageScale(browserTabs[index], to: view) }
    }
    private func videoScript() -> String {
        // Use the same player-scoped trusted-gesture policy as desktop. Only its portable
        // function body is executed; no Electron preload or host bridge enters WebKit.
        guard let url = Bundle.main.url(forResource: "browser-video-preload", withExtension: "cjs"),
              let source = try? String(contentsOf: url, encoding: .utf8),
              let start = source.range(of: "func:enabled=>{"), let end = source.range(of: "},args:[blocked]});}", range: start.upperBound..<source.endIndex) else { return "" }
        return "((enabled)=>{" + source[start.upperBound..<end.lowerBound] + "})(" + (blockVideoAutoplay ? "true" : "false") + ");"
    }
    private func installVideoPolicy(_ view: WKWebView) { view.configuration.userContentController.addUserScript(WKUserScript(source: videoScript(), injectionTime: .atDocumentStart, forMainFrameOnly: false)) }
    func setBlockVideoAutoplay(_ value: Bool) {
        blockVideoAutoplay = value; UserDefaults.standard.set(value, forKey: "proteus.block-video-autoplay")
        for view in browserViews.values { let controller = view.configuration.userContentController; let scripts = controller.userScripts.filter { !$0.source.contains("Symbol.for('proteus.video-autoplay')") }; controller.removeAllUserScripts(); for script in scripts { controller.addUserScript(script) }; installVideoPolicy(view); if let native = view as? NativeLinkWebView { native.updateVideoPolicy(videoScript()) } else { view.evaluateJavaScript(videoScript(), completionHandler: nil) } }
    }
    @Published var downloadNotice: String?
    @Published var downloadError: String?
    @Published var downloads: [UUID: NativeLinkDownload] = [:]
    @Published var downloadHistory: [NativeDownloadRecord] = []
    @Published var downloadFolderName: String = UserDefaults.standard.string(forKey: "proteus.download-folder-name") ?? "Downloads in Proteus"

    func downloadChanged(_ row: NativeDownloadRecord) { if let index = downloadHistory.firstIndex(where: { $0.id == row.id }) { downloadHistory[index] = row } else { downloadHistory.insert(row, at: 0); downloadNotice = "Download started" } }
    func downloadDirectory() throws -> URL {
        if let bookmark = UserDefaults.standard.data(forKey: "proteus.download-folder") { var stale = false; let url = try URL(resolvingBookmarkData: bookmark, options: [], bookmarkDataIsStale: &stale); if stale { throw NSError(domain: "Proteus", code: 1, userInfo: [NSLocalizedDescriptionKey: "Choose the download folder again in Browser settings."]) }; return url }
        return FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("Downloads", isDirectory: true)
    }
    func chooseDownloadDirectory(_ url: URL?) {
        do { if let url { let access = url.startAccessingSecurityScopedResource(); defer { if access { url.stopAccessingSecurityScopedResource() } }; let data = try url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil); UserDefaults.standard.set(data, forKey: "proteus.download-folder"); downloadFolderName = url.lastPathComponent } else { UserDefaults.standard.removeObject(forKey: "proteus.download-folder"); downloadFolderName = "Downloads in Proteus" }; UserDefaults.standard.set(downloadFolderName, forKey: "proteus.download-folder-name") } catch { downloadError = error.localizedDescription }
    }
    func receiveDownload(_ download: WKDownload) { guard downloads.count < 32 else { download.cancel(); downloadError = "Finish or cancel a download before starting more."; return }; let transfer = NativeLinkDownload(shared: self, saveAs: false); downloads[transfer.id] = transfer; transfer.attach(download) }
    private var contentSync: [String: (remote: RemoteStore, kind: String, id: String, host: String)] = [:]
    private var contentReadAt: [String: Date] = [:]
    private var contentReadSessions: [String: Int] = [:]
    private var contentHosts: [String: String] = [:]
    private var contentSnapshots: [String: JSON] = [:]
    private var contentSnapshotRevision = 0
    private struct WorkspaceTabProjection: Equatable {
        let documents: [NativeDocumentDescriptor]
        let order: [String]
        let owner: String?
    }
    private var appliedWorkspaceTabProjections: [String: WorkspaceTabProjection] = [:]
    private var tabCacheSlots = NativeTabCacheSlots()
    private var tabCacheReadError: RemoteError?

    private func setContentSnapshot(_ value: JSON?, in scope: String) {
        guard contentSnapshots[scope] != value else { return }
        appliedWorkspaceTabProjections[scope] = nil
        contentSnapshots[scope] = value
        contentSnapshotRevision &+= 1
    }
    private func workspaceTabProjection(_ scope: String) -> WorkspaceTabProjection {
        WorkspaceTabProjection(documents: documents(in: scope), order: chatChildOrder[scope] ?? [], owner: contentHosts[scope])
    }
    // Temporary, bounded reconciliation evidence contains no URLs, titles, text or keys.
    // This lets a guided device check distinguish a live owner read from a saved cache.
    private var contentReadEvidence: [String: JSON] = [:]
    private var contentReadAttempts: [String: JSON] = [:]
    private var contentEvidenceURL = FileManager.default.temporaryDirectory.appendingPathComponent("proteus-tab-sync-evidence.json")
    private let contentEvidenceQueue = DispatchQueue(label: "Proteus.tab-sync-evidence", qos: .utility)
    private func recordContentRead(_ snapshot: JSON, scope: String) {
        let ids = snapshot["tabs"].array.map { $0["id"] }
        let previous = contentReadEvidence[scope], now = Date().timeIntervalSince1970
        if previous?["revision"] == snapshot["revision"], previous?["tabIds"] == .array(ids), now - Double(previous?["at"].int ?? 0) < 30 { return }
        contentReadEvidence[scope] = .object(["revision": snapshot["revision"], "tabIds": .array(ids), "at": .number(now)])
        let keep = contentReadEvidence.sorted { $0.value["at"].int > $1.value["at"].int }.prefix(64)
        contentReadEvidence = Dictionary(uniqueKeysWithValues: keep.map { ($0.key, $0.value) })
        writeContentEvidence()
    }
    private func recordContentAttempt(_ scope: String, phase: String, error: Error? = nil) {
        let known = ["offline", "invalid-project", "pending-retry", "requesting", "received", "failed", "expired-retained"]
        guard known.contains(phase) else { return }
        let failure = (error as? RemoteError).map { $0.message == "Command expired. Refresh before trying again." ? "expired" : $0.code == "JOURNAL_BUSY" ? "journal-busy" : "owner-error" } ?? (error == nil ? "" : "transport-error")
        let previous = contentReadAttempts[scope], now = Date().timeIntervalSince1970
        if previous?["phase"].string == phase, previous?["failure"].string == failure, now - Double(previous?["at"].int ?? 0) < 5 { return }
        contentReadAttempts[scope] = .object(["phase": .string(phase), "failure": .string(failure), "at": .number(now), "pendingCount": .number(Double(contentPending[scope]?.count ?? 0)), "hasReceipt": .bool(contentRequests[scope] != nil), "cachedRevision": contentSnapshots[scope]?["revision"] ?? .null, "operationKinds": .array(Array(Set((contentPending[scope] ?? []).map { $0["action"].string })).sorted().prefix(12).map(JSON.string))])
        contentReadAttempts = Dictionary(uniqueKeysWithValues: contentReadAttempts.sorted { $0.value["at"].int > $1.value["at"].int }.prefix(64).map { ($0.key, $0.value) })
        writeContentEvidence()
    }
    private func writeContentEvidence() {
        let value = JSON.object(["schemaVersion": .number(1), "scopes": .object(contentReadEvidence), "attempts": .object(contentReadAttempts)])
        guard let data = try? JSONEncoder().encode(value), data.count <= 1_000_000 else { return }
        let url = contentEvidenceURL
        contentEvidenceQueue.async { try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true); try? data.write(to: url, options: .atomic) }
    }

    private(set) var contentPending: [String: [JSON]] = [:]
    private var contentRequests: [String: JSON] = [:]
    private(set) var legacyContentReview: [String: JSON] = [:]
    private var contentBackoff: [String: (until: Date, attempts: Int, notified: Date)] = [:]
    @Published private(set) var browserConflicts: [NativeBrowserNavigationConflict] = []
    private var contentBusy = Set<String>()
    private var ownerProjectResets: [String: String] = [:]
    private var applyingContent = false
    private var account = ""
    private var restoring = false
    private var browserViews: [String: WKWebView] = [:]
    @Published private(set) var browserSavedPages: [String: Date] = [:]
    private var browserArchiveTasks: [String: Task<Void, Never>] = [:]
    private var browserArchiveRules: [String: WKContentRuleList] = [:]
    private var archiveCaptureTimes: [String: Date] = [:]
    private lazy var pageCache = NativeBrowserPageCache(root: sharedCacheRoot.appendingPathComponent("page-cache", isDirectory: true))
    private func pageCacheIdentity(_ tab: BrowserDescriptor) -> String {
        String(decoding: try! JSONEncoder().encode([account, tab.ownerHostId ?? "", tab.profileId, tab.contentTabId ?? tab.id, tab.url ?? ""]), as: UTF8.self)
    }
    func beginLiveBrowserLoad(_ id: String) {
        browserArchiveTasks.removeValue(forKey: id)?.cancel()
        browserSavedPages[id] = nil
        if let rule = browserArchiveRules.removeValue(forKey: id) { browserViews[id]?.configuration.userContentController.remove(rule) }
        browserViews[id]?.configuration.defaultWebpagePreferences.allowsContentJavaScript = true
    }
    /// Background snapshot of the visible page: no 30-second throttle or settle delay, under a
    /// background task. The same privacy guards apply (no login/OAuth/checkout or password fields).
    func captureBrowserPageForBackground(_ id: String) {
        guard !isIncognito(id) else { return }
        guard browserSavedPages[id] == nil, let tab = browserTabs.first(where: { $0.id == id }),
              let view = browserViews[id], !view.isLoading, view.url?.absoluteString == tab.url,
              let text = tab.url, let url = URL(string: text), ["https", "http"].contains(url.scheme), url.user == nil, url.password == nil,
              !url.path.lowercased().contains("login"), !url.path.lowercased().contains("oauth"), !url.path.lowercased().contains("checkout"), let key = sharedCacheKey() else { return }
        let identity = pageCacheIdentity(tab), cache = pageCache, owner = account, work = NativeBackgroundWork.begin("Save Proteus page")
        archiveCaptureTimes[id] = Date()
        browserArchiveTasks[id]?.cancel()
        browserArchiveTasks[id] = Task { @MainActor [weak self, weak view] in
            defer { NativeBackgroundWork.end(work) }
            do {
                guard let self, let view, self.account == owner, self.browserViews[id] === view, view.url == url else { return }
                let sensitive = try await view.evaluateJavaScript("!!document.querySelector('input[type=password],input[autocomplete*=cc-],input[autocomplete*=password]')") as? Bool
                guard sensitive == false else { return }
                let data = try await view.nativeArchiveData()
                guard self.account == owner, view.url == url else { return }
                try await cache.save(data, identity: identity, key: key)
            } catch { /* Disposable cache failures never interrupt browsing. */ }
        }
    }
    /// The page's web content process ended (typically reclaimed in the background). A visible
    /// page reopens from its saved snapshot or reloads at its reading position; a hidden one is
    /// unloaded and loads when selected again.
    func browserContentTerminated(_ id: String, view: WKWebView) {
        guard browserViews[id] === view, let tab = browserTabs.first(where: { $0.id == id }) else { return }
        guard view.window != nil, let text = tab.url, let url = URL(string: text) else { unload(id, force: true); return }
        beginLiveBrowserLoad(id)
        if tab.readingPosition?.url == tab.url { pendingBrowserPositions[id] = Date().addingTimeInterval(8) }
        mirroredBrowserLoads.insert(id)
        pendingBrowserLoads[id] = url.absoluteString
        restoreBrowserPage(tab, view: view, url: url)
    }
    func captureBrowserPage(_ id: String) {
        guard !isIncognito(id) else { return }
        guard browserSavedPages[id] == nil, Date().timeIntervalSince(archiveCaptureTimes[id] ?? .distantPast) > 30,
              UIApplication.shared.applicationState == .active, let tab = browserTabs.first(where: { $0.id == id }),
              let view = browserViews[id], !view.isLoading, view.window != nil, view.url?.absoluteString == tab.url,
              let text = tab.url, let url = URL(string: text), ["https", "http"].contains(url.scheme), url.user == nil, url.password == nil,
              !url.path.lowercased().contains("login"), !url.path.lowercased().contains("oauth"), !url.path.lowercased().contains("checkout"), let key = sharedCacheKey() else { return }
        let identity = pageCacheIdentity(tab), cache = pageCache, owner = account
        archiveCaptureTimes[id] = Date()
        browserArchiveTasks[id]?.cancel()
        browserArchiveTasks[id] = Task { @MainActor [weak self, weak view] in
            do {
                try await Task.sleep(for: .seconds(3))
                guard let self, let view, !Task.isCancelled, self.account == owner, self.browserViews[id] === view, view.url == url,
                      !view.scrollView.isDragging, !view.scrollView.isDecelerating, !view.isLoading else { return }
                let sensitive = try await view.evaluateJavaScript("!!document.querySelector('input[type=password],input[autocomplete*=cc-],input[autocomplete*=password]')") as? Bool
                guard sensitive == false else { return }
                let data = try await view.nativeArchiveData()
                guard !Task.isCancelled, self.account == owner, view.url == url else { return }
                try await cache.save(data, identity: identity, key: key)
            } catch { /* Disposable cache failures never interrupt browsing. */ }
        }
    }
    private func restoreBrowserPage(_ tab: BrowserDescriptor, view: WKWebView, url: URL) {
        if tab.incognito { view.load(URLRequest(url: url)); return }
        let identity = pageCacheIdentity(tab), owner = account, key = sharedCacheKey(), cache = pageCache
        browserArchiveTasks[tab.id] = Task { @MainActor [weak self, weak view] in
            let saved = if let key { await cache.read(identity: identity, key: key) } else { nil as NativeBrowserPageSnapshot? }
            guard !Task.isCancelled, let self, let view, self.account == owner, self.browserViews[tab.id] === view, self.browserTabs.first(where: { $0.id == tab.id })?.url == url.absoluteString else { return }
            if let saved {
                do {
                    let rule = try await WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "proteus-saved-page-offline-v1", encodedContentRuleList: "[{\"trigger\":{\"url-filter\":\"^https?://\"},\"action\":{\"type\":\"block\"}}]")!
                    guard !Task.isCancelled, self.browserViews[tab.id] === view else { return }
                    view.configuration.userContentController.add(rule); self.browserArchiveRules[tab.id] = rule
                    self.browserSavedPages[tab.id] = saved.savedAt
                    view.configuration.defaultWebpagePreferences.allowsContentJavaScript = false
                    view.load(saved.data, mimeType: "application/x-webarchive", characterEncodingName: "UTF-8", baseURL: url)
                    return
                } catch { /* A live load is the fallback when a saved page cannot be isolated. */ }
            }
            view.load(URLRequest(url: url))
        }
    }
    private var browserPositionTasks: [String: Task<Void, Never>] = [:]
    private var pendingBrowserPositions: [String: Date] = [:]
    func captureBrowserReadingPosition(_ id: String) {
        guard pendingBrowserPositions[id] == nil,
              let view = browserViews[id], let url = view.url?.absoluteString,
              let index = browserTabs.firstIndex(where: { $0.id == id }), browserTabs[index].url == url else { return }
        let offset = view.scrollView.contentOffset
        guard offset.x.isFinite, offset.y.isFinite else { return }
        let position = BrowserReadingPosition(url: url, x: Double(max(0, offset.x)), y: Double(max(0, offset.y)))
        if browserTabs[index].readingPosition != position {
            // Reading position is a device-local cache field. Saving it must not
            // rebuild and compare every shared tab scope after each scroll.
            let wasApplying = applyingContent; applyingContent = true
            browserTabs[index].readingPosition = position
            applyingContent = wasApplying
        }
    }
    func restoreBrowserReadingPosition(_ id: String) {
        guard let deadline = pendingBrowserPositions[id] else { return }
        guard deadline > Date(), let view = browserViews[id],
              let tab = browserTabs.first(where: { $0.id == id }), let position = tab.readingPosition,
              tab.url == position.url, position.x.isFinite, position.y.isFinite, position.x >= 0, position.y >= 0 else { pendingBrowserPositions[id] = nil; return }
        // Initial WebKit layout can precede its URL/content. Keep the bookmark
        // until this document is large enough, or a physical gesture takes over.
        guard view.url?.absoluteString == position.url, view.scrollView.contentSize.height > 0 else { return }
        let scroll = view.scrollView, maximumY = max(0, scroll.contentSize.height - scroll.bounds.height)
        let target = CGPoint(x: position.x, y: min(position.y, maximumY))
        scroll.setContentOffset(target, animated: false)
        if !view.isLoading, maximumY >= position.y, abs(scroll.contentOffset.y - position.y) < 2 && abs(scroll.contentOffset.x - position.x) < 2 { pendingBrowserPositions[id] = nil }
    }
    private func observeBrowserPosition(_ view: WKWebView, id: String) -> NSKeyValueObservation {
        view.scrollView.observe(\.contentOffset, options: [.new]) { [weak self, weak view] _, _ in
            Task { @MainActor [weak self, weak view] in
                guard let self, let view, self.browserViews[id] === view else { return }
                guard self.browserPositionTasks[id] == nil else { return }
                self.browserPositionTasks[id] = Task { @MainActor [weak self, weak view] in
                    // One task per gesture, rather than cancelling/allocating a
                    // pair of main-actor tasks for every display frame.
                    repeat {
                        do { try await Task.sleep(for: .milliseconds(300)) } catch { return }
                    } while view?.scrollView.isDragging == true || view?.scrollView.isDecelerating == true
                    self?.captureBrowserReadingPosition(id)
                    self?.browserPositionTasks[id] = nil
                }
            }
        }
    }

    private var profileStores: [String: WKWebsiteDataStore] = [:]
    private var browserObservations: [String: [NSKeyValueObservation]] = [:]
    private var browserTouched: [String: Date] = [:]
    private var browserPruneTask: Task<Void, Never>?
    private var historyNavigation: [String: Int] = [:]
    private var pendingBrowserLoads: [String: String] = [:]
    private var nativeHistoryPosition: [String: Int] = [:]
    private var twoFingerDeadlines: [String: Date] = [:]
    func markTwoFingerNavigation(_ id: String) { twoFingerDeadlines[id] = Date().addingTimeInterval(0.3) }
    func isTwoFingerNavigation(_ id: String) -> Bool { (twoFingerDeadlines[id] ?? .distantPast) > Date() }
    private var explicitBrowserNavigations = Set<String>()
    private var mirroredBrowserLoads = Set<String>()
    private var browserOperations: [String: JSON] = [:]
    @Published private(set) var browserFavicons: [String: UIImage] = [:]
    private var faviconAttempts: [String: Date] = [:]
    @Published private(set) var historyCache: [String: [JSON]] = [:]
    @Published private(set) var historyStatus: [String: String] = [:]
    private(set) var historyOutbox: [JSON] = []
    private var historyCacheVersion = 0
    private var historyInvalidations: [String: Int] = [:]
    private var legacyHistoryOutbox: [JSON] = []
    private var historyJournalReadError: Error?
    private var historyFlushing = Set<String>()
    private var historyRefreshing = Set<String>()
    private var historyRefreshed: [String: Date] = [:]
    private var insertionOrigins: [String: NativeContentTabProjection.Insertion] = [:]
    private let cacheWriter: NativeSharedCacheWriter
    private let sharedCacheRoot: URL
    private let sharedCacheKey: () -> String?
    let browserClipboard: NativeBrowserClipboard
    @Published private(set) var startupCachesReady = false
    private var startupCacheRead: Task<StartupCaches, Never>?
    private let maintenanceArguments: [String]

    private struct StartupCaches: Sendable {
        var documents: JSON = .null
        var contentSnapshots: [String: JSON] = [:]
        var ownerSnapshotReference: JSON = .null
        var journalFields: [String: JSON] = [:]
        var tabKey: String?
        var tabCacheError: RemoteError?
        var documentTabs: [NativeDocumentDescriptor] = []
        var conflicts: [NativeBrowserNavigationConflict] = []
        var history: [String: [JSON]] = [:]
        var legacyVisits: [JSON] = []
        var visits: [JSON] = []
        var journalError: RemoteError?
        var error: String?
    }

    init(cacheWriter: NativeSharedCacheWriter = .shared, cacheRoot: URL? = nil, cacheKey: @escaping () -> String? = BrowserCacheKeychain.key, maintenanceArguments: [String] = ProcessInfo.processInfo.arguments, browserClipboard: NativeBrowserClipboard? = nil, deferStartupRead: Bool = false) {
        self.browserClipboard = browserClipboard ?? .shared
        self.cacheWriter = cacheWriter
        self.maintenanceArguments = maintenanceArguments
        if let cacheRoot { contentEvidenceURL = cacheRoot.appendingPathComponent("proteus-tab-sync-evidence.json") }
        chatPositionNamespace = cacheRoot?.path ?? ""
        sharedCacheRoot = cacheRoot ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Proteus")
        sharedCacheKey = cacheKey
        if !deferStartupRead {
            applyStartupCaches(Self.readStartupCaches(root: sharedCacheRoot, key: sharedCacheKey(), writer: cacheWriter))
        }
    }

    func restoreStartupCaches() async {
        guard !startupCachesReady else { return }
        if startupCacheRead == nil {
            let root = sharedCacheRoot, key = sharedCacheKey(), writer = cacheWriter
            startupCacheRead = Task.detached(priority: .userInitiated) {
                Self.readStartupCaches(root: root, key: key, writer: writer)
            }
        }
        guard let loaded = await startupCacheRead?.value, !startupCachesReady else { return }
        applyStartupCaches(loaded)
        startupCacheRead = nil
    }

    private nonisolated static func readStartupCaches(root: URL, key: String?, writer: NativeSharedCacheWriter) -> StartupCaches {
        var result = StartupCaches()
        do { try writer.flush() } catch { result.error = error.localizedDescription }
        guard let key else {
            result.journalError = RemoteError(message: "Unlock this device before syncing local browser visits.")
            return result
        }
        func read(_ file: String, aad: String) throws -> JSON {
            let bytes = try Data(contentsOf: root.appendingPathComponent(file))
            return try RemoteCrypto.open(String(decoding: bytes, as: UTF8.self), key: key, aad: aad)
        }
        func decode<T: Decodable>(_ value: JSON, as type: T.Type) -> T? {
            guard let bytes = try? JSONEncoder().encode(value) else { return nil }
            return try? JSONDecoder().decode(type, from: bytes)
        }
        do {
            let stored = try read("document-tabs.enc", aad: "proteus-mobile-document-tabs-v1")
            let (documents, fields) = try NativeTabCacheSlots.loadJournal(stored, root: root, key: key)
            result.documents = documents
            result.journalFields = fields
            result.tabKey = key
            let reference = documents["ownerSnapshots"]
            if reference == .null {
                result.contentSnapshots = documents["contentSnapshots"].object
            } else {
                do {
                    result.contentSnapshots = try NativeTabCacheSlots.read(reference, root: root, key: key)
                    result.ownerSnapshotReference = reference
                } catch {
                    result.tabCacheError = RemoteError(message: "Local tab synchronization data could not be read: " + error.localizedDescription)
                    result.error = result.tabCacheError?.message
                }
            }
            result.documentTabs = Array((decode(documents["tabs"], as: [NativeDocumentDescriptor].self) ?? []).prefix(100))
            result.conflicts = decode(documents["browserConflicts"], as: [NativeBrowserNavigationConflict].self) ?? []
        } catch let error as CocoaError where error.code == .fileReadNoSuchFile && !FileManager.default.fileExists(atPath: root.appendingPathComponent("document-tabs.enc").path) {
            // A new installation has no tab journal yet.
        } catch {
            result.tabCacheError = RemoteError(message: "Local tab synchronization data could not be read: " + error.localizedDescription)
            result.error = result.tabCacheError?.message
        }
        if let history = try? read("browser-history.enc", aad: "proteus-mobile-history-v1") {
            result.legacyVisits = history["outbox"].array
            let threshold = historyCacheStart()
            result.history = history["cache"].object.mapValues {
                $0.array.filter { ProviderAllowance.date($0["visitedAt"].string).map { $0 >= threshold } == true }
            }
        }
        do {
            let journal = try read("browser-history-outbox.enc", aad: "proteus-mobile-history-outbox-v1")
            guard case .array(let visits) = journal else { throw RemoteError(message: "Invalid browser history outbox.") }
            result.visits = visits
            result.legacyVisits = []
        } catch let error as CocoaError where error.code == .fileReadNoSuchFile {
            result.visits = result.legacyVisits
        } catch {
            result.journalError = RemoteError(message: error.localizedDescription)
            result.error = "Local browser visits could not be read: " + error.localizedDescription
        }
        return result
    }

    private func applyStartupCaches(_ caches: StartupCaches) {
        UserDefaults.standard.removeObject(forKey: "proteus.download-history")
        error = caches.error
        // Inline legacy journals migrate on their first save. Reuse the verified
        // parts of a version 2 journal immediately after a restart.
        let journal = caches.journalFields.isEmpty ? nil : caches.documents.object.filter { $0.key != "ownerSnapshots" }
        tabCacheSlots = NativeTabCacheSlots(reference: caches.ownerSnapshotReference, fields: caches.journalFields, journal: journal, key: caches.tabKey)
        tabCacheReadError = caches.tabCacheError
        applyDocumentTabCache(caches)
        historyCache = caches.history
        legacyHistoryOutbox = caches.legacyVisits
        historyOutbox = caches.visits
        historyJournalReadError = caches.journalError
        for (key, value) in legacyContentReview where key.hasPrefix("owner-reset:") && value["phase"].string == "awaiting-owner" { ownerProjectResets[value["scope"].string] = value["operationId"].string }
        if let index = maintenanceArguments.firstIndex(of: "--restore-project-tabs-from-owner"), maintenanceArguments.count > index + 3 { try? requestOwnerProjectTabReset(hostID: maintenanceArguments[index + 1], projectID: maintenanceArguments[index + 2], operationID: maintenanceArguments[index + 3]) }
        startupCachesReady = true
    }

    /// Operator-only OS launch maintenance. Web links cannot trigger this reset.
    /// Only the named local project cache/outbox is retired; owner tabs are read.
    func requestOwnerProjectTabReset(hostID: String, projectID: String, operationID: String) throws {
        guard let host = UUID(uuidString: hostID)?.uuidString.lowercased(), let project = UUID(uuidString: projectID)?.uuidString.lowercased(), let operation = UUID(uuidString: operationID)?.uuidString.lowercased() else { throw RemoteError(message: "Choose exact owner, project and operation UUIDs.") }
        let scope = "project:" + host + ":" + project, key = "owner-reset:" + operation
        if let old = legacyContentReview[key], old["scope"].string != scope { throw RemoteError(message: "This maintenance operation belongs to another project.") }
        if legacyContentReview[key]?["phase"].string == "completed" { return }
        ownerProjectResets[scope] = operation
        legacyContentReview[key] = .object(["scope": .string(scope), "operationId": .string(operation), "phase": .string("awaiting-owner"), "requestedAt": .string(ISO8601DateFormatter().string(from: Date()))])
        saveDocumentTabs()
    }
    func performPendingOwnerProjectResets(using destinations: DestinationStore) async {
        guard !ownerProjectResets.isEmpty else { return }
        for _ in 0..<120 {
            if Task.isCancelled || ownerProjectResets.isEmpty { return }
            for scope in Array(ownerProjectResets.keys) {
                let parts = scope.split(separator: ":", maxSplits: 2).map(String.init)
                guard parts.count == 3, let remote = destinations.remote(for: parts[1]), remote.connected else { continue }
                await remote.refreshProjects()
                await resetProjectCacheFromOwner(scope: scope, remote: remote, id: parts[2])
            }
            if ownerProjectResets.isEmpty { return }
            do { try await Task.sleep(for: .milliseconds(500)) } catch { return }
        }
    }
    private func resetProjectCacheFromOwner(scope: String, remote: RemoteStore, id: String) async {
        guard let operation = ownerProjectResets[scope], !contentBusy.contains(scope), remote.connected, let host = remote.connection?.hostId,
              scope == "project:" + host + ":" + id, remote.supportsProjects, remote.projectCatalog.project(id: id)?["id"].string == id else { return }
        contentBusy.insert(scope); defer { contentBusy.remove(scope) }
        let identity = account, key = "owner-reset:" + operation
        do {
            try await saveDocumentTabs().value()
            let fresh = try await remote.request("tabs.get", ["scope": .string("project"), "id": .string(id)])
            guard case .array = fresh["tabs"], fresh["revision"] != .null, !Task.isCancelled,
                  account == identity, remote.connected, remote.connection?.hostId == host, ownerProjectResets[scope] == operation else { return }
            let ids = fresh["tabs"].array.map { $0["id"].string }
            guard ids.allSatisfy({ !$0.isEmpty }), Set(ids).count == ids.count else { throw RemoteError(message: "Owner returned an invalid tab inventory.") }
            legacyContentReview[key] = .object(["scope": .string(scope), "operationId": .string(operation), "phase": .string("completed"), "completedAt": .string(ISO8601DateFormatter().string(from: Date())), "ownerRevision": fresh["revision"], "retiredPending": .array(contentPending[scope] ?? []), "retiredRequest": contentRequests[scope] ?? .null])
            contentPending[scope] = nil; contentRequests[scope] = nil; setContentSnapshot(nil, in: scope)
            contentHosts[scope] = host; contentSync[scope] = (remote, "project", id, host)
            let wasApplying = applyingContent; applyingContent = true
            let stale = tabs(in: scope).filter { !ids.contains($0.contentTabId ?? $0.id) }
            for tab in stale { unload(tab.id, force: true) }
            browserTabs.removeAll { tab in stale.contains { $0.id == tab.id } }
            applyingContent = wasApplying
            applyContentTabs(fresh, scope: scope)
            try await saveDocumentTabs().value()
            ownerProjectResets[scope] = nil
            recordContentRead(fresh, scope: scope)
            contentReadAt[scope] = Date()
            recordContentAttempt(scope, phase: "owner-reset-completed")
            Task { await self.refreshContentTabs(scope: scope, remote: remote, kind: "project", id: id) }
        } catch { recordContentAttempt(scope, phase: "owner-reset-waiting", error: error) }
    }
    static func isOrganizationalScope(_ scope: String) -> Bool { scope.hasPrefix("workspace:") || scope.hasPrefix("project:") }
    /// Explicit user intent joins the same encrypted durable outbox as browser
    /// navigation. Cache persistence precedes effects, including after reconnect.
    func queueContentOperations(_ operations: [JSON], scope: String, remote: RemoteStore, kind: String, id: String) {
        guard ownerProjectResets[scope] == nil else { error = "Restoring this project from its computer; wait for the owner inventory."; return }
        guard let host = remote.connection?.hostId, contentHosts[scope] == nil || contentHosts[scope] == host else { error = "This tab belongs to another computer."; return }
        guard (contentPending[scope]?.count ?? 0) + operations.count <= 4096 else { error = "Reconnect to finish pending tab changes before adding more."; return }
        contentHosts[scope] = host; contentSync[scope] = (remote, kind, id, host)
        var queued = contentPending[scope] ?? []
        let intents = operations.map { operation -> JSON in
            var value = operation.object; value["intentId"] = .string(UUID().uuidString.lowercased())
            if operation["explicitReopen"].bool {
                let tabID = operation["tab"]["id"]
                value["observedClosedRevision"] = contentSnapshots[scope]?["closed"][tabID.string] ?? .number(0)
                if let predecessor = queued.last(where: { $0["action"].string == "close" && $0["id"] == tabID }) { value["afterClose"] = predecessor["intentId"] }
            }
            let intent = JSON.object(value); queued.append(intent); return intent
        }
        contentPending[scope] = queued
        if contentSnapshots[scope] == nil { setContentSnapshot(.object(["revision": .number(0), "tabs": .array(localContentTabs(scope))]), in: scope) }
        if Self.isOrganizationalScope(scope) {
            workspaceContentDescriptors[scope] = Self.projectContentOperations(intents, onto: workspaceContentDescriptors[scope] ?? contentSnapshots[scope]?["tabs"].array ?? [])
        }
        // A setup replaces the blank logical slot. Retire its local browser view
        // without publishing Close or letting that view echo a plain blank tab
        // over the setup marker during the next owner refresh.
        let setups = Set(intents.filter { $0["tab"]["setup"] != .null }.map { $0["tab"]["id"].string })
        if !setups.isEmpty {
            let previous = applyingContent; applyingContent = true
            for tab in tabs(in: scope) where setups.contains(tab.contentTabId ?? tab.id) { unload(tab.id, force: true) }
            browserTabs.removeAll { $0.scope == scope && setups.contains($0.contentTabId ?? $0.id) }
            applyingContent = previous
        }
        saveDocumentTabs(); Task { await self.flushContentTabs(scope) }
    }
    static func projectContentOperations(_ operations: [JSON], onto tabs: [JSON]) -> [JSON] {
        var result = tabs
        for op in operations {
            switch op["action"].string {
            case "close": result.removeAll { $0["id"] == op["id"] }
            case "open", "reopen":
                if let index = result.firstIndex(where: { $0["id"] == op["tab"]["id"] }) { result[index] = op["tab"] }
                else if op["updateOnly"] != .bool(true) {
                    if let anchor = result.firstIndex(where: { $0["id"] == op["adjacentTo"] }) {
                        result.insert(op["tab"], at: anchor + (op["insertBefore"].bool ? 0 : 1))
                    } else { result.append(op["tab"]) }
                }
            case "reorder": let ids = op["ids"].array; result = ids.compactMap { id in result.first { $0["id"] == id } } + result.filter { !ids.contains($0["id"]) }
            default: break
            }
        }
        return result
    }
    func hasPendingOpen(_ id: String, in scope: String) -> Bool { contentPending[scope]?.contains { ["open", "reopen"].contains($0["action"].string) && $0["explicitReopen"].bool && $0["tab"]["id"].string == id } == true }
    private func recordContentClose(_ id: String, scope: String) {
        guard !isIncognito(id) else { return }
        guard scope != "main", !scope.hasPrefix("main:") else { return }
        guard !applyingContent, !restoring else { return }
        let parts = scope.split(separator: ":", maxSplits: 2).map(String.init)
        guard parts.count >= 2, UUID(uuidString: parts[1]) != nil else { return }
        contentHosts[scope] = parts[1]
        if contentSnapshots[scope] == nil { setContentSnapshot(.object(["revision": .number(0), "tabs": .array([])]), in: scope) }
        let op: JSON = .object(["action": .string("close"), "id": .string(id), "intentId": .string(UUID().uuidString.lowercased())])
        if Self.isOrganizationalScope(scope) { workspaceContentDescriptors[scope] = Self.projectContentOperations([op], onto: workspaceContentDescriptors[scope] ?? []) }
        contentPending[scope] = (contentPending[scope] ?? []) + [op]; saveDocumentTabs()
        Task { await self.flushContentTabs(scope) }
    }
    func localContentTabs(_ scope: String, includeBrowserHistory: Bool = true) -> [JSON] {
        let scopedBrowsers = tabs(in: scope).filter { !$0.incognito }
        var priorByID: [String: JSON] = [:]
        for prior in contentSnapshots[scope]?["tabs"].array ?? [] where priorByID[prior["id"].string] == nil { priorByID[prior["id"].string] = prior }
        let instant = ISO8601DateFormatter(); instant.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let browsers = scopedBrowsers.compactMap { tab -> JSON? in
            guard tab.url == nil || Self.historyURL(tab.url ?? "") != nil else { return nil }
            let sharedTitle = tab.history.flatMap { $0.entries.indices.contains($0.index) ? $0.entries[$0.index].title : nil }
            var value: [String: JSON] = ["id": .string(tab.contentTabId ?? tab.id), "type": .string("browser"), "title": .string(tab.customTitle ?? sharedTitle ?? tab.title), "url": .string(tab.url ?? "")]
            if tab.profileId != "default" { value["profileId"] = .string(tab.profileId) }
            let prior = priorByID[tab.contentTabId ?? tab.id]
            // A mirror can display its own page title, but only the owner title
            // belongs in a shared descriptor. Do not echo device-private metadata.
            if mirroredBrowserLoads.contains(tab.id), tab.customTitle == nil, let prior, !prior["title"].string.isEmpty { value["title"] = prior["title"] }
            for (key, field) in prior?.object ?? [:] where value[key] == nil && !["profileId", "customTitle", "hidden", "persist", "openedAt", "lastTouchedAt", "history"].contains(key) { value[key] = field }
            if let activity = tab.lastActivityAt { value["lastActivityAt"] = .string(activity) }
            if prior == nil, explicitBrowserNavigations.contains(tab.id) || browserOperations[tab.id] != nil { value["url"] = .string("") }
            if tab.hidden { value["hidden"] = .bool(true) }; if tab.persist { value["persist"] = .bool(true) }; if let date = tab.openedAt.flatMap(ProviderAllowance.date) { value["openedAt"] = .string(instant.string(from: date)) }; if let date = tab.lastTouchedAt.flatMap(ProviderAllowance.date) { value["lastTouchedAt"] = .string(instant.string(from: date)) }
            if let customTitle = tab.customTitle { value["customTitle"] = .string(customTitle) }
            if includeBrowserHistory, value["url"]?.string.isEmpty == false, let history = Self.safeBrowserHistory(tab.history),
               let data = try? JSONEncoder().encode(history), let json = try? JSONDecoder().decode(JSON.self, from: data) { value["history"] = json }
            return .object(value)
        }
        let docs = documents(in: scope).filter { $0.previewSource == nil }.map { tab -> JSON in var value: [String: JSON] = ["id": .string("document:" + tab.id), "type": .string("document"), "documentId": .string(tab.id), "title": .string(tab.title), "mediaType": .string(tab.mediaType)]; if let chatID = tab.sourceChatID { value["chatId"] = .string(chatID) }; if let customTitle = tab.customTitle { value["customTitle"] = .string(customTitle) }; if let prior = priorByID["document:" + tab.id] { for (key, field) in prior.object where value[key] == nil && key != "customTitle" { value[key] = field } }; return .object(value) }
        // Keep owner descriptors that this view cannot render. Omitting them would
        // synthesize Close operations and incomplete browser-only reorder payloads.
        let known = Self.isOrganizationalScope(scope) ? (workspaceContentDescriptors[scope] ?? []) : (contentSnapshots[scope]?["tabs"].array ?? [])
        let retained = known.filter { $0["setup"] != .null || !["browser", "document"].contains($0["type"].string) }
        let all = browsers + docs + retained, order = chatChildOrder[scope] ?? []
        return NativeContentTabProjection.ordered(all, order: order, browserAliases: Dictionary(scopedBrowsers.map { ($0.id, $0.contentTabId ?? $0.id) }, uniquingKeysWith: { first, _ in first }))
    }
    private func contentTabsChanged() {
        guard !applyingContent, !restoring else { return }
        for (scope, snapshot) in contentSnapshots {
            guard contentHosts[scope] != nil, !scope.hasPrefix("main:") else { continue }
            let prior = snapshot["tabs"].array
            let priorByID = Dictionary(prior.map { ($0["id"].string, $0) }, uniquingKeysWith: { first, _ in first })
            // Navigation has its own ordered outbox. Metadata-only reconciliation
            // reuses the owner history below so it need not encode every local stack.
            let current = localContentTabs(scope, includeBrowserHistory: false).filter { tab in tab["type"].string != "browser" || priorByID[tab["id"].string] != nil }
            let currentIDs = Set(current.map { $0["id"].string })
            var operations: [JSON] = []
            for tab in current where priorByID[tab["id"].string] != tab {
                // Explicit user creation owns recordContentOpen. A metadata/KVO
                // update must never reopen an orphan from an old device cache.
                if tab["type"].string == "browser", priorByID[tab["id"].string] == nil { continue }
                let value: JSON
                if let old = priorByID[tab["id"].string], tab["type"].string == "browser" {
                    guard let update = NativeContentTabProjection.browserMetadataUpdate(tab, owner: old) else { continue }
                    value = update
                } else { value = tab }
                operations.append(.object(["action": .string("open"), "updateOnly": .bool(priorByID[tab["id"].string] != nil), "tab": value]))
            }
            if prior.allSatisfy({ currentIDs.contains($0["id"].string) }), current.map({ $0["id"] }) != prior.map({ $0["id"] }) { operations.append(.object(["action": .string("reorder"), "ids": .array(current.map { $0["id"] })])) }
            guard !operations.isEmpty else { continue }
            let pending = contentPending[scope] ?? []
            let newOperations = operations.filter { !pending.contains($0) }
            if !newOperations.isEmpty {
                contentPending[scope] = pending + newOperations
                saveDocumentTabs()
            }
            Task { await flushContentTabs(scope) }
        }
    }
    func contentTabSnapshot(in scope: String) -> JSON { contentSnapshots[scope] ?? .null }
    func applyContentTabs(_ response: JSON, scope: String, afterReadingRevision: Int? = nil) {
        let cachedRevision = contentSnapshots[scope]?["revision"].int ?? -1
        let organizational = Self.isOrganizationalScope(scope)
        // A serialized owner read may replace an older cache incarnation, but
        // never a newer snapshot applied while that read was in flight.
        guard response["revision"].int >= cachedRevision || afterReadingRevision == cachedRevision else { return }
        if organizational, let config = contentSync[scope] {
            NativeWorkspaceNavigation.adoptOwnerChats(response["tabs"].array, navigationKey: config.kind + "-navigation:" + config.id, remote: config.remote)
        }
        let cachedBrowsers = tabs(in: scope).filter { !$0.incognito }
        if contentSnapshots[scope] == response {
            if organizational, contentPending[scope] == nil, contentRequests[scope] == nil,
               let previous = appliedWorkspaceTabProjections[scope], previous == workspaceTabProjection(scope),
               workspaceContentDescriptors[scope] == response["tabs"].array,
               !browserTabs.contains(where: { $0.persist && profileAvailable($0.profileId) && !isBrowserLoaded($0.id) }) { return }
            if !organizational {
                let cachedIDs = cachedBrowsers.map { $0.contentTabId ?? $0.id }
                let ownerIDs = response["tabs"].array.filter { $0["type"].string == "browser" && $0["setup"] == .null }.map { $0["id"].string }
                if localContentTabs(scope) == response["tabs"].array,
                   cachedIDs.count == Set(cachedIDs).count, Set(cachedIDs) == Set(ownerIDs) { return }
            }
        }
        applyingContent = true; defer { applyingContent = false }
        if organizational { workspaceContentDescriptors[scope] = response["tabs"].array }
        var seen = Set<String>()
        let incoming = response["tabs"].array.filter { !$0["id"].string.isEmpty && seen.insert($0["id"].string).inserted }
        let ids = Set(incoming.filter { $0["type"].string == "browser" && $0["setup"] == .null }.map { $0["id"].string })
        let existingBrowsers = cachedBrowsers
        var retainedLocalPage = false
        let existingByOwnerID = Dictionary(existingBrowsers.map { ($0.contentTabId ?? $0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let privateLocal = Set(existingBrowsers.filter { $0.url != nil && Self.safeURL($0.url ?? "") == nil }.map(\.id))
        let pendingNavigationIDs = Set((contentPending[scope] ?? []).filter { $0["action"].string.hasPrefix("browser-") }.map { $0["tabId"].string })
        func keepsLocalPage(_ existing: BrowserDescriptor, owner tab: JSON) -> Bool {
            let profile = tab["profileId"].string.isEmpty ? "default" : tab["profileId"].string
            guard profile == existing.profileId else { return false }
            let ownerRevision = tab["history"]["revision"]
            let staleHistory = ownerRevision != .null && ownerRevision.int < (existing.history?.revision ?? 0)
            return privateLocal.contains(existing.id) || explicitBrowserNavigations.contains(existing.id)
                || activeHistoryTraversals[existing.id] != nil || pendingNavigationIDs.contains(existing.contentTabId ?? existing.id) || staleHistory
        }
        for old in existingBrowsers where !ids.contains(old.contentTabId ?? old.id) { unload(old.id, force: true); unloadedBrowsers.remove(old.id) }
        for tab in incoming where tab["type"].string == "browser" && tab["setup"] == .null {
            guard let existing = existingByOwnerID[tab["id"].string], !keepsLocalPage(existing, owner: tab) else { continue }
            if browserViews[existing.id] != nil,
               !tab["history"]["currentEntryId"].string.isEmpty, existing.history?.currentEntryId != tab["history"]["currentEntryId"].string {
                // A different owner entry can select the same URL. It still
                // starts a mirror, without reloading a device-private landing.
                mirroredBrowserLoads.insert(existing.id)
            }
            if browserViews[existing.id]?.url.map({ Self.safeURL($0.absoluteString) == nil }) != true, existing.url ?? "" != tab["url"].string, let url = Self.safeURL(tab["url"].string) { if profileAvailable(existing.profileId) && (tab["profileId"].string.isEmpty ? "default" : tab["profileId"].string) == existing.profileId, let view = browserViews[existing.id] { mirroredBrowserLoads.insert(existing.id); pendingBrowserLoads[existing.id] = url.absoluteString; view.load(URLRequest(url: url)) } }
        }
        let localIDs = Set(existingBrowsers.map(\.id))
        let privatePositions = browserTabs.enumerated().filter { $0.element.incognito }
        var nextBrowsers = browserTabs.filter { !localIDs.contains($0.id) && !$0.incognito }
        for tab in incoming where tab["type"].string == "browser" && tab["setup"] == .null {
            let existing = existingByOwnerID[tab["id"].string]
            // Keep a live login flow local while retaining its full URLs in browsing history.
            // Retain that live view exactly once rather than appending a restored copy on refresh.
            if let existing, keepsLocalPage(existing, owner: tab) { retainedLocalPage = true; nextBrowsers.append(existing); continue }
            let localID = existing?.id ?? ("sync:" + SHA256.hash(data: Data((scope + "\0" + tab["id"].string).utf8)).map { String(format: "%02x", $0) }.joined())
            let favicon = tab["favicon"].string
            if (browserViews[localID]?.url == nil || browserViews[localID]?.url?.absoluteString == tab["url"].string),
               favicon.hasPrefix("data:image/png;base64,"), favicon.utf8.count <= 98304,
               let data = Data(base64Encoded: String(favicon.dropFirst(22))), let image = UIImage(data: data) { browserFavicons[localID] = image }

            // A shared descriptor can come from an unloaded desktop tab. Its automatic
            // title must not replace the title of the page already displayed here.
            // Explicit names still win; a changed URL follows the remote navigation.
            let currentView = existing.flatMap { browserViews[$0.id] }
            let profile = tab["profileId"].string.isEmpty ? "default" : tab["profileId"].string
            // Reads and mutation acknowledgements can echo an owner's empty New tab
            // placeholder after local navigation starts. It is not a navigation command:
            // keep the active URL even before SwiftUI creates its WKWebView. A real URL,
            // profile change, explicit unload or close still follows the normal lifecycle.
            let preservesLocalNavigation = tab["url"].string.isEmpty && existing?.url?.isEmpty == false
                && existing?.profileId == profile
            if preservesLocalNavigation { retainedLocalPage = true }
            let address = preservesLocalNavigation ? existing?.url : (tab["url"].string.isEmpty ? nil : tab["url"].string)
            let pageTitle = currentView.flatMap { view -> String? in
                guard !view.isLoading, view.url?.absoluteString == address,
                      let title = view.title, !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
                return String(title.prefix(200))
            }
            let customTitle = tab["customTitle"].string
            let title = !customTitle.isEmpty ? customTitle : pageTitle ?? (preservesLocalNavigation ? existing?.title ?? tab["title"].string : tab["title"].string)
            let ownerHistory = tab["history"]
            let retainedHistory = existing?.history
            let history: BrowserTabHistory?
            if preservesLocalNavigation { history = retainedHistory }
            else if let retainedHistory, ownerHistory["entries"].array.count < ownerHistory["total"].int, retainedHistory.revision == ownerHistory["revision"].int,
                    retainedHistory.entries.count == ownerHistory["total"].int,
                    let selected = retainedHistory.entries.firstIndex(where: { $0.id == ownerHistory["currentEntryId"].string }) {
                history = BrowserTabHistory(entries: retainedHistory.entries, index: selected, currentEntryId: retainedHistory.entries[selected].id, revision: retainedHistory.revision)
            } else { history = Self.decodeBrowserHistory(ownerHistory) ?? retainedHistory }
            var descriptor = BrowserDescriptor(id: localID, title: title, url: address, scope: scope.hasPrefix("main:") ? "main" : scope.hasPrefix("team:") ? "team" : scope, customTitle: customTitle.isEmpty ? nil : customTitle, contentTabId: tab["id"].string, history: history, profileId: profile)
            if existing?.profileId == profile {
                descriptor.pageScalePercent = existing?.pageScalePercent
                if existing?.readingPosition?.url == address { descriptor.readingPosition = existing?.readingPosition }
            }
            descriptor.hidden = tab["hidden"].bool; descriptor.persist = tab["persist"].bool; descriptor.openedAt = existing?.openedAt ?? (tab["openedAt"].string.isEmpty ? nil : tab["openedAt"].string)
            descriptor.lastActivityAt = tab["lastActivityAt"].string.isEmpty ? existing?.lastActivityAt : tab["lastActivityAt"].string
            let incomingTouch = tab["lastTouchedAt"].string
            descriptor.lastTouchedAt = (existing?.lastTouchedAt.flatMap(ProviderAllowance.date) ?? .distantPast) > (ProviderAllowance.date(incomingTouch) ?? .distantPast) ? existing?.lastTouchedAt : (incomingTouch.isEmpty ? existing?.lastTouchedAt : incomingTouch)
            descriptor.ownerHostId = contentHosts[scope] ?? (scope.hasPrefix("main:") || scope.hasPrefix("team:") ? String(scope.dropFirst(5)) : nil) ?? existing?.ownerHostId ?? (Self.isOrganizationalScope(scope) ? scope.split(separator: ":", maxSplits: 2).dropFirst().first.map(String.init) : nil)
            if existing?.profileId != descriptor.profileId { unload(localID, force: true) }; nextBrowsers.append(descriptor)
            if descriptor.url != nil && !isBrowserLoaded(descriptor.id) && !preservesLocalNavigation { unloadedBrowsers.insert(descriptor.id) }
        }
        for entry in privatePositions { nextBrowsers.insert(entry.element, at: min(entry.offset, nextBrowsers.count)) }
        // Publish one coherent list so a selected child never temporarily disappears.
        if browserTabs != nextBrowsers { browserTabs = nextBrowsers }
        let currentIDs = Set(nextBrowsers.map(\.id))
        let scopeBrowsers = tabs(in: scope)
        let localByOwner = Dictionary(scopeBrowsers.map { ($0.contentTabId ?? $0.id, $0.id) }, uniquingKeysWith: { first, _ in first })
        let oldOrder = existingBrowsers.filter { !$0.hidden }.map(\.id)
        for old in existingBrowsers where !currentIDs.contains(old.id) {
            if ids.contains(old.contentTabId ?? old.id) { unload(old.id, force: true) }
            unloadedBrowsers.remove(old.id)
            guard scopedSelection[scope] == old.id || selectedBrowser == old.id || selectedMainBrowser == old.id else { continue }
            let replacement = localByOwner[old.contentTabId ?? old.id] ?? NativeContentTabProjection.successor(afterClosing: old.id, in: oldOrder, survives: currentIDs.contains)
            if scopedSelection[scope] == old.id { scopedSelection[scope] = replacement }
            if selectedBrowser == old.id { selectedBrowser = replacement }
            if selectedMainBrowser == old.id { selectedMainBrowser = replacement }
        }
        for tab in browserTabs where tab.persist && profileAvailable(tab.profileId) { reload(tab.id); _ = webView(tab) }
        let docIDs = Set(incoming.filter { $0["type"].string == "document" }.map { $0["documentId"].string })
        for old in documents(in: scope) where old.previewSource == nil && !docIDs.contains(old.id) { documentContents.removeValue(forKey: scope + ":" + old.id); documentSessions.removeValue(forKey: scope + ":" + old.id) }
        documentTabs.removeAll { $0.chatKey == scope && $0.previewSource == nil }
        for tab in incoming where tab["type"].string == "document" { documentTabs.append(NativeDocumentDescriptor(id: tab["documentId"].string, chatKey: scope, title: tab["title"].string, mediaType: tab["mediaType"].string, customTitle: tab["customTitle"].string.isEmpty ? nil : tab["customTitle"].string, sourceChatID: tab["chatId"].string.isEmpty ? nil : tab["chatId"].string)) }
        chatChildOrder[scope] = incoming.map { tab in tab["type"].string == "document" ? tab["documentId"].string : (localByOwner[tab["id"].string] ?? tab["id"].string) }
        setContentSnapshot(response, in: scope)
        if organizational, let config = contentSync[scope] {
            NativeWorkspaceNavigation.adoptOwnerChats(incoming, navigationKey: config.kind + "-navigation:" + config.id, remote: config.remote)
        }
        // Local navigation may settle without another descriptor change. Only a
        // complete adoption is reusable on the next unchanged owner read.
        if organizational {
            appliedWorkspaceTabProjections[scope] = retainedLocalPage || contentPending[scope] != nil || contentRequests[scope] != nil
                ? nil : workspaceTabProjection(scope)
        }
        saveDocumentTabs(); saveBrowsers()
    }
    #if DEBUG
    func replayBrowserConflictFixture() {
        let host = "10000000-0000-4000-8000-000000000001", scope = "team:" + host
        currentTeamOwner = host
        browserConflicts.removeAll { $0.scope == scope }
        var local = BrowserDescriptor(id: "conflict-local", title: "Local branch", url: "https://example.test/local", scope: "team", contentTabId: "conflict-owner", history: BrowserTabHistory(entries: [BrowserHistoryEntry(id: "local-entry", url: "https://example.test/local", title: "Local branch")], index: 0, revision: 2))
        local.ownerHostId = host
        applyingContent = true; browserTabs = [local]; applyingContent = false
        let operation: JSON = .object(["action": .string("browser-navigate"), "tabId": .string("conflict-owner"), "operationId": .string("conflict-operation")])
        let fresh: JSON = .object(["revision": .number(4), "tabs": .array([.object(["id": .string("conflict-owner"), "type": .string("browser"), "title": .string("Owner page"), "url": .string("https://example.test/owner")])])])
        preserveBrowserNavigationConflict(scope: scope, operations: [operation], pending: [operation], fresh: fresh)
    }
    func replayDesktopBrowserFixture(scope: String) {
        let existing = tabs(in: scope)
        let tabs: [JSON] = ["one", "three"].enumerated().map { index, page in
            let id = "desktop-fixture-\(index)"
            let local = existing.first { $0.contentTabId == id }
            // Reproduce the owner's blank placeholder echo only after the local page loads.
            let address = local.map { isBrowserLoaded($0.id) } == true ? "" : local?.url ?? "\(nativeFixtureHTTPOrigin)/browser/\(page)"
            return .object(["id": .string(id), "type": .string("browser"), "title": .string("New tab"), "url": .string(address)])
        }
        applyContentTabs(.object(["revision": .number(Double((contentSnapshots[scope]?["revision"].int ?? 0) + 1)), "tabs": .array(tabs)]), scope: scope)
    }
    #endif
    private func revokeDocumentTabs(_ host: String) {
        let affected = Set(contentSnapshots.keys.filter { $0.hasPrefix("project:" + host + ":") || $0.hasPrefix("workspace:" + host + ":") || $0.hasPrefix("chat:" + host + ":") } + contentHosts.filter { $0.value == host }.map(\.key) + documentTabs.filter { $0.chatKey.hasPrefix("chat:" + host + ":") || $0.chatKey.hasPrefix("workspace:" + host + ":") || $0.chatKey.hasPrefix("project:" + host + ":") }.map(\.chatKey))
        applyingContent = true; defer { applyingContent = false }
        for scope in affected {
            contentRequests[scope] = nil
            for doc in documents(in: scope) { documentContents.removeValue(forKey: scope + ":" + doc.id); documentSessions.removeValue(forKey: scope + ":" + doc.id) }
            documentTabs.removeAll { $0.chatKey == scope }
            if var snapshot = contentSnapshots[scope]?.object { snapshot["tabs"] = .array((snapshot["tabs"]?.array ?? []).filter { $0["type"].string != "document" }); setContentSnapshot(.object(snapshot), in: scope) }
            if let pending = contentPending[scope] { contentPending[scope] = browserOnlyOperations(pending); if contentPending[scope]?.isEmpty == true { contentPending[scope] = nil } }
        }
        saveDocumentTabs()
    }
    private func browserOnlyOperations(_ operations: [JSON]) -> [JSON] {
        operations.compactMap { operation in
            if operation["tab"]["type"].string == "document" || operation["id"].string.hasPrefix("document:") { return nil }
            if operation["action"].string == "reorder" { return .object(["action": .string("reorder"), "ids": .array(operation["ids"].array.filter { !$0.string.hasPrefix("document:") })]) }
            return operation
        }
    }
    func revokeContentHost(_ host: String) {
        contentBackoff[host] = nil
        browserConflicts.removeAll { $0.tab.ownerHostId == host || $0.scope.hasPrefix("chat:" + host + ":") || $0.scope.hasPrefix("workspace:" + host + ":") || $0.scope.hasPrefix("project:" + host + ":") };
        for tab in browserTabs where tab.ownerHostId == host { unload(tab.id, force: true) }; browserTabs.removeAll { $0.ownerHostId == host }
        historyInvalidations[host, default: 0] += 1
        historyOutbox.removeAll { $0["ownerHostId"].string == host }
        legacyHistoryOutbox.removeAll { $0["ownerHostId"].string == host }
        saveHistoryOutbox()
        // A legacy file can contain revoked visits even if its coverage was empty.
        replaceHistoryCache(historyCache.filter { !$0.key.hasPrefix(host + "|") })
        saveHistoryCache()
        historyRefreshed[host] = nil
        historyStatus[host] = nil
        let affected = Set(contentSnapshots.keys.filter { $0.hasPrefix("project:" + host + ":") || $0.hasPrefix("workspace:" + host + ":") || $0.hasPrefix("chat:" + host + ":") } + contentHosts.filter { $0.value == host }.map(\.key) + browserTabs.filter { ($0.scope.hasPrefix("chat:" + host + ":") || $0.scope.hasPrefix("workspace:" + host + ":") || $0.scope.hasPrefix("project:" + host + ":")) }.map(\.scope) + documentTabs.filter { $0.chatKey.hasPrefix("chat:" + host + ":") || $0.chatKey.hasPrefix("workspace:" + host + ":") || $0.chatKey.hasPrefix("project:" + host + ":") }.map(\.chatKey))
        applyingContent = true; defer { applyingContent = false }
        for scope in affected {
            for tab in tabs(in: scope) { unload(tab.id); unloadedBrowsers.remove(tab.id) }
            browserTabs.removeAll { $0.scope == scope }
            for doc in documents(in: scope) { documentContents.removeValue(forKey: scope + ":" + doc.id); documentSessions.removeValue(forKey: scope + ":" + doc.id) }
            documentTabs.removeAll { $0.chatKey == scope }; contentSync[scope] = nil; setContentSnapshot(nil, in: scope); contentPending[scope] = nil; contentHosts[scope] = nil; workspaceContentDescriptors[scope] = nil
            contentRequests[scope] = nil; chatSelectedChildren[scope] = "chat"; chatChildOrder[scope] = []
        }
        saveDocumentTabs(); saveBrowsers()
    }
    func hasPendingContent(in scope: String) -> Bool { contentBusy.contains(scope) || contentPending[scope]?.isEmpty == false || contentRequests[scope] != nil }
    /// Apply an acknowledged owner move locally, without publishing another mutation.
    func applyOwnedContentMove(tabID: String, from source: String, to destination: String, hostID: String) {
        guard source != destination, !hostID.isEmpty,
              source.split(separator: ":", maxSplits: 2).dropFirst().first.map(String.init) == hostID,
              destination.split(separator: ":", maxSplits: 2).dropFirst().first.map(String.init) == hostID else { return }
        let wasApplying = applyingContent; applyingContent = true; defer { applyingContent = wasApplying }
        let sourceRows = contentSnapshots[source]?["tabs"].array ?? []
        let row = sourceRows.first { $0["id"].string == tabID }
        let browserIDs = tabs(in: source).filter { ($0.contentTabId ?? $0.id) == tabID }.map(\.id)
        let documentID = row?["documentId"].string ?? ""
        browserTabs = browserTabs.map { tab in
            var next = tab
            if browserIDs.contains(tab.id) {
                next.scope = destination.hasPrefix("main:") ? "main" : destination.hasPrefix("team:") ? "team" : destination
                next.ownerHostId = hostID
            }
            return next
        }
        documentTabs = documentTabs.map { tab in var next = tab; if tab.chatKey == source && tab.id == documentID { next.chatKey = destination }; return next }
        if !documentID.isEmpty {
            let oldKey = source + ":" + documentID, newKey = destination + ":" + documentID
            if let contents = documentContents.removeValue(forKey: oldKey) { documentContents[newKey] = contents }
            if let session = documentSessions.removeValue(forKey: oldKey) { documentSessions[newKey] = session }
        }
        if let row {
            var sourceSnapshot = contentSnapshots[source]?.object ?? [:], destinationSnapshot = contentSnapshots[destination]?.object ?? ["revision": .number(0)]
            sourceSnapshot["tabs"] = .array(sourceRows.filter { $0["id"].string != tabID })
            let destinationRows = destinationSnapshot["tabs"]?.array ?? []
            destinationSnapshot["tabs"] = .array(destinationRows.filter { $0["id"].string != tabID } + [row])
            setContentSnapshot(.object(sourceSnapshot), in: source); setContentSnapshot(.object(destinationSnapshot), in: destination)
            if Self.isOrganizationalScope(source) { workspaceContentDescriptors[source] = sourceSnapshot["tabs"]?.array }
            if Self.isOrganizationalScope(destination) { workspaceContentDescriptors[destination] = destinationSnapshot["tabs"]?.array }
        }
        let moved = browserIDs + (documentID.isEmpty ? [tabID] : [documentID])
        chatChildOrder[source] = (chatChildOrder[source] ?? []).filter { !moved.contains($0) }
        let order = chatChildOrder[destination] ?? []
        chatChildOrder[destination] = order + moved.filter { !order.contains($0) }
        if let selected = chatSelectedChildren[source], moved.contains(selected) { chatSelectedChildren[destination] = selected; chatSelectedChildren[source] = "chat" }
        if let selected = scopedSelection[source], moved.contains(selected) { scopedSelection[destination] = selected; scopedSelection[source] = nil }
        contentHosts[destination] = hostID
        saveDocumentTabs(); saveBrowsers()
    }
    /// Owner redirects move placement only. Never unload a browser, recreate a terminal,
    /// alter a chat, or rewrite an in-flight mutation receipt during reconciliation.
    func reconcileProjectScopes(catalog: NativeProjectCatalog, hostID: String) {
        guard catalog.isValid, !hostID.isEmpty else { return }
        let prefix = "project:" + hostID + ":"
        let scopes = Set(contentSnapshots.keys.filter { $0.hasPrefix(prefix) } + browserTabs.map(\.scope).filter { $0.hasPrefix(prefix) } + documentTabs.map(\.chatKey).filter { $0.hasPrefix(prefix) })
        let wasApplying = applyingContent; applyingContent = true; defer { applyingContent = wasApplying }
        for source in scopes.sorted() {
            let oldID = String(source.dropFirst(prefix.count))
            guard let target = catalog.project(id: oldID), target["id"].string != oldID else { continue }
            let destination = prefix + target["id"].string
            // Unconfirmed requests retain their original route, revision and request ID.
            // Keep that scope recoverable rather than replaying the action at a new target.
            guard !hasPendingContent(in: source) else { error = "A moved project has unconfirmed tab changes. Its original tabs and retry receipts are retained; reconnect and resolve them before moving those tabs."; continue }
            var snapshot = contentSnapshots[destination]?.object ?? ["revision": .number(0)]
            let existing = snapshot["tabs"]?.array ?? []
            let ids = Set(existing.map { $0["id"].string })
            let moved = (contentSnapshots[source]?["tabs"].array ?? []).filter { !ids.contains($0["id"].string) }
            snapshot["tabs"] = .array(existing + moved)
            setContentSnapshot(.object(snapshot), in: destination)
            workspaceContentDescriptors[destination] = existing + moved
            browserTabs = browserTabs.map { tab in var next = tab; if next.scope == source { next.scope = destination }; return next }
            documentTabs = documentTabs.map { tab in var next = tab; if next.chatKey == source { next.chatKey = destination }; return next }
            for document in documents(in: destination) {
                let oldKey = source + ":" + document.id, newKey = destination + ":" + document.id
                if let contents = documentContents.removeValue(forKey: oldKey) { documentContents[newKey] = contents }
                if let session = documentSessions.removeValue(forKey: oldKey) { documentSessions[newKey] = session }
            }
            let order = chatChildOrder[destination] ?? []
            chatChildOrder[destination] = order + (chatChildOrder[source] ?? []).filter { !order.contains($0) }
            if chatSelectedChildren[destination] == nil { chatSelectedChildren[destination] = chatSelectedChildren[source] }
            if scopedSelection[destination] == nil { scopedSelection[destination] = scopedSelection[source] }
            contentHosts[destination] = hostID
            setContentSnapshot(nil, in: source); workspaceContentDescriptors[source] = nil; contentSync[source] = nil; contentHosts[source] = nil
            chatChildOrder[source] = nil; chatSelectedChildren[source] = nil; scopedSelection[source] = nil
        }
        saveDocumentTabs(); saveBrowsers()
    }
    func refreshContentTabs(scope: String, remote: RemoteStore, kind: String, id: String) async {
        if ownerProjectResets[scope] != nil { await resetProjectCacheFromOwner(scope: scope, remote: remote, id: id); return }
        if remote.status.lowercased().contains("revoked"), let host = remote.connection?.hostId { revokeContentHost(host); return }
        guard kind != "main", remote.connected, remote.state["capabilities"].array.contains(.string("content-tabs.v1")), let host = remote.connection?.hostId else { recordContentAttempt(scope, phase: "offline"); return }
        if kind == "project" {
            guard remote.supportsProjects, scope == "project:" + host + ":" + id,
                  remote.projectCatalog.project(id: id)?["id"].string == id else { recordContentAttempt(scope, phase: "invalid-project"); return }
        }
        if let previous = contentHosts[scope], previous != host { setContentSnapshot(nil, in: scope); contentPending[scope] = nil }
        contentHosts[scope] = host
        remote.onAuthenticatedRevocation = { [weak self] in self?.revokeContentHost(host) }
        contentSync[scope] = (remote, kind, id, host)
        remote.onContentTabsChanged = { [weak self, weak remote] notice in
            guard let self, let remote, remote.connected, remote.connection?.hostId == host else { return }
            let matches = self.contentSync.filter { $0.value.remote === remote && $0.value.host == host && $0.value.kind == notice["scope"].string && $0.value.id == notice["id"].string }
            for (target, config) in matches where !target.hasPrefix("main:") && notice["revision"].int > (self.contentSnapshots[target]?["revision"].int ?? -1) {
                Task { await self.refreshContentTabs(scope: target, remote: remote, kind: config.kind, id: config.id) }
            }
        }
        // A push can overlap an earlier read. Await that read, then fetch again:
        // returning here would discard the newer invalidation (including renames).
        while contentBusy.contains(scope) {
            do { try await Task.sleep(for: .milliseconds(20)) } catch { return }
            guard remote.connected, remote.connection?.hostId == host, contentHosts[scope] == host else { return }
        }
        if contentPending[scope]?.isEmpty == true && contentRequests[scope] == nil { contentPending[scope] = nil }
        if contentPending[scope] != nil {
            recordContentAttempt(scope, phase: "pending-retry")
            await flushContentTabs(scope)
            // An outbox failure cannot freeze the owner's membership indefinitely.
            // Read after the exact retry, retain its envelope, and project only still-valid intent.
            if contentPending[scope] != nil, !contentBusy.contains(scope), remote.connected {
                do {
                    let fresh = try await remote.request("tabs.get", ["scope": .string(kind), "id": .string(id)])
                    guard contentHosts[scope] == host, contentSync[scope]?.remote === remote,
                          fresh["revision"].int >= (contentSnapshots[scope]?["revision"].int ?? -1) else { return }
                    let pending = contentPending[scope] ?? []
                    var displayed = fresh.object
                    displayed["tabs"] = .array(Self.projectContentOperations(Self.rebaseContentOperations(pending, snapshot: fresh), onto: fresh["tabs"].array))
                    applyContentTabs(.object(displayed), scope: scope)
                    setContentSnapshot(fresh, in: scope)
                    contentReadAt[scope] = Date(); recordContentRead(fresh, scope: scope)
                    saveDocumentTabs()
                } catch { recordContentAttempt(scope, phase: "failed", error: error) }
            }
            return
        }
        guard !contentBusy.contains(scope) else { return }; contentBusy.insert(scope); defer { contentBusy.remove(scope) }
        do {
            let readRevision = contentSnapshots[scope]?["revision"].int ?? -1
            recordContentAttempt(scope, phase: "requesting")
            var response = try await remote.request("tabs.get", ["scope": .string(kind), "id": .string(id)])
            guard remote.connection?.hostId == host, remote.connected, contentHosts[scope] == host else { return }
            if response["revision"].int == 0 && contentSnapshots[scope] == nil && !Self.isOrganizationalScope(scope) {
                let retained = localContentTabs(scope)
                if !retained.isEmpty { response = try await remote.request("tabs.mutate", ["scope": .string(kind), "id": .string(id), "expectedRevision": .number(0), "operations": .array(retained.map { .object(["action": .string("open"), "tab": $0]) })]) }
            }
            guard case .array = response["tabs"], case .number(let revision) = response["revision"],
                  revision.isFinite, revision >= 0, revision <= 9_007_199_254_740_991, revision.rounded(.down) == revision else {
                throw RemoteError(message: "The host did not return a valid tab snapshot. Cached tabs are retained.")
            }
            // A user edit made during the fetch wins locally and is sent with its original operation.
            if contentPending[scope] == nil {
                // Membership is already authoritative. Do not leave obsolete tabs on
                // screen while optional Back/Forward history pages wait or disconnect.
                response = Self.retainingCompleteHistories(in: response, from: contentSnapshots[scope])
                applyContentTabs(response, scope: scope, afterReadingRevision: readRevision)
                guard contentSnapshots[scope]?["revision"] == response["revision"] else { return }
                contentReadAt[scope] = Date(); recordContentRead(response, scope: scope); recordContentAttempt(scope, phase: "received")
                let complete = try await completeNavigationLists(response, remote: remote, kind: kind, scopeID: id)
                guard remote.connection?.hostId == host, remote.connected, contentHosts[scope] == host,
                      contentPending[scope] == nil, contentSnapshots[scope]?["revision"] == response["revision"] else { return }
                if complete != response { applyContentTabs(complete, scope: scope) }
            }
        } catch { recordContentAttempt(scope, phase: "failed", error: error) }
    }
    func confirmSetupRegistration(_ tabID: String, scope: String, remote: RemoteStore, kind: String, id: String) async throws {
        for _ in 0..<100 {
            try Task.checkCancellation()
            guard remote.connected else { throw RemoteError(message: "Connect this computer to register the setup. Your draft is retained.") }
            await refreshContentTabs(scope: scope, remote: remote, kind: kind, id: id)
            if contentPending[scope] == nil && contentRequests[scope] == nil && !contentBusy.contains(scope) {
                guard contentSnapshots[scope]?["tabs"].array.contains(where: { $0["id"].string == tabID && $0["setup"] != .null }) == true else { throw RemoteError(message: "This setup closed on another device. Your local text is retained.") }
                return
            }
            try await Task.sleep(for: .milliseconds(100))
        }
        throw RemoteError(message: "Setup registration is still pending. Your draft and retry receipt are retained.")
    }
    private func completeNavigationLists(_ response: JSON, remote: RemoteStore, kind: String, scopeID: String, reuseCachedHistory: Bool = true) async throws -> JSON {
        var result = response.object, tabs = response["tabs"].array
        for index in tabs.indices where tabs[index]["type"].string == "browser" {
            let tab = tabs[index], history = tab["history"]
            guard history["total"].int > history["entries"].array.count || history["offset"].int > 0 else { continue }
            // Owners send a small window around the current entry. Reuse the
            // already complete backstack when its revision and selected entry
            // still match, instead of paging every tab again on every sync.
            if reuseCachedHistory, let cached = browserTabs.first(where: { ($0.contentTabId ?? $0.id) == tab["id"].string && (contentSync[$0.scope]?.remote === remote || $0.ownerHostId == remote.connection?.hostId) })?.history,
               cached.revision == history["revision"].int, cached.entries.count == history["total"].int,
               let selected = cached.entries.firstIndex(where: { $0.id == history["currentEntryId"].string }),
               let encoded = try? JSONEncoder().encode(BrowserTabHistory(entries: cached.entries, index: selected, currentEntryId: cached.entries[selected].id, revision: cached.revision)),
               let complete = try? JSONDecoder().decode(JSON.self, from: encoded) {
                var value = tab.object; value["history"] = complete; tabs[index] = .object(value); continue
            }
            do {
            var entries: [JSON] = [], cursor: String? = nil, revision: Int? = nil, selected: JSON = history["currentEntryId"]
            repeat {
                var args: [String: JSON] = ["scope": .string(kind), "id": .string(scopeID), "tabId": tab["id"], "limit": .number(200)]
                if let cursor { args["cursor"] = .string(cursor) } else { args["start"] = .bool(true) }
                let page = try await remote.request("tabs.history", args)
                let currentRevision = page["history"]["revision"].int
                guard Self.matchesNavigationSnapshot(page["history"], history) else { throw RemoteError(message: "Browser history changed while loading. Refresh to continue.") }
                revision = currentRevision; selected = page["history"]["currentEntryId"]
                entries += page["entries"].array
                cursor = page["hasMore"].bool && !page["nextCursor"].string.isEmpty ? page["nextCursor"].string : nil
                guard entries.count <= 10000 else { throw RemoteError(message: "Browser history exceeds the owner navigation limit.") }
            } while cursor != nil && !Task.isCancelled
            guard !Task.isCancelled, entries.count == history["total"].int,
                  let position = entries.firstIndex(where: { $0["id"] == selected }), entries[position]["url"] == tab["url"] else { continue }
            var value = tab.object; value["history"] = .object(["entries": .array(entries), "index": .number(Double(position)), "currentEntryId": selected, "revision": .number(Double(revision ?? 0))]); tabs[index] = .object(value)
            } catch {
                // Keep the owner’s current history window and retry paging later. Membership
                // is authoritative independently of a page-history transport failure.
                if Task.isCancelled { throw CancellationError() }
            }
        }
        result["tabs"] = .array(tabs); return .object(result)
    }
    // The membership response can contain only a window of the current history.
    // Keep a verified complete copy instead of writing the window and then
    // writing the same full list again on the next polling pass.
    static func retainingCompleteHistories(in response: JSON, from prior: JSON?) -> JSON {
        guard let prior else { return response }
        var tabs = response["tabs"].array
        var previous: [String: JSON]?
        var changed = false
        for i in tabs.indices where tabs[i]["type"].string == "browser" {
            let tab = tabs[i], window = tab["history"], entries = window["entries"].array
            let total = window["total"].int, start = window["offset"].int
            guard !entries.isEmpty, total > entries.count, start >= 0, start <= total - entries.count else { continue }
            if previous == nil { previous = Dictionary(prior["tabs"].array.map { ($0["id"].string, $0) }, uniquingKeysWith: { first, _ in first }) }
            guard let old = previous?[tab["id"].string], old["type"] == tab["type"], old["profileId"] == tab["profileId"], old["url"] == tab["url"] else { continue }
            let full = old["history"], history = full["entries"].array
            guard full["offset"].int == 0, history.count == total, Self.matchesNavigationSnapshot(full, window),
                  history.indices.contains(full["index"].int), history[full["index"].int]["id"] == window["currentEntryId"],
                  history[start..<(start + entries.count)].elementsEqual(entries) else { continue }
            var row = tab.object
            row["history"] = full
            tabs[i] = .object(row)
            changed = true
        }
        guard changed else { return response }
        var value = response.object
        value["tabs"] = .array(tabs)
        return .object(value)
    }

    static func matchesNavigationSnapshot(_ page: JSON, _ window: JSON) -> Bool {
        page["revision"] == window["revision"] && page["currentEntryId"] == window["currentEntryId"]
    }
    // A rejected tab branch is durable until the user chooses how to recover it.
    // Unrelated operations retain their original IDs and order against the fresh owner state.
    func preserveBrowserNavigationConflict(scope: String, operations: [JSON], pending: [JSON], fresh: JSON) {
        let rejected = Set(operations.filter { $0["action"].string.hasPrefix("browser-") }.map { $0["tabId"].string })
        func target(_ operation: JSON) -> String { !operation["tabId"].string.isEmpty ? operation["tabId"].string : !operation["id"].string.isEmpty ? operation["id"].string : operation["tab"]["id"].string }
        let remaining = pending.filter { $0["action"].string == "close" || !rejected.contains(target($0)) }
        let current = localContentTabs(scope)
        for tab in tabs(in: scope) where rejected.contains(tab.contentTabId ?? tab.id) {
            let id = tab.contentTabId ?? tab.id
            let retained = pending.filter { target($0) == id && $0["action"].string != "close" }
            browserConflicts.append(NativeBrowserNavigationConflict(id: UUID().uuidString, scope: scope, tabID: id, tab: tab, operations: retained))
            explicitBrowserNavigations.remove(tab.id); activeHistoryTraversals[tab.id] = nil; historyNavigation[tab.id] = nil; browserOperations[tab.id] = nil
        }
        contentPending[scope] = remaining.isEmpty ? nil : remaining
        // Applying a fresh owner snapshot must not erase another tab's optimistic page/name.
        let unaffected = Set(remaining.map(target).filter { !$0.isEmpty })
        var displayed = fresh.object
        var descriptors = fresh["tabs"].array.map { owner in current.first(where: { $0["id"] == owner["id"] && unaffected.contains(owner["id"].string) }) ?? owner }
        descriptors += current.filter { local in unaffected.contains(local["id"].string) && !descriptors.contains(where: { $0["id"] == local["id"] }) }
        displayed["tabs"] = .array(descriptors)
        applyContentTabs(.object(displayed), scope: scope)
        setContentSnapshot(fresh, in: scope)
        saveDocumentTabs(); saveBrowsers()
    }
    func resolveBrowserNavigationConflict(_ id: String, openLocalCopy: Bool) {
        guard let index = browserConflicts.firstIndex(where: { $0.id == id }) else { return }
        let conflict = browserConflicts.remove(at: index)
        if openLocalCopy {
            var copy = conflict.tab; copy.id = UUID().uuidString; copy.contentTabId = nil
            copy.title = "Offline copy · " + copy.title; copy.customTitle = copy.title; copy.history?.revision = 0
            let wasApplying = applyingContent; applyingContent = true; browserTabs.append(copy); applyingContent = wasApplying
            // Keep recovery in the same chat/workspace/owner rather than adding a main app tab.
            contentTabsChanged()
        }
        saveDocumentTabs(); saveBrowsers()
    }
    static func rebaseContentOperations(_ operations: [JSON], snapshot: JSON) -> [JSON] {
        var rows = snapshot["tabs"].array, result: [JSON] = []
        for original in operations {
            var op = original.object; let action = original["action"].string, id = original["tab"]["id"].string
            if action == "open" {
                if original["updateOnly"].bool {
                    guard let owner = rows.first(where: { $0["id"].string == id }) else { continue }
                    if original["tab"]["type"].string == "browser" {
                        guard let update = NativeContentTabProjection.browserMetadataUpdate(original["tab"], owner: owner) else { continue }
                        op["tab"] = update
                    }
                }
                if snapshot["closed"][id].int > 0 {
                    guard original["explicitReopen"].bool, original["observedClosedRevision"] == snapshot["closed"][id] else { continue }
                    op["action"] = .string("reopen"); op["closedRevision"] = snapshot["closed"][id]
                }
            }
            if action == "reorder" {
                let requested = original["ids"].array, ids = rows.map { $0["id"] }
                var seen = Set<JSON>()
                op["ids"] = .array((requested.filter { ids.contains($0) } + ids).filter { seen.insert($0).inserted })
            }
            for key in ["explicitReopen", "observedClosedRevision", "afterClose", "intentId", "adjacentTo", "insertBefore"] { op.removeValue(forKey: key) }
            let prepared = JSON.object(op); result.append(prepared)
            let ownerOrder = projectContentOperations([prepared], onto: rows)
            rows = original["adjacentTo"] == .null ? ownerOrder : projectContentOperations([original], onto: rows)
            if ownerOrder.map({ $0["id"] }) != rows.map({ $0["id"] }) {
                result.append(.object(["action": .string("reorder"), "ids": .array(rows.map { $0["id"] })]))
            }
        }
        return result
    }
    func refreshKnownContentTabs(_ remote: RemoteStore) async {
        guard let host = remote.connection?.hostId else { return }
        if contentReadSessions[host] != remote.authenticationGeneration {
            for scope in contentHosts.keys where contentHosts[scope] == host { contentReadAt[scope] = nil }
            contentReadSessions[host] = remote.authenticationGeneration
        }
        for scope in contentHosts.keys.sorted() where contentHosts[scope] == host {
            let parts = scope.split(separator: ":", maxSplits: 2).map(String.init)
            let kind = parts.first ?? "", id = parts.count == 3 ? parts[2] : kind
            guard ["team", "workspace", "project", "chat"].contains(kind) else { continue }
            // Visible views already refresh themselves. Push handles known inactive containers;
            // bounded fallback covers a lost notice or owner without notice support.
            guard contentPending[scope] != nil || Date().timeIntervalSince(contentReadAt[scope] ?? .distantPast) >= 60 else { continue }
            await refreshContentTabs(scope: scope, remote: remote, kind: kind, id: id)
        }
    }
    // Only an authenticated, terminal expiry rejection leaves the active outbox.
    // Timeouts and uncertain delivery keep the original request unchanged.
    @discardableResult func retainExpiredContentRequest(_ scope: String, error: Error) -> Bool {
        guard let refusal = error as? RemoteError, refusal.message == "Command expired. Refresh before trying again.",
              let request = contentRequests[scope], let pending = contentPending[scope], !pending.isEmpty else { return false }
        let key = scope + ":expired:" + request["id"].string
        legacyContentReview[key] = .object(["scope": .string(scope), "operations": .array(pending), "request": request, "reason": .string("owner-rejected-expired-request")])
        contentRequests[scope] = nil; contentPending[scope] = nil
        saveDocumentTabs(); recordContentAttempt(scope, phase: "expired-retained", error: error)
        return true
    }
    private func flushContentTabs(_ scope: String) async {
        guard ownerProjectResets[scope] == nil else { return }
        guard !scope.hasPrefix("main:"), !contentBusy.contains(scope), let config = contentSync[scope], config.remote.connected,
              let pending = contentPending[scope], !pending.isEmpty else { return }
        guard (contentBackoff[config.host]?.until ?? .distantPast) <= Date() else { return }
        let saved = contentRequests[scope]
        let operations: [JSON]
        if let saved {
            operations = saved["pendingOperations"] == .null ? saved["args"]["operations"].array : saved["pendingOperations"].array
        } else if pending.first?["action"].string.hasPrefix("browser-") == true { operations = [pending[0]] }
        else if !pending[0]["intentId"].string.isEmpty { operations = [pending[0]] }
        else { operations = Array(pending.prefix { $0["intentId"].string.isEmpty && !$0["action"].string.hasPrefix("browser-") }.prefix(100)) }
        let requestAccount = account
        contentBusy.insert(scope); defer { contentBusy.remove(scope) }
        func submit(_ fresh: JSON) async throws -> JSON {
            if contentRequests[scope] == nil {
                let formatter = ISO8601DateFormatter(); formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
                let prepared = Self.rebaseContentOperations(operations, snapshot: fresh)
                if prepared.isEmpty { return fresh }
                contentRequests[scope] = .object(["args": .object(["scope": .string(config.kind), "id": .string(config.id), "expectedRevision": fresh["revision"], "operations": .array(prepared)]), "pendingOperations": .array(operations), "id": .string(UUID().uuidString.lowercased()), "issuedAt": .string(formatter.string(from: Date()))])
            }
            let envelope = contentRequests[scope] ?? .null
            try await saveDocumentTabs().value()
            try Task.checkCancellation()
            guard account == requestAccount, config.remote.connected, config.remote.connection?.hostId == config.host,
                  contentHosts[scope] == config.host, contentSync[scope]?.remote === config.remote,
                  contentRequests[scope] == envelope else { throw CancellationError() }
            return try await config.remote.request("tabs.mutate", envelope["args"].object, requestID: envelope["id"].string, issuedAt: envelope["issuedAt"].string)
        }
        do {
            // An uncertain saved request is replayed byte-for-byte before reading
            // or rebasing new intent. Only definite rejection permits a new receipt.
            var response: JSON
            do {
                let fresh = saved == nil ? try await config.remote.request("tabs.get", ["scope": .string(config.kind), "id": .string(config.id)]) : contentSnapshots[scope] ?? .null
                response = try await submit(fresh)
            } catch {
                let code = (error as? RemoteError)?.code ?? ""
                let stale = error.localizedDescription.contains("Content tabs changed") || error.localizedDescription.contains("Reorder must contain each visible browser tab exactly once")
                guard stale || code.hasPrefix("NAVIGATION_") || error.localizedDescription.contains("Navigation changed") else { throw error }
                let retainedRequest = contentRequests[scope]
                contentRequests[scope] = nil; saveDocumentTabs()
                let fresh = try await config.remote.request("tabs.get", ["scope": .string(config.kind), "id": .string(config.id)])
                if operations.contains(where: { $0["action"].string.hasPrefix("browser-") }) {
                    if stale && !code.hasPrefix("NAVIGATION_") {
                        // The scope revision can race a title settling on another
                        // client. This was a definite rejection: retry intent with
                        // a fresh scope envelope but its original navigation base.
                        // Only the owner can decide whether intervening changes
                        // were title-only; never rebase onto an arbitrary read.
                        setContentSnapshot(fresh, in: scope)
                        Task { await self.flushContentTabs(scope) }
                        return
                    }
                    preserveBrowserNavigationConflict(scope: scope, operations: operations, pending: contentPending[scope] ?? [], fresh: fresh)
                    if let retainedRequest { for index in browserConflicts.indices where browserConflicts[index].scope == scope && browserConflicts[index].receipt == nil { browserConflicts[index].receipt = retainedRequest } }
                    saveDocumentTabs()
                    if contentPending[scope] != nil { Task { await self.flushContentTabs(scope) } }
                    return
                }
                response = try await submit(fresh)
            }
            guard account == requestAccount, config.remote.connection?.hostId == config.host, config.remote.connected, contentHosts[scope] == config.host else { return }
            contentRequests[scope] = nil; contentBackoff[config.host] = nil
            let sentIDs = Set(operations.compactMap { $0["operationId"].string.isEmpty ? nil : $0["operationId"].string })
            var remaining = contentPending[scope] ?? []
            for operation in operations {
                if let index = remaining.firstIndex(where: { operation["intentId"].string.isEmpty ? $0 == operation : $0["intentId"] == operation["intentId"] }) { remaining.remove(at: index) }
                if operation["action"].string == "close", !operation["intentId"].string.isEmpty {
                    remaining = remaining.map { pending in
                        guard pending["afterClose"] == operation["intentId"] else { return pending }
                        var value = pending.object; value["observedClosedRevision"] = response["closed"][operation["id"].string]
                        value.removeValue(forKey: "afterClose"); return .object(value)
                    }
                }
            }
            remaining.removeAll { !$0["operationId"].string.isEmpty && sentIDs.contains($0["operationId"].string) }
            let navigationAck = NativeBrowserNavigationAcknowledgement(response: response, operations: operations)
            remaining = navigationAck.pendingOperations(remaining)
            for index in browserTabs.indices where syncScope(browserTabs[index]) == scope {
                if let revision = navigationAck.revisions[browserTabs[index].contentTabId ?? browserTabs[index].id] {
                    browserTabs[index].history?.revision = revision.int
                }
            }
            contentPending[scope] = remaining.isEmpty ? nil : remaining; saveDocumentTabs()
            if remaining.isEmpty {
                // We adopted a revision for queued successors above, but that does
                // not validate cached entry metadata across the owner's rebase.
                let complete = try await completeNavigationLists(response, remote: config.remote, kind: config.kind, scopeID: config.id, reuseCachedHistory: navigationAck.revisions.isEmpty)
                if contentPending[scope] == nil { applyContentTabs(complete, scope: scope) }
                else {
                    // New intent can arrive while optional history hydration awaits.
                    // Its first flush sees contentBusy; hand it back after this one exits.
                    Task { await self.flushContentTabs(scope) }
                }
            } else {
                if response["revision"].int >= (contentSnapshots[scope]?["revision"].int ?? -1) { setContentSnapshot(response, in: scope) }
                if Self.isOrganizationalScope(scope) { workspaceContentDescriptors[scope] = Self.projectContentOperations(remaining, onto: response["tabs"].array) }
                Task { await self.flushContentTabs(scope) }
            }
        } catch {
            recordContentAttempt(scope, phase: "failed", error: error)
            guard account == requestAccount, contentHosts[scope] == config.host, contentSync[scope]?.remote === config.remote else { return }
            if retainExpiredContentRequest(scope, error: error) {
                let readRevision = contentSnapshots[scope]?["revision"].int ?? -1
                if let fresh = try? await config.remote.request("tabs.get", ["scope": .string(config.kind), "id": .string(config.id)]),
                   account == requestAccount, config.remote.connected, config.remote.connection?.hostId == config.host, contentPending[scope] == nil {
                    applyContentTabs(fresh, scope: scope, afterReadingRevision: readRevision)
                    recordContentRead(fresh, scope: scope)
                }
                self.error = "Expired offline tab edits were retained for review. Refresh Tabs and repeat only changes you still want."
            } else if (error as? RemoteError)?.code == "JOURNAL_BUSY" {
                let prior = contentBackoff[config.host], attempts = (prior?.attempts ?? 0) + 1, date = Date()
                let notify = date.timeIntervalSince(prior?.notified ?? .distantPast) >= 60
                contentBackoff[config.host] = (date.addingTimeInterval(min(60, pow(2, Double(min(attempts - 1, 6))))), attempts, notify ? date : prior!.notified)
                contentRequests[scope] = nil; saveDocumentTabs()
                if notify { self.error = error.localizedDescription }
            } else if error.localizedDescription.contains("View chat documents") {
                revokeDocumentTabs(config.host)
                if let fresh = try? await config.remote.request("tabs.get", ["scope": .string(config.kind), "id": .string(config.id)]), config.remote.connection?.hostId == config.host {
                    if contentPending[scope] == nil { applyContentTabs(fresh, scope: scope) } else { setContentSnapshot(fresh, in: scope) }
                }
                self.error = error.localizedDescription
            } else { self.error = error.localizedDescription }
        }
    }

    var lists: [JSON] { snapshot["teamLists"].array }
    func reset(for identity: String) {
        guard account != identity else { return }
        closeIncognitoBrowsers()
        sidebarWorkspaces = []; sidebarProjects = []; sidebarOtherComputers = false; expandedQuestionQueues = []
        saveBrowsers()
        let cacheFailure = flushCachedState()
        mainBrowserSelectionRequest = nil
        // Host-scoped pending operations survive account changes, so their retry
        // identities must survive too. Clearing sync bindings pauses dispatch
        // until the new account reconnects to that owner with its own grants.
        contentReadEvidence = [:]; contentReadAttempts = [:]
        let evidenceURL = contentEvidenceURL
        contentEvidenceQueue.async { try? FileManager.default.removeItem(at: evidenceURL) }
        for download in Array(downloads.values) { download.cancel() }; exportFile?.cleanup(); exportFile = nil; linkChatDraft = nil; restoring = true; contentSync = [:]; contentBackoff = [:]; workspaceContentDescriptors = Dictionary(uniqueKeysWithValues: contentSnapshots.filter { Self.isOrganizationalScope($0.key) }.map { (scope, snapshot) in (scope, Self.projectContentOperations(contentPending[scope] ?? [], onto: snapshot["tabs"].array)) }); account = identity; snapshot = .null; accountConnected = false; error = cacheFailure; lastBrowserPreview = [:]; pendingBrowserPreviews = [:]; browserFavicons = [:]; faviconAttempts = [:]; unloadBrowsers(); browserTabs = []; unloadedBrowsers = []; selectedBrowser = nil; selectedMainBrowser = nil; scopedSelection = [:]; browserTouched = [:]; standupOrders = [:]; standupCompleted = [:]; documentContents = [:]; documentSessions = [:]; previewVersions = [:]; profileStores = [:]; draftAttachments = [:]; chatScrollLocations = [:]; documentScrollOffsets = [:]; draftMessageIDs = [:]; draftSessionIDs = [:]
        if let cacheURL, let key = BrowserCacheKeychain.key(), let data = try? Data(contentsOf: cacheURL), let payload = try? RemoteCrypto.open(String(decoding: data, as: UTF8.self), key: key, aad: account), let decoded = try? JSONDecoder().decode([BrowserDescriptor].self, from: JSONEncoder().encode(payload["tabs"] == .null ? payload : payload["tabs"])) {
            browserTabs = decoded.compactMap(Self.retainedDescriptor); snapshot = payload["accountSnapshot"]; profilesVerified = snapshot["browserProfiles"] != .null
            let savedSelections = payload["selections"].object
            selectedBrowser = (savedSelections["team"]?.string ?? "").isEmpty ? tabs(in: "team").last?.id : savedSelections["team"]?.string
            selectedMainBrowser = (savedSelections["main"]?.string ?? "").isEmpty ? tabs(in: "main").last?.id : savedSelections["main"]?.string
            for tab in browserTabs where tab.scope != "team" && tab.scope != "main" { if scopedSelection[tab.scope] == nil { let saved = savedSelections[tab.scope]?.string ?? ""; scopedSelection[tab.scope] = saved.isEmpty ? tab.id : saved } }
            unloadedBrowsers = Set(browserTabs.filter { $0.url != nil }.map(\.id))
        }
        historyNavigation = [:]; activeHistoryTraversals = [:]; pendingBrowserLoads = [:]; nativeHistoryPosition = [:]; insertionOrigins = [:]; if !UserDefaults.standard.bool(forKey: profilePreferenceKey + ".desktop-parity-v1") {
            profilesEnabled = true
            UserDefaults.standard.set(true, forKey: profilePreferenceKey)
            UserDefaults.standard.set(true, forKey: profilePreferenceKey + ".desktop-parity-v1")
        } else { profilesEnabled = UserDefaults.standard.bool(forKey: profilePreferenceKey) }
        restoring = false
        for tab in browserTabs where tab.persist && profileAvailable(tab.profileId) { reload(tab.id); _ = webView(tab) }
    }
    private var cacheURL: URL? {
        guard !account.isEmpty else { return nil }
        let name = SHA256.hash(data: Data(account.utf8)).map { String(format: "%02x", $0) }.joined()
        return FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Proteus/browsers/" + name + ".enc")
    }
    private var descriptorCacheKey: String?
    private func saveBrowsers() {
        guard !restoring, let cacheURL else { return }
        if descriptorCacheKey == nil { descriptorCacheKey = BrowserCacheKeychain.key() }
        guard let key = descriptorCacheKey else { return }
        // The loaded-page budget is separate from saved tab identity. Taking a
        // suffix here silently discarded older tabs (including the selected one).
        let retained = browserTabs.filter { !$0.incognito }
        var selections = scopedSelection.filter { !isIncognito($0.value) }.mapValues(JSON.string)
        if let selectedBrowser, !isIncognito(selectedBrowser) { selections["team"] = .string(selectedBrowser) }
        if let selectedMainBrowser, !isIncognito(selectedMainBrowser) { selections["main"] = .string(selectedMainBrowser) }
        NativeDescriptorCacheWriter.shared.save(tabs: retained, selections: selections, snapshot: snapshot, key: key, account: account, url: cacheURL)
    }

    private var shellCacheURL: URL { FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Proteus/navigation.enc") }
    func saveShellNavigation(_ value: JSON) {
        var clean = value.object
        clean["tabs"] = .array(value["tabs"].array.filter { !isIncognito($0["id"].string) })
        for field in ["selected", "phoneCurrentID"] where isIncognito(value[field].string) { clean[field] = .string("") }
        if descriptorCacheKey == nil { descriptorCacheKey = BrowserCacheKeychain.key() }
        guard let key = descriptorCacheKey else { return }
        NativeDescriptorCacheWriter.shared.saveNavigation(.object(clean), key: key, url: shellCacheURL)
    }
    func loadShellNavigation() -> JSON {
        guard let key = BrowserCacheKeychain.key(), let data = try? Data(contentsOf: shellCacheURL) else { return .null }
        return (try? RemoteCrypto.open(String(decoding: data, as: UTF8.self), key: key, aad: "proteus-mobile-navigation-v1")) ?? .null
    }
    private var documentCacheURL: URL { sharedCacheRoot.appendingPathComponent("document-tabs.enc") }
    private func applyDocumentTabCache(_ caches: StartupCaches) {
        let payload = caches.documents
        appliedWorkspaceTabProjections.removeAll()
        documentTabs = caches.documentTabs
        browserConflicts = caches.conflicts
        contentSnapshots = caches.contentSnapshots; contentPending = payload["contentPending"].object.mapValues { $0.array }; contentRequests = payload["contentRequests"].object; contentHosts = payload["contentHosts"].object.mapValues { $0.string }
        legacyContentReview = payload["legacyContentReview"].object
        // Old caches can contain an empty outbox. It must not suppress every
        // owner refresh. An orphaned delivery envelope is retained for review,
        // never replayed against a new edit or discarded as an empty draft.
        for scope in Set(contentPending.keys).union(contentRequests.keys) where contentPending[scope]?.isEmpty != false {
            if let request = contentRequests[scope] {
                legacyContentReview[scope] = .object(["operations": .array([]), "request": request, "reason": .string("missing-pending-operations")])
                contentRequests[scope] = nil
            }
            contentPending[scope] = nil
        }
        for (scope, operations) in contentPending where operations.contains(where: { $0["action"].string == "close" && $0["intentId"].string.isEmpty }) {
            // Old clients inferred Close from missing views. Retain the complete
            // original envelope for review; migration cannot authorize deletion.
            legacyContentReview[scope] = .object(["operations": .array(operations), "request": contentRequests[scope] ?? .null])
            contentPending[scope] = nil; contentRequests[scope] = nil
        }
        if !legacyContentReview.isEmpty { error = "Older offline tab edits were retained for review. Current computer tabs are shown; repeat any intended closes from Tabs." }
        workspaceContentDescriptors = Dictionary(uniqueKeysWithValues: contentSnapshots.filter { Self.isOrganizationalScope($0.key) }.map { (scope, snapshot) in (scope, Self.projectContentOperations(contentPending[scope] ?? [], onto: snapshot["tabs"].array)) })
        chatSelectedChildren = payload["selected"].object.compactMapValues { value in value.string.isEmpty ? nil : value.string }
        chatChildOrder = payload["order"].object.mapValues { $0.array.map(\.string).filter { !$0.isEmpty } }
    }
    @discardableResult private func saveDocumentTabs() -> NativeCacheWriteReceipt {
        if let tabCacheReadError { self.error = tabCacheReadError.message; return NativeCacheWriteReceipt(result: .failure(tabCacheReadError)) }
        let tabs = Array(documentTabs.suffix(100)), conflicts = browserConflicts
        let snapshots = contentSnapshots, revision = contentSnapshotRevision, slots = tabCacheSlots
        let url = documentCacheURL, key = sharedCacheKey()
        let privateIDs = Set(browserTabs.filter(\.incognito).map(\.id))
        let fields: [String: JSON] = ["legacyContentReview": .object(legacyContentReview), "contentPending": .object(contentPending.mapValues(JSON.array)), "contentRequests": .object(contentRequests), "contentHosts": .object(contentHosts.mapValues(JSON.string)), "selected": .object(chatSelectedChildren.filter { !privateIDs.contains($0.value) }.mapValues(JSON.string)), "order": .object(chatChildOrder.mapValues { .array($0.filter { !privateIDs.contains($0) }.map(JSON.string)) })]
        return cacheWriter.save(url: url, commit: { write in
            guard let key else { throw RemoteError(message: "Unlock this device before syncing local tab/history changes.") }
            var payload = fields
            payload["tabs"] = try JSON.decode(JSONEncoder().encode(tabs))
            payload["browserConflicts"] = try JSON.decode(JSONEncoder().encode(conflicts))
            try slots.persist(journal: payload, snapshots: snapshots, revision: revision, at: url, key: key, write: write)
        }, onFailure: cacheWriteFailure)
    }
    private func saveSharedCache(url: URL, aad: String, snapshot: @escaping () throws -> JSON) -> NativeCacheWriteReceipt {
        let key = sharedCacheKey()
        return cacheWriter.save(url: url, snapshot: {
            guard let key else { throw RemoteError(message: "Unlock this device before syncing local tab/history changes.") }
            return Data(try RemoteCrypto.seal(snapshot(), key: key, aad: aad).utf8)
        }, onFailure: cacheWriteFailure)
    }
    private var cacheWriteFailure: (Error) -> Void {
        { [weak self] error in
            let message = error.localizedDescription
            Task { @MainActor [weak self] in self?.error = "Local tab/history changes could not be saved: " + message }
        }
    }
    /// N11-24: leaving the foreground must not block the main thread. iOS kills an app whose
    /// scene update exceeds ~10 seconds (0x8BADF00D); waiting here for large encrypted tab/history
    /// writes did exactly that. Snapshots are scheduled synchronously; the queued writes finish on
    /// their serial queues under a background task, preserving their order.
    func persistForBackground(releasingMemory: Bool = true) {
        for id in browserViews.keys { captureBrowserReadingPosition(id) }
        suspendOffscreenMedia()
        flushDocumentScrollPositions()
        // N11-25: save a cold-launch copy of the visible page. Apply the same residency
        // budget when the app backgrounds. Memory warnings can reclaim dormant pages sooner.
        if releasingMemory {
            for (id, view) in browserViews where view.window != nil { captureBrowserPageForBackground(id) }
            pruneBrowsers()
        }
        let task = NativeBackgroundWork.begin("Save Proteus tabs")
        NativeDescriptorCacheWriter.shared.flushAsync {
            self.cacheWriter.flushAsync { failure in
                if let failure { Task { @MainActor [weak self] in self?.error = "Local tab/history changes could not be saved: " + failure.localizedDescription } }
                NativeBackgroundWork.end(task)
            }
        }
    }
    @discardableResult func flushCachedState() -> String? {
        for id in browserViews.keys { captureBrowserReadingPosition(id) }
        flushDocumentScrollPositions()
        NativeDescriptorCacheWriter.shared.flush()
        do { try cacheWriter.flush(); return nil } catch { let message = "Local tab/history changes could not be saved: " + error.localizedDescription; self.error = message; return message }
    }
    func contentDescriptorVisible(_ id: String, in scope: String) -> Bool {
        if isIncognito(id) { return true }
        guard let snapshot = contentSnapshots[scope] else { return true }
        return snapshot["tabs"].array.contains { $0["id"].string == id && !$0["hidden"].bool && !$0["navigationClosed"].bool }
    }
    func documents(in chatKey: String) -> [NativeDocumentDescriptor] { documentTabs.filter { $0.chatKey == chatKey } }
    func orderedChatChildren(in chatKey: String, documentIDs: [String]) -> [String] {
        let previewTabs = Set(documents(in: chatKey).compactMap(\.previewTabID))
        let available = tabs(in: chatKey).filter { !$0.hidden && !previewTabs.contains($0.contentTabId ?? $0.id) }.map(\.id) + documentIDs
        let saved = chatChildOrder[chatKey] ?? []
        let availableIDs = Set(available), savedIDs = Set(saved)
        return saved.filter(availableIDs.contains) + available.filter { !savedIDs.contains($0) }
    }
    func moveChatChild(_ id: String, before targetID: String, in chatKey: String, documentIDs: [String]) {
        guard id != targetID else { return }
        var reordered = orderedChatChildren(in: chatKey, documentIDs: documentIDs)
        guard let source = reordered.firstIndex(of: id) else { return }
        reordered.remove(at: source)
        guard let target = reordered.firstIndex(of: targetID) else { return }
        reordered.insert(id, at: target)
        chatChildOrder[chatKey] = reordered; saveDocumentTabs(); contentTabsChanged()
    }
    func shiftChatChild(_ id: String, by offset: Int, in chatKey: String, documentIDs: [String]) {
        let children = orderedChatChildren(in: chatKey, documentIDs: documentIDs)
        guard let index = children.firstIndex(of: id), children.indices.contains(index + offset) else { return }
        if offset < 0 { moveChatChild(id, before: children[index + offset], in: chatKey, documentIDs: documentIDs) }
        else { moveChatChild(children[index + offset], before: id, in: chatKey, documentIDs: documentIDs) }
    }
    func content(for documentID: String, in chatKey: String) -> String? { documentContents[chatKey + ":" + documentID] }
    func documentSession(for documentID: String, in chatKey: String) -> NativeDocumentSession? { documentSessions[chatKey + ":" + documentID] }
    func reloadPreview(_ id: String, scope: String, remote: RemoteStore, chatID: String) async {
        previewVersions.removeValue(forKey: scope + ":" + id)
        await refreshPreviews(scope: scope, remote: remote, chatID: chatID)
    }
    func refreshPreviews(scope: String, remote: RemoteStore, chatID: String) async {
        guard remote.connected, remote.state["capabilities"].array.contains(.string("chat.previews.v1")) else { return }
        do {
            let result = try await remote.request("chat.previews.list", ["id": .string(chatID)])
            let previews = result["previews"].array, ids = Set(previews.map { $0["documentId"].string })
            applyingContent = true
            let retained = documentTabs.filter { $0.chatKey != scope || $0.previewSource == nil || $0.sourceChatID != chatID || ids.contains($0.id) }
            if retained != documentTabs { documentTabs = retained }
            applyingContent = false
            for preview in previews {
                let id = preview["documentId"].string, key = scope + ":" + id
                let revision = preview["version"].string + (preview["stale"].bool ? ":stale" : "") + ":" + preview["tabId"].string
                guard !preview["version"].string.isEmpty, previewVersions[key] != revision else { continue }
                let value = try await remote.request("chat.previews.read", ["id": .string(chatID), "documentId": .string(id)])
                guard value["content"].string.utf8.count <= 4 * 1024 * 1024 else { continue }
                let digest = SHA256.hash(data: Data(value["content"].string.utf8)).map { String(format: "%02x", $0) }.joined()
                guard digest == value["version"].string else { continue }
                let title = value["title"].string + (value["stale"].bool ? " · Offline snapshot" : "")
                let descriptor = NativeDocumentDescriptor(id: id, chatKey: scope, title: title, mediaType: "text/html", previewSource: preview["source"].string, previewTabID: preview["tabId"].string.isEmpty ? nil : preview["tabId"].string, previewVersion: value["version"].string, sourceChatID: chatID, previewLoaded: true)
                applyingContent = true
                documentContents[key] = value["content"].string
                documentSessions[key] = NativeDocumentSession(requestID: "preview:" + id, version: value["version"].string, readAt: value["readAt"].string, assets: [], links: [], assetDataURLs: [:])
                previewVersions[key] = revision
                if let index = documentTabs.firstIndex(where: { $0.chatKey == scope && $0.id == id }) { documentTabs[index] = descriptor } else { documentTabs.append(descriptor) }
                // Bound cached snapshots while keeping the currently viewed chat available.
                var previewBytes = documentTabs.filter { $0.previewSource != nil }.reduce(0) { $0 + (documentContents[$1.chatKey + ":" + $1.id]?.utf8.count ?? 0) }
                for old in documentTabs.filter({ $0.previewSource != nil && $0.chatKey != scope }) where previewBytes > 32 * 1024 * 1024 || documentTabs.filter({ $0.previewSource != nil }).count > 100 {
                    let oldKey = old.chatKey + ":" + old.id
                    previewBytes -= documentContents.removeValue(forKey: oldKey)?.utf8.count ?? 0
                    documentSessions.removeValue(forKey: oldKey); previewVersions.removeValue(forKey: oldKey)
                    documentTabs.removeAll { $0.chatKey == old.chatKey && $0.id == old.id }
                }
                saveDocumentTabs(); applyingContent = false
                if let origin = descriptor.previewTabID, let browser = tabs(in: scope).first(where: { ($0.contentTabId ?? $0.id) == origin }), chatSelectedChildren[scope] == browser.id {
                    selectChatChild(id, for: scope)
                }
            }
        } catch { /* Existing document viewing grants apply; offline clients keep their last snapshot. */ }
    }
    func rememberDocumentSession(_ session: NativeDocumentSession, for documentID: String, in chatKey: String) { documentSessions[chatKey + ":" + documentID] = session }
    func rememberDocument(_ tab: NativeDocumentDescriptor, content: String) { if let index = documentTabs.firstIndex(where: { $0.id == tab.id && $0.chatKey == tab.chatKey }) { documentTabs[index] = tab } else { documentTabs.append(tab) }; documentContents[tab.chatKey + ":" + tab.id] = content; chatSelectedChildren[tab.chatKey] = tab.id; saveDocumentTabs(); contentTabsChanged() }
    func renameDocument(_ id: String, title: String, in chatKey: String) { guard let index = documentTabs.firstIndex(where: { $0.id == id && $0.chatKey == chatKey }) else { return }; let tab = documentTabs[index]; documentTabs[index] = NativeDocumentDescriptor(id: tab.id, chatKey: tab.chatKey, title: String(title.prefix(200)), mediaType: tab.mediaType, parentID: tab.parentID, relativePath: tab.relativePath, customTitle: String(title.prefix(200)), previewSource: tab.previewSource, previewTabID: tab.previewTabID, previewVersion: tab.previewVersion, sourceChatID: tab.sourceChatID); saveDocumentTabs(); contentTabsChanged() }
    func closeDocument(_ id: String, in chatKey: String) {
        if chatSelectedChildren[chatKey] == id {
            let order = orderedChatChildren(in: chatKey, documentIDs: documents(in: chatKey).map(\.id))
            chatSelectedChildren[chatKey] = NativeContentTabProjection.successor(afterClosing: id, in: order) ?? "chat"
        }
        recordContentClose("document:" + id, scope: chatKey)
        documentTabs.removeAll { $0.id == id && $0.chatKey == chatKey }
        documentContents.removeValue(forKey: chatKey + ":" + id)
        documentSessions.removeValue(forKey: chatKey + ":" + id)
        saveDocumentTabs(); contentTabsChanged()
    }
    func removeChatWorkspace(hostID: String, chatID: String) {
        let key = "chat:\(hostID):\(chatID)"
        // Browser pages may contain independent work. Keep their descriptors and live pages in main tabs.
        scopedSelection.removeValue(forKey: key)
        browserTabs = browserTabs.map { tab in var moved = tab; if moved.scope == key { moved.scope = "main" }; return moved }
        let removed = documentTabs.filter { $0.chatKey == key }
        documentTabs.removeAll { $0.chatKey == key }
        for tab in removed { documentContents.removeValue(forKey: key + ":" + tab.id); documentSessions.removeValue(forKey: key + ":" + tab.id) }
        chatSelectedChildren.removeValue(forKey: key)
        chatChildOrder.removeValue(forKey: key)
        documentScrollOffsets = documentScrollOffsets.filter { !$0.key.hasPrefix(key + ":") }
        draftAttachments.removeValue(forKey: key)
        draftMessageIDs.removeValue(forKey: key)
        draftSessionIDs.removeValue(forKey: key)
        saveDocumentTabs()
    }
    func selectChatChild(_ id: String, for chatKey: String) {
        guard (chatSelectedChildren[chatKey] ?? "chat") != id else { return }
        chatSelectedChildren[chatKey] = id
        saveDocumentTabs()
    }
    func refresh(_ life: LifeStore, collections: [String]? = nil) async {
        if NativeDesignPreview.fixtureService {
            do { snapshot = try await fixtureAppRequest(); error = nil } catch { self.error = error.localizedDescription }
            return
        }
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--synthetic-address-recents") {
            snapshot = .object(["history": .array((0..<25).map { number in .object(["id": .string("v\(number)"), "title": .string("Visited \(number)"), "url": .string("\(nativeFixtureHTTPOrigin)/browser/one#visit=\(number)"), "visitedAt": .string(String(format: "2026-10-07T00:%02d:00Z", number)), "deviceName": .string("Fixture iPad")]) })]); return
        }
        if ProcessInfo.processInfo.arguments.contains("--synthetic-team-lists") {
            snapshot = .object(["teamLists": .array([
                .object(["id": .string("first"), "revision": .string("alpha-v1"), "name": .string("Alpha configuration"), "timezone": .string("UTC"), "members": .array([.object(["id": .string("alpha-member"), "name": .string("Alice"), "mode": .string("fixed")])]), "links": .array([.object(["id": .string("alpha-link"), "title": .string("Alpha link"), "url": .string("https://example.test/alpha")])])]),
                .object(["id": .string("second"), "revision": .string("beta-v1"), "name": .string("Beta configuration"), "timezone": .string("UTC"), "members": .array([.object(["id": .string("beta-member"), "name": .string("Bob"), "mode": .string("random")])]), "links": .array([.object(["id": .string("beta-link"), "title": .string("Beta link"), "url": .string("https://example.test/beta")])])])])]); return
        }
        #endif
        reset(for: life.accountIdentity); let expected = life.accountIdentity
        guard life.credential?.appAuthorized == true else { accountConnected = false; profilesVerified = false; for tab in browserTabs where tab.profileId != "default" { unload(tab.id, force: true) }; return }
        busy = true; defer { busy = false }
        do { let value = try await life.appRequest(collections: collections); guard expected == life.accountIdentity else { return }; snapshot = .object(snapshot.object.merging(value.object) { _, new in new }); accountConnected = true; if value.object["browserProfiles"] != nil { profilesVerified = true; saveBrowsers(); for tab in browserTabs where !profileAvailable(tab.profileId) { unload(tab.id, force: true) } }; error = nil }
        catch { accountConnected = false; self.error = life.display(error) }
    }
    @discardableResult func mutate(_ life: LifeStore, path: String, method: String = "POST", body: JSON) async -> JSON? {
        if NativeDesignPreview.fixtureService && path.hasPrefix("/team-lists") {
            do { let value = try await fixtureAppRequest(path, method: method, body: body); await refresh(life); return value }
            catch { self.error = error.localizedDescription; return nil }
        }
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--synthetic-team-lists"), path.hasPrefix("/team-lists") {
            var lists = snapshot["teamLists"].array
            if method == "PUT" {
                let id = String(path.dropFirst("/team-lists/".count))
                guard let index = lists.firstIndex(where: { $0["id"].string == id }), body["expectedRevision"].string == lists[index]["revision"].string else { error = "The selected list or revision changed."; return nil }
                var updated = body.object; updated["id"] = .string(id); updated["revision"] = .string(id + "-v2"); lists[index] = .object(updated)
            } else if method == "POST" {
                var created = body.object; created["id"] = .string("created-list"); created["revision"] = .string("created-v1"); lists.append(.object(created))
            } else { error = "Unsupported synthetic team-list mutation."; return nil }
            snapshot = .object(["teamLists": .array(lists)]); return .object(["ok": .bool(true)])
        }
        #endif
        let expected = life.accountIdentity
        do {
            let result = try await life.appRequest(path, method: method, body: body); guard expected == life.accountIdentity else { return nil }
            let kind = path.split(separator: "/").first.map(String.init) ?? ""
            let keys = ["browser-profiles": "browserProfiles", "team-lists": "teamLists", "links": "links", "history": "history", "notifications": "notifications", "logs": "logs"]
            let collections: [String]? = keys[kind].map { [$0] } ?? (kind == "preferences" || kind == "push-subscriptions" ? [] : nil)
            await refresh(life, collections: collections); return result
        }
        catch { self.error = life.display(error); return nil }
    }
    /// Debug simulator rehearsal of the existing website API. Never routes real account records.
    private func fixtureAppRequest(_ path: String = "", method: String = "GET", body: JSON? = nil) async throws -> JSON {
        guard NativeDesignPreview.fixtureService, let url = URL(string: "\(nativeFixtureHTTPOrigin)/native-app" + path) else { throw URLError(.unsupportedURL) }
        var request = URLRequest(url: url); request.httpMethod = method; request.timeoutInterval = 15
        if let body { request.httpBody = try JSONEncoder().encode(body); request.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        let (data, response) = try await URLSession.shared.data(for: request)
        let value = try JSONDecoder().decode(JSON.self, from: data)
        guard let response = response as? HTTPURLResponse, (200..<300).contains(response.statusCode) else { throw NSError(domain: "Preview service", code: 1, userInfo: [NSLocalizedDescriptionKey: value["error"].string]) }
        return value
    }
    /// Match the shared address classifier: a bare word searches; host punctuation navigates.
    static func addressTarget(_ raw: String, engine: String = "Google", search: Bool = false) -> URL? {
        let value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !value.isEmpty, value.utf8.count <= 4096, !value.contains("\\"), !["/", ".", "~"].contains(where: value.hasPrefix) else { return nil }
        let explicit = value.range(of: #"^https?://"#, options: [.regularExpression, .caseInsensitive]) != nil
        let scheme = value.range(of: #"^[a-z][a-z0-9+.-]*:"#, options: [.regularExpression, .caseInsensitive]) != nil
        if scheme && !explicit && value.range(of: #"^[^\s/?#:]+:\d+(?:[/?#]|$)"#, options: .regularExpression) == nil && !value.hasPrefix("[") { return nil }
        let address = explicit || !value.contains(where: \.isWhitespace) && (value.contains(".") || value.contains(":") || value.contains("/") || value.contains("?") || value.contains("#") || value.lowercased() == "localhost")
        if !search && address {
            guard let url = URLComponents(string: explicit ? value : "https://" + value), ["http", "https"].contains(url.scheme?.lowercased() ?? ""), url.host?.isEmpty == false, url.user == nil, url.password == nil, (url.port ?? 443) <= 65535, (url.port ?? 443) >= 0 else { return nil }
            return url.url
        }
        guard !scheme else { return nil }
        var query = URLComponents(string: engine == "Bing" ? "https://www.bing.com/search" : engine == "DuckDuckGo" ? "https://duckduckgo.com/" : "https://www.google.com/search")!
        query.queryItems = [URLQueryItem(name: "q", value: value)]; return query.url
    }
    /// Explicit bookmarks and restore descriptors must reopen the same page, including safe filters.
    static func safeURL(_ text: String) -> URL? {
        let input = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard input.utf8.count <= 4096, !input.unicodeScalars.contains(where: { CharacterSet.whitespacesAndNewlines.contains($0) || CharacterSet.controlCharacters.contains($0) }),
              let url = URLComponents(string: input), ["http", "https"].contains(url.scheme?.lowercased() ?? ""), let host = url.host, !host.isEmpty, url.user == nil, url.password == nil else { return nil }
        let path = decodedForInspection(url.path).lowercased()
        guard !["oauth", "callback", "authorize", "login", "signin", "sign-in", "logout", "reset-password"].contains(where: { path.contains($0) }) else { return nil }
        guard !(url.queryItems ?? []).contains(where: { sensitiveKey($0.name) || sensitivePayload($0.value ?? "") }) else { return nil }
        let fragment = decodedForInspection(url.percentEncodedFragment ?? "")
        let fields = fragment.components(separatedBy: CharacterSet(charactersIn: "?&;/"))
        guard !sensitivePayload(fragment), !fields.contains(where: { field in
            let key = String(field.prefix { $0 != "=" && $0 != ":" })
            let value = field.firstIndex(of: "=").map { String(field[field.index(after: $0)...]) } ?? ""
            let parameter = field.contains("=") || field.contains(":")
            let marker = ["pair", "pairing", "token", "code", "auth", "session"].contains(key.lowercased())
            return (parameter ? sensitiveKey(key) : marker) || sensitivePayload(value)
        }) else { return nil }
        guard let canonical = url.url, canonical.absoluteString.utf8.count <= 4096 else { return nil }
        return canonical
    }
    /// Browser history retains every HTTP(S) redirect destination, including query/fragment.
    /// Engine page state and request bodies are never persisted or replayed.
    nonisolated static func historyURL(_ text: String) -> URL? {
        let input = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard input.utf8.count <= 4096, !input.unicodeScalars.contains(where: { CharacterSet.whitespacesAndNewlines.contains($0) || CharacterSet.controlCharacters.contains($0) }),
              let parts = URLComponents(string: input), ["http", "https"].contains(parts.scheme?.lowercased() ?? ""), let host = parts.host, !host.isEmpty, parts.user == nil, parts.password == nil,
              let url = parts.url, url.absoluteString.utf8.count <= 4096 else { return nil }
        return url
    }
    nonisolated static func retainedDescriptor(_ tab: BrowserDescriptor) -> BrowserDescriptor? {
        guard !tab.incognito else { return nil }
        guard let text = tab.url else { return tab }
        guard let url = historyURL(text) else { return nil }
        var retained = tab; retained.url = url.absoluteString; retained.history = safeBrowserHistory(tab.history); return retained
    }
    private static func decodedForInspection(_ text: String) -> String {
        var result = text
        for _ in 0..<3 { guard let next = result.removingPercentEncoding, next != result else { break }; result = next }
        return result
    }
    private static func sensitiveKey(_ text: String) -> Bool {
        let name = decodedForInspection(text).lowercased()
        return ["pair", "pairing", "token", "code", "secret", "password", "passwd", "auth", "key", "session", "state", "signature", "credential", "cookie"].contains { name.contains($0) }
    }
    private static func sensitivePayload(_ text: String) -> Bool {
        let decoded = decodedForInspection(text)
        if decoded.lowercased().contains("proteus:") { return true }
        // A capsule may be carried in an innocuously named data parameter or an entire fragment.
        var candidates = [Data(decoded.utf8)]
        var encoded = decoded.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while encoded.count % 4 != 0 { encoded += "=" }
        if let data = Data(base64Encoded: encoded) { candidates.append(data) }
        return candidates.contains { data in
            guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return false }
            let keys = Set(object.keys.map { $0.lowercased() })
            return keys.isSuperset(of: ["hostid", "key", "relay"]) || keys.isSuperset(of: ["hostid", "deviceid", "key"])
        }
    }
    static func recentBrowserVisits(_ items: [JSON]) -> [JSON] {
        func time(_ item: JSON) -> Date { ProviderAllowance.date(item["visitedAt"].string) ?? ProviderAllowance.date(item["createdAt"].string) ?? .distantPast }
        var seen = Set<String>()
        return Array(items.sorted { time($0) > time($1) }.filter { item in
            guard let url = safeURL(item["url"].string) else { return false }
            return seen.insert(url.absoluteString).inserted
        }.prefix(20))
    }
    static func historyDeviceID(defaults: UserDefaults = .standard) -> String {
        let key = "browserHistoryDeviceId"
        if let value = defaults.string(forKey: key), UUID(uuidString: value) != nil { return value }
        let value = UUID().uuidString.lowercased(); defaults.set(value, forKey: key); return value
    }
    static func historyDeviceName(_ value: String, fallback: String = "Unknown device") -> String {
        let clean = String(value.unicodeScalars.filter { !CharacterSet.controlCharacters.contains($0) }.map(String.init).joined().trimmingCharacters(in: .whitespacesAndNewlines).prefix(100))
        return clean.isEmpty ? String(fallback.prefix(100)) : clean
    }
    static func historyVisit(_ url: URL, title: String, at: Date, deviceID: String, deviceName: String) -> JSON? {
        guard let clean = historyURL(url.absoluteString), UUID(uuidString: deviceID) != nil else { return nil }
        let formatter = ISO8601DateFormatter(); formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return .object(["url": .string(clean.absoluteString), "title": .string(String(title.prefix(160))), "source": .string("mobile"), "visitedAt": .string(formatter.string(from: at)), "deviceId": .string(deviceID), "deviceName": .string(historyDeviceName(deviceName))])
    }
    func record(_ url: URL, title: String, life: LifeStore) async {
        // Owner operations enqueue visits. Mirrored loads and external-browser launches
        // must not create website history or duplicate owner events.
    }
    func browserRecentVisits(host: String?, profile: String) -> [JSON] {
        let cached = host.map { historyCache[$0 + "|" + profile] ?? [] } ?? []
        let local = browserTabs.filter { !$0.incognito && $0.profileId == profile && (host == nil || $0.ownerHostId == host || $0.ownerHostId == nil && profile == "default") }.flatMap { tab in
            (tab.history?.entries ?? []).reversed().compactMap { entry -> JSON? in
                guard let url = Self.safeURL(entry.url) else { return nil }
                return .object(["id": .string("local:" + tab.id + ":" + entry.id), "url": .string(url.absoluteString), "title": .string(entry.title), "local": .bool(true)])
            }
        }
        return cached + local
    }
    var recentHistory: [JSON] {
        // The account snapshot remains authoritative for shared visits. Existing local
        // default-profile backstacks provide useful recent sites before refresh/sign-in.
        let local = browserTabs.filter { !$0.incognito && $0.profileId == "default" }.flatMap { tab in
            (tab.history?.entries ?? []).reversed().compactMap { entry -> JSON? in
                guard let url = Self.historyURL(entry.url) else { return nil }
                return .object(["id": .string("local:" + tab.id + ":" + url.absoluteString), "url": .string(url.absoluteString), "title": .string(entry.title), "deviceName": .string("This device"), "local": .bool(true)])
            }
        }
        let shared = snapshot["history"].array.filter { Self.historyURL($0["url"].string) != nil }
        var seen = Set(shared.compactMap { Self.historyURL($0["url"].string)?.absoluteString })
        return shared + local.filter { item in seen.insert(item["url"].string).inserted }
    }
    @discardableResult func prepareLinkDraft(_ url: URL, remote: RemoteStore, hostID: String, hostName: String, workspaceID: String? = nil) -> Bool {
        guard remote.connection?.hostId == hostID, let safe = Self.safeURL(url.absoluteString) else { return false }
        var value = remote.draft("new-chat").object
        if value.isEmpty {
            let defaults = remote.state["defaults"]
            value = ["provider": defaults["provider"].string.isEmpty ? .string("copilot") : defaults["provider"], "model": defaults["model"], "effort": defaults["reasoningEffort"], "contextTier": .string("default"), "serviceTier": defaults["serviceTier"], "workspace": workspaceID.map(JSON.string) ?? remote.state["context"]["defaultWorkspaceId"], "includeDefaults": .bool(true)]
        }
        let existing = value["prompt"]?.string ?? ""
        value["prompt"] = .string(existing + (existing.isEmpty ? "" : "\n\n") + safe.absoluteString)
        remote.setDraft("new-chat", .object(value))
        linkChatDraft = BrowserChatDraft(id: UUID(), hostID: hostID, hostName: hostName)
        return true
    }
    func download(_ url: URL, in webView: WKWebView, saveAs: Bool = true) {
        guard !browserTabs.contains(where: { $0.incognito && browserViews[$0.id] === webView }) else { downloadError = "Open this download in an ordinary tab to save it."; return }
        guard ["https", "http"].contains(url.scheme), url.user == nil, url.password == nil else { return }
        guard downloads.isEmpty, exportFile == nil else { downloadError = "Finish the current download or file export first."; return }
        let transfer = NativeLinkDownload(shared: self, saveAs: saveAs)
        downloads[transfer.id] = transfer
        webView.startDownload(using: URLRequest(url: url)) { download in transfer.attach(download) }
    }
    func tabs(in scope: String) -> [BrowserDescriptor] {
        if scope.hasPrefix("main:") { let host = String(scope.dropFirst(5)); return browserTabs.filter { $0.scope == "main" && $0.ownerHostId == host } }
        if scope.hasPrefix("team:") { let host = String(scope.dropFirst(5)); return browserTabs.filter { $0.scope == "team" && $0.ownerHostId == host } }
        if scope == "team", let host = currentTeamOwner { return browserTabs.filter { $0.scope == "team" && ($0.ownerHostId == host || $0.ownerHostId == nil) } }
        return browserTabs.filter { $0.scope == scope }
    }
    private func recordContentOpen(_ tab: BrowserDescriptor, adjacentTo anchor: String? = nil, insertBefore: Bool = false) {
        guard !tab.incognito, tab.scope != "main" else { return }
        let scope = syncScope(tab), parts = scope.split(separator: ":", maxSplits: 2).map(String.init)
        guard !applyingContent, !restoring, parts.count >= 2, UUID(uuidString: parts[1]) != nil else { return }
        contentHosts[scope] = parts[1]
        if contentSnapshots[scope] == nil { setContentSnapshot(.object(["revision": .number(0), "tabs": .array([])]), in: scope) }
        guard let descriptor = localContentTabs(scope).first(where: { $0["id"].string == (tab.contentTabId ?? tab.id) }) else { return }
        var operation: [String: JSON] = ["action": .string("open"), "explicitReopen": .bool(true), "observedClosedRevision": contentSnapshots[scope]?["closed"][descriptor["id"].string] ?? .number(0), "intentId": .string(UUID().uuidString.lowercased()), "tab": descriptor]
        if let anchor { operation["adjacentTo"] = .string(anchor); operation["insertBefore"] = .bool(insertBefore) }
        contentPending[scope] = (contentPending[scope] ?? []) + [.object(operation)]; saveDocumentTabs()
        Task { await self.flushContentTabs(scope) }
    }
    private func syncScope(_ tab: BrowserDescriptor) -> String { if ["main", "team"].contains(tab.scope), let host = tab.ownerHostId { return tab.scope + ":" + host }; return tab.scope }
    func refreshTeamBrowserTabs(_ remote: RemoteStore) async {
        guard let host = remote.connection?.hostId else { return }
        if let oldHost = contentHosts["team"], contentSnapshots["team:" + oldHost] == nil {
            setContentSnapshot(contentSnapshots["team"], in: "team:" + oldHost); setContentSnapshot(nil, in: "team"); contentPending["team:" + oldHost] = contentPending.removeValue(forKey: "team"); contentHosts["team:" + oldHost] = oldHost; contentHosts["team"] = nil
            for index in browserTabs.indices where browserTabs[index].scope == "team" && browserTabs[index].ownerHostId == nil { browserTabs[index].ownerHostId = oldHost }
        }
        for tab in browserTabs where tab.scope == "team" && tab.ownerHostId == nil { assignBrowserOwner(tab.id, host: host) }
        if currentTeamOwner != host { currentTeamOwner = host; selectedBrowser = scopedSelection["team:" + host] ?? tabs(in: "team").last?.id }
        await refreshContentTabs(scope: "team:" + host, remote: remote, kind: "team", id: "team")
        await flushHistory(remote)
    }
    func refreshMainBrowserTabs(_ remote: RemoteStore) async {
        guard let host = remote.connection?.hostId else { return }
        for tab in tabs(in: "main") where tab.ownerHostId == nil { assignBrowserOwner(tab.id, host: host) }
        // Do not import the desktop main window into this device’s app tabs.
        await flushHistory(remote)
        await refreshHistoryCache(remote)
    }
    func transferBrowser(_ id: String, to scope: String, copy: Bool, ownerHostID: String? = nil) {
        guard let index = browserTabs.firstIndex(where: { $0.id == id }) else { return }
        let tab = browserTabs[index]
        guard !tab.incognito else { error = "Incognito tabs stay on this device."; return }
        let owner = ownerHostID ?? contentHosts[scope] ?? tab.ownerHostId
        if copy || owner != tab.ownerHostId {
            guard let created = open(nil, title: tab.title, scope: scope, profileId: tab.profileId, incognito: tab.incognito) else { return }
            assignBrowserOwner(created, host: owner); if let url = tab.url.flatMap(URL.init(string:)) { _ = navigate(url, in: created) }
            if !copy { close(id) }
        } else {
            recordContentClose(tab.contentTabId ?? tab.id, scope: syncScope(tab))
            browserTabs[index].history?.revision = 0
            browserTabs[index].scope = scope
            if selected(in: tab.scope) == id {
                if tab.scope == "main" { selectedMainBrowser = tabs(in: tab.scope).last?.id }
                else if tab.scope == "team" { selectedBrowser = tabs(in: tab.scope).last?.id }
                else { scopedSelection[tab.scope] = tabs(in: tab.scope).last?.id }
            }
            select(id, in: scope); if let moved = browserTabs.first(where: { $0.id == id }) { recordContentOpen(moved) }
        }
    }
    func moveBrowser(_ id: String, before targetID: String) {
        guard id != targetID,
              let source = browserTabs.firstIndex(where: { $0.id == id }),
              browserTabs[source].scope == browserTabs.first(where: { $0.id == targetID })?.scope else { return }
        var reordered = browserTabs
        let tab = reordered.remove(at: source)
        if let target = reordered.firstIndex(where: { $0.id == targetID }) { reordered.insert(tab, at: target); browserTabs = reordered }
    }
    func shiftBrowser(_ id: String, by offset: Int) {
        guard let tab = browserTabs.first(where: { $0.id == id }), let index = tabs(in: tab.scope).firstIndex(where: { $0.id == id }) else { return }
        let scoped = tabs(in: tab.scope)
        let next = index + offset
        guard scoped.indices.contains(next) else { return }
        if offset < 0 { moveBrowser(id, before: scoped[next].id) }
        else { moveBrowser(scoped[next].id, before: id) }
    }
    func reorderBrowsers(_ ids: [String], in scope: String) {
        let current = tabs(in: scope)
        let ordered = ids.compactMap { id in current.first { $0.id == id } } + current.filter { !ids.contains($0.id) }
        guard Set(ordered.map(\.id)).count == ordered.count else { return }
        var iterator = ordered.makeIterator()
        browserTabs = browserTabs.map { $0.scope == scope ? iterator.next()! : $0 }
    }
    func reorderChatChildren(_ ids: [String], in scope: String, documentIDs: [String]) {
        let current = orderedChatChildren(in: scope, documentIDs: documentIDs)
        chatChildOrder[scope] = ids.filter { current.contains($0) } + current.filter { !ids.contains($0) }
        saveDocumentTabs(); contentTabsChanged()
    }
    func selected(in scope: String) -> String? { scope == "main" ? selectedMainBrowser : scope == "team" ? selectedBrowser : scopedSelection[scope] }
    func selectChatChild(_ id: String, in scope: String) { guard scope.hasPrefix("chat:") && (id == "chat" || tabs(in: scope).contains(where: { $0.id == id })) else { return }; scopedSelection[scope] = id; saveBrowsers() }
    func select(_ id: String, in scope: String, activateMainBrowser: Bool = true) { guard browserTabs.contains(where: { $0.id == id && $0.scope == scope }) else { return }; if scope == "main" { selectedMainBrowser = id; if activateMainBrowser { mainBrowserSelectionRequest = MainBrowserSelectionRequest(tabID: id) } } else if scope == "team" { selectedBrowser = id; if let host = currentTeamOwner { scopedSelection["team:" + host] = id } } else { scopedSelection[scope] = id }; if !unloadedBrowsers.contains(id) { touch(id) }; saveBrowsers() }
    func touch(_ id: String) { scheduleBrowserPreview(id); browserTouched[id] = Date(); if let index = browserTabs.firstIndex(where: { $0.id == id }) { browserTabs[index].lastTouchedAt = ISO8601DateFormatter().string(from: Date()) }; scheduleBrowserPrune() }
    func persistBrowser(_ id: String, enabled: Bool) { guard !isIncognito(id), let index = browserTabs.firstIndex(where: { $0.id == id }) else { return }; browserTabs[index].persist = enabled; if enabled { reload(id); _ = webView(browserTabs[index]) }; scheduleBrowserPrune(); saveBrowsers() }
    func browserViewMounted(_ view: WKWebView, id: String) {
        guard isCurrentBrowserView(view, id: id) else { return }
        browserTouched[id] = Date()
        view.setAllMediaPlaybackSuspended(false)
        scheduleBrowserPreview(id)
        scheduleBrowserPrune()
    }
    /// A page that is not on screen keeps its history and position but must not keep decoding
    /// video or ads. Persist pages are an explicit request to keep running, so they are left alone.
    func browserViewDismounted(_ id: String) {
        guard let view = browserViews[id], browserTabs.first(where: { $0.id == id })?.persist != true else { return }
        view.setAllMediaPlaybackSuspended(true)
    }
    func suspendOffscreenMedia() {
        for id in browserViews.keys where browserViews[id]?.window == nil { browserViewDismounted(id) }
    }
    func scheduleBrowserPrune() {
        guard browserPruneTask == nil else { return }
        // SwiftUI can create the incoming container before dismantling the outgoing
        // one. Enforce the budget after that handoff, outside view reconciliation.
        browserPruneTask = Task { @MainActor [weak self] in
            guard let self else { return }
            self.browserPruneTask = nil
            self.pruneBrowsers()
        }
    }
    func pruneBrowsers() {
        let limit = max(1, min(256, loadedTabLimit))
        guard browserViews.count > limit else { return }
        let persisted = Set(browserTabs.lazy.filter(\.persist).map(\.id))
        let ordinary = browserViews.filter { !persisted.contains($0.key) }
        let excess = ordinary.count - limit
        guard excess > 0 else { return }
        let dormant = ordinary.filter { $0.value.window == nil }.keys.sorted {
            let lhs = browserTouched[$0] ?? .distantPast, rhs = browserTouched[$1] ?? .distantPast
            return lhs == rhs ? $0 < $1 : lhs < rhs
        }
        for id in dormant.prefix(excess) { unload(id) }
    }
    func relieveBrowserMemoryPressure() {
        // Preserve mounted and Persist pages; dormant ordinary pages keep their
        // descriptors, navigation and reading position for the next selection.
        for id in Array(browserViews.keys) {
            guard let tab = browserTabs.first(where: { $0.id == id }), !tab.persist,
                  let view = browserViews[id], view.window == nil else { continue }
            unload(id)
        }
        // Under memory pressure the main thread must not wait for cache writes (N11-24).
        persistForBackground(releasingMemory: false)
    }
    func takeBrowserInsertionOrigin(_ id: String) -> NativeContentTabProjection.Insertion? { insertionOrigins.removeValue(forKey: id) }
    func isIncognito(_ id: String) -> Bool { let key = id.hasPrefix("browser:") ? String(id.dropFirst(8)) : id; return browserTabs.first(where: { $0.id == key || $0.contentTabId == key })?.incognito == true }
    @discardableResult func duplicateBrowser(_ id: String, incognito: Bool = false) -> String? {
        guard let tab = browserTabs.first(where: { $0.id == id }) else { return nil }
        return open(tab.url.flatMap(URL.init(string:)), title: tab.title, scope: tab.scope, profileId: incognito ? "default" : tab.profileId, afterSourceID: id, incognito: incognito || tab.incognito)
    }
    func makeBlankIncognito(_ id: String) {
        guard let tab = browserTabs.first(where: { $0.id == id }), tab.url?.isEmpty != false else { return }
        if open(nil, scope: tab.scope, afterSourceID: id, incognito: true) != nil { close(id) }
    }
    @discardableResult func open(_ url: URL?, title: String = "New tab", scope: String = "team", profileId: String = "default", afterSourceID: String? = nil, beforeSourceID: String? = nil, background: Bool = false, incognito: Bool = false, privateSourceID: String? = nil) -> String? {
        guard ownerProjectResets[scope] == nil else { error = "Wait for this project to restore from its computer before opening a new tab."; return nil }
        guard profileAvailable(profileId) else { error = "Sign in and refresh browser profiles before opening this profile."; return nil }
        let previousSelection = selected(in: scope)
        var tab = BrowserDescriptor(id: UUID().uuidString, title: title, url: nil, scope: scope, profileId: profileId)
        tab.incognito = incognito
        if let privateSourceID {
            guard incognito, let source = browserTabs.first(where: { $0.id == privateSourceID && $0.incognito && $0.scope == scope }) else {
                error = "The originating Incognito tab has closed."
                return nil
            }
            tab.incognitoSessionID = source.incognitoSessionID ?? source.id
        } else if incognito {
            tab.incognitoSessionID = tab.id
        }
        let scopeParts = scope.split(separator: ":", maxSplits: 2).map(String.init)
        if scopeParts.count == 3, UUID(uuidString: scopeParts[1]) != nil { tab.ownerHostId = scopeParts[1] }
        tab.openedAt = ISO8601DateFormatter().string(from: Date()); tab.lastTouchedAt = tab.openedAt; tab.lastActivityAt = tab.openedAt
        let sourceID = beforeSourceID ?? afterSourceID
        let source = sourceID.flatMap { id in tabs(in: scope).contains(where: { $0.id == id }) ? browserTabs.firstIndex { $0.id == id } : nil }
        let ownerAnchor = source.map { browserTabs[$0].contentTabId ?? browserTabs[$0].id }
        var order = localContentTabs(scope).map { item -> String in
            if item["type"].string == "browser" { return tabs(in: scope).first { ($0.contentTabId ?? $0.id) == item["id"].string }?.id ?? item["id"].string }
            return item["type"].string == "document" ? item["documentId"].string : item["id"].string
        }
        let priorApplying = applyingContent; applyingContent = true
        if let source, let sourceID {
            let before = beforeSourceID != nil
            if scope == "main" || scope == "team" || scope.hasPrefix("feature:") { insertionOrigins[tab.id] = .init(sourceID: sourceID, before: before) }
            let offset = before ? 0 : 1
            browserTabs.insert(tab, at: source + offset)
            if let position = order.firstIndex(of: sourceID) { order.insert(tab.id, at: position + offset) } else { order.append(tab.id) }
        } else { browserTabs.append(tab); order.append(tab.id) }
        if scope != "team" { chatChildOrder[scope] = order }
        if Self.isOrganizationalScope(scope) { workspaceContentDescriptors[scope] = localContentTabs(scope) }
        if !background { select(tab.id, in: scope); if scope != "main" && scope != "team" { selectChatChild(tab.id, for: scope) } }
        else if let previousSelection { select(previousSelection, in: scope, activateMainBrowser: false) }
        saveDocumentTabs(); applyingContent = priorApplying; if !priorApplying { recordContentOpen(tab, adjacentTo: ownerAnchor, insertBefore: beforeSourceID != nil); contentTabsChanged() }
        if let url { _ = navigate(url, in: tab.id); if title != "New tab", let index = browserTabs.firstIndex(where: { $0.id == tab.id }) { browserTabs[index].title = title } }
        return tab.id
    }
    @discardableResult func openHistoryVisit(_ item: JSON, ownerHostID: String) -> String? {
        guard !ownerHostID.isEmpty, let url = Self.historyURL(item["url"].string) else { return nil }
        let profile = item["profileId"].string.isEmpty ? "default" : item["profileId"].string
        guard let created = open(url, title: item["title"].string, scope: "main", profileId: profile) else { return nil }
        assignBrowserOwner(created, host: ownerHostID)
        return created
    }
    @discardableResult func navigate(_ url: URL, in id: String) -> Bool {
        guard ["http", "https"].contains(url.scheme), url.host != nil, url.user == nil, url.password == nil,
              let index = browserTabs.firstIndex(where: { $0.id == id }) else { return false }
        if browserTabs[index].url == url.absoluteString, browserTabs[index].history != nil { refreshBrowser(id); return true }
        beginLiveBrowserLoad(id)
        nativeHistorySelections.remove(id)
        serverRedirectedBrowsers.remove(id); originalBrowserLoads[id] = url.absoluteString
        mirroredBrowserLoads.remove(id)
        explicitBrowserNavigations.insert(id)
        browserTabs[index].url = url.absoluteString
        historyNavigation.removeValue(forKey: id)
        activeHistoryTraversals.removeValue(forKey: id)
        pendingBrowserLoads[id] = url.absoluteString
        browserTabs[index].title = browserTabs[index].customTitle ?? url.host ?? "Browser"
        unloadedBrowsers.remove(id)
        touch(id)
        browserViews[id]?.load(URLRequest(url: url))
        return true
    }
    private var historyCacheURL: URL { sharedCacheRoot.appendingPathComponent("browser-history.enc") }
    private var historyOutboxURL: URL { sharedCacheRoot.appendingPathComponent("browser-history-outbox.enc") }
    @discardableResult private func saveHistoryOutbox() -> NativeCacheWriteReceipt {
        if let historyJournalReadError { return NativeCacheWriteReceipt(result: .failure(historyJournalReadError)) }
        let visits = historyOutbox
        let receipt = saveSharedCache(url: historyOutboxURL, aad: "proteus-mobile-history-outbox-v1") { .array(visits) }
        if !legacyHistoryOutbox.isEmpty {
            Task { [weak self] in
                // Keep the embedded legacy visits recoverable until the new journal is durable.
                if (try? await receipt.value()) != nil { self?.legacyHistoryOutbox = [] }
            }
        }
        return receipt
    }
    private func saveHistoryCache() {
        guard historyJournalReadError == nil else { return }
        let cache = historyCache, legacy = legacyHistoryOutbox
        _ = saveSharedCache(url: historyCacheURL, aad: "proteus-mobile-history-v1") {
            .object(["outbox": .array(legacy), "cache": .object(cache.mapValues(JSON.array))])
        }
    }
    private func replaceHistoryCache(_ rows: [String: [JSON]]) {
        historyCacheVersion += 1
        historyCache = rows
    }
    func assignBrowserOwner(_ id: String, host: String?) {
        guard let host, let index = browserTabs.firstIndex(where: { $0.id == id }), browserTabs[index].ownerHostId == nil else { return }
        browserTabs[index].ownerHostId = browserTabs[index].scope == "team" ? currentTeamOwner ?? host : contentHosts[browserTabs[index].scope] ?? host
        if let operation = browserOperations[id], operation["sourceHostId"].string.isEmpty {
            // No owner ever received this local navigation. Adopt its complete
            // final descriptor, rather than opening a blank tab while retaining
            // an in-memory navigation that can never be delivered to that scope.
            browserOperations[id] = nil
        }
        recordContentOpen(browserTabs[index])
    }
    private func queueHistoryVisit(_ tab: BrowserDescriptor, operation: JSON) {
        guard !tab.incognito else { return }
        guard let host = contentHosts[tab.scope] ?? tab.ownerHostId, let url = Self.historyURL(operation["url"].string) else { return }
        let visit: JSON = .object(["eventId": operation["operationId"], "url": .string(url.absoluteString), "title": operation["title"], "visitedAt": operation["visitedAt"], "sourceHostId": .string(host), "profileId": .string(tab.profileId), "tabId": .string(tab.contentTabId ?? tab.id), "entryId": operation["entryId"], "deviceId": .string(Self.historyDeviceID()), "ownerHostId": .string(host)])
        historyOutbox.append(visit); saveHistoryOutbox()
        if let config = contentSync[syncScope(tab)] { Task { await flushHistory(config.remote) } }
    }
    func flushHistory(_ remote: RemoteStore) async {
        guard remote.connected, let host = remote.connection?.hostId, !historyFlushing.contains(host) else { return }
        let requestAccount = account, invalidation = historyInvalidations[host]
        historyFlushing.insert(host); defer { historyFlushing.remove(host) }
        do {
            while remote.connected, remote.connection?.hostId == host, account == requestAccount {
                let visits = Array(historyOutbox.filter { $0["ownerHostId"].string == host }.prefix(100))
                if visits.isEmpty { break }
                try await saveHistoryOutbox().value()
                try Task.checkCancellation()
                guard account == requestAccount, historyInvalidations[host] == invalidation, remote.connected, remote.connection?.hostId == host, visits.allSatisfy({ historyOutbox.contains($0) }) else { break }
                let response = try await remote.request("browser.history.record", ["events": .array(visits)])
                guard account == requestAccount, historyInvalidations[host] == invalidation else { break }
                let acknowledged = Set(response["acknowledgedEventIds"].array.map(\.string))
                guard !acknowledged.isEmpty else { break }
                historyOutbox.removeAll { $0["ownerHostId"].string == host && acknowledged.contains($0["eventId"].string) }; saveHistoryOutbox()
            }
        } catch { historyStatus[host] = "Pending visits retained until this computer reconnects." }
    }
    nonisolated static func historyCacheStart(now: Date = Date(), calendar: Calendar = .current) -> Date { calendar.date(byAdding: .day, value: -30, to: calendar.startOfDay(for: now)) ?? now.addingTimeInterval(-30 * 86400) }
    func refreshHistoryCache(_ remote: RemoteStore) async {
        guard remote.connected, let host = remote.connection?.hostId, !historyRefreshing.contains(host), Date().timeIntervalSince(historyRefreshed[host] ?? .distantPast) >= 300 else { return }
        historyRefreshing.insert(host); defer { historyRefreshing.remove(host) }
        let account = self.account, invalidation = historyInvalidations[host]
        let from = Self.historyCacheStart(); var cursor: String? = nil, rows: [JSON] = []
        repeat {
            let response = await queryHistory(remote, profileId: "", from: from, cursor: cursor, updateCache: false)
            guard response != .null, !Task.isCancelled, remote.connection?.hostId == host else { return }
            rows += response["items"].array
            cursor = response["hasMore"].bool && !response["nextCursor"].string.isEmpty ? response["nextCursor"].string : nil
        } while cursor != nil
        let fetched = rows, prefix = host + "|"
        let normalized = await Task.detached(priority: .utility) {
            Self.normalizedHistory(fetched, host: host, threshold: from)
        }.value
        while !Task.isCancelled, self.account == account, historyInvalidations[host] == invalidation, remote.connection?.hostId == host {
            let previous = historyCache, version = historyCacheVersion
            let updated: [String: [JSON]]? = await Task.detached(priority: .utility) {
                var result = previous.filter { !$0.key.hasPrefix(prefix) }
                result.merge(normalized) { _, fresh in fresh }
                return result == previous ? nil : result
            }.value
            guard !Task.isCancelled, self.account == account, historyInvalidations[host] == invalidation, remote.connection?.hostId == host else { return }
            if historyCacheVersion != version { continue }
            if let updated { replaceHistoryCache(updated); saveHistoryCache() }
            historyRefreshed[host] = Date()
            setHistoryStatus(host, "Synced last 30 days with " + remote.displayName)
            return
        }
    }
    private nonisolated static func normalizedHistory(_ rows: [JSON], host: String, threshold: Date) -> [String: [JSON]] {
        var seen = Set<String>(), profiles: [String: [JSON]] = [:]
        for row in rows {
            guard let date = ProviderAllowance.date(row["visitedAt"].string), date >= threshold,
                  historyURL(row["url"].string) != nil else { continue }
            let profile = row["profileId"].string.isEmpty ? "default" : row["profileId"].string
            let id = row["eventId"].string.isEmpty ? row["id"].string : row["eventId"].string
            guard seen.insert(profile + "|" + id).inserted else { continue }
            if row["favicon"] == .null { profiles[host + "|" + profile, default: []].append(row) }
            else {
                var fields = row.object
                fields.removeValue(forKey: "favicon")
                profiles[host + "|" + profile, default: []].append(.object(fields))
            }
        }
        return profiles.mapValues { $0.sorted { $0["visitedAt"].string > $1["visitedAt"].string } }
    }
    private func setHistoryStatus(_ host: String, _ status: String) {
        if historyStatus[host] != status { historyStatus[host] = status }
    }
    func queryHistory(_ remote: RemoteStore, profileId: String = "default", query: String = "", from: Date? = nil, before: Date? = nil, cursor: String? = nil, updateCache: Bool = true) async -> JSON {
        guard let host = remote.connection?.hostId else { return .null }
        guard remote.connected else { setHistoryStatus(host, "Offline · cached coverage only"); return .null }
        let account = self.account, invalidation = historyInvalidations[host]
        var args: [String: JSON] = ["profileId": .string(profileId), "limit": .number(200), "query": .string(query)]
        let formatter = ISO8601DateFormatter()
        if let from { args["from"] = .string(formatter.string(from: from)) }
        if let before { args["before"] = .string(formatter.string(from: before)) }
        if let cursor { args["cursor"] = .string(cursor) }
        do {
            let response = try await remote.request("browser.history.query", args)
            guard !Task.isCancelled, self.account == account, historyInvalidations[host] == invalidation, remote.connection?.hostId == host else { return .null }
            if updateCache, query.isEmpty, !response["items"].array.isEmpty, before.map({ $0 > Self.historyCacheStart() }) != false {
                // A paginated UI read should never sort or rewrite the month-wide offline cache.
                Task { await refreshHistoryCache(remote) }
            }
            if updateCache { setHistoryStatus(host, "Synced with " + remote.displayName) }
            return response
        } catch {
            if !Task.isCancelled, self.account == account, historyInvalidations[host] == invalidation { setHistoryStatus(host, "Cached history · " + error.localizedDescription) }
            return .null
        }
    }
    func browserFavicon(_ id: String) -> UIImage? {
        if isIncognito(id) { return UIImage(systemName: "eye.slash") }
        if let icon = browserFavicons[id] { return icon }
        guard let tab = browserTabs.first(where: { $0.contentTabId == id }) else { return nil }
        return browserFavicons[tab.id]
    }
    func captureBrowserFavicon(_ id: String) async {
        guard !isIncognito(id) else { return }
        guard let view = browserViews[id], !view.isLoading, let page = view.url, Self.safeURL(page.absoluteString) != nil, Date().timeIntervalSince(faviconAttempts[id] ?? .distantPast) > 300 else { return }
        faviconAttempts[id] = Date()
        do {
            let text = try await view.evaluateJavaScript("document.querySelector('link[rel~=icon]')?.href || new URL('/favicon.ico',location.href).href") as? String ?? ""
            guard let url = Self.safeURL(text), browserViews[id] === view, view.url == page else { return }
            let configuration = URLSessionConfiguration.ephemeral; configuration.httpShouldSetCookies = false; configuration.httpCookieStorage = nil; configuration.urlCache = nil; configuration.timeoutIntervalForRequest = 8
            let session = URLSession(configuration: configuration); defer { session.invalidateAndCancel() }
            let (bytes, response) = try await session.bytes(from: url)
            guard let response = response as? HTTPURLResponse, response.statusCode == 200, response.expectedContentLength <= 128 * 1024 else { return }
            var data = Data()
            for try await byte in bytes { if data.count >= 128 * 1024 { return }; data.append(byte) }
            guard let source = CGImageSourceCreateWithData(data as CFData, nil), let thumbnail = CGImageSourceCreateThumbnailAtIndex(source, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: 32] as CFDictionary), browserViews[id] === view, view.url == page else { return }
            browserFavicons[id] = UIImage(cgImage: thumbnail)
            let keep = Set(browserTouched.sorted { $0.value > $1.value }.prefix(100).map(\.key) + [id]); browserFavicons = browserFavicons.filter { keep.contains($0.key) }
        } catch { /* The local globe remains the accessible fallback. */ }
    }
    // N11-29: a thumbnail belongs to the page it was taken from. Keying by tab identity alone
    // showed an earlier page's snapshot after the tab navigated elsewhere.
    private func thumbnailKey(_ tab: BrowserDescriptor) -> String { "browser:" + account + ":" + tab.profileId + ":" + (tab.ownerHostId ?? "local") + ":" + (tab.contentTabId ?? tab.id) + ":" + (tab.url ?? "") }
    func browserPreviewKey(_ id: String) -> String? {
        guard let tab = browserTabs.first(where: { $0.id == id }), !tab.incognito,
              let url = tab.url, Self.safeURL(url) != nil, profileAvailable(tab.profileId) else { return nil }
        return thumbnailKey(tab)
    }
    func prefetchProjectBrowserPreviews(_ project: String, scope: String, remote: RemoteStore) async {
        guard remote.connected, let host = remote.connection?.hostId, scope == "project:" + host + ":" + project,
              remote.stateValue("capabilities").array.contains(.string("tabs.project-previews.v1")) else { return }
        let owner = account
        let candidates = tabs(in: scope).compactMap { tab -> (localID: String, ownerID: String, key: String)? in
            guard tab.ownerHostId == host, let ownerID = tab.contentTabId, !tab.hidden, !tab.incognito,
                  let url = tab.url, Self.safeURL(url) != nil, profileAvailable(tab.profileId) else { return nil }
            return (tab.id, ownerID, thumbnailKey(tab))
        }
        let missing = await NativeThumbnailCache.missingFiles(candidates.map(\.key))
        let cold = candidates.filter { missing.contains($0.key) }
        for offset in stride(from: 0, to: cold.count, by: 8) {
            guard !Task.isCancelled, account == owner, remote.connected, remote.connection?.hostId == host else { return }
            let batch = cold.dropFirst(offset).prefix(8)
            guard let reply = try? await remote.request("tabs.project-previews", ["id": .string(project), "tabIds": .array(batch.map { .string($0.ownerID) })]),
                  reply["allowed"].bool, !reply["busy"].bool, !Task.isCancelled,
                  account == owner, remote.connected, remote.connection?.hostId == host else { return }
            let prefix = "data:image/jpeg;base64,"
            let frames = reply["items"].array.prefix(8).compactMap { row -> (String, Data)? in
                guard let requested = batch.first(where: { $0.ownerID == row["id"].string }),
                      let current = browserTabs.first(where: { $0.id == requested.localID && !$0.hidden }),
                      current.url == row["url"].string, current.profileId == row["profileId"].string,
                      browserPreviewKey(current.id) == requested.key else { return nil }
                let encoded = row["thumbnail"].string
                guard encoded.utf8.count <= 88_000, encoded.hasPrefix(prefix),
                      let data = Data(base64Encoded: String(encoded.dropFirst(prefix.count))) else { return nil }
                return (requested.key, data)
            }
            NativeThumbnailCache.importBrowserPreviews(frames)
            if offset + 8 < cold.count {
                do { try await Task.sleep(for: .milliseconds(400)) } catch { return }
            }
        }
    }
    func browserOverviewSnapshot(_ id: String) -> NativeOverviewSnapshot? {
        guard !isIncognito(id), let view = browserViews[id] else { return nil }
        captureBrowserPreview(id, beforeTransition: true)
        return NativeOverviewSnapshot.capture(view, id: "browser:" + id)
    }
    private var lastBrowserPreview: [String: (key: String, date: Date)] = [:]
    private var pendingBrowserPreviews: [String: UUID] = [:]
    private var previewCaptureTasks: [String: Task<Void, Never>] = [:]
    func scheduleBrowserPreview(_ id: String) {
        guard browserViews[id] != nil, !isIncognito(id), previewCaptureTasks[id] == nil else { return }
        previewCaptureTasks[id] = Task { @MainActor [weak self] in
            do { try await Task.sleep(for: .milliseconds(700)) } catch { return }
            guard let self else { return }; previewCaptureTasks[id] = nil
            captureBrowserPreview(id)
        }
    }
    func captureBrowserPreview(_ id: String, beforeTransition: Bool = false) {
        guard UIApplication.shared.applicationState == .active, let key = browserPreviewKey(id),
              let view = browserViews[id], view.window != nil, !view.isLoading,
              view.bounds.width > 20, view.bounds.height > 20,
              beforeTransition || (!view.scrollView.isDragging && !view.scrollView.isDecelerating && !view.scrollView.isZooming),
              let url = view.url, Self.safeURL(url.absoluteString) != nil,
              (pendingBrowserLoads[id] == nil || browserSavedPages[id] != nil), pendingBrowserPreviews[id] == nil,
              browserTabs.first(where: { $0.id == id })?.url == url.absoluteString
                  || (mirroredBrowserLoads.contains(id) && browserNavigation[id]?.url == url.absoluteString)
        else { return }
        if let previous = lastBrowserPreview[id], previous.key == key,
           Date().timeIntervalSince(previous.date) < 5 { return }
        let request = UUID()
        pendingBrowserPreviews[id] = request
        let config = WKSnapshotConfiguration()
        config.snapshotWidth = 360
        config.afterScreenUpdates = !beforeTransition
        view.takeSnapshot(with: config) { [weak self] image, _ in
            Task { @MainActor in
                guard let self, self.pendingBrowserPreviews[id] == request else { return }
                self.pendingBrowserPreviews[id] = nil
                // The page can be unloaded while WebKit returns the last
                // rendered image. Only a replacement view or a changed
                // destination should invalidate that capture.
                guard self.browserViews[id] == nil || self.browserViews[id] === view else { return }
                guard view.url == url, self.browserPreviewKey(id) == key else {
                    self.scheduleBrowserPreview(id)
                    return
                }
                guard let image else { return }
                self.lastBrowserPreview[id] = (key, Date())
                NativeThumbnailCache.save(image, key: key)
            }
        }
    }
    @discardableResult func goBack(_ id: String) -> Bool {
        guard let item = adjacentHistoryItem(id, back: true) else { return false }
        return goBrowserHistory(item, in: id)
    }
    func goForward(_ id: String) { if let item = adjacentHistoryItem(id, back: false) { goBrowserHistory(item, in: id) } }
    func hasBrowserHistory(_ id: String, back: Bool) -> Bool { adjacentHistoryItem(id, back: back) != nil }
    private var nativeHistorySelections = Set<String>()
    private func nativeHistoryItems(_ id: String, back: Bool, limit: Int) -> [BrowserHistoryItem] {
        guard browserSavedPages[id] == nil, let view = browserViews[id] else { return [] }
        guard back ? view.canGoBack : view.canGoForward else { return [] }
        let list = view.backForwardList
        let items = back ? Array(list.backList.reversed()) : list.forwardList
        return Array(items.lazy.enumerated().compactMap { index, item -> BrowserHistoryItem? in
            guard let url = Self.historyURL(item.url.absoluteString) else { return nil }
            return BrowserHistoryItem(index: index, url: url, title: item.title, nativeItem: ObjectIdentifier(item))
        }.prefix(limit))
    }
    private func adjacentHistoryItem(_ id: String, back: Bool) -> BrowserHistoryItem? {
        if !nativeHistorySelections.contains(id), let history = browserTabs.first(where: { $0.id == id })?.history, history.entries.indices.contains(history.index) {
            let step = back ? -1 : 1
            var index = history.index + step
            while history.entries.indices.contains(index) {
                if let item = historyItem(history, index: index) { return item }
                index += step
            }
        }
        return nativeHistoryItems(id, back: back, limit: 1).first
    }
    private func historyItem(_ history: BrowserTabHistory, index: Int) -> BrowserHistoryItem? {
        let entry = history.entries[index]
        return Self.historyURL(entry.url).map { BrowserHistoryItem(index: index, url: $0, title: entry.title, entryId: entry.id) }
    }
    func browserHistory(_ id: String, back: Bool) -> [BrowserHistoryItem] {
        if !nativeHistorySelections.contains(id), let history = browserTabs.first(where: { $0.id == id })?.history, history.entries.indices.contains(history.index) {
            let indices = back ? Array((0..<history.index).reversed()) : Array((history.index + 1)..<history.entries.count)
            let saved = indices.compactMap { historyItem(history, index: $0) }
            if !saved.isEmpty { return saved }
        }
        return nativeHistoryItems(id, back: back, limit: Int.max)
    }
    @discardableResult func goBrowserHistory(_ item: BrowserHistoryItem, in id: String) -> Bool {
        if let identity = item.nativeItem {
            guard let view = browserViews[id], browserSavedPages[id] == nil else { return false }
            let list = view.backForwardList
            guard let target = (list.backList + list.forwardList).first(where: { ObjectIdentifier($0) == identity && $0.url == item.url }) else { return false }
            // Ads, redirects and locally restored pages can appear in WebKit before they
            // have a shared entry. Traverse that live page without rewriting owner history.
            let previousSelection = nativeHistorySelections.insert(id)
            let previousMirror = mirroredBrowserLoads.insert(id)
            if view.go(to: target) != nil { return true }
            if previousSelection.inserted { nativeHistorySelections.remove(id) }
            if previousMirror.inserted { mirroredBrowserLoads.remove(id) }
            return false
        }
        guard let index = browserTabs.firstIndex(where: { $0.id == id }), let history = browserTabs[index].history else { return false }
        let target = item.entryId.flatMap { selected in history.entries.firstIndex { $0.id == selected } } ?? (item.entryId == nil ? item.index : -1)
        guard history.entries.indices.contains(target), target != history.index, history.entries[target].url == item.url.absoluteString else { return false }
        nativeHistorySelections.remove(id)
        mirroredBrowserLoads.remove(id)
        explicitBrowserNavigations.remove(id)
        let item = BrowserHistoryItem(index: target, url: item.url, title: item.title, entryId: history.entries[target].id)
        queueBrowserOperation(browserTabs[index], action: "browser-traverse", entry: history.entries[item.index])
        var selected = browserTabs[index]
        selected.history?.currentEntryId = history.entries[item.index].id
        selected.history?.index = item.index
        beginLiveBrowserLoad(id)
        serverRedirectedBrowsers.remove(id); originalBrowserLoads[id] = item.url.absoluteString
        historyNavigation[id] = item.index
        activeHistoryTraversals[id] = history.entries[target].id
        pendingBrowserLoads[id] = item.url.absoluteString
        selected.url = item.url.absoluteString
        browserTabs[index] = selected
        if let view = browserViews[id] {
            let backwards = item.index < history.index, distance = abs(item.index - history.index)
            let candidates = backwards ? Array(view.backForwardList.backList.reversed()) : view.backForwardList.forwardList
            let expected = (1...distance).map { history.entries[history.index + (backwards ? -$0 : $0)].url }
            // Repeated URLs can represent different page instances. Use the selected
            // distance only when the entire native path matches the saved path.
            let native = distance > 0 && candidates.count >= distance && Array(candidates.prefix(distance)).map({ $0.url.absoluteString }) == expected ? candidates[distance - 1] : nil
            if let native { view.go(to: native) } else { view.load(URLRequest(url: item.url)) }
        } else { reload(id) }
        return true
    }
    private var activeHistoryTraversals: [String: String] = [:]
    func prepareBrowserHistoryNavigation(_ url: URL, in id: String) {
        // App traversals set historyNavigation first. Script back/forward from a
        // passive mirror stays local until trusted interaction releases that guard.
        guard historyNavigation[id] == nil, !mirroredBrowserLoads.contains(id) else { return }
        nativeTraversals[id] = Date()
        guard let tab = browserTabs.first(where: { $0.id == id }), let history = tab.history,
              history.entries.indices.contains(history.index), history.entries[history.index].url != url.absoluteString else { return }
        let candidates = history.entries.indices.filter { history.entries[$0].url == url.absoluteString }
        if let selected = candidates.min(by: { abs($0 - history.index) < abs($1 - history.index) }) { historyNavigation[id] = selected; mirroredBrowserLoads.remove(id) }
    }
    private var nativeTraversals: [String: Date] = [:]
    /// Whether WebKit's swipe already moved this tab, so the backup swipe must not move it again.
    func nativeTraversal(_ id: String, since date: Date) -> Bool { (nativeTraversals[id] ?? .distantPast) >= date }
    /// Keep an image of the page being left, keyed by its saved history entry, so an edge
    /// swipe back or forward shows that page under the sliding one (Safari's page image).
    private func rememberLeavingPage(_ id: String, toward url: URL) {
        guard !isIncognito(id) else { return }
        guard NativeDesignPreview.enabled, let view = browserViews[id], view.window != nil, view.bounds.width > 20, view.url?.absoluteString != url.absoluteString,
              let history = browserTabs.first(where: { $0.id == id })?.history, history.entries.indices.contains(history.index) else { return }
        let key = "page:" + history.entries[history.index].id
        let configuration = WKSnapshotConfiguration(); configuration.afterScreenUpdates = false; configuration.snapshotWidth = NSNumber(value: min(480, Double(view.bounds.width)))
        view.takeSnapshot(with: configuration) { image, _ in if let image { Task { @MainActor in NativeScreenMemory.store(key, image) } } }
    }
    /// The remembered image of the adjacent saved page, if any.
    func adjacentPageImage(_ id: String, back: Bool) -> UIImage? {
        guard !isIncognito(id) else { return nil }
        guard let history = browserTabs.first(where: { $0.id == id })?.history else { return nil }
        let index = history.index + (back ? -1 : 1)
        return history.entries.indices.contains(index) ? NativeScreenMemory.image("page:" + history.entries[index].id) : nil
    }
    private var serverRedirectedBrowsers = Set<String>()
    private var originalBrowserLoads: [String: String] = [:]
    func prepareBrowserLoad(_ url: URL, in id: String) {
        rememberLeavingPage(id, toward: url)
        // Navigation type alone is not evidence of trusted input: a script can
        // activate a link/form too. Only the isolated-world interaction callback
        // (or explicit app navigation) releases a mirror.
        if activeHistoryTraversals[id] == nil { pendingBrowserLoads[id] = url.absoluteString }
        if originalBrowserLoads[id] == nil { originalBrowserLoads[id] = url.absoluteString }
    }
    func markBrowserRedirect(_ id: String, url: URL? = nil) {
        if activeHistoryTraversals[id] != nil {
            serverRedirectedBrowsers.insert(id)
            return
        }
        if mirroredBrowserLoads.contains(id), !explicitBrowserNavigations.contains(id) {
            if let url { completeBrowserNavigation(url, title: "", in: id) }
            return
        }
        if let requested = originalBrowserLoads[id], let original = Self.historyURL(requested), browserTabs.first(where: { $0.id == id })?.history?.entries.last?.url != requested {
            completeBrowserNavigation(original, title: "Originally requested page", in: id)
        }
        serverRedirectedBrowsers.insert(id)
        if let url { completeBrowserNavigation(url, title: "", in: id) }
    }
    @discardableResult private func queueBrowserOperation(_ tab: BrowserDescriptor, action: String, entry: BrowserHistoryEntry?) -> Bool {
        guard !tab.incognito, !applyingContent, let entry, Self.historyURL(entry.url) != nil else { return false }
        let scope = syncScope(tab)
        let operationID = UUID().uuidString
        var fields: [String: JSON] = ["visitedAt": .string(ISO8601DateFormatter().string(from: Date())), "eventId": .string(operationID), "profileId": .string(tab.profileId), "sourceHostId": .string(contentHosts[scope] ?? tab.ownerHostId ?? ""), "action": .string(action), "tabId": .string(tab.contentTabId ?? tab.id), "operationId": .string(operationID), "baseRevision": .number(Double(tab.history?.revision ?? 0)), "entryId": .string(entry.id), "url": .string(entry.url), "title": .string(entry.title)]
        if let requested = entry.requestedURL, Self.historyURL(requested) != nil { fields["requestedURL"] = .string(requested) }
        let operation: JSON = .object(fields)
        browserOperations[tab.id] = operation
        // The transport binding is transient (absent after restart/background).
        // Persist ordered navigation intent before a binding is available again.
        let queued = tab.scope != "main" && (contentSync[scope] != nil || contentHosts[scope] != nil || tab.ownerHostId != nil)
        if queued {
            contentPending[scope, default: []].append(operation); saveDocumentTabs()
            Task { await flushContentTabs(scope) }
        }
        if action != "browser-redirect" { queueHistoryVisit(tab, operation: operation) }
        return queued
    }
    func failBrowserNavigation(_ id: String, currentURL: URL?) {
        beginLiveBrowserLoad(id)
        if activeHistoryTraversals.removeValue(forKey: id) != nil, browserViews[id] != nil { mirroredBrowserLoads.insert(id) }
        serverRedirectedBrowsers.remove(id); originalBrowserLoads.removeValue(forKey: id)
        pendingBrowserLoads.removeValue(forKey: id); historyNavigation.removeValue(forKey: id)
        // Engine failures and authentication overlays are local lifecycle states.
        // Keep the last accepted logical destination and all forward entries.
        // A failed mirrored load remains local until the user deliberately navigates.
        if explicitBrowserNavigations.remove(id) != nil, let index = browserTabs.firstIndex(where: { $0.id == id }), let history = browserTabs[index].history, history.entries.indices.contains(history.index) { let priorApplying = applyingContent; applyingContent = true; browserTabs[index].url = history.entries[history.index].url; applyingContent = priorApplying }
    }
    /// Trusted interaction releases ownership of the mirrored page immediately,
    /// including an SPA route change long after the tap. Passive redirects never do.
    func browserDidReceiveTrustedInteraction(_ id: String) {
        pendingBrowserPositions[id] = nil
        if !nativeHistorySelections.contains(id) { mirroredBrowserLoads.remove(id) }
    }
    func completeBrowserNavigation(_ url: URL, title: String, in id: String, nativePosition: Int? = nil, sameDocumentObservation: Bool = false) {
        if applyingContent {
            // WebKit KVO can fire synchronously during an owner-driven load.
            // Re-observe the current page after adoption instead of appending an
            // entry whose owner operation is forbidden inside that transaction.
            Task { @MainActor [weak self] in
                guard let self, let view = self.browserViews[id], view.url == url else { return }
                self.completeBrowserNavigation(url, title: view.title ?? title, in: id, nativePosition: view.backForwardList.backList.count, sameDocumentObservation: sameDocumentObservation)
            }
            return
        }
        guard let index = browserTabs.firstIndex(where: { $0.id == id }) else { return }
        if let target = activeHistoryTraversals[id], let selected = browserTabs[index].history?.currentEntryId, target == selected {
            // A completed swipe already chose the durable entry. An outgoing
            // WebKit observation cannot branch it, and redirects stay local.
            if browserTabs[index].url != url.absoluteString {
                guard !sameDocumentObservation, serverRedirectedBrowsers.contains(id) else { return }
                mirroredBrowserLoads.insert(id)
            } else { mirroredBrowserLoads.remove(id) }
            activeHistoryTraversals[id] = nil
        }
        if Self.historyURL(url.absoluteString) == nil {
            if let requested = originalBrowserLoads[id], let original = Self.historyURL(requested) {
                completeBrowserNavigation(original, title: "Originally requested page", in: id, nativePosition: nativePosition)
                var state = browserNavigation[id] ?? BrowserNavigationState(); state.url = url.absoluteString; state.title = title; state.isLoading = false; browserNavigation[id] = state
            }
            return
        }
        let serverRedirect = serverRedirectedBrowsers.remove(id) != nil
        let requestedURL = originalBrowserLoads.removeValue(forKey: id)
        pendingBrowserLoads.removeValue(forKey: id)
        let prior = browserTabs[index]
        let explicit = explicitBrowserNavigations.remove(id) != nil
        if explicit { mirroredBrowserLoads.remove(id) }
        let mirrored = mirroredBrowserLoads.contains(id) && !explicit
        if mirrored {
            if let nativePosition { nativeHistoryPosition[id] = nativePosition }
            historyNavigation[id] = nil
            publishBrowserNavigation(id, url: url.absoluteString, title: title, isLoading: false)
            return
        }
        var tab = prior
        tab.url = url.absoluteString; tab.title = tab.customTitle ?? title
        var history = tab.history ?? BrowserTabHistory(entries: [], index: 0)
        if let selected = historyNavigation.removeValue(forKey: id), history.entries.indices.contains(selected) { history.index = selected }
        else if sameDocumentObservation, let position = nativePosition, let previous = nativeHistoryPosition[id] {
            let selected = history.index + position - previous
            if history.entries.indices.contains(selected), history.entries[selected].url == url.absoluteString { history.index = selected }
        }
        if let nativePosition { nativeHistoryPosition[id] = nativePosition }
        if !history.entries.indices.contains(history.index) || history.entries[history.index].url != url.absoluteString {
            history.entries = Array(history.entries.prefix(history.index + 1))
            history.entries.append(BrowserHistoryEntry(url: url.absoluteString, title: tab.title, requestedURL: serverRedirect && requestedURL != url.absoluteString ? requestedURL : nil)); history.index = history.entries.count - 1
        } else { history.entries[history.index].title = tab.title }
        tab.history = Self.safeBrowserHistory(history)
        if !mirrored && (explicit || prior.url != url.absoluteString || prior.history?.index != tab.history?.index) {
            let traversed = prior.history?.entries.contains(where: { $0.id == tab.history?.currentEntryId }) == true && prior.history?.currentEntryId != tab.history?.currentEntryId
            queueBrowserOperation(prior, action: traversed ? "browser-traverse" : "browser-navigate", entry: tab.history?.entries[tab.history?.index ?? 0])
        }
        if tab != browserTabs[index] { browserTabs[index] = tab }
        publishBrowserNavigation(id, url: url.absoluteString, title: title, isLoading: false)
    }
    private func publishBrowserNavigation(_ id: String, url: String, title: String, isLoading: Bool) {
        let state = BrowserNavigationState(url: url, title: title, canGoBack: hasBrowserHistory(id, back: true), canGoForward: hasBrowserHistory(id, back: false), isLoading: isLoading)
        if browserNavigation[id] != state { browserNavigation[id] = state }
    }
    static func decodeBrowserHistory(_ json: JSON) -> BrowserTabHistory? {
        guard let data = try? JSONEncoder().encode(json), let value = try? JSONDecoder().decode(BrowserTabHistory.self, from: data) else { return nil }
        return safeBrowserHistory(value)
    }
    nonisolated static func safeBrowserHistory(_ value: BrowserTabHistory?) -> BrowserTabHistory? {
        guard let value, value.entries.indices.contains(value.index), historyURL(value.entries[value.index].url) != nil else { return nil }
        var entries: [BrowserHistoryEntry] = []; var selected = 0
        for i in value.entries.indices {
            guard let url = historyURL(value.entries[i].url) else { continue }
            if i == value.index { selected = entries.count }
            entries.append(BrowserHistoryEntry(id: value.entries[i].id, url: url.absoluteString, title: String(value.entries[i].title.prefix(200)), requestedURL: value.entries[i].requestedURL.flatMap { historyURL($0)?.absoluteString }))
        }
        let result = BrowserTabHistory(entries: entries, index: selected, currentEntryId: entries[selected].id, revision: value.revision)
        return result
    }
    func refreshBrowser(_ id: String) {
        let saved = browserSavedPages[id] != nil; beginLiveBrowserLoad(id)
        if let view = browserViews[id] { if saved, let address = browserTabs.first(where: { $0.id == id })?.url, let url = URL(string: address) { view.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData)) } else { view.reload() } } else { reload(id) }
    }
    func stopBrowser(_ id: String) { if let view = browserViews[id] { failBrowserNavigation(id, currentURL: view.url); view.stopLoading() } }
    func renameBrowser(_ id: String, title: String) { guard let index = browserTabs.firstIndex(where: { $0.id == id }) else { return }; var tab = browserTabs[index]; tab.title = String(title.prefix(200)); tab.customTitle = tab.title; browserTabs[index] = tab }
    func closeIncognitoBrowsers() { for tab in browserTabs.filter(\.incognito) { close(tab.id) } }
    func close(_ id: String) {
        guard let tab = browserTabs.first(where: { $0.id == id }) else { return }
        let neighbor = selected(in: tab.scope) == id ? NativeContentTabProjection.successor(afterClosing: id, in: tabs(in: tab.scope).filter { !$0.hidden }.map(\.id)) : nil
        if chatSelectedChildren[tab.scope] == id {
            let order = orderedChatChildren(in: tab.scope, documentIDs: documents(in: tab.scope).map(\.id))
            selectChatChild(NativeContentTabProjection.successor(afterClosing: id, in: order) ?? "chat", for: tab.scope)
        }
        if !tab.incognito {
            let scope = tab.scope == "team" ? "team:" + (tab.ownerHostId ?? currentTeamOwner ?? "") : tab.scope == "main" ? "main:" + (tab.ownerHostId ?? "") : tab.scope
            recordContentClose(tab.contentTabId ?? id, scope: scope)
            NativeThumbnailCache.remove(thumbnailKey(tab))
        }
        unload(id, force: true)
        if tab.incognito {
            browserClipboard.close(id)
            if !browserTabs.contains(where: { $0.id != id && $0.incognito && $0.privateStoreKey == tab.privateStoreKey }) {
                let store = profileStores.removeValue(forKey: tab.privateStoreKey)
                store?.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) { }
            }
        }
        previewCaptureTasks.removeValue(forKey: id)?.cancel(); browserArchiveTasks.removeValue(forKey: id)?.cancel()
        unloadedBrowsers.remove(id); browserTouched.removeValue(forKey: id); browserTabs.removeAll { $0.id == id }
        lastBrowserPreview[id] = nil; pendingBrowserPreviews[id] = nil; browserFavicons[id] = nil; faviconAttempts[id] = nil; browserOperations[id] = nil; originalBrowserLoads[id] = nil; explicitBrowserNavigations.remove(id); serverRedirectedBrowsers.remove(id); nativeTraversals[id] = nil; insertionOrigins[id] = nil
        for scope in chatChildOrder.keys { chatChildOrder[scope]?.removeAll { $0 == id } }
        if selected(in: tab.scope) == id {
            if tab.scope == "main" { selectedMainBrowser = neighbor }
            else if tab.scope == "team" {
                selectedBrowser = neighbor
                if let host = currentTeamOwner { scopedSelection["team:" + host] = neighbor }
            } else { scopedSelection[tab.scope] = neighbor }
            saveBrowsers()
        }
    }
    func unload(_ id: String, force: Bool = false) {
        guard force || browserTabs.first(where: { $0.id == id })?.persist != true else { error = "Turn off Persist before unloading this tab."; return }
        captureBrowserReadingPosition(id)
        beginLiveBrowserLoad(id)
        browserPositionTasks.removeValue(forKey: id)?.cancel()
        pendingBrowserPositions[id] = nil
        historyNavigation.removeValue(forKey: id)
        activeHistoryTraversals.removeValue(forKey: id)
        nativeHistorySelections.remove(id)
        mirroredBrowserLoads.remove(id)
        pendingBrowserLoads.removeValue(forKey: id); nativeHistoryPosition.removeValue(forKey: id)
        browserObservations.removeValue(forKey: id)?.forEach { $0.invalidate() }
        browserObservationTasks.removeValue(forKey: id)?.cancel()
        browserNavigation.removeValue(forKey: id)
        if let view = browserViews.removeValue(forKey: id) { view.navigationDelegate = nil; view.uiDelegate = nil; view.stopLoading(); view.removeFromSuperview() }
        unloadedBrowsers.insert(id)
    }
    /// Release view residency on workspace close while retaining its saved navigation and descriptors.
    func releaseWorkspaceResources(host: String, workspace: String, projects: [String]) {
        let scopes = Set(["workspace:" + host + ":" + workspace] + projects.map { "project:" + host + ":" + $0 })
        let chats = Set(scopes.flatMap { scope in
            (workspaceContentDescriptors[scope] ?? []).compactMap { row in
                let chat = row["chatId"].string
                return row["type"].string == "chat" && !chat.isEmpty ? "chat:" + host + ":" + chat : nil
            }
        })
        let grouped = scopes.union(chats)
        for tab in browserTabs where grouped.contains(tab.scope) && !tab.persist && browserViews[tab.id] != nil { unload(tab.id) }
        documentContents = documentContents.filter { key, _ in !grouped.contains(where: { key.hasPrefix($0 + ":") }) }
    }
    func reload(_ id: String) { unloadedBrowsers.remove(id) }
    func unloadBrowsers() { for id in Array(browserViews.keys) { unload(id, force: true) } }
    /// DEBUG simulator fixtures load their local pages in project tabs instead of the design-preview placeholder.
    static var fixtureLocalBrowsing: Bool {
        #if DEBUG && targetEnvironment(simulator)
        return ProcessInfo.processInfo.arguments.contains("--fixture-local-browsing")
        #else
        return false
        #endif
    }
    func isBrowserLoaded(_ id: String) -> Bool { browserViews[id] != nil }
    func displayedBrowserAddress(_ tab: BrowserDescriptor) -> String {
        // The owner controls membership and logical navigation. Its mirrored
        // login/redirect page can differ locally: the address must describe the
        // actual loaded page without publishing private URLs back to the owner.
        if activeHistoryTraversals[tab.id] != nil || explicitBrowserNavigations.contains(tab.id) { return tab.url ?? "" }
        if isBrowserLoaded(tab.id), browserSavedPages[tab.id] == nil,
           let actual = browserNavigation[tab.id]?.url, !actual.isEmpty { return actual }
        return tab.url ?? ""
    }
    func isCurrentBrowserView(_ view: WKWebView, id: String) -> Bool { browserViews[id] === view }
    func webView(_ tab: BrowserDescriptor, allowLocalNavigation: Bool = false) -> WKWebView {
        if let view = browserViews[tab.id] { return view }
        let configuration = WKWebViewConfiguration()
        if !allowLocalNavigation, !Self.fixtureLocalBrowsing, let address = tab.url, let url = URL(string: address), ["localhost", "127.0.0.1", "::1"].contains(url.host ?? ""), contentSync[tab.scope]?.remote.state["capabilities"].array.contains(.string("chat.previews.v1")) == true {
            configuration.websiteDataStore = .nonPersistent()
            let placeholder = WKWebView(frame: .zero, configuration: configuration)
            let owner = (contentSync[tab.scope]?.remote.displayName ?? "the connected computer").replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;")
            placeholder.loadHTMLString("<p>This design runs on \(owner). Open its shared Design preview tab. Enable View chat documents on \(owner) if the preview is unavailable.</p>", baseURL: nil)
            return placeholder
        }
        guard profileAvailable(tab.profileId) else { configuration.websiteDataStore = .nonPersistent(); return WKWebView(frame: .zero, configuration: configuration) }
        let storeKey = tab.incognito ? tab.privateStoreKey : account + ":" + tab.profileId
        if profileStores[storeKey] == nil { profileStores[storeKey] = tab.incognito ? .nonPersistent() : tab.profileId == "default" ? .default() : WKWebsiteDataStore(forIdentifier: Self.persistentProfileStoreID(account: account, id: tab.profileId)) }
        configuration.websiteDataStore = profileStores[storeKey]!
        // Safari-like media policy. Without inline playback, iPhone WebKit plays any
        // autoplaying video fullscreen, so page ads took over the screen. Sound needs a
        // tap; "Block video autoplay" requires a tap for all media; windows need a tap.
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = .audio
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
        let view = NativeLinkWebView(frame: .zero, configuration: configuration)
        view.pageNavigation = NativeBrowserPageNavigation(shared: self, id: tab.id)
        view.navigationDelegate = view.pageNavigation
        view.trustedInteraction = { [weak self, weak view] in
            guard let self, let view, self.isCurrentBrowserView(view, id: tab.id) else { return }
            self.browserDidReceiveTrustedInteraction(tab.id)
        }
        installVideoPolicy(view)
        // Proteus owns the full content-relative edge gesture. Native gesture
        // recognition has different thresholds and must not race that handler.
        // goBrowserHistory still reuses matching native page instances via go(to:).
        view.allowsBackForwardNavigationGestures = false; view.isFindInteractionEnabled = true
        browserViews[tab.id] = view
        browserTouched[tab.id] = Date()
        scheduleBrowserPrune()
        let id = tab.id
        browserObservations[id] = [observeBrowser(view, id: id, keyPath: \.canGoBack), observeBrowser(view, id: id, keyPath: \.canGoForward), observeBrowser(view, id: id, keyPath: \.isLoading), observeBrowser(view, id: id, keyPath: \.url), observeBrowser(view, id: id, keyPath: \.title), observeBrowserPosition(view, id: id), view.scrollView.observe(\.contentSize, options: [.new]) { [weak self] _, _ in
            // Layout changes on scrolling and advertising pages are frequent. Only
            // attempt a position restore while there is a saved position to apply.
            MainActor.assumeIsolated {
                guard let self, self.pendingBrowserPositions[id] != nil else { return }
                self.restoreBrowserReadingPosition(id)
            }
        }]
        if tab.readingPosition?.url == tab.url { pendingBrowserPositions[tab.id] = Date().addingTimeInterval(8) }
        applyPageScale(tab, to: view)
        if let text = tab.url, let url = URL(string: text) {
            pendingBrowserLoads[tab.id] = url.absoluteString
            if explicitBrowserNavigations.contains(tab.id) { view.load(URLRequest(url: url)) }
            else { mirroredBrowserLoads.insert(tab.id); restoreBrowserPage(tab, view: view, url: url) }
        }
        return view
    }
    private var browserObservationTasks: [String: Task<Void, Never>] = [:]
    private func observeBrowser<Value>(_ view: WKWebView, id: String, keyPath: KeyPath<WKWebView, Value>) -> NSKeyValueObservation {
        view.observe(keyPath, options: [.new]) { [weak self, weak view] _, _ in
            MainActor.assumeIsolated {
                guard let self, let view, self.browserViews[id] === view, self.browserObservationTasks[id] == nil else { return }
                self.browserObservationTasks[id] = Task { @MainActor [weak self, weak view] in
                    guard let self, !Task.isCancelled else { return }
                    self.browserObservationTasks[id] = nil
                    guard let view, self.browserViews[id] === view else { return }
                    self.refreshObservedBrowser(view, id: id)
                }
            }
        }
    }
    private func refreshObservedBrowser(_ view: WKWebView, id: String) {
        guard let index = browserTabs.firstIndex(where: { $0.id == id }) else { return }
        // The URL, title, loading and navigation KVO notifications describe one page.
        // Read them once per update burst and retain same-document history.
        if !view.isLoading, let url = view.url, (pendingBrowserLoads[id] == url.absoluteString || pendingBrowserLoads[id] == nil && browserNavigation[id]?.url != url.absoluteString) {
            completeBrowserNavigation(url, title: view.title ?? url.host ?? "Browser", in: id, nativePosition: view.backForwardList.backList.count, sameDocumentObservation: true)
        }
        let url = view.url?.absoluteString ?? "", title = view.title ?? ""
        publishBrowserNavigation(id, url: url, title: title, isLoading: view.isLoading)
        // A late observation can describe the outgoing page while a traversal begins.
        guard !view.isLoading, url == browserTabs[index].url, !title.isEmpty else { return }
        var tab = browserTabs[index]
        tab.title = tab.customTitle ?? title
        if !mirroredBrowserLoads.contains(id), let current = tab.history?.index, tab.history?.entries.indices.contains(current) == true { tab.history?.entries[current].title = tab.title }
        if tab != browserTabs[index] { browserTabs[index] = tab }
    }
}
