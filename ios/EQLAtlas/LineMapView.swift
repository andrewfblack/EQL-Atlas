import SwiftUI

struct LineSegment {
    let x1: Double, y1: Double, x2: Double, y2: Double
    let color: Color
}

enum LineMapParser {
    static func parse(_ text: String) -> [LineSegment] {
        // Each entry is a layer of newline-separated map records.
        let layers = (try? JSONDecoder().decode([String].self, from: Data(text.utf8))) ?? [text]

        var segments: [LineSegment] = []
        segments.reserveCapacity(4096)
        for layer in layers {
            for rawLine in layer.split(whereSeparator: \.isNewline) {
                let line = rawLine.trimmingCharacters(in: .whitespaces)
                guard line.hasPrefix("L ") else { continue }
                let parts = line.dropFirst(2).split(separator: ",", omittingEmptySubsequences: false)
                guard parts.count >= 9 else { continue }
                let values = parts.prefix(9).compactMap { Double($0.trimmingCharacters(in: .whitespaces)) }
                guard values.count == 9, values.allSatisfy(\.isFinite) else { continue }
                func ink(_ value: Double) -> Double { (95 + min(255, max(0, value)) * 0.58) / 255 }
                segments.append(LineSegment(
                    x1: values[0], y1: values[1], x2: values[3], y2: values[4],
                    color: Color(red: ink(values[6]), green: ink(values[7]), blue: ink(values[8]))
                ))
            }
        }
        return segments
    }

    static func bounds(_ segments: [LineSegment]) -> CGRect {
        guard let first = segments.first else { return CGRect(x: 0, y: 0, width: 1, height: 1) }
        var minX = min(first.x1, first.x2), maxX = max(first.x1, first.x2)
        var minY = min(first.y1, first.y2), maxY = max(first.y1, first.y2)
        for s in segments.dropFirst() {
            minX = min(minX, s.x1, s.x2); maxX = max(maxX, s.x1, s.x2)
            minY = min(minY, s.y1, s.y2); maxY = max(maxY, s.y1, s.y2)
        }
        if maxX <= minX { maxX = minX + 1 }
        if maxY <= minY { maxY = minY + 1 }
        let padX = (maxX - minX) * 0.04
        let padY = (maxY - minY) * 0.04
        return CGRect(x: minX - padX, y: minY - padY, width: (maxX - minX) + padX * 2, height: (maxY - minY) + padY * 2)
    }
}

struct LineMapView: View {
    let text: String
    var marker: Marker? = nil

    struct Marker {
        let point: CGPoint
        let isStale: Bool
    }

    @State private var segments: [LineSegment] = []
    @State private var bounds: CGRect = CGRect(x: 0, y: 0, width: 1, height: 1)

    var body: some View {
        GeometryReader { proxy in
            let size = proxy.size
            let scale = min(size.width / bounds.width, size.height / bounds.height)
            let offsetX = (size.width - bounds.width * scale) / 2 - bounds.minX * scale
            let offsetY = (size.height - bounds.height * scale) / 2 - bounds.minY * scale

            Canvas { context, _ in
                for s in segments {
                    var path = Path()
                    path.move(to: CGPoint(x: s.x1 * scale + offsetX, y: s.y1 * scale + offsetY))
                    path.addLine(to: CGPoint(x: s.x2 * scale + offsetX, y: s.y2 * scale + offsetY))
                    context.stroke(path, with: .color(s.color), lineWidth: max(1, scale * 0.8))
                }
            }
            .background(Color(red: 0.06, green: 0.08, blue: 0.10))
            .overlay {
                if let marker, !segments.isEmpty, bounds.contains(marker.point) {
                    Circle()
                        .fill(marker.isStale ? .orange : .cyan)
                        .overlay { Circle().strokeBorder(.white, lineWidth: 2) }
                        .frame(width: 16, height: 16)
                        .shadow(color: .black, radius: 3)
                        .position(x: marker.point.x * scale + offsetX, y: marker.point.y * scale + offsetY)
                        .accessibilityHidden(true)
                        .allowsHitTesting(false)
                }
            }
            .overlay(alignment: .top) {
                if let marker, !segments.isEmpty, !bounds.contains(marker.point) {
                    Text("Last /loc is outside the bundled map")
                        .font(.caption)
                        .padding(8)
                        .background(.regularMaterial, in: Capsule())
                        .padding(8)
                }
            }
        }
        .onAppear { load() }
    }

    private func load() {
        guard segments.isEmpty else { return }
        let parsed = LineMapParser.parse(text)
        segments = parsed
        bounds = LineMapParser.bounds(parsed)
    }
}
