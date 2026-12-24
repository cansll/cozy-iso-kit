# Cozy Iso Kit

Guides and tested code for 2:1 isometric rooms in pixel art, made to work with a free furniture set.

![An isometric pixel-art living room with a green sofa, a fireplace and bookshelves](docs/img/living_room.png)

**Site:** https://cansll.github.io/cozy-iso-kit/

## Guides

| Question | Guide | Code |
|---|---|---|
| How do I turn tiles into pixels and clicks into tiles? | [Isometric 2:1 grid maths](https://cansll.github.io/cozy-iso-kit/guides/isometric-grid-maths.html) | [iso.mjs](examples/js/iso.mjs) |
| Why does y-sort break on long furniture? | [Isometric draw order](https://cansll.github.io/cozy-iso-kit/guides/isometric-draw-order.html) | [draw_order.mjs](examples/js/draw_order.mjs) |
| Which point of a sprite is its pivot, and what do I type into my engine? | [Sprite pivot, anchor and origin](https://cansll.github.io/cozy-iso-kit/guides/isometric-sprite-pivot.html) | [pivots.py](examples/unity/pivots.py) |
| How do I place furniture sprites in Godot 4? | [Isometric sprites in Godot 4](https://cansll.github.io/cozy-iso-kit/guides/isometric-sprites-in-godot-4.html) | [examples/godot](examples/godot) |
| How do I set origin and depth in Phaser 3? | [Isometric furniture in Phaser 3](https://cansll.github.io/cozy-iso-kit/guides/isometric-furniture-in-phaser-3.html) | [examples/phaser](examples/phaser) |
| How do I order and drag furniture in PixiJS? | [Isometric furniture in PixiJS](https://cansll.github.io/cozy-iso-kit/guides/isometric-furniture-in-pixijs.html) | [examples/pixi](examples/pixi) |
| Where do I blit, in what order, and what do I cache in pygame? | [Isometric rooms in pygame](https://cansll.github.io/cozy-iso-kit/guides/isometric-rooms-in-pygame.html) | [room.py](examples/pygame/room.py) |
| Why does my furniture land beside its tile in Tiled? | [Isometric furniture in Tiled](https://cansll.github.io/cozy-iso-kit/guides/isometric-furniture-in-tiled.html) | [make_tiled.py](examples/tiled/make_tiled.py) |
| How do I lay out a room players can read? | [Designing a readable isometric room](https://cansll.github.io/cozy-iso-kit/guides/readable-isometric-room.html) | [room_check.mjs](examples/js/room_check.mjs) |
| How do I show a character behind a wall or in a doorway? | [Characters behind walls](https://cansll.github.io/cozy-iso-kit/guides/isometric-characters-behind-walls.html) | [see_through.mjs](examples/phaser/see_through.mjs) |

## Tools

Three small tools that run in the browser. Their source is in `docs/js/`.

- [Isometric grid converter](https://cansll.github.io/cozy-iso-kit/tools/isometric-grid-converter.html): tiles to pixels and back, with settings for Godot 4, Tiled and Phaser
- [Sprite anchor finder](https://cansll.github.io/cozy-iso-kit/tools/sprite-anchor-finder.html): anchor and footprint of your own PNG, as pack.json, GDScript or Phaser code
- [Draw order checker](https://cansll.github.io/cozy-iso-kit/tools/isometric-draw-order-checker.html): the correct order of a room, and the pairs y-sort gets wrong

## Libraries

- [Iso Rooms](godot_iso_rooms): Godot 4 add-on that places, sorts and walks around 2:1 isometric sprites. MIT.
- [iso-footprint-sort](iso-footprint-sort): draw order by footprint in plain JavaScript, no dependencies. MIT.

## The free set

**[Get it on itch.io](https://cansll.itch.io/cozy-iso-furniture-free).** The sprites are not in this repository, because their licence does not allow sharing the files.

32 objects as 75 transparent PNG sprites, plus `pack.json`:

- **12 furniture pieces**, each in four views: tall bookshelf, brick fireplace, three-seat sofa, coffee table, armchair, tall pantry cabinet, cooker with oven, kitchen counter with sink, fridge, sideboard, dining table for six, dining chair
- **10 props**: plain beige rug 3 x 2 m, floor lamp with fabric shade, monstera in a clay pot, three candles on a plate, teapot with two cups on a tray, kettle, toaster, set of three storage jars, fruit bowl, water jug with glasses
- **10 room kit pieces**: plain walls and window walls in cream and sage, a wall clock, a kitchen shelf, two floors, a wall corner cap and wall ends

### Grid

- Floor tile: **80 x 40 px**, 2:1 isometric. One tile is 1 metre.
- Floor point `(u, v)` is at `x = (u - v) * 40`, `y = (u + v) * 20` px from the back corner of the floor. `u` runs down-right, `v` runs down-left.

### pack.json

Every object has `id`, `name`, `category`, `size_cm` (width, depth, height of the real object) and `views`. The keys of `views` are `sw` and `se` (front) and `ne` and `nw` (back). Walls, wall ends and wall decor have two views (`sw`, `se`); props, floors and the corner cap have one (`sw`).

| Field of a view | Meaning |
|---|---|
| `file` | path of the PNG inside the set |
| `w`, `h` | image size in pixels |
| `anchor_x`, `anchor_y` | pixel of the footprint corner nearest the viewer. For pieces that stand on the floor, `anchor_y` is at most 4 px larger than `h`. The wall clock, the kitchen shelf and the wall corner cap sit high on the wall: their `anchor_y` is 55 to 104 px larger than `h`, and `anchor_x` can lie outside the image |
| `footprint_cm` | `[left, right]`: centimetres of floor edge to the left and to the right of the anchor, as drawn in this view |

To place a sprite whose footprint starts at `(u, v)`, put its anchor on floor point `(u + left / 100, v + right / 100)`.

## Quick start: Godot 4

1. Copy the folder `examples/godot/`.
2. Copy `sprites/` and `pack.json` from the free set into a new folder `iso_set/` in that copy. Do this before you open the project, because its scripts load the sprites.
3. Open `project.godot` and run it. It shows the living room above.

The floor uses `TileMapLayer`, which needs Godot 4.3 or newer. The project was run in Godot 4.6.3.

`iso_piece.gd` places a sprite by its footprint, `iso_sort.gd` puts the pieces in draw order. Both can go into your own project as they are; `iso_piece.gd` reads `res://iso_set/pack.json`.

## Quick start: Tiled

Run this in the root folder of this repository, with the path of the unpacked free set:

```
python3 examples/tiled/make_tiled.py path/to/free_set
```

This needs Python 3 and nothing else. It writes tilesets with the right offsets and the living room as a map to `path/to/free_set/tiled/`. Open `living_room.tmx`. It was checked with Tiled 1.8.2.

## Quick start: JavaScript

`examples/js/` has no dependencies. Run its test with Node.js, in the root folder of this repository:

```
node examples/js/examples.test.mjs
```

## Quick start: Phaser and PixiJS

1. Copy `sprites/` and `pack.json` from the free set into a new folder `iso_set/` inside `examples/`.
2. Start a web server in the root folder of this repository: `python3 -m http.server 8000 --directory examples`
3. Open http://localhost:8000/phaser/room.html or http://localhost:8000/pixi/room.html in a browser. `examples/phaser/doorway.html` needs no sprites.

The pages load Phaser 3.90.0 and PixiJS 8.24.0 from the jsDelivr CDN. The Phaser room was also run in Phaser 4.3.0.

## Quick start: pygame

With pygame or pygame-ce installed, this saves the room as a picture. Leave out `room.png` to get a window:

```
python3 examples/pygame/room.py path/to/free_set room.png
```

## Unity

`examples/unity/pivots.py` writes a normalized pivot for every sprite. `examples/unity/IsoPivotImporter.cs` sets them on import. The C# file follows the Unity 6 scripting reference and has not been run in Unity.

## Licence

The code is under the MIT License. The guide texts and pictures are not, and the free set has its own licence: use in commercial and non-commercial games is allowed, sharing the files is not. See [LICENSE](LICENSE).

## More rooms

The free set is part of [Cozy Iso Furniture](https://cansll.itch.io/ternkiln-cozy-iso-furniture). [Cozy Iso Office](https://cansll.itch.io/ternkiln-cozy-iso-office) uses the same grid.
