import SwiftUI
import AppKit
import UniformTypeIdentifiers

enum WordRibbonTab: String, CaseIterable, Identifiable {
    case home = "🏠 Home"
    case insert = "➕ Insert"
    case layout = "📐 Layout"
    case research = "✨ Research & AI"

    var id: String { rawValue }
}

enum PaperTintChoice: String, CaseIterable, Identifiable {
    case pearl = "Pure Pearl"
    case cream = "Warm Cream"
    case blush = "Rose Silk"

    var id: String { rawValue }

    var nsColor: NSColor {
        switch self {
        case .pearl: return NSColor.textBackgroundColor
        case .cream: return NSColor(red: 0.996, green: 0.980, blue: 0.945, alpha: 1)
        case .blush: return NSColor(red: 1.0, green: 0.968, blue: 0.980, alpha: 1)
        }
    }
}

final class ComposeUIState: ObservableObject {
    @Published var activeRibbon: WordRibbonTab = .home
    @Published var editorLangMode: String = "mm"
    @Published var paperTint: PaperTintChoice = .pearl
    @Published var paperMaxWidth: CGFloat = 840
    @Published var wordCount: Int = 0
    @Published var charCount: Int = 0
    @Published var wordGoal: Int = 1500
    @Published var showInspector: Bool = true
    @Published var focusMode: Bool = false
    @Published var textColor: Color = .primary
    @Published var selectedFont: String = "Pyidaungsu"
    @Published var showLinkSheet: Bool = false
    @Published var linkTitle: String = ""
    @Published var linkUrl: String = "https://"
    @Published var showDraftPreview: Bool = false
}

struct ComposeEditorView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var ui = ComposeUIState()
    @StateObject private var wordCtrl = WordEditorController()

    var body: some View {
        HStack(spacing: 0) {
            ZStack(alignment: .bottom) {
                StudioTheme.windowBackdrop.ignoresSafeArea()

                VStack(spacing: 10) {
                    // 1. Floating Liquid-Glass Top Ribbon Container
                    VStack(spacing: 8) {
                        // Top Row: Ribbon Tabs + Document Kind + Workflow Status + Primary Publish
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 10) {
                                // Tab Pills
                                HStack(spacing: 4) {
                                    ForEach(WordRibbonTab.allCases) { tab in
                                        Button(tab.rawValue) {
                                            withAnimation(.spring(response: 0.25)) { ui.activeRibbon = tab }
                                        }
                                        .buttonStyle(RibbonChipStyle(active: ui.activeRibbon == tab))
                                    }
                                }

                                Divider().frame(height: 20)

                                // Quick Undo/Redo & Find
                                HStack(spacing: 4) {
                                    Button { wordCtrl.undoAction() } label: { Image(systemName: "arrow.uturn.backward") }
                                        .buttonStyle(RibbonChipStyle()).help("Undo (⌘Z)")
                                    Button { wordCtrl.redoAction() } label: { Image(systemName: "arrow.uturn.forward") }
                                        .buttonStyle(RibbonChipStyle()).help("Redo (⌘⇧Z)")
                                    Button { wordCtrl.openFindBar() } label: { Image(systemName: "magnifyingglass") }
                                        .buttonStyle(RibbonChipStyle()).help("Find & Replace (⌘F)")
                                }

                                Divider().frame(height: 20)

                                Picker("", selection: $appState.composeKind) {
                                    ForEach(LibraryKind.allCases) { k in Text(k.label).tag(k) }
                                }
                                .labelsHidden()
                                .fixedSize(horizontal: true, vertical: false)

                                Picker("", selection: $appState.draftStatus) {
                                    Text("🟡 Draft").tag("draft")
                                    Text("🟣 Review").tag("in_review")
                                    Text("🟢 Publish").tag("published")
                                }
                                .labelsHidden()
                                .fixedSize(horizontal: true, vertical: false)

                                Button { ui.showInspector.toggle() } label: {
                                    Image(systemName: ui.showInspector ? "sidebar.right" : "sidebar.left")
                                }
                                .buttonStyle(RibbonChipStyle(active: ui.showInspector))
                                .help("Toggle Metadata Inspector")

                                Button {
                                    Task { await appState.saveCurrentDraft() }
                                } label: {
                                    Label(appState.isSavingDraft ? "Saving..." : "Save & Publish", systemImage: "icloud.and.arrow.up.fill")
                                        .lineLimit(1)
                                        .fixedSize(horizontal: true, vertical: false)
                                }
                                .buttonStyle(.borderedProminent)
                                .tint(StudioTheme.rosePrimary)
                                .fixedSize(horizontal: true, vertical: false)
                                .disabled(appState.isSavingDraft)
                            }
                            .padding(.horizontal, 12)
                            .padding(.top, 8)
                        }

                        Divider().opacity(0.6)

                        // Bottom Row: Active MS Word Ribbon Commands (Horizontally scrollable, zero letter wrapping!)
                        ScrollView(.horizontal, showsIndicators: false) {
                            ribbonContent
                                .padding(.horizontal, 12)
                                .padding(.bottom, 9)
                        }
                    }
                    .roseGlassCard(cornerRadius: 18)
                    .padding(.horizontal, 14)
                    .padding(.top, 10)

                    // 2. Centered Floating MS Word Paper Sheet
                    VStack(spacing: 0) {
                        // Title Strip Inside White Paper Header
                        VStack(alignment: .leading, spacing: 6) {
                            if ui.editorLangMode == "mm" || ui.editorLangMode == "split" {
                                TextField("ခေါင်းစဉ် ရေးပါ (Title — မြန်မာ)...", text: $appState.draftTitleMm)
                                    .textFieldStyle(.plain)
                                    .font(.system(size: 24, weight: .bold, design: .serif))
                            }
                            if ui.editorLangMode == "en" || ui.editorLangMode == "split" {
                                TextField("English Title (Optional)...", text: $appState.draftTitleEn)
                                    .textFieldStyle(.plain)
                                    .font(.system(size: 18, weight: .semibold, design: .serif))
                                    .foregroundStyle(.secondary)
                            }
                        }
                        .padding(.horizontal, 36)
                        .padding(.vertical, 16)
                        .background(Color(nsColor: ui.paperTint.nsColor))

                        Divider().opacity(0.45)

                        HStack(spacing: 14) {
                            if ui.editorLangMode == "mm" || ui.editorLangMode == "split" {
                                WordRichEditorView(
                                    htmlText: $appState.draftBodyMm,
                                    controller: wordCtrl,
                                    paperBgColor: ui.paperTint.nsColor
                                ) { w, ch in
                                    ui.wordCount = w
                                    ui.charCount = ch
                                }
                            }
                            if ui.editorLangMode == "en" || ui.editorLangMode == "split" {
                                Divider()
                                WordRichEditorView(
                                    htmlText: $appState.draftBodyEn,
                                    controller: wordCtrl,
                                    paperBgColor: ui.paperTint.nsColor
                                ) { w, ch in
                                    if ui.editorLangMode == "en" {
                                        ui.wordCount = w
                                        ui.charCount = ch
                                    }
                                }
                            }
                        }
                    }
                    .frame(maxWidth: ui.editorLangMode == "split" ? 1160 : ui.paperMaxWidth)
                    .background(Color(nsColor: ui.paperTint.nsColor))
                    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(StudioTheme.petalBorder.opacity(0.6), lineWidth: 1))
                    .shadow(color: StudioTheme.rosePrimary.opacity(0.10), radius: 22, y: 10)
                    .padding(.horizontal, 18)
                    .padding(.bottom, 58)
                }

                // 3. Floating Liquid-Glass Status & Quick-Action Pill Dock!
                HStack(spacing: 12) {
                    Text("\(wordCtrl.currentStyle.rawValue) · \(Int(wordCtrl.currentFontSize))pt")
                        .font(.caption.monospaced().bold())
                        .padding(.horizontal, 9)
                        .padding(.vertical, 3)
                        .background(StudioTheme.heroGradient, in: Capsule())
                        .foregroundStyle(.white)

                    let pct = min(100, Int((Double(ui.wordCount) / Double(max(1, ui.wordGoal))) * 100))
                    Text("🎯 \(ui.wordCount) / \(ui.wordGoal) words (\(pct)%)")
                        .font(.caption.monospaced().bold())
                        .foregroundStyle(pct >= 100 ? Color.green : Color.primary)

                    Text("⏱ \(max(1, ui.wordCount / 180)) min")
                        .font(.caption)
                        .foregroundStyle(.secondary)

                    Divider().frame(height: 16)

                    Button("🎨 Cover") { appState.selectedSection = .design }
                        .buttonStyle(.plain).font(.caption.bold()).foregroundStyle(StudioTheme.roseDeep)
                    Button("🎙️ ရွှန်း") { appState.selectedSection = .speech }
                        .buttonStyle(.plain).font(.caption.bold()).foregroundStyle(StudioTheme.roseDeep)
                    Button("👁 Preview") { ui.showDraftPreview = true }
                        .buttonStyle(.plain).font(.caption.bold()).foregroundStyle(StudioTheme.rosePrimary)
                    Button(ui.focusMode ? "Exit Focus" : "⛶ Focus") {
                        withAnimation(.spring()) {
                            ui.focusMode.toggle()
                            ui.showInspector = !ui.focusMode
                        }
                    }
                    .buttonStyle(.plain).font(.caption.bold()).foregroundStyle(StudioTheme.rosePrimary)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
                .floatingLiquidPill()
                .padding(.bottom, 14)
            }
            .frame(minWidth: 580)

            // Right Liquid-Glass Metadata & Research Inspector
            if ui.showInspector && !ui.focusMode {
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        GroupBox("✨ Metadata & SEO") {
                            VStack(alignment: .leading, spacing: 8) {
                                TextField("URL Slug (e.g. feminist-essay)", text: $appState.draftSlug)
                                    .textFieldStyle(.roundedBorder)
                                TextField("Category (MM)", text: $appState.draftCategoryMm)
                                    .textFieldStyle(.roundedBorder)
                                TextField("Category (EN)", text: $appState.draftCategoryEn)
                                    .textFieldStyle(.roundedBorder)
                                TextField("Tags (comma separated)", text: $appState.draftTags)
                                    .textFieldStyle(.roundedBorder)
                                Text("Abstract / Excerpt").font(.caption).foregroundStyle(.secondary)
                                TextEditor(text: $appState.draftExcerptMm)
                                    .frame(height: 68)
                                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(StudioTheme.petalBorder))
                            }
                            .padding(4)
                        }

                        GroupBox("🎨 Cover Photo & 🎙️ Speech") {
                            VStack(alignment: .leading, spacing: 8) {
                                if !appState.draftCoverUrl.isEmpty, let covURL = resolvePublicAssetURL(appState.draftCoverUrl) {
                                    AsyncImage(url: covURL) { phase in
                                        if case .success(let img) = phase {
                                            img.resizable()
                                                .aspectRatio(contentMode: .fill)
                                                .frame(maxWidth: .infinity, maxHeight: 110)
                                                .clipShape(RoundedRectangle(cornerRadius: 10))
                                        }
                                    }
                                }
                                TextField("Cover URL", text: $appState.draftCoverUrl)
                                    .textFieldStyle(.roundedBorder)
                                Button {
                                    appState.selectedSection = .design
                                } label: {
                                    Label("Design Cover in Canva", systemImage: "paintpalette.fill")
                                        .frame(maxWidth: .infinity)
                                }
                                .buttonStyle(.borderedProminent)
                                .tint(StudioTheme.rosePrimary)

                                Divider()

                                TextField("Audio URL (.mp3 / .wav)", text: $appState.draftAudioUrl)
                                    .textFieldStyle(.roundedBorder)
                                Button {
                                    appState.selectedSection = .speech
                                } label: {
                                    Label("Generate ရွှန်း Speech", systemImage: "waveform")
                                        .frame(maxWidth: .infinity)
                                }
                                .buttonStyle(RibbonChipStyle())
                            }
                            .padding(4)
                        }

                        GroupBox("🔬 Research & Citations") {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Methodology (MM / EN)").font(.caption).foregroundStyle(.secondary)
                                TextEditor(text: $appState.draftMethodologyMm)
                                    .frame(height: 54)
                                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(StudioTheme.petalBorder))
                                Text("References (1 per line)").font(.caption).foregroundStyle(.secondary)
                                TextEditor(text: $appState.draftReferencesText)
                                    .frame(height: 76)
                                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(StudioTheme.petalBorder))
                                TextField("Journal / Publication History", text: $appState.draftPubHistory)
                                    .textFieldStyle(.roundedBorder)
                                TextField("DOI / ISSN", text: $appState.draftDoi)
                                    .textFieldStyle(.roundedBorder)
                            }
                            .padding(4)
                        }
                    }
                    .padding(12)
                }
                .frame(width: 288)
                .background(.ultraThinMaterial)
                .overlay(Rectangle().frame(width: 1).foregroundStyle(StudioTheme.petalBorder.opacity(0.45)), alignment: .leading)
            }
        }
        .sheet(isPresented: $ui.showLinkSheet) {
            VStack(alignment: .leading, spacing: 12) {
                Text("Insert Hyperlink").font(.headline)
                TextField("Display Text", text: $ui.linkTitle).textFieldStyle(.roundedBorder)
                TextField("URL (https://...)", text: $ui.linkUrl).textFieldStyle(.roundedBorder)
                HStack {
                    Spacer()
                    Button("Cancel") { ui.showLinkSheet = false }
                    Button("Insert Link") {
                        wordCtrl.insertHyperlink(title: ui.linkTitle.isEmpty ? ui.linkUrl : ui.linkTitle, urlString: ui.linkUrl)
                        ui.showLinkSheet = false
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(StudioTheme.rosePrimary)
                }
            }
            .padding(20)
            .frame(width: 380)
        }
        .sheet(isPresented: $ui.showDraftPreview) {
            VStack(spacing: 0) {
                HStack {
                    Text("👁 Live Article Draft Preview").font(.headline)
                    Spacer()
                    Button("Close") { ui.showDraftPreview = false }.buttonStyle(RibbonChipStyle())
                }
                .padding(14)
                .background(.ultraThinMaterial)
                Divider()
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        if let cov = resolvePublicAssetURL(appState.draftCoverUrl) {
                            AsyncImage(url: cov) { phase in
                                if case .success(let img) = phase {
                                    img.resizable().aspectRatio(contentMode: .fill)
                                        .frame(maxWidth: .infinity, maxHeight: 240)
                                        .clipShape(RoundedRectangle(cornerRadius: 16))
                                }
                            }
                        }
                        Text(appState.draftTitleMm.isEmpty ? appState.draftTitleEn : appState.draftTitleMm)
                            .font(.system(size: 24, weight: .bold, design: .serif))
                        if !appState.draftCategoryMm.isEmpty || !appState.draftCategoryEn.isEmpty {
                            Text("\(appState.draftCategoryMm) \(appState.draftCategoryEn)")
                                .font(.caption.bold())
                                .padding(.horizontal, 10).padding(.vertical, 4)
                                .background(StudioTheme.rosePrimary.opacity(0.14), in: Capsule())
                        }
                        if !appState.draftAudioUrl.isEmpty {
                            Text("🎧 Audio Attached: \(appState.draftAudioUrl)")
                                .font(.caption.monospaced())
                                .padding(10)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .roseGlassCard(cornerRadius: 10)
                        }
                        if !appState.draftExcerptMm.isEmpty {
                            Text(appState.draftExcerptMm)
                                .font(.callout.italic())
                                .padding(12)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .roseGlassCard(cornerRadius: 12)
                        }
                        let bodyMm = appState.speechEngine.stripMarkup(appState.draftBodyMm)
                        Text(bodyMm.isEmpty ? "(No manuscript body written yet)" : bodyMm)
                            .font(.system(size: 15))
                            .lineSpacing(6)
                            .textSelection(.enabled)
                        let bodyEn = appState.speechEngine.stripMarkup(appState.draftBodyEn)
                        if !bodyEn.isEmpty {
                            Divider()
                            Text(bodyEn).font(.system(size: 15, design: .serif)).lineSpacing(6).textSelection(.enabled)
                        }
                    }
                    .padding(22)
                }
            }
            .frame(width: 780, height: 600)
        }
    }

    @ViewBuilder
    private var ribbonContent: some View {
        switch ui.activeRibbon {
        case .home:
            HStack(spacing: 8) {
                // Paragraph Styles
                ForEach(WordBlockStyle.allCases) { st in
                    Button(st.rawValue) { wordCtrl.applyBlockStyle(st) }
                        .buttonStyle(RibbonChipStyle(active: wordCtrl.currentStyle == st))
                }
                Divider().frame(height: 20)

                // Font & Pt
                Picker("", selection: $ui.selectedFont) {
                    Text("Pyidaungsu").tag("Pyidaungsu")
                    Text("Georgia Serif").tag("Georgia")
                    Text("SF Pro").tag("Helvetica Neue")
                    Text("Menlo Mono").tag("Menlo")
                }
                .labelsHidden()
                .frame(width: 125)
                .onChange(of: ui.selectedFont) { _, f in wordCtrl.applyFontFamily(f) }

                Button("A-") { wordCtrl.applyFontSize(wordCtrl.currentFontSize - 1) }.buttonStyle(RibbonChipStyle())
                Text("\(Int(wordCtrl.currentFontSize))pt").font(.caption.monospaced().bold()).frame(width: 36)
                Button("A+") { wordCtrl.applyFontSize(wordCtrl.currentFontSize + 1) }.buttonStyle(RibbonChipStyle())

                Divider().frame(height: 20)

                // Inline Formatting
                Button { wordCtrl.toggleBold() } label: { Text("B").bold() }.buttonStyle(RibbonChipStyle(active: wordCtrl.isBold))
                Button { wordCtrl.toggleItalic() } label: { Text("I").italic() }.buttonStyle(RibbonChipStyle(active: wordCtrl.isItalic))
                Button { wordCtrl.toggleUnderline() } label: { Text("U").underline() }.buttonStyle(RibbonChipStyle(active: wordCtrl.isUnderline))
                Button { wordCtrl.toggleStrikethrough() } label: { Text("S").strikethrough() }.buttonStyle(RibbonChipStyle(active: wordCtrl.isStrike))
                ColorPicker("", selection: $ui.textColor).labelsHidden().onChange(of: ui.textColor) { _, c in wordCtrl.applyTextColor(c) }
                Button("🖍 Yellow") { wordCtrl.applyHighlightColor(.yellow) }.buttonStyle(RibbonChipStyle())
                Button("🖍 Rose") { wordCtrl.applyHighlightColor(.pink) }.buttonStyle(RibbonChipStyle())
                Button("Clear") { wordCtrl.clearFormatting() }.buttonStyle(RibbonChipStyle())

                Divider().frame(height: 20)

                // Alignment & Lists
                Button { wordCtrl.applyAlignment(.left) } label: { Image(systemName: "text.alignleft") }.buttonStyle(RibbonChipStyle(active: wordCtrl.currentAlignment == .left))
                Button { wordCtrl.applyAlignment(.center) } label: { Image(systemName: "text.aligncenter") }.buttonStyle(RibbonChipStyle(active: wordCtrl.currentAlignment == .center))
                Button { wordCtrl.applyAlignment(.right) } label: { Image(systemName: "text.alignright") }.buttonStyle(RibbonChipStyle(active: wordCtrl.currentAlignment == .right))
                Button { wordCtrl.applyAlignment(.justified) } label: { Image(systemName: "text.justify") }.buttonStyle(RibbonChipStyle(active: wordCtrl.currentAlignment == .justified))
                Button { wordCtrl.insertListPrefix(false) } label: { Image(systemName: "list.bullet") }.buttonStyle(RibbonChipStyle())
                Button { wordCtrl.insertListPrefix(true) } label: { Image(systemName: "list.number") }.buttonStyle(RibbonChipStyle())
            }

        case .insert:
            HStack(spacing: 8) {
                Button { importDocumentFile() } label: { Label("Import DOCX / MD", systemImage: "doc.badge.plus") }.buttonStyle(RibbonChipStyle())
                Button { wordCtrl.insertTable(rows: 3, cols: 3) } label: { Label("3×3 Table", systemImage: "tablecells") }.buttonStyle(RibbonChipStyle())
                Button { wordCtrl.insertTable(rows: 4, cols: 4) } label: { Label("4×4 Table", systemImage: "tablecells.badge.ellipsis") }.buttonStyle(RibbonChipStyle())
                Button { insertInlineImageFromDisk() } label: { Label("Photo", systemImage: "photo") }.buttonStyle(RibbonChipStyle())
                Button { wordCtrl.insertCalloutBox() } label: { Label("Editorial Callout", systemImage: "lightbulb.fill") }.buttonStyle(RibbonChipStyle())
                Button { wordCtrl.insertSectionDivider() } label: { Label("Divider ✦", systemImage: "minus") }.buttonStyle(RibbonChipStyle())
                Button {
                    let num = max(1, appState.draftReferencesList.count)
                    wordCtrl.insertPlainOrStyledText(" [\(num)]", color: NSColor(StudioTheme.rosePrimary), bold: true)
                } label: { Label("Citation [N]", systemImage: "quote.opening") }.buttonStyle(RibbonChipStyle())
                Button {
                    wordCtrl.insertPlainOrStyledText(" [^1]", color: NSColor.purple, bold: true)
                } label: { Label("Footnote [^]", systemImage: "number") }.buttonStyle(RibbonChipStyle())
                Button { ui.showLinkSheet = true } label: { Label("Hyperlink", systemImage: "link") }.buttonStyle(RibbonChipStyle())
            }

        case .layout:
            HStack(spacing: 8) {
                Picker("Language View", selection: $ui.editorLangMode) {
                    Text("🇲🇲 Burmese").tag("mm")
                    Text("🇬🇧 English").tag("en")
                    Text("⇄ Split Bilingual").tag("split")
                }
                .pickerStyle(.segmented)
                .fixedSize(horizontal: true, vertical: false)

                Divider().frame(height: 20)

                Picker("Paper Tint", selection: $ui.paperTint) {
                    ForEach(PaperTintChoice.allCases) { p in Text(p.rawValue).tag(p) }
                }
                .fixedSize(horizontal: true, vertical: false)

                Button("Narrow") { ui.paperMaxWidth = 700 }.buttonStyle(RibbonChipStyle(active: ui.paperMaxWidth == 700))
                Button("Standard") { ui.paperMaxWidth = 840 }.buttonStyle(RibbonChipStyle(active: ui.paperMaxWidth == 840))
                Button("Wide") { ui.paperMaxWidth = 1040 }.buttonStyle(RibbonChipStyle(active: ui.paperMaxWidth == 1040))

                Divider().frame(height: 20)

                Button { wordCtrl.toggleRuler() } label: { Label("Word Ruler", systemImage: "ruler") }.buttonStyle(RibbonChipStyle(active: wordCtrl.rulerVisible))
                Button { printCurrentDocument() } label: { Label("Print / PDF", systemImage: "printer.fill") }.buttonStyle(RibbonChipStyle())
                Button {
                    withAnimation(.spring()) {
                        ui.focusMode.toggle()
                        ui.showInspector = !ui.focusMode
                    }
                } label: { Label("Zen Focus", systemImage: "arrow.up.left.and.arrow.down.right") }.buttonStyle(RibbonChipStyle(active: ui.focusMode))
            }

        case .research:
            HStack(spacing: 8) {
                Button { appState.selectedSection = .design } label: { Label("Open Canva Cover Studio", systemImage: "paintpalette.fill") }.buttonStyle(RibbonChipStyle(active: true))
                Button { appState.selectedSection = .speech } label: { Label("Open Built-in ရွှန်း Speech", systemImage: "waveform") }.buttonStyle(RibbonChipStyle())
                Button { appState.selectedSection = .aiAssistant } label: { Label("AI Abstract & Grammar", systemImage: "sparkles") }.buttonStyle(RibbonChipStyle())
                Button { appState.newBlankDraft() } label: { Label("New Blank Document", systemImage: "doc.fill") }.buttonStyle(RibbonChipStyle())
                Button { ui.wordGoal = (ui.wordGoal == 1500 ? 3000 : (ui.wordGoal == 3000 ? 5000 : 1500)) } label: { Label("Goal: \(ui.wordGoal)w", systemImage: "target") }.buttonStyle(RibbonChipStyle())
            }
        }
    }

    private func insertInlineImageFromDisk() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.image]
        if panel.runModal() == .OK, let url = panel.url, let img = NSImage(contentsOf: url) {
            wordCtrl.insertInlineImage(img)
        }
    }

    private func printCurrentDocument() {
        if let tv = wordCtrl.activeTextView {
            let op = NSPrintOperation(view: tv)
            op.showsPrintPanel = true
            op.run()
        }
    }

    private func importDocumentFile() {
        let panel = NSOpenPanel()
        panel.title = "Open Word (.docx), Markdown (.md), or Text"
        panel.allowedContentTypes = [
            UTType(filenameExtension: "docx") ?? .data,
            UTType(filenameExtension: "md") ?? .plainText,
            .plainText,
            .html
        ]
        guard panel.runModal() == .OK, let url = panel.url else { return }
        let ext = url.pathExtension.lowercased()

        if ext == "docx" {
            if let attr = try? NSAttributedString(
                url: url,
                options: [.documentType: NSAttributedString.DocumentType.officeOpenXML],
                documentAttributes: nil
            ) {
                let html = WordEditorController.html(from: attr)
                let lines = attr.string.components(separatedBy: .newlines).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
                if appState.draftTitleMm.isEmpty, let first = lines.first {
                    appState.draftTitleMm = String(first.prefix(140))
                }
                appState.draftBodyMm = html
                appState.showToast("✓ Imported Word (.docx) Formatting & Tables Cleanly!")
                return
            }
        }
        if let raw = try? String(contentsOf: url, encoding: .utf8) {
            appState.draftBodyMm = ext == "html" ? raw : raw.split(separator: "\n").map { "<p>\($0)</p>" }.joined()
            if appState.draftTitleMm.isEmpty {
                appState.draftTitleMm = url.deletingPathExtension().lastPathComponent
            }
            appState.showToast("Imported \(url.lastPathComponent) ✓")
        }
    }
}
