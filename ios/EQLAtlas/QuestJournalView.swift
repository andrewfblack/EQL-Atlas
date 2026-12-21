import SwiftUI

struct QuestJournalView: View {
    @EnvironmentObject private var model: DirectConnectModel
    @State private var newQuest = ""

    private var questName: String { newQuest.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        Form {
            DirectConnectFeedback()
            if let journal = model.journal, let character = journal.character {
                Section {
                    Picker("Character", selection: Binding(
                        get: { model.journal?.character ?? character },
                        set: { id in Task { await model.loadJournal(character: id) } }
                    )) {
                        ForEach(journal.people) { person in Text(person.label).tag(person.id) }
                    }
                    .disabled(model.busy)
                    if !journal.live {
                        Button("Switch to active PC journal") { Task { await model.loadJournal(character: nil) } }
                            .disabled(model.busy)
                    }
                } footer: {
                    Text(journal.live ? "Changes are saved on the PC." : "Read-only. Select this character’s log on the PC to edit.")
                }

                if journal.live {
                    Section("Track a quest") {
                        TextField("Quest name", text: $newQuest)
                        Button("Add to journal") {
                            let name = questName
                            Task {
                                if await model.updateJournal(character: character, change: .add(name)), questName == name {
                                    newQuest = ""
                                }
                            }
                        }
                        .disabled(questName.isEmpty || questName.utf16.count > 150 || questName.contains(where: \.isNewline))
                    }
                    .disabled(model.busy)
                }

                let active = journal.quests.filter { $0.state != "Completed" }
                let completed = journal.quests.filter { $0.state == "Completed" }
                Section("Active") {
                    if active.isEmpty { Text("No active quests.").foregroundStyle(.secondary) }
                    questLinks(active, character: character)
                }
                if !completed.isEmpty {
                    Section("Completed") { questLinks(completed, character: character) }
                }
            } else if !model.busy && model.lastError == nil {
                Text("Open a character log on the PC to start a journal.")
                    .foregroundStyle(.secondary)
            }
        }
        .navigationTitle("Quest Journal")
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") {
                Task { await model.loadJournal(character: model.journal?.character) }
            }
            .disabled(model.busy || !model.isPaired)
        }
        .task {
            if model.journal == nil { await model.loadJournal(character: nil) }
        }
        .onChange(of: model.journal?.character) { _, _ in newQuest = "" }
    }

    private func questLinks(_ quests: [DirectQuest], character: String) -> some View {
        ForEach(quests) { quest in
            NavigationLink {
                QuestDetailView(character: character, questID: quest.id)
            } label: {
                VStack(alignment: .leading, spacing: 4) {
                    Text(quest.label)
                    Text(quest.displayStatus).font(.caption).foregroundStyle(.secondary)
                }
            }
        }
    }
}

private struct QuestDetailView: View {
    @EnvironmentObject private var model: DirectConnectModel
    let character: String
    let questID: String

    @State private var editingNotes: DirectQuest?
    @State private var confirmingTurnIn = false
    @State private var turnInQuest: DirectQuest?

    private var quest: DirectQuest? {
        guard model.journal?.character == character else { return nil }
        return model.journal?.quests.first { $0.id == questID }
    }

    var body: some View {
        Form {
            DirectConnectFeedback()
            if let quest {
                let editable = model.journal?.live == true && quest.revision != nil
                Section("Progress") {
                    LabeledContent("Status", value: quest.displayStatus)
                    if !quest.detail.isEmpty { Text(quest.detail).foregroundStyle(.secondary) }
                    if quest.count > 0 { LabeledContent("Recorded turn-ins", value: String(quest.count)) }
                    if editable {
                        if quest.state == "Completed" {
                            Button("Track again") { update(.state("Tracked"), quest: quest) }
                                .disabled(model.busy)
                        } else {
                            Menu("Change status") {
                                ForEach(model.journal?.editableStates ?? [], id: \.self) { state in
                                    Button(state) { update(.state(state), quest: quest) }
                                        .disabled(state == quest.state)
                                }
                            }
                            .disabled(model.busy)
                            Button("Record turn-in…") {
                                turnInQuest = quest
                                confirmingTurnIn = true
                            }
                            .disabled(model.busy)
                        }
                    }
                }
                Section("Notes") {
                    if quest.notes.isEmpty {
                        Text("No notes.").foregroundStyle(.secondary)
                    } else {
                        Text(quest.notes)
                    }
                    if editable {
                        Button("Edit notes") { editingNotes = quest }
                            .disabled(model.busy)
                    }
                }
                if let walk = quest.walk, !walk.isEmpty {
                    Section("Walkthrough") {
                        ForEach(walk.indices, id: \.self) { index in
                            let step = walk[index]
                            if step.heading == true {
                                Text(step.text).font(.headline)
                            } else {
                                let checked = quest.checked.contains(index)
                                if editable {
                                    Toggle(step.text, isOn: Binding(
                                        get: { checked },
                                        set: { update(.step(index, $0), quest: quest) }
                                    ))
                                    .disabled(model.busy)
                                } else {
                                    Label(step.text, systemImage: checked ? "checkmark.circle.fill" : "circle")
                                }
                            }
                        }
                    }
                }
            } else if !model.busy {
                Text("This quest is no longer available.").foregroundStyle(.secondary)
            }
        }
        .navigationTitle(quest?.label ?? "Quest")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") {
                Task { await model.loadJournal(character: character) }
            }
            .disabled(model.busy || !model.isPaired)
        }
        .sheet(item: $editingNotes) { quest in
            QuestNotesEditor(character: character, quest: quest)
        }
        .confirmationDialog("Record a turn-in?", isPresented: $confirmingTurnIn, presenting: turnInQuest) { quest in
            Button("Mark completed") { update(.turnIn(keepTracking: false), quest: quest) }
            Button("Turn in and keep tracking") { update(.turnIn(keepTracking: true), quest: quest) }
        } message: { quest in
            Text("This adds a turn-in for \(quest.label) to the PC journal.")
        }
    }

    private func update(_ change: DirectQuestChange, quest: DirectQuest) {
        Task { await model.updateJournal(character: character, quest: quest, change: change) }
    }
}

private struct QuestNotesEditor: View {
    @EnvironmentObject private var model: DirectConnectModel
    @Environment(\.dismiss) private var dismiss
    let character: String
    let quest: DirectQuest
    @State private var draft: String

    init(character: String, quest: DirectQuest) {
        self.character = character
        self.quest = quest
        _draft = State(initialValue: quest.notes)
    }

    var body: some View {
        NavigationStack {
            Form {
                DirectConnectFeedback()
                Section {
                    TextEditor(text: $draft)
                        .frame(minHeight: 180)
                        .accessibilityLabel("Quest notes")
                        .disabled(model.busy)
                } footer: {
                    Text("\(draft.utf16.count) / 4000")
                }
            }
            .navigationTitle("Edit Notes")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }.disabled(model.busy)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        let notes = draft
                        Task {
                            if await model.updateJournal(character: character, quest: quest, change: .notes(notes)) {
                                dismiss()
                            }
                        }
                    }
                    .disabled(model.busy || !model.isPaired || draft == quest.notes || draft.utf16.count > 4000)
                }
            }
        }
        .interactiveDismissDisabled(draft != quest.notes || model.busy)
    }
}
