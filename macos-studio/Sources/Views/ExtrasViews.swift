import SwiftUI
import AppKit

// MARK: - 1. Native Media Gallery (R2 CDN)
struct MediaGalleryView: View {
    @EnvironmentObject var appState: AppState

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Cloudflare R2 Media Library")
                        .font(.title2.bold())
                    Text("\(appState.mediaItems.count) Uploaded Assets · Click any image to attach as Cover")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                Button {
                    Task { await appState.refreshMedia() }
                } label: {
                    Label("Refresh", systemImage: "arrow.clockwise")
                }
                .buttonStyle(RibbonChipStyle())
            }
            .padding(16)
            .background(.bar)
            Divider()

            if appState.mediaItems.isEmpty {
                VStack(spacing: 12) {
                    Image(systemName: "photo.on.rectangle.angled").font(.system(size: 42)).foregroundStyle(StudioTheme.rosePrimary.opacity(0.6))
                    Text("Sign in cleanly or upload from Canva Cover Studio to see R2 media here.")
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(StudioTheme.windowBackdrop)
            } else {
                ScrollView {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 190), spacing: 14)], spacing: 14) {
                        ForEach(appState.mediaItems, id: \.stableId) { item in
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Image(systemName: (item.media_kind ?? "") == "audio" ? "waveform" : "photo.fill")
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
                                    Button("Copy") {
                                        NSPasteboard.general.clearContents()
                                        NSPasteboard.general.setString(item.url, forType: .string)
                                        appState.showToast("Copied URL ✓")
                                    }
                                    .buttonStyle(RibbonChipStyle())
                                }
                            }
                            .padding(12)
                            .roseGlassCard(cornerRadius: 14)
                        }
                    }
                    .padding(18)
                }
                .background(StudioTheme.windowBackdrop)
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

                GroupBox("Task & Local Model") {
                    VStack(alignment: .leading, spacing: 10) {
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
                    .padding(6)
                }

                if !vm.outputText.isEmpty {
                    GroupBox("AI Result") {
                        VStack(alignment: .leading, spacing: 10) {
                            TextEditor(text: $vm.outputText)
                                .font(.body)
                                .frame(minHeight: 260)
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
                        .padding(6)
                    }
                }
            }
            .padding(22)
        }
        .background(StudioTheme.windowBackdrop)
        .task { await vm.discoverModels() }
    }
}

// MARK: - 3. Native Analytics & Publishing Calendar
struct AnalyticsCalendarView: View {
    @EnvironmentObject var appState: AppState

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Publishing Overview & Content Stats")
                    .font(.title2.bold())

                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 14) {
                    StatCard(title: "Articles", value: "\(appState.articles.count)", icon: "doc.richtext.fill")
                    StatCard(title: "Journal Posts", value: "\(appState.posts.count)", icon: "text.bubble.fill")
                    StatCard(title: "Publications", value: "\(appState.publications.count)", icon: "book.closed.fill")
                    StatCard(title: "Security Events", value: "\(appState.securityAlerts.count)", icon: "shield.checkered")
                }

                GroupBox("Recent Editorial Calendar") {
                    let all = (appState.articles + appState.posts + appState.publications)
                        .sorted { ($0.date ?? "") > ($1.date ?? "") }
                    if all.isEmpty {
                        Text("Sign in to inspect your editorial schedule and timeline.")
                            .foregroundStyle(.secondary).padding()
                    } else {
                        VStack(spacing: 8) {
                            ForEach(all.prefix(16)) { it in
                                HStack {
                                    Text(it.date ?? "Undated")
                                        .font(.caption.monospaced())
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 3)
                                        .background(StudioTheme.rosePrimary.opacity(0.12), in: Capsule())
                                    Text(it.displayTitle).font(.subheadline.weight(.medium)).lineLimit(1)
                                    Spacer()
                                    Text(it.normalizedStatus.uppercased())
                                        .font(.caption2.bold())
                                        .foregroundStyle(it.normalizedStatus == "published" ? .green : .orange)
                                }
                                .padding(.vertical, 3)
                            }
                        }
                        .padding(6)
                    }
                }
            }
            .padding(22)
        }
        .background(StudioTheme.windowBackdrop)
    }
}

private struct StatCard: View {
    var title: String
    var value: String
    var icon: String

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Image(systemName: icon).foregroundStyle(StudioTheme.rosePrimary)
                Spacer()
            }
            Text(value).font(.system(size: 28, weight: .bold, design: .rounded))
            Text(title).font(.caption).foregroundStyle(.secondary)
        }
        .padding(14)
        .roseGlassCard(cornerRadius: 16)
    }
}
