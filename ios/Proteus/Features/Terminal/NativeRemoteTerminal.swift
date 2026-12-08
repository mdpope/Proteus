import SwiftUI
import WebKit

struct NativeTerminalReference: Equatable {
    let id: String
    let title: String

    init?(id: String, title: String) {
        guard !id.isEmpty, id.utf8.count <= 256 else { return nil }
        self.id = id
        self.title = title.isEmpty ? "Terminal" : title
    }

    init?(_ session: JSON) {
        let title = session["title"].string
        self.init(id: session["id"].string, title: title.isEmpty ? session["name"].string : title)
    }
}

struct NativeTerminalPicker: View {
    let owner: RemoteStore
    var workspaceID: String? = nil
    let onOpen: (NativeTerminalReference) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var options: JSON = .null
    @State private var sessionID = ""
    @State private var profileID = ""
    @State private var rootID = ""
    @State private var directory = ""
    @State private var busy = false
    @State private var issue: String?

    private var existing: [JSON] { options["sessions"].array.filter { NativeTerminalReference($0) != nil } }
    private var profiles: [JSON] { options["profiles"]["profiles"].array }
    private var roots: [JSON] { options["roots"].array }
    private var canOpen: Bool {
        owner.connected && options != .null && !busy && issue == nil
            && (!sessionID.isEmpty || !profileID.isEmpty)
    }

    var body: some View {
        NavigationStack {
            NativeForm {
                Section { Label(owner.displayName, systemImage: "desktopcomputer") }
                if options != .null {
                    Picker("Session", selection: $sessionID) {
                        Text("New shell").tag("")
                        ForEach(existing, id: \.self) { row in
                            Text(NativeTerminalReference(row)?.title ?? "Terminal").tag(row["id"].string)
                        }
                    }
                    if sessionID.isEmpty {
                        Picker("Profile", selection: $profileID) {
                            ForEach(profiles, id: \.self) { row in Text(row["name"].string).tag(row["id"].string) }
                        }
                        Picker("Starting folder", selection: $rootID) {
                            Text("Profile default").tag("")
                            ForEach(roots, id: \.self) { row in Text(row["path"].string).tag(row["id"].string) }
                        }.onChange(of: rootID) { _, _ in directory = "" }
                        if !rootID.isEmpty {
                            TextField("Relative subfolder", text: $directory)
                                .autocorrectionDisabled().textInputAutocapitalization(.never)
                        }
                    } else if let selected = existing.first(where: { $0["id"].string == sessionID }) {
                        Text(selected["cwd"].string).font(.footnote).foregroundStyle(.secondary)
                    }
                }
                if let issue { Text(issue).foregroundStyle(.secondary) }
                if busy { ProgressView() }
                else if issue != nil { Button("Refresh sessions") { Task { await load() } } }
            }.navigationTitle("Open terminal")
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(busy) }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Open") { Task { await open() } }.disabled(!canOpen)
                            .accessibilityIdentifier("remote-terminal-open")
                    }
                }
        }.interactiveDismissDisabled(busy)
            .task { owner.resumeIfSuspended(); await load() }
    }

    private func load() async {
        guard !busy else { return }
        busy = true; issue = nil
        defer { busy = false }
        do {
            let available = try await owner.request("terminal.options")
            guard !Task.isCancelled else { return }
            options = available
            if !existing.contains(where: { $0["id"].string == sessionID }) { sessionID = "" }
            if !profiles.contains(where: { $0["id"].string == profileID }) { profileID = profiles.first?["id"].string ?? "" }
            if !roots.contains(where: { $0["id"].string == rootID }) {
                rootID = roots.first(where: { $0["workspaceId"].string == workspaceID })?["id"].string ?? ""
            }
        } catch { if !Task.isCancelled { issue = error.localizedDescription } }
    }

    private func open() async {
        guard canOpen else { return }
        busy = true
        defer { busy = false }
        do {
            let session: JSON
            if sessionID.isEmpty {
                session = try await owner.request("terminal.create", [
                    "profileId": .string(profileID), "rootId": .string(rootID),
                    "directory": .string(rootID.isEmpty ? "" : directory),
                ])
            } else {
                session = existing.first(where: { $0["id"].string == sessionID }) ?? .null
            }
            guard let reference = NativeTerminalReference(session) else { throw RemoteError(message: "The terminal session is unavailable. Refresh sessions.") }
            onOpen(reference)
            dismiss()
        } catch {
            issue = sessionID.isEmpty ? "Could not confirm the new shell. Refresh sessions before trying again. " + error.localizedDescription : error.localizedDescription
        }
    }
}

struct NativeRemoteTerminalView: View {
    let owner: RemoteStore
    let terminal: NativeTerminalReference
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.nativePhoneAreaActive) private var areaActive
    @State private var surface = NativeTerminalSurface()
    @State private var session: JSON = .null
    @State private var refreshing = false
    @State private var problem: String?
    @State private var input = ""
    @State private var queuedInput = ""
    @State private var writing = false
    @State private var refreshID = UUID()
    @State private var showHistory = false
    @FocusState private var composing: Bool

    private var visible: Bool { areaActive && scenePhase == .active }
    private var mayRead: Bool { visible && owner.connected && surface.ready }
    private var mayType: Bool { mayRead && !refreshing && problem == nil && session["status"].string == "running" }
    private var status: String {
        if !owner.connected { return "Offline" }
        if refreshing || session == .null { return "Connecting" }
        if session["status"].string == "running" { return "Connected" }
        return session["exitCode"] == .null ? "Shell ended" : "Shell exited (\(session["exitCode"].int))"
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Label(terminal.title, systemImage: "terminal").lineLimit(1)
                Spacer()
                Text(owner.displayName + " · " + status).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                Button("Terminal output history", systemImage: "clock.arrow.circlepath") {
                    composing = false
                    showHistory = true
                }.labelStyle(.iconOnly).disabled(!mayType)
            }.padding(.horizontal, 12).frame(minHeight: 44)
            NativeTerminalCanvas(surface: surface, onInput: send)
            if let issue = surface.failure ?? problem {
                HStack {
                    Text(issue).font(.caption)
                    Spacer()
                    Button("Reconnect") {
                        problem = nil
                        owner.resumeIfSuspended()
                        if surface.failure != nil { surface.reload() }
                        refreshID = UUID()
                    }
                }.padding(10)
            }
            ScrollView(.horizontal) {
                HStack(spacing: 14) {
                    key("Esc", "\u{1b}")
                    key("Tab", "\t")
                    key("Ctrl-C", "\u{03}")
                    key("Ctrl-D", "\u{04}")
                    key("←", "\u{1b}[D", label: "Left arrow")
                    key("↑", "\u{1b}[A", label: "Up arrow")
                    key("↓", "\u{1b}[B", label: "Down arrow")
                    key("→", "\u{1b}[C", label: "Right arrow")
                }.padding(.horizontal, 12).frame(minHeight: 36)
            }.disabled(!mayType)
            HStack {
                TextField("Terminal input", text: $input)
                    .font(.system(.body, design: .monospaced))
                    .autocorrectionDisabled().textInputAutocapitalization(.never)
                    .submitLabel(.send).focused($composing).onSubmit(submit)
                    .accessibilityIdentifier("remote-terminal-input")
                Button("Send", action: submit).disabled(!mayType).accessibilityIdentifier("remote-terminal-send")
            }.padding(.horizontal, 12).frame(minHeight: 44).disabled(!mayType)
        }
        .onAppear { owner.resumeIfSuspended() }
        .onChange(of: visible) { _, isVisible in if !isVisible { queuedInput = ""; composing = false } }
        .onChange(of: owner.connected) { _, connected in
            if !connected { queuedInput = ""; composing = false }
            else if !writing { problem = nil }
        }
        .task(id: "\(mayRead):\(refreshID)") {
            guard mayRead else { return }
            await readOutput()
        }
        .sheet(isPresented: $showHistory) { NativeTerminalHistory(owner: owner, terminal: terminal) }
        .onDisappear { queuedInput = "" }
    }

    private func key(_ title: String, _ bytes: String, label: String? = nil) -> some View {
        Button(title) { send(bytes) }.font(.system(.callout, design: .monospaced))
            .frame(minWidth: 32, minHeight: 36).accessibilityLabel(label ?? title)
    }

    private func readOutput() async {
        var cursor: JSON?
        refreshing = true
        defer { refreshing = false }
        do {
            while !Task.isCancelled && mayRead {
                var args: [String: JSON] = ["id": .string(terminal.id)]
                args["cursor"] = cursor
                let frame = try await owner.request("terminal.read", args)
                guard !Task.isCancelled, mayRead else { return }
                let next = frame["session"]
                guard next["id"].string == terminal.id, frame["cursor"] != .null else {
                    throw RemoteError(message: "The host returned a different terminal session.")
                }
                try await surface.render(frame, first: cursor == nil)
                guard !Task.isCancelled, mayRead else { return }
                session = next; cursor = frame["cursor"]; refreshing = false
                if next["status"].string != "running", !frame["more"].bool { return }
                if !frame["more"].bool { try await Task.sleep(for: .milliseconds(250)) }
            }
        } catch {
            if !Task.isCancelled && visible { problem = error.localizedDescription; queuedInput = "" }
        }
    }

    private func submit() {
        if send(input + "\r") { input = "" }
    }

    @discardableResult private func send(_ data: String) -> Bool {
        guard mayType, !data.isEmpty else { return false }
        guard queuedInput.utf8.count + data.utf8.count <= 64 * 1024 else {
            problem = "Terminal input exceeds 64 KiB. Reconnect before sending more input."
            queuedInput = ""
            return false
        }
        queuedInput += data
        guard !writing else { return true }
        writing = true
        Task {
            defer { writing = false }
            while mayType && !queuedInput.isEmpty {
                let next = queuedInput
                queuedInput = ""
                do { _ = try await owner.request("terminal.input", ["id": .string(terminal.id), "data": .string(next)]) }
                catch {
                    queuedInput = ""
                    problem = "Terminal input was interrupted. Check the shell before trying again. " + error.localizedDescription
                    return
                }
            }
        }
        return true
    }
}

private struct NativeTerminalHistory: View {
    let owner: RemoteStore
    let terminal: NativeTerminalReference
    @Environment(\.dismiss) private var dismiss
    @State private var page: JSON = .null
    @State private var newer: [JSON] = []
    @State private var loading = false
    @State private var issue: String?

    var body: some View {
        NavigationStack {
            VStack {
                if let issue { Text(issue).font(.footnote).padding() }
                else if loading { ProgressView("Loading output") }
                else if page != .null {
                    let size = page["size"].int, start = page["start"].int, end = page["end"].int
                    Text(size == 0 ? "No output recorded" : "Bytes \(start + 1)–\(end) of \(size)")
                        .font(.footnote).foregroundStyle(.secondary)
                    if page["partial"].bool { Text("Available output only").font(.caption).foregroundStyle(.secondary) }
                }
                ScrollView([.vertical, .horizontal]) {
                    Text(page["data"].string).font(.system(.callout, design: .monospaced))
                        .textSelection(.enabled).padding(12)
                }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                HStack {
                    Button("Earlier") {
                        let boundary = page["end"]
                        Task { if await load(before: page["start"]) { newer.append(boundary) } }
                    }.disabled(loading || page["start"].int == 0)
                    Button("Newer") {
                        guard let boundary = newer.last else { return }
                        Task { if await load(before: boundary) { newer.removeLast() } }
                    }.disabled(loading || newer.isEmpty)
                    Button("Latest") { Task { if await load() { newer = [] } } }.disabled(loading)
                }.buttonStyle(.bordered).padding()
            }.navigationTitle("Terminal output history").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }.task { _ = await load() }
    }

    private func load(before: JSON? = nil) async -> Bool {
        guard !loading else { return false }
        loading = true; issue = nil
        defer { loading = false }
        do {
            var args: [String: JSON] = ["id": .string(terminal.id), "archive": .bool(true)]
            args["before"] = before
            let result = try await owner.request("terminal.read", args)
            guard !Task.isCancelled, result["start"] != .null else { return false }
            page = result
            return true
        } catch {
            if !Task.isCancelled { page = .null; issue = error.localizedDescription }
            return false
        }
    }
}

private struct NativeTerminalCanvas: UIViewRepresentable {
    let surface: NativeTerminalSurface
    let onInput: (String) -> Bool

    func makeCoordinator() -> NativeTerminalSurface { surface }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(surface, name: "terminalInput")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = surface
        view.allowsLinkPreview = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        surface.webView = view
        surface.reload()
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) { surface.onInput = onInput }

    static func dismantleUIView(_ view: WKWebView, coordinator: NativeTerminalSurface) {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "terminalInput")
        view.stopLoading()
        coordinator.onInput = nil
        coordinator.webView = nil
    }
}

@MainActor @Observable private final class NativeTerminalSurface: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
    @ObservationIgnored weak var webView: WKWebView?
    @ObservationIgnored var onInput: ((String) -> Bool)?
    private(set) var ready = false
    private(set) var failure: String?
    @ObservationIgnored private var loadID = UUID()

    func reload() {
        loadID = UUID(); ready = false; failure = nil
        webView?.loadHTMLString(Self.page, baseURL: nil)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.targetFrame?.isMainFrame == true && action.request.url?.absoluteString == "about:blank" ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        let id = loadID
        Task {
            do {
                guard let resource = Bundle.main.url(forResource: "ghostty", withExtension: "js", subdirectory: "terminal") else {
                    throw RemoteError(message: "The terminal renderer is missing from this build.")
                }
                let source = try String(contentsOf: resource, encoding: .utf8)
                _ = try await webView.callAsyncJavaScript("return await initializeTerminal(source)", arguments: ["source": source], contentWorld: .page)
                if id == loadID, self.webView === webView { ready = true }
            } catch {
                if id == loadID, self.webView === webView { failure = error.localizedDescription }
            }
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        ready = false
        failure = "The terminal display stopped. Reconnect to view the same shell."
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard ready, message.webView === webView, message.frameInfo.isMainFrame,
              let input = message.body as? String, input.utf8.count <= 64 * 1024 else { return }
        _ = onInput?(input)
    }

    func render(_ frame: JSON, first: Bool) async throws {
        guard ready, let webView else { throw RemoteError(message: "The terminal display is unavailable.") }
        let session = frame["session"]
        let arguments: [String: Any] = [
            "text": frame["data"].string, "reset": first || frame["reset"].bool,
            "cols": max(2, min(500, session["cols"].int)), "rows": max(1, min(300, session["rows"].int)),
            "fontSize": max(10, min(24, session["appearance"]["fontSize"].int)),
        ]
        _ = try await webView.callAsyncJavaScript(
            "applyTerminalFrame(text, reset, cols, rows, fontSize)", arguments: arguments, contentWorld: .page
        )
    }

    private static let page = """
    <!doctype html><html><head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline'; connect-src data:;">
    <style>html,body{margin:0;background:#101217;color:white;height:100%} #terminal{width:max-content;min-width:100%;min-height:100%}</style>
    </head><body><div id="terminal" aria-label="Terminal output"></div><script>
    let module, ghostty, term, applying = false;
    async function initializeTerminal(source) {
        const url = URL.createObjectURL(new Blob([source], {type:'text/javascript'}));
        try {
            module = await import(url);
            ghostty = await module.Ghostty.load();
        } finally { URL.revokeObjectURL(url); }
        return true;
    }
    function applyTerminalFrame(text, reset, cols, rows, fontSize) {
        applying = true;
        try {
            if (!term) {
                term = new module.Terminal({ghostty, cols, rows, fontSize, cursorBlink: true});
                term.open(document.getElementById('terminal'));
                term.onData(data => { if (!applying) window.webkit.messageHandlers.terminalInput.postMessage(data); });
            }
            if (term.cols !== cols || term.rows !== rows) term.resize(cols, rows);
            if (reset) term.reset();
            if (text) term.write(text);
        } finally { applying = false; }
    }
    </script></body></html>
    """
}
