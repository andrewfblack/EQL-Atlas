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
        TabView {
            AtlasView()
                .tabItem { Label("Atlas", systemImage: "map") }

            ZoneGuideView()
                .tabItem { Label("Zones", systemImage: "book.pages") }

            RoutePlannerView()
                .tabItem { Label("Routes", systemImage: "point.topleft.down.curvedto.point.bottomright.up") }

            DirectConnectView()
                .tabItem { Label("Companion", systemImage: "desktopcomputer") }
        }
        .tint(.cyan)
        .task {
            model.load()
            if direct.isPaired { await direct.refresh() }
        }
    }
}
