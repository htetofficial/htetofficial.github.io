#!/usr/bin/env python3
"""
Htet Official — Native macOS ARM64 (Apple Silicon) App Build Engine
Produces a high-performance native macOS application with:
1. Native Menu Bar Companion (Status Item / Menulet) with quick lookup and daily quote.
2. Floating Instant Dictionary & Vocabulary HUD with real-time Burmese/English search.
3. Apple Silicon Metal-accelerated WKWebView with Zen Distraction-Free Reader Mode.
4. Native macOS Share Sheet, NSSavePanel PDF exporter, and system audio haptics.
5. Dual-Engine Live Edge & Offline Bundled Engine with automatic failover.
6. Ad-hoc signed .app bundle and standalone drag-and-drop .dmg installer.
"""

import os
import sys
import shutil
import subprocess
import json

WORKSPACE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD_DIR = os.path.join(WORKSPACE, "macos-native")
APP_BUNDLE = os.path.join(BUILD_DIR, "Htet.app")
CONTENTS = os.path.join(APP_BUNDLE, "Contents")
MACOS_DIR = os.path.join(CONTENTS, "MacOS")
RESOURCES_DIR = os.path.join(CONTENTS, "Resources")
WWW_DIR = os.path.join(RESOURCES_DIR, "www")
SOURCES_DIR = os.path.join(BUILD_DIR, "Sources")

def run_cmd(cmd, cwd=BUILD_DIR):
    print(f"[CMD] {cmd if isinstance(cmd, str) else ' '.join(cmd)}")
    res = subprocess.run(cmd, cwd=cwd, shell=isinstance(cmd, str), capture_output=True, text=True)
    if res.returncode != 0:
        print(f"[ERROR] Return code {res.returncode}")
        print("STDOUT:", res.stdout)
        print("STDERR:", res.stderr)
        sys.exit(1)
    return res.stdout

def prepare_directories():
    if os.path.exists(BUILD_DIR):
        shutil.rmtree(BUILD_DIR)
    os.makedirs(MACOS_DIR, exist_ok=True)
    os.makedirs(RESOURCES_DIR, exist_ok=True)
    os.makedirs(WWW_DIR, exist_ok=True)
    os.makedirs(SOURCES_DIR, exist_ok=True)
    print("✓ Clean directory structure initialized")

def generate_app_icon():
    src_icon = os.path.join(WORKSPACE, "assets", "favicon.png")
    iconset_dir = os.path.join(BUILD_DIR, "AppIcon.iconset")
    os.makedirs(iconset_dir, exist_ok=True)

    sizes = [
        ("icon_16x16.png", 16),
        ("icon_16x16@2x.png", 32),
        ("icon_32x32.png", 32),
        ("icon_32x32@2x.png", 64),
        ("icon_128x128.png", 128),
        ("icon_128x128@2x.png", 256),
        ("icon_256x256.png", 256),
        ("icon_256x256@2x.png", 512),
        ("icon_512x512.png", 512),
        ("icon_512x512@2x.png", 1024),
    ]
    for name, size in sizes:
        out_path = os.path.join(iconset_dir, name)
        subprocess.run(["sips", "-z", str(size), str(size), src_icon, "--out", out_path], check=True, stdout=subprocess.DEVNULL)

    icns_path = os.path.join(RESOURCES_DIR, "AppIcon.icns")
    run_cmd(f"iconutil -c icns {iconset_dir} -o {icns_path}")
    print("✓ Retina AppIcon.icns generated and placed in Resources")

def copy_web_assets():
    # Include all web pages, css, fonts, and data for offline capability
    items = [
        "index.html", "articles.html", "publications.html", "journal.html",
        "glossary.html", "about.html", "contact.html", "technology.html",
        "dictionary.html", "translate.html", "article.html", "offline.html", "404.html",
        "manifest.json", "manifest.webmanifest", "sw.js",
        "css", "fonts", "data"
    ]
    for item in items:
        src = os.path.join(WORKSPACE, item)
        dst = os.path.join(WWW_DIR, item)
        if os.path.isdir(src):
            shutil.copytree(src, dst, ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*"))
        elif os.path.isfile(src):
            shutil.copy2(src, dst)

    # Copy js excluding js/data (duplicate)
    shutil.copytree(
        os.path.join(WORKSPACE, "js"),
        os.path.join(WWW_DIR, "js"),
        ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*", "data")
    )

    # Copy assets excluding assets/audio (audio streamed online / synthesized)
    shutil.copytree(
        os.path.join(WORKSPACE, "assets"),
        os.path.join(WWW_DIR, "assets"),
        ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*", "audio")
    )
    print("✓ Offline Web & Research Assets bundled into Resources/www")

def write_info_plist():
    plist_content = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleExecutable</key>
    <string>Htet</string>
    <key>CFBundleIconFile</key>
    <string>AppIcon</string>
    <key>CFBundleIdentifier</key>
    <string>org.htetofficial.macos</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>ထက်</string>
    <key>CFBundleDisplayName</key>
    <string>ထက် (Htet Official)</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>1.0.0</string>
    <key>CFBundleVersion</key>
    <string>1</string>
    <key>LSMinimumSystemVersion</key>
    <string>12.0</string>
    <key>NSHighResolutionCapable</key>
    <true/>
    <key>NSHumanReadableCopyright</key>
    <string>Copyright © 2026 Htet (Htet Myat Ekri). All rights reserved.</string>
    <key>NSAppTransportSecurity</key>
    <dict>
        <key>NSAllowsArbitraryLoads</key>
        <true/>
    </dict>
    <key>CFBundleURLTypes</key>
    <array>
        <dict>
            <key>CFBundleURLName</key>
            <string>org.htetofficial.macos</string>
            <key>CFBundleURLSchemes</key>
            <array>
                <string>htet</string>
            </array>
        </dict>
    </array>
</dict>
</plist>
"""
    with open(os.path.join(CONTENTS, "Info.plist"), "w") as f:
        f.write(plist_content.strip())
    print("✓ Info.plist generated")

def write_swift_sources():
    # 1. DictionaryHUD.swift (Instant Vocabulary & Dictionary Lookup Panel)
    dict_swift = """import Cocoa
import Foundation

class DictionaryHUDController: NSWindowController {
    private var searchField: NSSearchField!
    private var resultTextView: NSTextView!
    private var countLabel: NSTextField!
    private var lexicon: [[String: Any]] = []

    init() {
        let window = NSPanel(
            contentRect: NSRect(x: 0, y: 0, width: 480, height: 420),
            styleMask: [.titled, .closable, .resizable, .utilityWindow, .hudWindow],
            backing: .buffered,
            defer: false
        )
        super.init(window: window)
        window.title = "မြန်မာ ဝေါဟာရ အဘိဓာန် (Quick Dictionary HUD)"
        window.center()
        window.isFloatingPanel = true
        window.level = .floating
        window.hidesOnDeactivate = false
        setupUI()
        loadLexiconData()
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    private func setupUI() {
        guard let contentView = window?.contentView else { return }

        // Search Field
        searchField = NSSearchField(frame: NSRect(x: 20, y: 360, width: 440, height: 32))
        searchField.placeholderString = "စာလုံး ရိုက်ထည့်၍ ရှာဖွေပါ (ဥပမာ - ဒီမိုကရေစီ, တော်လှန်ရေး, စိတ်ဓာတ်)..."
        searchField.target = self
        searchField.action = #selector(performSearch)
        searchField.autoresizingMask = [.width, .minYMargin]
        contentView.addSubview(searchField)

        // Count Label
        countLabel = NSTextField(frame: NSRect(x: 22, y: 335, width: 436, height: 20))
        countLabel.isEditable = false
        countLabel.isBordered = false
        countLabel.backgroundColor = .clear
        countLabel.textColor = .secondaryLabelColor
        countLabel.font = NSFont.systemFont(ofSize: 11)
        countLabel.stringValue = "အဘိဓာန် အချက်အလက်များ အဆင်သင့်ရှိပါသည်"
        countLabel.autoresizingMask = [.width, .minYMargin]
        contentView.addSubview(countLabel)

        // Scrollable Results
        let scrollView = NSScrollView(frame: NSRect(x: 20, y: 55, width: 440, height: 275))
        scrollView.hasVerticalScroller = true
        scrollView.borderType = .noBorder
        scrollView.autoresizingMask = [.width, .height]

        resultTextView = NSTextView(frame: scrollView.bounds)
        resultTextView.isEditable = false
        resultTextView.isSelectable = true
        resultTextView.backgroundColor = .clear
        resultTextView.textColor = .textColor
        resultTextView.font = NSFont.systemFont(ofSize: 13)
        resultTextView.textContainerInset = NSSize(width: 8, height: 8)
        resultTextView.string = "ရှာဖွေလိုသော စကားလုံး သို့မဟုတ် ဝေါဟာရကို အပေါ်ရှိ ရှာဖွေရန် အကွက်တွင် ရိုက်ထည့်ပါ။"

        scrollView.documentView = resultTextView
        contentView.addSubview(scrollView)

        // Bottom Copy Button
        let copyBtn = NSButton(frame: NSRect(x: 20, y: 15, width: 140, height: 28))
        copyBtn.title = "ကူးယူရန် (Copy)"
        copyBtn.bezelStyle = .rounded
        copyBtn.target = self
        copyBtn.action = #selector(copyResult)
        copyBtn.autoresizingMask = [.maxXMargin, .maxYMargin]
        contentView.addSubview(copyBtn)

        let clearBtn = NSButton(frame: NSRect(x: 168, y: 15, width: 100, height: 28))
        clearBtn.title = "ရှင်းထုတ်ရန်"
        clearBtn.bezelStyle = .rounded
        clearBtn.target = self
        clearBtn.action = #selector(clearSearch)
        clearBtn.autoresizingMask = [.maxXMargin, .maxYMargin]
        contentView.addSubview(clearBtn)
    }

    private func loadLexiconData() {
        guard let bundle = Bundle.main.resourcePath else { return }
        let lexiconPath = (bundle as NSString).appendingPathComponent("www/data/nara-lexicon.json")
        let glossaryPath = (bundle as NSString).appendingPathComponent("www/data/glossary.json")

        var loaded: [[String: Any]] = []

        // Try load nara-lexicon
        if let data = try? Data(contentsOf: URL(fileURLWithPath: lexiconPath)),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let entries = json["entries"] as? [[String: Any]] {
            loaded.append(contentsOf: entries)
        }

        // Try load glossary
        if let data = try? Data(contentsOf: URL(fileURLWithPath: glossaryPath)),
           let list = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] {
            loaded.append(contentsOf: list)
        }

        self.lexicon = loaded
        if !loaded.isEmpty {
            countLabel.stringValue = "ဝေါဟာရပေါင်း \\(loaded.count) ခုကို အော့ဖ်လိုင်း တိုက်ရိုက် ရှာဖွေနိုင်ပါသည်"
        }
    }

    @objc func performSearch() {
        let query = searchField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !query.isEmpty else {
            resultTextView.string = "ရှာဖွေလိုသော စကားလုံး သို့မဟုတ် ဝေါဟာရကို ရိုက်ထည့်ပါ။"
            countLabel.stringValue = "ဝေါဟာရပေါင်း \\(lexicon.count) ခုကို ရှာဖွေနိုင်ပါသည်"
            return
        }

        var matched: [String] = []
        for item in lexicon {
            let termMM = (item["term_mm"] as? String ?? item["word"] as? String ?? item["term"] as? String ?? "").lowercased()
            let termEN = (item["term_en"] as? String ?? item["definition_en"] as? String ?? "").lowercased()
            let defMM = (item["definition_mm"] as? String ?? item["meaning"] as? String ?? "").lowercased()

            if termMM.contains(query) || termEN.contains(query) || defMM.contains(query) {
                let title = item["term_mm"] as? String ?? item["word"] as? String ?? item["term"] as? String ?? ""
                let en = item["term_en"] as? String ?? ""
                let def = item["definition_mm"] as? String ?? item["meaning"] as? String ?? ""
                let pos = item["pos"] as? String ?? item["category"] as? String ?? ""

                var entry = "📌 " + title
                if !en.isEmpty { entry += " (\\(en))" }
                if !pos.isEmpty { entry += " [\\(pos)]" }
                entry += "\\n" + (def.isEmpty ? "အဓိပ္ပာယ် ရှင်းလင်းချက် မရှိသေးပါ။" : def)
                matched.append(entry)
                if matched.count >= 25 { break }
            }
        }

        if matched.isEmpty {
            resultTextView.string = "'\\(query)' နှင့် ကိုက်ညီသော စကားလုံး မတွေ့ရှိပါ။\\n\\nအကြံပြုချက်: မြန်မာလို သို့မဟုတ် အင်္ဂလိပ်လို အဓိပ္ပာယ်တူ စကားလုံးများကို ပြောင်းလဲရိုက်ထည့်ကြည့်ပါ။"
            countLabel.stringValue = "ရလဒ် မတွေ့ရှိပါ"
        } else {
            NSSound(named: "Pop")?.play()
            resultTextView.string = matched.joined(separator: "\\n\\n──────────────────\\n\\n")
            countLabel.stringValue = "ကိုက်ညီသော ရလဒ် \\(matched.count) ခု တွေ့ရှိပါသည်"
        }
    }

    @objc func copyResult() {
        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(resultTextView.string, forType: .string)
        NSSound(named: "Glass")?.play()
        countLabel.stringValue = "✓ ရှင်းလင်းချက်ကို Clipboard သို့ ကူးယူပြီးပါပြီ"
    }

    @objc func clearSearch() {
        searchField.stringValue = ""
        resultTextView.string = "ရှာဖွေလိုသော စကားလုံး သို့မဟုတ် ဝေါဟာရကို အပေါ်ရှိ ရှာဖွေရန် အကွက်တွင် ရိုက်ထည့်ပါ။"
        countLabel.stringValue = "ဝေါဟာရပေါင်း \\(lexicon.count) ခုကို ရှာဖွေနိုင်ပါသည်"
        searchField.becomeFirstResponder()
    }

    func lookup(word: String) {
        window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        searchField.stringValue = word
        performSearch()
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "DictionaryHUD.swift"), "w") as f:
        f.write(dict_swift.strip())

    # 2. MenuBarController.swift (macOS Menu Bar Status Item)
    menu_swift = """import Cocoa
import Foundation

class MenuBarController: NSObject {
    private var statusItem: NSStatusItem!
    private var quotes: [[String: Any]] = []
    weak var appDelegate: AppDelegate?

    init(appDelegate: AppDelegate) {
        self.appDelegate = appDelegate
        super.init()
        setupStatusItem()
        loadQuotesData()
    }

    private func setupStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let button = statusItem.button {
            button.title = "ထ"
            button.toolTip = "ထက် (Htet Official - Research Studio)"
            button.font = NSFont.systemFont(ofSize: 14, weight: .bold)
        }
        rebuildMenu()
    }

    private func loadQuotesData() {
        guard let bundle = Bundle.main.resourcePath else { return }
        let quotesPath = (bundle as NSString).appendingPathComponent("www/data/quotes.json")
        if let data = try? Data(contentsOf: URL(fileURLWithPath: quotesPath)),
           let list = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] {
            self.quotes = list
        }
    }

    func rebuildMenu() {
        let menu = NSMenu()

        // 1. App Header
        let titleItem = NSMenuItem(title: "ထက် (Htet Official) • macOS Studio", action: nil, keyEquivalent: "")
        titleItem.isEnabled = false
        menu.addItem(titleItem)
        menu.addItem(NSMenuItem.separator())

        // 2. Instant Dictionary HUD
        let dictItem = NSMenuItem(title: "🔍 အမြန် အဘိဓာန် ရှာဖွေမှု (Quick Dictionary)...", action: #selector(openDictionaryHUD), keyEquivalent: "d")
        dictItem.keyEquivalentModifierMask = [.command, .shift]
        dictItem.target = self
        menu.addItem(dictItem)

        // 3. Random Inspiring Quote
        let quoteItem = NSMenuItem(title: "💡 နေ့စဉ် အတွေးအမြင်နှင့် ကောက်နုတ်ချက် (Quote)...", action: #selector(showRandomQuote), keyEquivalent: "")
        quoteItem.target = self
        menu.addItem(quoteItem)
        menu.addItem(NSMenuItem.separator())

        // 4. Quick Jump Submenu
        let jumpMenu = NSMenu()
        let sections = [
            ("🏠 ပင်မ စာမျက်နှာ (Home)", "index.html"),
            ("📝 သုတေသန စာတမ်းများ (Articles)", "articles.html"),
            ("📖 စာအုပ်နှင့် စာတမ်းငယ်များ (Publications)", "publications.html"),
            ("📔 အတွေးအမြင် ဒိုင်ယာရီ (Journal)", "journal.html"),
            ("📕 ဝေါဟာရ အဘိဓာန် (Glossary)", "glossary.html"),
            ("⚙️ နည်းပညာ မှတ်တမ်း (Technology)", "technology.html"),
            ("👤 အကြောင်း (About Htet)", "about.html")
        ]
        for (label, path) in sections {
            let item = NSMenuItem(title: label, action: #selector(jumpToSection(_:)), keyEquivalent: "")
            item.representedObject = path
            item.target = self
            jumpMenu.addItem(item)
        }
        let jumpSub = NSMenuItem(title: "📚 ကဏ္ဍခွဲများသို့ အမြန်သွားရန်...", action: nil, keyEquivalent: "")
        jumpSub.submenu = jumpMenu
        menu.addItem(jumpSub)

        // 5. Network Switcher (Live vs Offline)
        let modeItem = NSMenuItem(
            title: appDelegate?.isOfflineMode == true ? "🌐 Live Edge သို့ ပြောင်းမည် (Cloudflare)" : "📦 100% Offline Engine သို့ ပြောင်းမည်",
            action: #selector(toggleNetworkMode),
            keyEquivalent: ""
        )
        modeItem.target = self
        menu.addItem(modeItem)
        menu.addItem(NSMenuItem.separator())

        // 6. Show Main Window
        let showItem = NSMenuItem(title: "🪟 ပင်မ ပြတင်းပေါက် ဖွင့်ရန် (Show Window)", action: #selector(showMainWindow), keyEquivalent: "o")
        showItem.keyEquivalentModifierMask = [.command, .shift]
        showItem.target = self
        menu.addItem(showItem)

        // 7. Quit
        let quitItem = NSMenuItem(title: "🚪 ပိတ်ရန် (Quit)", action: #selector(quitApp), keyEquivalent: "q")
        quitItem.target = self
        menu.addItem(quitItem)

        statusItem.menu = menu
    }

    @objc func openDictionaryHUD() {
        appDelegate?.dictionaryController.window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func showRandomQuote() {
        guard !quotes.isEmpty else { return }
        let quote = quotes.randomElement()!
        let textMM = quote["quote_mm"] as? String ?? quote["text"] as? String ?? ""
        let author = quote["author"] as? String ?? "ထက်"

        let alert = NSAlert()
        alert.messageText = "💡 နေ့စဉ် အတွေးအမြင် ကောက်နုတ်ချက်"
        alert.informativeText = "\\"\\(textMM)\\"\\n\\n— \\(author)"
        alert.alertStyle = .informational
        alert.addButton(withTitle: "ကူးယူမည် (Copy)")
        alert.addButton(withTitle: "ပိတ်မည်")

        NSSound(named: "Glass")?.play()
        let resp = alert.runModal()
        if resp == .alertFirstButtonReturn {
            let pb = NSPasteboard.general
            pb.clearContents()
            pb.setString("\\"\\(textMM)\\" — \\(author)", forType: .string)
        }
    }

    @objc func jumpToSection(_ sender: NSMenuItem) {
        guard let path = sender.representedObject as? String else { return }
        appDelegate?.mainWindowController.navigateTo(path: path)
        appDelegate?.mainWindowController.window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func toggleNetworkMode() {
        appDelegate?.toggleNetworkMode()
        rebuildMenu()
    }

    @objc func showMainWindow() {
        appDelegate?.mainWindowController.window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func quitApp() {
        NSApp.terminate(nil)
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "MenuBarController.swift"), "w") as f:
        f.write(menu_swift.strip())

    # 3. MainWindowController.swift (Main Research & Reader Studio Window)
    win_swift = """import Cocoa
import WebKit

class MainWindowController: NSWindowController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, NSToolbarDelegate {
    private var webView: WKWebView!
    private var progressIndicator: NSProgressIndicator!
    private var modeLabel: NSTextField!
    private var zenModeActive = false
    private var currentPath = "index.html"

    private static let LIVE_URL = "https://web.htetofficial.workers.dev/"

    init() {
        let window = NSWindow(
            contentRect: NSRect(x: 100, y: 100, width: 1200, height: 800),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        super.init(window: window)
        window.title = "ထက် (Htet Official - Research & Reader Studio)"
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.minSize = NSSize(width: 800, height: 600)
        window.center()

        setupToolbar(for: window)
        setupWebView(for: window)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    private func setupToolbar(for window: NSWindow) {
        let toolbar = NSToolbar(identifier: "HtetMainToolbar")
        toolbar.delegate = self
        toolbar.displayMode = .iconOnly
        toolbar.allowsUserCustomization = false
        window.toolbar = toolbar
    }

    private func setupWebView(for window: NSWindow) {
        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        // User Content Controller Bridge
        let ucc = WKUserContentController()
        ucc.add(self, name: "nativeApp")
        config.userContentController = ucc

        webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.autoresizingMask = [.width, .height]
        webView.customUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) HtetMacOSStudio/1.0.0 (AppleSilicon; ARM64)"

        window.contentView?.addSubview(webView)

        // Progress bar
        progressIndicator = NSProgressIndicator(frame: NSRect(x: 0, y: window.contentView!.bounds.height - 3, width: window.contentView!.bounds.width, height: 3))
        progressIndicator.isIndeterminate = false
        progressIndicator.minValue = 0
        progressIndicator.maxValue = 100
        progressIndicator.autoresizingMask = [.width, .minYMargin]
        progressIndicator.isDisplayedWhenStopped = false
        window.contentView?.addSubview(progressIndicator)

        webView.addObserver(self, forKeyPath: #keyPath(WKWebView.estimatedProgress), options: .new, context: nil)
        webView.addObserver(self, forKeyPath: #keyPath(WKWebView.title), options: .new, context: nil)

        loadInitialPage()
    }

    override func observeValue(forKeyPath keyPath: String?, of object: Any?, change: [NSKeyValueChangeKey : Any]?, context: UnsafeMutableRawPointer?) {
        if keyPath == "estimatedProgress" {
            progressIndicator.doubleValue = webView.estimatedProgress * 100
            if webView.estimatedProgress >= 1.0 {
                progressIndicator.stopAnimation(nil)
            } else {
                progressIndicator.startAnimation(nil)
            }
        } else if keyPath == "title" {
            if let t = webView.title, !t.isEmpty {
                window?.title = "\\(t) — ထက်"
            }
        } else {
            super.observeValue(forKeyPath: keyPath, of: object, change: change, context: context)
        }
    }

    func loadInitialPage() {
        let appDelegate = NSApp.delegate as? AppDelegate
        if appDelegate?.isOfflineMode == true {
            loadOffline(path: currentPath)
        } else {
            loadOnline(path: currentPath)
        }
    }

    func loadOnline(path: String = "") {
        let clean = path.hasPrefix("/") ? String(path.dropFirst()) : path
        let target = MainWindowController.LIVE_URL + (clean == "index.html" ? "" : clean)
        if let url = URL(string: target) {
            webView.load(URLRequest(url: url))
        }
    }

    func loadOffline(path: String = "index.html") {
        guard let bundle = Bundle.main.resourcePath else { return }
        let clean = path.isEmpty ? "index.html" : path
        let file = (bundle as NSString).appendingPathComponent("www/\\(clean)")
        let fileUrl = URL(fileURLWithPath: file)
        let wwwUrl = URL(fileURLWithPath: (bundle as NSString).appendingPathComponent("www"))
        webView.loadFileURL(fileUrl, allowingReadAccessTo: wwwUrl)
    }

    func navigateTo(path: String) {
        currentPath = path
        let appDelegate = NSApp.delegate as? AppDelegate
        if appDelegate?.isOfflineMode == true {
            loadOffline(path: path)
        } else {
            loadOnline(path: path)
        }
    }

    // MARK: - WKNavigationDelegate
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        // Automatically fallback to offline bundle on network drop
        print("[WebView] Network failed, switching to local offline fallback")
        loadOffline(path: currentPath)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = navigationAction.request.url {
            let scheme = url.scheme ?? ""
            let host = url.host ?? ""

            // External intents (Telegram, mailto, tel)
            if scheme == "tg" || host.contains("t.me") || scheme == "mailto" || scheme == "tel" {
                NSWorkspace.shared.open(url)
                decisionHandler(.cancel)
                return
            }

            // PDF Download handling
            if url.pathExtension.lowercased() == "pdf" {
                handlePdfDownload(url: url)
                decisionHandler(.cancel)
                return
            }
        }
        decisionHandler(.allow)
    }

    private func handlePdfDownload(url: URL) {
        let savePanel = NSSavePanel()
        savePanel.title = "စာတမ်း ဒေါင်းလုဒ် ရယူရန် (Download Research Monograph)"
        savePanel.nameFieldStringValue = url.lastPathComponent
        savePanel.canCreateDirectories = true

        savePanel.beginSheetModal(for: window!) { response in
            if response == .OK, let targetUrl = savePanel.url {
                NSSound(named: "Glass")?.play()
                URLSession.shared.dataTask(with: url) { data, _, _ in
                    if let data = data {
                        try? data.write(to: targetUrl)
                        DispatchQueue.main.async {
                            NSWorkspace.shared.activateFileViewerSelecting([targetUrl])
                        }
                    }
                }.resume()
            }
        }
    }

    // MARK: - WKScriptMessageHandler
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }

        switch action {
        case "lookup":
            if let word = body["word"] as? String {
                (NSApp.delegate as? AppDelegate)?.dictionaryController.lookup(word: word)
            }
        case "share":
            triggerNativeShare()
        case "beep":
            NSSound(named: "Pop")?.play()
        default:
            break
        }
    }

    // MARK: - Toolbar Actions
    @objc func navBack() { if webView.canGoBack { webView.goBack() } }
    @objc func navForward() { if webView.canGoForward { webView.goForward() } }
    @objc func navReload() { webView.reload() }
    @objc func navHome() { navigateTo(path: "index.html") }

    @objc func toggleZenMode() {
        zenModeActive.toggle()
        window?.toolbar?.isVisible = !zenModeActive
        NSSound(named: "Pop")?.play()
    }

    @objc func triggerNativeShare() {
        guard let url = webView.url else { return }
        let picker = NSSharingServicePicker(items: [webView.title ?? "ထက် (Htet Official)", url])
        picker.show(relativeTo: .zero, of: webView, preferredEdge: .minY)
    }

    @objc func toggleTheme() {
        let js = "if (window.ThemeManager) { window.ThemeManager.toggle(); } else { document.documentElement.classList.toggle('dark'); }"
        webView.evaluateJavaScript(js, completionHandler: nil)
        NSSound(named: "Pop")?.play()
    }

    // MARK: - NSToolbarDelegate
    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        return [.flexibleSpace, .space,
                NSToolbarItem.Identifier("NavBack"),
                NSToolbarItem.Identifier("NavForward"),
                NSToolbarItem.Identifier("NavReload"),
                NSToolbarItem.Identifier("NavHome"),
                NSToolbarItem.Identifier("ZenMode"),
                NSToolbarItem.Identifier("Share"),
                NSToolbarItem.Identifier("ThemeToggle")]
    }

    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        return [NSToolbarItem.Identifier("NavBack"),
                NSToolbarItem.Identifier("NavForward"),
                NSToolbarItem.Identifier("NavReload"),
                NSToolbarItem.Identifier("NavHome"),
                .flexibleSpace,
                NSToolbarItem.Identifier("ZenMode"),
                NSToolbarItem.Identifier("Share"),
                NSToolbarItem.Identifier("ThemeToggle")]
    }

    func toolbar(_ toolbar: NSToolbar, itemForItemIdentifier itemIdentifier: NSToolbarItem.Identifier, willBeInsertedIntoToolbar flag: Bool) -> NSToolbarItem? {
        let item = NSToolbarItem(itemIdentifier: itemIdentifier)

        switch itemIdentifier.rawValue {
        case "NavBack":
            item.label = "နောက်သို့"
            item.toolTip = "ရှေ့သို့ ပြန်သွားမည်"
            item.image = NSImage(systemSymbolName: "chevron.backward", accessibilityDescription: "Back")
            item.target = self
            item.action = #selector(navBack)
        case "NavForward":
            item.label = "ရှေ့သို့"
            item.toolTip = "ရှေ့စာမျက်နှာသို့ သွားမည်"
            item.image = NSImage(systemSymbolName: "chevron.forward", accessibilityDescription: "Forward")
            item.target = self
            item.action = #selector(navForward)
        case "NavReload":
            item.label = "ပြန်ဖွင့်"
            item.toolTip = "စာမျက်နှာ ပြန်လည်ဖွင့်မည် (Cmd+R)"
            item.image = NSImage(systemSymbolName: "arrow.clockwise", accessibilityDescription: "Reload")
            item.target = self
            item.action = #selector(navReload)
        case "NavHome":
            item.label = "ပင်မ"
            item.toolTip = "ပင်မစာမျက်နှာသို့ သွားမည်"
            item.image = NSImage(systemSymbolName: "house", accessibilityDescription: "Home")
            item.target = self
            item.action = #selector(navHome)
        case "ZenMode":
            item.label = "အာရုံစူးစိုက်"
            item.toolTip = "အာရုံစူးစိုက် စာဖတ်ခြင်းစနစ် (Zen Reader Mode)"
            item.image = NSImage(systemSymbolName: "book", accessibilityDescription: "Zen Mode")
            item.target = self
            item.action = #selector(toggleZenMode)
        case "Share":
            item.label = "မျှဝေမည်"
            item.toolTip = "ဆောင်းပါးအား တိုက်ရိုက် မျှဝေမည် (Share Sheet)"
            item.image = NSImage(systemSymbolName: "square.and.arrow.up", accessibilityDescription: "Share")
            item.target = self
            item.action = #selector(triggerNativeShare)
        case "ThemeToggle":
            item.label = "အရောင်ပြောင်း"
            item.toolTip = "အလင်း / အမှောင် အရောင်စနစ် ပြောင်းလဲမည်"
            item.image = NSImage(systemSymbolName: "circle.righthalf.filled", accessibilityDescription: "Theme")
            item.target = self
            item.action = #selector(toggleTheme)
        default:
            return nil
        }
        return item
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "MainWindowController.swift"), "w") as f:
        f.write(win_swift.strip())

    # 4. AppDelegate.swift
    appdel_swift = """import Cocoa

@main
class AppDelegate: NSObject, NSApplicationDelegate {
    var mainWindowController: MainWindowController!
    var menuBarController: MenuBarController!
    var dictionaryController: DictionaryHUDController!
    var isOfflineMode = false

    func applicationDidFinishLaunching(_ aNotification: Notification) {
        setupMainMenu()
        dictionaryController = DictionaryHUDController()
        mainWindowController = MainWindowController()
        menuBarController = MenuBarController(appDelegate: self)

        mainWindowController.window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag {
            mainWindowController.window?.makeKeyAndOrderFront(nil)
        }
        return true
    }

    func toggleNetworkMode() {
        isOfflineMode.toggle()
        mainWindowController.loadInitialPage()
        let soundName = isOfflineMode ? "Pop" : "Glass"
        NSSound(named: soundName)?.play()
    }

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        // 1. App Menu
        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(NSMenuItem(title: "ထက် အကြောင်း (About Htet)", action: #selector(showAbout), keyEquivalent: ""))
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(NSMenuItem(title: "ဝှက်ထားမည် (Hide)", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h"))
        let hideOthers = NSMenuItem(title: "အခြားအရာများ ဝှက်ထားမည် (Hide Others)", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(hideOthers)
        appMenu.addItem(NSMenuItem(title: "အားလုံး ပြမည် (Show All)", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: ""))
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(NSMenuItem(title: "ထွက်ရန် (Quit Htet)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)

        // 2. File Menu
        let fileMenuItem = NSMenuItem()
        let fileMenu = NSMenu(title: "ဖိုင် (File)")
        let dictItem = NSMenuItem(title: "ဝေါဟာရ အဘိဓာန် ရှာဖွေမှု (Quick Dictionary)...", action: #selector(openDict), keyEquivalent: "d")
        dictItem.keyEquivalentModifierMask = [.command, .shift]
        fileMenu.addItem(dictItem)
        fileMenu.addItem(NSMenuItem.separator())
        fileMenu.addItem(NSMenuItem(title: "ပိတ်မည် (Close Window)", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w"))
        fileMenuItem.submenu = fileMenu
        mainMenu.addItem(fileMenuItem)

        // 3. Edit Menu (Standard Clipboard)
        let editMenuItem = NSMenuItem()
        let editMenu = NSMenu(title: "ပြင်ဆင် (Edit)")
        editMenu.addItem(NSMenuItem(title: "ပြန်ပြင် (Undo)", action: Selector(("undo:")), keyEquivalent: "z"))
        editMenu.addItem(NSMenuItem(title: "ပြန်လုပ် (Redo)", action: Selector(("redo:")), keyEquivalent: "Z"))
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(NSMenuItem(title: "ဖြတ်ယူ (Cut)", action: #selector(NSText.cut(_:)), keyEquivalent: "x"))
        editMenu.addItem(NSMenuItem(title: "ကူးယူ (Copy)", action: #selector(NSText.copy(_:)), keyEquivalent: "c"))
        editMenu.addItem(NSMenuItem(title: "ကူးထည့် (Paste)", action: #selector(NSText.paste(_:)), keyEquivalent: "v"))
        editMenu.addItem(NSMenuItem(title: "အားလုံးရွေး (Select All)", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"))
        editMenuItem.submenu = editMenu
        mainMenu.addItem(editMenuItem)

        // 4. View Menu
        let viewMenuItem = NSMenuItem()
        let viewMenu = NSMenu(title: "ကြည့်ရှုရန် (View)")
        viewMenu.addItem(NSMenuItem(title: "ပြန်လည်ဖွင့်မည် (Reload)", action: #selector(mainWindowController.navReload), keyEquivalent: "r"))
        viewMenu.addItem(NSMenuItem(title: "အာရုံစူးစိုက် စာဖတ်ခြင်းစနစ် (Zen Reader Mode)", action: #selector(mainWindowController.toggleZenMode), keyEquivalent: "z"))
        viewMenuItem.submenu = viewMenu
        mainMenu.addItem(viewMenuItem)

        // 5. Window Menu
        let windowMenuItem = NSMenuItem()
        let windowMenu = NSMenu(title: "ပြတင်းပေါက် (Window)")
        windowMenu.addItem(NSMenuItem(title: "ချုံ့မည် (Minimize)", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"))
        windowMenu.addItem(NSMenuItem(title: "ချဲ့မည် (Zoom)", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: ""))
        windowMenuItem.submenu = windowMenu
        mainMenu.addItem(windowMenuItem)

        NSApp.mainMenu = mainMenu
    }

    @objc func openDict() {
        dictionaryController.window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func showAbout() {
        let alert = NSAlert()
        alert.messageText = "ထက် (Htet Official) • macOS ARM Studio"
        alert.informativeText = "Version 1.0.0 (Apple Silicon Native ARM64)\\n\\nအင်တာနက် အကန့်အသတ်မရှိဘဲ ဖတ်ရှုနိုင်သော သီးသန့် အော့ဖ်လိုင်း သုတေသန စာကြည့်တိုက်နှင့် မြန်မာ ဝေါဟာရ အဘိဓာန် စနစ်။\\n\\nတီထွင်ဖန်တီးသူ: ထက် (Htet Myat Ekri)\\nမူပိုင်ခွင့် © ၂၀၂၆။ မူပိုင်ခွင့်များ ရယူထားပြီးဖြစ်သည်။"
        alert.alertStyle = .informational
        alert.runModal()
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "AppDelegate.swift"), "w") as f:
        f.write(appdel_swift.strip())

    print("✓ Swift source files authored (DictionaryHUD, MenuBarController, MainWindowController, AppDelegate)")

def compile_swift():
    print("-> Compiling native Swift ARM64 binary...")
    output_bin = os.path.join(MACOS_DIR, "Htet")
    swift_files = [
        os.path.join(SOURCES_DIR, "DictionaryHUD.swift"),
        os.path.join(SOURCES_DIR, "MenuBarController.swift"),
        os.path.join(SOURCES_DIR, "MainWindowController.swift"),
        os.path.join(SOURCES_DIR, "AppDelegate.swift")
    ]
    cmd = [
        "swiftc",
        "-target", "arm64-apple-macos12.0",
        "-O",
        "-framework", "Cocoa",
        "-framework", "WebKit",
        "-o", output_bin
    ] + swift_files
    run_cmd(cmd)
    print("✓ Native ARM64 binary compiled successfully")

def sign_bundle():
    print("-> Ad-hoc signing .app bundle...")
    run_cmd(f"codesign -s - --force --deep {APP_BUNDLE}")
    print("✓ App bundle signed")

def package_dmg():
    print("-> Creating DMG installer...")
    downloads_dir = os.path.join(WORKSPACE, "downloads")
    os.makedirs(downloads_dir, exist_ok=True)
    out_dmg = os.path.join(downloads_dir, "Htet-Official-macOS-arm64.dmg")
    mirror_dmg = os.path.join(downloads_dir, "Htet.dmg")

    # Clean old dmgs if present
    for d in [out_dmg, mirror_dmg]:
        if os.path.exists(d): os.remove(d)

    # Create temporary DMG staging folder
    dmg_staging = os.path.join(BUILD_DIR, "dmg_staging")
    if os.path.exists(dmg_staging): shutil.rmtree(dmg_staging)
    os.makedirs(dmg_staging, exist_ok=True)

    # Copy Htet.app
    shutil.copytree(APP_BUNDLE, os.path.join(dmg_staging, "Htet.app"))
    # Create /Applications symlink
    os.symlink("/Applications", os.path.join(dmg_staging, "Applications"))

    # Create DMG using hdiutil
    cmd = [
        "hdiutil", "create",
        "-volname", "Htet Official",
        "-srcfolder", dmg_staging,
        "-ov",
        "-format", "UDZO",
        out_dmg
    ]
    run_cmd(cmd)
    shutil.copyfile(out_dmg, mirror_dmg)

    # Clean up staging to keep workspace lean
    if os.path.exists(dmg_staging): shutil.rmtree(dmg_staging)
    iconset = os.path.join(BUILD_DIR, "AppIcon.iconset")
    if os.path.exists(iconset): shutil.rmtree(iconset)

    size_mb = os.path.getsize(out_dmg) / (1024 * 1024)
    print(f"\n=======================================================")
    print(f"🎉 SUCCESS! macOS ARM App and DMG built successfully!")
    print(f"📦 DMG Output: {out_dmg} ({size_mb:.2f} MB)")
    print(f"📦 Mirror: {mirror_dmg}")
    print(f"📦 App Bundle: {APP_BUNDLE}")
    print(f"=======================================================\n")

if __name__ == "__main__":
    print("--- Starting Htet Official macOS ARM App Build ---")
    prepare_directories()
    generate_app_icon()
    copy_web_assets()
    write_info_plist()
    write_swift_sources()
    compile_swift()
    sign_bundle()
    package_dmg()
