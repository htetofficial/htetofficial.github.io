import Foundation

final class StudioAPIClient {
    static let shared = StudioAPIClient()
    private let baseURL = URL(string: "https://htet.uk")!

    private lazy var session: URLSession = {
        let cfg = URLSessionConfiguration.default
        cfg.httpCookieStorage = HTTPCookieStorage.shared
        cfg.httpShouldSetCookies = true
        cfg.timeoutIntervalForRequest = 30
        return URLSession(configuration: cfg)
    }()

    func request<T: Decodable>(_ path: String, method: String = "GET", jsonBody: Any? = nil, stepUpToken: String? = nil) async throws -> T {
        let data = try await rawRequest(path, method: method, jsonBody: jsonBody, stepUpToken: stepUpToken)
        return try JSONDecoder().decode(T.self, from: data)
    }

    func rawRequest(_ path: String, method: String = "GET", jsonBody: Any? = nil, stepUpToken: String? = nil) async throws -> Data {
        guard let url = URL(string: path, relativeTo: baseURL) else {
            throw NSError(domain: "HtetAPI", code: 400, userInfo: [NSLocalizedDescriptionKey: "Invalid API path"])
        }
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("https://htet.uk", forHTTPHeaderField: "Origin")
        req.setValue("HtetStudio", forHTTPHeaderField: "X-Requested-With")
        req.setValue("HtetStudioNativeMac/3.0", forHTTPHeaderField: "User-Agent")
        if let st = stepUpToken, !st.isEmpty {
            req.setValue(st, forHTTPHeaderField: "X-Studio-StepUp")
        }
        if let body = jsonBody {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }

        let (data, resp) = try await session.data(for: req)
        let http = resp as? HTTPURLResponse
        let code = http?.statusCode ?? 200
        if code < 200 || code >= 300 {
            if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let msg = obj["error"] as? String {
                throw NSError(domain: "HtetAPI", code: code, userInfo: [NSLocalizedDescriptionKey: msg])
            }
            throw NSError(domain: "HtetAPI", code: code, userInfo: [NSLocalizedDescriptionKey: "HTTP \(code)"])
        }
        return data
    }

    func uploadFileToR2(data: Data, filename: String, mimeType: String, kind: String = "image", isPrivate: Bool = false) async throws -> String {
        guard let url = URL(string: "/api/admin/media", relativeTo: baseURL) else {
            throw NSError(domain: "HtetAPI", code: 400, userInfo: [NSLocalizedDescriptionKey: "Invalid media endpoint"])
        }
        let boundary = "Boundary-\(UUID().uuidString)"
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("https://htet.uk", forHTTPHeaderField: "Origin")
        req.setValue("HtetStudio", forHTTPHeaderField: "X-Requested-With")
        req.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")

        var body = Data()
        func appendField(_ name: String, _ value: String) {
            body.append("--\(boundary)\r\n".data(using: .utf8)!)
            body.append("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n".data(using: .utf8)!)
            body.append("\(value)\r\n".data(using: .utf8)!)
        }
        appendField("kind", kind)
        if isPrivate { appendField("private", "1") }

        body.append("--\(boundary)\r\n".data(using: .utf8)!)
        body.append("Content-Disposition: form-data; name=\"file\"; filename=\"\(filename)\"\r\n".data(using: .utf8)!)
        body.append("Content-Type: \(mimeType)\r\n\r\n".data(using: .utf8)!)
        body.append(data)
        body.append("\r\n--\(boundary)--\r\n".data(using: .utf8)!)
        req.httpBody = body

        let (respData, resp) = try await session.data(for: req)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 200
        if code < 200 || code >= 300 {
            if let obj = try? JSONSerialization.jsonObject(with: respData) as? [String: Any],
               let msg = obj["error"] as? String {
                throw NSError(domain: "HtetAPI", code: code, userInfo: [NSLocalizedDescriptionKey: msg])
            }
            throw NSError(domain: "HtetAPI", code: code, userInfo: [NSLocalizedDescriptionKey: "Upload failed (HTTP \(code))"])
        }
        if let obj = try? JSONSerialization.jsonObject(with: respData) as? [String: Any],
           let mediaUrl = obj["url"] as? String {
            return mediaUrl
        }
        throw NSError(domain: "HtetAPI", code: 500, userInfo: [NSLocalizedDescriptionKey: "Missing uploaded file URL"])
    }
}
