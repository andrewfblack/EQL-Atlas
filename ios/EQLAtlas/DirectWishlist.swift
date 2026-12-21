import Foundation

struct DirectWishlistItem: Decodable, Identifiable {
    let id: String
    let name: String

    static func validatedName(_ input: String) -> String? {
        let name = input.trimmingCharacters(in: .whitespacesAndNewlines)
        return name.isEmpty || name.utf16.count > 120 || input.contains(where: \.isNewline) ? nil : name
    }
}

struct DirectWishlistReport: Decodable {
    struct Drop: Decodable, Identifiable {
        let label: String
        let count: Int
        var id: String { label }
    }

    let id: String
    let drops: [Drop]
}
