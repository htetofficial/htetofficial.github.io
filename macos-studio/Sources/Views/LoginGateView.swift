import SwiftUI

final class LoginFormModel: ObservableObject {
    @Published var password = ""
    @Published var passcode = ""
}

struct LoginGateView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var form = LoginFormModel()

    var body: some View {
        ZStack {
            StudioTheme.windowBackdrop.ignoresSafeArea()

            Circle()
                .fill(StudioTheme.rosePrimary.opacity(0.12))
                .frame(width: 460, height: 460)
                .blur(radius: 60)
                .offset(x: -260, y: -180)

            VStack(spacing: 22) {
                VStack(spacing: 10) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 20)
                            .fill(StudioTheme.heroGradient)
                            .frame(width: 64, height: 64)
                            .shadow(color: StudioTheme.rosePrimary.opacity(0.32), radius: 14, y: 6)
                        Image(systemName: "sparkles")
                            .font(.system(size: 28, weight: .bold))
                            .foregroundStyle(.white)
                    }
                    Text("🌸 Htet Studio — Rose Edition")
                        .font(.system(size: 28, weight: .bold, design: .serif))
                    Text("ကိုယ်ပိုင်စာရေးသားထုတ်ဝေရေး (MS Word Mode) · Canva Cover Studio · Built-in ရွှန်း (Shoon) Speech")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: 480)
                }

                if let err = appState.authError, !err.isEmpty {
                    HStack(spacing: 8) {
                        Image(systemName: "exclamationmark.triangle.fill")
                        Text(err).font(.caption)
                    }
                    .padding(12)
                    .frame(maxWidth: 430, alignment: .leading)
                    .background(Color.red.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
                    .foregroundStyle(.red)
                }

                VStack(spacing: 14) {
                    Button {
                        Task { await appState.signInWithTouchIDPasskey() }
                    } label: {
                        Label("Touch ID / Passkey ဖြင့် ဝင်ရောက်ရန်", systemImage: "touchid")
                            .font(.headline)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 8)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(Color(red: 0.16, green: 0.11, blue: 0.14))
                    .disabled(appState.isAuthenticating)

                    Text(TouchIDPasskeyEngine.shared.currentCredentialId() != nil
                         ? "🍎 ဤ Mac ၏ Touch ID Keychain Passkey အသင့်ရှိနေပါသည်"
                         : "💡 Password + PIN ဖြင့် ၁ ကြိမ်ဝင်ပြီး Security Tab တွင် ဤ Mac ၏ Touch ID ကို ချိတ်ဆက်နိုင်ပါသည်")
                        .font(.caption)
                        .foregroundStyle(.secondary)

                    Divider()

                    SecureField("Master Password (စကားဝှက်)", text: $form.password)
                        .textFieldStyle(.roundedBorder)
                    SecureField("6-Digit Security PIN", text: $form.passcode)
                        .textFieldStyle(.roundedBorder)

                    Button {
                        Task { await appState.signInWithPassword(password: form.password, passcode: form.passcode) }
                    } label: {
                        Text(appState.isAuthenticating ? "စစ်ဆေးနေပါသည်..." : "Unlock Studio with Password + PIN")
                            .font(.headline)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 7)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(StudioTheme.rosePrimary)
                    .disabled(form.password.isEmpty || form.passcode.isEmpty || appState.isAuthenticating)
                }
                .padding(24)
                .frame(maxWidth: 440)
                .roseGlassCard(cornerRadius: 22)

                HStack(spacing: 12) {
                    Button {
                        appState.selectedSection = .compose
                        appState.isAuthenticated = true
                        appState.authMethod = "Offline Local Mode"
                    } label: {
                        Label("MS Word Compose", systemImage: "doc.richtext.fill")
                    }
                    .buttonStyle(RibbonChipStyle())

                    Button {
                        appState.selectedSection = .design
                        appState.isAuthenticated = true
                        appState.authMethod = "Offline Local Mode"
                    } label: {
                        Label("Canva Cover Studio", systemImage: "paintpalette.fill")
                    }
                    .buttonStyle(RibbonChipStyle())

                    Button {
                        appState.selectedSection = .speech
                        appState.isAuthenticated = true
                        appState.authMethod = "Offline Local Mode"
                    } label: {
                        Label("Built-in ရွှန်း Speech", systemImage: "waveform")
                    }
                    .buttonStyle(RibbonChipStyle())
                }
            }
            .padding(32)
        }
    }
}
