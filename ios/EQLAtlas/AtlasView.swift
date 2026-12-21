import SwiftUI
import UIKit

/// Deep Zoom Atlas viewer. Image coordinates are full-resolution pixels (32768×26374).
struct AtlasView: View {
    @EnvironmentObject private var model: AppModel

    @State private var scale: Double = 0
    @State private var offset: CGSize = .zero
    @State private var pinch: PinchState?
    @State private var drag: CGSize?
    @State private var viewport: CGSize = .zero
    @State private var query = ""
    @State private var showSearch = false

    private struct PinchState { let scale: Double; let offset: CGSize }

    private static let labelWidth = 1476.0
    private static let labelHeight = 1188.0

    /// Label-space (1476×1188) to full image pixels.
    private func imagePoint(_ labelPoint: CGPoint) -> CGPoint {
        CGPoint(x: labelPoint.x * TileStore.imageWidth / Self.labelWidth,
                y: labelPoint.y * TileStore.imageHeight / Self.labelHeight)
    }

    private func labelImagePoint(_ label: AtlasLabel) -> CGPoint {
        imagePoint(CGPoint(x: label.x, y: label.y))
    }

    private func fitScale(in size: CGSize) -> Double {
        guard size.width > 0, size.height > 0 else { return 1 }
        return min(size.width / TileStore.imageWidth, size.height / TileStore.imageHeight)
    }

    private var compactMap: Bool { min(viewport.width, viewport.height) < 500 }

    private var center: CGPoint {
        CGPoint(x: viewport.width / 2, y: viewport.height / 2)
    }

    private func screenPoint(_ imagePoint: CGPoint) -> CGPoint {
        CGPoint(x: center.x + offset.width + imagePoint.x * scale,
                y: center.y + offset.height + imagePoint.y * scale)
    }

    // MARK: - Navigation

    private func focus(_ label: AtlasLabel) {
        let fit = fitScale(in: viewport)
        let tierZoom = [1.0, 2.0, 3.0, 6.0, 7.5, 9.0][min(max(label.tier, 0), 5)]
        let target = min(max(fit * tierZoom, fit * 0.5), 40)
        let point = labelImagePoint(label)
        withAnimation(.easeInOut(duration: 0.25)) {
            scale = target
            offset = CGSize(width: -point.x * target, height: -point.y * target)
        }
        model.selectedLabel = label
        model.focusRequest += 1
    }

    private func fit() {
        withAnimation(.easeInOut(duration: 0.25)) {
            fitMap()
        }
    }

    private func fitMap() {
        guard viewport.width > 0, viewport.height > 0 else { return }
        scale = fitScale(in: viewport)
        offset = CGSize(width: -TileStore.imageWidth * scale / 2, height: -TileStore.imageHeight * scale / 2)
    }

    private func fitRoute() {
        guard viewport.width > 0, viewport.height > 0 else { return }
        let points = model.routeSegments.flatMap(\.points).map(imagePoint)
        guard let first = points.first else { return }
        let bounds = points.dropFirst().reduce(CGRect(origin: first, size: .zero)) { bounds, point in
            bounds.union(CGRect(origin: point, size: .zero))
        }
        let fit = fitScale(in: viewport)
        let target = min(fit * 9, 0.8 * min(viewport.width / max(1, bounds.width), viewport.height / max(1, bounds.height)))
        withAnimation(.easeInOut(duration: 0.25)) {
            scale = target
            offset = CGSize(width: -bounds.midX * target, height: -bounds.midY * target)
        }
    }

    private func zoom(by factor: Double) {
        let fit = fitScale(in: viewport)
        let target = min(max(scale * factor, fit * 0.5), 40)
        let ratio = scale > 0 ? target / scale : 1
        withAnimation(.easeInOut(duration: 0.18)) {
            offset = CGSize(width: offset.width * ratio, height: offset.height * ratio)
            scale = target
        }
    }

    // MARK: - Drawing

    private func tileRect(level: Int, x: Int, y: Int) -> CGRect {
        let tile = TileStore.tileScreenSize(level: level, scale: scale)
        return CGRect(x: center.x + offset.width + Double(x) * tile,
                      y: center.y + offset.height + Double(y) * tile,
                      width: tile, height: tile)
    }

    private var atlasCanvas: some View {
        Canvas { context, _ in
            guard scale > 0, viewport.width > 0 else { return }
            let level = TileStore.level(forScale: scale)
            let size = TileStore.levelSize(level)
            let tile = TileStore.tileScreenSize(level: level, scale: scale)
            guard tile > 0 else { return }
            let cols = Int(ceil(size.width / TileStore.tileSize))
            let rows = Int(ceil(size.height / TileStore.tileSize))
            let minX = max(0, Int(floor((0 - center.x - offset.width) / tile)))
            let maxX = min(cols - 1, Int(floor((viewport.width - center.x - offset.width) / tile)))
            let minY = max(0, Int(floor((0 - center.y - offset.height) / tile)))
            let maxY = min(rows - 1, Int(floor((viewport.height - center.y - offset.height) / tile)))
            guard minX <= maxX, minY <= maxY else { return }
            for y in minY...maxY {
                for x in minX...maxX {
                    guard let image = TileStore.shared.image(level: level, x: x, y: y) else { continue }
                    context.draw(context.resolve(Image(uiImage: image)),
                                 in: tileRect(level: level, x: x, y: y))
                }
            }
        }
        .allowsHitTesting(false)
    }

    private var routeCanvas: some View {
        Canvas { context, _ in
            for segment in model.routeSegments {
                var path = Path()
                for (index, labelPoint) in segment.points.enumerated() {
                    let point = screenPoint(imagePoint(labelPoint))
                    if index == 0 { path.move(to: point) } else { path.addLine(to: point) }
                }
                let style = StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round, dash: segment.style.dash)
                context.stroke(path, with: .color(Self.color(segment.style.colorHex)), style: style)
            }
        }
        .allowsHitTesting(false)
    }

    private struct PlacedLabel: Identifiable {
        let label: AtlasLabel
        let style: AtlasLabelStyle
        let position: CGPoint
        let showName: Bool
        let opacity: Double
        var id: String { label.id }
    }

    private func visibleLabels() -> [PlacedLabel] {
        guard scale > 0, viewport.width > 0, viewport.height > 0 else { return [] }
        let ratio = scale / fitScale(in: viewport)
        let route = model.routeSteps.compactMap { model.routeLabel(for: $0.zone)?.id }
        let routeIDs = Set(route)
        let endpointIDs = Set([route.first, route.last].compactMap { $0 })
        let selectedID = model.selectedLabel?.id
        func priority(_ label: AtlasLabel) -> Int {
            if label.id == selectedID { return 0 }
            if endpointIDs.contains(label.id) { return 1 }
            if routeIDs.contains(label.id) { return 2 }
            return 3
        }
        let viewportRect = CGRect(origin: .zero, size: viewport)
        let candidates = model.labels.filter {
            priority($0) < 3 || ratio >= AtlasLabelLayout.minimumZoom(tier: $0.tier, compact: compactMap)
        }.sorted { lhs, rhs in
            let left = priority(lhs), right = priority(rhs)
            if left != right { return left < right }
            if lhs.tier != rhs.tier { return lhs.tier < rhs.tier }
            return lhs.id < rhs.id
        }

        var occupied: [CGRect] = []
        var placed: [PlacedLabel] = []
        for label in candidates {
            let anchor = screenPoint(labelImagePoint(label))
            // Skip offscreen points before measuring text during gestures.
            guard viewportRect.insetBy(dx: -280, dy: -40).contains(anchor) else { continue }
            let style = AtlasLabelStyle(label: label, compact: compactMap)
            let bounds = AtlasLabelLayout.bounds(anchor: anchor, text: style.size, placement: style.placement)
            guard viewportRect.intersects(bounds) else { continue }
            let padded = bounds.insetBy(dx: -4, dy: -2)
            if occupied.contains(where: { $0.intersects(padded) }) {
                // Keep the route dot even when there isn't room for its name.
                if routeIDs.contains(label.id), style.placement != .centered, viewportRect.contains(anchor) {
                    placed.append(.init(label: label, style: style, position: anchor, showName: false, opacity: 1))
                }
                continue
            }
            occupied.append(padded)
            let emphasis = model.routeSteps.isEmpty || priority(label) < 3
            placed.append(.init(label: label, style: style, position: CGPoint(x: bounds.midX, y: bounds.midY),
                                showName: true, opacity: emphasis ? 1 : 0.30))
        }
        return placed.reversed()
    }

    // MARK: - Body

    var body: some View {
        ZStack {
            Color(red: 0.06, green: 0.08, blue: 0.13).ignoresSafeArea()
            atlasCanvas
            routeCanvas

            ForEach(visibleLabels()) { placed in
                LabelView(label: placed.label, style: placed.style, showName: placed.showName)
                    .opacity(placed.opacity)
                    .position(placed.position)
                    .onTapGesture { model.selectedLabel = placed.label }
                    .accessibilityLabel(placed.label.name)
                    .accessibilityAddTraits(.isButton)
            }

            if let selected = model.selectedLabel {
                Circle()
                    .stroke(Color(red: 0.54, green: 0.91, blue: 1), lineWidth: 2)
                    .frame(width: 34, height: 34)
                    .shadow(color: .cyan, radius: 4)
                    .position(screenPoint(labelImagePoint(selected)))
                    .allowsHitTesting(false)
            }

            if !model.routeSegments.isEmpty {
                RouteLegendView(segments: model.routeSegments)
            }

            controls
            if showSearch { searchPanel }
            if let error = model.loadError {
                Text(error).foregroundStyle(.red).padding().background(.ultraThinMaterial)
            }
        }
        .background(BackgroundReader(size: $viewport))
        .contentShape(Rectangle())
        .gesture(dragGesture)
        .gesture(pinchGesture)
        .onTapGesture(count: 2) { fit() }
        .overlay(alignment: .topTrailing) {
            Button {
                showSearch.toggle()
            } label: {
                Image(systemName: "magnifyingglass")
                    .frame(width: 44, height: 44)
                    .background(.ultraThinMaterial, in: Circle())
            }
            .accessibilityLabel("Find on Atlas")
            .padding()
        }
        .safeAreaInset(edge: .bottom) {
            VStack(spacing: 8) {
                if !model.routeSteps.isEmpty || !model.routeMessage.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text(model.routeMessage.isEmpty ? "Route" : model.routeMessage)
                                .font(.subheadline.weight(.semibold))
                            Spacer()
                            Button("Clear") { model.clearRoute() }
                                .font(.caption)
                        }
                        if !model.routeSteps.isEmpty {
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 6) {
                                    ForEach(Array(model.routeSteps.enumerated()), id: \.element.id) { index, step in
                                        if index > 0 {
                                            Image(systemName: "chevron.right")
                                                .font(.caption2)
                                                .foregroundStyle(.secondary)
                                        }
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(model.displayName(step.zone))
                                            if !step.stop.isEmpty {
                                                Text(step.stop).foregroundStyle(.secondary)
                                            }
                                        }
                                        .font(.caption)
                                        .lineLimit(1)
                                    }
                                }
                            }
                        }
                    }
                    .padding(10)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12))
                    .padding(.horizontal)
                }

                if let selected = model.selectedLabel {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(selected.name).font(.headline)
                            Text(selected.type ?? "label").font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Button("Close") { model.selectedLabel = nil }
                    }
                    .padding(12)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12))
                    .padding(.horizontal)
                }
            }
            .padding(.bottom, 4)
        }
        .onChange(of: viewport, initial: true) { _, _ in
            if scale == 0 { fitMap() }
            if model.selectedTab == .atlas, !model.routeSegments.isEmpty { fitRoute() }
        }
        .onChange(of: model.selectedTab, initial: true) { _, tab in
            if tab == .atlas { fitRoute() }
        }
    }

    private var searchPanel: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                TextField("Place, landmark, or zone ID", text: $query)
                    .textFieldStyle(.roundedBorder)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .onSubmit {
                        if let first = model.search(query).first {
                            focus(first); showSearch = false
                        }
                    }
                Button("Done") { showSearch = false }
            }
            let results = model.search(query)
            if results.isEmpty && !query.isEmpty {
                Text("No matches").font(.caption).foregroundStyle(.secondary)
            } else if !query.isEmpty {
                ForEach(results.prefix(12)) { label in
                    Button {
                        focus(label); showSearch = false
                    } label: {
                        HStack {
                            Text(label.name).frame(maxWidth: .infinity, alignment: .leading)
                            Text(label.type ?? "label").font(.caption2).foregroundStyle(.secondary)
                        }
                    }
                    .buttonStyle(.plain)
                }
            } else {
                Text("Search place names or zone IDs.").font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding(12)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12))
        .padding()
    }

    private var controls: some View {
        VStack {
            Spacer()
            HStack {
                Spacer()
                VStack(spacing: 8) {
                    Button { zoom(by: 1.35) } label: { Image(systemName: "plus") }
                    Button { zoom(by: 1 / 1.35) } label: { Image(systemName: "minus") }
                    Button { fit() } label: { Image(systemName: "arrow.up.left.and.arrow.down.right") }
                        .accessibilityLabel("Fit Atlas")
                }
                .buttonStyle(.bordered)
                .controlSize(.large)
                .padding()
            }
        }
    }

    // MARK: - Gestures

    private var dragGesture: some Gesture {
        DragGesture(minimumDistance: 2)
            .onChanged { value in
                if drag == nil { drag = offset }
                guard let start = drag else { return }
                offset = CGSize(width: start.width + value.translation.width,
                                height: start.height + value.translation.height)
            }
            .onEnded { _ in drag = nil }
    }

    private var pinchGesture: some Gesture {
        MagnificationGesture()
            .onChanged { value in
                let fit = fitScale(in: viewport)
                if pinch == nil { pinch = PinchState(scale: scale, offset: offset) }
                guard let start = pinch else { return }
                let target = min(max(start.scale * value, fit * 0.5), 40)
                let ratio = target / start.scale
                scale = target
                // Keep the viewport centre's image point anchored during the pinch.
                offset = CGSize(width: start.offset.width * ratio, height: start.offset.height * ratio)
            }
            .onEnded { _ in pinch = nil }
    }

    static func color(_ rgb: UInt32) -> Color {
        Color(red: Double((rgb >> 16) & 0xff) / 255,
              green: Double((rgb >> 8) & 0xff) / 255,
              blue: Double(rgb & 0xff) / 255)
    }
}

/// Reports the container size without affecting layout.
private struct BackgroundReader: View {
    @Binding var size: CGSize
    var body: some View {
        GeometryReader { proxy in
            Color.clear.onAppear { size = proxy.size }
                .onChange(of: proxy.size) { _, newValue in size = newValue }
        }
    }
}

private struct AtlasLabelStyle {
    let text: String
    let font: Font
    let size: CGSize
    let placement: AtlasLabelLayout.Placement

    init(label: AtlasLabel, compact: Bool) {
        let water = label.type == "water"
        let sizes: [CGFloat] = compact ? [18, 15, 14, 12] : [24, 19, 16, 12]
        let pointSize = water ? (compact ? 13 : 16) : sizes[min(max(label.tier, 0), 3)]
        text = !water && label.tier == 0 ? label.name.uppercased() : label.name
        let base = Font.system(size: pointSize, weight: water ? .regular : (label.tier <= 1 ? .bold : .semibold), design: .serif)
        font = water ? base.italic() : base
        placement = water ? .centered : (label.dotSide == "left" ? .textRight : .textLeft)

        let systemFont = UIFont.systemFont(ofSize: pointSize, weight: water ? .regular : (label.tier <= 1 ? .bold : .semibold))
        let serif = systemFont.fontDescriptor.withDesign(.serif) ?? systemFont.fontDescriptor
        let descriptor = water ? (serif.withSymbolicTraits(.traitItalic) ?? serif) : serif
        let measuredFont = UIFont(descriptor: descriptor, size: pointSize)
        let measured = (text as NSString).size(withAttributes: [.font: measuredFont])
        size = CGSize(width: ceil(measured.width) + 2, height: ceil(measured.height) + 2)
    }
}

private struct LabelView: View {
    let label: AtlasLabel
    let style: AtlasLabelStyle
    let showName: Bool

    var body: some View {
        if !showName {
            dot
        } else if style.placement == .centered {
            name
        } else {
            HStack(spacing: AtlasLabelLayout.gap) {
                if style.placement == .textRight { dot }
                name
                if style.placement == .textLeft { dot }
            }
            .environment(\.layoutDirection, .leftToRight)
            .fixedSize()
        }
    }

    private var name: some View {
        Text(style.text)
            .font(style.font)
            .foregroundStyle(style.placement == .centered ? Color(red: 0.76, green: 0.86, blue: 0.89)
                             : (label.tier == 0 ? Color(red: 1, green: 0.90, blue: 0.66) : .white))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .frame(width: style.size.width, height: style.size.height)
            .shadow(color: .black, radius: 2)
    }

    private var dot: some View {
        Circle()
            .fill(label.tier >= 4 ? Color.purple : Color.orange)
            .frame(width: AtlasLabelLayout.dotDiameter, height: AtlasLabelLayout.dotDiameter)
            .overlay(Circle().stroke(Color.black, lineWidth: 1))
    }
}

struct RouteLegendView: View {
    let segments: [RouteSegment]

    var body: some View {
        VStack {
            Spacer()
            HStack {
                ForEach(TravelStyle.allCases) { style in
                    if segments.contains(where: { $0.style == style }) {
                        Label(style.label, systemImage: "minus")
                            .font(.caption)
                            .foregroundStyle(AtlasView.color(style.colorHex))
                    }
                }
                Spacer()
            }
            .padding(8)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 8))
            .padding()
        }
        .allowsHitTesting(false)
    }
}
