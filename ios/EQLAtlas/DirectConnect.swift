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

struct DirectMap: Decodable, Identifiable {
    let id: String
    let zone: String
    let label: String?

    var isOverview: Bool {
        label?.lowercased() == "overview" || id.range(of: "(?:^|[:_-])overview$", options: [.regularExpression, .caseInsensitive]) != nil
    }
}

/// Direct Connect client. Pairing is permanent until revoked on the PC.
@MainActor
final class DirectConnectModel: ObservableObject {
    @Published private(set) var isPaired = PairingStore.token != nil
    @Published private(set) var pairing = false
    @Published private(set) var busy = false
    @Published private(set) var sessions: [DirectSession] = []
    @Published private(set) var journal: DirectJournal?
    @Published private(set) var routeCatalog: DirectRouteCatalog?
    @Published private(set) var spellChecklists: [DirectSpellChecklist]?
    @Published private(set) var exportCatalog: [DirectExportSummary]?
    @Published private(set) var wishlist: [DirectWishlistItem]?
    @Published var lastError: String?

    var origin: String? { PairingStore.origin }

    private static let label = "EQL Atlas"

    var missingSpellExports: [DirectExportSummary] { (exportCatalog ?? []).filter { $0.category == .missingSpells } }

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
        await perform { origin in
            _ = try await call("\(origin)/api/home")
            sessions = try await fetch([DirectSession].self, endpoint: "sessions", origin: origin)
            journal = try await fetchJournal(origin: origin, character: journal?.character)
        }
    }

    func loadSessions() async {
        await perform { origin in
            sessions = try await fetch([DirectSession].self, endpoint: "sessions", origin: origin)
        }
    }

    func loadJournal(character: String?) async {
        await perform { origin in
            journal = try await fetchJournal(origin: origin, character: character)
        }
    }

    @discardableResult
    func updateJournal(character: String, quest: DirectQuest? = nil, change: DirectQuestChange) async -> Bool {
        await perform { origin in
            guard journal?.character == character, journal?.live == true else {
                throw DirectError.rejected("Select this character’s log on the PC before editing.")
            }
            let body = try change.requestBody(character: character, quest: quest)
            let data = try await call("\(origin)/api/quest-update", method: "POST", body: body)
            journal = try JSONDecoder().decode(DirectJournal.self, from: data)
        }
    }

    private func fetchJournal(origin: String, character: String?) async throws -> DirectJournal {
        let url = try Self.endpoint("quests", origin: origin, id: character)
        let data = try await call(url)
        return try JSONDecoder().decode(DirectJournal.self, from: data)
    }

    func loadRoutes() async {
        await perform { origin in
            routeCatalog = try await fetch(DirectRouteCatalog.self, endpoint: "routes", origin: origin)
        }
    }

    func planRoute(_ pair: DirectRoutePair, save: Bool) async -> DirectRoutePreview? {
        guard pair.isValid else { return nil }
        var preview: DirectRoutePreview?
        await perform { origin in
            let body = try JSONEncoder().encode(pair)
            preview = try await fetch(DirectRoutePreview.self, endpoint: save ? "route-save" : "route-preview",
                                      origin: origin, body: body)
            if save { routeCatalog = try await fetch(DirectRouteCatalog.self, endpoint: "routes", origin: origin) }
        }
        return preview
    }

    func removeRoute(_ pair: DirectRoutePair) async {
        await perform { origin in
            let body = try JSONEncoder().encode(pair)
            _ = try await call(Self.endpoint("route-remove", origin: origin), method: "POST", body: body)
            routeCatalog = try await fetch(DirectRouteCatalog.self, endpoint: "routes", origin: origin)
        }
    }

    func loadSpellPlanning() async {
        await perform { origin in
            spellChecklists = try await fetch([DirectSpellChecklist].self, endpoint: "shopping", origin: origin)
            exportCatalog = try await fetch([DirectExportSummary].self, endpoint: "exports", origin: origin)
        }
    }

    func loadExportCatalog() async {
        await perform { origin in
            exportCatalog = try await fetch([DirectExportSummary].self, endpoint: "exports", origin: origin)
        }
    }

    func loadExport(_ source: DirectExportSummary) async -> DirectCharacterExport? {
        var result: DirectCharacterExport?
        await perform { origin in
            result = try await fetchExport(source, origin: origin)
        }
        return result
    }

    private func fetchExport(_ source: DirectExportSummary, origin: String) async throws -> DirectCharacterExport {
        let export = try await fetch(DirectCharacterExport.self, endpoint: "export", origin: origin, id: source.id)
        guard export.id == source.id, export.category == source.category else {
            throw DirectError.rejected("This export is no longer available on the PC.")
        }
        return export
    }

    func loadInventorySearch() async -> DirectInventorySearch? {
        var result: DirectInventorySearch?
        await perform { origin in
            let catalog = try await fetch([DirectExportSummary].self, endpoint: "exports", origin: origin)
            var snapshots: [DirectInventorySearch.Snapshot] = [], unreadable: [String] = []
            for source in catalog where source.category == .inventory {
                try Task.checkCancellation()
                do {
                    let export = try await fetchExport(source, origin: origin)
                    if case let .inventory(items) = export.rows {
                        snapshots.append(.init(source: source, modified: export.modified, items: items))
                    }
                } catch DirectError.unauthorized {
                    throw DirectError.unauthorized
                } catch {
                    try Task.checkCancellation()
                    unreadable.append(source.label)
                }
            }
            result = DirectInventorySearch(snapshots: snapshots, unreadable: unreadable)
        }
        return result
    }

    func loadFactionCharacters() async -> DirectFactionCatalog? {
        var result: DirectFactionCatalog?
        await perform { origin in
            result = try await fetch(DirectFactionCatalog.self, endpoint: "factions", origin: origin, notFound: .factionsUnavailable)
        }
        return result
    }

    func loadFactions(for character: DirectFactionCharacter) async -> DirectFactionReport? {
        var result: DirectFactionReport?
        await perform { origin in
            let report = try await fetch(DirectFactionReport.self, endpoint: "factions", origin: origin,
                                         id: character.id, notFound: .factionsUnavailable)
            guard report.id == character.id else { throw DirectError.rejected("The PC returned a different character’s factions.") }
            result = report
        }
        return result
    }

    func updateSpells(character: String, change: DirectSpellChange) async -> Bool {
        await perform { origin in
            let url = try Self.endpoint(change.endpoint, origin: origin)
            _ = try await call(url, method: "POST", body: change.requestBody(character: character))
            spellChecklists = try await fetch([DirectSpellChecklist].self, endpoint: "shopping", origin: origin)
        }
    }

    func loadWishlist() async {
        await perform { origin in
            wishlist = try await fetch([DirectWishlistItem].self, endpoint: "wishlist", origin: origin, notFound: .wishlistUnavailable)
        }
    }

    func addWishlistItem(_ input: String) async -> Bool {
        guard let name = DirectWishlistItem.validatedName(input) else { return false }
        return await changeWishlist(endpoint: "wishlist-add", payload: ["name": name])
    }

    func removeWishlistItem(_ item: DirectWishlistItem) async {
        _ = await changeWishlist(endpoint: "wishlist-remove", payload: ["id": item.id])
    }

    private func changeWishlist(endpoint: String, payload: [String: String]) async -> Bool {
        await perform { origin in
            let body = try JSONEncoder().encode(payload)
            wishlist = try await fetch([DirectWishlistItem].self, endpoint: endpoint, origin: origin, body: body,
                                       notFound: .wishlistUnavailable)
        }
    }

    func wishlistDrops(for item: DirectWishlistItem) async -> DirectWishlistReport? {
        var result: DirectWishlistReport?
        await perform { origin in
            let report = try await fetch(DirectWishlistReport.self, endpoint: "wishlist-drops", origin: origin,
                                         id: item.id, notFound: .wishlistUnavailable)
            guard report.id == item.id else { throw DirectError.rejected("The PC returned a report for a different item.") }
            result = report
        }
        return result
    }

    private func fetch<T: Decodable>(_ type: T.Type, endpoint: String, origin: String, id: String? = nil,
                                     body: Data? = nil, notFound: DirectError? = nil) async throws -> T {
        let url = try Self.endpoint(endpoint, origin: origin, id: id)
        let data = try await call(url, method: body == nil ? "GET" : "POST", body: body, notFound: notFound)
        return try JSONDecoder().decode(type, from: data)
    }

    @discardableResult
    private func perform(_ action: (String) async throws -> Void) async -> Bool {
        guard !busy, let origin = PairingStore.origin else { return false }
        busy = true
        lastError = nil
        defer { busy = false }
        do {
            try await action(origin)
            return true
        } catch DirectError.unauthorized {
            clearPairing()
            lastError = "This pairing is no longer valid. Pair again from the PC."
        } catch is CancellationError {
            return false
        } catch let error as URLError where error.code == .cancelled {
            return false
        } catch let error as DirectError {
            lastError = error.description
        } catch is DecodingError {
            lastError = "The desktop returned an unexpected response."
        } catch {
            lastError = "Could not reach the desktop: \(error.localizedDescription)"
        }
        return false
    }

    func disconnect() async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        if let origin = PairingStore.origin, PairingStore.token != nil {
            _ = try? await call("\(origin)/api/disconnect", method: "POST")
        }
        clearPairing()
        lastError = nil
    }

    private func clearPairing() {
        PairingStore.clear()
        isPaired = false
        sessions = []
        journal = nil
        routeCatalog = nil
        spellChecklists = nil
        exportCatalog = nil
        wishlist = nil
    }

    func availableColoredMaps() async throws -> [DirectMap] {
        guard let origin = PairingStore.origin else { throw DirectError.unreachable }
        let data = try await call("\(origin)/api/maps")
        return try JSONDecoder().decode([DirectMap].self, from: data)
    }

    func liveLocation() async throws -> DirectLocation {
        guard let origin = PairingStore.origin else { throw DirectError.unreachable }
        let url = try Self.endpoint("location", origin: origin)
        let data = try await call(url, timeout: 8, notFound: .locationUnavailable)
        return try JSONDecoder().decode(DirectLocation.self, from: data)
    }

    func zonePlaces(zone: String) async throws -> [ZonePlace] {
        guard let origin = PairingStore.origin else { throw DirectError.unreachable }
        let report = try await fetch(DirectZonePlaces.self, endpoint: "zone-guide", origin: origin,
                                     id: zone, notFound: .zoneGuideUnavailable)
        guard report.zone == zone else { throw DirectError.rejected("The PC returned a guide for a different zone.") }
        return report.places
    }

    func liveDashboard() async throws -> DirectDashboard {
        guard let origin = PairingStore.origin else { throw DirectError.unreachable }
        let url = try Self.endpoint("dashboard", origin: origin)
        let data = try await call(url, timeout: 8, notFound: .dashboardUnavailable)
        return try JSONDecoder().decode(DirectDashboard.self, from: data)
    }

    func campTimers(change: DirectCampChange? = nil) async throws -> DirectCampCatalog {
        if let change {
            let body = try JSONEncoder().encode(change)
            return try await campTool(DirectCampCatalog.self, endpoint: "camp-timer-update", body: body)
        }
        return try await campTool(DirectCampCatalog.self, endpoint: "camp-timers")
    }

    func gameplayAlerts() async throws -> [DirectGameplayAlert] {
        try await campTool([DirectGameplayAlert].self, endpoint: "alerts")
    }

    private func campTool<T: Decodable>(_ type: T.Type, endpoint: String, body: Data? = nil) async throws -> T {
        guard let origin = PairingStore.origin else { throw DirectError.unreachable }
        let url = try Self.endpoint(endpoint, origin: origin)
        let data = try await call(url, method: body == nil ? "GET" : "POST", body: body,
                                  timeout: 8, notFound: .campToolsUnavailable)
        return try JSONDecoder().decode(type, from: data)
    }

    func downloadColoredMap(id: String) async throws -> Data {
        guard let origin = PairingStore.origin else { throw DirectError.unreachable }
        return try await call(Self.endpoint("map", origin: origin, id: id))
    }

    private static func endpoint(_ name: String, origin: String, id: String? = nil) throws -> String {
        guard var components = URLComponents(string: "\(origin)/api/\(name)") else { throw DirectError.unreachable }
        if let id {
            components.queryItems = [URLQueryItem(name: "id", value: id)]
            components.percentEncodedQuery = components.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
        }
        guard let url = components.url else { throw DirectError.unreachable }
        return url.absoluteString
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

    private func call(_ url: String, method: String = "GET", body: Data? = nil, timeout: TimeInterval = 60,
                      notFound: DirectError? = nil) async throws -> Data {
        var request = URLRequest(url: try Self.url(url), timeoutInterval: timeout)
        request.httpMethod = method
        if let body {
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        request.setValue(PairingStore.origin ?? "", forHTTPHeaderField: "Origin")
        guard let token = PairingStore.token else { throw DirectError.unauthorized }
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw DirectError.unreachable }
        if http.statusCode == 401 { throw DirectError.unauthorized }
        if http.statusCode == 404, let notFound { throw notFound }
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

}
