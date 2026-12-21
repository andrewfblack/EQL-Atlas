import SwiftUI

struct LiveMapView: View {
    var hostTab: AppTab = .companion
    @EnvironmentObject private var direct: DirectConnectModel
    @EnvironmentObject private var atlas: AppModel
    @Environment(\.scenePhase) private var scenePhase

    @State private var latest: DirectLocation?
    @State private var receivedAt = Date.now
    @State private var connectionError: String?
    @State private var mapResource: MapResource?
    @State private var following = true
    @State private var selectedPlace: ZonePlace?
    @State private var guideZone: GuideZone?
    @State private var showingItinerary = false
    @State private var routeError: String?

    private struct MapResource {
        let zone: String
        let text: String
    }

    private struct GuideZone: Identifiable { let id: String }

    private var shouldPoll: Bool {
        direct.isPaired && atlas.selectedTab == hostTab && scenePhase == .active
    }

    private func routeProgress(at now: Date) -> AtlasRouteProgress {
        let zone = shouldPoll && connectionError == nil ? latest?.routeZone(receivedAt: receivedAt, now: now) : nil
        return .status(path: atlas.routeSteps.map(\.zone), liveZone: zone)
    }

    var body: some View {
        VStack(spacing: 0) {
            TimelineView(.periodic(from: .now, by: 2)) { timeline in
                VStack(spacing: 0) {
                    let progress = routeProgress(at: timeline.date)
                    mapContent(now: timeline.date, progress: progress).frame(maxWidth: .infinity, maxHeight: .infinity)
                    if !atlas.routeSteps.isEmpty { routeStatus(progress) }
                    if let latest { locationStatus(latest, now: timeline.date) }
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
        .toolbar {
            Button(following ? "Pause following" : "Follow /loc", systemImage: following ? "location.fill" : "location") {
                following.toggle()
            }
            .disabled(mapResource == nil)
            Button("Find places", systemImage: "magnifyingglass") {
                if let zone = latest?.zone { guideZone = GuideZone(id: zone) }
            }
            .disabled(latest?.zone == nil)
        }
        .sheet(item: $guideZone) { zone in
            ZonePlacesView(zone: zone.id, mapText: mapResource?.zone == zone.id ? mapResource?.text : nil) { place in
                guard latest?.zone == zone.id else { return }
                focus(place)
            }
        }
        .sheet(isPresented: $showingItinerary) { itinerary }
        .task(id: shouldPoll) {
            if shouldPoll { await poll() }
        }
        .task(id: latest?.zone) {
            mapResource = nil
            selectedPlace = nil
            routeError = nil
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
    private func mapContent(now: Date, progress: AtlasRouteProgress) -> some View {
        if !direct.isPaired {
            ContentUnavailableView("Link a PC to follow your character", systemImage: "desktopcomputer")
        } else if let latest {
            if latest.character == nil {
                ContentUnavailableView("No character log selected", systemImage: "person.crop.circle",
                                       description: Text("Select your character’s log in EQL Map Tools on the PC."))
            } else if let mapResource, latest.zone == mapResource.zone {
                let marker = latest.position.map { position in
                    LineMapView.Marker(point: position.mapPoint, isStale: !shouldPoll || connectionError != nil ||
                                        !latest.logReadable || age(of: position, at: now) >= 30)
                }
                let departure = routeStep(progress)?.departure
                LineMapView(text: mapResource.text, marker: marker, follow: following, onPan: { following = false },
                            selection: selectedPlace, nextExit: departure).id(mapResource.zone)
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

    private func routeStep(_ progress: AtlasRouteProgress) -> RouteStep? {
        if case let .next(index) = progress, atlas.routeSteps.indices.contains(index) { return atlas.routeSteps[index] }
        return nil
    }

    private func focus(_ place: ZonePlace) {
        following = false
        selectedPlace = place
    }

    private func routeStatus(_ progress: AtlasRouteProgress) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text("Route guidance").font(.subheadline.weight(.semibold))
                Spacer()
                Button("Itinerary") { showingItinerary = true }.font(.caption)
            }
            switch progress {
            case .waiting:
                Text("Waiting for a current zone from the PC.").font(.caption)
            case .arrived:
                Text("Arrived at \(atlas.routeSteps.last.map { atlas.displayName($0.zone) } ?? "destination").").font(.caption)
            case let .offRoute(zone):
                Text("Off route in \(atlas.displayName(zone)).").font(.caption)
                Button("Replan from here") { replan(from: zone) }.font(.caption)
            case let .next(index):
                if let step = routeStep(progress), atlas.routeSteps.indices.contains(index + 1) {
                    let destination = atlas.displayName(atlas.routeSteps[index + 1].zone)
                    let title = "To \(destination)"
                    Label("Next exit: \(destination)", systemImage: "arrowshape.turn.up.right").font(.subheadline)
                    if let exit = step.departure {
                        let place = ZonePlace(name: title, detail: step.stop, kind: .exit, x: exit.x, y: exit.y, z: exit.z)
                        Button([step.stop.isEmpty ? nil : step.stop, place.location.map { "/loc \($0)" }]
                            .compactMap { $0 }.joined(separator: " · ")) {
                                // A new polling result may have arrived since this panel was drawn.
                                if routeProgress(at: .now) == progress { focus(place) }
                            }
                            .font(.caption).disabled(mapResource == nil)
                    }
                }
            }
            if let routeError { Text(routeError).font(.caption).foregroundStyle(.secondary) }
        }
        .padding(.horizontal)
        .padding(.vertical, 8)
        .background(.regularMaterial)
    }

    private func replan(from zone: String) {
        guard routeProgress(at: .now) == .offRoute(zone), let destination = atlas.routeSteps.last?.zone else { return }
        let preferences = atlas.routePreferences
        guard atlas.findRoute(from: zone, to: destination, preferences: preferences) != nil else {
            routeError = "No route from this zone with your current travel preferences."
            return
        }
        routeError = nil
        _ = atlas.plotRoute(from: zone, to: destination, preferences: preferences)
    }

    private var itinerary: some View {
        NavigationStack {
            List(atlas.routeSteps) { step in
                VStack(alignment: .leading) {
                    Text(atlas.displayName(step.zone))
                    if !step.stop.isEmpty { Text(step.stop).font(.caption).foregroundStyle(.secondary) }
                }
            }
            .navigationTitle("Offline Itinerary")
            .toolbar { Button("Done") { showingItinerary = false } }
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
