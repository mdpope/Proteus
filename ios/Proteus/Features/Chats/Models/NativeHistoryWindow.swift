import Foundation

enum NativeHistoryWindow {
    static let pageCount = 12
    static let pageBytes = 48 * 1024
    static let olderPageCount = 24
    static let olderPageBytes = 96 * 1024
    static func start(events: [JSON], before: Int? = nil, preparingOlder: Bool = false) -> Int {
        let end = min(events.count, max(0, before ?? events.count))
        let rowBudget = preparingOlder ? olderPageCount : pageCount
        let byteBudget = preparingOlder ? olderPageBytes : pageBytes
        var start = end, bytes = 0, rows = 0, lastActivity = false
        while start > 0 && end - start < 100 {
            let event = events[start - 1]
            let activity = NativeActivity.contains(event)
            let cost = activity && lastActivity ? 0 : 1
            let size = activity ? 0 : event["text"].string.utf8.count
            if start < end && (bytes + size > byteBudget || rows + cost > rowBudget) { break }
            bytes += size; rows += cost; lastActivity = activity; start -= 1
        }
        return start
    }
    static func presentedStart(events: [JSON], loadedStart: Int, requestedStart: Int?) -> Int {
        let fallback = loadedStart + start(events: events)
        guard let requestedStart else { return fallback }
        // A bookmark may refer to a newer/longer cached incarnation. Display a
        // nonempty page while retaining the original request for later restore.
        if !events.isEmpty, requestedStart >= loadedStart + events.count { return fallback }
        return max(loadedStart, min(requestedStart, loadedStart + events.count))
    }
    static func shouldPrefetch(offset: CGFloat, viewport: CGFloat, content: CGFloat, reading: Bool, ready: Bool) -> Bool {
        guard ready, reading, viewport > 0, content > 0 else { return false }
        // A short restored viewport is not a request to reveal another page.
        return offset < max(480, viewport * 2.5)
    }
}

struct NativeSubagentTranscript {
    struct Row: Identifiable {
        private static let plainText = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: " "))
        let id: String
        let sequence: Int
        let role: String
        let text: String
        var timestamp = ""
        var streaming = false
        var tool: JSON = .null

        // Single-line words can use the native text path without starting a
        // WebKit renderer. Indentation and all Markdown syntax use chat rendering.
        var needsMarkdown: Bool { text.hasPrefix(" ") || text.unicodeScalars.contains { !Self.plainText.contains($0) } }
    }

    private var events: [Int: JSON] = [:]
    private var streams: [String: JSON] = [:]
    private var streamOrder: [String: JSON] = [:]
    private var retainedStart: Int?
    private var observedStart: Int?
    private(set) var loaded = false
    private(set) var truncated = false

    var earlier: Int? {
        let indices = events.keys.sorted()
        // A missed update can leave a gap between two observed windows. Fill
        // that gap before asking for a page older than all of the loaded rows.
        if let gap = zip(indices, indices.dropFirst()).filter({ $0.1 - $0.0 > 1 }).last { return gap.1 }
        guard let start = indices.first, start > (retainedStart ?? observedStart ?? 0) else { return nil }
        return start
    }

    var rows: [Row] {
        let completed = events.map { index, event in
            Row(id: "event-\(index)", sequence: Self.numericSequence(event["sequence"]) ?? index + 1,
                role: event["role"].string, text: event["text"].string, timestamp: event["at"].string, tool: event["data"]["tool"])
        }
        let live = streams.map { key, message in
            let position = streamOrder[key] ?? .null
            let sequence = Self.numericSequence(position["sequence"]) ?? Self.numericSequence(position) ?? .max
            return Row(id: "live-" + key, sequence: sequence, role: "assistant", text: message.string, streaming: true)
        }
        return (completed + live).sorted { lhs, rhs in
            if lhs.sequence != rhs.sequence { return lhs.sequence < rhs.sequence }
            if lhs.streaming != rhs.streaming { return !lhs.streaming }
            return lhs.id.localizedStandardCompare(rhs.id) == .orderedAscending
        }
    }

    private static func numericSequence(_ value: JSON) -> Int? {
        guard case .number(let number) = value else { return nil }
        return Int(exactly: number)
    }

    mutating func merge(_ page: JSON, older: Bool = false) {
        let start = max(0, page["eventStart"].int)
        if page["retainedStart"] != .null {
            let next = max(retainedStart ?? 0, page["retainedStart"].int)
            if retainedStart != next { events = events.filter { $0.key >= next }; retainedStart = next }
        }
        if page["earlier"] == .null { observedStart = max(observedStart ?? 0, start) }
        for (offset, event) in page["events"].array.enumerated() where start + offset >= (retainedStart ?? 0) {
            let index = start + offset
            if !older || events[index] == nil { events[index] = event }
        }
        if !older {
            streams = page["liveMessages"].object
            streamOrder = page["liveOrder"].object
        }
        loaded = true
        truncated = truncated || page["truncated"].bool
    }
}
