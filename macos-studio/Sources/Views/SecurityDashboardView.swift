import SwiftUI

final class SecurityUIModel: ObservableObject {
    @Published var passkeyLabel = "Htet MacBook Touch ID"
    @Published var registering = false
}

struct SecurityDashboardView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var ui = SecurityUIModel()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Security & macOS Touch ID Keychain Passkeys")
                            .font(.title2.bold())
                        Text("Status: \(appState.authMethod) · Registered Passkeys: \(appState.passkeyCount)")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    Spacer()
                    Button {
                        appState.privacyLocked = true
                    } label: {
                        Label("Lock Screen (Touch ID)", systemImage: "lock.fill")
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(StudioTheme.rosePrimary)
                }

                GroupBox("Register Hardware Touch ID Keychain Passkey on This Mac") {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("ဤ Mac ၏ Keychain (ECDSA P-256 + Touch ID Biometric) ဖြင့် Htet Studio တွင် ၁ ချက်နှိပ် Passkey Sign-In ချိတ်ဆက်နိုင်ပါသည်။")
                            .font(.caption)
                            .foregroundStyle(.secondary)

                        HStack {
                            TextField("Device Passkey Label", text: $ui.passkeyLabel)
                                .textFieldStyle(.roundedBorder)
                            Button {
                                ui.registering = true
                                Task {
                                    await appState.registerMacTouchIDPasskey(label: ui.passkeyLabel)
                                    ui.registering = false
                                }
                            } label: {
                                Label(ui.registering ? "Touch ID..." : "Add Mac Touch ID Passkey", systemImage: "touchid")
                            }
                            .buttonStyle(.borderedProminent)
                            .disabled(ui.registering || !appState.isAuthenticated)
                        }
                    }
                    .padding(6)
                }

                GroupBox("Registered Passkeys (\(appState.passkeys.count))") {
                    if appState.passkeys.isEmpty {
                        Text("No passkeys found or offline.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .padding(8)
                    } else {
                        VStack(spacing: 8) {
                            ForEach(appState.passkeys) { pk in
                                HStack {
                                    Image(systemName: "key.fill").foregroundStyle(Color(red: 0.72, green: 0.23, blue: 0.18))
                                    VStack(alignment: .leading) {
                                        Text(pk.label ?? "Passkey").font(.subheadline.bold())
                                        Text("ID: \(pk.id.prefix(18))… · Uses: \(pk.sign_count ?? 0)")
                                            .font(.caption2.monospaced())
                                            .foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                }
                                .padding(8)
                                .background(Color.primary.opacity(0.04), in: RoundedRectangle(cornerRadius: 10))
                            }
                        }
                        .padding(4)
                    }
                }

                GroupBox("Recent Intrusion & Access Radar (\(appState.securityAlerts.count))") {
                    if appState.securityAlerts.isEmpty {
                        Text("No recent security alerts.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .padding(8)
                    } else {
                        VStack(spacing: 6) {
                            ForEach(appState.securityAlerts.prefix(15)) { al in
                                HStack(alignment: .top) {
                                    Text((al.severity ?? "info").uppercased())
                                        .font(.caption2.bold())
                                        .padding(.horizontal, 6)
                                        .padding(.vertical, 2)
                                        .background(Color.orange.opacity(0.15), in: Capsule())
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(al.title ?? al.event ?? "Security Event").font(.caption.bold())
                                        Text("\(al.country ?? "") · \(al.ip ?? "") · \(al.details ?? "")")
                                            .font(.caption2)
                                            .foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                }
                                .padding(6)
                            }
                        }
                    }
                }
            }
            .padding(22)
        }
        .background(StudioTheme.windowBackdrop)
    }
}
