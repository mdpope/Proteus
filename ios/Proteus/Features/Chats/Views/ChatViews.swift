import QuickLook
import SwiftUI
import AVFoundation
import WebKit
import PhotosUI
import UniformTypeIdentifiers
import CryptoKit
import UIKit

// A separate UIKit picker has an explicit cancel callback and can be reopened reliably
// after an iPad attachment menu. Selecting a photo still only stages an attachment.
struct NativePhotoSelection: UIViewControllerRepresentable {
    var limit: Int
    var finished: ([PHPickerResult]) -> Void
    func makeCoordinator() -> Coordinator { Coordinator(finished: finished) }
    func makeUIViewController(context: Context) -> PHPickerViewController {
        var configuration = PHPickerConfiguration()
        configuration.filter = .images; configuration.selectionLimit = max(1, limit)
        let picker = PHPickerViewController(configuration: configuration)
        picker.view.accessibilityIdentifier = "native-photo-picker"; picker.delegate = context.coordinator
        return picker
    }
    func updateUIViewController(_ picker: PHPickerViewController, context: Context) { context.coordinator.finished = finished }
    final class Coordinator: NSObject, PHPickerViewControllerDelegate {
        var finished: ([PHPickerResult]) -> Void
        init(finished: @escaping ([PHPickerResult]) -> Void) { self.finished = finished }
        func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) { finished(results) }
    }
}
func selectedPhotoData(_ provider: NSItemProvider) async throws -> Data {
    guard let type = provider.registeredTypeIdentifiers.first(where: { UTType($0)?.conforms(to: .image) == true }) else { throw RemoteError(message: "The photo could not be read.") }
    return try await withCheckedThrowingContinuation { continuation in
        provider.loadDataRepresentation(forTypeIdentifier: type) { data, error in
            if let data { continuation.resume(returning: data) }
            else { continuation.resume(throwing: error ?? RemoteError(message: "The photo could not be read.")) }
        }
    }
}

/// N11-18: no file type or size limits. The owning computer checks its own free disk space and
/// delivers files its provider cannot take inline as paged references.
/// N11-19: human-readable times in the user's (device) time zone; unparseable values pass through.
enum NativeHumanTime {
    static func text(_ iso: String) -> String {
        let fractional = ISO8601DateFormatter(); fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        guard let date = fractional.date(from: iso) ?? ISO8601DateFormatter().date(from: iso) else { return iso }
        let calendar = Calendar.current
        let style = Date.FormatStyle(date: .omitted, time: .omitted).month(.abbreviated).day().hour().minute().timeZone(.specificName(.short))
        return calendar.component(.year, from: date) == calendar.component(.year, from: Date()) ? date.formatted(style) : date.formatted(style.year())
    }
}

/// N11-33: visible state of an attachment submission.
struct NativeUploadProgress: Equatable {
    var total: Int; var files: Int; var sent = 0; var file = 1; var stage = ""
    var fraction: Double { min(1, Double(sent) / Double(max(1, total))) }
    var label: String {
        if !stage.isEmpty { return stage }
        let noun = files == 1 ? "file" : "files"
        return "Uploading \(min(file, files)) of \(files) \(noun) · \(Int(fraction * 100))%"
    }
}

enum NativeAttachmentBudget {
    static let maxFiles = 256
    static func rejection(existingCount: Int, existingBytes: Int, incomingBytes: Int) -> String? {
        if incomingBytes < 0 { return "This file could not be read." }
        if existingCount >= maxFiles { return "This selection is full. Remove a file before adding another." }
        return nil
    }
    /// Copies a picked file into private temporary storage and memory-maps it, so a large file is
    /// uploaded in chunks without being loaded into app memory and stays valid after the
    /// security-scoped picker access ends.
    static func mappedCopy(of url: URL) throws -> Data {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent("attachment-imports/" + UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let copy = directory.appendingPathComponent(url.lastPathComponent.isEmpty ? "attachment" : url.lastPathComponent)
        try FileManager.default.copyItem(at: url, to: copy)
        return try Data(contentsOf: copy, options: [.alwaysMapped])
    }
}

// Only file names and types are restored. File bytes and upload authority stay in memory.
@MainActor func attachmentRecords(store: RemoteStore, draftKey: String) -> [JSON] { store.draft(draftKey).array }
@MainActor func missingAttachmentRecords(store: RemoteStore, draftKey: String, items: [NativeDraftAttachment]) -> [JSON] {
    let available = Set(items.map(\.id))
    return attachmentRecords(store: store, draftKey: draftKey).filter { !available.contains($0["id"].string) }
}
@MainActor func appendAttachmentRecord(store: RemoteStore, draftKey: String, item: NativeDraftAttachment) {
    var records = attachmentRecords(store: store, draftKey: draftKey)
    records.append(.object(["id": .string(item.id), "name": .string(item.name), "mediaType": .string(item.mediaType)]))
    store.setDraft(draftKey, .array(records))
}
@MainActor func removeAttachmentRecord(store: RemoteStore, draftKey: String, id: String) {
    let records = attachmentRecords(store: store, draftKey: draftKey).filter { $0["id"].string != id }
    store.setDraft(draftKey, records.isEmpty ? .null : .array(records))
}

private struct NativeAttachmentIssue: View {
    let count: Int
    let busy: Bool
    let remove: () -> Void
    var body: some View {
        HStack(spacing: 8) {
            Label(count == 1 ? "A draft attachment needs to be reattached or removed." : "\(count) draft attachments need to be reattached or removed.", systemImage: "exclamationmark.triangle")
                .font(.caption).foregroundStyle(.orange).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            Button(action: remove) { Text("Remove").frame(minHeight: 44) }.buttonStyle(.bordered).font(.caption)
                .disabled(busy).accessibilityIdentifier("remove-missing-attachments")
        }.accessibilityElement(children: .contain).accessibilityIdentifier("missing-attachment-notice")
    }
}

struct ChatsView: View {
    @Environment(\.nativeOpenChatSetup) private var openSetup
    @Environment(RemoteStore.self) var store
    @State private var path: [String] = []
    @State private var newChat = false
    @State private var query = ""
    var body: some View {
        NavigationStack(path: $path) {
            NativeList {
                if store.stateValue("runs").array.isEmpty { ContentUnavailableView("Ready for your next idea", systemImage: "bubble.left.and.bubble.right", description: Text("Start a chat using \(store.displayName)’s workspace and tools.")) }
                ForEach(store.stateValue("runs").array.filter { query.isEmpty || $0["title"].string.localizedCaseInsensitiveContains(query) }, id: \.self) { run in
                    NavigationLink(value: run["id"].string) { VStack(alignment: .leading, spacing: 6) { Text(run["title"].string).font(.headline); Text(statusLabel(run["status"].string)).font(.caption).foregroundStyle(run["status"].string == "awaiting_input" ? Color.orange : NativeTheme.muted) } }.padding(.vertical, 5)
                }
                if store.stateValue("runs").array.count < store.stateValue("runCount").int { Button("Load older chats") { Task { await store.loadMoreRuns() } }.disabled(!store.connected) }
            }.background(NativeTheme.background).navigationTitle("Chats").searchable(text: $query)
                .safeAreaInset(edge: .bottom) { ConnectionStatus().accessibilityIdentifier("chat-composer-connection-status").padding().background(NativeTheme.surface) }
                .refreshable { await store.refresh() }
                .toolbar { Button("New chat", systemImage: "square.and.pencil") { if let openSetup { openSetup(NativeChatSetup(hostID: store.connection?.hostId ?? "")) } else { newChat = true } }.disabled(!store.connected).accessibilityIdentifier("new-chat") }
                .navigationDestination(for: String.self) { ChatView(id: $0) }
                .nativeSheet(isPresented: $newChat) { NewChatView { id in newChat = false; path.append(id) } }
        }
    }
}
// Observe text at the editor and submission controls. The form's attachment,
// provider and source sections stay outside the keystroke update path.
@MainActor @Observable final class NativeNewChatDraft {
    var text = "" {
        didSet {
            let nonblank = nativeDraftHasText(text)
            if hasText != nonblank { hasText = nonblank }
        }
    }
    private(set) var hasText = false
    let sync = NativeSharedDraftText()
    @ObservationIgnored var selection: NSRange?
    private weak var store: RemoteStore?
    private var key = ""
    private var fields: [String: JSON] = [:]

    func activate(store: RemoteStore, key: String, fields: [String: JSON]) {
        self.store = store; self.key = key; self.fields = fields
    }

    func edit(_ value: String, fromOwner: Bool = false) {
        guard text != value else { return }
        text = value
        if !fromOwner { sync.changed(value) }
        persist(fields)
    }

    func persist(_ fields: [String: JSON]) {
        self.fields = fields
        store?.setDraft(key, record(fields), notifyObservers: false)
    }

    func record(_ fields: [String: JSON]) -> JSON {
        var value = fields; value["prompt"] = .string(text)
        return .object(value)
    }

    func complete() {
        store?.setDraft(key, .null)
        store = nil
        sync.stop()
    }
}

private struct NativeNewChatPromptContent<Content: View>: View {
    let draft: NativeNewChatDraft
    @ViewBuilder var content: (Binding<String>) -> Content
    var body: some View {
        let _ = draft.text
        content(Binding(get: { draft.text }, set: { draft.edit($0) }))
    }
}

private struct NativeNewChatSendControl<Content: View>: View {
    let draft: NativeNewChatDraft
    @ViewBuilder var content: (Bool) -> Content
    var body: some View { content(draft.hasText) }
}

struct NewChatView: View {
    @Environment(RemoteStore.self) var store
    @EnvironmentObject var shared: SharedAppStore
    @Environment(\.dismiss) private var dismiss
    var internet = false
    var lockedWorkspaceID: String? = nil
    var lockedProjectID: String? = nil
    var draftKey = "new-chat"
    @State private var promptDraft = NativeNewChatDraft()
    var onCancel: (() -> Void)? = nil
    var onStarted: (String) -> Void
    @State private var startIntent: JSON = .null
    @State private var name = ""
    @State private var providerRoute = ""
    @State private var provider = "copilot"
    @State private var model = ""
    @State private var effort = ""
    @State private var contextTier = "default"
    @State private var serviceTier = ""
    @State private var workspace = ""
    @State private var project = ""
    @State private var selected = Set<String>()
    @State private var agent = ""
    @State private var includeDefaults = true
    @State private var sending = false
    @State private var startProgress: NativeUploadProgress?
    @State private var loading = true
    @State private var promptFocused = false
    @State private var photoPicker = false
    @State private var filePicker = false
    @State private var previewAttachment: NativeDraftAttachment?
    @State private var confirmAttachmentStart = false
    @State private var workspaceReferences: [JSON] = []
    @State private var workspaceReferenceOwner: String?
    @State private var showSources = false
    @State private var refreshedSources: JSON = .null
    @State private var sourceOverride = false
    private var recoveryKey: String { "new-chat-context:" + draftKey + ":" + workspace }
    private var contextRecovery: JSON { store.draft(recoveryKey) }
    private var refreshingContext: Bool { store.newChatContextRefreshes.contains(recoveryKey) }
    private var retainedStartKnownStale: Bool { startIntent != .null && contextRecovery["requestId"] == startIntent["id"] }
    private var contextReadyToResend: Bool {
        retainedStartKnownStale && contextRecovery["phase"].string == "ready" && contextRecovery["selection"] == .object(sourceArguments)
    }
    private var contextBlocksSend: Bool {
        let phase = contextRecovery["phase"].string
        return ["stale", "retry", "review", "created"].contains(phase) || retainedStartKnownStale && !contextReadyToResend
    }
    private var sourceArguments: [String: JSON] {
        var args: [String: JSON] = ["workspaceId": .string(workspace)]
        if store.supportsProjects && !project.isEmpty { args["projectId"] = .string(project) }
        if internet { args["chatType"] = .string("internet") }
        else if lockedWorkspaceID == nil || sourceOverride {
            var ids = selected
            if !agent.isEmpty { ids.insert(agent) }
            args["selectedIds"] = .array(ids.sorted().map(JSON.string))
            args["agentId"] = .string(agent)
            args["includeDefaults"] = .bool(includeDefaults)
        }
        return args
    }
    private var sourceSelection: some View {
        ContextSelection(
            selected: Binding(get: { selected }, set: { selected = $0; sourceOverride = true }),
            agent: Binding(get: { agent }, set: { agent = $0; sourceOverride = true }),
            includeDefaults: Binding(get: { includeDefaults }, set: { includeDefaults = $0; sourceOverride = true }),
            workspaceID: workspace,
            refreshedCatalog: refreshedSources["workspaceId"].string == workspace ? refreshedSources["catalog"] : .null,
            sourceIssues: contextRecovery["issues"].array,
            refreshing: refreshingContext,
            refreshAction: refreshContext
        )
    }
    private var contextRecoveryMessage: String {
        if refreshingContext { return "Refreshing context…" }
        if retainedStartKnownStale && contextRecovery["phase"].string == "ready" && !contextReadyToResend {
            return "Source choices changed. Refresh context to check the current choices."
        }
        if contextRecovery == .null && startIntent != .null && !sending {
            return "Waiting for the owner to confirm Send."
        }
        return contextRecovery["message"].string
    }
    @ViewBuilder private var contextRecoveryControls: some View {
        let phase = contextRecovery["phase"].string
        if !contextRecoveryMessage.isEmpty || startIntent != .null && !retainedStartKnownStale {
            VStack(alignment: .leading, spacing: 4) {
                if !contextRecoveryMessage.isEmpty {
                    Text(contextRecoveryMessage)
                        .font(.footnote)
                        .accessibilityIdentifier("new-chat-context-status")
                }
                HStack {
                    if phase == "created" {
                        Button("Open started chat") {
                            let id = contextRecovery["runId"].string
                            if !id.isEmpty { finishStart(id) }
                        }
                    } else if refreshingContext || startIntent != .null && !retainedStartKnownStale || contextBlocksSend {
                        let label = refreshingContext ? "Refreshing context…" : phase == "stale" ? "Refresh context" : phase == "uncertain" || phase.isEmpty ? "Check send status" : "Retry refresh"
                        Button(label, action: refreshContext)
                            .disabled(refreshingContext || sending || loading)
                            .accessibilityIdentifier("new-chat-refresh-context")
                        if phase == "review" && !internet {
                            Button("Review sources") { showSources = true }.accessibilityIdentifier("new-chat-review-sources")
                        }
                    }
                }.font(.footnote.weight(.semibold))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 16).padding(.vertical, 8)
            .background(NativeTheme.rail)
        }
    }

    private func refreshContext() {
        let key = recoveryKey, args = sourceArguments, intent = startIntent
        let host = store.connection?.hostId, device = store.connection?.deviceId
        var recovery = contextRecovery.object
        guard !sending, !loading, store.newChatContextRefreshes.insert(key).inserted else { return }
        let release = store.holdConnection()
        Task {
            defer { store.newChatContextRefreshes.remove(key); release() }
            @MainActor func sameOwner() -> Bool { store.connection?.hostId == host && store.connection?.deviceId == device }
            do {
                guard store.connected else { throw RemoteError(message: "\(store.displayName) is offline. Reconnect to refresh context.") }
                guard store.stateValue("capabilities").array.contains(.string("chat.context.refresh.v1")) else {
                    throw RemoteError(message: "Update \(store.displayName) to refresh context from this draft.")
                }
                if intent != .null && (recovery["requestId"] != intent["id"] || recovery["proven"] != .bool(true)) {
                    let receipt = try await store.request("chat.start.status", ["requestId": intent["id"]])
                    guard sameOwner() else { return }
                    if receipt["status"].string == "created", !receipt["runId"].string.isEmpty {
                        store.setDraft(key, .object(["phase": .string("created"), "message": .string("The previous Send started a chat."), "runId": receipt["runId"]]))
                        return
                    }
                    guard ["context-stale", "rejected"].contains(receipt["status"].string) else {
                        recovery["phase"] = .string("uncertain")
                        recovery["message"] = .string("The owner has not confirmed the previous Send. Check again before starting with a fresh request.")
                        store.setDraft(key, .object(recovery))
                        return
                    }
                    recovery["requestId"] = intent["id"]
                    recovery["proven"] = .bool(true)
                }
                let result = try await store.request("chat.context.refresh", args)
                guard sameOwner() else { return }
                guard result["workspaceId"] == args["workspaceId"], case .array(let issues) = result["issues"] else {
                    throw RemoteError(message: "The owner returned a refresh for a different workspace.")
                }
                if result["catalog"] != .null {
                    refreshedSources = .object(["workspaceId": result["workspaceId"], "catalog": result["catalog"]])
                }
                let sameSelection = sourceArguments == args
                let ready = result["refreshed"].bool && issues.isEmpty && sameSelection
                let review = issues.contains { ["CONTEXT_SOURCE_UNAVAILABLE", "CONTEXT_SOURCE_DISABLED", "CONTEXT_VALIDATION_FAILED"].contains($0["code"].string) }
                recovery["phase"] = .string(ready ? "ready" : sameSelection && review ? "review" : "retry")
                recovery["issues"] = .array(issues)
                recovery["selection"] = .object(args)
                let reason = issues.map { $0["message"].string }.filter { !$0.isEmpty }.joined(separator: " ")
                recovery["message"] = .string(ready ? "Context refreshed" : !sameSelection
                    ? "Source choices changed during refresh. Refresh context to check the current choices."
                    : reason.isEmpty ? "Context could not be refreshed. Try again." : reason)
                store.setDraft(key, .object(recovery))
            } catch {
                guard sameOwner() else { return }
                recovery["phase"] = .string(intent != .null && recovery["requestId"] != intent["id"] ? "uncertain" : "retry")
                recovery["message"] = .string(error.localizedDescription)
                store.setDraft(key, .object(recovery))
            }
        }
    }
    private var attachmentScope: String { "\(draftKey):\(store.connection?.hostId ?? "local")" }
    private var attachments: [NativeDraftAttachment] { shared.draftAttachments[attachmentScope] ?? [] }
    private var missingAttachments: [JSON] { missingAttachmentRecords(store: store, draftKey: draftKey + "-attachments", items: attachments) }
    private var attachmentMessageID: String { shared.draftMessageIDs[attachmentScope] ?? "" }
    private var attachmentDraftID: String { shared.draftSessionIDs[attachmentScope] ?? "" }
    private var supportedAttachmentTypes: [String] { internet ? Array(Set(store.stateValue("attachmentMediaTypes").object.values.flatMap { $0.array.map(\.string) })) : store.stateValue("attachmentMediaTypes")[provider].array.map(\.string) }
    private var attachmentsEnabled: Bool { store.stateValue("capabilities").array.contains(.string("chat.attachments.v1")) && !supportedAttachmentTypes.isEmpty }
    private var hasUnsupportedAttachment: Bool { !attachments.isEmpty && supportedAttachmentTypes.isEmpty }
    private var providerPickerPreferences: NativeProviderPickerPreferences { .init(store.stateValue("providerPicker")) }
    private var providerChoices: [NativeInferenceProviderChoice] { nativeInferenceProviderChoices(store.providerStatuses, ownerName: store.displayName, ownerID: store.connection?.hostId ?? "", selected: provider, savedRoute: providerRoute, preferences: providerPickerPreferences) }
    private var providerChoice: NativeInferenceProviderChoice? {
        if let choice = providerChoices.first(where: { $0.id == providerRoute && $0.provider == provider }) { return choice }
        if provider == "shared-llm", let source = store.providerStatuses[provider]?["models"].array.first(where: { $0["id"].string == model })?["sharedSource"], let choice = providerChoices.first(where: { $0.sourceHost == source["hostId"].string && $0.sourceProvider == source["providerId"].string }) { return choice }
        return providerChoices.first { $0.provider == provider }
    }
    private var providerRouteBinding: Binding<String> { Binding(get: { providerChoice?.id ?? provider }, set: { value in
        guard let choice = providerChoices.first(where: { $0.id == value }) else { return }
        providerRoute = value; provider = choice.provider; model = ""; effort = ""; contextTier = "default"; serviceTier = ""
        if provider != "rehearsal" { Task { await store.loadModels(force: true, provider: provider) } }
    }) }
    private var providerName: String { nativeProviderName(provider) }
    private var workspaceSelection: Binding<String> {
        Binding(get: { workspace }, set: { value in
            guard workspace != value else { return }
            workspace = value
            sourceOverride = false
            applyWorkspaceDefaults()
            project = lockedProjectID ?? store.projectCatalog.defaultProject(in: workspace)?["id"].string ?? ""
        })
    }
    private var promptField: some View {
        NativeNewChatPromptContent(draft: promptDraft) { text in
            NativeGrowingReplyEditor(text: text,
                placeholder: "What would you like to work on?", isFocused: promptFocused,
                minimumHeight: 136, maximumHeight: 260, focusChanged: { promptFocused = $0 },
                accessibilityID: "chat-prompt",
                selection: Binding(get: { promptDraft.selection }, set: { promptDraft.selection = $0 }),
                attachLargeText: { addAttachment(Data($0.utf8), name: "Pasted text.txt", mediaType: "text/plain") },
                pasteAttachments: attachmentsEnabled ? pasteAttachment : nil)
                .background(NativePalette.shared.color("input"), in: RoundedRectangle(cornerRadius: 8))
                .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(NativeTheme.line).allowsHitTesting(false))
        }
    }
    var body: some View {
        NavigationStack {
            NativeForm {
                Section("Conversation") {
                    if !internet { TextField("Chat name (optional)", text: $name).accessibilityIdentifier("new-chat-name") }
                    promptField
                    if !internet && providerChoices.isEmpty {
                        Text("No providers are shown. Open Engine Room on \(store.displayName) to show a provider.")
                            .font(.caption).foregroundStyle(NativeTheme.muted)
                    } else if !internet {
                        ComposerModelPicker(model: $model, effort: $effort, contextTier: $contextTier, serviceTier: $serviceTier,
                            provider: provider, catalogOverride: providerChoice?.catalog(store.providerStatuses[provider] ?? .null),
                            providerChoices: providerChoices, providerRoute: providerRouteBinding)
                    }
                }
                Section("Attachments") {
                    if store.stateValue("capabilities").array.contains(.string("chat.file-references.v1")) {
                        Button("Paste workspace reference", systemImage: "doc.on.clipboard") {
                            let owner = store.connection?.hostId
                            workspaceReferences = NativeReferenceClipboard.entries(for: owner)
                            workspaceReferenceOwner = owner
                            if workspaceReferences.isEmpty { store.error = "Copy a file or folder in Workspace Files on this chat’s computer first." }
                        }
                        NativeReferenceDraft(items: $workspaceReferences)
                    }
                    HStack {
                    NativeStableMenu(key: attachmentsEnabled) {
                        Button("Choose files", systemImage: "folder") { promptFocused = false; filePicker = true }
                        Button("Choose photos", systemImage: "photo") { promptFocused = false; photoPicker = true }
                    } label: { Label("Attach files or photos", systemImage: "paperclip").font(.subheadline) }
                        .accessibilityIdentifier("new-chat-attach")
                        .disabled(!attachmentsEnabled)
                    Spacer()
                    PasteButton(supportedContentTypes: [.image, .fileURL]) { providers in pasteAttachment(providers) }
                        .accessibilityIdentifier("new-chat-paste").disabled(!attachmentsEnabled)
                    }
                    if !attachmentsEnabled {
                        Text(supportedAttachmentTypes.isEmpty ? "Choose a provider that accepts attachments." : "Update the connected computer to attach files.").font(.caption).foregroundStyle(NativeTheme.muted)
                    }
                    if !attachments.isEmpty {
                        DisclosureGroup("Selected files") {
                            ForEach(attachments) { item in HStack { Button { previewAttachment = item } label: { Label(item.name, systemImage: item.image == nil ? "doc" : "photo") }; Spacer(); Button("Remove", systemImage: "xmark.circle") { removeAttachment(item.id) }.labelStyle(.iconOnly) } }
                        }
                    }
                    if !missingAttachments.isEmpty {
                        NativeAttachmentIssue(count: missingAttachments.count, busy: sending, remove: removeMissingAttachments)
                    }
                    if hasUnsupportedAttachment { Text("Remove files this provider does not accept before starting.").font(.caption).foregroundStyle(.orange) }
                }
                Section("Run on " + store.displayName) {
                    Picker("Workspace", selection: workspaceSelection) { ForEach(store.stateValue("context")["workspaces"].array, id: \.self) { Text($0["name"].string).tag($0["id"].string) } }.disabled(lockedWorkspaceID != nil || startIntent != .null)
                    if store.supportsProjects {
                        Picker("Project", selection: $project) { ForEach(store.projectCatalog.projects(in: workspace), id: \.self) { Text($0["name"].string).tag($0["id"].string) } }.disabled(lockedProjectID != nil).accessibilityIdentifier("new-chat-project")
                    }
                }
                if !internet && lockedWorkspaceID == nil {
                    sourceSelection
                }
                if !internet && lockedWorkspaceID != nil {
                    Section { Button("Instructions, skills, agents & MCPs") { showSources = true } }
                }
                if let startProgress {
                    Section {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(startProgress.label).font(.caption.weight(.semibold))
                            ProgressView(value: startProgress.fraction).tint(NativeTheme.accent)
                            Text("You can switch apps; keep Proteus open if this takes longer than a moment.").font(.caption2).foregroundStyle(NativeTheme.muted)
                        }.accessibilityElement(children: .combine).accessibilityIdentifier("chat-start-upload-progress")
                    }
                }
                if internet {
                    Section("Search with") {
                        NativeNewChatSendControl(draft: promptDraft) { hasText in
                            LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 8)], spacing: 8) {
                                ForEach(store.stateValue("providerStatuses").object.keys.sorted().filter { !["local-process", "rehearsal"].contains($0) }, id: \.self) { id in
                                    Button { searchWith(id) } label: { Text(nativeProviderName(id)).lineLimit(1).minimumScaleFactor(0.8).frame(maxWidth: .infinity, minHeight: 44) }
                                        .buttonStyle(.bordered).accessibilityLabel("Search with " + nativeProviderName(id))
                                        .disabled((!hasText && attachments.isEmpty && workspaceReferences.isEmpty) || sending || refreshingContext || contextBlocksSend || !store.connected)
                                }
                            }
                        }
                    }
                }
                if startIntent != .null && !retainedStartKnownStale { Section { Text("Start awaiting confirmation. Retry uses the same request and saved choices.").font(.caption) } }
                if let error = store.error { Section { Text(error).foregroundStyle(.orange) } }
            }.scrollDismissesKeyboard(.interactively).disabled(loading || sending || startIntent != .null && !retainedStartKnownStale).accessibilityIdentifier("new-chat-form").navigationTitle(internet ? "Internet Search" : "New chat").navigationBarTitleDisplayMode(.inline).toolbar {
                ToolbarItem(placement: .cancellationAction) { HStack { if NativePhonePreview.enabled && onCancel != nil && lockedWorkspaceID == nil { NativeSidebarButton() }; Button("Cancel") { if let onCancel { onCancel() } else { dismiss() } } } }
                ToolbarItem(placement: .confirmationAction) { if !internet || startIntent != .null { startButton } }
            }
            .onChange(of: draftFields) { _, value in if !loading { promptDraft.persist(value) } }
            .task { await loadDraft() }
            .task(id: loading) {
                guard !loading, lockedWorkspaceID != nil, draftKey.hasPrefix("chat-setup:") else { return }
                let identity: [String: JSON] = ["kind": .string("setup"), "id": .string(String(draftKey.dropFirst(11))), "scope": .string(lockedProjectID == nil ? "workspace" : "project"), "scopeId": .string(lockedProjectID ?? lockedWorkspaceID ?? "")]
                promptDraft.sync.activate(store: store, identity: identity, text: promptDraft.text) { value in
                    if !sending && (startIntent == .null || retainedStartKnownStale) { promptDraft.edit(value, fromOwner: true) }
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 0) {
                    contextRecoveryControls
                    NativeDraftSyncStatus(sync: promptDraft.sync).padding(.horizontal)
                }
            }
            .onChange(of: contextRecoveryMessage) { _, message in
                if !message.isEmpty { AccessibilityNotification.Announcement(message).post() }
            }
            .nativeSheet(isPresented: $showSources) {
                NavigationStack {
                    NativeForm {
                        if !contextRecoveryMessage.isEmpty { Section { Text(contextRecoveryMessage).font(.footnote) } }
                        sourceSelection
                    }
                        .navigationTitle("Chat context")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { showSources = false } } }
                }
            }
            .nativeSheet(isPresented: $photoPicker) { NativePhotoSelection(limit: NativeAttachmentBudget.maxFiles - attachments.count) { results in photoPicker = false; if !results.isEmpty { Task { await importPhotos(results) } } } }
            .fileImporter(isPresented: $filePicker, allowedContentTypes: [.item], allowsMultipleSelection: true) { result in if case .success(let urls) = result { for url in urls { if !importFile(url) { break } } } else if case .failure(let error) = result { store.error = error.localizedDescription } }
            .nativeAttachmentViewer(item: $previewAttachment) { item in AttachmentPreview(attachment: item, siblings: attachments) { previewAttachment = nil } }
            .nativeSheet(isPresented: $confirmAttachmentStart) { AttachmentSendReview(attachments: attachments, providerName: providerName, hostName: store.displayName, references: workspaceReferences) { confirmAttachmentStart = false; start() } }
        }
        .nativeEditorSurface()
    }
    private var startButton: some View {
        let cannotStart = loading || sending || refreshingContext || contextBlocksSend || !store.connected
        let hasAttachments = !attachments.isEmpty || !workspaceReferences.isEmpty
        let validOptions = !workspace.isEmpty && !provider.isEmpty && (provider == "rehearsal" || !model.isEmpty) && providerChoice?.available != false
        let validAttachments = missingAttachments.isEmpty && (attachments.isEmpty || attachmentsEnabled && !hasUnsupportedAttachment)
        return NativeNewChatSendControl(draft: promptDraft) { hasText in
            Button {
                if startIntent != .null && !contextReadyToResend || !hasAttachments { start() } else { confirmAttachmentStart = true }
            } label: {
                if sending { ProgressView() }
                else {
                    Image(systemName: "arrow.up").font(.system(size: 19, weight: .semibold)).frame(width: 36, height: 36)
                        .background(NativeTheme.accent, in: Circle()).foregroundStyle(NativeTheme.background)
                }
            }.disabled(cannotStart || ((startIntent == .null || contextReadyToResend) && ((!hasText && !hasAttachments) || !validOptions || !validAttachments)))
                .accessibilityLabel(startIntent == .null || contextReadyToResend ? "Send" : "Retry sending")
                .accessibilityIdentifier("start-chat")
        }
    }

    private func loadDraft() async {
        await store.refresh()
        guard !Task.isCancelled else { return }
        workspace = lockedWorkspaceID ?? store.stateValue("context")["defaultWorkspaceId"].string
        let defaults = store.stateValue("defaults")
        provider = defaults["provider"].string; model = defaults["model"].string
        effort = defaults["reasoningEffort"].string; serviceTier = defaults["serviceTier"].string
        contextTier = defaults["contextTier"].string.isEmpty ? "default" : defaults["contextTier"].string
        if !internet && !providerPickerPreferences.shows(provider, catalog: store.providerStatuses[provider] ?? .null) {
            provider = ""; model = ""; effort = ""; contextTier = "default"; serviceTier = ""
        }
        applyWorkspaceDefaults()
        if let saved = store.drafts[draftKey] { restore(saved) }
        if let lockedWorkspaceID {
            workspace = lockedWorkspaceID
            if !sourceOverride { applyWorkspaceDefaults() }
        }
        project = lockedProjectID ?? (project.isEmpty ? store.projectCatalog.defaultProject(in: workspace)?["id"].string ?? "" : project)
        if !provider.isEmpty && provider != "rehearsal" { await store.loadModels(provider: provider) }
        guard !Task.isCancelled else { return }
        promptDraft.activate(store: store, key: draftKey, fields: draftFields)
        loading = false
    }
    private func applyWorkspaceDefaults() {
        let defaults = store.stateValue("context")["workspaces"].array.first { $0["id"].string == workspace }?["defaults"] ?? .null
        selected = Set(defaults["selectedIds"].array.map(\.string)); agent = defaults["agentId"].string; includeDefaults = defaults["includeDefaults"] != .bool(false)
    }
    private var draftFields: [String: JSON] { ["startIntent": startIntent, "project": .string(project), "name": .string(name), "providerRoute": .string(providerRoute), "provider": .string(provider), "model": .string(model), "effort": .string(effort), "contextTier": .string(contextTier), "serviceTier": .string(serviceTier), "workspace": .string(workspace), "selected": .array(selected.sorted().map(JSON.string)), "agent": .string(agent), "includeDefaults": .bool(includeDefaults), "sourceOverride": .bool(sourceOverride), "workspaceReferences": .array(workspaceReferences), "workspaceReferenceOwner": workspaceReferenceOwner.map(JSON.string) ?? .null] }
    private func restore(_ value: JSON) { providerRoute = value["providerRoute"].string; startIntent = value["startIntent"]; project = value["project"].string; name = value["name"].string; promptDraft.text = value["prompt"].string; provider = value["provider"].string; model = value["model"].string; effort = value["effort"].string; contextTier = value["contextTier"].string; serviceTier = value["serviceTier"].string; workspace = value["workspace"].string; selected = Set(value["selected"].array.map(\.string)); agent = value["agent"].string; includeDefaults = value["includeDefaults"] != .bool(false); sourceOverride = value["sourceOverride"].bool; workspaceReferences = value["workspaceReferences"].array; workspaceReferenceOwner = value["workspaceReferenceOwner"] == .null ? nil : value["workspaceReferenceOwner"].string }
    private func start() {
        guard !sending, !refreshingContext, !contextBlocksSend else { return }
        if contextReadyToResend {
            startIntent = .null
            store.setDraft(recoveryKey, .null)
            promptDraft.persist(draftFields)
        }
        if startIntent == .null && promptDraft.sync.conflict != .null { store.error = "Choose which draft to use before sending. Both versions are retained."; return }
        if startIntent == .null && internet && store.stateValue("defaults")["internetSearches"][provider]["model"].string.isEmpty { store.error = "Configure Internet Search defaults for " + provider + " first."; return }
        guard startIntent != .null || missingAttachments.isEmpty else { store.error = "Remove or reattach the missing files before starting this chat."; return }
        let prompt = promptDraft.text
        promptFocused = false; sending = true
        // N11-33: progress plus a connection hold/background task for the whole submission.
        let release = store.holdConnection(), work = NativeBackgroundWork.begin("Start Proteus chat")
        if !attachments.isEmpty { startProgress = NativeUploadProgress(total: max(1, attachments.reduce(0) { $0 + $1.bytes.count }), files: attachments.count) }
        Task { defer { sending = false; startProgress = nil; release(); NativeBackgroundWork.end(work) }
            do {
                if startIntent == .null, lockedWorkspaceID != nil, draftKey.hasPrefix("chat-setup:") {
                    let kind = lockedProjectID == nil ? "workspace" : "project", container = lockedProjectID ?? lockedWorkspaceID ?? ""
                    try await shared.confirmSetupRegistration(String(draftKey.dropFirst(11)), scope: kind + ":" + (store.connection?.hostId ?? "") + ":" + container, remote: store, kind: kind, id: container)
                }
                var values = sourceArguments
                values["provider"] = .string(provider)
                values["prompt"] = .string(prompt)
                if !internet {
                    values["name"] = .string(name.trimmingCharacters(in: .whitespacesAndNewlines))
                    values["model"] = .string(provider != "rehearsal" ? model : "")
                    values["reasoningEffort"] = .string(effort)
                    values["contextTier"] = .string(contextTier)
                    values["serviceTier"] = .string(serviceTier)
                }
                if lockedWorkspaceID != nil && draftKey.hasPrefix("chat-setup:") {
                    values["setupId"] = .string(String(draftKey.dropFirst(11))); values["setupScope"] = .string(lockedProjectID == nil ? "workspace" : "project"); values["setupScopeId"] = .string(lockedProjectID ?? lockedWorkspaceID ?? "")
                }
                if !workspaceReferences.isEmpty {
                    guard workspaceReferenceOwner == store.connection?.hostId else { throw RemoteError(message: "The chat computer changed. Copy the references again from its Files view.") }
                    values["fileReferences"] = .array(workspaceReferences)
                }
                if startIntent == .null && !attachments.isEmpty {
                    guard attachmentsEnabled else { throw RemoteError(message: "\(store.displayName) has not enabled approved attachments.") }
                    shared.draftMessageIDs[attachmentScope] = attachmentMessageID.isEmpty ? UUID().uuidString : attachmentMessageID
                    shared.draftSessionIDs[attachmentScope] = attachmentDraftID.isEmpty ? UUID().uuidString : attachmentDraftID
                    let prepared = try await prepareStartAttachments()
                    values["draftId"] = .string(attachmentDraftID); values["messageId"] = .string(attachmentMessageID)
                    values["attachments"] = .array(prepared.ids); values["consentId"] = .string(prepared.consentID); values["providerId"] = .string(provider)
                }
                if startIntent == .null {
                    let formatter = ISO8601DateFormatter(); formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
                    startIntent = .object(["id": .string(UUID().uuidString.lowercased()), "issuedAt": .string(formatter.string(from: Date())), "args": .object(values)])
                    promptDraft.persist(draftFields)
                }
                let result = try await store.request("chat.start", startIntent["args"].object, requestID: startIntent["id"].string, issuedAt: startIntent["issuedAt"].string)
                finishStart(result["runId"].string)
            } catch {
                let rejection = error as? RemoteError
                let prefix = "Instructions changed. Refresh context before starting: "
                if startIntent != .null, rejection?.code == "CHAT_CONTEXT_STALE" || error.localizedDescription.hasPrefix(prefix) {
                    let typedName = rejection?.details["sourceName"].string ?? ""
                    let name = typedName.isEmpty && error.localizedDescription.hasPrefix(prefix) ? String(error.localizedDescription.dropFirst(prefix.count)) : typedName
                    let message = name.isEmpty ? error.localizedDescription : name + " changed on disk. Refresh context to load the latest instructions."
                    store.setDraft(recoveryKey, .object(["phase": .string("stale"), "requestId": startIntent["id"], "proven": .bool(rejection?.code == "CHAT_CONTEXT_STALE"), "message": .string(message)]))
                    store.error = nil
                } else { store.error = error.localizedDescription }
            }
        }
    }
    private func finishStart(_ runID: String) {
        guard !runID.isEmpty else { store.error = "The owner did not return a chat ID. Check send status."; return }
        promptDraft.complete()
        store.setDraft(recoveryKey, .null)
        store.setDraft(draftKey + "-attachments", .null)
        shared.draftAttachments[attachmentScope] = []
        shared.draftMessageIDs[attachmentScope] = nil
        shared.draftSessionIDs[attachmentScope] = nil
        Task { await store.refresh(); onStarted(runID) }
    }
    private func prepareStartAttachments() async throws -> (ids: [JSON], consentID: String) {
        var ids: [JSON] = [], claims: [JSON] = []
        for (fileIndex, item) in attachments.enumerated() {
            startProgress?.file = fileIndex + 1
            let digest = SHA256.hash(data: item.bytes).map { String(format: "%02x", $0) }.joined()
            let begun = try await store.request("chat.attachments.begin", ["draftId": .string(attachmentDraftID), "providerId": .string(provider), "messageId": .string(attachmentMessageID), "name": .string(item.name), "mediaType": .string(item.mediaType), "size": .number(Double(item.bytes.count)), "sha256": .string(digest)].merging(item.fileDates) { current, _ in current })
            let uploadID = begun["uploadId"].string
            guard !uploadID.isEmpty else { throw RemoteError(message: "\(store.displayName) did not create an attachment upload.") }
            let chunkSize = max(1, min(begun["chunkSize"].int, 256 * 1024))
            for (index, offset) in stride(from: 0, to: item.bytes.count, by: chunkSize).enumerated() {
                let chunk = item.bytes.subdata(in: offset..<min(offset + chunkSize, item.bytes.count))
                _ = try await store.request("chat.attachments.chunk", ["uploadId": .string(uploadID), "index": .number(Double(index)), "dataBase64": .string(chunk.base64EncodedString())])
                startProgress?.sent += chunk.count
            }
            let finished = try await store.request("chat.attachments.finish", ["uploadId": .string(uploadID)])
            guard !finished["attachmentId"].string.isEmpty else { throw RemoteError(message: "\(store.displayName) did not confirm the attachment.") }
            ids.append(finished["attachmentId"])
            claims.append(.object(["attachmentId": finished["attachmentId"], "name": .string(item.name), "mediaType": .string(item.mediaType), "size": .number(Double(item.bytes.count)), "sha256": .string(digest)].merging(item.fileDates) { current, _ in current }))
        }
        startProgress?.stage = "Starting chat…"
        let consent = try await store.request("chat.attachments.authorize", ["draftId": .string(attachmentDraftID), "providerId": .string(provider), "messageId": .string(attachmentMessageID), "attachments": .array(claims)])
        guard !consent["consentId"].string.isEmpty, consent["providerId"].string == provider else { throw RemoteError(message: "\(store.displayName) did not confirm the exact attachment destination.") }
        return (ids, consent["consentId"].string)
    }
    /// N11-22: provider choices for a new Internet Search, laid out as a readable grid.
    private func searchWith(_ id: String) { provider = id; if store.stateValue("defaults")["internetSearches"][id]["model"].string.isEmpty { store.error = "Configure Internet Search defaults in Engine Room on \(store.displayName) first." } else if attachments.isEmpty { start() } else { confirmAttachmentStart = true } }
    @discardableResult private func addAttachment(_ data: Data, name: String, mediaType: String, createdAt: String? = nil, modifiedAt: String? = nil) -> Bool {
        guard !sending else { return false }
        guard !supportedAttachmentTypes.isEmpty else { store.error = "\(providerName) does not accept attachments through Proteus."; return false }
        if let reason = NativeAttachmentBudget.rejection(existingCount: attachments.count, existingBytes: attachments.reduce(0) { $0 + $1.bytes.count }, incomingBytes: data.count) { store.error = reason; return false }
        let item = NativeDraftAttachment(id: UUID().uuidString, name: String(name.prefix(120)), mediaType: mediaType, bytes: data, createdAt: createdAt, modifiedAt: modifiedAt)
        shared.draftAttachments[attachmentScope, default: []].append(item)
        appendAttachmentRecord(store: store, draftKey: draftKey + "-attachments", item: item)
        return true
    }
    private func removeAttachment(_ id: String) {
        guard !sending else { return }
        shared.draftAttachments[attachmentScope]?.removeAll { $0.id == id }
        removeAttachmentRecord(store: store, draftKey: draftKey + "-attachments", id: id)
    }
    private func removeMissingAttachments() {
        guard !sending else { return }
        let kept = Set(attachments.map(\.id))
        let records = attachmentRecords(store: store, draftKey: draftKey + "-attachments").filter { kept.contains($0["id"].string) }
        store.setDraft(draftKey + "-attachments", records.isEmpty ? .null : .array(records))
    }
    private func importPhotos(_ items: [PHPickerResult]) async {
        for item in items {
            do {
                let data = try await selectedPhotoData(item.itemProvider)
                guard let image = UIImage(data: data), let png = image.pngData() else { throw RemoteError(message: "The photo could not be read.") }
                if !addAttachment(png, name: "Photo.png", mediaType: "image/png") { break }
            } catch { store.error = error.localizedDescription; break }
        }
    }
    @discardableResult private func importFile(_ url: URL) -> Bool {
        let access = url.startAccessingSecurityScopedResource(); defer { if access { url.stopAccessingSecurityScopedResource() } }
        let types = ["png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp", "heic": "image/heic", "heif": "image/heif", "pdf": "application/pdf", "txt": "text/plain"]
        let mediaType = types[url.pathExtension.lowercased()] ?? "application/octet-stream"
        do { let values = try url.resourceValues(forKeys: [.fileSizeKey, .creationDateKey, .contentModificationDateKey]); return addAttachment(try NativeAttachmentBudget.mappedCopy(of: url), name: url.lastPathComponent, mediaType: mediaType, createdAt: values.creationDate.map { ISO8601DateFormatter().string(from: $0) }, modifiedAt: values.contentModificationDate.map { ISO8601DateFormatter().string(from: $0) }) }
        catch { store.error = error.localizedDescription; return false }
    }
    private func pasteAttachment(_ providers: [NSItemProvider]) {
        NativeAttachmentPaste.load(providers: providers) { result in
            switch result {
            case .success(.file(let url)): _ = importFile(url)
            case .success(.image(let data)): _ = addAttachment(data, name: "Pasted image.png", mediaType: "image/png")
            case .failure(let error): store.error = error.localizedDescription
            }
        }
    }
}
/// Press-and-hold actions for a chat's tab. Chats have no header bar, so link, rename,
/// move, archive and delete live on the tab that names the chat.
struct NativeChatTabActions<Extra: View>: ViewModifier {
    @Environment(RemoteStore.self) private var store
    let chatID: String
    @ViewBuilder var extra: () -> Extra
    @State private var rename = false
    @State private var move = false
    @State private var confirmDelete = false
    private var run: JSON { store.chats[chatID] ?? store.stateValue("runs").array.first { $0["id"].string == chatID } ?? .null }
    private var lifecycle: Bool { store.connected && store.stateValue("capabilities").array.contains(.string("chat.lifecycle.v1")) && run != .null }
    func body(content: Content) -> some View {
        content.contextMenu {
            Button("Copy chat link", systemImage: "link") { UIPasteboard.general.url = NativeChatLink.url(host: store.connection?.hostId ?? "", id: chatID) }
            if store.stateValue("capabilities").array.contains(.string("chat.rename.v1")) { Button("Rename", systemImage: "pencil") { rename = true } }
            extra()
            if lifecycle {
                if run["chatType"].string == "internet" { Button("Promote to User Chat", systemImage: "person.bubble") { Task { do { _ = try await store.request("chat.promote", ["id": .string(chatID), "expectedUpdatedAt": run["updatedAt"]]); await store.openChat(chatID) } catch { store.error = error.localizedDescription } } } }
                Button("Move", systemImage: "arrow.right.square") { move = true }
                Button(run["archived"].bool ? "Unarchive chat" : "Archive chat", systemImage: "archivebox") { Task { do { try await store.archiveChat(chatID, archived: !run["archived"].bool) } catch { store.error = error.localizedDescription } } }.disabled(chatHasPendingWork(run))
                Button("Delete chat", systemImage: "trash", role: .destructive) { confirmDelete = true }.disabled(chatHasPendingWork(run))
            }
        }
        .nativeSheet(isPresented: $rename) { NativeChatRenameView(run: run).environment(store) }
        .nativeSheet(isPresented: $move) { NativeChatWorkspaceMoveView(chatID: chatID).environment(store) }
        .confirmationDialog("Delete this chat?", isPresented: $confirmDelete) {
            Button("Delete chat", role: .destructive) { Task { do { try await store.deleteChat(chatID) } catch { store.error = error.localizedDescription } } }
            Button("Cancel", role: .cancel) {}
        } message: { Text("Only the Proteus chat record will be removed. Generated files and the provider’s original chat remain.") }
    }
}
extension View {
    func nativeChatTabActions<Extra: View>(_ chatID: String, @ViewBuilder extra: @escaping () -> Extra) -> some View { modifier(NativeChatTabActions(chatID: chatID, extra: extra)) }
    func nativeChatTabActions(_ chatID: String) -> some View { modifier(NativeChatTabActions(chatID: chatID, extra: { EmptyView() })) }
}

struct NativeChatRenameView: View {
    @Environment(RemoteStore.self) var store
    @Environment(\.dismiss) private var dismiss
    let run: JSON
    @State private var name = ""
    @State private var saving = false
    @State private var failure: String?
    private var trimmed: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    var body: some View {
        NavigationStack {
            NativeForm { TextField("Chat name", text: $name).textInputAutocapitalization(.sentences).accessibilityIdentifier("rename-chat-name") }
                .navigationTitle("Rename chat")
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                    ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } }.disabled(trimmed.isEmpty || saving || !store.connected).accessibilityIdentifier("rename-chat-save") }
                }
        }.onAppear { name = run["title"].string }
            .alert("Could not rename chat", isPresented: Binding(get: { failure != nil }, set: { if !$0 { failure = nil } })) { Button("OK") { failure = nil } } message: { Text(failure ?? "") }
    }
    private func save() async {
        saving = true
        defer { saving = false }
        do {
            _ = try await store.request("chat.rename", ["id": .string(run["id"].string), "title": .string(trimmed), "expectedTitleRevision": run["titleRevision"]])
            await store.refresh()
            _ = await store.openChat(run["id"].string)
            dismiss()
        } catch { failure = error.localizedDescription }
    }
}
private struct ChatDocumentTab: Identifiable {
    let id: String
    let title: String
    let version: String
    let content: String?
    let mediaType: String
    let readAt: String
    var requestID = ""
    var assets: [JSON] = []
    var links: [JSON] = []
    var assetDataURLs: [String: String] = [:]
    var parentID: String? = nil
    var relativePath: String? = nil
    var fileCreatedAt = ""
    var fileModifiedAt = ""
    var displayPath = ""
}

@MainActor final class NativeReplyDraft: ObservableObject {
    let sharedText = NativeSharedDraftText()
    var selection: NSRange?
    @Published var text = "" {
        didSet {
            if text.isEmpty { selection = nil }
            guard !restoring, !key.isEmpty else { return }
            store?.setDraft(key, text.isEmpty ? .null : .string(text), notifyObservers: false)
            sharedText.changed(text)
        }
    }
    private weak var store: RemoteStore?
    private(set) var key = ""
    private var restoring = false

    func activate(store: RemoteStore, key: String) {
        guard self.store !== store || self.key != key else { return }
        sharedText.stop()
        self.store = store; self.key = key
        selection = nil
        restoring = true
        text = store.draft(key).string
        restoring = false
        if key.hasPrefix("reply:") {
            sharedText.activate(store: store, identity: ["kind": .string("reply"), "id": .string(String(key.dropFirst(6)))], text: text) { [weak self] value in
                guard let self, self.text != value else { return }; self.restoring = true; self.text = value; self.store?.setDraft(self.key, value.isEmpty ? .null : .string(value), notifyObservers: false); self.restoring = false
            }
        }
    }
}

// Bound initial rich rendering independently of the host's 100-event transport page.
// Byte headroom handles verbose tool output; one oversized event remains readable in full.

// Only this child subscribes to text edits. ChatView retains the draft reference without
// observing it, so a keystroke does not rebuild browser tabs or traverse conversation history.
private struct NativeReplyComposer<Content: View>: View {
    @ObservedObject var draft: NativeReplyDraft
    @ViewBuilder var content: () -> Content
    var body: some View { VStack(spacing: 0) { NativeDraftSyncStatus(sync: draft.sharedText); content() } }
}
// Editor growth changes layout, not history. Retain the derived row list across
// geometry/focus updates; Swift's copy-on-write arrays share unchanged event storage.
@MainActor private final class NativeEventIndexCache {
    private var events: [JSON] = []
    private var start: Int? = nil
    private var indices: [Int] = []
    private var boundaries: Set<Int> = []
    func values(events: [JSON], start: Int, boundaries: Set<Int>, build: () -> [Int]) -> [Int] {
        if self.start == start && self.events == events && self.boundaries == boundaries { return indices }
        self.events = events; self.start = start; self.boundaries = boundaries; indices = build(); return indices
    }
}

#if DEBUG
private enum NativeTypingDiagnostics {
    static var historyPasses = 0
    static var inspectedEvents = 0
    static var enabled: Bool { ProcessInfo.processInfo.arguments.contains("--typing-diagnostics") }
}
#endif

struct ChatView: View {
    @Environment(RemoteStore.self) var store
    @EnvironmentObject var shared: SharedAppStore
    @EnvironmentObject private var phoneChrome: NativePhoneChrome
    @Environment(\.nativePhoneAreaActive) private var phoneAreaActive
    @State private var chatWatchToken = UUID()
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.nativeBackPreviewKey) private var backPreviewKey
    let id: String
    var onBack: (() -> Void)? = nil
    var workspaceBrowserScope: String? = nil
    var resourceDocumentID: String? = nil
    @Environment(\.nativeSelectResource) private var selectResource
    /// A project/workspace tab owns the surrounding navigation bar and tab strip.
    private var embedded: Bool { workspaceBrowserScope != nil }
    @State private var selectedAgent: String?
    @State private var replyDraft = NativeReplyDraft()
    @State private var liveActivity = ""
    @State private var handledLiveActivity = ""
    private var text: String {
        get { replyDraft.text }
        nonmutating set { replyDraft.text = newValue }
    }
    private var textBinding: Binding<String> { Binding(get: { replyDraft.text }, set: { replyDraft.text = $0 }) }
    @State private var composerExpanded = false
    @State private var eventIndexCache = NativeEventIndexCache()
    @State private var oldestVisibleEvent: Int?
    @State private var conversationReady = false
    @State private var historyGestureAvailable = false
    @State private var reorderTabs = false
    @State private var composerAvailableHeight: CGFloat = 500
    @State private var composerWindowHeight = UIScreen.main.bounds.height
    @State private var composerActionsHeight: CGFloat = 44
    @State private var attachmentFailure = ""
    @State private var queuedEdit: JSON = .null
    @State private var showMoveWorkspace = false
    @State private var showQueuedEdit = false
    @State private var busy = false
    @State private var followLatest = true
    @State private var awayFromLatest = false
    @State private var uploadProgress: NativeUploadProgress?
    @State private var scrollCommand: NativeScrollCommand?
    @State private var fixtureScrollID: UUID?
    @State private var scrollMeasurements = NativeChatScrollMeasurements()
    private var conversationOffset: CGFloat { get { scrollMeasurements.offset } nonmutating set { scrollMeasurements.offset = newValue } }
    private var conversationContentHeight: CGFloat { get { scrollMeasurements.contentHeight } nonmutating set { scrollMeasurements.contentHeight = newValue } }
    @State private var conversationViewportWidth: CGFloat = 0
    private var visibleAnchor: NativeChatScrollLocation? { get { scrollMeasurements.visibleAnchor } nonmutating set { scrollMeasurements.visibleAnchor = newValue } }
    @State private var restoringConversation = false
    @State private var pendingAnchorRestore: NativeChatScrollLocation?
    @State private var pendingHistoryRestore: NativeChatScrollLocation?
    @State private var historyWindowChanged = false
    @State private var historyGroupBoundaries: Set<Int> = []
    @State private var pendingInitialRestore: NativeChatScrollLocation?
    @State private var readingRestoreTask: Task<Void, Never>?
    @State private var readingRestoreToken: UUID?
    @State private var restoreID: UUID?
    private var eventFrames: [Int: NativeChatEventFrame] { get { scrollMeasurements.eventFrames } nonmutating set { scrollMeasurements.eventFrames = newValue } }
    @State private var scrollTrace: [String] = []
    @State private var userReadingGesture = false
    @State private var loadingEarlier = false
    @State private var prefetchingEarlier = false
    @State private var lastReaderInteractionAt: TimeInterval = 0
    @State private var failedHistoryPrefetch: Int?
    @State private var earlierError = false
    @State private var model = ""
    @State private var effort = ""
    @State private var contextTier = "default"
    @State private var serviceTier = ""
    @StateObject private var pageSearch = NativePageSearch()
    @State private var composerDraftKey = ""
    @State private var selectedChild = "chat"
    @State private var documents: [ChatDocumentTab] = []
    @State private var documentNotice: String?
    @State private var documentTask: Task<Void, Never>?
    @State private var photoPicker = false
    @State private var filePicker = false
    @State private var previewAttachment: NativeDraftAttachment?
    @State private var confirmAttachmentSend = false
    @State private var workspaceReferences: [JSON] = []
    @State private var workspaceReferenceOwner: String?
    @State private var attachmentSendMode = "queue"
    @State private var questionAttachmentSubmission: JSON = .null
    @State private var questionRevealTask: Task<Void, Never>?
    @State private var questionRevealID: UUID?
    @State private var questionFocus: (id: String, request: UUID)?
    @State private var confirmDelete = false
    @State private var renameChildID: String?
    @State private var renameChildTitle = ""
    @State private var showRename = false
    @State private var composerHasFocus = false
    @State private var focusedQuestionID: String?
    private var editingAnswer: Bool { composerHasFocus || focusedQuestionID != nil }
    #if DEBUG
    @State private var typingDiagnostics = ""
    @State private var rendererDiagnostics = 0
    #endif
    private var run: JSON { store.chats[id] ?? .null }
    private var providerName: String {
        nativeProviderName(run["schedule"]["provider"].string)
    }
    private var mcpControlsAvailable: Bool {
        let provider = run["schedule"]["provider"].string
        let advertised = store.stateValue("mcpStatusProviders")
        if advertised != .null { return advertised.array.contains(.string(provider)) }
        return provider == "copilot" // Older hosts exposed only Copilot MCP controls.
    }
    private var mcpLoginAvailable: Bool {
        let provider = run["schedule"]["provider"].string
        let advertised = store.stateValue("mcpLoginProviders")
        if advertised != .null { return advertised.array.contains(.string(provider)) }
        return provider == "copilot"
    }
    private func assistantName(_ event: JSON) -> String {
        let agent = event["agentName"].string.isEmpty ? run["agentName"].string : event["agentName"].string
        return agent.isEmpty || agent.caseInsensitiveCompare(providerName) == .orderedSame ? providerName : providerName + " · " + agent
    }
    private func routineActivity(_ event: JSON) -> Bool { NativeActivity.contains(event, provider: run["schedule"]["provider"].string) }
    private var renderedEventStart: Int {
        let events = run["events"].array, start = run["eventStart"].int
        return NativeHistoryWindow.presentedStart(events: events, loadedStart: start, requestedStart: oldestVisibleEvent)
    }
    private var hasEarlierMessages: Bool { renderedEventStart > 0 }
    private var visibleEventIndices: [Int] {
        let events = run["events"].array
        let start = run["eventStart"].int
        let first = max(0, renderedEventStart - start)
        return eventIndexCache.values(events: events, start: renderedEventStart, boundaries: historyGroupBoundaries) {
        #if DEBUG
        if NativeTypingDiagnostics.enabled {
            NativeTypingDiagnostics.historyPasses += 1
            NativeTypingDiagnostics.inspectedEvents += events.count
        }
        #endif
        // Absorbed activity and empty assistant events must not create stack rows:
        // even a zero-height row adds the conversation's inter-message spacing.
        return events.indices.dropFirst(first).filter { index in
            let event = events[index]
            if routineActivity(event) { return index == first || historyGroupBoundaries.contains(start + index) || !routineActivity(events[index - 1]) }
            return event["role"].string != "assistant" || !event["text"].string.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        }.map { start + $0 }
        }
    }
    private func activityGroup(startingAt index: Int) -> [JSON] {
        let group = NativeActivity.group(events: run["events"].array, startingAt: index, provider: run["schedule"]["provider"].string)
        let absolute = run["eventStart"].int + index
        let count = historyGroupBoundaries.filter { $0 > absolute }.min().map { $0 - absolute } ?? group.count
        return Array(group.prefix(count))
    }
    private var pending: JSON { run["pending"] }
    private var desiredDraftKey: String { pending["type"].string == "question" && !inlinePendingQuestion ? "answer:" + id + ":" + pending["id"].string : "reply:" + id }
    private func stallMessage(now: Date) -> String {
        let progress = run["progress"]
        let last = ProviderAllowance.date(progress["lastProgressAt"].string) ?? now
        let seconds = max(0, Int(now.timeIntervalSince(last)))
        let tools = progress["waitingTools"].array.map { $0["name"].string }.joined(separator: ", ")
        let stage = tools.isEmpty ? "the provider" : tools
        return "No observable progress for \(seconds / 60)m \(seconds % 60)s. Waiting for " + stage + ". Stop this turn to interrupt it, then inspect unfinished work before continuing. Queued messages are preserved."
    }
    private var inlinePendingQuestion: Bool {
        pending["type"].string == "question" && NativeUserQuestion.read(run).contains { $0.blocking && $0.id == pending["id"].string && $0.eventIndex >= run["eventStart"].int }
    }
    private var nativeRun: Bool { run["schedule"]["provider"].string == "local-process" }
    private var active: Bool { ["running", "queued", "awaiting_input"].contains(run["status"].string) }
    private var contentRefreshIdentity: String { chatBrowserScope + ":" + String(phoneAreaActive) + ":" + String(describing: scenePhase) }
    private var chatBrowserScope: String { "chat:\(store.connection?.hostId ?? "local"):\(id)" }
    private var overviewContentID: String {
        guard let resourceDocumentID else { return chatBrowserScope }
        return "document:\(store.connection?.hostId ?? "local"):\(resourceDocumentID)"
    }
    private var resourceScope: String { workspaceBrowserScope ?? chatBrowserScope }
    private var attachmentDraftKey: String { pending["type"].string == "question" && !inlinePendingQuestion ? "question-attachments:" + id + ":" + pending["id"].string : "reply-attachments:" + id }
    private var attachmentScope: String { pending["type"].string == "question" && !inlinePendingQuestion ? chatBrowserScope + ":" + pending["id"].string : chatBrowserScope }
    private var supportedAttachmentTypes: [String] { store.state[pending["type"].string == "question" && !inlinePendingQuestion ? "questionAttachmentMediaTypes" : "attachmentMediaTypes"][run["schedule"]["provider"].string].array.map(\.string) }
    private var attachmentsEnabled: Bool { store.stateValue("capabilities").array.contains(.string("chat.attachments.v1")) && !supportedAttachmentTypes.isEmpty }
    private var attachments: [NativeDraftAttachment] {
        let items = shared.draftAttachments[attachmentScope] ?? []
        guard !items.isEmpty else { return [] }
        let stored = Set(attachmentRecords(store: store, draftKey: attachmentDraftKey).map { $0["id"].string })
        return items.filter { stored.contains($0.id) }
    }
    private var canSteerAttachments: Bool { let types = run["chatControls"]["steeringMediaTypes"].array.map(\.string); return attachments.allSatisfy { types.contains($0.mediaType) } }
    private var missingAttachments: [JSON] { missingAttachmentRecords(store: store, draftKey: attachmentDraftKey, items: attachments) }
    @ViewBuilder private var scrollFixtureControls: some View {
                #if DEBUG
                if ProcessInfo.processInfo.arguments.contains("--show-scroll-fixture-controls") {
                    HStack {
                        Button("Read long fixture") {
                            traceScroll("fixture tapped")
                            followLatest = false; userReadingGesture = false; conversationReady = true
                            cancelReadingRestore(); restoringConversation = false
                            let token = UUID(); fixtureScrollID = token
                            scrollCommand = NativeScrollCommand(id: token, y: 1500, minimumContentHeight: 2800)
                        }.accessibilityIdentifier("read-long-message-fixture")
                        Button("Prepend fixture") { prependFixtureHistory() }.accessibilityIdentifier("prepend-chat-fixture")
                        Button("History top") {
                            followLatest = false; userReadingGesture = false; conversationReady = true
                            cancelReadingRestore(); restoringConversation = false; historyGestureAvailable = false
                            let token = UUID(); fixtureScrollID = token
                            scrollCommand = NativeScrollCommand(id: token, y: 0)
                        }.accessibilityIdentifier("history-top-fixture")
                        Button("Earlier page") { loadEarlier() }.accessibilityIdentifier("history-page-fixture")
                        NativeChatScrollDiagnostics(measurements: scrollMeasurements).frame(height: 24)
                        Text(scrollTrace.joined(separator: " | ")).font(.system(size: 5)).lineLimit(2).accessibilityIdentifier("chat-scroll-trace")
                    }.font(.caption).padding(6)
                }
                #endif
    }
    private var chatLayout: some View {
        VStack(spacing: 0) {
            if NativePhonePreview.enabled && resourceDocumentID == nil { phoneChatNavigation }
            if selectedChild == "chat" { conversationHeading }
            if selectedChild == "chat" && pageSearch.visible { HStack { Spacer(minLength: 0); NativePageFindBar(search: pageSearch, loadedOnly: true) }.padding(8) }
            if selectedChild == "chat", !liveActivity.isEmpty, liveActivity != handledLiveActivity {
                HStack { Spacer(); Button("Watch live", systemImage: "play.rectangle") { selectConversationMode("live") } }.font(.caption).padding(.horizontal)
            }
            #if DEBUG
            if ProcessInfo.processInfo.arguments.contains("--history-diagnostics") {
                Text("\(renderedEventStart):\(visibleEventIndices.count)").accessibilityIdentifier("history-window")
                Button("Read renderer count") { rendererDiagnostics = NativeMarkdownDiagnostics.renderers.count }.accessibilityIdentifier("history-renderers").accessibilityValue(String(rendererDiagnostics))
            }
            if NativeTypingDiagnostics.enabled {
                Button("Read typing diagnostics") {
                    typingDiagnostics = "\(NativeTypingDiagnostics.historyPasses),\(NativeTypingDiagnostics.inspectedEvents)," + NativeTypingInputMeasurements.snapshotAndReset() + "," + scrollMeasurements.renderViewport.diagnosticSummary() + NativePushTypingFixture.sample()
                }.accessibilityIdentifier("typing-diagnostics").accessibilityValue(typingDiagnostics)
            }
            if ProcessInfo.processInfo.arguments.contains("--synthetic-desktop-browser-tabs") {
                Button("Replay desktop tab refresh") { shared.replayDesktopBrowserFixture(scope: chatBrowserScope) }.accessibilityIdentifier("replay-desktop-tabs")
            }
            #endif
            scrollFixtureControls
            Divider()
            if let documentNotice { HStack { ProgressView().controlSize(.small); Text(documentNotice).font(.caption); Spacer(); Button("Cancel") { documentTask?.cancel(); self.documentNotice = nil } }.padding(8).background(NativeTheme.surface) }
            if selectedChild == "chat", let selectedAgent {
                NativeSubagentConversation(parentID: id, summaries: run["subagents"].array, selected: Binding(get: { self.selectedAgent ?? selectedAgent }, set: { self.selectedAgent = $0 }))
            }
            else if selectedChild == "chat" { conversation }
            else if selectedChild == "live" { LiveBrowserView(chatID: id, showChat: { selectConversationMode("chat") }).environment(store) }
            else if resourceDocumentID != nil, let document = documents.first(where: { $0.id == selectedChild }) {
                ChatDocumentReader(document: document, store: store, runID: id, workspaceID: run["workspaceId"].string.isEmpty ? run["context"]["workspaceId"].string : run["workspaceId"].string, requestLatest: {
                    if document.requestID.hasPrefix("preview:") {
                        Task { await shared.reloadPreview(document.id, scope: resourceScope, remote: store, chatID: id) }
                    } else if let parentID = document.parentID, let relativePath = document.relativePath {
                        if let parent = documents.first(where: { $0.id == parentID }), !parent.requestID.isEmpty { requestDocument(fromRequestID: parent.requestID, relativePath: relativePath, parentID: parentID) }
                        else { store.error = "Open and approve the parent document first, then request this linked document again." }
                    } else { requestDocument(documentID: document.id) }
                }, openRelativeDocument: { source in
                    guard !document.requestID.isEmpty else { store.error = "Request this document’s current approved version before opening its links."; return }
                    requestDocument(fromRequestID: document.requestID, relativePath: source, parentID: document.id)
                }) { selectedChild = "chat"; shared.selectChatChild("chat", for: chatBrowserScope) }
            } else { conversation.onAppear { selectedChild = "chat" } }
        }
    }
    var body: some View {
        AnyView(chatLayout).environment(\.nativeBrowserContainer, workspaceBrowserScope ?? "main").onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height in let available = max(160, height - 88); if abs(composerAvailableHeight - available) > 1 { composerAvailableHeight = available } }.background(NativeTheme.background).navigationBarBackButtonHidden(true).toolbar(.hidden, for: .navigationBar)
        .modifier(NativePhoneBackNavigation())
        .background { if NativeDesignPreview.enabled && phoneAreaActive { NativePhoneSurface(chrome: phoneChrome, contentID: overviewContentID, overviewEnabled: !shared.tabs(in: chatBrowserScope).contains(where: { $0.id == selectedChild })) } }
        .onChange(of: selectedChild) { _, _ in if NativeDesignPreview.enabled { registerPhoneTab() } }
        .onChange(of: phoneAreaActive) { _, active in if NativePhonePreview.enabled && active { phoneChrome.browserOwnsBack = false; registerPhoneTab() } }
        // A project chat swipes back to its project home; unassigned iPhone chats use UIKit's pop.
        .modifier(NativePageSwipe(enabled: (!NativePhonePreview.enabled || embedded) && !shared.tabs(in: chatBrowserScope).contains(where: { $0.id == selectedChild }), phone: embedded, back: returnToChats, backPreview: { backPreviewKey.flatMap(NativeScreenMemory.image) }))
        .task(id: contentRefreshIdentity) {
            guard scenePhase == .active, !NativePhonePreview.enabled || phoneAreaActive else { return }
            #if DEBUG
            if ProcessInfo.processInfo.arguments.contains("--synthetic-desktop-browser-tabs") { shared.replayDesktopBrowserFixture(scope: chatBrowserScope) }
            #endif
            while !Task.isCancelled {
                if !embedded { await shared.refreshContentTabs(scope: chatBrowserScope, remote: store, kind: "chat", id: id) }
                guard !Task.isCancelled else { return }
                await shared.refreshPreviews(scope: resourceScope, remote: store, chatID: id)
                // The owner pushes tab changes; this loop is a bounded backstop, not the update path.
                try? await Task.sleep(for: .seconds(store.connected ? 6 : 2))
            }
        }
        .task(id: "\(id):\(store.connected):\(scenePhase):\(phoneAreaActive):\(run["status"].string)") {
            guard resourceDocumentID == nil, store.connected, scenePhase == .active, (!NativePhonePreview.enabled || phoneAreaActive), ["running", "awaiting_input"].contains(run["status"].string), store.stateValue("capabilities").array.contains(.string("browser.live.v1")) else { liveActivity = ""; return }
            while !Task.isCancelled {
                do {
                    let tabs = try await store.request("browser.live.list", ["id": .string(id)])["tabs"].array
                    try Task.checkCancellation()
                    liveActivity = tabs.max { $0["playwrightActivity"]["at"].int < $1["playwrightActivity"]["at"].int }?["playwrightActivity"]["id"].string ?? ""
                    if selectedChild == "chat", !liveActivity.isEmpty, liveActivity != handledLiveActivity, followLatest, !editingAnswer, !userReadingGesture, !busy, run["pending"] == .null, !pageSearch.visible {
                        selectConversationMode("live")
                    }
                } catch { if !Task.isCancelled { liveActivity = "" }; return }
                do { try await Task.sleep(for: .seconds(1)) } catch { return }
            }
        }
        .onAppear {
            if NativeDesignPreview.enabled { registerPhoneTab() }
            documents = restoredDocumentTabs()
            let saved = shared.chatSelectedChildren[chatBrowserScope] ?? shared.selected(in: chatBrowserScope) ?? "chat"
            selectedChild = resourceDocumentID ?? (["chat", "live"].contains(saved) ? saved : "chat")
            if resourceDocumentID == nil { shared.selectChatChild(selectedChild, for: chatBrowserScope) }
        }
            .onDisappear { documentTask?.cancel(); questionRevealTask?.cancel(); documents = [] }
            .onChange(of: pageSearch.query) { _, query in if !query.isEmpty { followLatest = false; restoringConversation = false; pendingAnchorRestore = nil; pendingInitialRestore = nil } }
            .onChange(of: shared.chatSelectedChildren[chatBrowserScope]) { _, value in
                if resourceDocumentID == nil, let value, ["chat", "live"].contains(value) { selectedChild = value }
            }
            .onChange(of: shared.documentTabs) { _, _ in
                documents = restoredDocumentTabs()
                if selectedChild != "chat" && selectedChild != "live" && !shared.tabs(in: chatBrowserScope).contains(where: { $0.id == selectedChild }) && !documents.contains(where: { $0.id == selectedChild }) { selectedChild = "chat" }
            }
            .nativeSheet(isPresented: $photoPicker) { NativePhotoSelection(limit: NativeAttachmentBudget.maxFiles - attachments.count) { results in photoPicker = false; if !results.isEmpty { Task { await importPhotos(results) } } } }
            .fileImporter(isPresented: $filePicker, allowedContentTypes: [.item], allowsMultipleSelection: true) { result in if case .success(let urls) = result { for url in urls { if !importFile(url) { break } } } else if case .failure(let error) = result { store.error = error.localizedDescription } }
            .nativeAttachmentViewer(item: $previewAttachment) { attachment in AttachmentPreview(attachment: attachment, siblings: attachments) { previewAttachment = nil } }
            .nativeSheet(isPresented: $confirmAttachmentSend) { AttachmentSendReview(attachments: attachments, providerName: providerName, hostName: store.displayName, references: attachmentSendMode == "answer" ? [] : workspaceReferences) {
                confirmAttachmentSend = false
                if attachments.isEmpty { sendReferences() } else { Task { await sendAttachments() } }
            } }
            .alert("Rename tab", isPresented: Binding(get: { renameChildID != nil }, set: { if !$0 { renameChildID = nil } })) {
                TextField("Tab name", text: $renameChildTitle)
                Button("Save") { if let childID = renameChildID { if shared.tabs(in: chatBrowserScope).contains(where: { $0.id == childID }) { shared.renameBrowser(childID, title: renameChildTitle) } else { shared.renameDocument(childID, title: renameChildTitle, in: chatBrowserScope) } }; renameChildID = nil }
                Button("Cancel", role: .cancel) { renameChildID = nil }
            }
            .nativeSheet(isPresented: $showRename) { NativeChatRenameView(run: run).environment(store) }
            .nativeSheet(isPresented: $showMoveWorkspace) { NativeChatWorkspaceMoveView(chatID: id).environment(store) }
            .nativeSheet(isPresented: $showQueuedEdit) { NativeQueuedEditView(runID: id, message: queuedEdit).environment(store) }
            .confirmationDialog("Delete this chat?", isPresented: $confirmDelete) {
                Button("Delete chat", role: .destructive) { Task { await deleteChat() } }
                Button("Cancel", role: .cancel) {}
            } message: { Text("Only the Proteus chat record will be removed. Generated files and the provider’s original chat remain.") }
            .alert("Proteus", isPresented: Binding(get: { store.error != nil }, set: { if !$0 { store.error = nil } })) { Button("OK") { store.error = nil } } message: { Text(store.error ?? "") }

            .onChange(of: desiredDraftKey) { _, key in composerDraftKey = key; replyDraft.activate(store: store, key: key) }
            .onChange(of: store.draft(attachmentDraftKey)) { previous, current in
                if let items = shared.draftAttachments[attachmentScope], items.count != attachments.count {
                    shared.draftAttachments[attachmentScope] = attachments
                }
                if current == .null && previous.array.contains(where: { !$0["submittedMessageId"].string.isEmpty }) {
                    attachmentFailure = ""
                }
            }
            .nativeSheet(isPresented: $reorderTabs) { NativeTabReorderSheet(items: shared.orderedChatChildren(in: chatBrowserScope, documentIDs: documents.map(\.id)).map { child in (id: child, title: shared.tabs(in: chatBrowserScope).first { $0.id == child }?.title ?? documents.first { $0.id == child }?.title ?? "Tab") }) { ids in shared.reorderChatChildren(ids, in: chatBrowserScope, documentIDs: documents.map(\.id)) } }
            .task(id: id + ":" + contentRefreshIdentity) {
                guard scenePhase == .active, !NativePhonePreview.enabled || phoneAreaActive else {
                    await store.hideChat(id, token: chatWatchToken); return
                }
                let token = UUID(); chatWatchToken = token
                composerDraftKey = desiredDraftKey; replyDraft.activate(store: store, key: composerDraftKey)
                let fetched = await store.showChat(id, token: token)
                guard !Task.isCancelled, scenePhase == .active, !NativePhonePreview.enabled || phoneAreaActive else { return }
                if fetched { await Task.yield(); await store.reviewFailure(id) }
                let options = run["nextModelOptions"] == .null ? run["schedule"] : run["nextModelOptions"]
                model = options["model"].string; effort = options["reasoningEffort"].string
                contextTier = options["contextTier"].string.isEmpty ? "default" : options["contextTier"].string; serviceTier = options["serviceTier"].string
                if store.connected && !["rehearsal", "local-process"].contains(run["schedule"]["provider"].string) { await store.loadModels(provider: run["schedule"]["provider"].string) }
            }
            .onDisappear {
                MessageSpeech.shared.stop(); saveReadingPosition(); cancelReadingRestore()
                let token = chatWatchToken; Task { await store.hideChat(id, token: token) }
            }
            .onChange(of: id) { _, _ in MessageSpeech.shared.stop() }
            .onChange(of: store.chats[id]) { previous, current in if previous != nil && current == nil { dismiss() } }
            .onChange(of: store.connection?.hostId) { _, _ in MessageSpeech.shared.stop() }
            .onChange(of: scenePhase) { _, phase in if phase != .active { MessageSpeech.shared.stop(); saveReadingPosition() } }

    }
    private func restoredDocumentTabs() -> [ChatDocumentTab] {
        shared.documents(in: resourceScope).map { descriptor in
            let existing = documents.first { $0.id == descriptor.id }
            let session = shared.documentSession(for: descriptor.id, in: resourceScope)
            return ChatDocumentTab(id: descriptor.id, title: descriptor.title, version: session?.version ?? existing?.version ?? "", content: shared.content(for: descriptor.id, in: resourceScope) ?? existing?.content, mediaType: descriptor.mediaType, readAt: session?.readAt ?? existing?.readAt ?? "", requestID: session?.requestID ?? existing?.requestID ?? (descriptor.previewSource == nil ? "" : "preview:" + descriptor.id), assets: session?.assets ?? existing?.assets ?? [], links: session?.links ?? existing?.links ?? [], assetDataURLs: session?.assetDataURLs ?? existing?.assetDataURLs ?? [:], parentID: descriptor.parentID, relativePath: descriptor.relativePath, fileCreatedAt: session?.fileCreatedAt ?? existing?.fileCreatedAt ?? "", fileModifiedAt: session?.fileModifiedAt ?? existing?.fileModifiedAt ?? "", displayPath: session?.displayPath ?? existing?.displayPath ?? "")
        }
    }
    private func registerPhoneTab() {
        guard NativeDesignPreview.enabled, phoneAreaActive else { return }
        let host = store.connection?.hostId ?? "", chatID = id, child = selectedChild
        if shared.tabs(in: chatBrowserScope).contains(where: { $0.id == child }) { return }
        let document = documents.first { $0.id == child }
        let chatMode = child == "chat" || child == "live"
        phoneChrome.register(NativePhoneTab(id: chatMode ? "chat:" + host + ":" + chatID : "document:" + host + ":" + child, title: document?.title ?? run["title"].string, symbol: chatMode ? "bubble.left.and.bubble.right" : "doc.text", detail: store.displayName, preview: nil, select: {
            shared.selectChatChild(child, for: chatBrowserScope)
            // Associated chats reopen inside their project; only unassigned chats use Chats.
            if !embedded { phoneChrome.activateArea?("Chats") }
            NotificationCenter.default.post(name: Notification.Name("ProteusPhoneSelectChat"), object: nil, userInfo: ["hostID": host, "chatID": chatID])
        }))
    }
    private func returnToChats() { if let onBack { onBack() } else { dismiss() } }
    private var phoneChatNavigation: some View {
        HStack(spacing: 0) {
            HStack(spacing: 8) {
                modeLink("Chat", mode: "chat", identifier: "chat-mode-conversation")
                if store.stateValue("capabilities").array.contains(.string("browser.live.v1")) {
                    Text("|").foregroundStyle(NativeTheme.muted)
                    modeLink("Live browser", mode: "live", identifier: "chat-live-browser")
                }
            }.font(.caption).padding(.horizontal, 8)
            Spacer(minLength: 0)
            Button { phoneChrome.showTabs?() } label: { NativeTabOverviewIcon().frame(width: 44, height: 44) }.accessibilityLabel("Tab overview").accessibilityIdentifier("chat-tab-overview")
            if selectedChild != "chat" { chatActions }
        }.buttonStyle(.plain).nativeTabBar().accessibilityElement(children: .contain).accessibilityIdentifier("phone-chat-navigation")
    }
    private var conversationHeading: some View {
        let workspaceID = run["workspaceId"].string
        let workspace = store.stateValue("context")["workspaces"].array.first { $0["id"].string == workspaceID }?["name"].string ?? ""
        let project = store.projectCatalog.project(id: run["projectId"].string, workspaceID: workspaceID)?["name"].string ?? ""
        let trail = [workspace, project].filter { !$0.isEmpty }.joined(separator: " › ")
        let lastMessage = run["events"].array.last { event in
            ["user", "assistant", "feedback"].contains(event["role"].string) && !["queued", "removed", "sending", "failed"].contains(event["data"]["delivery"]["state"].string)
        }
        let provider = nativeProviderName(run["provider"].string.isEmpty ? run["schedule"]["provider"].string : run["provider"].string)
        let nextModel = run["nextModelOptions"]["model"].string
        let details = [NativeChatTimestamp.date(run["createdAt"].string).map { "Created " + nativeTimestamp($0) } ?? "",
                       NativeChatTimestamp.date(lastMessage?["at"].string ?? "").map { "Last message " + nativeTimestamp($0) } ?? "",
                       provider, nextModel.isEmpty ? run["schedule"]["model"].string : nextModel].filter { !$0.isEmpty }.joined(separator: " · ")
        return VStack(alignment: .leading, spacing: 0) {
            Text((trail.isEmpty ? store.displayName : trail) + " · " + String(id.prefix(8))).font(.caption).foregroundStyle(NativeTheme.muted).lineLimit(1)
            HStack(spacing: 4) {
                if sizeClass != .regular && !NativePhonePreview.enabled && !embedded {
                    Button("Back to Chats", systemImage: "chevron.left", action: returnToChats).labelStyle(.iconOnly).accessibilityIdentifier("chat-back")
                }
                Text(run["title"].string.isEmpty ? "Conversation" : run["title"].string).font(.title3.bold()).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading).accessibilityIdentifier("chat-header-title")
                if !NativePhonePreview.enabled, let first = run["subagents"].array.first {
                    Button(selectedAgent == nil ? "Agents \(run["subagents"].array.count)" : "Parent conversation") {
                        selectedAgent = selectedAgent == nil ? first["id"].string : nil
                    }.font(.caption).lineLimit(1).padding(.horizontal, 6).frame(minHeight: 44).accessibilityIdentifier("chat-agents")
                }
                if !run["status"].string.isEmpty { Text(run["status"].string.replacingOccurrences(of: "_", with: " ").capitalized).font(.caption2).foregroundStyle(NativeTheme.muted).lineLimit(1) }
                chatActions
            }
            HStack(spacing: 8) {
                Text(details).font(.caption).foregroundStyle(NativeTheme.muted).lineLimit(1).accessibilityLabel(details)
                Spacer(minLength: 0)
                NativeDraftSyncBadge(sync: replyDraft.sharedText).fixedSize()
            }
        }.buttonStyle(.plain).padding(.horizontal, 12).padding(.vertical, 5).background(NativeTheme.background)
    }
    private var chatActions: some View {
            NativeStableMenu(key: "\(lifecycleEnabled)|\(run["chatType"].string)|\(run["subagents"].array.count)|\(selectedAgent ?? "")|\(chatHasPendingWork(run))|\(run["updatedAt"].string)|\(store.connection?.hostId ?? "")|\(store.stateValue("capabilities").array.contains(.string("chat.rename.v1")))") {
                if NativePhonePreview.enabled && !run["subagents"].array.isEmpty {
                    Button(selectedAgent == nil ? "Agents (\(run["subagents"].array.count))" : "Parent conversation", systemImage: "person.2") { selectedAgent = selectedAgent == nil ? run["subagents"].array.first?["id"].string : nil }.accessibilityIdentifier("chat-agents")
                }
                Button("Copy chat link", systemImage: "link") { UIPasteboard.general.url = NativeChatLink.url(host: store.connection?.hostId ?? "", id: id) }
                if store.stateValue("capabilities").array.contains(.string("chat.rename.v1")) { Button("Rename", systemImage: "pencil") { showRename = true } }
                if lifecycleEnabled {
                    if run["chatType"].string == "internet" { Button("Promote to User Chat") { Task { do { _ = try await store.request("chat.promote", ["id": .string(id), "expectedUpdatedAt": run["updatedAt"]]); await store.openChat(id) } catch { store.error = error.localizedDescription } } } }; Button("Move", systemImage: "arrow.right.square") { showMoveWorkspace = true }; Button(run["archived"].bool ? "Unarchive chat" : "Archive chat", systemImage: "archivebox") { Task { await archiveChat() } }.disabled(chatHasPendingWork(run))
                    Button("Delete chat", systemImage: "trash", role: .destructive) { confirmDelete = true }.disabled(chatHasPendingWork(run))
                }
            } label: { Image(systemName: "ellipsis.circle").font(.system(size: 22)).frame(width: 44, height: 44).contentShape(Rectangle()) }.frame(width: 44, height: 44).contentShape(Rectangle()).accessibilityLabel("Chat actions").accessibilityIdentifier("chat-actions")
    }
    private func closeChild(_ id: String) {
        let order = shared.orderedChatChildren(in: chatBrowserScope, documentIDs: documents.map(\.id))
        if selectedChild == id {
            selectedChild = NativeContentTabProjection.successor(afterClosing: id, in: order) ?? "chat"
            shared.selectChatChild(selectedChild, for: chatBrowserScope)
            if shared.tabs(in: chatBrowserScope).contains(where: { $0.id == selectedChild }) { shared.select(selectedChild, in: chatBrowserScope) }
        }
        if NativePhonePreview.enabled { phoneChrome.visited.removeAll { $0.id == "document:" + (store.connection?.hostId ?? "") + ":" + id } }
        if shared.tabs(in: chatBrowserScope).contains(where: { $0.id == id }) { shared.close(id) }
        else { documents.removeAll { $0.id == id }; shared.closeDocument(id, in: chatBrowserScope) }
    }
    private func streamingTurn(for key: String) -> JSON {
        guard key == run["liveMessages"].object.keys.sorted().first, let turn = run["turns"].array.last else { return .null }
        return run["events"].array.contains { $0["role"].string == "assistant" && $0["data"]["turnId"].string == turn["id"].string && !$0["text"].string.isEmpty } ? .null : turn
    }
    @ViewBuilder private var conversation: some View {
        let presentationStart = renderedEventStart
        let recovery = ["chat", "scheduled", "manual", "schedule"].contains(run["trigger"].string) && run["chatControls"]["recovery"].bool ? NativeChatRecoveryState.read(run) : nil
        // Derive question and turn associations once per presentation update,
        // not once for every message (which repeatedly scanned the full history).
        let events = run["events"].array
        let questions = NativeUserQuestion.read(run)
        let questionsByEvent = Dictionary(grouping: questions, by: \.eventIndex)
        let turns = run["turns"].array.reduce(into: [String: JSON]()) { result, turn in result[turn["id"].string] = turn }
        let firstAssistant = events.enumerated().reduce(into: [String: Int]()) { result, item in
            let key = item.element["data"]["turnId"].string
            if !key.isEmpty, item.element["role"].string == "assistant", !item.element["text"].string.isEmpty, result[key] == nil { result[key] = item.offset }
        }
        let history = ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if run["status"].string == "queued" { Text(run["queueReason"].string.isEmpty ? "Preparing this chat…" : run["queueReason"].string).font(.caption).foregroundStyle(NativeTheme.muted) }
                if !store.connected { Label("Offline · cached history", systemImage: "icloud.slash").font(.caption).foregroundStyle(NativeTheme.muted) }
                if hasEarlierMessages {
                    HStack { if loadingEarlier { ProgressView().controlSize(.small) }; if earlierError { Button("Retry earlier messages") { loadEarlier() }.disabled(loadingEarlier || !store.connected).accessibilityIdentifier("load-earlier-messages") } }.font(.subheadline)
                }
                ForEach(visibleEventIndices, id: \.self) { absoluteIndex in
                    let index = absoluteIndex - run["eventStart"].int
                    let event = run["events"].array[index]
                    let eventQuestions = questionsByEvent[absoluteIndex] ?? []
                    VStack(alignment: .leading, spacing: 0) {
                        if routineActivity(event) {
                            ChatActivityGroupView(events: activityGroup(startingAt: index), hostName: store.stateValue("hostName").string, runID: id, runStatus: run["status"].string, search: pageSearch, eventStart: absoluteIndex)
                        } else if event["role"].string != "assistant" || !event["text"].string.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                            if !event["data"]["delivery"]["state"].string.isEmpty { Text(event["data"]["delivery"]["state"].string.capitalized).font(.caption2).foregroundStyle(.teal) }
                            MessageView(role: event["role"].string == "assistant" ? assistantName(event) : event["role"].string, text: NativeUserQuestion.presentationText(event["text"].string, questions: eventQuestions), runID: id, timestamp: event["timestamp"].string.isEmpty ? event["at"].string : event["timestamp"].string, turn: firstAssistant[event["data"]["turnId"].string] == index ? turns[event["data"]["turnId"].string] ?? .null : .null, actionID: MessageActions.eligible(event) ? "\(store.connection?.hostId ?? "local"):\(id):\(absoluteIndex):\(event["at"].string)" : nil, sentAttachments: event["data"]["attachments"].array, workspaceReferences: event["data"]["delivery"]["state"].string == "removed" ? [] : event["data"]["fileReferences"].array, onDocumentLink: event["role"].string == "assistant" ? { source in openDocument(source) } : nil, search: pageSearch, searchKey: absoluteIndex, renderViewport: scrollMeasurements.renderViewport, questionContent: eventQuestions.isEmpty ? nil : AnyView(VStack(alignment: .leading, spacing: 0) {
                            ForEach(eventQuestions) { question in
                                NativeUserQuestionCard(question: question, showHeading: questionFocus?.id == question.id || !question.promptVisible(in: event["text"].string, among: eventQuestions.count), chatID: id, focusRequest: questionFocus?.id == question.id ? questionFocus?.request : nil, focusChanged: { focused in
                                    if focused { focusedQuestionID = question.id }
                                    else if focusedQuestionID == question.id { focusedQuestionID = nil }
                                }) { value, messageID, delivery in
                                    var args = delivery; args["id"] = .string(id); args["answer"] = .string(value); args["messageId"] = .string(messageID); args[question.blocking ? "requestId" : "questionId"] = .string(question.id)
                                    _ = try await store.request(question.blocking ? "chat.reply" : "chat.answer-question", args)
                                    await store.openChat(id)
                                }
                                .id("user-question-" + question.id)
                            }
                            }))
                            if event["role"].string == "assistant", let turn = NativeFusion.turn(run, id: event["data"]["fusion"]["fusionId"].string) {
                                NativeFusionAttribution(run: run, turn: turn).padding(.horizontal, 4).padding(.bottom, 6)
                            }
                            if let recovery, recovery.event == event {
                                NativeChatRecoveryControls(state: recovery, run: run, disabled: busy || !store.connected) { action in
                                    act("chat.recover", ["action": .string(action), "expectedFailureEventAt": recovery.failureEventAt])
                                }
                            }
                        }
                    }.id(absoluteIndex)
                        .accessibilityElement(children: .contain)
                        .accessibilityIdentifier("chat-event-\(absoluteIndex)")
                        // Content coordinates remain stable while UIKit scrolls. Global
                        // frames arrive asynchronously and cannot be paired with a newer offset.
                        .onGeometryChange(for: NativeChatEventFrame.self) { geometry in NativeChatEventFrame(start: presentationStart, frame: geometry.frame(in: .named("conversation-content"))) } action: { measured in
                            guard measured.start == renderedEventStart else { return }
                            let frame = measured.frame
                            let previous = eventFrames[absoluteIndex]
                            eventFrames[absoluteIndex] = measured
                            if let reading = pendingAnchorRestore, reading.anchor == absoluteIndex,
                               frame.height >= max(1, (reading.eventRevision == run["updatedAt"].string && abs(reading.viewportWidth - conversationViewportWidth) < 2) ? reading.anchorHeight - 2 : 1),
                               let transaction = restoreID {
                                let topInset = scrollMeasurements.viewport.snapshot?.topInset ?? 0
                                scrollCommand = NativeScrollCommand(id: transaction, y: measured.contentTop + reading.inset - topInset)
                                traceScroll("anchor \(absoluteIndex) contentY\(Int(frame.minY)) inset\(Int(reading.inset))")
                                pendingAnchorRestore = nil
                            } else if !editingAnswer, !followLatest, !userReadingGesture, !restoringConversation,
                                      let previous, previous.start == renderedEventStart,
                                      abs(previous.contentTop - measured.contentTop) > 0.5,
                                      let reading = shared.chatScrollLocations[chatBrowserScope], reading.anchor == absoluteIndex,
                                      let snapshot = scrollMeasurements.viewport.snapshot {
                                // An earlier Markdown row can finish sizing after a
                                // prepend's first offset acknowledgement. Preserve
                                // the reader's point instead of bookmarking that
                                // late prefix-height change as intentional movement.
                                let transaction = UUID(); restoreID = transaction; restoringConversation = true
                                scrollCommand = NativeScrollCommand(id: transaction, y: measured.contentTop + reading.inset - snapshot.topInset)
                                traceScroll("settle anchor \(absoluteIndex) shift\(Int(measured.contentTop - previous.contentTop))")
                            } else if let snapshot = scrollMeasurements.viewport.snapshot { rememberReadingAnchor(snapshot) }
                        }
                }
                ForEach(run["liveMessages"].object.keys.sorted(), id: \.self) { key in MessageView(role: "\(assistantName(.null)) · streaming", text: run["liveMessages"][key].string, runID: id, turn: streamingTurn(for: key)) }
                if pending != .null && !inlinePendingQuestion {
                    VStack(alignment: .leading, spacing: 12) {
                        Label("Your input is needed", systemImage: "person.crop.circle.badge.questionmark").font(.headline)
                        Text(NativeChatLink.attributed(pending["question"].string))
                        if pending["details"] != .null { PermissionRequestSummary(request: pending["details"]); DisclosureGroup("Request details") { Text(pending["details"].pretty).font(.caption.monospaced()).textSelection(.enabled) } }
                        if pending["type"].string == "permission" {
                            Text("Allow once applies to this request on \(store.displayName). Remembered permissions keep the scope you select.").font(.caption).foregroundStyle(NativeTheme.muted)
                            CompactPermissionActions(pending: pending, answer: answer)
                            if pending["details"]["kind"].string != "folder-access" { PendingChatApprovalView(run: run) }
                            if !pending["permissionReason"].string.isEmpty { Text(pending["permissionReason"].string).font(.caption).foregroundStyle(NativeTheme.muted) }
                        } else if pending["type"].string == "question" {
                            ForEach(pending["choices"].array, id: \.self) { choice in
                                Button(choice.string.isEmpty ? choice["label"].string : choice.string) {
                                    text = choice.string.isEmpty ? choice["label"].string : choice.string
                                }.buttonStyle(.bordered)
                            }
                        }
                    }.padding().background(Color.orange.opacity(0.1), in: RoundedRectangle(cornerRadius: 16)).disabled(busy || !store.connected).id("chat-pending-input")
                }
                if run["progress"]["stalled"].bool {
                    TimelineView(.periodic(from: .now, by: 1)) { timeline in
                        Text(stallMessage(now: timeline.date)).font(.caption).foregroundStyle(.orange)
                    }
                }
                HStack { if run["status"].string == "running" { ProgressView().controlSize(.small) }; Text(statusLabel(run["status"].string)).font(.subheadline).foregroundStyle(NativeTheme.muted); Spacer() }.accessibilityIdentifier("chat-bottom-status")
                DisclosureGroup("Chat details & loaded context") {
                    VStack(alignment: .leading, spacing: 16) {
                        ChatDetailSection("Activity", icon: "chart.bar") { NativeChatUsageView(run: run) }
                        ChatDetailSection("Loaded context", icon: "text.book.closed") {
                        DisclosureGroup("Proteus core guidance · Required") { Text(run["appCapabilities"]["core"]["text"].string.isEmpty ? "Core guidance is loaded on the next model turn independently of workspace source selections." : run["appCapabilities"]["core"]["text"].string).font(.caption).textSelection(.enabled) }
                        if !run["appCapabilities"]["tools"].array.isEmpty { DisclosureGroup("App tools · registered and on demand") { ForEach(run["appCapabilities"]["tools"].array, id: \.self) { tool in Text(tool["name"].string + " · " + (tool["enabledBySelection"].bool ? tool["loading"].string : "Excluded by selected agent scope")).font(.caption) }; Text(run["appCapabilities"]["permissionNote"].string).font(.caption).foregroundStyle(NativeTheme.muted) } }
                        ForEach(run["context"]["entries"].array, id: \.self) { entry in ChatDetailRow(entry["kind"].string, value: entry["name"].string) }
                        }
                        if lifecycleEnabled {
                        ChatDetailSection("Chat actions", icon: "tray") {
                            VStack(alignment: .leading, spacing: 10) {
                                if run["chatType"].string == "internet" { Button("Promote to User Chat") { Task { do { _ = try await store.request("chat.promote", ["id": .string(id), "expectedUpdatedAt": run["updatedAt"]]); await store.openChat(id) } catch { store.error = error.localizedDescription } } } }; Button("Move", systemImage: "arrow.right.square") { showMoveWorkspace = true }; Button(run["archived"].bool ? "Unarchive chat" : "Archive chat") { Task { await archiveChat() } }.disabled(chatHasPendingWork(run))
                                Button("Delete chat", role: .destructive) { confirmDelete = true }.disabled(chatHasPendingWork(run))
                            }
                        }.buttonStyle(.bordered).controlSize(.small)
                        }
                        ChatDetailSection("Model & session", icon: "cpu") {
                        ChatDetailRow("Model", value: run["schedule"]["model"].string)
                        ChatDetailRow("Thinking effort", value: run["schedule"]["reasoningEffort"].string)
                        ChatDetailRow("Context", value: run["schedule"]["contextTier"].string)
                        ChatDetailRow("Speed", value: run["schedule"]["serviceTier"].string)
                        if !run["providerSessionId"].string.isEmpty { DisclosureGroup("Provider session") { Text(run["providerSessionId"].string).font(.caption.monospaced()).textSelection(.enabled) } }
                        if run["usage"] != .null { DisclosureGroup("Usage reported by provider") { Text(run["usage"].pretty).font(.caption.monospaced()).textSelection(.enabled) } }
                        if !run["modelHistory"].array.isEmpty { DisclosureGroup("Model history") { ForEach(run["modelHistory"].array, id: \.self) { change in Text(change["model"].string + (change["at"].string.isEmpty ? "" : " · " + change["at"].string)).font(.caption) } } }
                        if run["contextUsage"]["modelContextWindow"].int > 0 { Text("Runtime context window: \(modelTokenSize(run["contextUsage"]["modelContextWindow"])) tokens").font(.caption) }
                        }
                        ChatDetailSection("Permissions & continuation", icon: "checkmark.shield") { ChatPermissionsView(run: run) }
                        ChatDetailSection("Files & exports", icon: "folder") { NativeRunFilesView(run: run, hostName: store.displayName) }
                        if mcpControlsAvailable {
                            ChatDetailSection("Tool connections", icon: "link") { MCPConnectionsView(runID: id, loginAvailable: mcpLoginAvailable) }
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
                Color.clear.frame(height: 1).id("chat-end")
            }.padding().coordinateSpace(name: "conversation-content").background(NativeScrollProbe(command: scrollCommand, followBottom: followLatest && focusedQuestionID == nil && !userReadingGesture && !restoringConversation && pageSearch.query.isEmpty, keepFocusedInputVisible: focusedQuestionID != nil, viewport: scrollMeasurements.viewport, onSnapshot: { snapshot in
                guard snapshot.offset.isFinite else { return }
                let previousOffset = conversationOffset
                let previousHeight = conversationContentHeight
                scrollMeasurements.latest = snapshot
                scrollMeasurements.renderViewport.update(snapshot)
                if abs(conversationOffset - snapshot.offset) > 0.5 { conversationOffset = max(0, snapshot.offset) }
                if abs(conversationContentHeight - snapshot.contentHeight) > 0.5 { conversationContentHeight = snapshot.contentHeight }
                if abs(conversationViewportWidth - snapshot.viewportWidth) > 0.5 { conversationViewportWidth = snapshot.viewportWidth }
                if !editingAnswer, let initial = pendingInitialRestore, snapshot.viewportWidth > 0 {
                    pendingInitialRestore = nil
                    restoreConversation(initial)
                }
                if Int(previousOffset / 100) != Int(snapshot.offset / 100) ||
                   Int(previousHeight / 1000) != Int(snapshot.contentHeight / 1000) {
                    traceScroll("snap \(Int(snapshot.offset))/\(Int(snapshot.maxOffset)) h\(Int(snapshot.contentHeight)) v\(Int(snapshot.viewportHeight)) r\(restoringConversation ? 1 : 0) f\(followLatest ? 1 : 0)")
                }
                if snapshot.atEnd || !snapshot.canScroll { conversationReady = true }
                // Publish only threshold crossings, never per-frame offsets.
                let away = snapshot.canScroll && !snapshot.atEnd && snapshot.maxOffset - snapshot.offset > max(240, snapshot.viewportHeight * 0.75)
                if away != awayFromLatest { withAnimation(.easeOut(duration: 0.15)) { awayFromLatest = away } }
                // Layout, keyboard and programmatic offsets never turn reading
                // back into following. Only the end of a real native pan can.
                if !followLatest && conversationReady && !restoringConversation && snapshot.canScroll {
                    var location = shared.chatScrollLocations[chatBrowserScope] ?? NativeChatScrollLocation(anchor: nil, inset: 0, offset: conversationOffset)
                    if location.anchor != nil { location.inset += conversationOffset - location.offset }
                    location.offset = conversationOffset
                    location.eventStart = run["eventStart"].int
                    location.presentationStart = renderedEventStart
                    location.contentHeight = snapshot.contentHeight
                    location.viewportWidth = snapshot.viewportWidth
                    location.eventRevision = run["updatedAt"].string
                    shared.chatScrollLocations[chatBrowserScope] = location
                    visibleAnchor = location
                    rememberReadingAnchor(snapshot)
                }
                #if DEBUG
                scrollMeasurements.updateDiagnostics()
                #endif
                // Fetch cache headroom during motion, but reveal/prepend only
                // after the native pan and its deceleration have ended.
                if !followLatest && !restoringConversation && abs(previousHeight - snapshot.contentHeight) < 1,
                   snapshot.offset < previousOffset - 1,
                   userReadingGesture {
                    historyGestureAvailable = true
                }
                if conversationReady && !followLatest && snapshot.offset < snapshot.viewportHeight * 6 { prefetchEarlier() }
                if !followLatest && !restoringConversation && !earlierError && hasEarlierMessages,
                   NativeHistoryWindow.shouldPrefetch(offset: snapshot.offset, viewport: snapshot.viewportHeight, content: snapshot.contentHeight, reading: historyGestureAvailable && !followLatest, ready: conversationReady) { loadEarlier() }
            }, onInteraction: { reading in
                userReadingGesture = reading
                lastReaderInteractionAt = Date().timeIntervalSince1970
                if reading {
                    scrollMeasurements.preservedHistoryAnchor = nil
                    questionRevealTask?.cancel(); questionRevealID = nil; questionFocus = nil
                    composerHasFocus = false; composerExpanded = false
                    followLatest = false; historyGestureAvailable = false; conversationReady = true
                    cancelReadingRestore()
                    restoreID = nil; pendingAnchorRestore = nil; pendingInitialRestore = nil
                    scrollCommand = nil; restoringConversation = false
                    pendingHistoryRestore = nil; historyWindowChanged = false
                } else {
                    if !earlierError && hasEarlierMessages && historyGestureAvailable,
                       conversationOffset < max(480, composerAvailableHeight * 2.5) {
                        // A short iPad page is both top and bottom. A real pull
                        // toward older messages wins over resuming bottom follow.
                        followLatest = false
                        loadEarlier()
                    } else if scrollMeasurements.latest?.atEnd == true {
                        followLatest = true
                        shared.clearChatScrollLocation(for: chatBrowserScope)
                    } else {
                        shared.persistChatScrollLocation(for: chatBrowserScope)
                    }
                    scrollMeasurements.historyRevealPending = false
                }
            }, onApplied: { commandID, snapshot in
                if fixtureScrollID == commandID {
                    traceScroll("fixture applied \(Int(snapshot.offset))")
                    fixtureScrollID = nil; userReadingGesture = false; followLatest = false; scrollCommand = nil
                    shared.chatScrollLocations.removeValue(forKey: chatBrowserScope)
                    visibleAnchor = nil
                    if let measured = eventFrames[0], measured.contentTop <= snapshot.offset + snapshot.topInset,
                       measured.contentTop + measured.frame.height > snapshot.offset + snapshot.topInset {
                        let location = NativeChatScrollLocation(anchor: 0, inset: snapshot.offset + snapshot.topInset - measured.contentTop,
                            offset: snapshot.offset, eventStart: run["eventStart"].int, presentationStart: renderedEventStart,
                            contentHeight: snapshot.contentHeight, anchorHeight: measured.frame.height,
                            viewportWidth: snapshot.viewportWidth, eventRevision: run["updatedAt"].string)
                        shared.chatScrollLocations[chatBrowserScope] = location; visibleAnchor = location
                    }
                    return
                }
                guard restoreID == commandID else { return }
                traceScroll("applied \(commandID.uuidString.prefix(4)) at\(Int(snapshot.offset))/\(Int(snapshot.maxOffset))")
                conversationOffset = max(0, snapshot.offset)
                restoreID = nil
                if scrollCommand?.id == commandID { scrollCommand = nil }
                historyWindowChanged = false
                restoringConversation = false
                // Restoring a bookmark is never consent to follow new output.
                followLatest = false
                rememberReadingAnchor(snapshot)
                shared.persistChatScrollLocation(for: chatBrowserScope)
            }).frame(width: 1, height: 1).opacity(0))
        }.coordinateSpace(name: "conversation-scroll").scrollBounceBehavior(.always, axes: .vertical).scrollDismissesKeyboard(.interactively).accessibilityIdentifier("chat-conversation-scroll").accessibilityLabel(run["title"].string.isEmpty ? "Conversation" : run["title"].string)
            .simultaneousGesture(TapGesture().onEnded { composerHasFocus = false; composerExpanded = false })
            .onAppear {
                if let location = shared.chatScrollLocation(for: chatBrowserScope) {
                    followLatest = false
                    conversationReady = true
                    if let anchor = location.anchor { oldestVisibleEvent = max(run["eventStart"].int, location.presentationStart ?? anchor - NativeHistoryWindow.pageCount) }
                    pendingInitialRestore = location
                }
            }
            .onDisappear { saveReadingPosition(); scrollMeasurements.preservedHistoryAnchor = nil; cancelReadingRestore(); questionRevealTask?.cancel(); questionRevealTask = nil }
            .onChange(of: editingAnswer) { _, editing in
                if editing {
                    scrollMeasurements.preservedHistoryAnchor = nil
                    cancelReadingRestore(); restoreID = nil; scrollCommand = nil
                    pendingAnchorRestore = nil; pendingInitialRestore = nil; pendingHistoryRestore = nil
                    restoringConversation = false
                }
            }
            .onChange(of: store.connected) { _, connected in
                if connected && !editingAnswer && !followLatest && !userReadingGesture && questionRevealTask == nil && questionFocus == nil, let location = shared.chatScrollLocations[chatBrowserScope] { restoreConversation(location) }
            }
            .onChange(of: renderedEventStart) { _, _ in
                guard !editingAnswer, !userReadingGesture, readingRestoreTask == nil, questionRevealTask == nil else { return }
                if let reading = pendingHistoryRestore { pendingHistoryRestore = nil; restoreConversation(reading) }
                else if !followLatest, let reading = shared.chatScrollLocations[chatBrowserScope] { restoreConversation(reading) }
            }
            .task(id: shared.chatInputRequest?.token) {
                guard let target = shared.chatInputRequest, target.hostID == store.connection?.hostId, target.chatID == id else { return }
                let questions = NativeUserQuestion.read(run).filter { $0.status == "pending" }
                let question = target.questionID.isEmpty ? questions.first(where: { $0.blocking }) ?? questions.first : questions.first(where: { $0.id == target.questionID })
                if let question {
                    questionRevealTask?.cancel(); let request = UUID(); questionRevealID = request
                    questionRevealTask = Task { await revealQuestion(question, request: request, with: proxy) }
                } else if pending != .null {
                    cancelReadingRestore(); followLatest = false
                    await Task.yield(); proxy.scrollTo("chat-pending-input", anchor: .top)
                    if pending["type"].string == "question" { composerHasFocus = true }
                }
                if shared.chatInputRequest?.token == target.token { shared.chatInputRequest = nil }
            }
            .safeAreaInset(edge: .top) {
                VStack(spacing: 0) {
                    NativeUserQuestionQueue(questions: questions, chatKey: chatBrowserScope) { question in
                        questionRevealTask?.cancel(); let request = UUID(); questionRevealID = request
                        questionRevealTask = Task { await revealQuestion(question, request: request, with: proxy) }
                    }
                    if pending["type"].string == "permission" && pending["details"]["kind"].string == "folder-access" {
                        Button {
                            cancelReadingRestore(); followLatest = false; composerHasFocus = false
                            proxy.scrollTo("chat-pending-input", anchor: .top)
                        } label: {
                            Label("Review folder access", systemImage: "folder.badge.questionmark").frame(minHeight: 44)
                        }.buttonStyle(.bordered).padding(.vertical, 4)
                        .frame(maxWidth: .infinity).background(NativeTheme.background)
                    }
                }
            }
            // N11-26: compact jump-to-latest control while reading history.
            .overlay(alignment: .bottom) {
                if awayFromLatest && !followLatest {
                    Button { jumpToLatest(proxy) } label: {
                        Image(systemName: "arrow.down").font(.system(size: 15, weight: .semibold)).foregroundStyle(.primary)
                            .frame(width: 36, height: 36).background(NativeTheme.surface, in: Circle())
                            .overlay(Circle().stroke(NativeTheme.line, lineWidth: 0.5)).contentShape(Circle())
                    }.buttonStyle(.plain).padding(.bottom, 10).transition(.opacity)
                    .accessibilityLabel("Scroll to latest message").accessibilityIdentifier("chat-jump-latest")
                }
            }
        }
        if NativePadPreview.enabled {
            // The iPad shell owns the docked inset. A nested navigation host
            // can report a keyboard safe area even while it is floating.
            VStack(spacing: 0) {
                history
                conversationComposer
            }.ignoresSafeArea(.keyboard, edges: .bottom)
        } else {
            history.safeAreaInset(edge: .bottom, spacing: 0) { conversationComposer }
        }
    }

    @ViewBuilder private var conversationComposer: some View {
        if nativeRun {
            VStack {
                Text("Native Omi processing · outcomes are recorded by the worker.").font(.caption)
                if active { Button("Stop process", role: .destructive) { act("chat.cancel", [:]) } }
            }.padding().background(NativeTheme.surface)
        } else {
            composer
        }
    }
    /// Return to the newest message and resume following new output.
    private func jumpToLatest(_ proxy: ScrollViewProxy) {
        cancelReadingRestore(); restoreID = nil; pendingAnchorRestore = nil; pendingInitialRestore = nil
        restoringConversation = false; userReadingGesture = false; scrollCommand = nil
        scrollMeasurements.preservedHistoryAnchor = nil
        shared.clearChatScrollLocation(for: chatBrowserScope)
        followLatest = true; awayFromLatest = false
        withAnimation(.easeOut(duration: 0.25)) { proxy.scrollTo("chat-end", anchor: .bottom) }
    }
    private func rememberReadingAnchor(_ snapshot: NativeScrollSnapshot) {
        guard !followLatest, conversationReady, !restoringConversation else { return }
        let top = snapshot.offset + snapshot.topInset
        let pinned = scrollMeasurements.preservedHistoryAnchor
        let pinnedEntry = pinned?.anchor.flatMap { key in eventFrames[key].flatMap { $0.start == renderedEventStart ? (key: key, value: $0) : nil } }
        guard let entry = pinnedEntry ?? NativeChatEventFrame.readingEntry(in: eventFrames, start: renderedEventStart, top: top) else { return }
        let location = NativeChatScrollLocation(anchor: entry.key, inset: pinnedEntry.flatMap { _ in pinned?.inset } ?? (top - entry.value.contentTop),
            offset: max(0, snapshot.offset), eventStart: run["eventStart"].int, presentationStart: renderedEventStart,
            contentHeight: snapshot.contentHeight, anchorHeight: entry.value.frame.height,
            viewportWidth: snapshot.viewportWidth, eventRevision: run["updatedAt"].string)
        shared.chatScrollLocations[chatBrowserScope] = location; visibleAnchor = location
        #if DEBUG
        scrollMeasurements.updateDiagnostics()
        #endif
    }
    private func saveReadingPosition() {
        if followLatest { shared.clearChatScrollLocation(for: chatBrowserScope) }
        else { shared.persistChatScrollLocation(for: chatBrowserScope) }
    }
    private func cancelReadingRestore() {
        readingRestoreToken = nil
        readingRestoreTask?.cancel(); readingRestoreTask = nil
    }
    private func restoreConversation(_ location: NativeChatScrollLocation, cacheReady: Bool = false) {
        guard location.valid, !editingAnswer, !userReadingGesture, readingRestoreTask == nil || cacheReady else { return }
        // Leave an offline bookmark deferred rather than starting a restoration
        // that has no loaded anchor and can never acknowledge its command.
        if let anchor = location.anchor, anchor < run["eventStart"].int, !store.connected { return }
        let transaction = UUID()
        restoreID = transaction
        restoringConversation = true
        pendingAnchorRestore = nil
        followLatest = false
        if let anchor = location.anchor, anchor < run["eventStart"].int {
            guard store.connected else { return } // Keep the bookmark for reconnect.
            readingRestoreToken = transaction
            readingRestoreTask = Task { @MainActor in
                defer { if readingRestoreToken == transaction {
                    readingRestoreTask = nil; readingRestoreToken = nil
                    if restoreID == transaction { restoreID = nil; restoringConversation = false }
                } }
                do {
                    while run["eventStart"].int > anchor {
                        try Task.checkCancellation()
                        let before = run["eventStart"].int
                        let page = try await store.readChat(["id": .string(id), "beforeEvent": .number(Double(before))])
                        try Task.checkCancellation()
                        guard readingRestoreToken == transaction, page["eventStart"].int < before else { return }
                        store.mergeChat(page)
                    }
                    oldestVisibleEvent = max(run["eventStart"].int, location.presentationStart ?? anchor - NativeHistoryWindow.pageCount)
                    await Task.yield()
                    guard !Task.isCancelled, readingRestoreToken == transaction else { return }
                    restoreConversation(location, cacheReady: true)
                } catch is CancellationError { } catch { store.error = error.localizedDescription }
            }
            return
        }
        traceScroll("start \(transaction.uuidString.prefix(4)) anchor\(location.anchor ?? -1) inset\(Int(location.inset)) raw\(Int(location.offset)) from\(location.eventStart ?? -999) to\(run["eventStart"].int) minH\(Int(location.contentHeight))")
        let sameLayout = location.restoresAbsoluteOffset(loadedStart: run["eventStart"].int, presentedStart: renderedEventStart,
            revision: run["updatedAt"].string, width: conversationViewportWidth, changedWindow: historyWindowChanged)
        if location.anchor.map({ $0 >= renderedEventStart }) == true && sameLayout {
            scrollCommand = NativeScrollCommand(id: transaction, y: location.offset, minimumContentHeight: location.contentHeight)
            traceScroll("raw restore \(Int(location.offset)) minH\(Int(location.contentHeight))")
        } else if let anchor = location.anchor, anchor >= run["eventStart"].int, anchor < run["eventStart"].int + run["events"].array.count {
            if let measured = eventFrames[anchor], measured.start == renderedEventStart, measured.frame.height > 0 {
                scrollCommand = NativeScrollCommand(id: transaction, y: measured.contentTop + location.inset - (scrollMeasurements.viewport.snapshot?.topInset ?? 0),
                    minimumContentHeight: sameLayout ? location.contentHeight : 0)
                traceScroll("known frame y\(Int(measured.frame.minY))")
            } else {
                // This bounded VStack eagerly lays out every presented row. Wait
                // for its content frame; a second SwiftUI scrollTo can complete
                // after the native correction and overwrite the restored inset.
                pendingAnchorRestore = location
            }
        } else {
            pendingAnchorRestore = nil
            scrollCommand = NativeScrollCommand(id: transaction, y: location.offset, minimumContentHeight: location.contentHeight)
        }
    }
    private func traceScroll(_ value: String) {
        #if DEBUG
        guard ProcessInfo.processInfo.arguments.contains("--show-scroll-fixture-controls") else { return }
        guard scrollTrace.last != value else { return }
        scrollTrace.append(value)
        if scrollTrace.count > 12 { scrollTrace.removeFirst(scrollTrace.count - 12) }
        #endif
    }
    private func prependFixtureHistory() {
        #if DEBUG
        guard ProcessInfo.processInfo.arguments.contains("--synthetic-long-chat"), var existing = store.chats[id]?.object else { return }
        let before = existing["eventStart"]?.int ?? 0
        pendingHistoryRestore = shared.chatScrollLocations[chatBrowserScope]
        let paragraph = (0..<12).map { "Earlier fixture line \($0)." }.joined(separator: "\n")
        existing["eventStart"] = .number(Double(before - 1))
        existing["events"] = .array([.object(["role": .string("assistant"), "text": .string(paragraph), "at": .string("2026-10-05T19:00:00Z")])] + (existing["events"]?.array ?? []))
        store.chats[id] = .object(existing)
        #endif
    }
    private var lifecycleEnabled: Bool {
        store.connected && store.stateValue("capabilities").array.contains(.string("chat.lifecycle.v1")) && run != .null
    }
    private func archiveChat() async {
        do { try await store.archiveChat(id, archived: !run["archived"].bool) }
        catch { store.error = error.localizedDescription }
    }
    private func deleteChat() async {
        do { try await store.deleteChat(id); dismiss() }
        catch { store.error = error.localizedDescription }
    }
    private func submitReply() {
        guard !cannotSend else { return }
        if pending["type"].string == "question" && !inlinePendingQuestion { if attachments.isEmpty { answer(text) } else { attachmentSendMode = "answer"; confirmAttachmentSend = true } } else { send("queue") }
    }
    private var replyPlaceholder: String {
        pending["type"].string == "question" && !inlinePendingQuestion ? "Add your feedback…" : active ? "Add an update while this runs…" : "Continue this conversation…"
    }
    private var replyField: some View {
        NativeGrowingReplyEditor(text: textBinding, placeholder: replyPlaceholder, isFocused: composerHasFocus,
            maximumHeight: composerCardHeightLimit - composerEditorChromeHeight, focusChanged: { composerHasFocus = $0 },
            windowHeightChanged: { composerWindowHeight = $0 },
            selection: Binding(get: { replyDraft.selection }, set: { replyDraft.selection = $0 }),
            attachLargeText: { addAttachment(Data($0.utf8), name: "Pasted text.txt", mediaType: "text/plain") },
            pasteAttachments: attachmentsEnabled ? pasteAttachment : nil)
            .id(replyDraft.key)
    }
    private var hasDraftAttachments: Bool { !attachments.isEmpty || !missingAttachments.isEmpty }
    private var composerCardHeightLimit: CGFloat { min(composerWindowHeight * 0.5, max(120, composerAvailableHeight * 0.5)) }
    private var composerEditorChromeHeight: CGFloat {
        24 + composerActionsHeight + 8 + (!attachments.isEmpty ? 72 : 0) + (uploadProgress != nil ? 72 : 0)
    }
    private var composer: some View {
        NativeReplyComposer(draft: replyDraft) {
            composerContent
        }
            .animation(NativePhonePreview.enabled && !reduceMotion ? .easeInOut(duration: 0.24) : nil, value: composerExpanded)
    }
    private var showsComposerActions: Bool { !NativePhonePreview.enabled || composerExpanded }
    private var composerBottomPadding: CGFloat {
        if UIDevice.current.userInterfaceIdiom == .pad { return 16 }
        return NativePhonePreview.enabled && !composerHasFocus ? -10 : 0
    }
    @ViewBuilder private var composerAttachmentSection: some View {
        composerAttachmentContent
    }
    private var composerAttachmentContent: some View {
        VStack(alignment: .leading, spacing: 8) {
                    ScrollView(.horizontal) { HStack(spacing: 8) { ForEach(attachments) { item in
                        HStack(spacing: 5) {
                            Button { previewAttachment = item } label: { if let image = item.image { Image(uiImage: image).resizable().scaledToFill().frame(width: 44, height: 44).clipShape(RoundedRectangle(cornerRadius: 6)) } else { Label(item.name, systemImage: "doc").lineLimit(1) } }.accessibilityLabel("Preview " + item.name)
                            Button { removeAttachment(item.id) } label: { Image(systemName: "xmark.circle.fill") }.accessibilityLabel("Remove " + item.name).disabled(busy)
                        }.padding(5).background(NativeTheme.control, in: RoundedRectangle(cornerRadius: 8))
                    } } }.scrollIndicators(.hidden).frame(height: 64).clipped().contentShape(Rectangle())
        }
    }
    private func modeLink(_ title: String, mode: String, identifier: String) -> some View {
        Button { selectConversationMode(mode) } label: {
            Text(title).foregroundStyle(selectedChild == mode ? NativeTheme.accent : .secondary).fixedSize()
        }.accessibilityIdentifier(identifier).accessibilityAddTraits(selectedChild == mode ? .isSelected : [])
    }
    private func selectConversationMode(_ mode: String) {
        if !liveActivity.isEmpty { handledLiveActivity = liveActivity }
        composerHasFocus = false
        selectedChild = mode
        shared.selectChatChild(mode, for: chatBrowserScope)
    }
    private var composerStatus: some View {
            HStack(spacing: 8) {
                ConnectionStatus().accessibilityIdentifier("chat-composer-connection-status")
                if !NativePhonePreview.enabled && store.stateValue("capabilities").array.contains(.string("browser.live.v1")) {
                    modeLink("Chat", mode: "chat", identifier: "chat-mode-conversation")
                    Text("|").foregroundStyle(NativeTheme.muted)
                    modeLink("Live browser", mode: "live", identifier: "chat-live-browser")
                }
            }.contentShape(Rectangle()).nativeAdjacentTabSwipe().font(.caption).buttonStyle(.plain)
    }
    private var composerContent: some View {
        VStack(spacing: 8) {
            composerStatus
            // Error actions stay outside the editor/attachment scrolling surface,
            // including the collapsed composer and when the keyboard is visible.
            if !missingAttachments.isEmpty {
                NativeAttachmentIssue(count: missingAttachments.count, busy: busy, remove: removeMissingAttachments)
            } else if !attachmentFailure.isEmpty {
                HStack(spacing: 8) {
                    Label("Attachment not sent", systemImage: "exclamationmark.triangle").font(.caption).foregroundStyle(.orange)
                    Spacer(minLength: 0)
                    Button("Details") { store.error = attachmentFailure }.font(.caption)
                    Button("Remove") { for item in attachments { removeAttachment(item.id) }; attachmentFailure = "" }.font(.caption).frame(minHeight: 44)
                    Button("Retry") { confirmAttachmentSend = true }.font(.caption).frame(minHeight: 44).disabled(!store.connected)
                }.disabled(busy).accessibilityIdentifier("attachment-upload-error")
            }
            ForEach(run["queuedMessages"].array, id: \.self) { message in
                HStack { Text(message["prompt"].string).lineLimit(1).font(.caption); Spacer(); if run["status"].string == "running" && run["chatControls"]["steering"].bool && (!message["hasAttachments"].bool || message["canSteer"].bool) { Button("Steer now") { act("chat.steer-queued", ["messageId":message["id"]]) }.font(.caption) }; if store.stateValue("capabilities").array.contains(.string("chat.queue-edit.v1")) { Button("Edit") { queuedEdit = message; showQueuedEdit = true }.font(.caption) }; Button("Remove") { act("chat.remove-queued", ["messageId":message["id"]]) }.font(.caption) }
            }
            VStack(alignment: .leading, spacing: 8) {
            if let uploadProgress {
                VStack(alignment: .leading, spacing: 4) {
                    Text(uploadProgress.label).font(.caption.weight(.semibold))
                    ProgressView(value: uploadProgress.fraction).tint(NativeTheme.accent)
                    Text("You can switch apps; keep Proteus open if this takes longer than a moment.").font(.caption2).foregroundStyle(NativeTheme.muted)
                }.padding(.horizontal, 12).padding(.vertical, 8).accessibilityElement(children: .combine).accessibilityIdentifier("chat-attachment-upload-progress")
            }
                if showsComposerActions && !attachments.isEmpty { composerAttachmentSection }
                if showsComposerActions && !workspaceReferences.isEmpty { NativeReferenceDraft(items: $workspaceReferences).padding(.horizontal, 12) }
                if composerExpanded || !NativePhonePreview.enabled { replyField } else {
                    HStack(spacing: 0) {
                        Button { composerExpanded = true; composerHasFocus = true } label: {
                            Text(text.isEmpty ? replyPlaceholder : text.replacingOccurrences(of: "\n", with: " ")).lineLimit(1).truncationMode(.tail).font(.subheadline).foregroundStyle(text.isEmpty ? .secondary : .primary).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).padding(.horizontal, 10)
                        }.buttonStyle(.plain).accessibilityLabel("Expand message composer").accessibilityValue(text).accessibilityHint(attachments.isEmpty && missingAttachments.isEmpty ? "" : "Includes attachments. Expand to review them.").accessibilityIdentifier("composer-preview").nativeAdjacentTabSwipe()
                        if NativePhonePreview.enabled && ["running", "awaiting_input"].contains(run["status"].string) { stopButton }
                    }
                }
                if showsComposerActions {
                HStack(spacing: 8) {
                    if attachmentsEnabled || NativeDesignPreview.enabled || store.stateValue("capabilities").array.contains(.string("chat.file-references.v1")) {
                        NativeStableMenu(key: "\(attachmentsEnabled)|\(store.stateValue("capabilities").array.contains(.string("chat.file-references.v1")))|\(store.connection?.hostId ?? "")") {
                            if store.stateValue("capabilities").array.contains(.string("chat.file-references.v1")) {
                                Button("Paste workspace reference", systemImage: "doc.on.clipboard") {
                                    let owner = store.connection?.hostId
                                    workspaceReferences = NativeReferenceClipboard.entries(for: owner)
                                    workspaceReferenceOwner = owner
                                    if workspaceReferences.isEmpty { store.error = "Copy a file or folder in Workspace Files on this chat’s computer first." }
                                }
                            }
                            if !attachmentsEnabled { Text(NativeDesignPreview.isolated ? "Attachments are unavailable in this rehearsal." : "Attachments are unavailable for this provider.") }
                            Group {
                            Button("Paste image or file", systemImage: "doc.on.clipboard") { pasteAttachment() }
                            Button("Choose files", systemImage: "folder") { composerHasFocus = false; filePicker = true }
                            Button("Choose photos", systemImage: "photo") { composerHasFocus = false; photoPicker = true }
                            }.disabled(!attachmentsEnabled)
                        } label: { Image(systemName: "plus").frame(width: 44, height: 44) }
                            .accessibilityLabel("Attach files")
                            .accessibilityIdentifier("chat-attach")
                            .disabled(busy)
                    }
                    if !["", "rehearsal", "local-process"].contains(run["schedule"]["provider"].string) { ComposerModelPicker(model: $model, effort: $effort, contextTier: $contextTier, serviceTier: $serviceTier, provider: run["schedule"]["provider"].string).frame(maxWidth: .infinity, alignment: .leading) } else { Spacer(minLength: 0) }
                    if active && run["chatControls"]["steering"].bool {
                        Button { send("steer") } label: { Image(systemName: "arrow.triangle.branch").frame(width: 44, height: 44).background(NativeTheme.accent.opacity(0.1), in: Circle()) }.buttonStyle(.plain).accessibilityLabel("Steer current turn").disabled(cannotSend || run["status"].string != "running" || !canSteerAttachments).accessibilityIdentifier("steer-message")
                    }
                    Button { submitReply() } label: {
                        Image(systemName: "arrow.up").font(.system(size: 23, weight: .semibold)).frame(width: 44, height: 44)
                            .background(cannotSend ? NativeTheme.control : NativeTheme.accent, in: Circle())
                            .overlay(alignment: .bottomTrailing) { if active && pending["type"].string != "question" { Image(systemName: "clock").font(.system(size: 12)).background(NativeTheme.accent, in: Circle()) } }
                            .contentShape(Rectangle())
                    }.buttonStyle(.plain).foregroundStyle(cannotSend ? NativeTheme.muted : Color(red: 0.08, green: 0.16, blue: 0.07))
                        .disabled(cannotSend || (!attachments.isEmpty && !attachmentsEnabled)).accessibilityLabel(pending["type"].string == "question" && !inlinePendingQuestion ? "Send feedback" : active ? "Queue message" : "Send message").accessibilityIdentifier("send-message")
                    if ["running", "awaiting_input"].contains(run["status"].string) {
                        stopButton
                    }
                }.font(.subheadline)
                    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { composerActionsHeight = $0 }
                }
            }.padding(NativePhonePreview.enabled && !composerExpanded ? 4 : 12).background {
                RoundedRectangle(cornerRadius: 16).fill(NativeTheme.input)
                    .onTapGesture { composerExpanded = true; composerHasFocus = true }
            }
                .accessibilityElement(children: .contain).accessibilityIdentifier("reply-composer-card")

        }.padding(.horizontal).padding(.vertical, 4).padding(.bottom, composerBottomPadding).background((NativePhonePreview.enabled ? NativeTheme.rail : NativePalette.shared.color("composer")).ignoresSafeArea(edges: .bottom))
            .accessibilityElement(children: .contain).accessibilityIdentifier("chat-composer-footer")
    }
    private var stopButton: some View {
        Button(role: .destructive) { act("chat.cancel", [:]) } label: {
            Image(systemName: "stop.fill").font(.system(size: 14)).frame(width: 44, height: 44).contentShape(Circle()).background(Color.red.opacity(0.12), in: Circle()).overlay(Circle().stroke(Color.red.opacity(0.4), lineWidth: 1))
        }.buttonStyle(.plain).disabled(busy || !store.connected).accessibilityLabel("Stop current turn").accessibilityIdentifier("stop-turn")
    }
    private var cannotSend: Bool { busy || !store.connected || !missingAttachments.isEmpty || (!nativeDraftHasText(text) && attachments.isEmpty && workspaceReferences.isEmpty) }
    private func send(_ mode: String) {
        guard replyDraft.sharedText.conflict == .null else { store.error = "Choose which draft to use before sending. Both versions are retained."; return }
        guard missingAttachments.isEmpty else { store.error = "Remove or reattach the missing files before sending."; return }
        if !workspaceReferences.isEmpty && mode == "steer" { store.error = "Queue this message to share workspace references."; return }
        if !attachments.isEmpty || !workspaceReferences.isEmpty {
            guard mode != "steer" || (run["status"].string == "running" && canSteerAttachments) else { store.error = "This computer cannot steer with these attachment types. Queue this message instead."; return }
            attachmentSendMode = mode; confirmAttachmentSend = true; return
        }
        var values: [String: JSON] = ["prompt": .string(text), "mode": .string(mode), "messageId": .string(UUID().uuidString)]
        if mode == "queue" && run["schedule"]["provider"].string != "rehearsal" {
            values["modelOptions"] = .object(["model": .string(model), "reasoningEffort": .string(effort), "contextTier": .string(contextTier), "serviceTier": .string(serviceTier)])
        }
        act("chat.send", values)
    }
    private func sendReferences() {
        guard !workspaceReferences.isEmpty, workspaceReferenceOwner == store.connection?.hostId else { store.error = "Copy the references again from this chat’s computer."; return }
        let values: [String: JSON] = ["prompt": .string(text), "mode": .string("queue"), "messageId": .string(UUID().uuidString), "fileReferences": .array(workspaceReferences)]
        act("chat.send", values)
    }
    private func sendAttachments() async {
        guard attachmentsEnabled, !busy, store.connected, missingAttachments.isEmpty else { return }
        let key = attachmentScope, recordKey = attachmentDraftKey, textKey = composerDraftKey
        let selectedFiles = attachments
        guard !selectedFiles.isEmpty else { return }
        busy = true
        attachmentFailure = ""
        // N11-33: show progress, keep the connection and process alive if the user switches apps
        // or locks the phone, and release both when the submission settles.
        let release = store.holdConnection(), work = NativeBackgroundWork.begin("Send Proteus attachments")
        uploadProgress = NativeUploadProgress(total: max(1, selectedFiles.reduce(0) { $0 + $1.bytes.count }), files: selectedFiles.count)
        defer { busy = false; uploadProgress = nil; release(); NativeBackgroundWork.end(work) }
        let mode = attachmentSendMode
        let submittedReferences = mode == "answer" ? [] : workspaceReferences
        guard submittedReferences.isEmpty || workspaceReferenceOwner == store.connection?.hostId else { store.error = "Copy the references again from this chat’s computer."; return }
        guard mode != "steer" || (run["status"].string == "running" && canSteerAttachments) else { store.error = "The active turn or supported attachment types changed. Review the message again."; return }
        let fileIDs = Set(selectedFiles.map(\.id))
        let pendingSubmission = store.attachmentSubmissionID(draftKey: recordKey, fileIDs: fileIDs)
        var messageID = pendingSubmission ?? UUID().uuidString
        let submittedPrompt = text
        let providerID = run["schedule"]["provider"].string
        let hostID = store.connection?.hostId
        let turnID = run["turns"].array.last?["id"] ?? .null
        let questionID = pending["id"]
        let questionSignature = JSON.array([questionID, .string(submittedPrompt), .string(providerID), .array(selectedFiles.map { .string($0.id) })])
        func finishAcceptedSend(clearText: Bool = true) {
            shared.draftAttachments[key]?.removeAll { fileIDs.contains($0.id) }
            store.removeSubmittedAttachments(draftKey: recordKey, fileIDs: fileIDs)
            questionAttachmentSubmission = .null
            if !submittedReferences.isEmpty { workspaceReferences.removeAll { submittedReferences.contains($0) } }
            if clearText && composerDraftKey == textKey && text == submittedPrompt { text = ""; composerHasFocus = false }
            followLatest = true
        }
        func submit(_ method: String, _ values: [String: JSON]) async throws {
            do { _ = try await store.request(method, values) }
            catch {
                guard await store.ownerAcceptedAttachmentSubmission(chatID: id, messageID: messageID) else { throw error }
            }
        }
        func verifySteering() async throws {
            guard store.connected, store.connection?.hostId == hostID else { throw RemoteError(message: "The destination changed. Review the files again.") }
            guard mode == "steer" else { return }
            let fresh = try await store.readChat(["id": .string(id)])
            guard store.connection?.hostId == hostID, fresh["status"].string == "running", fresh["schedule"]["provider"].string == providerID,
                  fresh["turns"].array.last?["id"] == turnID, fresh["chatControls"]["steering"].bool,
                  selectedFiles.allSatisfy({ fresh["chatControls"]["steeringMediaTypes"].array.contains(.string($0.mediaType)) })
            else { throw RemoteError(message: "The active turn or supported attachment types changed. Review the message again.") }
        }
        do {
            if let priorID = pendingSubmission,
               let state = try await store.ownerAttachmentDeliveryState(chatID: id, messageID: priorID) {
                switch state {
                case "queued", "delivered", "steered":
                    finishAcceptedSend(clearText: false)
                    return
                case "failed", "removed":
                    messageID = UUID().uuidString
                default:
                    throw RemoteError(message: "Check the earlier message in this chat before sending these files again.")
                }
            }
            try await verifySteering()
            if mode == "answer", questionAttachmentSubmission["signature"] == questionSignature,
               questionAttachmentSubmission["payload"]["messageId"].string == messageID {
                try await submit("chat.reply", questionAttachmentSubmission["payload"].object)
                finishAcceptedSend()
                await store.openChat(id)
                return
            }
            var attachmentIDs: [JSON] = []
            var attachmentClaims: [JSON] = []
            for (fileIndex, item) in selectedFiles.enumerated() {
                uploadProgress?.file = fileIndex + 1
                let digest = SHA256.hash(data: item.bytes).map { String(format: "%02x", $0) }.joined()
                let started = try await store.request("chat.attachments.begin", ["id": .string(id), "messageId": .string(messageID), "providerId": .string(providerID), "name": .string(item.name), "mediaType": .string(item.mediaType), "size": .number(Double(item.bytes.count)), "sha256": .string(digest)].merging(item.fileDates) { current, _ in current })
                let uploadID = started["uploadId"].string
                let chunkSize = max(1, min(started["chunkSize"].int, 256 * 1024))
                guard !uploadID.isEmpty else { throw RemoteError(message: "\(store.displayName) did not create an attachment upload.") }
                for (index, offset) in stride(from: 0, to: item.bytes.count, by: chunkSize).enumerated() {
                    let end = min(offset + chunkSize, item.bytes.count)
                    let chunk = item.bytes.subdata(in: offset..<end)
                    _ = try await store.request("chat.attachments.chunk", ["uploadId": .string(uploadID), "index": .number(Double(index)), "dataBase64": .string(chunk.base64EncodedString())])
                    uploadProgress?.sent += chunk.count
                }
                let finished = try await store.request("chat.attachments.finish", ["uploadId": .string(uploadID)])
                guard !finished["attachmentId"].string.isEmpty else { throw RemoteError(message: "\(store.displayName) did not confirm the attachment.") }
                attachmentIDs.append(finished["attachmentId"])
                attachmentClaims.append(.object(["attachmentId": finished["attachmentId"], "name": .string(item.name), "mediaType": .string(item.mediaType), "size": .number(Double(item.bytes.count)), "sha256": .string(digest)].merging(item.fileDates) { current, _ in current }))
            }
            uploadProgress?.stage = "Sending message…"
            let consent = try await store.request("chat.attachments.authorize", ["id": .string(id), "providerId": .string(providerID), "messageId": .string(messageID), "attachments": .array(attachmentClaims)])
            guard !consent["consentId"].string.isEmpty, consent["providerId"].string == providerID else { throw RemoteError(message: "\(store.displayName) did not confirm the exact attachment destination.") }
            try await verifySteering()
            var values: [String: JSON] = ["id": .string(id), "prompt": .string(submittedPrompt), "mode": .string(mode), "messageId": .string(messageID), "providerId": .string(providerID), "attachments": .array(attachmentIDs), "consentId": consent["consentId"]]
            if mode == "queue" && run["schedule"]["provider"].string != "rehearsal" {
                values["modelOptions"] = .object(["model": .string(model), "reasoningEffort": .string(effort), "contextTier": .string(contextTier), "serviceTier": .string(serviceTier)])
            }
            if !submittedReferences.isEmpty { values["fileReferences"] = .array(submittedReferences) }
            if mode == "answer" {
                values.removeValue(forKey: "prompt"); values.removeValue(forKey: "mode")
                values["answer"] = .string(submittedPrompt); values["requestId"] = questionID
                questionAttachmentSubmission = .object(["signature": questionSignature, "payload": .object(values)])
            }
            store.trackAttachmentSubmission(draftKey: recordKey, fileIDs: fileIDs, messageID: messageID)
            try await submit(mode == "answer" ? "chat.reply" : "chat.send", values)
            finishAcceptedSend()
            await store.openChat(id)
        } catch { attachmentFailure = "Couldn’t confirm attachment delivery: " + error.localizedDescription }
    }
    @discardableResult private func addAttachment(_ data: Data, name: String, mediaType: String, createdAt: String? = nil, modifiedAt: String? = nil) -> Bool {
        guard !busy else { return false }
        guard attachmentsEnabled else { store.error = "\(store.displayName) has not enabled approved attachments for this provider yet."; return false }
        if let reason = NativeAttachmentBudget.rejection(existingCount: attachments.count, existingBytes: attachments.reduce(0) { $0 + $1.bytes.count }, incomingBytes: data.count) { store.error = reason; return false }
        let item = NativeDraftAttachment(id: UUID().uuidString, name: String(name.prefix(120)), mediaType: mediaType, bytes: data, createdAt: createdAt, modifiedAt: modifiedAt)
        shared.draftAttachments[attachmentScope] = attachments + [item]
        appendAttachmentRecord(store: store, draftKey: attachmentDraftKey, item: item)
        return true
    }
    private func removeAttachment(_ attachmentID: String) {
        guard !busy else { return }
        shared.draftAttachments[attachmentScope]?.removeAll { $0.id == attachmentID }
        removeAttachmentRecord(store: store, draftKey: attachmentDraftKey, id: attachmentID)
        if attachments.isEmpty { attachmentFailure = "" }
    }
    private func removeMissingAttachments() {
        guard !busy else { return }
        let kept = Set(attachments.map(\.id))
        let records = attachmentRecords(store: store, draftKey: attachmentDraftKey).filter { kept.contains($0["id"].string) }
        store.setDraft(attachmentDraftKey, records.isEmpty ? .null : .array(records))
    }
    private func importPhotos(_ items: [PHPickerResult]) async {
        for item in items {
            do {
                let data = try await selectedPhotoData(item.itemProvider)
                guard let image = UIImage(data: data), let png = image.pngData() else { throw RemoteError(message: "The photo could not be read.") }
                if !addAttachment(png, name: "Photo-\(Date().formatted(.iso8601.year().month().day())).png", mediaType: "image/png") { break }
            } catch { store.error = error.localizedDescription; break }
        }
    }
    @discardableResult private func importFile(_ url: URL) -> Bool {
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        let suffix = url.pathExtension.lowercased()
        let types = ["png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp", "heic": "image/heic", "heif": "image/heif", "pdf": "application/pdf", "txt": "text/plain"]
        let mediaType = types[suffix] ?? "application/octet-stream"
        do {
            let values = try url.resourceValues(forKeys: [.fileSizeKey, .creationDateKey, .contentModificationDateKey])
            let data = try NativeAttachmentBudget.mappedCopy(of: url)
            return addAttachment(data, name: url.lastPathComponent, mediaType: mediaType, createdAt: values.creationDate.map { ISO8601DateFormatter().string(from: $0) }, modifiedAt: values.contentModificationDate.map { ISO8601DateFormatter().string(from: $0) })
        } catch { store.error = error.localizedDescription; return false }
    }
    private func pasteAttachment() {
        pasteAttachment(UIPasteboard.general.itemProviders)
    }
    private func pasteAttachment(_ providers: [NSItemProvider]) {
        NativeAttachmentPaste.load(providers: providers) { result in
            switch result {
            case .success(.file(let url)): _ = importFile(url)
            case .success(.image(let data)): _ = addAttachment(data, name: "Pasted image.png", mediaType: "image/png")
            case .failure(let error): store.error = error.localizedDescription
            }
        }
    }
    private func revealQuestion(_ question: NativeUserQuestion, request: UUID, with proxy: ScrollViewProxy) async {
        defer { if questionRevealID == request { questionRevealTask = nil } }
        scrollMeasurements.preservedHistoryAnchor = nil
        cancelReadingRestore(); restoreID = nil; scrollCommand = nil; questionFocus = nil
        followLatest = false; pendingHistoryRestore = nil; pendingInitialRestore = nil; pendingAnchorRestore = nil; restoringConversation = false
        do {
            var target = question
            // Blocking requests can predate the loaded page and have no index yet.
            // Find their recorded question instead of silently ignoring the tap.
            while target.eventIndex < 0 || run["eventStart"].int > target.eventIndex {
                try Task.checkCancellation()
                let before = run["eventStart"].int
                guard before > 0 else { break }
                let value = try await store.readChat(["id": .string(id), "beforeEvent": .number(Double(before))])
                try Task.checkCancellation()
                guard questionRevealID == request else { return }
                guard value["eventStart"].int < before else { throw RemoteError(message: "Earlier messages are unavailable.") }
                store.mergeChat(value)
                target = NativeUserQuestion.read(run).first(where: { $0.id == question.id }) ?? target
            }
            guard target.eventIndex >= 0 else { proxy.scrollTo("chat-pending-input", anchor: .top); composerHasFocus = true; return }
            oldestVisibleEvent = max(run["eventStart"].int, target.eventIndex - 4)
            // Wait for the new history window and the collapsed queue inset to
            // lay out before asking SwiftUI to find the nested question anchor.
            try await Task.sleep(for: .milliseconds(100))
            try Task.checkCancellation()
            guard questionRevealID == request else { return }
            proxy.scrollTo(target.eventIndex, anchor: .top)
            await Task.yield()
            proxy.scrollTo("user-question-" + question.id, anchor: .top)
            questionFocus = (question.id, request)
            // Keyboard and Markdown measurement can change the target geometry
            // after the initial jump. Reapply once without restoring an old anchor.
            try await Task.sleep(for: .milliseconds(180))
            try Task.checkCancellation()
            guard questionRevealID == request else { return }
            proxy.scrollTo("user-question-" + question.id, anchor: .top)
        } catch is CancellationError { } catch { store.error = error.localizedDescription }
    }
    private func answer(_ value: String) { act("chat.reply", ["answer": .string(value), "requestId": pending["id"]]) }
    private func act(_ method: String, _ values: [String: JSON]) {
        guard !busy else { return }
        busy = true
        let submitted = text, draftKey = composerDraftKey
        let sendsText = method == "chat.send" || method == "chat.reply" && pending["type"].string == "question"
        Task { defer { busy = false }; do {
            var args = values; args["id"] = .string(id)
            if method == "chat.recover" { _ = try await store.recoverChat(run, action: values["action"]?.string ?? "", expectedFailureEventAt: values["expectedFailureEventAt"] ?? .null) }
            else { _ = try await store.request(method, args) }
            if method == "chat.send", let references = values["fileReferences"] { workspaceReferences.removeAll { references.array.contains($0) } }
            if sendsText, store.draft(draftKey).string == submitted { store.setDraft(draftKey, .null); if composerDraftKey == draftKey && text == submitted { text = ""; composerHasFocus = false; followLatest = true } }
            await store.openChat(id)
        } catch { store.error = error.localizedDescription } }
    }
    private func prefetchEarlier() {
        let first = run["eventStart"].int
        guard store.connected, first > 0, failedHistoryPrefetch != first, renderedEventStart - first < 72, !prefetchingEarlier, !loadingEarlier else { return }
        prefetchingEarlier = true
        Task {
            do {
                let value = try await store.readChat(["id": .string(id), "beforeEvent": .number(Double(first))])
                store.mergeChat(value) // Preserve the presentation window; only fill its cache headroom.
                prefetchingEarlier = false
                if historyGestureAvailable && conversationOffset < max(480, composerAvailableHeight * 2.5) { loadEarlier() }
            } catch { prefetchingEarlier = false; failedHistoryPrefetch = first /* On-demand loading owns the visible retry/error state. */ }
        }
    }
    private func loadEarlier() {
        if userReadingGesture { scrollMeasurements.historyRevealPending = true; return }
        guard !editingAnswer, !loadingEarlier, pendingHistoryRestore == nil, !restoringConversation, hasEarlierMessages else { return }
        if prefetchingEarlier && renderedEventStart == run["eventStart"].int { return }
        historyGestureAvailable = false
        let loadedFirst = run["eventStart"].int
        let oldFirst = renderedEventStart
        guard oldFirst > loadedFirst || store.connected else { return }
        // Keep the formerly first activity group as a stable row. Absorbing it
        // into a newly revealed group would remove the reader's anchor entirely.
        historyGroupBoundaries.insert(oldFirst)
        loadingEarlier = true; earlierError = false
        let keepBottom = followLatest
        let offset = run["eventCount"].int - oldFirst
        // Freeze the current geometry before inserting anything. Otherwise a new
        // top snapshot can overwrite the bookmark before onChange starts restore.
        if let snapshot = scrollMeasurements.viewport.snapshot { rememberReadingAnchor(snapshot) }
        var reading = shared.chatScrollLocations[chatBrowserScope] ?? NativeChatScrollLocation(anchor: oldFirst, inset: 0, offset: conversationOffset)
        if reading.anchor == nil { reading.anchor = oldFirst }
        if !keepBottom { scrollMeasurements.preservedHistoryAnchor = reading; shared.chatScrollLocations[chatBrowserScope] = reading; pendingHistoryRestore = reading; historyWindowChanged = true; restoringConversation = true }
        if oldFirst > loadedFirst {
            oldestVisibleEvent = loadedFirst + NativeHistoryWindow.start(events: run["events"].array, before: oldFirst - loadedFirst, preparingOlder: true)
            loadingEarlier = false
            return
        }
        let interactionAtRequest = lastReaderInteractionAt
        Task { defer { loadingEarlier = false }
            do { let value = try await store.readChat(["id": .string(id), "offset": .number(Double(offset)), "beforeEvent": .number(Double(oldFirst))]);
                if editingAnswer || userReadingGesture || lastReaderInteractionAt != interactionAtRequest {
                    // A response may finish after another pan. Cache it without
                    // moving the new viewport back to the request's old bookmark.
                    scrollMeasurements.preservedHistoryAnchor = nil; pendingHistoryRestore = nil; historyWindowChanged = false; restoringConversation = false
                    scrollMeasurements.historyRevealPending = true
                    store.mergeChat(value)
                } else {
                    oldestVisibleEvent = value["eventStart"].int + NativeHistoryWindow.start(events: value["events"].array, preparingOlder: true)
                    store.mergeChat(value)
                } }
            catch { scrollMeasurements.preservedHistoryAnchor = nil; pendingHistoryRestore = nil; historyWindowChanged = false; restoringConversation = false; earlierError = true; store.error = error.localizedDescription }
        }
    }
    private func openDocument(_ source: String) {
        if let url = URL(string: source), ["http", "https"].contains(url.scheme ?? ""), ["localhost", "127.0.0.1", "::1"].contains(url.host ?? "") {
            Task {
                guard !Task.isCancelled else { return }
                await shared.refreshPreviews(scope: resourceScope, remote: store, chatID: id)
                if let preview = shared.documents(in: resourceScope).first(where: { $0.previewSource == source }), SharedAppStore.isOrganizationalScope(resourceScope), !shared.tabs(in: resourceScope).contains(where: { ($0.contentTabId ?? $0.id) == preview.previewTabID }) {
                    let parts = resourceScope.split(separator: ":", maxSplits: 2).map(String.init)
                    if parts.count == 3 {
                        shared.queueContentOperations([.object(["action": .string("open"), "tab": .object(["id": .string(UUID().uuidString), "type": .string("browser"), "title": .string(preview.title), "url": .string(source), "associationChatId": .string(id)])])], scope: resourceScope, remote: store, kind: parts[0], id: parts[2])
                        await shared.refreshContentTabs(scope: resourceScope, remote: store, kind: parts[0], id: parts[2])
                        await shared.reloadPreview(preview.id, scope: resourceScope, remote: store, chatID: id)
                    }
                }
                if let preview = shared.documents(in: resourceScope).first(where: { $0.previewSource == source }), let selectResource { selectResource("document:" + preview.id, resourceScope) }
                else { store.error = "Enable View chat documents on \(store.displayName) and keep the design server running to open this preview." }
            }
            return
        }
        requestDocument(source: source)
    }
    private func requestDocument(source: String? = nil, documentID: String? = nil, fromRequestID: String? = nil, relativePath: String? = nil, parentID: String? = nil) {
        guard documentNotice == nil else { return }
        guard store.connected else { store.error = "Connect to \(store.displayName) to request the document. Already opened documents remain available for this session."; return }
        guard store.stateValue("capabilities").array.contains(.string("chat.documents.v1")) else { store.error = "\(store.displayName) does not support approved document viewing yet."; return }
        documentNotice = "Waiting for \(store.displayName) to approve document access…"
        documentTask = Task {
            do {
                var arguments: [String: JSON] = ["id": .string(id)]
                if let source { arguments["source"] = .string(source) }
                else if let documentID { arguments["documentId"] = .string(documentID) }
                else if let fromRequestID, let relativePath { arguments["fromRequestId"] = .string(fromRequestID); arguments["relativePath"] = .string(relativePath) }
                else { throw RemoteError(message: "Choose a linked document first.") }
                let request = try await store.request("chat.documents.request", arguments)
                let requestID = request["requestId"].string
                let stableID = request["documentId"].string
                guard !requestID.isEmpty, !stableID.isEmpty, documentID == nil || stableID == documentID else { throw RemoteError(message: "\(store.displayName) did not return a matching document request.") }
                var status = request["status"].string
                let expiration = ProviderAllowance.date(request["expiresAt"].string) ?? Date().addingTimeInterval(120)
                while status == "pending" && Date() < expiration {
                    try await Task.sleep(for: .seconds(2))
                    status = try await store.request("chat.documents.status", ["requestId": .string(requestID)])["status"].string
                }
                try Task.checkCancellation()
                guard status == "approved" else { throw RemoteError(message: status == "pending" ? "Document approval expired. Open the link to request it again." : "Document access was \(status.isEmpty ? "not approved" : status).") }
                documentNotice = "Opening approved document…"
                let result = try await store.request("chat.documents.read", ["requestId": .string(requestID)])
                let mediaType = result["mediaType"].string
                guard ["text/markdown", "text/html"].contains(mediaType), result["content"].string.utf8.count <= 1_048_576 else { throw RemoteError(message: "The approved document is too large or has an unsupported format.") }
                guard result["documentId"].string == stableID, result["version"].string == request["version"].string else { throw RemoteError(message: "The approved document identity or version changed.") }
                let assets = result["assets"].array
                guard assets.count <= 8 else { throw RemoteError(message: "\(store.displayName) returned too many approved document images.") }
                var assetURLs: [String: String] = [:], totalAssetBytes = 0
                for asset in assets {
                    let mediaType = asset["mediaType"].string
                    guard ["image/png", "image/jpeg", "image/gif", "image/webp"].contains(mediaType), asset["size"].int <= 512 * 1024,
                          asset["assetId"].string.count == 64, !asset["source"].string.isEmpty else { throw RemoteError(message: "The document image manifest is invalid.") }
                    totalAssetBytes += asset["size"].int
                    guard totalAssetBytes <= 2 * 1024 * 1024 else { throw RemoteError(message: "The approved document images exceed the safe limit.") }
                    let response = try await store.request("chat.documents.asset", ["requestId": .string(requestID), "assetId": asset["assetId"]])
                    guard response["requestId"].string == requestID, response["assetId"] == asset["assetId"], response["documentId"].string == stableID,
                          response["version"].string == result["version"].string, response["source"] == asset["source"], response["mediaType"] == asset["mediaType"],
                          let bytes = Data(base64Encoded: response["dataBase64"].string), bytes.count == asset["size"].int else { throw RemoteError(message: "The approved document image changed during transfer.") }
                    let digest = SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined()
                    guard digest == asset["version"].string, digest == response["sha256"].string else { throw RemoteError(message: "The approved document image digest changed.") }
                    assetURLs[asset["source"].string] = "data:\(mediaType);base64,\(response["dataBase64"].string)"
                }
                let title = result["title"].string.isEmpty ? "Document" : result["title"].string
                let tab = ChatDocumentTab(id: stableID, title: title, version: result["version"].string, content: result["content"].string, mediaType: mediaType, readAt: result["readAt"].string, requestID: requestID, assets: assets, links: result["links"].array, assetDataURLs: assetURLs, parentID: parentID, relativePath: relativePath, fileCreatedAt: result["fileCreatedAt"].string, fileModifiedAt: result["fileModifiedAt"].string, displayPath: result["displayPath"].string)
                if let index = documents.firstIndex(where: { $0.id == stableID }) { documents[index] = tab } else { documents.append(tab) }
                shared.rememberDocument(NativeDocumentDescriptor(id: tab.id, chatKey: resourceScope, title: tab.title, mediaType: tab.mediaType, parentID: parentID, relativePath: relativePath, sourceChatID: id), content: result["content"].string)
                shared.rememberDocumentSession(NativeDocumentSession(requestID: requestID, version: tab.version, readAt: tab.readAt, assets: assets, links: tab.links, assetDataURLs: assetURLs, fileCreatedAt: tab.fileCreatedAt, fileModifiedAt: tab.fileModifiedAt, displayPath: tab.displayPath), for: stableID, in: resourceScope)
                if let selectResource { selectResource("document:" + tab.id, resourceScope) }
                else { store.error = "Document approved. Open it from the parent tab list." }
            } catch is CancellationError { }
            catch { store.error = error.localizedDescription }
            documentNotice = nil; documentTask = nil
        }
    }
}
private struct ChatDocumentReader: View {
    @StateObject private var pageSearch = NativePageSearch()
    @EnvironmentObject var shared: SharedAppStore
    @Environment(\.nativeOpenFileLocation) private var openLocation
    let document: ChatDocumentTab
    let store: RemoteStore
    let runID: String
    let workspaceID: String
    var requestLatest: () -> Void
    var openRelativeDocument: (String) -> Void
    var showChat: () -> Void
    @State private var height: CGFloat = 0
    @State private var scrollCommand: NativeScrollCommand?
    @State private var restoringOffset = true
    private var scrollKey: String { "chat:\(store.connection?.hostId ?? "local"):\(runID):\(document.id)" }
    private func browse(_ folder: String, reveal: String?) {
        Task {
            do {
                guard let host = store.connection?.hostId, !workspaceID.isEmpty else { throw RemoteError(message: "This chat has no shared Workspace Files location.") }
                let roots = try await store.request("files.roots", ["workspaceId": .string(workspaceID)])["roots"].array
                openLocation?(try NativeFileBrowser.location(workspaceID: workspaceID, roots: roots, folder: folder, reveal: reveal), host)
            } catch { store.error = error.localizedDescription }
        }
    }
    var body: some View {
        if document.mediaType == "text/html", let content = document.content {
            SafeArtifactPreview(content: content, title: document.title, version: document.version, hostName: store.displayName, assetDataURLs: document.assetDataURLs, connected: store.connected, filePath: document.displayPath, metadata: fileMetadata("HTML"), browse: openLocation == nil ? nil : browse) {
                if !document.version.isEmpty { Text("Version \(document.version) · Last read \(document.readAt.isEmpty ? "this session" : document.readAt)").font(.caption).foregroundStyle(NativeTheme.muted).textSelection(.enabled) }
                linkedDocuments
            }
            .padding(.horizontal, 12).padding(.bottom, 8).background(NativeTheme.background)
        } else {
            documentBody
        }
    }
    private func fileMetadata(_ type: String) -> String {
        nativeFileMetadata(type: type, size: document.content?.utf8.count, created: document.fileCreatedAt, modified: document.fileModifiedAt)
    }
    @ViewBuilder private var linkedDocuments: some View {
        if !document.links.isEmpty {
            VStack(alignment: .leading, spacing: 6) {
                Text("Linked documents").font(.headline)
                ForEach(document.links, id: \.self) { link in
                    Button(link["title"].string.isEmpty ? link["source"].string : link["title"].string) { openRelativeDocument(link["source"].string) }
                        .disabled(document.requestID.isEmpty || !store.connected)
                }
                Text("Each linked document needs its own approval on \(store.displayName).").font(.caption).foregroundStyle(NativeTheme.muted)
            }
        }
    }
    private var documentBody: some View {
        VStack(spacing: 0) {
        NativeFileHeading(file: document.displayPath.isEmpty ? (document.relativePath ?? "") : document.displayPath, title: document.title, metadata: fileMetadata("Markdown"), browse: openLocation == nil || document.displayPath.isEmpty ? nil : browse) {
            if pageSearch.visible { NativePageFindBar(search: pageSearch) }
            else { Button("Find in document", systemImage: "magnifyingglass") { pageSearch.visible = true }.labelStyle(.iconOnly).keyboardShortcut("f", modifiers: .command) }
        }
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if !document.version.isEmpty {
                    DisclosureGroup("Document version") {
                        Text(document.version).textSelection(.enabled)
                        if let readAt = NativeChatTimestamp.date(document.readAt) { Text("Last read " + nativeTimestamp(readAt)) }
                    }.font(.caption).foregroundStyle(NativeTheme.muted)
                }
                if let content = document.content {
                    if !store.connected { Text("Offline · showing the version read earlier in this session.").font(.caption).foregroundStyle(.orange) }
                    MarkdownView(text: content, runID: runID, store: store, height: $height, onDocumentLink: openRelativeDocument, documentAssetURLs: document.assetDataURLs, search: pageSearch).frame(height: max(height, 1))
                    linkedDocuments
                } else {
                    ContentUnavailableView("Document unloaded", systemImage: "doc.text", description: Text("This tab was restored without a saved document copy. Request current-version access from \(store.displayName) again."))
                    Button("Request current version", action: requestLatest).buttonStyle(.borderedProminent).disabled(!store.connected)
                    Button("Return to chat", action: showChat)
                }
            }.padding().background(NativeScrollProbe(command: scrollCommand, onSnapshot: { snapshot in
                if !restoringOffset, snapshot.offset.isFinite, snapshot.canScroll { shared.rememberDocumentScrollOffset(max(0, snapshot.offset), for: scrollKey) }
            }, onInteraction: { active in
                if active { restoringOffset = false; scrollCommand = nil }
            }, onApplied: { commandID, _ in
                if scrollCommand?.id == commandID { restoringOffset = false }
            }).frame(width: 1, height: 1).opacity(0))
        }.background(NativeTheme.surface)
        }.background(NativeTheme.background).navigationTitle(document.title)
            .onDisappear { shared.flushDocumentScrollPositions() }
            .task(id: scrollKey + ":" + document.version) {
                restoringOffset = true
                guard let offset = shared.documentScrollOffset(for: scrollKey) else { restoringOffset = false; return }
                scrollCommand = NativeScrollCommand(id: UUID(), y: offset)
            }
    }
}
private struct SafeArtifactPreview<Details: View>: View {
    let content: String
    let title: String
    let version: String
    let hostName: String
    var assetDataURLs: [String: String] = [:]
    let connected: Bool
    var filePath = ""
    var metadata = ""
    var browse: ((String, String?) -> Void)? = nil
    @ViewBuilder let details: () -> Details
    @State private var interactive = false
    @State private var contextID = UUID()
    @State private var previewError: String?
    @State private var findRequest = 0
    @State private var showingDetails = false
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            NativeFileHeading(file: filePath, title: title, metadata: metadata, browse: browse) {
                Button("Find", systemImage: "magnifyingglass") { findRequest += 1 }.labelStyle(.iconOnly).keyboardShortcut("f", modifiers: .command)
                Button(interactive ? "Stop scripts" : "Enable interactive preview", systemImage: interactive ? "stop.fill" : "play.fill") { interactive.toggle(); contextID = UUID() }
                    .labelStyle(.iconOnly).buttonStyle(.bordered)
                Button("Preview details", systemImage: "info.circle") { showingDetails = true }.labelStyle(.iconOnly)
                    .popover(isPresented: $showingDetails) {
                        ScrollView {
                            VStack(alignment: .leading, spacing: 10) {
                                Text(interactive ? "Interactive preview" : "Static preview").font(.headline)
                                Text(interactive ? "Scripts are enabled for this version and session from \(hostName). Network, file, and Proteus actions are blocked." : "Scripts are off. You can enable them for this version and session.").font(.subheadline)
                                details()
                                Button("Done") { showingDetails = false }
                            }.padding().frame(maxWidth: 460, alignment: .leading)
                        }.presentationDetents([.medium])
                    }
            }
            if !connected { Text("Offline · showing the previously read version").font(.caption).foregroundStyle(.orange) }
            if let previewError { Text(previewError).font(.caption).foregroundStyle(.orange) }
            IsolatedArtifactWebView(content: htmlWithApprovedAssets(content, assetDataURLs: assetDataURLs), scriptsEnabled: interactive, error: $previewError, findRequest: findRequest)
                .id(contextID).frame(maxWidth: .infinity, maxHeight: .infinity).clipShape(RoundedRectangle(cornerRadius: 10))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(NativeTheme.line))
        }.onChange(of: version) { _, _ in interactive = false; contextID = UUID() }
            .onDisappear { interactive = false; contextID = UUID() }
    }
}
func htmlWithApprovedAssets(_ content: String, assetDataURLs: [String: String]) -> String {
    var rendered = content
    for (source, dataURL) in assetDataURLs where !source.isEmpty && source.utf8.count <= 1024 && dataURL.hasPrefix("data:image/") {
        rendered = rendered.replacingOccurrences(of: "src=\"" + source + "\"", with: "src=\"" + dataURL + "\"")
        rendered = rendered.replacingOccurrences(of: "src='" + source + "'", with: "src='" + dataURL + "'")
    }
    return rendered
}
struct IsolatedArtifactWebView: UIViewRepresentable {
    let content: String
    let scriptsEnabled: Bool
    @Binding var error: String?
    var findRequest = 0
    func makeCoordinator() -> Coordinator { Coordinator(self) }
    static func configuration(scriptsEnabled: Bool) -> WKWebViewConfiguration {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.defaultWebpagePreferences.allowsContentJavaScript = scriptsEnabled
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
        return configuration
    }
    func makeUIView(context: Context) -> WKWebView {
        let configuration = Self.configuration(scriptsEnabled: scriptsEnabled)
        let web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = context.coordinator; web.uiDelegate = context.coordinator
        web.isFindInteractionEnabled = true; web.allowsLinkPreview = false; web.scrollView.isScrollEnabled = true
        let rule = #"[{"trigger":{"url-filter":"^https?://"},"action":{"type":"block"}},{"trigger":{"url-filter":"^wss?://"},"action":{"type":"block"}}]"#
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "proteus-isolated-artifact-network-v2", encodedContentRuleList: rule) { [weak web, weak coordinator = context.coordinator] list, failure in
            Task { @MainActor in
                guard let web, let coordinator, web.navigationDelegate === coordinator else { return }
                guard let list else { coordinator.parent.error = "Preview isolation could not be prepared: \(failure?.localizedDescription ?? "network blocker unavailable")."; return }
                web.configuration.userContentController.add(list)
                web.loadHTMLString(Self.shell(coordinator.parent.content, scriptsEnabled: coordinator.parent.scriptsEnabled), baseURL: nil)
            }
        }
        return web
    }
    func updateUIView(_ web: WKWebView, context: Context) { if context.coordinator.parent.findRequest != findRequest { web.findInteraction?.presentFindNavigator(showingReplace: false) }; context.coordinator.parent = self }
    static func dismantleUIView(_ web: WKWebView, coordinator: Coordinator) { web.stopLoading(); web.navigationDelegate = nil; web.uiDelegate = nil; web.loadHTMLString("", baseURL: nil) }
    static func shell(_ content: String, scriptsEnabled: Bool = true) -> String {
        let scripts = scriptsEnabled ? "'unsafe-inline' blob:" : "'none'"
        let policy = "default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; connect-src 'none'; frame-src 'none'; img-src data: blob:; font-src data:; style-src 'unsafe-inline'; script-src \(scripts)"
        let source = "<!doctype html><html><head><meta http-equiv=\"Content-Security-Policy\" content=\"\(policy)\"></head><body>\(content)</body></html>"
        // With WK JavaScript disabled, WebKit can leave srcdoc frames empty. Static content
        // renders directly in this separate, nonpersistent view; its script engine stays off.
        if !scriptsEnabled { return source }
        let escaped = source.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "\"", with: "&quot;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;")
        return "<!doctype html><html><head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; frame-src about:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:;\"><style>html,body{margin:0;height:100%;background:#fff}iframe{width:100%;height:100%;border:0}</style></head><body><iframe sandbox=\"allow-scripts\" referrerpolicy=\"no-referrer\" srcdoc=\"\(escaped)\"></iframe></body></html>"
    }
    @MainActor final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        var parent: IsolatedArtifactWebView
        private var allowedMain = false
        private var allowedFrame = false
        init(_ parent: IsolatedArtifactWebView) { self.parent = parent }
        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let target = navigationAction.targetFrame
            let address = navigationAction.request.url?.absoluteString ?? ""
            if target?.isMainFrame == true && !allowedMain && (address == "about:blank" || address.isEmpty) { allowedMain = true; decisionHandler(.allow); return }
            if target?.isMainFrame == false && (address == "about:blank" || address.isEmpty) && !allowedFrame { decisionHandler(.allow); return }
            if target?.isMainFrame == false && !allowedFrame && address == "about:srcdoc" { allowedFrame = true; decisionHandler(.allow); return }
            decisionHandler(.cancel)
        }
        func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) { decisionHandler(navigationResponse.response.url == nil || navigationResponse.response.url?.scheme == "about" ? .allow : .cancel) }
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { nil }
    }
}
private struct NativeChatRecoveryControls: View {
    let state: NativeChatRecoveryState
    let run: JSON
    let disabled: Bool
    let recover: (String) -> Void
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(!state.incompatibleAgents.isEmpty ? state.incompatibleAgents.joined(separator: ", ") + (state.incompatibleAgents.count == 1 ? " is" : " are") + " not compatible with this provider. Turn off for this chat and send your original request again." : state.queuedCount > 0 ? "\(state.queuedCount) queued message\(state.queuedCount == 1 ? " is" : "s are") waiting. Continue this chat; the queue will run after it finishes." : "Continue this chat from where it left off.").font(.caption).foregroundStyle(NativeTheme.muted)
            ViewThatFits(in: .horizontal) { actions; VStack(alignment: .leading, spacing: 8) { buttons } }
            if state.retry != .null {
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    let next = ProviderAllowance.date(state.retry["nextAttemptAt"].string)
                    Text(next.map { "Next retry in \(max(0, Int(ceil($0.timeIntervalSince(context.date)))))s" } ?? "Retrying…").font(.caption).foregroundStyle(NativeTheme.muted)
                }
            }
        }.padding(12).disabled(disabled).accessibilityElement(children: .contain).accessibilityIdentifier("chat-recovery-controls")
    }
    private var actions: some View { HStack(spacing: 8) { buttons } }
    @ViewBuilder private var buttons: some View {
        if !state.incompatibleAgents.isEmpty && run["status"].string == "failed" { Button("Turn off " + state.incompatibleAgents.joined(separator: ", ") + " and retry request") { recover("retry-without-agents") }.buttonStyle(.borderedProminent).accessibilityIdentifier("chat-recovery-without-agents") }
        if state.recoverable { if state.incompatibleAgents.isEmpty { Button("Continue chat") { recover("continue") }.buttonStyle(.borderedProminent).accessibilityIdentifier("chat-recovery-continue") } else { Button("Continue chat") { recover("continue") }.buttonStyle(.bordered).accessibilityIdentifier("chat-recovery-continue") } }
        if state.recoverable, state.allowance, run["chatControls"]["allowanceContinuation"].bool {
            let pending = run["allowanceContinuation"]["pending"]
            if pending["state"].string == "waiting", pending["failureEventAt"] == state.failureEventAt {
                Text("Waiting until " + NativeHumanTime.text(pending["nextAttemptAt"].string)).font(.caption)
                Button("Cancel allowance continuation") { recover("allowance-cancel") }.accessibilityIdentifier("allowance-cancel")
            } else if run["allowanceStatus"]["failureEventAt"] == state.failureEventAt, let reset = ProviderAllowance.date(run["allowanceStatus"]["resetAt"].string), reset > Date() {
                Button("Continue chat when allowance resets at " + reset.formatted(date: .abbreviated, time: .complete)) { recover("allowance-arm") }.accessibilityIdentifier("allowance-arm")
            } else { Button("Check allowance reset time") { recover("allowance-check") }.accessibilityIdentifier("allowance-check") }
            if !run["allowanceStatus"]["note"].string.isEmpty { Text(run["allowanceStatus"]["note"].string).font(.caption) }
        }
        if state.retry != .null { Button("Stop retrying") { recover("stop-retry") }.buttonStyle(.bordered).accessibilityIdentifier("chat-recovery-stop-retry") }
        else if state.capacity { Button("Retry every 60 seconds") { recover("retry") }.buttonStyle(.bordered).accessibilityIdentifier("chat-recovery-retry") }
    }
}

struct ChatActivityGroupView: View {
    let events: [JSON]
    let hostName: String
    var runID = ""
    var runStatus = ""
    var search: NativePageSearch? = nil
    var eventStart = 0
    @State private var expanded = false
    private var tools: [JSON] { events.map { $0["data"]["tool"] }.filter { $0 != .null } }
    private var failed: Bool { tools.contains(where: toolActivityFailed) }
    private var running: Bool { tools.contains { $0["status"].string == "running" } }
    private var summary: String {
        var parts = tools.isEmpty ? [] : ["\(tools.count) tool\(tools.count == 1 ? "" : "s")"]
        let approvals = events.filter { $0["data"]["permission"]["automatic"].bool }.count
        if approvals > 0 { parts.append("\(approvals) automatic approval\(approvals == 1 ? "" : "s")") }
        let decisions = events.filter { $0["data"]["permission"] != .null && !$0["data"]["permission"]["automatic"].bool }.count
        if decisions > 0 { parts.append("\(decisions) permission decision\(decisions == 1 ? "" : "s")") }
        let systems = events.filter { $0["data"]["tool"] == .null && $0["data"]["permission"] == .null }.count
        if systems > 0 { parts.append("\(systems) system message\(systems == 1 ? "" : "s")") }
        let failures = tools.filter(toolActivityFailed).count
        if failures > 0 { parts.append("\(failures) failed") }
        let activeTools = tools.filter { $0["status"].string == "running" }.count
        if activeTools > 0 { parts.append("\(activeTools) running") }
        return parts.joined(separator: " · ")
    }
    var body: some View {
        DisclosureGroup(isExpanded: $expanded) {
            if expanded { VStack(alignment: .leading, spacing: 8) {
                if !hostName.isEmpty { Text("On \(hostName)").font(.caption).foregroundStyle(NativeTheme.muted) }
                ForEach(Array(events.enumerated()), id: \.offset) { offset, event in
                    if event["data"]["tool"] != .null { ToolActivityView(tool: event["data"]["tool"]) }
                    else if event["data"]["permission"] != .null { ChatPermissionActivityView(event: event) }
                    else if event["data"]["activity"] != .null { NativeProviderActivityView(activity: event["data"]["activity"], runStatus: runStatus) }
                    else { MessageView(role: "system", text: event["text"].string, runID: runID, timestamp: event["timestamp"].string.isEmpty ? event["at"].string : event["timestamp"].string, search: search, searchKey: eventStart + offset).accessibilityIdentifier("system-activity") }
                }
            }.padding(.top, 8)
            }
        } label: {
            HStack { if running { ProgressView().controlSize(.small) } else { Image(systemName: failed ? "exclamationmark.triangle.fill" : "checkmark.circle").foregroundStyle(failed ? .orange : NativeTheme.accent) }; Text("Activity · " + summary).font(.subheadline); Spacer(); if !tools.isEmpty { RuntimeTimerView(tools:tools) } }
        }.padding(12).background(failed ? Color.orange.opacity(0.12) : NativeTheme.surface, in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(failed ? Color.orange.opacity(0.6) : NativeTheme.line))
            // Activity starts collapsed; the user controls expansion.
    }
}
struct ChatPermissionActivityView: View {
    let event: JSON
    @Environment(\.timeZone) private var timeZone
    private var permission: JSON { event["data"]["permission"] }
    private var callID: String { NativeActivity.permissionCallID(permission) }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label((permission["automatic"].bool ? "Automatically approved · " : "Permission " + permission["decision"].string + " · ") + permission["intention"].string, systemImage: "checkmark.shield").font(.caption)
            if !callID.isEmpty { Text("Tool call · " + callID).font(.caption2.monospaced()).textSelection(.enabled) }
            if !permission["reason"].string.isEmpty { Text(permission["reason"].string).font(.caption).foregroundStyle(NativeTheme.muted) }
            if let date = ProviderAllowance.date(event["timestamp"].string.isEmpty ? event["at"].string : event["timestamp"].string) { Text(nativeTimestamp(date, timezone: timeZone.identifier)).font(.caption2).foregroundStyle(NativeTheme.muted) }
            if !permission["request"].string.isEmpty {
                DisclosureGroup("Original approval request") { Text(permission["request"].string).font(.caption.monospaced()).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading).padding(.top, 6) }
                    .font(.caption).accessibilityIdentifier("approval-request-" + callID)
            }
        }.frame(maxWidth: .infinity, alignment: .leading).padding(12)
            .background(NativeTheme.accent.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(NativeTheme.line))
            .accessibilityElement(children: .contain).accessibilityIdentifier("permission-activity-" + callID)
    }
}
struct MessageView: View {
    @Environment(RemoteStore.self) var store
    @Environment(\.timeZone) private var timeZone
    @State private var height: CGFloat = 0
    @State private var markdownReady = false
    @State private var renderVisibility = NativeMessageRenderVisibility()
    let role: String
    let text: String
    let runID: String
    var timestamp: String = ""
    var turn: JSON = .null
    var actionID: String? = nil
    var sentAttachments: [JSON] = []
    var workspaceReferences: [JSON] = []
    @State private var referencePreview: Int?
    @State private var attachmentPreviewIndex: Int?
    @State private var loadingAttachment: String?
    var onDocumentLink: ((String) -> Void)? = nil
    var onResize: () -> Void = {}
    var search: NativePageSearch? = nil
    var searchKey = 0
    var renderViewport: NativeMessageRenderViewport? = nil
    var questionContent: AnyView? = nil
    var rendersMarkdown = true
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack { Text(role.uppercased()).font(.caption2.weight(.bold)); Spacer(); if role != "user" && turn != .null { RuntimeTimerView(turns:[turn]) }; if let date = ProviderAllowance.date(timestamp) { Text(nativeTimestamp(date, timezone: timeZone.identifier)).font(.caption2).accessibilityIdentifier("message-timestamp") } }.foregroundStyle(NativeTheme.muted)
            ZStack(alignment: .topLeading) {
                if rendersMarkdown && renderVisibility.isVisible {
                    // Keep WebKit drawable during its first measurement. The native
                    // fallback covers it until the renderer has a usable height.
                    MarkdownView(text: text, runID: runID, store: store, height: $height, onDocumentLink: onDocumentLink, onResize: onResize, search: search, searchKey: searchKey, onRendered: { markdownReady = true })
                        .frame(height: max(height, 1)).allowsHitTesting(markdownReady).accessibilityHidden(!markdownReady)
                } else if rendersMarkdown { Color.clear.frame(height: height) }
                if !markdownReady && (height == 0 || renderVisibility.isVisible) || !rendersMarkdown {
                    Text(text).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
            ForEach(sentAttachments, id: \.self) { item in
                let viewable = item["sha256"].string.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil && store.stateValue("capabilities").array.contains(.string("chat.attachments.view.v1"))
                Button { openAttachment(item) } label: {
                    HStack(spacing: 6) {
                        Label(item["name"].string + " · " + ByteCountFormatter.string(fromByteCount: Int64(item["size"].int), countStyle: .file), systemImage: item["mediaType"].string.hasPrefix("image/") ? "photo" : "doc")
                        if viewable { if loadingAttachment == item["sha256"].string { ProgressView().controlSize(.mini) } else { Text("Open").foregroundStyle(NativeTheme.accent) } }
                    }.font(.caption).padding(6).background(NativeTheme.control, in: RoundedRectangle(cornerRadius: 6))
                }.buttonStyle(.plain).disabled(!viewable || loadingAttachment != nil).accessibilityLabel(viewable ? "Open " + item["name"].string : item["name"].string)
            }
            ForEach(Array(workspaceReferences.enumerated()), id: \.offset) { index, reference in
                Button { referencePreview = index } label: {
                    Label(reference["name"].string, systemImage: NativeReferenceClipboard.icon(reference["kind"].string)).font(.caption)
                }.buttonStyle(.bordered).accessibilityLabel("Open " + reference["name"].string)
            }
            if let questionContent { questionContent }
            if let actionID { MessageActionBar(messageID: actionID, markdown: text) }
        }.onGeometryChange(for: CGRect.self) { geometry in
            renderViewport == nil ? geometry.frame(in: .global) : geometry.frame(in: .named("conversation-content"))
        } action: { frame in renderVisibility.updateFrame(frame) }
        .onAppear { renderVisibility.bind(renderViewport) }
        .onChange(of: renderVisibility.isVisible) { _, visible in if !visible { markdownReady = false } }
        .onDisappear { renderVisibility.detach(); markdownReady = false }
        .nativeSheet(isPresented: Binding(get: { referencePreview != nil }, set: { if !$0 { referencePreview = nil } })) {
            if let referencePreview, workspaceReferences.indices.contains(referencePreview) { NativeWorkspaceReferenceViewer(chatID: runID, item: workspaceReferences[referencePreview]).environment(store) }
        }
        .nativeAttachmentViewer(isPresented: Binding(get: { attachmentPreviewIndex != nil }, set: { if !$0 { attachmentPreviewIndex = nil } })) { if let index = attachmentPreviewIndex { NativeStoredAttachmentViewer(chatID: runID, items: sentAttachments, index: index).environment(store) } }
        .padding().background(role == "user" ? NativePalette.shared.color("user") : role == "system" ? NativeTheme.background : NativePalette.shared.color("assistant"), in: RoundedRectangle(cornerRadius: 16)).overlay(alignment: .leading) { Rectangle().fill(NativePalette.shared.color(role == "user" ? "userEdge" : "assistantEdge")).frame(width: 3) }.clipShape(RoundedRectangle(cornerRadius: 16)).padding(.leading, role == "user" ? 20 : 0).padding(.trailing, actionID != nil || role.contains("streaming") ? 20 : 0)
    }
}

struct AttachmentSendReview: View {
    @Environment(\.dismiss) private var dismiss
    let attachments: [NativeDraftAttachment]
    let providerName: String
    let hostName: String
    var references: [JSON] = []
    let send: () -> Void
    var body: some View {
        NavigationStack {
            NativeList {
                Section { Text("Send these selected files to \(providerName) on \(hostName)?").font(.subheadline) }
                if !references.isEmpty {
                    Section("Read-only workspace references") {
                        ForEach(references, id: \.self) { item in Label(item["name"].string, systemImage: NativeReferenceClipboard.icon(item["kind"].string)) }
                    }
                }
                Section("Selected files") {
                    ForEach(attachments) { item in
                        VStack(alignment: .leading, spacing: 3) {
                            Text(item.name).lineLimit(2)
                            Text(ByteCountFormatter.string(fromByteCount: Int64(item.bytes.count), countStyle: .file)).font(.caption).foregroundStyle(NativeTheme.muted)
                        }
                    }
                }
            }.background(NativeTheme.background).navigationTitle("Review attachments").navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                    ToolbarItem(placement: .confirmationAction) { Button("Send to " + providerName) { dismiss(); send() }.accessibilityIdentifier("confirm-attachment-send") }
                }
        }
    }
}

struct BackdropImagePreview: View {
    let image: UIImage
    let imageLabel: String
    var step: ((Int) -> Void)? = nil
    let close: () -> Void
    var body: some View {
        ZStack {
            Button(action: close) { Color.black.opacity(0.94) }
                .buttonStyle(.plain).accessibilityLabel("Close preview background")
            NativeAttachmentImage(image: image, label: imageLabel, step: step)
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

private struct NativeAttachmentImage: UIViewRepresentable {
    let image: UIImage
    let label: String
    let step: ((Int) -> Void)?

    func makeUIView(context: Context) -> ZoomView { ZoomView() }

    func updateUIView(_ view: ZoomView, context: Context) {
        view.step = step
        view.imageView.accessibilityLabel = label
        guard view.imageView.image !== image else { return }
        view.imageView.image = image
        view.fittedSize = .zero
        view.setNeedsLayout()
    }

    final class ZoomView: UIScrollView, UIScrollViewDelegate {
        let imageView = UIImageView()
        var fittedSize = CGSize.zero
        var step: ((Int) -> Void)?
        private var pinchStartScale: CGFloat = 1
        private var pinchAnchor = CGPoint.zero

        init() {
            super.init(frame: .zero)
            minimumZoomScale = 1
            maximumZoomScale = 5
            contentInsetAdjustmentBehavior = .never
            showsHorizontalScrollIndicator = false
            showsVerticalScrollIndicator = false
            imageView.contentMode = .scaleAspectFit
            imageView.isAccessibilityElement = true
            imageView.accessibilityTraits = .image
            addSubview(imageView)
            delegate = self
            pinchGestureRecognizer?.isEnabled = false
            addGestureRecognizer(UIPinchGestureRecognizer(target: self, action: #selector(zoomImage(_:))))
            let doubleTap = UITapGestureRecognizer(target: self, action: #selector(toggleZoom(_:)))
            doubleTap.numberOfTapsRequired = 2
            addGestureRecognizer(doubleTap)
            for direction in [UISwipeGestureRecognizer.Direction.left, .right] {
                let swipe = UISwipeGestureRecognizer(target: self, action: #selector(turnPage(_:)))
                swipe.direction = direction
                addGestureRecognizer(swipe)
                panGestureRecognizer.require(toFail: swipe)
            }
        }

        required init?(coder: NSCoder) { fatalError("Use init()") }

        override func layoutSubviews() {
            super.layoutSubviews()
            if bounds.size != fittedSize, bounds.width > 0, bounds.height > 0, let image = imageView.image {
                fittedSize = bounds.size
                setZoomScale(minimumZoomScale, animated: false)
                let scale = min(bounds.width / image.size.width, bounds.height / image.size.height)
                imageView.frame = CGRect(origin: .zero, size: CGSize(width: image.size.width * scale, height: image.size.height * scale))
                contentSize = imageView.bounds.size
                contentOffset = .zero
            }
            centerImage()
        }

        override func point(inside point: CGPoint, with event: UIEvent?) -> Bool {
            super.point(inside: point, with: event) && (zoomScale > minimumZoomScale || imageView.frame.contains(point))
        }

        func viewForZooming(in scrollView: UIScrollView) -> UIView? { imageView }
        func scrollViewDidZoom(_ scrollView: UIScrollView) { centerImage() }

        override func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
            if gestureRecognizer is UISwipeGestureRecognizer {
                return step != nil && zoomScale <= minimumZoomScale + 0.01
            }
            return super.gestureRecognizerShouldBegin(gestureRecognizer)
        }

        private func centerImage() {
            imageView.center = CGPoint(x: max(bounds.width, contentSize.width) / 2, y: max(bounds.height, contentSize.height) / 2)
        }

        @objc private func zoomImage(_ gesture: UIPinchGestureRecognizer) {
            if gesture.state == .began {
                pinchStartScale = zoomScale
                pinchAnchor = gesture.location(in: imageView)
            }
            guard gesture.state == .began || gesture.state == .changed else { return }
            let touch = gesture.location(in: self)
            let viewport = CGPoint(x: touch.x - bounds.minX, y: touch.y - bounds.minY)
            setZoomScale(min(maximumZoomScale, max(minimumZoomScale, pinchStartScale * gesture.scale)), animated: false)
            let anchor = imageView.convert(pinchAnchor, to: self)
            contentOffset = CGPoint(
                x: min(max(0, contentSize.width - bounds.width), max(0, anchor.x - viewport.x)),
                y: min(max(0, contentSize.height - bounds.height), max(0, anchor.y - viewport.y))
            )
        }

        @objc private func toggleZoom(_ gesture: UITapGestureRecognizer) {
            if zoomScale > minimumZoomScale {
                setZoomScale(minimumZoomScale, animated: true)
            } else {
                let point = gesture.location(in: imageView)
                let size = CGSize(width: bounds.width / 2.5, height: bounds.height / 2.5)
                zoom(to: CGRect(x: point.x - size.width / 2, y: point.y - size.height / 2, width: size.width, height: size.height), animated: true)
            }
        }

        @objc private func turnPage(_ gesture: UISwipeGestureRecognizer) {
            step?(gesture.direction == .left ? 1 : -1)
        }
    }
}

extension View {
    @ViewBuilder func nativeAttachmentViewer<Content: View>(isPresented: Binding<Bool>, @ViewBuilder content: @escaping () -> Content) -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad {
            fullScreenCover(isPresented: isPresented) {
                GeometryReader { window in
                    ZStack {
                        Button { isPresented.wrappedValue = false } label: {
                            Color.black.opacity(0.45).contentShape(Rectangle())
                        }.buttonStyle(.plain).accessibilityLabel("Dismiss attachment preview")

                        content()
                            .frame(width: window.size.width * 0.8, height: window.size.height * 0.8)
                            .background(NativeTheme.background)
                            .clipShape(RoundedRectangle(cornerRadius: 22))
                            .contentShape(RoundedRectangle(cornerRadius: 22))
                            .shadow(color: .black.opacity(0.3), radius: 24, y: 10)
                            .accessibilityElement(children: .contain)
                            .accessibilityIdentifier("attachment-preview-panel")
                    }.frame(maxWidth: .infinity, maxHeight: .infinity)
                }
                .ignoresSafeArea()
                .presentationBackground(.clear)
            }
        } else {
            sheet(isPresented: isPresented, content: content)
        }
    }

    func nativeAttachmentViewer<Item: Identifiable, Content: View>(item: Binding<Item?>, @ViewBuilder content: @escaping (Item) -> Content) -> some View {
        nativeAttachmentViewer(isPresented: Binding(get: { item.wrappedValue != nil }, set: { if !$0 { item.wrappedValue = nil } })) {
            if let selection = item.wrappedValue { content(selection) }
        }
    }
}

struct AttachmentPreview: View {
    @Environment(\.dismiss) private var dismiss
    let attachment: NativeDraftAttachment
    var siblings: [NativeDraftAttachment] = []
    let close: () -> Void
    @State private var selectedID: String?
    @State private var image: UIImage?
    private var items: [NativeDraftAttachment] { siblings.isEmpty ? [attachment] : siblings }
    private var index: Int { items.firstIndex { $0.id == (selectedID ?? attachment.id) } ?? 0 }
    private var current: NativeDraftAttachment { items[index] }
    private func step(_ amount: Int) { let target = index + amount; if items.indices.contains(target) { selectedID = items[target].id } }
    var body: some View {
        NavigationStack {
            Group {
                if let image {
                    BackdropImagePreview(image: image, imageLabel: "Attachment image preview", step: step) { close(); dismiss() }
                } else if current.mediaType.hasPrefix("image/") {
                    ContentUnavailableView("Image preview unavailable", systemImage: "photo.badge.exclamationmark", description: Text(current.name))
                } else if current.mediaType == "text/plain", let text = String(data: current.bytes, encoding: .utf8) {
                    ScrollView { Text(text).font(.body.monospaced()).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading).padding() }
                } else {
                    ContentUnavailableView(current.name, systemImage: current.mediaType == "application/pdf" ? "doc.richtext" : "doc", description: Text("\(ByteCountFormatter.string(fromByteCount: Int64(current.bytes.count), countStyle: .file)) · Preview not available here"))
                }
            }.background(NativeTheme.background).navigationTitle(current.name).navigationBarTitleDisplayMode(.inline)
                .safeAreaInset(edge: .top, spacing: 0) {
                    HStack { Text(current.name).lineLimit(1); Spacer(); Text([current.createdAt.map { "Created " + $0 }, current.modifiedAt.map { "Modified " + $0 }, ByteCountFormatter.string(fromByteCount: Int64(current.bytes.count), countStyle: .file)].compactMap { $0 }.joined(separator: " · ")).font(.caption).foregroundStyle(NativeTheme.muted) }.padding(12)
                }
                .simultaneousGesture(DragGesture(minimumDistance: 80).onEnded { value in if abs(value.translation.width) > abs(value.translation.height) * 2 { step(value.translation.width < 0 ? 1 : -1) } }, including: image == nil ? .all : .none)
                .toolbar { ToolbarItemGroup(placement: .topBarLeading) {
                    Button { step(-1) } label: { Image(systemName: "chevron.left") }.disabled(index == 0).accessibilityLabel("Previous attachment").keyboardShortcut(.leftArrow, modifiers: [])
                    Button { step(1) } label: { Image(systemName: "chevron.right") }.disabled(index + 1 == items.count).accessibilityLabel("Next attachment").keyboardShortcut(.rightArrow, modifiers: [])
                }; ToolbarItem(placement: .confirmationAction) { Button { close(); dismiss() } label: { Image(systemName: "xmark") }.accessibilityLabel("Close preview").keyboardShortcut(.cancelAction) } }
                .task(id: current.id) { image = current.image }
        }
    }
}

private enum NativeTimestampFormatter {
    static let lock = NSLock()
    static var values: [String: DateFormatter] = [:]
}
func nativeTimestamp(_ date: Date, timezone: String = "", includeSeconds: Bool = false) -> String {
    let zone = TimeZone(identifier: timezone) ?? .current
    let key = zone.identifier + ":" + Locale.current.identifier + (includeSeconds ? ":seconds" : "")
    NativeTimestampFormatter.lock.lock(); defer { NativeTimestampFormatter.lock.unlock() }
    let formatter: DateFormatter
    if let cached = NativeTimestampFormatter.values[key] { formatter = cached }
    else {
        formatter = DateFormatter(); formatter.dateFormat = includeSeconds ? "MMM d, h:mm:ss a z" : "MMM d, h:mm a z"; formatter.timeZone = zone
        if NativeTimestampFormatter.values.count >= 4 { NativeTimestampFormatter.values.removeAll() }
        NativeTimestampFormatter.values[key] = formatter
    }
    return formatter.string(from: date)
}

#if DEBUG
struct AttachmentPreviewFixture: View {
    @State private var showing = false
    private static let sample: NativeDraftAttachment = {
        let bytes = UIGraphicsImageRenderer(size: CGSize(width: 16, height: 16)).pngData { renderer in
            renderer.cgContext.setFillColor(UIColor.systemGreen.cgColor); renderer.cgContext.fill(CGRect(x: 0, y: 0, width: 16, height: 16))
        }
        return NativeDraftAttachment(id: "synthetic-preview", name: "Selected.png", mediaType: "image/png", bytes: bytes)
    }()
    var body: some View {
        VStack {
            if let image = Self.sample.image { Image(uiImage: image).resizable().frame(width: 48, height: 48).accessibilityLabel("Selected image thumbnail") }
            Button("Open attachment preview") { showing = true }
        }.nativeAttachmentViewer(isPresented: $showing) { AttachmentPreview(attachment: Self.sample) { showing = false } }
    }
}
/// A rendered-message fixture verifies the environment dependency, including a timezone change.
struct MessageTimezoneFixture: View {
    @State private var remote = RemoteStore(connection: nil, legacyCredentials: false)
    @StateObject private var shared = SharedAppStore()
    @State private var timezone = "America/Denver"
    var body: some View {
        VStack {
            MessageView(role: "user", text: "Synthetic timezone message", runID: "timezone-fixture", timestamp: "2026-10-04T18:00:00Z")
                .environment(remote).environmentObject(shared)
                .environment(\.timeZone, TimeZone(identifier: timezone)!)
            Button("Use Tokyo device timezone") { timezone = "Asia/Tokyo" }
        }.padding().onAppear {
            shared.snapshot = .object(["preferences": .object(["timezone": .string("UTC")])])
        }
    }
}
#endif

/// Persisted assistant events are complete messages. Streams, tools and reasoning never get actions.
enum MessageActions {
    static func eligible(_ event: JSON) -> Bool {
        guard event["role"].string == "assistant", !event["text"].string.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return false }
        let data = event["data"]
        guard data["tool"] == .null, data["permission"] == .null else { return false }
        for value in [event, data] {
            if ["partial", "streaming", "reasoning", "thinking"].contains(where: { value[$0] != .null && value[$0] != .bool(false) && value[$0] != .string("") }) { return false }
            if ["type", "kind", "channel", "phase"].contains(where: { ["reasoning", "thinking", "analysis", "tool", "delta", "partial", "streaming"].contains(value[$0].string.lowercased()) }) { return false }
            if ["partial", "streaming", "in_progress"].contains(value["status"].string.lowercased()) { return false }
        }
        return true
    }
    @MainActor static func copy(_ markdown: String) { UIPasteboard.general.string = markdown }
}

struct MessageActionBar: View {
    let messageID: String
    let markdown: String
    @ObservedObject private var speech = MessageSpeech.shared
    @State private var copied = false
    @State private var copyReset: Task<Void, Never>?
    @State private var scrubbing = false
    @State private var position = 0.0
    private var speaking: Bool { speech.messageID == messageID }
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
        HStack(spacing: 4) {
            Button {
                MessageActions.copy(markdown); copied = true; copyReset?.cancel()
                copyReset = Task { try? await Task.sleep(for: .seconds(2)); if !Task.isCancelled { copied = false } }
            } label: { Image(systemName: copied ? "checkmark" : "doc.on.doc").frame(width: 36, height: 36).contentShape(Rectangle()) }
                .accessibilityLabel(copied ? "Message copied" : "Copy message").accessibilityIdentifier("copy-message")
            Button { speech.toggle(messageID: messageID, markdown: markdown) } label: { Image(systemName: speaking ? "stop.fill" : "speaker.wave.2").frame(width: 36, height: 36).contentShape(Rectangle()) }
                .accessibilityLabel(speaking ? "Stop reading aloud" : "Read aloud").accessibilityIdentifier("read-aloud")
                .accessibilityHint(speaking ? "Stops this message." : "Reads this completed message using the device voice.")
            if copied { Text("Copied").font(.caption).accessibilityHidden(true) }
            if speech.failedMessageID == messageID { Text(speech.error ?? "Read aloud is unavailable.").font(.caption).foregroundStyle(NativeTheme.muted) }
        }.buttonStyle(.borderless).foregroundStyle(NativeTheme.muted)
        if speaking {
            HStack(spacing: 10) {
                Button { speech.togglePause() } label: { Image(systemName: speech.isPaused ? "play.fill" : "pause.fill").frame(width: 36, height: 36).contentShape(Rectangle()) }
                    .accessibilityLabel(speech.isPaused ? "Resume reading aloud" : "Pause reading aloud").accessibilityIdentifier("pause-reading")
                Slider(value: $position, in: 0...1) { Text("Reading position") } onEditingChanged: { editing in
                    scrubbing = editing
                    if !editing { speech.seek(to: position) }
                }.accessibilityLabel("Reading position").accessibilityValue("\(Int(position * 100)) percent").accessibilityIdentifier("reading-position")
                Text("\(Int(position * 100))%").font(.caption.monospacedDigit()).frame(minWidth: 35).accessibilityHidden(true)
            }.buttonStyle(.borderless).foregroundStyle(NativeTheme.muted)
        }
        }.onChange(of: speech.progress) { _, value in if !scrubbing { position = value } }
            .onChange(of: speaking) { _, _ in position = speech.progress; scrubbing = false }
            .onDisappear { copyReset?.cancel(); copied = false }
            .onChange(of: messageID) { _, _ in copyReset?.cancel(); copied = false }
            .onChange(of: markdown) { _, _ in copyReset?.cancel(); copied = false; if speaking { speech.stop() } }
    }
}

/// Preserve code content and table cells while removing presentation-only Markdown.
enum SpokenMarkdown {
    static func text(_ markdown: String) -> String {
        let lines = markdown.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\r", with: "\n").components(separatedBy: "\n")
        var result: [String] = []; var fence: Character?; var fenceLength = 0
        for line in lines {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if let marker = fence {
                if trimmed.first == marker && trimmed.prefix(while: { $0 == marker }).count >= fenceLength && trimmed.allSatisfy({ $0 == marker || $0.isWhitespace }) { fence = nil }
                else { result.append(line) }
                continue
            }
            if let marker = trimmed.first, marker == "`" || marker == "~", trimmed.prefix(while: { $0 == marker }).count >= 3 {
                fence = marker; fenceLength = trimmed.prefix(while: { $0 == marker }).count; continue
            }
            if line.hasPrefix("    ") || line.hasPrefix("\t") { result.append(String(line.dropFirst(line.hasPrefix("\t") ? 1 : 4))); continue }
            if matches(trimmed, #"^(?:\|?\s*:?-{3,}:?\s*)+(?:\|\s*:?-{3,}:?\s*)+\|?$"#) || matches(trimmed, #"^(?:[-*_]\s*){3,}$"#) || matches(trimmed, #"^=+$"#) { continue }
            var content = replace(line, #"^\s{0,3}(?:>\s*)+"#, "")
            content = replace(content, #"^\s{0,3}#{1,6}\s+|\s+#+\s*$"#, "")
            content = replace(content, #"^\s*(?:[-+*]|[0-9]+[.)])\s+(?:\[[ xX]\]\s*)?"#, "")
            if matches(content, #"^\s*\[[^]]+\]:\s+\S+"#) { continue }
            let cells = tableCells(content)
            if cells.count > 1 { result.append(cells.map(inline).joined(separator: "; ")) }
            else { result.append(inline(content)) }
        }
        return replace(result.joined(separator: "\n"), #"\n{3,}"#, "\n\n").trimmingCharacters(in: .whitespacesAndNewlines)
    }
    private static func inline(_ text: String) -> String {
        return (try? AttributedString(markdown: text, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))).map { String($0.characters) } ?? text
    }
    private static func tableCells(_ line: String) -> [String] {
        // A pipe inside inline code is meaningful code, not a table cell boundary.
        var cells: [String] = []; var current = ""; var ticks = false; var escaped = false
        for char in line {
            if char == "`" && !escaped { ticks.toggle() }
            if char == "|" && !ticks && !escaped { cells.append(current.trimmingCharacters(in: .whitespaces)); current = "" }
            else { current.append(char) }
            escaped = char == "\\" && !escaped
        }
        cells.append(current.trimmingCharacters(in: .whitespaces))
        if cells.count > 1 { if cells.first == "" { cells.removeFirst() }; if cells.last == "" { cells.removeLast() } }
        return cells
    }
    private static func matches(_ text: String, _ pattern: String) -> Bool { text.range(of: pattern, options: .regularExpression) != nil }
    private static func replace(_ text: String, _ pattern: String, _ replacement: String) -> String { text.replacingOccurrences(of: pattern, with: replacement, options: .regularExpression) }
}

enum MessageSpeechEvent { case started, progress(Int), paused, resumed, finished, cancelled, failed }
@MainActor protocol MessageSpeechOutput: AnyObject {
    var event: ((UUID, MessageSpeechEvent) -> Void)? { get set }
    func start(_ text: String, token: UUID)
    func stop()
    func pause() -> Bool
    func resume() -> Bool
}
@MainActor final class MessageSpeech: ObservableObject {
    static let shared = MessageSpeech()
    @Published private(set) var messageID: String?
    @Published private(set) var failedMessageID: String?
    @Published private(set) var error: String?
    @Published private(set) var isPaused = false
    @Published private(set) var progress = 0.0
    private(set) var spokenText = ""
    private(set) var readingOffset = 0
    private var utteranceOffset = 0
    private let output: MessageSpeechOutput
    private var token: UUID?
    private var startup: Task<Void, Never>?
    private let startTimeout: Duration
    init(output: MessageSpeechOutput? = nil, startTimeout: Duration = .seconds(10)) {
        self.output = output ?? SystemMessageSpeech(); self.startTimeout = startTimeout
        self.output.event = { [weak self] token, event in self?.receive(token, event) }
    }
    func toggle(messageID: String, markdown: String) {
        if self.messageID == messageID { stop(); return }
        stop()
        spokenText = SpokenMarkdown.text(markdown)
        guard !spokenText.isEmpty else { return }
        self.messageID = messageID
        start(at: 0)
    }
    private func start(at offset: Int) {
        utteranceOffset = offset; readingOffset = offset
        progress = Double(offset) / Double(max(1, spokenText.utf16.count))
        let next = UUID(); token = next
        startup = Task { [weak self, startTimeout] in
            do { try await Task.sleep(for: startTimeout) } catch { return }
            self?.receive(next, .failed)
        }
        output.start((spokenText as NSString).substring(from: offset), token: next)
    }
    func togglePause() {
        guard messageID != nil else { return }
        if isPaused {
            isPaused = false
            if token == nil || !output.resume() { invalidate(); start(at: Self.wordBoundary(in: spokenText, offset: readingOffset)) }
        } else {
            isPaused = true
            if !output.pause() { invalidate() }
        }
    }
    func seek(to fraction: Double) {
        guard messageID != nil, fraction.isFinite else { return }
        if fraction >= 1 { stop(); return }
        let offset = Self.wordBoundary(in: spokenText, offset: Int(max(0, fraction) * Double(spokenText.utf16.count)))
        invalidate(); readingOffset = offset
        progress = Double(offset) / Double(max(1, spokenText.utf16.count))
        if !isPaused { start(at: offset) }
    }
    /// Seek coordinates are UTF-16, matching AVSpeechSynthesizer's NSRange callbacks.
    static func wordBoundary(in text: String, offset: Int) -> Int {
        var positions = [0]
        text.enumerateSubstrings(in: text.startIndex..<text.endIndex, options: .byWords) { _, range, _, _ in positions.append(NSRange(range, in: text).location) }
        return positions.last(where: { $0 <= min(max(0, offset), max(0, text.utf16.count - 1)) }) ?? 0
    }
    private func invalidate() { token = nil; startup?.cancel(); startup = nil; output.stop() }
    func stop() {
        invalidate(); messageID = nil; failedMessageID = nil; error = nil; isPaused = false
        progress = 0; readingOffset = 0; utteranceOffset = 0; spokenText = ""
    }
    private func receive(_ expected: UUID, _ event: MessageSpeechEvent) {
        guard expected == token else { return }
        switch event {
        case .started:
            startup?.cancel(); startup = nil
            if isPaused && !output.pause() { invalidate() }
        case .progress(let offset):
            readingOffset = min(spokenText.utf16.count, max(utteranceOffset, utteranceOffset + offset))
            progress = Double(readingOffset) / Double(max(1, spokenText.utf16.count))
        case .paused: isPaused = true
        case .resumed: isPaused = false
        case .finished, .cancelled: stop()
        case .failed:
            let failed = messageID; stop(); failedMessageID = failed
            error = "Read aloud couldn't start with the available device voice."
        }
    }
}

@MainActor final class SystemMessageSpeech: NSObject, MessageSpeechOutput, AVSpeechSynthesizerDelegate {
    var event: ((UUID, MessageSpeechEvent) -> Void)?
    private let synthesizer = AVSpeechSynthesizer()
    private var current: (utterance: AVSpeechUtterance, token: UUID)?
    private var observers: [NSObjectProtocol] = []
    override init() {
        super.init(); synthesizer.delegate = self
        // Keep speech out of the app's audio session; never change recording/microphone settings.
        synthesizer.usesApplicationAudioSession = false
        observers.append(NotificationCenter.default.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.cancelCurrent() }
        })
        observers.append(NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
            guard note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt == AVAudioSession.InterruptionType.began.rawValue else { return }
            Task { @MainActor in self?.cancelCurrent() }
        })
    }
    deinit { for observer in observers { NotificationCenter.default.removeObserver(observer) } }
    func start(_ text: String, token: UUID) {
        let utterance = AVSpeechUtterance(string: text)
        // Ask the system for the preferred language directly. Enumerating every
        // installed and downloadable voice blocks the main actor on a cold start.
        utterance.voice = AVSpeechSynthesisVoice(language: Locale.preferredLanguages.first)

        utterance.prefersAssistiveTechnologySettings = true
        current = (utterance, token); synthesizer.speak(utterance)
    }
    func stop() { current = nil; synthesizer.stopSpeaking(at: .immediate) }
    func pause() -> Bool { synthesizer.pauseSpeaking(at: .word) }
    func resume() -> Bool { synthesizer.continueSpeaking() }
    private func cancelCurrent() { let token = current?.token; stop(); if let token { event?(token, .cancelled) } }
    private func report(_ utterance: AVSpeechUtterance, _ value: MessageSpeechEvent) {
        guard let current, current.utterance === utterance else { return }
        event?(current.token, value)
    }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) { Task { @MainActor [weak self] in self?.report(utterance, .started) } }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) { Task { @MainActor [weak self] in self?.report(utterance, .finished) } }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) { Task { @MainActor [weak self] in self?.report(utterance, .cancelled) } }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didPause utterance: AVSpeechUtterance) { Task { @MainActor [weak self] in self?.report(utterance, .paused) } }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didContinue utterance: AVSpeechUtterance) { Task { @MainActor [weak self] in self?.report(utterance, .resumed) } }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, willSpeakRangeOfSpeechString range: NSRange, utterance: AVSpeechUtterance) { Task { @MainActor [weak self] in self?.report(utterance, .progress(range.location)) } }
}


private struct NativeQueuedEditView: View {
    @Environment(RemoteStore.self) var store
    @Environment(\.dismiss) private var dismiss
    let runID: String
    let message: JSON
    @State private var text = ""
    @State private var busy = false
    @State private var error = ""
    var body: some View {
        NavigationStack {
            NativeForm {
                Text("Changes apply only while this message is still queued. Attachments and model choices are preserved.")
                TextEditor(text: $text).frame(minHeight: 160).accessibilityIdentifier("queued-message-editor")
                if !error.isEmpty { Text(error).foregroundStyle(.red) }
            }.background(NativeTheme.background).navigationTitle("Edit queued message")
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(busy) }
                    ToolbarItem(placement: .confirmationAction) { Button("Save") {
                        busy = true
                        Task { defer { busy = false }
                            do { _ = try await store.request("chat.edit-queued", ["id": .string(runID), "messageId": message["id"], "expectedPrompt": message["prompt"], "prompt": .string(text)]); await store.openChat(runID); dismiss() }
                            catch { self.error = error.localizedDescription }
                        }
                    }.disabled(busy || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !store.connected) }
                }.onAppear { text = message["prompt"].string }
        }
    }
}

struct LiveBrowserView: View {
    @Environment(RemoteStore.self) var store
    @Environment(\.scenePhase) private var scenePhase
    let chatID: String
    let showChat: () -> Void
    @State private var tabs: [JSON] = []
    @State private var selected = ""
    @State private var frame: JSON = .null
    @State private var image: UIImage?
    @State private var receivedAt = Date.distantPast
    @State private var text = ""
    @State private var status = "Connecting…"
    @State private var frozen = false
    @State private var point: CGPoint?
    @State private var zoom = 1.0
    @State private var sending = false
    @State private var showingZoom = false
    @State private var showingInstruction = false
    @FocusState private var instructionFocused: Bool
    private var pending: JSON { store.chats[chatID]?["pending"] ?? .null }
    private var selectedTabTitle: String {
        tabs.first(where: { $0["id"].string == selected })?["title"].string ?? "Follow agent"
    }
    var body: some View {
        VStack(spacing: 6) {
            HStack(spacing: 8) {
                Button("Chat", systemImage: "chevron.left", action: showChat).accessibilityIdentifier("live-browser-return")
                Menu {
                    Picker("Desktop tab", selection: $selected) {
                        Text("Follow agent").tag("")
                        ForEach(tabs, id: \.self) { tab in Text(tab["title"].string).tag(tab["id"].string) }
                    }
                } label: {
                    ViewThatFits(in: .horizontal) {
                        Label(selectedTabTitle, systemImage: "chevron.up.chevron.down")
                            .lineLimit(1).fixedSize(horizontal: true, vertical: true)
                        Image(systemName: "rectangle.on.rectangle")
                    }.frame(minWidth: 32, minHeight: 40)
                }.accessibilityLabel("Desktop tab, \(selectedTabTitle)").accessibilityIdentifier("live-browser-tab-picker")
                Spacer(minLength: 0)
                Button { frozen = false; point = nil } label: { Image(systemName: "arrow.clockwise") }.accessibilityLabel("Refresh live browser")
                Button(frozen ? "Resume live frame" : "Freeze", systemImage: frozen ? "play.fill" : "pause.fill") { frozen.toggle() }.labelStyle(.iconOnly)
                Button("Zoom", systemImage: "magnifyingglass") { showingZoom = true }.labelStyle(.iconOnly)
                    .popover(isPresented: $showingZoom) {
                        HStack { Slider(value: $zoom, in: 0.5...3) { Text("Zoom") }; Button("Fit") { zoom = 1 } }.frame(width: 240).padding().presentationCompactAdaptation(.popover)
                    }
                Button("Instruction", systemImage: "square.and.pencil") {
                    if instructionFocused {
                        instructionFocused = false
                        showingInstruction = false
                    } else {
                        showingInstruction = true
                        instructionFocused = true
                    }
                }.labelStyle(.iconOnly)
            }.font(.subheadline)
            GeometryReader { viewport in
                if let image {
                    let scale = min(viewport.size.width / max(1, image.size.width), viewport.size.height / max(1, image.size.height)) * zoom
                    ScrollView([.horizontal, .vertical]) {
                        GeometryReader { geometry in
                        Image(uiImage: image).resizable().scaledToFit().accessibilityLabel("Live desktop browser page").accessibilityIdentifier("live-browser-image")
                            .overlay { if let point { Image(systemName: "scope").font(.title).foregroundStyle(NativeTheme.accent).position(x: point.x * geometry.size.width, y: point.y * geometry.size.height) } }
                            .onTapGesture { location in point = CGPoint(x: max(0,min(1,location.x / geometry.size.width)), y: max(0,min(1,location.y / geometry.size.height))); frozen = true; status = "Frozen reference · refresh if the page changes" }
                        }.frame(width: image.size.width * scale, height: image.size.height * scale)
                            .frame(minWidth: viewport.size.width, minHeight: viewport.size.height, alignment: .topLeading)
                    }.scrollBounceBehavior(.basedOnSize)
                } else { ContentUnavailableView("Desktop browser", systemImage: "rectangle.on.rectangle", description: Text(status)) }
            }.background(NativeTheme.surface)
            if pending != .null { Text(NativeChatLink.attributed(pending["question"].string)).font(.caption).lineLimit(3) }
            if pending["type"].string == "permission" {
                CompactPermissionActions(pending: pending, answer: decision).disabled(sending || !store.connected)
            }
            if showingInstruction || pending["type"].string == "question" {
                TextField("Tell the agent what to do…", text: $text, axis: .vertical)
                    .accessibilityIdentifier("live-browser-instruction").focused($instructionFocused)
                    .lineLimit(1...4).textFieldStyle(.roundedBorder).layoutPriority(1)
                HStack {
                    Button("Queue") { send("queue") }.buttonStyle(.borderedProminent).foregroundStyle(NativeTheme.background)
                    if (store.chats[chatID]?["status"].string ?? "") == "running" && (store.chats[chatID]?["chatControls"]["steering"].bool ?? false) { Button("Steer") { send("steer") }.buttonStyle(.bordered) }
                    if pending["type"].string == "question" { Button("Answer") { send("answer") }.buttonStyle(.bordered) }
                }.disabled(sending || frame == .null || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !store.connected)
            }
        }.padding(8).background(NativeTheme.background)
            .onAppear { text = store.draft("live:" + chatID).string }
            .onChange(of: text) { _, value in store.setDraft("live:" + chatID, .string(value)) }
            .onChange(of: selected) { _, _ in frame = .null; image = nil; point = nil; frozen = false }
            .onChange(of: store.connected) { _, connected in if !connected { frame = .null; image = nil; point = nil; frozen = false; status = "\(store.displayName) disconnected" } }
            .onChange(of: scenePhase) { _, phase in if phase != .active { frame = .null; image = nil; point = nil; frozen = false } }
            .task(id: selected) {
                while !Task.isCancelled {
                    if scenePhase == .active { await refresh() }
                    do { try await Task.sleep(for: .seconds(1)) } catch { return }
                }
            }
    }
    private func refresh() async {
        do {
            guard store.connected else { image = nil; frame = .null; status = "\(store.displayName) disconnected"; return }
            let result = try await store.request("browser.live.list", ["id": .string(chatID)])
            guard !Task.isCancelled else { return }; tabs = result["tabs"].array
            if frozen {
                if tabs.contains(where: { $0["id"] == frame["tabId"] }), Date().timeIntervalSince(receivedAt) < 30 { return }
                frozen = false; point = nil
            }
            let active = tabs.filter { !$0["playwrightActivity"]["id"].string.isEmpty }.max { $0["playwrightActivity"]["at"].int < $1["playwrightActivity"]["at"].int }
            let tab = tabs.first { $0["id"].string == selected } ?? active ?? tabs.first { $0["agentControlling"].bool } ?? tabs.first { $0["id"] == frame["tabId"] } ?? tabs.first
            guard let tab else { image = nil; frame = .null; status = "No loaded desktop browser tabs for this chat"; return }
            let next = try await store.request("browser.live.frame", ["id": .string(chatID), "tabId": tab["id"]])
            guard !Task.isCancelled, !frozen else { return }
            guard let encoded = next["image"].string.split(separator: ",", maxSplits: 1).last, let bytes = Data(base64Encoded: String(encoded)), let decoded = UIImage(data: bytes) else { throw NSError(domain: "LiveBrowser", code: 1, userInfo: [NSLocalizedDescriptionKey: "Invalid browser frame"]) }
            frame = next; receivedAt = Date(); image = decoded; point = nil; status = "Live · " + NativeHumanTime.text(next["capturedAt"].string)
        } catch { guard !Task.isCancelled else { return }; image = nil; frame = .null; status = error.localizedDescription }
    }
    private func decision(_ answer: String) {
        let requestID = pending["id"]; sending = true
        Task { defer { sending = false }; do { _ = try await store.request("chat.reply", ["id": .string(chatID), "requestId": requestID, "answer": .string(answer)]); await store.openChat(chatID) } catch { status = error.localizedDescription } }
    }
    private func send(_ mode: String) {
        let sent = text
        var args: [String: JSON] = ["id": .string(chatID), "frameId": frame["id"], "text": .string(sent), "mode": .string(mode), "requestId": pending["id"], "messageId": .string(UUID().uuidString)]
        if let point { args["point"] = .object(["x": .number(point.x), "y": .number(point.y)]) }
        sending = true
        Task { defer { sending = false }; do { _ = try await store.request("browser.live.instruct", args); if text == sent { text = "" }; frozen = false; _ = await store.openChat(chatID) } catch { status = error.localizedDescription } }
    }
}

struct NativeChatLink {
    // Keep question text literal except for validated chat references and their Markdown labels.
    static func attributed(_ text: String) -> AttributedString {
        let pattern = #"\[([^\]\n]+)\]\((proteus://[^\s<>()\[\]{}]+)\)|proteus://[^\s<>()\[\]{}]+"#
        guard let expression = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else { return AttributedString(text) }
        var result = AttributedString(), cursor = text.startIndex
        for match in expression.matches(in: text, range: NSRange(text.startIndex..., in: text)) {
            guard let range = Range(match.range, in: text) else { continue }
            result.append(AttributedString(String(text[cursor..<range.lowerBound])))
            let urlRange = Range(match.range(at: 2), in: text)
            let raw = String(text[urlRange ?? range])
            let value = urlRange == nil ? raw.trimmingCharacters(in: CharacterSet(charactersIn: ".,!;:")) : raw
            if let url = URL(string: value), parse(url) != nil {
                let label = Range(match.range(at: 1), in: text).map { String(text[$0]) } ?? value
                var linked = AttributedString(label); linked.link = url; result.append(linked)
                if urlRange == nil { result.append(AttributedString(String(raw.dropFirst(value.count)))) }
            } else { result.append(AttributedString(String(text[range]))) }
            cursor = range.upperBound
        }
        result.append(AttributedString(String(text[cursor...])))
        return result
    }
    static func url(host: String, id: String) -> URL? {
        guard UUID(uuidString: host) != nil, UUID(uuidString: id) != nil else { return nil }
        var components = URLComponents(); components.scheme = "proteus"; components.host = "chat"
        components.queryItems = [URLQueryItem(name: "host", value: host), URLQueryItem(name: "id", value: id)]
        return components.url
    }
    static func parse(_ url: URL) -> (host: String, id: String)? {
        guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false), components.scheme == "proteus", components.host == "chat", ["", "/"].contains(components.path), components.user == nil, components.password == nil, components.port == nil, components.fragment == nil else { return nil }
        let fields = components.queryItems ?? [], hosts = fields.filter { $0.name == "host" }, ids = fields.filter { $0.name == "id" }
        guard fields.count == 2, hosts.count == 1, ids.count == 1, let host = hosts.first?.value, let id = ids.first?.value, UUID(uuidString: host) != nil, UUID(uuidString: id) != nil else { return nil }
        return (host, id)
    }
}
struct NativeRunFilesView: View {
    let run: JSON
    let hostName: String
    static func paths(_ run: JSON) -> [(String, String)] {
        let workspace = run["schedule"]["workspace"]
        let record = run["storage"]["run"].string.isEmpty ? run["runPath"].string : run["storage"]["run"].string
        let session = run["storage"]["nativeSession"].string.isEmpty ? run["nativeSessionPath"].string : run["storage"]["nativeSession"].string
        return [("Proteus run record", record), ("Provider session folder", session), ("Starting folder", workspace["cwd"].string)] + workspace["additionalDirectories"].array.map { ("Additional workspace folder", $0.string) }
    }
    var body: some View {
        DisclosureGroup("Run files & folders") {
            Text("Paths on " + hostName).font(.caption).foregroundStyle(NativeTheme.muted)
            ForEach(Array(Self.paths(run).enumerated()), id: \.offset) { _, item in
                if !item.1.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(item.0).font(.caption.weight(.semibold)); Text(item.1).font(.caption.monospaced()).textSelection(.enabled)
                        Button("Copy path", systemImage: "doc.on.doc") { UIPasteboard.general.string = item.1 }.font(.caption)
                    }.padding(.vertical, 4)
                }
            }
        }.padding(12).background(NativeTheme.surface, in: RoundedRectangle(cornerRadius: 12))
    }
}

// Transcripts are read through the selected parent owner, never through a child
// session file or another top-level conversation. Selection cancels old reads.
private struct NativeSubagentConversation: View {
    let parentID: String
    let summaries: [JSON]
    @Binding var selected: String
    private var agent: JSON { summaries.first { $0["id"].string == selected } ?? .null }
    private func name(_ summary: JSON) -> String { summary["name"].string.isEmpty ? "Agent" : summary["name"].string }
    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                NativeStableMenu(key: summaries.map { $0["id"].string + name($0) }.joined(separator: "|") + "|" + selected) {
                    ForEach(summaries, id: \.self) { summary in
                        Button { selected = summary["id"].string } label: {
                            if selected == summary["id"].string { Label(name(summary), systemImage: "checkmark") }
                            else { Text(name(summary)) }
                        }
                    }
                } label: {
                    HStack(spacing: 6) { Text(name(agent)).font(.headline).lineLimit(1); Image(systemName: "chevron.up.chevron.down").font(.caption) }
                        .frame(minHeight: 44).contentShape(Rectangle())
                }.accessibilityIdentifier("agent-transcript-picker")
                Text(statusLabel(agent["status"].string)).font(.caption).foregroundStyle(NativeTheme.muted)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12)
            NativeSubagentTranscriptView(parentID: parentID, agentID: selected, latestRevision: ["eventCount", "eventRevision", "status"].map { agent[$0].pretty }.joined(separator: ":"))
                .id(selected)
        }
    }
}

private struct NativeSubagentTranscriptView: View {
    @Environment(RemoteStore.self) var store
    let parentID: String
    let agentID: String
    let latestRevision: String
    @State private var transcript = NativeSubagentTranscript()
    @State private var error: String?
    @State private var earlierRequest: Int?
    @State private var readingAnchor: String?
    @State private var renderedStart: String?
    @State private var followLatest = true
    @State private var latestRequested = false
    @State private var viewport = NativeScrollViewport()
    @State private var renderViewport = NativeMessageRenderViewport()

    var body: some View {
        let rows = transcript.rows
        let first = renderedStart.flatMap { id in rows.firstIndex { $0.id == id } } ?? max(0, rows.count - NativeHistoryWindow.pageCount)
        ScrollViewReader { scroll in
            VStack(spacing: 0) {
                HStack {
                    if first > 0 || transcript.earlier != nil {
                        Button("Earlier messages", systemImage: "arrow.up") {
                            followLatest = false
                            latestRequested = false
                            if first > 0 { renderedStart = rows[max(0, first - NativeHistoryWindow.olderPageCount)].id }
                            else { earlierRequest = transcript.earlier }
                        }.disabled(earlierRequest != nil).accessibilityIdentifier("agent-transcript-earlier")
                    }
                    if earlierRequest != nil { ProgressView().controlSize(.small).accessibilityLabel("Loading earlier messages") }
                    Spacer()
                    Button("Latest", systemImage: "arrow.down") {
                        latestRequested = true
                        followLatest = true
                        readingAnchor = "agent-transcript-end"
                        if let nativeScroll = viewport.scrollView, let snapshot = viewport.snapshot {
                            nativeScroll.setContentOffset(CGPoint(x: nativeScroll.contentOffset.x, y: snapshot.maxOffset), animated: false)
                        }
                        scroll.scrollTo("agent-transcript-end", anchor: .bottom)
                    }.accessibilityIdentifier("agent-transcript-latest")
                }.font(.caption).buttonStyle(.bordered).padding(.horizontal, 12).padding(.bottom, 8)
                if let error { Text(error).font(.caption).foregroundStyle(.orange).padding(.horizontal, 12) }
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 12) {
                        if transcript.truncated { Text("Some earlier details are outside the retained agent journal.").font(.caption).foregroundStyle(NativeTheme.muted) }
                        if !transcript.loaded && error == nil { ProgressView().accessibilityLabel("Loading agent conversation") }
                        if transcript.loaded && rows.isEmpty { Text("This provider has not exposed a transcript.").foregroundStyle(NativeTheme.muted) }
                        ForEach(rows.dropFirst(first)) { row in
                            transcriptRow(row).id(row.id)
                        }
                        Color.clear.frame(height: 1).id("agent-transcript-end")
                    }
                    .scrollTargetLayout()
                    .padding(12)
                    .coordinateSpace(name: "conversation-content")
                    .background(NativeScrollProbe(command: nil, followBottom: followLatest, viewport: viewport, onSnapshot: { renderViewport.update($0) }, onInteraction: { reading in
                        // A settled pan callback can arrive after Latest was tapped.
                        // Only the start of a new gesture takes back scroll control.
                        if reading { latestRequested = false; followLatest = false }
                        else { followLatest = latestRequested || (viewport.snapshot?.atEnd ?? false) }
                    }))
                }.scrollPosition(id: $readingAnchor).accessibilityIdentifier("agent-transcript-scroll")
                .onChange(of: transcript.loaded) { _, loaded in
                    if loaded { scroll.scrollTo("agent-transcript-end", anchor: .bottom) }
                }
                .task(id: earlierRequest) {
                    guard let before = earlierRequest else { return }
                    await load(before: before)
                    if !Task.isCancelled && earlierRequest == before { earlierRequest = nil }
                }
            }
        }.task(id: latestRevision) { await load() }
    }

    @ViewBuilder private func transcriptRow(_ row: NativeSubagentTranscript.Row) -> some View {
        if row.role == "tool" || row.tool != .null {
            DisclosureGroup {
                let output = row.tool["output"].string
                let detail = [row.text, output == row.text ? "" : output, row.tool["error"].string].filter { !$0.isEmpty }
                Text(detail.joined(separator: "\n\n"))
                    .font(.caption.monospaced()).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading).padding(.top, 6)
            } label: {
                Label(row.tool["summary"].string.isEmpty ? "Tool output" : row.tool["summary"].string, systemImage: "terminal").font(.caption.weight(.semibold))
            }.padding(10).background(NativeTheme.surface, in: RoundedRectangle(cornerRadius: 8))
        } else {
            let role = row.streaming ? "assistant · streaming" : (row.role.isEmpty ? "system" : row.role)
            MessageView(role: role, text: row.text, runID: parentID, timestamp: row.timestamp, renderViewport: renderViewport, rendersMarkdown: row.needsMarkdown)
        }
    }

    @MainActor private func load(before: Int? = nil) async {
        do {
            var args: [String: JSON] = ["id": .string(parentID), "agentId": .string(agentID)]
            if let before { args["beforeEvent"] = .number(Double(before)) }
            let result = try await store.readChat(args)
            guard !Task.isCancelled else { return }
            guard result["id"].string == agentID else { throw RemoteError(message: "This owner version does not provide agent transcripts.") }
            transcript.merge(result, older: before != nil)
            let rows = transcript.rows
            if before != nil || renderedStart != nil && !rows.contains(where: { $0.id == renderedStart }) {
                renderedStart = rows.first?.id
            } else if renderedStart == nil {
                renderedStart = rows.suffix(NativeHistoryWindow.pageCount).first?.id
            }
            error = nil
        } catch { if !Task.isCancelled { self.error = error.localizedDescription } }
    }
}

extension MessageView {
    fileprivate func openAttachment(_ item: JSON) {
        guard let index = sentAttachments.firstIndex(of: item) else { return }
        attachmentPreviewIndex = index
    }
}
