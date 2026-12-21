import Foundation

struct DirectQuest: Decodable, Identifiable {
    let id: String
    let label: String
    let state: String
    let notes: String
    let npc: String?
    let zone: String?
    let progress: String?
    let checked: [Int]
    let walk: [WalkStep]?
    let revision: String?
    let count: Int

    var displayStatus: String { progress.flatMap { $0.isEmpty ? nil : $0 } ?? state }

    var detail: String {
        [zone, npc].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
    }

    struct WalkStep: Decodable {
        let text: String
        let heading: Bool?
    }
}

struct DirectJournal: Decodable {
    struct Person: Identifiable {
        let id: String
        let label: String
    }

    let people: [Person]
    let character: String?
    let live: Bool
    let quests: [DirectQuest]
    let states: [String]

    var characterLabel: String? { people.first { $0.id == character }?.label }
    var editableStates: [String] { states.filter { $0 != "Completed" } }

    private enum CodingKeys: String, CodingKey {
        case people, character, live, quests = "entries", states
    }

    init(from decoder: Decoder) throws {
        let data = try decoder.container(keyedBy: CodingKeys.self)
        people = try data.decode([[String]].self, forKey: .people).compactMap {
            guard $0.count == 2 else { return nil }
            return Person(id: $0[0], label: $0[1])
        }
        character = try data.decodeIfPresent(String.self, forKey: .character)
        live = try data.decode(Bool.self, forKey: .live)
        quests = try data.decode([DirectQuest].self, forKey: .quests)
        states = try data.decode([String].self, forKey: .states)
    }
}

enum DirectQuestChange {
    case add(String)
    case notes(String)
    case state(String)
    case step(Int, Bool)
    case turnIn(keepTracking: Bool)

    func requestBody(character: String, quest: DirectQuest?) throws -> Data {
        var body: [String: Any] = ["character": character]
        switch self {
        case let .add(name):
            body["change"] = "add"
            body["value"] = name.trimmingCharacters(in: .whitespacesAndNewlines)
            return try JSONSerialization.data(withJSONObject: body)
        case let .notes(text):
            body["change"] = "notes"
            body["value"] = text
        case let .state(state):
            body["change"] = "state"
            body["value"] = state
        case let .step(index, checked):
            body["change"] = "step"
            body["index"] = index
            body["value"] = checked
        case let .turnIn(keepTracking):
            body["change"] = "turn-in"
            body["value"] = keepTracking
        }
        guard let quest, let revision = quest.revision else {
            throw DirectError.rejected("Refresh this quest before saving changes.")
        }
        body["id"] = quest.id
        body["revision"] = revision
        let data = try JSONSerialization.data(withJSONObject: body, options: .withoutEscapingSlashes)
        guard data.count <= 8192 else {
            throw DirectError.rejected("These notes are too large to send to the PC. Shorten them and try again.")
        }
        return data
    }
}
