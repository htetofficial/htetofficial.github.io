import SwiftUI
import AppKit
import UniformTypeIdentifiers

final class ComposeEditorModel: ObservableObject {
    @Published var editorLangMode: String = "split"
}

struct ComposeEditorView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var ui = ComposeEditorModel()

    var body: some View {
        HSplitView {
            // Left: Main Native Writing Surface
            VStack(spacing: 0) {
                // Top Native Writing Toolbar
                HStack(spacing: 10) {
                    Picker("Type", selection: $appState.composeKind) {
                        ForEach(LibraryKind.allCases) { k in
                            Text(k.label).tag(k)
                        }
                    }
                    .frame(width: 145)

                    Picker("View", selection: $ui.editorLangMode) {
                        Text("🇲🇲 MM").tag("mm")
                        Text("🇬🇧 EN").tag("en")
                        Text("⇄ Split").tag("split")
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 210)

                    Button {
                        importDocumentFile()
                    } label: {
                        Label("Import DOCX/MD", systemImage: "doc.badge.plus")
                    }

                    Button {
                        appState.selectedSection = .design
                    } label: {
                        Label("Cover Studio", systemImage: "paintpalette.fill")
                    }

                    Button {
                        appState.selectedSection = .speech
                    } label: {
                        Label("ရွှန်း Speech", systemImage: "waveform")
                    }

                    Spacer()

                    Picker("Status", selection: $appState.draftStatus) {
                        Text("🟡 Draft").tag("draft")
                        Text("🟣 In Review").tag("in_review")
                        Text("🟢 Publish").tag("published")
                    }
                    .frame(width: 120)

                    Button {
                        Task { await appState.saveCurrentDraft() }
                    } label: {
                        Label(appState.isSavingDraft ? "Saving..." : "Save to htet.uk", systemImage: "icloud.and.arrow.up.fill")
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(Color(red: 0.72, green: 0.23, blue: 0.18))
                    .disabled(appState.isSavingDraft)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(.bar)

                Divider()

                // Title & Body Editors
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        if ui.editorLangMode == "mm" || ui.editorLangMode == "split" {
                            TextField("ခေါင်းစဉ် ရေးပါ (Title — မြန်မာ)...", text: $appState.draftTitleMm)
                                .textFieldStyle(.plain)
                                .font(.system(size: 24, weight: .bold, design: .serif))
                        }
                        if ui.editorLangMode == "en" || ui.editorLangMode == "split" {
                            TextField("English Title (Optional)...", text: $appState.draftTitleEn)
                                .textFieldStyle(.plain)
                                .font(.system(size: 20, weight: .semibold, design: .serif))
                                .foregroundStyle(.secondary)
                        }

                        Divider()

                        // Quick Formatting Helper Chips
                        HStack(spacing: 8) {
                            Text("Insert:").font(.caption).foregroundStyle(.secondary)
                            Button("H2 Section") { insertSnippet("<h2>အခန်းခေါင်းစဉ်</h2>\n") }
                            Button("Blockquote") { insertSnippet("<blockquote>ကိုးကားချက် စာပိုဒ်</blockquote>\n") }
                            Button("Cite [1]") { insertSnippet(" [1]") }
                            Button("Callout") { insertSnippet("<div class=\"callout-card\"><p><strong>Note:</strong> အချက်အလက်...</p></div>\n") }
                            Spacer()
                            Text("\(wordCount) words")
                                .font(.caption.monospaced())
                                .foregroundStyle(.secondary)
                        }
                        .font(.caption)

                        HStack(alignment: .top, spacing: 14) {
                            if ui.editorLangMode == "mm" || ui.editorLangMode == "split" {
                                VStack(alignment: .leading, spacing: 6) {
                                    Text("🇲🇲 BURMESE MANUSCRIPT").font(.caption2.bold()).foregroundStyle(.secondary)
                                    TextEditor(text: $appState.draftBodyMm)
                                        .font(.system(size: 16))
                                        .lineSpacing(6)
                                        .frame(minHeight: 480)
                                        .padding(10)
                                        .background(Color(nsColor: .textBackgroundColor), in: RoundedRectangle(cornerRadius: 12))
                                        .overlay(RoundedRectangle(cornerRadius: 12).stroke(.quaternary))
                                }
                            }
                            if ui.editorLangMode == "en" || ui.editorLangMode == "split" {
                                VStack(alignment: .leading, spacing: 6) {
                                    Text("🇬🇧 ENGLISH VERSION").font(.caption2.bold()).foregroundStyle(.secondary)
                                    TextEditor(text: $appState.draftBodyEn)
                                        .font(.system(size: 15))
                                        .lineSpacing(5)
                                        .frame(minHeight: 480)
                                        .padding(10)
                                        .background(Color(nsColor: .textBackgroundColor), in: RoundedRectangle(cornerRadius: 12))
                                        .overlay(RoundedRectangle(cornerRadius: 12).stroke(.quaternary))
                                }
                            }
                        }
                    }
                    .padding(18)
                }
            }
            .frame(minWidth: 520)

            // Right: Native Metadata, Cover & Audio Inspector
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    GroupBox("Metadata & Category") {
                        VStack(alignment: .leading, spacing: 8) {
                            TextField("URL Slug (e.g. feminist-essay)", text: $appState.draftSlug)
                                .textFieldStyle(.roundedBorder)
                            TextField("Category (MM)", text: $appState.draftCategoryMm)
                                .textFieldStyle(.roundedBorder)
                            TextField("Category (EN)", text: $appState.draftCategoryEn)
                                .textFieldStyle(.roundedBorder)
                            TextField("Tags (comma separated)", text: $appState.draftTags)
                                .textFieldStyle(.roundedBorder)
                            Text("Excerpt / Abstract (MM)").font(.caption).foregroundStyle(.secondary)
                            TextEditor(text: $appState.draftExcerptMm)
                                .frame(height: 75)
                                .overlay(RoundedRectangle(cornerRadius: 6).stroke(.quaternary))
                        }
                    }

                    GroupBox("Cover Image (Canva Studio)") {
                        VStack(alignment: .leading, spacing: 8) {
                            TextField("Cover URL (/media/images/...)", text: $appState.draftCoverUrl)
                                .textFieldStyle(.roundedBorder)
                            HStack {
                                Button("Open Cover Studio 🎨") {
                                    appState.selectedSection = .design
                                }
                                .buttonStyle(.borderedProminent)
                                if !appState.draftCoverUrl.isEmpty {
                                    Text("✓ Attached").font(.caption).foregroundStyle(.green)
                                }
                            }
                        }
                    }

                    GroupBox("Audio Track (Nara Shoon)") {
                        VStack(alignment: .leading, spacing: 8) {
                            TextField("Audio URL (/media/audio/...)", text: $appState.draftAudioUrl)
                                .textFieldStyle(.roundedBorder)
                            Button("Generate ရွှန်း (Shoon) Audio 🎙️") {
                                appState.selectedSection = .speech
                            }
                            .buttonStyle(.bordered)
                        }
                    }
                }
                .padding(14)
            }
            .frame(minWidth: 250, idealWidth: 290, maxWidth: 340)
        }
    }

    private var wordCount: Int {
        let joined = appState.draftBodyMm + " " + appState.draftBodyEn
        return joined.split { $0.isWhitespace || $0.isNewline }.count
    }

    private func insertSnippet(_ snippet: String) {
        if ui.editorLangMode == "en" {
            appState.draftBodyEn += snippet
        } else {
            appState.draftBodyMm += snippet
        }
    }

    private func importDocumentFile() {
        let panel = NSOpenPanel()
        panel.title = "Import Manuscript (.docx, .md, .txt, .html)"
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
                let text = attr.string
                let lines = text.components(separatedBy: .newlines).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
                if appState.draftTitleMm.isEmpty, let first = lines.first {
                    appState.draftTitleMm = String(first.prefix(140))
                }
                appState.draftBodyMm = lines.map { "<p>\($0)</p>" }.joined(separator: "\n")
                appState.showToast("DOCX Imported Natively via AppKit ✓")
                return
            }
        }
        if let raw = try? String(contentsOf: url, encoding: .utf8) {
            appState.draftBodyMm = raw
            if appState.draftTitleMm.isEmpty {
                appState.draftTitleMm = url.deletingPathExtension().lastPathComponent
            }
            appState.showToast("Imported \(url.lastPathComponent) ✓")
        }
    }
}
