#!/usr/bin/env python3
"""Make Tiled files for the free set: tilesets that carry the anchors, and the example living room.

    python3 examples/tiled/make_tiled.py path/to/free_set

The folder is the unpacked free set (pack.json and sprites/). Writes into path/to/free_set/tiled/:
  furniture.tsx       image collection, one tile per sprite, with the anchor and footprint as properties
  kit_<x>_<y>.tsx     walls and floors, one image collection per drawing offset, for tile layers
  living_room.tmx     the room of examples/living_room.json: tile layers for floor and walls, objects for the rest
Standard library only.
"""
import json
import sys
from pathlib import Path
from xml.sax.saxutils import quoteattr

HERE = Path(__file__).resolve().parent
ORIGIN = 3                      # empty tiles behind the room, so that the back walls stand inside the map

# region: offsets
TILE_W, TILE_H = 80, 40


# view: the entry of a sprite in pack.json, with w, h, anchor_x and anchor_y
def tile_layer_offset(view):
    """Tile layers: drawing offset that puts the anchor on the cell's bottom corner."""
    return TILE_W // 2 - view["anchor_x"], view["h"] - view["anchor_y"]


def object_position(view, u, v):
    """Object layers: position of a sprite whose anchor is at floor point (u, v)."""
    # dx, dy: from the anchor to the bottom centre of the image
    dx = view["w"] / 2 - view["anchor_x"]
    dy = view["h"] - view["anchor_y"]
    return TILE_H * u + dx / 2 + dy, TILE_H * v - dx / 2 + dy
# endregion


def near_corner(view, u, v):
    left, right = view["footprint_cm"]
    return u + left / 100, v + right / 100


def tileset(name, views, offset=None, alignment=None):
    """Text of an image collection tileset."""
    w, h = max(x["w"] for x in views.values()), max(x["h"] for x in views.values())
    align = f' objectalignment="{alignment}"' if alignment else ""
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           f'<tileset version="1.8" name={quoteattr(name)} tilewidth="{w}" tileheight="{h}"'
           f' tilecount="{len(views)}" columns="0"{align}>']
    if offset:
        out.append(f' <tileoffset x="{offset[0]}" y="{offset[1]}"/>')
    out.append(' <grid orientation="isometric" width="80" height="40"/>')
    for i, (key, x) in enumerate(views.items()):
        left, right = x["footprint_cm"]
        out += [f' <tile id="{i}">', "  <properties>"]
        for prop, value in (("anchor_x", x["anchor_x"]), ("anchor_y", x["anchor_y"]),
                            ("footprint_left_cm", left), ("footprint_right_cm", right)):
            out.append(f'   <property name="{prop}" type="int" value="{value}"/>')
        out += [f'   <property name="sprite" value={quoteattr(key)}/>', "  </properties>",
                f'  <image width="{x["w"]}" height="{x["h"]}" source={quoteattr("../" + x["file"])}/>', " </tile>"]
    return "\n".join(out + ["</tileset>", ""])


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    root = Path(sys.argv[1])
    pack = json.loads((root / "pack.json").read_text(encoding="utf-8"))
    room = json.loads((HERE.parent / "living_room.json").read_text(encoding="utf-8"))
    out = root / "tiled"
    out.mkdir(exist_ok=True)

    furniture, kit = {}, {}
    for o in pack["objects"]:
        for f, view in o["views"].items():
            key = f"{o['id']}_{f}"
            if o["category"] == "room_kit":
                kit.setdefault(tile_layer_offset(view), {})[key] = view
            else:
                furniture[key] = view

    gid, first, refs = {}, 1, []
    sets = [("furniture", furniture, None, "bottom")]
    sets += [(f"kit_{x}_{y}", views, (x, y), None) for (x, y), views in sorted(kit.items())]
    views_by_key = {}
    for name, views, offset, alignment in sets:
        (out / f"{name}.tsx").write_text(tileset(name, views, offset, alignment), encoding="utf-8")
        refs.append(f' <tileset firstgid="{first}" source="{name}.tsx"/>')
        for i, (key, view) in enumerate(views.items()):
            gid[key] = first + i
            views_by_key[key] = view
        first += len(views)

    n_u, n_v = room["size"]
    width, height = n_u + ORIGIN, n_v + ORIGIN
    layers, objects = [], [0]

    def tile_layer(name, cells):
        rows = [",".join(str(cells.get((i, j), 0)) for i in range(width)) for j in range(height)]
        layers.append(f' <layer id="{len(layers) + 1}" name="{name}" width="{width}" height="{height}">\n'
                      f'  <data encoding="csv">\n' + ",\n".join(rows) + "\n</data>\n </layer>")

    def corner_cells(items):
        """A sprite on a tile layer goes in the cell whose bottom corner is the sprite's near corner."""
        cells = {}
        for key, u, v in items:
            nu, nv = near_corner(views_by_key[key], u, v)
            cell = round(nu) - 1 + ORIGIN, round(nv) - 1 + ORIGIN
            assert abs(nu - round(nu)) < 1e-9 and abs(nv - round(nv)) < 1e-9 and cell not in cells, key
            cells[cell] = gid[key]
        return cells

    def object_layer(name, items):
        rows = []
        for key, u, v, lift in items:
            view = views_by_key[key]
            nu, nv = near_corner(view, u, v)
            x, y = object_position(view, nu + ORIGIN, nv + ORIGIN)
            objects[0] += 1
            # raised by `lift` px on screen: the same step on both map axes
            rows.append(f'  <object id="{objects[0]}" name="{key}" gid="{gid[key]}" x="{x - lift:g}" y="{y - lift:g}"'
                        f' width="{view["w"]}" height="{view["h"]}"/>')
        layers.append(f' <objectgroup draworder="index" id="{len(layers) + 1}" name="{name}">\n'
                      + "\n".join(rows) + "\n </objectgroup>")

    tile_layer("walls", corner_cells(room["walls"]))
    tile_layer("wall details", corner_cells(room["wall_details"]))
    tile_layer("floor", {(i + ORIGIN, j + ORIGIN): gid[room["floor"]] for i in range(n_u) for j in range(n_v)})
    object_layer("rugs", [(*r, 0) for r in room["rugs"]])
    object_layer("furniture", furniture_order(room, views_by_key))
    (out / "living_room.tmx").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<map version="1.8" orientation="isometric" renderorder="right-down"'
        f' width="{width}" height="{height}" tilewidth="{TILE_W}" tileheight="{TILE_H}" infinite="0"'
        f' nextlayerid="{len(layers) + 1}" nextobjectid="{objects[0] + 1}">\n'
        + "\n".join(refs + layers) + "\n</map>\n", encoding="utf-8")
    print(f"wrote {len(sets)} tilesets ({len(furniture)} furniture and prop sprites, {sum(map(len, kit.values()))} "
          f"room kit sprites in {len(kit)} offset groups) and living_room.tmx to {out}")


def furniture_order(room, views):
    """Back to front by footprint (see the draw order guide); a prop comes right after the piece it stands on."""
    boxes = [(k, u, v, *near_corner(views[k], u, v)) for k, u, v in room["furniture"]]

    def behind(a, b):
        _, au0, av0, au1, av1 = a
        _, bu0, bv0, bu1, bv1 = b
        e = 1e-6
        return (au1 <= bu0 + e and not bv1 <= av0 + e) or (av1 <= bv0 + e and not bu1 <= au0 + e)

    out, rest = [], boxes[:]
    while rest:
        first = next(b for b in rest if not any(behind(o, b) for o in rest if o is not b))
        rest.remove(first)
        out.append((*first[:3], 0))
        out += [(p, u, v, lift) for p, u, v, on, lift in room["props"] if on == first[0]]
    return out


if __name__ == "__main__":
    main()
