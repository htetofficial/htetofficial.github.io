import Cocoa
import WebKit
import UserNotifications
import LocalAuthentication
import UniformTypeIdentifiers
import Security
import CryptoKit

// MARK: - Base64URL Helpers
private extension Data {
    func base64URLEncodedString() -> String {
        return self.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    init?(base64URLEncoded str: String) {
        var b64 = str.replacingOccurrences(of: "-", with: "+")
            .replacingOccurrences(of: "_", with: "/")
        while b64.count % 4 != 0 { b64 += "=" }
        self.init(base64Encoded: b64)
    }
}

// MARK: - macOS Native Touch ID Keychain Passkey Engine (ECDSA P-256)
final class MacTouchIDPasskeyEngine {
    private let keychainTagPrefix = "org.htetofficial.studio.passkey."
    private let credIdKey = "HtetStudioMacPasskeyCredId"
    private let signCountKey = "HtetStudioMacPasskeySignCount"

    func currentCredentialId() -> String? {
        guard let credId = UserDefaults.standard.string(forKey: credIdKey), !credId.isEmpty else {
            return nil
        }
        return loadPrivateKey(credId: credId) != nil ? credId : nil
    }

    func hasMatchingKey(allowIds: [String]?) -> String? {
        guard let credId = currentCredentialId() else { return nil }
        if let allow = allowIds, !allow.isEmpty {
            return allow.contains(credId) ? credId : nil
        }
        return credId
    }

    func authenticateWithTouchID(reason: String, completion: @escaping (Bool, Bool, String?) -> Void) {
        let ctx = LAContext()
        ctx.localizedCancelTitle = "Cancel"
        var authErr: NSError?
        let policy: LAPolicy = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &authErr)
            ? .deviceOwnerAuthenticationWithBiometrics
            : .deviceOwnerAuthentication

        if !ctx.canEvaluatePolicy(policy, error: &authErr) {
            DispatchQueue.main.async {
                completion(false, false, authErr?.localizedDescription ?? "Biometrics / Device Passcode unavailable")
            }
            return
        }

        ctx.evaluatePolicy(policy, localizedReason: reason) { ok, err in
            DispatchQueue.main.async {
                if ok {
                    completion(true, false, nil)
                } else {
                    let nsErr = err as NSError?
                    let isCancel = nsErr?.code == LAError.userCancel.rawValue
                        || nsErr?.code == LAError.appCancel.rawValue
                        || nsErr?.code == LAError.systemCancel.rawValue
                    completion(false, isCancel, nsErr?.localizedDescription ?? "Touch ID verification failed")
                }
            }
        }
    }

    func registerPasskey(challenge: String, label: String, completion: @escaping ([String: Any]) -> Void) {
        authenticateWithTouchID(reason: "Register Touch ID Passkey (\(label)) for Htet Studio") { [weak self] ok, cancelled, errMsg in
            guard let self = self else { return }
            if cancelled { completion(["cancelled": true]); return }
            if !ok { completion(["error": errMsg ?? "Touch ID failed"]); return }

            do {
                if let oldId = UserDefaults.standard.string(forKey: self.credIdKey) {
                    self.deletePrivateKey(credId: oldId)
                }
                var rawBytes = [UInt8](repeating: 0, count: 32)
                guard SecRandomCopyBytes(kSecRandomDefault, rawBytes.count, &rawBytes) == errSecSuccess else {
                    completion(["error": "Secure random generation failed"])
                    return
                }
                let credId = Data(rawBytes).base64URLEncodedString()
                let tagData = (self.keychainTagPrefix + credId).data(using: .utf8)!

                let attrs: [String: Any] = [
                    kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
                    kSecAttrKeySizeInBits as String: 256,
                    kSecPrivateKeyAttrs as String: [
                        kSecAttrIsPermanent as String: true,
                        kSecAttrApplicationTag as String: tagData,
                        kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
                    ]
                ]
                var keyErr: Unmanaged<CFError>?
                guard let privKey = SecKeyCreateRandomKey(attrs as CFDictionary, &keyErr),
                      let pubKey = SecKeyCopyPublicKey(privKey),
                      let rawPub = SecKeyCopyExternalRepresentation(pubKey, &keyErr) as Data? else {
                    completion(["error": keyErr?.takeRetainedValue().localizedDescription ?? "Keychain key creation failed"])
                    return
                }

                // Prefix standard 26-byte ASN.1 DER P-256 SPKI header before 65-byte 0x04||X||Y uncompressed point
                let spkiPrefix = Data([
                    0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
                    0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00
                ])
                var spki = Data()
                spki.append(spkiPrefix)
                spki.append(rawPub)

                let clientObj: [String: Any] = [
                    "type": "webauthn.create",
                    "challenge": challenge,
                    "origin": "https://htet.uk",
                    "crossOrigin": false
                ]
                let cdData = try JSONSerialization.data(withJSONObject: clientObj, options: [])

                UserDefaults.standard.set(credId, forKey: self.credIdKey)
                UserDefaults.standard.set(0, forKey: self.signCountKey)

                completion([
                    "ok": true,
                    "credential": [
                        "id": credId,
                        "rawId": credId,
                        "type": "public-key",
                        "response": [
                            "clientDataJSON": cdData.base64URLEncodedString(),
                            "publicKey": spki.base64URLEncodedString(),
                            "publicKeyAlgorithm": -7,
                            "transports": ["internal"]
                        ]
                    ]
                ])
            } catch {
                completion(["error": error.localizedDescription])
            }
        }
    }

    func assertPasskey(challenge: String, rpId: String, allowIds: [String]?, completion: @escaping ([String: Any]) -> Void) {
        guard let credId = hasMatchingKey(allowIds: allowIds),
              let privKey = loadPrivateKey(credId: credId) else {
            completion(["noLocalKey": true])
            return
        }

        authenticateWithTouchID(reason: "Sign in to Htet Studio with Touch ID Passkey") { [weak self] ok, cancelled, errMsg in
            guard let self = self else { return }
            if cancelled { completion(["cancelled": true]); return }
            if !ok { completion(["error": errMsg ?? "Touch ID verification failed"]); return }

            do {
                let nextCount = UInt32(UserDefaults.standard.integer(forKey: self.signCountKey) + 1)
                UserDefaults.standard.set(Int(nextCount), forKey: self.signCountKey)

                let rpHash = Data(SHA256.hash(data: Data(rpId.utf8)))
                var authData = Data()
                authData.append(rpHash)          // 32 bytes RP ID hash
                authData.append(0x05)            // Flags: UP (0x01) + UV (0x04)
                var beCount = nextCount.bigEndian
                withUnsafeBytes(of: &beCount) { authData.append(contentsOf: $0) } // 4-byte counter

                let clientObj: [String: Any] = [
                    "type": "webauthn.get",
                    "challenge": challenge,
                    "origin": "https://htet.uk",
                    "crossOrigin": false
                ]
                let cdData = try JSONSerialization.data(withJSONObject: clientObj, options: [])
                let cdHash = Data(SHA256.hash(data: cdData))

                var signedPayload = Data()
                signedPayload.append(authData)
                signedPayload.append(cdHash)

                var sigErr: Unmanaged<CFError>?
                guard let sigData = SecKeyCreateSignature(privKey, .ecdsaSignatureMessageX962SHA256, signedPayload as CFData, &sigErr) as Data? else {
                    completion(["error": sigErr?.takeRetainedValue().localizedDescription ?? "Keychain signing failed"])
                    return
                }

                completion([
                    "ok": true,
                    "credential": [
                        "id": credId,
                        "rawId": credId,
                        "type": "public-key",
                        "response": [
                            "clientDataJSON": cdData.base64URLEncodedString(),
                            "authenticatorData": authData.base64URLEncodedString(),
                            "signature": sigData.base64URLEncodedString()
                        ]
                    ]
                ])
            } catch {
                completion(["error": error.localizedDescription])
            }
        }
    }

    private func loadPrivateKey(credId: String) -> SecKey? {
        let tagData = (keychainTagPrefix + credId).data(using: .utf8)!
        let query: [String: Any] = [
            kSecClass as String: kSecClassKey,
            kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
            kSecAttrApplicationTag as String: tagData,
            kSecReturnRef as String: true
        ]
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess else { return nil }
        return (item as! SecKey)
    }

    private func deletePrivateKey(credId: String) {
        let tagData = (keychainTagPrefix + credId).data(using: .utf8)!
        let query: [String: Any] = [
            kSecClass as String: kSecClassKey,
            kSecAttrApplicationTag as String: tagData
        ]
        SecItemDelete(query as CFDictionary)
    }
}

// MARK: - Native Offline Quick Scratchpad Window
final class NativeScratchpadController: NSWindowController {
    private var textView: NSTextView!
    private var statusLabel: NSTextField!
    var onSendToStudio: ((String) -> Void)?
    private let storageKey = "HtetStudioMacNativeScratchpad"

    init(onSend: @escaping (String) -> Void) {
        self.onSendToStudio = onSend
        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 640, height: 480),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        win.title = "Htet Studio — Native Offline Scratchpad"
        win.center()
        super.init(window: win)
        setupUI(in: win)
    }

    required init?(coder: NSCoder) { fatalError() }

    private func setupUI(in win: NSWindow) {
        let container = NSView(frame: win.contentView!.bounds)
        container.autoresizingMask = [.width, .height]

        let topBar = NSStackView()
        topBar.orientation = .horizontal
        topBar.spacing = 8
        topBar.translatesAutoresizingMaskIntoConstraints = false

        statusLabel = NSTextField(labelWithString: "Offline Native macOS Scratchpad (Auto-Saved)")
        statusLabel.font = NSFont.systemFont(ofSize: 11, weight: .medium)
        statusLabel.textColor = .secondaryLabelColor

        let saveBtn = NSButton(title: "Save .md...", target: self, action: #selector(exportMarkdown))
        let sendBtn = NSButton(title: "Send to Htet Studio →", target: self, action: #selector(sendToEditor))
        sendBtn.bezelStyle = .rounded
        sendBtn.keyEquivalent = "\r"

        topBar.addArrangedSubview(statusLabel)
        topBar.addArrangedSubview(NSView())
        topBar.addArrangedSubview(saveBtn)
        topBar.addArrangedSubview(sendBtn)

        let scroll = NSScrollView()
        scroll.hasVerticalScroller = true
        scroll.translatesAutoresizingMaskIntoConstraints = false
        scroll.borderType = .bezelBorder

        textView = NSTextView(frame: NSRect(x: 0, y: 0, width: 620, height: 400))
        textView.isRichText = false
        textView.allowsUndo = true
        textView.usesFindBar = true
        textView.isAutomaticSpellingCorrectionEnabled = true
        textView.isContinuousSpellCheckingEnabled = true
        textView.font = NSFont.systemFont(ofSize: 15)
        textView.textContainerInset = NSSize(width: 14, height: 14)
        textView.string = UserDefaults.standard.string(forKey: storageKey) ?? ""
        textView.delegate = self
        scroll.documentView = textView

        container.addSubview(topBar)
        container.addSubview(scroll)
        NSLayoutConstraint.activate([
            topBar.topAnchor.constraint(equalTo: container.topAnchor, constant: 10),
            topBar.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 14),
            topBar.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -14),
            scroll.topAnchor.constraint(equalTo: topBar.bottomAnchor, constant: 8),
            scroll.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 12),
            scroll.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -12),
            scroll.bottomAnchor.constraint(equalTo: container.bottomAnchor, constant: -12)
        ])
        win.contentView = container
        updateStats()
    }

    private func updateStats() {
        let s = textView.string
        let words = s.split { $0.isWhitespace || $0.isNewline }.count
        statusLabel.stringValue = "Offline Scratchpad · \(words) words · \(s.count) chars"
    }

    @objc private func sendToEditor() {
        let s = textView.string.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty else { return }
        onSendToStudio?(s)
    }

    @objc private func exportMarkdown() {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = "htet-scratchpad.md"
        panel.allowedContentTypes = [UTType(filenameExtension: "md") ?? .plainText]
        if let w = window {
            panel.beginSheetModal(for: w) { [weak self] resp in
                if resp == .OK, let url = panel.url, let txt = self?.textView.string {
                    try? txt.write(to: url, atomically: true, encoding: .utf8)
                }
            }
        }
    }
}

extension NativeScratchpadController: NSTextViewDelegate {
    func textDidChange(_ notification: Notification) {
        UserDefaults.standard.set(textView.string, forKey: storageKey)
        updateStats()
    }
}

// MARK: - Live Local AI Bridge Log Inspector Window
final class BridgeLogWindowController: NSWindowController {
    private var logView: NSTextView!
    private var logBuffer = ""

    init() {
        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 680, height: 420),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        win.title = "Htet Local AI & Voice Bridge Console (127.0.0.1:4891)"
        win.center()
        super.init(window: win)

        let scroll = NSScrollView(frame: win.contentView!.bounds)
        scroll.autoresizingMask = [.width, .height]
        scroll.hasVerticalScroller = true

        logView = NSTextView(frame: scroll.bounds)
        logView.isEditable = false
        logView.font = NSFont.monospacedSystemFont(ofSize: 11.5, weight: .regular)
        logView.backgroundColor = NSColor(calibratedWhite: 0.08, alpha: 1)
        logView.textColor = NSColor(calibratedRed: 0.85, green: 0.95, blue: 0.88, alpha: 1)
        logView.textContainerInset = NSSize(width: 12, height: 12)
        scroll.documentView = logView
        win.contentView = scroll
    }

    required init?(coder: NSCoder) { fatalError() }

    func appendLog(_ chunk: String) {
        logBuffer += chunk
        if logBuffer.count > 40000 {
            logBuffer = String(logBuffer.suffix(30000))
        }
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.logView.string = self.logBuffer
            self.logView.scrollToEndOfDocument(nil)
        }
    }
}

// MARK: - Drag & Drop WebView Wrapper
final class StudioWebView: WKWebView {
    var onDroppedFileURLs: (([URL]) -> Void)?

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        if !extractSupportedFiles(sender).isEmpty { return .copy }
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

    private func extractSupportedFiles(_ info: NSDraggingInfo) -> [URL] {
        guard let list = info.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: nil) as? [URL] else {
            return []
        }
        let exts = Set(["docx", "doc", "md", "txt", "html", "htm"])
        return list.filter { exts.contains($0.pathExtension.lowercased()) }
    }
}

// MARK: - Toolbar Identifier Constants
private extension NSToolbar.Identifier {
    static let studioMain = NSToolbar.Identifier("HtetStudioMainToolbar")
}
private extension NSToolbarItem.Identifier {
    static let newDraft = NSToolbarItem.Identifier("studioNewDraft")
    static let importDoc = NSToolbarItem.Identifier("studioImportDoc")
    static let scratchpad = NSToolbarItem.Identifier("studioScratchpad")
    static let langCycle = NSToolbarItem.Identifier("studioLangCycle")
    static let voiceHub = NSToolbarItem.Identifier("studioVoiceHub")
    static let localBridge = NSToolbarItem.Identifier("studioLocalBridge")
    static let lockTouchId = NSToolbarItem.Identifier("studioLockTouchId")
    static let shareSheet = NSToolbarItem.Identifier("studioShareSheet")
    static let cmdPalette = NSToolbarItem.Identifier("studioCmdPalette")
}

// MARK: - Main Application Delegate
final class HtetStudioAppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, NSToolbarDelegate,
    WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate,
    UNUserNotificationCenterDelegate {

    private let studioBaseURL = URL(string: "https://htet.uk/studio")!
    private let passkeyEngine = MacTouchIDPasskeyEngine()
    private var window: NSWindow!
    private var webView: StudioWebView!
    private var statusItem: NSStatusItem!
    private var lockOverlay: NSVisualEffectView?
    private var scratchpadVC: NativeScratchpadController?
    private lazy var bridgeLogVC = BridgeLogWindowController()
    private var bridgeProcess: Process?
    private var bridgeCheckTimer: Timer?
    private var localBridgeOnline = false
    private var pendingOpenFiles: [URL] = []
    private var statusMenuHealthItem: NSMenuItem?
    private weak var localToolbarItem: NSToolbarItem?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let isSmokeCheck = CommandLine.arguments.contains("--smoke-check")

        setupNotifications()
        setupMenuBar()
        setupStatusBarExtra()
        setupWindowAndWebView()

        if isSmokeCheck {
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

    func applicationDockMenu(_ sender: NSApplication) -> NSMenu? {
        let menu = NSMenu()
        menu.addItem(NSMenuItem(title: "New Blank Draft", action: #selector(actionNewDraft), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Open Native Scratchpad", action: #selector(openScratchpad), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Import DOCX / Markdown...", action: #selector(actionOpenFile), keyEquivalent: ""))
        menu.addItem(NSMenuItem.separator())
        menu.addItem(NSMenuItem(title: "Start Local AI Bridge", action: #selector(startLocalBridge), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Lock with Touch ID", action: #selector(lockScreenWithTouchId), keyEquivalent: ""))
        return menu
    }

    // MARK: - Window, Native NSToolbar & WKWebView
    private func setupWindowAndWebView() {
        let frame = NSRect(x: 0, y: 0, width: 1420, height: 900)
        window = NSWindow(
            contentRect: frame,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Htet Studio — macOS Editorial & Research Suite"
        window.center()
        window.minSize = NSSize(width: 980, height: 660)
        window.setFrameAutosaveName("HtetStudioMainWindow")
        window.isReleasedWhenClosed = false
        window.delegate = self

        let toolbar = NSToolbar(identifier: .studioMain)
        toolbar.delegate = self
        toolbar.displayMode = .iconAndLabel
        toolbar.allowsUserCustomization = true
        window.toolbar = toolbar
        window.toolbarStyle = .unified

        let config = WKWebViewConfiguration()
        config.websiteDataStore = WKWebsiteDataStore.default()
        config.applicationNameForUserAgent = "HtetStudioMac/2.1 Safari/605.1.15"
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

    // MARK: - NSToolbarDelegate
    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        return [.newDraft, .importDoc, .scratchpad, .langCycle, .flexibleSpace, .voiceHub, .localBridge, .lockTouchId, .shareSheet, .cmdPalette]
    }

    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        return [.newDraft, .importDoc, .scratchpad, .langCycle, .flexibleSpace, .voiceHub, .localBridge, .lockTouchId, .shareSheet, .cmdPalette]
    }

    func toolbar(_ toolbar: NSToolbar, itemForItemIdentifier itemIdentifier: NSToolbarItem.Identifier, willBeInsertedIntoToolbar flag: Bool) -> NSToolbarItem? {
        let item = NSToolbarItem(itemIdentifier: itemIdentifier)
        switch itemIdentifier {
        case .newDraft:
            item.label = "New Draft"
            item.toolTip = "New Blank Draft (⌘N)"
            item.image = NSImage(systemSymbolName: "square.and.pencil", accessibilityDescription: "New Draft")
            item.action = #selector(actionNewDraft)
        case .importDoc:
            item.label = "Import"
            item.toolTip = "Import DOCX / Markdown (⌘O)"
            item.image = NSImage(systemSymbolName: "doc.badge.plus", accessibilityDescription: "Import")
            item.action = #selector(actionOpenFile)
        case .scratchpad:
            item.label = "Scratchpad"
            item.toolTip = "Offline Native macOS Scratchpad (⌘⇧N)"
            item.image = NSImage(systemSymbolName: "note.text", accessibilityDescription: "Scratchpad")
            item.action = #selector(openScratchpad)
        case .langCycle:
            item.label = "MM / EN"
            item.toolTip = "Cycle Burmese / English / Split (⌘\\)"
            item.image = NSImage(systemSymbolName: "rectangle.split.2x1", accessibilityDescription: "Split View")
            item.action = #selector(actionLangCycle)
        case .voiceHub:
            item.label = "Voice AI"
            item.toolTip = "Female Voice Studio (⌘3)"
            item.image = NSImage(systemSymbolName: "waveform", accessibilityDescription: "Voice AI")
            item.action = #selector(actionTabVoice)
        case .localBridge:
            item.label = "Local AI"
            item.toolTip = "Toggle Built-in Local AI & Voice Server (Port 4891)"
            item.image = NSImage(systemSymbolName: "cpu", accessibilityDescription: "Local AI")
            item.action = #selector(toggleLocalBridge)
            localToolbarItem = item
        case .lockTouchId:
            item.label = "Touch ID"
            item.toolTip = "Lock Screen with Touch ID (⌘⇧L)"
            item.image = NSImage(systemSymbolName: "touchid", accessibilityDescription: "Touch ID")
            item.action = #selector(lockScreenWithTouchId)
        case .shareSheet:
            item.label = "Share"
            item.toolTip = "Share via macOS Share Sheet (AirDrop, Notes, Mail...)"
            item.image = NSImage(systemSymbolName: "square.and.arrow.up", accessibilityDescription: "Share")
            item.action = #selector(openNativeShareSheet(_:))
        case .cmdPalette:
            item.label = "Commands"
            item.toolTip = "Studio Command Palette (⌘K)"
            item.image = NSImage(systemSymbolName: "command", accessibilityDescription: "Commands")
            item.action = #selector(actionCmdPalette)
        default:
            return nil
        }
        item.target = self
        return item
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
        let scratchItem = NSMenuItem(title: "Open Native Offline Scratchpad...", action: #selector(openScratchpad), keyEquivalent: "N")
        scratchItem.keyEquivalentModifierMask = [.command, .shift]
        fileMenu.addItem(scratchItem)
        fileMenu.addItem(NSMenuItem(title: "Open / Import DOCX or Markdown...", action: #selector(actionOpenFile), keyEquivalent: "o"))
        fileMenu.addItem(NSMenuItem.separator())
        fileMenu.addItem(NSMenuItem(title: "Save / Publish Draft", action: #selector(actionSave), keyEquivalent: "s"))
        let syncItem = NSMenuItem(title: "Sync Cloud Draft Now", action: #selector(actionSync), keyEquivalent: "S")
        syncItem.keyEquivalentModifierMask = [.command, .shift]
        fileMenu.addItem(syncItem)
        fileMenu.addItem(NSMenuItem.separator())
        fileMenu.addItem(NSMenuItem(title: "Open Bundled Offline Archive", action: #selector(openOfflineBundle), keyEquivalent: ""))
        fileMenu.addItem(NSMenuItem(title: "Share via macOS...", action: #selector(openNativeShareSheet(_:)), keyEquivalent: ""))
        fileMenu.addItem(NSMenuItem(title: "Print / Save as PDF...", action: #selector(actionPrint), keyEquivalent: "p"))

        // 3. Edit Menu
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
        studioMenu.addItem(NSMenuItem(title: "Security & Touch ID Passkey", action: #selector(actionTabSecurity), keyEquivalent: "7"))
        studioMenu.addItem(NSMenuItem.separator())
        studioMenu.addItem(NSMenuItem(title: "Start Built-in Local AI Bridge", action: #selector(startLocalBridge), keyEquivalent: ""))
        let logItem = NSMenuItem(title: "Show Local AI Bridge Logs", action: #selector(showBridgeLogs), keyEquivalent: "l")
        logItem.keyEquivalentModifierMask = [.command, .option]
        studioMenu.addItem(logItem)
        studioMenu.addItem(NSMenuItem(title: "Connect / Reconnect Online Studio", action: #selector(connectOnlineStudio), keyEquivalent: "r"))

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
        menu.addItem(NSMenuItem(title: "Open Native Scratchpad", action: #selector(openScratchpad), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Import DOCX / Markdown...", action: #selector(actionOpenFile), keyEquivalent: ""))
        menu.addItem(NSMenuItem.separator())
        menu.addItem(NSMenuItem(title: "Start Built-in Local AI Bridge", action: #selector(startLocalBridge), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Show Local AI Bridge Console", action: #selector(showBridgeLogs), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Stop Managed Local Bridge", action: #selector(stopLocalBridge), keyEquivalent: ""))
        menu.addItem(NSMenuItem.separator())
        menu.addItem(NSMenuItem(title: "Lock Window with Touch ID", action: #selector(lockScreenWithTouchId), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Open Public Site (htet.uk)", action: #selector(openPublicWebsite), keyEquivalent: ""))
        statusItem.menu = menu
    }

    // MARK: - Local AI Bridge Management (Uses Bundled Resources Inside .app First!)
    private func startBridgeHealthPolling() {
        checkLocalBridgeHealth()
        bridgeCheckTimer = Timer.scheduledTimer(withTimeInterval: 7.0, repeats: true) { [weak self] _ in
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
                    ? "🟢 Local AI & Voice Bridge: Ready (127.0.0.1:4891)"
                    : "⚪ Local AI & Voice Bridge: Offline"
                self.statusItem.button?.title = ok ? "🖋 Studio ●" : "🖋 Studio"
                self.localToolbarItem?.label = ok ? "Local AI ●" : "Local AI"
            }
        }.resume()
    }

    @objc private func toggleLocalBridge() {
        if localBridgeOnline || (bridgeProcess?.isRunning == true) {
            stopLocalBridge()
        } else {
            startLocalBridge()
        }
    }

    @objc private func startLocalBridge() {
        if localBridgeOnline {
            sendNativeNotification(title: "Local AI Bridge Ready", body: "Built-in companion server is running at http://127.0.0.1:4891.")
            return
        }
        let fm = FileManager.default
        let home = fm.homeDirectoryForCurrentUser.path
        let bundledBridge = Bundle.main.resourceURL?.appendingPathComponent("local-bridge/server.mjs").path

        let candidates = [
            "\(home)/HtetStudioLocal/server.mjs",
            "\(home)/HtetStudioLocal/Start-Htet-Local.command",
            bundledBridge ?? "",
            "\(home)/Downloads/ထက်၂/local-bridge/server.mjs"
        ].filter { !$0.isEmpty }

        guard let target = candidates.first(where: { fm.fileExists(atPath: $0) }) else {
            sendNativeNotification(title: "Local Bridge Not Found", body: "Node/server.mjs could not be located.")
            return
        }

        let proc = Process()
        let outPipe = Pipe()
        proc.standardOutput = outPipe
        proc.standardError = outPipe
        outPipe.fileHandleForReading.readabilityHandler = { [weak self] fh in
            let data = fh.availableData
            if !data.isEmpty, let txt = String(data: data, encoding: .utf8) {
                self?.bridgeLogVC.appendLog(txt)
            }
        }

        if target.hasSuffix(".command") {
            proc.executableURL = URL(fileURLWithPath: "/bin/zsh")
            proc.arguments = [target]
        } else {
            let nodePath = ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"].first(where: { fm.fileExists(atPath: $0) })
            guard let resolvedNode = nodePath else {
                sendNativeNotification(title: "Node.js Required", body: "Install Node.js (Homebrew) or run ~/HtetStudioLocal/setup-local.sh for Local AI.")
                return
            }
            proc.executableURL = URL(fileURLWithPath: resolvedNode)
            proc.arguments = [target]
            proc.currentDirectoryURL = URL(fileURLWithPath: target).deletingLastPathComponent()
        }

        do {
            bridgeLogVC.appendLog("[Htet Studio Mac] Starting bridge: \(target)\n")
            try proc.run()
            bridgeProcess = proc
            sendNativeNotification(title: "Local AI Bridge Started", body: "Listening at http://127.0.0.1:4891")
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in
                self?.checkLocalBridgeHealth()
            }
        } catch {
            bridgeLogVC.appendLog("[Error] \(error.localizedDescription)\n")
            sendNativeNotification(title: "Bridge Launch Failed", body: error.localizedDescription)
        }
    }

    @objc private func stopLocalBridge() {
        if let proc = bridgeProcess, proc.isRunning {
            proc.terminate()
            bridgeProcess = nil
            bridgeLogVC.appendLog("[Htet Studio Mac] Bridge stopped.\n")
            sendNativeNotification(title: "Local Bridge Stopped", body: "Managed Local AI companion stopped.")
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in
            self?.checkLocalBridgeHealth()
        }
    }

    @objc private func showBridgeLogs() {
        bridgeLogVC.showWindow(nil)
        bridgeLogVC.window?.makeKeyAndOrderFront(nil)
    }

    // MARK: - Native Scratchpad & Offline Archive
    @objc private func openScratchpad() {
        if scratchpadVC == nil {
            scratchpadVC = NativeScratchpadController { [weak self] text in
                guard let self = self else { return }
                let safeData = try? JSONSerialization.data(withJSONObject: text, options: [.fragmentsAllowed])
                let literal = safeData.flatMap { String(data: $0, encoding: .utf8) } ?? "\"\""
                self.showStudioWindow()
                self.webView.evaluateJavaScript("window.HtetMacBridge?.insertFromScratchpad(\(literal))", completionHandler: nil)
            }
        }
        scratchpadVC?.showWindow(nil)
        scratchpadVC?.window?.makeKeyAndOrderFront(nil)
    }

    @objc private func openOfflineBundle() {
        if let offlineIndex = Bundle.main.resourceURL?.appendingPathComponent("offline-site/index.html"),
           FileManager.default.fileExists(atPath: offlineIndex.path) {
            showStudioWindow()
            webView.loadFileURL(offlineIndex, allowingReadAccessTo: offlineIndex.deletingLastPathComponent())
        } else {
            sendNativeNotification(title: "Offline Bundle Unavailable", body: "Please check offline-site resources.")
        }
    }

    @objc private func connectOnlineStudio() {
        showStudioWindow()
        webView.load(URLRequest(url: studioBaseURL))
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
        passkeyEngine.authenticateWithTouchID(reason: "Unlock Htet Studio Writing Desk") { [weak self] ok, _, _ in
            if ok {
                self?.lockOverlay?.removeFromSuperview()
                self?.lockOverlay = nil
            }
        }
    }

    // MARK: - Native Share Sheet & Print / PDF
    @objc private func openNativeShareSheet(_ sender: Any?) {
        webView.evaluateJavaScript("window.HtetMacBridge?.getSharePayload()") { [weak self] res, _ in
            guard let self = self else { return }
            let dict = res as? [String: Any]
            let title = (dict?["title"] as? String) ?? "Htet Official Studio"
            let urlStr = (dict?["url"] as? String) ?? "https://htet.uk/"
            let items: [Any] = [title, URL(string: urlStr) ?? self.studioBaseURL]
            let picker = NSSharingServicePicker(items: items)
            if let anchor = (sender as? NSView) ?? self.window.contentView {
                let rect = NSRect(x: anchor.bounds.midX, y: anchor.bounds.maxY - 24, width: 1, height: 1)
                picker.show(relativeTo: rect, of: anchor, preferredEdge: .minY)
            }
        }
    }

    @objc private func actionPrint() {
        let info = NSPrintInfo.shared
        let op = webView.printOperation(with: info)
        op.showsPrintPanel = true
        op.showsProgressPanel = true
        op.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
    }

    // MARK: - Native Actions & Web Bridge Calls
    @objc private func showAboutPanel() {
        NSApp.orderFrontStandardAboutPanel(options: [
            .applicationName: "Htet Studio",
            .applicationVersion: "2.1.0",
            .version: "macOS Native Suite (Touch ID Passkey + Offline Bundle + Bridge)",
            .credits: NSAttributedString(string: "Editorial & Research Publishing Desk connected live to htet.uk/studio with hardware macOS Touch ID ECDSA P-256 Passkeys, Native Scratchpad, and built-in Local AI Bridge.")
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

    private func resolveJsCall(_ requestId: String, payload: [String: Any]) {
        guard !requestId.isEmpty,
              let jsonData = try? JSONSerialization.data(withJSONObject: payload, options: []),
              let jsonStr = String(data: jsonData, encoding: .utf8),
              let idData = try? JSONSerialization.data(withJSONObject: requestId, options: [.fragmentsAllowed]),
              let idStr = String(data: idData, encoding: .utf8) else { return }
        DispatchQueue.main.async { [weak self] in
            self?.webView.evaluateJavaScript("window.__htetMacResolve?.(\(idStr), \(jsonStr))", completionHandler: nil)
        }
    }

    // MARK: - WKNavigationDelegate & Offline Fallback
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if !pendingOpenFiles.isEmpty {
            let queued = pendingOpenFiles
            pendingOpenFiles.removeAll()
            queued.forEach { importFileIntoStudio($0) }
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let nsErr = error as NSError
        if nsErr.code == NSURLErrorCancelled { return }
        let offlineHtml = """
        <!doctype html><html><body style="font-family:-apple-system,sans-serif;background:#FAF8F5;color:#252321;display:flex;align-items:center;justify-content:center;min-height:90vh;margin:0;text-align:center;">
        <div style="max-width:460px;padding:32px;background:#fff;border-radius:20px;border:1px solid #e6dfd5;box-shadow:0 12px 30px rgba(0,0,0,0.06);">
          <h2 style="margin:0 0 8px;">Offline Mode — Htet Studio</h2>
          <p style="font-size:13px;color:#6b645c;line-height:1.6;">အင်တာနက် ချိတ်ဆက်မှု မရရှိသေးပါ (\(error.localizedDescription))။<br>Native Scratchpad (⌘⇧N) ဖြင့် စာဆက်ရေးနိုင်သလို Bundled Offline Archive ကိုလည်း ဖတ်ရှုနိုင်ပါသည်။</p>
          <div style="display:flex;gap:10px;justify-content:center;margin-top:18px;">
            <button onclick="window.webkit.messageHandlers.htetStudioMac.postMessage({type:'reconnect'})" style="padding:10px 16px;border-radius:10px;border:0;background:#B83A2D;color:#fff;font-weight:700;cursor:pointer;">Retry Online</button>
            <button onclick="window.webkit.messageHandlers.htetStudioMac.postMessage({type:'open_offline_bundle'})" style="padding:10px 16px;border-radius:10px;border:1px solid #d5cbc0;background:#FAF8F5;color:#252321;font-weight:600;cursor:pointer;">Offline Archive</button>
            <button onclick="window.webkit.messageHandlers.htetStudioMac.postMessage({type:'open_scratchpad'})" style="padding:10px 16px;border-radius:10px;border:1px solid #d5cbc0;background:#FAF8F5;color:#252321;font-weight:600;cursor:pointer;">Scratchpad</button>
          </div>
        </div></body></html>
        """
        webView.loadHTMLString(offlineHtml, baseURL: nil)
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
        if url.isFileURL || url.scheme == "about" {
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

    // MARK: - WKUIDelegate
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

    // MARK: - JS -> macOS Message Handler (Passkeys + Notifications + Offline + Bridge)
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "htetStudioMac",
              let dict = message.body as? [String: Any],
              let type = dict["type"] as? String else { return }

        let reqId = (dict["requestId"] as? String) ?? ""

        switch type {
        case "notify":
            let title = (dict["title"] as? String) ?? "Htet Studio"
            let body = (dict["body"] as? String) ?? ""
            sendNativeNotification(title: title, body: body)
        case "badge":
            let count = (dict["count"] as? Int) ?? 0
            NSApp.dockTile.badgeLabel = count > 0 ? String(count) : nil
        case "passkey_status":
            let allowList = (dict["allowIds"] as? [String])
            let match = passkeyEngine.hasMatchingKey(allowIds: allowList)
            resolveJsCall(reqId, payload: ["hasKey": match != nil, "credentialId": match ?? ""])
        case "passkey_register":
            let opts = (dict["options"] as? [String: Any]) ?? [:]
            let challenge = (opts["challenge"] as? String) ?? ""
            let label = (dict["label"] as? String) ?? "Htet Studio Mac Touch ID"
            passkeyEngine.registerPasskey(challenge: challenge, label: label) { [weak self] res in
                self?.resolveJsCall(reqId, payload: res)
            }
        case "passkey_assert":
            let opts = (dict["options"] as? [String: Any]) ?? [:]
            let challenge = (opts["challenge"] as? String) ?? ""
            let rpId = (opts["rpId"] as? String) ?? "htet.uk"
            let allowArr = (opts["allowCredentials"] as? [[String: Any]])?.compactMap { $0["id"] as? String }
            passkeyEngine.assertPasskey(challenge: challenge, rpId: rpId, allowIds: allowArr) { [weak self] res in
                self?.resolveJsCall(reqId, payload: res)
            }
        case "reconnect":
            connectOnlineStudio()
        case "open_offline_bundle":
            openOfflineBundle()
        case "open_scratchpad":
            openScratchpad()
        default:
            break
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
