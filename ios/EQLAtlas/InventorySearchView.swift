import SwiftUI

struct InventorySearchView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @State private var report: DirectInventorySearch?
    @State private var query = ""
    @State private var storage: DirectInventoryLocation?
    @State private var limit = 100

    private var filter: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        List {
            DirectConnectFeedback()
            if let report, direct.isPaired {
                if !report.unreadable.isEmpty {
                    Section("Incomplete results") {
                        Text("Could not read these exports: \(report.unreadable.joined(separator: ", ")).")
                    }
                }
                if report.snapshots.isEmpty {
                    Text(report.unreadable.isEmpty
                         ? "No inventory exports found. Select the game folder on the PC and run /outputfile inventory in game."
                         : "No inventory exports could be read.")
                        .foregroundStyle(.secondary)
                } else {
                    Section {
                        Picker("Location", selection: $storage) {
                            Text("All locations").tag(nil as DirectInventoryLocation?)
                            ForEach(DirectInventoryLocation.allCases) { location in
                                Text(location.title).tag(Optional(location))
                            }
                        }
                    } footer: {
                        Text("Searched snapshots: \(report.snapshots.count). Characters without an export aren’t included. Shared bank items use the newest snapshot per known server.")
                    }
                    results(report)
                }
            }
        }
        .navigationTitle("Inventory Search")
        .searchable(text: $query, prompt: "Item name, slot, or effect")
        .onChange(of: query) { _, _ in limit = 100 }
        .onChange(of: storage) { _, _ in limit = 100 }
        .task { await reload() }
        .refreshable { await reload() }
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") { Task { await reload() } }
                .disabled(direct.busy || !direct.isPaired)
        }
    }

    @ViewBuilder
    private func results(_ report: DirectInventorySearch) -> some View {
        if filter.isEmpty {
            Text("Enter an item name to search across character exports.").foregroundStyle(.secondary)
        } else {
            let matches = report.matches(filter, storage: storage)
            Section("Matches (\(matches.count))") {
                if matches.isEmpty { Text("No matching items in the available exports.").foregroundStyle(.secondary) }
                ForEach(matches.prefix(limit)) { match in
                    let item = match.item, source = match.snapshot.source
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(item.name) ×\(item.count)")
                        Text("\(source.stockOwner) · \(source.stockServer ?? "Server not specified")")
                            .font(.subheadline)
                        Text("\(item.storage.title) · \(item.slot)")
                            .font(.caption).foregroundStyle(.secondary)
                        Text(match.snapshot.modified.map { "Exported \($0.formatted(date: .abbreviated, time: .shortened))" } ?? "Export date unavailable")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
                if limit < matches.count { Button("Show more") { limit += 100 } }
            }
        }
    }

    private func reload() async {
        guard !direct.busy else { return }
        report = await direct.loadInventorySearch()
    }
}
