import Foundation
import SwiftUI

@MainActor
final class AppState: ObservableObject {
    @Published var isAuthenticated = false
    @Published var authMethod = "Sign In"
    @Published var passkeyCount = 0
    @Published var authError: String?
    @Published var isAuthenticating = false
    @Published var privacyLocked = false

    @Published var selectedSection: StudioSection = .compose
    @Published var toastMessage: String?

    // Cloud Library Data
    @Published var articles: [ContentItem] = []
    @Published var posts: [ContentItem] = []
    @Published var publications: [ContentItem] = []
    @Published var mediaItems: [MediaRecord] = []
    @Published var passkeys: [PasskeyRecord] = []
    @Published var securityAlerts: [SecurityAlertRecord] = []
    @Published var isLoadingLibrary = false

    // Compose Draft State (Full Research & Editorial Metadata)
    @Published var editingId: String?
    @Published var composeKind: LibraryKind = .articles
    @Published var draftTitleMm: String = ""
    @Published var draftTitleEn: String = ""
    @Published var draftExcerptMm: String = ""
    @Published var draftExcerptEn: String = ""
    @Published var draftBodyMm: String = ""
    @Published var draftBodyEn: String = ""
    @Published var draftSlug: String = ""
    @Published var draftCategoryMm: String = ""
    @Published var draftCategoryEn: String = ""
    @Published var draftMethodologyMm: String = ""
    @Published var draftReferencesText: String = ""
    @Published var draftPubHistory: String = ""
    @Published var draftDoi: String = ""
    @Published var draftStatus: String = "draft"
    @Published var draftCoverUrl: String = ""
    @Published var draftAudioUrl: String = ""
    @Published var draftTags: String = ""
    @Published var isSavingDraft = false

    var speechEngine = NaraSpeechEngine()

    var draftReferencesList: [String] {
        draftReferencesText.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    }

    func showToast(_ msg: String) {
        toastMessage = msg
        Task {
            try? await Task.sleep(for: .seconds(4))
            if self.toastMessage == msg {
                self.toastMessage = nil
            }
        }
    }

    func checkSession() async {
        do {
            let sess: AuthSessionResponse = try await StudioAPIClient.shared.request("/api/auth/session")
            isAuthenticated = sess.authenticated
            authMethod = sess.method ?? "Session"
            passkeyCount = sess.passkeyCount ?? 0
            if isAuthenticated {
                await refreshWorkspace()
            }
        } catch {
            isAuthenticated = false
        }
    }

    func signInWithPassword(password: String, passcode: String) async {
        authError = nil
        isAuthenticating = true
        defer { isAuthenticating = false }
        do {
            let res: GenericOkResponse = try await StudioAPIClient.shared.request(
                "/api/auth/login",
                method: "POST",
                jsonBody: ["password": password, "passcode": passcode]
            )
            isAuthenticated = true
            authMethod = res.method ?? "password+pin"
            showToast("✨ Htet Studio ကို ဖွင့်လှစ်ပြီးပါပြီ ✓")
            await refreshWorkspace()
        } catch {
            authError = error.localizedDescription
        }
    }

    func signInWithTouchIDPasskey() async {
        authError = nil
        isAuthenticating = true
        defer { isAuthenticating = false }
        do {
            let optData = try await StudioAPIClient.shared.rawRequest("/api/auth/passkey/login-options", method: "POST", jsonBody: [:])
            guard let optJson = try JSONSerialization.jsonObject(with: optData) as? [String: Any],
                  let chalId = optJson["challengeId"] as? String,
                  let options = optJson["options"] as? [String: Any],
                  let challenge = options["challenge"] as? String else {
                throw NSError(domain: "HtetPasskey", code: 500, userInfo: [NSLocalizedDescriptionKey: "Invalid login options"])
            }
            let rpId = (options["rpId"] as? String) ?? "htet.uk"
            let allowIds = (options["allowCredentials"] as? [[String: Any]])?.compactMap { $0["id"] as? String }
            let cred = try await TouchIDPasskeyEngine.shared.buildAssertionCredential(challenge: challenge, rpId: rpId, allowIds: allowIds)

            let v: GenericOkResponse = try await StudioAPIClient.shared.request(
                "/api/auth/passkey/login-verify",
                method: "POST",
                jsonBody: ["challengeId": chalId, "credential": cred]
            )
            isAuthenticated = true
            authMethod = v.method ?? "passkey:Mac Touch ID"
            showToast("Touch ID Passkey ဖြင့် ဝင်ရောက်ပြီးပါပြီ ✓")
            await refreshWorkspace()
        } catch {
            authError = error.localizedDescription
        }
    }

    func registerMacTouchIDPasskey(label: String) async {
        do {
            let cleanLabel = label.trimmingCharacters(in: .whitespacesAndNewlines)
            let finalLabel = cleanLabel.isEmpty ? "Htet Studio Mac Native Touch ID" : cleanLabel
            let optData = try await StudioAPIClient.shared.rawRequest(
                "/api/auth/passkey/register-options",
                method: "POST",
                jsonBody: ["label": finalLabel]
            )
            guard let optJson = try JSONSerialization.jsonObject(with: optData) as? [String: Any],
                  let chalId = optJson["challengeId"] as? String,
                  let options = optJson["options"] as? [String: Any],
                  let challenge = options["challenge"] as? String else {
                throw NSError(domain: "HtetPasskey", code: 500, userInfo: [NSLocalizedDescriptionKey: "Invalid registration options"])
            }

            let cred = try await TouchIDPasskeyEngine.shared.buildRegistrationCredential(challenge: challenge, label: finalLabel)
            let _: GenericOkResponse = try await StudioAPIClient.shared.request(
                "/api/auth/passkey/register-verify",
                method: "POST",
                jsonBody: ["challengeId": chalId, "label": finalLabel, "credential": cred]
            )
            showToast("🍎 Touch ID Passkey (\(finalLabel)) ချိတ်ဆက်ပြီးပါပြီ ✓")
            await refreshSecurity()
        } catch {
            showToast("Passkey Register Error: \(error.localizedDescription)")
        }
    }

    func signOut() async {
        _ = try? await StudioAPIClient.shared.rawRequest("/api/auth/logout", method: "POST", jsonBody: [:])
        isAuthenticated = false
    }

    func refreshWorkspace() async {
        await refreshLibrary()
        await refreshMedia()
        await refreshSecurity()
    }

    func refreshLibrary() async {
        isLoadingLibrary = true
        defer { isLoadingLibrary = false }
        do {
            let res: AdminItemsResponse = try await StudioAPIClient.shared.request("/api/admin/items")
            articles = res.articles ?? []
            posts = res.posts ?? []
            publications = res.publications ?? []
        } catch {
            showToast("Library load error: \(error.localizedDescription)")
        }
    }

    func refreshMedia() async {
        do {
            let res: MediaListResponse = try await StudioAPIClient.shared.request("/api/admin/media")
            mediaItems = res.items ?? []
        } catch {}
    }

    func refreshSecurity() async {
        do {
            let pk: PasskeysResponse = try await StudioAPIClient.shared.request("/api/admin/passkeys")
            passkeys = pk.passkeys ?? []
            passkeyCount = passkeys.count
            let al: AlertsResponse = try await StudioAPIClient.shared.request("/api/admin/security/intrusions?limit=30")
            securityAlerts = al.alerts ?? []
        } catch {}
    }

    func loadItem(_ item: ContentItem, kind: LibraryKind) {
        composeKind = kind
        editingId = item.id
        draftTitleMm = item.title_mm ?? ""
        draftTitleEn = item.title_en ?? ""
        draftExcerptMm = item.excerpt_mm ?? ""
        draftExcerptEn = item.excerpt_en ?? ""
        draftBodyMm = item.content_mm ?? ""
        draftBodyEn = item.content_en ?? ""
        draftSlug = item.slug ?? item.id
        draftCategoryMm = item.category_mm ?? ""
        draftCategoryEn = item.category_en ?? ""
        draftMethodologyMm = item.methodology_mm ?? ""
        draftReferencesText = (item.references ?? []).joined(separator: "\n")
        draftPubHistory = item.publication_history ?? ""
        draftDoi = item.doi_issn ?? ""
        draftStatus = item.status ?? "draft"
        draftCoverUrl = item.image ?? item.cover_image ?? ""
        draftAudioUrl = item.audio_url ?? ""
        draftTags = (item.tags ?? []).joined(separator: ", ")
        selectedSection = .compose
        showToast("Loaded \"\(item.displayTitle)\" into MS Word Compose ✓")
    }

    func newBlankDraft() {
        editingId = nil
        draftTitleMm = ""
        draftTitleEn = ""
        draftExcerptMm = ""
        draftExcerptEn = ""
        draftBodyMm = ""
        draftBodyEn = ""
        draftSlug = ""
        draftCategoryMm = ""
        draftCategoryEn = ""
        draftMethodologyMm = ""
        draftReferencesText = ""
        draftPubHistory = ""
        draftDoi = ""
        draftStatus = "draft"
        draftCoverUrl = ""
        draftAudioUrl = ""
        draftTags = ""
        selectedSection = .compose
        showToast("New Blank Draft Ready ✓")
    }

    func saveCurrentDraft() async {
        guard !draftTitleMm.trimmingCharacters(in: .whitespaces).isEmpty else {
            showToast("ခေါင်းစဉ် (Title MM) ထည့်သွင်းပေးပါ")
            return
        }
        guard !authMethod.contains("Offline") else {
            showToast("Cloud Save လုပ်ရန် Sign In ဝင်ရန် လိုအပ်ပါသည်")
            return
        }
        isSavingDraft = true
        defer { isSavingDraft = false }

        let tagsArr = draftTags.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        var body: [String: Any] = [
            "title_mm": draftTitleMm,
            "title_en": draftTitleEn,
            "excerpt_mm": draftExcerptMm,
            "excerpt_en": draftExcerptEn,
            "content_mm": draftBodyMm,
            "content_en": draftBodyEn,
            "slug": draftSlug.isEmpty ? UUID().uuidString.prefix(8).lowercased() : draftSlug,
            "category_mm": draftCategoryMm,
            "category_en": draftCategoryEn,
            "methodology_mm": draftMethodologyMm,
            "references": draftReferencesList,
            "publication_history": draftPubHistory,
            "doi_issn": draftDoi,
            "status": draftStatus,
            "image": draftCoverUrl,
            "audio_url": draftAudioUrl,
            "tags": tagsArr,
            "date": ISO8601DateFormatter().string(from: Date()).prefix(10).description
        ]
        if let eid = editingId, !eid.isEmpty {
            body["id"] = eid
        }

        do {
            let res: GenericOkResponse = try await StudioAPIClient.shared.request("/api/admin/\(composeKind.rawValue)", method: "POST", jsonBody: body)
            if let nid = res.id { editingId = nid }
            showToast("Saved \(draftStatus.uppercased()) to htet.uk ✓")
            await refreshLibrary()
        } catch {
            showToast("Save Error: \(error.localizedDescription)")
        }
    }
}
