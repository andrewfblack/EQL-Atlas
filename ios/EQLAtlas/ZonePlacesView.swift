import SwiftUI

struct ZonePlacesView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @EnvironmentObject private var atlas: AppModel
    @Environment(\.dismiss) private var dismiss
    let zone: String
    let mapText: String?
    var bundledNPCs: [ZonePlace] = []
    let select: (ZonePlace) -> Void

    @State private var query = ""
    @State private var labels: [ZonePlace] = []
    @State private var online: [ZonePlace] = []
    @State private var status: String?
    @State private var loading = false

    private var matches: [ZonePlace] {
        let tokens = AppModel.searchText(query).split(separator: " ")
        var seen: Set<String> = []
        return (atlas.places(in: zone) + labels + bundledNPCs + online).filter { place in
            let text = AppModel.searchText([place.name, place.detail ?? "", place.kind.rawValue].joined(separator: " "))
            return tokens.allSatisfy { text.contains($0) } && seen.insert(place.id).inserted
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    if direct.isPaired {
                        Button("Load NPCs & quest starters from PC") { Task { await loadOnline() } }.disabled(loading)
                        if loading { ProgressView() }
                    } else if bundledNPCs.isEmpty {
                        Text("Pair a PC to look up NPCs and quest starters from the EQL Wiki.").foregroundStyle(.secondary)
                    } else {
                        Text("NPC locations from the bundled EQL In-Game POI pack. Pair a PC for additional EQL Wiki listings.")
                            .foregroundStyle(.secondary)
                    }
                    if let status { Text(status).font(.footnote).foregroundStyle(.secondary) }
                }
                let results = matches
                Section("Places (\(results.count))") {
                    if results.isEmpty { Text("No matching places.").foregroundStyle(.secondary) }
                    ForEach(results) { place in
                        if place.point != nil, mapText != nil {
                            Button {
                                select(place)
                                dismiss()
                            } label: { row(place) }
                        } else {
                            row(place)
                        }
                    }
                }
            }
            .navigationTitle(atlas.displayName(zone))
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, prompt: "Exit, landmark, NPC, or quest")
            .toolbar { Button("Done") { dismiss() } }
            .task { labels = mapText.map { ZonePlace.labels(in: LineMapParser.layers($0)) } ?? [] }
        }
    }

    private func row(_ place: ZonePlace) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(place.name).foregroundStyle(.primary)
            Text([place.kind.rawValue, place.detail].compactMap { $0 }.joined(separator: " · "))
                .font(.caption).foregroundStyle(.secondary)
            Text(place.location.map { "/loc \($0)" } ?? "No fixed location listed")
                .font(.caption.monospacedDigit()).foregroundStyle(.secondary)
        }
    }

    private func loadOnline() async {
        guard !loading else { return }
        loading = true
        status = nil
        defer { loading = false }
        do {
            online = try await direct.zonePlaces(zone: zone)
            status = online.isEmpty ? "No NPCs or quest starters listed." : "Source: EQL Wiki via your PC."
        } catch let error as DirectError {
            status = error.description
        } catch {
            status = "Could not reach the linked PC. Offline places are still available."
        }
    }
}
