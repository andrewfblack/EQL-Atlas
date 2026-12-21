import Foundation

struct DirectDashboard: Decodable {
    struct Combat: Decodable {
        let playerDPS: Double
        let petDPS: Double
        let kills: Int
        let items: Int
        let coin: Int

        var totalDPS: Double { playerDPS + petDPS }
    }

    struct TimerRow: Decodable, Identifiable {
        let id: String
        let name: String
        let remainingMs: Double?
        let automatic: Bool?
        let zone: String?

        func remainingSeconds(elapsed: TimeInterval) -> Double? {
            remainingMs.map { max(0, ceil($0 / 1000 - max(0, elapsed))) }
        }
    }

    let character: String?
    let zone: String?
    let logReadable: Bool
    let windowSeconds: Int
    let combat: Combat?
    let camp: [TimerRow]
    let countdowns: [TimerRow]
}
