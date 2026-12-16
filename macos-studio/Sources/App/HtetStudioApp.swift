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
            .frame(minWidth: 1060, minHeight: 700)
            .overlay(alignment: .top) {
                if let toast = appState.toastMessage {
                    Text(toast)
                        .font(.callout.bold())
                        .padding(.horizontal, 16)
                        .padding(.vertical, 8)
                        .background(.ultraThinMaterial, in: Capsule())
                        .shadow(radius: 8)
                        .padding(.top, 12)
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
                Button("Save Draft to htet.uk") {
                    Task { await appState.saveCurrentDraft() }
                }
                .keyboardShortcut("s", modifiers: .command)
                Divider()
                Button("Compose Desk") { appState.selectedSection = .compose }
                    .keyboardShortcut("1", modifiers: .command)
                Button("Canva Cover & Design Studio") { appState.selectedSection = .design }
                    .keyboardShortcut("2", modifiers: .command)
                Button("Nara Shoon Speech Studio") { appState.selectedSection = .speech }
                    .keyboardShortcut("3", modifiers: .command)
                Button("Content Library") { appState.selectedSection = .library }
                    .keyboardShortcut("4", modifiers: .command)
                Button("Security & Touch ID") { appState.selectedSection = .security }
                    .keyboardShortcut("5", modifiers: .command)
                Divider()
                Button("Lock Screen (Touch ID)") { appState.privacyLocked = true }
                    .keyboardShortcut("l", modifiers: [.command, .shift])
            }
        }

        MenuBarExtra("Htet Studio", systemImage: "paintbrush.pointed.fill") {
            Button("Open Htet Studio") {
                NSApp.activate(ignoringOtherApps: true)
            }
            Button("New Draft") {
                appState.newBlankDraft()
                NSApp.activate(ignoringOtherApps: true)
            }
            Button("Canva Cover Studio") {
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
            List(StudioSection.allCases, selection: $appState.selectedSection) { section in
                NavigationLink(value: section) {
                    HStack {
                        Label(section.rawValue, systemImage: section.icon)
                        Spacer()
                        if !section.badgeText.isEmpty {
                            Text(section.badgeText)
                                .font(.caption2.bold())
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(Color.accentColor.opacity(0.16), in: Capsule())
                        }
                    }
                }
            }
            .navigationTitle("Htet Studio")
            .safeAreaInset(edge: .bottom) {
                VStack(alignment: .leading, spacing: 6) {
                    Divider()
                    HStack {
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
                        .font(.caption2)
                        .buttonStyle(.link)
                    }
                    .padding(.horizontal, 12)
                    .padding(.bottom, 8)
                }
            }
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
                    .foregroundStyle(Color(red: 0.72, green: 0.23, blue: 0.18))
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
            }
        }
    }
}
