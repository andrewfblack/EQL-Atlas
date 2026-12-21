import Foundation

struct DirectCampCatalog: Decodable {
    struct Scope: Decodable {
        let id: String
        let character: String
        let zone: String
        let lastKill: String?
    }

    struct Timer: Decodable, Identifiable {
        let id: String
        let name: String
        let seconds: Int
        let revision: String
        let automatic: Bool
        let scopeID: String?
        let character: String?
        let zone: String?
        let remainingMs: Double?

        var scopeLabel: String {
            automatic ? [character, zone].compactMap { $0 }.joined(separator: " · ") : "Manual"
        }

        func remainingSeconds(elapsed: TimeInterval) -> Double? {
            remainingMs.map { max(0, ceil($0 / 1000 - max(0, elapsed))) }
        }
    }

    let scope: Scope?
    let timers: [Timer]
}

struct DirectCampChange: Encodable {
    enum Action: String, Encodable { case add, edit, start, clear, remove }

    let change: Action
    var id: String?
    var revision: String?
    var name: String?
    var seconds: Int?
    var automatic: Bool?
    var scopeID: String?

    init(_ action: Action, timer: DirectCampCatalog.Timer? = nil) {
        change = action
        id = timer?.id
        revision = timer?.revision
    }

    static func duration(_ input: String) -> Int? {
        let parts = input.trimmingCharacters(in: .whitespacesAndNewlines).split(separator: ":", omittingEmptySubsequences: false)
        func digits(_ text: Substring, maxLength: Int) -> Int? {
            guard !text.isEmpty, text.count <= maxLength, text.utf8.allSatisfy({ (48...57).contains($0) }) else { return nil }
            return Int(text)
        }
        let seconds: Int?
        if parts.count == 2, let minutes = digits(parts[0], maxLength: 4), parts[1].count == 2,
           let remainder = digits(parts[1], maxLength: 2), remainder < 60 {
            seconds = minutes * 60 + remainder
        } else if parts.count == 1 {
            seconds = digits(parts[0], maxLength: 5)
        } else { return nil }
        return seconds.flatMap { (1...86400).contains($0) ? $0 : nil }
    }
}

struct DirectGameplayAlert: Decodable, Identifiable {
    let id: String
    let category: String
    let message: String
    let owner: String?
    let at: Double

    var date: Date { Date(timeIntervalSince1970: at / 1000) }
}
