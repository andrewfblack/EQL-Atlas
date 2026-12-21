import Foundation

@main
enum JournalContractTests {
    static func main() throws {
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
        try testSessions(with: decoder)
        try testDashboard(with: decoder)
        try testWishlist(with: decoder)
        try testCampTools(with: decoder)
        print("Direct Connect contracts passed: journal, routes, spells, location, exports, sessions, dashboard, wishlist, camp timers, alerts.")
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
