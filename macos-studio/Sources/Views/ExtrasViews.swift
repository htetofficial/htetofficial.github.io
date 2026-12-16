import SwiftUI
import AppKit
import UniformTypeIdentifiers

// MARK: - 1. Native Media Gallery (R2 CDN + Filter + 1-Click Direct Upload)
final class MediaGalleryState: ObservableObject {
    @Published var filterKind: String = "all"
    @Published var searchText: String = ""
    @Published var uploading = false
}

struct MediaGalleryView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var ui = MediaGalleryState()

    private var filteredItems: [MediaRecord] {
        appState.mediaItems.filter { item in
            let matchesKind = ui.filterKind == "all" || (item.media_kind ?? "").lowercased() == ui.filterKind
            let q = ui.searchText.trimmingCharacters(in: .whitespaces).lowercased()
            let matchesQuery = q.isEmpty || (item.filename ?? "").lowercased().contains(q) || item.url.lowercased().contains(q)
            return matchesKind && matchesQuery
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Cloudflare R2 Media Library")
                        .font(.title2.bold())
                    Text("\(appState.mediaItems.count) Uploaded Assets · Images, Audio, PDFs")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                Picker("Filter", selection: $ui.filterKind) {
                    Text("All").tag("all")
                    Text("Images").tag("image")
                    Text("Audio").tag("audio")
                    Text("Documents").tag("document")
                }
                .pickerStyle(.segmented)
                .frame(width: 270)

                TextField("Search media...", text: $ui.searchText)
                    .textFieldStyle(.roundedBorder)
                    .frame(width: 175)

                Button {
                    uploadNewMediaFile()
                } label: {
                    Label(ui.uploading ? "Uploading..." : "Upload to R2", systemImage: "icloud.and.arrow.up.fill")
                }
                .buttonStyle(.borderedProminent)
                .tint(StudioTheme.rosePrimary)
                .disabled(ui.uploading)

                Button {
                    Task { await appState.refreshMedia() }
                } label: {
                    Image(systemName: "arrow.clockwise")
                }
                .buttonStyle(RibbonChipStyle())
            }
            .padding(14)
            .background(.ultraThinMaterial)

            Divider()

            ZStack {
                StudioTheme.windowBackdrop.ignoresSafeArea()

                if filteredItems.isEmpty {
                    VStack(spacing: 12) {
                        Image(systemName: "photo.on.rectangle.angled").font(.system(size: 42)).foregroundStyle(StudioTheme.rosePrimary.opacity(0.6))
                        Text("No matching R2 media assets.")
                            .foregroundStyle(.secondary)
                    }
                } else {
                    ScrollView {
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 205), spacing: 14)], spacing: 14) {
                            ForEach(filteredItems, id: \.stableId) { item in
                                VStack(alignment: .leading, spacing: 8) {
                                    HStack {
                                        Image(systemName: (item.media_kind ?? "") == "audio" ? "waveform" : ((item.media_kind ?? "") == "image" ? "photo.fill" : "doc.fill"))
                                            .foregroundStyle(StudioTheme.rosePrimary)
                                        Text((item.media_kind ?? "file").uppercased())
                                            .font(.caption2.bold())
                                            .foregroundStyle(.secondary)
                                        Spacer()
                                    }
                                    Text(item.filename ?? item.url)
                                        .font(.caption.bold())
                                        .lineLimit(2)
                                    Text(item.url)
                                        .font(.caption2.monospaced())
                                        .foregroundStyle(.secondary)
                                        .lineLimit(1)

                                    HStack(spacing: 6) {
                                        if (item.media_kind ?? "image") == "image" {
                                            Button("Set Cover") {
                                                appState.draftCoverUrl = item.url
                                                appState.selectedSection = .compose
                                                appState.showToast("Set Cover URL ✓")
                                            }
                                            .buttonStyle(RibbonChipStyle(active: true))
                                        } else if (item.media_kind ?? "") == "audio" {
                                            Button("Set Audio") {
                                                appState.draftAudioUrl = item.url
                                                appState.selectedSection = .compose
                                                appState.showToast("Attached Audio Track ✓")
                                            }
                                            .buttonStyle(RibbonChipStyle(active: true))
                                        }
                                        Button("Copy URL") {
                                            NSPasteboard.general.clearContents()
                                            NSPasteboard.general.setString(item.url, forType: .string)
                                            appState.showToast("Copied URL ✓")
                                        }
                                        .buttonStyle(RibbonChipStyle())
                                    }
                                }
                                .padding(12)
                                .roseGlassCard(cornerRadius: 16)
                            }
                        }
                        .padding(18)
                    }
                }
            }
        }
    }

    private func uploadNewMediaFile() {
        guard appState.isAuthenticated && !appState.authMethod.contains("Offline") else {
            appState.showToast("Sign in to upload media to Cloudflare R2")
            return
        }
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.image, .audio, .pdf, .plainText]
        guard panel.runModal() == .OK, let url = panel.url, let data = try? Data(contentsOf: url) else { return }
        let ext = url.pathExtension.lowercased()
        let kind = ["png", "jpg", "jpeg", "webp", "svg"].contains(ext) ? "image" : (["mp3", "wav", "m4a"].contains(ext) ? "audio" : "document")
        let mime = kind == "image" ? "image/\(ext == "jpg" ? "jpeg" : ext)" : (kind == "audio" ? "audio/\(ext == "mp3" ? "mpeg" : ext)" : "application/pdf")

        Task {
            ui.uploading = true
            defer { ui.uploading = false }
            do {
                _ = try await StudioAPIClient.shared.uploadFileToR2(data: data, filename: url.lastPathComponent, mimeType: mime, kind: kind)
                await appState.refreshMedia()
                appState.showToast("Uploaded \(url.lastPathComponent) to R2 ✓")
            } catch {
                appState.showToast("Upload failed: \(error.localizedDescription)")
            }
        }
    }
}

// MARK: - 2. Native Local AI Writing Copilot (Connects directly to Mac Ollama 127.0.0.1:11434!)
@MainActor
final class AICopilotState: ObservableObject {
    @Published var promptTask: String = "abstract_seo"
    @Published var modelName: String = "qwen3.5:9b"
    @Published var customQuestion: String = ""
    @Published var outputText: String = ""
    @Published var running = false
    @Published var availableModels: [String] = []

    func discoverModels() async {
        guard let url = URL(string: "http://127.0.0.1:11434/api/tags") else { return }
        do {
            let (data, _) = try await URLSession.shared.data(from: url)
            if let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any],
               let models = obj["models"] as? [[String: Any]] {
                let names = models.compactMap { $0["name"] as? String }
                availableModels = names
                if let first = names.first { modelName = first }
            }
        } catch {}
    }

    func runCopilot(title: String, bodyHtml: String) async {
        running = true
        defer { running = false }
        let plain = bodyHtml.replacingOccurrences(of: "<[^>]+>", with: " ", options: .regularExpression)
        let sample = String(plain.prefix(3500))

        let sysPrompt: String
        switch promptTask {
        case "abstract_seo":
            sysPrompt = "Write a concise academic Burmese abstract (2-3 sentences), an English title, a URL slug, and 6 comma-separated tags for this essay."
        case "polish_en":
            sysPrompt = "Review grammar, academic clarity, and tone. Suggest concrete refinements cleanly."
        case "translate_en":
            sysPrompt = "Translate cleanly into fluent academic English preserving feminist political philosophy terminology."
        default:
            sysPrompt = customQuestion.isEmpty ? "Analyze structure, strength of argument, and suggest improvements." : customQuestion
        }

        let payload: [String: Any] = [
            "model": modelName,
            "stream": false,
            "prompt": "Task: \(sysPrompt)\nTitle: \(title)\nManuscript:\n\(sample)"
        ]

        guard let url = URL(string: "http://127.0.0.1:11434/api/generate") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: payload)
        req.timeoutInterval = 90

        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            if let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any],
               let resp = obj["response"] as? String {
                outputText = resp.trimmingCharacters(in: .whitespacesAndNewlines)
            } else {
                outputText = "Ollama returned unexpected response."
            }
        } catch {
            outputText = "⚠️ Local Ollama (127.0.0.1:11434) မဖွင့်ရသေးပါ — Terminal သို့မဟုတ် Start-Htet-Local.command ဖြင့် Ollama ဖွင့်ပြီး ထပ်မံစမ်းသပ်ပါ။\n\nError: \(error.localizedDescription)"
        }
    }
}

struct AICopilotView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var vm = AICopilotState()

    var body: some View {
        ZStack {
            StudioTheme.windowBackdrop.ignoresSafeArea()
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 12) {
                        Image(systemName: "sparkles").font(.system(size: 34)).foregroundStyle(StudioTheme.rosePrimary)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("AI Editorial Copilot (MacBook Ollama Local AI)").font(.title2.bold())
                            Text("Internet မလိုဘဲ MacBook ပေါ်ရှိ Ollama Local AI Model များဖြင့် Abstract, SEO, Translation & Grammar စစ်ဆေးပါ")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Button("Detect Models") {
                            Task { await vm.discoverModels() }
                        }
                        .buttonStyle(RibbonChipStyle())
                    }
                    .padding(16)
                    .roseGlassCard()

                    VStack(alignment: .leading, spacing: 10) {
                        Text("Task & Local Model").font(.headline)
                        Picker("Task", selection: $vm.promptTask) {
                            Text("✨ Generate Abstract, EN Title, Slug & Tags").tag("abstract_seo")
                            Text("🎓 Academic Writing & Grammar Check").tag("polish_en")
                            Text("🌐 Translate Essay to English").tag("translate_en")
                            Text("💬 Custom Editorial Prompt").tag("custom")
                        }
                        if vm.promptTask == "custom" {
                            TextField("Ask AI anything about your essay...", text: $vm.customQuestion)
                                .textFieldStyle(.roundedBorder)
                        }
                        HStack {
                            if vm.availableModels.isEmpty {
                                TextField("Ollama Model (e.g. qwen3.5:9b, gemma4)", text: $vm.modelName)
                                    .textFieldStyle(.roundedBorder)
                            } else {
                                Picker("Model", selection: $vm.modelName) {
                                    ForEach(vm.availableModels, id: \.self) { m in Text(m).tag(m) }
                                }
                            }
                            Button {
                                Task { await vm.runCopilot(title: appState.draftTitleMm, bodyHtml: appState.draftBodyMm) }
                            } label: {
                                Label(vm.running ? "Thinking..." : "Run AI Analysis", systemImage: "sparkles")
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(StudioTheme.rosePrimary)
                            .disabled(vm.running)
                        }
                    }
                    .padding(16)
                    .roseGlassCard()

                    if !vm.outputText.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("AI Result").font(.headline)
                            TextEditor(text: $vm.outputText)
                                .font(.body)
                                .frame(minHeight: 260)
                                .padding(8)
                                .background(Color(nsColor: .textBackgroundColor), in: RoundedRectangle(cornerRadius: 10))
                            HStack {
                                Button("Insert as Excerpt / Abstract") {
                                    appState.draftExcerptMm = String(vm.outputText.prefix(400))
                                    appState.selectedSection = .compose
                                    appState.showToast("Updated Excerpt in MS Word Compose ✓")
                                }
                                .buttonStyle(RibbonChipStyle(active: true))
                                Button("Copy Result") {
                                    NSPasteboard.general.clearContents()
                                    NSPasteboard.general.setString(vm.outputText, forType: .string)
                                    appState.showToast("Copied AI Output ✓")
                                }
                                .buttonStyle(RibbonChipStyle())
                            }
                        }
                        .padding(16)
                        .roseGlassCard()
                    }
                }
                .padding(22)
            }
        }
        .task { await vm.discoverModels() }
    }
}

// MARK: - 3. Live Visitor Analytics, Publishing Calendar & Country Feed
@MainActor
final class LiveAnalyticsModel: ObservableObject {
    @Published var totalViews: Int = 0
    @Published var totalArticles: Int = 0
    @Published var visitorCountries: [(String, Int)] = []
    @Published var loaded = false

    func refresh() async {
        do {
            let vData = try await StudioAPIClient.shared.rawRequest("/api/admin/visitors?limit=40")
            if let obj = try JSONSerialization.jsonObject(with: vData) as? [String: Any],
               let rows = obj["visitors"] as? [[String: Any]] {
                totalViews = (obj["total"] as? Int) ?? rows.count
                var counts: [String: Int] = [:]
                for r in rows {
                    let c = (r["country"] as? String) ?? "Unknown"
                    counts[c, default: 0] += 1
                }
                visitorCountries = counts.sorted { $0.value > $1.value }.map { ($0.key, $0.value) }
            }
            loaded = true
        } catch {}
    }
}

struct AnalyticsCalendarView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var vm = LiveAnalyticsModel()

    var body: some View {
        ZStack {
            StudioTheme.windowBackdrop.ignoresSafeArea()
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HStack {
                        VStack(alignment: .leading) {
                            Text("Publishing Overview, Traffic & Calendar")
                                .font(.title2.bold())
                            Text("Live Cloud Stats + Editorial Timeline")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Button {
                            Task {
                                await appState.refreshLibrary()
                                await vm.refresh()
                            }
                        } label: {
                            Label("Sync Stats", systemImage: "arrow.clockwise")
                        }
                        .buttonStyle(RibbonChipStyle())
                    }

                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 14) {
                        StatCard(title: "Cloud Drafts & Essays", value: "\(appState.articles.count + appState.posts.count + appState.publications.count)", icon: "doc.richtext.fill")
                        StatCard(title: "Recent Visitor Hits", value: "\(vm.totalViews)", icon: "globe.asia.australia.fill")
                        StatCard(title: "R2 Media Files", value: "\(appState.mediaItems.count)", icon: "photo.stack.fill")
                        StatCard(title: "Security Events", value: "\(appState.securityAlerts.count)", icon: "shield.checkered")
                    }

                    if !vm.visitorCountries.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Recent Readers by Country").font(.headline)
                            ForEach(vm.visitorCountries.prefix(8), id: \.0) { pair in
                                HStack {
                                    Text(pair.0).font(.subheadline.bold()).frame(width: 90, alignment: .leading)
                                    GeometryReader { g in
                                        let maxV = max(1, vm.visitorCountries.first?.1 ?? 1)
                                        RoundedRectangle(cornerRadius: 6)
                                            .fill(StudioTheme.heroGradient)
                                            .frame(width: max(18, g.size.width * CGFloat(pair.1) / CGFloat(maxV)), height: 14)
                                    }
                                    .frame(height: 16)
                                    Text("\(pair.1)").font(.caption.monospaced().bold())
                                }
                            }
                        }
                        .padding(16)
                        .roseGlassCard(cornerRadius: 18)
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        Text("Recent Editorial Calendar").font(.headline)
                        let all = (appState.articles + appState.posts + appState.publications)
                            .sorted { ($0.date ?? "") > ($1.date ?? "") }
                        if all.isEmpty {
                            Text("Sign in to inspect your editorial schedule and timeline.")
                                .foregroundStyle(.secondary).padding(.vertical, 8)
                        } else {
                            ForEach(all.prefix(16)) { it in
                                HStack {
                                    Text(it.date ?? "Undated")
                                        .font(.caption.monospaced())
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 3)
                                        .background(StudioTheme.rosePrimary.opacity(0.14), in: Capsule())
                                    Text(it.displayTitle).font(.subheadline.weight(.medium)).lineLimit(1)
                                    Spacer()
                                    Text(it.normalizedStatus.uppercased())
                                        .font(.caption2.bold())
                                        .foregroundStyle(it.normalizedStatus == "published" ? .green : .orange)
                                }
                                .padding(.vertical, 3)
                            }
                        }
                    }
                    .padding(16)
                    .roseGlassCard(cornerRadius: 18)
                }
                .padding(22)
            }
        }
        .task { await vm.refresh() }
    }
}

private struct StatCard: View {
    var title: String
    var value: String
    var icon: String

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Image(systemName: icon).foregroundStyle(StudioTheme.rosePrimary).font(.title3)
            Text(value).font(.system(size: 28, weight: .bold, design: .rounded))
            Text(title).font(.caption).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .roseGlassCard(cornerRadius: 16)
    }
}
