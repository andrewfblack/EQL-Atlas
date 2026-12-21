import Foundation
#if canImport(CoreGraphics)
import CoreGraphics
#endif

/// Geometry of the bundled Deep Zoom descriptor and the Atlas label reference.
enum AtlasTileLayout {
    static let imageWidth = 32768.0
    static let imageHeight = 26374.0
    static let maxLevel = 15
    static let tileSize = 512
    static let overlap = 2

    static func imagePoint(_ labelPoint: CGPoint) -> CGPoint {
        CGPoint(x: labelPoint.x * imageWidth / 1476, y: labelPoint.y * imageHeight / 1188)
    }

    struct Level {
        let width: Int
        let height: Int

        init(_ level: Int) {
            let divisor = 1 << (AtlasTileLayout.maxLevel - level)
            width = (Int(AtlasTileLayout.imageWidth) + divisor - 1) / divisor
            height = (Int(AtlasTileLayout.imageHeight) + divisor - 1) / divisor
        }

        // The exporter resizes the entire image to each level's rounded dimensions.
        // In particular the vertical ratio needn't be an exact power of two.
        var imagePixelsPerColumn: Double { AtlasTileLayout.imageWidth / Double(width) }
        var imagePixelsPerRow: Double { AtlasTileLayout.imageHeight / Double(height) }

        func tilePixels(x: Int, y: Int) -> CGRect {
            let size = AtlasTileLayout.tileSize, bleed = AtlasTileLayout.overlap
            let left = max(0, x * size - bleed), top = max(0, y * size - bleed)
            let right = min(width, (x + 1) * size + bleed), bottom = min(height, (y + 1) * size + bleed)
            return CGRect(x: left, y: top, width: right - left, height: bottom - top)
        }

        func tileRect(x: Int, y: Int, origin: CGPoint, scale: Double) -> CGRect {
            let pixels = tilePixels(x: x, y: y)
            let sx = imagePixelsPerColumn * scale, sy = imagePixelsPerRow * scale
            return CGRect(x: origin.x + pixels.minX * sx, y: origin.y + pixels.minY * sy,
                          width: pixels.width * sx, height: pixels.height * sy)
        }

        func visibleTiles(in viewport: CGSize, origin: CGPoint, scale: Double) -> (columns: Range<Int>, rows: Range<Int>)? {
            guard scale > 0, viewport.width > 0, viewport.height > 0 else { return nil }
            let sx = imagePixelsPerColumn * scale, sy = imagePixelsPerRow * scale
            let visible = CGRect(x: -origin.x / sx, y: -origin.y / sy,
                                 width: viewport.width / sx, height: viewport.height / sy)
                .intersection(CGRect(x: 0, y: 0, width: width, height: height))
            guard !visible.isNull, !visible.isEmpty else { return nil }
            let size = Double(AtlasTileLayout.tileSize)
            return (Int(floor(visible.minX / size))..<Int(ceil(visible.maxX / size)),
                    Int(floor(visible.minY / size))..<Int(ceil(visible.maxY / size)))
        }
    }

    /// Pick the coarsest level that supplies a source pixel per physical display pixel.
    static func level(forScale scale: Double, displayScale: Double) -> Int {
        let density = scale * displayScale
        guard density.isFinite, density > 0 else { return 0 }
        for index in 0..<maxLevel {
            let level = Level(index)
            if max(level.imagePixelsPerColumn, level.imagePixelsPerRow) * density <= 1 { return index }
        }
        return maxLevel
    }
}
