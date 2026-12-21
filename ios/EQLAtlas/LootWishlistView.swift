import SwiftUI

struct LootWishlistView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    @State private var name = ""
    @State private var pendingRemoval: DirectWishlistItem?

    var body: some View {
        List {
            DirectConnectFeedback()
            if let wishlist = direct.wishlist {
                Section {
                    TextField("Exact item name", text: $name)
                        .textInputAutocapitalization(.words)
                        .autocorrectionDisabled()
                        .submitLabel(.done)
                        .onSubmit(addItem)
                    Button("Add to wishlist", action: addItem)
                        .disabled(DirectWishlistItem.validatedName(name) == nil)
                } header: {
                    Text("Add an item")
                } footer: {
                    Text("Changes save to the PC’s loot wishlist. Use the item name from the loot log.")
                }
                .disabled(direct.busy)

                Section("Saved items") {
                    if wishlist.isEmpty {
                        Text("No items on the PC wishlist yet.").foregroundStyle(.secondary)
                    }
                    ForEach(wishlist) { item in
                        NavigationLink(item.name) { WishlistDropsView(item: item) }
                            .swipeActions(allowsFullSwipe: false) {
                                Button("Remove", role: .destructive) { pendingRemoval = item }
                            }
                            .contextMenu {
                                Button("Remove from wishlist", role: .destructive) { pendingRemoval = item }
                            }
                    }
                }
                .disabled(direct.busy)
            }
        }
        .navigationTitle("Loot Wishlist")
        .task { await direct.loadWishlist() }
        .refreshable { await direct.loadWishlist() }
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") { Task { await direct.loadWishlist() } }
                .disabled(direct.busy || !direct.isPaired)
        }
        .alert("Remove item?", isPresented: Binding(
            get: { pendingRemoval != nil }, set: { if !$0 { pendingRemoval = nil } }
        ), presenting: pendingRemoval) { item in
            Button("Remove", role: .destructive) { Task { await direct.removeWishlistItem(item) } }
            Button("Cancel", role: .cancel) { }
        } message: { item in
            Text("This removes \(item.name) from the PC wishlist, but keeps the recorded loot history.")
        }
    }

    private func addItem() {
        guard !direct.busy, DirectWishlistItem.validatedName(name) != nil else { return }
        let draft = name
        Task {
            if await direct.addWishlistItem(draft), name == draft { name = "" }
        }
    }
}

private struct WishlistDropsView: View {
    @EnvironmentObject private var direct: DirectConnectModel
    let item: DirectWishlistItem
    @State private var report: DirectWishlistReport?

    var body: some View {
        List {
            DirectConnectFeedback()
            if let report {
                Section {
                    if report.drops.isEmpty {
                        Text("No matches in saved sessions.").foregroundStyle(.secondary)
                    }
                    ForEach(report.drops) { drop in
                        LabeledContent(drop.label, value: drop.count.formatted())
                    }
                } header: {
                    Text("Recorded drops by zone")
                } footer: {
                    Text("Counts are from loot logged in saved sessions on this PC, across all characters. They are not drop rates.")
                }
            }
        }
        .navigationTitle(item.name)
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .refreshable { await load() }
        .toolbar {
            Button("Refresh", systemImage: "arrow.clockwise") { Task { await load() } }
                .disabled(direct.busy || !direct.isPaired)
        }
    }

    private func load() async {
        if let current = await direct.wishlistDrops(for: item) { report = current }
    }
}
