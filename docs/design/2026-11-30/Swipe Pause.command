#!/usr/bin/swift
import AppKit
import WebKit

// Standalone Mac demo. Only events delivered to this window are observed.
final class SwipeDemo: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var monitor: Any?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let page = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
            .appendingPathComponent("swipe-pause.html")
        guard FileManager.default.isReadableFile(atPath: page.path) else {
            fputs("Keep Swipe Pause.command beside swipe-pause.html.\n", stderr)
            NSApp.terminate(nil)
            return
        }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addUserScript(WKUserScript(
            source: "window.macTrackpadDemo = true;", injectionTime: .atDocumentStart, forMainFrameOnly: true
        ))
        web = WKWebView(frame: .zero, configuration: config)
        web.allowsBackForwardNavigationGestures = false
        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 920, height: 650),
            styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false
        )
        window.title = "Proteus — Swipe navigation demo"
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 420, height: 460)
        window.appearance = NSAppearance(named: .darkAqua)
        window.contentView = web
        window.delegate = self
        window.center()
        let menu = NSMenu(), appItem = NSMenuItem(), appMenu = NSMenu()
        appMenu.addItem(withTitle: "Close demo", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        appMenu.addItem(withTitle: "Quit demo", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        menu.addItem(appItem)
        NSApp.mainMenu = menu
        monitor = NSEvent.addLocalMonitorForEvents(matching: .scrollWheel) { [weak self] event in
            self?.forward(event)
            return event
        }
        web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func forward(_ event: NSEvent) {
        guard event.window === window, window.isKeyWindow else { return }
        let point = web.convert(event.locationInWindow, from: nil)
        let phase: String
        if event.phase.contains(.cancelled) { phase = "cancel" }
        else if event.phase.contains(.ended) { phase = "end" }
        else if event.phase.contains(.began) { phase = "begin" }
        else { phase = "move" }
        // AppKit deltas describe movement of the content. DOM scroll deltas point the other way.
        let packet: [String: Any] = [
            "dx": -event.scrollingDeltaX, "dy": -event.scrollingDeltaY,
            "x": point.x, "y": web.isFlipped ? point.y : web.bounds.height - point.y,
            "phase": phase, "momentum": !event.momentumPhase.isEmpty,
            "precise": event.hasPreciseScrollingDeltas, "time": event.timestamp * 1000,
            "modified": !event.modifierFlags.intersection([.shift, .control, .option, .command]).isEmpty
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: packet),
              let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.receiveMacWheel?.(" + json + ")", completionHandler: nil)
    }

    func windowDidResignKey(_ notification: Notification) {
        web.evaluateJavaScript("window.dispatchEvent(new Event('blur'))", completionHandler: nil)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        if let monitor { NSEvent.removeMonitor(monitor) }
    }
}

let app = NSApplication.shared
let demo = SwipeDemo()
app.setActivationPolicy(.regular)
app.delegate = demo
app.run()
