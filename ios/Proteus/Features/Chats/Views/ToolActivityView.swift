import SwiftUI

func toolActivityFailed(_ tool: JSON) -> Bool {
    if tool["status"].string == "failed" || !tool["error"].string.isEmpty { return true }
    return ["bash", "shell", "powershell"].contains(tool["name"].string) && tool["output"].string.range(of: #"<shellId: [^<>\r\n]+ completed with exit code [1-9]\d*>\s*$"#, options: .regularExpression) != nil
}

enum NativeActivity {
    static func contains(_ event: JSON, provider: String = "") -> Bool {
        if event["data"]["question"] != .null || event["data"]["agentFeedback"] != .null { return false }
        if provider == "mtplx", event["role"].string == "system", event["text"].string == "MTPLX is thinking." { return true }
        return event["data"]["tool"] != .null || event["data"]["permission"] != .null || event["data"]["activity"] != .null || event["role"].string == "tool"
    }
    static func group(events: [JSON], startingAt index: Int, provider: String = "") -> [JSON] {
        guard events.indices.contains(index), contains(events[index], provider: provider) else { return [] }
        var end = index
        while end < events.count && contains(events[end], provider: provider) { end += 1 }
        return Array(events[index..<end])
    }
    static func permissionCallID(_ permission: JSON) -> String {
        if !permission["toolCallId"].string.isEmpty { return permission["toolCallId"].string }
        // Older decisions recorded the reference only inside their original request.
        guard let data = permission["request"].string.data(using: .utf8),
              let request = try? JSONDecoder().decode(JSON.self, from: data) else { return "" }
        return request["toolCallId"].string
    }
    static func toolSeconds(_ tool: JSON, now: Date, verified: Bool) -> Double? {
        if case .number(let milliseconds) = tool["durationMs"], milliseconds.isFinite, milliseconds >= 0 { return milliseconds / 1000 }
        guard let start = ProviderAllowance.date(tool["startedAt"].string) else { return nil }
        if let finish = ProviderAllowance.date(tool["finishedAt"].string), finish >= start { return finish.timeIntervalSince(start) }
        return verified && tool["status"].string == "running" && tool["finishedAt"].string.isEmpty ? max(0, now.timeIntervalSince(start)) : nil
    }
    static func elapsedLabel(_ seconds: Double?) -> String {
        guard let seconds else { return "Elapsed unavailable" }
        if seconds < 1 { return "Elapsed \(Int((seconds * 1000).rounded())) ms" }
        if seconds < 60 { return "Elapsed \(seconds.formatted(.number.precision(.fractionLength(0...2))))s" }
        return "Elapsed " + runtimeLabel(seconds)
    }
}

/// Adapter-reported intervals and usage, disclosed lazily with their provenance.
/// Raw reasoning is never accepted as display content here.
struct NativeProviderActivityView: View {
    @Environment(RemoteStore.self) var store
    let activity: JSON
    let runStatus: String
    @State private var expanded = false
    private var live: Bool { activity["status"].string == "running" && ["running", "awaiting_input"].contains(runStatus) && store.connected && store.runtimeClockOffset != nil }
    private let usageFields = [("inputTokens", "Input tokens"), ("uncachedInputTokens", "Uncached input tokens"), ("outputTokens", "Output tokens"), ("cachedInputTokens", "Cached input tokens"), ("cacheWriteInputTokens", "Cache-write input tokens"), ("reasoningTokens", "Reasoning tokens"), ("totalTokens", "Total tokens")]
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(activity["provider"].string.capitalized + " · " + activity["label"].string).font(.subheadline.weight(.medium))
            Text(activity["status"].string == "running" ? (live ? "In progress" : "End not recorded") : activity["status"].string.capitalized).font(.caption).foregroundStyle(NativeTheme.muted)
            if activity["kind"].string != "usage" {
                if live { TimelineView(.periodic(from: .now, by: 1)) { context in elapsed(context.date) } }
                else { elapsed(Date()) }
            }
            DisclosureGroup(activity["kind"].string == "usage" ? "Usage details" : "Activity details", isExpanded: $expanded) {
                if expanded {
                    if !activity["summary"].string.isEmpty { Text("Provider-supplied summary").font(.caption); Text(String(activity["summary"].string.prefix(12_000))).textSelection(.enabled) }
                    Text("Source: " + (activity["source"].string.isEmpty ? "Not recorded" : activity["source"].string)).font(.caption)
                    if !activity["agentId"].string.isEmpty { Text("Agent: " + activity["agentId"].string).font(.caption) }
                    if !activity["scope"].string.isEmpty { Text("Scope: " + activity["scope"].string).font(.caption) }
                    if activity["kind"].string == "usage" {
                        ForEach(usageFields, id: \.0) { key, label in
                            HStack { Text(label); Spacer(); Text(count(activity["values"][key])) }.font(.caption)
                        }
                        Text("Values belong to the reported scope. Cache and reasoning counts can be subsets; missing values are not zero.").font(.caption).foregroundStyle(NativeTheme.muted)
                    } else {
                        Text("First observed: " + (activity["startedAt"].string.isEmpty ? "Start not recorded" : NativeHumanTime.text(activity["startedAt"].string))).font(.caption)
                        Text("Last observed: " + (activity["finishedAt"].string.isEmpty ? "End not recorded" : NativeHumanTime.text(activity["finishedAt"].string))).font(.caption)
                        Text("Observed streaming intervals may include transport or waiting. Raw internal reasoning is not stored here.").font(.caption).foregroundStyle(NativeTheme.muted)
                    }
                }
            }.font(.caption)
        }.accessibilityIdentifier("provider-activity-" + activity["id"].string)
    }
    private func count(_ value: JSON) -> String {
        guard case .number(let number) = value, number.isFinite, number >= 0, number < Double(Int.max), number.rounded() == number else { return "Not reported" }
        return Int(number).formatted()
    }
    private func elapsed(_ date: Date) -> some View {
        Text(NativeActivity.elapsedLabel(activity["status"].string == "running" && !live ? nil : NativeActivity.toolSeconds(activity, now: date.addingTimeInterval(store.runtimeClockOffset ?? 0), verified: live))).font(.caption).monospacedDigit()
    }
}

struct NativeChatRecoveryState {
    let event: JSON
    let failureEventAt: JSON
    let recoverable: Bool
    let capacity: Bool
    let retry: JSON
    let queuedCount: Int
    /// Agents the provider rejected before starting; the chat can drop them and retry.
    var incompatibleAgents: [String] { event["data"]["failure"]["kind"].string == "incompatible-agents" ? event["data"]["failure"]["agents"].array.map(\.["name"].string).filter { !$0.isEmpty } : [] }
    var allowance: Bool { event["data"]["failure"]["kind"].string == "allowance" || event["text"].string.range(of: #"^Claude rate_limit\b"#, options: .caseInsensitive) != nil }
    static func read(_ run: JSON) -> NativeChatRecoveryState? {
        let recoverable = ["failed", "interrupted"].contains(run["status"].string)
        let retry = run["capacityRetry"]
        guard recoverable || retry != .null else { return nil }
        let started = run["turns"].array.last?["startedAt"].string ?? ""
        let finish = run["failureEventAt"].string.isEmpty ? run["updatedAt"] : run["failureEventAt"]
        let events = run["events"].array.reversed()
        let tagged = events.first { $0["data"]["failure"] != .null && (!recoverable || started.isEmpty || $0["at"].string >= started) }
        let event = tagged ?? events.first { $0["role"].string == "system" && $0["data"]["tool"] == .null && $0["data"]["permission"] == .null && (finish.string.isEmpty || $0["at"].string <= finish.string) && (started.isEmpty || $0["at"].string >= started) } ?? .null
        let capacity = run["status"].string == "failed" && (event["data"]["failure"]["kind"].string == "capacity" || event["text"].string.trimmingCharacters(in: .whitespacesAndNewlines).range(of: #"^Selected model is at capacity(?:[.!]|$)"#, options: [.regularExpression, .caseInsensitive]) != nil)
        return NativeChatRecoveryState(event: event, failureEventAt: finish, recoverable: recoverable, capacity: capacity, retry: retry, queuedCount: run["queuedMessages"].array.count)
    }
}

struct ToolTimingView: View {
    @Environment(RemoteStore.self) var store
    @Environment(\.timeZone) private var timeZone
    let tool: JSON
    private var verified: Bool { store.connected && store.runtimeClockOffset != nil }
    var body: some View {
        if runtimeClockRunning(turns: [], tools: [tool], verified: verified) {
            TimelineView(.periodic(from: .now, by: 1)) { context in timing(at: context.date) }
        } else { timing(at: Date()) }
    }
    private func timing(at now: Date) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(NativeActivity.elapsedLabel(NativeActivity.toolSeconds(tool, now: now.addingTimeInterval(store.runtimeClockOffset ?? 0), verified: verified))).monospacedDigit()
                .accessibilityIdentifier("tool-elapsed-\(tool["callId"].string)")
            if let finish = ProviderAllowance.date(tool["finishedAt"].string) {
                Text("Finished " + nativeTimestamp(finish, timezone: timeZone.identifier, includeSeconds: true))
                    .accessibilityIdentifier("tool-finished-\(tool["callId"].string)")
            } else if tool["status"].string != "running" {
                Text("Completion time unavailable")
            }
        }.font(.caption2).foregroundStyle(NativeTheme.muted)
    }
}

struct ToolActivityView: View {
    let tool: JSON
    @State private var expanded = false
    private var status: String { toolActivityFailed(tool) ? "failed" : tool["status"].string }
    private func display(_ key: String) -> String {
        let text = tool[key].string
        guard key == "output", let data = text.data(using: .utf8), let value = try? JSONDecoder().decode(JSON.self, from: data) else { return text }
        if value["snapshot"] != .null { return [value["title"].string, value["url"].string, "", value["snapshot"].string].joined(separator: "\n") }
        return value.pretty
    }
    var body: some View {
        DisclosureGroup(isExpanded: $expanded) {
            VStack(alignment: .leading, spacing: 8) {
                let presentation = tool["presentation"]
                ForEach(presentation["targets"].array, id: \.self) { target in
                    Label(target.string, systemImage: "doc.text").font(.caption.monospaced()).textSelection(.enabled).padding(8).frame(maxWidth: .infinity, alignment: .leading).background(Color.teal.opacity(0.12), in: RoundedRectangle(cornerRadius: 8))
                }
                StructuredResultView(value: .object(["kind": .string("facts"), "facts": presentation["facts"]]))
                if !presentation["command"].string.isEmpty { Text(presentation["command"].string).font(.caption.monospaced()).textSelection(.enabled).padding(10).background(NativeTheme.control, in: RoundedRectangle(cornerRadius: 8)) }
                if !tool["progress"].string.isEmpty { Text(tool["progress"].string).font(.caption).foregroundStyle(NativeTheme.muted) }
                if !tool["error"].string.isEmpty { Label(tool["error"].string, systemImage: "exclamationmark.triangle").font(.caption).foregroundStyle(.orange) }
                if presentation != .null { StructuredResultView(value: presentation["output"]) }
                else if !tool["output"].string.isEmpty { Text(display("output")).font(.caption.monospaced()).textSelection(.enabled) }
                if !tool["approval"].string.isEmpty { Label(tool["approval"].string, systemImage: "checkmark.shield").font(.caption2).foregroundStyle(NativeTheme.muted) }
                if !display("arguments").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !display("output").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { DisclosureGroup("Raw arguments & output") {
                    Text(display("arguments") + "\n\n" + display("output")).font(.caption2.monospaced()).textSelection(.enabled)
                }.font(.caption).foregroundStyle(NativeTheme.muted) }
            }.padding(.top, 8)
        } label: {
            HStack(alignment: .top, spacing: 8) {
                if status == "running" { ProgressView().controlSize(.small) }
                else { Image(systemName: status == "completed" ? "checkmark.circle" : "exclamationmark.circle").foregroundStyle(status == "completed" ? Color.green : Color.orange) }
                VStack(alignment: .leading, spacing: 3) {
                    Text(tool["summary"].string + (tool["presentation"]["facts"].array.first(where: { $0["label"].string == "Pattern" }).map { " · " + $0["value"].string } ?? "")).font(.subheadline)
                    Text(status.capitalized).font(.caption).foregroundStyle(NativeTheme.muted)
                    if !tool["callId"].string.isEmpty { Text("Tool call · " + tool["callId"].string).font(.caption2.monospaced()).textSelection(.enabled) }
                    ToolTimingView(tool: tool)
                }
            }
        }.padding(12).background(status == "failed" ? Color.orange.opacity(0.17) : Color.green.opacity(0.12), in: UnevenRoundedRectangle(topLeadingRadius: 0, bottomLeadingRadius: 0, bottomTrailingRadius: 8, topTrailingRadius: 8))
            .overlay(alignment: .leading) { Rectangle().fill(status == "failed" ? Color.orange.opacity(0.7) : Color.teal.opacity(0.6)).frame(width: 3) }
            .accessibilityIdentifier("tool-activity-\(tool["callId"].string)")
            .onAppear { if toolActivityFailed(tool) { expanded = true } }
    }
}

struct StructuredResultView: View {
    let value: JSON
    var body: some View {
        if value["kind"].string == "table" {
            Text(value["summary"].string).font(.caption).foregroundStyle(NativeTheme.muted)
            ScrollView(.horizontal) {
                Grid(alignment: .topLeading, horizontalSpacing: 14, verticalSpacing: 8) {
                    GridRow { ForEach(Array(value["columns"].array.enumerated()), id: \.offset) { _, column in Text(column.string).font(.caption.weight(.semibold)).foregroundStyle(.teal) } }
                    ForEach(Array(value["rows"].array.enumerated()), id: \.offset) { _, row in
                        GridRow { ForEach(Array(row.array.enumerated()), id: \.offset) { _, cell in Text(cell.string).font(.caption).frame(maxWidth: 240, alignment: .leading).textSelection(.enabled) } }
                    }
                }.padding(10)
            }.background(Color.teal.opacity(0.06), in: RoundedRectangle(cornerRadius: 8))
        } else if value["kind"].string == "facts" {
            ForEach(value["facts"].array, id: \.self) { fact in
                HStack(alignment: .top, spacing: 12) { Text(fact["label"].string).foregroundStyle(NativeTheme.muted).frame(width: 86, alignment: .leading); Text(fact["value"].string).frame(maxWidth: .infinity, alignment: .leading).textSelection(.enabled) }.font(.caption)
            }
        } else if !value["text"].string.isEmpty { Text(value["text"].string).font(.caption.monospaced()).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading) }
    }
}
struct CompactPermissionActions: View {
    let pending: JSON
    let answer: (String) -> Void
    @State private var confirmingVariations = false
    @State private var variationChoice = "allow-schedule-scoped"

    private var kind: String { pending["details"]["kind"].string }
    private var approveLabel: String {
        switch kind {
        case "schedule-access-reset": "Reset saved permissions"
        case "folder-access": folderApprovalLabel
        default: "Allow once"
        }
    }
    private var folderApprovalLabel: String {
        switch pending["details"]["args"]["scope"].string {
        case "workspace": "Add folder to workspace"
        case "turn": "Allow for this turn"
        case "schedule": "Save folder for this schedule"
        default: "Add folder to this chat"
        }
    }
    private var choices: [JSON] { pending["permissionChoices"].array }
    private var scoped: Bool { kind == "scoped-command" }
    private var scheduleChoice: Bool { choices.contains { $0["value"].string == "allow-schedule" } }
    private var remembered: [JSON] {
        let values = scoped ? ["allow-schedule-entrypoint", "allow-schedule-scoped"] : scheduleChoice
            ? ["allow-schedule", "trust-folder-chat", "always-tool-chat"]
            : ["trust-folder-chat", "trust-folder", "always-tool-chat", "always-tool"]
        return choices.filter { values.contains($0["value"].string) }
    }
    private var entrypoint: JSON { pending["details"]["commandEntrypoint"] }
    private var variationExplanation: String {
        if variationChoice == "allow-schedule-scoped" {
            return "Other commands can run with the same verified sandbox and source inputs. They can make changes in its writable folders. Network and credential services stay blocked."
        }
        if entrypoint["contract"].string == "fixed-argv-data-v1" {
            let positions = entrypoint["variableArgs"].array.map { "\($0["index"].int) (\($0["type"].string))" }.joined(separator: ", ")
            return "Only these argument positions may change: \(positions). The executable, other arguments, reviewed sources and approved folders must match."
        }
        return "The reviewed cat executable may read other regular files inside the approved folders."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Button("Deny", role: .destructive) { answer("deny") }.buttonStyle(.bordered)
                Button(approveLabel) { answer("approve") }.buttonStyle(.borderedProminent)
            }
            if scoped && scheduleChoice {
                Button("Remember exact command for schedule") { answer("allow-schedule") }.buttonStyle(.bordered)
            }
            if scoped && !remembered.isEmpty {
                ForEach(remembered, id: \.self) { choice in
                    Button(choice["value"].string == "allow-schedule-entrypoint" ? "Remember this command…" : "Remember sandbox variations…") {
                        variationChoice = choice["value"].string
                        confirmingVariations = true
                    }.buttonStyle(.bordered)
                }
            } else if !remembered.isEmpty {
                NativeStableMenu(key: remembered.map { $0["label"].string + $0["value"].string }.joined(separator: "|")) {
                    ForEach(remembered, id: \.self) { choice in
                        Button(choice["label"].string.replacingOccurrences(of: " (saved automatically)", with: "")) { answer(choice["value"].string) }
                    }
                } label: { Text("Remember…") }.buttonStyle(.bordered)
            }
        }.confirmationDialog("Remember command variations for this schedule?", isPresented: $confirmingVariations, titleVisibility: .visible) {
            Button("Allow and remember") { answer(variationChoice) }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text(variationExplanation)
        }
    }
}

struct PermissionRequestSummary: View {
    let request: JSON
    private var facts: JSON { .object(["kind": .string("facts"), "facts": .array([("Action",request["intention"].string.isEmpty ? request["kind"].string : request["intention"].string),("Tool",request["toolName"].string),("Path",request["path"].string.isEmpty ? request["fileName"].string : request["path"].string),("Command",request["fullCommandText"].string),("Website",request["url"].string)].filter{!$0.1.isEmpty}.map{.object(["label":.string($0.0),"value":.string($0.1)])})]) }
    var body: some View { StructuredResultView(value: facts) }
}

func modelTokenSize(_ value: JSON) -> String {
    let count = value.int
    guard count > 0 else { return "Capacity not reported" }
    return count % 1_000_000 == 0 ? "\(count / 1_000_000)M" : count % 1000 == 0 ? "\(count / 1000)K" : "\(count)"
}
func modelContextLabel(_ tier: JSON) -> String {
    let id = tier["id"].string
    return "\(modelTokenSize(tier["promptTokens"])) · \(id == "default" ? "Default" : id == "long_context" ? "Long context" : id)"
}
private struct OpenRouterModelPicker: View {
    @Environment(RemoteStore.self) var store
    @Binding var model: String
    let models: [JSON]
    @AppStorage("proteus.openrouter.favorites") private var saved = ""
    @State private var browsing = false
    @State private var query = ""

    private var favorites: Set<String> { Set(saved.split(separator: ",").map(String.init)) }
    private var selected: JSON? { models.first { $0["id"].string == model } }
    private func title(_ item: JSON) -> String { item["name"].string.isEmpty ? item["id"].string : item["name"].string }
    private var results: [JSON] {
        let words = query.lowercased().split(whereSeparator: \.isWhitespace)
        let pinned = favorites
        return models.filter { item in
            let text = (title(item) + " " + item["id"].string).lowercased()
            return words.allSatisfy { text.contains($0) }
        }.sorted { a, b in
            let left = pinned.contains(a["id"].string), right = pinned.contains(b["id"].string)
            if left != right { return left }
            return title(a).localizedCaseInsensitiveCompare(title(b)) == .orderedAscending
        }
    }
    var body: some View {
        NativeStableMenu(key: models.filter { favorites.contains($0["id"].string) || $0["id"].string == model }.map { $0["id"].string }.joined(separator: "|") + "|" + model) {
            ForEach(models.filter { favorites.contains($0["id"].string) || $0["id"].string == model }, id: \.self) { item in
                Button(title(item)) { model = item["id"].string }
            }
            Button("Browse models…", systemImage: "magnifyingglass") { query = ""; browsing = true }
        } label: {
            Label(selected.map(title) ?? (model.isEmpty ? "Choose model" : model), systemImage: "chevron.up.chevron.down")
                .lineLimit(1)
        }
        .disabled(models.isEmpty)
        .task(id: store.providerStatuses["openrouter"]?["checkedAt"]) {
            if models.isEmpty && store.providerStatuses["openrouter"]?["available"] == .bool(true) {
                await store.loadModels(provider: "openrouter")
            }
        }
        .nativeSheet(isPresented: $browsing) {
            let results = self.results
            NavigationStack {
                NativeList {
                    if results.isEmpty { Text("No matching models.").foregroundStyle(NativeTheme.muted) }
                    ForEach(Array(results.prefix(60)), id: \.self) { item in
                        row(item)
                    }
                    if results.count > 60 { Text("Showing 60 of \(results.count) models. Search to narrow the list.").font(.caption).foregroundStyle(NativeTheme.muted) }
                }
                .navigationTitle("OpenRouter models")
                .searchable(text: $query, prompt: "Name or model ID")
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { browsing = false } } }
            }
        }
    }
    private func row(_ item: JSON) -> some View {
        let id = item["id"].string, pinned = favorites.contains(id)
        return HStack {
            Button {
                model = id
                browsing = false
            } label: {
                VStack(alignment: .leading) {
                    Text(title(item)).font(.subheadline.weight(.semibold))
                    Text(id).font(.caption).foregroundStyle(NativeTheme.muted)
                    if case .number(let input) = item["pricing"]["input"], case .number(let output) = item["pricing"]["output"] {
                        Text("\(modelUSD(input * 1_000_000)) input · \(modelUSD(output * 1_000_000)) output per 1M tokens")
                            .font(.caption2).foregroundStyle(NativeTheme.muted)
                    }
                }.frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
            }.buttonStyle(.plain)
            Button {
                var next = favorites
                if pinned { next.remove(id) } else { next.insert(id) }
                saved = next.sorted().joined(separator: ",")
            } label: { Image(systemName: pinned ? "star.fill" : "star") }
            .buttonStyle(.borderless)
            .accessibilityLabel((pinned ? "Remove favorite " : "Favorite ") + title(item))
        }
    }
}

private func modelUSD(_ amount: Double) -> String {
    let currency = FloatingPointFormatStyle<Double>.Currency(code: "USD").precision(.fractionLength(2...8))
    return amount > 0 && amount < 0.00000001 ? "<" + currency.format(0.00000001) : currency.format(amount)
}

enum NativeDeepSeekBilling {
    static func cost(_ value: JSON, status: String) -> String {
        let requests = value["requests"].int
        let reported = value["reportedRequests"].int
        let estimated = value["estimatedRequests"].int
        guard reported + estimated > 0, case .number(let amount) = value["usd"], amount.isFinite, amount >= 0 else {
            if requests == 0 { return "—" }
            return ["queued", "running", "awaiting_input"].contains(status) ? "Awaiting cost data" : "Cost unavailable"
        }
        let provenance = estimated > 0 ? (reported > 0 ? "includes estimates" : "estimated") : "provider-reported"
        let partial = reported + estimated < requests ? " · partial" : ""
        return modelUSD(amount) + " USD · " + provenance + partial
    }

    private static func rates(_ value: JSON) -> String? {
        let names = ["cached input", "uncached input", "output"]
        let amounts = ["inputHit", "inputMiss", "output"].compactMap { field -> Double? in
            guard case .number(let amount) = value[field], amount.isFinite, amount >= 0 else { return nil }
            return amount
        }
        guard amounts.count == names.count else { return nil }
        return zip(amounts, names).map { modelUSD($0.0) + " " + $0.1 }.joined(separator: " · ")
    }

    private static func intervals(_ value: JSON) -> [(start: Date, end: Date, period: String)] {
        value["periods"].array.compactMap { projection in
            guard let start = ProviderAllowance.date(projection["from"].string),
                  let end = ProviderAllowance.date(projection["until"].string), start < end else { return nil }
            return (start, end, projection["period"].string)
        }
    }

    private static func period(_ value: JSON, now: Date) -> String {
        if case .array = value["periods"] {
            return intervals(value).first { $0.start <= now && now < $0.end }?.period ?? "unknown"
        }
        guard let expiry = ProviderAllowance.date(value["validUntil"].string), now < expiry else { return "unknown" }
        return value["period"].string
    }

    static func timelineDates(_ value: JSON, now: Date = .now) -> [Date] {
        let boundaries: [Date]
        if case .array = value["periods"] {
            boundaries = intervals(value).flatMap { [$0.start, $0.end] }
        } else {
            boundaries = ProviderAllowance.date(value["validUntil"].string).map { [$0] } ?? []
        }
        return [now] + Set(boundaries.filter { $0 > now }).sorted()
    }

    static func pricing(_ value: JSON, now: Date = .now) -> String {
        let peak = rates(value["peak"])
        let offPeak = rates(value["offPeak"])
        let activePeriod = period(value, now: now)
        if activePeriod == "peak", let peak { return "Peak · " + peak + " per 1M tokens (USD)" }
        if activePeriod == "off-peak", let offPeak { return "Off-peak · " + offPeak + " per 1M tokens (USD)" }
        let reference = [peak.map { "Peak: " + $0 }, offPeak.map { "Off-peak: " + $0 }].compactMap { $0 }.joined(separator: ". ")
        return reference.isEmpty ? "Pricing period unknown. Token rates unavailable." : "Pricing period unknown. USD per 1M tokens. " + reference
    }
}

private struct NativeDeepSeekPricing: View {
    let pricing: JSON
    var body: some View {
        TimelineView(.explicit(NativeDeepSeekBilling.timelineDates(pricing))) { _ in
            Text(NativeDeepSeekBilling.pricing(pricing))
                .font(.caption).foregroundStyle(NativeTheme.muted)
                .accessibilityIdentifier("deepseek-model-pricing")
        }
    }
}

// Match the desktop and web pickers for both current and older owner catalogs.
func modelControlVisible(_ controls: JSON, choices key: String, saved: String) -> Bool {
    if key == "reasoningEfforts", controls["reasoningSupported"] == .bool(false) { return false }
    func adjustable(_ id: String) -> Bool {
        !id.isEmpty && id != "default" && !(key == "serviceTiers" && id == "standard")
    }
    guard case .array(let choices) = controls[key] else { return controls.object.isEmpty && adjustable(saved) }
    return choices.contains { adjustable($0.string.isEmpty ? $0["id"].string : $0.string) }
}

struct ProviderModelPicker: View {
    @Environment(RemoteStore.self) var store
    @Binding var model: String
    @Binding var effort: String
    @Binding var contextTier: String
    @Binding var serviceTier: String
    var provider = "copilot"
    var catalogOverride: JSON? = nil
    private var catalog: JSON { catalogOverride ?? store.providerStatuses[provider] ?? (provider == "copilot" ? store.modelStatus : .null) }
    private var hostName: String { store.displayName }
    private var providerName: String { nativeProviderName(provider) }
    private var models: [JSON] { catalog["models"].array }
    var disabled = false
    private var selected: JSON { models.first { $0["id"].string == model } ?? .null }
    private var controls: JSON { selected["controls"] }
    private var efforts: [String] { controls["reasoningEfforts"].array.map(\.string) }
    // Provider-advertised labels (Copilot Fusion tiers) replace opaque effort IDs.
    private func effortLabel(_ id: String) -> String { let label = controls["reasoningEffortLabels"][id].string; return label.isEmpty ? id : label }
    private var effortTitle: String { controls["reasoningEffortTitle"].string.isEmpty ? "Thinking effort" : controls["reasoningEffortTitle"].string }
    private var tiers: [JSON] { controls["contextTiers"].array }
    var body: some View {
        if provider == "openrouter" {
            OpenRouterModelPicker(model: $model, models: models).disabled(disabled).accessibilityIdentifier("model-picker")
        } else {
        Picker("Model", selection: $model) {
            Text("Choose model").tag("")
            if !model.isEmpty && !models.contains(where: { $0["id"].string == model }) { Text("\(model) · \(models.isEmpty ? "catalog not loaded" : "unavailable")").tag(model) }
            ForEach(models, id: \.self) { Text($0["name"].string.isEmpty ? $0["id"].string : "\($0["name"].string) · \($0["id"].string)").tag($0["id"].string) }
        }.disabled(disabled).accessibilityIdentifier("model-picker")
        }
        if provider == "deepseek", selected != .null { NativeDeepSeekPricing(pricing: selected["pricing"]) }
        if modelControlVisible(controls, choices: "reasoningEfforts", saved: effort) {
            Picker(effortTitle, selection: $effort) {
                Text("Provider default" + (controls["defaultReasoningEffort"].string.isEmpty ? "" : " · " + effortLabel(controls["defaultReasoningEffort"].string))).tag("")
                ForEach(efforts, id: \.self) { Text(effortLabel($0)).tag($0) }
                if !effort.isEmpty && !efforts.contains(effort) { Text("\(effort) · unavailable (saved)").tag(effort) }
            }.disabled(disabled).accessibilityIdentifier("effort-picker")
        }
        if modelControlVisible(controls, choices: "contextTiers", saved: contextTier) {
            Picker("Context size", selection: $contextTier) {
                if tiers.isEmpty { Text("Default · capacity not reported").tag("default") }
                ForEach(tiers, id: \.self) { Text(modelContextLabel($0)).tag($0["id"].string) }
                if contextTier != "default" && !tiers.contains(where: { $0["id"].string == contextTier }) { Text("\(contextTier) · unavailable (saved)").tag(contextTier) }
            }.disabled(disabled).accessibilityIdentifier("context-tier-picker")
        }
        if modelControlVisible(controls, choices: "serviceTiers", saved: serviceTier) {
            Picker("Speed / service tier", selection: $serviceTier) {
                Text("Provider default").tag("")
                ForEach(controls["serviceTiers"].array, id: \.self) { Text($0["name"].string).tag($0["id"].string) }
                if !serviceTier.isEmpty && !controls["serviceTiers"].array.contains(where: { $0["id"].string == serviceTier }) { Text("\(serviceTier) · unavailable (saved)").tag(serviceTier) }
            }.disabled(disabled)
        }
        if provider == "codex" { Text("Uses \(hostName)’s Codex sign-in. Context capacity may be unreported. Editor-specific agent tool filters are not supported; MCP access is granted per server.").font(.caption).foregroundStyle(NativeTheme.muted) }
        if provider == "copilot" && !catalog["fusion"]["note"].string.isEmpty { Text(catalog["fusion"]["note"].string).font(.caption).foregroundStyle(NativeTheme.muted) }
        if efforts.isEmpty { Text(controls["reasoningSupported"] == .bool(false) ? "This model does not support thinking effort." : "Thinking effort choices are not reported.").font(.caption).foregroundStyle(NativeTheme.muted) }
        if controls["maxOutputTokens"].int > 0 { Text("Context size is the prompt budget. Maximum output: \(modelTokenSize(controls["maxOutputTokens"])) tokens.").font(.caption).foregroundStyle(NativeTheme.muted) }
        Text(catalog["checkedAt"].string.isEmpty ? "Catalog not checked yet." : "Catalog checked \(NativeHumanTime.text(catalog["checkedAt"].string)). Refreshes when \(hostName) launches and every five minutes.").font(.caption).foregroundStyle(NativeTheme.muted)
        if catalog["stale"].bool { Text("Using last known choices. \(catalog["error"].string)").font(.caption).foregroundStyle(.orange) }
        if catalog["available"] == .bool(false) || (!catalog["error"].string.isEmpty && models.isEmpty) {
            Text("\(providerName) needs attention on \(hostName). Open Proteus on \(hostName), complete its provider sign-in or reconnect there, then refresh available models here.").font(.caption).foregroundStyle(.orange)
        }
        Button("Refresh available models") { Task { await store.loadModels(force: true, provider: provider) } }.disabled(!store.connected)
    }
}

struct PendingChatApprovalView: View {
    @Environment(RemoteStore.self) var store
    let run: JSON
    @State private var busy = false
    var body: some View {
        if run["permissionContext"] != .null && !run["permissionContext"]["scopedCommands"].bool && store.state["capabilities"].array.contains(.string("chat.permissions.pending.v1")) {
            Button("Auto-approve this chat and future continuations") {
                let context = run["permissionContext"], requestID = run["pending"]["id"], runID = run["id"]
                busy = true
                Task { defer { busy = false }
                    do {
                        let updated = try await store.request("chat.permissions", ["id": runID, "scope": .string("chat"), "mode": .string("autopilot"), "expectedContextId": context["id"], "expectedChatRevision": context["chatRevision"], "expectedRequestId": requestID])
                        store.mergeChat(updated)
                        await store.refresh()
                    } catch { store.error = error.localizedDescription }
                }
            }.disabled(busy || !store.connected || run["permissionContext"]["chatMode"].string == "autopilot").accessibilityIdentifier("pending-chat-auto-approval")
            Text("This chat only, using existing granted resources. Workspace settings stay unchanged. Mandatory approvals still require a decision.").font(.caption).foregroundStyle(NativeTheme.muted)
        }
    }
}

struct ChatPermissionsView: View {
    @Environment(RemoteStore.self) var store
    let run: JSON
    @State private var selected = ""
    @State private var busy = false
    @State private var trustedFolder = ""
    @State private var folderAccess = "read"
    private let modes = ["ask", "custom", "trusted", "autopilot"]
    private let names = ["ask": "Ask each time", "custom": "Saved rules only", "trusted": "Trusted workspace", "autopilot": "Auto-approve tools"]
    private var context: JSON { run["permissionContext"] }
    private var chatScopeAvailable: Bool { store.state["capabilities"].array.contains(.string("chat.permissions.chat.v1")) }
    var body: some View {
        if context != .null {
            VStack(alignment: .leading, spacing: 14) {
                Text("Tool approvals").font(.headline)
                Text("Current: \(names[context["mode"].string] ?? context["mode"].string) · \(context["source"].string == "chat" ? "this chat only" : "workspace setting")").font(.caption)
                Text("\(run["automaticApprovals"].int) tool requests approved automatically").font(.caption).foregroundStyle(NativeTheme.muted)
                if run["chatControls"]["activeTimeContinuationProviders"].array.contains(run["schedule"]["provider"]) {
                    Toggle("Continue automatically after the two-hour execution safeguard", isOn: Binding(get: { run["activeTimeContinuation"]["enabled"].bool }, set: { value in
                        busy = true
                        Task { defer { busy = false }; do {
                            let updated = try await store.request("chat.recover", ["id": run["id"], "action": .string("active-time-auto"), "enabled": .bool(value), "expectedPreferenceVersion": run["activeTimeContinuation"]["version"] == .null ? .number(0) : run["activeTimeContinuation"]["version"]])
                            store.mergeChat(updated); await store.refresh()
                        } catch { store.error = error.localizedDescription } }
                    })).disabled(busy || !store.connected).accessibilityIdentifier("active-time-auto")
                    Text("Uses the same provider session, up to three consecutive continuations. Human waiting does not count. Stop, pending questions and other errors stop automatic continuation.").font(.caption).foregroundStyle(NativeTheme.muted)
                }
                if run["schedule"]["provider"].string != "local-process" && run["context"]["entries"] != .null && store.state["capabilities"].array.contains(.string("context.auto-refresh.v1")) {
                    Toggle("Refresh instruction and skill edits automatically", isOn: Binding(get: { run["schedule"]["autoRefreshSources"].bool }, set: { enabled in
                        busy = true
                        Task { defer { busy = false }; do {
                            _ = try await store.request("chat.context", ["id": run["id"], "action": .string("set-auto-refresh"), "enabled": .bool(enabled), "expectedUpdatedAt": run["updatedAt"]])
                            await store.openChat(run["id"].string)
                        } catch { store.error = error.localizedDescription } }
                    })).disabled(busy || !store.connected || ["queued", "running", "awaiting_input"].contains(run["status"].string))
                }
                if run["chatControls"]["allowanceContinuation"].bool {
                    Toggle("Automatically continue when allowance resets", isOn: Binding(get: { run["allowanceContinuation"]["enabled"].bool }, set: { value in
                        busy = true
                        Task { defer { busy = false }; do {
                            let updated = try await store.request("chat.recover", ["id": run["id"], "action": .string("allowance-auto"), "enabled": .bool(value)])
                            store.mergeChat(updated); await store.refresh()
                        } catch { store.error = error.localizedDescription } }
                    })).disabled(busy || !store.connected).accessibilityIdentifier("allowance-auto")
                    Text("The executing computer checks fresh provider allowance before continuing. Unknown reset times remain paused.").font(.caption).foregroundStyle(NativeTheme.muted)
                }
                if chatScopeAvailable && context["scopedCommands"].bool {
                    Text("This run uses the schedule’s scoped command approvals.").font(.caption).foregroundStyle(NativeTheme.muted)
                    if context["source"].string == "chat" {
                        Button("Use schedule permissions") { applyChat("inherit") }.buttonStyle(.bordered).disabled(busy || !store.connected)
                    }
                } else if chatScopeAvailable {
                    if context["source"].string == "chat" {
                        Button("Revoke chat-only auto-approval") { applyChat("inherit") }.buttonStyle(.bordered).disabled(busy || !store.connected).accessibilityIdentifier("revoke-chat-auto-approval")
                    } else {
                        Button("Auto-approve this chat and future continuations") { applyChat("autopilot") }.disabled(busy || !store.connected).accessibilityIdentifier("chat-only-auto-approval")
                    }
                    Text("This chat-only choice survives app restart, applies to pending tools and this chat’s future turns, and is revoked when its provider, roots or integrations change. It uses existing granted resources and keeps mandatory approval and sandbox rules.").font(.caption).foregroundStyle(NativeTheme.muted)
                }
                Divider()
                Picker("Workspace approval mode", selection: $selected) { ForEach(modes, id: \.self) { Text(names[$0]!).tag($0) } }.pickerStyle(.menu).accessibilityIdentifier("permission-mode")
                Button("Apply to workspace") { applyWorkspace() }.buttonStyle(.bordered).disabled(busy || !store.connected || selected.isEmpty).accessibilityIdentifier("apply-permissions")
                Text("Workspace mode applies to other chats and schedules with this same permission context. Saved rules only covers individual grants; trusted and auto-approve modes can authorize broader tools within their existing boundaries. Questions and enterprise-required approvals still pause.").font(.caption).foregroundStyle(NativeTheme.muted)
                if store.state["capabilities"].array.contains(.string("chat.permissions.folders.v1")) {
                    DisclosureGroup("Trust a folder in this chat") {
                        NativeLibraryFolderField(path: $trustedFolder, excluding: context["chatFolders"].array.map { $0["path"].string })
                        Picker("Access", selection: $folderAccess) { Text("Read").tag("read"); Text("Read and write").tag("read-write") }
                        Button("Trust folder for this chat") { folderGrant(trustedFolder, revoke: false) }.disabled(busy || !store.connected || !NativeLibraryFolders.permits(trustedFolder, in: NativeLibraryFolders.registered(store)))
                        Text("Includes files and subfolders for this chat and its continuations. Other chats and workspace approvals stay unchanged.").font(.caption).foregroundStyle(NativeTheme.muted)
                        ForEach(context["chatFolders"].array, id: \.self) { folder in HStack { Text(folder["path"].string + " · " + folder["access"].string).font(.caption.monospaced()).textSelection(.enabled); Spacer(); Button("Revoke") { folderGrant(folder["path"].string, revoke: true) }.disabled(busy || !store.connected) } }
                    }
                }
                DisclosureGroup("Authorized folders and saved rules") {
                    ForEach(context["folders"].array, id: \.self) { folder in Label(folder["path"].string + " · " + folder["access"].string, systemImage: "folder").font(.caption).textSelection(.enabled) }
                    ForEach(context["rules"].array, id: \.self) { rule in Text([rule["kind"].string,rule["command"].string,rule["server"].string,rule["tool"].string,rule["action"].string,rule["origin"].string].filter{!$0.isEmpty}.joined(separator:" · ")).font(.caption).textSelection(.enabled) }
                }
            }.task(id: context["id"].string + ":" + context["chatRevision"].pretty) { selected = context["workspaceMode"].string.isEmpty ? context["mode"].string : context["workspaceMode"].string }
        }
    }
    private func folderGrant(_ folder: String, revoke: Bool) {
        busy = true
        Task { defer { busy = false }; do {
            let updated = try await store.request("chat.permissions", ["id": run["id"], "action": .string(revoke ? "revoke-chat-folder" : "grant-chat-folder"), "folder": .string(folder.trimmingCharacters(in: .whitespacesAndNewlines)), "access": .string(folderAccess), "expectedContextId": context["id"], "expectedChatRevision": context["chatRevision"]])
            store.mergeChat(updated); trustedFolder = ""; await store.refresh()
        } catch { store.error = error.localizedDescription } }
    }
    private func applyChat(_ mode: String) {
        busy = true
        Task { defer { busy = false }
            do {
                var args: [String: JSON] = ["id": run["id"], "scope": .string("chat"), "mode": .string(mode), "expectedContextId": context["id"], "expectedChatRevision": context["chatRevision"]]
                if run["pending"]["type"].string == "permission" { args["expectedRequestId"] = run["pending"]["id"] }
                let updated = try await store.request("chat.permissions", args)
                store.mergeChat(updated)
                await store.refresh()
            } catch { store.error = error.localizedDescription }
        }
    }
    private func applyWorkspace() {
        busy = true
        Task { defer { busy = false }
            do {
                let updated = try await store.request("chat.permissions", ["id": run["id"], "scope": .string("workspace"), "mode": .string(selected), "expectedContextId": context["id"], "expectedRevision": run["permissionRevision"]])
                store.mergeChat(updated)
                await store.refresh()
            } catch { store.error = error.localizedDescription }
        }
    }
}

struct MCPConnectionsView: View {
    @Environment(RemoteStore.self) var store
    let runID: String
    var loginAvailable = true
    @State private var servers: [JSON] = []
    @State private var message = "Checking connections…"
    @State private var busy = false
    @State private var checking = false
    @State private var waiting: String?
    @State private var pollingGeneration = 0
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(message).font(.caption).foregroundStyle(NativeTheme.muted).accessibilityIdentifier("mcp-status-message")
            ForEach(servers, id: \.self) { server in
                VStack(alignment: .leading, spacing: 5) {
                    Text(server["name"].string).font(.subheadline.bold())
                    Text(server["selected"] == .bool(false) ? "Previously reported · \(connectionStatus(server))" : connectionStatus(server)).font(.caption).foregroundStyle(NativeTheme.muted)
                    if !server["error"].string.isEmpty { Text(server["error"].string).font(.caption).foregroundStyle(.orange) }
                    if server["selected"] == .bool(false) {
                        Text("Check the chat or schedule’s selected tools and sources.").font(.caption).foregroundStyle(NativeTheme.muted)
                    } else if server["remote"].bool && server["canLogin"] != .bool(false) && server["status"].string != "connected" {
                        if loginAvailable { Button(waiting == server["name"].string ? "Restart sign-in on \(store.displayName)" : "Sign in on \(store.displayName)") { connect(server["name"].string) } }
                        else { Text("Open Proteus on \(store.displayName) to finish this connection.").font(.caption).foregroundStyle(NativeTheme.muted) }
                    }
                }
            }
            Button("Refresh MCP connections") { Task { await refreshConnections() } }
        }.disabled(busy || !store.connected).task(id: runID + String(pollingGeneration)) {
            await refreshConnections()
            for _ in 0..<120 {
                do { try await Task.sleep(for: .seconds(5)) } catch { return }
                guard !Task.isCancelled else { return }
                if store.connected { await refreshConnections() }
            }
            if waiting != nil { message = "Still not connected. Sign-in may have timed out; restart sign-in or refresh connections." }
        }
    }
    private func connectionStatus(_ server: JSON) -> String {
        switch server["status"].string {
        case "connected": return "Connected"
        case "needs-auth": return "Needs sign-in"
        case "failed": return "Connection failed"
        case "pending": return "Connecting"
        case "not-connected": return "Disconnected"
        default: return "Status unavailable"
        }
    }
    private func refreshConnections() async {
        guard !busy && !checking else { return }; checking = true; defer { checking = false }
        do {
            let value = try await store.request("mcp.status", ["id":.string(runID)])
            guard !Task.isCancelled && !busy else { return }
            servers = value["servers"].array
            if let name = waiting, servers.contains(where: { $0["name"].string == name && $0["status"].string == "connected" }) {
                message = "Connected to \(name). Continue or steer the chat to retry its work."; waiting = nil
            } else if message == "Checking connections…" { message = "Connections update automatically while this view is open. Sign-in opens on \(store.displayName)." }
        } catch { message = "Could not check connections: " + error.localizedDescription }
    }
    private func connect(_ server: String) {
        busy = true; pollingGeneration += 1; message = "Starting \(server) sign-in. Watch for \(store.hostInfo.signInPrompt) on \(store.displayName)."
        Task {
            do { let value = try await store.request("mcp.login", ["id":.string(runID),"server":.string(server)])
                waiting = value["status"].string == "connected" ? nil : server
                message = waiting == nil ? "Connected. Continue or steer the chat to retry its work." : "Finish sign-in in the browser on \(store.displayName). Checking automatically for the connection…"
            } catch { message = "Sign-in failed: " + error.localizedDescription }
            busy = false; await refreshConnections()
        }
    }
}

// The same catalog controls sit beside new prompts and ordinary replies.
struct ComposerModelPicker: View {
    @Environment(RemoteStore.self) var store
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Binding var model: String
    @Binding var effort: String
    @Binding var contextTier: String
    @Binding var serviceTier: String
    let provider: String
    var catalogOverride: JSON? = nil
    var providerChoices: [NativeInferenceProviderChoice] = []
    var providerRoute: Binding<String>? = nil
    @State private var showingOptions = false
    @State private var openSection: Option?

    private enum Option: String {
        case provider = "Provider", model = "Model", effort = "Level", context = "Context", speed = "Speed"
        var id: String { self == .effort ? "effort" : rawValue.lowercased() }
    }
    private var catalog: JSON { catalogOverride ?? store.providerStatuses[provider] ?? (provider == "copilot" ? store.modelStatus : .null) }
    private var models: [JSON] { catalog["models"].array }
    private var selected: JSON { models.first { $0["id"].string == model } ?? .null }
    private var controls: JSON { selected["controls"] }
    private var efforts: [String] { controls["reasoningEfforts"].array.map(\.string) }
    private var tiers: [JSON] { controls["contextTiers"].array }
    private var speeds: [JSON] { controls["serviceTiers"].array }
    private var showsEffort: Bool { modelControlVisible(controls, choices: "reasoningEfforts", saved: effort) }
    private var showsContext: Bool { modelControlVisible(controls, choices: "contextTiers", saved: contextTier) }
    private var showsSpeed: Bool { modelControlVisible(controls, choices: "serviceTiers", saved: serviceTier) }
    private var providerLabel: String {
        if provider.isEmpty { return "Choose provider" }
        return providerChoices.first { $0.id == providerRoute?.wrappedValue }.map(providerLabel) ?? nativeProviderName(provider)
    }
    private var modelLabel: String { model.isEmpty ? "Choose model" : selected == .null ? "\(model) · unavailable" : modelName(selected) }
    private var effortValue: String { effort.isEmpty ? defaultEffortLabel : effortLabel(effort) }
    private var contextValue: String {
        guard let tier = tiers.first(where: { $0["id"].string == contextTier }) else { return contextTier == "default" ? "Default" : contextTier }
        return tier["promptTokens"].int > 0 ? modelTokenSize(tier["promptTokens"]) : modelContextLabel(tier)
    }
    private var speedValue: String {
        serviceTier.isEmpty ? "Standard" : (speeds.first { $0["id"].string == serviceTier }.map { speedName($0) } ?? serviceTier)
    }
    private var defaultEffortLabel: String {
        let advertised = controls["defaultReasoningEffort"].string
        return advertised.isEmpty ? "Provider default" : "Default · " + effortLabel(advertised)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            if catalog["available"] == .bool(false) || (!catalog["error"].string.isEmpty && models.isEmpty) {
                Text(catalog["error"].string.isEmpty ? "\(nativeProviderName(provider)) needs attention on \(store.displayName). Check the provider connection there, then refresh models here." : catalog["error"].string)
                    .font(.caption).foregroundStyle(.orange)
            }
            VStack(alignment: .leading, spacing: 0) {
                if sizeClass == .compact || provider == "rehearsal" { compactOptions }
                else {
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 6) { optionButtons }.fixedSize(horizontal: true, vertical: false)
                        compactOptions
                    }
                }
            }.popover(isPresented: $showingOptions) {
                options
                    .presentationBackground(NativePalette.shared.color("menu"))
                    .presentationCompactAdaptation(.popover)
            }
        }
    }

    private var compactOptions: some View {
        let title = providerRoute == nil ? modelLabel : (provider.isEmpty || provider == "rehearsal" ? providerLabel : "\(providerLabel) · \(modelLabel)")
        let detail = [showsEffort ? effortValue : nil, showsContext ? contextValue : nil, showsSpeed ? speedValue : nil]
            .compactMap { $0 }.joined(separator: " · ")
        return Button { showOptions() } label: {
            HStack(spacing: 6) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.subheadline).foregroundStyle(NativePalette.shared.color("text")).lineLimit(1)
                    if !detail.isEmpty { Text(detail).font(.caption2).foregroundStyle(NativePalette.shared.color("muted")).lineLimit(1) }
                }
                Spacer(minLength: 4)
                Image(systemName: "chevron.down").font(.caption2).foregroundStyle(NativeTheme.accent)
            }.padding(.horizontal, 8).frame(minHeight: 44)
                .contentShape(Rectangle())
        }.buttonStyle(.plain)
            .accessibilityLabel(providerRoute == nil ? "Model and turn options" : "Provider, model and turn options")
            .accessibilityValue(detail.isEmpty ? title : "\(title), \(detail)")
            .accessibilityIdentifier(providerRoute == nil ? "composer-options" : "new-chat-options")
    }

    @ViewBuilder private var optionButtons: some View {
        if providerRoute != nil { optionButton(.provider, title: providerLabel) }
        if !provider.isEmpty && provider != "rehearsal" {
            optionButton(.model, title: modelLabel)
            if showsEffort { optionButton(.effort, title: effortValue) }
            if showsContext { optionButton(.context, title: contextValue) }
            if showsSpeed { optionButton(.speed, title: speedValue) }
        }
    }

    private func optionButton(_ option: Option, title: String) -> some View {
        Button { showOptions(opening: option) } label: {
            VStack(alignment: .leading, spacing: 2) {
                Text(option.rawValue).font(.caption2).foregroundStyle(NativePalette.shared.color("muted"))
                HStack(spacing: 4) {
                    Text(title).font(.caption).foregroundStyle(NativePalette.shared.color("text")).lineLimit(1)
                    Image(systemName: "chevron.down").font(.caption2).foregroundStyle(NativeTheme.accent)
                }
            }.padding(.horizontal, 8).frame(minHeight: 44)
                .frame(maxWidth: option == .model || option == .provider ? 180 : 110, alignment: .leading)
                .contentShape(Rectangle())
        }.buttonStyle(.plain)
            .accessibilityLabel(option.rawValue).accessibilityValue(title)
            .accessibilityIdentifier((providerRoute == nil ? "composer-" : "new-chat-option-") + option.id)
    }

    private func showOptions(opening option: Option? = nil) {
        openSection = option
        showingOptions = true
    }

    private var options: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                if let providerRoute {
                    section(.provider, selected: providerRoute.wrappedValue, choices: providerChoices.map { ($0.id, providerLabel($0)) }) { route in
                        guard providerRoute.wrappedValue != route else { return }
                        providerRoute.wrappedValue = route
                        openSection = nil
                    }
                }
                if !provider.isEmpty && provider != "rehearsal" {
                    if provider == "openrouter" {
                        OpenRouterModelPicker(model: Binding(get: { model }, set: chooseModel), models: models)
                    } else {
                        section(.model, selected: model, choices: modelChoices, select: chooseModel)
                    }
                    if provider == "deepseek", selected != .null { NativeDeepSeekPricing(pricing: selected["pricing"]) }
                    if showsEffort {
                        section(.effort, selected: effort, choices: choices([("", defaultEffortLabel)] + efforts.map { ($0, effortLabel($0)) }, keeping: effort)) { effort = $0 }
                    }
                    if showsContext {
                        let contexts = tiers.map { ($0["id"].string, modelContextLabel($0)) }
                        section(.context, selected: contextTier, choices: choices(contexts.isEmpty ? [("default", "Default · capacity not reported")] : contexts, keeping: contextTier)) { contextTier = $0 }
                    }
                    if showsSpeed {
                        section(.speed, selected: serviceTier, choices: choices([("", "Provider default")] + speeds.map { ($0["id"].string, speedName($0)) }, keeping: serviceTier)) { serviceTier = $0 }
                    }
                    Button("Refresh models") { Task { await store.loadModels(force: true, provider: provider) } }.font(.caption).disabled(!store.connected)
                }
                Button("Done") { showingOptions = false }.frame(maxWidth: .infinity, alignment: .trailing)
            }.padding()
        }.frame(minWidth: 270, idealWidth: 320, maxWidth: 400, maxHeight: 460)
            .background(NativePalette.shared.color("menu"))
            .foregroundStyle(NativePalette.shared.color("menuText")).tint(NativePalette.shared.color("menuAccent"))
            .accessibilityIdentifier("composer-options-popover")
    }

    private var modelChoices: [(String, String)] {
        let available = models.map { ($0["id"].string, modelName($0)) }
        return choices((providerRoute == nil ? [("", "Provider default")] : []) + available, keeping: model)
    }
    private func choices(_ available: [(String, String)], keeping saved: String) -> [(String, String)] {
        guard !saved.isEmpty, !available.contains(where: { $0.0 == saved }) else { return available }
        return available + [(saved, "\(saved) · unavailable (saved)")]
    }
    private func modelName(_ entry: JSON) -> String {
        entry["name"].string.isEmpty ? entry["id"].string : entry["name"].string
    }
    private func providerLabel(_ choice: NativeInferenceProviderChoice) -> String {
        choice.label + (choice.available || choice.label.hasSuffix(" · unavailable") ? "" : " · unavailable")
    }
    private func effortLabel(_ id: String) -> String {
        let label = controls["reasoningEffortLabels"][id].string
        return label.isEmpty ? id.capitalized : label
    }
    private func speedName(_ entry: JSON) -> String {
        entry["name"].string.isEmpty ? entry["id"].string : entry["name"].string
    }
    private func chooseModel(_ id: String) {
        guard model != id else { return }
        model = id
        let next = models.first { $0["id"].string == id }?["controls"] ?? .null
        if !next["reasoningEfforts"].array.contains(.string(effort)) { effort = "" }
        if !next["contextTiers"].array.contains(where: { $0["id"].string == contextTier }) { contextTier = "default" }
        if !next["serviceTiers"].array.contains(where: { $0["id"].string == serviceTier }) { serviceTier = "" }
    }
    private func section(_ option: Option, selected: String, choices: [(String, String)], select: @escaping (String) -> Void) -> some View {
        OptionsSection(option: option, selected: selected, choices: choices, openSection: $openSection, select: select)
    }

    private struct OptionsSection: View {
        let option: Option
        let selected: String
        let choices: [(String, String)]
        @Binding var openSection: Option?
        let select: (String) -> Void

        private var expanded: Bool { openSection == option }
        var body: some View {
            VStack(alignment: .leading, spacing: 4) {
                Button { openSection = expanded ? nil : option } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "chevron.right").rotationEffect(.degrees(expanded ? 90 : 0))
                            .foregroundStyle(NativePalette.shared.color("menuAccent"))
                        Text(option.rawValue).font(.subheadline.weight(.semibold))
                        Spacer()
                    }.frame(minHeight: 36).contentShape(Rectangle())
                }.buttonStyle(.plain).accessibilityValue(expanded ? "Expanded" : "Collapsed")
                    .accessibilityIdentifier("composer-section-" + option.rawValue)
                if expanded {
                    VStack(alignment: .leading, spacing: 4) {
                        ForEach(choices, id: \.0) { choice in
                            Button { select(choice.0) } label: {
                                HStack {
                                    Text(choice.1).frame(maxWidth: .infinity, alignment: .leading)
                                    if choice.0 == selected { Image(systemName: "checkmark").foregroundStyle(NativePalette.shared.color("menuAccent")) }
                                }.padding(.vertical, 4).frame(minHeight: 44).contentShape(Rectangle())
                            }.buttonStyle(.plain)
                                .accessibilityAddTraits(choice.0 == selected ? .isSelected : [])
                                .accessibilityIdentifier("composer-choice-" + option.rawValue + "-" + choice.0)
                        }
                    }.padding(.leading, 22)
                }
            }
        }
    }
}

// Durable active orchestration intervals exclude queue, idle and human-wait time.
func runtimeUnion(_ intervals: [(Date, Date)]) -> Double {
    var end = Date.distantPast, total = 0.0
    for (start, finish) in intervals.filter({ $0.1 >= $0.0 }).sorted(by: { $0.0 < $1.0 }) {
        total += max(0, finish.timeIntervalSince(max(start, end))); end = max(end, finish)
    }
    return total
}
func runtimeSeconds(_ turn: JSON, now: Date, verified: Bool) -> Double? {
    guard turn["intervals"] != .null else { return nil }
    var intervals = turn["intervals"].array.compactMap { row -> (Date, Date)? in
        guard row.array.count == 2, let a = ProviderAllowance.date(row.array[0].string), let b = ProviderAllowance.date(row.array[1].string) else { return nil }; return (a,b)
    }
    if verified, let start = ProviderAllowance.date(turn["activeSince"].string) { intervals.append((start,max(start,now))) }
    return runtimeUnion(intervals)
}
func runtimeLabel(_ seconds: Double?) -> String {
    guard let seconds else { return "Unavailable" }; let n = Int(max(0,seconds)), h = n / 3600, m = n % 3600 / 60
    return h > 0 ? "\(h)h \(m)m \(n % 60)s" : m > 0 ? "\(m)m \(n % 60)s" : "\(n)s"
}
func runtimeClockRunning(turns: [JSON], tools: [JSON], verified: Bool) -> Bool {
    verified && (turns.contains { !$0["activeSince"].string.isEmpty } || tools.contains { $0["status"].string == "running" && $0["finishedAt"].string.isEmpty })
}
/// Completed intervals are sorted and merged once. A verified running interval
/// adds time only where completed intervals have not already counted it.
struct NativeRuntimeIntervals: Sendable {
    private var intervals: [(start: Date, end: Date, prefix: Double)] = []
    let hasCompleted: Bool
    let liveStart: Date?
    private var total = 0.0

    init(completed: [(Date, Date)], running: [Date]) {
        hasCompleted = !completed.isEmpty
        liveStart = running.min()
        var merged: [(Date, Date)] = []
        for span in completed.filter({ $0.1 >= $0.0 }).sorted(by: { $0.0 < $1.0 }) {
            if let last = merged.last, span.0 <= last.1 { merged[merged.count - 1].1 = max(last.1, span.1) }
            else { merged.append(span) }
        }
        for (start, end) in merged {
            intervals.append((start, end, total))
            total += end.timeIntervalSince(start)
        }
    }

    init(turn: JSON) {
        self.init(completed: Self.completed(turn), running: [ProviderAllowance.date(turn["activeSince"].string)].compactMap { $0 })
    }

    static func completed(_ turn: JSON) -> [(Date, Date)] {
        turn["intervals"].array.compactMap { row in
            let values = row.array
            guard values.count == 2, let start = ProviderAllowance.date(values[0].string), let end = ProviderAllowance.date(values[1].string) else { return nil }
            return (start, end)
        }
    }

    private func completedBefore(_ date: Date) -> Double {
        var lower = 0, upper = intervals.count
        while lower < upper {
            let middle = lower + (upper - lower) / 2
            if intervals[middle].end <= date { lower = middle + 1 }
            else { upper = middle }
        }
        guard lower < intervals.count else { return total }
        let next = intervals[lower]
        return next.prefix + max(0, date.timeIntervalSince(next.start))
    }

    func seconds(at now: Date, verified: Bool) -> Double {
        guard verified, let start = liveStart, now > start else { return total }
        return total + now.timeIntervalSince(start) - (completedBefore(now) - completedBefore(start))
    }
}

struct NativeRuntimeInput: Equatable, Sendable {
    let turns: [JSON]
    let tools: [JSON]
    let activityTurns: [JSON]

    init(turns: [JSON], tools: [JSON], activityTurns: [JSON]) {
        func timing(_ turn: JSON) -> JSON {
            .object(["intervals": turn["intervals"], "activeSince": turn["activeSince"]])
        }
        self.turns = turns.map(timing)
        self.activityTurns = activityTurns.map(timing)
        self.tools = tools.map { tool in
            .object(["startedAt": tool["startedAt"], "finishedAt": tool["finishedAt"],
                     "status": tool["status"], "durationMs": tool["durationMs"]])
        }
    }
}

struct NativeRuntimeProjection: Sendable {
    private let turns: [NativeRuntimeIntervals]
    private let tools: NativeRuntimeIntervals?
    private let activity: NativeRuntimeIntervals?
    private let combined: NativeRuntimeIntervals?
    private let fallback: Double?
    private let hasRunning: Bool

    init(_ input: NativeRuntimeInput) {
        turns = input.turns.filter { $0["intervals"] != .null }.map(NativeRuntimeIntervals.init(turn:))
        hasRunning = runtimeClockRunning(turns: input.turns, tools: input.tools, verified: true)
        if input.tools.count == 1, input.tools[0]["durationMs"] != .null { fallback = Double(input.tools[0]["durationMs"].int) / 1000 }
        else { fallback = nil }
        guard !input.tools.isEmpty else { tools = nil; activity = nil; combined = nil; return }
        var finished: [(Date, Date)] = [], running: [Date] = []
        for tool in input.tools {
            guard let start = ProviderAllowance.date(tool["startedAt"].string) else { continue }
            if let end = ProviderAllowance.date(tool["finishedAt"].string) { finished.append((start, end)) }
            else if tool["status"].string == "running" { running.append(start) }
        }
        tools = NativeRuntimeIntervals(completed: finished, running: running)
        if input.activityTurns.isEmpty { activity = nil; combined = nil }
        else {
            let activeFinished = input.activityTurns.flatMap(NativeRuntimeIntervals.completed)
            let activeRunning = input.activityTurns.compactMap { ProviderAllowance.date($0["activeSince"].string) }
            activity = NativeRuntimeIntervals(completed: activeFinished, running: activeRunning)
            combined = NativeRuntimeIntervals(completed: finished + activeFinished, running: running + activeRunning)
        }
    }
    func clockRunning(verified: Bool) -> Bool { hasRunning && verified }

    func seconds(at now: Date, verified: Bool) -> Double? {
        guard let tools else {
            return turns.isEmpty ? nil : turns.reduce(0) { $0 + $1.seconds(at: now, verified: verified) }
        }
        guard tools.hasCompleted || verified && tools.liveStart != nil else { return fallback }
        let duration = tools.seconds(at: now, verified: verified)
        guard let activity, let combined else { return duration }
        // Intersection duration = both durations minus their union. This avoids
        // rebuilding a product of all tool and orchestration intervals each tick.
        return max(0, duration + activity.seconds(at: now, verified: verified) - combined.seconds(at: now, verified: verified))
    }
}

struct RuntimeTimerView: View {
    @Environment(RemoteStore.self) var store
    var turns: [JSON] = []
    var tools: [JSON] = []
    var total: Bool = false
    var showTitle: Bool = true
    var prominent: Bool = false
    var partial: Bool = false
    @State private var projection: NativeRuntimeProjection?

    var body: some View {
        let input = NativeRuntimeInput(turns: turns, tools: tools, activityTurns: tools.isEmpty ? [] : store.chats[store.selectedChat ?? ""]?["turns"].array ?? [])
        let offset = store.runtimeClockOffset, connected = store.connected
        let verified = connected && offset != nil
        Group {
            if let projection, projection.clockRunning(verified: verified) {
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    label(projection.seconds(at: context.date.addingTimeInterval(offset ?? 0), verified: verified), connected: connected)
                }
            } else {
                label(projection?.seconds(at: Date().addingTimeInterval(offset ?? 0), verified: verified), connected: connected)
            }
        }
        .task(id: input) {
            let updated = await Task.detached(priority: .userInitiated) { NativeRuntimeProjection(input) }.value
            guard !Task.isCancelled else { return }
            projection = updated
        }
    }
    private func label(_ seconds: Double?, connected: Bool) -> some View {
        let duration = runtimeLabel(seconds)
        return Text((total && showTitle ? "Total AI runtime · " : "") + duration
                    + (partial || turns.contains { $0["incomplete"].bool } ? " · partial" : "")
                    + (connected ? "" : " · offline, unverified"))
            .font(prominent ? .system(size: 28, weight: .semibold) : .caption)
            .monospacedDigit().foregroundStyle(prominent ? .primary : .secondary)
            .accessibilityLabel((total ? "Total AI runtime " : "Runtime ") + duration)
    }
}

struct NativeChatUsageView: View {
    let run: JSON
    private var openRouterCostLabel: String {
        let charge = run["openRouterCost"]
        if charge["reportedRequests"].int > 0, case .number(let usd) = charge["usd"] {
            return modelUSD(usd) + " USD" + (charge["reportedRequests"].int < charge["requests"].int ? " · partial" : "")
        }
        if charge["requests"].int == 0 { return "—" }
        return ["running", "awaiting_input"].contains(run["status"].string) ? "Awaiting reported cost" : "Cost unavailable"
    }
    private var partialClaudeInput: Bool { run["schedule"]["provider"].string == "claude" && run["usage"]["observed"].bool && !run["usage"]["inputComplete"].bool }
    private func tokenValue(_ key: String) -> String {
        let usage = run["usage"]
        return usage["observed"].bool && usage[key] != .null ? usage[key].int.formatted(.number) : "—"
    }
    private func metric<Content: View>(_ label: String, @ViewBuilder value: () -> Content) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack(alignment: .firstTextBaseline) { Text(label).foregroundStyle(NativeTheme.muted); Spacer(minLength: 12); value().monospacedDigit() }
            VStack(alignment: .leading, spacing: 6) { Text(label).foregroundStyle(NativeTheme.muted); value().monospacedDigit() }
        }.font(.subheadline).padding(.vertical, 6).frame(maxWidth: .infinity, alignment: .leading)
    }
    var body: some View {
        VStack(spacing: 12) {
            if run["schedule"]["provider"].string == "openrouter" {
                metric("OpenRouter cost · this run") { Text(openRouterCostLabel) }
            }
            if run["schedule"]["provider"].string == "deepseek" {
                metric("DeepSeek cost · this run") { Text(NativeDeepSeekBilling.cost(run["deepSeekCost"], status: run["status"].string)) }
                let turns = Array(run["turns"].array.enumerated()).filter { $0.element["deepSeekCost"]["requests"].int > 0 }
                if !turns.isEmpty {
                    DisclosureGroup("Costs by turn") {
                        ForEach(turns, id: \.offset) { item in
                            let turn = item.element
                            metric("Turn \(item.offset + 1)") {
                                Text(NativeDeepSeekBilling.cost(turn["deepSeekCost"], status: turn["activeSince"] == .null ? turn["status"].string : "running"))
                            }
                        }
                    }
                }
            }
            metric("Total AI runtime") { RuntimeTimerView(turns: run["turns"].array, total: true, showTitle: false, prominent: false, partial: run["timingPartial"].bool) }
            metric("Input tokens" + (partialClaudeInput ? " · partial" : "")) { Text(tokenValue("inputTokens")).font(.system(size: 18, weight: .medium)) }
            metric("Output tokens") { Text(tokenValue("outputTokens")).font(.system(size: 18, weight: .medium)) }
            if partialClaudeInput { Text("Earlier Claude input counts may omit cached tokens. This partial total has not been estimated or backfilled.").font(.caption).foregroundStyle(NativeTheme.muted) }
            Text(run["usage"]["observed"].bool ? "Observed provider usage." : "Provider usage unavailable.").font(.caption).foregroundStyle(NativeTheme.muted)
        }.multilineTextAlignment(.leading).accessibilityIdentifier("chat-usage-summary")
    }
}

/// Copilot Fusion attribution, matching the shared web presentation. Values come
/// only from provider Fusion events; planned models are never shown as used and
/// absent values read “not reported”.
enum NativeFusion {
    static func turn(_ run: JSON, id: String) -> JSON? {
        guard !id.isEmpty else { return nil }
        return run["fusionTurns"].array.first { $0["fusionId"].string == id } ?? (run["fusion"]["fusionId"].string == id ? run["fusion"] : nil)
    }
    static func number(_ value: JSON) -> Double? { if case .number(let v) = value { return v }; return nil }
    static func title(_ value: String) -> String {
        let spaced = value.replacingOccurrences(of: "_", with: " ").replacingOccurrences(of: "-", with: " ")
        return spaced.prefix(1).uppercased() + spaced.dropFirst()
    }
    static func effortLabel(_ run: JSON, _ turn: JSON) -> String {
        let selection = run["fusionSelection"], policy = turn["policy"].string
        if !selection["label"].string.isEmpty && (policy.isEmpty || policy == selection["tier"].string) { return selection["label"].string }
        return policy.isEmpty ? (selection["label"].string.isEmpty ? "Fusion" : selection["label"].string) : title(policy)
    }
    static func finalModel(_ turn: JSON) -> String {
        let final = turn["final"]["sourceModel"].string
        return final.isEmpty ? turn["completion"]["finalSourceModel"].string : final
    }
    /// Models that actually executed, in first-seen order, with their roles.
    static func usedModels(_ turn: JSON) -> [(model: String, roles: [String])] {
        var order: [String] = [], roles: [String: [String]] = [:]
        func add(_ model: String, _ role: String) {
            guard !model.isEmpty else { return }
            if roles[model] == nil { order.append(model); roles[model] = [] }
            if !role.isEmpty && role != "final answer" && !roles[model]!.contains(role) { roles[model]!.append(role) }
        }
        for phase in turn["phases"].array where !phase["model"].string.isEmpty && !phase["status"].string.isEmpty {
            add(phase["model"].string, phase["role"].string.isEmpty ? phase["phaseKind"].string : phase["role"].string)
        }
        for (model, value) in turn["models"].object.sorted(by: { $0.key < $1.key }) where value["requests"].int > 0 || value["roles"].array.contains(.string("final answer")) {
            add(model, ""); for role in value["roles"].array { add(model, role.string) }
        }
        if turn["status"].string == "fallback" { add(turn["fallback"]["fallbackModel"].string, "fallback") }
        add(finalModel(turn), "final answer")
        return order.map { ($0, roles[$0] ?? []) }
    }
    static func plannedOnly(_ turn: JSON) -> [String] {
        let used = Set(usedModels(turn).map(\.model)), plan = turn["plan"]
        var seen = Set<String>(), result: [String] = []
        let planned: [(String, String)] = [("primary", plan["primaryModel"].string), ("review", plan["secondaryModel"].string), ("judge", plan["judgeModel"].string), ("repair", plan["repairModel"].string)] + plan["critics"].array.map { ("critic", $0["model"].string) }
        for (role, model) in planned where !model.isEmpty && !used.contains(model) && seen.insert(model).inserted { result.append("\(model) (\(role))") }
        return result
    }
    static func summary(_ run: JSON, _ turn: JSON) -> String {
        var parts = ["Fusion " + effortLabel(run, turn)]
        if !turn["pattern"].string.isEmpty { parts.append(title(turn["pattern"].string)) }
        let final = finalModel(turn), status = turn["status"].string
        if !final.isEmpty { parts.append("answer by " + final) } else if !["routing", "running"].contains(status) { parts.append("answering model not reported") }
        let others = usedModels(turn).filter { $0.model != final }
        if !others.isEmpty { parts.append("also used " + others.map { $0.roles.isEmpty ? $0.model : "\($0.model) (\($0.roles.joined(separator: ", ")))" }.joined(separator: ", ")) }
        if status == "routing" { parts.append("choosing models…") } else if status == "running" { parts.append("running") }
        if status == "fallback" { parts.append("fallback" + (turn["fallback"]["reason"].string.isEmpty ? "" : ": " + title(turn["fallback"]["reason"].string))) }
        return parts.joined(separator: " · ")
    }
    static func phaseDetail(_ phase: JSON) -> String {
        let usage = phase["usage"]
        var parts: [String] = []
        if !phase["reasoningEffort"].string.isEmpty { parts.append("effort " + phase["reasoningEffort"].string) }
        if phase["conversationScope"].string == "review" { parts.append("read-only review") }
        if let ms = number(phase["durationMs"]) { parts.append(ms < 1000 ? "\(Int(ms)) ms" : String(format: "%.1f s", ms / 1000)) }
        if let input = number(usage["inputTokens"]) { parts.append("\(Int(input)) in") }
        if let output = number(usage["outputTokens"]) { parts.append("\(Int(output)) out") }
        if let requests = number(usage["requestCount"]) { parts.append("\(Int(requests)) " + (requests == 1 ? "request" : "requests")) }
        if let nano = number(usage["totalNanoAiu"]) { parts.append(String(format: "%.4g AI units", nano / 1e9)) }
        if !phase["verdict"].string.isEmpty { parts.append("verdict " + phase["verdict"].string) }
        if !phase["reason"].string.isEmpty { parts.append("reason " + title(phase["reason"].string)) }
        return parts.joined(separator: " · ")
    }
    static func totals(_ turn: JSON) -> String {
        let completion = turn["completion"]
        var parts: [String] = []
        if let phases = number(completion["phaseCount"]) { parts.append("\(Int(phases)) phases") }
        if let requests = number(completion["requestCount"]) { parts.append("\(Int(requests)) requests") }
        if let input = number(completion["inputTokens"]) { parts.append("\(Int(input)) input tokens") }
        if let output = number(completion["outputTokens"]) { parts.append("\(Int(output)) output tokens") }
        if let nano = number(completion["totalNanoAiu"]) { parts.append(String(format: "%.4g AI units", nano / 1e9)) }
        if let ms = number(completion["durationMs"]) { parts.append(String(format: "%.1f s", ms / 1000)) }
        return parts.isEmpty ? "Turn totals not reported yet." : "Turn totals: " + parts.joined(separator: " · ")
    }
}

struct NativeFusionAttribution: View {
    let run: JSON
    let turn: JSON
    @State private var expanded = false
    var body: some View {
        DisclosureGroup(isExpanded: $expanded) {
            if expanded {
                VStack(alignment: .leading, spacing: 6) {
                    if !turn["plan"]["hint"].string.isEmpty { Text(turn["plan"]["hint"].string).font(.caption2).foregroundStyle(NativeTheme.muted) }
                    ForEach(Array(turn["phases"].array.enumerated()), id: \.offset) { _, phase in
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(NativeFusion.title(phase["role"].string.isEmpty ? phase["phaseKind"].string : phase["role"].string)) · \(phase["model"].string.isEmpty ? "model not reported" : phase["model"].string) · \(NativeFusion.title(phase["status"].string.isEmpty ? "pending" : phase["status"].string))").font(.caption)
                            let detail = NativeFusion.phaseDetail(phase)
                            if !detail.isEmpty { Text(detail).font(.caption2).foregroundStyle(NativeTheme.muted) }
                        }
                    }
                    let planned = NativeFusion.plannedOnly(turn)
                    if !planned.isEmpty { Text("Planned but not run: " + planned.joined(separator: ", ")).font(.caption2).foregroundStyle(NativeTheme.muted) }
                    if turn["fallback"] != .null { Text("Routing fallback to \(turn["fallback"]["fallbackModel"].string.isEmpty ? "a provider model" : turn["fallback"]["fallbackModel"].string)").font(.caption2).foregroundStyle(NativeTheme.muted) }
                    Text(NativeFusion.totals(turn)).font(.caption2).foregroundStyle(NativeTheme.muted)
                    Text("Discarded drafts can still have edited files; review workspace changes before committing.").font(.caption2).foregroundStyle(NativeTheme.muted)
                }.textSelection(.enabled).padding(.top, 4)
            }
        } label: {
            Text(NativeFusion.summary(run, turn)).font(.caption).foregroundStyle(NativeTheme.muted).multilineTextAlignment(.leading)
        }.accessibilityIdentifier("fusion-attribution-" + turn["fusionId"].string)
    }
}

// One visual vocabulary for chat metadata; sections do not change authority or state.
struct ChatDetailSection<Content: View>: View {
    let title: String
    let icon: String
    @ViewBuilder let content: () -> Content
    init(_ title: String, icon: String, @ViewBuilder content: @escaping () -> Content) {
        self.title = title; self.icon = icon; self.content = content
    }
    var body: some View {
        DisclosureGroup {
            content().font(.subheadline).padding(.top, 8)
        } label: {
            Label(title, systemImage: icon).font(.subheadline.weight(.semibold))
        }.padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .background(NativeTheme.surface, in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(NativeTheme.line))
    }
}
struct ChatDetailRow: View {
    let label: String
    let value: String
    init(_ label: String, value: String) { self.label = label; self.value = value }
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption).foregroundStyle(NativeTheme.muted)
            Text(value.isEmpty ? "Provider default" : value).font(.subheadline).textSelection(.enabled)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}
