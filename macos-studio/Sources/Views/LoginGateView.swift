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
            LinearGradient(
                colors: [Color(nsColor: .windowBackgroundColor), Color(red: 0.72, green: 0.23, blue: 0.18).opacity(0.08)],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            .ignoresSafeArea()

            VStack(spacing: 22) {
                VStack(spacing: 10) {
                    Image(systemName: "shield.lefthalf.filled.badge.checkmark")
                        .font(.system(size: 46))
                        .foregroundStyle(Color(red: 0.72, green: 0.23, blue: 0.18))
                    Text("Htet Studio — Native macOS")
                        .font(.system(size: 28, weight: .bold, design: .serif))
                    Text("တစ်ဦးတည်းအသုံးပြုခွင့်ရှိသော ကိုယ်ပိုင်စာရေးသားထုတ်ဝေရေး၊ Canva Design Studio နှင့် Nara Shoon Speech Engine")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: 440)
                }

                if let err = appState.authError, !err.isEmpty {
                    HStack(spacing: 8) {
                        Image(systemName: "exclamationmark.triangle.fill")
                        Text(err).font(.caption)
                    }
                    .padding(12)
                    .frame(maxWidth: 420, alignment: .leading)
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
                    .tint(Color(red: 0.14, green: 0.13, blue: 0.12))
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
                    .tint(Color(red: 0.72, green: 0.23, blue: 0.18))
                    .disabled(form.password.isEmpty || form.passcode.isEmpty || appState.isAuthenticating)
                }
                .padding(24)
                .frame(maxWidth: 430)
                .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
                .overlay(RoundedRectangle(cornerRadius: 20).stroke(.primary.opacity(0.08)))

                // Direct Offline Access to Native Tools (Canva Cover Designer & Built-in Shoon Speech!)
                HStack(spacing: 12) {
                    Button {
                        appState.selectedSection = .design
                        appState.isAuthenticated = true
                        appState.authMethod = "Offline Local Mode"
                    } label: {
                        Label("Offline Canva Design Studio", systemImage: "paintpalette.fill")
                    }
                    .buttonStyle(.bordered)

                    Button {
                        appState.selectedSection = .speech
                        appState.isAuthenticated = true
                        appState.authMethod = "Offline Local Mode"
                    } label: {
                        Label("Built-in ရွှန်း (Shoon) Speech", systemImage: "waveform")
                    }
                    .buttonStyle(.bordered)
                }
                .font(.caption)
            }
            .padding(32)
        }
    }
}
