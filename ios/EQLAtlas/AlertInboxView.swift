import SwiftUI

struct AlertInboxView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @EnvironmentObject private var atlas: AppModel
    @Environment(\.scenePhase) private var scenePhase
    @State private var alerts: [DirectGameplayAlert]?
    @State private var query = ""
    @State private var issue: String?

    private var shouldPoll: Bool {
        direct.isPaired && atlas.selectedTab == .companion && scenePhase == .active
    }

    var body: some View {
        List {
            if let issue { Section { Label(issue, systemImage: "exclamationmark.circle") } }
            if let alerts, direct.isPaired {
                let search = query.trimmingCharacters(in: .whitespacesAndNewlines)
                let matches = alerts.filter { alert in
                    search.isEmpty || [alert.category, alert.message, alert.owner ?? ""].contains { $0.localizedStandardContains(search) }
                }
                Section {
                    if matches.isEmpty { Text(search.isEmpty ? "No gameplay alerts from the PC yet." : "No matching alerts.").foregroundStyle(.secondary) }
                    ForEach(matches) { alert in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(alert.category).font(.headline)
                            Text(alert.message)
                            Text([alert.owner, alert.date.formatted(date: .abbreviated, time: .shortened)]
                                .compactMap { $0 }.joined(separator: " · "))
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }
                } footer: {
                    Text("Up to 100 recent gameplay alerts from the running PC app. Chat messages are not included. This inbox updates while open.")
                }
            } else if !direct.isPaired {
                Text("Pair with a PC to read its gameplay alerts.")
            } else if issue == nil {
                ProgressView("Reading PC alerts…")
            }
        }
        .navigationTitle("Alert Inbox")
        .searchable(text: $query, prompt: "Alert, type, or character")
        .task(id: shouldPoll) {
            if shouldPoll {
                await pollCampTools(report: { issue = $0 }) {
                    let fresh = try await direct.gameplayAlerts()
                    try Task.checkCancellation()
                    alerts = fresh
                }
            }
        }
    }
}

@MainActor
func pollCampTools(report: (String?) -> Void, read: () async throws -> Void) async {
    while !Task.isCancelled {
        var delay: UInt64 = 2
        do {
            try await read()
            report(nil)
        } catch {
            guard !Task.isCancelled else { return }
            report(campToolMessage(error))
            if let error = error as? DirectError {
                switch error {
                case .unauthorized, .campToolsUnavailable: return
                default: break
                }
            }
            delay = 5
        }
        do { try await Task.sleep(nanoseconds: delay * 1_000_000_000) }
        catch { return }
    }
}

func campToolMessage(_ error: Error) -> String {
    (error as? DirectError)?.description ?? "Can’t refresh from the linked PC. Keep Direct Connect running on the same network."
}
