import Cocoa
import WebKit
import UserNotifications
import LocalAuthentication
import UniformTypeIdentifiers

// MARK: - Drag & Drop WebView Wrapper
final class StudioWebView: WKWebView {
    var onDroppedFileURLs: (([URL]) -> Void)?

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        if hasSupportedFiles(sender) { return .copy }
        return super.draggingEntered(sender)
    }

    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        let urls = extractSupportedFiles(sender)
        if !urls.isEmpty {
            onDroppedFileURLs?(urls)
            return true
        }
        return super.performDragOperation(sender)
    }

    private func hasSupportedFiles(_ info: NSDraggingInfo) -> Bool {
        return !extractSupportedFiles(info).isEmpty
    }

    private func extractSupportedFiles(_ info: NSDraggingInfo) -> [URL] {
        guard let list = info.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: nil) as? [URL] else {
            return []
        }
        let exts = Set(["docx", "doc", "md", "txt", "html", "htm"])
        return list.filter { exts.contains($0.pathExtension.lowercased()) }
    }
}

// MARK: - Main Application Delegate
final class HtetStudioAppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate,
    WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate,
    UNUserNotificationCenterDelegate {

    private let studioBaseURL = URL(string: "https://htet.uk/studio")!
    private var window: NSWindow!
    private var webView: StudioWebView!
    private var statusItem: NSStatusItem!
    private var lockOverlay: NSVisualEffectView?
    private var bridgeProcess: Process?
    private var bridgeCheckTimer: Timer?
    private var localBridgeOnline = false
    private var pendingOpenFiles: [URL] = []
    private var statusMenuHealthItem: NSMenuItem?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let isSmokeCheck = CommandLine.arguments.contains("--smoke-check")

        setupNotifications()
        setupMenuBar()
        setupStatusBarExtra()
        setupWindowAndWebView()

        if isSmokeCheck {
            // Verify window + webView + bridge initialization cleanly without blocking GUI loop
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
                print("HTET_STUDIO_MAC_SMOKE_OK")
                NSApp.terminate(nil)
            }
            return
        }

        webView.load(URLRequest(url: studioBaseURL))
        startBridgeHealthPolling()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag {
            window.makeKeyAndOrderFront(nil)
        }
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        bridgeCheckTimer?.invalidate()
        if let proc = bridgeProcess, proc.isRunning {
            proc.terminate()
        }
    }

    func application(_ sender: NSApplication, openFiles filenames: [String]) {
        let urls = filenames.map { URL(fileURLWithPath: $0) }
        if webView == nil || webView.isLoading {
            pendingOpenFiles.append(contentsOf: urls)
        } else {
            urls.forEach { importFileIntoStudio($0) }
        }
        sender.reply(toOpenOrPrint: .success)
    }

    // MARK: - Window & WKWebView
    private func setupWindowAndWebView() {
        let frame = NSRect(x: 0, y: 0, width: 1380, height: 880)
        window = NSWindow(
            contentRect: frame,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "Htet Studio — Editorial & Research Desk"
        window.titleVisibility = .visible
        window.center()
        window.minSize = NSSize(width: 960, height: 640)
        window.setFrameAutosaveName("HtetStudioMainWindow")
        window.isReleasedWhenClosed = false
        window.delegate = self

        let config = WKWebViewConfiguration()
        config.websiteDataStore = WKWebsiteDataStore.default()
        config.applicationNameForUserAgent = "HtetStudioMac/2.0 Safari/605.1.15"
        config.preferences.javaScriptCanOpenWindowsAutomatically = true

        let ucc = WKUserContentController()
        ucc.add(self, name: "htetStudioMac")
        config.userContentController = ucc

        webView = StudioWebView(frame: frame, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.allowsMagnification = true
        webView.registerForDraggedTypes([.fileURL])
        webView.onDroppedFileURLs = { [weak self] urls in
            urls.forEach { self?.importFileIntoStudio($0) }
        }

        window.contentView = webView
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    // MARK: - Native Menu Bar
    private func setupMenuBar() {
        let mainMenu = NSMenu()

        // 1. App Menu
        let appItem = NSMenuItem()
        mainMenu.addItem(appItem)
        let appMenu = NSMenu()
        appItem.submenu = appMenu
        appMenu.addItem(NSMenuItem(title: "About Htet Studio", action: #selector(showAboutPanel), keyEquivalent: ""))
        appMenu.addItem(NSMenuItem.separator())
        let lockItem = NSMenuItem(title: "Touch ID Privacy Lock", action: #selector(lockScreenWithTouchId), keyEquivalent: "L")
        lockItem.keyEquivalentModifierMask = [.command, .shift]
        appMenu.addItem(lockItem)
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(NSMenuItem(title: "Hide Htet Studio", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h"))
        appMenu.addItem(NSMenuItem(title: "Quit Htet Studio", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))

        // 2. File Menu
        let fileItem = NSMenuItem()
        mainMenu.addItem(fileItem)
        let fileMenu = NSMenu(title: "File")
        fileItem.submenu = fileMenu
        fileMenu.addItem(NSMenuItem(title: "New Blank Draft", action: #selector(actionNewDraft), keyEquivalent: "n"))
        fileMenu.addItem(NSMenuItem(title: "Open / Import DOCX or Markdown...", action: #selector(actionOpenFile), keyEquivalent: "o"))
        fileMenu.addItem(NSMenuItem.separator())
        fileMenu.addItem(NSMenuItem(title: "Save / Publish Draft", action: #selector(actionSave), keyEquivalent: "s"))
        let syncItem = NSMenuItem(title: "Sync Cloud Draft Now", action: #selector(actionSync), keyEquivalent: "S")
        syncItem.keyEquivalentModifierMask = [.command, .shift]
        fileMenu.addItem(syncItem)
        fileMenu.addItem(NSMenuItem.separator())
        fileMenu.addItem(NSMenuItem(title: "Print / Save PDF...", action: #selector(actionPrint), keyEquivalent: "p"))

        // 3. Edit Menu (Enables standard Cmd+C/V/X/Z/A in WKWebView)
        let editItem = NSMenuItem()
        mainMenu.addItem(editItem)
        let editMenu = NSMenu(title: "Edit")
        editItem.submenu = editMenu
        editMenu.addItem(NSMenuItem(title: "Undo", action: Selector(("undo:")), keyEquivalent: "z"))
        editMenu.addItem(NSMenuItem(title: "Redo", action: Selector(("redo:")), keyEquivalent: "Z"))
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(NSMenuItem(title: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x"))
        editMenu.addItem(NSMenuItem(title: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c"))
        editMenu.addItem(NSMenuItem(title: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v"))
        editMenu.addItem(NSMenuItem(title: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"))

        // 4. Studio Menu
        let studioItem = NSMenuItem()
        mainMenu.addItem(studioItem)
        let studioMenu = NSMenu(title: "Studio")
        studioItem.submenu = studioMenu
        studioMenu.addItem(NSMenuItem(title: "Command Palette...", action: #selector(actionCmdPalette), keyEquivalent: "k"))
        let focusItem = NSMenuItem(title: "Toggle Zen Focus Mode", action: #selector(actionFocusMode), keyEquivalent: "F")
        focusItem.keyEquivalentModifierMask = [.command, .shift]
        studioMenu.addItem(focusItem)
        studioMenu.addItem(NSMenuItem(title: "Cycle MM / EN / Split View", action: #selector(actionLangCycle), keyEquivalent: "\\"))
        studioMenu.addItem(NSMenuItem.separator())
        studioMenu.addItem(NSMenuItem(title: "Compose Desk", action: #selector(actionTabCompose), keyEquivalent: "1"))
        studioMenu.addItem(NSMenuItem(title: "Articles Library", action: #selector(actionTabLibrary), keyEquivalent: "2"))
        studioMenu.addItem(NSMenuItem(title: "Female Voice & AI Models", action: #selector(actionTabVoice), keyEquivalent: "3"))
        studioMenu.addItem(NSMenuItem(title: "Media Library", action: #selector(actionTabMedia), keyEquivalent: "4"))
        studioMenu.addItem(NSMenuItem(title: "Local AI & Mac Bridge", action: #selector(actionTabLocal), keyEquivalent: "5"))
        studioMenu.addItem(NSMenuItem(title: "Analytics & Outreach", action: #selector(actionTabAnalytics), keyEquivalent: "6"))
        studioMenu.addItem(NSMenuItem(title: "Security & Backups", action: #selector(actionTabSecurity), keyEquivalent: "7"))
        studioMenu.addItem(NSMenuItem.separator())
        studioMenu.addItem(NSMenuItem(title: "Start Local AI Bridge (Port 4891)", action: #selector(startLocalBridge), keyEquivalent: ""))
        studioMenu.addItem(NSMenuItem(title: "Reload Studio", action: #selector(actionReload), keyEquivalent: "r"))

        // 5. Window Menu
        let winItem = NSMenuItem()
        mainMenu.addItem(winItem)
        let winMenu = NSMenu(title: "Window")
        winItem.submenu = winMenu
        winMenu.addItem(NSMenuItem(title: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"))
        winMenu.addItem(NSMenuItem(title: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: ""))

        NSApp.mainMenu = mainMenu
        NSApp.windowsMenu = winMenu
    }

    // MARK: - Menu Bar Companion Extra (NSStatusItem)
    private func setupStatusBarExtra() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let btn = statusItem.button {
            btn.title = "🖋 Studio"
            btn.toolTip = "Htet Studio — Native macOS Companion"
        }
        let menu = NSMenu()
        let healthItem = NSMenuItem(title: "⚪ Local AI Bridge: Checking...", action: nil, keyEquivalent: "")
        healthItem.isEnabled = false
        statusMenuHealthItem = healthItem
        menu.addItem(healthItem)
        menu.addItem(NSMenuItem.separator())
        menu.addItem(NSMenuItem(title: "Show Htet Studio Window", action: #selector(showStudioWindow), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "New Blank Draft", action: #selector(actionNewDraft), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Import DOCX / Markdown...", action: #selector(actionOpenFile), keyEquivalent: ""))
        menu.addItem(NSMenuItem.separator())
        menu.addItem(NSMenuItem(title: "Start Local AI & Voice Bridge", action: #selector(startLocalBridge), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Stop Managed Local Bridge", action: #selector(stopLocalBridge), keyEquivalent: ""))
        menu.addItem(NSMenuItem.separator())
        menu.addItem(NSMenuItem(title: "Lock Window with Touch ID", action: #selector(lockScreenWithTouchId), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Open Public Site (htet.uk)", action: #selector(openPublicWebsite), keyEquivalent: ""))
        statusItem.menu = menu
    }

    // MARK: - Local AI Bridge Management
    private func startBridgeHealthPolling() {
        checkLocalBridgeHealth()
        bridgeCheckTimer = Timer.scheduledTimer(withTimeInterval: 8.0, repeats: true) { [weak self] _ in
            self?.checkLocalBridgeHealth()
        }
    }

    private func checkLocalBridgeHealth() {
        guard let url = URL(string: "http://127.0.0.1:4891/health") else { return }
        var req = URLRequest(url: url)
        req.timeoutInterval = 1.5
        URLSession.shared.dataTask(with: req) { [weak self] _, resp, _ in
            let ok = (resp as? HTTPURLResponse)?.statusCode == 200
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.localBridgeOnline = ok
                self.statusMenuHealthItem?.title = ok
                    ? "🟢 Local AI & Voice Bridge: Running (127.0.0.1:4891)"
                    : "⚪ Local AI & Voice Bridge: Offline"
                self.statusItem.button?.title = ok ? "🖋 Studio ●" : "🖋 Studio"
            }
        }.resume()
    }

    @objc private func startLocalBridge() {
        if localBridgeOnline {
            sendNativeNotification(title: "Local AI Bridge Ready", body: "Companion server is already listening on port 4891.")
            return
        }
        let fm = FileManager.default
        let home = fm.homeDirectoryForCurrentUser.path
        let candidates = [
            "\(home)/HtetStudioLocal/Start-Htet-Local.command",
            "\(home)/HtetStudioLocal/server.mjs",
            "\(home)/Downloads/ထက်၂/local-bridge/server.mjs"
        ]
        guard let target = candidates.first(where: { fm.fileExists(atPath: $0) }) else {
            sendNativeNotification(title: "Local Bridge Not Found", body: "Install or set up ~/HtetStudioLocal from the Local + AI tab in Htet Studio.")
            triggerBridgeAction("tab:local")
            return
        }
        let proc = Process()
        if target.hasSuffix(".command") {
            proc.executableURL = URL(fileURLWithPath: "/bin/zsh")
            proc.arguments = [target]
        } else {
            let nodePath = ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"].first(where: { fm.fileExists(atPath: $0) }) ?? "node"
            proc.executableURL = URL(fileURLWithPath: nodePath)
            proc.arguments = [target]
        }
        do {
            try proc.run()
            bridgeProcess = proc
            sendNativeNotification(title: "Starting Local AI Bridge", body: "Launching Htet Local AI & Female Voice server...")
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) { [weak self] in
                self?.checkLocalBridgeHealth()
            }
        } catch {
            sendNativeNotification(title: "Bridge Launch Failed", body: error.localizedDescription)
        }
    }

    @objc private func stopLocalBridge() {
        if let proc = bridgeProcess, proc.isRunning {
            proc.terminate()
            bridgeProcess = nil
            sendNativeNotification(title: "Local Bridge Stopped", body: "Managed Local AI companion stopped.")
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in
            self?.checkLocalBridgeHealth()
        }
    }

    // MARK: - Touch ID Privacy Veil
    @objc private func lockScreenWithTouchId() {
        if lockOverlay != nil { return }
        guard let contentView = window.contentView else { return }

        let veil = NSVisualEffectView(frame: contentView.bounds)
        veil.autoresizingMask = [.width, .height]
        veil.material = .hudWindow
        veil.blendingMode = .withinWindow
        veil.state = .active

        let stack = NSStackView()
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false

        let icon = NSTextField(labelWithString: "🔒 Htet Studio Locked")
        icon.font = NSFont.systemFont(ofSize: 22, weight: .bold)

        let sub = NSTextField(labelWithString: "Authenticate with Touch ID or Mac Password to resume editing")
        sub.font = NSFont.systemFont(ofSize: 13)
        sub.textColor = .secondaryLabelColor

        let btn = NSButton(title: "Unlock with Touch ID", target: self, action: #selector(unlockWithTouchId))
        btn.bezelStyle = .rounded
        btn.controlSize = .large

        stack.addArrangedSubview(icon)
        stack.addArrangedSubview(sub)
        stack.addArrangedSubview(btn)
        veil.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: veil.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: veil.centerYAnchor)
        ])

        contentView.addSubview(veil)
        lockOverlay = veil
        unlockWithTouchId()
    }

    @objc private func unlockWithTouchId() {
        let ctx = LAContext()
        var err: NSError?
        let reason = "Unlock Htet Studio Writing Desk"
        if ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) {
            ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { [weak self] ok, _ in
                DispatchQueue.main.async {
                    if ok {
                        self?.lockOverlay?.removeFromSuperview()
                        self?.lockOverlay = nil
                    }
                }
            }
        } else {
            lockOverlay?.removeFromSuperview()
            lockOverlay = nil
        }
    }

    // MARK: - Native Actions & Web Bridge Calls
    @objc private func showAboutPanel() {
        NSApp.orderFrontStandardAboutPanel(options: [
            .applicationName: "Htet Studio",
            .applicationVersion: "2.0.0",
            .version: "macOS Native Companion",
            .credits: NSAttributedString(string: "Editorial & Research Publishing Desk connected live to htet.uk/studio with Touch ID Passkeys, Offline Bridge, and Native Import.")
        ])
    }

    @objc private func showStudioWindow() {
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc private func openPublicWebsite() {
        NSWorkspace.shared.open(URL(string: "https://htet.uk/")!)
    }

    @objc private func actionNewDraft() { triggerBridgeAction("new_draft") }
    @objc private func actionSave() { triggerBridgeAction("save") }
    @objc private func actionSync() { triggerBridgeAction("sync") }
    @objc private func actionFocusMode() { triggerBridgeAction("focus") }
    @objc private func actionCmdPalette() { triggerBridgeAction("cmd_palette") }
    @objc private func actionLangCycle() { triggerBridgeAction("lang_cycle") }
    @objc private func actionTabCompose() { triggerBridgeAction("tab:compose") }
    @objc private func actionTabLibrary() { triggerBridgeAction("tab:manage") }
    @objc private func actionTabVoice() { triggerBridgeAction("tab:voice") }
    @objc private func actionTabMedia() { triggerBridgeAction("tab:media") }
    @objc private func actionTabLocal() { triggerBridgeAction("tab:local") }
    @objc private func actionTabAnalytics() { triggerBridgeAction("tab:analytics") }
    @objc private func actionTabSecurity() { triggerBridgeAction("tab:security") }
    @objc private func actionReload() { webView.reload() }

    @objc private func actionPrint() {
        webView.evaluateJavaScript("window.print()", completionHandler: nil)
    }

    @objc private func actionOpenFile() {
        let panel = NSOpenPanel()
        panel.title = "Import Manuscript into Htet Studio"
        panel.allowedContentTypes = [
            UTType(filenameExtension: "docx") ?? .data,
            UTType(filenameExtension: "md") ?? .plainText,
            .plainText,
            .html
        ]
        panel.allowsMultipleSelection = false
        panel.beginSheetModal(for: window) { [weak self] resp in
            if resp == .OK, let url = panel.url {
                self?.importFileIntoStudio(url)
            }
        }
    }

    private func triggerBridgeAction(_ action: String) {
        showStudioWindow()
        let safe = action.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"")
        webView.evaluateJavaScript("window.HtetMacBridge?.triggerAction(\"\(safe)\")", completionHandler: nil)
    }

    private func importFileIntoStudio(_ url: URL) {
        guard let data = try? Data(contentsOf: url) else { return }
        let b64 = data.base64EncodedString()
        let name = url.lastPathComponent
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "\"", with: "\\\"")
        let ext = url.pathExtension.lowercased()
        let mime = ext == "docx"
            ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            : (ext == "html" ? "text/html" : "text/plain")
        showStudioWindow()
        let js = "window.HtetMacBridge?.openFileFromMac(\"\(name)\", \"\(b64)\", \"\(mime)\")"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    // MARK: - WKNavigationDelegate & Downloads
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if !pendingOpenFiles.isEmpty {
            let queued = pendingOpenFiles
            pendingOpenFiles.removeAll()
            queued.forEach { importFileIntoStudio($0) }
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if navigationAction.shouldPerformDownload {
            decisionHandler(.download)
            return
        }
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }
        let host = (url.host ?? "").lowercased()
        let isInternal = host.isEmpty || host == "htet.uk" || host.hasSuffix(".htet.uk")
            || host == "127.0.0.1" || host == "localhost" || host == "t.me" || host == "oauth.telegram.org"

        if navigationAction.targetFrame == nil && !isInternal {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        if navigationAction.navigationType == .linkActivated && !isInternal {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if !navigationResponse.canShowMIMEType {
            decisionHandler(.download)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let save = NSSavePanel()
        save.nameFieldStringValue = suggestedFilename
        save.beginSheetModal(for: window) { resp in
            completionHandler(resp == .OK ? save.url : nil)
        }
    }

    func downloadDidFinish(_ download: WKDownload) {
        sendNativeNotification(title: "Download Complete", body: "File saved successfully from Htet Studio.")
    }

    // MARK: - WKUIDelegate (Alerts, Prompts & Native File Picker)
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        panel.beginSheetModal(for: window) { resp in
            completionHandler(resp == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = "Htet Studio"
        alert.informativeText = message
        alert.addButton(withTitle: "OK")
        alert.beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = "Htet Studio"
        alert.informativeText = message
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        alert.beginSheetModal(for: window) { resp in
            completionHandler(resp == .alertFirstButtonReturn)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = "Htet Studio"
        alert.informativeText = prompt
        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 24))
        input.stringValue = defaultText ?? ""
        alert.accessoryView = input
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        alert.beginSheetModal(for: window) { resp in
            completionHandler(resp == .alertFirstButtonReturn ? input.stringValue : nil)
        }
    }

    // MARK: - JS -> macOS Message Handler & Native Notifications
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "htetStudioMac",
              let dict = message.body as? [String: Any],
              let type = dict["type"] as? String else { return }
        if type == "notify" {
            let title = (dict["title"] as? String) ?? "Htet Studio"
            let body = (dict["body"] as? String) ?? ""
            sendNativeNotification(title: title, body: body)
        }
    }

    private func setupNotifications() {
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        center.requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in }
    }

    private func sendNativeNotification(title: String, body: String) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        let req = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(req, withCompletionHandler: nil)
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound])
    }
}

// MARK: - App Entrypoint
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = HtetStudioAppDelegate()
app.delegate = delegate
app.run()
