# GitHub Pages deployment

The Pages version opens hosted color maps without asking for game files. A browser tab cannot open or import logs. For live logs, session tools, and historical log import, use the portable app or launch the installed web app in its own window. The PWA needs a browser with local picker support (desktop Chrome or Edge recommended); many mobile browsers cannot watch an EverQuest log.

Hosted map images and metadata are requested online with `no-store` and never copied to the app’s database or service-worker cache. Only the app shell can work offline. A displayed map still exists temporarily in browser memory, and anyone who can view public Pages assets can save a copy. The app does not control browser, CDN, or GitHub retention.

## Publish

1. Only stage extracted images you have permission to redistribute. Put the approved `*.png` / matching `*.json` pairs in `pages-maps/` at the repository root (subfolders are fine). Commit those files and the app source to your GitHub repository. Do not publish game archives, the game’s map pack, raw logs, or `EQLogTools-data`.
2. In the GitHub repository, go to **Settings → Pages → Build and deployment** and choose **GitHub Actions**.
3. Under **Actions**, run **EQL Map Tools GitHub Pages**. The workflow validates the map pairs and publishes only the app shell, generated catalog, and approved PNGs. It does not publish the source map JSON files separately.
4. Build and attach the portable archives to a GitHub Release in the same repository. The website’s log notice links to that repository’s Releases page.

To prepare a local preview from already extracted maps:

```sh
REQUIRE_PAGES_MAPS=1 node web/build-pages.mjs dist/pages dist/maps/classic-zone-overviews
```

Serve the output directory printed by the command over HTTP on localhost for a preview. The build publishes `maps/exits.json` alongside the image catalog. `web/zone-exits.json` lists directed links by source and destination short name, with `[mapX, mapY, height, optional travel type]` for each departure. Coordinates are approximate. Oasis of Marr, Warsliks Woods and the Plane of Fear have exit-only views. Routes do not require local line maps or downloading intermediate zone images.
