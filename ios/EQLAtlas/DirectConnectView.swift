import AVFoundation
import SwiftUI

/// Direct Connect: pair with the PC over the LAN to use desktop tools.
struct DirectConnectView: View {
    @EnvironmentObject private var model: DirectConnectModel
    @State private var link = ""
    @State private var showScanner = false
    @State private var cameraDenied = false

    var body: some View {
        NavigationStack {
            Form {
                if model.isPaired {
                    pairedSections
                } else {
                    pairingSection
                }
                if let error = model.lastError {
                    Section { Text(error).foregroundStyle(.red) }
                }
            }
            .navigationTitle("Companion")
            .task {
                if model.isPaired { await model.refresh() }
            }
            .sheet(isPresented: $showScanner) {
                NavigationStack {
                    QRScanner { payload in
                        showScanner = false
                        link = payload
                        Task { await model.pair(payload) }
                    }
                    .ignoresSafeArea()
                    .navigationTitle("Scan the PC's QR")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Cancel") { showScanner = false }
                        }
                    }
                }
            }
            .alert("Camera access is off", isPresented: $cameraDenied) {
                Button("OK", role: .cancel) {}
            } message: {
                Text("Allow camera access in Settings to scan the desktop's pairing code, or paste the pairing link instead.")
            }
        }
    }

    private var pairingSection: some View {
        Section {
            Text("On the PC, open **Settings → Direct Connect**, start the service and show a pairing code. Scan its QR code or paste the pairing link below.")
                .font(.callout)
            TextField("Pairing link or address and code", text: $link)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .keyboardType(.URL)
            Button("Scan QR code") { startScanning() }
                .disabled(model.pairing || !QRScanner.isSupported)
            Button("Pair with the PC") {
                Task { await model.pair(link) }
            }
            .disabled(model.pairing || link.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            if model.pairing { ProgressView("Approve the pairing on the PC…") }
        } footer: {
            if QRScanner.isSupported == false {
                Text("QR scanning is not available on this device. Paste the pairing link instead.")
            }
        }
    }

    @ViewBuilder
    private var pairedSections: some View {
        Section("Desktop") {
            LabeledContent("Address", value: model.origin ?? "—")
            if let character = model.journal?.characterLabel {
                LabeledContent("Character", value: character)
            }
            Button("Refresh") { Task { await model.refresh() } }
                .disabled(model.busy)
            Button("Forget pairing", role: .destructive) { Task { await model.disconnect() } }
                .disabled(model.busy)
        }

        if model.busy {
            Section { ProgressView("Reading the PC…") }
        }
        Section {
            NavigationLink {
                QuestJournalView()
            } label: {
                Label("Quest journal", systemImage: "checklist")
            }
            NavigationLink {
                SavedRoutesView()
            } label: {
                Label("Saved routes", systemImage: "point.topleft.down.curvedto.point.bottomright.up")
            }
            NavigationLink {
                SpellChecklistView()
            } label: {
                Label("Spell checklist", systemImage: "book.closed")
            }
            NavigationLink {
                LiveMapView()
            } label: {
                Label("Live map", systemImage: "location.circle")
            }
            NavigationLink {
                LiveDashboardView()
            } label: {
                Label("Live dashboard", systemImage: "gauge.with.dots.needle.33percent")
            }
            NavigationLink {
                CampTimersView()
            } label: {
                Label("Camp timers", systemImage: "timer")
            }
            NavigationLink {
                AlertInboxView()
            } label: {
                Label("Alert inbox", systemImage: "bell")
            }
            NavigationLink {
                CharacterExportsView()
            } label: {
                Label("Gear & spells", systemImage: "bag")
            }
            NavigationLink {
                FactionTrackerView()
            } label: {
                Label("Faction tracker", systemImage: "flag")
            }
            NavigationLink {
                LootWishlistView()
            } label: {
                Label("Loot wishlist", systemImage: "star")
            }
        }

        Section("Recent sessions") {
            if model.sessions.isEmpty {
                Text("No recorded sessions yet.").foregroundStyle(.secondary)
            }
            ForEach(model.sessions.prefix(3)) { session in
                NavigationLink {
                    SessionDetailView(session: session)
                } label: {
                    SessionRow(session: session)
                }
            }
            NavigationLink {
                SessionHistoryView()
            } label: {
                Label("Session history", systemImage: "clock")
            }
        }
    }

    private func startScanning() {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            showScanner = true
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { granted in
                Task { @MainActor in
                    if granted { showScanner = true } else { cameraDenied = true }
                }
            }
        default:
            cameraDenied = true
        }
    }
}

struct DirectConnectFeedback: View {
    @EnvironmentObject private var model: DirectConnectModel

    var body: some View {
        if model.busy {
            Section { ProgressView("Connecting to the PC…") }
        } else if let error = model.lastError {
            Section { Text(error).foregroundStyle(.red) }
        }
    }
}
