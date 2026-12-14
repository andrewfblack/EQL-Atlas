# EQL Map Tools — portable edition

The built-in pack contains 107 offline line maps. Select **Map Style → Line Map** for floor controls in supported dungeons. **Settings → Maps** lets you choose another pack. The game folder is optional for map viewing; select it for character logs, inventory and local color map generation.

## Install or update the in-game pack

In **Settings → Game Folder → In-game maps**, choose **Install or update in-game maps…**. Select the game folder containing `maps` and confirm the destination. The app downloads `EQL-InGame-POI.zip` from the project's latest GitHub release, checks its SHA-256 digest and extracts it to `maps/EQL-InGame-POI`. On update, the previous pack is moved to an `EQL-InGame-POI-backup-…` folder in the game directory. The status shows its location.

Select **EQL-InGame-POI** in EverQuest’s map window. Toggle **Visible → 2** for landmarks and NPCs, or **3** for exits.

## Linux AppImage

Put `EQLMapTools-linux-x64.AppImage` in a writable folder, then make it executable and run it:

```sh
chmod +x EQLMapTools-linux-x64.AppImage
./EQLMapTools-linux-x64.AppImage
```

If FUSE is unavailable, use `./EQLMapTools-linux-x64.AppImage --appimage-extract-and-run` or the Linux ZIP. The AppImage copies the example themes to `EQLogTools-data/themes` on its first run. Select that folder in **Settings → Appearance** to use or customize them.

## ZIP (Windows or Linux)

1. Extract the entire ZIP to a writable folder. Don’t launch it from inside the archive.
2. Open **EQLMapTools.exe** on Windows or **EQLMapTools** on Linux (`./EQLMapTools` in a terminal). No installer, browser, or Node.js is needed to run it. Linux requires a desktop and the normal Chromium system libraries and sandbox support.
3. In **Settings**, select your EverQuest Legends game folder. The native file picker may ask you to grant folder access again after restarting the app.
4. For themes, select the included `themes` folder under **Settings → Appearance**.

### Generate local color maps

Go to **Settings → Game Folder → Generate color maps…** and choose your EverQuest Legends installation. The Windows and Linux **x64** packages include LanternExtractor; there is no separate download or .NET installation needed. The Linux x64 AppImage includes `libgdiplus` for texture rendering. The Linux ZIP may need the system `libgdiplus` package. The bundled helper uses LanternExtractor’s existing .NET 6 runtime; use it with your own trusted game installation. Development and ARM64 builds without the bundled helper prompt for a compatible, trusted extractor executable.

With either setting, the generator creates missing 2048-pixel overview PNGs and coordinate JSON files under `EQLogTools-data/generated-maps` and adds them to **Map Style** automatically. It reports unsupported or failed zones. This first version handles matching classic `.s3d` zone archives, not `.eqg` or automatic floor splitting. Game files and extracted assets are not uploaded or bundled in the portable download.

Your settings and any recorded session history stay in `EQLogTools-data` next to the executable or AppImage. The folder kept its old name so existing profiles still work. To update, close the app first and keep that folder next to the new executable or AppImage. To share the app, share the original ZIP or AppImage, **not** your personal `EQLogTools-data` folder.

Session recording is on by default. **Settings → Privacy & Data** lets you turn it off, clear history, or back up your settings. Backups include session history only if you opt in.

There is no hosted service, account, or automatic upload. Wiki features still use the EQL Wiki and need internet access. Clicking a wiki link opens it in your regular browser.

For phone access, open **Settings → Direct Connect**, select your private network, and start the service. Scan its QR code from a phone on the same network and approve the pairing on the PC. The companion is served by this app over unencrypted local HTTP, so use trusted Wi-Fi only and do not forward the port. Stop the service when finished. The phone can review imported color maps, character exports, and saved session summaries, and edit routes and spell checklists while the PC is awake and the app is running.

Open **Quest Journal** on the phone to follow the character log selected on the PC. You can update notes, walkthrough checkboxes and progress, add quests and record turn-ins. Other saved journals are read-only until you select their character log on the PC. Live counts use the same inventory export and loot updates as the desktop tracker.
