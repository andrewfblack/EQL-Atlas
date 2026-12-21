import SwiftUI

struct CampTimersView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @EnvironmentObject private var atlas: AppModel
    @Environment(\.scenePhase) private var scenePhase
    @State private var catalog: DirectCampCatalog?
    @State private var receivedAt = ContinuousClock.now
    @State private var issue: String?
    @State private var editing: EditorTarget?
    @State private var removing: DirectCampCatalog.Timer?
    @State private var working = false

    private struct EditorTarget: Identifiable {
        let id = UUID()
        let timer: DirectCampCatalog.Timer?
        let scope: DirectCampCatalog.Scope?
    }

    private var shouldPoll: Bool {
        direct.isPaired && atlas.selectedTab == .companion && scenePhase == .active && editing == nil && !working
    }

    var body: some View {
        List {
            if let issue { Section { Label(issue, systemImage: "exclamationmark.circle") } }
            if let catalog, direct.isPaired {
                Section {
                    if let scope = catalog.scope {
                        LabeledContent("Watching", value: "\(scope.character) · \(scope.zone)")
                    }
                    Button("Add timer", systemImage: "plus") {
                        editing = EditorTarget(timer: nil, scope: catalog.scope)
                    }
                    .disabled(working)
                } footer: {
                    Text("Timers are saved on the PC. Respawn times are estimates.")
                }

                Section("Saved timers") {
                    if catalog.timers.isEmpty { Text("No camp timers on the PC.").foregroundStyle(.secondary) }
                    ForEach(catalog.timers) { timer in
                        timerRow(timer, scope: catalog.scope)
                    }
                }
                .disabled(working)
            } else if !direct.isPaired {
                Text("Pair with a PC to manage its camp timers.")
            } else if issue == nil {
                ProgressView("Reading timers from the PC…")
            }
        }
        .navigationTitle("Camp Timers")
        .task(id: shouldPoll) {
            if shouldPoll {
                await pollCampTools(report: { issue = $0 }) {
                    let fresh = try await direct.campTimers()
                    try Task.checkCancellation()
                    show(fresh)
                }
            }
        }
        .sheet(item: $editing) { target in
            CampTimerEditor(timer: target.timer, scope: target.scope) { change in
                let fresh = try await direct.campTimers(change: change)
                show(fresh)
                issue = nil
            }
        }
        .alert("Remove camp timer?", isPresented: Binding(
            get: { removing != nil }, set: { if !$0 { removing = nil } }
        ), presenting: removing) { timer in
            Button("Remove", role: .destructive) { send(.init(.remove, timer: timer)) }
            Button("Cancel", role: .cancel) { }
        } message: { timer in
            Text("This removes \(timer.name) from the linked PC.")
        }
    }

    private func timerRow(_ timer: DirectCampCatalog.Timer, scope: DirectCampCatalog.Scope?) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text(timer.name).font(.headline)
                Text("\(timer.scopeLabel) · \(campClock(timer.seconds))").font(.caption).foregroundStyle(.secondary)
                TimelineView(.periodic(from: .now, by: 1)) { _ in
                    let elapsed = receivedAt.duration(to: .now).components
                    let seconds = timer.remainingSeconds(elapsed: Double(elapsed.seconds) + Double(elapsed.attoseconds) / 1e18)
                    Text(timerStatus(seconds, automatic: timer.automatic)).font(.subheadline.monospacedDigit())
                }
            }
            Spacer()
            Menu {
                Button(timer.remainingMs == nil ? "Start now" : "Restart now") { send(.init(.start, timer: timer)) }
                Button("Clear countdown") { send(.init(.clear, timer: timer)) }
                    .disabled(timer.remainingMs == nil)
                Button("Edit timer") { editing = EditorTarget(timer: timer, scope: scope) }
                Button("Remove timer", role: .destructive) { removing = timer }
            } label: {
                Label("Actions for \(timer.name)", systemImage: "ellipsis.circle").labelStyle(.iconOnly)
            }
        }
    }

    private func timerStatus(_ seconds: Double?, automatic: Bool) -> String {
        guard let seconds else { return automatic ? "Waiting for a matching kill" : "Not running" }
        return seconds > 0 ? "\(campClock(Int(seconds))) remaining" : "Estimated respawn due"
    }

    private func show(_ fresh: DirectCampCatalog) {
        receivedAt = .now
        catalog = fresh
    }

    private func send(_ change: DirectCampChange) {
        guard !working else { return }
        working = true
        Task {
            defer { working = false }
            do {
                show(try await direct.campTimers(change: change))
                issue = nil
            } catch {
                issue = campToolMessage(error)
            }
        }
    }
}

private struct CampTimerEditor: View {
    @Environment(\.dismiss) private var dismiss
    let timer: DirectCampCatalog.Timer?
    let scope: DirectCampCatalog.Scope?
    let save: (DirectCampChange) async throws -> Void
    @State private var name: String
    @State private var duration: String
    @State private var automatic: Bool
    @State private var saving = false
    @State private var issue: String?

    init(timer: DirectCampCatalog.Timer?, scope: DirectCampCatalog.Scope?, save: @escaping (DirectCampChange) async throws -> Void) {
        self.timer = timer
        self.scope = scope
        self.save = save
        _name = State(initialValue: timer?.name ?? "")
        _duration = State(initialValue: timer.map { campClock($0.seconds) } ?? "")
        _automatic = State(initialValue: timer?.automatic ?? (scope != nil))
    }

    private var cleanName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var scopeID: String? { timer?.scopeID ?? scope?.id }
    private var valid: Bool {
        !cleanName.isEmpty && cleanName.utf16.count <= 120 && !name.contains(where: \.isNewline)
            && DirectCampChange.duration(duration) != nil && (!automatic || scopeID != nil)
    }

    var body: some View {
        NavigationStack {
            Form {
                if let issue { Section { Label(issue, systemImage: "exclamationmark.circle") } }
                Section {
                    TextField("Mob or camp name", text: $name).autocorrectionDisabled()
                    TextField("Respawn time", text: $duration).keyboardType(.numbersAndPunctuation)
                    Toggle("Start on matching kills", isOn: $automatic).disabled(scopeID == nil)
                    if timer == nil, let kill = scope?.lastKill {
                        Button("Use last kill: \(kill)") { name = kill; automatic = true }
                    }
                } footer: {
                    Text("Enter seconds or m:ss, up to 24 hours.")
                    if automatic, let label = (timer?.automatic == true ? timer?.scopeLabel : scope.map { "\($0.character) · \($0.zone)" }) {
                        Text("Automatic timer: \(label). The mob name must match the PC log.")
                    }
                }
                .disabled(saving)
            }
            .navigationTitle(timer == nil ? "Add Camp Timer" : "Edit Camp Timer")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }.disabled(saving)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { submit() }.disabled(saving || !valid)
                }
            }
        }
        .interactiveDismissDisabled(saving)
    }

    private func submit() {
        guard valid, !saving else { return }
        var change = DirectCampChange(timer == nil ? .add : .edit, timer: timer)
        change.name = cleanName
        change.seconds = DirectCampChange.duration(duration)
        change.automatic = automatic
        change.scopeID = automatic ? scopeID : nil
        saving = true
        Task {
            defer { saving = false }
            do { try await save(change); dismiss() }
            catch { issue = campToolMessage(error) }
        }
    }
}

private func campClock(_ seconds: Int) -> String {
    "\(seconds / 60):\(String(format: "%02d", seconds % 60))"
}
