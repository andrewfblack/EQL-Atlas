# GitHub Pages deployment

The Pages homepage is `web/index.html`. **Load App** opens `app.html` with hosted color maps and no game files required. Installed PWAs start directly at `app.html`.

A browser tab cannot open or import logs. For live logs, session tools, and historical log import, use the portable app or launch the installed web app in its own window. The PWA needs a browser with local picker support (desktop Chrome or Edge recommended); many mobile browsers cannot watch an EverQuest log.

Hosted 2D zone maps and their metadata are requested online with `no-store`. The PWA caches its app shell and any Norrath Atlas tiles it loads while online. Unvisited atlas tiles still need a connection. The Linux and Windows desktop builds bundle the full atlas and OpenSeadragon for offline use.

Open **Map → World map** from the main menu, or click the globe at the top right of a zone map. Click an atlas zone label to open its 2D map.

## Publish

1. Only stage extracted images you have permission to redistribute. Put the approved `*.png` / matching `*.json` pairs in `pages-maps/` at the repository root (subfolders are fine). Commit those files and the app source to your GitHub repository. Do not publish game archives, the game’s map pack, raw logs, or `EQLogTools-data`.
2. In the GitHub repository, go to **Settings → Pages → Build and deployment** and choose **GitHub Actions**.
3. Under **Actions**, run **EQL Map Tools GitHub Pages**. The workflow validates the map pairs and publishes the app, approved PNGs, generated catalogs, line maps, and small WebP thumbnails for the world atlas. It does not publish the source map JSON files separately.
4. Build and attach the portable archives to a GitHub Release in the same repository. The website’s log notice links to that repository’s Releases page.

To prepare a local preview from already extracted maps, install ImageMagick with WebP support. The build uses `convert` by default; set `IMAGEMAGICK=magick` if your installation uses that command instead.

```sh
REQUIRE_PAGES_MAPS=1 node web/build-pages.mjs dist/pages dist/maps/classic-zone-overviews
```

Serve the output directory printed by the command over HTTP on localhost for a preview. The build publishes compressed zone geometry under `maps/lines/` and `maps/exits.json` alongside the image catalog. `web/zone-exits.json` lists directed links by source and destination short name, with `[mapX, mapY, height, optional travel type]` or a list of these tuples for alternate departures. Coordinates are approximate. Oasis of Marr, Warsliks Woods and the Plane of Fear have line maps only. Routes do not require local map files or downloading intermediate zone images.

**Zone routes → World map → Stitched outdoor maps** opens regional mosaics built from the approved overview PNGs. The atlas includes outdoor zones and selected connecting dungeons, starting with Blackburrow between Qeynos Hills and Everfrost Peaks. Unique or explicitly paired two-way land exits anchor seams; unpaired or transport crossings do not. The mosaics are approximate and don't replace individual zone or dungeon floor maps.

The World of Norrath uses one map-coordinate scale for continents and islands. It shows lightweight mosaics when zoomed out and loads original-dimension, lossless WebP zone layers in the visible area as you zoom in. These layers preserve atlas seam edits, and the unmodified PNG exports are still available through individual maps. Ocean distances remain schematic.

The world view displays only exported map imagery on a plain background. The zoom slider offers 26 levels from Fit to approximately 265× without changing region coordinates or seams.

Expand **Adjust overlap order** under a stitched region to change which zone images sit on top. Layer order is saved per region in the browser where storage is available; it does not change the full-size default image.

The outdoor catalog records each zone's original map-coordinate bounds and its displayed atlas pixel rectangle. A future coordinate overlay can map zone-local points between those two rectangles without changing the underlying game coordinates when an atlas image moves.

Run `npm run build:standalone -- dist/line-maps-v6` to refresh `line-maps/` from a generated clean app pack. Only linework and layer metadata are included. All release targets read the same compressed geometry. The in-game POI ZIP is a separate release download.

The v6 index contains 318 departure markers for 256 directed connections. Coordinates were compared with the default and Brewell map labels, rounded to whole game units. The Butcherblock dock is marked on both maps, but the return service to East Freeport is inferred and labeled unconfirmed. A location match does not establish that a service or portal is active on a particular server.
