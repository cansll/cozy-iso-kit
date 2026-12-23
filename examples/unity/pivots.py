#!/usr/bin/env python3
"""Pivots of the free set for engines that want a normalized pivot, not pixels.

Write path/to/free_set/pivots.json, from the root folder of this repository:
    python3 examples/unity/pivots.py path/to/free_set
"""
import json
import sys
from pathlib import Path


# region: from-top
def pivot_from_top(view):
    """Normalized x and y, y down: PixiJS anchor, Phaser origin."""
    return view["anchor_x"] / view["w"], view["anchor_y"] / view["h"]
# endregion


# region: from-bottom
def pivot_from_bottom(view):
    """The same point with y up: Unity."""
    x, y = pivot_from_top(view)
    return x, 1 - y
# endregion


# region: feet
def footprint_middle(view):
    """The pixel in the middle of the footprint, for pieces that turn on the spot."""
    left, right = view["footprint_cm"]
    return (view["anchor_x"] - (left - right) / 100 * 40 / 2,
            view["anchor_y"] - (left + right) / 100 * 20 / 2)
# endregion


def main():
    if len(sys.argv) != 2:
        sys.exit("one argument: the folder of the unpacked free set")
    free_set = Path(sys.argv[1])
    pack = json.loads((free_set / "pack.json").read_text(encoding="utf-8"))
    sprites = []
    for item in pack["objects"]:
        for view in item["views"].values():
            x, y = pivot_from_bottom(view)
            sprites.append({"name": Path(view["file"]).stem, "x": round(x, 6), "y": round(y, 6)})
    out = free_set / "pivots.json"
    out.write_text(json.dumps({"sprites": sprites}, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {len(sprites)} pivots to {out}")


if __name__ == "__main__":
    main()
