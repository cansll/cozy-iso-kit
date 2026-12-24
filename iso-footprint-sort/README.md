# iso-footprint-sort

Draw order for isometric rooms. It sorts pieces by the floor they cover, so long tables, benches and beds come out right, and it keeps the order while things move. Plain JavaScript modules with type definitions, no dependencies.

Y-sort gives each sprite one point and draws the lower points later. That works for characters and trees. It fails for long furniture: a stool behind the right end of a bench can be lower on the screen than a stool in front of its left end, and then no single point per piece gives the right order. Footprints do.

- **Grid maths** for 2:1 tiles: floor to screen, screen to floor, tile under the mouse, with heights
- **Draw order** for a whole room
- **Moving pieces**: a typical move in a room of 1000 pieces takes less than 0.1 ms
- **Collisions**: a move into another piece is refused and tells you what is in the way
- **Cycles**: pieces that hold each other in a ring, so that the sort finds no order, are reported by name

## Install

The package is not on npm yet. Copy the folder `src/` into your project and import from its `index.js` by a relative path, or install it from a local copy:

```
npm install path/to/iso-footprint-sort
```

## Use

A piece is a box on the floor, in tiles. `u` runs down-right on the screen, `v` runs down-left. `u0, v0` is the back corner, `u1, v1` the corner nearest the viewer.

```js
import { drawOrder } from "iso-footprint-sort";

const pieces = [
  { id: "front stool", u0: 0, v0: 0.6, u1: 0.4, v1: 1 },
  { id: "bench", u0: 0, v0: 0, u1: 3, v1: 0.5 },
  { id: "back stool", u0: 2.5, v0: -0.5, u1: 2.9, v1: -0.1 },
];

console.log(drawOrder(pieces).map((p) => p.id)); // ["back stool","bench","front stool"]
```

### Moving pieces

`Room` keeps the order. It works with your own objects, so you can keep the sprite on them.

```js
import { Room } from "iso-footprint-sort";

const room = new Room([
  { id: "cat", u0: 0, v0: 0, u1: 0.3, v1: 0.3 },
  { id: "table", u0: 1, v0: 1, u1: 3, v1: 2 },
]);

const blocked = room.move("cat", 1.5, 1.2);      // the back corner of the cat goes to (1.5, 1.2)
console.log(blocked.moved);                      // false
console.log(blocked.overlaps[0].id);             // "table"

const result = room.move("cat", 1.5, 2.2);       // in front of the table
console.log(result.moved, result.reordered);     // true true
console.log(room.order.map((p) => p.id));        // ["table","cat"]
```

After a move, only the pieces from `result.first` to `result.last` have a new place, so this is all you need in Phaser:

```
for (let i = result.first; i <= result.last; i++) room.order[i].sprite.setDepth(i);
```

In PixiJS 8, set `zIndex` instead (in PixiJS 7, also set `sortableChildren` on the parent). After `add` or `remove`, set all of them again.

`room.move` checks the new place only, not the way there. A piece that moves farther than its own size in one step can jump over a thin one.

### Heights

A piece goes from the floor to the ceiling unless you give it `z0` (bottom) and `z1` (top). With heights, a lamp can stand on a table, and a rug can lie under it:

```js
import { drawOrder } from "iso-footprint-sort";

const lamp = { id: "lamp", u0: 1.1, v0: 1.1, u1: 1.3, v1: 1.3, z0: 0.75 };
const table = { id: "table", u0: 1, v0: 1, u1: 2.5, v1: 2, z1: 0.75 };
const rug = { id: "rug", u0: 0, v0: 0, u1: 3, v1: 3, z1: 0 };

console.log(drawOrder([lamp, table, rug]).map((p) => p.id)); // ["rug","table","lamp"]
```

Two rules for rooms with heights:

- `z0` and `z1` have to enclose what the sprite shows. A piece that is drawn higher than its `z1` can end up behind something that it should cover.
- If your grid is not in the default proportion, pass it in: `drawOrder(pieces, { grid })` or `new Room(pieces, { grid })`. The sort only needs `tileHeight` and `zHeight`, so `{ grid: { tileHeight: 32, zHeight: 32 } }` is fine too. `tileHeight` and `zHeight` say which pieces meet on the screen.

### Grid maths

```js
import { createGrid } from "iso-footprint-sort";

const grid = createGrid({ tileWidth: 80, originX: 320, originY: 100 }); // tiles of 80 x 40 px
console.log(grid.toScreen(3, 1));                // {"x":400,"y":180}
console.log(grid.toFloor(400, 180));             // {"u":3,"v":1}
console.log(grid.tileAt(290, 105));              // {"i":-1,"j":0}
```

If your view scrolls or zooms, turn the mouse position into world coordinates first. In Phaser that is `camera.getWorldPoint(x, y)`.

### Errors

```js
import { drawOrder, findCycle } from "iso-footprint-sort";

try {
  drawOrder([{ id: "table", u0: 0, v0: 0, u1: 2, v1: 1 }, { id: "chair", u0: 1, v0: 0.8, u1: 1.4, v1: 1.2 }]);
} catch (error) {
  console.log(error.name);                       // "OverlapError"
  console.log(error.message);                    // "pieces overlap: table and chair"
}

// Three beams: low lies under high, high is behind the post, the post is behind low.
const cycle = findCycle([
  { id: "low", u0: 0, v0: 2, u1: 3, v1: 2.5, z0: 0, z1: 1 },
  { id: "high", u0: 0.5, v0: 0, u1: 1, v1: 3, z0: 1, z1: 2 },
  { id: "post", u0: 2, v0: 1, u1: 2.5, v1: 1.5, z0: 0, z1: 3 },
]);
console.log(cycle.length);                       // 3
```

Cycles need heights. Boxes that all stand on the floor and do not overlap always have an order. To solve a cycle, cut one of the pieces in two.

A cycle can also come from the `overhang`. By default the sort leaves room for sprites that stick out a little to the left and right of their boxes. In a room full of shelves and things on tables, that can ask for more than any order can give, and then `drawOrder` throws and `room.move` refuses the move. If your sprites stay inside their boxes, use `{ overhang: 0 }`: then a cycle is only reported if no order is right for every two boxes that meet on the screen. In a test with 600 random rooms, each with up to 30 pieces on the floor, at table height and at shelf height, that was the case in 10 rooms in the default view. With the default overhang it was 33.

## API

| | |
|---|---|
| `createGrid(options)` | `{ toScreen, toFloor, tileAt, floorSize }` and the numbers it uses. Options: `tileWidth` (80), `tileHeight` (half the width), `zHeight`, `originX`, `originY` |
| `drawOrder(pieces, options)` | a new array, the first piece to draw first. Throws `OverlapError` (with `pairs`) or `CycleError` (with `cycle`) |
| `findOverlaps(pieces)` | all pairs that share space |
| `findCycle(pieces, options)` | the pieces of one cycle, or `null` if there is an order |
| `isBehind(a, b)`, `overlaps(a, b)` | the tests for two boxes |
| `new Room(pieces, options)` | `order`, `size`, `has(id)`, `get(id)`, `add(piece)`, `remove(id)`, `move(id, u, v, z)`, `reshape(id, box)`, `overlapping(box, ignoreId)` |

Options for `drawOrder`, `findCycle` and `Room`:

- `overhang` (1): how far a sprite may stick out of its box on the left and right, counted in half tiles on the screen, so 40 px for tiles 80 px wide. Pieces that do not meet on the screen even so are not compared. Raise it if you have a tree with a wide crown. Use 0 if nothing sticks out.
- `grid`: the grid you draw with, or any object with its `tileHeight` and `zHeight`. You need it only for pieces with heights, and only if the proportion is not the default one, 40 to 48.99.

The details are in [src/index.d.ts](src/index.d.ts).

## Examples

`examples/` has the same small room of coloured boxes for Phaser 3 and for PixiJS 8. A red box walks around a table, and a checkbox shows what a sort by one point does. They load the engines from a CDN. Start a web server in this folder and open `examples/phaser.html` or `examples/pixi.html`:

```
python3 -m http.server
```

## How it works

Two boxes that do not overlap are apart along `u`, along `v` or in height. If `a` ends before `b` starts on one of these, `a` has to be drawn first. If the axes disagree, the two do not meet on the screen, and any order is fine. The same goes for two pieces whose outlines on the screen are apart, so those are left out: a ceiling lamp and a small rug under it need no order. Some pairs have no order, so "has to be drawn first" cannot be written as a compare function for `Array.sort`; `drawOrder` does a topological sort. `Room` looks at the moved piece only: it finds the last piece behind it and the first piece in front of it, and changes the order between those two if it has to.

## Tests and speed

`npm test` needs no packages. It builds 20,000 random rooms and compares every pair in the result with the rule, which is written a second time in the test. It makes more than 57,000 random moves and compares each answer with a look at the whole room. Rays from the viewer through random pairs of boxes check the rule itself. In the same 20,000 rooms, a sort by the corner nearest the viewer got at least one pair wrong in 12,826.

The 600 rooms with heights are checked in three views, flat to steep. For every cycle with overhang 0, the test finds a line of sight for each step that meets both boxes in that order, so the cycle is real. For every order, it looks at one point in each place where two boxes meet on the screen: the boxes there must be drawn from far to near.

`npm run bench` fills a floor with about one piece for every 3 tiles and prints the times on your machine.

## Limits

- Footprints are rectangles along the tile axes. Build an L-shaped sofa from two boxes and two sprites.
- `overhang` counts sideways only, and it is the same for all pieces. For sprites that are drawn higher or lower than their box, change `z1` or `z0`.
- With an `overhang` above 0, a room can be refused although an order exists for the bare boxes. See [Errors](#errors). With `overhang: 0`, this can only happen if a third box hides the place where two others meet.
- There is no "best possible" order for a cycle. `drawOrder` throws, and `Room` keeps the last good order.
- A chair that is pushed under a table overlaps it. Let its footprint end at the table's edge.
- If you change `u0` or another edge of a piece in a `Room` yourself, the room does not notice. Use `move` or `reshape`.

## Other packages

We searched npm on 23 December 2026 and read the published code or docs of the packages below. If one of them fits you better, use it.

| Package | How it orders pieces |
|---|---|
| [@johnoscott/isometric-engine](https://www.npmjs.com/package/@johnoscott/isometric-engine) 0.50.1 | The same idea as here: compares boxes on three axes, skips pairs whose bounding rectangles on the screen are apart, and does a topological sort (`depthSort`). It is part of a diagram engine. It sorts the whole list each time, and when there is a cycle it goes on with the piece farthest back instead of reporting it |
| [phaser-isometric](https://www.npmjs.com/package/phaser-isometric) 0.3.0 | Plugin for Phaser 4. One key per sprite from its tile (`gx + gy`), a layer and a sub-order. Also has picking on uneven ground and culling |
| [phaser3-plugin-isometric](https://www.npmjs.com/package/phaser3-plugin-isometric) 0.0.7 | Plugin for Phaser 3. One key per sprite, `x + y + 1.25 z`. Also has physics |
| [traviso.js](https://www.npmjs.com/package/traviso.js) 0.2.0 | Map engine for PixiJS 7. Draws objects tile by tile. Objects can cover several tiles. Also has path finding |
| [iioengine](https://www.npmjs.com/package/iioengine) 2.0.0 | Game engine. Sorts by `x + y`; footprint sorting for buildings wider than one tile is on its roadmap |
| [@roost2d/isometric](https://www.npmjs.com/package/@roost2d/isometric) 0.10.0 | Grid maths and one key per point, from `x + y`, a height and a bias |
| [miaoda-game-isometric-core](https://www.npmjs.com/package/miaoda-game-isometric-core) 0.3.1 | Grid maths only. Leaves the draw order to you on purpose |

If all your pieces have the same square footprint, y-sort by the nearest corner is enough and you do not need any of this.

## License

[MIT](LICENSE)
