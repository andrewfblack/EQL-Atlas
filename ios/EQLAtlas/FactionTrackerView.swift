import SwiftUI

struct FactionTrackerView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @State private var catalog: DirectFactionCatalog?

    var body: some View {
        List {
            DirectConnectFeedback()
            if let catalog, direct.isPaired {
                if catalog.characters.isEmpty {
                    Text("No characters found. Select a log on the PC or run /outputfile faction in game.")
                        .foregroundStyle(.secondary)
                } else {
                    Section("Characters") {
                        ForEach(catalog.characters) { character in
                            NavigationLink {
                                FactionReportView(character: character)
                            } label: {
                                VStack(alignment: .leading) {
                                    Text(character.name)
                                    Text(character.server ?? "Server not specified").foregroundStyle(.secondary)
                                    if character.id == catalog.preferred {
                                        Text("Active on PC").font(.caption).foregroundStyle(.secondary)
                                    }
                                }
                            }
                            .disabled(direct.busy)
                        }
                    }
                }
            }
        }
        .navigationTitle("Faction Tracker")
        .task { await reload() }
        .refreshable { await reload() }
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") { Task { await reload() } }
                .disabled(direct.busy || !direct.isPaired)
        }
    }

    private func reload() async {
        guard !direct.busy else { return }
        catalog = await direct.loadFactionCharacters()
    }
}

private struct FactionReportView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    let character: DirectFactionCharacter
    @State private var report: DirectFactionReport?
    @State private var query = ""

    private func matches(_ name: String) -> Bool {
        let text = query.trimmingCharacters(in: .whitespacesAndNewlines)
        return text.isEmpty || name.localizedStandardContains(text)
    }

    var body: some View {
        List {
            DirectConnectFeedback()
            if let report, direct.isPaired {
                Section("Exported standing") {
                    if let snapshot = report.snapshot {
                        Text("Exported \(snapshot.date.formatted(date: .abbreviated, time: .shortened))")
                            .font(.caption).foregroundStyle(.secondary)
                        let rows = snapshot.rows.filter { matches($0.name) }
                        if rows.isEmpty {
                            Text(snapshot.rows.isEmpty ? "This export has no faction standings." : "No exported factions match.")
                                .foregroundStyle(.secondary)
                        }
                        ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                            VStack(alignment: .leading) {
                                Text(row.name)
                                Text("Standing: \(row.standing) · Points to max: \(row.pointsToMax)")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    } else {
                        Text(report.snapshotIssue ?? "No faction export found for this character. Run /outputfile faction in game, then refresh.")
                            .foregroundStyle(.secondary)
                    }
                }
                Section {
                    if let changes = report.changes {
                        let rows = changes.filter { matches($0.name) }
                        if rows.isEmpty {
                            Text(changes.isEmpty ? "No faction changes recorded in saved sessions." : "No logged factions match.")
                                .foregroundStyle(.secondary)
                        }
                        ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                            VStack(alignment: .leading) {
                                Text(row.name)
                                Text("Gains: \(row.gain) · Losses: \(row.loss) · Net: \(row.net)")
                                    .font(.caption).foregroundStyle(.secondary)
                                if row.unknown > 0 {
                                    Text("Changes without a recorded amount: \(row.unknown)")
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                    } else {
                        Text("Could not read saved faction changes on the PC.").foregroundStyle(.secondary)
                    }
                } header: {
                    Text("Changes from saved logs")
                } footer: {
                    Text("Logged changes are not your current standing.")
                }
            }
        }
        .navigationTitle(character.name)
        .searchable(text: $query, prompt: "Faction name")
        .task { await reload() }
        .refreshable { await reload() }
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") { Task { await reload() } }
                .disabled(direct.busy || !direct.isPaired)
        }
    }

    private func reload() async {
        guard !direct.busy else { return }
        report = await direct.loadFactions(for: character)
    }
}
