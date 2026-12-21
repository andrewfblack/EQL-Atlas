import Foundation
import Security

/// A parsed desktop pairing link, e.g. `http://192.168.1.5:51234/#3f2a91b0c4`.
struct PairingTarget: Equatable {
    let origin: String
    let code: String

    static func parse(_ text: String) -> PairingTarget? {
        let parts = text.split(whereSeparator: { $0.isWhitespace }).map(String.init)
        if parts.count == 2, let code = Self.code(from: parts[1]) {
            return Self.hosted(parts[0]).map { PairingTarget(origin: $0, code: code) }
        }
        guard let code = Self.code(from: text) else { return nil }
        return Self.hosted(text).map { PairingTarget(origin: $0, code: code) }
    }

    private static func code(from text: String) -> String? {
        let candidate = text.split(separator: "#").last.map(String.init) ?? text
        let trimmed = candidate.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return trimmed.range(of: "^[0-9a-f]{10}$", options: .regularExpression) != nil ? trimmed : nil
    }

    private static func hosted(_ text: String) -> String? {
        let raw = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let url = URL(string: raw) ?? URL(string: "http://\(raw)")
        guard let url, let scheme = url.scheme, scheme == "http" || scheme == "https",
              let host = url.host, !host.isEmpty, url.user == nil, url.password == nil else { return nil }
        var origin = "\(scheme)://\(host)"
        if let port = url.port { origin += ":\(port)" }
        return origin
    }
}

/// Stores the bearer token in the Keychain and the desktop origin beside it.
enum PairingStore {
    private static let service = "io.github.andrewfblack.EQLMapTools.direct-connect"
    private static let originKey = "eql.direct.origin"

    static var origin: String? {
        get { UserDefaults.standard.string(forKey: originKey) }
        set { UserDefaults.standard.set(newValue, forKey: originKey) }
    }

    static var token: String? {
        get { read("token") }
        set { write("token", newValue) }
    }

    static func clear() {
        origin = nil
        token = nil
    }

    private static func read(_ account: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private static func write(_ account: String, _ value: String?) {
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        if let value, let data = value.data(using: .utf8) {
            var fields = base
            fields[kSecValueData as String] = data
            fields[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            var status = SecItemAdd(fields as CFDictionary, nil)
            if status == errSecDuplicateItem {
                status = SecItemUpdate(base as CFDictionary, [kSecValueData as String: data] as CFDictionary)
            }
            if status != errSecSuccess { UserDefaults.standard.set(value, forKey: "\(originKey).\(account)") }
        } else {
            SecItemDelete(base as CFDictionary)
            UserDefaults.standard.removeObject(forKey: "\(originKey).\(account)")
        }
    }
}

struct DirectSession: Identifiable {
    let id: String
    let name: String
    let server: String
    let summary: String
}

struct DirectQuest: Identifiable {
    let id: String
    let label: String
    let state: String
    let detail: String
}

struct DirectJournal {
    let character: String
    let live: Bool
    let quests: [DirectQuest]
}

struct DirectMap: Decodable, Identifiable {
    let id: String
    let zone: String
    let label: String?

    var isOverview: Bool {
        label?.lowercased() == "overview" || id.range(of: "(?:^|[:_-])overview$", options: [.regularExpression, .caseInsensitive]) != nil
    }
}

/// Read-only Direct Connect client. Pairing is permanent until revoked on the PC.
@MainActor
final class DirectConnectModel: ObservableObject {
    @Published private(set) var isPaired = PairingStore.token != nil
    @Published private(set) var pairing = false
    @Published private(set) var busy = false
    @Published private(set) var sessions: [DirectSession] = []
    @Published private(set) var journal: DirectJournal?
    @Published var lastError: String?

    var origin: String? { PairingStore.origin }

    private static let label = "EQL Atlas"

    static func decodeString(_ value: Any?) -> String {
        if let text = value as? String, !text.isEmpty { return text }
        if let number = value as? NSNumber { return number.stringValue }
        return ""
    }

    func pair(_ text: String) async {
        guard let target = PairingTarget.parse(text) else {
            lastError = "Enter the pairing link shown on the PC, or its address and code."
            return
        }
        pairing = true
        lastError = nil
        defer { pairing = false }
        do {
            var request = try post("\(target.origin)/api/pair", origin: target.origin)
            request.httpBody = try JSONSerialization.data(withJSONObject: ["code": target.code, "label": Self.label])
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse else { throw DirectError.unreachable }
            guard http.statusCode == 200 else { throw DirectError.rejected(Self.message(data, fallback: "Pairing was not approved on the PC.")) }
            let payload = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            guard let token = payload?["token"] as? String, token.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil else {
                throw DirectError.rejected("The desktop returned an unexpected pairing response.")
            }
            PairingStore.origin = target.origin
            PairingStore.token = token
            isPaired = true
            await refresh()
        } catch let error as DirectError {
            lastError = error.description
        } catch {
            lastError = "Could not reach the desktop: \(error.localizedDescription)"
        }
    }

    func refresh() async {
        guard let origin = PairingStore.origin else { return }
        busy = true
        lastError = nil
        defer { busy = false }
        do {
            _ = try await call("\(origin)/api/home")
            sessions = try Self.parseSessions(from: try await call("\(origin)/api/sessions"))
            journal = try Self.parseJournal(from: try await call("\(origin)/api/quests"))
        } catch DirectError.unauthorized {
            PairingStore.clear()
            isPaired = false
            sessions = []
            journal = nil
            lastError = "This pairing is no longer valid. Pair again from the PC."
        } catch let error as DirectError {
            lastError = error.description
        } catch {
            lastError = "Could not reach the desktop: \(error.localizedDescription)"
        }
    }

    func disconnect() async {
        if let origin = PairingStore.origin, PairingStore.token != nil {
            _ = try? await call("\(origin)/api/disconnect", method: "POST")
        }
        PairingStore.clear()
        isPaired = false
        sessions = []
        journal = nil
    }

    func availableColoredMaps() async throws -> [DirectMap] {
        guard let origin = PairingStore.origin else { throw DirectError.unreachable }
        let data = try await call("\(origin)/api/maps")
        return try JSONDecoder().decode([DirectMap].self, from: data)
    }

    func downloadColoredMap(id: String) async throws -> Data {
        guard let origin = PairingStore.origin else { throw DirectError.unreachable }
        guard var components = URLComponents(string: "\(origin)/api/map") else { throw DirectError.unreachable }
        components.queryItems = [URLQueryItem(name: "id", value: id)]
        guard let url = components.url else { throw DirectError.unreachable }
        return try await call(url.absoluteString)
    }

    // MARK: - Transport

    private func post(_ url: String, origin: String) throws -> URLRequest {
        var request = URLRequest(url: try Self.url(url))
        request.httpMethod = "POST"
        // The desktop's CSRF guard is aimed at browsers; a native client declares its origin.
        request.setValue(origin, forHTTPHeaderField: "Origin")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        return request
    }

    private func call(_ url: String, method: String = "GET") async throws -> Data {
        var request = URLRequest(url: try Self.url(url))
        request.httpMethod = method
        request.setValue(PairingStore.origin ?? "", forHTTPHeaderField: "Origin")
        guard let token = PairingStore.token else { throw DirectError.unauthorized }
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw DirectError.unreachable }
        if http.statusCode == 401 { throw DirectError.unauthorized }
        guard http.statusCode == 200 else {
            throw DirectError.rejected(Self.message(data, fallback: "The desktop rejected the request."))
        }
        return data
    }

    private static func url(_ text: String) throws -> URL {
        guard let url = URL(string: text), let scheme = url.scheme, scheme == "http" || scheme == "https" else {
            throw DirectError.unreachable
        }
        return url
    }

    private static func message(_ data: Data, fallback: String) -> String {
        let object = try? JSONSerialization.jsonObject(with: data)
        if let error = (object as? [String: Any])?["error"] as? String, !error.isEmpty { return error }
        return fallback
    }

    private static func parseSessions(from data: Data) throws -> [DirectSession] {
        let rows = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] ?? []
        return rows.enumerated().map { index, row in
            let name = decodeString(row["name"])
            let server = decodeString(row["server"])
            let items = decodeString(row["items"])
            let kills = decodeString(row["kills"])
            var parts: [String] = []
            if !items.isEmpty && items != "0" { parts.append("\(items) loot") }
            if !kills.isEmpty && kills != "0" { parts.append("\(kills) kills") }
            return DirectSession(id: "\(index)", name: name.isEmpty ? "Session" : name,
                                 server: server, summary: parts.isEmpty ? "No recorded activity" : parts.joined(separator: " · "))
        }
    }

    private static func parseJournal(from data: Data) throws -> DirectJournal {
        let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        let entries = object["entries"] as? [[String: Any]] ?? []
        let quests = entries.map { row -> DirectQuest in
            var detail: [String] = []
            let zone = decodeString(row["zone"])
            let npc = decodeString(row["npc"])
            if !zone.isEmpty { detail.append(zone) }
            if !npc.isEmpty { detail.append(npc) }
            return DirectQuest(id: decodeString(row["id"]),
                               label: decodeString(row["label"]).isEmpty ? "Quest" : decodeString(row["label"]),
                               state: decodeString(row["state"]),
                               detail: detail.joined(separator: " · "))
        }
        return DirectJournal(character: decodeString(object["character"]),
                             live: object["live"] as? Bool ?? false,
                             quests: quests)
    }
}

enum DirectError: Error {
    case unreachable, unauthorized, rejected(String)

    var description: String {
        switch self {
        case .unreachable: return "The desktop is not reachable on this network."
        case .unauthorized: return "This device is no longer paired."
        case .rejected(let message): return message
        }
    }
}
