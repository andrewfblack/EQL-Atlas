# EQL Atlas

Maps, quest tracking, and character tools for **EverQuest Legends**.

[Open EQL Atlas](https://andrewfblack.github.io/EQL-Atlas/) · [Legacy desktop releases](https://github.com/andrewfblack/EQL-Atlas/releases) · [Roadmap](ROADMAP.md)

The public site opens the interactive Norrath atlas, with route planning and hosted zone maps. Log tools and desktop downloads are not part of the website. The documentation below also covers the older EQL Map Tools app.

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
- **Chat:** Search the watched character's messages by channel, player, or text. Use **Chat → Alerts & Read Aloud** to pick notification sounds and enable speech for private tells, party chat, guild chat, name mentions, or custom keywords. To hear incoming tells, turn on **Read aloud** under **Private messages** and use **Test voice** to check your local voice.

Review recorded sessions or import older logs to explore past activity.

### Contribute loot observations to EQL Wiki

In **Session Dashboard → Event log**, select **Loot** and choose **Check EQL Wiki**
on a recorded item. The tool checks whether the item page is missing or its
**Drops From** section has no content. If it finds a gap, review and copy the
draft, then open the item's wiki discussion editor and submit it there under
your own account. A lookup sends the item title, not your log. The draft may
include the logged zone and quantity but does not infer which NPC dropped the item.

### Copy an in-game waypoint

Select a point on a zone map or choose an exit in a route and click **Copy /waypoint**.
Paste the command into EverQuest Legends chat while in the indicated zone. Use a
user pin for an arbitrary spot. The tool copies the command but never sends it to the game.

Chat history starts with the most recent part of the selected log. **Load older chat** expands the searchable history up to 4,000 messages. Older messages never trigger alerts. The app doesn't save a separate chat archive or send messages to a speech service; read-aloud requires a local voice provided by your device.

**Chat → Tells** groups incoming and outgoing private messages by player. New incoming tells earn unread badges even if notifications are off; opening a conversation clears its badge. Unread counts reset when you reopen or change the watched log. Use **Open conversation** on a tell notification to jump to that thread, or **Copy reply command** to paste a `/tell` into the game and finish your message yourself.

Choose **Bookmark** on a message to save it to **Chat → Bookmarks**. Up to 100 saved messages per character stay in this app's local storage across restarts; they aren't shared or included in backups. **Show context** opens nearby messages from the same channel or tell thread without changing your search. Context comes from loaded log history, not from the bookmark itself, so use **Load older chat** if needed.

The **Norrath-inspired** sound choices include Freeport Harbor Bell, Kelethin Lute, Rivervale Flute, Felwithe Spell Chime, and Kaladim Forge. These are original cues generated in the app, not audio from the game. Preview them with **Test sound**.

Use **Chat mode** to switch between **Normal** (your saved rules), **Camp** (pause the guild rule, but keep name and keyword alerts), **Raid** (read incoming tells aloud and make other matching alerts silent), and **AFK** (mute chat alerts and automatic speech). Leaving AFK opens **While you were away** if any tells or name mentions arrived. The recap keeps up to 200 messages from the current watched log until cleared; it isn't saved, and switching modes doesn't change your saved rules or gameplay alerts.

Under **Chat → Alerts & Read Aloud**, keyword rules can watch a single channel (including a named custom channel), require a second phrase, and wait between alerts. For example, choose **Auction**, enter `WTS` and `Flowing Black Silk Sash`, and set a 60-second cooldown. Both phrases must appear in the same message, in either order. The cooldown applies only to that rule; matching messages still appear in chat history.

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

Native builds target **Apple Silicon** (`arm64`) and **Intel** (`x64`). They include the offline atlas and line maps, but not the color-map extractor. See the [desktop guide](desktop/PORTABLE.md#macos) for local test builds and notarized GitHub Actions builds.

### Linux Flatpak

Install the `.flatpak` bundle from a release that provides one, or build it locally. For example, with version 0.6.2:

```sh
flatpak install --user ./EQLMapTools-linux-x64-0.6.2.flatpak
flatpak run io.github.andrewfblack.EQLMapTools
```

See the [desktop guide](desktop/PORTABLE.md#linux-flatpak) for game folder access and build instructions. This is a standalone bundle, not a Flathub listing.
