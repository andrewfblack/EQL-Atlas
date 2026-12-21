import Foundation

struct DirectLocation: Decodable {
    struct Position: Decodable {
        let north: Double
        let west: Double
        let z: Double
        let ageSeconds: Int

        // Game /loc is north, west, height. The line map has east and south positive.
        var mapPoint: CGPoint { CGPoint(x: -west, y: -north) }
    }

    let character: String?
    let server: String?
    let zone: String?
    let zoneName: String?
    let position: Position?
    let logReadable: Bool

    // Route progress requires a fresh zone snapshot, not a fresh /loc coordinate.
    func routeZone(receivedAt: Date, now: Date) -> String? {
        guard logReadable, character != nil, now.timeIntervalSince(receivedAt) < 8 else { return nil }
        return zone
    }
}
