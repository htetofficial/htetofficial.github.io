import Foundation
import Security
import LocalAuthentication
import CryptoKit

private extension Data {
    func base64URL() -> String {
        base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}

/// Hardware Keychain ECDSA P-256 + macOS Touch ID Passkey Engine compatible with htet.uk WebAuthn verification.
final class TouchIDPasskeyEngine {
    static let shared = TouchIDPasskeyEngine()

    private let tagPrefix = "org.htetofficial.studio.native.passkey."
    private let credIdKey = "HtetStudioMacPasskeyCredId"
    private let signCountKey = "HtetStudioMacPasskeySignCount"

    func currentCredentialId() -> String? {
        guard let cid = UserDefaults.standard.string(forKey: credIdKey), !cid.isEmpty else { return nil }
        return loadPrivateKey(credId: cid) != nil ? cid : nil
    }

    func hasMatchingKey(allowIds: [String]?) -> String? {
        guard let cid = currentCredentialId() else { return nil }
        if let allow = allowIds, !allow.isEmpty {
            return allow.contains(cid) ? cid : nil
        }
        return cid
    }

    func authenticateWithTouchID(reason: String) async throws {
        let ctx = LAContext()
        ctx.localizedCancelTitle = "Cancel"
        var err: NSError?
        let policy: LAPolicy = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err)
            ? .deviceOwnerAuthenticationWithBiometrics
            : .deviceOwnerAuthentication

        guard ctx.canEvaluatePolicy(policy, error: &err) else {
            throw NSError(domain: "HtetTouchID", code: -1, userInfo: [NSLocalizedDescriptionKey: err?.localizedDescription ?? "Touch ID unavailable on this Mac"])
        }

        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
            ctx.evaluatePolicy(policy, localizedReason: reason) { ok, evalErr in
                if ok {
                    cont.resume()
                } else {
                    cont.resume(throwing: evalErr ?? NSError(domain: "HtetTouchID", code: -2, userInfo: [NSLocalizedDescriptionKey: "Touch ID cancelled"]))
                }
            }
        }
    }

    func buildRegistrationCredential(challenge: String, label: String) async throws -> [String: Any] {
        try await authenticateWithTouchID(reason: "Register Touch ID Passkey (\(label)) for Htet Studio")

        if let old = UserDefaults.standard.string(forKey: credIdKey) {
            deletePrivateKey(credId: old)
        }
        var rawBytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, rawBytes.count, &rawBytes) == errSecSuccess else {
            throw NSError(domain: "HtetPasskey", code: 1, userInfo: [NSLocalizedDescriptionKey: "Secure random generation failed"])
        }
        let credId = Data(rawBytes).base64URL()
        let tagData = (tagPrefix + credId).data(using: .utf8)!

        let attrs: [String: Any] = [
            kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
            kSecAttrKeySizeInBits as String: 256,
            kSecPrivateKeyAttrs as String: [
                kSecAttrIsPermanent as String: true,
                kSecAttrApplicationTag as String: tagData,
                kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            ]
        ]

        var keyErr: Unmanaged<CFError>?
        guard let privKey = SecKeyCreateRandomKey(attrs as CFDictionary, &keyErr),
              let pubKey = SecKeyCopyPublicKey(privKey),
              let rawPub = SecKeyCopyExternalRepresentation(pubKey, &keyErr) as Data? else {
            throw keyErr?.takeRetainedValue() ?? NSError(domain: "HtetPasskey", code: 2, userInfo: [NSLocalizedDescriptionKey: "Keychain key creation failed"])
        }

        let spkiPrefix = Data([
            0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
            0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00
        ])
        var spki = Data()
        spki.append(spkiPrefix)
        spki.append(rawPub)

        let clientObj: [String: Any] = [
            "type": "webauthn.create",
            "challenge": challenge,
            "origin": "https://htet.uk",
            "crossOrigin": false
        ]
        let cdData = try JSONSerialization.data(withJSONObject: clientObj)

        UserDefaults.standard.set(credId, forKey: credIdKey)
        UserDefaults.standard.set(0, forKey: signCountKey)

        return [
            "id": credId,
            "rawId": credId,
            "type": "public-key",
            "response": [
                "clientDataJSON": cdData.base64URL(),
                "publicKey": spki.base64URL(),
                "publicKeyAlgorithm": -7,
                "transports": ["internal"]
            ]
        ]
    }

    func buildAssertionCredential(challenge: String, rpId: String, allowIds: [String]?) async throws -> [String: Any] {
        guard let credId = hasMatchingKey(allowIds: allowIds),
              let privKey = loadPrivateKey(credId: credId) else {
            throw NSError(domain: "HtetPasskey", code: 404, userInfo: [NSLocalizedDescriptionKey: "ဤ Mac တွင် Touch ID Keychain Passkey မချိတ်ဆက်ရသေးပါ — Master Password + PIN ဖြင့် ၁ ကြိမ်ဝင်ပြီး Security Tab တွင် Add Touch ID Passkey နှိပ်ပါ"])
        }

        try await authenticateWithTouchID(reason: "Sign in to Htet Studio with Touch ID")

        let nextCount = UInt32(UserDefaults.standard.integer(forKey: signCountKey) + 1)
        UserDefaults.standard.set(Int(nextCount), forKey: signCountKey)

        let rpHash = Data(SHA256.hash(data: Data(rpId.utf8)))
        var authData = Data()
        authData.append(rpHash)
        authData.append(0x05) // UP + UV
        var be = nextCount.bigEndian
        withUnsafeBytes(of: &be) { authData.append(contentsOf: $0) }

        let clientObj: [String: Any] = [
            "type": "webauthn.get",
            "challenge": challenge,
            "origin": "https://htet.uk",
            "crossOrigin": false
        ]
        let cdData = try JSONSerialization.data(withJSONObject: clientObj)
        let cdHash = Data(SHA256.hash(data: cdData))

        var payload = Data()
        payload.append(authData)
        payload.append(cdHash)

        var sigErr: Unmanaged<CFError>?
        guard let sig = SecKeyCreateSignature(privKey, .ecdsaSignatureMessageX962SHA256, payload as CFData, &sigErr) as Data? else {
            throw sigErr?.takeRetainedValue() ?? NSError(domain: "HtetPasskey", code: 3, userInfo: [NSLocalizedDescriptionKey: "Keychain signature failed"])
        }

        return [
            "id": credId,
            "rawId": credId,
            "type": "public-key",
            "response": [
                "clientDataJSON": cdData.base64URL(),
                "authenticatorData": authData.base64URL(),
                "signature": sig.base64URL()
            ]
        ]
    }

    private func loadPrivateKey(credId: String) -> SecKey? {
        let tagData = (tagPrefix + credId).data(using: .utf8)!
        let q: [String: Any] = [
            kSecClass as String: kSecClassKey,
            kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
            kSecAttrApplicationTag as String: tagData,
            kSecReturnRef as String: true
        ]
        var item: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &item) == errSecSuccess else { return nil }
        return (item as! SecKey)
    }

    private func deletePrivateKey(credId: String) {
        let tagData = (tagPrefix + credId).data(using: .utf8)!
        let q: [String: Any] = [kSecClass as String: kSecClassKey, kSecAttrApplicationTag as String: tagData]
        SecItemDelete(q as CFDictionary)
    }
}
