import SwiftUI

struct SavedRoutesView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @EnvironmentObject private var atlas: AppModel
    @State private var start = ""
    @State private var end = ""
    @State private var preview: DirectRoutePreview?
    @State private var status = ""
    @State private var removing: DirectRouteCatalog.Saved?

    private var pair: DirectRoutePair { DirectRoutePair(start: start, end: end) }

    var body: some View {
        Form {
            DirectConnectFeedback()
            if let catalog = direct.routeCatalog {
                Section("Plan a route on the PC") {
                    if catalog.zones.isEmpty {
                        Text("Load map files on the linked PC to plan routes here.").foregroundStyle(.secondary)
                    } else {
                        zonePicker("Start", selection: zoneSelection($start), zones: catalog.zones)
                        zonePicker("Destination", selection: zoneSelection($end), zones: catalog.zones)
                        Button("Preview PC route") { plan(pair, save: false) }
                            .disabled(!canPlan(catalog))
                        Button("Save route on PC") { plan(pair, save: true) }
                            .disabled(!canPlan(catalog))
                    }
                    Button("Show on Atlas") { showOnAtlas() }
                        .disabled(!pair.isValid)
                }
                .disabled(direct.busy)

                if !status.isEmpty { Section { Text(status).font(.callout) } }
                if let preview { itinerary(preview) }

                Section("Saved on the PC") {
                    if catalog.saved.isEmpty {
                        Text("No saved routes yet.").foregroundStyle(.secondary)
                    }
                    ForEach(catalog.saved) { route in
                        Button(route.label) { plan(route.pair, save: false) }
                            .swipeActions {
                                Button("Remove", role: .destructive) { removing = route }
                            }
                    }
                }
                .disabled(direct.busy)
            }
        }
        .navigationTitle("Saved Routes")
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") { Task { await direct.loadRoutes() } }
                .disabled(direct.busy || !direct.isPaired)
        }
        .task { await direct.loadRoutes() }
        .alert("Remove saved route?", isPresented: Binding(
            get: { removing != nil }, set: { if !$0 { removing = nil } }
        ), presenting: removing) { route in
            Button("Remove", role: .destructive) { Task { await direct.removeRoute(route.pair) } }
            Button("Cancel", role: .cancel) { }
        } message: { route in
            Text("This removes \(route.label) from the linked PC.")
        }
    }

    private func zoneSelection(_ selection: Binding<String>) -> Binding<String> {
        Binding(get: { selection.wrappedValue }, set: {
            selection.wrappedValue = $0
            preview = nil
            status = ""
        })
    }

    private func zonePicker(_ title: String, selection: Binding<String>, zones: [DirectRouteCatalog.Zone]) -> some View {
        Picker(title, selection: selection) {
            Text("Select a zone").tag("")
            if !selection.wrappedValue.isEmpty && !zones.contains(where: { $0.key == selection.wrappedValue }) {
                Text(atlas.displayName(selection.wrappedValue)).tag(selection.wrappedValue)
            }
            ForEach(zones) { zone in Text(zone.name).tag(zone.key) }
        }
    }

    private func canPlan(_ catalog: DirectRouteCatalog) -> Bool {
        pair.isValid && catalog.zones.contains { $0.key == start } && catalog.zones.contains { $0.key == end }
    }

    private func itinerary(_ result: DirectRoutePreview) -> some View {
        Section {
            ForEach(result.steps.indices, id: \.self) { index in
                let step = result.steps[index]
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(step.from) → \(step.to)")
                    Text(step.label).font(.caption).foregroundStyle(.secondary)
                    Text("/loc " + step.loc.map { $0.formatted(.number.precision(.fractionLength(0...2))) }.joined(separator: ", "))
                        .font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                }
            }
        } header: {
            Text("PC itinerary")
        } footer: {
            Text("The PC preview uses the shortest chain of loaded zone exits. Atlas uses the app’s offline route data. " + result.warning)
        }
    }

    private func plan(_ requested: DirectRoutePair, save: Bool) {
        start = requested.start
        end = requested.end
        preview = nil
        status = ""
        Task {
            guard let result = await direct.planRoute(requested, save: save), pair == requested else { return }
            preview = result
            if save { status = "Route saved on the PC." }
        }
    }

    private func showOnAtlas() {
        if atlas.findRoute(from: start, to: end) != nil, atlas.plotRoute(from: start, to: end) != nil {
            atlas.selectedTab = .atlas
        } else {
            status = "No matching route in the offline Atlas. You can still use the PC preview."
        }
    }
}
