import SwiftUI
import WebKit
import UniformTypeIdentifiers
import Security
import CryptoKit

private struct TeamListEditorItem: Identifiable { let id: String; let original: JSON }
struct TeamToolsView: View {
    @EnvironmentObject private var life: LifeStore
    var body: some View { NativeTeamDesignView().id(life.accountIdentity) }
}

struct TeamListEditor: View {
    @EnvironmentObject var life: LifeStore
    @EnvironmentObject var shared: SharedAppStore
    @Environment(\.dismiss) private var dismiss
    let original: JSON
    @State private var instructions = ""
    @State private var timezone = "UTC"
    @State private var name = ""
    @State private var member = ""
    @State private var mode = "random"
    @State private var title = ""
    @State private var url = ""
    @State private var members: [JSON] = []
    @State private var links: [JSON] = []
    @State private var saving = false
    var body: some View {
        NavigationStack {
            NativeForm {
                TextField("List name", text: $name).accessibilityIdentifier("standup-list-name")
                TextField("Instructions", text: $instructions, axis: .vertical).lineLimit(3...8).accessibilityIdentifier("standup-list-instructions")
                TextField("Time zone", text: $timezone).textInputAutocapitalization(.never).autocorrectionDisabled()
                Section("Roster") { ForEach(members.indices, id: \.self) { index in
                    VStack(alignment: .leading) {
                        TextField("Person name", text: Binding(get: { members[index]["name"].string }, set: { value in var fields = members[index].object; fields["name"] = .string(value); members[index] = .object(fields) })).accessibilityIdentifier("standup-member-" + members[index]["id"].string)
                        Picker("Position", selection: Binding(get: { members[index]["mode"].string }, set: { value in var fields = members[index].object; fields["mode"] = .string(value); members[index] = .object(fields) })) { Text("Random").tag("random"); Text("Fixed").tag("fixed") }.font(.caption)
                    }
                }.onDelete { members.remove(atOffsets: $0) }.onMove { members.move(fromOffsets: $0, toOffset: $1) }; TextField("Person", text: $member); Picker("Order", selection: $mode) { Text("Random").tag("random"); Text("Fixed").tag("fixed") }; Button("Add person") { members.append(.object(["id": .string(UUID().uuidString.lowercased()), "name": .string(member.trimmingCharacters(in: .whitespacesAndNewlines)), "mode": .string(mode)])); member = "" }.disabled(member.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty) }
                if !NativeDesignPreview.enabled { Section("Standup links") { ForEach(links, id: \.self) { item in Text(item["title"].string) }.onDelete { links.remove(atOffsets: $0) }; TextField("Link title", text: $title); TextField("https://…", text: $url).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled(); Button("Add link") { if let safe = SharedAppStore.safeURL(url) { links.append(.object(["id": .string(UUID().uuidString.lowercased()), "title": .string(title), "url": .string(safe.absoluteString)])); title = ""; url = "" } }.disabled(SharedAppStore.safeURL(url) == nil) } }
                if let error = shared.error { Text(error).foregroundStyle(.orange) }
                if original != .null { Button("Delete list", role: .destructive) { Task { if await shared.mutate(life, path: "/team-lists/" + original["id"].string, method: "DELETE", body: .object(["expectedRevision": original["revision"]])) != nil { dismiss() } } } }
            }.background(NativeTheme.background).navigationTitle(original == .null ? "Create list" : "Edit list").toolbar { Button("Cancel") { dismiss() }; Button("Save") { Task { saving = true; defer { saving = false }; var body = original.object; body.merge(["name": .string(name), "instructions": .string(instructions), "timezone": .string(timezone), "members": .array(members), "links": .array(links)]) { _, new in new }; if original != .null { body["expectedRevision"] = original["revision"] }; if await shared.mutate(life, path: "/team-lists" + (original == .null ? "" : "/" + original["id"].string), method: original == .null ? "POST" : "PUT", body: .object(body)) != nil { dismiss() } } }.disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || TimeZone(identifier: timezone) == nil || saving) }
        }.environment(\.editMode, .constant(.active)).onAppear { name = original["name"].string; instructions = original["instructions"].string; timezone = original["timezone"].string.isEmpty ? "UTC" : original["timezone"].string; members = original["members"].array; links = original["links"].array }
    }
}
struct StandupView: View {
    @EnvironmentObject var shared: SharedAppStore
    @State private var listID = ""
    var showListPicker = true
    var showLinks = true
    private var selection: Binding<String> { NativeDesignPreview.enabled ? $shared.selectedTeamListID : $listID }
    private var list: JSON { shared.lists.first { $0["id"].string == selection.wrappedValue } ?? shared.lists.first ?? .null }
    private var dayKey: String {
        var calendar = Calendar(identifier: .gregorian); calendar.timeZone = TimeZone(identifier: list["timezone"].string) ?? .current
        let date = calendar.dateComponents([.year, .month, .day], from: Date())
        return list["id"].string + ":\(date.year ?? 0)-\(date.month ?? 0)-\(date.day ?? 0)"
    }
    private var order: [JSON] { shared.standupOrders[dayKey] ?? [] }
    private var completed: Set<String> { shared.standupCompleted[dayKey] ?? [] }
    static func shuffled(_ members: [JSON]) -> [JSON] { var random = members.filter { $0["mode"].string != "fixed" }.shuffled(); return members.map { $0["mode"].string == "fixed" ? $0 : random.removeFirst() } }
    var body: some View { Group { if NativeDesignPreview.enabled { numberedRows } else { NativeList { rows } } }.onAppear { if selection.wrappedValue.isEmpty { selection.wrappedValue = shared.lists.first?["id"].string ?? "" } } }
    private var numberedRows: some View {
        Group {
            if showListPicker { Picker("Team list", selection: selection) { ForEach(shared.lists, id: \.self) { Text($0["name"].string).tag($0["id"].string) } } }
            Text(list["name"].string).font(.headline)
            Text((dayKey.components(separatedBy: ":").last ?? "") + " · " + list["timezone"].string).font(.caption).foregroundStyle(NativeTheme.muted)
            ForEach(Array((order.isEmpty ? list["members"].array : order).enumerated()), id: \.element) { index, person in
                HStack(alignment: .firstTextBaseline, spacing: 10) { Text("\(index + 1).").monospacedDigit().frame(minWidth: 24, alignment: .trailing); Text(person["name"].string) }
                    .foregroundStyle(.primary).listRowSeparator(.hidden).listRowInsets(EdgeInsets(top: 4, leading: 16, bottom: 4, trailing: 16)).accessibilityElement(children: .combine).accessibilityLabel("\(index + 1). " + person["name"].string).accessibilityIdentifier("standup-person-" + person["id"].string)
            }
            if !list["instructions"].string.isEmpty { Text(list["instructions"].string).font(.callout).foregroundStyle(NativeTheme.muted) }
            Button("Generate for today", systemImage: "arrow.triangle.2.circlepath") { shared.standupOrders[dayKey] = Self.shuffled(list["members"].array); shared.standupCompleted[dayKey] = [] }.frame(minHeight: 44).contentShape(Rectangle()).disabled(list["members"].array.isEmpty).accessibilityIdentifier("standup-generate")
        }
    }
    private var rows: some View {
        Group {
            if showListPicker { Picker("Team list", selection: selection) { ForEach(shared.lists, id: \.self) { Text($0["name"].string).tag($0["id"].string) } } }
            if !list["instructions"].string.isEmpty { Text(list["instructions"].string).font(.caption).foregroundStyle(NativeTheme.muted) }
            Button("Start / shuffle") { shared.standupOrders[dayKey] = Self.shuffled(list["members"].array); shared.standupCompleted[dayKey] = [] }.disabled(list["members"].array.isEmpty)
            ForEach(order.isEmpty ? list["members"].array : order, id: \.self) { person in Button { let id = person["id"].string; var next = completed; if next.contains(id) { next.remove(id) } else { next.insert(id) }; shared.standupCompleted[dayKey] = next } label: { Label(person["name"].string, systemImage: completed.contains(person["id"].string) ? "checkmark.circle.fill" : "circle").strikethrough(completed.contains(person["id"].string)) } }
            if showLinks { Section("Links") { ForEach(list["links"].array, id: \.self) { link in if let url = SharedAppStore.safeURL(link["url"].string) { Button(link["title"].string) { shared.open(url, title: link["title"].string) } } } } }
        }
    }
}
struct NativeNewTabAction {
    var title: String
    var symbol: String
    var enabled = true
    var replacesBlank = true
    var run: () -> Void
}
struct TeamBrowserView: View {
    @Environment(\.nativeTabStep) private var stepContainerTab
    @EnvironmentObject var destinations: DestinationStore
    @EnvironmentObject var life: LifeStore
    @EnvironmentObject var shared: SharedAppStore
    @EnvironmentObject private var phoneChrome: NativePhoneChrome
    @Environment(\.nativePhoneAreaActive) private var phoneAreaActive
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.nativeBackPreviewKey) private var backPreviewKey
    @State private var text = ""
    @State private var engine = "Google"
    @State private var overview = false
    @State private var historyDirection: Bool?
    @State private var ownerHistoryResults: [JSON]?
    @State private var historyIndex = NativeBrowserHistoryIndex([])
    @State private var historyIndexRevision = 0
    @State private var matchingHistory: [JSON] = []
    var scope = "team"
    var showTabs = true
    // A containing project/chat/main strip owns its selected child. Render that
    // identity directly rather than waiting for a second scoped-selection value.
    var tabID: String? = nil
    var orderedBrowserIDs: [String]? = nil
    var featureChrome = false
    var onBackToList: (() -> Void)? = nil
    var newTabOptions: [NativeNewTabAction] = []
    @FocusState private var homeAddressFocused: Bool
    @FocusState private var nativeAddressFocused: Bool
    @State private var phoneAddressFocused = false
    // The UIKit editor owns its responder. A SwiftUI FocusState without a
    // registered SwiftUI field resets and steals that responder during updates.
    private var addressFocused: Bool {
        get { NativePhonePreview.enabled ? phoneAddressFocused : nativeAddressFocused }
        nonmutating set { if NativePhonePreview.enabled { phoneAddressFocused = newValue } else { nativeAddressFocused = newValue } }
    }
    private var addressFocus: Binding<Bool> { Binding(get: { addressFocused }, set: { addressFocused = $0 }) }
    @State private var addressSites: [JSON] = []
    @State private var editingAddress = false
    private var tabs: [BrowserDescriptor] { shared.tabs(in: scope) }
    private var selectedID: String? { tabID ?? shared.selected(in: scope) }
    private var selectedTab: BrowserDescriptor? { tabs.first { $0.id == selectedID } }
    private var navigation: BrowserNavigationState { shared.browserNavigation[selectedID ?? ""] ?? BrowserNavigationState() }
    private var hasBackPage: Bool { selectedID.map { shared.hasBrowserHistory($0, back: true) } ?? false }
    private var hasForwardPage: Bool { selectedID.map { shared.hasBrowserHistory($0, back: false) } ?? false }
    private var displayedAddress: String { selectedTab.map { shared.displayedBrowserAddress($0) } ?? "" }
    private var historyRemote: RemoteStore? { selectedTab?.ownerHostId.flatMap { destinations.remote(for: $0) } ?? destinations.selected }
    private var availableHistory: [JSON] {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--synthetic-address-recents") { return shared.recentHistory }
        #endif
        return (ownerHistoryResults ?? []) + shared.browserRecentVisits(host: selectedTab?.ownerHostId ?? historyRemote?.connection?.hostId, profile: selectedTab?.profileId ?? "default")
    }
    private var historyAvailability: String {
        guard let remote = historyRemote, let host = remote.connection?.hostId else { return "Choose a computer for owner history. Saved navigation remains on this device." }
        return shared.historyStatus[host] ?? (remote.connected ? "History from " + remote.displayName + ". Each tab keeps its own navigation list." : "Offline · cached last 30 days and saved navigation only")
    }
    private var historySearchIdentity: String { [selectedID ?? "", text, String(addressFocused || homeAddressFocused), String(historyIndexRevision)].joined(separator: "|") }
    private var accountRefreshIdentity: String { [scope, selectedID ?? "", life.accountIdentity, String(addressFocused)].joined(separator: ":") }

    @ViewBuilder private func browserTabMenu(_ tab: BrowserDescriptor) -> some View {
                            NativeBrowserTabActions(id: tab.id)
                            Button("Move left", systemImage: "arrow.left") { shared.shiftBrowser(tab.id, by: -1) }.disabled(tabs.first?.id == tab.id)
                            Button("Move right", systemImage: "arrow.right") { shared.shiftBrowser(tab.id, by: 1) }.disabled(tabs.last?.id == tab.id)
                            }
    private func browserTabChip(_ tab: BrowserDescriptor) -> some View {
                    HStack(spacing: 8) {
                        NativeTabSelectButton(id: tab.id) { shared.select(tab.id, in: scope) } label: { NativeContentTabLabel(title: shared.browserLabel(tab), symbol: "globe", icon: shared.browserFavicon(tab.id)) }
                            .lineLimit(1).accessibilityIdentifier("browser-tab-select-" + tab.id).accessibilityLabel(tab.title.isEmpty ? "New tab" : tab.title)
                            .accessibilityValue(selectedID == tab.id ? "Active" : "Inactive")
                            .accessibilityAddTraits(selectedID == tab.id ? .isSelected : [])
                        Button { shared.close(tab.id) } label: { Image(systemName: "xmark").font(.caption2) }.accessibilityLabel("Close " + (tab.title.isEmpty ? "browser tab" : tab.title))
                    }.padding(12).background(selectedID == tab.id ? NativeTheme.accent.opacity(0.08) : .clear)
                        .overlay(alignment: .bottom) { Rectangle().fill(selectedID == tab.id ? NativeTheme.accent : .clear).frame(height: 2) }.id(tab.id)
                        .draggable(tab.id).dropDestination(for: String.self) { ids, _ in guard let source = ids.first, tabs.contains(where: { $0.id == source }) else { return false }; shared.moveBrowser(source, before: tab.id); return true }
.contextMenu { browserTabMenu(tab) }
    }
    @ViewBuilder private var browserTabStrip: some View {
            if showTabs && (!NativePhonePreview.enabled || !phoneChrome.controlsHidden) { HStack(spacing: 0) { NativeTabStrip(ids: tabs.map(\.id), selection: selectedID, revealRevision: phoneChrome.tabRevealRevision(in: scope, selection: selectedID)) { HStack(spacing: 0) {
                ForEach(tabs) { tab in
                    browserTabChip(tab)
                    Divider().frame(height: 24)
                }
            }.buttonStyle(.plain) }.scrollIndicators(.hidden)
                Button { shared.open(nil, scope: scope) } label: { Image(systemName: "plus") }.padding(12).accessibilityLabel("Add tab").accessibilityIdentifier("browser-new-tab")
            }.nativeTabBar()
            }
    }
    // Bound SwiftUI inference separately from the asynchronous lifecycle modifiers.
    private var browserContent: some View {
        VStack(spacing: 0) {
            browserTabStrip
            if !NativePhonePreview.enabled || !phoneChrome.controlsHidden {
                Divider()
                if NativePhonePreview.enabled { phoneAddress } else { toolbar }
                if addressFocused { recentSites }
                Divider()
            }
            if let id = selectedID, let date = shared.browserSavedPages[id] {
                HStack { Text("Saved copy · " + date.formatted(date: .abbreviated, time: .shortened)); Spacer(); if !featureChrome { Button("Refresh") { shared.refreshBrowser(id) } } }.font(.caption).padding(8).background(NativeTheme.surface).accessibilityIdentifier("browser-saved-copy")
            }
            if let notice = shared.downloadNotice {
                HStack { Button(notice) { showDownloads = true }; Spacer(); Button("Dismiss", systemImage: "xmark") { shared.downloadNotice = nil }.labelStyle(.iconOnly) }
                    .font(.caption).padding(8).background(NativeTheme.surface).accessibilityIdentifier("browser-download-started")
            }
            if !shared.downloads.isEmpty { HStack { ProgressView().accessibilityLabel("Downloading linked file"); Button("Cancel download") { for transfer in Array(shared.downloads.values) { transfer.cancel() } } }.padding(8) }
            Group {
                if let tab = selectedTab, !shared.profileAvailable(tab.profileId) { ContentUnavailableView("Profile unavailable", systemImage: "person.crop.circle.badge.exclamationmark", description: Text("Sign in and refresh browser profiles in Preferences to resume this tab.")) } else if let tab = selectedTab, tab.url != nil { if shared.unloadedBrowsers.contains(tab.id) { ContentUnavailableView { Label("Page unloaded", systemImage: "pause.circle").foregroundStyle(NativePalette.shared.color("text")) } actions: { Button("Load tab") { shared.reload(tab.id); shared.touch(tab.id) }.buttonStyle(.borderedProminent).tint(NativeTheme.accent) }.frame(maxWidth: .infinity, maxHeight: .infinity).background(NativePalette.shared.color("background")).contentShape(Rectangle())
                    // N11-31: an unloaded page has no web view; pinch to the tab overview still works.
                    .gesture(MagnifyGesture().onChanged { value in if NativeDesignPreview.enabled, value.magnification < 0.98 { phoneChrome.pinch(value.magnification) } }.onEnded { value in
                        let committed = value.magnification < 0.75
                        if NativeDesignPreview.enabled { phoneChrome.finishPinch(committed: committed) } else if committed { showOverview() }
                    }) } else { NativeBrowser(tab: tab, pullToRefresh: featureChrome, onOverview: { showOverview() }, onChromeToggle: NativePhonePreview.enabled && !featureChrome ? {
                        guard phoneAreaActive, phoneChrome.browserSurfaceScope == scope, selectedID == tab.id else { return }
                        addressFocused = false; phoneChrome.toggleControls()
                    } : nil, onChromeVisibility: NativePhonePreview.enabled && !featureChrome ? { hidden in
                        guard phoneAreaActive, phoneChrome.browserSurfaceScope == scope, selectedID == tab.id else { return }
                        if hidden { addressFocused = false }; phoneChrome.setControlsHidden(hidden)
                    } : nil, onPinchChanged: NativeDesignPreview.enabled ? { phoneChrome.pinch($0) } : nil, onPinchEnded: NativeDesignPreview.enabled ? { phoneChrome.finishPinch(committed: $0) } : nil).id(tab.id) } }
                else { home.simultaneousGesture(MagnificationGesture().onEnded { scale in if scale < 0.75 { showOverview() } }) }
            // The browser owns the content-edge swipe. Project Back is available
            // after both saved and live WebKit history are exhausted.
            }.modifier(NativePageSwipe(enabled: phoneAreaActive, phone: NativePhonePreview.enabled, blockBack: onBackToList == nil && !hasBackPage, blockForward: !hasForwardPage, back: {
                guard let id = selectedID, !shared.isTwoFingerNavigation(id) else { return }
                if shared.hasBrowserHistory(id, back: true) { shared.goBack(id) } else { onBackToList?() }
            }, forward: {
                guard let id = selectedID, !shared.isTwoFingerNavigation(id), shared.hasBrowserHistory(id, back: false) else { return }
                shared.goForward(id)
            }, backPreview: {
                guard let id = selectedID else { return nil }
                if shared.hasBrowserHistory(id, back: true) { return shared.adjacentPageImage(id, back: true) }
                return backPreviewKey.flatMap(NativeScreenMemory.image)
            }, forwardPreview: { selectedID.flatMap { shared.adjacentPageImage($0, back: false) } }))
        }.safeAreaInset(edge: .bottom, spacing: 0) {
            // The shell respects the measured safe area; controls stay above the home indicator.
            if NativePhonePreview.enabled { phoneBrowserControls.fixedSize(horizontal: false, vertical: true).padding(.bottom, addressFocused || homeAddressFocused ? 0 : -10).background(NativeTheme.rail.ignoresSafeArea(edges: .bottom)) }
        }
        // iPhone controls extend into the home-indicator area; allow that overflow only.
        .scaleEffect(overview && !reduceMotion ? 0.94 : 1).opacity(overview ? 0.5 : 1).clipShape(NativeBottomOverflowClip(bottom: NativePhonePreview.enabled ? 64 : 0))
        .overlay {
            if overview { BrowserTabOverview(scope: scope, onClose: { withAnimation(reduceMotion ? .easeOut(duration: 0.12) : .spring(response: 0.32, dampingFraction: 0.86)) { overview = false } })
                .transition(reduceMotion ? .opacity : .scale(scale: 0.88).combined(with: .opacity)).zIndex(1) }
        }
        .popover(isPresented: $showDownloads) { NativeDownloadsView().frame(idealWidth: 440, idealHeight: 420) }
        .nativeSheet(isPresented: $showCertificate) { if let tab = selectedTab { NativeCertificateView(view: shared.webView(tab)) } }
        .nativeSheet(isPresented: Binding(get: { historyDirection != nil }, set: { if !$0 { historyDirection = nil } })) {
            navigationHistorySheet
        }
    }
    var body: some View {
        browserContent
        .background(NativeTheme.rail.ignoresSafeArea(edges: .bottom))
        .task(id: selectedID) {
            if let id = selectedID {
                // Unloaded pages keep navigation available; Load tab is the explicit residency action.
                if tabID != nil, shared.selected(in: scope) != id { shared.select(id, in: scope, activateMainBrowser: false) }
                shared.assignBrowserOwner(id, host: destinations.selected?.connection?.hostId)
                if NativeDesignPreview.enabled && phoneAreaActive { phoneChrome.currentID = "browser:" + id; phoneChrome.controlsHidden = false; phoneChrome.browserOwnsBack = hasBackPage }
            }
            if let remote = historyRemote { await shared.flushHistory(remote) }
        }
        .task(id: "completion:" + historySearchIdentity) {
            guard addressFocused || homeAddressFocused else { addressSites = []; return }
            addressSites = historyIndex.sites
            do { try await Task.sleep(for: .milliseconds(100)) } catch { return }
            guard selectedTab?.incognito != true, let remote = historyRemote, remote.connected else { return }
            do {
                let response = try await remote.request("browser.history.suggest", ["query": .string(text), "profileId": .string(selectedTab?.profileId ?? "default"), "limit": .number(100)])
                guard !Task.isCancelled else { return }; addressSites = response["items"].array
            } catch { /* Cached retained origins remain available offline. */ }
        }
        .task(id: historySearchIdentity) {
            guard addressFocused || selectedTab?.url == nil else { return }
            do { try await Task.sleep(for: .milliseconds(200)) } catch { return }
            let query = text.trimmingCharacters(in: .whitespacesAndNewlines)
            let index = historyIndex
            let local = await Task.detached(priority: .userInitiated) { index.matching(query) }.value
            guard !Task.isCancelled else { return }
            matchingHistory = local
            guard selectedTab?.incognito != true, let remote = historyRemote else { return }
            let result = await shared.queryHistory(remote, profileId: selectedTab?.profileId ?? "default", query: query, from: query.isEmpty ? Date().addingTimeInterval(-30 * 86400) : nil)
            guard !Task.isCancelled else { return }
            if result != .null {
                let rows = result["items"].array + local
                let matches = await Task.detached(priority: .userInitiated) { NativeBrowserHistoryIndex(rows).matching(query) }.value
                guard !Task.isCancelled else { return }; matchingHistory = matches
            }
        }
        .onAppear { if NativePhonePreview.enabled && phoneAreaActive { phoneChrome.browserSurfaceScope = scope }; if tabs.isEmpty && showTabs { shared.open(nil, scope: scope) }; text = displayedAddress; engine = ["google": "Google", "duckduckgo": "DuckDuckGo", "bing": "Bing"][shared.snapshot["preferences"]["searchEngine"].string] ?? "Google"; if NativePhonePreview.enabled { editingAddress = false } else { addressFocused = false } }
        .onChange(of: selectedTab.map { shared.unloadedBrowsers.contains($0.id) } ?? false) { _, unloaded in if unloaded { phoneChrome.setControlsHidden(false) } }
        .onChange(of: selectedID) { _, _ in text = displayedAddress; if NativePhonePreview.enabled { editingAddress = false } else { addressFocused = false } }
        .task(id: accountRefreshIdentity) {
            guard addressFocused || selectedTab?.url == nil else { return }
            // Copy once per editing session. Never flatten all tab backstacks or
            // parse/sort the owner's complete history on each text-field update.
            ownerHistoryResults = nil
            let rows = availableHistory
            let index = await Task.detached(priority: .userInitiated) { NativeBrowserHistoryIndex(rows) }.value
            guard !Task.isCancelled else { return }
            historyIndex = index; historyIndexRevision += 1
            await shared.refresh(life)
            guard !Task.isCancelled else { return }
            let refreshed = availableHistory
            if refreshed != rows {
                let updated = await Task.detached(priority: .userInitiated) { NativeBrowserHistoryIndex(refreshed) }.value
                guard !Task.isCancelled else { return }; historyIndex = updated; historyIndexRevision += 1
            }
        }
        .onChange(of: addressFocused) { _, focused in if NativePhonePreview.enabled && !focused { editingAddress = false } }
        .onChange(of: phoneChrome.overview) { _, visible in
            if visible { addressFocused = false; homeAddressFocused = false; editingAddress = false }
        }
        .onChange(of: navigation.url) { _, url in if !addressFocused && !url.isEmpty { text = url } }
        .onChange(of: hasBackPage, initial: true) { _, value in if NativePhonePreview.enabled && phoneAreaActive { phoneChrome.browserOwnsBack = value } }
        .onChange(of: phoneAreaActive) { _, active in if NativePhonePreview.enabled { if active { phoneChrome.browserSurfaceScope = scope } else if phoneChrome.browserSurfaceScope == scope && phoneChrome.currentID == selectedID.map({ "browser:" + $0 }) { phoneChrome.browserSurfaceScope = nil; phoneChrome.browserOwnsBack = false } }; if NativePhonePreview.enabled && active { phoneChrome.currentID = selectedID.map { "browser:" + $0 } ?? ""; phoneChrome.browserOwnsBack = hasBackPage } }
        .task(id: selectedID) { while !Task.isCancelled { do { try await Task.sleep(for: .seconds(20)) } catch { return }; guard phoneAreaActive else { continue }; if let selectedID { shared.scheduleBrowserPreview(selectedID) } } }
        .onDisappear {
            if NativeDesignPreview.enabled, let selectedID, phoneChrome.currentID == "browser:" + selectedID, phoneChrome.browserSurfaceScope == scope {
                phoneChrome.browserOwnsBack = false
                phoneChrome.browserSurfaceScope = nil
            }
        }
    }
    private var navigationHistorySheet: some View {
            NavigationStack {
                NativeList {
                    if let id = selectedID, let tab = selectedTab {
                        let back = shared.browserHistory(id, back: true), forward = shared.browserHistory(id, back: false)
                        if tab.url != nil {
                            Section("Current page") { Label(navigation.title.isEmpty ? shared.browserLabel(tab) : navigation.title, systemImage: "checkmark"); Text(displayedAddress).font(.caption).foregroundStyle(NativeTheme.muted) }
                        }
                        if !back.isEmpty { Section("Back") { ForEach(back, id: \.self) { item in Button(item.title ?? item.url.absoluteString) { if shared.goBrowserHistory(item, in: id) { historyDirection = nil } }.accessibilityIdentifier("browser-history-back-\(item.index)") } } }
                        if !forward.isEmpty { Section("Forward") { ForEach(forward, id: \.self) { item in Button(item.title ?? item.url.absoluteString) { if shared.goBrowserHistory(item, in: id) { historyDirection = nil } }.accessibilityIdentifier("browser-history-forward-\(item.index)") } } }
                        if let history = tab.history, history.entries.indices.contains(history.index), let requested = history.entries[history.index].requestedURL, let original = URL(string: requested) { Button("Open originally requested address") { _ = shared.navigate(original, in: id); historyDirection = nil } }
                        if back.isEmpty && forward.isEmpty { Text("No previous or next pages yet.").foregroundStyle(NativeTheme.muted) }
                    }
                }.navigationTitle("Navigation history").toolbar { Button("Done") { historyDirection = nil } }
            }.tint(NativeTheme.accent)
    }
    private func showOverview() {
        addressFocused = false; homeAddressFocused = false; editingAddress = false
        if NativeDesignPreview.enabled { if let selectedID { phoneChrome.currentID = "browser:" + selectedID }; phoneChrome.showTabs?(); return }
        if let selectedID { shared.captureBrowserPreview(selectedID, beforeTransition: true) }
        withAnimation(reduceMotion ? .easeOut(duration: 0.12) : .spring(response: 0.32, dampingFraction: 0.86)) { overview = true }
    }
    @State private var showDownloads = false
    @State private var showCertificate = false
    private var phoneAddress: some View {
        HStack(alignment: .top, spacing: 6) {
            ZStack(alignment: .leading) {
                if editingAddress {
                    NativeSingleLineAddressEditor(text: $text, focused: addressFocus, sites: addressSites, submit: { navigate() })
                        .onAppear { addressFocused = true }
                        .modifier(NativeAddressGhost(text: $text, sites: addressSites, focused: addressFocused, submit: { navigate() }))
                } else {
                    NativeScrollingAddressLabel(text: text, edit: { editingAddress = true }, swipe: { value in
                            guard let direction = NativeAddressSwipe.direction(x: value.translation.width, y: value.translation.height) else { return }
                            if let stepContainerTab { stepContainerTab(direction) }
                            else if let selectedID, let index = tabs.firstIndex(where: { $0.id == selectedID }), tabs.indices.contains(index + direction) { shared.select(tabs[index + direction].id, in: scope) }
                        }).accessibilityIdentifier("browser-address")
                        .frame(maxWidth: .infinity, alignment: .leading).clipped()
                        .mask(LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.9), .init(color: .clear, location: 1)], startPoint: .leading, endPoint: .trailing))
                }
            }.font(.system(size: 14)).padding(10).frame(minHeight: 44).background(NativePalette.shared.color("input"), in: RoundedRectangle(cornerRadius: 8))
            if editingAddress { Button(action: { navigate() }) { Image(systemName: "arrow.turn.down.left").frame(width: 44, height: 44) }.accessibilityLabel("Go to address or search").accessibilityIdentifier("browser-go") }
        }.padding(.horizontal, 10).padding(.vertical, 7).background(NativeTheme.rail)
    }
    private func stepBrowserTab(_ direction: Int) {
        if let stepContainerTab { stepContainerTab(direction) }
        else if let selectedID, let index = tabs.firstIndex(where: { $0.id == selectedID }), tabs.indices.contains(index + direction) { shared.select(tabs[index + direction].id, in: scope) }
    }
    private var phoneBrowserControls: some View {
        HStack(spacing: 0) {
            if !featureChrome {
            Button { if let id = selectedID { shared.goBack(id) } } label: { Image(systemName: "chevron.left").frame(maxWidth: .infinity).frame(height: 38).contentShape(Rectangle()) }
                .disabled(!hasBackPage).accessibilityLabel("Back").accessibilityIdentifier("browser-back")
                .highPriorityGesture(LongPressGesture(minimumDuration: 0.45).onEnded { _ in historyDirection = true })
            Button { if let id = selectedID { shared.goForward(id) } } label: { Image(systemName: "chevron.right").frame(maxWidth: .infinity).frame(height: 38).contentShape(Rectangle()) }
                .disabled(!hasForwardPage).accessibilityLabel("Forward").accessibilityIdentifier("browser-forward")
                .highPriorityGesture(LongPressGesture(minimumDuration: 0.45).onEnded { _ in historyDirection = false })
            Button { if let id = selectedID { navigation.isLoading ? shared.stopBrowser(id) : shared.refreshBrowser(id) } } label: { Image(systemName: navigation.isLoading ? "xmark" : "arrow.clockwise").frame(maxWidth: .infinity).frame(height: 38).contentShape(Rectangle()) }.disabled(selectedTab?.url == nil).accessibilityLabel(navigation.isLoading ? "Stop loading" : "Refresh page").accessibilityIdentifier("browser-refresh")
            }
            Button { if let tab = selectedTab { shared.webView(tab).findInteraction?.presentFindNavigator(showingReplace: false) } } label: { Image(systemName: "magnifyingglass").frame(maxWidth: .infinity).frame(height: 38).contentShape(Rectangle()) }.disabled(selectedTab?.url == nil).accessibilityLabel("Find in page").accessibilityIdentifier("browser-find")
            Menu {
                NativeBrowserMoreMenuContent(model: moreMenuModel, store: shared, tabActions: { id in NativeBrowserTabActions(id: id, orderedBrowserIDs: orderedBrowserIDs) }, actions: moreMenuActions).equatable()
            } label: { Image(systemName: "ellipsis.circle").frame(maxWidth: .infinity).frame(height: 38).contentShape(Rectangle()) }.accessibilityLabel("More browser options").accessibilityIdentifier("phone-browser-more")
            if !featureChrome { Button { showOverview() } label: { NativeTabOverviewIcon().frame(maxWidth: .infinity).frame(height: 38).contentShape(Rectangle()) }.accessibilityLabel("Tab overview").accessibilityIdentifier("browser-tab-overview") }
        }.nativeAdjacentTabSwipe(fallback: stepBrowserTab).buttonStyle(.plain).font(.system(size: 19)).foregroundStyle(NativeTheme.accent).background(NativeTheme.rail.ignoresSafeArea(edges: .bottom)).overlay(alignment: .top) { Divider() }
    }
    private var moreMenuModel: NativeBrowserMoreMenuModel {
        let tab = selectedTab
        return NativeBrowserMoreMenuModel(
            tabID: tab?.id, hasPage: tab?.url != nil, scale: tab.map { shared.pageScale($0) } ?? 100,
            blockVideoAutoplay: shared.blockVideoAutoplay, controlsHidden: phoneChrome.controlsHidden, featureChrome: featureChrome,
            profiles: shared.browserProfiles.map { NativeBrowserMoreMenuModel.Profile(id: $0["id"].string, name: $0["name"].string) }, orderedBrowserIDs: orderedBrowserIDs)
    }
    private var moreMenuActions: NativeBrowserMoreMenuActions {
        NativeBrowserMoreMenuActions(
            showHistory: { historyDirection = true }, showDownloads: { showDownloads = true }, showCertificate: { showCertificate = true },
            toggleControls: { addressFocused = false; phoneChrome.toggleControls() }, showDrawer: { phoneChrome.drawer = true },
            openProfileTab: { profile in shared.open(nil, scope: scope, profileId: profile) })
    }
    @ViewBuilder private var pageOptions: some View {
        if let tab = selectedTab, tab.url != nil {
            ControlGroup {
                Button("Decrease page scale", systemImage: "minus") { shared.adjustPageScale(tab.id, delta: -10) }.disabled(shared.pageScale(tab) <= 25)
                Button("\(shared.pageScale(tab))%") { shared.adjustPageScale(tab.id, delta: 0) }.accessibilityLabel("Page scale \(shared.pageScale(tab)) percent. Reset to 100 percent")
                Button("Increase page scale", systemImage: "plus") { shared.adjustPageScale(tab.id, delta: 10) }.disabled(shared.pageScale(tab) >= 500)
            }
            Toggle("Block video autoplay in all tabs", isOn: Binding(get: { shared.blockVideoAutoplay }, set: shared.setBlockVideoAutoplay))
            Button("View certificate information", systemImage: "lock.shield") { showCertificate = true }
        }
    }
    private var toolbar: some View {
        let chrome = NativeTheme.tabBackground
        let field = NativeTheme.input
        let control = colorScheme == .dark ? Color(red: 167 / 255, green: 182 / 255, blue: 172 / 255) : Color(red: 78 / 255, green: 102 / 255, blue: 85 / 255)
        return HStack(spacing: 2) {
            if !NativePadPreview.enabled { Button { showDownloads = true } label: { Image(systemName: shared.downloads.isEmpty ? "arrow.down.circle" : "arrow.down.circle.fill").frame(minWidth: 44, minHeight: 44) }.accessibilityLabel("Downloads") }
            if !featureChrome {
            Button { if let id = selectedID { shared.goBack(id) } } label: { Image(systemName: "chevron.left").frame(minWidth: 44, minHeight: 44) }
                .frame(width: 44, height: 44).contentShape(Rectangle()).disabled(!hasBackPage).accessibilityLabel("Back").accessibilityIdentifier("browser-back")
                .highPriorityGesture(LongPressGesture(minimumDuration: 0.45).onEnded { _ in historyDirection = true })
            Button { if let id = selectedID { shared.goForward(id) } } label: { Image(systemName: "chevron.right").frame(minWidth: 44, minHeight: 44) }
                .frame(width: 44, height: 44).contentShape(Rectangle()).disabled(!hasForwardPage).accessibilityLabel("Forward").accessibilityIdentifier("browser-forward")
                .highPriorityGesture(LongPressGesture(minimumDuration: 0.45).onEnded { _ in historyDirection = false })
            Button { if let id = selectedID { navigation.isLoading ? shared.stopBrowser(id) : shared.refreshBrowser(id) } } label: { Image(systemName: navigation.isLoading ? "xmark" : "arrow.clockwise").frame(minWidth: 44, minHeight: 44) }.frame(width: 44, height: 44).contentShape(Rectangle()).disabled(selectedTab?.url == nil).accessibilityLabel(navigation.isLoading ? "Stop loading" : "Refresh page").accessibilityIdentifier("browser-refresh")
            }
            TextField("Search or enter URL", text: $text).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.webSearch).submitLabel(.go).focused($nativeAddressFocused)
                .modifier(NativeAddressGhost(text: $text, sites: addressSites, focused: addressFocused, submit: { navigate() }))
                .font(.system(size: 14)).foregroundStyle(colorScheme == .dark ? Color.white : Color.primary).padding(.horizontal, 10).frame(height: 34).background(field, in: RoundedRectangle(cornerRadius: 6)).accessibilityIdentifier("browser-address")
            Button { if let tab = selectedTab { shared.webView(tab).findInteraction?.presentFindNavigator(showingReplace: false) } } label: { Image(systemName: "magnifyingglass") }.accessibilityLabel("Find in page").keyboardShortcut("f", modifiers: .command).disabled(selectedTab?.url == nil)
            Button(action: { navigate() }) { Image(systemName: "arrow.turn.down.left") }.frame(width: 44, height: 44).contentShape(Rectangle()).disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty).accessibilityLabel("Go to address or search").accessibilityIdentifier("browser-go")
            if NativePadPreview.enabled {
                Menu { pageOptions; Button("Downloads", systemImage: "arrow.down.circle") { showDownloads = true }; Button("Navigation history", systemImage: "clock.arrow.circlepath") { historyDirection = true }.accessibilityIdentifier("browser-navigation-history") } label: { Image(systemName: "ellipsis.circle").frame(width: 44, height: 44) }.accessibilityLabel("More browser options").accessibilityIdentifier("browser-more")
            } else { Button { historyDirection = true } label: { Image(systemName: "clock.arrow.circlepath") }.frame(width: 44, height: 44).accessibilityLabel("Navigation history").accessibilityIdentifier("browser-navigation-history") }
            if !featureChrome { Button { showOverview() } label: { NativeTabOverviewIcon() }.frame(width: 44, height: 44).contentShape(Rectangle()).accessibilityLabel("Tab overview").accessibilityIdentifier("browser-tab-overview") }
        }.buttonStyle(.plain).foregroundStyle(control).font(.system(size: 14, weight: .medium))
            .padding(.horizontal, 4).padding(.vertical, 2)
            .frame(minHeight: 44).background(chrome)
    }
    private var recentSites: some View {
        let query = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let items = matchingHistory
        return ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .firstTextBaseline) { Text("Recent sites").font(.subheadline.weight(.semibold)); Text(historyAvailability).font(.caption2).foregroundStyle(NativeTheme.muted).lineLimit(2); Spacer(minLength: 0) }.padding(12)
                if query.contains(where: \.isWhitespace) {
                    ForEach([engine] + ["Google", "DuckDuckGo", "Bing"].filter { $0 != engine }, id: \.self) { choice in
                        Button("Search with " + choice + (choice == engine ? " · default" : "")) { navigate(searchEngine: choice) }.padding(.horizontal, 12).padding(.vertical, 8)
                    }
                }
                if items.isEmpty, !query.isEmpty { Text("No matching available history.").foregroundStyle(NativeTheme.muted).padding(12) }
                else if items.isEmpty, shared.snapshot != .null, life.credential?.appAuthorized == true, shared.error == nil, !shared.busy { Text("No recent sites yet.").foregroundStyle(NativeTheme.muted).padding(12) }
                ForEach(items, id: \.self) { item in
                    Button { text = item["url"].string; navigate() } label: {
                        HStack(spacing: 10) { NativeHistorySiteIcon(item: item); VStack(alignment: .leading, spacing: 4) {
                            Text(item["title"].string.isEmpty ? item["url"].string : item["title"].string).font(.subheadline).lineLimit(1)
                            Text(item["url"].string).font(.caption).foregroundStyle(NativeTheme.muted).lineLimit(1)
                            Text(BrowserHistoryRows.details(item, timeZone: .current, locale: .current)).font(.caption).foregroundStyle(NativeTheme.muted).lineLimit(1)
                        }.frame(maxWidth: .infinity, alignment: .leading) }.padding(.horizontal, 12).padding(.vertical, 10).contentShape(Rectangle())
                    }.buttonStyle(.plain).accessibilityIdentifier("browser-recent-" + item["id"].string)
                    Divider()
                }
            }
        }.frame(maxHeight: 240).background(NativeTheme.surface).accessibilityIdentifier("browser-recent-sites")
    }
    private var homeActions: [NativeNewTabAction] {
        if selectedTab?.incognito == true { return [] }
        let profiles = shared.browserProfiles.map { profile in
            let id = profile["id"].string, current = selectedTab?.profileId == id
            return NativeNewTabAction(title: "Browser · " + profile["name"].string, symbol: "globe", replacesBlank: !current, run: { if current { homeAddressFocused = true } else { shared.open(nil, scope: scope, profileId: id) } })
        }
        let privateAction = NativeNewTabAction(title: "Incognito", symbol: "eye.slash", replacesBlank: false, run: { if let id = selectedID { shared.makeBlankIncognito(id) } else { shared.open(nil, scope: scope, incognito: true) } })
        let browsers = profiles + [privateAction]
        let unsupported = newTabOptions.contains(where: { $0.title == "Markdown file" }) ? [] :
            [NativeNewTabAction(title: "Markdown file", symbol: "doc.text", enabled: false, run: {})]
        if scope == "main" {
            let terminal = NativeNewTabAction(title: "Terminal on host", symbol: "terminal", enabled: destinations.selected?.connected == true, replacesBlank: false, run: { phoneChrome.newMainResource?("terminal") })
            return browsers + unsupported + [terminal] + mainHomeActions
        }
        return browsers + unsupported + newTabOptions
    }
    private var mainHomeActions: [NativeNewTabAction] {
        let messaging = life.instantMessagesSettings["enabled"].bool && life.instantMessagesSettings["available"].bool
            ? [NativeNewTabAction(title: "Instant Messages", symbol: "bubble.left.and.bubble.right", run: { phoneChrome.newMainResource?("instant-message") })] : []
        return messaging + [
            NativeNewTabAction(title: "Remote Desktop", symbol: NativeTabSymbol.remoteDesktop, replacesBlank: false, run: { phoneChrome.newRemoteDesktop?(selectedID) }),
            NativeNewTabAction(title: "Reminders", symbol: "checklist", run: { phoneChrome.newMainResource?("reminder") }),
            NativeNewTabAction(title: "Scratch", symbol: "note.text", replacesBlank: false, run: { phoneChrome.newMainResource?("scratch") }),
            NativeNewTabAction(title: "Workspace files", symbol: "folder", replacesBlank: false, run: { phoneChrome.newMainResource?("files") }),
            NativeNewTabAction(title: "New chat", symbol: "bubble.left.and.bubble.right", enabled: destinations.selected?.connected == true, run: { phoneChrome.newMainChat?(false) }),
            NativeNewTabAction(title: "Internet Search", symbol: "magnifyingglass", enabled: destinations.selected?.connected == true, run: { phoneChrome.newMainChat?(true) }),
        ]
    }
    private var home: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Text(selectedTab?.incognito == true ? "Incognito" : "New Tab").font(.largeTitle.bold())
                if selectedTab?.incognito == true { Label("This session is cleared when its last tab closes. Shared history is read-only here. No downloads or saved tab state.", systemImage: "eye.slash").font(.callout).foregroundStyle(NativeTheme.muted) }
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 130))], spacing: 12) {
                    ForEach(Array(homeActions.enumerated()), id: \.offset) { _, action in
                        Button {
                            if action.replacesBlank, let old = selectedID { shared.close(old) }
                            action.run()
                        } label: {
                            VStack(alignment: .leading, spacing: 10) {
                                NativeTabSymbol.image(action.symbol, size: 22).font(.title2)
                                Text(action.title).font(.subheadline.weight(.semibold)).foregroundStyle(NativeTheme.tabTitle)
                            }
                            .frame(maxWidth: .infinity, minHeight: 70, alignment: .leading)
                            .padding(14)
                            .background(NativeTheme.surface, in: RoundedRectangle(cornerRadius: 12))
                            .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(NativeTheme.line).allowsHitTesting(false) }
                            .opacity(action.enabled ? 1 : 0.4)
                        }
                        .buttonStyle(.plain)
                        .disabled(!action.enabled)
                        .accessibilityIdentifier("new-tab-action-" + action.title)
                    }
                }
                HStack {
                    TextField("https://example.com", text: $text).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.webSearch).submitLabel(.go).focused($homeAddressFocused).modifier(NativeAddressGhost(text: $text, sites: addressSites, focused: homeAddressFocused, submit: { navigate() })).accessibilityLabel("Website address or filter history").accessibilityIdentifier("new-tab-address")
                    Button { navigate() } label: { Image(systemName: "arrow.turn.down.right").frame(width: 44, height: 44) }.disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty).accessibilityLabel("Open address")
                }.padding(.leading, 14).background(NativeTheme.surface, in: RoundedRectangle(cornerRadius: 12))
                Picker("Search engine", selection: $engine) { ForEach(["Google", "DuckDuckGo", "Bing"], id: \.self) { Text($0).tag($0) } }.pickerStyle(.segmented)
                if !text.isEmpty { Button("Search with " + engine) { navigate(searchEngine: engine) } }
                if !shared.snapshot["links"].array.isEmpty { Text("Shared links").font(.headline); linkRows(shared.snapshot["links"].array) }
                Text("Recent sites").font(.headline)
                Text(historyAvailability).font(.caption).foregroundStyle(NativeTheme.muted)
                BrowserHistoryRows(items: matchingHistory) { link in text = link["url"].string; navigate() }
                if let error = shared.error { Text(error).foregroundStyle(.orange) }
            }.padding(20)
        }.scrollDismissesKeyboard(.interactively).task(id: selectedID) { try? await Task.sleep(for: .milliseconds(150)); if selectedTab?.url == nil { homeAddressFocused = true } }
    }
    private func linkRows(_ items: [JSON]) -> some View { ForEach(items, id: \.self) { link in Button(link["title"].string.isEmpty ? link["url"].string : link["title"].string) { if let url = SharedAppStore.safeURL(link["url"].string) { shared.open(url, title: link["title"].string, scope: scope) } } } }
    private func navigate(searchEngine: String? = nil) {
        if NativePhonePreview.enabled { editingAddress = false }
        let input = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let selectedEngine = searchEngine ?? engine
        guard let target = SharedAppStore.addressTarget(input, engine: selectedEngine, search: searchEngine != nil) else { shared.error = "Enter an HTTP or HTTPS address without credentials, or a search."; return }
        addressFocused = false; homeAddressFocused = false
        if let id = selectedID { _ = shared.navigate(target, in: id) }
        else { shared.open(target, title: target.host ?? "Browser", scope: scope) }
        text = target.absoluteString
    }
}
struct BrowserHistoryRows: View {
    @Environment(\.timeZone) private var timeZone
    @Environment(\.locale) private var locale
    let items: [JSON]
    var open: (JSON) -> Void
    @State private var limit = 25
    var body: some View {
        ForEach(Array(items.prefix(limit)), id: \.self) { item in
            Button { open(item) } label: {
                HStack(spacing: 10) { NativeHistorySiteIcon(item: item); VStack(alignment: .leading, spacing: 4) {
                    Text(item["title"].string.isEmpty ? item["url"].string : item["title"].string)
                    Text(Self.details(item, timeZone: timeZone, locale: locale)).font(.caption).foregroundStyle(NativeTheme.muted)
                        .accessibilityIdentifier("browser-history-details-" + item["id"].string)
                } }
            }
        }
        if items.count > limit { Button("More history") { limit += 25 }.accessibilityIdentifier("browser-history-more") }
    }
    static func details(_ item: JSON, timeZone: TimeZone, locale: Locale) -> String {
        if item["local"].bool == true { return "Saved on this device" }
        let date = ProviderAllowance.date(item["visitedAt"].string) ?? ProviderAllowance.date(item["createdAt"].string)
        let formatter = DateFormatter(); formatter.dateStyle = .medium; formatter.timeStyle = .short; formatter.timeZone = timeZone; formatter.locale = locale
        return (date.map { formatter.string(from: $0) } ?? "Time unavailable") + " · " + SharedAppStore.historyDeviceName(item["deviceName"].string)
    }
}
#if DEBUG
struct BrowserHistoryFixture: View {
    @State private var timezone = "America/Denver"
    private var items: [JSON] { (1...26).map { number in
        .object(["id": .string(String(number)), "title": .string("Visit \(number)"), "url": .string("https://example.test/\(number)"), "visitedAt": .string("2026-10-04T18:00:00Z"), "deviceName": .string(number == 2 ? "" : "Visiting iPad")])
    } }
    var body: some View {
        VStack {
            Button("Use Tokyo history timezone") { timezone = "Asia/Tokyo" }
            NativeList { BrowserHistoryRows(items: items) { _ in } }
                .environment(\.timeZone, TimeZone(identifier: timezone)!)
        }
    }
}
#endif

// WebKit's element menu and UIKit's selected-text edit menu are different paths.
// Observe the actual pressed anchor in an isolated script world so either menu
// can offer the same link actions, including linked images and iframe links.
@MainActor final class NativeLinkWebView: WKWebView {
    var pageNavigation: NativeBrowserPageNavigation?
    var linkActions: ((URL) -> [UIMenuElement])?
    private(set) var pressedLink: URL?
    private(set) var pressedImage: URL?
    private var mediaFrames: [WKFrameInfo] = []
    func updateVideoPolicy(_ source: String) {
        evaluateJavaScript(source, completionHandler: nil)
        for frame in mediaFrames { evaluateJavaScript(source, in: frame, in: .page) { _ in } }
    }
    private var pressedAt = Date.distantPast
    var trustedInteraction: (() -> Void)?
    func noteNavigationIntent() { trustedInteraction?() }
    private final class TargetHandler: NSObject, WKScriptMessageHandler {
        weak var view: NativeLinkWebView?
        init(_ view: NativeLinkWebView) { self.view = view }
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let view, message.webView === view else { return }
            if message.name == "proteusNavigationIntent" { view.noteNavigationIntent(); return }
            if message.name == "proteusMediaFrame" {
                if message.frameInfo.isMainFrame { view.mediaFrames.removeAll() }
                if view.mediaFrames.count >= 256 { view.mediaFrames.removeFirst() }; view.mediaFrames.append(message.frameInfo); return
            }
            guard let body = message.body as? [String: String] else { return }
            view.rememberLink(body["url"] ?? "")
            view.pressedImage = body["image"].flatMap(NativeLinkWebView.linkURL)
        }
    }
    static func linkURL(_ value: String) -> URL? { SharedAppStore.historyURL(value) }
    func rememberLink(_ value: String) { pressedLink = Self.linkURL(value); pressedAt = Date() }
    var currentLink: URL? { Date().timeIntervalSince(pressedAt) < 15 ? pressedLink : nil }
    override init(frame: CGRect, configuration: WKWebViewConfiguration) {
        super.init(frame: frame, configuration: configuration)
        let source = """
        (() => {
          for (const name of ['pointerdown','touchstart','click','submit','keydown']) addEventListener(name,event => {
            if (event.isTrusted) window.webkit.messageHandlers.proteusNavigationIntent.postMessage('intent');
          },true);
          const capture = event => {
            const path = event.composedPath ? event.composedPath() : [event.target];
            const anchor = path.find(node => node instanceof Element && node.matches('a[href],area[href]')) || (event.target instanceof Element ? event.target.closest('a[href],area[href]') : null);
            const image=path.find(node=>node instanceof HTMLImageElement);
            window.webkit.messageHandlers.proteusLinkTarget.postMessage({url:anchor ? anchor.href : '',image:image ? (image.currentSrc||image.src) : ''});
          };
          for (const name of ['pointerdown','touchstart','contextmenu']) addEventListener(name,capture,true);
        })();
        """
        configuration.userContentController.add(TargetHandler(self), contentWorld: .defaultClient, name: "proteusLinkTarget")
        configuration.userContentController.add(TargetHandler(self), contentWorld: .defaultClient, name: "proteusMediaFrame")
        configuration.userContentController.add(TargetHandler(self), contentWorld: .defaultClient, name: "proteusNavigationIntent")
        configuration.userContentController.addUserScript(WKUserScript(source: "window.webkit.messageHandlers.proteusMediaFrame.postMessage('ready')", injectionTime: .atDocumentStart, forMainFrameOnly: false, in: .defaultClient))
        configuration.userContentController.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: false, in: .defaultClient))
    }
    required init?(coder: NSCoder) { fatalError("NativeLinkWebView is created with a profile configuration") }
    override func buildMenu(with builder: UIMenuBuilder) {
        super.buildMenu(with: builder)
        guard let url = currentLink, let actions = linkActions?(url), !actions.isEmpty else { return }
        builder.insertChild(UIMenu(title: "", identifier: UIMenu.Identifier("proteus.link-actions"), options: .displayInline, children: actions), atStartOfMenu: .root)
    }
}

/// WebKit keeps its navigation delegate weak. The resident page owns this delegate
/// across tab switches so navigation policy and process recovery work off screen.
@MainActor final class NativeBrowserPageNavigation: NSObject, WKNavigationDelegate {
    private weak var shared: SharedAppStore?
    private let id: String
    private var activeNavigation: WKNavigation?
    var onFinish: ((WKWebView) -> Void)?

    init(shared: SharedAppStore, id: String) { self.shared = shared; self.id = id }

    func webView(_ view: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        guard shared?.isCurrentBrowserView(view, id: id) == true else { return }
        activeNavigation = navigation
    }
    func webView(_ view: WKWebView, didReceiveServerRedirectForProvisionalNavigation navigation: WKNavigation!) {
        guard let shared, shared.isCurrentBrowserView(view, id: id), activeNavigation == nil || activeNavigation === navigation else { return }
        shared.markBrowserRedirect(id, url: view.url)
    }
    func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
        activeNavigation = nil
        shared?.browserContentTerminated(id, view: view)
    }
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        guard let shared, shared.isCurrentBrowserView(view, id: id), let url = view.url,
              activeNavigation == nil || activeNavigation === navigation else { return }
        activeNavigation = navigation
        onFinish?(view)
        shared.restoreBrowserReadingPosition(id)
        defer { shared.scheduleBrowserPreview(id) }
        guard shared.browserSavedPages[id] == nil else { return }
        shared.completeBrowserNavigation(url, title: view.title ?? url.host ?? "Browser", in: id, nativePosition: view.backForwardList.backList.count)
        shared.captureBrowserPage(id)
        Task { await shared.captureBrowserFavicon(id) }
    }
    private func failed(_ navigation: WKNavigation?, view: WKWebView, error: Error) {
        guard let shared, shared.isCurrentBrowserView(view, id: id), (error as NSError).code != NSURLErrorCancelled,
              activeNavigation == nil || activeNavigation === navigation else { return }
        activeNavigation = navigation
        shared.failBrowserNavigation(id, currentURL: view.url)
    }
    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(navigation, view: view, error: error) }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(navigation, view: view, error: error) }
    func webView(_ view: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        guard let shared, shared.isCurrentBrowserView(view, id: id) else { decisionHandler(.cancel); return }
        decisionHandler(response.canShowMIMEType ? .allow : shared.isIncognito(id) ? .cancel : .download)
    }
    private func handle(_ download: WKDownload, in view: WKWebView) {
        guard let shared, shared.isCurrentBrowserView(view, id: id), !shared.isIncognito(id) else { download.cancel(); return }
        shared.receiveDownload(download)
    }
    func webView(_ view: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { handle(download, in: view) }
    func webView(_ view: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { handle(download, in: view) }
    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let shared, shared.isCurrentBrowserView(view, id: id),
              let url = action.request.url, ["http", "https", "about"].contains(url.scheme) else { decisionHandler(.cancel); return }
        if shared.browserSavedPages[id] != nil && action.navigationType == .linkActivated {
            decisionHandler(.cancel); _ = shared.navigate(url, in: id); return
        }
        if shared.browserSavedPages[id] == nil && action.targetFrame?.isMainFrame == true {
            shared.prepareBrowserLoad(url, in: id)
            if action.navigationType == .backForward { shared.prepareBrowserHistoryNavigation(url, in: id) }
        }
        decisionHandler(action.shouldPerformDownload ? (shared.isIncognito(id) ? .cancel : .download) : .allow)
    }
}

/// SwiftUI can dismantle an old host after the same page has moved to a new host.
/// The host owns the presentation hierarchy. SharedAppStore owns the WebKit page.
final class NativeBrowserHostView: UIView {
    private(set) weak var page: WKWebView?

    func mount(_ view: WKWebView) {
        page = view
        view.frame = bounds
        view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addSubview(view)
    }
    func unmount() {
        if let page, page.superview === self { page.removeFromSuperview() }
        page = nil
    }
}

struct NativeBrowser: UIViewRepresentable {
    @EnvironmentObject var shared: SharedAppStore
    @EnvironmentObject var life: LifeStore
    @EnvironmentObject var destinations: DestinationStore
    let tab: BrowserDescriptor
    var pullToRefresh = false
    var onOverview: () -> Void = {}
    var onChromeToggle: (() -> Void)? = nil
    var onChromeVisibility: ((Bool) -> Void)? = nil
    var onPinchChanged: ((CGFloat) -> Void)? = nil
    var onPinchEnded: ((Bool) -> Void)? = nil
    func makeCoordinator() -> Coordinator { Coordinator(shared: shared, life: life, destinations: destinations, id: tab.id, onOverview: onOverview) }
    func makeUIView(context: Context) -> NativeBrowserHostView { NativeBrowserHostView() }
    func updateUIView(_ host: NativeBrowserHostView, context: Context) {
        let coordinator = context.coordinator
        coordinator.onOverview = onOverview; coordinator.onChromeToggle = onChromeToggle
        coordinator.onChromeVisibility = onChromeVisibility; coordinator.onPinchChanged = onPinchChanged; coordinator.onPinchEnded = onPinchEnded
        if let view = host.page, view.superview != nil,
           !(view is NativeLinkWebView) || shared.isCurrentBrowserView(view, id: tab.id) { return }
        coordinator.detachPage()
        let view = shared.webView(tab)
        host.mount(view)
        coordinator.attachPage(view, pullToRefresh: pullToRefresh)
        shared.browserViewMounted(view, id: tab.id)
    }
    static func dismantleUIView(_ host: NativeBrowserHostView, coordinator: Coordinator) {
        if let view = host.page, view.superview === host, coordinator.shared.isCurrentBrowserView(view, id: coordinator.id) {
            coordinator.shared.captureBrowserPreview(coordinator.id, beforeTransition: true)
        }
        coordinator.detachPage()
        host.unmount()
        coordinator.shared.browserViewDismounted(coordinator.id)
        coordinator.shared.scheduleBrowserPrune()
    }
    @MainActor final class Coordinator: NSObject, WKUIDelegate, UIGestureRecognizerDelegate {
        let shared: SharedAppStore; let life: LifeStore; let destinations: DestinationStore; let id: String
        var onOverview: () -> Void
        var onChromeToggle: (() -> Void)?
        var onChromeVisibility: ((Bool) -> Void)?
        var onPinchChanged: ((CGFloat) -> Void)?
        var onPinchEnded: ((Bool) -> Void)?
        private var overviewPinching = false
        private weak var scrollPan: UIPanGestureRecognizer?
        private var chromeScrollAnchor: CGFloat = 0
        private weak var doubleTap: UITapGestureRecognizer?
        private weak var pagePan: UIPanGestureRecognizer?
        private weak var pinch: UIPinchGestureRecognizer?
        private weak var view: WKWebView?
        private var beganAtMinimumZoom = false
        private var initialPageZoom: CGFloat?
        private var refresh: UIRefreshControl?
        func attachPage(_ view: WKWebView, pullToRefresh: Bool) {
            view.uiDelegate = self
            attachPinch(to: view)
            if pullToRefresh { installRefresh(on: view) }
            if let linkView = view as? NativeLinkWebView {
                linkView.linkActions = { [weak self, weak view] url in
                    guard let self, let view else { return [] }
                    return self.linkMenuActions(url, in: view)
                }
                linkView.pageNavigation?.onFinish = { [weak self] view in self?.initialPageZoom = view.scrollView.zoomScale }
            }
        }
        func detachPage() {
            if let view {
                if view.uiDelegate === self {
                    view.uiDelegate = nil
                    if let linkView = view as? NativeLinkWebView {
                        linkView.linkActions = nil
                        linkView.pageNavigation?.onFinish = nil
                    }
                }
                detachRefresh(from: view)
            }
            detachPinch()
        }
        func installRefresh(on view: WKWebView) {
            let control = UIRefreshControl()
            control.tintColor = UIColor(NativeTheme.accent)
            control.addTarget(self, action: #selector(refreshPage), for: .valueChanged)
            view.scrollView.refreshControl = control
            refresh = control
        }
        func detachRefresh(from view: WKWebView) {
            if let refresh, view.scrollView.refreshControl === refresh { view.scrollView.refreshControl = nil }
            refresh = nil
        }
        @objc private func refreshPage() {
            shared.refreshBrowser(id)
            refresh?.endRefreshing()
        }

        init(shared: SharedAppStore, life: LifeStore, destinations: DestinationStore, id: String, onOverview: @escaping () -> Void = {}) { self.shared = shared; self.life = life; self.destinations = destinations; self.id = id; self.onOverview = onOverview }
        func attachPinch(to view: WKWebView) { self.view = view; initialPageZoom = view.scrollView.zoomScale; let recognizer = UIPinchGestureRecognizer(target: self, action: #selector(observedPinch(_:))); recognizer.delegate = self; recognizer.cancelsTouchesInView = false; recognizer.delaysTouchesEnded = false; view.scrollView.addGestureRecognizer(recognizer); pinch = recognizer
            if NativePhonePreview.enabled {
                let tap = UITapGestureRecognizer(target: self, action: #selector(togglePhoneChrome(_:))); tap.numberOfTapsRequired = 2; tap.delegate = self; tap.cancelsTouchesInView = false; view.addGestureRecognizer(tap); doubleTap = tap
                let scroll = UIPanGestureRecognizer(target: self, action: #selector(observedPhoneScroll(_:)))
                scroll.minimumNumberOfTouches = 1; scroll.maximumNumberOfTouches = 1; scroll.delegate = self
                scroll.cancelsTouchesInView = false; view.addGestureRecognizer(scroll); scrollPan = scroll
            }
            let pan = UIPanGestureRecognizer(target: self, action: #selector(observedPagePan(_:))); pan.minimumNumberOfTouches = 2; pan.maximumNumberOfTouches = 2; pan.allowedScrollTypesMask = .continuous; pan.delegate = self; pan.cancelsTouchesInView = false; view.addGestureRecognizer(pan); pagePan = pan
        }
        @objc private func observedPhoneScroll(_ gesture: UIPanGestureRecognizer) {
            guard let view, gesture.numberOfTouches <= 1, !view.scrollView.isZooming else { return }
            if gesture.state == .ended { shared.scheduleBrowserPreview(id); return }
            let y = gesture.translation(in: view.scrollView).y
            if gesture.state == .began { chromeScrollAnchor = y }
            // Sites may scroll an inner overflow panel while the outer WKWebView stays fixed.
            let x = gesture.translation(in: view.scrollView).x
            guard gesture.state == .changed, abs(y) > abs(x) else { return }
            if let hidden = NativeAddressSwipe.chromeVisibility(delta: y - chromeScrollAnchor) { chromeScrollAnchor = y; onChromeVisibility?(hidden) }
        }
        @objc private func togglePhoneChrome(_ gesture: UITapGestureRecognizer) {
            guard gesture.state == .ended, let view else { return }
            let point = gesture.location(in: view)
            Task { @MainActor [weak self, weak view] in
                guard let self, let view, await NativeChromeHitTest.isBackground(point, in: view), self.shared.isCurrentBrowserView(view, id: self.id) else { return }
                self.onChromeToggle?()
            }
        }
        static func traversalDirection(x: CGFloat, y: CGFloat) -> Int? { guard x.isFinite, y.isFinite, abs(x) >= 80, abs(x) > abs(y) * 2 else { return nil }; return x > 0 ? -1 : 1 }
        @objc private func observedPagePan(_ gesture: UIPanGestureRecognizer) {
            if [.began, .changed, .ended].contains(gesture.state) { shared.markTwoFingerNavigation(id) }
            guard gesture.state == .ended, let view, shared.isCurrentBrowserView(view, id: id), let direction = Self.traversalDirection(x: gesture.translation(in: view).x, y: gesture.translation(in: view).y) else { return }
            if direction < 0 { shared.goBack(id) } else { shared.goForward(id) }
        }
        func detachPinch() { if let scrollPan { scrollPan.view?.removeGestureRecognizer(scrollPan) }; scrollPan = nil; if let doubleTap { doubleTap.view?.removeGestureRecognizer(doubleTap) }; doubleTap = nil; if let pagePan { pagePan.view?.removeGestureRecognizer(pagePan) }; pagePan = nil; if let pinch { pinch.view?.removeGestureRecognizer(pinch) }; pinch = nil; view = nil }
        func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer) -> Bool { true }
        static func beginsAtMinimumZoom(_ zoom: CGFloat, minimum: CGFloat, fallback: CGFloat?) -> Bool {
            let minimum = minimum > 0 ? minimum : fallback ?? zoom
            return zoom.isFinite && minimum.isFinite && zoom > 0 && minimum > 0 && zoom <= minimum + 0.01
        }
        @objc private func observedPinch(_ gesture: UIPinchGestureRecognizer) {
            if gesture.state == .began, let view {
                beganAtMinimumZoom = Self.beginsAtMinimumZoom(view.scrollView.zoomScale, minimum: view.scrollView.minimumZoomScale, fallback: initialPageZoom)
            }
            if beganAtMinimumZoom, gesture.state == .changed, gesture.scale < 0.98, let onPinchChanged { overviewPinching = true; onPinchChanged(gesture.scale) }
            if gesture.state == .ended {
                if overviewPinching { onPinchEnded?(beganAtMinimumZoom && gesture.scale < 0.75) }
                else if beganAtMinimumZoom, gesture.scale < 0.75 { onOverview() }
            }
            if [.cancelled, .failed].contains(gesture.state), overviewPinching { onPinchEnded?(false) }
            if [.ended, .cancelled, .failed].contains(gesture.state) { beganAtMinimumZoom = false; overviewPinching = false }
        }
        func webView(_ webView: WKWebView, contextMenuConfigurationForElement elementInfo: WKContextMenuElementInfo, completionHandler: @escaping (UIContextMenuConfiguration?) -> Void) {
            let link = elementInfo.linkURL.flatMap({ NativeLinkWebView.linkURL($0.absoluteString) }) ?? (webView as? NativeLinkWebView)?.currentLink
            let image = (webView as? NativeLinkWebView)?.pressedImage
            guard link != nil || image != nil else { completionHandler(nil); return }
            completionHandler(UIContextMenuConfiguration(identifier: nil, previewProvider: nil) { suggested in
                var actions = link.map { self.linkMenuActions($0, in: webView) } ?? []
                if let image {
                    actions.append(UIAction(title: "Save image to folder…", image: UIImage(systemName: "folder")) { _ in self.shared.download(image, in: webView, saveAs: true) })
                }
                return UIMenu(children: [UIMenu(title: "", options: .displayInline, children: actions)] + (self.shared.isIncognito(self.id) ? [] : suggested))
            })
        }
        func linkMenuActions(_ url: URL, in webView: WKWebView) -> [UIMenuElement] {
            guard shared.isCurrentBrowserView(webView, id: id), NativeLinkWebView.linkURL(url.absoluteString) != nil else { return [] }
            let source = shared.browserTabs.first { $0.id == id }
            let hostID = source?.ownerHostId ?? destinations.selectedID
            let hostName = hostID.flatMap { destinations.remote(for: $0)?.displayName } ?? destinations.selectedLabel
            let sourceScope = source?.scope ?? "team", sourceProfile = source?.profileId ?? "default", sourceID = id
                func open(in profile: String, background: Bool = false, incognito: Bool = false) {
                    if let created = self.shared.open(url, title: url.host ?? "Browser", scope: sourceScope, profileId: profile, afterSourceID: sourceID, background: background, incognito: incognito || source?.incognito == true, privateSourceID: source?.incognito == true ? sourceID : nil), let hostID { self.shared.assignBrowserOwner(created, host: hostID) }
                }
                let profiles = self.shared.browserProfiles
                var actions: [UIMenuElement] = [
                    UIAction(title: "Open Link in New Default Browser Tab", image: UIImage(systemName: "plus.square")) { _ in open(in: "default") },
                    UIAction(title: "Open Link in Background Tab", image: UIImage(systemName: "plus.square")) { _ in open(in: sourceProfile, background: true, incognito: source?.incognito == true) },
                    UIAction(title: "Open Link in Incognito Tab", image: UIImage(systemName: "eye.slash")) { _ in open(in: "default", incognito: true) },
                ]
                actions += profiles.filter { $0["id"].string != "default" }.map { profile in
                    UIAction(title: "Open Link in New " + profile["name"].string + " Browser Tab", image: UIImage(systemName: "plus.square")) { _ in open(in: profile["id"].string) }
                }
                actions += [

                    UIAction(title: "Open in default browser", image: UIImage(systemName: "arrow.up.right.square")) { _ in UIApplication.shared.open(url); if sourceProfile == "default" { Task { await self.shared.record(url, title: url.host ?? "Browser", life: self.life) } } },
                    UIAction(title: "Copy Link", image: UIImage(systemName: "doc.on.doc")) { _ in self.shared.copyBrowserText(url.absoluteString, id: sourceID) },
                    UIAction(title: "Download Linked File", image: UIImage(systemName: "arrow.down.doc")) { _ in self.shared.download(url, in: webView, saveAs: false) },
                    UIAction(title: "Download Linked File As…", image: UIImage(systemName: "arrow.down.doc")) { _ in self.shared.download(url, in: webView) },
                    UIAction(title: "Share Link…", image: UIImage(systemName: "square.and.arrow.up")) { _ in
                        let controller = UIActivityViewController(activityItems: [url], applicationActivities: nil)
                        controller.popoverPresentationController?.sourceView = webView
                        controller.popoverPresentationController?.sourceRect = CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
                        var presenter = webView.window?.rootViewController
                        while let next = presenter?.presentedViewController { presenter = next }
                        presenter?.present(controller, animated: true)
                    }
                ]
                if source?.incognito != true, let hostID, let remote = self.destinations.remote(for: hostID), SharedAppStore.safeURL(url.absoluteString) != nil {
                    actions.append(UIAction(title: "New chat with link on " + hostName, image: UIImage(systemName: "bubble.left.and.bubble.right")) { _ in
                        let prefix = "workspace:" + hostID + ":"
                        _ = self.shared.prepareLinkDraft(url, remote: remote, hostID: hostID, hostName: hostName, workspaceID: sourceScope.hasPrefix(prefix) ? String(sourceScope.dropFirst(prefix.count)) : nil)
                    })
                }
                if source?.incognito == true { return actions.filter { element in guard let action = element as? UIAction else { return false }; return ["Open Link in Background Tab", "Open Link in Incognito Tab", "Copy Link"].contains(action.title) } }
                return actions
        }
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { guard shared.isCurrentBrowserView(webView, id: id), let source = shared.browserTabs.first(where: { $0.id == id }),
            let url = navigationAction.request.url, ["http", "https"].contains(url.scheme) else { return nil }
            shared.open(url, title: url.host ?? "Browser", scope: source.scope, profileId: source.profileId,
                        afterSourceID: id, incognito: source.incognito, privateSourceID: source.incognito ? id : nil)
            return nil }
    }
}

struct BrowserTabOverview: View {
    @EnvironmentObject var shared: SharedAppStore
    @Environment(\.dismiss) private var dismiss
    var scope = "team"
    var onClose: (() -> Void)? = nil
    private func close() { if let onClose { onClose() } else { dismiss() } }
    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 180), spacing: 12)], spacing: 12) {
                    ForEach(shared.tabs(in: scope)) { tab in
                        VStack(alignment: .leading, spacing: 12) {
                            Button { shared.select(tab.id, in: scope); close() } label: {
                                VStack(alignment: .leading, spacing: 12) {
                                    NativeBrowserThumbnail(id: tab.id) {
                                        if let icon = shared.browserFavicon(tab.id) {
                                            Image(uiImage: icon).resizable().scaledToFit().frame(width: 32, height: 32)
                                        } else { Image(systemName: tab.url == nil ? "house" : "globe").font(.largeTitle) }
                                    }.frame(maxWidth: .infinity).frame(height: 110).clipped().background(.quaternary, in: RoundedRectangle(cornerRadius: 8))
                                    Text(shared.browserLabel(tab)).font(.headline).lineLimit(2)
                                    Text(tab.url.flatMap { SharedAppStore.safeURL($0)?.absoluteString } ?? (tab.url == nil ? "Browsing home" : "Private page · not saved")).font(.caption).foregroundStyle(NativeTheme.muted).lineLimit(2)
                                }.frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
                            }.buttonStyle(.plain)
                            HStack {
                                Text(tab.url == nil ? "Home" : shared.isBrowserLoaded(tab.id) ? "Loaded" : "Unloaded").font(.caption).foregroundStyle(NativeTheme.muted)
                                Spacer()
                                Button { shared.unload(tab.id) } label: { Image(systemName: "pause.circle") }.accessibilityLabel("Unload " + tab.title).disabled(tab.url == nil)
                                Button(role: .destructive) { shared.close(tab.id) } label: { Image(systemName: "xmark.circle") }.accessibilityLabel("Close " + tab.title)
                            }.buttonStyle(.borderless)
                        }.padding(12).background(NativeTheme.surface, in: RoundedRectangle(cornerRadius: 12)).overlay(RoundedRectangle(cornerRadius: 12).stroke(shared.selected(in: scope) == tab.id ? NativeTheme.accent : Color.secondary.opacity(0.3), lineWidth: 1))
                    }
                }.padding()
            }.background(NativeTheme.background).navigationTitle("Browser tabs").toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Done") { close() } }
                ToolbarItem(placement: .primaryAction) { Button("New tab", systemImage: "plus") { shared.open(nil, scope: scope); close() } }
            }
        }
    }
}

/// WebKit owns the authenticated transfer; only explicit export moves the file to Files.
struct NativeCertificateView: View {
    let view: WKWebView
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            NativeList {
                Section("Current connection") { Text(view.url?.host ?? "No page"); Text(view.url?.absoluteString ?? "").font(.caption).textSelection(.enabled) }
                if view.url?.scheme == "https", let trust = view.serverTrust, let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate], !chain.isEmpty {
                    ForEach(Array(chain.enumerated()), id: \.offset) { index, certificate in
                        Section(index == 0 ? "Page certificate" : "Chain certificate \(index + 1)") {
                            Text(SecCertificateCopySubjectSummary(certificate) as String? ?? "Certificate")
                            let details = NativeCertificateInfo(data: SecCertificateCopyData(certificate) as Data)
                            if !details.subject.isEmpty { LabeledContent("Subject") { Text(details.subject).font(.caption).textSelection(.enabled) } }
                            if !details.issuer.isEmpty { LabeledContent("Issuer") { Text(details.issuer).font(.caption).textSelection(.enabled) } }
                            if let date = details.validFrom { LabeledContent("Valid from", value: date.formatted(date: .abbreviated, time: .standard)) }
                            if let date = details.validTo { LabeledContent("Valid until", value: date.formatted(date: .abbreviated, time: .standard)) }
                            if !details.alternativeNames.isEmpty { LabeledContent("Valid names") { Text(details.alternativeNames.joined(separator: "\n")).font(.caption).textSelection(.enabled) } }

                            Text("SHA-256").font(.caption).foregroundStyle(NativeTheme.muted)
                            Text(SHA256.hash(data: SecCertificateCopyData(certificate) as Data).map { String(format: "%02X", $0) }.joined(separator: ":")).font(.system(.caption, design: .monospaced)).textSelection(.enabled)
                        }
                    }
                } else { Text("Certificate information is available for a loaded HTTPS page.") }
            }.navigationTitle("Certificate").toolbar { Button("Done") { dismiss() } }
        }.tint(NativeTheme.accent)
    }
}
struct NativeDownloadRecord: Identifiable, Codable {
    var id: UUID
    var name: String
    var file: String?
    var startedAt: Date
    var downloadedAt: Date?
    var state: String
    var received: Int64 = 0
    var total: Int64 = 0
    var speedBytesPerSecond: Double? = nil
    var speedObservedAt: Date? = nil
}
@MainActor final class NativeLinkDownload: NSObject, WKDownloadDelegate {
    let id = UUID()
    private weak var shared: SharedAppStore?
    private var transfer: WKDownload?
    private var destination: URL?
    private var folder: URL?
    private var scoped = false
    private var observation: NSKeyValueObservation?
    private let saveAs: Bool
    private var speedSamples: [(Double, Int64)] = [(ProcessInfo.processInfo.systemUptime, 0)]
    private var row: NativeDownloadRecord
    init(shared: SharedAppStore, saveAs: Bool = true) { self.shared = shared; self.saveAs = saveAs; row = NativeDownloadRecord(id: id, name: "Download", startedAt: Date(), state: "downloading"); super.init(); shared.downloadChanged(row) }
    private var cancelled = false
    func attach(_ download: WKDownload) {
        if cancelled { download.cancel(); return }; transfer = download; download.delegate = self
        observation = download.progress.observe(\.fractionCompleted, options: [.new]) { [weak self] progress, _ in
            let received = progress.completedUnitCount, total = progress.totalUnitCount
            Task { @MainActor [weak self] in guard let self else { return }; let now = ProcessInfo.processInfo.systemUptime; self.speedSamples.append((now, received)); while self.speedSamples.count > 2 && self.speedSamples[1].0 < now - 3 { self.speedSamples.removeFirst() }; if let first = self.speedSamples.first, now - first.0 >= 0.2 { self.row.speedBytesPerSecond = max(0, Double(received - first.1) / (now - first.0)) }; self.row.speedObservedAt = Date(); self.row.received = received; self.row.total = total; self.shared?.downloadChanged(self.row) }
        }
    }
    func cancel() { cancelled = true; transfer?.delegate = nil; transfer?.cancel(); finish("cancelled") }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let name = (suggestedFilename as NSString).lastPathComponent
        row.name = name.isEmpty || name == "." || name == ".." ? "Download" : name
        do {
            guard let shared else { completionHandler(nil); finish("failed"); return }
            let directory = saveAs ? FileManager.default.temporaryDirectory.appendingPathComponent("ProteusDownloads").appendingPathComponent(id.uuidString) : try shared.downloadDirectory()
            folder = directory; scoped = directory.startAccessingSecurityScopedResource()
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
            let base = directory.appendingPathComponent(row.name), ext = base.pathExtension, stem = base.deletingPathExtension().lastPathComponent
            var file = base, index = 1
            while FileManager.default.fileExists(atPath: file.path) || shared.downloadHistory.contains(where: { $0.file == file.path && $0.state == "downloading" }) { file = directory.appendingPathComponent(stem + " (" + String(index) + ")" + (ext.isEmpty ? "" : "." + ext)); index += 1 }
            destination = file; row.file = file.path; shared.downloadChanged(row); completionHandler(file)
        } catch { completionHandler(nil); finish("failed"); shared?.downloadError = error.localizedDescription }
    }
    func downloadDidFinish(_ download: WKDownload) {
        if let destination, saveAs { shared?.exportFile = BrowserExportFile(id: id, url: destination) }
        row.downloadedAt = Date(); finish("completed")
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) { shared?.downloadError = error.localizedDescription; finish("failed") }
    private func finish(_ state: String) {
        row.state = state; row.speedBytesPerSecond = nil; observation = nil; transfer = nil
        if state != "completed", let destination { try? FileManager.default.removeItem(at: destination); row.file = nil }
        if scoped { folder?.stopAccessingSecurityScopedResource(); scoped = false }
        shared?.downloadChanged(row); shared?.downloads.removeValue(forKey: id)
    }
}
struct NativeDownloadsView: View {
    @EnvironmentObject var shared: SharedAppStore
    @Environment(\.dismiss) private var dismiss
    var body: some View { NavigationStack { NativeList { ForEach(shared.downloadHistory) { row in VStack(alignment: .leading, spacing: 6) {
        Label(row.name, systemImage: row.name.lowercased().hasSuffix(".pdf") ? "doc.richtext" : "doc").font(.headline); Text(row.downloadedAt?.formatted(date: .abbreviated, time: .shortened) ?? row.startedAt.formatted(date: .abbreviated, time: .shortened)).font(.caption)
        TimelineView(.periodic(from: .now, by: 1)) { context in Text(row.state == "downloading" ? String(format: "%.1f KB/s", (context.date.timeIntervalSince(row.speedObservedAt ?? .distantPast) > 2 ? 0 : row.speedBytesPerSecond ?? 0) / 1000) : row.state).foregroundStyle(NativeTheme.muted) }
        if row.state == "downloading" { if row.total > 0 { ProgressView(value: Double(row.received), total: Double(row.total)) }; Button("Cancel", role: .destructive) { shared.downloads[row.id]?.cancel() } }
        if row.state == "completed", let file = row.file, FileManager.default.fileExists(atPath: file) { ShareLink("Open or share", item: URL(fileURLWithPath: file)) }
    } .listRowBackground(NativePalette.shared.color("menu")).listRowSeparatorTint(NativePalette.shared.color("menuBorder")) } }.scrollContentBackground(.hidden).background(NativePalette.shared.color("menu")).foregroundStyle(NativePalette.shared.color("menuText")).tint(NativePalette.shared.color("menuAccent")).navigationTitle("Downloads").toolbar { Button("Done") { dismiss() } } } }
}
struct NativeDownloadFolderPicker: UIViewControllerRepresentable {
    var selected: (URL) -> Void
    func makeCoordinator() -> Coordinator { Coordinator(selected) }
    func makeUIViewController(context: Context) -> UIDocumentPickerViewController { let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.folder], asCopy: false); picker.delegate = context.coordinator; return picker }
    func updateUIViewController(_ controller: UIDocumentPickerViewController, context: Context) {}
    final class Coordinator: NSObject, UIDocumentPickerDelegate { var selected: (URL) -> Void; init(_ selected: @escaping (URL) -> Void) { self.selected = selected }; func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { if let url = urls.first { selected(url) } } }
}
struct BrowserFileExport: UIViewControllerRepresentable {
    let file: BrowserExportFile
    let finished: () -> Void
    func makeCoordinator() -> Coordinator { Coordinator(finished: finished) }
    func makeUIViewController(context: Context) -> UIDocumentPickerViewController {
        let picker = UIDocumentPickerViewController(forExporting: [file.url], asCopy: true)
        picker.delegate = context.coordinator; return picker
    }
    func updateUIViewController(_ view: UIDocumentPickerViewController, context: Context) {}
    final class Coordinator: NSObject, UIDocumentPickerDelegate {
        let finished: () -> Void
        init(finished: @escaping () -> Void) { self.finished = finished }
        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finished() }
        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { finished() }
    }
}

/// The same account-owned records as desktop; this view changes presentation only.
private struct NativeTeamDesignView: View {
    @Environment(\.scenePhase) private var scenePhase
    @EnvironmentObject private var life: LifeStore
    @EnvironmentObject private var shared: SharedAppStore
    @EnvironmentObject private var chrome: NativePhoneChrome
    @EnvironmentObject private var destinations: DestinationStore
    @AppStorage("nativeTeamSection") private var section = "Overview"
    @State private var query = ""
    @State private var showAccount = false
    @State private var editingList: TeamListEditorItem?
    @State private var editingLink: JSON?
    @State private var linkTitle = ""
    @State private var linkURL = ""
    @State private var linkList: JSON = .null
    @State private var reorderLinks = false
    @State private var reorderTabs = false
    @State private var docked = false
    @State private var popout = false
    @State private var saving = false
    @State private var renameTab: BrowserDescriptor?
    @State private var tabTitle = ""
    private var list: JSON { shared.lists.first { $0["id"].string == shared.selectedTeamListID } ?? shared.lists.first ?? .null }
    private var isBrowser: Bool { shared.tabs(in: "team").contains { $0.id == section } }
    var body: some View {
        NavigationStack {
            NativeFeatureWorkspace(title: "Team Tools", symbol: "list.bullet.rectangle", namespace: "team:" + life.accountIdentity, scopeOverride: "team", pinnedRecordIDs: ["Standup"],
                records: [NativeContentTab(id: "Standup", title: "Standup", kind: "standup", hostID: nil)],
                selected: Binding(get: { section == "Overview" ? "master" : section }, set: { section = $0 == "master" ? "Overview" : $0 }),
                selectRecord: { section = $0 == "master" ? "Overview" : $0 }, closeRecord: { _, _ in }) {
                    VStack(spacing: 0) {
                        heading
                        if docked && NativePadPreview.enabled { HStack(spacing: 0) { standupDock.frame(width: 290); Divider(); tools } }
                        else { tools }
                    }
                } detail: { _ in VStack(spacing: 0) { heading; standup } }
                .background(NativeTheme.background).toolbar(.hidden, for: .navigationBar)
                .safeAreaInset(edge: .bottom, spacing: 0) { if NativePhonePreview.enabled && section == "Overview" { HStack { Image(systemName: "magnifyingglass"); TextField("Search Team Tools", text: $query).textInputAutocapitalization(.never) }.padding(12).background(NativeTheme.surface, in: Capsule()).padding(.horizontal, 16).padding(.vertical, 8).background(NativeTheme.background) } }
                .nativeSheet(isPresented: $popout) { NavigationStack { StandupView().navigationTitle("Standup").toolbar { Button("Done") { popout = false } } } }
                .nativeSheet(isPresented: $showAccount) { NavigationStack { SharedAccountView().navigationTitle("Website account").toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { showAccount = false } } } } }
                .nativeSheet(item: $editingList) { item in TeamListEditor(original: item.original).id(item.id) }
                .nativeSheet(isPresented: $reorderTabs) { NativeTabReorderSheet(items: shared.tabs(in: "team").map { (id: $0.id, title: $0.title) }) { shared.reorderBrowsers($0, in: "team") } }
                .nativeSheet(isPresented: $reorderLinks) { NavigationStack { NativeList { ForEach(list["links"].array, id: \.self) { Text($0["title"].string) }.onMove { from, to in var links = list["links"].array; links.move(fromOffsets: from, toOffset: to); saveLinks(links, original: list) } }.environment(\.editMode, .constant(.active)).navigationTitle("Reorder links").toolbar { Button("Done") { reorderLinks = false } } } }
                .nativeSheet(isPresented: Binding(get: { editingLink != nil }, set: { if !$0 { editingLink = nil } })) { linkEditor }
                .alert("Rename tab", isPresented: Binding(get: { renameTab != nil }, set: { if !$0 { renameTab = nil } })) { TextField("Tab name", text: $tabTitle); Button("Save") { if let tab = renameTab { shared.renameBrowser(tab.id, title: tabTitle) }; renameTab = nil }; Button("Cancel", role: .cancel) { renameTab = nil } }
        }.onAppear { if !shared.lists.contains(where: { $0["id"].string == shared.selectedTeamListID }) { shared.selectedTeamListID = shared.lists.first?["id"].string ?? "" } }
        .task { await shared.refresh(life) }
        .task(id: life.accountIdentity + "|" + String(describing: scenePhase)) { while !Task.isCancelled, scenePhase == .active { try? await Task.sleep(for: .seconds(8)); if scenePhase == .active && !saving && editingLink == nil && editingList == nil { await shared.refresh(life) } } }
        .task(id: (destinations.selectedID ?? "") + "|" + String(describing: scenePhase)) { while !Task.isCancelled, scenePhase == .active { if let remote = destinations.selected { await shared.refreshTeamBrowserTabs(remote) }; try? await Task.sleep(for: .seconds(6)) } }
                .onChange(of: shared.lists) { _, lists in if !lists.contains(where: { $0["id"].string == shared.selectedTeamListID }) { shared.selectedTeamListID = lists.first?["id"].string ?? "" } }
    }
    private var heading: some View {
        HStack(spacing: 8) {
            NativeFeatureHeading(title: section == "Standup" ? "Standup" : "Team Tools")
            Spacer(minLength: 8)
            if section == "Standup" && list != .null {
                Button { editingList = TeamListEditorItem(id: list["id"].string, original: list) } label: { Image(systemName: "pencil").frame(width: 44, height: 44) }.contentShape(Rectangle()).accessibilityLabel("Edit standup list").accessibilityIdentifier("standup-edit-list")
                if NativePadPreview.enabled && !docked { Button { docked = true; section = "Overview" } label: { Image(systemName: "sidebar.left").frame(width: 44, height: 44) }.contentShape(Rectangle()).accessibilityLabel("Dock standup").accessibilityIdentifier("standup-dock") }
            }
            if section == "Standup" && NativePadPreview.enabled {
                Button { popout = true } label: { Image(systemName: "rectangle.portrait.and.arrow.right").frame(width: 44, height: 44) }
                    .accessibilityLabel("Open Standup separately")
            }
            if NativePadPreview.enabled { HStack { Image(systemName: "magnifyingglass"); TextField("Search", text: $query) }.font(.subheadline).padding(10).frame(minWidth: 100, maxWidth: 220).background(NativeTheme.surface, in: Capsule()) }
        }.buttonStyle(.plain).padding(.horizontal, NativePhonePreview.enabled ? 8 : 20).padding(.vertical, NativePhonePreview.enabled ? 0 : 12).background(NativeTheme.background).accessibilityElement(children: .contain).accessibilityIdentifier("team-feature-header")
    }
    private var listPicker: some View {
        Picker("Team list", selection: $shared.selectedTeamListID) { ForEach(shared.lists, id: \.self) { Text($0["name"].string).tag($0["id"].string) } }.accessibilityIdentifier("team-list-selection")
    }
    private var tools: some View {
        NativeList {
            if !shared.lists.isEmpty {
                Section {
                    listPicker
                    Button("Edit team list", systemImage: "pencil") { editingList = TeamListEditorItem(id: list["id"].string, original: list) }
                        .accessibilityIdentifier("team-edit-list")
                    Button("Create team list", systemImage: "list.bullet.rectangle") { editingList = TeamListEditorItem(id: "new", original: .null) }
                    Button("Website account", systemImage: "person.crop.circle") { showAccount = true }
                    Text("Shared lists and links · website service").font(.caption).foregroundStyle(NativeTheme.muted)
                }
                Section {
                    HStack { Text("Standup links").font(.headline); Spacer(); Button { beginLink(.null) } label: { Image(systemName: "plus").frame(width: 44, height: 44) }.accessibilityLabel("Add standup link"); Button { reorderLinks = true } label: { Image(systemName: "arrow.up.arrow.down").frame(width: 44, height: 44) }.disabled(list["links"].array.count < 2).accessibilityLabel("Reorder links") }.buttonStyle(.borderless)
                    ForEach(list["links"].array.filter { query.isEmpty || ($0["title"].string + $0["url"].string).localizedCaseInsensitiveContains(query) }, id: \.self) { link in linkRow(link) }
                    if list["links"].array.isEmpty { Text("Add a link for this team list.").font(.caption).foregroundStyle(NativeTheme.muted) }
                }
                Section { Button("Open Standup", systemImage: "slider.horizontal.3") { section = "Standup" } }
            } else { emptyTeamState }
            if let error = shared.error { Text(error).foregroundStyle(.orange) }
        }.refreshable { await shared.refresh(life) }
    }
    private var emptyTeamState: some View {
        Section {
            if shared.busy { ProgressView("Loading team lists…") }
            else if life.credential?.appAuthorized != true && !NativeDesignPreview.fixtureService {
                Text("Connect your website account to load shared team lists and standup links.")
                Button("Website account", systemImage: "person.crop.circle") { showAccount = true }
            } else if shared.error != nil {
                Text("Team lists could not be refreshed. Your saved lists have not been removed.")
                Button("Retry") { Task { await shared.refresh(life) } }
            } else {
                Text("No team lists are available for this website account.")
                Button("Create team list", systemImage: "plus") { editingList = TeamListEditorItem(id: "new", original: .null) }
            }
        }
    }
    private func linkRow(_ link: JSON) -> some View {
        HStack { Button { if let url = SharedAppStore.safeURL(link["url"].string) { shared.open(url, title: link["title"].string, scope: "team"); section = shared.selectedBrowser ?? "Overview" } } label: { VStack(alignment: .leading, spacing: 5) { Text(link["title"].string.isEmpty ? link["url"].string : link["title"].string); if NativePadPreview.enabled { Text(link["url"].string).font(.caption).foregroundStyle(NativeTheme.muted).lineLimit(1) } }.frame(maxWidth: .infinity, alignment: .leading).frame(minHeight: 44) }.buttonStyle(.plain).accessibilityIdentifier("team-link-" + link["id"].string)
            if NativePadPreview.enabled { Button { beginLink(link) } label: { Image(systemName: "pencil").frame(width: 44, height: 44) }.accessibilityLabel("Edit " + link["title"].string).accessibilityIdentifier("team-link-edit-" + link["id"].string); Button(role: .destructive) { saveLinks(list["links"].array.filter { $0["id"] != link["id"] }, original: list) } label: { Image(systemName: "trash").frame(width: 44, height: 44) }.accessibilityLabel("Remove " + link["title"].string) }
        }.buttonStyle(.borderless).contextMenu { Text(link["url"].string); Button("View or edit URL", systemImage: "pencil") { beginLink(link) }; Button("Remove link", systemImage: "trash", role: .destructive) { saveLinks(list["links"].array.filter { $0["id"] != link["id"] }, original: list) }; Button("Reorder links", systemImage: "arrow.up.arrow.down") { reorderLinks = true } }
    }
    private var standup: some View {
        NativeList {
            if list == .null { emptyTeamState } else {
            Section { listPicker }
            if !docked || !NativePadPreview.enabled { Section { VStack(alignment: .leading, spacing: 14) { StandupView(showListPicker: false, showLinks: false) }.frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 8) } }
            Section("List settings") {
                Text(list["name"].string).font(.headline)
                Text("\(list["members"].array.count) people · \(list["timezone"].string)").font(.caption).foregroundStyle(NativeTheme.muted)
                Button("Edit list settings", systemImage: "pencil") { editingList = TeamListEditorItem(id: list["id"].string, original: list) }.disabled(list == .null)
            }
            }
        }.accessibilityIdentifier("standup-page")
    }
    private var standupDock: some View {
        VStack(spacing: 0) {
            HStack { Text("Standup").font(.headline); Spacer(); Button { docked = false; section = "Standup" } label: { Image(systemName: "xmark").frame(width: 44, height: 44) }.accessibilityLabel("Close docked standup").accessibilityIdentifier("standup-close-dock") }.padding(.leading, 16).padding(.trailing, 4)
            ScrollView { VStack(alignment: .leading, spacing: 14) { StandupView(showListPicker: false, showLinks: false) }.frame(maxWidth: .infinity, alignment: .leading).padding(16) }
        }.background(NativeTheme.background).accessibilityElement(children: .contain).accessibilityIdentifier("standup-docked-list")
    }
    private func beginLink(_ link: JSON) { linkList = list; linkTitle = link["title"].string; linkURL = link["url"].string; editingLink = link == .null ? .object(["id": .string("")]) : link }
    private var linkEditor: some View {
        NavigationStack { NativeForm { TextField("Link name", text: $linkTitle).accessibilityIdentifier("team-link-name"); TextField("URL", text: $linkURL, axis: .vertical).lineLimit(3...6).frame(minHeight: 72, alignment: .topLeading).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL).accessibilityIdentifier("team-link-url"); if let error = shared.error { Text(error).foregroundStyle(.orange) } }.navigationTitle("Standup link").navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { editingLink = nil } }; ToolbarItem(placement: .confirmationAction) { Button("Save") { var links = linkList["links"].array; var fields = (editingLink ?? .null).object; let id = fields["id"]?.string ?? ""; fields["id"] = .string(id.isEmpty ? UUID().uuidString.lowercased() : id); fields["title"] = .string(linkTitle); fields["url"] = .string(linkURL); if let i = links.firstIndex(where: { $0["id"].string == id }) { links[i] = .object(fields) } else { links.append(.object(fields)) }; saveLinks(links, original: linkList, dismiss: true) }.disabled(saving || SharedAppStore.safeURL(linkURL) == nil || linkTitle.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty) } } }
    }
    private func saveLinks(_ links: [JSON], original: JSON, dismiss: Bool = false) { guard !saving else { return }; saving = true; Task { defer { saving = false }; var body = original.object; body["links"] = .array(links); body["expectedRevision"] = original["revision"]; if await shared.mutate(life, path: "/team-lists/" + original["id"].string, method: "PUT", body: .object(body)) != nil, dismiss { editingLink = nil } } }
}

/// Paths mirror public/browser-icons.js, rather than substituting unrelated platform glyphs.
private struct NativeDesktopTeamIcon: View {
    let standup: Bool
    var body: some View {
        Canvas { context, size in
            context.scaleBy(x: size.width / 24, y: size.height / 24)
            var path = Path()
            if standup { for y in [CGFloat(6), 12, 18] { path.move(to: CGPoint(x: 4, y: y)); path.addLine(to: CGPoint(x: 20, y: y)) }; context.stroke(path, with: .foreground, lineWidth: 1.8); for (x, y) in [(CGFloat(8), CGFloat(6)), (16, 12), (11, 18)] { context.fill(Path(ellipseIn: CGRect(x: x - 2, y: y - 2, width: 4, height: 4)), with: .foreground) } }
            else { path.addEllipse(in: CGRect(x: 5, y: 4, width: 6, height: 6)); path.move(to: CGPoint(x: 2, y: 20)); path.addLine(to: CGPoint(x: 2, y: 17)); path.addCurve(to: CGPoint(x: 14, y: 17), control1: CGPoint(x: 2, y: 9), control2: CGPoint(x: 14, y: 9)); path.addLine(to: CGPoint(x: 14, y: 20)); path.move(to: CGPoint(x: 16, y: 4)); path.addCurve(to: CGPoint(x: 16, y: 10), control1: CGPoint(x: 20, y: 4), control2: CGPoint(x: 20, y: 10)); path.move(to: CGPoint(x: 17, y: 13)); path.addCurve(to: CGPoint(x: 22, y: 18), control1: CGPoint(x: 20, y: 13), control2: CGPoint(x: 22, y: 15)); path.addLine(to: CGPoint(x: 22, y: 20)); context.stroke(path, with: .foreground, lineWidth: 1.8) }
        }.accessibilityHidden(true)
    }
}

/// Values the phone "More browser options" menu renders. Equality decides when UIKit may rebuild the open menu.
struct NativeBrowserMoreMenuModel: Equatable {
    struct Profile: Equatable { var id: String; var name: String }
    var tabID: String?
    var hasPage: Bool
    var scale: Int
    var blockVideoAutoplay: Bool
    var controlsHidden: Bool
    var featureChrome: Bool
    var profiles: [Profile]
    var orderedBrowserIDs: [String]?
}
struct NativeBrowserMoreMenuActions {
    var showHistory: () -> Void
    var showDownloads: () -> Void
    var showCertificate: () -> Void
    var toggleControls: () -> Void
    var showDrawer: () -> Void
    var openProfileTab: (String) -> Void
}
/// The menu body sits behind an `Equatable` boundary: page progress, polling and preview captures republish the
/// shared store constantly, and rebuilding an open menu made it flash and jump to the bottom of its scroll range.
struct NativeBrowserMoreMenuContent<TabActions: View>: View, Equatable {
    let model: NativeBrowserMoreMenuModel
    let store: SharedAppStore
    let tabActions: (String) -> TabActions
    let actions: NativeBrowserMoreMenuActions
    static func == (lhs: Self, rhs: Self) -> Bool { lhs.model == rhs.model }
    var body: some View {
        if let id = model.tabID, model.hasPage {
            ControlGroup {
                Button("Decrease page scale", systemImage: "minus") { store.adjustPageScale(id, delta: -10) }.disabled(model.scale <= 25)
                Button("\(model.scale)%") { store.adjustPageScale(id, delta: 0) }.accessibilityLabel("Page scale \(model.scale) percent. Reset to 100 percent")
                Button("Increase page scale", systemImage: "plus") { store.adjustPageScale(id, delta: 10) }.disabled(model.scale >= 500)
            }
            Toggle("Block video autoplay in all tabs", isOn: Binding(get: { model.blockVideoAutoplay }, set: store.setBlockVideoAutoplay))
            Button("View certificate information", systemImage: "lock.shield") { actions.showCertificate() }
        }
        Button("Navigation history", systemImage: "clock.arrow.circlepath") { actions.showHistory() }.accessibilityIdentifier("browser-navigation-history")
        Button("Downloads", systemImage: "arrow.down.circle") { actions.showDownloads() }
        if !model.featureChrome {
            Button(model.controlsHidden ? "Show top controls" : "Hide top controls", systemImage: "rectangle.topthird.inset.filled") { actions.toggleControls() }
            Button("App navigation", systemImage: "sidebar.left") { actions.showDrawer() }
            ForEach(model.profiles, id: \.id) { profile in Button("New browser tab · " + profile.name, systemImage: "plus") { actions.openProfileTab(profile.id) } }
        }
        if let id = model.tabID { tabActions(id) }
    }
}
