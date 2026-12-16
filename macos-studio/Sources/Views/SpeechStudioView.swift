import SwiftUI
import AppKit
import UniformTypeIdentifiers

final class SpeechViewState: ObservableObject {
    @Published var scriptText: String = ""
    @Published var uploadingAudio = false
    @Published var selectedPresetName: String = "🌸 Warm Storytelling (0.94x)"
}

struct SpeechStudioView: View {
    @EnvironmentObject var appState: AppState
    @ObservedObject var engine: NaraSpeechEngine
    @StateObject private var ui = SpeechViewState()

    var body: some View {
        ZStack {
            StudioTheme.windowBackdrop.ignoresSafeArea()

            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    // Header Glass Hero
                    HStack(spacing: 14) {
                        ZStack {
                            Circle()
                                .fill(StudioTheme.heroGradient)
                                .frame(width: 48, height: 48)
                                .shadow(color: StudioTheme.rosePrimary.opacity(0.28), radius: 10, y: 4)
                            Image(systemName: "waveform")
                                .font(.system(size: 22, weight: .bold))
                                .foregroundStyle(.white)
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Built-in Nara Mini v1 · ရွှန်း (Shoon Speech Engine)")
                                .font(.title2.bold())
                            Text(engine.isBuiltInBundled(.shoon)
                                 ? "✓ Built directly inside Htet Studio.app (Offline Apple Silicon Neural ONNX)"
                                 : (engine.isVoiceInstalled(.shoon)
                                    ? "✓ Local Nara Mini v1 (Shoon) Detected"
                                    : "⬇ 1-Click Install Ready"))
                                .font(.caption)
                                .foregroundStyle(engine.isVoiceInstalled(engine.selectedVoice) ? .green : .secondary)
                        }
                        Spacer()
                        Button {
                            let raw = appState.draftBodyMm.isEmpty ? appState.draftBodyEn : appState.draftBodyMm
                            let stripped = raw.replacingOccurrences(of: "<[^>]+>", with: " ", options: .regularExpression)
                            ui.scriptText = stripped.trimmingCharacters(in: .whitespacesAndNewlines)
                        } label: {
                            Label("Load Current Article", systemImage: "doc.text.fill")
                        }
                        .buttonStyle(RibbonChipStyle())
                    }
                    .padding(16)
                    .roseGlassCard(cornerRadius: 18)

                    // Voice & Tone Preset Ribbon Card
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Voice & Narration Style").font(.headline)

                        Picker("Voice Engine", selection: $engine.selectedVoice) {
                            ForEach(NaraVoiceChoice.allCases) { v in
                                Text(v.displayName).tag(v)
                            }
                        }

                        // Voice Pace Presets
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                toneChip("🌸 Warm Storytelling", rate: 0.94)
                                toneChip("📖 Clear Academic", rate: 1.00)
                                toneChip("🎙️ Crisp Podcast", rate: 1.08)
                                toneChip("🐢 Calm Poetry", rate: 0.85)
                            }
                        }

                        HStack {
                            Text(String(format: "Speed: %.2fx", engine.speedRate))
                                .font(.caption.monospaced().bold())
                                .frame(width: 90, alignment: .leading)
                            Slider(value: $engine.speedRate, in: 0.75...1.45, step: 0.02)
                            Toggle("Encode MP3 (ffmpeg)", isOn: $engine.preferMp3)
                                .toggleStyle(.switch)
                        }
                    }
                    .padding(16)
                    .roseGlassCard(cornerRadius: 18)

                    // Script Editor
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text("Narration Script (Burmese + Mixed English)").font(.headline)
                            Spacer()
                            let words = ui.scriptText.split { $0.isWhitespace || $0.isNewline }.count
                            let estSec = max(1, Int(Double(max(1, words)) * 0.48 / engine.speedRate))
                            Text("\(words) words · ~\(estSec)s est.")
                                .font(.caption.monospaced())
                                .foregroundStyle(.secondary)
                        }

                        TextEditor(text: $ui.scriptText)
                            .font(.system(size: 16))
                            .lineSpacing(5)
                            .frame(minHeight: 210)
                            .padding(10)
                            .background(Color(nsColor: .textBackgroundColor), in: RoundedRectangle(cornerRadius: 12))
                            .overlay(RoundedRectangle(cornerRadius: 12).stroke(StudioTheme.petalBorder))
                            .onAppear {
                                if ui.scriptText.isEmpty {
                                    let raw = appState.draftBodyMm.isEmpty ? "မင်္ဂလာပါရှင်။ ကျွန်မကတော့ Htet Studio ရဲ့ ရွှန်း (Shoon) မြန်မာအသံ AI စနစ် ဖြစ်ပါတယ်။" : appState.draftBodyMm
                                    ui.scriptText = raw.replacingOccurrences(of: "<[^>]+>", with: " ", options: .regularExpression).trimmingCharacters(in: .whitespacesAndNewlines)
                                }
                            }
                    }
                    .padding(16)
                    .roseGlassCard(cornerRadius: 18)

                    // Synthesize Button + Progress Bar
                    HStack(spacing: 12) {
                        Button {
                            Task { await engine.synthesize(text: ui.scriptText) }
                        } label: {
                            Label(
                                engine.isSynthesizing ? "Synthesizing Neural Speech..." : "Generate Built-in Speech Audio",
                                systemImage: "play.fill"
                            )
                            .font(.headline)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(StudioTheme.rosePrimary)
                        .disabled(engine.isSynthesizing || engine.isDownloadingModel)

                        if !engine.isVoiceInstalled(engine.selectedVoice) {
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

                    // Waveform Player Card
                    if let url = engine.generatedAudioURL {
                        VStack(spacing: 14) {
                            HStack {
                                Text("🎧 \(url.lastPathComponent)").font(.headline)
                                Spacer()
                                Text(String(format: "%.1fs", engine.audioDuration)).font(.caption.monospaced().bold())
                            }

                            HStack(spacing: 14) {
                                Button { engine.togglePlayback() } label: {
                                    Image(systemName: engine.isPlaying ? "pause.circle.fill" : "play.circle.fill")
                                        .font(.system(size: 38))
                                        .foregroundStyle(StudioTheme.rosePrimary)
                                }
                                .buttonStyle(.plain)

                                Button { engine.stopPlayback() } label: {
                                    Image(systemName: "stop.circle").font(.system(size: 26))
                                }
                                .buttonStyle(.plain)

                                // Stylish Animated Waveform Progress Bars
                                HStack(spacing: 3) {
                                    ForEach(0..<34, id: \.self) { idx in
                                        let norm = Double(idx) / 34.0
                                        let active = norm <= engine.playbackProgress
                                        let h: CGFloat = 10 + CGFloat((idx * 7 % 22))
                                        RoundedRectangle(cornerRadius: 2)
                                            .fill(active ? StudioTheme.rosePrimary : StudioTheme.petalBorder.opacity(0.6))
                                            .frame(width: 4, height: h)
                                    }
                                }
                                .frame(maxWidth: .infinity)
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

    private func toneChip(_ label: String, rate: Double) -> some View {
        Button(label) {
            ui.selectedPresetName = label
            engine.speedRate = rate
        }
        .buttonStyle(RibbonChipStyle(active: ui.selectedPresetName == label))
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
        let mime = src.pathExtension.lowercased() == "mp3" ? "audio/mpeg" : "audio/wav"
        do {
            let uploadedUrl = try await StudioAPIClient.shared.uploadFileToR2(data: data, filename: src.lastPathComponent, mimeType: mime, kind: "audio")
            appState.draftAudioUrl = uploadedUrl
            appState.selectedSection = .compose
            appState.showToast("🎙️ Shoon Speech Audio R2 သို့တင်ပြီး Article တွင် ချိတ်ဆက်ပြီးပါပြီ ✓")
        } catch {
            appState.showToast("Audio Upload Failed: \(error.localizedDescription)")
        }
    }
}
