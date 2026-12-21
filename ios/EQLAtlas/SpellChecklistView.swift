import SwiftUI

struct SpellChecklistView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @State private var character = ""
    @State private var pendingRemoval: Removal?

    private struct Removal {
        let character: String
        let entry: DirectSpellChecklist.Entry
    }

    private var people: [DirectSpellChecklist] { direct.spellChecklists ?? [] }
    private var selected: DirectSpellChecklist? { people.first { $0.key == character } ?? people.first }

    var body: some View {
        Form {
            DirectConnectFeedback()
            if let selected {
                Section("Character") {
                    Picker("Checklist", selection: Binding(get: { selected.key }, set: { character = $0 })) {
                        ForEach(people) { person in Text(person.label).tag(person.key) }
                    }
                    .disabled(direct.busy)
                }
                Section("Spells to buy") {
                    if selected.entries.isEmpty {
                        Text("Add spells from a missing-spells export below.").foregroundStyle(.secondary)
                    }
                    ForEach(selected.entries) { entry in
                        Toggle(entry.label, isOn: Binding(
                            get: { entry.bought },
                            set: { bought in
                                Task { await direct.updateSpells(character: selected.key, change: .check(id: entry.id, bought: bought)) }
                            }
                        ))
                        .accessibilityHint("Mark this spell as bought on the PC")
                        .swipeActions(allowsFullSwipe: false) {
                            Button("Remove", role: .destructive) {
                                pendingRemoval = Removal(character: selected.key, entry: entry)
                            }
                        }
                    }
                }
                .disabled(direct.busy)
            } else if direct.spellChecklists != nil {
                Text("Open a character log on the PC to start a spell checklist.").foregroundStyle(.secondary)
            }

            if direct.spellChecklists != nil {
                Section("Missing-spells exports") {
                    if direct.missingSpellExports.isEmpty {
                        Text("Create a missing-spells export in game and select your game folder on the PC.")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(direct.missingSpellExports) { source in
                        NavigationLink {
                            CharacterExportView(source: source)
                        } label: {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(source.label)
                                if let owner = people.first(where: { $0.key == source.owner }) {
                                    Text(owner.label).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                }
                .disabled(direct.busy)
            }
        }
        .navigationTitle("Spell Checklist")
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") { Task { await direct.loadSpellPlanning() } }
                .disabled(direct.busy || !direct.isPaired)
        }
        .task { await direct.loadSpellPlanning() }
        .alert("Remove spell?", isPresented: Binding(
            get: { pendingRemoval != nil }, set: { if !$0 { pendingRemoval = nil } }
        ), presenting: pendingRemoval) { removal in
            Button("Remove", role: .destructive) {
                Task { await direct.updateSpells(character: removal.character, change: .remove(id: removal.entry.id)) }
            }
            Button("Cancel", role: .cancel) { }
        } message: { removal in
            Text("This removes \(removal.entry.label) from the PC checklist.")
        }
    }
}
