import SwiftUI
import UIKit

/// Offline zone guide: bundled 2048px overview renders generated on the PC.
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
                        "No zone overviews",
                        systemImage: "map",
                        description: Text(model.loadError ?? "Run ios/prepare-resources.sh to bundle the generated maps.")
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
    let zone: ZoneOverview

    var body: some View {
        Group {
            if let image = TileStore.shared.overview(named: zone.file) {
                ScrollView([.horizontal, .vertical]) {
                    Image(uiImage: image)
                        .resizable()
                        .interpolation(.high)
                        .scaledToFit()
                        .frame(minWidth: 320, minHeight: 320)
                        .padding()
                }
            } else {
                ContentUnavailableView("Overview unavailable", systemImage: "photo")
            }
        }
        .navigationTitle(zone.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}
