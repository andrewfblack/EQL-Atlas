import CoreGraphics
import Foundation

struct AtlasLabel: Codable, Identifiable, Hashable {
    let id: String
    var name: String
    var x: Double
    var y: Double
    var tier: Int
    var type: String?
    var dotSide: String?
    var mapZone: String?
}

struct ZoneOverview: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let file: String
}

enum AppTab: Hashable {
    case atlas, zones, routes, companion
}

enum TravelStyle: String, CaseIterable, Identifiable {
    case land, boat, teleport, mixed

    var id: String { rawValue }

    var colorHex: UInt32 {
        switch self {
        case .land: return 0x7FE7FF
        case .boat: return 0xFFD36A
        case .teleport: return 0xE0A7FF
        case .mixed: return 0xF4B7AD
        }
    }

    var label: String {
        switch self {
        case .land: return "Land"
        case .boat: return "Boat"
        case .teleport: return "Translocator / portal"
        case .mixed: return "Mixed travel"
        }
    }

    var dash: [CGFloat] {
        switch self {
        case .land: return []
        case .boat: return [8, 5]
        case .teleport: return [2, 5]
        case .mixed: return [8, 4, 2, 4]
        }
    }
}

struct RouteSegment {
    let points: [CGPoint]
    let style: TravelStyle
}

struct RouteStep: Identifiable {
    let id = UUID()
    let zone: String
    let stop: String
}

@MainActor
final class AppModel: ObservableObject {
    @Published private(set) var labels: [AtlasLabel] = []
    @Published private(set) var zones: [ZoneOverview] = []
    @Published private(set) var routeNames: [String] = []
    @Published private(set) var routeSegments: [RouteSegment] = []
    @Published private(set) var routeSteps: [RouteStep] = []
    @Published private(set) var routeMessage = ""
    @Published var selectedLabel: AtlasLabel?
    @Published var focusRequest = 0
    @Published private(set) var loadError: String?
    @Published var selectedTab: AppTab = .atlas

    private var exits: [String: [String]] = [:]
    private var travel: [String: (style: TravelStyle, stop: String)] = [:]
    private var loaded = false

    static let routeCity: [String: String] = [
        "qeynos": "city-Qeynos", "qeynos2": "city-Qeynos",
        "freportw": "city-Freeport", "freportn": "city-Freeport", "freporte": "city-Freeport",
        "neriaka": "city-Neriak", "neriakb": "city-Neriak", "neriakc": "city-Neriak",
        "felwithea": "city-Felwithe", "felwitheb": "city-Felwithe",
        "kaladima": "city-Kaladim", "kaladimb": "city-Kaladim",
        "cabeast": "city-Cabilis", "cabwest": "city-Cabilis",
        "erudnext": "city-Erudin", "erudnint": "city-Erudin",
        "guktop": "city-Guk", "gukbottom": "city-Guk"
    ]

    static let splitZoneNames: [String: String] = [
        "qeynos": "South Qeynos", "qeynos2": "North Qeynos",
        "freportw": "West Freeport", "freportn": "North Freeport", "freporte": "East Freeport",
        "neriaka": "Neriak – Foreign Quarter", "neriakb": "Neriak – Commons", "neriakc": "Neriak – Third Gate",
        "felwithea": "Northern Felwithe", "felwitheb": "Southern Felwithe",
        "kaladima": "South Kaladim", "kaladimb": "North Kaladim",
        "cabeast": "East Cabilis", "cabwest": "West Cabilis",
        "erudnext": "Erudin", "erudnint": "Erudin Palace",
        "guktop": "Upper Guk", "gukbottom": "Lower Guk"
    ]

    /// Shore-to-shore corridors in the 1476×1188 label space. Illustrative, matching the web Atlas.
    static let sailingRoutes: [String: [[Double]]] = [
        "butcher:oot": [[924, 379], [856, 464]],
        "butcher:freporte": [[924, 379], [829, 401]],
        "erudnext:erudsxing": [[284, 420], [384, 465]],
        "erudsxing:qeynos": [[384, 465], [407, 405]],
        "freporte:oot": [[829, 401], [856, 464]],
        "freporte:qeynos": [[829, 401], [869, 243], [775, 83], [615, 51], [455, 52], [338, 212], [374, 372], [407, 405]]
    ]

    func load() {
        guard !loaded else { return }
        loaded = true
        do {
            labels = (try decodeBundled(LabelsFile.self, "labels"))?.labels ?? []
            zones = try decodeBundled([ZoneOverview].self, "zones") ?? []
            try loadExits()
            routeNames = Set(exits.keys).sorted { displayName($0).localizedCaseInsensitiveCompare(displayName($1)) == .orderedAscending }
            if labels.isEmpty { loadError = "Atlas labels are missing from the bundle." }
        } catch {
            loadError = "Atlas data could not be loaded."
        }
    }

    private struct LabelsFile: Decodable { let labels: [AtlasLabel] }

    private func decodeBundled<T: Decodable>(_ type: T.Type, _ name: String) throws -> T? {
        guard let url = Bundle.main.url(forResource: name, withExtension: "json") else { return nil }
        return try JSONDecoder().decode(type, from: Data(contentsOf: url))
    }

    private func loadExits() throws {
        guard let url = Bundle.main.url(forResource: "zone-exits", withExtension: "json") else { return }
        let object = try JSONSerialization.jsonObject(with: Data(contentsOf: url))
        guard let raw = object as? [String: [String: Any]] else { return }
        for (from, destinations) in raw {
            exits[from] = Array(destinations.keys)
            for (to, value) in destinations {
                let rows: [[Any]] = (value as? [[Any]]) ?? (value as? [Any]).map { [$0] } ?? []
                let modes = rows.compactMap { row -> String? in
                    guard row.count > 3 else { return nil }
                    return row[3] as? String
                }
                let classified = Self.classify(modes)
                if !classified.stop.isEmpty { travel["\(from):\(to)"] = classified }
            }
            for to in destinations.keys where exits[to] == nil { exits[to] = [] }
        }
    }

    static func classify(_ modes: [String]) -> (style: TravelStyle, stop: String) {
        if modes.contains("boat or translocator") { return (.mixed, "Boat or translocator") }
        let boat = modes.contains { $0.hasPrefix("boat") }
        let translocator = modes.contains("translocator")
        let portal = modes.contains("portal")
        if boat && (translocator || portal) {
            return (.mixed, translocator ? "Boat or translocator" : "Boat or portal")
        }
        if boat { return (.boat, modes.contains("boat") ? "Boat" : "Boat (unconfirmed)") }
        if translocator { return (.teleport, "Translocator") }
        if portal { return (.teleport, "Portal") }
        return (.land, "")
    }

    func displayName(_ zone: String) -> String {
        if let split = Self.splitZoneNames[zone] { return split }
        if let label = labels.first(where: { $0.id == zone }) { return label.name }
        return "Unknown zone"
    }

    /// Atlas label-space point (1476×1188) for a route zone, or nil when it has no pin.
    func labelSpacePoint(_ zone: String) -> CGPoint? {
        if let label = labels.first(where: { $0.id == zone }) {
            return CGPoint(x: label.x, y: label.y)
        }
        if let city = Self.routeCity[zone], let label = labels.first(where: { $0.id == city }) {
            return CGPoint(x: label.x, y: label.y)
        }
        return labels.first(where: { $0.mapZone == zone }).map { CGPoint(x: $0.x, y: $0.y) }
    }

    func zoneDestination(_ label: AtlasLabel) -> String? {
        if let mapZone = label.mapZone { return mapZone }
        if label.id.hasPrefix("c-") || label.id.hasPrefix("feature-") { return nil }
        return label.id
    }

    func search(_ query: String) -> [AtlasLabel] {
        let q = Self.searchText(query)
        guard !q.isEmpty else { return [] }
        let tokens = q.split(separator: " ").map(String.init)
        let compact = q.replacingOccurrences(of: " ", with: "")
        return labels.compactMap { label -> (AtlasLabel, Int)? in
            let name = Self.searchText(label.name)
            let id = Self.searchText(label.id.replacingOccurrences(of: "^(city-|c-|feature-)", with: "", options: .regularExpression))
            var aliases = Self.routeCity.filter { $0.value == label.id }
                .flatMap { [$0.key, Self.searchText(Self.splitZoneNames[$0.key] ?? "")] }
            if let mapZone = label.mapZone { aliases.append(mapZone) }
            let terms = [name, id] + aliases
            let words = terms.joined(separator: " ").split(separator: " ").map(String.init)
            let score: Int
            if name == q { score = 0 }
            else if id == q { score = 1 }
            else if aliases.contains(q) || aliases.contains(compact) { score = 2 }
            else if terms.contains(where: { $0.hasPrefix(q) }) { score = 3 }
            else if tokens.allSatisfy({ token in words.contains { $0.hasPrefix(token) } }) { score = 4 }
            else if terms.contains(where: { $0.contains(q) }) { score = 5 }
            else { return nil }
            return (label, score)
        }
        .sorted { $0.1 < $1.1 || ($0.1 == $1.1 && $0.0.name < $1.0.name) }
        .map(\.0)
    }

    static func searchText(_ text: String) -> String {
        let folded = text.folding(options: [.diacriticInsensitive, .caseInsensitive, .widthInsensitive],
                                  locale: Locale(identifier: "en_US_POSIX"))
        return folded.components(separatedBy: CharacterSet.alphanumerics.inverted)
            .filter { !$0.isEmpty }.joined(separator: " ")
    }

    func sailingWaypoints(from: String, to: String) -> [[Double]]? {
        if let direct = Self.sailingRoutes["\(from):\(to)"] { return direct }
        return Self.sailingRoutes["\(to):\(from)"]?.reversed().map { $0 }
    }

    private func travelLeg(_ from: String, _ to: String) -> (style: TravelStyle, stop: String) {
        travel["\(from):\(to)"] ?? (.land, "")
    }

    /// Breadth-first route over the web Atlas's directed zone graph.
    func findRoute(from: String, to: String) -> [String]? {
        guard exits[from] != nil, exits[to] != nil else { return nil }
        if from == to { return [from] }
        var queue = [from], previous: [String: String] = [:], seen: Set<String> = [from]
        var index = 0
        while index < queue.count {
            let current = queue[index]; index += 1
            for next in exits[current] ?? [] where !seen.contains(next) {
                seen.insert(next); previous[next] = current
                if next == to {
                    var path = [next], step = current
                    while true {
                        path.append(step)
                        if step == from { break }
                        step = previous[step]!
                    }
                    return path.reversed()
                }
                queue.append(next)
            }
        }
        return nil
    }

    /// Computes the itinerary and colored segments. Returns the zone path, or nil when unroutable.
    func plotRoute(from: String, to: String) -> [String]? {
        guard let path = findRoute(from: from, to: to) else {
            clearRoute()
            routeMessage = "No route found between \(displayName(from)) and \(displayName(to))."
            return nil
        }
        routeSteps = path.indices.map { i in
            RouteStep(zone: path[i], stop: i + 1 < path.count ? travelLeg(path[i], path[i + 1]).stop : "")
        }
        routeMessage = path.count == 1
            ? "You're already in the destination zone."
            : "Route · \(path.count) zones"

        var segments: [RouteSegment] = []
        var previousPoint: CGPoint?
        var previousZone: String?
        var styles: Set<TravelStyle> = []

        for (index, zone) in path.enumerated() {
            if index > 0 { styles.insert(travelLeg(path[index - 1], zone).style) }
            guard let point = labelSpacePoint(zone) else { continue }
            if let start = previousPoint, let from = previousZone, start != point {
                let style: TravelStyle = styles.count == 1 ? styles.first! : .mixed
                if (style == .boat || style == .mixed), let way = sailingWaypoints(from: from, to: zone) {
                    var points = [start]
                    points += way.map { CGPoint(x: $0[0], y: $0[1]) }
                    if points.last != point { points.append(point) }
                    segments.append(RouteSegment(points: points, style: style))
                } else if !styles.contains(.boat) {
                    // Never guess a straight boat line across land.
                    segments.append(RouteSegment(points: [start, point], style: style))
                }
            }
            previousPoint = point
            previousZone = zone
            styles.removeAll()
        }
        routeSegments = segments
        return path
    }

    func clearRoute() {
        routeSegments = []
        routeSteps = []
        routeMessage = ""
    }
}
