import UIKit

/// Loads Deep Zoom JPEG tiles from the bundled AtlasTiles folder reference.
final class TileStore {
    static let shared = TileStore()

    private let cache = NSCache<NSString, UIImage>()

    private init() {
        cache.countLimit = 1200
        cache.totalCostLimit = 700 * 1024 * 1024
    }

    private static var coloredMapsDirectory: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSTemporaryDirectory())
        let dir = base.appendingPathComponent("EQLAtlas/ColoredMaps", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    /// Folder-reference resources keep their directory layout in the bundle.
    private static func bundled(_ path: String) -> UIImage? {
        guard let base = Bundle.main.resourceURL else { return nil }
        let url = base.appendingPathComponent(path)
        return UIImage(contentsOfFile: url.path)
    }

    func image(level: Int, x: Int, y: Int) -> UIImage? {
        let key = "\(level)/\(x)_\(y)" as NSString
        if let cached = cache.object(forKey: key) { return cached }
        guard let image = Self.bundled("AtlasTiles/\(level)/\(x)_\(y).jpeg") else { return nil }
        cache.setObject(image, forKey: key, cost: Int(image.size.width * image.size.height * 4))
        return image
    }

    func overview(named file: String) -> UIImage? {
        let key = "overview/\(file)" as NSString
        if let cached = cache.object(forKey: key) { return cached }
        // Bundled overview (legacy) or downloaded colored map cached on disk.
        if let image = Self.bundled("Overviews/\(file)") {
            cache.setObject(image, forKey: key, cost: 4_000_000)
            return image
        }
        let disk = Self.coloredMapsDirectory.appendingPathComponent(file)
        guard let image = UIImage(contentsOfFile: disk.path) else { return nil }
        cache.setObject(image, forKey: key, cost: 4_000_000)
        return image
    }

    func lineMapText(named file: String) -> String? {
        guard let base = Bundle.main.resourceURL else { return nil }
        let url = base.appendingPathComponent("LineMaps/\(file)")
        return try? String(contentsOf: url, encoding: .utf8)
    }

    func saveColoredOverview(zone: String, data: Data) throws -> URL {
        let url = Self.coloredMapsDirectory.appendingPathComponent("\(zone).png")
        try data.write(to: url, options: .atomic)
        cache.removeObject(forKey: "overview/\(zone).png" as NSString)
        return url
    }

    func hasColoredOverview(zone: String) -> Bool {
        let url = Self.coloredMapsDirectory.appendingPathComponent("\(zone).png")
        return FileManager.default.fileExists(atPath: url.path)
    }
}
