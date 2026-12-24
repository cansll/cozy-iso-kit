// 2:1 isometric grid maths. Floor point (u, v) is in tiles: u runs down-right on the screen, v runs down-left,
// (0, 0) is the back corner of the floor. z is height above the floor, also in tiles.

function number(value, name, ok) {
  if (!Number.isFinite(value) || !ok(value)) throw new RangeError(`createGrid: bad ${name}: ${value}`);
  return value;
}

export function createGrid(options = {}) {
  const tileWidth = number(options.tileWidth ?? 80, "tileWidth", (n) => n > 0);
  const tileHeight = number(options.tileHeight ?? tileWidth / 2, "tileHeight", (n) => n > 0 && n < tileWidth);
  // Pixels that a height of one tile covers when the floor is seen from the angle that makes tiles this flat.
  // 2:1 tiles are seen from 30 degrees above the floor: 48.99 px for an 80 x 40 tile.
  const zHeight = number(options.zHeight ?? Math.sqrt((tileWidth ** 2 - tileHeight ** 2) / 2), "zHeight", (n) => n > 0);
  const originX = number(options.originX ?? 0, "originX", () => true);
  const originY = number(options.originY ?? 0, "originY", () => true);
  const halfW = tileWidth / 2;
  const halfH = tileHeight / 2;

  const toScreen = (u, v, z = 0) => ({
    x: originX + (u - v) * halfW,
    y: originY + (u + v) * halfH - z * zHeight,
  });

  // The floor point under a screen point. One screen point can be many places in a room,
  // so say at which height you mean: 0 is the floor.
  const toFloor = (x, y, z = 0) => {
    const a = (x - originX) / halfW;                    // u - v
    const b = (y - originY + z * zHeight) / halfH;      // u + v
    return { u: (a + b) / 2, v: (b - a) / 2 };
  };

  // Math.floor, not Math.trunc: -0.25 is in tile -1.
  const tileAt = (x, y, z = 0) => {
    const { u, v } = toFloor(x, y, z);
    return { i: Math.floor(u), j: Math.floor(v) };
  };

  // Pixel size of a floor of nU x nV tiles, and the origin that puts its bounding box at (0, 0).
  const floorSize = (nU, nV) => ({
    width: (nU + nV) * halfW,
    height: (nU + nV) * halfH,
    originX: nV * halfW,
    originY: 0,
  });

  return Object.freeze({ tileWidth, tileHeight, zHeight, originX, originY, toScreen, toFloor, tileAt, floorSize });
}
