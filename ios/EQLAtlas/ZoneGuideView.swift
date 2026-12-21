import SwiftUI
import UIKit

/// Offline zone guide: bundled line maps, with optional colored maps downloaded from a linked PC.
struct ZoneGuideView: View {
    @EnvironmentObject private var model: AppModel
    @State private var query = ""

    private var matches: [ZoneOverview] {
        let all = model.zones
        let q = AppModel.searchText(query)
        guard !q.isEmpty else { return all }
        return all.filter {
            AppModel.searchText($0.name).contains(q) || AppModel.searchText($0.id).contains(q)
        }
    }

    var body: some View {
        NavigationStack {
            Group {
                if model.zones.isEmpty {
                    ContentUnavailableView(
                        "No zone maps",
                        systemImage: "map",
                        description: Text(model.loadError ?? "Run ios/prepare-resources.sh to bundle the line maps.")
                    )
                } else {
                    List(matches) { zone in
                        NavigationLink(value: zone) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(zone.name)
                                Text(zone.id).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }
                    .navigationDestination(for: ZoneOverview.self) { zone in
                        ZoneDetailView(zone: zone)
                    }
                }
            }
            .searchable(text: $query, prompt: "Zone name or ID")
            .navigationTitle("Zones")
        }
    }
}

struct ZoneDetailView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @EnvironmentObject private var model: AppModel
    let zone: ZoneOverview

    @State private var showColored = false
    @State private var coloredImage: UIImage?
    @State private var status = ""
    @State private var busy = false
    @State private var showingPlaces = false
    @State private var selectedPlace: ZonePlace?
    @AppStorage("zoneMapShowExits") private var showExits = true
    @AppStorage("zoneMapShowNPCs") private var showNPCs = false

    private var mapText: String? { TileStore.shared.lineMapText(named: zone.file) }
    private var exits: [ZonePlace] { model.places(in: zone.id).filter { $0.kind == .exit } }
    private var npcs: [ZonePlace] { model.bundledNPCs(in: zone.id) }

    private var overlayPlaces: [ZonePlace] {
        (showExits ? exits : []) + (showNPCs ? npcs : [])
    }

    var body: some View {
        VStack(spacing: 0) {
            mapContent
            controlBar
        }
        .navigationTitle(zone.name)
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { loadColoredIfAvailable() }
        .toolbar {
            Menu("Map overlays", systemImage: "square.3.layers.3d") {
                Toggle("Exits", isOn: $showExits).disabled(exits.isEmpty)
                Toggle("NPCs", isOn: $showNPCs).disabled(npcs.isEmpty)
            }
            .disabled(showColored || mapText == nil)
            Button("Find places", systemImage: "magnifyingglass") { showingPlaces = true }
        }
        .onChange(of: showExits) { _, shown in
            if !shown, selectedPlace?.kind == .exit { selectedPlace = nil }
        }
        .onChange(of: showNPCs) { _, shown in
            if !shown, selectedPlace?.kind == .npc { selectedPlace = nil }
        }
        .sheet(isPresented: $showingPlaces) {
            ZonePlacesView(zone: zone.id, mapText: mapText, bundledNPCs: npcs) { place in
                selectedPlace = place
                showColored = false
            }
        }
    }

    @ViewBuilder
    private var mapContent: some View {
        if showColored, let image = coloredImage {
            ScrollView([.horizontal, .vertical]) {
                Image(uiImage: image)
                    .resizable()
                    .interpolation(.high)
                    .scaledToFit()
                    .frame(minWidth: 320, minHeight: 320)
                    .padding()
            }
        } else if let text = mapText {
            LineMapView(text: text, selection: selectedPlace, overlayPlaces: overlayPlaces,
                        selectOverlayPlace: { selectedPlace = $0 })
        } else {
            ContentUnavailableView("Map unavailable", systemImage: "photo")
        }
    }

    private var controlBar: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let place = selectedPlace, !showColored {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Label(place.name, systemImage: "mappin.circle").font(.subheadline)
                        let detail = [place.detail, place.location.map { "/loc \($0)" }].compactMap { $0 }
                        if !detail.isEmpty { Text(detail.joined(separator: " · ")).font(.caption).foregroundStyle(.secondary) }
                    }
                    Spacer()
                    Button("Clear selection", systemImage: "xmark.circle") { selectedPlace = nil }
                        .labelStyle(.iconOnly)
                }
            }
            if !status.isEmpty {
                Text(status).font(.caption).foregroundStyle(.secondary)
            }
            HStack {
                if coloredImage != nil {
                    Button(showColored ? "Show line map" : "Show colored map") {
                        showColored.toggle()
                    }
                    .buttonStyle(.bordered)
                }
                if direct.isPaired {
                    Button(busy ? "Downloading…" : (coloredImage == nil ? "Download colored map from PC" : "Refresh colored map")) {
                        Task { await downloadColored() }
                    }
                    .buttonStyle(.bordered)
                    .disabled(busy)
                } else if coloredImage == nil {
                    Text("Pair a PC in Companion to download colored maps.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
            }
        }
        .padding(10)
        .background(.ultraThinMaterial)
    }

    private func loadColoredIfAvailable() {
        if TileStore.shared.hasColoredOverview(zone: zone.id),
           let image = TileStore.shared.overview(named: "\(zone.id).png") {
            coloredImage = image
        }
    }

    private func downloadColored() async {
        busy = true
        status = ""
        defer { busy = false }
        do {
            let maps = try await direct.availableColoredMaps().filter { $0.zone == zone.id }
            guard let match = maps.first(where: \.isOverview) ?? maps.first else {
                status = "No colored map for this zone was found on the linked PC."
                return
            }
            let data = try await direct.downloadColoredMap(id: match.id)
            guard let image = UIImage(data: data) else {
                status = "The linked PC returned an unreadable map image."
                return
            }
            _ = try TileStore.shared.saveColoredOverview(zone: zone.id, data: data)
            coloredImage = image
            showColored = true
            status = "Colored map downloaded from PC."
        } catch let error as DirectError {
            status = error.description
        } catch {
            status = "Could not download colored map: \(error.localizedDescription)"
        }
    }
}
