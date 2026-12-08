import XCTest
import Observation
import Combine
import UIKit
@testable import Proteus

final class NativeProjectionTests: XCTestCase {
    func testDeepSeekPricingExpiryAndMixedCostLabel() throws {
        let expiry = try XCTUnwrap(ProviderAllowance.date("2026-11-30T23:30:00Z"))
        let rates: JSON = .object(["inputHit": .number(0.01), "inputMiss": .number(0.1), "output": .number(0.25)])
        let pricing: JSON = .object(["period": .string("off-peak"), "validUntil": .string("2026-11-30T23:30:00Z"), "peak": rates, "offPeak": rates])
        XCTAssertTrue(NativeDeepSeekBilling.pricing(pricing, now: expiry.addingTimeInterval(-1)).hasPrefix("Off-peak ·"))
        XCTAssertTrue(NativeDeepSeekBilling.pricing(pricing, now: expiry).hasPrefix("Pricing period unknown."))
        let periods: JSON = .array([
            .object(["from": .string("2026-11-30T23:25:00Z"), "until": .string("2026-11-30T23:30:00Z"), "period": .string("off-peak")]),
            .object(["from": .string("2026-11-30T23:30:00Z"), "until": .string("2026-11-30T23:35:00Z"), "period": .string("peak")]),
        ])
        let projected = JSON.object(pricing.object.merging(["periods": periods]) { _, new in new })
        let before = expiry.addingTimeInterval(-1), end = expiry.addingTimeInterval(300)
        XCTAssertEqual(NativeDeepSeekBilling.timelineDates(projected, now: before), [before, expiry, end])
        XCTAssertTrue(NativeDeepSeekBilling.pricing(projected, now: expiry).hasPrefix("Peak ·"))
        XCTAssertTrue(NativeDeepSeekBilling.pricing(projected, now: end).hasPrefix("Pricing period unknown."))
        let cost: JSON = .object(["usd": .number(0.03), "requests": .number(3), "reportedRequests": .number(1), "estimatedRequests": .number(1)])
        XCTAssertTrue(NativeDeepSeekBilling.cost(cost, status: "completed").hasSuffix("USD · includes estimates · partial"))
        XCTAssertEqual(NativeDeepSeekBilling.cost(.object(["requests": .number(1)]), status: "running"), "Awaiting cost data")
    }

    @MainActor func testUnchangedProjectReadSkipsPublicationAndRepairsLocalProjectionChanges() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let key = RemoteCrypto.random()
        let shared = SharedAppStore(cacheWriter: NativeSharedCacheWriter(), cacheRoot: root, cacheKey: { key })
        defer { _ = shared.flushCachedState(); try? FileManager.default.removeItem(at: root) }
        let scope = "project:10000000-0000-4000-8000-000000000001:membership"
        let entries: [JSON] = ["first", "current", "forward"].map { value in
            .object(["id": .string(value), "url": .string("https://example.test/" + value), "title": .string(value)])
        }
        let history: JSON = .object(["entries": .array(entries), "index": .number(1), "revision": .number(3), "currentEntryId": .string("current")])
        let browser: JSON = .object(["id": .string("owner-browser"), "type": .string("browser"), "title": .string("current"),
                                     "url": entries[1]["url"], "profileId": .string("default"), "history": history])
        let response: JSON = .object(["revision": .number(9), "tabs": .array([browser])])
        shared.applyContentTabs(response, scope: scope)
        let tabID = try XCTUnwrap(shared.tabs(in: scope).first?.id)
        let otherScope = "project:10000000-0000-4000-8000-000000000001:sibling"
        shared.applyContentTabs(response, scope: otherScope)
        var publications = 0
        let subscription = shared.$workspaceContentDescriptors.dropFirst().sink { _ in publications += 1 }
        defer { subscription.cancel() }

        shared.applyContentTabs(response, scope: scope)
        shared.applyContentTabs(response, scope: otherScope)
        XCTAssertEqual(publications, 0, "Wire defaults must not make an unchanged owner read publish the project again")
        shared.browserTabs.removeAll { $0.id == tabID }
        shared.applyContentTabs(response, scope: scope)
        let restored = try XCTUnwrap(shared.tabs(in: scope).first)
        XCTAssertEqual(restored.id, tabID)
        XCTAssertEqual(restored.history?.entries.map(\.id), ["first", "current", "forward"])
        XCTAssertEqual(restored.history?.index, 1)

        var named = browser.object; named["customTitle"] = .string("Renamed by owner")
        shared.applyContentTabs(.object(["revision": .number(9), "tabs": .array([.object(named)])]), scope: scope)
        XCTAssertEqual(shared.tabs(in: scope).first?.id, tabID)
        XCTAssertEqual(shared.tabs(in: scope).first?.title, "Renamed by owner")
    }

    @MainActor func testOverviewZoomStartsAtTheVisibleViewportAndEndsAtTheCard() {
        let image = UIImage()
        let viewport = CGRect(x: 251, y: 121, width: 781, height: 1064)
        let overlay = CGRect(x: 0, y: 32, width: 1032, height: 1153)
        let card = CGRect(x: 339, y: 211, width: 302, height: 225)
        let snapshot = NativeOverviewSnapshot(id: "browser:test", image: image, frame: viewport)
        let start = snapshot.frame(at: 0, in: overlay, toward: card)
        XCTAssertEqual(start, CGRect(x: 251, y: 89, width: 781, height: 1064))
        XCTAssertEqual(snapshot.frame(at: 0.5, in: overlay, toward: card), CGRect(x: 295, y: 150, width: 541.5, height: 644.5))
        XCTAssertEqual(snapshot.frame(at: 1, in: overlay, toward: card), card)
        XCTAssertEqual(snapshot.frame(at: -0.05, in: overlay, toward: card), start)
        XCTAssertEqual(snapshot.frame(at: 1.05, in: overlay, toward: card), card)
    }

    func testRootResourceRestorationRetainsPlacementAndSeparatesOwnersAndAccounts() throws {
        let reminder = NativeContentTab(id: "reminder", title: "Reminder", kind: "reminder", hostID: nil, resource: .object(["accountID": .string("account-a")]))
        let message = NativeContentTab(id: "im", title: "Instant Messages", kind: "instant-message", hostID: nil, resource: .object(["accountID": .string("account-a")]))
        let scratch = NativeContentTab(id: "scratch", title: "Scratch", kind: "scratch", hostID: "owner", resource: .object(["hostID": .string("owner"), "scratchID": .string("note")]))
        let files = NativeContentTab(id: "files", title: "Files", kind: "files", hostID: "missing", resource: .object(["hostID": .string("missing")]))
        let rows = try JSONDecoder().decode([NativeContentTab].self, from: JSONEncoder().encode([reminder,message,scratch,files]))
        XCTAssertEqual(rows,[reminder,message,scratch,files])
        XCTAssertEqual(NativeContentTabProjection.restored(rows, browserIDs: [], hosts: ["owner"], account: "account-a"), [reminder,message,scratch])
        XCTAssertEqual(NativeContentTabProjection.restored(rows, browserIDs: [], hosts: ["owner"], account: "account-b"), [scratch])
    }
    @MainActor func testFeatureOverviewKeepsGroupsAndNeverReusesPrivatePreviews() {
        let chrome = NativePhoneChrome(); chrome.cacheNamespace = "synthetic-feature-test:" + UUID().uuidString
        defer { chrome.reset() }
        let image = UIGraphicsImageRenderer(size: CGSize(width: 16, height: 16)).image { _ in UIColor.green.setFill(); UIBezierPath(rect: CGRect(x: 0, y: 0, width: 16, height: 16)).fill() }
        let scratch = NativePhoneTab(id: "resource:scratch", title: "Scratch", symbol: "note.text", detail: "", section: "Scratchpad", sectionID: "feature:scratchpad", preview: image, select: {})
        let reminder = NativePhoneTab(id: "resource:reminder", title: "Reminder", symbol: "checklist", detail: "", section: "Reminders", sectionID: "feature:reminders", preview: image, select: {})
        chrome.replaceFeatureTabs("feature:scratchpad", items: [scratch], current: scratch.id)
        chrome.replaceFeatureTabs("feature:reminders", items: [reminder], current: reminder.id)
        XCTAssertEqual(chrome.featureOverviewItems(for: "scratchpad").map(\.id), [scratch.id])
        XCTAssertEqual(chrome.featureOverviewItems(for: "reminders").map(\.id), [reminder.id])
        XCTAssertNotNil(chrome.featureOverviewItems(for: "scratchpad").first?.preview)
        var privateTab = scratch; privateTab.symbol = "eye.slash"
        chrome.replaceFeatureTabs("feature:scratchpad", items: [privateTab], current: privateTab.id)
        XCTAssertNil(chrome.featureOverviewItems(for: "scratchpad").first { $0.id == privateTab.id }?.preview)
        XCTAssertFalse(chrome.visited.contains { $0.id == privateTab.id })
        XCTAssertEqual(chrome.currentID, "")
        chrome.removeFeatureTabs("feature:scratchpad")
        XCTAssertTrue(chrome.featureOverviewItems(for: "scratchpad").isEmpty)
        XCTAssertEqual(chrome.featureOverviewItems(for: "reminders").map(\.id), [reminder.id])
    }
    func testRepeatedTabJournalWritesRetainDurabilityWithoutRewritingHistory() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let url = root.appendingPathComponent("document-tabs.enc")
        let key = RemoteCrypto.random(), slots = NativeTabCacheSlots()
        var journal = ["legacyContentReview": JSON.string(String(repeating: "r", count: 1_000_000)), "selected": .string("first")]
        var journalWrites = 0, fieldWrites = 0, bytes = 0
        func save(_ revision: Int = 1) throws {
            try slots.persist(journal: journal, snapshots: ["project": .number(Double(revision))], revision: revision, at: url, key: key) { data, target in
                if target == url { journalWrites += 1; bytes += data.count }
                if target.lastPathComponent.hasPrefix("document-tab-field-") { fieldWrites += 1 }
                try NativeSharedCacheWriter.writeFile(data, target)
            }
        }
        try save()
        let original = try Data(contentsOf: url)
        for _ in 0..<12 { try save() }
        print("NOV27_TAB_JOURNAL samples=13 writes=\(journalWrites) bytes=\(bytes)")
        XCTAssertEqual(journalWrites, 1)
        XCTAssertEqual(try Data(contentsOf: url) == original, true)
        journal["selected"] = .string("second")
        try save(); try save(2)
        let stored = try RemoteCrypto.open(String(contentsOf: url, encoding: .utf8), key: key, aad: "proteus-mobile-document-tabs-v1")
        let (restored, fields) = try NativeTabCacheSlots.loadJournal(stored, root: root, key: key)
        XCTAssertEqual(restored["legacyContentReview"], journal["legacyContentReview"])
        XCTAssertEqual(Set(fields.keys), ["legacyContentReview"])
        XCTAssertEqual(restored["selected"], .string("second"))
        XCTAssertEqual(fieldWrites, 1)
        XCTAssertLessThan(bytes, 4_096, "Edits and snapshot changes write the small journal without duplicating retained recovery data")
        XCTAssertEqual(try NativeTabCacheSlots.read(restored["ownerSnapshots"], root: root, key: key), ["project": .number(2)])
        XCTAssertEqual(journalWrites, 3)
    }

    func testJournalFailurePreservesPreviousLargeFieldsAndRejectsMissingData() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let url = root.appendingPathComponent("document-tabs.enc"), key = RemoteCrypto.random()
        let slots = NativeTabCacheSlots(), text = String(repeating: "x", count: 100_000)
        func save(_ value: String, fail: Bool = false) throws {
            try slots.persist(journal: ["contentRequests": .object(["scope": .string(value)])], snapshots: [:], revision: 1, at: url, key: key) { data, target in
                if fail && target == url { throw RemoteError(message: "fixture interruption") }
                try NativeSharedCacheWriter.writeFile(data, target)
            }
        }
        func restore() throws -> JSON {
            let record = try RemoteCrypto.open(String(contentsOf: url, encoding: .utf8), key: key, aad: "proteus-mobile-document-tabs-v1")
            return try NativeTabCacheSlots.loadJournal(record, root: root, key: key).document
        }
        try save(text); XCTAssertThrowsError(try save(text + "2", fail: true))
        XCTAssertEqual(try restore()["contentRequests"]["scope"].string == text, true)
        try save(text + "2")
        XCTAssertEqual(try restore()["contentRequests"]["scope"].string == text + "2", true)
        let files = try FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)
        let fieldFiles = files.filter { $0.lastPathComponent.hasPrefix("document-tab-field-") }
        XCTAssertEqual(fieldFiles.count, 1)
        try FileManager.default.removeItem(at: XCTUnwrap(fieldFiles.first))
        XCTAssertThrowsError(try restore())
    }

    @MainActor func testPollingKeepsCompleteHistoryOnlyForTheSameOwnerWindow() {
        let entries = (0..<5).map { JSON.object(["id": .string("e" + String($0)), "url": .string("https://example.test/" + String($0))]) }
        let common: [String: JSON] = ["revision": .number(7), "currentEntryId": .string("e2"), "index": .number(2)]
        func snapshot(_ history: [String: JSON], profile: String = "default", title: String = "Page") -> JSON {
            .object(["tabs": .array([.object(["id": .string("page"), "type": .string("browser"), "title": .string(title), "profileId": .string(profile), "url": entries[2]["url"], "history": .object(history)])])])
        }
        let full = common.merging(["entries": .array(entries)]) { _, new in new }
        let section = common.merging(["entries": .array(Array(entries[1...3])), "total": .number(5), "offset": .number(1)]) { _, new in new }
        XCTAssertEqual(SharedAppStore.retainingCompleteHistories(in: snapshot(section, title: "New"), from: snapshot(full)), snapshot(full, title: "New"))
        let other = snapshot(section, profile: "other")
        XCTAssertEqual(SharedAppStore.retainingCompleteHistories(in: other, from: snapshot(full)), other)
        for altered in [["revision": JSON.number(8)], ["currentEntryId": .string("e3")], ["offset": .number(0)], ["total": .number(6)]] {
            let fresh = snapshot(section.merging(altered) { _, new in new })
            XCTAssertEqual(SharedAppStore.retainingCompleteHistories(in: fresh, from: snapshot(full)), fresh)
        }
    }

    @MainActor func testCloseSelectsAdjacentVisibleTabInThisScope() {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let store = SharedAppStore(cacheRoot: root, cacheKey: { nil })
        let scope = "chat:" + UUID().uuidString + ":close"
        func browser(_ id: String, _ scope: String) -> BrowserDescriptor { BrowserDescriptor(id: id, title: id, url: nil, scope: scope) }
        var hidden = browser("hidden", scope)
        hidden.hidden = true
        store.browserTabs = [browser("left", scope), browser("active", scope), browser("other", "team"), hidden, browser("next", scope), browser("last", scope)]
        store.rememberDocument(NativeDocumentDescriptor(id: "doc", chatKey: scope, title: "Document", mediaType: "text/plain"), content: "")
        store.moveChatChild("doc", before: "next", in: scope, documentIDs: ["doc"])
        store.selectChatChild("active", for: scope)
        store.select("active", in: scope)
        store.close("active")
        XCTAssertEqual(store.selected(in: scope), "next")
        XCTAssertEqual(store.chatSelectedChildren[scope], "doc")
        store.close("last")
        XCTAssertEqual(store.selected(in: scope), "next")
        XCTAssertEqual(store.chatSelectedChildren[scope], "doc")
        store.closeDocument("doc", in: scope)
        XCTAssertEqual(store.chatSelectedChildren[scope], "next")
        store.close("next")
        XCTAssertEqual(store.selected(in: scope), "left")
        XCTAssertEqual(store.chatSelectedChildren[scope], "left")
        XCTAssertEqual(store.tabs(in: "team").map(\.id), ["other"])
        XCTAssertNil(NativeContentTabProjection.successor(afterClosing: "left", in: ["left"]))
    }

    func testBrowserMetadataDoesNotChangeShellMembership() {
        var tab = BrowserDescriptor(id: "page", title: "Before", url: "https://example.test/a", scope: "main")
        let membership = NativeBrowserMembership(tab)
        tab.title = "After"; tab.url = "https://example.test/b"; tab.hidden = true; tab.incognito = true
        tab.readingPosition = BrowserReadingPosition(url: tab.url!, x: 0, y: 450)
        tab.history = BrowserTabHistory(entries: [.init(url: tab.url!, title: tab.title)], index: 0)
        XCTAssertEqual(NativeBrowserMembership(tab), membership)
        tab.scope = "project"
        XCTAssertNotEqual(NativeBrowserMembership(tab), membership)
    }
    @MainActor func testBrowserMetadataSyncSkipsOwnerEquivalentChanges() {
        let owner: JSON = .object([
            "id": .string("tab"), "type": .string("browser"), "title": .string("Page"),
            "url": .string("https://example.test/owner"), "history": .object(["revision": .number(3)]),
            "openedAt": .string("2026-12-05T20:00:00.000Z"), "lastTouchedAt": .string("2026-12-05T20:15:00.000Z")
        ])
        var local = owner.object
        local["url"] = .string("https://example.test/local")
        local["history"] = nil
        local["hidden"] = .bool(false)
        local["persist"] = .bool(false)
        local["lastTouchedAt"] = .string("2026-12-05T20:15:30.000Z")
        func rebase(_ row: [String: JSON]) -> [JSON] {
            let operation: JSON = .object(["action": .string("open"), "updateOnly": .bool(true), "tab": .object(row)])
            return SharedAppStore.rebaseContentOperations([operation], snapshot: .object(["tabs": .array([owner])]))
        }
        XCTAssertTrue(rebase(local).isEmpty)
        local["hidden"] = .bool(true)
        local["lastTouchedAt"] = .string("2026-12-05T20:16:01.000Z")
        let update = rebase(local).first?["tab"]
        XCTAssertEqual(update?["hidden"], .bool(true))
        XCTAssertEqual(update?["persist"], JSON.null)
        XCTAssertEqual(update?["lastTouchedAt"], local["lastTouchedAt"])
        XCTAssertEqual(update?["url"], owner["url"])
        XCTAssertEqual(update?["history"], owner["history"])
    }
    func testMainBrowserReconciliationPreservesSlotsOriginsAndOtherResources() {
        let chat = NativeContentTab(id: "chat", title: "Draft", kind: "chat", hostID: "owner")
        let document = NativeContentTab(id: "document", title: "Notes", kind: "document", hostID: "owner", sourceChatID: "original", documentID: "file")
        let opened = [chat, NativeContentTab(id: "a", title: "A", kind: "browser", hostID: nil), document, NativeContentTab(id: "moved", title: "Moved", kind: "browser", hostID: nil)]
        let tabs = ["left", "a", "b", "c", "child", "orphan"].map { BrowserDescriptor(id: $0, title: $0, url: nil, scope: "main") } + [BrowserDescriptor(id: "moved", title: "Moved", url: nil, scope: "project")]
        var origins: [String: NativeContentTabProjection.Insertion] = [
            "left": .init(sourceID: "a", before: true), "b": .init(sourceID: "a", before: false),
            "c": .init(sourceID: "a", before: false), "child": .init(sourceID: "b", before: false), "orphan": .init(sourceID: "moved", before: false)
        ]
        let result = NativeContentTabProjection.mainBrowsers(tabs, opened: opened) { origins.removeValue(forKey: $0) }
        XCTAssertEqual(result.map(\.id), ["chat", "left", "a", "c", "b", "child", "document", "orphan"])
        XCTAssertEqual(result.first, chat); XCTAssertEqual(result[6], document)
        XCTAssertTrue(origins.isEmpty)
        XCTAssertEqual(NativeContentTabProjection.mainBrowsers(tabs, opened: result) { _ in XCTFail("Existing tabs must not consume new insertion intent"); return nil }, result)
    }
    @MainActor func testAdjacentBrowserOpenRebasesAgainstCurrentOwnerOrder() {
        let source: JSON = .object(["id": .string("source"), "type": .string("browser")])
        let inserted: JSON = .object(["id": .string("new"), "type": .string("browser")])
        let concurrent: JSON = .object(["id": .string("concurrent"), "type": .string("terminal")])
        let pending: JSON = .object(["action": .string("open"), "tab": inserted, "adjacentTo": source["id"], "insertBefore": .bool(true)])
        let ownerOrder = [concurrent, source]
        XCTAssertEqual(SharedAppStore.projectContentOperations([pending], onto: ownerOrder), [concurrent, inserted, source])
        let prepared = SharedAppStore.rebaseContentOperations([pending], snapshot: .object(["tabs": .array(ownerOrder)]))
        XCTAssertEqual(prepared.map { $0["action"].string }, ["open", "reorder"])
        XCTAssertEqual(prepared.first?["adjacentTo"], .null)
        XCTAssertEqual(SharedAppStore.projectContentOperations(prepared, onto: ownerOrder), [concurrent, inserted, source])
        let missingAnchor = SharedAppStore.rebaseContentOperations([pending], snapshot: .object(["tabs": .array([concurrent])]))
        XCTAssertEqual(missingAnchor.map { $0["action"].string }, ["open"])
    }
    @MainActor func testBulkBrowserRemovalPublishesOnlyChangedOverviewLists() {
        let chrome = NativePhoneChrome(), publications = NSMutableArray()
        let token = chrome.objectWillChange.sink { publications.add(1) }
        chrome.forgetBrowsers([]); chrome.forgetBrowsers(["absent"])
        XCTAssertEqual(publications.count, 0)
        let kept = NativePhoneTab(id: "chat:kept", title: "Chat", symbol: "bubble", detail: "", select: {})
        chrome.visited = [kept] + (0..<200).map { NativePhoneTab(id: "browser:tab-\($0)", title: "Page", symbol: "globe", detail: "", select: {}) }
        chrome.recent = chrome.visited
        chrome.interactedAt = ["browser:tab-1": Date(), "chat:kept": Date()]
        publications.removeAllObjects()
        chrome.forgetBrowsers(Set((0..<200).map { "tab-\($0)" }))
        XCTAssertEqual(publications.count, 2)
        XCTAssertEqual(chrome.visited.map(\.id), [kept.id]); XCTAssertEqual(chrome.recent.map(\.id), [kept.id])
        XCTAssertEqual(Set(chrome.interactedAt.keys), [kept.id])
        withExtendedLifetime(token) {}
    }
    func testLargeMainBrowserReconciliationMatchesPreviousBehavior() {
        let tabs = (0..<1000).map { BrowserDescriptor(id: "tab-\($0)", title: "Synthetic", url: nil, scope: $0.isMultiple(of: 7) ? "project" : "main") }
        let opened = (0..<900).map { NativeContentTab(id: "tab-\($0)", title: "Synthetic", kind: "browser", hostID: nil) }
        let start = ProcessInfo.processInfo.systemUptime
        var reference = opened
        for tab in tabs where tab.scope == "main" && !reference.contains(where: { $0.id == tab.id }) { reference.append(NativeContentTab(id: tab.id, title: tab.title, kind: "browser", hostID: nil)) }
        reference.removeAll { item in item.kind == "browser" && !tabs.contains(where: { $0.id == item.id && $0.scope == "main" }) }
        let referenceMS = (ProcessInfo.processInfo.systemUptime - start) * 1000
        let optimizedStart = ProcessInfo.processInfo.systemUptime
        let result = NativeContentTabProjection.mainBrowsers(tabs, opened: opened) { _ in nil }
        let optimizedMS = (ProcessInfo.processInfo.systemUptime - optimizedStart) * 1000
        XCTAssertEqual(result, reference)
        print("NOV11_MAIN_TAB_RECONCILIATION tabs=1000 reference_ms=\(referenceMS) indexed_ms=\(optimizedMS)")
    }
    @MainActor func testSidebarIgnoresProgressAndTextButKeepsLiveActivityAndMembership() {
        let remote = RemoteStore(connection: nil, legacyCredentials: false)
        var run: [String: JSON] = ["id": .string("a"), "title": .string("Chat"), "lastActivityAt": .string("2026-11-03T01:00:00Z"), "projectId": .string("one")]
        remote.updateState(.object(["runs": .array([.object(run)])]))
        let invalidation = ProjectionInvalidation()
        withObservationTracking { _ = remote.sidebarRunState } onChange: { invalidation.mark() }
        run["progress"] = .object(["tick": .number(1)]); run["updatedAt"] = .string("2026-11-03T01:00:01Z")
        remote.updateState(.object(["runs": .array([.object(run)])]))
        XCTAssertFalse(invalidation.changed)
        run["projectId"] = .string("two")
        remote.updateState(.object(["runs": .array([.object(run)])]))
        XCTAssertTrue(invalidation.changed)
        XCTAssertEqual(remote.sidebarRunState["index"]["a"]["projectId"].string, "two")
        remote.chats["a"] = .object(run)
        let textInvalidation = ProjectionInvalidation()
        withObservationTracking { _ = remote.sidebarRunState } onChange: { textInvalidation.mark() }
        run["events"] = .array([.object(["text": .string("streaming")])]); remote.chats["a"] = .object(run)
        XCTAssertFalse(textInvalidation.changed)
        run["lastActivityAt"] = .string("2026-11-03T01:01:00Z"); remote.chats["a"] = .object(run)
        XCTAssertTrue(textInvalidation.changed)
        let legacy: JSON = .object(["id": .string("old"), "openedAt": .string("2026-11-03T00:00:00Z")])
        remote.updateState(.object(["runs": .array([legacy])]))
        XCTAssertEqual(NativeProjectActivity.date(remote.sidebarRunState["index"]["old"]), NativeProjectActivity.date(legacy))
        let legacyInvalidation = ProjectionInvalidation()
        withObservationTracking { _ = remote.sidebarRunState } onChange: { legacyInvalidation.mark() }
        var legacyProgress = legacy.object; legacyProgress["updatedAt"] = .string("2026-11-03T01:00:00Z")
        remote.updateState(.object(["runs": .array([.object(legacyProgress)])]))
        XCTAssertFalse(legacyInvalidation.changed, "An undisplayed legacy update timestamp is not sidebar activity")
    }
    @MainActor func testChromePublishesTransitionsWithoutPublishingNoopAssignments() {
        let chrome = NativePhoneChrome(), publications = NSMutableArray()
        let token = chrome.objectWillChange.sink { publications.add(1) }
        chrome.drawer = false; chrome.controlsHidden = false
        XCTAssertEqual(publications.count, 0)
        chrome.drawer = true; chrome.drawer = true
        chrome.controlsHidden = true; chrome.controlsHidden = true
        XCTAssertEqual(publications.count, 2)
        withExtendedLifetime(token) {}
    }
    @MainActor func testNotificationNavigationDiscardsAChromeGestureFromThePreviousTab() {
        let chrome = NativePhoneChrome()
        let previous = chrome.navigationRevision
        chrome.toggleControls(for: previous)
        XCTAssertTrue(chrome.controlsHidden)
        chrome.revealNavigation()
        chrome.toggleControls(for: previous)
        XCTAssertFalse(chrome.controlsHidden)
        chrome.toggleControls(for: chrome.navigationRevision)
        XCTAssertTrue(chrome.controlsHidden)
    }
    @MainActor func testAttentionTitleIndexIgnoresStreamingTextAndKeepsLiveRenames() {
        let remote = RemoteStore(connection: nil, legacyCredentials: false)
        remote.chats["a"] = .object(["title": .string("Original"), "events": .array([])])
        let invalidated = ProjectionInvalidation()
        withObservationTracking { XCTAssertEqual(remote.chatTitleIndex["a"], .string("Original")) } onChange: { invalidated.mark() }
        remote.chats["a"] = .object(["title": .string("Original"), "events": .array([.object(["text": .string("Streaming")])])])
        XCTAssertFalse(invalidated.changed)
        remote.chats["a"] = .object(["title": .string("Renamed"), "events": .array([])])
        XCTAssertTrue(invalidated.changed)
        XCTAssertEqual(remote.chatTitleIndex["a"], .string("Renamed"))
    }
    @MainActor func testHomeAttentionAndExactBadgesIgnoreUnrelatedRunProgress() {
        let remote = RemoteStore(connection: nil, legacyCredentials: false)
        var value: [String: JSON] = ["runningChatCount": .number(1), "attentionCount": .number(0), "runCount": .number(1), "schedules": .array([]), "runs": .array([.object(["id": .string("stream"), "status": .string("running")])])]
        remote.updateState(.object(value))
        let invalidated = ProjectionInvalidation()
        withObservationTracking {
            XCTAssertTrue(remote.attentionRunSummaries.isEmpty)
            XCTAssertEqual(remote.navigationCountState["runningChatCount"], .number(1))
        } onChange: { invalidated.mark() }
        value["runs"] = .array([.object(["id": .string("stream"), "status": .string("running"), "progress": .object(["tick": .number(1)]), "updatedAt": .string("2026-11-03T01:00:00Z")])])
        remote.updateState(.object(value))
        XCTAssertFalse(invalidated.changed)
        value["attentionCount"] = .number(1)
        value["runs"] = .array([.object(["id": .string("stream"), "status": .string("awaiting_input"), "title": .string("Live question"), "updatedAt": .string("2026-11-03T01:01:00Z")])])
        remote.updateState(.object(value))
        XCTAssertTrue(invalidated.changed)
        XCTAssertEqual(remote.attentionRunSummaries.first?["title"], .string("Live question"))
        XCTAssertEqual(remote.attentionRunSummaries.first?["updatedAt"], .string("2026-11-03T01:01:00Z"))
    }
    func testOrderingKeepsOwnerIdentityDocumentAliasesAndUnknownDescriptors() {
        let browser: JSON = .object(["id": .string("owner-browser"), "type": .string("browser"), "extension": .null])
        let document: JSON = .object(["id": .string("document:note"), "documentId": .string("note"), "type": .string("document")])
        let unknown: JSON = .object(["id": .string("terminal"), "type": .string("terminal"), "permission": .string("retained")])
        XCTAssertEqual(NativeContentTabProjection.ordered([browser, unknown, document], order: ["note", "local-browser", "missing"], browserAliases: ["local-browser": "owner-browser"]), [document, browser, unknown])
        XCTAssertEqual(NativeContentTabProjection.ordered([browser, unknown, document], order: ["owner-browser", "owner-browser"], browserAliases: [:]), [browser, browser, unknown, document])
    }
    @MainActor func testLargeTabOrderingMatchesFormerProjectionAndMeasuresScaling() {
        let store = SharedAppStore(), scope = "synthetic-projection"
        store.browserTabs = (0..<200).map { BrowserDescriptor(id: "local-\($0)", title: "Synthetic page", url: "https://example.test/\($0)", scope: scope, contentTabId: "owner-\($0)") }
        defer { store.unloadBrowsers() }
        let all: [JSON] = (0..<200).map { .object(["id": .string("owner-\($0)"), "type": .string("browser")]) }
        let order = (0..<200).reversed().map { "local-\($0)" }
        let aliases = Dictionary(uniqueKeysWithValues: store.browserTabs.map { ($0.id, $0.contentTabId!) })
        var referenceTime = 0.0, indexedTime = 0.0
        for _ in 0..<3 {
            var start = ProcessInfo.processInfo.systemUptime
            let reference = order.compactMap { id in all.first { tab in tab["id"].string == id || tab["documentId"].string == id || store.tabs(in: scope).contains(where: { $0.id == id && ($0.contentTabId ?? $0.id) == tab["id"].string }) } } + all.filter { tab in !order.contains(tab["id"].string) && !order.contains(tab["documentId"].string) && !store.tabs(in: scope).contains(where: { browser in order.contains(browser.id) && (browser.contentTabId ?? browser.id) == tab["id"].string }) }
            referenceTime += (ProcessInfo.processInfo.systemUptime - start) * 1000
            start = ProcessInfo.processInfo.systemUptime
            let current = NativeContentTabProjection.ordered(all, order: order, browserAliases: aliases)
            indexedTime += (ProcessInfo.processInfo.systemUptime - start) * 1000
            XCTAssertEqual(current, reference)
            XCTAssertEqual(current.count, 200)
        }
        print("NOV3_TAB_ORDER tabs=200 legacy_mean_ms=\(referenceTime / 3) indexed_mean_ms=\(indexedTime / 3)")
    }
    @MainActor func testTimestampFormattingMatchesExistingLocaleAndResetsForTimeZone() throws {
        let fractional = ISO8601DateFormatter(); fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        for zone in ["UTC", "America/Los_Angeles", "UTC"] {
            let timeZone = try XCTUnwrap(TimeZone(identifier: zone))
            let formatter = DateFormatter(); formatter.dateStyle = .short; formatter.timeStyle = .short; formatter.timeZone = timeZone
            for raw in ["2026-11-03T00:30:00Z", "2026-11-03T00:30:00.123Z", "invalid", ""] {
                let run: JSON = .object(["createdAt": .string(raw)])
                let expected = (fractional.date(from: raw) ?? ISO8601DateFormatter().date(from: raw)).map(formatter.string(from:)) ?? ""
                XCTAssertEqual(NativeChatTimestamp.text(run, timeZone: timeZone), expected)
                XCTAssertEqual(NativeChatTimestamp.text(run, timeZone: timeZone), expected)
            }
        }
    }
}

private final class ProjectionInvalidation: @unchecked Sendable {
    private let lock = NSLock()
    private var value = false
    var changed: Bool { lock.lock(); defer { lock.unlock() }; return value }
    func mark() { lock.lock(); value = true; lock.unlock() }
}

/// iOS adds folders to workspaces and chats only from the computer's registered source library.
final class NativeLibraryFolderRuleTests: XCTestCase {
    private let library = ["/Users/developer/Source/Proteus", "/Volumes/Data/Docs/"]
    @MainActor func testRegisteredFoldersAndFoldersInsideThemAreAllowed() {
        XCTAssertTrue(NativeLibraryFolders.permits("/Users/developer/Source/Proteus", in: library))
        XCTAssertTrue(NativeLibraryFolders.permits("/Users/developer/Source/Proteus/docs/releases", in: library))
        XCTAssertTrue(NativeLibraryFolders.permits("  /Users/developer/Source/Proteus/  ", in: library))
        XCTAssertTrue(NativeLibraryFolders.permits("/Volumes/Data/Docs", in: library), "A trailing slash on the registered folder does not matter")
        XCTAssertTrue(NativeLibraryFolders.permits("/Volumes/Data/Docs/Notes", in: library))
    }
    @MainActor func testOutsideSiblingRelativeAndEscapingPathsAreRefused() {
        XCTAssertFalse(NativeLibraryFolders.permits("/etc", in: library))
        XCTAssertFalse(NativeLibraryFolders.permits("/Users/developer/Source/ProteusWorkspace", in: library), "A sibling that shares a name prefix is not inside the folder")
        XCTAssertFalse(NativeLibraryFolders.permits("/Users/developer/Source/Proteus/../../.ssh", in: library))
        XCTAssertFalse(NativeLibraryFolders.permits("/Users/developer/Source/Proteus/./docs", in: library))
        XCTAssertFalse(NativeLibraryFolders.permits("Source/Proteus", in: library))
        XCTAssertFalse(NativeLibraryFolders.permits("", in: library))
        XCTAssertFalse(NativeLibraryFolders.permits("/Users/developer/Source/Proteus", in: []), "An empty library permits nothing")
    }
}
