import SwiftUI

struct LineSegment {
    let x1: Double, y1: Double, x2: Double, y2: Double
    let color: Color
}

enum LineMapParser {
    static func layers(_ text: String) -> [String] {
        (try? JSONDecoder().decode([String].self, from: Data(text.utf8))) ?? [text]
    }

    static func parse(_ text: String) -> [LineSegment] {
        var segments: [LineSegment] = []
        segments.reserveCapacity(4096)
        for layer in layers(text) {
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
    var follow = false
    var onPan: () -> Void = {}
    var selection: ZonePlace? = nil
    var nextExit: AtlasExit? = nil
    var overlayPlaces: [ZonePlace] = []
    var selectOverlayPlace: (ZonePlace) -> Void = { _ in }

    struct Marker {
        let point: CGPoint
        let isStale: Bool
    }

    @State private var segments: [LineSegment] = []
    @State private var bounds: CGRect = CGRect(x: 0, y: 0, width: 1, height: 1)
    @State private var center: CGPoint?
    @State private var dragOrigin: CGPoint?
    @State private var zoom: CGFloat = 1
    @GestureState private var magnification: CGFloat = 1

    private var cameraCenter: CGPoint {
        if follow, let marker, !marker.isStale, bounds.contains(marker.point) { return marker.point }
        return center ?? CGPoint(x: bounds.midX, y: bounds.midY)
    }

    var body: some View {
        GeometryReader { proxy in
            let size = proxy.size
            let scale = max(0.00001, min(size.width / bounds.width, size.height / bounds.height) * clampedZoom(zoom * magnification))
            let target = cameraCenter
            let offsetX = size.width / 2 - target.x * scale
            let offsetY = size.height / 2 - target.y * scale

            Canvas { context, _ in
                for s in segments {
                    var path = Path()
                    path.move(to: CGPoint(x: s.x1 * scale + offsetX, y: s.y1 * scale + offsetY))
                    path.addLine(to: CGPoint(x: s.x2 * scale + offsetX, y: s.y2 * scale + offsetY))
                    context.stroke(path, with: .color(s.color), lineWidth: max(1, scale * 0.8))
                }
            }
            .background(Color(red: 0.06, green: 0.08, blue: 0.10))
            .contentShape(Rectangle())
            .gesture(DragGesture().onChanged { value in
                if dragOrigin == nil {
                    dragOrigin = target
                    onPan()
                }
                if let origin = dragOrigin {
                    center = CGPoint(x: origin.x - value.translation.width / scale,
                                     y: origin.y - value.translation.height / scale)
                }
            }.onEnded { _ in dragOrigin = nil })
            .simultaneousGesture(MagnifyGesture().updating($magnification) { value, state, _ in
                state = value.magnification
            }.onEnded { value in zoom = clampedZoom(zoom * value.magnification) })
            .overlay {
                let places = ZoneOverlayPin.visible(overlayPlaces, in: size) { point in
                    CGPoint(x: point.x * scale + offsetX, y: point.y * scale + offsetY)
                }
                ForEach(places) { pin in
                    let isExit = pin.place.kind == .exit
                    Button { selectOverlayPlace(pin.place) } label: {
                        Image(systemName: isExit ? "arrowshape.turn.up.right.circle.fill" : "person.crop.circle.fill")
                            .foregroundStyle(isExit ? Color.yellow : Color.cyan)
                            .font(.system(size: 16))
                            .shadow(color: .black, radius: 2)
                            .frame(width: 28, height: 28)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(pin.place.kind.rawValue): \(pin.place.name)")
                    .position(pin.position)
                }
            }
            .overlay {
                if let nextExit {
                    pin("arrowshape.turn.up.right.circle.fill", color: .yellow, point: nextExit.point,
                        scale: scale, offsetX: offsetX, offsetY: offsetY)
                }
                if let place = selection, let point = place.point {
                    pin("mappin.circle.fill", color: .pink, point: point,
                        scale: scale, offsetX: offsetX, offsetY: offsetY)
                }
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
            .overlay(alignment: .bottomTrailing) {
                Button("Fit map", systemImage: "arrow.up.left.and.arrow.down.right") {
                    onPan()
                    center = nil
                    zoom = 1
                }
                .labelStyle(.iconOnly)
                .buttonStyle(.bordered)
                .padding(8)
            }
            .clipped()
        }
        .task(id: text) {
            load()
            center = selection?.point
            rememberFollowCenter()
        }
        .onChange(of: selection) { _, place in
            if let point = place?.point { center = point; zoom = max(zoom, 2) }
        }
        .onChange(of: marker?.point) { _, _ in rememberFollowCenter() }
        .onChange(of: marker?.isStale) { _, _ in rememberFollowCenter() }
        .onChange(of: follow) { _, _ in rememberFollowCenter() }
    }

    private func clampedZoom(_ value: CGFloat) -> CGFloat { min(16, max(1, value)) }

    private func rememberFollowCenter() {
        if follow, let marker, !marker.isStale, bounds.contains(marker.point) { center = marker.point }
    }

    private func pin(_ icon: String, color: Color, point: CGPoint, scale: CGFloat, offsetX: CGFloat, offsetY: CGFloat) -> some View {
        Image(systemName: icon).font(.title3).foregroundStyle(color)
            .shadow(color: .black, radius: 3)
            .position(x: point.x * scale + offsetX, y: point.y * scale + offsetY)
            .accessibilityHidden(true).allowsHitTesting(false)
    }

    private func load() {
        let parsed = LineMapParser.parse(text)
        segments = parsed
        bounds = LineMapParser.bounds(parsed)
    }
}
