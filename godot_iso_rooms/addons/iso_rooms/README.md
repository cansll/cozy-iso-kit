# Iso Rooms

An add-on for Godot 4.3 and later, for rooms made of 2:1 isometric sprites. You give each sprite a footprint, the
rectangle of floor it stands on. The add-on places it on the floor, draws everything in the right order, and lets a
character walk around it.

It works with 2:1 isometric sprite sets; you set the tile size to match your art. It is plain GDScript and has no
dependencies.

## Why footprints

Godot's Y Sort compares one point per node. That is fine for pieces that cover about one tile. A long table breaks it: a
chair that stands in front of the table's far end has a smaller Y than the table, so it is drawn behind it. No sort
point fixes that for every side of the table.

Iso Rooms compares whole footprints instead. In its own tests a character stands at 164 places around a 4 x 1 table. The
footprint order is right at all of them. Y Sort, with the table's sort point at its near corner, is wrong at 69. The
demo has a key to switch between the two.

## Install

1. Copy the folder `addons/iso_rooms` into the `addons` folder of your project.
2. Turn on **Iso Rooms** in **Project > Project Settings > Plugins**. The nodes work without this step; the plugin adds
   the footprint overlay and the Fit Anchor button to the editor.

To see it first, open the repository (https://github.com/cansll/cozy-iso-kit) as a project and run it. The download from the Asset Store holds only the add-on.

## Your first room

1. Add an **IsoRoom**. Set **Tile Size** to the size of one floor tile of your art in pixels, for example 64 x 32, and
   **Size** to the size of the floor in tiles. The node's origin is the back corner of the floor.
2. Add an **IsoRoomPiece** under it and give it a texture.
3. Set its **Footprint** in tiles. X runs down-right on the screen, Y runs down-left. A sofa along the right-hand wall
   might be 2 x 0.9.
4. Press **Fit Anchor** in the 2D toolbar. This finds the pixel that stands on the near corner of the footprint. It
   assumes the sprite is a box that fills its footprint. If yours is not, set **Anchor** by hand.
5. Drag the piece. It snaps to a grid of half tiles (**Snap Step** on the room), and the drawing order follows. While a
   piece is selected you see the floor grid and all footprints. Its own footprint turns red where it does not fit.

Things you will want to know next:

- **A thing on a table** is a child of the table. Set its **Lift** to the height of the table top in pixels.
- **A rug** has **Flat** turned on. It is drawn first and nobody bumps into it.
- **A mirrored sprite** has **Mirrored** turned on. The footprint turns with it.
- **The floor** can be a picture or a TileMapLayer: make it the first child of the room. Children that are not pieces
  keep their place among the others. A TileMapLayer lines up when its TileSet has Tile Shape set to Isometric and Tile
  Layout to Diamond Down, and the layer's Position is offset half a tile width to the left: (-32, 0) for 64 x 32 tiles.

## A character

Add an **IsoRoomWalker** under the room and put your sprite under that, with the point between the feet at the origin.
It walks with the arrow keys, stops at footprints and at the edge of the floor, and slides along them. There are no
collision shapes to draw. Change the four action names for other keys. For a character that you steer from code, turn
**Use Input** off and set `direction`, or call `walk()`.

You can keep your own character node instead. Put it directly under the room, give it a `floor_rect()`, and tell the
room when it has moved:

```gdscript
extends CharacterBody2D

func floor_rect() -> Rect2:    # the floor it covers, in tiles
	var at := (get_parent() as IsoRoom).to_tiles(position)
	return Rect2(at - Vector2(0.15, 0.15), Vector2(0.3, 0.3))

func _physics_process(_delta: float) -> void:
	move_and_slide()
	(get_parent() as IsoRoom).queue_sort(self)
```

The add-on makes no collision shapes, so this node is drawn in the right order but does not stop at the furniture by
itself. Add your own shapes, or use an IsoRoomWalker.

## Placing pieces in the game

```gdscript
var start := IsoRoomGrid.snap(room.to_tiles(room.get_local_mouse_position()), 0.5)
if room.can_place(piece, start):    # on the floor, and clear of other solid pieces
	room.add_child(piece)
	piece.start = start
```

Set `start` after `add_child()`, and a walker's `at` too: before that the piece does not know the tile size of its room.

`demo/demo.gd` in the repository (https://github.com/cansll/cozy-iso-kit) does this with a preview that turns red where the piece does not fit.

## Reference

The classes are described in the editor's help: press F1 and search for the class.

| Class | What you use |
|---|---|
| `IsoRoom` | `tile_size`, `size`, `snap_step`, `auto_sort`, `sort()`, `queue_sort()`, `can_place()`, `piece_at()`, `to_tiles()`, `to_px()`, signal `sorted` |
| `IsoRoomPiece` | `footprint`, `anchor`, `lift`, `mirrored`, `flat`, `solid`, `start`, `floor_rect()`, `snap_to_grid()`, `fit_anchor()` |
| `IsoRoomWalker` | `body`, `speed`, `solid`, `use_input`, the four actions, `direction`, `at`, `walk()` |
| `IsoRoomGrid` | `to_px()`, `to_tiles()`, `snap()`, `screen_to_floor()`, `overlaps()`, `is_behind()`, `draw_order()`; works without any node |

## Limits

- The order of the nodes is the drawing order, so the room moves its children around. Find them by name, not by index.
- Pieces have to be direct children of the room, or of the piece they stand on.
- Footprints are rectangles. Build an L-shaped sofa from two pieces.
- Pieces may overlap, as a chair pushed under a table does. When three or more overlap in a ring, no order is right for
  all of them; the add-on then prints a warning with their names.
- There is one floor. Stairs and pieces that stand under others are not handled.
- Leave the scale and rotation of the pieces alone. Scale the room.
- Sorting compares every pair of pieces. It runs only when the order has to change, not every frame.

## Tested with

Godot 4.3, 4.4.1, 4.5.1, 4.6.3, 4.7, 4.7.2 and 4.8 (stable, Linux, Compatibility renderer), on 23 December 2026. In each
of them all checks passed: 1335 headless checks, the demo's pieces pixel by pixel, 23 checks inside the editor with a
piece dragged by the mouse, and no script warnings.

Godot 4.2 does not work: the scripts use functions that came with 4.3. Other versions were not tried.

`tests/run.py` in the repository (https://github.com/cansll/cozy-iso-kit) runs the checks for the Godot binaries you name. Add `--render`
(needs `xvfb-run`) for the pixel comparison and the mouse drag. It works in a scratch copy of the project.

## Isometric art to try it with

Any 2:1 isometric set will do. Ternkiln Studio makes one, and it has a free part:
[Cozy Iso Furniture, free set](https://cansll.itch.io/cozy-iso-furniture-free). Its `pack.json` has the numbers ready:
Tile Size is 80 x 40, Footprint is `footprint_cm` divided by 100, Anchor is `anchor_x`, `anchor_y`. The art has its own
licence and is not part of this add-on.

## Licence

MIT, see `LICENSE`.
