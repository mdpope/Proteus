import Foundation

struct NativeContentTab: Identifiable, Codable, Equatable {
    let id: String
    var title: String
    let kind: String
    let hostID: String?
    var setup: NativeChatSetup? = nil
    var resourceScope: String? = nil
    var sourceChatID: String? = nil
    var documentID: String? = nil
    var resource: JSON? = nil
    var iconKind: String { resource?["kind"].string == "workspace-file" ? "workspace-file" : kind }
}

struct NativeBrowserMembership: Equatable {
    let id: String
    let scope: String
    init(_ tab: BrowserDescriptor) { id = tab.id; scope = tab.scope }
}

enum NativeContentTabProjection {
    /// Match the owner’s metadata merge before deciding whether there is anything to send.
    static func browserMetadataUpdate(_ local: JSON, owner: JSON) -> JSON? {
        var update = local.object
        update["url"] = owner["url"]
        update["history"] = owner.object["history"]
        for key in ["hidden", "persist"] where !local[key].bool { update.removeValue(forKey: key) }
        if owner["openedAt"] != .null { update["openedAt"] = owner["openedAt"] }
        // The owner accepts recency changes at one-minute granularity.
        for key in ["lastTouchedAt", "lastActivityAt"] {
            guard let previous = ProviderAllowance.date(owner[key].string) else { continue }
            let elapsed = ProviderAllowance.date(local[key].string)?.timeIntervalSince(previous)
            if (elapsed ?? 0) < 60 { update[key] = owner[key] }
        }
        let result = JSON.object(update)
        return result == owner ? nil : result
    }

    static func successor(afterClosing id: String, in order: [String], survives: (String) -> Bool = { _ in true }) -> String? {
        guard let index = order.firstIndex(of: id) else { return nil }
        return order.dropFirst(index + 1).first(where: survives) ?? order.prefix(index).reversed().first(where: survives)
    }
    struct Insertion { let sourceID: String; let before: Bool }
    static func restored(_ tabs: [NativeContentTab], browserIDs: Set<String>, hosts: Set<String>, account: String) -> [NativeContentTab] {
        tabs.filter { tab in
            if tab.kind == "browser" { return browserIDs.contains(tab.id) }
            if tab.kind == "remote-desktop" { return tab.resource?["accountID"].string == account && account != "signed-out" }
            if ["reminder", "instant-message"].contains(tab.kind) { return !account.isEmpty && tab.resource?["accountID"].string == account }
            guard let host = tab.hostID, hosts.contains(host) else { return false }
            if ["scratch", "files"].contains(tab.kind) { return tab.resource?["hostID"].string == host }
            if tab.kind == "terminal", let saved = tab.resource {
                return saved["hostID"].string == host && NativeTerminalReference(id: saved["terminalId"].string, title: tab.title) != nil
            }
            return ["chat", "schedule", "workspace", "chat-setup", "document"].contains(tab.kind)
        }
    }
    /// Page titles, history and reading positions do not change shell membership.
    /// Build locally, preserving insertion origins, then publish one state change.
    static func mainBrowsers(_ tabs: [BrowserDescriptor], opened: [NativeContentTab], insertionOrigin: (String) -> Insertion?) -> [NativeContentTab] {
        let main = tabs.filter { $0.scope == "main" }, mainIDs = Set(main.map(\.id))
        var result = opened, existing = Set(opened.map(\.id))
        for tab in main where existing.insert(tab.id).inserted {
            let item = NativeContentTab(id: tab.id, title: tab.title, kind: "browser", hostID: nil)
            if let origin = insertionOrigin(tab.id), let index = result.firstIndex(where: { $0.id == origin.sourceID && $0.kind == "browser" }) { result.insert(item, at: index + (origin.before ? 0 : 1)) }
            else { result.append(item) }
        }
        result.removeAll { $0.kind == "browser" && !mainIDs.contains($0.id) }
        return result
    }

    /// Preserve local browser aliases, document IDs, unknown owner descriptors and
    /// the first matching descriptor without rescanning the browser list per row.
    static func ordered(_ tabs: [JSON], order: [String], browserAliases: [String: String]) -> [JSON] {
        var aliases: [String: [String]] = [:]
        for (local, owner) in browserAliases { aliases[owner, default: []].append(local) }
        var first: [String: Int] = [:]
        var keys: [[String]] = []
        for (index, tab) in tabs.enumerated() {
            let names = [tab["id"].string, tab["documentId"].string] + (aliases[tab["id"].string] ?? [])
            keys.append(names)
            for name in names where first[name] == nil { first[name] = index }
        }
        let selected = Set(order)
        return order.compactMap { first[$0].map { tabs[$0] } } + tabs.enumerated().compactMap { index, tab in
            keys[index].contains(where: selected.contains) ? nil : tab
        }
    }
}
