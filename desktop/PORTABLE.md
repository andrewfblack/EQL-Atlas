# EQL Map Tools — portable edition

The built-in pack contains 107 offline line maps. Select **Map Style → Line Map** for floor controls in supported dungeons. **Settings → Maps** lets you choose another pack. The game folder is optional for map viewing; select it for character logs, inventory and local color map generation.

## Install or update the in-game pack

In **Settings → Game Folder → In-game maps**, choose **Install or update in-game maps…**. Select the game folder containing `maps` and confirm the destination. The app downloads `EQL-InGame-POI.zip` from the project's latest GitHub release, checks its SHA-256 digest and extracts it to `maps/EQL-InGame-POI`. On update, the previous pack is moved to an `EQL-InGame-POI-backup-…` folder in the game directory. The status shows its location.

Select **EQL-InGame-POI** in EverQuest’s map window. Toggle **Visible → 2** for landmarks and NPCs, or **3** for exits.

## macOS

Use the `arm64` ZIP for Apple Silicon or the `x64` ZIP for Intel. Unzip it and move **EQL Map Tools.app** to Applications. The app includes the offline atlas and line maps. For live logs or character exports, select the folder containing your EverQuest Legends installation in **Settings → Game Folder** (for example, inside a Wine or CrossOver bottle). The app does not install or run the game. If prompted, allow local network access to use Direct Connect.

The app keeps its profile and copied example themes in `~/Library/Application Support/EQL Map Tools/EQLogTools-data`. Local color-map generation is not bundled; it requires a compatible, trusted macOS LanternExtractor executable. You can still browse the bundled and hosted maps without it.

To build locally on a Mac with Node.js 22.12 or newer:

```sh
npm ci --ignore-scripts
npm run package:mac
```

The build uses the current Node.js architecture by default. Pass `-- arm64` or `-- x64` to specify one explicitly. The versioned ZIP goes to `dist/` (or `$EQL_DIST_DIR` when set). The **Build EQL Map Tools desktop packages** workflow under **Actions** builds both macOS architectures alongside the Linux and Windows x64 packages. Download the packages from the workflow run's artifacts.

Local and default workflow builds are ad-hoc signed for testing. Gatekeeper may block downloaded test builds. For distribution, use the workflow artifacts labeled `-notarized`.

### Enable notarized macOS builds

In an active Apple Developer Program account, create a **Developer ID Application** certificate (not Developer ID Installer) and export it with its private key from Keychain Access as a password-protected `.p12`. In App Store Connect, create a **team API key** authorized to submit notarization requests and download its `.p8` file. Save its Key ID and Issuer ID.

In **GitHub → Settings → Environments → macos-notarization**, add these environment secrets. Keep these files and values out of Git and chat.

| Secret | Value |
| --- | --- |
| `APPLE_CERTIFICATE_BASE64` | Base64 of the `.p12` file, for example `base64 < DeveloperID.p12 \| tr -d '\n'` |
| `APPLE_CERTIFICATE_PASSWORD` | Password for the `.p12` |
| `APPLE_NOTARY_KEY` | Contents of the `.p8` file, including the header and footer |
| `APPLE_NOTARY_KEY_ID` | App Store Connect API Key ID |
| `APPLE_NOTARY_ISSUER` | App Store Connect Issuer ID |

Run **Build EQL Map Tools desktop packages** from `main` with **Build only macOS, with Developer ID signing and Apple notarization** enabled. The workflow builds both architectures on macOS runners, submits each to Apple, and verifies the stapled ticket in the final ZIP before uploading it. It does not publish a GitHub Release.

## Linux Flatpak

Install the x86-64 `.flatpak` bundle with `flatpak install --user ./EQLMapTools-linux-x64-0.6.0.flatpak` (adjust the filename for your version). Launch **EQL Map Tools** from the applications menu. The offline atlas and line maps work without granting access to your game folder.

To use live logs, character exports, or generate color maps, grant access to just your EverQuest Legends folder if the file picker cannot access it. Replace the example path with your actual game path, then restart the app and select that folder in **Settings → Game Folder**:

```sh
flatpak override --user --filesystem="/absolute/path/to/EverQuest Legends:ro" io.github.andrewfblack.EQLMapTools
```

Omit `:ro` only if you want to let the app write into the game folder, for example to install in-game maps. The Flatpak keeps a separate profile at `~/.var/app/io.github.andrewfblack.EQLMapTools/config/EQLogTools-data`; it does not change the profile used by the ZIP or AppImage. Use **Settings → Privacy & Data** to transfer a backup if needed.

### Build the Flatpak

On an x86-64 Debian/Ubuntu-based Linux host, install Flatpak, `libgdiplus`, Git, Node.js 22.12 or newer, and a .NET SDK. Set `DOTNET` to the SDK executable if `dotnet` isn't on your `PATH`. With Flathub configured:

```sh
flatpak install --user flathub org.freedesktop.Platform//25.08 org.electronjs.Electron2.BaseApp//25.08
npm ci
npm run package:flatpak
```

The build leaves a versioned `.flatpak` bundle in `dist/` (or `$EQL_DIST_DIR` when set). Install it using the command above from the output directory.

## Linux AppImage

Put `EQLMapTools-linux-x64.AppImage` in a writable folder, then make it executable and run it:

```sh
chmod +x EQLMapTools-linux-x64.AppImage
./EQLMapTools-linux-x64.AppImage
```

If FUSE is unavailable, use `./EQLMapTools-linux-x64.AppImage --appimage-extract-and-run` or the Linux ZIP. The AppImage copies the example themes to `EQLogTools-data/themes` on its first run. Select that folder in **Settings → Appearance** to use or customize them.

When you first open a downloaded AppImage version, choose **Move and add to menu**
or **Keep portable**. A confirmed move removes the downloaded file only after
the installed copy and launcher are ready. In **Help**, choose **Install AppImage to app menu** to copy the file to
`~/Applications/EQLMapTools.AppImage` and add a launcher and icon for your Linux
user. Close the original window before relaunching from the menu. The original
profile stays where it is; keep the `EQLogTools-data` folder even if you move
the downloaded AppImage. To update, open a newer AppImage and choose **Move and
replace**, or use the action in Help to keep an extra copy of the download.

## ZIP (Windows or Linux)

1. Extract the entire ZIP to a writable folder. Don’t launch it from inside the archive.
2. Open **EQLMapTools.exe** on Windows or **EQLMapTools** on Linux (`./EQLMapTools` in a terminal). No installer, browser, or Node.js is needed to run it. Linux requires a desktop and the normal Chromium system libraries and sandbox support.
3. In **Settings**, select your EverQuest Legends game folder. The native file picker may ask you to grant folder access again after restarting the app.
4. For themes, select the included `themes` folder under **Settings → Appearance**.

### Generate local color maps

Go to **Settings → Game Folder → Generate color maps…** and choose your EverQuest Legends installation. The Windows and Linux **x64** packages include LanternExtractor; there is no separate download or .NET installation needed. The Linux x64 AppImage includes `libgdiplus` for texture rendering. The Linux ZIP may need the system `libgdiplus` package. The bundled helper uses LanternExtractor’s existing .NET 6 runtime; use it with your own trusted game installation. Development and ARM64 builds without the bundled helper prompt for a compatible, trusted extractor executable.

The generator creates missing 2048-pixel overview PNGs and coordinate JSON files under `EQLogTools-data/generated-maps` and adds them to **Map Style** automatically. It reports unsupported or failed zones. This first version handles matching classic `.s3d` zone archives, not `.eqg` or automatic floor splitting. Game files and extracted assets are not uploaded or bundled in the portable download.

For the ZIP and AppImage, your settings and any recorded session history stay in `EQLogTools-data` next to the executable or AppImage. The folder kept its old name so existing profiles still work. To update, close the app first and keep that folder next to the new executable or AppImage. To share the app, share the original installation bundle, **not** your personal `EQLogTools-data` folder.

Session recording is on by default. **Settings → Privacy & Data** lets you turn it off, clear history, or back up your settings. Backups include session history only if you opt in.

There is no hosted service, account, or automatic upload. Wiki features still use the EQL Wiki and need internet access. Clicking a wiki link opens it in your regular browser.

For phone access, open **Settings → Direct Connect**, select your private network, and start the service. Scan its QR code from a phone on the same network and approve the pairing on the PC. The companion is served by this app over unencrypted local HTTP, so use trusted Wi-Fi only and do not forward the port. Stop the service when finished. Paired devices stay paired until you revoke them under **Direct Connect** on the PC — they do not expire, and they survive a restart of the app. The phone can review imported color maps, character exports, and saved session summaries, and edit routes and spell checklists while the PC is awake and the app is running.

Open **Quest Journal** on the phone to follow the character log selected on the PC. You can update notes, walkthrough checkboxes and progress, add quests and record turn-ins. Other saved journals are read-only until you select their character log on the PC. Live counts use the same inventory export and loot updates as the desktop tracker.
