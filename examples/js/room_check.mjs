// Checks for a room plan: door lanes, walking space and what a front wall hides.
// Command line, from the folder that holds examples/:
//   node examples/js/room_check.mjs examples/kitchen.json path/to/free_set/pack.json
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

// region: lane
const EPS = 1e-6;   // tolerance for pieces that touch

// Pieces that stand in a lane. Boxes are { u0, v0, u1, v1 } in metres.
export function inLane(pieces, lane) {
  return pieces.filter((p) => p.u0 < lane.u1 - EPS && lane.u0 < p.u1 - EPS
    && p.v0 < lane.v1 - EPS && lane.v0 < p.v1 - EPS);
}

// Wall tiles with a clear metre in front, where a door can go.
export function doorSpots([nU, nV], pieces) {
  const spots = [];
  const clear = (u, v) =>
    !inLane(pieces, { u0: u, v0: v, u1: u + 1, v1: v + 1 }).length;
  for (let i = 0; i < nU; i++)
    if (clear(i, 0)) spots.push({ wall: "right", tile: i });
  for (let j = 0; j < nV; j++)
    if (clear(0, j)) spots.push({ wall: "left", tile: j });
  return spots;
}
// endregion

// region: walk
// Flood fill on a 10 cm grid with a square body.
// Returns the share of the free spots that can be reached from `start`,
// a floor point { u, v }.
export function reachable([nU, nV], pieces, start, body = 0.5) {
  const n = Math.round(nU * 10), m = Math.round(nV * 10), h = body / 2;
  const free = (i, j) => {
    const u = i / 10, v = j / 10;
    return u - h > -EPS && v - h > -EPS && u + h < nU + EPS && v + h < nV + EPS
      && !inLane(pieces, { u0: u - h, v0: v - h, u1: u + h, v1: v + h }).length;
  };
  const key = (i, j) => i * (m + 1) + j;
  const first = [Math.round(start.u * 10), Math.round(start.v * 10)];
  if (!free(...first)) return { free: 0, reached: 0, share: 0 };
  const seen = new Set([key(...first)]);
  const queue = [first];
  while (queue.length) {
    const [i, j] = queue.pop();
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (!free(a, b) || seen.has(key(a, b))) continue;
      seen.add(key(a, b));
      queue.push([a, b]);
    }
  }
  let all = 0;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) if (free(i, j)) all++;
  }
  return { free: all, reached: seen.size, share: seen.size / all };
}
// endregion

// region: hidden
const TILE_H = 40;   // px, height of a floor tile on screen

// A wall on a front edge hides the floor behind it for this many metres.
export function hiddenDepth(wallHeightPx) {
  return wallHeightPx / TILE_H;
}

// Pixels hidden at the foot of a piece that stands `metres` behind that wall.
export function hiddenFoot(wallHeightPx, metres) {
  return Math.max(0, wallHeightPx - metres * TILE_H);
}
// endregion

export function readRoom(room, pack) {
  const views = new Map(pack.objects.flatMap((o) => Object.entries(o.views).map(([f, v]) => [`${o.id}_${f}`, v])));
  return room.furniture.map(([id, u, v]) => {
    const [left, right] = views.get(id).footprint_cm;
    return { id, u0: u, v0: v, u1: u + left / 100, v1: v + right / 100 };
  });
}

const started = process.argv[1];                   // not a file when Node reads its script from standard input
if (started && existsSync(started) && import.meta.url === pathToFileURL(realpathSync(started)).href) {
  if (process.argv.length !== 4) {
    console.error("usage: node examples/js/room_check.mjs room.json path/to/free_set/pack.json");
    process.exit(1);
  }
  const [room, pack] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, "utf8")));
  const pieces = readRoom(room, pack);
  const spots = doorSpots(room.size, pieces);
  console.log(`door spots: ${spots.map((s) => `${s.wall} wall, tile ${s.tile}`).join("; ") || "none"}`);
  const start = { u: room.size[0] - 0.5, v: room.size[1] - 0.5 };
  const { share } = reachable(room.size, pieces, start);
  console.log(`walking space reachable from the front corner: ${(share * 100).toFixed(0)}%`);
}
