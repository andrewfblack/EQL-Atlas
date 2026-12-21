import Foundation

struct DirectFactionCharacter: Decodable, Identifiable {
    let id: String
    let name: String
    let server: String?
}

struct DirectFactionCatalog: Decodable {
    let characters: [DirectFactionCharacter]
    let preferred: String?
}

struct DirectFactionReport: Decodable {
    struct Snapshot: Decodable {
        struct Standing: Decodable {
            let name: String
            let standing: Int
            let pointsToMax: Int
        }

        let modified: Double
        let rows: [Standing]
        var date: Date { Date(timeIntervalSince1970: modified / 1000) }
    }

    struct Change: Decodable {
        let name: String
        let gain: Int
        let loss: Int
        let unknown: Int
        var net: Int { gain - loss }
    }

    let id: String
    let snapshot: Snapshot?
    let snapshotIssue: String?
    let changes: [Change]?
}
