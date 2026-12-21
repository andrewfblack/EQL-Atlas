import Foundation

struct DirectRoutePair: Codable, Equatable {
    let start: String
    let end: String

    var isValid: Bool { !start.isEmpty && !end.isEmpty && start != end }
}

struct DirectRouteCatalog: Decodable {
    struct Zone: Decodable, Identifiable {
        let key: String
        let name: String
        var id: String { key }
    }

    struct Saved: Decodable, Identifiable {
        let start: String
        let end: String
        let label: String
        var id: String { "\(start):\(end)" }
        var pair: DirectRoutePair { DirectRoutePair(start: start, end: end) }
    }

    let zones: [Zone]
    let saved: [Saved]
}

struct DirectRoutePreview: Decodable {
    struct Step: Decodable {
        let from: String
        let to: String
        let label: String
        let loc: [Double]
    }

    let steps: [Step]
    let warning: String
}

struct DirectSpellChecklist: Decodable, Identifiable {
    struct Entry: Decodable, Identifiable {
        let id: String
        let label: String
        let bought: Bool
    }

    let key: String
    let label: String
    let entries: [Entry]
    var id: String { key }
}

enum DirectSpellChange {
    case add(exportID: String, name: String)
    case check(id: String, bought: Bool)
    case remove(id: String)

    var endpoint: String {
        switch self {
        case .add: return "shopping-add"
        case .check: return "shopping-check"
        case .remove: return "shopping-remove"
        }
    }

    func requestBody(character: String) throws -> Data {
        var body: [String: Any] = ["character": character]
        switch self {
        case let .add(exportID, name):
            body["id"] = exportID
            body["spell"] = name
        case let .check(id, bought):
            body["id"] = id
            body["bought"] = bought
        case let .remove(id):
            body["id"] = id
        }
        return try JSONSerialization.data(withJSONObject: body)
    }
}
