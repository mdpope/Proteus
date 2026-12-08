import SwiftUI
import UIKit
import WebKit
import CryptoKit
import ImageIO

/// Reviewed navigation is shared with release builds. Synthetic service access
/// still requires a separate Debug simulator identity/explicit rehearsal launch.
enum NativeDesignPreview {
    static var enabled: Bool { true }
    static var fixtureService: Bool { isolated && ProcessInfo.processInfo.arguments.contains("--native-app-fixture") }
    static var isolated: Bool {
        #if DEBUG && targetEnvironment(simulator)
        return ["org.proteusapp.review.proteus.iphone-preview", "org.proteusapp.review.proteus.ipad-preview"].contains(Bundle.main.bundleIdentifier ?? "") || ProcessInfo.processInfo.arguments.contains("--native-design-preview") || ProcessInfo.processInfo.arguments.contains("--iphone-design-preview")
        #else
        return false
        #endif
    }
}
enum NativePhonePreview { static var enabled: Bool { NativeDesignPreview.enabled && UIDevice.current.userInterfaceIdiom == .phone } }
enum NativePadPreview { static var enabled: Bool { NativeDesignPreview.enabled && UIDevice.current.userInterfaceIdiom == .pad } }

/// Shared overview mark: the two outlined, overlapping tabs used by desktop and web.
struct NativeTabOverviewIcon: View {
    var body: some View {
        Canvas { context, size in
            context.scaleBy(x: size.width / 24, y: size.height / 24)
            var back = Path()
            back.move(to: CGPoint(x: 7, y: 19)); back.addLine(to: CGPoint(x: 5, y: 19))
            back.addQuadCurve(to: CGPoint(x: 3, y: 17), control: CGPoint(x: 3, y: 19))
            back.addLine(to: CGPoint(x: 3, y: 5)); back.addQuadCurve(to: CGPoint(x: 5, y: 3), control: CGPoint(x: 3, y: 3))
            back.addLine(to: CGPoint(x: 15, y: 3)); back.addQuadCurve(to: CGPoint(x: 17, y: 5), control: CGPoint(x: 17, y: 3))
            back.addLine(to: CGPoint(x: 17, y: 7))
            context.stroke(back, with: .foreground, style: StrokeStyle(lineWidth: 1.7, lineCap: .round, lineJoin: .round))
            context.stroke(Path(roundedRect: CGRect(x: 7, y: 7, width: 14, height: 16), cornerRadius: 2), with: .foreground, lineWidth: 1.7)
        }.frame(width: 21, height: 21).accessibilityHidden(true)
    }
}

/// The grouped desktop sidebar palette, kept separate from content and tab chrome.
enum NativeSidebarStyle {
    static var ink: Color { NativePalette.shared.color("sidebarText") }
    static var muted: Color { NativePalette.shared.color("sidebarMuted") }
    static var strong: Color { NativePalette.shared.color("sidebarStrong") }
    static var button: Color { NativePalette.shared.color("sidebarButton") }
    static var group: Color { NativePalette.shared.color("sidebarGroup") }
    static var selected: Color { NativePalette.shared.color("sidebarSelected") }
    static var selectedInk: Color { NativePalette.shared.color("accent") }
    static var border: Color { NativePalette.shared.color("sidebarBorder") }
    static var activeBorder: Color { NativePalette.shared.color("sidebarBorder") }
}

struct NativeSidebarRecentLabel: View {
    let title: String
    let icon: String
    var owner: String? = nil
    var date: Date? = nil
    var selected = false
    var needsInput = false

    var body: some View {
        HStack(alignment: .center, spacing: 7) {
            Image(systemName: icon)
                .font(.caption)
                .frame(width: 16)
                .foregroundStyle(selected ? NativeSidebarStyle.selectedInk : NativeSidebarStyle.muted)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    Text(title).font(.subheadline).lineLimit(1)
                    if needsInput {
                        Image(systemName: "exclamationmark.circle").foregroundStyle(.orange)
                            .accessibilityLabel("Needs your input")
                    }
                }
                if owner != nil || date != nil {
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 4) {
                            if let owner { Text(owner) }
                            if let date {
                                if owner != nil { Text("·").accessibilityHidden(true) }
                                Text(date, format: .relative(presentation: .numeric, unitsStyle: .abbreviated))
                            }
                        }.fixedSize(horizontal: true, vertical: false)
                        if let owner { Text(owner).lineLimit(1) }
                        else if let date {
                            Text(date, format: .relative(presentation: .numeric, unitsStyle: .abbreviated)).lineLimit(1)
                        }
                    }.font(.caption2).foregroundStyle(NativeSidebarStyle.muted)
                }
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(selected ? NativeSidebarStyle.selectedInk : NativeSidebarStyle.ink)
        .padding(.leading, 14).padding(.trailing, 6).padding(.vertical, 3)
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
        .background(selected ? NativeSidebarStyle.selected : .clear, in: RoundedRectangle(cornerRadius: 7))
        .contentShape(Rectangle())
        .help(title)
    }
}

/// Desktop workspace/folder/team/collapse paths, rather than platform substitutions.
struct NativeSidebarIcon: View {
    let kind: String
    var body: some View {
        if kind == "schedules" || kind == "team" {
            // Desktop uses these glyphs directly in its feature navigation.
            Text(kind == "schedules" ? "◷" : "☷").font(.system(size: 22)).frame(width: 18, height: 18).accessibilityHidden(true)
        } else {
        Canvas { context, size in
            context.scaleBy(x: size.width / 24, y: size.height / 24)
            var path = Path()
            switch kind {
            case "home":
                path.move(to: CGPoint(x: 3, y: 10)); path.addLine(to: CGPoint(x: 12, y: 3)); path.addLine(to: CGPoint(x: 21, y: 10)); path.addLine(to: CGPoint(x: 21, y: 20)); path.addQuadCurve(to: CGPoint(x: 20, y: 21), control: CGPoint(x: 21, y: 21)); path.addLine(to: CGPoint(x: 4, y: 21)); path.addQuadCurve(to: CGPoint(x: 3, y: 20), control: CGPoint(x: 3, y: 21)); path.closeSubpath()
                path.move(to: CGPoint(x: 9, y: 21)); path.addLine(to: CGPoint(x: 9, y: 14)); path.addLine(to: CGPoint(x: 15, y: 14)); path.addLine(to: CGPoint(x: 15, y: 21))
            case "workspace":
                path.addRoundedRect(in: CGRect(x: 3, y: 3, width: 18, height: 18), cornerSize: CGSize(width: 3, height: 3))
                path.move(to: CGPoint(x: 3, y: 9)); path.addLine(to: CGPoint(x: 21, y: 9)); path.move(to: CGPoint(x: 9, y: 9)); path.addLine(to: CGPoint(x: 9, y: 21))
            case "folder":
                path.move(to: CGPoint(x: 3, y: 7)); path.addLine(to: CGPoint(x: 3, y: 5)); path.addQuadCurve(to: CGPoint(x: 5, y: 3), control: CGPoint(x: 3, y: 3)); path.addLine(to: CGPoint(x: 10, y: 3)); path.addLine(to: CGPoint(x: 13, y: 6)); path.addLine(to: CGPoint(x: 19, y: 6)); path.addQuadCurve(to: CGPoint(x: 21, y: 8), control: CGPoint(x: 21, y: 6)); path.addLine(to: CGPoint(x: 21, y: 19)); path.addQuadCurve(to: CGPoint(x: 19, y: 21), control: CGPoint(x: 21, y: 21)); path.addLine(to: CGPoint(x: 5, y: 21)); path.addQuadCurve(to: CGPoint(x: 3, y: 19), control: CGPoint(x: 3, y: 21)); path.closeSubpath()
            case "chat":
                path.move(to: CGPoint(x: 3, y: 4)); path.addLine(to: CGPoint(x: 13, y: 4)); path.addQuadCurve(to: CGPoint(x: 16, y: 7), control: CGPoint(x: 16, y: 4)); path.addLine(to: CGPoint(x: 16, y: 12)); path.addQuadCurve(to: CGPoint(x: 13, y: 15), control: CGPoint(x: 16, y: 15)); path.addLine(to: CGPoint(x: 8, y: 15)); path.addLine(to: CGPoint(x: 4, y: 18)); path.addLine(to: CGPoint(x: 4, y: 14)); path.addQuadCurve(to: CGPoint(x: 3, y: 12), control: CGPoint(x: 3, y: 14)); path.closeSubpath()
                path.move(to: CGPoint(x: 17, y: 8)); path.addLine(to: CGPoint(x: 20, y: 8)); path.addQuadCurve(to: CGPoint(x: 22, y: 10), control: CGPoint(x: 22, y: 8)); path.addLine(to: CGPoint(x: 22, y: 17)); path.addQuadCurve(to: CGPoint(x: 20, y: 19), control: CGPoint(x: 22, y: 19)); path.addLine(to: CGPoint(x: 17, y: 19)); path.addLine(to: CGPoint(x: 14, y: 21)); path.addLine(to: CGPoint(x: 14, y: 17))
            case "collapse":
                path.addRoundedRect(in: CGRect(x: 4, y: 4, width: 16, height: 5), cornerSize: CGSize(width: 1, height: 1)); path.addRoundedRect(in: CGRect(x: 4, y: 15, width: 16, height: 5), cornerSize: CGSize(width: 1, height: 1))
            default:
                for x in [CGFloat(3), 14] { for y in [CGFloat(3), 14] { path.addRoundedRect(in: CGRect(x: x, y: y, width: 7, height: 7), cornerSize: CGSize(width: 1, height: 1)) } }
            }
            context.stroke(path, with: .foreground, style: StrokeStyle(lineWidth: 1.8, lineCap: .round, lineJoin: .round))
        }.frame(width: 18, height: 18).accessibilityHidden(true)
        }
    }
}

struct NativeFeatureHeading: View {
    let title: String
    var body: some View {
        Text(title).font(NativePhonePreview.enabled ? .subheadline.weight(.semibold) : .title2.weight(.semibold))
            .lineLimit(1).fixedSize(horizontal: true, vertical: false).layoutPriority(1).foregroundStyle(.primary).accessibilityIdentifier("feature-page-label")
    }
}
enum NativeAddressSwipe {
    static func direction(x: CGFloat, y: CGFloat) -> Int? {
        guard x.isFinite, y.isFinite, abs(x) >= 48, abs(x) > abs(y) * 2 else { return nil }
        return x < 0 ? 1 : -1
    }
    static func chromeVisibility(delta: CGFloat) -> Bool? {
        guard delta.isFinite else { return nil }
        return delta < -72 ? true : delta > 32 ? false : nil
    }
}
private struct NativeTabStepKey: EnvironmentKey { static let defaultValue: ((Int) -> Void)? = nil }
extension EnvironmentValues {
    var nativeTabStep: ((Int) -> Void)? { get { self[NativeTabStepKey.self] } set { self[NativeTabStepKey.self] = newValue } }
}
struct NativeMainTabAdd: View {
    @EnvironmentObject private var shared: SharedAppStore
    @EnvironmentObject private var chrome: NativePhoneChrome
    var body: some View {
        Button { shared.open(nil, scope: "main") } label: { Image(systemName: "plus").frame(width: 44, height: 44).nativeTabHover() }.accessibilityLabel("New main tab").accessibilityIdentifier("phone-new-tab")
    }
}
/// Shared project-style strip with fixed navigation controls.
struct NativeFeatureStrip<Content: View>: View {
    @EnvironmentObject private var chrome: NativePhoneChrome
    var sidebar = true
    var showsAdd = true
    var add: (() -> Void)? = nil
    var addIdentifier = "feature-new-tab"
    var addTitle = "New tab"
    var overviewTitle = "Tab overview"
    let ids: [String]
    let selection: String?
    var revealRevision: UUID? = nil
    @ViewBuilder let content: () -> Content

    var body: some View {
        HStack(spacing: 0) {
            if sidebar { NativeSidebarButton() }
            NativeTabStrip(ids: ids, selection: selection, revealRevision: revealRevision, content: content).scrollIndicators(.hidden)
            Button { chrome.showTabs?() } label: {
                NativeTabOverviewIcon().frame(width: 44, height: 44).nativeTabHover()
            }.accessibilityLabel(overviewTitle)
            if let add {
                Button(action: add) { Image(systemName: "plus").frame(width: 44, height: 44).nativeTabHover() }
                    .accessibilityLabel(addTitle).accessibilityIdentifier(addIdentifier)
            } else if showsAdd {
                NativeMainTabAdd()
            }
        }.buttonStyle(.plain).nativeTabBar().overlay(alignment: .bottom) { Divider() }
    }
}

private struct NativeTabHover: ViewModifier {
    @State private var hovered = false
    func body(content: Content) -> some View {
        content.contentShape(Rectangle()).background(hovered ? NativeTheme.line : .clear)
            .onHover { hovered = NativePadPreview.enabled && $0 }
    }
}

extension View {
    func nativeTabHover() -> some View { modifier(NativeTabHover()) }

    func nativeFeatureTabs(_ title: String, symbol: String, search: Binding<String>? = nil, showsStrip: Bool = true, showsAdd: Bool = true) -> some View {
        toolbar(.hidden, for: .navigationBar)
            .safeAreaInset(edge: .top, spacing: 0) {
                if showsStrip {
                    NativeFeatureStrip(showsAdd: showsAdd, ids: ["master"], selection: "master") {
                        NativeCurrentFeatureTab(title: title, symbol: symbol).id("master")
                    }
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if let search {
                    HStack {
                        Image(systemName: "magnifyingglass").foregroundStyle(NativeTheme.muted)
                        TextField("Search", text: search).textInputAutocapitalization(.never).autocorrectionDisabled()
                        if !search.wrappedValue.isEmpty {
                            Button { search.wrappedValue = "" } label: { Image(systemName: "xmark.circle.fill") }
                                .accessibilityLabel("Clear search")
                        }
                    }.font(.subheadline).padding(10).background(NativeTheme.surface, in: Capsule())
                        .padding(.horizontal, 16).padding(.vertical, 6).background(NativeTheme.background)
                        .accessibilityIdentifier("feature-search")
                }
            }
    }
}

private struct NativeFeaturePage: ViewModifier {
    @EnvironmentObject private var chrome: NativePhoneChrome
    let title: String
    var search: Binding<String>?
    /// A list shown inside another page (for example Chats inside a project) keeps its
    /// search but not a second title, drawer button or main + in the shared header.
    var embedded = false
    /// The page shows its own compact header (a chat inside a project on iPhone).
    var barHidden = false
    var persistentHeader = false
    @Environment(\.nativePhoneAreaActive) private var active
    func body(content: Content) -> some View {
        if NativeDesignPreview.enabled && embedded {
            // Only the search field; the containing page owns the title and bar.
            content.safeAreaInset(edge: .bottom, spacing: 0) {
                if NativePhonePreview.enabled, let search { searchField(search).padding(.horizontal, 16).padding(.vertical, 8).background(NativeTheme.background) }
            }
        } else if NativeDesignPreview.enabled {
            content.navigationTitle("").navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    if NativePhonePreview.enabled {
                        ToolbarItem(placement: .topBarLeading) {
                            Button { chrome.captureCurrent(); withAnimation(.easeInOut(duration: 0.22)) { chrome.drawer = true } } label: { Image(systemName: "sidebar.left") }
                                .accessibilityLabel("App navigation").accessibilityIdentifier("phone-app-navigation")
                        }
                    }
                    if #available(iOS 26.0, *) {
                        ToolbarItem(placement: .topBarLeading) { NativeFeatureHeading(title: title) }.sharedBackgroundVisibility(.hidden)
                    } else {
                        ToolbarItem(placement: .topBarLeading) { NativeFeatureHeading(title: title) }
                    }
                    if NativePhonePreview.enabled { ToolbarItem(placement: .topBarTrailing) { NativeMainTabAdd() } }
                    if NativePadPreview.enabled, let search {
                        ToolbarItem(placement: .topBarTrailing) { searchField(search).frame(width: 230) }
                    }
                }
                .toolbar(NativePhonePreview.enabled && ((chrome.controlsHidden && !persistentHeader) || !active || barHidden) ? .hidden : .visible, for: .navigationBar)
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    if NativePhonePreview.enabled, let search { searchField(search).padding(.horizontal, 16).padding(.vertical, 8).background(NativeTheme.background) }
                }
        } else if let search { content.searchable(text: search) }
        else { content }
    }
    private func searchField(_ text: Binding<String>) -> some View {
        HStack { Image(systemName: "magnifyingglass"); TextField("Search", text: text).textInputAutocapitalization(.never).autocorrectionDisabled(); if !text.wrappedValue.isEmpty { Button { text.wrappedValue = "" } label: { Image(systemName: "xmark.circle.fill") }.accessibilityLabel("Clear search") } }
            .font(.subheadline).padding(11).background(NativeTheme.surface, in: RoundedRectangle(cornerRadius: 20)).accessibilityIdentifier("feature-search")
    }
}
extension View {
    func nativeFeaturePage(_ title: String, search: Binding<String>? = nil, embedded: Bool = false, barHidden: Bool = false, persistentHeader: Bool = false) -> some View { modifier(NativeFeaturePage(title: title, search: search, embedded: embedded, barHidden: barHidden, persistentHeader: persistentHeader)) }
}

struct NativePhoneTab: Identifiable {
    let id: String
    var title: String
    var symbol: String
    var detail: String
    var section: String = ""
    var sectionID: String = ""
    var preview: UIImage?
    var select: () -> Void
    var close: (() -> Void)? = nil
    /// Browser tab identity, so cards offer the same actions as the tab strip (N11-30).
    var browserID: String? = nil
    var overviewContentID: String {
        if let browserID { return "browser:" + browserID }
        return symbol == "bubble.left.and.bubble.right" && !id.hasPrefix("chat:") ? "chat:" + id : id
    }
}

struct NativeOverviewSnapshot {
    let id: String
    let image: UIImage
    let frame: CGRect

    @MainActor static func capture(_ view: UIView, id: String) -> Self? {
        guard let window = view.window else { return nil }
        let rect = view.convert(view.bounds, to: window).intersection(window.bounds)
        guard !rect.isNull, rect.width > 20, rect.height > 20 else { return nil }
        let format = UIGraphicsImageRendererFormat(); format.scale = 1
        var drawn = false
        let image = UIGraphicsImageRenderer(size: rect.size, format: format).image { _ in
            drawn = window.drawHierarchy(in: window.bounds.offsetBy(dx: -rect.minX, dy: -rect.minY), afterScreenUpdates: false)
        }
        return drawn ? Self(id: id, image: image, frame: rect) : nil
    }

    func frame(at progress: CGFloat, in overlay: CGRect, toward card: CGRect) -> CGRect {
        let source = frame.offsetBy(dx: -overlay.minX, dy: -overlay.minY)
        let p = min(max(progress, 0), 1)
        return CGRect(x: source.minX + (card.minX - source.minX) * p,
                      y: source.minY + (card.minY - source.minY) * p,
                      width: source.width + (card.width - source.width) * p,
                      height: source.height + (card.height - source.height) * p)
    }
}

@MainActor final class NativePhoneChrome: ObservableObject {
    private struct TabReveal { let scope: String; let id: String; let revision = UUID() }
    @Published private var tabReveal: TabReveal?
    func revealTab(_ id: String, in scope: String) { tabReveal = TabReveal(scope: scope, id: id) }
    func tabRevealRevision(in scope: String, selection: String?) -> UUID? {
        guard let tabReveal, tabReveal.scope == scope, tabReveal.id == selection else { return nil }
        return tabReveal.revision
    }
    // WebKit hit tests can finish after a notification has opened a different tab.
    private(set) var navigationRevision: UInt64 = 0
    func revealNavigation() {
        navigationRevision &+= 1
        controlsHidden = false
    }
    func toggleControls(for revision: UInt64) {
        guard revision == navigationRevision else { return }
        toggleControls()
    }
    @Published private var storedControlsHidden = false
    var controlsHidden: Bool {
        get { storedControlsHidden }
        set { if storedControlsHidden != newValue { storedControlsHidden = newValue } }
    }
    @Published var browserSurfaceScope: String?
    @Published private var storedDrawer = false
    var drawer: Bool {
        get { storedDrawer }
        set { if storedDrawer != newValue { storedDrawer = newValue } }
    }
    @Published var overview = false
    @Published var overviewProgress: CGFloat = 0
    @Published var currentID = ""
    @Published var visited: [NativePhoneTab] = []
    @Published var featureTabs: [String: [NativePhoneTab]] = [:]
    func featureOverviewItems(for feature: String) -> [NativePhoneTab] {
        let prefix = "feature:" + feature
        return featureTabs.keys.filter { $0 == prefix || $0.hasPrefix(prefix + ":") }.sorted().flatMap { overviewItems(in: $0) }
    }
    func removeFeatureTabs(_ group: String) {
        guard let items = featureTabs.removeValue(forKey: group) else { return }
        let ids = Set(items.map(\.id))
        let retained = visited.filter { !ids.contains($0.id) }
        if retained.count != visited.count { visited = retained }
        let retainedRecents = recent.filter { !ids.contains($0.id) }
        if retainedRecents.count != recent.count { recent = retainedRecents }
        if ids.contains(currentID) { currentID = "" }
    }
    func overviewItems(in group: String) -> [NativePhoneTab] {
        (featureTabs[group] ?? []).map { row in
            var value = row; value.preview = row.symbol == "eye.slash" ? nil : visited.first { $0.id == row.id }?.preview ?? row.preview; return value
        }
    }
    func replaceFeatureTabs(_ group: String, items: [NativePhoneTab], current: String?) {
        let ids = Set(items.map(\.id)), privateIDs = Set(items.filter { $0.symbol == "eye.slash" }.map(\.id)), old = featureTabs[group] ?? []
        visited.removeAll { privateIDs.contains($0.id) || $0.sectionID == group && !ids.contains($0.id) }
        featureTabs[group] = items.map { row in var value = row; value.preview = row.symbol == "eye.slash" ? nil : row.preview ?? old.first { $0.id == row.id }?.preview; return value }
        if let current { if let selected = items.first(where: { $0.id == current }), selected.symbol != "eye.slash" { register(selected) } else { currentID = "" } }
    }
    @Published var recent: [NativePhoneTab] = []
    var interactedAt: [String: Date] = [:]
    var cacheNamespace = "anonymous"
    private var lastCapture: [String: Date] = [:]
    private var captureTask: Task<Void, Never>?
    private var delayedCapture: Task<Void, Never>?
    private var delayedCaptureID = ""
    private var previewRefreshTask: Task<Void, Never>?
    var browserOwnsBack = false
    /// A project/workspace tab is selected: swiping back returns to its home, not the pushed parent.
    var contentOwnsBack = false
    var snapshot: ((String) -> NativeOverviewSnapshot?)?
    var captureBrowserOverview: ((String) -> NativeOverviewSnapshot?)?
    private(set) var overviewSnapshot: NativeOverviewSnapshot?
    private var animateOverviewOnAppear = false
    var showTabs: (() -> Void)?
    var activateArea: ((String) -> Void)?
    var newMainChat: ((Bool) -> Void)?
    var newMainResource: ((String) -> Void)?
    var newRemoteDesktop: ((String?) -> Void)?

    func refreshThumbnails() {
        guard previewRefreshTask == nil else { return }
        previewRefreshTask = Task { @MainActor [weak self] in
            do { try await Task.sleep(for: .milliseconds(60)) } catch { return }
            guard let self else { return }; previewRefreshTask = nil
            var updated = visited
            var changed = false
            for index in updated.indices where updated[index].preview == nil {
                if let image = NativeThumbnailCache.load(cacheNamespace + ":" + updated[index].id) { updated[index].preview = image; changed = true }
            }
            // Publishing each array element separately invalidates the overview
            // repeatedly. An unrelated or missing thumbnail needs no redraw.
            if changed { visited = updated }
        }
    }

    func forgetBrowsers(_ ids: Set<String>) {
        guard !ids.isEmpty else { return }
        let keys = ids.union(ids.map { "browser:" + $0 })
        let retainedVisited = visited.filter { !keys.contains($0.id) }
        let retainedRecent = recent.filter { !keys.contains($0.id) }
        if retainedVisited.count != visited.count { visited = retainedVisited }
        if retainedRecent.count != recent.count { recent = retainedRecent }
        for key in keys { interactedAt.removeValue(forKey: key); lastCapture.removeValue(forKey: key) }
    }
    func reset() { captureTask?.cancel(); captureTask = nil; delayedCapture?.cancel(); delayedCapture = nil; delayedCaptureID = ""; lastCapture = [:]; featureTabs = [:]; visited = []; recent = []; interactedAt = [:]; currentID = ""; snapshot = nil; overviewSnapshot = nil; overview = false; overviewProgress = 0; revealNavigation(); browserSurfaceScope = nil; drawer = false; browserOwnsBack = false; contentOwnsBack = false }
    func register(_ item: NativePhoneTab) {
        if captureTask == nil {
            captureTask = Task { @MainActor [weak self] in
                while !Task.isCancelled {
                    do { try await Task.sleep(for: .seconds(20)) } catch { return }
                    guard let self else { return }; self.captureCurrent()
                }
            }
        }
        if let index = visited.firstIndex(where: { $0.id == item.id }) {
            var updated = item
            updated.preview = item.preview ?? visited[index].preview ?? NativeThumbnailCache.load(cacheNamespace + ":" + item.id)
            visited[index] = updated
        } else { var cached = item; cached.preview = item.preview ?? NativeThumbnailCache.load(cacheNamespace + ":" + item.id); visited.append(cached); if visited.count > 24 { visited.removeFirst(visited.count - 24) } }
        if currentID != item.id { record(item) }
        currentID = item.id
        scheduleCapture()
    }
    func record(_ item: NativePhoneTab) { interactedAt[item.id] = Date(); recent.removeAll { $0.id == item.id }; recent.insert(item, at: 0); if recent.count > 50 { recent.removeLast(recent.count - 50) } }
    func captureCurrent() {
        guard UIApplication.shared.applicationState == .active, currentID.hasPrefix("chat:") || currentID.hasPrefix("document:") || currentID.hasPrefix("resource:"), !overview, !drawer, Date().timeIntervalSince(lastCapture[currentID] ?? .distantPast) >= 5, let index = visited.firstIndex(where: { $0.id == currentID }), let image = captureOverview(currentID)?.image else { return }
        visited[index].preview = image
        // Owner-hosted Scratchpad contents stay transient on this device. Its
        // ordinary overview image is available for this session only.
        if !(currentID.hasPrefix("resource:") && visited[index].symbol == "note.text") { NativeThumbnailCache.save(image, key: cacheNamespace + ":" + currentID) }
        lastCapture[currentID] = Date()
    }
    func scheduleCapture() {
        let expected = currentID
        guard expected.hasPrefix("chat:") || expected.hasPrefix("document:") || expected.hasPrefix("resource:") else { return }
        guard Date().timeIntervalSince(lastCapture[expected] ?? .distantPast) > 5 else { return }
        if delayedCapture != nil && delayedCaptureID == expected { return }
        delayedCapture?.cancel(); delayedCaptureID = expected
        delayedCapture = Task { @MainActor [weak self] in
            do { try await Task.sleep(for: .milliseconds(700)) } catch { return }
            guard let self else { return }; delayedCapture = nil; delayedCaptureID = ""
            if currentID == expected { captureCurrent() }
        }
    }
    func setControlsHidden(_ hidden: Bool) {
        guard controlsHidden != hidden else { return }
        withAnimation(UIAccessibility.isReduceMotionEnabled ? nil : .easeInOut(duration: 0.18)) { controlsHidden = hidden }
    }
    func toggleControls() { setControlsHidden(!controlsHidden) }
    func captureOverview(_ id: String) -> NativeOverviewSnapshot? {
        if id.hasPrefix("browser:") { return captureBrowserOverview?(String(id.dropFirst("browser:".count))) }
        return snapshot?(id)
    }
    func beginOverview(capture: (() -> NativeOverviewSnapshot?)? = nil) {
        guard !overview else { return }
        overviewSnapshot = UIAccessibility.isReduceMotionEnabled ? nil : (capture ?? { self.captureOverview(self.currentID) })()
        overviewProgress = 0; overview = true
    }
    func pinch(_ scale: CGFloat) {
        beginOverview()
        overviewProgress = min(1, max(0, (1 - scale) / 0.48))
    }
    func finishPinch(committed: Bool) {
        withAnimation(UIAccessibility.isReduceMotionEnabled ? .linear(duration: 0.01) : .spring(response: 0.38, dampingFraction: 0.9)) { overviewProgress = committed ? 1 : 0 }
        if !committed { Task { @MainActor in try? await Task.sleep(for: .milliseconds(400)); if overviewProgress == 0 { overview = false; overviewSnapshot = nil } } }
    }
    func openOverview(capture: (() -> NativeOverviewSnapshot?)? = nil) {
        guard !overview else {
            finishPinch(committed: true)
            return
        }
        animateOverviewOnAppear = true
        beginOverview(capture: capture)
    }
    func overviewDidAppear() {
        guard animateOverviewOnAppear else { return }
        animateOverviewOnAppear = false
        finishPinch(committed: true)
    }
    func closeOverview(select item: NativePhoneTab? = nil) {
        if let item { currentID = item.overviewContentID; item.select() }
        finishPinch(committed: false)
    }
}

/// A weak capture hook for the visible surface; cached captures never load another page.
struct NativePhoneSurface: UIViewRepresentable {
    let chrome: NativePhoneChrome
    let contentID: String
    var overviewEnabled = false
    func makeCoordinator() -> InteractionObserver { InteractionObserver() }
    func makeUIView(context: Context) -> UIView { let view = UIView(); view.isUserInteractionEnabled = false; return view }
    func updateUIView(_ view: UIView, context: Context) {
        context.coordinator.chrome = chrome; context.coordinator.surface = view; context.coordinator.overviewEnabled = overviewEnabled
        DispatchQueue.main.async { [weak observer = context.coordinator] in observer?.install() }
        let id = contentID
        chrome.snapshot = { [weak view] requestedID in
            guard requestedID == id, let view else { return nil }
            return NativeOverviewSnapshot.capture(view, id: id)
        }
        chrome.scheduleCapture()
    }
    static func dismantleUIView(_ view: UIView, coordinator: InteractionObserver) { coordinator.remove() }
    final class InteractionObserver: NSObject, UIGestureRecognizerDelegate {
        weak var chrome: NativePhoneChrome?
        weak var surface: UIView?
        var overviewEnabled = false
        private weak var host: UIWindow?
        private var gestures: [UIGestureRecognizer] = []
        func install() {
            guard let window = surface?.window, host !== window else { return }
            remove(); host = window
            let tap = UITapGestureRecognizer(target: self, action: #selector(interacted(_:)))
            let pan = UIPanGestureRecognizer(target: self, action: #selector(interacted(_:)))
            let pinch = UIPinchGestureRecognizer(target: self, action: #selector(pinched(_:)))
            let doubleTap = UITapGestureRecognizer(target: self, action: #selector(toggleControls(_:)))
            doubleTap.numberOfTapsRequired = 2
            gestures = [tap, pan, pinch, doubleTap]
            for gesture in gestures { gesture.cancelsTouchesInView = false; gesture.delaysTouchesBegan = false; gesture.delaysTouchesEnded = false; gesture.delegate = self; window.addGestureRecognizer(gesture) }
        }
        func remove() { for gesture in gestures { host?.removeGestureRecognizer(gesture) }; gestures = []; host = nil }
        @objc private func toggleControls(_ gesture: UITapGestureRecognizer) {
            guard gesture.state == .ended, let chrome, chrome.browserSurfaceScope == nil, let window = host else { return }
            let point = gesture.location(in: window)
            let hit = window.hitTest(point, with: nil)
            guard !NativeChromeHitTest.containsEditorOrControl(hit) else { return }
            var current = hit
            while let value = current {
                if let webView = value as? WKWebView {
                    let local = window.convert(point, to: webView)
                    let revision = chrome.navigationRevision
                    Task { @MainActor [weak chrome, weak webView] in
                        guard let webView, await NativeChromeHitTest.isBackground(local, in: webView) else { return }
                        chrome?.toggleControls(for: revision)
                    }
                    return
                }
                if let label = value as? UILabel, label.text?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty == false { return }
                current = value.superview
            }
            chrome.toggleControls()
        }
        @objc private func pinched(_ gesture: UIPinchGestureRecognizer) {
            guard overviewEnabled, let chrome else { return }
            if gesture.state == .began || gesture.state == .changed { if gesture.scale < 0.98 { chrome.pinch(gesture.scale) } }
            else if gesture.state == .ended, chrome.overview { chrome.finishPinch(committed: gesture.scale < 0.75) }
            else if gesture.state == .cancelled || gesture.state == .failed, chrome.overview { chrome.finishPinch(committed: false) }
        }
        func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool { !(gestureRecognizer is UIPinchGestureRecognizer) || overviewEnabled }
        @objc private func interacted(_ gesture: UIGestureRecognizer) { if gesture.state == .ended { chrome?.scheduleCapture() } }
        func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool { guard let surface else { return false }; return surface.bounds.contains(touch.location(in: surface)) }
        func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer) -> Bool { true }
    }
}

/// Keep UIKit's interactive previous-page reveal when the visible Back button is removed.
struct NativePhoneBackNavigation: ViewModifier {
    func body(content: Content) -> some View {
        if NativePhonePreview.enabled {
            content.navigationBarBackButtonHidden(true).background(PhonePopBridge().frame(width: 0, height: 0))
        } else { content }
    }
}
private struct PhonePopBridge: UIViewControllerRepresentable {
    @EnvironmentObject private var chrome: NativePhoneChrome
    func makeUIViewController(context: Context) -> PopController { PopController() }
    func updateUIViewController(_ controller: PopController, context: Context) { controller.chrome = chrome; controller.install() }
    final class PopController: UIViewController, UIGestureRecognizerDelegate {
        weak var chrome: NativePhoneChrome?
        private weak var pop: UIGestureRecognizer?
        private weak var formerDelegate: UIGestureRecognizerDelegate?
        private weak var contentPop: UIGestureRecognizer?
        private weak var formerContentDelegate: UIGestureRecognizerDelegate?
        override func viewDidAppear(_ animated: Bool) { super.viewDidAppear(animated); install() }
        func install() {
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                guard let nav = self.navigationController, let gesture = nav.interactivePopGestureRecognizer else { return }
                if gesture.delegate !== self { self.formerDelegate = gesture.delegate; self.pop = gesture; gesture.delegate = self }
                gesture.isEnabled = nav.viewControllers.count > 1
                if #available(iOS 26.0, *), let contentGesture = nav.interactiveContentPopGestureRecognizer {
                    if contentGesture.delegate !== self { self.formerContentDelegate = contentGesture.delegate; self.contentPop = contentGesture; contentGesture.delegate = self }
                    contentGesture.isEnabled = nav.viewControllers.count > 1
                }
            }
        }
        func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
            guard let nav = navigationController, nav.viewControllers.count > 1, nav.transitionCoordinator == nil, chrome?.browserOwnsBack != true, chrome?.contentOwnsBack != true else { return false }
            // iOS 26 also installs a content pan. Reserve only its leading edge for app Back.
            if gestureRecognizer === contentPop {
                guard gestureRecognizer.location(in: nav.view).x <= 64, let pan = gestureRecognizer as? UIPanGestureRecognizer else { return false }
                let velocity = pan.velocity(in: nav.view)
                guard velocity.x > 0, velocity.x > abs(velocity.y) else { return false }
            }
            chrome?.captureCurrent()
            return true
        }
        override func viewWillDisappear(_ animated: Bool) {
            if pop?.delegate === self { pop?.delegate = formerDelegate }
            if contentPop?.delegate === self { contentPop?.delegate = formerContentDelegate }
            super.viewWillDisappear(animated)
        }
    }
}

struct NativePhoneOverview: View {
    @ObservedObject var chrome: NativePhoneChrome
    let items: [NativePhoneTab]
    var title = "Tabs"
    var selectedID: String? = nil
    var accessibilityID = "phone-tab-overview"
    @State private var readerInteracted = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private var sections: [(id: String, title: String, items: [NativePhoneTab])] {
        var result: [(id: String, title: String, items: [NativePhoneTab])] = []
        for item in items { let id = item.sectionID.isEmpty ? item.section : item.sectionID; if let index = result.indices.last, result[index].id == id { result[index].items.append(item) } else { result.append((id, item.section, [item])) } }
        return result
    }
    private struct OverviewRow: Identifiable {
        let id: String
        var heading: String?
        var items: [NativePhoneTab] = []
    }
    private func overviewRows(columns: Int) -> [OverviewRow] {
        sections.flatMap { section in
            let header = section.title.isEmpty ? [] : [OverviewRow(id: "header:" + section.id, heading: section.title)]
            let cards = stride(from: 0, to: section.items.count, by: columns).map { start in
                OverviewRow(id: "row:" + section.items[start].id, items: Array(section.items[start..<min(start + columns, section.items.count)]))
            }
            return header + cards
        }
    }
    private var activeID: String { selectedID ?? chrome.currentID }
    private var current: NativePhoneTab? { items.first { $0.id == activeID } }
    private var transitionSnapshot: NativeOverviewSnapshot? {
        guard !reduceMotion, let snapshot = chrome.overviewSnapshot, snapshot.id == current?.overviewContentID else { return nil }
        return snapshot
    }
    var body: some View {
        GeometryReader { geometry in
            let p = chrome.overviewProgress
            // Pin the width before aspect-fill: a tall WebKit snapshot must never
            // contribute its intrinsic width to a flexible grid column.
            let columns = NativePadPreview.enabled ? 3 : 2
            let tileWidth = max(1, (geometry.size.width - 36 - CGFloat(columns - 1) * 18) / CGFloat(columns))
            let rows = overviewRows(columns: columns)
            ZStack(alignment: .topLeading) {
                VStack(spacing: 0) {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(title).font(.title2.bold())
                            let count = items.filter { !$0.id.hasPrefix("project-home:") && !$0.id.hasPrefix("workspace-home:") }.count
                            Text("\(count) " + (count == 1 ? "tab" : "tabs")).font(.caption).foregroundStyle(NativeTheme.muted).accessibilityIdentifier("overview-tab-count")
                        }; Spacer()
                        Button("Done") { chrome.closeOverview() }.frame(minWidth: 44, minHeight: 44)
                    }.padding(.horizontal, 20)
                    ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 16) {
                        ForEach(rows) { row in
                        Group {
                        if let heading = row.heading {
                            Text(heading).font(.headline).padding(.horizontal, 18)
                        } else {
                        HStack(alignment: .top, spacing: 18) {
                            ForEach(row.items) { item in
                                Button { chrome.closeOverview(select: item) } label: {
                                    VStack(alignment: .leading, spacing: 7) {
                                        Group {
                                            let image = item.id == activeID ? transitionSnapshot?.image ?? item.preview : item.preview
                                            if let image {
                                                Image(uiImage: image).resizable().scaledToFill().frame(width: tileWidth, height: 225, alignment: .top).clipped()
                                                    .accessibilityIdentifier(item.symbol == NativeTabSymbol.remoteDesktop ? "remote-desktop-thumbnail" : "tab-thumbnail")
                                            } else if let browserID = item.browserID {
                                                NativeBrowserThumbnail(id: browserID) { placeholder(item) }
                                                    .frame(width: tileWidth, height: 225, alignment: .top).clipped()
                                            } else { placeholder(item) }
                                        }.frame(width: tileWidth, height: 225).clipShape(RoundedRectangle(cornerRadius: 15))
                                            .overlay { RoundedRectangle(cornerRadius: 15).stroke(item.id == activeID ? NativeTheme.accent : NativeTheme.line, lineWidth: 1) }
                                            .background {
                                                // Only the selected tile participates in the pinch
                                                // transition. Ordinary overview scrolling needs no
                                                // per-card geometry preferences or dictionary merges.
                                                if item.id == activeID && transitionSnapshot != nil {
                                                    GeometryReader { tile in Color.clear.preference(key: PhoneTabRects.self, value: [item.id: tile.frame(in: .named("phone-overview"))]) }
                                                }
                                            }
                                        Label { Text(item.title) } icon: { NativeTabSymbol.image(item.symbol) }.font(.caption).lineLimit(2)
                                        Text(item.detail).font(.caption2).foregroundStyle(NativeTheme.muted).lineLimit(2)
                                    }.frame(width: tileWidth, alignment: .leading).contentShape(Rectangle())
                                }.buttonStyle(.plain).accessibilityIdentifier("phone-tab-" + item.id).id(item.id)
                                // N11-30: close in the corner, plus the tab's actions on long press.
                                .overlay(alignment: .topTrailing) {
                                    if let close = item.close {
                                        Button(action: close) {
                                            Image(systemName: "xmark").font(.system(size: 12, weight: .bold)).foregroundStyle(.primary)
                                                .frame(width: 26, height: 26).background(NativeTheme.surface, in: Circle())
                                                .frame(width: 44, height: 44).contentShape(Rectangle())
                                        }.buttonStyle(.plain).accessibilityLabel("Close " + item.title).accessibilityIdentifier("phone-tab-close-" + item.id)
                                    }
                                }
                                .contextMenu {
                                    Button("Open", systemImage: "arrow.up.forward.square") { chrome.closeOverview(select: item) }
                                    if let browserID = item.browserID {
                                        NativeBrowserTabActions(id: browserID, close: item.close, orderedBrowserIDs: items.compactMap(\.browserID))
                                    }
                                    else if let close = item.close { Button("Close tab", systemImage: "xmark", role: .destructive, action: close) }
                                }
                            }
                        }.padding(.horizontal, 18)
                        }
                        }.id(row.id)
                        }
                        }.background(NativeScrollProbe(onSnapshot: { _ in }, onInteraction: { active in if active { readerInteracted = true } }).frame(width: 1, height: 1).opacity(0))
                    }
                    // Open on the current tab, centred (the last tab naturally rests at the bottom), as on desktop.
                    .task(id: current?.id) {
                        guard !readerInteracted, let current, let row = rows.first(where: { $0.items.contains(where: { $0.id == current.id }) }) else { return }
                        await Task.yield()
                        guard !Task.isCancelled, !readerInteracted else { return }
                        proxy.scrollTo(row.id, anchor: .center)
                        try? await Task.sleep(for: .milliseconds(120))
                        guard !Task.isCancelled, !readerInteracted else { return }
                        proxy.scrollTo(row.id, anchor: .center)
                    }
                    }
                // N11-29: cover the bottom safe area too, so the page's toolbar never shows through.
                }.background(NativeTheme.background.ignoresSafeArea()).opacity(reduceMotion ? p : max(0, (p - 0.12) / 0.88))
            }.coordinateSpace(name: "phone-overview")
            // Consume tile geometry as an overlay preference, never as parent @State.
            // Writing each scrolling/lazy-grid rect back into layout creates a frame loop.
            .overlayPreferenceValue(PhoneTabRects.self, alignment: .topLeading) { targets in
                if let snapshot = transitionSnapshot {
                    let overlay = geometry.frame(in: .global)
                    let target = targets[activeID] ?? snapshot.frame.offsetBy(dx: -overlay.minX, dy: -overlay.minY)
                    NativeOverviewZoom(snapshot: snapshot, overlay: overlay, target: target, progress: p)
                        .allowsHitTesting(false).accessibilityHidden(true)
                }
            }
        // Cover the real WebKit surface before the first scaled frame appears.
        }.background(NativeTheme.background.ignoresSafeArea()).clipped()
            .task { await Task.yield(); if !Task.isCancelled { chrome.overviewDidAppear() } }
            .accessibilityElement(children: .contain).accessibilityIdentifier(accessibilityID)
    }

    private func placeholder(_ item: NativePhoneTab) -> some View {
        VStack(spacing: 12) {
            NativeTabSymbol.image(item.symbol, size: 40).font(.title)
            if item.symbol != NativeTabSymbol.remoteDesktop { Text("Preview unavailable").font(.caption) }
        }
            .frame(maxWidth: .infinity, maxHeight: .infinity).background(NativeTheme.surface)
    }
}
private struct NativeOverviewZoom: View, Animatable {
    let snapshot: NativeOverviewSnapshot
    let overlay: CGRect
    let target: CGRect
    var progress: CGFloat
    var animatableData: CGFloat {
        get { progress }
        set { progress = newValue }
    }
    var body: some View {
        let rect = snapshot.frame(at: progress, in: overlay, toward: target)
        let p = min(max(progress, 0), 1)
        Image(uiImage: snapshot.image).resizable().scaledToFill()
            .frame(width: rect.width, height: rect.height, alignment: .top)
            .clipped().clipShape(RoundedRectangle(cornerRadius: 15 * p))
            .offset(x: rect.minX, y: rect.minY)
            .opacity(min(1, (1 - p) / 0.12))
    }
}
private struct PhoneTabRects: PreferenceKey {
    static var defaultValue: [String: CGRect] = [:]
    static func reduce(value: inout [String: CGRect], nextValue: () -> [String: CGRect]) { value.merge(nextValue(), uniquingKeysWith: { _, new in new }) }
}

extension View {
    @ViewBuilder func nativePhoneDestination<Destination: View>(isPresented: Binding<Bool>, @ViewBuilder destination: @escaping () -> Destination) -> some View {
        if NativePhonePreview.enabled { navigationDestination(isPresented: isPresented, destination: destination) } else { self }
    }
}

private struct NativePhoneAreaActiveKey: EnvironmentKey { static var defaultValue = true }
extension EnvironmentValues {
    var nativePhoneAreaActive: Bool {
        get { self[NativePhoneAreaActiveKey.self] }
        set { self[NativePhoneAreaActiveKey.self] = newValue }
    }
}

/// Private, bounded last-good images. This cache never loads an unloaded page.
enum NativeThumbnailCache {
    private static let writer = DispatchQueue(label: "org.proteusapp.review.proteus.thumbnail-cache", qos: .utility)
    private static let images: NSCache<NSString, UIImage> = {
        let cache = NSCache<NSString, UIImage>(); cache.countLimit = 100; cache.totalCostLimit = 20 * 1024 * 1024; return cache
    }()
    private static let lock = NSLock()
    private static var reading = Set<String>()
    private static var missing: [String: Date] = [:]
    private static var directory: URL { URL.applicationSupportDirectory.appending(path: "tab-thumbnails", directoryHint: .isDirectory) }
    private static var desktopDirectory: URL { directory.appending(path: "desktop-browser", directoryHint: .isDirectory) }
    private static func file(_ key: String, desktop: Bool = false) -> URL {
        (desktop ? desktopDirectory : directory).appending(path: SHA256.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined() + ".jpg")
    }
    // Publish a single presentation change for a batch of disk reads. A large
    // overview must not rebuild both grids once for every loaded thumbnail.
    private static var notificationPending = false
    private static func announceReady() {
        DispatchQueue.main.async {
            guard !notificationPending else { return }
            notificationPending = true
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
                notificationPending = false
                NotificationCenter.default.post(name: Notification.Name("ProteusThumbnailReady"), object: nil)
            }
        }
    }
    static func cached(_ key: String) -> UIImage? { images.object(forKey: key as NSString) }
    static func missingFiles(_ keys: [String]) async -> Set<String> {
        await withCheckedContinuation { continuation in
            writer.async { continuation.resume(returning: Set(keys.filter { !contains($0) })) }
        }
    }
    private static func contains(_ key: String) -> Bool {
        cached(key) != nil || FileManager.default.fileExists(atPath: file(key).path) || FileManager.default.fileExists(atPath: file(key, desktop: true).path)
    }
    static func importBrowserPreviews(_ frames: [(key: String, data: Data)]) {
        guard !frames.isEmpty else { return }
        writer.async {
            var changed = false
            for frame in frames where !contains(frame.key) {
                guard frame.data.count <= 66_000, frame.data.starts(with: [0xff, 0xd8]),
                      let source = CGImageSourceCreateWithData(frame.data as CFData, nil),
                      let dimensions = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
                      let width = dimensions[kCGImagePropertyPixelWidth] as? Int, (1...800).contains(width),
                      let height = dimensions[kCGImagePropertyPixelHeight] as? Int, (1...1200).contains(height)
                else { continue }
                do {
                    try store(frame.data, key: frame.key, desktop: true)
                    changed = true
                } catch { /* Treat an unavailable cache as a missing preview. */ }
            }
            if changed {
                try? prune(desktop: true)
                announceReady()
            }
        }
    }
    static func load(_ key: String) -> UIImage? {
        if let image = cached(key) { return image }
        lock.lock()
        let shouldRead = Date().timeIntervalSince(missing[key] ?? .distantPast) >= 30 && reading.insert(key).inserted
        lock.unlock()
        guard shouldRead else { return nil }
        // Overview construction never performs one filesystem read per tab on
        // the main thread. Missing files are negatively cached, too.
        writer.async {
            var found = false
            defer {
                lock.lock()
                reading.remove(key)
                missing[key] = found ? nil : Date()
                if missing.count > 512 {
                    for old in missing.sorted(by: { $0.value < $1.value }).prefix(missing.count - 512) { missing.removeValue(forKey: old.key) }
                }
                lock.unlock()
            }
            guard let (image, size) = read(file(key)) ?? read(file(key, desktop: true)) else { return }
            found = true
            images.setObject(image, forKey: key as NSString, cost: image.cgImage.map { $0.bytesPerRow * $0.height } ?? size)
            announceReady()
        }
        return nil
    }
    private static func read(_ url: URL) -> (UIImage, Int)? {
        guard let size = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize, size <= 262144,
              let data = try? Data(contentsOf: url), let image = UIImage(data: data)?.preparingForDisplay() else { return nil }
        return (image, data.count)
    }
    static func save(_ image: UIImage, key: String) {
        writer.async { autoreleasepool { write(image, key: key) } }
    }
    private static func write(_ image: UIImage, key: String) {
        guard image.size.width > 0, image.size.height > 0 else { return }
        let scale = min(1, 360 / image.size.width, 640 / image.size.height)
        let width = image.size.width * scale, height = image.size.height * scale
        let format = UIGraphicsImageRendererFormat(); format.scale = 1
        let resized = UIGraphicsImageRenderer(size: CGSize(width: width, height: height), format: format).image { _ in image.draw(in: CGRect(x: 0, y: 0, width: width, height: height)) }
        images.setObject(resized, forKey: key as NSString, cost: resized.cgImage.map { $0.bytesPerRow * $0.height } ?? 262144)
        announceReady()
        guard let data = resized.jpegData(compressionQuality: 0.65), data.count <= 262144 else { return }
        do { try store(data, key: key); try prune() }
        catch { /* Keep the previous good preview and the icon fallback. */ }
    }
    private static func store(_ data: Data, key: String, desktop: Bool = false) throws {
        let destination = file(key, desktop: desktop)
        try FileManager.default.createDirectory(at: destination.deletingLastPathComponent(), withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        try data.write(to: destination, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        lock.lock()
        missing[key] = nil
        lock.unlock()
    }
    private static func prune(desktop: Bool = false) throws {
        let files = try FileManager.default.contentsOfDirectory(at: desktop ? desktopDirectory : directory, includingPropertiesForKeys: [.fileSizeKey, .contentModificationDateKey]).filter { $0.pathExtension == "jpg" }.sorted { ((try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast) > ((try? $1.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast) }
        let maximumCount = desktop ? 500 : 200
        let maximumBytes = (desktop ? 32 : 24) * 1024 * 1024
        var bytes = 0
        for (index, url) in files.enumerated() { bytes += (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0; if index >= maximumCount || bytes > maximumBytes { try? FileManager.default.removeItem(at: url) } }
    }
    static func remove(_ key: String) {
        images.removeObject(forKey: key as NSString)
        writer.async {
            try? FileManager.default.removeItem(at: file(key))
            try? FileManager.default.removeItem(at: file(key, desktop: true))
            images.removeObject(forKey: key as NSString)
        }
    }
}

struct NativeBrowserThumbnail<Placeholder: View>: View {
    @EnvironmentObject private var shared: SharedAppStore
    let id: String
    @ViewBuilder let placeholder: () -> Placeholder
    @State private var loadedKey: String?
    @State private var image: UIImage?

    var body: some View {
        let key = shared.browserPreviewKey(id)
        Group {
            if loadedKey == key, let image {
                Image(uiImage: image).resizable().scaledToFill().accessibilityIdentifier("browser-page-thumbnail")
            } else { placeholder() }
        }
        .task(id: key) { refresh(key) }
        .onReceive(NotificationCenter.default.publisher(for: Notification.Name("ProteusThumbnailReady"))) { _ in
            refresh(key)
        }
    }

    private func refresh(_ key: String?) {
        if loadedKey != key { loadedKey = key; image = nil }
        if let key, let cached = (image == nil ? NativeThumbnailCache.load(key) : NativeThumbnailCache.cached(key)),
           image !== cached { image = cached }
    }
}

struct NativeAdjacentTabSwipe: ViewModifier {
    @Environment(\.nativeTabStep) private var step
    var enabled = true
    var fallback: ((Int) -> Void)? = nil
    func body(content: Content) -> some View {
        content.simultaneousGesture(DragGesture(minimumDistance: 24).onEnded { value in
            guard enabled, let direction = NativeAddressSwipe.direction(x: value.translation.width, y: value.translation.height) else { return }
            (step ?? fallback)?(direction)
        }, including: enabled && (step != nil || fallback != nil) ? .all : .none)
    }
}
extension View {
    func nativeAdjacentTabSwipe(enabled: Bool = true, fallback: ((Int) -> Void)? = nil) -> some View { modifier(NativeAdjacentTabSwipe(enabled: enabled, fallback: fallback)) }
}

struct NativeBrowserTabDialog: Identifiable {
    enum Action: Equatable { case rename, move, copy }
    let tab: BrowserDescriptor
    let action: Action
    var id: String { tab.id }
}

private struct NativeBrowserTabDialogKey: EnvironmentKey {
    static let defaultValue: ((NativeBrowserTabDialog) -> Void)? = nil
}

extension EnvironmentValues {
    var nativeBrowserTabDialog: ((NativeBrowserTabDialog) -> Void)? {
        get { self[NativeBrowserTabDialogKey.self] }
        set { self[NativeBrowserTabDialogKey.self] = newValue }
    }
}

/// Everything the shared browser actions render. Equality is the only reason SwiftUI may rebuild an open menu.
struct NativeBrowserTabActionsModel: Equatable {
    var tab: BrowserDescriptor
    var loaded: Bool
    var canPresentDialogs: Bool
    var showsBulkClose: Bool
    var others: [String]
    var toRight: [String]
}

/// Browser actions shared by the strip, navigation drawer, overview and More menu.
///
/// The wrapper reads the store, but the rendered rows sit behind an `Equatable` boundary. Store
/// publications (polling, page progress, previews) therefore never rebuild an open UIKit menu, which
/// is what made it flash and jump back to the bottom of its scroll position.
struct NativeBrowserTabActions: View {
    @EnvironmentObject private var shared: SharedAppStore
    @Environment(\.nativeBrowserTabDialog) private var presentDialog
    let id: String
    var close: (() -> Void)? = nil
    var showsBulkClose = true
    var orderedBrowserIDs: [String]? = nil

    var body: some View {
        if let model = model {
            NativeBrowserTabActionsContent(model: model, store: shared, present: presentDialog, close: close).equatable()
        }
    }
    private var model: NativeBrowserTabActionsModel? {
        guard let tab = shared.browserTabs.first(where: { $0.id == id }) else { return nil }
        let visible = shared.tabs(in: tab.scope).filter { !$0.hidden }.map(\.id)
        let allowed = Set(visible)
        let siblings = orderedBrowserIDs?.filter(allowed.contains) ?? visible
        var others: [String] = [], toRight: [String] = []
        if showsBulkClose, let index = siblings.firstIndex(of: id) {
            others = siblings.filter { $0 != id }
            toRight = Array(siblings.dropFirst(index + 1))
        }
        return NativeBrowserTabActionsModel(tab: tab, loaded: !shared.unloadedBrowsers.contains(tab.id) && shared.isBrowserLoaded(tab.id), canPresentDialogs: presentDialog != nil, showsBulkClose: showsBulkClose && siblings.contains(id), others: others, toRight: toRight)
    }
}

struct NativeBrowserTabActionsContent: View, Equatable {
    let model: NativeBrowserTabActionsModel
    let store: SharedAppStore
    let present: ((NativeBrowserTabDialog) -> Void)?
    let close: (() -> Void)?
    static func == (lhs: Self, rhs: Self) -> Bool { lhs.model == rhs.model }

    var body: some View {
        let tab = model.tab, id = tab.id
        Button("New tab to left", systemImage: "plus") {
            store.open(nil, scope: tab.scope, profileId: tab.profileId, beforeSourceID: id, incognito: tab.incognito, privateSourceID: tab.incognito ? id : nil)
        }
        Button("New tab to right", systemImage: "plus") {
            store.open(nil, scope: tab.scope, profileId: tab.profileId, afterSourceID: id, incognito: tab.incognito, privateSourceID: tab.incognito ? id : nil)
        }
        Button("Duplicate tab", systemImage: "plus.square.on.square") { store.duplicateBrowser(id) }
        Button("Duplicate as Incognito tab", systemImage: "eye.slash") { store.duplicateBrowser(id, incognito: true) }
        if model.canPresentDialogs, let present {
            Button("Rename tab…", systemImage: "pencil") { present(.init(tab: tab, action: .rename)) }
            if !tab.incognito {
                Button("Move to…", systemImage: "arrow.right.square") { present(.init(tab: tab, action: .move)) }
                Button("Copy to…", systemImage: "square.on.square") { present(.init(tab: tab, action: .copy)) }
            }
        }
        if !model.loaded {
            Button("Load tab", systemImage: "arrow.clockwise") { store.reload(id) }
        } else {
            Button("Reload", systemImage: "arrow.clockwise") { store.refreshBrowser(id) }
            Button("Unload browser tab", systemImage: "pause.circle") { store.unload(id) }.disabled(tab.persist)
        }
        if !tab.incognito { Button(tab.persist ? "Do not persist tab" : "Persist tab", systemImage: tab.persist ? "pin.slash" : "pin") { store.persistBrowser(id, enabled: !tab.persist) } }
        if let url = tab.url, !url.isEmpty { Button("Copy link", systemImage: "link") { store.copyBrowserText(url, id: id) } }
        Button("Copy Proteus tab ID", systemImage: "number") { store.copyBrowserText(tab.contentTabId ?? id, id: id) }
        Divider()
        Button("Close tab", systemImage: "xmark", role: .destructive) {
            if let close { close() } else { store.close(id) }
        }
        if model.showsBulkClose {
            Button("Close other browser tabs", role: .destructive) { model.others.forEach { store.close($0) } }.disabled(model.others.isEmpty)
            Button("Close browser tabs to the right", role: .destructive) { model.toRight.forEach { store.close($0) } }.disabled(model.toRight.isEmpty)
        }
    }
}
