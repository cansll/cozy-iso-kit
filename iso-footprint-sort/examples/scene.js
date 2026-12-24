// The room that both examples draw. Nothing in here knows about Phaser or PixiJS.
import { createGrid } from "../src/index.js";

export const VIEW = { width: 640, height: 430, background: "#20242c" };
export const FLOOR = { nU: 8, nV: 6 };
export const grid = createGrid({ tileWidth: 80, originX: 280, originY: 115 });

// Sizes in tiles, one tile is a metre. z0 and z1 are the heights of the bottom and the top.
export const makePieces = () => [
  { id: "walker", u0: 2.2, v0: 0.9, u1: 2.55, v1: 1.25, z0: 0, z1: 1.6, color: 0xe2725b },
  { id: "bench", u0: 3, v0: 3.8, u1: 5.2, v1: 4.2, z0: 0, z1: 0.45, color: 0xb98a55 },
  { id: "table", u0: 3, v0: 2.4, u1: 5.2, v1: 3.4, z0: 0, z1: 0.75, color: 0xd0a468 },
  { id: "lamp", u0: 3.2, v0: 2.7, u1: 3.5, v1: 3, z0: 0.75, z1: 1.3, color: 0xf2d16b },
  { id: "books", u0: 4.4, v0: 2.8, u1: 4.8, v1: 3.1, z0: 0.75, z1: 0.9, color: 0x6c8ebf },
  { id: "stool 1", u0: 3.2, v0: 1.7, u1: 3.6, v1: 2.1, z0: 0, z1: 0.45, color: 0xb98a55 },
  { id: "stool 2", u0: 4.5, v0: 1.7, u1: 4.9, v1: 2.1, z0: 0, z1: 0.45, color: 0xb98a55 },
  { id: "shelf", u0: 1, v0: 0, u1: 3, v1: 0.4, z0: 0, z1: 1.8, color: 0x8a6bb0 },
  { id: "cabinet", u0: 0, v0: 2, u1: 0.5, v1: 4, z0: 0, z1: 1, color: 0x5fa08a },
  { id: "rug", u0: 2.6, v0: 1.4, u1: 5.6, v1: 4.5, z0: 0, z1: 0, color: 0x4d5870 },
];

const shade = (color, f) =>
  [16, 8, 0].reduce((sum, bits) => sum | (Math.round(((color >> bits) & 255) * f) << bits), 0);

// The three visible sides of a box, with points relative to its back corner on the floor.
export function faces({ u0, v0, u1, v1, z0, z1, color }) {
  const zero = grid.toScreen(0, 0);
  const at = (u, v, z) => {
    const p = grid.toScreen(u - u0, v - v0, z);
    return { x: p.x - zero.x, y: p.y - zero.y };
  };
  const top = { color, points: [at(u0, v0, z1), at(u1, v0, z1), at(u1, v1, z1), at(u0, v1, z1)] };
  if (z1 === z0) return [top];
  return [
    { color: shade(color, 0.8), points: [at(u0, v1, z1), at(u1, v1, z1), at(u1, v1, z0), at(u0, v1, z0)] },
    { color: shade(color, 0.6), points: [at(u1, v0, z1), at(u1, v1, z1), at(u1, v1, z0), at(u1, v0, z0)] },
    top,
  ];
}

export function floorTiles() {
  const tiles = [];
  for (let i = 0; i < FLOOR.nU; i++) for (let j = 0; j < FLOOR.nV; j++) {
    const points = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, v]) => grid.toScreen(u, v));
    tiles.push({ color: (i + j) % 2 ? 0x343b48 : 0x3a4250, points });
  }
  return tiles;
}

// Walks in a circle around the table until an arrow key is pressed. Returns what room.move says.
const CORNERS = [[5.8, 0.9], [5.8, 4.3], [2.2, 4.3], [2.2, 0.9]];
const SPEED = 1.4;                                // tiles per second

export function makeWalk(room) {
  const walker = room.get("walker");
  let corner = 0, byHand = false;
  return (seconds, { left, right, up, down }) => {
    const step = Math.min(seconds, 0.1) * SPEED;
    let du = right - left, dv = down - up;
    if (du || dv) byHand = true;
    if (!byHand) {
      const [u, v] = CORNERS[corner];
      if (Math.hypot(u - walker.u0, v - walker.v0) <= step) {
        corner = (corner + 1) % CORNERS.length;
        return room.move("walker", u, v);
      }
      du = Math.sign(Math.round((u - walker.u0) * 1e6));
      dv = Math.sign(Math.round((v - walker.v0) * 1e6));
    }
    const u = Math.min(FLOOR.nU - 0.35, Math.max(0, walker.u0 + du * step));
    const v = Math.min(FLOOR.nV - 0.35, Math.max(0, walker.v0 + dv * step));
    return room.move("walker", u, v);
  };
}

// What y-sort does: one point for each piece, here the corner nearest the viewer. Only for comparison.
// To be fair to it, the rug goes first, and things on the table count as part of the table.
export function byNearCorner(pieces) {
  const table = pieces.find((p) => p.id === "table");
  const key = (p) => {
    const q = p.z0 > 0 ? table : p;
    return p.z1 === 0 ? -1 : q.u1 + q.v1;
  };
  return [...pieces].sort((a, b) => key(a) - key(b) || a.z0 - b.z0);
}
