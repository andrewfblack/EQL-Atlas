import Foundation
#if canImport(CoreGraphics)
import CoreGraphics
#endif

enum AtlasLabelLayout {
    static let dotDiameter: CGFloat = 8
    static let gap: CGFloat = 5

    enum Placement { case textLeft, textRight, centered }

    static func minimumZoom(tier: Int, compact: Bool) -> Double {
        let thresholds: [Double] = compact ? [0, 1.8, 2.8, 5.2, 8] : [0, 1.2, 1.5, 3, 3.8]
        return thresholds[min(max(tier, 0), thresholds.count - 1)]
    }

    /// Bounds encompass the text and dot, while the dot's center stays on the map anchor.
    static func bounds(anchor: CGPoint, text: CGSize, placement: Placement) -> CGRect {
        let radius = dotDiameter / 2
        let height = max(text.height, dotDiameter)
        let width = text.width + dotDiameter + gap
        switch placement {
        case .textLeft:
            return CGRect(x: anchor.x + radius - width, y: anchor.y - height / 2, width: width, height: height)
        case .textRight:
            return CGRect(x: anchor.x - radius, y: anchor.y - height / 2, width: width, height: height)
        case .centered:
            return CGRect(x: anchor.x - text.width / 2, y: anchor.y - text.height / 2, width: text.width, height: text.height)
        }
    }
}
