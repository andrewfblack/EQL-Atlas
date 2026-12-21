#!/usr/bin/env python3
"""Build the offline NPC snapshot from the released EQL In-Game POI pack."""
import argparse
import json
import math
import re
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent
ROLES = {"NPC", "Named", "Vendor", "Trainer"}


def snapshot(archive):
    zones = {}
    with zipfile.ZipFile(archive) as pack:
        for entry in sorted(pack.namelist()):
            zone = re.fullmatch(r"EQL-InGame-POI/([a-z][a-z0-9]*)_2\.txt", entry)
            if not zone:
                continue
            rows = []
            seen = set()
            for line in pack.read(entry).decode("utf-8-sig").splitlines():
                if not line.startswith("P "):
                    continue
                fields = line[2:].split(",", 7)
                if len(fields) != 8:
                    continue
                label = re.fullmatch(r"\s*\[([^\]]+)\]\s*(.+)", fields[-1])
                if not label or label[1].split("+", 1)[0] not in ROLES:
                    continue
                name = label[2].replace("_", " ").strip()
                if not name:
                    continue
                try:
                    x, y, z = map(float, fields[:3])
                except ValueError:
                    continue
                if not all(map(math.isfinite, (x, y, z))):
                    continue
                key = (name.casefold(), x, y, z)
                if key not in seen:
                    seen.add(key)
                    rows.append({"name": name, "detail": label[1].replace("+", " · "), "kind": "NPC",
                                 "x": x, "y": y, "z": z})
            if rows:
                zones[zone[1]] = rows
    if not zones:
        raise ValueError("No NPC locations found in the In-Game POI pack")
    return zones


def render(zones):
    # One pin per line keeps changes to the checked-in snapshot reviewable.
    blocks = []
    for zone, places in sorted(zones.items()):
        rows = ",\n".join("    " + json.dumps(place, ensure_ascii=False, separators=(",", ":")) for place in places)
        blocks.append(f'  "{zone}": [\n{rows}\n  ]')
    return "{\n" + ",\n".join(blocks) + "\n}\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="EQL-InGame-POI.zip release asset")
    parser.add_argument("--output", type=Path, default=ROOT / "zone-npcs.json")
    args = parser.parse_args()
    args.output.write_text(render(snapshot(args.archive)), encoding="utf-8")
