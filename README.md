# EQL Map Tools

[Launch the web app](https://andrewfblack.github.io/EQL-Map-Tools/) · [Download apps and maps](https://github.com/andrewfblack/EQL-Map-Tools/releases/latest)

The released apps include **107 line maps**, with 179 floor layers in 32 dungeons and 318 zone exit markers. Choose **Map Style → Line Map**. NPCs, merchants, quests and landmarks are separate interactive overlays. The web app downloads linework per zone; the standalone HTML and portable apps include it offline. To use a different map folder, go to **Settings → Maps**.

**Playing inside EverQuest Legends?** In the portable app, choose **Settings → Game Folder → Install or update in-game maps…** to download the latest verified pack from GitHub. You can also extract `EQL-InGame-POI.zip` into the game's `maps` folder manually. Select `EQL-InGame-POI` in the game. Use **Visible → 2** to toggle the 2,812 additional markers. Location references include Brewell's maps and the EQL Wiki. Some locations can differ by server.

Open the release's `EQLogTools.html` in Chrome or Edge to use the EverQuest Legends map viewer and watch a character log. To build it from source, run `npm run build:standalone` and open `dist/EQLogTools.html`. The root HTML is the template and can also open a local map folder directly.

For a public color-map viewer, see [GitHub Pages deployment](web/README.md). The website redirects log tools to the portable app or installed PWA. The PWA loads hosted maps online without keeping offline copies.

Settings are grouped in a left sidebar: **Game Folder**, **Maps**, **Character Logs**, **Direct Connect**, **Appearance**, and **Privacy & Data**.

Wiki lookups are cached locally for 30 days from download. **Settings → Privacy & Data → EQL Wiki cache** lets you clear cached data without touching game files or session history. The desktop edition also caches wiki images; the standalone HTML leaves those images to the browser’s cache. Links opened in your regular browser are separate.

### Windows installer

Run `EQLMapTools-Setup-0.3.0-x64.exe` to install for your Windows account. Use the **EQL Map Tools** shortcut on the desktop or in Start. Close the app before updating. Windows Settings → Apps → Installed apps can remove it. The installer keeps the profile in `%LOCALAPPDATA%\Programs\EQLMapTools\EQLogTools-data` during upgrades and uninstall.

To build, install the portable build prerequisites below and NSIS 3, then run `npm run package:windows`. Set `MAKENSIS` to the compiler path if it is not on `PATH`.

### Portable desktop edition

On Linux, make **EQLMapTools-linux-x64.AppImage** executable and run it, or extract the Linux ZIP and run **EQLMapTools**. On Windows, extract the ZIP and run **EQLMapTools.exe**. The app runs in its own window without an installer or an external browser. See the [portable guide](desktop/PORTABLE.md) for file access and data storage. The standalone HTML still works separately.

To build x64 ZIPs from source, install Node.js 22.12 or later, Git, and the .NET SDK (or set `DOTNET` to its executable path). Run `npm ci`, then `npm run package:portable -- linux x64` or `npm run package:portable -- win32 x64`. The builds appear under `dist/` and include a self-contained LanternExtractor built from pinned source, but no local profile or game data. Run `npm start` to open the development version.

### Generate text line maps from local models

After `npm ci`, run `node desktop/generate-line-maps.mjs dist/line-maps /path/to/generated-maps/models` from the project root. Use the models saved by **Keep 3D models (.glb)**. The converter accepts one or more model folders or GLB files and refuses to replace existing text maps. Choose a new output folder for each run.

For full building coverage, use LanternExtractor with `ModelExportFormat = 2`, `ExportGltfInGlbFormat = true` and `ExportZoneWithObjects = true` in its `settings.txt`. Keep each zone's matching `_obj.s3d` in the game folder. Pass the resulting `Exports` directory to the converter. The portable color-map exporter saves base geometry only, so its models omit separately placed structures such as the inns in East Commonlands.

In **Settings → Maps → Override Maps Folder**, select the output folder, then choose **Map Style → Line Map**. Each zone file contains elevation-aware `L` segments for floors, ledges and wall bases, plus `P` markers for known exits between included zones. Large outdoor areas include terrain contours at 50-unit elevation intervals. Road and water outlines depend on recognizable material names. Use the height filter where floors overlap. Outlines are approximate and do not guarantee walkability.

The converter removes duplicate segments and simplifies continuous runs between junctions, corners, color changes and elevation changes. The maximum horizontal deviation is 0.4 game units for outlines and 3 units for terrain contours. Height error is limited to 0.2 units.

For supported dungeons, the converter estimates floors from concentrations of level ledges. Kurn's Tower uses its existing color-map elevations. Keep `zone.txt` and all numbered `zone_N.txt` layers together in the same folder. **Map Style → Line Map → Dungeon floor** defaults to all levels until a matching `/loc` arrives. Choose a specific floor (numbered bottom to top), **All floors**, or **Custom height filter** to override automatic selection. Ramps are split at the boundaries. These are elevation bands; irregular caves can span more than one band.

**Map Style → Line Map** shows a legend for features identified in the current zone: gold roads, blue water, pink stairs and green buildings. These colors are stored in the text map's line records. The converter uses material and placed-object names, so features without recognizable names can retain their ordinary outline color.

### In-game map layers

Run `node desktop/export-game-maps.mjs dist/line-maps-v5 dist/EQLMapTools` with a generated pack and a new output folder. Copy the resulting `EQLMapTools` folder into the game's `maps` directory. Select **EQLMapTools** in the in-game map window. Under **Layers → Visible**, toggle **Base** (geometry, buildings and stairs), **1** (roads and water), **2** (terrain contours), or **3** (exit labels). **Active** selects the layer for editing. Some zones have no features on a particular layer. The export combines dungeon floors and preserves elevation coordinates for the game's height filter.

### Two map editions

Use the generated `line-maps` folder directly with EQL Map Tools. NPCs, vendors, quests and landmarks are interactive overlays in the web and portable apps.

For a local in-game edition with labels, run `node desktop/export-game-maps.mjs dist/line-maps-v6 dist/EQL-InGame-POI --landmarks /path/to/maps/Brewell`. Optionally append a local overlay JSON file keyed by zone short name, each value an array of `{type,label,x,y,z}` markers in map coordinates. Unknown heights require a unique matching local position. Labels are inferred from local map names and colors; check them against the current game version.

Copy `EQL-InGame-POI` under the game's `maps` folder. Select it in the game and use **Layers → Visible**: **Base** for structures and stairs, **1** for roads, water and terrain, **2** for NPCs, vendors, quest starters, named enemies and landmarks, **3** for exits. Keep the folder name so EQL Map Tools can skip the static landmark layer when scanning your game folder.

### Direct Connect on your phone

In the desktop app, open **Settings → Direct Connect**, select the network address reachable from your phone, and choose **Start Direct Connect**. Connect your phone to the same home network, scan the QR code (or enter the displayed URL), tap **Pair device**, and approve the request on the PC. The PC must stay awake with EQL Map Tools open. Neither a cloud account nor a phone app is required.

- **Maps** loads just the selected color image from the maps already imported on the PC.
- **Gear & spells** reads fresh inventory, known-spell and missing-spell exports from the selected game folder. Add spells from a missing-spells export to the character’s desktop shopping list, then check them off from either device.
- **Routes** plans from the desktop’s loaded map pack. Find saved phone routes in **Settings → Direct Connect → Saved mobile routes**, open one, then choose **Start guidance**.
- **Sessions** shows up to 100 saved session summaries. Raw logs and session event text are not shared.

Direct Connect is off by default and uses **unencrypted HTTP on your local network**. Only use it on trusted Wi-Fi; do not forward the port on your router. If prompted by your firewall, allow access on private networks only. You can revoke a device or stop Direct Connect on the PC. Pairings expire after 12 hours or when Direct Connect stops. If the phone can’t reach the PC, check that both devices are on the same subnet; guest Wi-Fi may prevent devices from talking to each other.

On a Debian or Ubuntu x64 build host, install `libgdiplus` and [appimagetool](https://github.com/AppImage/appimagetool/releases) (or set `APPIMAGETOOL` to its executable path), then run `npm run package:portable -- linux x64 appimage`. The build copies libgdiplus, its JPEG and GIF libraries and their notices into the AppImage for LanternExtractor.

Under **Settings → Appearance**, select the [themes](themes/) folder next to the HTML file and choose **Moonlit**. Each custom theme has a `theme.json` and can include images in its own `assets/` folder. See the [theme guide](themes/README.md) for supported options.

Select your character log in **Settings** and make sure logging is enabled in-game (`/log on`). Session recording is on by default and can be turned off in **Settings → Privacy & Data**. With recording on, **Sessions → Overview** shows estimated time by zone, and **Sessions → Event log → /loc history** shows new location readings. Live maps, routes, and camp timers work without saving history.

Use **Sessions → Import old log** to rebuild past sessions from an `eqlog_Character_Server.txt` file. Choose an optional inclusive date range, preview the recognized events, and click **Save import**. Existing events for that character are skipped, and imported sessions appear under **Past sessions**. Import stays local, works with live recording off, and does not trigger camp timers or change the live map. Each file can be up to 64 MiB; use a shorter date range if the preview reports too many events.

In **Sessions → Event log**, select a session and choose **Export CSV**. The download includes every saved event in the selected category (or all categories), not just the newest events on screen. Timestamps are in UTC.

The map HUD combines the character name and primary level with session stats. Use the gear icon to choose which stats appear: **Player DPS**, **Pet DPS**, **Total DPS**, **Kills**, and **Coin Looted**. DPS covers the last 30 seconds. Set active classes under **Character**, or the tool can recognize pet casts if no profile is set. When a supported summon or charm starts, click the map prompt and enter the pet’s exact logged name. You can also use **Character → Track pet names** for a pet you already have or a spell the app doesn’t recognize. Track up to three pets, one per class and no more than one charmed pet. A confirmed replacement, a logged death, or a recognized charm expiration clears the old name. Session events, the Pets breakdown, and CSV exports distinguish named pets. Old-log imports don’t prompt for pet names or recalculate existing sessions.

Open **Sessions → Farming Report** to compare personal kills, items looted, and looted coin by zone. Personal kills include kills attributed to your pets, but not other players or their pets. Choose a character and date range, narrow to a zone, or search for a recorded drop. Rates use estimated active time in the zone; the report doesn’t infer camp-specific times or official drop rates.

Open **EQL Map Tools → Character → Faction Tracker** and select a character. The latest matching `/outputfile faction` export in your selected game folder appears at the top with numeric standing, estimated reaction, and points to max. The [EQL Wiki reaction ranges](https://eqlwiki.com/Faction) are approximate; an NPC’s actual `/con` can differ. If there are multiple exports, choose the class file you want. The recorded gains, losses, and net changes appear below. Click **Refresh standings and changes** after exporting again in game. The snapshot is read locally and does not change your recorded history.

Open **EQL Map Tools → Character → Loot Wishlist** to track item names across characters. The wishlist shows quantities looted by zone from saved sessions, offers an optional on-screen alert for matching live loot, and lets you look up EQL Wiki drop sources on demand. The wishlist and alert preference are included in local backups.

Open **EQL Map Tools → Sessions → Log Alerts** to enable **Buff wore off** for selected spells on yourself, your pets, or both, or **Charm ended** for a tracked charmed pet. Custom alerts match a case-insensitive phrase and show a message, play a sound, or start a countdown. **Test phrase against my log** previews matches from the last 1 MiB of your current log without firing alerts. Turn on **Play alert sounds** to hear alerts; open the panel after restarting if the browser requires you to re-enable audio. Alert settings are local and included in backups. Alerts only run for recent live log messages, not historical imports.

**Privacy & Data** also lets you clear saved sessions or download a local JSON backup of pins, timers, profiles, shopping lists, and preferences. Session history is excluded unless you check **Include session history in backup**. Restoring a backup with history replaces the saved history; a settings-only backup leaves it alone. Game files, folder permissions, and theme images are not included. The recording preference is not restored from backups.

In **Sessions → Past sessions**, choose a character and select a saved session to reopen its overview and event log. You don’t need to be watching a character log to browse saved sessions.

The live map shows up to 10 previous `/loc` positions as small white dots, separate from your current position marker. Open **Map Layers** above the bottom-right Map Style icon to toggle **Breadcrumbs**, **Last Location**, or any other marker type. Use **Select all** to turn all layers on or off at once. Saved session trails still display up to 1,000 points via **Show trail on map**.

The blue position marker points in the direction of travel between the last two `/loc` readings in the same zone. It stays a circle if there isn’t enough horizontal movement. `/loc` doesn’t record which way you’re facing.

**Settings → Maps → Keep my position in view** is on by default. If a new `/loc` puts your marker off-screen or near the edge, the map pans back to it without changing zoom. You can pan manually between readings, or turn the option off to browse without auto-panning.

Under **Height filter**, enable **Follow my height** to center the map’s visible Z band on your latest `/loc`. Use **±** to narrow or widen the band. Until the viewer has a location in the displayed zone, it shows all heights.

To use a color map, open **Settings → Maps → Import Color Maps…** and select each PNG and its same-named coordinate JSON together. For the local Lower Guk exports, select all four files in `dist/maps/lower-guk/`. Open Lower Guk in your existing map pack, then choose **Overview** from the bottom-right layers icon. Use **−** to see the lower levels or **Line Map** to return to linework. Color maps are not bundled with the app or included in backups.

Choose **Auto Elevation** or **Overview** once to use that style across zones. Both show the overview immediately, or the entrance or widest-range image if there is no overview. Auto Elevation switches floors when a matching `/loc` arrives; if more than one image covers that elevation, the narrower range wins. Use the **+**, **reset**, and **−** icons under Overview to step through elevations or return to the default view. Manual steps reset on zone change. See **Help → Map styles and elevations** for details.

Open **Zone Guide → Zone mobs & loot** to search the current map’s documented NPCs, including common mobs. Select an entry for its level, known drops, and any listed locations. **Map Layers → Named mobs / loot** is optional. Coverage depends on the EQL Wiki; these aren’t live spawns.

Open **EQL Map Tools → Map → Zone routes**, choose a start zone and destination, and select **Find route**. The web app loads an exit index for all hosted zones, so you can plan a route before opening any intermediate maps. The route uses the fewest marked exits. Choose **Show exit on map** for any step to center that exit. Some zones have no marked departures. Routes don’t give directions inside zones or verify travel requirements.

Check **Avoid boats, portals and translocators** before finding a route to skip marked transport links. When multiple crossings lead to the same zone, use **Choose exit** on a step to select the coordinates for **Show exit on map** and guidance.

Select **Start guidance** to highlight the next exit. With a character log open, the guide advances on logged zone changes, shows straight-line distance from your last `/loc`, and offers **Reroute** if you enter a different mapped zone. Enable **Follow my character’s zone** in Settings to switch maps automatically.

Open **EQL Map Tools → Sessions → Camp Timers** and enter a mob name and respawn time. With a character log and zone selected, an auto timer restarts on an exact name match from your own or your pet’s logged kills. **Use last kill** fills the name; a matching recent kill can start the countdown from its recorded time. Turn off kill detection for a manual countdown. Timers are saved in the browser and show estimates, not live spawns.

Use **Edit** to change a saved timer, or **Set camp timer** in a mob’s Zone Guide details to fill in its name. Enable **Play sound when due** for an optional alert while EQL Map Tools is open. After reloading the page, open Camp timers or use **Test sound** to let the browser play audio again.

In **Inventory & Bank → Search all characters**, search by item name, exact item ID, or slot across the local inventory exports in your selected game folder. Results show the character, slot, quantity, and export timestamp. Select a result to open the item in that character’s inventory. Run `/outputfile inventory` in game on each character, then click **Refresh exports** to see updated snapshots. Shared-bank items may appear in multiple exports.

In **Inventory & Bank**, open an unequipped gear item and expand **Compare with equipped**. Choose a slot to see stat differences, effects, and equip requirements. For a two-handed swap, the comparison shows the offhand you’d lose and includes its known additive stats. Item details and comparisons use EQL Wiki stats and the exported `+N` tier to estimate core stats, resists, weapon damage, and listed accuracy at the start of that tier. Mid-tier progress and other augments are not included.

Exported Focus, Click, Worn, and Proc Exaltations are shown on their gear, including effects on the offhand in two-handed comparisons. The export identifies the source item, while the EQL Wiki supplies the effect when available. These effects aren’t converted to numeric bonuses or scored for stacking.

The `reports/` directory contains the original and reviewed lists of unlinked map exits. Numbered snapshots and the `backups/` directory are kept locally and are not tracked by Git.
