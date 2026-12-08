import SwiftUI
import QuickLook
import ImageIO

@MainActor enum NativeReferenceClipboard {
    private static var content: (owner: String, date: Date, entries: [JSON])?
    static func copy(owner: String, entries: [JSON]) { content = (owner, Date(), Array(entries.prefix(20))) }
    static func entries(for owner: String?) -> [JSON] {
        guard let content, content.owner == owner, Date().timeIntervalSince(content.date) < 600 else { return [] }
        return content.entries
    }
    static func icon(_ kind: String) -> String {
        switch kind {
        case "folder": "folder"
        case "image": "photo"
        case "code": "doc.text"
        case "markdown", "pdf": "doc.richtext"
        default: "doc"
        }
    }
}

struct NativeReferenceDraft: View {
    @Binding var items: [JSON]
    var body: some View {
        ForEach(items, id: \.self) { item in
            HStack {
                Label(item["name"].string, systemImage: NativeReferenceClipboard.icon(item["kind"].string)).lineLimit(1)
                Spacer(minLength: 4)
                Button("Remove " + item["name"].string, systemImage: "xmark.circle") { items.removeAll { $0 == item } }.labelStyle(.iconOnly).buttonStyle(.plain)
            }.font(.caption)
        }
    }
}

struct NativeWorkspaceReferenceViewer: View {
    @Environment(RemoteStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let chatID: String
    let item: JSON
    @State private var preview: JSON = .null
    @State private var failure = ""
    @State private var height: CGFloat = 1

    var body: some View {
        NavigationStack {
            reader.navigationTitle(item["name"].string).navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } } }
                .task {
                    do { preview = try await store.request("chat.file-reference", ["id": .string(chatID), "referenceId": item["id"]]) }
                    catch { if !Task.isCancelled { failure = error.localizedDescription } }
                }
        }
    }
    @ViewBuilder private var reader: some View {
        if !failure.isEmpty { ContentUnavailableView("Reference unavailable", systemImage: "doc.badge.ellipsis", description: Text(failure)) }
        else if preview == .null { ProgressView() }
        else if preview["kind"].string == "folder" { NativeFileBrowser(workspaceID: preview["workspaceId"].string, initialLocation: preview) }
        else {
            let document = preview["document"]
            let type = document["mediaType"].string
            if let encoded = document["dataURL"].string.split(separator: ",", maxSplits: 1).last, let data = Data(base64Encoded: String(encoded)) {
                if type.hasPrefix("image/"), let image = UIImage(data: data) { BackdropImagePreview(image: image, imageLabel: item["name"].string) { dismiss() } }
                else if type == "application/pdf" { NativeFilePDF(data: data) }
            } else if type == "text/markdown" {
                ScrollView { MarkdownView(text: document["content"].string, runID: "", store: store, height: $height).frame(height: max(height, 1)).padding() }
            } else {
                ScrollView { Text(document["content"].string).font(.system(.body, design: .monospaced)).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading).padding() }
            }
        }
    }
}

struct NativeStoredAttachmentViewer: View {
    @Environment(RemoteStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let chatID: String
    let items: [JSON]
    @State var index: Int
    @State private var file: URL?
    @State private var image: UIImage?
    @State private var failure: String?
    @State private var retry = 0
    private var item: JSON { items.indices.contains(index) ? items[index] : .null }
    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                HStack {
                    Text(item["name"].string).font(.headline).lineLimit(2)
                    Text(fileDetails(item)).font(.caption).foregroundStyle(NativeTheme.muted).lineLimit(3)
                    Spacer(minLength: 0)
                }.padding(12)
                if let image { BackdropImagePreview(image: image, imageLabel: "Attachment image preview", step: step) { dismiss() } }
                else if let file { NativeAttachmentQuickLook(url: file).id(file) }
                else if let failure { ContentUnavailableView { Label("Couldn’t open sent attachment", systemImage: "doc.badge.ellipsis") } description: { Text(failure) } actions: { Button("Retry") { retry += 1 } } }
                else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
            }.background(NativeTheme.background).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItemGroup(placement: .topBarLeading) {
                    Button { step(-1) } label: { Image(systemName: "chevron.left").frame(width: 44, height: 44) }.disabled(index <= 0).accessibilityLabel("Previous attachment").keyboardShortcut(.leftArrow, modifiers: [])
                    Button { step(1) } label: { Image(systemName: "chevron.right").frame(width: 44, height: 44) }.disabled(index + 1 >= items.count).accessibilityLabel("Next attachment").keyboardShortcut(.rightArrow, modifiers: [])
                }
                ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } }
            }
            .simultaneousGesture(DragGesture(minimumDistance: 80).onEnded { value in if abs(value.translation.width) > abs(value.translation.height) * 2 { step(value.translation.width < 0 ? 1 : -1) } }, including: image == nil ? .all : .none)
            .task(id: "\(index):\(retry)") {
                file = nil; image = nil; failure = nil
                do {
                    let url = try await store.attachmentFile(chatID: chatID, sha256: item["sha256"].string, name: item["name"].string)
                    try Task.checkCancellation()
                    if item["mediaType"].string.hasPrefix("image/"), let source = CGImageSourceCreateWithURL(url as CFURL, nil),
                       let thumbnail = CGImageSourceCreateThumbnailAtIndex(source, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: 4096] as CFDictionary) {
                        image = UIImage(cgImage: thumbnail)
                    } else { file = url }
                }
                catch is CancellationError { }
                catch { if !Task.isCancelled { failure = error.localizedDescription } }
            }
        }
    }
    private func step(_ direction: Int) { let next = index + direction; if items.indices.contains(next) { index = next } }
    private func fileDetails(_ item: JSON) -> String {
        var values: [String] = []
        if let date = ProviderAllowance.date(item["createdAt"].string) { values.append("Created " + nativeTimestamp(date)) }
        if let date = ProviderAllowance.date(item["modifiedAt"].string) { values.append("Modified " + nativeTimestamp(date)) }
        if item["size"].int > 0 { values.append(ByteCountFormatter.string(fromByteCount: Int64(item["size"].int), countStyle: .file)) }
        return values.joined(separator: " · ")
    }
}

private struct NativeAttachmentQuickLook: UIViewControllerRepresentable {
    let url: URL
    func makeCoordinator() -> Coordinator { Coordinator(url) }
    func makeUIViewController(context: Context) -> QLPreviewController { let controller = QLPreviewController(); controller.dataSource = context.coordinator; return controller }
    func updateUIViewController(_ controller: QLPreviewController, context: Context) { context.coordinator.url = url; controller.reloadData() }
    final class Coordinator: NSObject, QLPreviewControllerDataSource {
        var url: URL
        init(_ url: URL) { self.url = url }
        func numberOfPreviewItems(in controller: QLPreviewController) -> Int { 1 }
        func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem { url as NSURL }
    }
}
