# Outdoor atlas seam review

Compared the north-up PNG exports side by side at the same scale, centered on their reciprocal exits. The IDs below are the exported zone IDs. These corrections are for the atlas only: raw zone images, exits, and route coordinates are unchanged.

## Corrected

- **Road alignment and overlap:** `commons ↔ ecommons`. The East Commonlands branch moves 30 game units north to match the east–west road rather than the recorded marker just south of it.
- **Roads, bridges, and passes with duplicate terrain:** `commons ↔ kithicor`, `ecommons ↔ freportw`, `ecommons ↔ nektulos`, `ecommons ↔ nro`, `nektulos ↔ lavastorm`, `eastkarana ↔ northkarana`, `eastkarana ↔ beholder`, `northkarana ↔ southkarana`, `qey2hh1 ↔ qeytoqrg`, `lakerathe ↔ rathemtn`, `rathemtn ↔ feerrott`, `feerrott ↔ oggok`, `feerrott ↔ innothule`, `innothule ↔ sro`, `everfrost ↔ halas`, `gfaydark ↔ lfaydark`, `gfaydark ↔ butcher`, `lfaydark ↔ steamfont`, `cabeast ↔ cabwest`. Cleared overlapping terrain on the wrong side of each seam within a local window. Kept unique terrain and both original zone layers.

## Reviewed, left as exported

These pairs either already meet at usable exit points or have mismatched or missing artwork near the crossing, with no reliable basis for a small road edit:

- **Antonica:** `kithicor ↔ highpass`, `kithicor ↔ rivervale`, `nro ↔ freporte`, `highpass ↔ eastkarana`, `rivervale ↔ misty`, `northkarana ↔ qey2hh1`, `southkarana ↔ lakerathe`, `qeytoqrg ↔ qeynos2`, `qeytoqrg ↔ qrg`, `lakerathe ↔ arena`, `feerrott ↔ cazicthule`, `innothule ↔ grobb`.
- **Faydwer:** `gfaydark ↔ felwithea`, `lfaydark ↔ mistmoore`, `butcher ↔ cauldron`, `felwithea ↔ felwitheb`, `steamfont ↔ akanon`, `cauldron ↔ unrest`.
- **Odus:** `tox ↔ erudnext`, `tox ↔ paineel`, `tox ↔ kerraridge`.
- **Kunark:** `dreadlands ↔ burningwood`, `dreadlands ↔ frontiermtns`, `dreadlands ↔ firiona`, `burningwood ↔ skyfire`, `frontiermtns ↔ lakeofillomen`, `frontiermtns ↔ overthere`, `fieldofbone ↔ emeraldjungle`, `fieldofbone ↔ swampofnohope`, `emeraldjungle ↔ citymist`, `emeraldjungle ↔ trakanon`.

## Non-anchor crossings

- North and South Qeynos are stitched at the inland crossing: `(4, 147, -2)` in North Qeynos and `(441, -455, -2)` in South Qeynos. The other crossing independently gives nearly the same alignment (4 units horizontally and 1 vertically).
- West Freeport → North Freeport uses the visually matched zigzag passage at `(127, -215, -15)` and `(-490, 404, -15)` respectively. Other North Freeport crossings are not used as atlas anchors.
- Rathe Mountains and its southeast branch are shifted east together to avoid South Karana. Their internal seams stay aligned; the seam back to Lake Rathetear is deferred.
- West Freeport and East Freeport have three crossings in each direction. They don't define a single unambiguous translation, so the atlas doesn't pick one automatically.
- Kunark loop closures disagree with the current placement by roughly 8,847 game units for `burningwood ↔ frontiermtns`, 7,042 for `firiona ↔ lakeofillomen`, 8,252 for `overthere ↔ skyfire`, and 2,925 for `swampofnohope ↔ trakanon`. Moving whole zones to align these exits would break other crossings; local trimming cannot resolve them.
- Boat routes, one-way exits, and zones without compatible overview PNGs aren't used as land seams.
