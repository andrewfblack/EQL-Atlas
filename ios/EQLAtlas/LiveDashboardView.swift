import SwiftUI

struct LiveDashboardView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @EnvironmentObject private var atlas: AppModel
    @Environment(\.scenePhase) private var scenePhase
    @State private var snapshot: DirectDashboard?
    @State private var receivedAt = ContinuousClock.now
    @State private var issue: String?

    private var shouldPoll: Bool {
        direct.isPaired && atlas.selectedTab == .companion && scenePhase == .active
    }

    var body: some View {
        List {
            if let issue {
                Section {
                    Label(issue, systemImage: "exclamationmark.circle")
                    if snapshot != nil { Text("Showing the last update from the PC.").foregroundStyle(.secondary) }
                }
            }
            if let snapshot, direct.isPaired {
                Section("On the PC") {
                    if let name = snapshot.character {
                        LabeledContent("Character", value: name)
                        if let zone = snapshot.zone { LabeledContent("Zone", value: zone) }
                        if !snapshot.logReadable {
                            Text("The PC can’t read the character log. Reopen it there to resume updates.")
                                .foregroundStyle(.secondary)
                        }
                    } else {
                        Text("Select a character log on the PC to see combat stats and automatic camp timers.")
                            .foregroundStyle(.secondary)
                    }
                }
                combatSection(snapshot)
                Section {
                    NavigationLink("Manage camp timers") { CampTimersView() }
                    NavigationLink("Open alert inbox") { AlertInboxView() }
                }
                timerRows(snapshot.camp, title: "Camp timers", empty: "No camp timers for this character and zone.", camp: true)
                timerRows(snapshot.countdowns, title: "Custom alert countdowns", empty: "No active countdowns from PC log alerts.", camp: false)
            } else if !direct.isPaired {
                Text("Pair with a PC in Companion to see live stats and timers.")
            } else if issue == nil {
                ProgressView("Reading the live dashboard…")
            }
        }
        .navigationTitle("Live Dashboard")
        .task(id: shouldPoll) {
            if shouldPoll { await poll() }
        }
        .onChange(of: direct.isPaired) { _, paired in
            if !paired {
                snapshot = nil
                issue = nil
            }
        }
    }

    private func combatSection(_ dashboard: DirectDashboard) -> some View {
        Section {
            if let combat = dashboard.combat {
                LabeledContent("Player DPS", value: dps(combat.playerDPS))
                LabeledContent("Pet DPS", value: dps(combat.petDPS))
                LabeledContent("Combined DPS", value: dps(combat.totalDPS))
                LabeledContent("Session kills", value: combat.kills.formatted())
                LabeledContent("Session loot", value: combat.items.formatted())
                LabeledContent("Coin looted", value: directCoinLabel(combat.coin))
            } else {
                Text("No active character session on the PC.").foregroundStyle(.secondary)
            }
        } header: {
            Text("Combat & Loot")
        } footer: {
            Text("DPS is a rolling \(dashboard.windowSeconds)-second average from the PC log, not a fight total.")
        }
    }

    private func timerRows(_ timers: [DirectDashboard.TimerRow], title: String, empty: String, camp: Bool) -> some View {
        Section {
            if timers.isEmpty { Text(empty).foregroundStyle(.secondary) }
            ForEach(timers) { timer in
                VStack(alignment: .leading, spacing: 4) {
                    Text(timer.name)
                    if camp {
                        let subtitle = timer.automatic == true ? ["Automatic", timer.zone].compactMap { $0 }.joined(separator: " · ") : "Manual"
                        Text(subtitle).font(.caption).foregroundStyle(.secondary)
                    }
                    TimelineView(.periodic(from: .now, by: 1)) { _ in
                        let duration = receivedAt.duration(to: .now).components
                        let elapsed = Double(duration.seconds) + Double(duration.attoseconds) / 1e18
                        Text(timerStatus(timer, elapsed: elapsed, camp: camp))
                            .font(.subheadline.monospacedDigit())
                            .foregroundStyle(.secondary)
                    }
                }
            }
        } header: {
            Text(title)
        } footer: {
            if camp { Text("Estimated respawns. Automatic timers shown here match the PC’s current character and zone.") }
        }
    }

    private func timerStatus(_ timer: DirectDashboard.TimerRow, elapsed: TimeInterval, camp: Bool) -> String {
        guard let remaining = timer.remainingSeconds(elapsed: elapsed) else {
            return timer.automatic == true ? "Waiting for a matching kill" : "Not running"
        }
        if remaining == 0 { return camp ? "Estimated respawn due" : "Countdown due" }
        return Duration.seconds(remaining).formatted(.units(allowed: [.hours, .minutes, .seconds], width: .abbreviated)) + " remaining"
    }

    private func dps(_ value: Double) -> String {
        value.formatted(.number.precision(.fractionLength(1)))
    }

    private func poll() async {
        while !Task.isCancelled {
            var delay: UInt64 = 2
            do {
                let fresh = try await direct.liveDashboard()
                try Task.checkCancellation()
                receivedAt = .now
                snapshot = fresh
                issue = nil
            } catch DirectError.dashboardUnavailable {
                if !Task.isCancelled { issue = DirectError.dashboardUnavailable.description }
                return
            } catch DirectError.unauthorized {
                if !Task.isCancelled {
                    snapshot = nil
                    issue = "This device is no longer paired. Return to Companion to refresh the pairing."
                }
                return
            } catch {
                guard !Task.isCancelled else { return }
                issue = "Can’t refresh from the linked PC. Keep Direct Connect running on the same network."
                delay = 5
            }
            do { try await Task.sleep(nanoseconds: delay * 1_000_000_000) }
            catch { return }
        }
    }
}
