import SwiftUI
import AppKit

final class LibraryFilterModel: ObservableObject {
    @Published var selectedKind: LibraryKind = .articles
    @Published var searchText = ""
    @Published var previewItem: ContentItem? = nil
    @Published var showPreview: Bool = false
    @Published var previewLang: String = "mm"
}

struct ArticleReaderPreviewSheet: View {
    @EnvironmentObject var appState: AppState
    let item: ContentItem
    let kind: LibraryKind
    @ObservedObject var ui: LibraryFilterModel
    @StateObject private var audioVM = RemoteAudioPlayerModel()

    private var cleanMmBody: String {
        appState.speechEngine.stripMarkup(item.content_mm ?? "")
    }

    private var cleanEnBody: String {
        appState.speechEngine.stripMarkup(item.content_en ?? "")
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(item.displayTitle).font(.headline).lineLimit(1)
                    HStack(spacing: 8) {
                        Text(item.normalizedStatus.uppercased())
                            .font(.caption2.bold())
                            .padding(.horizontal, 7).padding(.vertical, 2)
                            .background(StudioTheme.rosePrimary.opacity(0.14), in: Capsule())
                        Text(item.displayCategory).font(.caption).foregroundStyle(.secondary)
                        if let d = item.date, !d.isEmpty { Text("· \(d)").font(.caption).foregroundStyle(.secondary) }
                    }
                }
                Spacer()
                Picker("Lang", selection: $ui.previewLang) {
                    Text("🇲🇲 Burmese").tag("mm")
                    Text("🇬🇧 English").tag("en")
                    Text("⇄ Both").tag("both")
                }
                .pickerStyle(.segmented)
                .frame(width: 240)

                Button("Close") {
                    audioVM.stop()
                    ui.showPreview = false
                }
                .buttonStyle(RibbonChipStyle())
            }
            .padding(14)
            .background(.ultraThinMaterial)

            Divider()

            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let cov = item.cover_image ?? item.image, !cov.isEmpty, let url = resolvePublicAssetURL(cov) {
                        AsyncImage(url: url) { phase in
                            if case .success(let img) = phase {
                                img.resizable()
                                    .aspectRatio(contentMode: .fill)
                                    .frame(maxWidth: .infinity, maxHeight: 240)
                                    .clipShape(RoundedRectangle(cornerRadius: 16))
                            }
                        }
                    }

                    if let aUrl = item.audio_url, !aUrl.isEmpty {
                        HStack(spacing: 12) {
                            Button { audioVM.togglePlay() } label: {
                                Image(systemName: audioVM.isPlaying ? "pause.circle.fill" : "play.circle.fill")
                                    .font(.title)
                                    .foregroundStyle(StudioTheme.rosePrimary)
                            }
                            .buttonStyle(.plain)
                            VStack(alignment: .leading, spacing: 2) {
                                Text("🎧 Attached Narration Audio").font(.caption.bold())
                                ProgressView(value: audioVM.progress, total: 1.0).tint(StudioTheme.rosePrimary)
                            }
                            Text("\(Int(audioVM.currentTime))s / \(Int(audioVM.duration))s")
                                .font(.caption2.monospaced())
                                .foregroundStyle(.secondary)
                        }
                        .padding(12)
                        .roseGlassCard(cornerRadius: 12)
                        .onAppear { audioVM.load(urlString: aUrl) }
                        .onDisappear { audioVM.stop() }
                    }

                    Text(item.displayTitle).font(.system(size: 24, weight: .bold, design: .serif))
                    if let enTitle = item.title_en, !enTitle.isEmpty, ui.previewLang != "mm" {
                        Text(enTitle).font(.system(size: 18, weight: .semibold, design: .serif)).foregroundStyle(.secondary)
                    }

                    if ui.previewLang == "mm" || ui.previewLang == "both" {
                        if let ex = item.excerpt_mm, !ex.isEmpty {
                            Text(ex).font(.callout.italic()).padding(12).frame(maxWidth: .infinity, alignment: .leading).roseGlassCard(cornerRadius: 12)
                        }
                        Text(cleanMmBody.isEmpty ? "(No Burmese manuscript body yet)" : cleanMmBody)
                            .font(.system(size: 15))
                            .lineSpacing(6)
                            .textSelection(.enabled)
                    }

                    if ui.previewLang == "en" || ui.previewLang == "both" {
                        if ui.previewLang == "both" { Divider() }
                        Text(cleanEnBody.isEmpty ? "(No English translation yet)" : cleanEnBody)
                            .font(.system(size: 15, design: .serif))
                            .lineSpacing(6)
                            .textSelection(.enabled)
                    }

                    if let meth = item.methodology_mm, !meth.isEmpty {
                        GroupBox("🔬 Research Methodology") {
                            Text(meth).font(.callout).frame(maxWidth: .infinity, alignment: .leading).padding(4)
                        }
                    }

                    if let refs = item.references, !refs.isEmpty {
                        GroupBox("📚 References (\(refs.count))") {
                            VStack(alignment: .leading, spacing: 6) {
                                ForEach(Array(refs.enumerated()), id: \.offset) { idx, r in
                                    Text("[\(idx + 1)] \(r)").font(.caption)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(4)
                        }
                    }
                }
                .padding(22)
            }

            Divider()

            HStack {
                Button("Open in MS Word") {
                    audioVM.stop()
                    ui.showPreview = false
                    appState.loadItem(item, kind: kind)
                }
                .buttonStyle(.borderedProminent)
                .tint(StudioTheme.rosePrimary)

                Button("Generate Speech 🎙️") {
                    audioVM.stop()
                    ui.showPreview = false
                    appState.loadItem(item, kind: kind)
                    appState.selectedSection = .speech
                }
                .buttonStyle(RibbonChipStyle())

                Button("Design Cover 🎨") {
                    audioVM.stop()
                    ui.showPreview = false
                    appState.loadItem(item, kind: kind)
                    appState.selectedSection = .design
                }
                .buttonStyle(RibbonChipStyle())
                Spacer()
            }
            .padding(12)
            .background(.ultraThinMaterial)
        }
        .frame(width: 820, height: 640)
    }
}

struct LibraryBrowserView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var ui = LibraryFilterModel()

    private var currentItems: [ContentItem] {
        let raw: [ContentItem] = {
            switch ui.selectedKind {
            case .articles: return appState.articles
            case .posts: return appState.posts
            case .publications: return appState.publications
            }
        }()
        let q = ui.searchText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !q.isEmpty else { return raw }
        return raw.filter {
            $0.displayTitle.lowercased().contains(q)
            || ($0.title_en ?? "").lowercased().contains(q)
            || ($0.displayCategory).lowercased().contains(q)
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                Picker("Collection", selection: $ui.selectedKind) {
                    ForEach(LibraryKind.allCases) { k in
                        Text("\(k.label) (\(countFor(k)))").tag(k)
                    }
                }
                .pickerStyle(.segmented)
                .frame(maxWidth: 420)

                TextField("Search manuscripts...", text: $ui.searchText)
                    .textFieldStyle(.roundedBorder)
                    .frame(maxWidth: 260)

                Spacer()

                Button {
                    Task { await appState.refreshLibrary() }
                } label: {
                    Label("Refresh", systemImage: "arrow.clockwise")
                }
                .disabled(appState.isLoadingLibrary)
            }
            .padding(14)
            .background(.bar)

            Divider()

            if currentItems.isEmpty {
                VStack(spacing: 10) {
                    Image(systemName: "books.vertical")
                        .font(.system(size: 38))
                        .foregroundStyle(StudioTheme.rosePrimary.opacity(0.6))
                    Text(appState.isAuthenticated && !appState.authMethod.contains("Offline") ? "No matching items in \(ui.selectedKind.label)." : "Sign in to load articles & posts from htet.uk.")
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(StudioTheme.windowBackdrop)
            } else {
                List(currentItems) { item in
                    HStack(spacing: 12) {
                        if let cov = item.cover_image ?? item.image, !cov.isEmpty, let url = resolvePublicAssetURL(cov) {
                            AsyncImage(url: url) { phase in
                                if case .success(let img) = phase {
                                    img.resizable().aspectRatio(contentMode: .fill)
                                        .frame(width: 56, height: 36)
                                        .clipShape(RoundedRectangle(cornerRadius: 7))
                                } else {
                                    RoundedRectangle(cornerRadius: 7).fill(StudioTheme.rosePrimary.opacity(0.10))
                                        .frame(width: 56, height: 36)
                                }
                            }
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text(item.displayTitle)
                                .font(.headline)
                            HStack(spacing: 8) {
                                Text(item.normalizedStatus.uppercased())
                                    .font(.caption2.bold())
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 2)
                                    .background(item.normalizedStatus == "published" ? Color.green.opacity(0.18) : StudioTheme.rosePrimary.opacity(0.14), in: Capsule())
                                Text(item.displayCategory)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                if let a = item.audio_url, !a.isEmpty {
                                    Text("🎧 Audio").font(.caption2.bold()).foregroundStyle(StudioTheme.roseDeep)
                                }
                                if let d = item.date, !d.isEmpty {
                                    Text("· \(d)").font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                        Spacer()
                        Button("👁 Preview") {
                            ui.previewItem = item
                            ui.showPreview = true
                        }
                        .buttonStyle(RibbonChipStyle())

                        Button("Design Cover 🎨") {
                            appState.loadItem(item, kind: ui.selectedKind)
                            appState.selectedSection = .design
                        }
                        .buttonStyle(RibbonChipStyle())

                        Button("Open in Word") {
                            appState.loadItem(item, kind: ui.selectedKind)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(StudioTheme.rosePrimary)
                    }
                    .padding(.vertical, 4)
                }
            }
        }
        .sheet(isPresented: $ui.showPreview) {
            if let it = ui.previewItem {
                ArticleReaderPreviewSheet(item: it, kind: ui.selectedKind, ui: ui)
                    .environmentObject(appState)
            }
        }
    }

    private func countFor(_ k: LibraryKind) -> Int {
        switch k {
        case .articles: return appState.articles.count
        case .posts: return appState.posts.count
        case .publications: return appState.publications.count
        }
    }
}
