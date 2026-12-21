import Foundation

struct DirectSession: Decodable, Identifiable {
    struct Character: Hashable {
        let name: String
        let server: String

        var title: String {
            let parts = [name, server].filter { !$0.isEmpty }
            return parts.isEmpty ? "Unknown character" : parts.joined(separator: " · ")
        }
    }

    struct Zone: Decodable {
        let name: String
        let ms: Double
        var seconds: Double { max(0, ms / 1000) }
    }

    struct ID: Hashable {
        let character: Character
        let start: Double
    }

    let name: String
    let server: String?
    let start: Double
    let last: Double
    let items: Int?
    let coin: Int?
    let kills: Int?
    let zones: [Zone]?

    var character: Character { Character(name: name, server: server ?? "") }
    var id: ID { ID(character: character, start: start) }
    var startedAt: Date { Date(timeIntervalSince1970: start / 1000) }
    var endedAt: Date { Date(timeIntervalSince1970: last / 1000) }
    var seconds: Double { max(0, (last - start) / 1000) }

}

func directCoinLabel(_ total: Int) -> String {
    let copper = max(0, total)
    let parts = [(copper / 1000, "pp"), (copper / 100 % 10, "gp"), (copper / 10 % 10, "sp"), (copper % 10, "cp")]
        .filter { $0.0 > 0 }
    return parts.isEmpty ? "0 cp" : parts.map { "\($0.0.formatted()) \($0.1)" }.joined(separator: " ")
}
