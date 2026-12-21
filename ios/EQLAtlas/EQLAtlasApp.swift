import SwiftUI

@main
struct EQLAtlasApp: App {
    @StateObject private var model = AppModel()
    @StateObject private var direct = DirectConnectModel()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(model)
                .environmentObject(direct)
        }
    }
}

struct ContentView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var direct: DirectConnectModel

    var body: some View {
        TabView(selection: $model.selectedTab) {
            AtlasView()
                .tabItem { Label("Atlas", systemImage: "map") }
                .tag(AppTab.atlas)

            ZoneGuideView()
                .tabItem { Label("Zones", systemImage: "book.pages") }
                .tag(AppTab.zones)

            RoutePlannerView()
                .tabItem { Label("Routes", systemImage: "point.topleft.down.curvedto.point.bottomright.up") }
                .tag(AppTab.routes)

            DirectConnectView()
                .tabItem { Label("Companion", systemImage: "desktopcomputer") }
                .tag(AppTab.companion)
        }
        .tint(.cyan)
        .task {
            model.load()
            if direct.isPaired { await direct.refresh() }
        }
    }
}
