import SwiftUI

struct LiveMapView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @EnvironmentObject private var atlas: AppModel
    @Environment(\.scenePhase) private var scenePhase

    @State private var latest: DirectLocation?
    @State private var receivedAt = Date.now
    @State private var connectionError: String?
    @State private var mapResource: MapResource?

    private struct MapResource {
        let zone: String
        let text: String
    }

    private var shouldPoll: Bool {
        direct.isPaired && atlas.selectedTab == .companion && scenePhase == .active
    }

    var body: some View {
        VStack(spacing: 0) {
            mapContent.frame(maxWidth: .infinity, maxHeight: .infinity)
            if let latest {
                TimelineView(.periodic(from: .now, by: 2)) { timeline in
                    locationStatus(latest, now: timeline.date)
                }
            }
            if let connectionError {
                Label(connectionError, systemImage: "exclamationmark.circle")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal)
                    .padding(.vertical, 8)
            }
        }
        .navigationTitle("Live Map")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: shouldPoll) {
            if shouldPoll { await poll() }
        }
        .task(id: latest?.zone) {
            mapResource = nil
            guard let zone = latest?.zone,
                  let file = atlas.zones.first(where: { $0.id == zone })?.file,
                  let text = TileStore.shared.lineMapText(named: file) else { return }
            mapResource = MapResource(zone: zone, text: text)
        }
        .onChange(of: direct.isPaired) { _, paired in
            if !paired {
                latest = nil
                connectionError = nil
            }
        }
    }

    @ViewBuilder
    private var mapContent: some View {
        if !direct.isPaired {
            ContentUnavailableView("Link a PC to follow your character", systemImage: "desktopcomputer")
        } else if let latest {
            if latest.character == nil {
                ContentUnavailableView("No character log selected", systemImage: "person.crop.circle",
                                       description: Text("Select your character’s log in EQL Map Tools on the PC."))
            } else if let mapResource, latest.zone == mapResource.zone {
                let marker = latest.position.map { position in
                    LineMapView.Marker(point: position.mapPoint, isStale: !shouldPoll || connectionError != nil ||
                                       !latest.logReadable || age(of: position, at: .now) >= 30)
                }
                LineMapView(text: mapResource.text, marker: marker).id(mapResource.zone)
            } else if latest.zone != nil || latest.zoneName != nil {
                ContentUnavailableView("No bundled line map for this zone", systemImage: "map",
                                       description: Text("Zone and logged coordinates still appear below."))
            } else {
                ContentUnavailableView("Waiting for a zone", systemImage: "location",
                                       description: Text("Enter a zone in game, or type /loc if you set the zone manually on the PC."))
            }
        } else if connectionError != nil {
            ContentUnavailableView("Live map unavailable", systemImage: "wifi.exclamationmark")
        } else {
            ProgressView("Connecting to the PC…")
        }
    }

    private func locationStatus(_ location: DirectLocation, now: Date) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            if let name = location.character {
                Text([name, location.server].compactMap { $0 }.joined(separator: " · "))
                    .font(.headline)
            }
            if let zone = location.zoneName ?? location.zone { Text(zone).font(.subheadline) }
            if let position = location.position {
                let seconds = age(of: position, at: now)
                Text("Last /loc · \(ageLabel(seconds))")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                Text([position.north, position.west, position.z].map {
                    $0.formatted(.number.precision(.fractionLength(0...2)))
                }.joined(separator: ", "))
                .font(.caption.monospacedDigit())
                .accessibilityLabel("North, west, height")
                .accessibilityValue("\(position.north), \(position.west), \(position.z)")
            } else if location.character != nil, location.logReadable {
                Text("Type /loc in game to place your marker.").font(.footnote).foregroundStyle(.secondary)
            }
            if !location.logReadable {
                Text("The PC can’t read the character log. Reopen it there to resume updates.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding()
        .background(.thinMaterial)
    }

    private func age(of position: DirectLocation.Position, at now: Date) -> Int {
        max(0, position.ageSeconds) + Int(max(0, now.timeIntervalSince(receivedAt)))
    }

    private func ageLabel(_ seconds: Int) -> String {
        if seconds < 5 { return "just now" }
        if seconds < 60 { return "\(seconds)s ago" }
        if seconds < 3600 { return "\(seconds / 60)m ago" }
        return "\(seconds / 3600)h ago"
    }

    private func poll() async {
        while !Task.isCancelled {
            var delay: UInt64 = 2
            do {
                let location = try await direct.liveLocation()
                try Task.checkCancellation()
                receivedAt = .now
                latest = location
                connectionError = nil
            } catch DirectError.locationUnavailable {
                connectionError = DirectError.locationUnavailable.description
                return
            } catch DirectError.unauthorized {
                connectionError = "This device is no longer paired. Return to Companion to refresh the pairing."
                return
            } catch {
                guard !Task.isCancelled else { return }
                connectionError = "Can’t get an update from the linked PC. Keep Direct Connect running on the same network."
                delay = 5
            }
            do { try await Task.sleep(nanoseconds: delay * 1_000_000_000) }
            catch { return }
        }
    }
}
