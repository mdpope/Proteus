import Observation
import SwiftUI
import WebKit

@MainActor @Observable
final class NativeRemoteDesktopSessions {
    var tabs: [String: NativeRemoteDesktopTab] = [:]
}

struct NativeRemoteDesktopView: View {
    @EnvironmentObject private var life: LifeStore
    @Environment(\.scenePhase) private var scene
    let session: NativeRemoteDesktopTab
    let onTitle: (String) -> Void

    var body: some View {
        Group {
            if let page = session.page {
                if let failure = session.viewerFailure {
                    ContentUnavailableView {
                        Label("Remote Desktop unavailable", systemImage: "desktopcomputer.trianglebadge.exclamationmark")
                    } description: {
                        Text(failure)
                    } actions: {
                        Button("Disconnect") { Task { await session.disconnect(life: life) } }
                    }
                } else if session.fullScreen {
                    NativeTheme.background
                } else {
                    viewer(page)
                }
            } else {
                NativeList {
                    Section("Shared computers") {
                        if let retryAt = session.retryAt {
                            Text("Connection limit reached. Connect available in \(retryAt, style: .timer).")
                                .foregroundStyle(.orange)
                        } else if let error = session.error { Text(error).foregroundStyle(.orange) }
                        if session.connecting { ProgressView("Connecting…") }
                        if session.disconnecting { ProgressView("Ending session") }
                        if !session.loaded && session.error == nil { ProgressView("Loading computers") }
                        if session.loaded && session.computers.isEmpty && session.error == nil {
                            Text("No computers are shared with this Life account. On the desktop, choose Share with my other devices.").foregroundStyle(.secondary)
                        }
                        ForEach(session.computers, id: \.self) { computer in
                            Button {
                                Task { await session.connect(computer, life: life) }
                            } label: {
                                HStack {
                                    Label(computer["name"].string, systemImage: "desktopcomputer")
                                    Spacer()
                                    Text("Connect")
                                }
                            }.disabled(session.connecting || session.disconnecting || session.retryAt != nil)
                        }
                    }
                }.refreshable { await session.load(life: life) }
            }
        }
        .fullScreenCover(isPresented: Binding(get: { session.fullScreen }, set: { session.fullScreen = $0 })) {
            if let page = session.page {
                viewer(page)
                    .persistentSystemOverlays(.hidden)
                    .interactiveDismissDisabled()
            }
        }
        .task { if !session.loaded { await session.load(life: life) } }
        .task(id: session.retryAt) { await session.waitForRetry() }
        .onChange(of: session.name) { _, name in onTitle(name.isEmpty ? "Remote Desktop" : name) }
        .onChange(of: session.viewerFailure) { _, failure in if failure != nil { session.fullScreen = false } }
        .onDisappear { session.pause() }
        .onChange(of: scene) { _, phase in if phase != .active { session.pause() } }
    }

    private func viewer(_ page: WKWebView) -> some View {
        Color.clear
            .background {
                NativeRemoteDesktopPage(page: page)
                    .ignoresSafeArea(edges: session.fullScreen ? .all : [])
                    .opacity(session.viewerReady ? 1 : 0)
            }
            .overlay {
                if session.loadingViewer {
                    ProgressView("Opening Remote Desktop…")
                        .padding(12)
                        .background(NativeTheme.surface, in: RoundedRectangle(cornerRadius: 8))
                        .allowsHitTesting(false)
                }
            }
            .overlay(alignment: .top) {
                if session.toolbarCollapsed {
                    Button {
                        session.revealToolbar()
                    } label: {
                        Image(systemName: "chevron.compact.down")
                            .font(.body.weight(.semibold))
                            .offset(y: -2)
                            .frame(width: 88, height: 28)
                            .background(NativeTheme.surface, in: UnevenRoundedRectangle(bottomLeadingRadius: 8, bottomTrailingRadius: 8))
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(NativeTheme.accent)
                    .accessibilityLabel("Show Remote Desktop controls")
                    .onHover { if $0 { session.revealToolbar() } }
                    .simultaneousGesture(DragGesture(minimumDistance: 5).onChanged {
                        if $0.translation.height > 0 { session.revealToolbar() }
                    })
                }
            }
            .task {
                do {
                    while !Task.isCancelled {
                        try await Task.sleep(for: session.preview == nil ? .seconds(1) : .seconds(15))
                        session.capturePreview()
                    }
                } catch { /* The viewer left the screen. */ }
            }
    }
}

@MainActor @Observable
final class NativeRemoteDesktopTab: NSObject, WKNavigationDelegate, WKScriptMessageHandler, UIGestureRecognizerDelegate {
    let account: String
    private(set) var computers: [JSON] = []
    private(set) var loaded = false
    private(set) var connecting = false
    private(set) var loadingViewer = false
    private(set) var viewerReady = false
    private(set) var disconnecting = false
    private(set) var error: String?
    private(set) var retryAt: Date?
    private(set) var viewerFailure: String?
    private(set) var name = ""
    private(set) var page: WKWebView?
    private(set) var preview: UIImage?
    var fullScreen = false
    private(set) var toolbarCollapsed = false
    private var capturingPreview = false
    private var lastPreviewAt = Date.distantPast
    private var sessionID: String?
    private var origin: URL?
    private weak var viewerLife: LifeStore?
    private var closed = false

    init(account: String) { self.account = account }

    private func current(_ life: LifeStore) -> Bool { !closed && account == life.accountIdentity }

    func load(life: LifeStore) async {
        guard current(life) else { return }
        do {
            let catalog = try await life.appRequest("/remote-desktop")
            guard current(life), !Task.isCancelled else { return }
            computers = catalog["shared"].array
            error = nil
        } catch {
            guard current(life), !Task.isCancelled else { return }
            self.error = life.display(error)
        }
        loaded = true
    }

    func connect(_ computer: JSON, life: LifeStore) async {
        guard current(life), !connecting, !disconnecting, page == nil, retryAt == nil,
              let device = UUID(uuidString: computer["id"].string) else { return }
        connecting = true
        defer { connecting = false }
        do {
            let client = UIDevice.current.userInterfaceIdiom == .pad ? "Proteus iPad" : "Proteus iPhone"
            let session = try await life.appRequest("/remote-desktop/devices/" + device.uuidString.lowercased() + "/sessions",
                                                    method: "POST", body: .object(["client": .string(client)]))
            let id = session["id"].string
            guard UUID(uuidString: id) != nil else {
                throw RemoteError(message: "Remote Desktop returned an invalid session.")
            }
            guard current(life), !Task.isCancelled,
                  let url = NativeRemoteDesktopAddress.entry(session["url"].string) else {
                await end(id, life: life)
                if current(life), !Task.isCancelled {
                    throw RemoteError(message: "Remote Desktop returned an invalid viewer address.")
                }
                return
            }
            do {
                try open(url, life: life)
            } catch {
                await end(id, life: life)
                throw error
            }
            sessionID = id
            name = computer["name"].string
            error = nil
        } catch let failure as LifeHTTPError where failure.status == 429 {
            guard current(life) else { return }
            error = nil
            retryAt = .now.addingTimeInterval(TimeInterval(max(1, failure.retryAfter ?? 60)))
        } catch { if current(life) { self.error = life.display(error) } }
    }

    func waitForRetry() async {
        guard let retryAt else { return }
        do { try await Task.sleep(for: .seconds(max(0, retryAt.timeIntervalSinceNow))) }
        catch { return }
        if self.retryAt == retryAt { self.retryAt = nil }
    }

    func close(life: LifeStore) async {
        closed = true
        await disconnect(life: life)
    }

    func invalidate() {
        closed = true
        clearViewer()
    }

    func revealToolbar() {
        page?.evaluateJavaScript("document.dispatchEvent(new Event('proteus-desktop-reveal-toolbar'))",
                                 in: nil, in: .defaultClient, completionHandler: nil)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "proteusDesktopToolbar", message.webView === page, message.frameInfo.isMainFrame else { return }
        if message.body as? String == "ready" {
            viewerReady = true
            loadingViewer = false
            return
        }
        guard let collapsed = message.body as? Bool, toolbarCollapsed != collapsed else { return }
        toolbarCollapsed = collapsed
    }

    func pause() {
        page?.evaluateJavaScript("document.dispatchEvent(new Event('proteus-desktop-pause'))", completionHandler: nil)
    }

    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive event: UIEvent) -> Bool {
        // iPadOS delivers trackpad pinch as a transform. WebKit owns direct touch gestures.
        event.type == .transform
    }

    @objc private func trackpadPinched(_ gesture: UIPinchGestureRecognizer) {
        guard let page, gesture.view === page, gesture.state == .began || gesture.state == .changed else { return }
        let scale = gesture.scale
        gesture.scale = 1
        guard scale.isFinite, scale > 0, scale != 1 else { return }
        let point = gesture.location(in: page)
        guard page.bounds.contains(point) else { return }
        page.callAsyncJavaScript(
            "document.dispatchEvent(new CustomEvent('proteus-desktop-trackpad-pinch', {detail: {scale, x, y}}));",
            arguments: ["scale": scale, "x": point.x, "y": point.y], in: nil, in: .defaultClient, completionHandler: nil
        )
    }

    func capturePreview() {
        guard UIApplication.shared.applicationState == .active, !capturingPreview, viewerFailure == nil,
              Date().timeIntervalSince(lastPreviewAt) >= 5,
              let page, page.window != nil, !page.isLoading, page.bounds.width > 20, page.bounds.height > 20 else { return }
        capturingPreview = true
        let configuration = WKSnapshotConfiguration()
        configuration.snapshotWidth = 320
        configuration.afterScreenUpdates = false
        // Keep a small in-memory image with the live tab, and discard it with the session.
        page.takeSnapshot(with: configuration) { [weak self, weak page] image, _ in
            guard let self, let page, self.page === page else { return }
            capturingPreview = false
            guard let image, viewerFailure == nil else { return }
            preview = image
            lastPreviewAt = Date()
        }
    }

    func disconnect(life: LifeStore) async {
        guard !disconnecting else { return }
        disconnecting = true
        let id = sessionID
        clearViewer()
        if let id { await end(id, life: life) }
        disconnecting = false
    }

    private func clearViewer() {
        pause()
        page?.stopLoading()
        page?.navigationDelegate = nil
        page?.configuration.userContentController.removeScriptMessageHandler(forName: "proteusDesktopToolbar", contentWorld: .defaultClient)
        page = nil
        loadingViewer = false
        viewerReady = false
        preview = nil
        capturingPreview = false
        lastPreviewAt = .distantPast
        fullScreen = false
        toolbarCollapsed = false
        origin = nil
        viewerLife = nil
        sessionID = nil
        name = ""
        viewerFailure = nil
    }

    private func end(_ id: String, life: LifeStore) async {
        guard account == life.accountIdentity else { return }
        do {
            _ = try await life.appRequest("/remote-desktop/sessions/" + id, method: "DELETE", body: .object([:]))
        } catch let issue as LifeHTTPError where issue.status == 404 {
            // The owner has already ended the session.
        } catch {
            if current(life) { self.error = "Life could not confirm that the remote session ended." }
        }
    }

    private func open(_ url: URL, life: LifeStore) throws {
        guard let resource = Bundle.main.url(forResource: "viewer", withExtension: "js"),
              let source = try? String(contentsOf: resource, encoding: .utf8),
              let originValue = NativeRemoteDesktopAddress.originString(url),
              let encoded = try? JSONEncoder().encode(originValue),
              let argument = String(data: encoded, encoding: .utf8) else {
            throw RemoteError(message: "Remote Desktop controls are unavailable in this build.")
        }
        var arguments = argument + ", \"/sharing\""
        var sharingDocument = "location.origin === " + argument + " && location.pathname === '/sharing'"
        #if DEBUG && targetEnvironment(simulator)
        let rehearsal = Bundle.main.bundleIdentifier == "org.proteusapp.proteus.mobile-tests" &&
            ProcessInfo.processInfo.arguments.contains("--synthetic-remote-desktop") && url.host == "synthetic-viewer.invalid"
        if rehearsal {
            arguments = "location.origin, location.pathname"
            sharingDocument = "location.hostname === 'synthetic-viewer.invalid'"
        }
        #endif
        let palette = NativePalette.shared
        let keys = ["panel", "text", "border", "accent", "control", "hover"]
        let colors = Dictionary(uniqueKeysWithValues: keys.map { key in
            var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0, alpha: CGFloat = 0
            UIColor(palette.color(key)).getRed(&red, green: &green, blue: &blue, alpha: &alpha)
            return (key, String(format: "#%02x%02x%02x", Int((red * 255).rounded()), Int((green * 255).rounded()), Int((blue * 255).rounded())))
        })
        let colorArgument = String(decoding: try JSONEncoder().encode(colors), as: UTF8.self)
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.defaultWebpagePreferences.preferredContentMode = .desktop
        configuration.userContentController.add(self, contentWorld: .defaultClient, name: "proteusDesktopToolbar")
        // Keep the viewer UI isolated. This bridge uses the sharing page's current input permission and session.
        configuration.userContentController.addUserScript(WKUserScript(source: """
        (() => {
            if (!(\(sharingDocument)) || !('desktop' in window) ||
                typeof isInputAllowed !== 'function' || typeof setSessionActivity !== 'function') return;
            const keys = {Backspace: 8, Tab: 9, Enter: 13, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39,
                ArrowDown: 40, Delete: 46};
            document.addEventListener('proteus-remote-keyboard-input', event => {
                if (event.target !== document.activeElement || event.target.id !== 'proteus-remote-keyboard' ||
                    document.hidden || xxdialogMode || !isInputAllowed() || desktop?.State !== 3 ||
                    typeof event.detail !== 'string' || event.detail.length > 2049) return;
                const input = event.detail.slice(1);
                if (event.detail[0] === 't' && input && desktop.m.SendStringUnicode) {
                    desktop.m.SendStringUnicode(input);
                } else if (event.detail[0] === 'k' && Object.hasOwn(keys, input) && desktop.m.SendKeyMsgKC) {
                    const extended = input.startsWith('Arrow') || input === 'Delete';
                    desktop.m.SendKeyMsgKC(desktop.m.KeyAction.DOWN, keys[input], extended);
                    desktop.m.SendKeyMsgKC(desktop.m.KeyAction.UP, keys[input], extended);
                } else {
                    return;
                }
                setSessionActivity();
                event.preventDefault();
            });
            document.documentElement.dataset.proteusRemoteKeyboard = 'ready';
        })();
        """, injectionTime: .atDocumentEnd, forMainFrameOnly: true, in: .page))
        configuration.userContentController.addUserScript(WKUserScript(
            source: "(() => {\n" + source.replacingOccurrences(of: "export function installRemoteDesktopViewer", with: "function installRemoteDesktopViewer") +
                "\ninstallRemoteDesktopViewer(" + arguments + ", document, () => location.assign(" + argument + " + '/proteus/disconnect'), " + colorArgument +
                ", {mobile:true, setFullScreen: fullScreen => location.assign(" + argument + " + (fullScreen ? '/proteus/view/window' : '/proteus/view/tab')), toolbarCollapsed: collapsed => window.webkit.messageHandlers.proteusDesktopToolbar.postMessage(collapsed)});\nif (document.querySelector('#proteus-desktop-controls')) window.webkit.messageHandlers.proteusDesktopToolbar.postMessage('ready');\n})()",
            injectionTime: .atDocumentEnd, forMainFrameOnly: true, in: .defaultClient))
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        let trackpadPinch = UIPinchGestureRecognizer(target: self, action: #selector(trackpadPinched(_:)))
        trackpadPinch.delegate = self
        trackpadPinch.cancelsTouchesInView = false
        webView.addGestureRecognizer(trackpadPinch)
        webView.navigationDelegate = self
        origin = url
        viewerLife = life
        loadingViewer = true
        page = webView
        #if DEBUG && targetEnvironment(simulator)
        if rehearsal {
            webView.loadHTMLString(Self.rehearsalDesktop, baseURL: url)
            return
        }
        #endif
        webView.load(URLRequest(url: url))
    }

    #if DEBUG && targetEnvironment(simulator)
    private static let rehearsalDesktop = """
    <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no">
    <style>
    #DeskParent {position:absolute;inset:0;background:#293448}
    canvas {background:#465c7a}
    footer {position:absolute;bottom:4px;left:4px;background:white}
    </style></head><body>
    <div id="DeskParent"><canvas id="Desk" width="900" height="700"></canvas></div>
    <div id="deskarea1"><span id="connectbutton1span"><input id="connectbutton1" type="button" value="Connect"></span>
      <span id="deskstatus">Disconnected</span></div>
    <div id="deskarea4"><label id="DeskControlSpan"><input id="DeskControl" type="checkbox" checked> Input</label>
      <input id="DeskType" type="button" value="Type" disabled>
      <select id="termdisplays" hidden>
        <option value="65535">All Displays</option><option value="1">Monitor 1</option><option value="2">Monitor 2</option>
      </select><span id="DeskTimer" hidden>00:00:00</span></div>
    <footer id="desk-test-status" role="status">Synthetic desktop ready</footer>
    <script>
    const status = document.getElementById('desk-test-status');
    const canvas = document.getElementById('Desk');
    const screens = document.getElementById('termdisplays');
    const type = document.getElementById('DeskType');
    const input = document.getElementById('DeskControl');
    const drawing = canvas.getContext('2d');
    var xxdialogMode = 0, typed = '';
    var desktop = {State: 0, m: {
        KeyAction: {DOWN: 1, UP: 2},
        SendStringUnicode(value) {
            typed += value;
            status.textContent = 'Typed: ' + typed;
        },
        SendKeyMsgKC(action, key) {
            if (action !== 1) return;
            if (key === 8) typed = typed.slice(0, -1);
            if (key === 13) status.textContent = 'Return received';
            else status.textContent = 'Typed: ' + typed;
        },
    }};
    function isInputAllowed() { return input.checked; }
    function setSessionActivity() {}
    document.getElementById('connectbutton1').onclick = () => {
        desktop.State = 3;
        document.getElementById('connectbutton1span').hidden = true;
        document.getElementById('deskstatus').textContent = 'Connected';
        document.getElementById('DeskTimer').hidden = false;
        type.disabled = false;
        screens.hidden = false;
    };
    type.onclick = () => {
        xxdialogMode = 2;
        const dialog = document.createElement('dialog');
        dialog.id = 'dialog';
        dialog.innerHTML = '<textarea id="d2typeText"></textarea><button id="idx_dlgOkButton" type="button">Send</button>';
        dialog.querySelector('button').onclick = () => {
            status.textContent = 'Typed: ' + dialog.querySelector('textarea').value;
            xxdialogMode = 0;
            dialog.remove();
        };
        document.body.append(dialog);
        dialog.showModal();
    };
    function repaint(marker) {
        drawing.fillStyle = screens.value === '2' ? '#274b43' : '#293f59';
        drawing.fillRect(0, 0, canvas.width, canvas.height);
        drawing.fillStyle = '#e8eee7';
        drawing.font = '36px system-ui';
        drawing.fillText('Monitor ' + screens.value, 44, 76);
        drawing.font = '22px system-ui';
        drawing.fillText('Tap or click to mark a point. Drag to move the marker.', 44, 122);
        drawing.fillText('Pinch to zoom, or choose a different monitor.', 44, 154);
        if (marker) {
            drawing.fillStyle = '#c2e8a0';
            drawing.beginPath();
            drawing.arc(marker.x, marker.y, 10, 0, Math.PI * 2);
            drawing.fill();
        }
    }
    screens.addEventListener('change', () => {
        status.textContent = 'Monitor ' + screens.value + ' selected';
        repaint();
    });
    function showMarker(event) {
        const bounds = canvas.getBoundingClientRect();
        repaint({x: (event.clientX - bounds.left) * canvas.width / bounds.width,
                 y: (event.clientY - bounds.top) * canvas.height / bounds.height});
    }
    canvas.addEventListener('mousemove', event => {
        if (!input.checked) return;
        showMarker(event);
        if (!event.buttons) status.textContent = 'Cursor moved';
    });
    canvas.addEventListener('mouseup', event => {
        if (!document.getElementById('DeskControl').checked) return;
        showMarker(event);
        status.textContent = event.button === 2 ? 'Secondary click received' : 'Click received';
    });
    repaint();
    </script></body></html>
    """
    #endif

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard webView === page, let origin, let target = action.request.url, action.targetFrame != nil,
              NativeRemoteDesktopAddress.allowsNavigation(target, from: origin) else {
            decisionHandler(.cancel)
            return
        }
        if action.targetFrame?.isMainFrame == true, target.query == nil, target.fragment == nil {
            switch target.path {
            case "/proteus/disconnect":
                decisionHandler(.cancel)
                if let life = viewerLife { Task { await disconnect(life: life) } }
                return
            case "/proteus/view/window", "/proteus/view/tab":
                decisionHandler(.cancel)
                withTransaction(Transaction(animation: nil)) { fullScreen = target.path == "/proteus/view/window" }
                return
            default:
                break
            }
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if webView === page, response.isForMainFrame, let status = (response.response as? HTTPURLResponse)?.statusCode, status >= 400 {
            decisionHandler(.cancel)
            viewerFailure = "The gateway refused the viewer (HTTP \(status)). Disconnect and open a new session."
        } else { decisionHandler(.allow) }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView === page else { return }
        Task { @MainActor [weak self, weak webView] in
            try? await Task.sleep(for: .seconds(2))
            guard let self, let webView, self.page === webView, !webView.isLoading, !self.viewerReady, self.viewerFailure == nil else { return }
            // Let WebKit complete the authenticated entry redirect before
            // requesting the full template if the compact controls could not mount.
            if let origin = self.origin, let url = webView.url,
               let desktop = NativeRemoteDesktopAddress.desktopViewer(url, from: origin) {
                webView.load(URLRequest(url: desktop))
                return
            }
            self.loadingViewer = false
            self.viewerFailure = "The gateway did not provide the supported Remote Desktop viewer. Disconnect and open a new session."
        }
        #if DEBUG && targetEnvironment(simulator)
        guard ProcessInfo.processInfo.arguments.contains("--diagnose-remote-desktop") else { return }
        guard webView.url?.path == "/sharing" else { return }
        Task { @MainActor [weak self, weak webView] in
            try? await Task.sleep(for: .seconds(8))
            guard let self, let webView, self.page === webView, webView.url?.path == "/sharing" else { return }
            self.logViewerDiagnostics(webView, phase: "settled")
        }
        logViewerDiagnostics(webView, phase: "loaded")
        #endif
    }

    #if DEBUG && targetEnvironment(simulator)
    private func logViewerDiagnostics(_ webView: WKWebView, phase: String) {
        webView.evaluateJavaScript("""
            (() => {
                const desk = document.querySelector('#Desk'), parent = document.querySelector('#DeskParent');
                const controls = document.querySelector('#proteus-desktop-controls');
                const connect = document.querySelector('#connectbutton1'), timer = document.querySelector('#DeskTimer');
                const status = document.querySelector('#deskstatus')?.textContent?.trim();
                let picture = 'unavailable';
                if (desk?.width && desk.height) {
                    try {
                        const sample = document.createElement('canvas');
                        sample.width = 24; sample.height = 16;
                        const context = sample.getContext('2d');
                        context.drawImage(desk, 0, 0, 24, 16);
                        const pixels = context.getImageData(0, 0, 24, 16).data;
                        picture = pixels.some((value, index) => index % 4 !== 3 && value > 20) ? 'visible' : 'dark';
                    } catch {}
                }
                const bounds = desk?.getBoundingClientRect();
                const monitors = document.querySelector('#termdisplays')?.options?.length || 0;
                return ['ready=' + document.readyState, 'desk=' + Boolean(desk), 'controls=' + Boolean(controls),
                        'options=' + Boolean(controls?.querySelector('details')), 'connectDisabled=' + Boolean(connect?.disabled),
                        'status=' + (['Connected', 'Disconnected', 'Connecting'].includes(status) ? status : 'other'),
                        'timerVisible=' + Boolean(timer && getComputedStyle(timer).display !== 'none'),
                        'canvas=' + (desk?.width || 0) + 'x' + (desk?.height || 0),
                        'displaySize=' + Math.round(bounds?.width || 0) + 'x' + Math.round(bounds?.height || 0),
                        'parent=' + (parent?.clientWidth || 0) + 'x' + (parent?.clientHeight || 0),
                        'monitors=' + monitors, 'picture=' + picture].join(' ');
            })()
            """, in: nil, in: .defaultClient) { result in
            if case .success(let value) = result, let state = value as? String {
                NSLog("Proteus Remote Desktop diagnostics %@ %@", phase, state)
            } else { NSLog("Proteus Remote Desktop diagnostics %@ view script unavailable", phase) }
        }
    }
    #endif

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { navigationFailed(webView, error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { navigationFailed(webView, error) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === page { viewerFailure = "The viewer stopped. Disconnect and open a new session." }
    }

    private func navigationFailed(_ webView: WKWebView, _ error: Error) {
        guard webView === page, (error as NSError).code != NSURLErrorCancelled else { return }
        #if DEBUG && targetEnvironment(simulator)
        if ProcessInfo.processInfo.arguments.contains("--diagnose-remote-desktop") {
            NSLog("Proteus Remote Desktop navigation error %@ %ld", (error as NSError).domain, (error as NSError).code)
        }
        #endif
        viewerFailure = "The viewer couldn’t reach its gateway. Disconnect and open a new session."
    }
}

enum NativeRemoteDesktopAddress {
    static func entry(_ raw: String) -> URL? {
        guard let address = URLComponents(string: raw), address.scheme == "https",
              address.host != nil, address.user == nil, address.password == nil,
              address.path == "/proteus/enter", address.fragment == nil,
              let query = address.queryItems, query.count == 1, query[0].name == "t",
              let ticket = query[0].value, !ticket.isEmpty else { return nil }
        return address.url
    }

    static func allowsNavigation(_ target: URL, from origin: URL) -> Bool {
        target.scheme == "https" && target.host?.lowercased() == origin.host?.lowercased()
            && (target.port ?? 443) == (origin.port ?? 443) && target.user == nil && target.password == nil
    }

    static func desktopViewer(_ target: URL, from origin: URL) -> URL? {
        guard target.path == "/sharing", allowsNavigation(target, from: origin),
              var components = URLComponents(url: target, resolvingAgainstBaseURL: false),
              let query = components.queryItems, query.contains(where: { $0.name == "c" && !($0.value ?? "").isEmpty }),
              query.filter({ $0.name == "mobile" }) != [URLQueryItem(name: "mobile", value: "0")],
              let encodedItems = components.percentEncodedQueryItems else { return nil }
        let updated = zip(query, encodedItems).filter { $0.0.name != "mobile" }.map { $0.1 }
        components.percentEncodedQueryItems = updated + [URLQueryItem(name: "mobile", value: "0")]
        return components.url
    }

    static func originString(_ url: URL) -> String? {
        guard var components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }
        components.host = components.host?.lowercased()
        if components.port == 443 { components.port = nil }
        components.path = ""
        components.query = nil
        components.fragment = nil
        return components.string
    }
}

private struct NativeRemoteDesktopPage: UIViewRepresentable {
    let page: WKWebView

    func makeUIView(context: Context) -> UIView {
        let container = UIView()
        page.removeFromSuperview()
        page.frame = container.bounds
        page.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        container.addSubview(page)
        return container
    }

    func updateUIView(_ view: UIView, context: Context) {}
}
