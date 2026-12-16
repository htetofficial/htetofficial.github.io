import SwiftUI
import AppKit
import UniformTypeIdentifiers

final class SpeechViewState: ObservableObject {
    @Published var scriptText: String = ""
    @Published var uploadingAudio = false
    @Published var showPauseTuning = false
    @Published var showAppleFavoritesOnly = false
}

struct SpeechStudioView: View {
    @EnvironmentObject var appState: AppState
    @ObservedObject var engine: NaraSpeechEngine
    @StateObject private var ui = SpeechViewState()

    private var profile: ScriptLanguageProfile {
        engine.analyzeScript(ui.scriptText)
    }

    private var displayedAppleVoices: [AppleVoiceOption] {
        let base = engine.filteredAppleVoices
        if ui.showAppleFavoritesOnly {
            let favs = base.filter { engine.favoriteVoiceKeys.contains($0.id) }
            if !favs.isEmpty { return favs }
        }
        return base
    }

    var body: some View {
        ZStack {
            StudioTheme.windowBackdrop.ignoresSafeArea()

            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    // 1. Liquid-Glass Header Hero + Auto Language Detector
                    HStack(spacing: 14) {
                        ZStack {
                            Circle()
                                .fill(StudioTheme.heroGradient)
                                .frame(width: 50, height: 50)
                                .shadow(color: StudioTheme.rosePrimary.opacity(0.32), radius: 12, y: 4)
                            Image(systemName: "waveform.and.mic")
                                .font(.system(size: 22, weight: .bold))
                                .foregroundStyle(.white)
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Nara Shoon & Apple Multilingual Speech Studio")
                                .font(.title2.bold())
                            HStack(spacing: 8) {
                                Text(engine.isBuiltInBundled(.shoon)
                                     ? "✓ Built-in ရွှန်း (Shoon ONNX)"
                                     : (engine.isVoiceInstalled(.shoon) ? "✓ Local Shoon Ready" : "⬇ Shoon 1-Click Install"))
                                    .font(.caption.bold())
                                    .foregroundStyle(engine.isVoiceInstalled(engine.selectedVoice) ? .green : .secondary)

                                Text("·")
                                    .foregroundStyle(.secondary)

                                Text("🍎 \(engine.appleVoices.count) Apple Voices (EN & World)")
                                    .font(.caption.bold())
                                    .foregroundStyle(StudioTheme.roseDeep)
                            }
                            Text(profile.summaryLabel)
                                .font(.caption2.bold())
                                .padding(.horizontal, 8)
                                .padding(.vertical, 3)
                                .background(StudioTheme.rosePrimary.opacity(0.12), in: Capsule())
                                .foregroundStyle(StudioTheme.roseDeep)
                        }
                        Spacer()

                        VStack(alignment: .trailing, spacing: 6) {
                            HStack(spacing: 6) {
                                Button("🇲🇲 Load MM") {
                                    loadFromCompose(lang: "mm")
                                }
                                .buttonStyle(RibbonChipStyle())

                                Button("🇬🇧 Load EN") {
                                    loadFromCompose(lang: "en")
                                }
                                .buttonStyle(RibbonChipStyle())

                                Button("✨ Bilingual") {
                                    loadFromCompose(lang: "both")
                                }
                                .buttonStyle(RibbonChipStyle(active: true))
                            }
                        }
                    }
                    .padding(16)
                    .roseGlassCard(cornerRadius: 18)

                    // 2. Engine Routing & Dual Voice Studio Card
                    VStack(alignment: .leading, spacing: 14) {
                        HStack {
                            Text("Speech Engine & Multilingual Voices").font(.headline)
                            Spacer()
                            Button {
                                engine.engineMode = profile.recommendedMode
                                engine.savePreferences()
                                appState.showToast("Auto-matched \(profile.recommendedMode.shortLabel) ✓")
                            } label: {
                                Label("Auto Select Engine", systemImage: "wand.and.stars")
                            }
                            .buttonStyle(RibbonChipStyle(active: engine.engineMode == profile.recommendedMode))
                        }

                        Picker("Engine Mode", selection: $engine.engineMode) {
                            ForEach(SpeechEngineMode.allCases) { m in
                                Text(m.rawValue).tag(m)
                            }
                        }
                        .pickerStyle(.segmented)

                        // Two Voice Columns: Burmese Nara + Apple Built-in (English & World Languages)
                        HStack(alignment: .top, spacing: 14) {
                            // Nara Burmese Voice Panel
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text("🇲🇲 Burmese Neural Voice (Nara Mini v1)").font(.subheadline.bold())
                                    Spacer()
                                    Button {
                                        engine.toggleFavorite("nara:\(engine.selectedVoice.rawValue)")
                                    } label: {
                                        Image(systemName: engine.favoriteVoiceKeys.contains("nara:\(engine.selectedVoice.rawValue)") ? "star.fill" : "star")
                                            .foregroundStyle(StudioTheme.rosePrimary)
                                    }
                                    .buttonStyle(.plain)
                                    .help("Favorite Burmese Voice")
                                }

                                Picker("Burmese Voice", selection: $engine.selectedVoice) {
                                    ForEach(NaraVoiceChoice.allCases) { v in
                                        Text(v.displayName).tag(v)
                                    }
                                }
                                .labelsHidden()

                                Text("မြန်မာစာ + ရောနှောအင်္ဂလိပ်စကားလုံးများအတွက် Apple Silicon Neural Engine")
                                    .font(.caption2).foregroundStyle(.secondary)
                            }
                            .padding(12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 14))
                            .overlay(RoundedRectangle(cornerRadius: 14).stroke(StudioTheme.petalBorder.opacity(0.6)))

                            // Apple Built-in English & World Voice Panel
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text("🍎 Apple Built-in (English & World)").font(.subheadline.bold())
                                    Spacer()
                                    Picker("Filter", selection: $engine.appleLanguageFilter) {
                                        Text("All").tag("All")
                                        Text("English").tag("English")
                                        Text("Asian").tag("Asian")
                                        Text("World").tag("World")
                                    }
                                    .labelsHidden()
                                    .frame(width: 100)

                                    Button {
                                        engine.toggleFavorite(engine.selectedAppleVoiceId)
                                    } label: {
                                        Image(systemName: engine.favoriteVoiceKeys.contains(engine.selectedAppleVoiceId) ? "star.fill" : "star")
                                            .foregroundStyle(StudioTheme.rosePrimary)
                                    }
                                    .buttonStyle(.plain)
                                }

                                HStack(spacing: 8) {
                                    Picker("Apple Voice", selection: $engine.selectedAppleVoiceId) {
                                        ForEach(displayedAppleVoices) { v in
                                            Text(v.displayLabel).tag(v.id)
                                        }
                                    }
                                    .labelsHidden()

                                    Button {
                                        if engine.isLivePreviewSpeaking {
                                            engine.stopLivePreview()
                                        } else {
                                            let sample = selectedAppleSamplePhrase()
                                            engine.speakLivePreview(text: sample, appleVoiceId: engine.selectedAppleVoiceId)
                                        }
                                    } label: {
                                        Label(engine.isLivePreviewSpeaking ? "Stop" : "Sample", systemImage: engine.isLivePreviewSpeaking ? "stop.fill" : "speaker.wave.2.fill")
                                    }
                                    .buttonStyle(RibbonChipStyle(active: engine.isLivePreviewSpeaking))
                                }

                                Toggle("Prevent English Sudden Speedup (Calibrated Rate Guard ✓)", isOn: $engine.englishSpeedStabilizer)
                                    .toggleStyle(.switch)
                                    .font(.caption)
                            }
                            .padding(12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 14))
                            .overlay(RoundedRectangle(cornerRadius: 14).stroke(StudioTheme.petalBorder.opacity(0.6)))
                        }
                    }
                    .padding(16)
                    .roseGlassCard(cornerRadius: 18)

                    // 3. Phrasing & Pause Engineering Card (အဖြတ်အတောက် နှင့် Speed)
                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            Text("Phrasing, Pauses (အဖြတ်အတောက်) & Speed").font(.headline)
                            Spacer()
                            Button(ui.showPauseTuning ? "Hide Fine Sliders" : "Tune Pauses ▾") {
                                withAnimation(.spring(response: 0.25)) { ui.showPauseTuning.toggle() }
                            }
                            .buttonStyle(RibbonChipStyle(active: ui.showPauseTuning))
                        }

                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(ProsodyPausePreset.allCases) { preset in
                                    Button(preset.rawValue) {
                                        engine.applyPreset(preset)
                                    }
                                    .buttonStyle(RibbonChipStyle(active: engine.selectedPreset == preset))
                                }
                            }
                        }

                        HStack(spacing: 14) {
                            Text(String(format: "Speed: %.2fx", engine.speedRate))
                                .font(.caption.monospaced().bold())
                                .frame(width: 92, alignment: .leading)
                            Slider(value: $engine.speedRate, in: 0.72...1.45, step: 0.02)
                            Toggle("Auto Clean HTML / Citations", isOn: $engine.autoCleanHtmlAndCitations)
                                .toggleStyle(.switch)
                                .font(.caption)
                            Toggle("Encode MP3", isOn: $engine.preferMp3)
                                .toggleStyle(.switch)
                                .font(.caption)
                        }

                        if ui.showPauseTuning {
                            Divider()
                            HStack(spacing: 16) {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(String(format: "Comma / Clause (၊ , ;): %.2fs", engine.commaPause)).font(.caption.monospaced())
                                    Slider(value: $engine.commaPause, in: 0.08...0.50, step: 0.02)
                                }
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(String(format: "Sentence (။ . ! ?): %.2fs", engine.sentencePause)).font(.caption.monospaced())
                                    Slider(value: $engine.sentencePause, in: 0.16...0.90, step: 0.02)
                                }
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(String(format: "Paragraph Break: %.2fs", engine.paragraphPause)).font(.caption.monospaced())
                                    Slider(value: $engine.paragraphPause, in: 0.30...1.30, step: 0.04)
                                }
                            }
                        }
                    }
                    .padding(16)
                    .roseGlassCard(cornerRadius: 18)

                    // 4. Script Editor with Auto Phrasing Polish
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text("Narration Script (Burmese, English & Multilingual)").font(.headline)
                            Spacer()
                            Button {
                                ui.scriptText = engine.autoPolishPauses(in: ui.scriptText)
                                appState.showToast("✨ Auto Polished Phrasing & Pauses (အဖြတ်အတောက်) ✓")
                            } label: {
                                Label("Auto Polish Pauses", systemImage: "sparkles")
                            }
                            .buttonStyle(RibbonChipStyle(active: true))

                            let words = ui.scriptText.split { $0.isWhitespace || $0.isNewline }.count
                            let estSec = max(1, Int(Double(max(1, words)) * 0.46 / engine.speedRate))
                            Text("\(words) words · ~\(estSec)s est.")
                                .font(.caption.monospaced())
                                .foregroundStyle(.secondary)
                        }

                        TextEditor(text: $ui.scriptText)
                            .font(.system(size: 15.5))
                            .lineSpacing(5)
                            .frame(minHeight: 190)
                            .padding(10)
                            .background(Color(nsColor: .textBackgroundColor), in: RoundedRectangle(cornerRadius: 12))
                            .overlay(RoundedRectangle(cornerRadius: 12).stroke(StudioTheme.petalBorder))
                            .onAppear {
                                if ui.scriptText.isEmpty {
                                    let raw = appState.draftBodyMm.isEmpty
                                        ? "မင်္ဂလာပါရှင်။ ကျွန်မကတော့ Htet Studio ရဲ့ ရွှန်း (Shoon) မြန်မာအသံ AI နှင့် Apple Multilingual Speech Studio ဖြစ်ပါတယ်။"
                                        : appState.draftBodyMm
                                    ui.scriptText = engine.stripMarkup(raw)
                                }
                            }
                    }
                    .padding(16)
                    .roseGlassCard(cornerRadius: 18)

                    // 5. Generate Action Row + Progress
                    HStack(spacing: 12) {
                        Button {
                            Task { await engine.synthesize(text: ui.scriptText) }
                        } label: {
                            Label(
                                engine.isSynthesizing ? "Synthesizing Speech..." : "Generate Speech Audio (\(engine.engineMode.shortLabel))",
                                systemImage: "waveform.badge.plus"
                            )
                            .font(.headline)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(StudioTheme.rosePrimary)
                        .disabled(engine.isSynthesizing || engine.isDownloadingModel)

                        if engine.engineMode != .appleBuiltIn && !engine.isVoiceInstalled(engine.selectedVoice) {
                            Button("Download \(engine.selectedVoice.rawValue) (181 MB)") {
                                Task { await engine.installVoiceModel(engine.selectedVoice) }
                            }
                            .buttonStyle(RibbonChipStyle())
                            .disabled(engine.isDownloadingModel)
                        }
                        Spacer()
                    }

                    if engine.isSynthesizing || engine.isDownloadingModel || engine.progressPct > 0 {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(engine.progressPhase).font(.caption.bold())
                                Spacer()
                                Text("\(Int(engine.progressPct))%").font(.caption.monospaced())
                            }
                            ProgressView(value: min(100, max(0, engine.progressPct)), total: 100)
                                .tint(StudioTheme.rosePrimary)
                            if !engine.progressDetail.isEmpty {
                                Text(engine.progressDetail).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                            }
                        }
                        .padding(14)
                        .roseGlassCard(cornerRadius: 14)
                    }

                    if let err = engine.errorMessage, !err.isEmpty {
                        Text("⚠️ \(err)")
                            .font(.caption)
                            .foregroundStyle(.red)
                            .padding(12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .roseGlassCard(cornerRadius: 12)
                    }

                    // 6. Interactive Waveform Scrubber Player Card
                    if let url = engine.generatedAudioURL {
                        VStack(spacing: 14) {
                            HStack {
                                Text("🎧 \(url.lastPathComponent)").font(.headline)
                                Spacer()
                                Text("\(formatSec(engine.currentTimeSec)) / \(formatSec(engine.audioDuration))")
                                    .font(.caption.monospaced().bold())
                                    .foregroundStyle(StudioTheme.roseDeep)
                            }

                            HStack(spacing: 12) {
                                Button { engine.seek(by: -10) } label: {
                                    Image(systemName: "gobackward.10").font(.system(size: 20))
                                }
                                .buttonStyle(.plain)

                                Button { engine.togglePlayback() } label: {
                                    Image(systemName: engine.isPlaying ? "pause.circle.fill" : "play.circle.fill")
                                        .font(.system(size: 40))
                                        .foregroundStyle(StudioTheme.rosePrimary)
                                }
                                .buttonStyle(.plain)

                                Button { engine.seek(by: 10) } label: {
                                    Image(systemName: "goforward.10").font(.system(size: 20))
                                }
                                .buttonStyle(.plain)

                                Button { engine.stopPlayback() } label: {
                                    Image(systemName: "stop.circle").font(.system(size: 24))
                                }
                                .buttonStyle(.plain)

                                // Clickable Animated Waveform Scrubber
                                GeometryReader { geo in
                                    HStack(spacing: 3) {
                                        ForEach(0..<42, id: \.self) { idx in
                                            let norm = Double(idx) / 42.0
                                            let active = norm <= engine.playbackProgress
                                            let h: CGFloat = 10 + CGFloat((idx * 11 % 24))
                                            RoundedRectangle(cornerRadius: 2)
                                                .fill(active ? StudioTheme.rosePrimary : StudioTheme.petalBorder.opacity(0.65))
                                                .frame(maxWidth: .infinity, minHeight: h, maxHeight: h)
                                        }
                                    }
                                    .frame(height: 36)
                                    .contentShape(Rectangle())
                                    .gesture(
                                        DragGesture(minimumDistance: 0)
                                            .onEnded { val in
                                                let frac = max(0, min(1, val.location.x / max(1, geo.size.width)))
                                                engine.seek(toFraction: frac)
                                            }
                                    )
                                }
                                .frame(height: 36)
                            }

                            HStack {
                                Button("Save Audio File...") { saveGeneratedAudio(url) }
                                    .buttonStyle(RibbonChipStyle())

                                Button {
                                    Task { await attachAudioToArticle(url) }
                                } label: {
                                    Label(ui.uploadingAudio ? "Uploading..." : "Upload & Attach to Article", systemImage: "icloud.and.arrow.up.fill")
                                }
                                .buttonStyle(.borderedProminent)
                                .tint(StudioTheme.rosePrimary)
                                .disabled(ui.uploadingAudio)
                                Spacer()
                            }
                        }
                        .padding(16)
                        .roseGlassCard(cornerRadius: 18)
                    }
                }
                .padding(22)
            }
        }
    }

    private func loadFromCompose(lang: String) {
        let mm = engine.stripMarkup(appState.draftBodyMm)
        let en = engine.stripMarkup(appState.draftBodyEn)
        if lang == "mm" {
            ui.scriptText = mm.isEmpty ? en : mm
        } else if lang == "en" {
            ui.scriptText = en.isEmpty ? mm : en
            if !en.isEmpty { engine.engineMode = .appleBuiltIn }
        } else {
            let parts = [mm, en].filter { !$0.isEmpty }
            ui.scriptText = parts.joined(separator: "\n\n")
            engine.engineMode = .autoHybrid
        }
        ui.scriptText = engine.autoPolishPauses(in: ui.scriptText)
        appState.showToast("Loaded & Auto-Polished Phrasing ✓")
    }

    private func selectedAppleSamplePhrase() -> String {
        let v = engine.appleVoices.first(where: { $0.id == engine.selectedAppleVoiceId })
        let lang = v?.language.lowercased() ?? "en-us"
        if lang.hasPrefix("ja") { return "こんにちは。Htet Studioの多言語音声テストです。" }
        if lang.hasPrefix("ko") { return "안녕하세요. Htet Studio 다국어 음성 미리듣기입니다." }
        if lang.hasPrefix("zh") { return "你好，这是 Htet Studio 多语言语音测试。" }
        if lang.hasPrefix("th") { return "สวัสดีค่ะ นี่คือการทดสอบเสียงจาก Htet Studio" }
        if lang.hasPrefix("fr") { return "Bonjour. Ceci est un aperçu vocal de Htet Studio." }
        return "Hello! This is a calm, natural English narration test in Htet Studio."
    }

    private func formatSec(_ s: TimeInterval) -> String {
        let total = max(0, Int(round(s)))
        return String(format: "%d:%02d", total / 60, total % 60)
    }

    private func saveGeneratedAudio(_ src: URL) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = src.lastPathComponent
        if panel.runModal() == .OK, let dst = panel.url {
            try? FileManager.default.removeItem(at: dst)
            try? FileManager.default.copyItem(at: src, to: dst)
            appState.showToast("Saved audio \(dst.lastPathComponent) ✓")
        }
    }

    private func attachAudioToArticle(_ src: URL) async {
        guard appState.isAuthenticated && !appState.authMethod.contains("Offline") else {
            appState.showToast("Cloud R2 Upload လုပ်ရန် Account ဝင်ထားရန် လိုအပ်ပါသည် (Save Audio File ဖြင့် သိမ်းနိုင်ပါသည်)")
            return
        }
        ui.uploadingAudio = true
        defer { ui.uploadingAudio = false }
        guard let data = try? Data(contentsOf: src) else { return }
        let ext = src.pathExtension.lowercased()
        let mime = ext == "mp3" ? "audio/mpeg" : (ext == "m4a" ? "audio/mp4" : "audio/wav")
        do {
            let uploadedUrl = try await StudioAPIClient.shared.uploadFileToR2(data: data, filename: src.lastPathComponent, mimeType: mime, kind: "audio")
            appState.draftAudioUrl = uploadedUrl
            appState.selectedSection = .compose
            appState.showToast("🎙️ Speech Audio R2 သို့တင်ပြီး Article တွင် ချိတ်ဆက်ပြီးပါပြီ ✓")
        } catch {
            appState.showToast("Audio Upload Failed: \(error.localizedDescription)")
        }
    }
}
