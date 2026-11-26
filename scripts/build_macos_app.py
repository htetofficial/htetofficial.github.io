#!/usr/bin/env python3
"""
Htet Official — Native macOS ARM64 (Apple Silicon) App Build Engine
Full Features:
1. Rock-solid foreground window launch with proper activation policy & AppKit life cycle.
2. Complete Built-in Web Browser & Research Studio with Address Omnibox, Google Search & Navigation.
3. Dedicated Native Settings Window (Preferences, Cmd+,) with Theme, Search Engine, Engine source & Cache controls.
4. Native Menu Bar Companion (Status Item / Menulet) with quick lookup and daily quote.
5. Floating Instant Dictionary & Vocabulary HUD with real-time Burmese/English search.
6. Apple Silicon Metal-accelerated WKWebView with Zen Distraction-Free Reader Mode.
7. Native macOS Share Sheet, NSSavePanel PDF exporter, and system audio feedback.
8. Dual-Engine Live Edge & Offline Bundled Engine with automatic failover.
9. Ad-hoc signed .app bundle and standalone drag-and-drop .dmg installer.
"""

import os
import sys
import shutil
import subprocess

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
    shutil.rmtree(iconset_dir)
    print("✓ Retina AppIcon.icns generated and placed in Resources")

def copy_web_assets():
    items = [
        "index.html", "articles.html", "publications.html", "journal.html",
        "glossary.html", "about.html", "contact.html", "technology.html",
        "dictionary.html", "translate.html", "article.html", "offline.html", "404.html",
        "manifest.json", "manifest.webmanifest", "sw.js",
        "css", "fonts"
    ]
    for item in items:
        src = os.path.join(WORKSPACE, item)
        dst = os.path.join(WWW_DIR, item)
        if os.path.isdir(src):
            shutil.copytree(src, dst, ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*"))
        elif os.path.isfile(src):
            shutil.copy2(src, dst)

    # Copy data excluding data/dictionary (59MB split files, loaded dynamically)
    shutil.copytree(
        os.path.join(WORKSPACE, "data"),
        os.path.join(WWW_DIR, "data"),
        ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*", "dictionary")
    )

    # Copy js excluding js/data
    shutil.copytree(
        os.path.join(WORKSPACE, "js"),
        os.path.join(WWW_DIR, "js"),
        ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*", "data")
    )

    # Copy assets excluding assets/audio and heavy shakemap images
    shutil.copytree(
        os.path.join(WORKSPACE, "assets"),
        os.path.join(WWW_DIR, "assets"),
        ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*", "audio", "*earthquake*")
    )
    print("✓ Offline Web & Research Assets bundled into Resources/www (lean & high performance)")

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
    <string>1.1.0</string>
    <key>CFBundleVersion</key>
    <string>2</string>
    <key>LSMinimumSystemVersion</key>
    <string>12.0</string>
    <key>NSHighResolutionCapable</key>
    <true/>
    <key>NSPrincipalClass</key>
    <string>NSApplication</string>
    <key>LSUIElement</key>
    <false/>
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
    print("✓ Info.plist generated with NSPrincipalClass and regular UI element config")

def write_swift_sources():
    # 1. main.swift (Guaranteed foreground regular activation)
    main_swift = """import Cocoa

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
"""
    with open(os.path.join(SOURCES_DIR, "main.swift"), "w") as f:
        f.write(main_swift.strip())

    # 2. SettingsWindowController.swift (Dedicated Native Preferences Window)
    settings_swift = """import Cocoa
import WebKit

class SettingsWindowController: NSWindowController {
    private var themePopup: NSPopUpButton!
    private var enginePopup: NSPopUpButton!
    private var searchPopup: NSPopUpButton!
    private var soundCheckbox: NSButton!
    private var statusLabel: NSTextField!

    init() {
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 480, height: 380),
            styleMask: [.titled, .closable],
            backing: .buffered,
            defer: false
        )
        super.init(window: window)
        window.title = "Preferences & Settings (ဆက်တင်များ)"
        window.center()
        window.isReleasedWhenClosed = false
        setupUI()
        loadPreferences()
    }

    required init?(coder: NSCoder) { fatalError() }

    private func setupUI() {
        guard let view = window?.contentView else { return }

        // Header Title
        let header = NSTextField(frame: NSRect(x: 24, y: 325, width: 432, height: 28))
        header.isEditable = false
        header.isBordered = false
        header.backgroundColor = .clear
        header.font = NSFont.systemFont(ofSize: 16, weight: .bold)
        header.stringValue = "⚙️ ထက် (Htet Official) Studio ဆက်တင်များ"
        view.addSubview(header)

        // 1. Theme / Appearance
        let themeLabel = NSTextField(frame: NSRect(x: 24, y: 280, width: 140, height: 20))
        themeLabel.isEditable = false
        themeLabel.isBordered = false
        themeLabel.backgroundColor = .clear
        themeLabel.stringValue = "အရောင်စနစ် (Theme):"
        view.addSubview(themeLabel)

        themePopup = NSPopUpButton(frame: NSRect(x: 170, y: 276, width: 260, height: 26))
        themePopup.addItems(withTitles: ["System Auto (စနစ်အတိုင်း)", "Light Mode (အလင်း)", "Dark Mode (အမှောင်)"])
        themePopup.target = self
        themePopup.action = #selector(themeChanged)
        view.addSubview(themePopup)

        // 2. Network Engine Source
        let engineLabel = NSTextField(frame: NSRect(x: 24, y: 235, width: 140, height: 20))
        engineLabel.isEditable = false
        engineLabel.isBordered = false
        engineLabel.backgroundColor = .clear
        engineLabel.stringValue = "ဒေတာအရင်းအမြစ်:"
        view.addSubview(engineLabel)

        enginePopup = NSPopUpButton(frame: NSRect(x: 170, y: 231, width: 260, height: 26))
        enginePopup.addItems(withTitles: ["Live Edge (Cloudflare CDN)", "100% Offline Local Engine"])
        enginePopup.target = self
        enginePopup.action = #selector(engineChanged)
        view.addSubview(enginePopup)

        // 3. Built-in Browser Search Engine
        let searchLabel = NSTextField(frame: NSRect(x: 24, y: 190, width: 140, height: 20))
        searchLabel.isEditable = false
        searchLabel.isBordered = false
        searchLabel.backgroundColor = .clear
        searchLabel.stringValue = "ရှာဖွေရေး အင်ဂျင်:"
        view.addSubview(searchLabel)

        searchPopup = NSPopUpButton(frame: NSRect(x: 170, y: 186, width: 260, height: 26))
        searchPopup.addItems(withTitles: ["Google (Default)", "DuckDuckGo", "Bing"])
        searchPopup.target = self
        searchPopup.action = #selector(searchEngineChanged)
        view.addSubview(searchPopup)

        // 4. Sound Effects
        soundCheckbox = NSButton(checkboxWithTitle: "UI အသံ အထူးပြုလုပ်ချက်များ ဖွင့်ထားမည် (Sound Effects)", target: self, action: #selector(soundToggled))
        soundCheckbox.frame = NSRect(x: 24, y: 145, width: 400, height: 22)
        view.addSubview(soundCheckbox)

        // Separator
        let sep = NSBox(frame: NSRect(x: 24, y: 125, width: 432, height: 1))
        sep.boxType = .separator
        view.addSubview(sep)

        // Clear Cache Button
        let clearBtn = NSButton(frame: NSRect(x: 24, y: 75, width: 220, height: 32))
        clearBtn.title = "🗑 Browser Cache & Data ရှင်းမည်"
        clearBtn.bezelStyle = .rounded
        clearBtn.target = self
        clearBtn.action = #selector(clearCache)
        view.addSubview(clearBtn)

        // Status Label
        statusLabel = NSTextField(frame: NSRect(x: 26, y: 35, width: 430, height: 25))
        statusLabel.isEditable = false
        statusLabel.isBordered = false
        statusLabel.backgroundColor = .clear
        statusLabel.font = NSFont.systemFont(ofSize: 11)
        statusLabel.textColor = .secondaryLabelColor
        statusLabel.stringValue = "ဗားရှင်း 1.1.0 • Apple Silicon Native (ARM64)"
        view.addSubview(statusLabel)
    }

    private func loadPreferences() {
        let theme = UserDefaults.standard.string(forKey: "HtetAppTheme") ?? "auto"
        if theme == "light" { themePopup.selectItem(at: 1) }
        else if theme == "dark" { themePopup.selectItem(at: 2) }
        else { themePopup.selectItem(at: 0) }

        let isOffline = (NSApp.delegate as? AppDelegate)?.isOfflineMode ?? false
        enginePopup.selectItem(at: isOffline ? 1 : 0)

        let search = UserDefaults.standard.string(forKey: "HtetSearchEngine") ?? "google"
        if search == "duckduckgo" { searchPopup.selectItem(at: 1) }
        else if search == "bing" { searchPopup.selectItem(at: 2) }
        else { searchPopup.selectItem(at: 0) }

        let soundEnabled = UserDefaults.standard.object(forKey: "HtetSoundEnabled") as? Bool ?? true
        soundCheckbox.state = soundEnabled ? .on : .off
    }

    @objc func themeChanged() {
        let idx = themePopup.indexOfSelectedItem
        let themeVal = idx == 1 ? "light" : (idx == 2 ? "dark" : "auto")
        UserDefaults.standard.set(themeVal, forKey: "HtetAppTheme")
        (NSApp.delegate as? AppDelegate)?.applyTheme(themeVal)
        statusLabel.stringValue = "✓ အရောင်စနစ် ပြောင်းလဲပြီးပါပြီ"
    }

    @objc func engineChanged() {
        let isOffline = enginePopup.indexOfSelectedItem == 1
        (NSApp.delegate as? AppDelegate)?.setOfflineMode(isOffline)
        statusLabel.stringValue = isOffline ? "✓ 100% Offline Engine သို့ ပြောင်းထားပါသည်" : "✓ Live Edge (Cloudflare CDN) သို့ ပြောင်းထားပါသည်"
    }

    @objc func searchEngineChanged() {
        let idx = searchPopup.indexOfSelectedItem
        let s = idx == 1 ? "duckduckgo" : (idx == 2 ? "bing" : "google")
        UserDefaults.standard.set(s, forKey: "HtetSearchEngine")
        statusLabel.stringValue = "✓ ရှာဖွေရေး အင်ဂျင်: \\(searchPopup.titleOfSelectedItem ?? \"\") သို့ သတ်မှတ်ပြီးပါပြီ"
    }

    @objc func soundToggled() {
        let enabled = soundCheckbox.state == .on
        UserDefaults.standard.set(enabled, forKey: "HtetSoundEnabled")
        if enabled { NSSound(named: "Pop")?.play() }
    }

    @objc func clearCache() {
        let dataStore = WKWebsiteDataStore.default()
        dataStore.fetchDataRecords(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes()) { records in
            dataStore.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), for: records) {
                DispatchQueue.main.async {
                    self.statusLabel.stringValue = "✓ Browser Cache & Website Data အားလုံး ရှင်းလင်းပြီးပါပြီ"
                    NSSound(named: "Glass")?.play()
                }
            }
        }
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "SettingsWindowController.swift"), "w") as f:
        f.write(settings_swift.strip())

    # 3. DictionaryHUD.swift (Floating Instant Dictionary HUD)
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
        window.isReleasedWhenClosed = false
        setupUI()
        loadLexiconData()
    }

    required init?(coder: NSCoder) { fatalError() }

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

        // Bottom Controls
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

        if let data = try? Data(contentsOf: URL(fileURLWithPath: lexiconPath)),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let entries = json["entries"] as? [[String: Any]] {
            loaded.append(contentsOf: entries)
        }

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
            if UserDefaults.standard.object(forKey: "HtetSoundEnabled") as? Bool ?? true {
                NSSound(named: "Pop")?.play()
            }
            resultTextView.string = matched.joined(separator: "\\n\\n──────────────────\\n\\n")
            countLabel.stringValue = "ကိုက်ညီသော ရလဒ် \\(matched.count) ခု တွေ့ရှိပါသည်"
        }
    }

    @objc func copyResult() {
        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(resultTextView.string, forType: .string)
        if UserDefaults.standard.object(forKey: "HtetSoundEnabled") as? Bool ?? true {
            NSSound(named: "Glass")?.play()
        }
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
        window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
        searchField.stringValue = word
        performSearch()
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "DictionaryHUD.swift"), "w") as f:
        f.write(dict_swift.strip())

    # 4. MainWindowController.swift (Built-in Browser & Research Studio)
    win_swift = """import Cocoa
import WebKit

class MainWindowController: NSWindowController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, NSToolbarDelegate, NSTextFieldDelegate {
    var webView: WKWebView!
    private var addressField: NSTextField!
    private var progressIndicator: NSProgressIndicator!
    private var lockButton: NSButton!
    private var zenModeActive = false
    var currentPath = "index.html"

    static let LIVE_URL = "https://web.htetofficial.workers.dev/"

    init() {
        let window = NSWindow(
            contentRect: NSRect(x: 120, y: 120, width: 1280, height: 820),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        super.init(window: window)
        window.title = "ထက် (Htet Official) — Built-in Browser & Research Studio"
        window.titlebarAppearsTransparent = false
        window.titleVisibility = .visible
        window.minSize = NSSize(width: 850, height: 600)
        window.center()
        window.isReleasedWhenClosed = false

        setupUI(for: window)
    }

    required init?(coder: NSCoder) { fatalError() }

    private func setupUI(for window: NSWindow) {
        let contentView = window.contentView!

        // Toolbar
        let toolbar = NSToolbar(identifier: "HtetBrowserToolbar")
        toolbar.delegate = self
        toolbar.displayMode = .iconOnly
        toolbar.allowsUserCustomization = true
        window.toolbar = toolbar

        // WebView Configuration
        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        let ucc = WKUserContentController()
        ucc.add(self, name: "nativeApp")
        config.userContentController = ucc

        webView = WKWebView(frame: contentView.bounds, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.autoresizingMask = [.width, .height]
        webView.customUserAgent = "Mozilla/5.0 (Macintosh; Apple Silicon Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 HtetBrowser/1.1.0 (Macintosh; ARM64)"

        contentView.addSubview(webView)

        // Progress bar
        progressIndicator = NSProgressIndicator(frame: NSRect(x: 0, y: contentView.bounds.height - 3, width: contentView.bounds.width, height: 3))
        progressIndicator.isIndeterminate = false
        progressIndicator.minValue = 0
        progressIndicator.maxValue = 100
        progressIndicator.autoresizingMask = [.width, .minYMargin]
        progressIndicator.isDisplayedWhenStopped = false
        contentView.addSubview(progressIndicator)

        webView.addObserver(self, forKeyPath: #keyPath(WKWebView.estimatedProgress), options: .new, context: nil)
        webView.addObserver(self, forKeyPath: #keyPath(WKWebView.title), options: .new, context: nil)
        webView.addObserver(self, forKeyPath: #keyPath(WKWebView.url), options: .new, context: nil)

        loadInitialPage()
    }

    override func observeValue(forKeyPath keyPath: String?, of object: Any?, change: [NSKeyValueChangeKey : Any]?, context: UnsafeMutableRawPointer?) {
        DispatchQueue.main.async {
            if keyPath == "estimatedProgress" {
                self.progressIndicator.doubleValue = self.webView.estimatedProgress * 100
                if self.webView.estimatedProgress >= 1.0 {
                    self.progressIndicator.stopAnimation(nil)
                } else {
                    self.progressIndicator.startAnimation(nil)
                }
            } else if keyPath == "title" {
                if let t = self.webView.title, !t.isEmpty {
                    self.window?.title = "\\(t) — ထက် Browser Studio"
                }
            } else if keyPath == "URL" || keyPath == "url" {
                self.updateAddressBar()
            }
        }
    }

    private func updateAddressBar() {
        guard let url = webView.url else { return }
        let urlStr = url.absoluteString

        if urlStr.contains("web.htetofficial.workers.dev") || urlStr.contains("htetofficial.github.io") {
            let last = url.lastPathComponent
            addressField?.stringValue = last.isEmpty || last == "/" ? "index.html" : last
        } else if urlStr.hasPrefix("file://") {
            addressField?.stringValue = "offline: " + url.lastPathComponent
        } else {
            addressField?.stringValue = urlStr
        }

        // Lock icon
        if url.scheme == "https" {
            lockButton?.image = NSImage(systemSymbolName: "lock.fill", accessibilityDescription: "Secure")
        } else {
            lockButton?.image = NSImage(systemSymbolName: "globe", accessibilityDescription: "Web")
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

    // MARK: - Built-in Browser Omnibox Navigation
    @objc func navigateAddress() {
        guard let raw = addressField?.stringValue.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else { return }

        // 1. Internal shortcuts
        if raw == "home" || raw == "index" || raw == "index.html" {
            navigateTo(path: "index.html"); return
        }
        if raw == "articles" || raw == "articles.html" {
            navigateTo(path: "articles.html"); return
        }
        if raw == "publications" || raw == "books" {
            navigateTo(path: "publications.html"); return
        }
        if raw == "journal" {
            navigateTo(path: "journal.html"); return
        }
        if raw == "glossary" || raw == "dict" {
            navigateTo(path: "glossary.html"); return
        }

        // 2. Direct URL
        if raw.contains(".") && !raw.contains(" ") {
            var full = raw
            if !full.hasPrefix("http://") && !full.hasPrefix("https://") {
                full = "https://" + full
            }
            if let url = URL(string: full) {
                webView.load(URLRequest(url: url))
                return
            }
        }

        // 3. Web Search Query
        let engine = UserDefaults.standard.string(forKey: "HtetSearchEngine") ?? "google"
        let queryEsc = raw.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? raw
        var searchUrlStr = "https://www.google.com/search?q=\\(queryEsc)"
        if engine == "duckduckgo" {
            searchUrlStr = "https://duckduckgo.com/?q=\\(queryEsc)"
        } else if engine == "bing" {
            searchUrlStr = "https://www.bing.com/search?q=\\(queryEsc)"
        }

        if let searchUrl = URL(string: searchUrlStr) {
            webView.load(URLRequest(url: searchUrl))
        }
    }

    // MARK: - WKNavigationDelegate
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        updateAddressBar()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        updateAddressBar()
        if let t = webView.title, !t.isEmpty {
            window?.title = "\\(t) — ထက် Browser Studio"
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        print("[WebView] Network failed, switching to local offline fallback")
        loadOffline(path: currentPath)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = navigationAction.request.url {
            let scheme = url.scheme ?? ""
            let host = url.host ?? ""

            // External deep links
            if scheme == "tg" || host.contains("t.me") || scheme == "mailto" || scheme == "tel" {
                NSWorkspace.shared.open(url)
                decisionHandler(.cancel)
                return
            }

            // PDF Downloads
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
        savePanel.title = "စာတမ်း ဒေါင်းလုဒ် ရယူရန် (Download PDF)"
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
        case "settings":
            openSettings()
        case "beep":
            if UserDefaults.standard.object(forKey: "HtetSoundEnabled") as? Bool ?? true {
                NSSound(named: "Pop")?.play()
            }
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
        if UserDefaults.standard.object(forKey: "HtetSoundEnabled") as? Bool ?? true {
            NSSound(named: "Pop")?.play()
        }
    }

    @objc func triggerNativeShare() {
        guard let url = webView.url else { return }
        let picker = NSSharingServicePicker(items: [webView.title ?? "ထက် (Htet Official)", url])
        picker.show(relativeTo: .zero, of: webView, preferredEdge: .minY)
    }

    @objc func openSettings() {
        (NSApp.delegate as? AppDelegate)?.openPreferences()
    }

    @objc func bookmarkSelected(_ sender: NSMenuItem) {
        if let target = sender.representedObject as? String {
            if target.hasPrefix("http") {
                if let url = URL(string: target) { webView.load(URLRequest(url: url)) }
            } else {
                navigateTo(path: target)
            }
        }
    }

    // MARK: - NSToolbarDelegate
    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        return [
            .flexibleSpace, .space,
            NSToolbarItem.Identifier("NavBack"),
            NSToolbarItem.Identifier("NavForward"),
            NSToolbarItem.Identifier("NavReload"),
            NSToolbarItem.Identifier("NavHome"),
            NSToolbarItem.Identifier("OmniboxAddressBar"),
            NSToolbarItem.Identifier("BookmarksMenu"),
            NSToolbarItem.Identifier("ZenMode"),
            NSToolbarItem.Identifier("Share"),
            NSToolbarItem.Identifier("Settings")
        ]
    }

    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        return [
            NSToolbarItem.Identifier("NavBack"),
            NSToolbarItem.Identifier("NavForward"),
            NSToolbarItem.Identifier("NavReload"),
            NSToolbarItem.Identifier("NavHome"),
            NSToolbarItem.Identifier("OmniboxAddressBar"),
            .flexibleSpace,
            NSToolbarItem.Identifier("BookmarksMenu"),
            NSToolbarItem.Identifier("ZenMode"),
            NSToolbarItem.Identifier("Share"),
            NSToolbarItem.Identifier("Settings")
        ]
    }

    func toolbar(_ toolbar: NSToolbar, itemForItemIdentifier itemIdentifier: NSToolbarItem.Identifier, willBeInsertedIntoToolbar flag: Bool) -> NSToolbarItem? {
        let item = NSToolbarItem(itemIdentifier: itemIdentifier)

        switch itemIdentifier.rawValue {
        case "NavBack":
            item.label = "Back"
            item.toolTip = "ရှေ့သို့ ပြန်သွားမည်"
            item.image = NSImage(systemSymbolName: "chevron.left", accessibilityDescription: "Back")
            item.target = self
            item.action = #selector(navBack)
        case "NavForward":
            item.label = "Forward"
            item.toolTip = "ရှေ့စာမျက်နှာသို့ သွားမည်"
            item.image = NSImage(systemSymbolName: "chevron.right", accessibilityDescription: "Forward")
            item.target = self
            item.action = #selector(navForward)
        case "NavReload":
            item.label = "Reload"
            item.toolTip = "စာမျက်နှာ ပြန်ဖွင့်မည် (Cmd+R)"
            item.image = NSImage(systemSymbolName: "arrow.clockwise", accessibilityDescription: "Reload")
            item.target = self
            item.action = #selector(navReload)
        case "NavHome":
            item.label = "Home"
            item.toolTip = "ပင်မစာမျက်နှာသို့ သွားမည်"
            item.image = NSImage(systemSymbolName: "house", accessibilityDescription: "Home")
            item.target = self
            item.action = #selector(navHome)
        case "OmniboxAddressBar":
            item.label = "Search or Web Address"
            let container = NSView(frame: NSRect(x: 0, y: 0, width: 440, height: 30))

            lockButton = NSButton(frame: NSRect(x: 4, y: 3, width: 24, height: 24))
            lockButton.isBordered = false
            lockButton.image = NSImage(systemSymbolName: "lock.fill", accessibilityDescription: "Security")
            lockButton.imagePosition = .imageOnly
            container.addSubview(lockButton)

            addressField = NSTextField(frame: NSRect(x: 30, y: 2, width: 405, height: 26))
            addressField.placeholderString = "Search Google or type a website address (https://...)"
            addressField.target = self
            addressField.action = #selector(navigateAddress)
            addressField.delegate = self
            addressField.focusRingType = .none
            addressField.bezelStyle = .roundedBezel
            container.addSubview(addressField)

            item.view = container
        case "BookmarksMenu":
            item.label = "Bookmarks"
            item.toolTip = "ဝက်ဘ်ဆိုက်နှင့် သုတေသန ကဏ္ဍခွဲများ"
            let btn = NSButton(frame: NSRect(x: 0, y: 0, width: 34, height: 28))
            btn.image = NSImage(systemSymbolName: "bookmark", accessibilityDescription: "Bookmarks")
            btn.bezelStyle = .texturedRounded
            let menu = NSMenu()
            let bks: [(String, String)] = [
                ("🏛 Htet Official Home", "index.html"),
                ("📝 Research Articles", "articles.html"),
                ("📖 Publications & Books", "publications.html"),
                ("📔 Personal Journal", "journal.html"),
                ("📕 Glossary & Dictionary", "glossary.html"),
                ("🌐 Google Search", "https://www.google.com"),
                ("📚 Wikipedia", "https://en.wikipedia.org"),
                ("💬 Telegram: @htetmmofficial", "https://t.me/htetmmofficial")
            ]
            for (title, target) in bks {
                let mItem = NSMenuItem(title: title, action: #selector(bookmarkSelected(_:)), keyEquivalent: "")
                mItem.representedObject = target
                mItem.target = self
                menu.addItem(mItem)
            }
            btn.menu = menu
            item.view = btn
        case "ZenMode":
            item.label = "Zen Mode"
            item.toolTip = "အာရုံစူးစိုက် စာဖတ်ခြင်းစနစ် (Zen Reader Mode)"
            item.image = NSImage(systemSymbolName: "book", accessibilityDescription: "Zen")
            item.target = self
            item.action = #selector(toggleZenMode)
        case "Share":
            item.label = "Share"
            item.toolTip = "လက်ရှိစာမျက်နှာ မျှဝေမည် (Share Sheet)"
            item.image = NSImage(systemSymbolName: "square.and.arrow.up", accessibilityDescription: "Share")
            item.target = self
            item.action = #selector(triggerNativeShare)
        case "Settings":
            item.label = "Settings"
            item.toolTip = "ဆက်တင်များ (Preferences, Cmd+,)"
            item.image = NSImage(systemSymbolName: "gearshape", accessibilityDescription: "Settings")
            item.target = self
            item.action = #selector(openSettings)
        default:
            return nil
        }
        return item
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "MainWindowController.swift"), "w") as f:
        f.write(win_swift.strip())

    # 5. MenuBarController.swift (macOS Menu Bar Companion)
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
            button.toolTip = "ထက် (Htet Official - Browser & Studio)"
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

        let titleItem = NSMenuItem(title: "ထက် (Htet Official) • Browser & Studio", action: nil, keyEquivalent: "")
        titleItem.isEnabled = false
        menu.addItem(titleItem)
        menu.addItem(NSMenuItem.separator())

        // 1. Instant Dictionary HUD
        let dictItem = NSMenuItem(title: "🔍 အမြန် အဘိဓာန် ရှာဖွေမှု (Quick Dictionary)...", action: #selector(openDictionaryHUD), keyEquivalent: "d")
        dictItem.keyEquivalentModifierMask = [.command, .shift]
        dictItem.target = self
        menu.addItem(dictItem)

        // 2. Random Quote
        let quoteItem = NSMenuItem(title: "💡 နေ့စဉ် အတွေးအမြင်နှင့် ကောက်နုတ်ချက် (Quote)...", action: #selector(showRandomQuote), keyEquivalent: "")
        quoteItem.target = self
        menu.addItem(quoteItem)
        menu.addItem(NSMenuItem.separator())

        // 3. Quick Section Jump
        let jumpMenu = NSMenu()
        let sections = [
            ("🏠 ပင်မ စာမျက်နှာ (Home)", "index.html"),
            ("📝 သုတေသန စာတမ်းများ (Articles)", "articles.html"),
            ("📖 စာအုပ်နှင့် စာတမ်းငယ်များ (Publications)", "publications.html"),
            ("📔 အတွေးအမြင် ဒိုင်ယာရီ (Journal)", "journal.html"),
            ("📕 ဝေါဟာရ အဘိဓာန် (Glossary)", "glossary.html"),
            ("⚙️ နည်းပညာ မှတ်တမ်း (Technology)", "technology.html"),
            ("🌐 Google Web Search", "https://www.google.com")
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

        // 4. Preferences / Settings
        let prefItem = NSMenuItem(title: "⚙️ ဆက်တင်များ (Settings & Preferences)...", action: #selector(openSettings), keyEquivalent: ",")
        prefItem.target = self
        menu.addItem(prefItem)
        menu.addItem(NSMenuItem.separator())

        // 5. Show Window
        let showItem = NSMenuItem(title: "🪟 ပင်မ Browser Window ဖွင့်ရန်", action: #selector(showMainWindow), keyEquivalent: "o")
        showItem.keyEquivalentModifierMask = [.command, .shift]
        showItem.target = self
        menu.addItem(showItem)

        // 6. Quit
        let quitItem = NSMenuItem(title: "🚪 ပိတ်ရန် (Quit)", action: #selector(quitApp), keyEquivalent: "q")
        quitItem.target = self
        menu.addItem(quitItem)

        statusItem.menu = menu
    }

    @objc func openDictionaryHUD() {
        appDelegate?.dictionaryController.window?.makeKeyAndOrderFront(nil)
        appDelegate?.dictionaryController.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func showRandomQuote() {
        guard !quotes.isEmpty else { return }
        let quote = quotes.randomElement()!
        let textMM = quote["quote_mm"] as? String ?? quote["text"] as? String ?? ""
        let author = quote["author"] as? String ?? "ထက်"

        let alert = NSAlert()
        alert.messageText = "💡 နေ့စဉ် အတွေးအမြင် ကောက်နုတ်ချက်"
        alert.informativeText = "\\\"\\(textMM)\\\"\\n\\n— \\(author)"
        alert.alertStyle = .informational
        alert.addButton(withTitle: "ကူးယူမည် (Copy)")
        alert.addButton(withTitle: "ပိတ်မည်")

        if UserDefaults.standard.object(forKey: "HtetSoundEnabled") as? Bool ?? true {
            NSSound(named: "Glass")?.play()
        }
        let resp = alert.runModal()
        if resp == .alertFirstButtonReturn {
            let pb = NSPasteboard.general
            pb.clearContents()
            pb.setString("\\\"\\(textMM)\\\" — \\(author)", forType: .string)
        }
    }

    @objc func jumpToSection(_ sender: NSMenuItem) {
        guard let path = sender.representedObject as? String else { return }
        if path.hasPrefix("http") {
            if let url = URL(string: path) {
                appDelegate?.mainWindowController.webView.load(URLRequest(url: url))
            }
        } else {
            appDelegate?.mainWindowController.navigateTo(path: path)
        }
        showMainWindow()
    }

    @objc func openSettings() {
        appDelegate?.openPreferences()
    }

    @objc func showMainWindow() {
        appDelegate?.mainWindowController.window?.makeKeyAndOrderFront(nil)
        appDelegate?.mainWindowController.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func quitApp() {
        NSApp.terminate(nil)
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "MenuBarController.swift"), "w") as f:
        f.write(menu_swift.strip())

    # 6. AppDelegate.swift
    appdel_swift = """import Cocoa

class AppDelegate: NSObject, NSApplicationDelegate {
    var mainWindowController: MainWindowController!
    var settingsWindowController: SettingsWindowController!
    var menuBarController: MenuBarController!
    var dictionaryController: DictionaryHUDController!
    var isOfflineMode = false

    func applicationDidFinishLaunching(_ aNotification: Notification) {
        setupMainMenu()

        // Initialize controllers
        dictionaryController = DictionaryHUDController()
        settingsWindowController = SettingsWindowController()
        mainWindowController = MainWindowController()
        menuBarController = MenuBarController(appDelegate: self)

        // Make main browser window visible and active immediately
        mainWindowController.window?.makeKeyAndOrderFront(nil)
        mainWindowController.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        mainWindowController.window?.makeKeyAndOrderFront(nil)
        mainWindowController.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
        return true
    }

    func setOfflineMode(_ offline: Bool) {
        isOfflineMode = offline
        mainWindowController.loadInitialPage()
        menuBarController.rebuildMenu()
    }

    func applyTheme(_ theme: String) {
        if theme == "dark" {
            NSApp.appearance = NSAppearance(named: .darkAqua)
        } else if theme == "light" {
            NSApp.appearance = NSAppearance(named: .aqua)
        } else {
            NSApp.appearance = nil
        }
    }

    @objc func openPreferences() {
        settingsWindowController.window?.makeKeyAndOrderFront(nil)
        settingsWindowController.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func openDict() {
        dictionaryController.window?.makeKeyAndOrderFront(nil)
        dictionaryController.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        // 1. App Menu
        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(NSMenuItem(title: "ထက် အကြောင်း (About Htet)", action: #selector(showAbout), keyEquivalent: ""))
        appMenu.addItem(NSMenuItem.separator())
        let prefItem = NSMenuItem(title: "Preferences... (ဆက်တင်များ)", action: #selector(openPreferences), keyEquivalent: ",")
        appMenu.addItem(prefItem)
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
        let fileMenu = NSMenu(title: "File")
        let dictItem = NSMenuItem(title: "ဝေါဟာရ အဘိဓာန် ရှာဖွေမှု (Quick Dictionary)...", action: #selector(openDict), keyEquivalent: "d")
        dictItem.keyEquivalentModifierMask = [.command, .shift]
        fileMenu.addItem(dictItem)
        fileMenu.addItem(NSMenuItem.separator())
        fileMenu.addItem(NSMenuItem(title: "Window ပိတ်မည် (Close Window)", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w"))
        fileMenuItem.submenu = fileMenu
        mainMenu.addItem(fileMenuItem)

        // 3. Edit Menu (Standard Clipboard)
        let editMenuItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(NSMenuItem(title: "Undo", action: Selector(("undo:")), keyEquivalent: "z"))
        editMenu.addItem(NSMenuItem(title: "Redo", action: Selector(("redo:")), keyEquivalent: "Z"))
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(NSMenuItem(title: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x"))
        editMenu.addItem(NSMenuItem(title: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c"))
        editMenu.addItem(NSMenuItem(title: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v"))
        editMenu.addItem(NSMenuItem(title: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"))
        editMenuItem.submenu = editMenu
        mainMenu.addItem(editMenuItem)

        // 4. View Menu
        let viewMenuItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        viewMenu.addItem(NSMenuItem(title: "Reload (ပြန်ဖွင့်မည်)", action: #selector(mainWindowController.navReload), keyEquivalent: "r"))
        viewMenu.addItem(NSMenuItem(title: "Zen Reader Mode (အာရုံစူးစိုက် စာဖတ်စနစ်)", action: #selector(mainWindowController.toggleZenMode), keyEquivalent: "z"))
        viewMenuItem.submenu = viewMenu
        mainMenu.addItem(viewMenuItem)

        // 5. Window Menu
        let windowMenuItem = NSMenuItem()
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(NSMenuItem(title: "Minimize (ချုံ့မည်)", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"))
        windowMenu.addItem(NSMenuItem(title: "Zoom (ချဲ့မည်)", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: ""))
        windowMenuItem.submenu = windowMenu
        mainMenu.addItem(windowMenuItem)

        NSApp.mainMenu = mainMenu
    }

    @objc func showAbout() {
        let alert = NSAlert()
        alert.messageText = "ထက် (Htet Official) • macOS Browser Studio"
        alert.informativeText = "Version 1.1.0 (Apple Silicon Native ARM64)\\n\\nBuilt-in Web Browser, Offline Research Library, Quick Dictionary HUD & Native Menu Bar Companion.\\n\\nတီထွင်ဖန်တီးသူ: ထက် (Htet Myat Ekri)\\nမူပိုင်ခွင့် © ၂၀၂၆။ မူပိုင်ခွင့်များ ရယူထားပြီးဖြစ်သည်။"
        alert.alertStyle = .informational
        alert.runModal()
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "AppDelegate.swift"), "w") as f:
        f.write(appdel_swift.strip())

    print("✓ All Swift sources written (main, SettingsWindowController, DictionaryHUD, MainWindowController, MenuBarController, AppDelegate)")

def compile_swift():
    print("-> Compiling native Swift ARM64 binary...")
    output_bin = os.path.join(MACOS_DIR, "Htet")
    swift_files = [
        os.path.join(SOURCES_DIR, "main.swift"),
        os.path.join(SOURCES_DIR, "SettingsWindowController.swift"),
        os.path.join(SOURCES_DIR, "DictionaryHUD.swift"),
        os.path.join(SOURCES_DIR, "MainWindowController.swift"),
        os.path.join(SOURCES_DIR, "MenuBarController.swift"),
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

    for d in [out_dmg, mirror_dmg]:
        if os.path.exists(d): os.remove(d)

    dmg_staging = os.path.join(BUILD_DIR, "dmg_staging")
    if os.path.exists(dmg_staging): shutil.rmtree(dmg_staging)
    os.makedirs(dmg_staging, exist_ok=True)

    shutil.copytree(APP_BUNDLE, os.path.join(dmg_staging, "Htet.app"))
    os.symlink("/Applications", os.path.join(dmg_staging, "Applications"))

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

    # Clean staging immediately
    if os.path.exists(dmg_staging): shutil.rmtree(dmg_staging)

    size_mb = os.path.getsize(out_dmg) / (1024 * 1024)
    print(f"\n=======================================================")
    print(f"🎉 SUCCESS! macOS ARM Browser App and DMG built successfully!")
    print(f"📦 DMG Output: {out_dmg} ({size_mb:.2f} MB)")
    print(f"📦 Mirror: {mirror_dmg}")
    print(f"📦 App Bundle: {APP_BUNDLE}")
    print(f"=======================================================\n")

if __name__ == "__main__":
    print("--- Starting Htet Official macOS ARM Browser App Build ---")
    prepare_directories()
    generate_app_icon()
    copy_web_assets()
    write_info_plist()
    write_swift_sources()
    compile_swift()
    sign_bundle()
    package_dmg()
