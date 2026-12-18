# EQL Map Tools

Maps, quest tracking, and character tools for **EverQuest Legends**.

[Open the web app](https://andrewfblack.github.io/EQL-Map-Tools/) · [Download the desktop app](https://github.com/andrewfblack/EQL-Map-Tools/releases/latest)

## Web

Open the app in a browser to explore zones and plan trips without installing anything or selecting a game folder.

- Browse 107 line maps, dungeon floors, and hosted color maps.
- Plan routes between zones using marked exits.
- Find NPCs, merchants, landmarks, loot, and quest starters in the Zone Guide.
- Search the Quest Finder by reward, class, level, or equipment slot.

## PWA (installed web app)

Install the web app from desktop Chrome or Edge and launch it in its own window to add live character tracking. Hosted maps still require an internet connection.

The PWA and desktop editions include the Web features plus the tracking tools below.

### Live character logs

Enable `/log on` in EverQuest Legends to track:

- **Movement:** Zone changes, time spent in each zone, and a map trail of your `/loc` updates.
- **Combat:** Player, pet, and combined DPS, kills, healing, XP messages, and level changes.
- **Loot and money:** Items and quantities looted, wishlist drops, coins collected, vendor purchases, and sales.
- **Factions:** Recorded gains and losses by faction, with totals for each character.
- **Quests:** NPC dialogue, suggested replies, item progress, and possible turn-ins for you to confirm in the Quest Journal.
- **Timers and alerts:** Respawn estimates after kills, fading buffs, broken charms, and custom log phrases.

Review recorded sessions or import older logs to explore past activity.

### Character exports

Use these in-game commands to capture a snapshot. Run them again to refresh it.

| Command | What you can see |
| --- | --- |
| `/outputfile inventory` | Equipped gear, bags, bank, and shared bank. Search across characters, check quest supplies, and compare rewards with worn gear. |
| `/outputfile faction` | Faction standings and estimated NPC reactions alongside the changes recorded in your logs. |
| `/outputfile spellbook` | Known spells and combat abilities, with links to spell details. |
| `/outputfile missingspells` | Spells and abilities you can learn. Find vendors and build a shopping checklist. |

## Portable / Install

Use the **Windows installer**, the **Linux x86-64 Flatpak**, or the portable app for **Windows or Linux**. The desktop editions include the PWA features, plus:

- Browse bundled line maps offline and generate color maps directly from the app.
- Install or update the in-game map pack directly from the app.
- Automatically copy a single NPC reply to your clipboard after a hail.
- Pair your phone through **Direct Connect** to view maps and sessions, edit your quest journal, plan routes, and update spell checklists.

### macOS

Native test builds target **Apple Silicon** (`arm64`) and **Intel** (`x64`). They include the offline atlas and line maps. See the [desktop guide](desktop/PORTABLE.md#macos) to build the app locally or through GitHub Actions. These builds are not notarized, and the color-map extractor is not bundled on macOS.

### Linux Flatpak

Install the `.flatpak` bundle from a release that provides one, or build it locally. For version 0.5.2:

```sh
flatpak install --user ./EQLMapTools-linux-x64-0.5.2.flatpak
flatpak run io.github.andrewfblack.EQLMapTools
```

See the [desktop guide](desktop/PORTABLE.md#linux-flatpak) for game folder access and build instructions. This is a standalone bundle, not a Flathub listing.
