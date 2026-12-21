# EQL Atlas iOS roadmap

Updated 2026-12-21. These are proposed milestones, not release dates or TestFlight build numbers. The [feature parity backlog](FEATURE-PARITY.md) tracks individual gaps.

## Baseline: Existing Companion features

The Companion rollout is no longer a planned milestone. The native baseline includes bundled offline line maps and updated Atlas routing, plus gear and spells, saved routes, quest journal, session history, Live Map, Live Dashboard, camp timers, gameplay alerts, and loot wishlist. Several features need an updated desktop build. Browser companion features do not count as native iOS support.

**Release checks for future builds:** Run desktop and Swift API contract tests and smoke-test pairing, desktop-backed edits, and offline maps on iPhone and iPad.

## Implemented in source — Cross-character inventory and Faction Tracker

| Feature | What’s implemented | Compatibility |
| --- | --- | --- |
| Cross-character inventory search | Search the latest available exports by item, slot, or effect. Results include owner, server when known, storage, quantity, and export date. Shared bank results use the newest snapshot per known server. | Uses the existing export API; updated desktops provide additional character/server metadata. |
| Faction Tracker | Select a character/server and search the latest exported standing separately from saved gains and losses. Reaction estimates are a follow-up. | Requires the new read-only desktop API. Older desktop builds get an update prompt. |

## Implemented in source — Map improvements

- **Zone Guide:** Search bundled exits, curated Freeport landmarks, and any line-map labels. NPC and quest-starter listings use the EQL Wiki through the updated desktop app. Loot links, custom pins, and map variants are follow-ups.
- **Route guidance:** Follow the next exit as your zone changes, replan when off route, and avoid boats, portals, or translocators. The itinerary stays available if the PC disconnects.
- **Live Map follow mode:** Center on fresh `/loc` updates. Panning pauses following until you resume it. Breadcrumbs and saved-session trails still need a bounded location history on the PC.

## Next — Add the larger planning tools

1. **Farming Report:** Start with character/date/zone filters and totals for kills, loot, coin, and estimated active time. Add a desktop reporting API for searchable recorded drops; the existing session summaries are not a drop index. Make clear that recorded drops are not drop rates.
2. **Quest Finder and vendor search:** Add quest/reward/NPC/zone search and item-to-vendor lookup with map links. Build on the Zone Guide data and cross-character inventory search before adding owned-item suggestions, gear comparisons, and shopping totals.
3. **Reference and deeper parity:** Add Camp Finder, Spell Library, and Slash Commands once the reference data is ready. Prioritize journal routing, deeper session/combat views, and desktop timer/alert settings based on tester feedback.

## Separate tracks — Chat and iOS-only features

- **Chat (discovery):** The in-progress desktop chat work is not in the paired API. Once the desktop feature stabilizes, decide whether to add an opt-in, foreground, read-only view for recent tells and mentions. Require a bounded response and a clear disconnect/revocation behavior. Keep raw logs, chat archives, speech and alert-rule management on the PC for the first release; no sending chat from iOS.
- **Local reminders and widgets:** Try opt-in local reminders or a Live Activity for one explicitly started timer with a known end time. Use a saved snapshot, label it as such, and handle expiry. A widget can show a saved timer or route, not promise continuous LAN refresh.
- **Background delivery:** Treat notifications for new PC events as a separate decision. Foreground polling cannot deliver them while iOS is suspended. Defer until there is an approved delivery design, with consent and privacy reviewed; do not make it a dependency for the next TestFlight build.

**Scope guard:** Keep raw log watching, game setup, map generation, and the Direct Connect host on the PC. Preserve the standalone Atlas and route planner. For each new paired feature, test both an older desktop and the matching desktop on iPhone and iPad.
