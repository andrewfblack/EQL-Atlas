# Desktop features still missing from EQL Atlas for iOS

This backlog compares the desktop app (`EQLogTools.html`) with the **native iOS source in the current checkout**. It treats the existing Companion as the baseline rather than tracking TestFlight build numbers. The Direct Connect browser companion and hosted web app are separate clients; their features do not count as native iOS support.

## Not on native iOS yet

| Desktop feature | What to bring to iPhone and iPad |
| --- | --- |
| Quest Finder | Search by quest, reward, NPC, class, level, zone, or slot. See quests you can advance with items you already own and compare rewards against equipped gear. |
| Farming Report | Filter by character, dates, and zone. Compare kills, loot, coin, and estimated active time; search recorded drops. The Wishlist only reports saved items. |
| Camp Finder | Find camps near your level, optionally in neighboring zones or above your level. |
| Vendor search | Find an item or spell seller, inspect the seller's stock, and locate the vendor on the map. |
| Spell Library | Explore spells by class and level without a character export, and see spell effects and details. |
| Slash Commands | Search the command reference and save favorites. |
| Character profiles and pet tracking | View or edit class and level slots and assign pet names used for combat attribution. Pet DPS is already displayed, but the names are managed on the PC. |
| Chat (desktop work in progress) | No native view or Direct Connect chat API. Consider an opt-in view of recent tells and mentions once the desktop feature is stable. |

## On iOS, but less complete than desktop

| Area | What iOS has | What's missing |
| --- | --- | --- |
| Live Map | Current zone, latest logged `/loc`, and camera follow with manual pan and zoom | Breadcrumb trail, saved-session trails, and height filtering that follows the character. |
| Zone maps | Bundled line maps, searchable place pins, and one downloadable color map per zone | Custom pins, floor/elevation controls, and selection among the PC's available color-map variants. |
| Zone Guide | Offline exit and NPC overlays, curated landmark search, and additional NPCs and quest starters from the linked PC | Broader offline landmark coverage, mobs and loot links, quest objectives, and quests that use local drops. |
| Routes | Offline Atlas routes with travel filters, live next-exit guidance and replanning, and saved PC routes | Using the player's exact starting coordinates or comparing distances between alternate exits. |
| Quest Journal | Notes, status, walkthrough checkboxes, and recorded turn-ins | Item counts and shopping totals, multi-stop quest routing, history details, review of suggested quests and turn-ins, and NPC reply suggestions. |
| Inventory & Spellbook | Search inventory across characters, filter by storage location, and edit missing-spell checklists | Item icons and details, quest-item flags and gear comparisons, spell details and level filters, and vendor lookup from the checklist. |
| Faction Tracker | Search the latest faction export and saved gains and losses by character/server | Estimated NPC reactions and selection among multiple exports for a character. |
| Sessions & combat | Recent sessions, totals, zone time, and rolling player/pet DPS | Category-filtered event log, CSV export, top enemies, pet breakdowns, healing, XP, vendor purchases/sales, and past `/loc` trails. |
| Camp Timers | View countdowns and estimates; add, edit, restart, clear, and remove timers; use the last kill and configure automatic matching | Manage the PC's sound preferences from mobile. |
| Log Alerts | View active custom countdowns and search recent gameplay alerts, including buff fades and charm breaks | Create, test, or clear desktop rules, and deliver alerts outside the app. |
| Loot Wishlist | Add/remove items, see recorded drops by zone, and read wishlist-drop alerts in the inbox | Look up wiki-listed drop sources and configure wishlist-drop alerts from mobile. |

## Keep on the PC by design

- Select and watch raw game logs, import old logs into PC session history, and manage the game installation.
- Install the in-game map pack and generate color maps from game archives. iOS consumes the generated maps.
- Copy NPC replies into the PC clipboard, host Direct Connect, and manage PC backups and history retention.

## Roadmap

See the [iOS roadmap](ROADMAP.md) for release order, desktop dependencies, and what to verify before shipping each milestone.

An iOS widget, Live Activities, and background notifications are **mobile enhancements**, not desktop parity gaps. The current app only refreshes live views in the foreground.
