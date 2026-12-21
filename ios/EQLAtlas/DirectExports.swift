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

    var category: DirectExportKind? { DirectExportKind(rawValue: kind) }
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
