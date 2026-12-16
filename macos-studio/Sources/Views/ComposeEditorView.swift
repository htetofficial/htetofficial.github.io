import SwiftUI
import AppKit
import UniformTypeIdentifiers

final class ComposeUIState: ObservableObject {
    @Published var editorLangMode: String = "mm" // "mm", "en", "split"
    @Published var wordCount: Int = 0
    @Published var charCount: Int = 0
    @Published var zoomScale: Double = 1.0
    @Published var focusMode: Bool = false
    @Published var showSourceToggle: Bool = false
    @Published var textColor: Color = .primary
    @Published var highlightColor: Color = .yellow
    @Published var selectedFont: String = "Pyidaungsu"
}

struct ComposeEditorView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var ui = ComposeUIState()
    @StateObject private var wordCtrl = WordEditorController()

    var body: some View {
        HStack(spacing: 0) {
            // Left / Center: Microsoft Word Ribbon + Floating Paper Sheet Canvas
            VStack(spacing: 0) {
                // MS Word Style Top Document Header Bar
                HStack(spacing: 10) {
                    Picker("Type", selection: $appState.composeKind) {
                        ForEach(LibraryKind.allCases) { k in
                            Text(k.label).tag(k)
                        }
                    }
                    .fixedSize()

                    Picker("View", selection: $ui.editorLangMode) {
                        Text("🇲🇲 MM").tag("mm")
                        Text("🇬🇧 EN").tag("en")
                        Text("⇄ Split").tag("split")
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 215)

                    Button { importDocumentFile() } label: {
                        Label("Open DOCX / MD", systemImage: "doc.badge.plus")
                    }
                    .buttonStyle(RibbonChipStyle())

                    Button { appState.selectedSection = .design } label: {
                        Label("Canva Cover", systemImage: "paintpalette.fill")
                    }
                    .buttonStyle(RibbonChipStyle())

                    Button { appState.selectedSection = .speech } label: {
                        Label("ရွှန်း Speech", systemImage: "waveform")
                    }
                    .buttonStyle(RibbonChipStyle())

                    Spacer()

                    Button { ui.focusMode.toggle() } label: {
                        Label(ui.focusMode ? "Exit Focus" : "Focus", systemImage: ui.focusMode ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right")
                    }
                    .buttonStyle(RibbonChipStyle(active: ui.focusMode))

                    Picker("Status", selection: $appState.draftStatus) {
                        Text("🟡 Draft").tag("draft")
                        Text("🟣 In Review").tag("in_review")
                        Text("🟢 Publish").tag("published")
                    }
                    .fixedSize()

                    Button {
                        Task { await appState.saveCurrentDraft() }
                    } label: {
                        Label(appState.isSavingDraft ? "Saving..." : "Save & Publish", systemImage: "icloud.and.arrow.up.fill")
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(StudioTheme.rosePrimary)
                    .disabled(appState.isSavingDraft)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 9)
                .background(.bar)

                Divider()

                // Authentic MS Word Two-Group Formatting Ribbon!
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        // Group 1: Paragraph Styles (H1, H2, H3, Normal, Quote)
                        HStack(spacing: 4) {
                            ForEach(WordBlockStyle.allCases) { st in
                                Button(st.rawValue) { wordCtrl.applyBlockStyle(st) }
                                    .buttonStyle(RibbonChipStyle(active: wordCtrl.currentStyle == st))
                            }
                        }
                        Divider().frame(height: 22)

                        // Group 2: Font Family & Pt Stepper
                        Picker("", selection: $ui.selectedFont) {
                            Text("Pyidaungsu (MM)").tag("Pyidaungsu")
                            Text("Playfair / Georgia").tag("Georgia")
                            Text("SF Pro Sans").tag("Helvetica Neue")
                            Text("Monospace").tag("Menlo")
                        }
                        .frame(width: 145)
                        .onChange(of: ui.selectedFont) { _, newFam in
                            wordCtrl.applyFontFamily(newFam)
                        }

                        HStack(spacing: 3) {
                            Button("A-") { wordCtrl.applyFontSize(wordCtrl.currentFontSize - 1) }
                                .buttonStyle(RibbonChipStyle())
                            Text("\(Int(wordCtrl.currentFontSize))pt")
                                .font(.caption.monospaced().bold())
                                .frame(width: 38)
                            Button("A+") { wordCtrl.applyFontSize(wordCtrl.currentFontSize + 1) }
                                .buttonStyle(RibbonChipStyle())
                        }
                        Divider().frame(height: 22)

                        // Group 3: Inline Rich Formatting
                        HStack(spacing: 3) {
                            Button { wordCtrl.toggleBold() } label: { Text("B").bold() }
                                .buttonStyle(RibbonChipStyle(active: wordCtrl.isBold))
                            Button { wordCtrl.toggleItalic() } label: { Text("I").italic() }
                                .buttonStyle(RibbonChipStyle(active: wordCtrl.isItalic))
                            Button { wordCtrl.toggleUnderline() } label: { Text("U").underline() }
                                .buttonStyle(RibbonChipStyle(active: wordCtrl.isUnderline))
                            Button { wordCtrl.toggleStrikethrough() } label: { Text("S").strikethrough() }
                                .buttonStyle(RibbonChipStyle(active: wordCtrl.isStrike))

                            ColorPicker("", selection: $ui.textColor)
                                .labelsHidden()
                                .help("Text Color")
                                .onChange(of: ui.textColor) { _, c in wordCtrl.applyTextColor(c) }

                            Button("🖍") { wordCtrl.applyHighlightColor(.yellow) }
                                .buttonStyle(RibbonChipStyle())
                                .help("Highlight Selection")
                            Button("Tx") { wordCtrl.clearFormatting() }
                                .buttonStyle(RibbonChipStyle())
                                .help("Clear Formatting")
                        }
                        Divider().frame(height: 22)

                        // Group 4: Alignment, Lists, Tables & Insert
                        HStack(spacing: 3) {
                            Button { wordCtrl.applyAlignment(.left) } label: { Image(systemName: "text.alignleft") }
                                .buttonStyle(RibbonChipStyle(active: wordCtrl.currentAlignment == .left))
                            Button { wordCtrl.applyAlignment(.center) } label: { Image(systemName: "text.aligncenter") }
                                .buttonStyle(RibbonChipStyle(active: wordCtrl.currentAlignment == .center))
                            Button { wordCtrl.applyAlignment(.right) } label: { Image(systemName: "text.alignright") }
                                .buttonStyle(RibbonChipStyle(active: wordCtrl.currentAlignment == .right))
                            Button { wordCtrl.applyAlignment(.justified) } label: { Image(systemName: "text.justify") }
                                .buttonStyle(RibbonChipStyle(active: wordCtrl.currentAlignment == .justified))
                        }
                        Divider().frame(height: 22)

                        HStack(spacing: 4) {
                            Button { wordCtrl.insertListPrefix(false) } label: { Image(systemName: "list.bullet") }
                                .buttonStyle(RibbonChipStyle())
                            Button { wordCtrl.insertListPrefix(true) } label: { Image(systemName: "list.number") }
                                .buttonStyle(RibbonChipStyle())
                            Button { wordCtrl.insertTable(rows: 3, cols: 3) } label: { Label("Table", systemImage: "tablecells") }
                                .buttonStyle(RibbonChipStyle())
                            Button { insertInlineImageFromDisk() } label: { Label("Photo", systemImage: "photo") }
                                .buttonStyle(RibbonChipStyle())
                            Button {
                                let num = max(1, appState.draftReferencesList.count)
                                wordCtrl.insertPlainOrStyledText(" [\(num)]", color: NSColor(StudioTheme.rosePrimary), bold: true)
                            } label: {
                                Text("[Cite]")
                            }
                            .buttonStyle(RibbonChipStyle())
                            Button { wordCtrl.toggleRuler() } label: { Label("Ruler", systemImage: "ruler") }
                                .buttonStyle(RibbonChipStyle(active: wordCtrl.rulerVisible))
                            Button { wordCtrl.openFindBar() } label: { Image(systemName: "magnifyingglass") }
                                .buttonStyle(RibbonChipStyle())
                        }
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                }
                .background(StudioTheme.creamSilk.opacity(0.75))

                Divider()

                // Centered MS Word White Paper Desk Surface
                ZStack {
                    StudioTheme.windowBackdrop

                    VStack(spacing: 0) {
                        // Document Title Strip inside Paper Top
                        VStack(alignment: .leading, spacing: 6) {
                            if ui.editorLangMode == "mm" || ui.editorLangMode == "split" {
                                TextField("ခေါင်းစဉ် ရေးပါ (Title — မြန်မာ)...", text: $appState.draftTitleMm)
                                    .textFieldStyle(.plain)
                                    .font(.system(size: 23, weight: .bold, design: .serif))
                            }
                            if ui.editorLangMode == "en" || ui.editorLangMode == "split" {
                                TextField("English Title (Optional)...", text: $appState.draftTitleEn)
                                    .textFieldStyle(.plain)
                                    .font(.system(size: 18, weight: .semibold, design: .serif))
                                    .foregroundStyle(.secondary)
                            }
                        }
                        .padding(.horizontal, 28)
                        .padding(.vertical, 14)
                        .frame(maxWidth: ui.editorLangMode == "split" ? 1140 : 840)
                        .background(Color(nsColor: .textBackgroundColor))
                        .overlay(Rectangle().frame(height: 1).foregroundStyle(StudioTheme.petalBorder.opacity(0.45)), alignment: .bottom)

                        // Rich Paper Area
                        HStack(spacing: 14) {
                            if ui.editorLangMode == "mm" || ui.editorLangMode == "split" {
                                WordRichEditorView(htmlText: $appState.draftBodyMm, controller: wordCtrl) { w, ch in
                                    ui.wordCount = w
                                    ui.charCount = ch
                                }
                                .background(Color(nsColor: .textBackgroundColor))
                                .frame(maxWidth: ui.editorLangMode == "split" ? 560 : 840)
                                .clipShape(RoundedRectangle(cornerRadius: 4))
                                .shadow(color: StudioTheme.rosePrimary.opacity(0.08), radius: 14, y: 5)
                            }
                            if ui.editorLangMode == "en" || ui.editorLangMode == "split" {
                                WordRichEditorView(htmlText: $appState.draftBodyEn, controller: wordCtrl) { w, ch in
                                    if ui.editorLangMode == "en" {
                                        ui.wordCount = w
                                        ui.charCount = ch
                                    }
                                }
                                .background(Color(nsColor: .textBackgroundColor))
                                .frame(maxWidth: ui.editorLangMode == "split" ? 560 : 840)
                                .clipShape(RoundedRectangle(cornerRadius: 4))
                                .shadow(color: StudioTheme.rosePrimary.opacity(0.08), radius: 14, y: 5)
                            }
                        }
                        .padding(.horizontal, 22)
                        .padding(.vertical, 16)
                    }
                }

                Divider()

                // Bottom MS Word Status Bar
                HStack(spacing: 16) {
                    Text("\(wordCtrl.currentStyle.rawValue) · \(Int(wordCtrl.currentFontSize))pt")
                        .font(.caption.monospaced().bold())
                        .padding(.horizontal, 8)
                        .padding(.vertical, 2)
                        .background(StudioTheme.rosePrimary.opacity(0.12), in: Capsule())
                        .foregroundStyle(StudioTheme.roseDeep)
                    Text("Words: \(ui.wordCount)").font(.caption)
                    Text("Chars: \(ui.charCount)").font(.caption).foregroundStyle(.secondary)
                    Text("Read: \(max(1, ui.wordCount / 180)) min").font(.caption).foregroundStyle(.secondary)
                    Spacer()
                    Text("MS Word Rich Mode · XSS-Sanitized on Sync to htet.uk")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 6)
                .background(.bar)
            }
            .frame(minWidth: 560)

            // Collapsible Feminine Rose-Glass Inspector Sidebar
            if !ui.focusMode {
                Divider()
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        GroupBox("✨ Metadata & SEO") {
                            VStack(alignment: .leading, spacing: 8) {
                                TextField("Slug (e.g. feminist-essay)", text: $appState.draftSlug)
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
                                TextField("Cover URL", text: $appState.draftCoverUrl)
                                    .textFieldStyle(.roundedBorder)
                                Button {
                                    appState.selectedSection = .design
                                } label: {
                                    Label("Design Cover in Canva Studio", systemImage: "paintpalette.fill")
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
                                    Label("Generate ရွှန်း (Shoon) Audio", systemImage: "waveform")
                                        .frame(maxWidth: .infinity)
                                }
                                .buttonStyle(.bordered)
                            }
                            .padding(4)
                        }

                        GroupBox("🔬 Research & Citations") {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Research Methodology (MM / EN)").font(.caption).foregroundStyle(.secondary)
                                TextEditor(text: $appState.draftMethodologyMm)
                                    .frame(height: 58)
                                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(StudioTheme.petalBorder))

                                Text("References List (1 line per source)").font(.caption).foregroundStyle(.secondary)
                                TextEditor(text: $appState.draftReferencesText)
                                    .frame(height: 78)
                                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(StudioTheme.petalBorder))

                                TextField("Publication History / Journal", text: $appState.draftPubHistory)
                                    .textFieldStyle(.roundedBorder)
                                TextField("DOI / ISSN", text: $appState.draftDoi)
                                    .textFieldStyle(.roundedBorder)
                            }
                            .padding(4)
                        }
                    }
                    .padding(12)
                }
                .frame(width: 295)
                .background(StudioTheme.blushBgLight.opacity(0.6))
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
