import Foundation
#if canImport(CoreGraphics)
import CoreGraphics
#endif

struct TravelPreferences: Equatable {
    var avoidBoats = false
    var avoidPortals = false
    var avoidTranslocators = false
}

struct AtlasExit: Decodable, Equatable {
    let x: Double
    let y: Double
    let z: Double
    var mode: String

    init(from decoder: Decoder) throws {
        var row = try decoder.unkeyedContainer()
        x = try row.decode(Double.self)
        y = try row.decode(Double.self)
        z = try row.decode(Double.self)
        mode = row.isAtEnd ? "" : try row.decode(String.self)
    }

    var point: CGPoint { CGPoint(x: x, y: y) }

    func allowing(_ preferences: TravelPreferences) -> Self? {
        switch mode {
        case "boat or translocator":
            if preferences.avoidBoats && preferences.avoidTranslocators { return nil }
            var exit = self
            if preferences.avoidBoats { exit.mode = "translocator" }
            if preferences.avoidTranslocators { exit.mode = "boat" }
            return exit
        case "boat", "boat unconfirmed": return preferences.avoidBoats ? nil : self
        case "portal": return preferences.avoidPortals ? nil : self
        case "translocator": return preferences.avoidTranslocators ? nil : self
        default: return self
        }
    }
}

struct AtlasRouteGraph: Decodable {
    private enum Departures: Decodable {
        case rows([AtlasExit])

        init(from decoder: Decoder) throws {
            let container = try decoder.singleValueContainer()
            if let exit = try? container.decode(AtlasExit.self) { self = .rows([exit]) }
            else { self = .rows(try container.decode([AtlasExit].self)) }
        }

        var values: [AtlasExit] { if case let .rows(rows) = self { return rows }; return [] }
    }

    let exits: [String: [String: [AtlasExit]]]

    init() { exits = [:] }

    init(from decoder: Decoder) throws {
        var exits = try decoder.singleValueContainer().decode([String: [String: Departures]].self)
            .mapValues { $0.mapValues(\.values) }
        for zone in Set(exits.values.flatMap(\.keys)) where exits[zone] == nil { exits[zone] = [:] }
        self.exits = exits
    }

    func departure(from: String, to: String, preferences: TravelPreferences) -> AtlasExit? {
        let usable = exits[from]?[to]?.compactMap { $0.allowing(preferences) } ?? []
        return usable.first { !$0.mode.hasPrefix("boat") && $0.mode != "portal" && $0.mode != "translocator" } ?? usable.first
    }

    func route(from: String, to: String, preferences: TravelPreferences) -> [String]? {
        guard exits[from] != nil, exits[to] != nil else { return nil }
        if from == to { return [from] }
        var queue = [from], previous: [String: String] = [:], seen: Set<String> = [from]
        var index = 0
        while index < queue.count {
            let current = queue[index]; index += 1
            for next in (exits[current]?.keys.sorted() ?? []) where !seen.contains(next) {
                guard departure(from: current, to: next, preferences: preferences) != nil else { continue }
                seen.insert(next); previous[next] = current
                if next == to {
                    var path = [next]
                    while let step = path.last.flatMap({ previous[$0] }) { path.append(step) }
                    return path.reversed()
                }
                queue.append(next)
            }
        }
        return nil
    }
}

enum AtlasRouteProgress: Equatable {
    case waiting, offRoute(String), arrived, next(Int)

    static func status(path: [String], liveZone: String?) -> Self {
        guard let liveZone, !path.isEmpty else { return .waiting }
        guard let index = path.firstIndex(of: liveZone) else { return .offRoute(liveZone) }
        return index == path.count - 1 ? .arrived : .next(index)
    }
}
