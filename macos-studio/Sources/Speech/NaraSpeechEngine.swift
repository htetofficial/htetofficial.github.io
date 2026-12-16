import Foundation
import AVFoundation
import SwiftUI

@MainActor
final class NaraSpeechEngine: NSObject, ObservableObject, AVAudioPlayerDelegate {
    @Published var selectedVoice: NaraVoiceChoice = .shoon
    @Published var speedRate: Double = 1.0
    @Published var preferMp3: Bool = true
    @Published var isSynthesizing: Bool = false
    @Published var isDownloadingModel: Bool = false
    @Published var progressPct: Double = 0
    @Published var progressPhase: String = "Built-in Nara Mini v1 (ရွှန်း · Shoon) Ready"
    @Published var progressDetail: String = ""
    @Published var generatedAudioURL: URL?
    @Published var isPlaying: Bool = false
    @Published var playbackProgress: Double = 0
    @Published var audioDuration: TimeInterval = 0
    @Published var errorMessage: String?

    private var audioPlayer: AVAudioPlayer?
    private var playTimer: Timer?

    var appSupportModelDir: URL {
        let appSup = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        return appSup.appendingPathComponent("HtetStudio/nara-mini-v1")
    }

    func resolveModelDirectory(voice: NaraVoiceChoice) -> URL? {
        let fm = FileManager.default
        let home = fm.homeDirectoryForCurrentUser
        let candidates = [
            Bundle.main.resourceURL?.appendingPathComponent("nara-mini-v1"),
            home.appendingPathComponent("HtetStudioLocal/ai/tts/nara-mini-v1"),
            appSupportModelDir
        ].compactMap { $0 }

        for dir in candidates {
            let enc = dir.appendingPathComponent("onnx/\(voice.rawValue)/encoder.onnx").path
            let fe = dir.appendingPathComponent("frontend/nara_frontend.py").path
            if fm.fileExists(atPath: enc) && fm.fileExists(atPath: fe) {
                return dir
            }
        }
        return nil
    }

    func isVoiceInstalled(_ voice: NaraVoiceChoice) -> Bool {
        return resolveModelDirectory(voice: voice) != nil
    }

    func isBuiltInBundled(_ voice: NaraVoiceChoice = .shoon) -> Bool {
        guard let bundled = Bundle.main.resourceURL?.appendingPathComponent("nara-mini-v1") else { return false }
        let enc = bundled.appendingPathComponent("onnx/\(voice.rawValue)/encoder.onnx").path
        return FileManager.default.fileExists(atPath: enc)
    }

    private func resolvePythonBinary() -> String? {
        let fm = FileManager.default
        let home = fm.homeDirectoryForCurrentUser.path
        let candidates = [
            "\(home)/HtetStudioLocal/ai/venv/bin/python",
            "\(home)/HtetStudioLocal/ai/venv/bin/python3",
            "/opt/homebrew/bin/python3",
            "/usr/local/bin/python3",
            "/usr/bin/python3"
        ]
        for path in candidates where fm.isExecutableFile(atPath: path) {
            return path
        }
        return nil
    }

    private func resolveSynthScript() -> URL? {
        if let res = Bundle.main.resourceURL?.appendingPathComponent("nara_synth.py"),
           FileManager.default.fileExists(atPath: res.path) {
            return res
        }
        let devPath = FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Downloads/ထက်၂/macos-studio/Resources/nara_synth.py")
        if FileManager.default.fileExists(atPath: devPath.path) {
            return devPath
        }
        return nil
    }

    func installVoiceModel(_ voice: NaraVoiceChoice) async {
        isDownloadingModel = true
        errorMessage = nil
        progressPct = 2
        progressPhase = "Installing Nara Mini v1 (\(voice.rawValue)) from HuggingFace..."

        do {
            let base = appSupportModelDir
            let feDir = base.appendingPathComponent("frontend")
            let vDir = base.appendingPathComponent("onnx/\(voice.rawValue)")
            try FileManager.default.createDirectory(at: feDir, withIntermediateDirectories: true)
            try FileManager.default.createDirectory(at: vDir, withIntermediateDirectories: true)

            let files: [(String, URL)] = [
                ("https://huggingface.co/YeeNyunn/nara-mini-v1/resolve/main/config.json", base.appendingPathComponent("config.json")),
                ("https://huggingface.co/YeeNyunn/nara-mini-v1/resolve/main/inference_config.json", base.appendingPathComponent("inference_config.json")),
                ("https://huggingface.co/YeeNyunn/nara-mini-v1/resolve/main/frontend/__init__.py", feDir.appendingPathComponent("__init__.py")),
                ("https://huggingface.co/YeeNyunn/nara-mini-v1/resolve/main/frontend/nara_frontend.py", feDir.appendingPathComponent("nara_frontend.py")),
                ("https://huggingface.co/YeeNyunn/nara-mini-v1/resolve/main/frontend/g2p_my.py", feDir.appendingPathComponent("g2p_my.py")),
                ("https://huggingface.co/YeeNyunn/nara-mini-v1/resolve/main/frontend/my_numbers.py", feDir.appendingPathComponent("my_numbers.py")),
                ("https://huggingface.co/YeeNyunn/nara-mini-v1/resolve/main/onnx/\(voice.rawValue)/voice.json", vDir.appendingPathComponent("voice.json")),
                ("https://huggingface.co/YeeNyunn/nara-mini-v1/resolve/main/onnx/\(voice.rawValue)/encoder.onnx", vDir.appendingPathComponent("encoder.onnx")),
                ("https://huggingface.co/YeeNyunn/nara-mini-v1/resolve/main/onnx/\(voice.rawValue)/decoder.onnx", vDir.appendingPathComponent("decoder.onnx"))
            ]

            for (idx, item) in files.enumerated() {
                progressDetail = item.1.lastPathComponent
                progressPct = Double(idx + 1) / Double(files.count) * 98.0
                let (data, resp) = try await URLSession.shared.data(from: URL(string: item.0)!)
                if let http = resp as? HTTPURLResponse, http.statusCode >= 200, http.statusCode < 300 {
                    try data.write(to: item.1)
                }
            }
            progressPct = 100
            progressPhase = "Nara Mini v1 (\(voice.rawValue)) Installed ✓"
            progressDetail = ""
        } catch {
            errorMessage = "Model Download Failed: \(error.localizedDescription)"
        }
        isDownloadingModel = false
    }

    func synthesize(text: String) async {
        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else {
            errorMessage = "အသံထုတ်ရန် စာသား ထည့်သွင်းပေးပါ"
            return
        }

        if !isVoiceInstalled(selectedVoice) {
            await installVoiceModel(selectedVoice)
        }

        guard let modelDir = resolveModelDirectory(voice: selectedVoice) else {
            errorMessage = "Nara Mini v1 (\(selectedVoice.rawValue)) model files unavailable"
            return
        }
        guard let py = resolvePythonBinary(), let script = resolveSynthScript() else {
            errorMessage = "Python ONNX runtime (~HtetStudioLocal/ai/venv or python3 + onnxruntime) not found."
            return
        }

        stopPlayback()
        isSynthesizing = true
        errorMessage = nil
        progressPct = 4
        progressPhase = "Starting Built-in Nara Mini v1 (\(selectedVoice.rawValue))..."
        progressDetail = ""

        let tmpDir = FileManager.default.temporaryDirectory
        let textFile = tmpDir.appendingPathComponent("nara-input-\(UUID().uuidString).txt")
        let ext = preferMp3 ? "mp3" : "wav"
        let outFile = tmpDir.appendingPathComponent("htet-nara-\(selectedVoice.rawValue)-\(Int(Date().timeIntervalSince1970)).\(ext)")

        let voiceArg = selectedVoice.rawValue
        let rateArg = String(format: "%.2f", speedRate)

        do {
            try clean.write(to: textFile, atomically: true, encoding: .utf8)
            let finalPath: String = try await withCheckedThrowingContinuation { cont in
                DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                    let proc = Process()
                    proc.executableURL = URL(fileURLWithPath: py)
                    proc.arguments = [
                        script.path,
                        "--model-dir", modelDir.path,
                        "--voice", voiceArg,
                        "--text-file", textFile.path,
                        "--out", outFile.path,
                        "--rate", rateArg
                    ]

                    let pipe = Pipe()
                    proc.standardOutput = pipe
                    proc.standardError = pipe
                    var resolvedOut = outFile.path
                    var lastErr = ""

                    pipe.fileHandleForReading.readabilityHandler = { handle in
                        let data = handle.availableData
                        guard !data.isEmpty, let chunk = String(data: data, encoding: .utf8) else { return }
                        for line in chunk.split(separator: "\n") {
                            let s = String(line).trimmingCharacters(in: .whitespaces)
                            if let d = s.data(using: .utf8),
                               let obj = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
                                let pct = (obj["pct"] as? Double) ?? 0
                                let phase = (obj["phase"] as? String) ?? ""
                                let detail = (obj["detail"] as? String) ?? ""
                                if let o = obj["out"] as? String, !o.isEmpty { resolvedOut = o }
                                if let errStr = obj["error"] as? String { lastErr = errStr }
                                DispatchQueue.main.async {
                                    self?.progressPct = pct
                                    if !phase.isEmpty { self?.progressPhase = phase }
                                    self?.progressDetail = detail
                                }
                            } else {
                                lastErr = s
                            }
                        }
                    }

                    do {
                        try proc.run()
                        proc.waitUntilExit()
                        pipe.fileHandleForReading.readabilityHandler = nil
                        if proc.terminationStatus == 0 && FileManager.default.fileExists(atPath: resolvedOut) {
                            cont.resume(returning: resolvedOut)
                        } else {
                            cont.resume(throwing: NSError(domain: "NaraSynth", code: Int(proc.terminationStatus), userInfo: [NSLocalizedDescriptionKey: lastErr.isEmpty ? "Speech synthesis failed" : lastErr]))
                        }
                    } catch {
                        cont.resume(throwing: error)
                    }
                }
            }

            let outURL = URL(fileURLWithPath: finalPath)
            generatedAudioURL = outURL
            loadAudioForPlayback(url: outURL)
            togglePlayback()
        } catch {
            errorMessage = error.localizedDescription
        }

        try? FileManager.default.removeItem(at: textFile)
        isSynthesizing = false
    }

    private func loadAudioForPlayback(url: URL) {
        do {
            audioPlayer = try AVAudioPlayer(contentsOf: url)
            audioPlayer?.delegate = self
            audioPlayer?.prepareToPlay()
            audioDuration = audioPlayer?.duration ?? 0
            playbackProgress = 0
        } catch {
            errorMessage = "Audio playback init failed: \(error.localizedDescription)"
        }
    }

    func togglePlayback() {
        guard let player = audioPlayer else { return }
        if player.isPlaying {
            player.pause()
            isPlaying = false
            playTimer?.invalidate()
        } else {
            player.play()
            isPlaying = true
            playTimer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
                Task { @MainActor [weak self] in
                    guard let self = self, let p = self.audioPlayer, p.duration > 0 else { return }
                    self.playbackProgress = p.currentTime / p.duration
                }
            }
        }
    }

    func stopPlayback() {
        audioPlayer?.stop()
        audioPlayer?.currentTime = 0
        isPlaying = false
        playbackProgress = 0
        playTimer?.invalidate()
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in
            self.isPlaying = false
            self.playbackProgress = 0
            self.playTimer?.invalidate()
        }
    }
}
