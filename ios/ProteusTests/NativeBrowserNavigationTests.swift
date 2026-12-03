import SwiftUI
import UIKit
import WebKit
import Network
import XCTest
import Darwin
@testable import Proteus

final class NativeBrowserNavigationTests: XCTestCase {
    @MainActor func testSevenResidentTabsKeepLiveFormAndOnlyEvictForBudgetOrPressure() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let shared = SharedAppStore(cacheWriter: NativeSharedCacheWriter(), cacheRoot: root, cacheKey: { nil })
        let preference = "proteus.loaded-tab-limit"
        let savedLimit = UserDefaults.standard.object(forKey: preference)
        let server = try NativeNavigationHTTPFixture()
        let address = try await server.start().appendingPathComponent("form")
        defer {
            server.stop()
            shared.unloadBrowsers()
            shared.flushCachedState()
            UserDefaults.standard.set(savedLimit, forKey: preference)
            try? FileManager.default.removeItem(at: root)
        }
        shared.loadedTabLimit = 7
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 390, height: 620))
        let oldHost = NativeBrowserHostView(frame: window.bounds)
        let host = NativeBrowserHostView(frame: window.bounds)
        window.addSubview(oldHost); window.addSubview(host)
        reportBrowserFootprint("before loading", loaded: 0)
        let main = "main", project = "project:synthetic:residency"
        func open(_ scope: String, _ url: URL? = nil) throws -> (String, WKWebView) {
            let id = try XCTUnwrap(shared.open(url, scope: scope))
            return (id, shared.webView(try XCTUnwrap(shared.tabs(in: scope).first { $0.id == id })))
        }
        let (formID, form) = try open(project, address)
        oldHost.mount(form)
        shared.browserViewMounted(form, id: formID)
        try await wait { !form.isLoading && form.title == "Unsubmitted form" }
        _ = try await form.evaluateJavaScript("document.querySelector('input').value='unfinished draft'; document.querySelector('select').value='two'; window.scrollTo(0, 420)")
        try await wait { form.scrollView.contentOffset.y >= 400 }
        let initialPosition = form.scrollView.contentOffset.y
        let navigation = try XCTUnwrap(form.navigationDelegate)
        oldHost.unmount()
        var backgroundIDs: [String] = []
        for index in 0..<6 {
            let (id, page) = try open(index.isMultiple(of: 2) ? main : project, address.appendingPathComponent(String(index + 2)))
            host.mount(page); shared.browserViewMounted(page, id: id)
            try await wait { !page.isLoading && page.title == "Unsubmitted form" }
            host.unmount()
            backgroundIDs.append(id)
        }
        shared.pruneBrowsers()
        XCTAssertEqual(([formID] + backgroundIDs).filter(shared.isBrowserLoaded).count, 7)
        XCTAssertTrue(form.navigationDelegate === navigation, "The dormant page still receives WebKit navigation and termination callbacks")
        shared.persistForBackground()
        XCTAssertEqual(([formID] + backgroundIDs).filter(shared.isBrowserLoaded).count, 7)

        let returningForm = shared.webView(try XCTUnwrap(shared.tabs(in: project).first { $0.id == formID }))
        XCTAssertTrue(returningForm === form)
        oldHost.mount(returningForm)
        host.mount(returningForm)
        oldHost.unmount()
        shared.browserViewMounted(returningForm, id: formID)
        XCTAssertTrue(form.superview === host, "The old host cannot detach a reparented page")
        let values = try await form.evaluateJavaScript("[document.querySelector('input').value, document.querySelector('select').value]") as? [String]
        XCTAssertEqual(values, ["unfinished draft", "two"])
        XCTAssertEqual(form.scrollView.contentOffset.y, initialPosition, accuracy: 2)
        XCTAssertEqual(server.formLoadCount, 1)
        reportBrowserFootprint("seven live pages", loaded: 7)

        let (eighth, _) = try open(main)
        shared.pruneBrowsers()
        XCTAssertFalse(shared.isBrowserLoaded(backgroundIDs[0]), "The least recent dormant page is released as soon as the budget is exceeded")
        XCTAssertEqual(([formID, eighth] + backgroundIDs).filter(shared.isBrowserLoaded).count, 7)
        shared.loadedTabLimit = 3
        try await wait { ([formID, eighth] + backgroundIDs).filter(shared.isBrowserLoaded).count == 3 }
        reportBrowserFootprint("after lowering the budget", loaded: 3)
        let (persisted, _) = try open(main)
        shared.persistBrowser(persisted, enabled: true)
        shared.relieveBrowserMemoryPressure()
        XCTAssertTrue(shared.isBrowserLoaded(formID)); XCTAssertTrue(shared.isBrowserLoaded(persisted))
        XCTAssertFalse(shared.isBrowserLoaded(eighth)); XCTAssertFalse(backgroundIDs.contains(where: shared.isBrowserLoaded))
        XCTAssertEqual(shared.browserTabs.count, 9, "Reclaiming views must preserve all tab descriptors")
        reportBrowserFootprint("after simulated memory pressure", loaded: 2)
        shared.close(formID)
        XCTAssertFalse(shared.isBrowserLoaded(formID)); XCTAssertNil(form.superview)
        XCTAssertFalse(shared.browserTabs.contains { $0.id == formID })

        let (terminated, view) = try open(main)
        let pageNavigation = try XCTUnwrap((view as? NativeLinkWebView)?.pageNavigation)
        pageNavigation.webViewWebContentProcessDidTerminate(view)
        XCTAssertFalse(shared.isBrowserLoaded(terminated))
        XCTAssertTrue(shared.browserTabs.contains { $0.id == terminated })
    }

    private func reportBrowserFootprint(_ stage: String, loaded: Int) {
        // Current XCTest host process only. WebKit content/network/GPU processes
        // have their own accounting and are outside this Mach task sample.
        var info = task_vm_info_data_t()
        let capacity = MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<integer_t>.size
        var count = mach_msg_type_number_t(capacity)
        let result = withUnsafeMutablePointer(to: &info) { pointer in
            pointer.withMemoryRebound(to: integer_t.self, capacity: capacity) { words in
                task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), words, &count)
            }
        }
        if result == KERN_SUCCESS {
            print("Browser fixture app-process memory \(stage): loaded=\(loaded) physicalBytes=\(info.phys_footprint) residentBytes=\(info.resident_size)")
        }
    }

    @MainActor func testRapidBackThenForwardIgnoresOlderOwnerAndWebKitResults() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), key = RemoteCrypto.random()
        let shared = SharedAppStore(cacheWriter: NativeSharedCacheWriter(), cacheRoot: root, cacheKey: { key })
        defer { shared.flushCachedState(); try? FileManager.default.removeItem(at: root) }
        let scope = "project:host:fixture"
        let entries = ["one", "two", "three"].map { BrowserHistoryEntry(id: $0, url: "https://example.test/" + $0, title: $0) }
        func snapshot(position: Int, revision: Int) throws -> JSON {
            let history = BrowserTabHistory(entries: entries, index: position, currentEntryId: entries[position].id, revision: revision)
            let encoded = try JSONDecoder().decode(JSON.self, from: JSONEncoder().encode(history))
            return .object(["revision": .number(Double(revision)), "tabs": .array([.object([
                "type": .string("browser"), "id": .string("fixture"), "title": .string(entries[position].title),
                "url": .string(entries[position].url), "history": encoded
            ])])])
        }
        shared.applyContentTabs(try snapshot(position: 2, revision: 7), scope: scope)
        let id = try XCTUnwrap(shared.tabs(in: scope).first?.id)
        defer { shared.close(id) }
        shared.goBack(id)
        shared.goForward(id)
        shared.applyContentTabs(try snapshot(position: 1, revision: 8), scope: scope)
        shared.completeBrowserNavigation(URL(string: entries[1].url)!, title: "Outgoing page", in: id)
        XCTAssertEqual(shared.tabs(in: scope).first?.url, entries[2].url)
        XCTAssertEqual(shared.tabs(in: scope).first?.history?.entries, entries)
        shared.completeBrowserNavigation(URL(string: entries[2].url)!, title: entries[2].title, in: id)
        shared.applyContentTabs(try snapshot(position: 2, revision: 9), scope: scope)
        shared.applyContentTabs(try snapshot(position: 1, revision: 8), scope: scope)
        XCTAssertEqual(shared.tabs(in: scope).first?.history?.currentEntryId, entries[2].id)
        XCTAssertEqual(shared.contentPending[scope]?.filter { $0["action"].string == "browser-traverse" }.map { $0["entryId"].string }, [entries[1].id, entries[2].id])
    }

    @MainActor func testBackRedirectKeepsForwardHistoryAndLocalLanding() throws {
        let shared = SharedAppStore()
        let entries = ["one", "two"].map { BrowserHistoryEntry(id: $0, url: "https://example.test/" + $0, title: $0) }
        let id = "redirected-traversal"
        shared.browserTabs = [BrowserDescriptor(id: id, title: "two", url: entries[1].url, scope: "main", history: BrowserTabHistory(entries: entries, index: 1, currentEntryId: entries[1].id))]
        defer { shared.close(id) }
        shared.goBack(id)
        let landing = URL(string: "https://example.test/device-local")!
        shared.markBrowserRedirect(id, url: landing)
        shared.completeBrowserNavigation(landing, title: "Local page", in: id)
        XCTAssertEqual(shared.browserTabs.first?.url, entries[0].url)
        XCTAssertEqual(shared.browserTabs.first?.history?.entries, entries)
        XCTAssertEqual(shared.browserNavigation[id]?.url, landing.absoluteString)
        shared.goForward(id)
        shared.completeBrowserNavigation(URL(string: entries[1].url)!, title: "two", in: id)
        XCTAssertEqual(shared.browserTabs.first?.history?.currentEntryId, entries[1].id)
        XCTAssertEqual(shared.browserTabs.first?.history?.entries, entries)
    }

    @MainActor func testHistoryHydrationRequiresExpectedRevisionAndSelection() {
        let expected: JSON = .object(["revision": .number(7), "currentEntryId": .string("one")])
        XCTAssertTrue(SharedAppStore.matchesNavigationSnapshot(expected, expected))
        XCTAssertFalse(SharedAppStore.matchesNavigationSnapshot(.object(["revision": .number(8), "currentEntryId": .string("one")]), expected))
        XCTAssertFalse(SharedAppStore.matchesNavigationSnapshot(.object(["revision": .number(7), "currentEntryId": .string("two")]), expected))
    }
    @MainActor func testPrivateClipboardClosesOnlyItsOwnCopyAndClearsInterruptedCopies() throws {
        let name = UIPasteboard.Name("proteus-test-" + UUID().uuidString)
        let board = try XCTUnwrap(UIPasteboard(name: name, create: true))
        defer { UIPasteboard.remove(withName: name) }
        let clipboard = NativeBrowserClipboard(pasteboard: board)
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let shared = SharedAppStore(cacheRoot: root, browserClipboard: clipboard)
        defer { shared.closeIncognitoBrowsers(); try? FileManager.default.removeItem(at: root) }
        let first = try XCTUnwrap(shared.open(nil, incognito: true))
        let second = try XCTUnwrap(shared.open(nil, incognito: true))
        shared.copyBrowserText("private-one", id: first)
        XCTAssertEqual(board.string, "private-one")
        shared.copyBrowserText("private-two", id: second)
        shared.close(first)
        XCTAssertEqual(board.string, "private-two")
        shared.close(second)
        XCTAssertFalse(board.hasStrings)

        clipboard.copy("private", tabID: "interrupted", incognito: true)
        _ = NativeBrowserClipboard(pasteboard: board)
        XCTAssertFalse(board.hasStrings)
        clipboard.copy("private", tabID: "replaced", incognito: true)
        board.string = "user's later copy"
        clipboard.close("replaced")
        _ = NativeBrowserClipboard(pasteboard: board)
        XCTAssertEqual(board.string, "user's later copy")
        shared.copyBrowserText("stale menu must not recopy", id: first)
        XCTAssertEqual(board.string, "user's later copy")
    }

    @MainActor func testIncognitoSessionsStayLocalAndCloseWithoutRestorableState() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), key = RemoteCrypto.random()
        let shared = SharedAppStore(cacheWriter: NativeSharedCacheWriter(), cacheRoot: root, cacheKey: { key })
        defer { for tab in shared.browserTabs { shared.close(tab.id) }; shared.flushCachedState(); try? FileManager.default.removeItem(at: root) }
        let scope = "workspace:11111111-1111-4111-8111-111111111111:private-fixture"
        let first = try XCTUnwrap(shared.open(nil, scope: scope, incognito: true))
        let second = try XCTUnwrap(shared.open(nil, scope: scope, afterSourceID: first, incognito: true))
        let linked = try XCTUnwrap(shared.open(nil, scope: scope, beforeSourceID: first, incognito: true, privateSourceID: first))
        let linkedTab = try XCTUnwrap(shared.browserTabs.first { $0.id == linked })
        let one = shared.webView(try XCTUnwrap(shared.browserTabs.first { $0.id == first }))
        let two = shared.webView(try XCTUnwrap(shared.browserTabs.first { $0.id == second }))
        let store = one.configuration.websiteDataStore
        XCTAssertFalse(store.isPersistent); XCTAssertFalse(two.configuration.websiteDataStore.isPersistent)
        XCTAssertTrue(store === shared.webView(linkedTab).configuration.websiteDataStore)
        XCTAssertFalse(store === two.configuration.websiteDataStore)
        let cookie = try XCTUnwrap(HTTPCookie(properties: [.domain: "private-marker.invalid", .path: "/", .name: "private", .value: "one", .secure: "TRUE"]))
        await store.httpCookieStore.setCookie(cookie)
        let initialCookies = await store.httpCookieStore.allCookies(); XCTAssertEqual(initialCookies.count, 1)
        let otherCookies = await two.configuration.websiteDataStore.httpCookieStore.allCookies(); XCTAssertTrue(otherCookies.isEmpty)
        let url = URL(string: "https://private-marker.invalid/secret")!
        shared.completeBrowserNavigation(url, title: "PRIVATE TITLE", in: first)
        XCTAssertTrue(shared.localContentTabs(scope).isEmpty)
        XCTAssertTrue(shared.historyOutbox.isEmpty); XCTAssertTrue(shared.contentPending[scope]?.isEmpty != false)
        XCTAssertNil(shared.browserPreviewKey(first)); XCTAssertNil(shared.adjacentPageImage(first, back: true))
        shared.applyContentTabs(.object(["revision": .number(1), "tabs": .array([])]), scope: scope)
        XCTAssertEqual(shared.browserTabs.map(\.id), [linked, first, second])
        shared.persistBrowser(first, enabled: true)
        XCTAssertFalse(try XCTUnwrap(shared.browserTabs.first { $0.id == first }).persist)
        shared.close(first)
        XCTAssertFalse(shared.browserTabs.contains { $0.id == first }); XCTAssertFalse(shared.isBrowserLoaded(first))
        let siblingCookies = await store.httpCookieStore.allCookies()
        XCTAssertEqual(siblingCookies.count, 1)
        shared.close(linked)
        for _ in 0..<50 { if await store.httpCookieStore.allCookies().isEmpty { break }; try await Task.sleep(for: .milliseconds(20)) }
        let remainingCookies = await store.httpCookieStore.allCookies(); XCTAssertTrue(remainingCookies.isEmpty)
        shared.persistForBackground(); XCTAssertNil(shared.flushCachedState())
        if let data = try? Data(contentsOf: root.appendingPathComponent("document-tabs.enc")) {
            let saved = try RemoteCrypto.open(String(decoding: data, as: UTF8.self), key: key, aad: "proteus-mobile-document-tabs-v1")
            let text = String(decoding: try JSONEncoder().encode(saved), as: UTF8.self)
            XCTAssertFalse(text.contains("private-marker")); XCTAssertFalse(text.contains(first)); XCTAssertFalse(text.contains(second))
        }
    }

    @MainActor func testMirroredRedirectAndTitleStayLocalUntilTouchThenDelayedPushStateQueuesOnce() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), key = RemoteCrypto.random()
        let shared = SharedAppStore(cacheWriter: NativeSharedCacheWriter(), cacheRoot: root, cacheKey: { key })
        let server = try NativeNavigationHTTPFixture(), origin = try await server.start().absoluteString
        defer { server.stop(); shared.unloadBrowsers(); shared.flushCachedState(); try? FileManager.default.removeItem(at: root) }
        let scope = "workspace:synthetic:general", address = origin + "/redirect"
        let owner: JSON = .object(["revision": .number(1), "tabs": .array([.object([
            "id": .string("owner-browser"), "type": .string("browser"), "title": .string("Owner title"), "url": .string(address),
            "history": .object(["entries": .array([.object(["id": .string("owner-entry"), "url": .string(address), "title": .string("Owner title")])]), "index": .number(0), "currentEntryId": .string("owner-entry"), "revision": .number(4)])
        ])])])
        shared.applyContentTabs(owner, scope: scope)
        let tab = try XCTUnwrap(shared.tabs(in: scope).first)
        let web = try XCTUnwrap(shared.webView(tab, allowLocalNavigation: true) as? NativeLinkWebView)
        try await wait { !web.isLoading && web.title == "Device landing" && web.url?.path == "/landing" }
        XCTAssertEqual(shared.browserNavigation[tab.id]?.url, origin + "/landing")
        XCTAssertTrue(shared.contentPending[scope]?.isEmpty != false, "A mirrored nonempty owner title must not echo the local title")
        XCTAssertEqual(shared.localContentTabs(scope).first?["title"].string, "Owner title")
        let landed = URL(string: origin + "/landing")!
        shared.markBrowserRedirect(tab.id, url: landed)
        shared.completeBrowserNavigation(landed, title: "Private landing", in: tab.id)
        shared.prepareBrowserHistoryNavigation(landed, in: tab.id)
        _ = try await web.evaluateJavaScript("document.body.dispatchEvent(new MouseEvent('click', {bubbles:true})); history.pushState({}, '', '/passive-spa')")
        try await wait { shared.browserNavigation[tab.id]?.url == origin + "/passive-spa" }
        XCTAssertEqual(shared.tabs(in: scope).first?.url, address)
        XCTAssertEqual(shared.tabs(in: scope).first?.history?.revision, 4)
        XCTAssertEqual(shared.browserNavigation[tab.id]?.url, origin + "/passive-spa")
        XCTAssertTrue(shared.contentPending[scope]?.isEmpty != false)
        XCTAssertTrue(shared.historyOutbox.isEmpty)
        // An owner refresh must not reload a device-private landing or publish it.
        let requests = server.requestCount
        shared.applyContentTabs(owner, scope: scope)
        try await Task.sleep(for: .milliseconds(100))
        XCTAssertEqual(server.requestCount, requests)
        XCTAssertEqual(web.url?.absoluteString, origin + "/passive-spa")
        XCTAssertTrue(shared.webView(try XCTUnwrap(shared.tabs(in: scope).first)) === web)
        web.noteNavigationIntent()
        try await Task.sleep(for: .milliseconds(1500))
        let selected = URL(string: origin + "/chosen-spa")!
        _ = try await web.evaluateJavaScript("history.pushState({}, '', '/chosen-spa')")
        try await wait { shared.tabs(in: scope).first?.url == selected.absoluteString }
        shared.completeBrowserNavigation(selected, title: "Chosen SPA", in: tab.id, sameDocumentObservation: true)
        let operations = (shared.contentPending[scope] ?? []).filter { $0["action"].string == "browser-navigate" }
        XCTAssertEqual(operations.count, 1)
        XCTAssertEqual(operations.first?["url"].string, selected.absoluteString)
        XCTAssertEqual(operations.first?["baseRevision"].int, 4)
        XCTAssertEqual(shared.tabs(in: scope).first?.history?.revision, 4, "Enqueue does not predict an owner revision")
        XCTAssertEqual(shared.historyOutbox.count, 1)
    }

    @MainActor func testDroppedOperationDoesNotAdvanceRevision() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), key = RemoteCrypto.random()
        let shared = SharedAppStore(cacheWriter: NativeSharedCacheWriter(), cacheRoot: root, cacheKey: { key })
        defer { shared.flushCachedState(); try? FileManager.default.removeItem(at: root) }
        let entry = BrowserHistoryEntry(id: "one", url: "https://example.test/one", title: "One")
        shared.browserTabs = [BrowserDescriptor(id: "local", title: "One", url: entry.url, scope: "main", history: BrowserTabHistory(entries: [entry], index: 0, revision: 9))]
        XCTAssertFalse(shared.navigate(URL(string: "file:///invalid")!, in: "local"))
        shared.completeBrowserNavigation(URL(string: "https://example.test/two")!, title: "Two", in: "local")
        XCTAssertEqual(shared.browserTabs.first?.history?.revision, 9)
        XCTAssertTrue(shared.contentPending.isEmpty)
    }

    @MainActor func testHistoryCoveragePersistsOnceForMultipleOwnerPages() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let key = RemoteCrypto.random(), profile = UUID().uuidString.lowercased()
        let remote = RemoteStore(connection: nil, cacheRoot: root.appendingPathComponent("remote"), legacyCredentials: false)
        let persisted = expectation(description: "one offline coverage write")
        persisted.assertForOverFulfill = true
        let writer = NativeSharedCacheWriter(writeFile: { data, url in
            try NativeSharedCacheWriter.writeFile(data, url)
            if url.lastPathComponent == "browser-history.enc" { persisted.fulfill() }
        })
        let shared = SharedAppStore(cacheWriter: writer, cacheRoot: root.appendingPathComponent("shared"), cacheKey: { key })
        defer { remote.forget(); try? writer.flush(); try? FileManager.default.removeItem(at: root) }
        let (pairing, _) = try await URLSession.shared.data(from: URL(string: nativeFixtureHTTPOrigin + "/pair")!)
        try remote.pair(try JSONDecoder().decode(JSON.self, from: pairing)["code"].string)
        try await wait { remote.connected && remote.stateValue("capabilities").array.contains(.string("browser.history.v1")) }
        let host = try XCTUnwrap(remote.connection?.hostId)
        let visitedAt = Date().ISO8601Format()
        for range in [0..<200, 200..<201] {
            let visits: [JSON] = range.map { index in
                .object(["eventId": .string(UUID().uuidString.lowercased()), "url": .string("https://example.test/coverage/\(index)"), "profileId": .string(profile), "visitedAt": .string(visitedAt)])
            }
            let result = try await remote.request("browser.history.record", ["events": .array(visits)])
            XCTAssertEqual(result["acknowledgedEventIds"].array.count, visits.count)
        }
        await shared.refreshHistoryCache(remote)
        try writer.flush()
        await fulfillment(of: [persisted], timeout: 5)
        XCTAssertEqual(shared.historyCache[host + "|" + profile]?.count, 201)
    }

    @MainActor func testQueuedNavigationsAndTraversalsAdoptOwnerRebaseAfterAnotherClientsTitleSettles() async throws {
        let (data, _) = try await URLSession.shared.data(from: URL(string: nativeFixtureHTTPOrigin + "/pair")!)
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let key = RemoteCrypto.random()
        let remote = RemoteStore(connection: nil, cacheRoot: root.appendingPathComponent("remote"), legacyCredentials: false)
        let peer = RemoteStore(connection: nil, cacheRoot: root.appendingPathComponent("peer"), legacyCredentials: false)
        let shared = SharedAppStore(cacheWriter: NativeSharedCacheWriter(), cacheRoot: root.appendingPathComponent("shared"), cacheKey: { key })
        defer { shared.unloadBrowsers(); shared.flushCachedState(); remote.forget(); peer.forget(); try? FileManager.default.removeItem(at: root) }
        try remote.pair(try JSONDecoder().decode(JSON.self, from: data)["code"].string)
        try await wait { remote.connected && remote.stateValue("capabilities").array.contains(.string("content-tabs.v1")) }
        let (peerData, _) = try await URLSession.shared.data(from: URL(string: nativeFixtureHTTPOrigin + "/review-pair")!)
        try peer.pair(try JSONDecoder().decode(JSON.self, from: peerData)["code"].string)
        try await wait { peer.connected && peer.stateValue("capabilities").array.contains(.string("content-tabs.v1")) }
        let run = try await remote.request("chat.start", ["prompt": .string("Synthetic title rebase acceptance"), "provider": .string("rehearsal")])
        let id = run["runId"].string, host = try XCTUnwrap(remote.connection?.hostId), scope = "chat:\(host):\(id)"
        func owner(_ operations: [JSON] = []) async throws -> JSON {
            let args: [String: JSON] = ["scope": .string("chat"), "id": .string(id)]
            let current = try await peer.request("tabs.get", args)
            if operations.isEmpty { return current }
            return try await peer.request("tabs.mutate", args.merging(["expectedRevision": current["revision"], "operations": .array(operations)]) { _, new in new })
        }
        _ = try await owner([.object(["action": .string("open"), "tab": .object(["id": .string("browser"), "type": .string("browser"), "url": .string("https://example.test/start"), "title": .string("Initial title")])])])
        await shared.refreshContentTabs(scope: scope, remote: remote, kind: "chat", id: id)
        let localID = try XCTUnwrap(shared.tabs(in: scope).first?.id)
        for round in 0..<2 {
            let before = try await owner(), descriptor = try XCTUnwrap(before["tabs"].array.first)
            remote.connected = false // Preserve the real transport; suspend delivery of new intent.
            for page in 0..<3 {
                let url = URL(string: "https://example.test/round-\(round)-\(page)")!
                shared.completeBrowserNavigation(url, title: "Selected page", in: localID, sameDocumentObservation: true)
            }
            XCTAssertEqual(shared.tabs(in: scope).first?.history?.revision, descriptor["history"]["revision"].int)
            let queued = (shared.contentPending[scope] ?? []).filter { $0["action"].string == "browser-navigate" }
            XCTAssertEqual(queued.count, 3)
            let settled = try await owner([.object(["action": .string("browser-redirect"), "tabId": .string("browser"), "operationId": .string(UUID().uuidString), "entryId": descriptor["history"]["currentEntryId"], "baseRevision": descriptor["history"]["revision"], "url": descriptor["url"], "title": .string("Another client's settled title \(round)")])])
            XCTAssertGreaterThan(settled["tabs"].array[0]["history"]["revision"].int, descriptor["history"]["revision"].int)
            remote.connected = true
            await shared.refreshContentTabs(scope: scope, remote: remote, kind: "chat", id: id)
            try await wait { !shared.hasPendingContent(in: scope) }
            let accepted = try await owner(), history = accepted["tabs"].array[0]["history"]
            XCTAssertTrue(shared.browserConflicts.isEmpty, shared.error ?? "Unexpected quarantined navigation")
            XCTAssertEqual(accepted["tabs"].array[0]["url"].string, "https://example.test/round-\(round)-2")
            XCTAssertEqual(shared.tabs(in: scope).first?.history?.revision, history["revision"].int)
            XCTAssertEqual(history["revision"].int, descriptor["history"]["revision"].int + 4)
            XCTAssertEqual(shared.tabs(in: scope).first?.history?.entries.first(where: { $0.id == descriptor["history"]["currentEntryId"].string })?.title, "Another client's settled title \(round)")
            XCTAssertEqual(Array(history["entries"].array.suffix(3)).map { $0["url"].string }, (0..<3).map { "https://example.test/round-\(round)-\($0)" })
        }
        remote.connected = false
        for _ in 0..<2 { shared.goBack(localID) }
        let traversals = (shared.contentPending[scope] ?? []).filter { $0["action"].string == "browser-traverse" }
        XCTAssertEqual(traversals.count, 2)
        remote.connected = true
        await shared.refreshContentTabs(scope: scope, remote: remote, kind: "chat", id: id)
        try await wait { !shared.hasPendingContent(in: scope) }
        let traversed = try await owner()
        XCTAssertEqual(traversed["tabs"].array[0]["url"].string, "https://example.test/round-1-0")
        XCTAssertEqual(shared.tabs(in: scope).first?.history?.revision, traversed["tabs"].array[0]["history"]["revision"].int)
        XCTAssertTrue(shared.browserConflicts.isEmpty)
    }

    @MainActor private func wait(_ predicate: () -> Bool) async throws {
        for _ in 0..<200 { if predicate() { return }; try await Task.sleep(for: .milliseconds(50)) }
        XCTFail("Synthetic navigation did not settle"); throw RemoteError(message: "Synthetic navigation timeout")
    }
}

/// A real loopback HTTP redirect and landing page, scoped to this one test. No
/// fixture owner route, shared browser data or live network destination is changed.
private final class NativeNavigationHTTPFixture: @unchecked Sendable {
    private let listener: NWListener
    private let queue = DispatchQueue(label: "proteus.native-navigation-test")
    private let lock = NSLock()
    private var requests = 0
    private var formLoads = 0
    var requestCount: Int { lock.lock(); defer { lock.unlock() }; return requests }
    var formLoadCount: Int { lock.lock(); defer { lock.unlock() }; return formLoads }
    init() throws { listener = try NWListener(using: .tcp, on: .any) }
    func start() async throws -> URL {
        listener.newConnectionHandler = { [weak self] connection in
            guard let self else { connection.cancel(); return }
            connection.start(queue: self.queue)
            connection.receive(minimumIncompleteLength: 1, maximumLength: 8192) { [weak self] data, _, _, _ in
                guard let self else { connection.cancel(); return }
                let request = String(decoding: data ?? Data(), as: UTF8.self)
                let isFirstForm = request.hasPrefix("GET /form ")
                let isForm = isFirstForm || request.hasPrefix("GET /form/")
                self.lock.lock(); self.requests += 1; if isFirstForm { self.formLoads += 1 }; self.lock.unlock()
                let body = isForm
                    ? """
                    <!doctype html><meta name="viewport" content="width=device-width">
                    <title>Unsubmitted form</title><form><label>Draft <input></label>
                    <select><option value="one">One</option><option value="two">Two</option></select></form>
                    <div style="height:2400px"></div>
                    """
                    : "<!doctype html><title>Device landing</title><button>Trusted button</button>"
                let response = request.hasPrefix("GET /redirect ")
                    ? "HTTP/1.1 302 Found\r\nLocation: /landing\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                    : "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nCache-Control: no-store\r\nContent-Length: \(body.utf8.count)\r\nConnection: close\r\n\r\n\(body)"
                connection.send(content: Data(response.utf8), completion: .contentProcessed { _ in connection.cancel() })
            }
        }
        return try await withCheckedThrowingContinuation { continuation in
            listener.stateUpdateHandler = { [weak self] state in
                guard let self else { return }
                switch state {
                case .ready:
                    self.listener.stateUpdateHandler = nil
                    continuation.resume(returning: URL(string: "http://127.0.0.1:\(self.listener.port!.rawValue)")!)
                case .failed(let error):
                    self.listener.stateUpdateHandler = nil; continuation.resume(throwing: error)
                default: break
                }
            }
            listener.start(queue: queue)
        }
    }
    func stop() { listener.cancel() }
}

/// Nov 11 iPhone corrections: single-line address editing, human times and coalesced cache writes.
final class NativeNov11Tests: XCTestCase {
    @MainActor func testMetadataRefreshPreservesLocalReadingPositionWithoutPublishingIt() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), key = RemoteCrypto.random()
        let shared = SharedAppStore(cacheWriter: NativeSharedCacheWriter(), cacheRoot: root, cacheKey: { key })
        defer { shared.flushCachedState(); try? FileManager.default.removeItem(at: root) }
        let scope = "workspace:10000000-0000-4000-8000-000000000001:general", address = "https://example.test/article"
        func snapshot(_ revision: Int, url: String = address, title: String = "Article") -> JSON {
            .object(["revision": .number(Double(revision)), "tabs": .array([.object(["id": .string("browser"), "type": .string("browser"), "url": .string(url), "title": .string(title)])])])
        }
        shared.applyContentTabs(snapshot(1), scope: scope)
        let position = BrowserReadingPosition(url: address, x: 0, y: 420)
        shared.browserTabs[0].readingPosition = position
        shared.applyContentTabs(snapshot(2, title: "Updated title"), scope: scope)
        XCTAssertEqual(shared.browserTabs[0].readingPosition, position)
        XCTAssertEqual(shared.localContentTabs(scope).first?["readingPosition"], .null)
        shared.applyContentTabs(snapshot(3, url: "https://example.test/other"), scope: scope)
        XCTAssertNil(shared.browserTabs[0].readingPosition, "A new document must not inherit the old page offset")
    }
    @MainActor func testSingleLineAddressEditorStripsLineBreaksKeepsFixedHeightAndSubmits() {
        var text = "", focused = false, submitted = 0
        let longURL = "https://www.google.com/search?q=" + String(repeating: "abcdefghij", count: 400)
        let editor = NativeSingleLineAddressEditor(text: Binding(get: { text }, set: { text = $0 }), focused: Binding(get: { focused }, set: { focused = $0 }), sites: [], submit: { submitted += 1 })
        let coordinator = editor.makeCoordinator(), field = UITextField()
        field.text = longURL
        // A pasted value with line breaks becomes one line rather than a tall wrapped view.
        XCTAssertFalse(coordinator.textField(field, shouldChangeCharactersIn: NSRange(location: field.text!.utf16.count, length: 0), replacementString: "&x=1\nmore"))
        XCTAssertEqual(text, longURL + "&x=1more")
        XCTAssertFalse(coordinator.textFieldShouldReturn(field)); XCTAssertEqual(submitted, 1)
    }
    func testUploadProgressLabelsAndFraction() {
        var progress = NativeUploadProgress(total: 400, files: 2); progress.sent = 100
        XCTAssertEqual(progress.label, "Uploading 1 of 2 files · 25%")
        progress.file = 2; progress.sent = 400; XCTAssertEqual(progress.fraction, 1)
        progress.stage = "Sending message…"; XCTAssertEqual(progress.label, "Sending message…")
    }
    @MainActor func testConnectionHoldDefersBackgroundDisconnectUntilReleased() {
        let store = RemoteStore(connection: nil, cacheRoot: FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), legacyCredentials: false)
        store.connected = true
        let first = store.holdConnection()
        let last = store.holdConnection()
        store.activity(false)
        XCTAssertTrue(store.connected)
        first(); first()
        XCTAssertTrue(store.connected)
        last()
        XCTAssertFalse(store.connected)
    }
    func testHumanTimeFormatsInstantsAndKeepsInvalidText() {
        XCTAssertFalse(NativeHumanTime.text("2026-11-11T19:10:05.583Z").contains("T19:10"))
        XCTAssertFalse(NativeHumanTime.text("2026-11-11T19:10:00Z").contains("Z"))
        XCTAssertEqual(NativeHumanTime.text("Not recorded"), "Not recorded")
    }
    @MainActor func testLeavingForegroundDoesNotWaitForSlowCacheWrites() throws {
        // N11-24: iPhone watchdog kills (0x8BADF00D) came from waiting here for large writes.
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), key = RemoteCrypto.random()
        let writer = NativeSharedCacheWriter(writeFile: { data, url in Thread.sleep(forTimeInterval: 1.5); try NativeSharedCacheWriter.writeFile(data, url) })
        let shared = SharedAppStore(cacheWriter: writer, cacheRoot: root, cacheKey: { key })
        defer { try? FileManager.default.removeItem(at: root) }
        shared.selectChatChild("retained-child", for: "synthetic-chat")
        let started = Date(); shared.persistForBackground()
        XCTAssertLessThan(Date().timeIntervalSince(started), 0.5, "The main thread must not wait for cache writes")
        XCTAssertNil(shared.flushCachedState())
        let documents = try RemoteCrypto.open(String(contentsOf: root.appendingPathComponent("document-tabs.enc"), encoding: .utf8), key: key, aad: "proteus-mobile-document-tabs-v1")
        XCTAssertEqual(documents["selected"]["synthetic-chat"].string, "retained-child", "The queued write still completes")
    }
    func testSharedCacheWritesCoalesceWhileAWriteIsInProgress() async throws {
        let started = expectation(description: "first write started"), release = DispatchSemaphore(value: 0)
        let counter = NSLock(); var writes: [Data] = []
        let writer = NativeSharedCacheWriter(writeFile: { data, _ in
            counter.lock(); writes.append(data); let first = writes.count == 1; counter.unlock()
            if first { started.fulfill(); release.wait() }
        })
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let first = writer.save(url: url, snapshot: { Data("1".utf8) }, onFailure: { _ in })
        await fulfillment(of: [started], timeout: 5)
        let receipts = (2...20).map { value in writer.save(url: url, snapshot: { Data(String(value).utf8) }, onFailure: { _ in }) }
        release.signal()
        try await first.value(); for receipt in receipts { try await receipt.value() }
        counter.lock(); let recorded = writes; counter.unlock()
        XCTAssertEqual(recorded.map { String(decoding: $0, as: UTF8.self) }, ["1", "20"], "Waiting writes collapse into the newest snapshot")
    }
}
