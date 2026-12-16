import SwiftUI
import AppKit

@main
struct HtetStudioNativeApp: App {
    @StateObject private var appState = AppState()

    var body: some Scene {
        WindowGroup("Htet Studio") {
            Group {
                if CommandLine.arguments.contains("--smoke-check") {
                    Text("HTET_STUDIO_NATIVE_SMOKE_OK")
                        .onAppear {
                            if let idx = CommandLine.arguments.firstIndex(of: "--render-out"),
                               idx + 1 < CommandLine.arguments.count {
                                let outUrl = URL(fileURLWithPath: CommandLine.arguments[idx + 1])
                                let tpl = DesignCanvasRenderer.editorialTemplates[0]
                                let layers = tpl.buildLayers(1600, 900, "အာဏာရှင်စနစ်မှ လွတ်မြောက်ခြင်းနှင့် နေ့စဉ်ဘဝ", "Feminist Political Philosophy · Htet Official", "Research Essay")
                                let img = DesignCanvasRenderer.renderImage(size: CGSize(width: 1600, height: 900), useGradient: true, colorA: tpl.gradientStart, colorB: tpl.gradientEnd, angleDegrees: tpl.angleDegrees, bgPhotoData: nil, bgScrimOpacity: 0, layers: layers)
                                if let png = DesignCanvasRenderer.pngData(from: img) {
                                    try? png.write(to: outUrl)
                                }
                            }
                            print("HTET_STUDIO_MAC_SMOKE_OK")
                            NSApp.terminate(nil)
                        }
                } else if appState.isAuthenticated {
                    MainWorkspaceView()
                        .environmentObject(appState)
                } else {
                    LoginGateView()
                        .environmentObject(appState)
                }
            }
            .frame(minWidth: 1180, minHeight: 740)
            .accentColor(StudioTheme.rosePrimary)
            .overlay(alignment: .top) {
                if let toast = appState.toastMessage {
                    Text(toast)
                        .font(.callout.bold())
                        .foregroundStyle(.white)
                        .padding(.horizontal, 18)
                        .padding(.vertical, 9)
                        .background(StudioTheme.heroGradient, in: Capsule())
                        .shadow(color: StudioTheme.rosePrimary.opacity(0.3), radius: 12, y: 4)
                        .padding(.top, 14)
                        .transition(.move(edge: .top).combined(with: .opacity))
                }
            }
            .overlay {
                if appState.privacyLocked {
                    PrivacyLockVeilView()
                        .environmentObject(appState)
                }
            }
            .task {
                if !CommandLine.arguments.contains("--smoke-check") {
                    await appState.checkSession()
                }
            }
        }
        .commands {
            CommandMenu("Studio") {
                Button("New Blank Draft") { appState.newBlankDraft() }
                    .keyboardShortcut("n", modifiers: .command)
                Button("Save & Publish Draft") {
                    Task { await appState.saveCurrentDraft() }
                }
                .keyboardShortcut("s", modifiers: .command)
                Divider()
                Button("MS Word Compose") { appState.selectedSection = .compose }
                    .keyboardShortcut("1", modifiers: .command)
                Button("Canva Design Studio") { appState.selectedSection = .design }
                    .keyboardShortcut("2", modifiers: .command)
                Button("ရွှန်း (Shoon) Speech") { appState.selectedSection = .speech }
                    .keyboardShortcut("3", modifiers: .command)
                Button("Articles & Library") { appState.selectedSection = .library }
                    .keyboardShortcut("4", modifiers: .command)
                Button("Media Gallery") { appState.selectedSection = .media }
                    .keyboardShortcut("5", modifiers: .command)
                Button("AI Writing Copilot") { appState.selectedSection = .aiAssistant }
                    .keyboardShortcut("6", modifiers: .command)
                Button("Analytics & Calendar") { appState.selectedSection = .analytics }
                    .keyboardShortcut("7", modifiers: .command)
                Button("Security & Touch ID") { appState.selectedSection = .security }
                    .keyboardShortcut("8", modifiers: .command)
                Divider()
                Button("Lock Screen (Touch ID)") { appState.privacyLocked = true }
                    .keyboardShortcut("l", modifiers: [.command, .shift])
            }
        }

        MenuBarExtra("Htet Studio", systemImage: "paintbrush.pointed.fill") {
            Button("Open Htet Studio") { NSApp.activate(ignoringOtherApps: true) }
            Button("New MS Word Draft") {
                appState.newBlankDraft()
                NSApp.activate(ignoringOtherApps: true)
            }
            Button("Canva Design Studio") {
                appState.isAuthenticated = true
                appState.selectedSection = .design
                NSApp.activate(ignoringOtherApps: true)
            }
            Button("Built-in ရွှန်း (Shoon) Speech") {
                appState.isAuthenticated = true
                appState.selectedSection = .speech
                NSApp.activate(ignoringOtherApps: true)
            }
            Divider()
            Button("Quit Htet Studio") { NSApp.terminate(nil) }
        }
    }
}

struct MainWorkspaceView: View {
    @EnvironmentObject var appState: AppState

    var body: some View {
        NavigationSplitView {
            VStack(spacing: 0) {
                // Feminine Rose Brand Header Card inside Sidebar
                HStack(spacing: 10) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 12)
                            .fill(StudioTheme.heroGradient)
                            .frame(width: 38, height: 38)
                        Text("ထက်")
                            .font(.system(size: 14, weight: .bold))
                            .foregroundStyle(.white)
                    }
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Htet Studio")
                            .font(.system(size: 16, weight: .bold, design: .serif))
                        Text("🌸 Rose Editorial Desk")
                            .font(.caption2)
                            .foregroundStyle(StudioTheme.roseDeep)
                    }
                    Spacer()
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 12)

                Divider()

                // Wide, Never-Truncated Feminine Pill Navigation Items
                ScrollView {
                    VStack(spacing: 5) {
                        ForEach(StudioSection.allCases) { section in
                            let isSel = appState.selectedSection == section
                            Button {
                                appState.selectedSection = section
                            } label: {
                                HStack(spacing: 10) {
                                    Image(systemName: section.icon)
                                        .font(.system(size: 14, weight: .semibold))
                                        .foregroundStyle(isSel ? .white : StudioTheme.rosePrimary)
                                        .frame(width: 20)
                                    Text(section.rawValue)
                                        .font(.system(size: 13, weight: isSel ? .bold : .medium))
                                        .foregroundStyle(isSel ? .white : .primary)
                                        .lineLimit(1)
                                    Spacer()
                                    if !section.badgeText.isEmpty {
                                        Text(section.badgeText)
                                            .font(.caption2.bold())
                                            .padding(.horizontal, 7)
                                            .padding(.vertical, 2)
                                            .foregroundStyle(isSel ? .white : StudioTheme.roseDeep)
                                            .background(isSel ? Color.white.opacity(0.24) : StudioTheme.rosePrimary.opacity(0.12), in: Capsule())
                                    }
                                }
                                .padding(.horizontal, 11)
                                .padding(.vertical, 9)
                                .background(
                                    isSel
                                    ? AnyShapeStyle(StudioTheme.heroGradient)
                                    : AnyShapeStyle(Color.clear),
                                    in: RoundedRectangle(cornerRadius: 11)
                                )
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(10)
                }

                Spacer()
                Divider()

                // Bottom Auth Pill
                HStack(spacing: 8) {
                    Circle()
                        .fill(appState.authMethod.contains("Offline") ? Color.orange : Color.green)
                        .frame(width: 8, height: 8)
                    Text(appState.authMethod)
                        .font(.caption2)
                        .lineLimit(1)
                    Spacer()
                    Button("Sign Out") {
                        Task { await appState.signOut() }
                    }
                    .font(.caption2.bold())
                    .foregroundStyle(StudioTheme.roseDeep)
                    .buttonStyle(.plain)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
            }
            .navigationSplitViewColumnWidth(min: 235, ideal: 250, max: 280)
            .background(StudioTheme.blushBgLight.opacity(0.85))
        } detail: {
            switch appState.selectedSection {
            case .compose:
                ComposeEditorView()
            case .design:
                CanvaDesignStudioView()
            case .speech:
                SpeechStudioView(engine: appState.speechEngine)
            case .library:
                LibraryBrowserView()
            case .media:
                MediaGalleryView()
            case .aiAssistant:
                AICopilotView()
            case .analytics:
                AnalyticsCalendarView()
            case .security:
                SecurityDashboardView()
            }
        }
    }
}

final class LockVeilModel: ObservableObject {
    @Published var unlockError: String?
}

struct PrivacyLockVeilView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var model = LockVeilModel()

    var body: some View {
        ZStack {
            Rectangle().fill(.ultraThickMaterial).ignoresSafeArea()
            VStack(spacing: 16) {
                Image(systemName: "touchid")
                    .font(.system(size: 52))
                    .foregroundStyle(StudioTheme.rosePrimary)
                Text("Htet Studio Locked").font(.title.bold())
                Text("Use Touch ID or your Mac Password to resume").foregroundStyle(.secondary)
                if let e = model.unlockError {
                    Text(e).font(.caption).foregroundStyle(.red)
                }
                Button("Unlock with Touch ID") {
                    Task {
                        do {
                            try await TouchIDPasskeyEngine.shared.authenticateWithTouchID(reason: "Unlock Htet Studio")
                            appState.privacyLocked = false
                            model.unlockError = nil
                        } catch {
                            model.unlockError = error.localizedDescription
                        }
                    }
                }
                .buttonStyle(.borderedProminent)
                .tint(StudioTheme.rosePrimary)
            }
        }
    }
}
