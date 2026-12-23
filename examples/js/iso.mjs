// 2:1 isometric grid maths. One floor tile is 1 metre, drawn as an 80 x 40 px diamond.
// Floor point (u, v), in tiles: u runs down-right, v runs down-left, (0, 0) is the back corner.

// region: to-screen
export const TILE_W = 80;
export const TILE_H = 40;

// origin is the screen position of floor point (0, 0).
export function toScreen(u, v, origin = { x: 0, y: 0 }) {
  return {
    x: origin.x + (u - v) * TILE_W / 2,
    y: origin.y + (u + v) * TILE_H / 2,
  };
}
// endregion

// region: to-floor
export function toFloor(x, y, origin = { x: 0, y: 0 }) {
  const a = (x - origin.x) / (TILE_W / 2);   // u - v
  const b = (y - origin.y) / (TILE_H / 2);   // u + v
  return { u: (a + b) / 2, v: (b - a) / 2 };
}
// endregion

// region: tile-at
export function tileAt(x, y, origin = { x: 0, y: 0 }) {
  const { u, v } = toFloor(x, y, origin);
  return { i: Math.floor(u), j: Math.floor(v) };
}
// endregion

// region: mouse
// Mouse position inside a scrolled and zoomed view to a tile.
export function tileUnderMouse(mouse, camera, zoom, origin) {
  return tileAt(mouse.x / zoom + camera.x, mouse.y / zoom + camera.y, origin);
}
// endregion

// region: room-size
// Size of an nU x nV floor, and the origin that puts its top left on (0, 0).
export function floorBox(nU, nV) {
  return {
    width: (nU + nV) * TILE_W / 2,
    height: (nU + nV) * TILE_H / 2,
    origin: { x: nV * TILE_W / 2, y: 0 },
  };
}
// endregion
