import Foundation
#if canImport(CoreGraphics)
import CoreGraphics
#endif

struct ZonePlace: Decodable, Identifiable, Equatable {
    enum Kind: String, Decodable {
        case label = "Map label", landmark = "Landmark", exit = "Exit", npc = "NPC", quest = "Quest starter"
    }

    let name: String
    let detail: String?
    let kind: Kind
    let x: Double?
    let y: Double?
    let z: Double?

    var point: CGPoint? {
        guard let x, let y else { return nil }
        return CGPoint(x: x, y: y)
    }

    var location: String? {
        guard let x, let y else { return nil }
        return [Optional(-y), Optional(-x), z].compactMap { $0 }.map {
            $0.formatted(.number.precision(.fractionLength(0...2)))
        }.joined(separator: ", ")
    }

    var id: String {
        [kind.rawValue, name, detail ?? "", "\(x ?? .infinity)", "\(y ?? .infinity)", "\(z ?? .infinity)"].joined(separator: "|")
    }

    static func labels(in layers: [String]) -> [ZonePlace] {
        layers.flatMap { layer in
            layer.split(whereSeparator: \.isNewline).compactMap { raw in
                let line = raw.trimmingCharacters(in: .whitespaces)
                guard line.prefix(2).uppercased() == "P " else { return nil }
                let fields = line.dropFirst(2).split(separator: ",", omittingEmptySubsequences: false)
                let numbers = fields.prefix(7).compactMap { Double($0.trimmingCharacters(in: .whitespaces)) }
                guard fields.count >= 8, numbers.count == 7, numbers.allSatisfy(\.isFinite) else { return nil }
                let label = fields.dropFirst(7).map { $0.trimmingCharacters(in: .whitespaces) }.joined(separator: ", ")
                    .replacingOccurrences(of: "_", with: " ").trimmingCharacters(in: .whitespaces)
                guard !label.isEmpty else { return nil }
                return ZonePlace(name: label, detail: nil, kind: .label, x: numbers[0], y: numbers[1], z: numbers[2])
            }
        }
    }
}

struct DirectZonePlaces: Decodable {
    let zone: String
    let places: [ZonePlace]
}

struct ZoneOverlayPin: Identifiable {
    let place: ZonePlace
    let position: CGPoint
    var id: String { place.id }

    /// Keep high-priority pins (exits) ahead of nearby NPCs. Zooming spreads them out.
    static func visible(_ places: [ZonePlace], in size: CGSize, project: (CGPoint) -> CGPoint) -> [Self] {
        let frame = CGRect(origin: .zero, size: size).insetBy(dx: 11, dy: 11)
        guard !frame.isEmpty else { return [] }
        var visible: [Self] = []
        var seen: Set<String> = []
        for place in places {
            guard let point = place.point else { continue }
            let position = project(point)
            guard frame.contains(position), seen.insert(place.id).inserted else { continue }
            let crowding = visible.contains { pin in
                abs(pin.position.x - position.x) < 28 && abs(pin.position.y - position.y) < 28
            }
            if !crowding { visible.append(Self(place: place, position: position)) }
        }
        return visible
    }
}
