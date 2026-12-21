import Foundation

enum DirectExportKind: String, CaseIterable, Identifiable {
    case inventory, spellbook
    case missingSpells = "missingspells"

    var id: String { rawValue }

    var title: String {
        switch self {
        case .inventory: "Inventory"
        case .spellbook: "Known spells"
        case .missingSpells: "Missing spells"
        }
    }
}

struct DirectExportSummary: Decodable, Identifiable {
    let id: String
    let kind: String
    let label: String
    let owner: String?
    let inventoryName: String?
    let inventoryServer: String?

    var category: DirectExportKind? { DirectExportKind(rawValue: kind) }

    private var legacyIdentity: [Substring] {
        let stem = owner?.dropFirst("eqlog_".count).dropLast(".txt".count) ?? id.dropLast("-inventory.txt".count)
        return stem.split(separator: "_", maxSplits: 1)
    }

    var stockOwner: String { inventoryName ?? legacyIdentity.first.map(String.init) ?? label }
    var stockServer: String? {
        if inventoryName != nil { return inventoryServer }
        return legacyIdentity.count == 2 ? String(legacyIdentity[1]) : nil
    }
}

enum DirectInventoryLocation: String, CaseIterable, Identifiable {
    case worn, bags, bank, shared, other

    var id: String { rawValue }

    var title: String {
        switch self {
        case .worn: "Equipped"
        case .bags: "Bags"
        case .bank: "Bank"
        case .shared: "Shared bank"
        case .other: "Other"
        }
    }
}

struct DirectInventoryItem: Decodable {
    struct Exaltation: Decodable {
        let type: String
        let source: String
    }

    let name: String
    let slot: String
    let count: Int
    let location: String
    let exaltations: [Exaltation]?

    var storage: DirectInventoryLocation { DirectInventoryLocation(rawValue: location) ?? .other }

    func matches(query: String, storage: DirectInventoryLocation?) -> Bool {
        guard storage == nil || storage == self.storage else { return false }
        guard !query.isEmpty else { return true }
        let effects = (exaltations ?? []).flatMap { [$0.type, $0.source] }
        return ([name, slot] + effects).contains { $0.localizedStandardContains(query) }
    }
}

struct DirectSpell: Decodable {
    let name: String
    let level: Int
}

struct DirectCharacterExport: Decodable {
    enum Rows {
        case inventory([DirectInventoryItem])
        case spells([DirectSpell])
    }

    let id: String
    let category: DirectExportKind
    let modified: Date?
    let rows: Rows

    private enum CodingKeys: String, CodingKey { case id, kind, modified, rows }

    init(from decoder: Decoder) throws {
        let data = try decoder.container(keyedBy: CodingKeys.self)
        id = try data.decode(String.self, forKey: .id)
        let kind = try data.decode(String.self, forKey: .kind)
        guard let category = DirectExportKind(rawValue: kind) else {
            throw DecodingError.dataCorruptedError(forKey: .kind, in: data, debugDescription: "Unsupported export kind")
        }
        self.category = category
        modified = try data.decodeIfPresent(Double.self, forKey: .modified).map {
            Date(timeIntervalSince1970: $0 / 1000)
        }
        switch category {
        case .inventory: rows = .inventory(try data.decode([DirectInventoryItem].self, forKey: .rows))
        case .spellbook, .missingSpells: rows = .spells(try data.decode([DirectSpell].self, forKey: .rows))
        }
    }
}

struct DirectInventorySearch {
    struct Snapshot {
        let source: DirectExportSummary
        let modified: Date?
        let items: [DirectInventoryItem]
    }

    struct Match: Identifiable {
        let snapshot: Snapshot
        let index: Int
        let item: DirectInventoryItem
        var id: String { "\(snapshot.source.id):\(index)" }
    }

    let snapshots: [Snapshot]
    let unreadable: [String]

    init(snapshots: [Snapshot], unreadable: [String]) {
        // Keep the newest snapshot for each known character/server pair.
        let newest = snapshots.sorted {
            let left = $0.modified ?? .distantPast, right = $1.modified ?? .distantPast
            return left == right ? $0.source.id < $1.source.id : left > right
        }
        var seen: [String: Set<String>] = [:]
        self.snapshots = newest.filter { snapshot in
            let server = snapshot.source.stockServer?.lowercased() ?? ""
            return seen[server, default: []].insert(snapshot.source.stockOwner.lowercased()).inserted
        }
        self.unreadable = unreadable
    }

    func matches(_ query: String, storage: DirectInventoryLocation?) -> [Match] {
        guard !query.isEmpty else { return [] }
        var sharedServers: Set<String> = []
        return snapshots.flatMap { snapshot -> [Match] in
            // Shared bank rows are account-wide. Search just the newest snapshot per
            // known server, even when an older snapshot contains a matching item.
            // With no server, retain separate labeled snapshots rather than guessing.
            let showsShared = snapshot.source.stockServer.map { sharedServers.insert($0.lowercased()).inserted } ?? true
            return snapshot.items.enumerated().compactMap { index, item in
                guard (item.storage != .shared || showsShared), item.matches(query: query, storage: storage) else { return nil }
                return Match(snapshot: snapshot, index: index, item: item)
            }
        }
    }
}
