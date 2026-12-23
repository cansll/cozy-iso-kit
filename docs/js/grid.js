// Isometric grid maths for any tile size, and the matching settings for three engines.
// Floor point (u, v), in tiles: u runs down-right, v runs down-left, (0, 0) is the back corner of the floor.
// `tile` is { w, h } in pixels, `origin` the screen position of floor point (0, 0).

export function toScreen(u, v, tile, origin = { x: 0, y: 0 }) {
  return { x: origin.x + (u - v) * tile.w / 2, y: origin.y + (u + v) * tile.h / 2 };
}

export function toFloor(x, y, tile, origin = { x: 0, y: 0 }) {
  const a = (x - origin.x) / (tile.w / 2);   // u - v
  const b = (y - origin.y) / (tile.h / 2);   // u + v
  return { u: (a + b) / 2, v: (b - a) / 2 };
}

export function tileAt(x, y, tile, origin = { x: 0, y: 0 }) {
  const { u, v } = toFloor(x, y, tile, origin);
  return { i: Math.floor(u + 1e-9), j: Math.floor(v + 1e-9) };   // 1e-9: a point on a corner can come out a hair too low
}

// Size of an nU x nV floor on screen, and the origin that puts its top left on (0, 0).
export function floorBox(nU, nV, tile) {
  return { width: (nU + nV) * tile.w / 2, height: (nU + nV) * tile.h / 2, origin: { x: nV * tile.w / 2, y: 0 } };
}

const degrees = (r) => r * 180 / Math.PI;
// Slope of the floor edges on screen, and how far an orthographic camera looks down to see tiles of this shape.
export function angles(tile) {
  return { edge: degrees(Math.atan(tile.h / tile.w)), camera: tile.h <= tile.w ? degrees(Math.asin(tile.h / tile.w)) : null };
}

// A number for people and for code: at most 4 decimals, no trailing zeros, no minus zero.
export const num = (x) => String(Math.round(x * 1e4) / 1e4 + 0);
const at = (p) => `(${num(p.x)}, ${num(p.y)})`;

export function godotText(tile, origin, size) {
  return `var tiles := TileSet.new()
tiles.tile_shape = TileSet.TILE_SHAPE_ISOMETRIC
tiles.tile_layout = TileSet.TILE_LAYOUT_DIAMOND_DOWN
tiles.tile_size = Vector2i(${tile.w}, ${tile.h})

var floor_layer := TileMapLayer.new()
floor_layer.tile_set = tiles
# half a tile to the left: the back corner of tile (0, 0) is then at ${at(origin)}
floor_layer.position = Vector2${at({ x: origin.x - tile.w / 2, y: origin.y })}

# middle of a tile:   floor_layer.position + floor_layer.map_to_local(Vector2i(${size.nU - 1}, ${size.nV - 1}))
# tile under a point: floor_layer.local_to_map(point - floor_layer.position)
`;
}

export function tiledText(tile, origin, size) {
  const left = floorBox(size.nU, size.nV, tile).origin.x;
  return `<map version="1.8" orientation="isometric" renderorder="right-down" width="${size.nU}" height="${size.nV}" tilewidth="${tile.w}" tileheight="${tile.h}" infinite="0">

New map: Orientation Isometric, map size ${size.nU} x ${size.nV}, tile size ${tile.w} x ${tile.h} px
Position of an object at floor point (u, v): x = u * ${tile.h}, y = v * ${tile.h}
Floor point (0, 0) in the picture of the map: ${num(left)} px from the left, at the top
`;
}

export function phaserText(tile, origin, size) {
  return `const map = new Phaser.Tilemaps.Tilemap(this, new Phaser.Tilemaps.MapData({
  width: ${size.nU}, height: ${size.nV}, tileWidth: ${tile.w}, tileHeight: ${tile.h},
  orientation: Phaser.Tilemaps.Orientation.ISOMETRIC,
  format: Phaser.Tilemaps.Formats.ARRAY_2D,
}));
const tiles = map.addTilesetImage("floor", "floor", ${tile.w}, ${tile.h});   // key of your loaded tile image
// half a tile to the left: the back corner of tile (0, 0) is then at ${at(origin)}
const floorLayer = map.createBlankLayer("floor", tiles, ${num(origin.x - tile.w / 2)}, ${num(origin.y)});
floorLayer.fill(0);

// Tile under the pointer. Without the + ${tile.h} Phaser gives the tile one step behind.
this.input.on("pointerdown", (pointer) => {
  const { x, y } = floorLayer.worldToTileXY(pointer.worldX, pointer.worldY + ${tile.h}, true);
  console.log(x, y);
});
`;
}
