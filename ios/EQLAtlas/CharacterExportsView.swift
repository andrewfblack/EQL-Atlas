import SwiftUI

struct CharacterExportsView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @State private var query = ""

    private func sources(for kind: DirectExportKind) -> [DirectExportSummary] {
        let filter = query.trimmingCharacters(in: .whitespacesAndNewlines)
        return (direct.exportCatalog ?? []).filter {
            $0.category == kind && (filter.isEmpty || $0.label.localizedStandardContains(filter))
        }
    }

    var body: some View {
        List {
            DirectConnectFeedback()
            NavigationLink {
                InventorySearchView()
            } label: {
                Label("Search all inventories", systemImage: "magnifyingglass")
            }
            let sections = DirectExportKind.allCases.map { (kind: $0, sources: sources(for: $0)) }
            if sections.allSatisfy({ $0.sources.isEmpty }) && direct.exportCatalog != nil {
                if query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    Text("Select the game folder on the PC and create an inventory, spellbook, or missing-spells export in game.")
                        .foregroundStyle(.secondary)
                } else {
                    Text("No matching character exports.").foregroundStyle(.secondary)
                }
            }
            ForEach(sections.indices, id: \.self) { index in
                let group = sections[index]
                if !group.sources.isEmpty {
                    Section(group.kind.title) {
                        ForEach(group.sources) { source in
                            NavigationLink(source.label) { CharacterExportView(source: source) }
                        }
                    }
                }
            }
        }
        .navigationTitle("Gear & Spells")
        .searchable(text: $query, prompt: "Character or class")
        .task { await direct.loadExportCatalog() }
        .refreshable { await direct.loadExportCatalog() }
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") { Task { await direct.loadExportCatalog() } }
                .disabled(direct.busy || !direct.isPaired)
        }
    }
}

struct CharacterExportView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    let source: DirectExportSummary
    @State private var result: DirectCharacterExport?
    @State private var query = ""
    @State private var storage: DirectInventoryLocation?
    @State private var lastAdded: String?

    private let pageSize = 200
    @State private var limit = 200

    private var filter: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var owner: String? { direct.exportCatalog?.first { $0.id == source.id }?.owner }

    var body: some View {
        List {
            DirectConnectFeedback()
            if let result {
                Section {
                    if let modified = result.modified {
                        LabeledContent("Exported on PC", value: modified.formatted(date: .abbreviated, time: .shortened))
                    }
                    if result.category == .inventory {
                        Picker("Location", selection: $storage) {
                            Text("All locations").tag(nil as DirectInventoryLocation?)
                            ForEach(DirectInventoryLocation.allCases) { location in
                                Text(location.title).tag(Optional(location))
                            }
                        }
                    }
                    if result.category == .missingSpells && owner == nil {
                        Text("Select the matching character log on the PC to add spells to its checklist.")
                            .foregroundStyle(.secondary)
                    }
                }
                if let lastAdded {
                    Section { Label("Added \(lastAdded) to the PC checklist.", systemImage: "checkmark.circle") }
                }
                switch result.rows {
                case let .inventory(items): inventoryRows(items)
                case let .spells(spells): spellRows(spells, canAdd: result.category == .missingSpells)
                }
            }
        }
        .navigationTitle(source.label)
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $query, prompt: source.category == .inventory ? "Item, slot, or effect" : "Spell name")
        .onChange(of: query) { _, _ in limit = pageSize }
        .onChange(of: storage) { _, _ in limit = pageSize }
        .task { result = await direct.loadExport(source) }
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") {
                Task {
                    if source.category == .missingSpells { await direct.loadExportCatalog() }
                    if let updated = await direct.loadExport(source) { result = updated }
                }
            }
            .disabled(direct.busy || !direct.isPaired)
        }
    }

    private func inventoryRows(_ items: [DirectInventoryItem]) -> some View {
        let matches = items.filter { $0.matches(query: filter, storage: storage) }
        return Section("Items (\(matches.count))") {
            if matches.isEmpty { Text("No matching items.").foregroundStyle(.secondary) }
            ForEach(Array(matches.prefix(limit).enumerated()), id: \.offset) { _, item in
                VStack(alignment: .leading, spacing: 4) {
                    Text(item.count > 1 ? "\(item.name) ×\(item.count)" : item.name)
                    Text("\(item.storage.title) · \(item.slot)").font(.caption).foregroundStyle(.secondary)
                    if let effects = item.exaltations, !effects.isEmpty {
                        Text(effects.map { "\($0.type): \($0.source.isEmpty ? "Empty" : $0.source)" }.joined(separator: " · "))
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            moreButton(count: matches.count)
        }
    }

    private func spellRows(_ spells: [DirectSpell], canAdd: Bool) -> some View {
        let matches = spells.filter { filter.isEmpty || $0.name.localizedStandardContains(filter) }
        return Section("Spells (\(matches.count))") {
            if matches.isEmpty { Text("No matching spells.").foregroundStyle(.secondary) }
            ForEach(Array(matches.prefix(limit).enumerated()), id: \.offset) { _, spell in
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(spell.name)
                        Text("Level \(spell.level)").font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer()
                    if canAdd, let owner {
                        Button("Add", systemImage: "plus.circle") { add(spell, owner: owner) }
                            .labelStyle(.iconOnly)
                            .accessibilityLabel("Add \(spell.name) to checklist")
                            .buttonStyle(.borderless)
                            .disabled(direct.busy)
                    }
                }
            }
            moreButton(count: matches.count)
        }
    }

    @ViewBuilder
    private func moreButton(count: Int) -> some View {
        if limit < count {
            Button("Show more (\(limit) of \(count))") { limit += pageSize }
        }
    }

    private func add(_ spell: DirectSpell, owner: String) {
        lastAdded = nil
        Task {
            if await direct.updateSpells(character: owner, change: .add(exportID: source.id, name: spell.name)) {
                lastAdded = spell.name
            }
        }
    }
}
