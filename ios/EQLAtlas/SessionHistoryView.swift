import SwiftUI

struct SessionHistoryView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @State private var character: DirectSession.Character?

    private var characters: [DirectSession.Character] {
        Set(direct.sessions.map(\.character)).sorted { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
    }

    private var selection: DirectSession.Character? {
        character.flatMap { characters.contains($0) ? $0 : nil }
    }

    private var sessions: [DirectSession] {
        guard let selection else { return direct.sessions }
        return direct.sessions.filter { $0.character == selection }
    }

    var body: some View {
        List {
            DirectConnectFeedback()
            if !characters.isEmpty {
                Picker("Character", selection: Binding(get: { selection }, set: { character = $0 })) {
                    Text("All characters").tag(nil as DirectSession.Character?)
                    ForEach(characters, id: \.self) { person in
                        Text(person.title).tag(Optional(person))
                    }
                }
            }
            if sessions.isEmpty && !direct.busy && direct.lastError == nil {
                Text("No recorded sessions on the linked PC.").foregroundStyle(.secondary)
            }
            ForEach(sessions) { session in
                NavigationLink {
                    SessionDetailView(session: session)
                } label: {
                    SessionRow(session: session)
                }
            }
        }
        .navigationTitle("Session History")
        .task { await direct.loadSessions() }
        .refreshable { await direct.loadSessions() }
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") { Task { await direct.loadSessions() } }
                .disabled(direct.busy || !direct.isPaired)
        }
    }
}

struct SessionRow: View {
    let session: DirectSession

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(session.character.title).font(.headline)
            Text(session.startedAt.formatted(date: .abbreviated, time: .shortened))
                .foregroundStyle(.secondary)
            Text("\(session.kills ?? 0) kills · \(session.items ?? 0) items · \(sessionDuration(session.seconds))")
                .foregroundStyle(.secondary)
        }
        .font(.subheadline)
    }
}

struct SessionDetailView: View {
    let session: DirectSession

    var body: some View {
        Form {
            Section("Session") {
                LabeledContent("Character", value: session.character.title)
                LabeledContent("Started", value: session.startedAt.formatted(date: .abbreviated, time: .shortened))
                LabeledContent("Last activity", value: session.endedAt.formatted(date: .abbreviated, time: .shortened))
                LabeledContent("Duration", value: sessionDuration(session.seconds))
            }
            Section("Totals") {
                LabeledContent("Kills", value: (session.kills ?? 0).formatted())
                LabeledContent("Looted items", value: (session.items ?? 0).formatted())
                LabeledContent("Coin looted", value: directCoinLabel(session.coin ?? 0))
            }
            Section("Time by zone") {
                if let zones = session.zones, !zones.isEmpty {
                    ForEach(zones.indices, id: \.self) { index in
                        LabeledContent(zones[index].name, value: sessionDuration(zones[index].seconds))
                    }
                } else {
                    Text("No zone time was recorded for this session.").foregroundStyle(.secondary)
                }
            }
        }
        .navigationTitle("Session Details")
        .navigationBarTitleDisplayMode(.inline)
    }
}

private func sessionDuration(_ seconds: Double) -> String {
    Duration.seconds(seconds).formatted(.units(allowed: [.hours, .minutes, .seconds], width: .abbreviated, maximumUnitCount: 2))
}
