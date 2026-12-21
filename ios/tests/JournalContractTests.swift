import Foundation
#if canImport(CoreGraphics)
import CoreGraphics
#endif

@main
enum JournalContractTests {
    static func main() throws {
        testPairingTargets()
        let decoder = JSONDecoder()
        let empty = try decoder.decode(DirectJournal.self, from: Data(#"{"people":[],"live":false,"entries":[],"states":[]}"#.utf8))
        precondition(empty.character == nil && empty.quests.isEmpty)

        let journal = try decoder.decode(DirectJournal.self, from: Data("""
        {
          "people": [["eqlog_test_server.txt", "Test · Server"]],
          "character": "eqlog_test_server.txt", "live": true,
          "states": ["Tracked", "Ready to turn in", "Completed"],
          "entries": [{"id":"belts","label":"Belts","notes":"My note","state":"Tracked",
            "progress":"", "checked":[1], "walk":[{"text":"Getting started","heading":true},{"text":"Find belts"}],
            "revision":"revision-1", "count":0}]
        }
        """.utf8))

        let character = journal.character!
        let quest = journal.quests[0]
        precondition(journal.characterLabel == "Test · Server" && journal.live)
        precondition(journal.editableStates == ["Tracked", "Ready to turn in"])
        precondition(quest.displayStatus == "Tracked" && quest.checked == [1] && quest.walk?[0].heading == true)

        func body(_ change: DirectQuestChange, quest: DirectQuest? = nil) throws -> [String: Any] {
            let data = try change.requestBody(character: character, quest: quest)
            return try JSONSerialization.jsonObject(with: data) as! [String: Any]
        }

        let add = try body(.add("  New quest  "))
        precondition(add["change"] as? String == "add" && add["value"] as? String == "New quest")
        precondition(add["character"] as? String == character && add["revision"] == nil && add["id"] == nil)

        let step = try body(.step(1, false), quest: quest)
        precondition(step["change"] as? String == "step" && step["index"] as? Int == 1 && step["value"] as? Bool == false)
        precondition(step["revision"] as? String == "revision-1" && step["id"] as? String == quest.id)

        let notes = try body(.notes("One\nTwo"), quest: quest)
        precondition(notes["change"] as? String == "notes" && notes["value"] as? String == "One\nTwo")
        let state = try body(.state("Tracked"), quest: quest)
        precondition(state["change"] as? String == "state" && state["value"] as? String == "Tracked")
        let repeatQuest = try body(.turnIn(keepTracking: true), quest: quest)
        precondition(repeatQuest["change"] as? String == "turn-in" && repeatQuest["value"] as? Bool == true)

        do {
            _ = try body(.notes("missing revision"))
            preconditionFailure("Edits must have a revision")
        } catch DirectError.rejected { }
        do {
            _ = try body(.notes(String(repeating: "駅", count: 4000)), quest: quest)
            preconditionFailure("Oversize notes must be rejected before the request")
        } catch DirectError.rejected { }
        try testPlanning(with: decoder)
        try testLocation(with: decoder)
        try testExports(with: decoder)
        try testInventorySearch(with: decoder)
        try testFactions(with: decoder)
        try testSessions(with: decoder)
        try testDashboard(with: decoder)
        try testWishlist(with: decoder)
        try testCampTools(with: decoder)
        try testAtlasRouting(with: decoder)
        testAtlasLabelLayout()
        testAtlasTileLayout()
        try testZoneOverlays(with: decoder)
        print("Direct Connect and Atlas contracts passed, including offline routing and zone places.")
    }

    private static func testPairingTargets() {
        let target = PairingTarget(origin: "http://192.168.1.4:51234", code: "3f2a91b0c4")
        for input in ["http://192.168.1.4:51234/#3f2a91b0c4", "192.168.1.4:51234 3F2A91B0C4", "  192.168.1.4:51234/#3f2a91b0c4\n"] {
            precondition(PairingTarget.parse(input) == target)
        }
        precondition(PairingTarget.parse("10.0.0.10:88 3f2a91b0c4") != nil)
        precondition(PairingTarget.parse("172.31.1.1:88 3f2a91b0c4") != nil)
        for input in ["https://192.168.1.4:51234/#3f2a91b0c4", "http://example.com:51234/#3f2a91b0c4",
                      "8.8.8.8:123 3f2a91b0c4", "172.32.0.1:51234 3f2a91b0c4", "192.168.1.4 3f2a91b0c4",
                      "http://user@192.168.1.4:51234/#3f2a91b0c4", "192.168.1.4:65536 3f2a91b0c4"] {
            precondition(PairingTarget.parse(input) == nil)
        }
    }

    private static func testAtlasTileLayout() {
        let fit = 390.0 / AtlasTileLayout.imageWidth
        precondition(AtlasTileLayout.level(forScale: fit, displayScale: 1) == 9)
        precondition(AtlasTileLayout.level(forScale: fit, displayScale: 3) == 11)
        precondition(AtlasTileLayout.level(forScale: fit / 2, displayScale: 3) == 10)
        precondition(AtlasTileLayout.level(forScale: 2, displayScale: 3) == 15)

        let origin = CGPoint(x: 14, y: 23)
        let label = AtlasTileLayout.imagePoint(CGPoint(x: 1476, y: 1188))
        for level in 0...AtlasTileLayout.maxLevel {
            let layout = AtlasTileLayout.Level(level)
            let lastX = (layout.width - 1) / AtlasTileLayout.tileSize
            let lastY = (layout.height - 1) / AtlasTileLayout.tileSize
            let top = layout.tileRect(x: 0, y: 0, origin: origin, scale: fit)
            let edge = layout.tileRect(x: lastX, y: lastY, origin: origin, scale: fit)
            precondition(top.origin == origin)
            precondition(abs(edge.maxX - (origin.x + label.x * fit)) < 0.00001)
            precondition(abs(edge.maxY - (origin.y + label.y * fit)) < 0.00001)
        }

        let overview = AtlasTileLayout.Level(8)
        precondition(overview.tilePixels(x: 0, y: 0).size == CGSize(width: 256, height: 207))
        let layout = AtlasTileLayout.Level(11)
        let first = layout.tilePixels(x: 0, y: 0), next = layout.tilePixels(x: 1, y: 0)
        precondition(first.maxX - next.minX == 4 && next.width == 516)
        precondition(layout.tilePixels(x: 3, y: 3).size == CGSize(width: 514, height: 115))
        let visible = layout.visibleTiles(in: CGSize(width: 80, height: 80), origin: CGPoint(x: -100, y: -100), scale: fit)
        precondition(visible?.columns == 1..<2 && visible?.rows == 1..<2)
        precondition(layout.visibleTiles(in: CGSize(width: 80, height: 80), origin: CGPoint(x: 100, y: 100), scale: fit) == nil)
    }

    private static func testZoneOverlays(with decoder: JSONDecoder) throws {
        let data = try Data(contentsOf: URL(fileURLWithPath: "ios/zone-npcs.json"))
        let zones = try decoder.decode([String: [ZonePlace]].self, from: data)
        precondition(zones.count >= 100 && zones["akanon"]?.contains { $0.name == "Priest of Discord" } == true)
        precondition(zones.values.flatMap { $0 }.allSatisfy { $0.kind == .npc && $0.point != nil })
        let exit = ZonePlace(name: "To West Freeport", detail: nil, kind: .exit, x: 60, y: 60, z: 0)
        let near = ZonePlace(name: "Trainer", detail: nil, kind: .npc, x: 65, y: 65, z: 0)
        let far = ZonePlace(name: "Outside the viewport", detail: nil, kind: .npc, x: 400, y: 400, z: 0)
        let frame = CGSize(width: 200, height: 200)
        let fit = ZoneOverlayPin.visible([exit, near, far], in: frame) { $0 }
        precondition(fit.map(\.place) == [exit] && fit[0].position == exit.point)
        let zoom = ZoneOverlayPin.visible([exit, near], in: frame) { CGPoint(x: ($0.x - 60) * 8 + 60, y: ($0.y - 60) * 8 + 60) }
        precondition(zoom.map(\.place) == [exit, near])
    }

    private static func testAtlasLabelLayout() {
        let anchor = CGPoint(x: 100, y: 80)
        let text = CGSize(width: 70, height: 18)
        let left = AtlasLabelLayout.bounds(anchor: anchor, text: text, placement: .textLeft)
        let right = AtlasLabelLayout.bounds(anchor: anchor, text: text, placement: .textRight)
        let centered = AtlasLabelLayout.bounds(anchor: anchor, text: text, placement: .centered)
        let radius = AtlasLabelLayout.dotDiameter / 2
        precondition(left.maxX - radius == anchor.x && right.minX + radius == anchor.x)
        precondition(left.midY == anchor.y && right.midY == anchor.y)
        precondition(centered.midX == anchor.x && centered.midY == anchor.y)
        precondition(AtlasLabelLayout.minimumZoom(tier: 3, compact: true) > AtlasLabelLayout.minimumZoom(tier: 3, compact: false))
        precondition(AtlasLabelLayout.minimumZoom(tier: 4, compact: true) > AtlasLabelLayout.minimumZoom(tier: 3, compact: true))
    }

    private static func testAtlasRouting(with decoder: JSONDecoder) throws {
        let graph = try decoder.decode(AtlasRouteGraph.self, from: Data(#"{"a":{"b":[[1,2,3,"boat"],[4,5,6,"translocator"]],"c":[7,8,9]},"c":{"b":[1,2,3,"portal"]},"b":{"d":[3,4,5,"boat or translocator"]}}"#.utf8))
        precondition(graph.route(from: "a", to: "d", preferences: .init()) == ["a", "b", "d"])
        precondition(graph.route(from: "d", to: "a", preferences: .init()) == nil)
        let noBoats = TravelPreferences(avoidBoats: true)
        precondition(graph.departure(from: "a", to: "b", preferences: noBoats)?.x == 4)
        precondition(graph.departure(from: "b", to: "d", preferences: noBoats)?.mode == "translocator")
        let landOrPortal = TravelPreferences(avoidBoats: true, avoidTranslocators: true)
        precondition(graph.route(from: "a", to: "b", preferences: landOrPortal) == ["a", "c", "b"])
        precondition(graph.route(from: "a", to: "b", preferences: .init(avoidBoats: true, avoidPortals: true, avoidTranslocators: true)) == nil)
        let data = try Data(contentsOf: URL(fileURLWithPath: "web/zone-exits.json"))
        let bundled = try decoder.decode(AtlasRouteGraph.self, from: data)
        precondition(bundled.route(from: "freportw", to: "qeynos", preferences: .init()) != nil)
        let fix = try decoder.decode(DirectLocation.self, from: Data(#"{"character":"Arin","zone":"b","logReadable":true}"#.utf8))
        let now = Date(timeIntervalSince1970: 100)
        let path = ["a", "b", "d"]
        precondition(AtlasRouteProgress.status(path: path, liveZone: fix.routeZone(receivedAt: now, now: now)) == .next(1))
        precondition(AtlasRouteProgress.status(path: path, liveZone: fix.routeZone(receivedAt: now, now: now + 9)) == .waiting)
        precondition(AtlasRouteProgress.status(path: path, liveZone: "c") == .offRoute("c"))
        precondition(AtlasRouteProgress.status(path: path, liveZone: "d") == .arrived)
        let places = ZonePlace.labels(in: ["L 12,15,3,14,18,4,255,255,255\nP -2, 15, 3, 255, 255, 255, 2, Ogre_Bank, North Wing\nP bad,0,0,0,0,0,2,Bad"])
        precondition(places.count == 1 && places[0].name == "Ogre Bank, North Wing" && places[0].point?.x == -2)
        let landmarks = try decoder.decode([String: [ZonePlace]].self, from: Data(contentsOf: URL(fileURLWithPath: "ios/zone-landmarks.json")))
        precondition(landmarks["freportn"]?.contains { $0.name == "Freeport Bank" && $0.point?.x == 216 } == true)
        let guide = try decoder.decode(DirectZonePlaces.self, from: Data(#"{"zone":"a","places":[{"name":"Arin","kind":"Quest starter","detail":"Lost Boots","x":null,"y":null,"z":null}]}"#.utf8))
        precondition(guide.zone == "a" && guide.places.first?.point == nil && guide.places.first?.kind == .quest)
    }

    private static func testInventorySearch(with decoder: JSONDecoder) throws {
        let catalog = try decoder.decode([DirectExportSummary].self, from: Data("""
        [{"id":"Arin_Test-inventory.txt","kind":"inventory","label":"Arin · Test","inventoryName":"Arin","inventoryServer":"Test"},
         {"id":"Arin-inventory.txt","kind":"inventory","label":"Arin","inventoryName":"Arin","inventoryServer":"Test"},
         {"id":"Sam-inventory.txt","kind":"inventory","label":"Sam","owner":"eqlog_sam_test.txt"},
         {"id":"Arin_Other-inventory.txt","kind":"inventory","label":"Arin · Other"}]
        """.utf8))
        let personal = DirectInventoryItem(name: "Cloth Cap", slot: "Bank1", count: 3, location: "bank", exaltations: nil)
        let shared = DirectInventoryItem(name: "Cloth Cap", slot: "SharedBank1", count: 2, location: "shared", exaltations: nil)
        let oldShared = DirectInventoryItem(name: "Old Boots", slot: "SharedBank2", count: 1, location: "shared", exaltations: nil)
        let result = DirectInventorySearch(snapshots: [
            .init(source: catalog[0], modified: Date(timeIntervalSince1970: 300), items: [personal, shared]),
            .init(source: catalog[1], modified: Date(timeIntervalSince1970: 100), items: [personal, shared]),
            .init(source: catalog[2], modified: Date(timeIntervalSince1970: 200), items: [personal, shared, oldShared]),
            .init(source: catalog[3], modified: Date(timeIntervalSince1970: 100), items: [shared]),
        ], unreadable: ["Unreadable Export"])
        precondition(result.snapshots.count == 3 && result.unreadable.count == 1)
        precondition(result.matches("cloth cap", storage: .bank).count == 2)
        precondition(result.matches("cloth cap", storage: .shared).map { $0.snapshot.source.id } == [catalog[0].id, catalog[3].id])
        precondition(result.matches("Old Boots", storage: nil).isEmpty)
    }

    private static func testFactions(with decoder: JSONDecoder) throws {
        let catalog = try decoder.decode(DirectFactionCatalog.self, from: Data("""
        {"characters":[{"id":"eqlog_arin_test.txt","name":"Arin","server":"Test"}],"preferred":"eqlog_arin_test.txt"}
        """.utf8))
        precondition(catalog.characters.first?.id == catalog.preferred)
        let report = try decoder.decode(DirectFactionReport.self, from: Data("""
        {"id":"eqlog_arin_test.txt","snapshot":{"modified":1000,"rows":[{"name":"Guards","standing":-30,"pointsToMax":900}]},
         "snapshotIssue":null,"changes":[{"name":"Guards","gain":20,"loss":30,"unknown":1}]}
        """.utf8))
        precondition(report.snapshot?.date == Date(timeIntervalSince1970: 1) && report.snapshot?.rows.first?.standing == -30)
        precondition(report.changes?.first?.net == -10 && report.changes?.first?.unknown == 1)
        let unavailable = try decoder.decode(DirectFactionReport.self, from: Data(#"{"id":"arin.txt","snapshot":null,"snapshotIssue":"No access","changes":null}"#.utf8))
        precondition(unavailable.snapshot == nil && unavailable.changes == nil && unavailable.snapshotIssue == "No access")
    }

    private static func testLocation(with decoder: JSONDecoder) throws {
        let fix = try decoder.decode(DirectLocation.self, from: Data("""
        {"character":"Player","server":"Test","zone":"qeynos","zoneName":"South Qeynos","logReadable":true,
        "position":{"north":125.5,"west":-30,"z":4,"ageSeconds":12}}
        """.utf8))
        precondition(fix.zone == "qeynos" && fix.position?.ageSeconds == 12)
        precondition(fix.position?.mapPoint.x == 30 && fix.position?.mapPoint.y == -125.5)
        let waiting = try decoder.decode(DirectLocation.self, from: Data("""
        {"character":"Player","server":"Test","zone":"freporte","zoneName":"East Freeport","logReadable":true,"position":null}
        """.utf8))
        precondition(waiting.zone == "freporte" && waiting.position == nil)
    }

    private static func testPlanning(with decoder: JSONDecoder) throws {
        let catalog = try decoder.decode(DirectRouteCatalog.self, from: Data("""
        {"zones":[{"key":"qeynos","name":"South Qeynos"},{"key":"freporte","name":"East Freeport"}],
        "saved":[{"start":"qeynos","end":"freporte","label":"South Qeynos → East Freeport"}]}
        """.utf8))
        precondition(catalog.zones.map(\.id) == ["qeynos", "freporte"])
        let pair = catalog.saved[0].pair
        precondition(pair.isValid && !DirectRoutePair(start: pair.start, end: pair.start).isValid)
        let pairBody = try JSONEncoder().encode(pair)
        let pairObject = try JSONSerialization.jsonObject(with: pairBody) as? [String: String]
        precondition(pairObject == ["start": "qeynos", "end": "freporte"])

        let preview = try decoder.decode(DirectRoutePreview.self, from: Data("""
        {"steps":[{"from":"South Qeynos","to":"East Freeport","label":"To Freeport (boat)","loc":[12.5,-30,0]}],"warning":""}
        """.utf8))
        precondition(preview.steps[0].loc == [12.5, -30, 0])

        let character = "eqlog_test_server.txt"
        let exports = try decoder.decode([DirectExportSummary].self, from: Data("""
        [{"id":"Test-missingspells.txt","kind":"missingspells","label":"Test","owner":"\(character)"},
        {"id":"Other-missingspells.txt","kind":"missingspells","label":"Other","owner":null}]
        """.utf8))
        precondition(exports[0].owner == character && exports[1].owner == nil)
        let missing = try decoder.decode(DirectCharacterExport.self, from: Data("""
        {"id":"Test-missingspells.txt","kind":"missingspells","rows":[{"name":"Light","level":4}]}
        """.utf8))
        guard case let .spells(rows) = missing.rows else { preconditionFailure("Expected missing spells") }
        precondition(rows[0].level == 4)

        let checklist = try decoder.decode([DirectSpellChecklist].self, from: Data("""
        [{"key":"\(character)","label":"Test","entries":[{"id":"light","label":"Light","bought":false}]}]
        """.utf8))
        precondition(checklist[0].id == character && !checklist[0].entries[0].bought)
        let operations: [(DirectSpellChange, String, String)] = [
            (.add(exportID: exports[0].id, name: rows[0].name), "shopping-add", exports[0].id),
            (.check(id: "light", bought: true), "shopping-check", "light"),
            (.remove(id: "light"), "shopping-remove", "light"),
        ]
        for (operation, endpoint, id) in operations {
            let data = try operation.requestBody(character: character)
            let body = try JSONSerialization.jsonObject(with: data) as! [String: Any]
            precondition(operation.endpoint == endpoint && body["character"] as? String == character && body["id"] as? String == id)
            if endpoint == "shopping-add" { precondition(body["spell"] as? String == "Light") }
            if endpoint == "shopping-check" { precondition(body["bought"] as? Bool == true) }
        }
    }

    private static func testExports(with decoder: JSONDecoder) throws {
        let inventory = try decoder.decode(DirectCharacterExport.self, from: Data("""
        {"id":"Test-inventory.txt","kind":"inventory","modified":1797810000000,"rows":[
          {"name":"Test Robe","slot":"Chest","count":1,"location":"worn","exaltations":[{"type":"Focus","source":"Flowing Thought"}]},
          {"name":"Blue Gem","slot":"Shared Bank 1","count":3,"location":"shared"}]}
        """.utf8))
        precondition(inventory.category == .inventory && inventory.modified?.timeIntervalSince1970 == 1797810000)
        guard case let .inventory(items) = inventory.rows else { preconditionFailure("Expected inventory") }
        precondition(items[0].matches(query: "flowing", storage: .worn))
        precondition(!items[0].matches(query: "flowing", storage: .bags))
        precondition(items[1].matches(query: "bank", storage: .shared) && items[1].count == 3)

        let spellbook = try decoder.decode(DirectCharacterExport.self, from: Data("""
        {"id":"Test-spellbook.txt","kind":"spellbook","rows":[{"name":"Gate","level":4}]}
        """.utf8))
        guard case let .spells(spells) = spellbook.rows else { preconditionFailure("Expected known spells") }
        precondition(spellbook.category == .spellbook && spells.first?.name == "Gate")
    }

    private static func testSessions(with decoder: JSONDecoder) throws {
        let sessions = try decoder.decode([DirectSession].self, from: Data("""
        [{"name":"Test","server":"One","start":1797810000000,"last":1797810600000,
        "items":5,"coin":1234,"kills":8,"zones":[{"name":"South Qeynos","ms":480000}]},
        {"name":"Test","server":"Two","start":1797810000000,"last":1797810000000}]
        """.utf8))
        let first = sessions[0]
        precondition(first.seconds == 600 && first.zones?.first?.seconds == 480)
        precondition(directCoinLabel(first.coin ?? 0) == "1 pp 2 gp 3 sp 4 cp")
        precondition(first.items == 5 && first.kills == 8 && first.startedAt.timeIntervalSince1970 == 1797810000)
        precondition(first.id != sessions[1].id && sessions[1].zones == nil)
    }

    private static func testDashboard(with decoder: JSONDecoder) throws {
        let dashboard = try decoder.decode(DirectDashboard.self, from: Data("""
        {"character":"Player","zone":"South Qeynos","logReadable":true,"windowSeconds":30,
        "combat":{"playerDPS":25.6,"petDPS":14.4,"kills":4,"items":2,"coin":520},
        "camp":[{"id":"mob","name":"a gnoll","automatic":true,"zone":"South Qeynos","remainingMs":12050},
                {"id":"waiting","name":"a spider","automatic":true,"zone":"South Qeynos","remainingMs":null},
                {"id":"due","name":"a rat","automatic":false,"zone":null,"remainingMs":0}],
        "countdowns":[{"id":"alert","name":"Reapply buff","remainingMs":4500}]}
        """.utf8))
        precondition(dashboard.character == "Player" && dashboard.windowSeconds == 30)
        precondition(dashboard.combat?.totalDPS == 40 && dashboard.combat?.kills == 4)
        precondition(dashboard.camp[0].remainingSeconds(elapsed: 0) == 13)
        precondition(dashboard.camp[0].remainingSeconds(elapsed: 5.2) == 7)
        precondition(dashboard.camp[1].remainingSeconds(elapsed: 100) == nil)
        precondition(dashboard.camp[2].remainingSeconds(elapsed: 100) == 0)
        precondition(dashboard.countdowns[0].remainingSeconds(elapsed: 5) == 0)
    }

    private static func testWishlist(with decoder: JSONDecoder) throws {
        let items = try decoder.decode([DirectWishlistItem].self, from: Data("""
        [{"id":"cloth cap","name":"Cloth Cap +2"}]
        """.utf8))
        precondition(items.first?.id == "cloth cap" && items.first?.name == "Cloth Cap +2")
        precondition(DirectWishlistItem.validatedName("  Cloth Cap  ") == "Cloth Cap")
        precondition(DirectWishlistItem.validatedName("Cloth\nCap") == nil)
        precondition(DirectWishlistItem.validatedName(String(repeating: "a", count: 121)) == nil)

        let report = try decoder.decode(DirectWishlistReport.self, from: Data("""
        {"id":"cloth cap","drops":[{"label":"South Qeynos","count":5}]}
        """.utf8))
        precondition(report.id == items.first?.id && report.drops.first?.count == 5)
    }

    private static func testCampTools(with decoder: JSONDecoder) throws {
        precondition(DirectCampChange.duration("6:40") == 400)
        precondition(DirectCampChange.duration(" 86400 ") == 86400)
        for invalid in ["0", "0:00", "6:4", "5:60", "1440:01", "6:40:", "+20"] {
            precondition(DirectCampChange.duration(invalid) == nil)
        }
        let camp = try decoder.decode(DirectCampCatalog.self, from: Data("""
        {"scope":{"id":"scope","character":"Test","zone":"Qeynos","lastKill":"a rat"},"timers":[
          {"id":"rat","name":"a rat","seconds":20,"revision":"rev","automatic":true,"scopeID":"scope","character":"Test","zone":"Qeynos","remainingMs":17500}]}
        """.utf8))
        precondition(camp.scope?.lastKill == "a rat" && camp.timers[0].remainingSeconds(elapsed: 2) == 16)
        let request = DirectCampChange(.clear, timer: camp.timers[0])
        let payload = try JSONSerialization.jsonObject(with: JSONEncoder().encode(request)) as? [String: String]
        precondition(payload == ["id": "rat", "change": "clear", "revision": "rev"])
        let alerts = try decoder.decode([DirectGameplayAlert].self, from: Data("""
        [{"id":"alert","category":"Camp timer","message":"Estimated respawn due: a rat","owner":null,"at":100000}]
        """.utf8))
        precondition(alerts[0].date.timeIntervalSince1970 == 100 && alerts[0].owner == nil)
    }
}
