import Foundation
import AVFoundation
import SwiftUI

struct ScriptLanguageProfile {
    var mmChars: Int
    var latinChars: Int
    var cjkThaiChars: Int
    var totalLetters: Int
    var mmPercent: Int
    var enPercent: Int
    var otherPercent: Int
    var recommendedMode: SpeechEngineMode
    var summaryLabel: String
}

struct SpeechSegmentPlan {
    enum Kind {
        case mm
        case apple(voiceId: String, label: String)
    }
    var kind: Kind
    var text: String
    var boundary: String // "para" | "sent" | "clause" | "soft"
}

@MainActor
final class NaraSpeechEngine: NSObject, ObservableObject, AVAudioPlayerDelegate, AVSpeechSynthesizerDelegate {
    // Engine & Voices
    @Published var engineMode: SpeechEngineMode = .autoHybrid
    @Published var selectedVoice: NaraVoiceChoice = .shoon
    @Published var appleVoices: [AppleVoiceOption] = []
    @Published var selectedAppleVoiceId: String = ""
    @Published var appleLanguageFilter: String = "All"

    // Prosody, Pauses & Stabilizers (အဖြတ်အတောက် + English Speed Guard)
    @Published var speedRate: Double = 0.96
    @Published var commaPause: Double = 0.22
    @Published var sentencePause: Double = 0.42
    @Published var paragraphPause: Double = 0.68
    @Published var selectedPreset: ProsodyPausePreset = .storytelling
    @Published var englishSpeedStabilizer: Bool = true
    @Published var autoCleanHtmlAndCitations: Bool = true
    @Published var autoAttachToCompose: Bool = true
    @Published var preferMp3: Bool = true

    // Favorites
    @Published var favoriteVoiceKeys: Set<String> = []

    // Progress & Playback State
    @Published var isSynthesizing: Bool = false
    @Published var isDownloadingModel: Bool = false
    @Published var progressPct: Double = 0
    @Published var progressPhase: String = "Built-in Shoon + Apple Speech Engine Ready"
    @Published var progressDetail: String = ""
    @Published var generatedAudioURL: URL?
    @Published var isPlaying: Bool = false
    @Published var isLivePreviewSpeaking: Bool = false
    @Published var playbackProgress: Double = 0
    @Published var currentTimeSec: TimeInterval = 0
    @Published var audioDuration: TimeInterval = 0
    @Published var errorMessage: String?

    private var audioPlayer: AVAudioPlayer?
    private var playTimer: Timer?
    private lazy var liveSynthesizer: AVSpeechSynthesizer = {
        let s = AVSpeechSynthesizer()
        s.delegate = self
        return s
    }()
    private var activeRenderContinuations: [CheckedContinuation<URL, Error>] = []

    override init() {
        super.init()
        loadUserPreferences()
        loadAppleVoices()
    }

    // MARK: - Persistence (UserDefaults)
    private func loadUserPreferences() {
        let ud = UserDefaults.standard
        if let vRaw = ud.string(forKey: "htet_nara_voice"), let v = NaraVoiceChoice(rawValue: vRaw) {
            selectedVoice = v
        }
        if let mRaw = ud.string(forKey: "htet_speech_mode"), let m = SpeechEngineMode(rawValue: mRaw) {
            engineMode = m
        }
        if let av = ud.string(forKey: "htet_apple_voice_id"), !av.isEmpty {
            selectedAppleVoiceId = av
        }
        let savedSpeed = ud.double(forKey: "htet_speech_speed")
        if savedSpeed >= 0.65 && savedSpeed <= 1.55 {
            speedRate = savedSpeed
        }
        if let favs = ud.array(forKey: "htet_speech_favs") as? [String] {
            favoriteVoiceKeys = Set(favs)
        }
    }

    func savePreferences() {
        let ud = UserDefaults.standard
        ud.set(selectedVoice.rawValue, forKey: "htet_nara_voice")
        ud.set(engineMode.rawValue, forKey: "htet_speech_mode")
        ud.set(selectedAppleVoiceId, forKey: "htet_apple_voice_id")
        ud.set(speedRate, forKey: "htet_speech_speed")
        ud.set(Array(favoriteVoiceKeys), forKey: "htet_speech_favs")
    }

    func applyPreset(_ preset: ProsodyPausePreset) {
        selectedPreset = preset
        commaPause = preset.commaPause
        sentencePause = preset.sentencePause
        paragraphPause = preset.paragraphPause
        speedRate = preset.recommendedRate
        savePreferences()
    }

    func toggleFavorite(_ key: String) {
        if favoriteVoiceKeys.contains(key) {
            favoriteVoiceKeys.remove(key)
        } else {
            favoriteVoiceKeys.insert(key)
        }
        savePreferences()
    }

    // MARK: - Apple Built-in Speech Discovery
    func loadAppleVoices() {
        let noveltyNames: Set<String> = [
            "Bad News", "Bahh", "Bells", "Boing", "Bubbles", "Cellos", "Wobble",
            "Zarvox", "Trinoids", "Albert", "Ralph", "Good News", "Jester", "Superstar",
            "Organ", "Whisper", "Eddy", "Flo", "Grandma", "Grandpa", "Reed", "Rocko", "Sandy", "Shelley"
        ]
        let all = AVSpeechSynthesisVoice.speechVoices()
        var options: [AppleVoiceOption] = []
        var seenKey = Set<String>()

        for v in all {
            if noveltyNames.contains(where: { v.name.hasPrefix($0) }) { continue }
            let dedup = "\(v.name)|\(v.language)"
            let enhanced = (v.quality == .enhanced || v.quality == .premium)
            // Keep enhanced tier if duplicate name+lang exists
            if seenKey.contains(dedup) && !enhanced { continue }
            seenKey.insert(dedup)

            let lang = v.language
            let flag = flagForLanguage(lang)
            let group = groupForLanguage(lang)
            options.append(AppleVoiceOption(
                id: v.identifier,
                name: v.name,
                language: lang,
                isEnhanced: enhanced,
                flag: flag,
                groupLabel: group
            ))
        }

        let preferredOrder = ["Samantha", "Ava", "Zoe", "Serena", "Daniel", "Karen", "Nicky", "Allison", "Tessa", "Aman", "Kyoko", "Yuna", "Tingting"]
        options.sort { a, b in
            let aEn = a.language.hasPrefix("en")
            let bEn = b.language.hasPrefix("en")
            if aEn != bEn { return aEn }
            if a.isEnhanced != b.isEnhanced { return a.isEnhanced }
            let ia = preferredOrder.firstIndex(where: { a.name.contains($0) }) ?? 999
            let ib = preferredOrder.firstIndex(where: { b.name.contains($0) }) ?? 999
            if ia != ib { return ia < ib }
            return a.name < b.name
        }

        appleVoices = options
        if selectedAppleVoiceId.isEmpty || !options.contains(where: { $0.id == selectedAppleVoiceId }) {
            let best = options.first(where: { $0.language == "en-US" && ($0.name.contains("Samantha") || $0.name.contains("Ava") || $0.isEnhanced) })
                ?? options.first(where: { $0.language.hasPrefix("en") })
                ?? options.first
            selectedAppleVoiceId = best?.id ?? ""
        }
    }

    var filteredAppleVoices: [AppleVoiceOption] {
        if appleLanguageFilter == "All" { return appleVoices }
        return appleVoices.filter { $0.groupLabel == appleLanguageFilter }
    }

    private func flagForLanguage(_ lang: String) -> String {
        let low = lang.lowercased()
        if low.hasPrefix("en-us") { return "🇺🇸" }
        if low.hasPrefix("en-gb") { return "🇬🇧" }
        if low.hasPrefix("en-au") { return "🇦🇺" }
        if low.hasPrefix("en-in") { return "🇮🇳" }
        if low.hasPrefix("en") { return "🇬🇧" }
        if low.hasPrefix("ja") { return "🇯🇵" }
        if low.hasPrefix("ko") { return "🇰🇷" }
        if low.hasPrefix("zh-tw") || low.hasPrefix("zh-hk") { return "🇹🇼" }
        if low.hasPrefix("zh") { return "🇨🇳" }
        if low.hasPrefix("th") { return "🇹🇭" }
        if low.hasPrefix("fr") { return "🇫🇷" }
        if low.hasPrefix("de") { return "🇩🇪" }
        if low.hasPrefix("es") { return "🇪🇸" }
        if low.hasPrefix("it") { return "🇮🇹" }
        if low.hasPrefix("pt") { return "🇧🇷" }
        if low.hasPrefix("hi") { return "🇮🇳" }
        if low.hasPrefix("id") { return "🇮🇩" }
        if low.hasPrefix("ms") { return "🇲🇾" }
        if low.hasPrefix("vi") { return "🇻🇳" }
        return "🌐"
    }

    private func groupForLanguage(_ lang: String) -> String {
        let low = lang.lowercased()
        if low.hasPrefix("en") { return "English" }
        if low.hasPrefix("ja") || low.hasPrefix("ko") || low.hasPrefix("zh") || low.hasPrefix("th") || low.hasPrefix("vi") {
            return "Asian"
        }
        return "World"
    }

    // MARK: - Auto Language Detection & Auto Text/Pause Polishing
    func analyzeScript(_ rawText: String) -> ScriptLanguageProfile {
        let clean = stripMarkup(rawText)
        var mm = 0
        var latin = 0
        var cjkOther = 0

        for scalar in clean.unicodeScalars {
            let v = scalar.value
            if (v >= 0x1000 && v <= 0x109F) || (v >= 0xAA60 && v <= 0xAA7F) {
                mm += 1
            } else if (v >= 0x0041 && v <= 0x005A) || (v >= 0x0061 && v <= 0x007A) {
                latin += 1
            } else if (v >= 0x4E00 && v <= 0x9FFF) || (v >= 0x3040 && v <= 0x30FF) || (v >= 0xAC00 && v <= 0xD7AF) || (v >= 0x0E00 && v <= 0x0E7F) {
                cjkOther += 1
            }
        }
        let tot = max(1, mm + latin + cjkOther)
        let mmPct = Int(round(Double(mm) * 100.0 / Double(tot)))
        let enPct = Int(round(Double(latin) * 100.0 / Double(tot)))
        let otPct = max(0, 100 - mmPct - enPct)

        let rec: SpeechEngineMode
        let label: String
        if cjkOther > mm && cjkOther > latin {
            rec = .appleBuiltIn
            label = "🌐 Asian / Non-Latin \(otPct)% · Apple Built-in Recommended"
        } else if mm == 0 && latin > 0 {
            rec = .appleBuiltIn
            label = "🇬🇧 Pure English (100%) · Apple Natural Voice Recommended"
        } else if mm > 0 && latin > 25 && enPct >= 18 {
            rec = .autoHybrid
            label = "✨ Mixed MM \(mmPct)% + EN \(enPct)% · Auto Hybrid Stitch"
        } else {
            rec = .naraShoon
            label = "🇲🇲 Burmese \(mmPct)% · Nara Shoon Recommended"
        }

        return ScriptLanguageProfile(
            mmChars: mm,
            latinChars: latin,
            cjkThaiChars: cjkOther,
            totalLetters: tot,
            mmPercent: mmPct,
            enPercent: enPct,
            otherPercent: otPct,
            recommendedMode: rec,
            summaryLabel: label
        )
    }

    func stripMarkup(_ raw: String) -> String {
        var txt = raw
        txt = txt.replacingOccurrences(of: "<br\\s*/?>", with: "\n", options: [.regularExpression, .caseInsensitive])
        txt = txt.replacingOccurrences(of: "</(?:p|div|h[1-6]|li|blockquote|section|tr)>", with: "\n\n", options: [.regularExpression, .caseInsensitive])
        txt = txt.replacingOccurrences(of: "<[^>]+>", with: " ", options: .regularExpression)
        txt = txt.replacingOccurrences(of: "&nbsp;", with: " ")
            .replacingOccurrences(of: "&amp;", with: "&")
            .replacingOccurrences(of: "&quot;", with: "\"")
        txt = txt.replacingOccurrences(of: "https?://\\S+", with: "", options: .regularExpression)
        txt = txt.replacingOccurrences(of: "\\[\\^?\\d+(?:[,:\\-–]\\d+)*\\]", with: "", options: .regularExpression)
        txt = txt.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\r", with: "\n")
        txt = txt.replacingOccurrences(of: "\n{3,}", with: "\n\n", options: .regularExpression)
        txt = txt.replacingOccurrences(of: "[ \\t]{2,}", with: " ", options: .regularExpression)
        return txt.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Automatically inserts natural breathing pauses (အဖြတ်အတောက်) into unpunctuated long Burmese or English runs.
    func autoPolishPauses(in raw: String) -> String {
        let base = autoCleanHtmlAndCitations ? stripMarkup(raw) : raw
        let paragraphs = base.components(separatedBy: "\n\n")
        var polishedParas: [String] = []

        let mmConnectors = ["ဖြစ်သောကြောင့်", "သို့သော်လည်း", "ထို့ကြောင့်", "ထို့အပြင်", "သို့မဟုတ်", "အထူးသဖြင့်", "ထို့နောက်"]
        let enConnectors = [" however ", " therefore ", " furthermore ", " moreover ", " although ", " because ", " whereas "]

        for para in paragraphs {
            var p = para.trimmingCharacters(in: .whitespacesAndNewlines)
            if p.isEmpty { continue }

            // Ensure Burmese connectors don't swallow pauses in run-on sentences
            for conn in mmConnectors {
                p = p.replacingOccurrences(of: " \(conn) ", with: "၊ \(conn) ")
                p = p.replacingOccurrences(of: "။ \(conn)", with: "။ \(conn)")
            }
            for enConn in enConnectors {
                p = p.replacingOccurrences(of: enConn, with: ",\(enConn)", options: .caseInsensitive)
            }
            p = p.replacingOccurrences(of: ",,", with: ",")
            p = p.replacingOccurrences(of: "၊၊", with: "၊")
            p = p.replacingOccurrences(of: " — ", with: "၊ ")

            // Guarantee terminal punctuation at paragraph end for clean pause
            if !p.hasSuffix("။") && !p.hasSuffix(".") && !p.hasSuffix("!") && !p.hasSuffix("?") && !p.hasSuffix("。") {
                let hasMm = p.unicodeScalars.contains { $0.value >= 0x1000 && $0.value <= 0x109F }
                p += hasMm ? "။" : "."
            }
            polishedParas.append(p)
        }
        return polishedParas.joined(separator: "\n\n")
    }

    // MARK: - Live Audition / Sample Preview (1-Click Quick Listen)
    func speakLivePreview(text: String, appleVoiceId: String? = nil) {
        stopLivePreview()
        let vId = appleVoiceId ?? selectedAppleVoiceId
        let voice = AVSpeechSynthesisVoice(identifier: vId) ?? AVSpeechSynthesisVoice(language: "en-US")
        let utt = AVSpeechUtterance(string: text)
        utt.voice = voice
        utt.rate = calibratedAVSpeechRate(for: speedRate)
        utt.pitchMultiplier = 1.0
        utt.volume = 0.95
        isLivePreviewSpeaking = true
        liveSynthesizer.speak(utt)
    }

    func stopLivePreview() {
        if liveSynthesizer.isSpeaking {
            liveSynthesizer.stopSpeaking(at: .immediate)
        }
        isLivePreviewSpeaking = false
    }

    /// Prevents the notorious Apple AVSpeechSynthesizer 2x speedup bug!
    /// AVSpeechUtteranceDefaultSpeechRate is 0.50 (NOT 1.0); clamping around 0.38...0.62 guarantees natural cadence.
    nonisolated func calibratedAVSpeechRate(for userSpeed: Double) -> Float {
        let clamped = max(0.70, min(1.45, userSpeed))
        let mapped = Float(0.50 + (clamped - 1.0) * 0.24)
        return min(0.62, max(0.38, mapped))
    }

    // MARK: - Model Paths & Installation (Nara Mini v1)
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
        resolveModelDirectory(voice: voice) != nil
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

    // MARK: - Unified Synthesis Dispatcher (Auto Hybrid / Nara Shoon / Apple Built-in)
    func synthesize(text: String) async {
        savePreferences()
        stopLivePreview()
        stopPlayback()

        let prepared = autoCleanHtmlAndCitations ? stripMarkup(text) : text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !prepared.isEmpty else {
            errorMessage = "အသံထုတ်ရန် စာသား ထည့်သွင်းပေးပါ"
            return
        }

        let profile = analyzeScript(prepared)
        let chosenMode: SpeechEngineMode = {
            if engineMode == .autoHybrid {
                // If pure English or pure Asian script, Apple Built-in delivers the cleanest native English/world voice without rushing
                if profile.mmChars == 0 && (profile.latinChars > 0 || profile.cjkThaiChars > 0) {
                    return .appleBuiltIn
                }
                if profile.latinChars == 0 && profile.cjkThaiChars == 0 {
                    return .naraShoon
                }
                return .autoHybrid
            }
            return engineMode
        }()

        switch chosenMode {
        case .appleBuiltIn:
            await synthesizePureAppleSpeech(text: prepared)
        case .naraShoon:
            await synthesizeNaraOnly(text: prepared)
        case .autoHybrid:
            await synthesizeAutoHybrid(text: prepared)
        }
    }

    // MARK: - Pure Apple Built-in Synthesizer (Zero Speedup + Full Phrasing Pauses + Audio Export)
    private func synthesizePureAppleSpeech(text: String) async {
        isSynthesizing = true
        errorMessage = nil
        progressPct = 5
        let voiceObj = appleVoices.first(where: { $0.id == selectedAppleVoiceId })
        progressPhase = "Preparing Apple Voice (\(voiceObj?.name ?? "English"))..."
        progressDetail = "Calibrated speed & phrasing pauses active"

        let units = splitAppleSpeechUnits(text)
        let tmpDir = FileManager.default.temporaryDirectory
        let wavOut = tmpDir.appendingPathComponent("htet-apple-\(Int(Date().timeIntervalSince1970)).wav")
        var renderedClips: [(Data, AVAudioFormat, Double)] = []

        do {
            for (idx, u) in units.enumerated() {
                progressPct = 10.0 + (Double(idx) / Double(max(1, units.count)) * 78.0)
                progressPhase = "Apple Voice · Phrase \(idx + 1)/\(units.count)"
                progressDetail = String(u.text.prefix(64))

                let voiceId = pickBestAppleVoiceForText(u.text, fallback: selectedAppleVoiceId)
                let (pcmData, format) = try await renderAppleUtterancePCM(text: u.text, voiceId: voiceId, rate: speedRate)
                if !pcmData.isEmpty {
                    let pSec = pauseDuration(for: u.boundary)
                    renderedClips.append((pcmData, format, pSec))
                }
            }

            guard !renderedClips.isEmpty else {
                throw NSError(domain: "AppleSpeech", code: 5, userInfo: [NSLocalizedDescriptionKey: "No audio frames rendered"])
            }

            progressPct = 90
            progressPhase = "Stitching phrases & breathing pauses..."
            try writeConcatenated24kWav(clips: renderedClips, to: wavOut)

            var finalURL = wavOut
            if preferMp3 {
                if let encoded = convertWavToWebAudio(wavOut) {
                    finalURL = encoded
                }
            }

            progressPct = 100
            progressPhase = "Apple Speech Audio Ready ✓"
            progressDetail = finalURL.lastPathComponent
            generatedAudioURL = finalURL
            loadAudioForPlayback(url: finalURL)
            togglePlayback()
        } catch {
            errorMessage = "Apple Speech Error: \(error.localizedDescription)"
        }
        isSynthesizing = false
    }

    // MARK: - Auto Hybrid Bilingual Synthesizer (MM -> Nara Shoon, EN/World -> Apple Built-in)
    private func synthesizeAutoHybrid(text: String) async {
        if !isVoiceInstalled(selectedVoice) {
            await installVoiceModel(selectedVoice)
        }
        guard let modelDir = resolveModelDirectory(voice: selectedVoice),
              let py = resolvePythonBinary(),
              let script = resolveSynthScript() else {
            // Clean fallback to Apple if Python ONNX isn't installed
            await synthesizePureAppleSpeech(text: text)
            return
        }

        isSynthesizing = true
        errorMessage = nil
        progressPct = 4
        progressPhase = "Auto Bilingual Planner: Analyzing MM & EN phrasing..."
        progressDetail = ""

        let plans = buildHybridPlans(text)
        let tmpDir = FileManager.default.temporaryDirectory
        var tempFiles: [URL] = []
        var manifestItems: [[String: Any]] = []

        do {
            for (idx, p) in plans.enumerated() {
                switch p.kind {
                case .mm:
                    manifestItems.append([
                        "kind": "mm",
                        "text": p.text,
                        "boundary": p.boundary,
                        "pause": pauseDuration(for: p.boundary)
                    ])
                case .apple(let voiceId, let label):
                    progressPct = 6 + (Double(idx) / Double(max(1, plans.count)) * 18.0)
                    progressPhase = "Rendering Apple EN/World Phrase..."
                    progressDetail = String(p.text.prefix(64))
                    let segWav = tmpDir.appendingPathComponent("htet-hybrid-seg-\(UUID().uuidString).wav")
                    let (pcmData, format) = try await renderAppleUtterancePCM(text: p.text, voiceId: voiceId, rate: speedRate)
                    if !pcmData.isEmpty {
                        try writeConcatenated24kWav(clips: [(pcmData, format, 0.0)], to: segWav)
                        tempFiles.append(segWav)
                        manifestItems.append([
                            "kind": "wav",
                            "path": segWav.path,
                            "label": "\(label): \(p.text.prefix(40))",
                            "boundary": p.boundary,
                            "pause": pauseDuration(for: p.boundary)
                        ])
                    }
                }
            }

            let manifestURL = tmpDir.appendingPathComponent("nara-manifest-\(UUID().uuidString).json")
            tempFiles.append(manifestURL)
            let jsonData = try JSONSerialization.data(withJSONObject: manifestItems, options: [])
            try jsonData.write(to: manifestURL)

            let ext = preferMp3 ? "mp3" : "wav"
            let outFile = tmpDir.appendingPathComponent("htet-hybrid-\(selectedVoice.rawValue)-\(Int(Date().timeIntervalSince1970)).\(ext)")
            let finalPath = try await runPythonSynth(
                py: py,
                script: script,
                args: [
                    "--model-dir", modelDir.path,
                    "--voice", selectedVoice.rawValue,
                    "--segments-json", manifestURL.path,
                    "--out", outFile.path,
                    "--rate", String(format: "%.2f", speedRate),
                    "--comma-pause", String(format: "%.2f", commaPause),
                    "--sentence-pause", String(format: "%.2f", sentencePause),
                    "--paragraph-pause", String(format: "%.2f", paragraphPause),
                    "--en-stabilizer", englishSpeedStabilizer ? "1" : "0"
                ]
            )
            let outURL = URL(fileURLWithPath: finalPath)
            generatedAudioURL = outURL
            loadAudioForPlayback(url: outURL)
            togglePlayback()
        } catch {
            errorMessage = error.localizedDescription
        }

        for u in tempFiles { try? FileManager.default.removeItem(at: u) }
        isSynthesizing = false
    }

    // MARK: - Pure Nara Mini v1 Synthesizer
    private func synthesizeNaraOnly(text: String) async {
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

        isSynthesizing = true
        errorMessage = nil
        progressPct = 4
        progressPhase = "Starting Built-in Nara Mini v1 (\(selectedVoice.rawValue))..."
        progressDetail = ""

        let tmpDir = FileManager.default.temporaryDirectory
        let textFile = tmpDir.appendingPathComponent("nara-input-\(UUID().uuidString).txt")
        let ext = preferMp3 ? "mp3" : "wav"
        let outFile = tmpDir.appendingPathComponent("htet-nara-\(selectedVoice.rawValue)-\(Int(Date().timeIntervalSince1970)).\(ext)")

        do {
            try text.write(to: textFile, atomically: true, encoding: .utf8)
            let finalPath = try await runPythonSynth(
                py: py,
                script: script,
                args: [
                    "--model-dir", modelDir.path,
                    "--voice", selectedVoice.rawValue,
                    "--text-file", textFile.path,
                    "--out", outFile.path,
                    "--rate", String(format: "%.2f", speedRate),
                    "--comma-pause", String(format: "%.2f", commaPause),
                    "--sentence-pause", String(format: "%.2f", sentencePause),
                    "--paragraph-pause", String(format: "%.2f", paragraphPause),
                    "--en-stabilizer", englishSpeedStabilizer ? "1" : "0"
                ]
            )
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

    // MARK: - Segmentation & Voice Routing Helpers
    private func pauseDuration(for boundary: String) -> Double {
        let base: Double
        switch boundary {
        case "para": base = paragraphPause
        case "sent": base = sentencePause
        case "clause": base = commaPause
        default: base = 0.11
        }
        return max(0.05, base / max(0.78, pow(speedRate, 0.45)))
    }

    private func pickBestAppleVoiceForText(_ text: String, fallback: String) -> String {
        var hasJa = false, hasKo = false, hasZh = false, hasTh = false
        for s in text.unicodeScalars {
            let v = s.value
            if (v >= 0x3040 && v <= 0x30FF) { hasJa = true }
            else if (v >= 0xAC00 && v <= 0xD7AF) { hasKo = true }
            else if (v >= 0x4E00 && v <= 0x9FFF) { hasZh = true }
            else if (v >= 0x0E00 && v <= 0x0E7F) { hasTh = true }
        }
        if hasJa, let v = appleVoices.first(where: { $0.language.hasPrefix("ja") }) { return v.id }
        if hasKo, let v = appleVoices.first(where: { $0.language.hasPrefix("ko") }) { return v.id }
        if hasZh, let v = appleVoices.first(where: { $0.language.hasPrefix("zh") }) { return v.id }
        if hasTh, let v = appleVoices.first(where: { $0.language.hasPrefix("th") }) { return v.id }
        return fallback
    }

    private func splitAppleSpeechUnits(_ text: String) -> [(text: String, boundary: String)] {
        let paras = text.components(separatedBy: "\n\n").map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        var res: [(String, String)] = []
        for (pIdx, para) in paras.enumerated() {
            let lines = para.components(separatedBy: .newlines).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
            for (lIdx, line) in lines.enumerated() {
                let sents = splitByRegex(line, pattern: "(?<=[။.!?…。！？])\\s+")
                for s in sents {
                    if s.count <= 165 {
                        res.append((s, "sent"))
                    } else {
                        let clauses = splitByRegex(s, pattern: "(?<=[၊,;:\\—\\–、，])\\s*")
                        for (cIdx, c) in clauses.enumerated() {
                            let isLast = (cIdx == clauses.count - 1)
                            res.append((c, isLast ? "sent" : "clause"))
                        }
                    }
                }
                if !res.isEmpty && lIdx < lines.count - 1 {
                    res[res.count - 1].1 = "sent"
                }
            }
            if !res.isEmpty && pIdx < paras.count - 1 {
                res[res.count - 1].1 = "para"
            }
        }
        return res
    }

    private func buildHybridPlans(_ text: String) -> [SpeechSegmentPlan] {
        let units = splitAppleSpeechUnits(text)
        var plans: [SpeechSegmentPlan] = []
        let appleName = appleVoices.first(where: { $0.id == selectedAppleVoiceId })?.name ?? "Apple EN"

        for u in units {
            let mmCnt = u.text.unicodeScalars.filter { $0.value >= 0x1000 && $0.value <= 0x109F }.count
            let nonMmWords = u.text.split { $0.isWhitespace }.count
            if mmCnt == 0 && nonMmWords >= 2 {
                let vId = pickBestAppleVoiceForText(u.text, fallback: selectedAppleVoiceId)
                plans.append(SpeechSegmentPlan(kind: .apple(voiceId: vId, label: appleName), text: u.text, boundary: u.boundary))
            } else {
                plans.append(SpeechSegmentPlan(kind: .mm, text: u.text, boundary: u.boundary))
            }
        }
        return plans
    }

    private func splitByRegex(_ text: String, pattern: String) -> [String] {
        guard let re = try? NSRegularExpression(pattern: pattern) else { return [text] }
        let ns = text as NSString
        var out: [String] = []
        var loc = 0
        for m in re.matches(in: text, range: NSRange(location: 0, length: ns.length)) {
            let sub = ns.substring(with: NSRange(location: loc, length: m.range.location - loc)).trimmingCharacters(in: .whitespaces)
            if !sub.isEmpty { out.append(sub) }
            loc = m.range.location + m.range.length
        }
        let tail = ns.substring(from: loc).trimmingCharacters(in: .whitespaces)
        if !tail.isEmpty { out.append(tail) }
        return out
    }

    // MARK: - Core AVSpeechSynthesizer Offline PCM Rendering (Calibrated Zero-Speedup)
    private func renderAppleUtterancePCM(text: String, voiceId: String, rate: Double) async throws -> (Data, AVAudioFormat) {
        let calibrated = calibratedAVSpeechRate(for: rate)
        return try await withCheckedThrowingContinuation { cont in
            let synth = AVSpeechSynthesizer()
            let utt = AVSpeechUtterance(string: text)
            utt.voice = AVSpeechSynthesisVoice(identifier: voiceId) ?? AVSpeechSynthesisVoice(language: "en-US")
            utt.rate = calibrated
            utt.pitchMultiplier = 1.0
            utt.preUtteranceDelay = 0.01
            utt.postUtteranceDelay = 0.01

            var pcmBytes = Data()
            var capturedFormat: AVAudioFormat?
            var finished = false

            synth.write(utt) { buffer in
                guard !finished else { return }
                guard let pcm = buffer as? AVAudioPCMBuffer else { return }
                if pcm.frameLength == 0 {
                    finished = true
                    let fmt = capturedFormat ?? AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 22050, channels: 1, interleaved: false)!
                    cont.resume(returning: (pcmBytes, fmt))
                    return
                }
                if capturedFormat == nil { capturedFormat = pcm.format }
                if let ch0 = pcm.floatChannelData?[0] {
                    let count = Int(pcm.frameLength)
                    pcmBytes.append(UnsafeBufferPointer(start: ch0, count: count))
                } else if let ch16 = pcm.int16ChannelData?[0] {
                    let count = Int(pcm.frameLength)
                    let floats = (0..<count).map { Float(ch16[$0]) / 32768.0 }
                    floats.withUnsafeBufferPointer { buf in
                        pcmBytes.append(buf)
                    }
                }
            }
        }
    }

    private func writeConcatenated24kWav(clips: [(Data, AVAudioFormat, Double)], to outURL: URL) throws {
        let targetSR = 24000
        var samples: [Float] = []

        for (rawFloatData, fmt, pauseSec) in clips {
            let srcCount = rawFloatData.count / MemoryLayout<Float>.size
            if srcCount < 16 { continue }
            var floatArr = [Float](repeating: 0, count: srcCount)
            _ = floatArr.withUnsafeMutableBytes { rawFloatData.copyBytes(to: $0) }

            let srcSR = fmt.sampleRate > 0 ? fmt.sampleRate : 22050
            // Trim leading & trailing silence gently so pauses remain exact
            let threshold: Float = 0.008
            var first = 0
            while first < srcCount && abs(floatArr[first]) < threshold { first += 1 }
            var last = srcCount - 1
            while last > first && abs(floatArr[last]) < threshold { last -= 1 }
            let trimmed: [Float]
            if first < last {
                let s = max(0, first - 250)
                let e = min(srcCount, last + 450)
                trimmed = Array(floatArr[s..<e])
            } else {
                trimmed = floatArr
            }

            // Linear resample to 24kHz mono
            if abs(srcSR - Double(targetSR)) > 1.0 && trimmed.count > 2 {
                let newLen = max(1, Int(round(Double(trimmed.count) * Double(targetSR) / srcSR)))
                var resampled = [Float](repeating: 0, count: newLen)
                let ratio = Double(trimmed.count - 1) / Double(max(1, newLen - 1))
                for i in 0..<newLen {
                    let pos = Double(i) * ratio
                    let lo = Int(pos)
                    let hi = min(trimmed.count - 1, lo + 1)
                    let frac = Float(pos - Double(lo))
                    resampled[i] = trimmed[lo] * (1.0 - frac) + trimmed[hi] * frac
                }
                samples.append(contentsOf: resampled)
            } else {
                samples.append(contentsOf: trimmed)
            }

            let silenceFrames = Int(Double(targetSR) * pauseSec)
            if silenceFrames > 0 {
                samples.append(contentsOf: [Float](repeating: 0, count: silenceFrames))
            }
        }

        // Build standard 16-bit PCM RIFF WAV
        var wavData = Data()
        let dataBytes = samples.count * 2
        let riffSize = UInt32(36 + dataBytes).littleEndian
        let srLE = UInt32(targetSR).littleEndian
        let byteRateLE = UInt32(targetSR * 2).littleEndian
        let dataBytesLE = UInt32(dataBytes).littleEndian

        wavData.append("RIFF".data(using: .ascii)!)
        wavData.append(withUnsafeBytes(of: riffSize) { Data($0) })
        wavData.append("WAVEfmt ".data(using: .ascii)!)
        wavData.append(withUnsafeBytes(of: UInt32(16).littleEndian) { Data($0) })
        wavData.append(withUnsafeBytes(of: UInt16(1).littleEndian) { Data($0) })
        wavData.append(withUnsafeBytes(of: UInt16(1).littleEndian) { Data($0) })
        wavData.append(withUnsafeBytes(of: srLE) { Data($0) })
        wavData.append(withUnsafeBytes(of: byteRateLE) { Data($0) })
        wavData.append(withUnsafeBytes(of: UInt16(2).littleEndian) { Data($0) })
        wavData.append(withUnsafeBytes(of: UInt16(16).littleEndian) { Data($0) })
        wavData.append("data".data(using: .ascii)!)
        wavData.append(withUnsafeBytes(of: dataBytesLE) { Data($0) })

        var int16Samples = [Int16](repeating: 0, count: samples.count)
        for i in 0..<samples.count {
            let s = max(-1.0, min(1.0, samples[i]))
            int16Samples[i] = Int16(s * 32767.0)
        }
        int16Samples.withUnsafeBytes { wavData.append(contentsOf: $0) }
        try wavData.write(to: outURL)
    }

    private func convertWavToWebAudio(_ wavURL: URL) -> URL? {
        let ffmpegCandidates = ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"]
        if let ffmpeg = ffmpegCandidates.first(where: { FileManager.default.isExecutableFile(atPath: $0) }) {
            let mp3URL = wavURL.deletingPathExtension().appendingPathExtension("mp3")
            let p = Process()
            p.executableURL = URL(fileURLWithPath: ffmpeg)
            p.arguments = ["-y", "-i", wavURL.path, "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", "64k", mp3URL.path]
            try? p.run()
            p.waitUntilExit()
            if p.terminationStatus == 0 && FileManager.default.fileExists(atPath: mp3URL.path) {
                try? FileManager.default.removeItem(at: wavURL)
                return mp3URL
            }
        }
        // Native macOS AAC (.m4a) fallback via built-in /usr/bin/afconvert
        if FileManager.default.isExecutableFile(atPath: "/usr/bin/afconvert") {
            let m4aURL = wavURL.deletingPathExtension().appendingPathExtension("m4a")
            let p = Process()
            p.executableURL = URL(fileURLWithPath: "/usr/bin/afconvert")
            p.arguments = ["-f", "m4af", "-d", "aac", wavURL.path, m4aURL.path]
            try? p.run()
            p.waitUntilExit()
            if p.terminationStatus == 0 && FileManager.default.fileExists(atPath: m4aURL.path) {
                try? FileManager.default.removeItem(at: wavURL)
                return m4aURL
            }
        }
        return wavURL
    }

    private func runPythonSynth(py: String, script: URL, args: [String]) async throws -> String {
        try await withCheckedThrowingContinuation { cont in
            DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                let proc = Process()
                proc.executableURL = URL(fileURLWithPath: py)
                proc.arguments = [script.path] + args

                let pipe = Pipe()
                proc.standardOutput = pipe
                proc.standardError = pipe
                var resolvedOut = ""
                if let outIdx = args.firstIndex(of: "--out"), outIdx + 1 < args.count {
                    resolvedOut = args[outIdx + 1]
                }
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
    }

    // MARK: - Playback & Seek Controls
    private func loadAudioForPlayback(url: URL) {
        do {
            audioPlayer = try AVAudioPlayer(contentsOf: url)
            audioPlayer?.delegate = self
            audioPlayer?.prepareToPlay()
            audioDuration = audioPlayer?.duration ?? 0
            currentTimeSec = 0
            playbackProgress = 0
        } catch {
            errorMessage = "Audio playback init failed: \(error.localizedDescription)"
        }
    }

    func seek(by deltaSec: TimeInterval) {
        guard let p = audioPlayer, p.duration > 0 else { return }
        let target = max(0, min(p.duration, p.currentTime + deltaSec))
        p.currentTime = target
        currentTimeSec = target
        playbackProgress = target / p.duration
    }

    func seek(toFraction frac: Double) {
        guard let p = audioPlayer, p.duration > 0 else { return }
        let target = max(0, min(p.duration, p.duration * frac))
        p.currentTime = target
        currentTimeSec = target
        playbackProgress = target / p.duration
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
                    self.currentTimeSec = p.currentTime
                    self.playbackProgress = p.currentTime / p.duration
                }
            }
        }
    }

    func stopPlayback() {
        audioPlayer?.stop()
        audioPlayer?.currentTime = 0
        isPlaying = false
        currentTimeSec = 0
        playbackProgress = 0
        playTimer?.invalidate()
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in
            self.isPlaying = false
            self.currentTimeSec = 0
            self.playbackProgress = 0
            self.playTimer?.invalidate()
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in
            self.isLivePreviewSpeaking = false
        }
    }
}
