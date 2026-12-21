# Desktop features still missing from EQL Atlas for iOS

This backlog compares the desktop app (`EQLogTools.html`) with the **native iOS source in the current checkout**. It includes the local Companion additions, which have not shipped in TestFlight build 18. The Direct Connect browser companion and hosted web app are separate clients; their features do not count as native iOS support.

## Not on native iOS yet

| Desktop feature | What to bring to iPhone and iPad |
| --- | --- |
| Faction Tracker | View character faction exports, estimated NPC reactions, and gains/losses recorded in the PC's sessions. |
| Quest Finder | Search by quest, reward, NPC, class, level, zone, or slot. See quests you can advance with items you already own and compare rewards against equipped gear. |
| Farming Report | Filter by character, dates, and zone. Compare kills, loot, coin, and estimated active time; search recorded drops. The Wishlist only reports saved items. |
| Camp Finder | Find camps near your level, optionally in neighboring zones or above your level. |
| Vendor search | Find an item or spell seller, inspect the seller's stock, and locate the vendor on the map. |
| Spell Library | Explore spells by class and level without a character export, and see spell effects and details. |
| Slash Commands | Search the command reference and save favorites. |
| Character profiles and pet tracking | View or edit class and level slots and assign pet names used for combat attribution. Pet DPS is already displayed, but the names are managed on the PC. |

## On iOS, but less complete than desktop

| Area | What iOS has | What's missing |
| --- | --- | --- |
| Live Map | Current zone and latest logged `/loc` | Breadcrumb trail, saved-session trails, follow-position camera, and height filtering that follows the character. |
| Zone maps | Bundled line maps and one downloadable color map per zone | Line-map point labels, searchable map labels and custom pins, floor/elevation controls, and selection among the PC's available color-map variants. |
| Zone Guide | Zone list and maps | NPCs, mobs and loot, landmarks, quest starters and objectives, and quests that use local drops. |
| Routes | Offline Atlas routes and saved PC routes with exit coordinates | Follow the next exit as you zone, start from your current location, and avoid boats, portals, or translocators. |
| Quest Journal | Notes, status, walkthrough checkboxes, and recorded turn-ins | Item counts and shopping totals, multi-stop quest routing, history details, review of suggested quests and turn-ins, and NPC reply suggestions. |
| Inventory & Spellbook | Search within one export, filter inventory by location, and edit missing-spell checklists | Search inventory across characters, item icons and details, quest-item flags and gear comparisons, spell details and level filters, and vendor lookup from the checklist. |
| Sessions & combat | Recent sessions, totals, zone time, and rolling player/pet DPS | Category-filtered event log, CSV export, top enemies, pet breakdowns, healing, XP, vendor purchases/sales, and past `/loc` trails. |
| Camp Timers | View countdowns and estimates; add, edit, restart, clear, and remove timers; use the last kill and configure automatic matching | Manage the PC's sound preferences from mobile. |
| Log Alerts | View active custom countdowns and search recent gameplay alerts, including buff fades and charm breaks | Create, test, or clear desktop rules, and deliver alerts outside the app. |
| Loot Wishlist | Add/remove items, see recorded drops by zone, and read wishlist-drop alerts in the inbox | Look up wiki-listed drop sources and configure wishlist-drop alerts from mobile. |

## Keep on the PC by design

- Select and watch raw game logs, import old logs into PC session history, and manage the game installation.
- Install the in-game map pack and generate color maps from game archives. iOS consumes the generated maps.
- Copy NPC replies into the PC clipboard, host Direct Connect, and manage PC backups and history retention.

## Suggested next builds

1. **Faction Tracker and cross-character inventory search.** Read-only views are a good fit for data the PC already keeps.
2. **Zone Guide and route guidance.** Use the current Live Map zone to show nearby landmarks, quests, and the next exit.
3. **Farming Report, Quest Finder, and vendor search.** Add the larger browsing and planning tools after the play-time screens.

An iOS widget, Live Activities, and background notifications are **mobile enhancements**, not desktop parity gaps. The current app only refreshes live views in the foreground.
