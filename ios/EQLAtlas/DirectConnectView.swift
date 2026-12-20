import AVFoundation
import SwiftUI

/// Direct Connect: pair with the PC over the LAN, then read sessions and the quest journal.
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
                .disabled(!QRScanner.isSupported)
            Button("Pair with the PC") {
                Task { await model.pair(link) }
            }
            .disabled(model.pairing || link.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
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
            if let character = model.journal?.character, !character.isEmpty {
                LabeledContent("Character", value: character)
            }
            Button("Refresh") { Task { await model.refresh() } }
                .disabled(model.busy)
            Button("Unpair", role: .destructive) { Task { await model.disconnect() } }
        }

        if model.busy {
            Section { ProgressView("Reading the PC…") }
        }
        if let error = model.lastError {
            Section { Text(error).foregroundStyle(.red) }
        }

        if let journal = model.journal {
            Section {
                if journal.quests.isEmpty {
                    Text("No quests in the PC's journal.").foregroundStyle(.secondary)
                }
                ForEach(journal.quests) { quest in
                    VStack(alignment: .leading, spacing: 3) {
                        HStack {
                            Text(quest.label)
                            Spacer()
                            if !quest.state.isEmpty { Text(quest.state).font(.caption).foregroundStyle(.secondary) }
                        }
                        if !quest.detail.isEmpty {
                            Text(quest.detail).font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
            } header: {
                Text("Quest journal\(journal.live ? " · live" : "")")
            }
        }

        Section("Recent sessions") {
            if model.sessions.isEmpty {
                Text("No recorded sessions yet.").foregroundStyle(.secondary)
            }
            ForEach(model.sessions) { session in
                VStack(alignment: .leading, spacing: 3) {
                    Text(session.name)
                    HStack {
                        if !session.server.isEmpty { Text(session.server).font(.caption).foregroundStyle(.secondary) }
                        Spacer()
                        Text(session.summary).font(.caption).foregroundStyle(.secondary)
                    }
                }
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
