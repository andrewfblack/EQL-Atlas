import SwiftUI

@main
struct EQLAtlasApp: App {
    @StateObject private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(model)
        }
    }
}

struct ContentView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        TabView {
            AtlasView()
                .tabItem { Label("Atlas", systemImage: "map") }

            ZoneGuideView()
                .tabItem { Label("Zones", systemImage: "book.pages") }

            RoutePlannerView()
                .tabItem { Label("Routes", systemImage: "point.topleft.down.curvedto.point.bottomright.up") }
        }
        .tint(.cyan)
        .task { model.load() }
    }
}
