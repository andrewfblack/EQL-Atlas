enum DirectError: Error {
    case unreachable, unauthorized, locationUnavailable, dashboardUnavailable, wishlistUnavailable, campToolsUnavailable, rejected(String)
    case factionsUnavailable, zoneGuideUnavailable

    var description: String {
        switch self {
        case .unreachable: return "The desktop is not reachable on this network."
        case .unauthorized: return "This device is no longer paired."
        case .locationUnavailable: return "Update EQL Map Tools on the linked PC to use Live Map."
        case .dashboardUnavailable: return "Update EQL Map Tools on the linked PC to use Live Dashboard."
        case .wishlistUnavailable: return "Update EQL Map Tools on the linked PC to use Loot Wishlist."
        case .campToolsUnavailable: return "Update EQL Map Tools on the linked PC to use Camp Timers and Alert Inbox."
        case .factionsUnavailable: return "Update EQL Map Tools on the linked PC to use Faction Tracker."
        case .zoneGuideUnavailable: return "Update EQL Map Tools on the linked PC to look up NPCs and quest starters."
        case .rejected(let message): return message
        }
    }
}
