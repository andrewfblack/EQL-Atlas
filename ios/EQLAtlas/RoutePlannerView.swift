import SwiftUI

/// Offline zone router. Uses the same directed exit graph as the web Atlas.
struct RoutePlannerView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var direct: DirectConnectModel

    @State private var from = ""
    @State private var to = ""
    @State private var preferences = TravelPreferences()
    @State private var showingLiveMap = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Trip") {
                    Picker("From", selection: $from) {
                        Text("Select a zone").tag("")
                        ForEach(model.routeNames, id: \.self) { zone in
                            Text(model.displayName(zone)).tag(zone)
                        }
                    }
                    Picker("To", selection: $to) {
                        Text("Select a zone").tag("")
                        ForEach(model.routeNames, id: \.self) { zone in
                            Text(model.displayName(zone)).tag(zone)
                        }
                    }
                    HStack {
                        Button("Show route") {
                            if model.plotRoute(from: from, to: to, preferences: preferences) != nil {
                                model.selectedTab = .atlas
                            }
                        }
                        .disabled(from.isEmpty || to.isEmpty || from == to)
                        Button("Clear", role: .destructive) {
                            model.clearRoute()
                        }
                        .disabled(model.routeSteps.isEmpty)
                    }
                    .buttonStyle(.borderless)
                    if direct.isPaired {
                        Button("Follow in Live Map") {
                            showingLiveMap = model.plotRoute(from: from, to: to, preferences: preferences) != nil
                        }
                        .disabled(from.isEmpty || to.isEmpty || from == to)
                    }
                }

                Section("Travel preferences") {
                    Toggle("Avoid boats", isOn: $preferences.avoidBoats)
                    Toggle("Avoid portals", isOn: $preferences.avoidPortals)
                    Toggle("Avoid translocators", isOn: $preferences.avoidTranslocators)
                }

                if !model.routeMessage.isEmpty {
                    Section {
                        Text(model.routeMessage)
                    }
                }

                if !model.routeSteps.isEmpty {
                    Section("Itinerary") {
                        ForEach(Array(model.routeSteps.enumerated()), id: \.element.id) { index, step in
                            HStack(alignment: .top) {
                                Text("\(index + 1).").foregroundStyle(.secondary).frame(width: 26, alignment: .trailing)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(model.displayName(step.zone))
                                    if !step.stop.isEmpty {
                                        Text("Stop: \(step.stop)")
                                            .font(.caption)
                                            .foregroundStyle(stopColor(step.stop))
                                    }
                                }
                            }
                        }
                    }
                }

                if !model.routeSegments.isEmpty {
                    Section("Line key") {
                        ForEach(TravelStyle.allCases) { style in
                            if model.routeSegments.contains(where: { $0.style == style }) {
                                Label(style.label, systemImage: "line.diagonal")
                                    .foregroundStyle(AtlasView.color(style.colorHex))
                            }
                        }
                        Text("Boat lines follow the coast. They are illustrative, not exact in-game ship tracks.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle("Routes")
            .navigationDestination(isPresented: $showingLiveMap) { LiveMapView(hostTab: .routes) }
            .onAppear {
                if from.isEmpty { from = "freportw" }
                if to.isEmpty { to = "qeynos" }
            }
        }
    }

    private func stopColor(_ stop: String) -> Color {
        let lower = stop.lowercased()
        if lower.contains("boat") { return AtlasView.color(TravelStyle.boat.colorHex) }
        if lower.contains("translocator") || lower.contains("portal") { return AtlasView.color(TravelStyle.teleport.colorHex) }
        return .secondary
    }
}
