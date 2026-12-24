import assert from "node:assert/strict";
import { createGrid, overlaps } from "../src/index.js";

// A small repeatable random generator (mulberry32), so a failing room can be built again from its seed.
export function random(seed) {
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // a multiple of `grain` from lo to hi, both included
  rnd.step = (lo, hi, grain = 0.05) => lo + Math.floor(rnd() * (Math.round((hi - lo) / grain) + 1)) * grain;
  return rnd;
}

// Pieces of mixed sizes without overlaps.
export function randomRoom(rnd, { count = 12, size = 6, thin = false, tries = count * 4 } = {}) {
  const room = [];
  for (let t = 0; t < tries && room.length < count; t++) {
    const long = rnd.step(thin ? 0 : 0.2, 3), short = rnd.step(thin ? 0 : 0.2, 1), turn = rnd() < 0.5;
    const u0 = rnd.step(0, size), v0 = rnd.step(0, size);
    const piece = { id: `p${t}`, u0, v0, u1: u0 + (turn ? short : long), v1: v0 + (turn ? long : short) };
    if (!room.some((q) => overlaps(piece, q))) room.push(piece);
  }
  return room;
}

// A room with things that stand on the floor, at the height of a table top, or at the height of a shelf.
export function furnishedRoom(rnd, { count = 30, size = 7, tries = 400 } = {}) {
  const room = [];
  for (let t = 0; t < tries && room.length < count; t++) {
    const level = rnd(), z0 = level < 0.6 ? 0 : level < 0.8 ? 0.75 : 1.5;
    const long = rnd.step(0.25, 2, 0.25), short = rnd.step(0.25, 1.25, 0.25), turn = rnd() < 0.5;
    const u0 = rnd.step(0, size, 0.25), v0 = rnd.step(0, size, 0.25), z1 = z0 + rnd.step(0.25, z0 ? 0.5 : 2, 0.25);
    const piece = { id: `p${t}`, u0, v0, u1: u0 + (turn ? short : long), v1: v0 + (turn ? long : short), z0, z1 };
    if (!room.some((q) => overlaps(piece, q))) room.push(piece);
  }
  return room;
}

// The rule written out on its own, without the code under test: true if a has to be drawn before b.
export function mustPrecede(a, b) {
  const E = 1e-6;
  let first = false, last = false;
  for (const [lo, hi, bottom, top] of [["u0", "u1"], ["v0", "v1"], ["z0", "z1", 0, Infinity]]) {
    const a0 = a[lo] ?? bottom, a1 = a[hi] ?? top, b0 = b[lo] ?? bottom, b1 = b[hi] ?? top;
    const ab = a1 <= b0 + E, ba = b1 <= a0 + E;
    if (ab && !ba) first = true;
    if (ba && !ab) last = true;
  }
  return first && !last;
}

// The outline of a piece on the screen: its eight corners in pixels, moved left and right by the overhang, and the
// convex hull around them. A piece without a height goes up to z = 100.
export const GRID = createGrid();
export function outline(p, overhang = 0, grid = GRID) {
  const points = [], side = Math.min(overhang, 100) * grid.tileWidth / 2;
  for (const u of [p.u0, p.u1]) for (const v of [p.v0, p.v1]) for (const z of [p.z0 ?? 0, Math.min(p.z1 ?? 100, 100)]) {
    const { x, y } = grid.toScreen(u, v, z);
    points.push([x - side, y], [x + side, y]);
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const hull = [];
    for (const c of list) {
      while (hull.length > 1 && turn(hull.at(-2), hull.at(-1), c) <= 1e-9) hull.pop();
      hull.push(c);
    }
    return hull.slice(0, -1);
  };
  return [...half(points), ...half(points.reverse())];
}
const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

// Cuts one outline with the edges of the other. Returns the middle of what they share, or null if that has no area.
export function sharedPoint(a, b, overhang = 0, grid = GRID) {
  let shape = outline(a, overhang, grid);
  const knife = outline(b, overhang, grid);
  knife.forEach((from, i) => {
    const to = knife[(i + 1) % knife.length], rest = [];
    shape.forEach((p, k) => {
      const q = shape[(k + 1) % shape.length], dp = turn(from, to, p), dq = turn(from, to, q);
      if (dp >= 0) rest.push(p);
      if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) {
        const t = dp / (dp - dq);
        rest.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    shape = rest;
  });
  let area = 0;
  for (let i = 2; i < shape.length; i++) area += turn(shape[0], shape[i - 1], shape[i]) / 2;
  if (area < 1e-3) return null;                 // pixels: outlines that only touch come out near 0
  return { x: shape.reduce((s, p) => s + p[0], 0) / shape.length, y: shape.reduce((s, p) => s + p[1], 0) / shape.length };
}

// Follows the line of sight through a screen point. Returns how near to the viewer the box is there, or null if the line
// misses it or only brushes its edge.
export function depthAt(box, { x, y }, grid = GRID) {
  const { u, v } = grid.toFloor(x, y), speed = grid.tileHeight / grid.zHeight;
  const from = Math.max(box.u0 - u, box.v0 - v, (box.z0 ?? 0) / speed);
  const to = Math.min(box.u1 - u, box.v1 - v, (box.z1 ?? Infinity) / speed);
  return to - from > 1e-6 ? from : null;
}

// a and b meet on the screen, and a has to be drawn before b.
export const needsOrder = (a, b, overhang = 1, grid = GRID) => mustPrecede(a, b) && sharedPoint(a, b, overhang, grid) !== null;

const sameColumns = (a, b, overhang) =>
  a.u0 - a.v1 < b.u1 - b.v0 + 2 * overhang && b.u0 - b.v1 < a.u1 - a.v0 + 2 * overhang;

// Compares every pair of an order with the rule. Returns for how many pairs in the same screen columns the rule has an answer.
export function checkOrder(order, overhang = 1, grid = GRID) {
  let pairs = 0;
  for (let i = 0; i < order.length; i++) {
    for (let j = i + 1; j < order.length; j++) {
      if (!sameColumns(order[i], order[j], overhang)) continue;
      assert.ok(!needsOrder(order[j], order[i], overhang, grid), `${String(order[i].id)} is drawn before ${String(order[j].id)}`);
      if (mustPrecede(order[i], order[j])) pairs++;
    }
  }
  return pairs;
}

export const ids = (pieces) => pieces.map((p) => p.id);

// Three beams that hold each other: "low" lies under "high", "high" is behind "post", "post" is behind "low".
export const beams = () => [
  { id: "low", u0: 0, v0: 2, u1: 3, v1: 2.5, z0: 0, z1: 1 },
  { id: "high", u0: 0.5, v0: 0, u1: 1, v1: 3, z0: 1, z1: 2 },
  { id: "post", u0: 2, v0: 1, u1: 2.5, v1: 1.5, z0: 0, z1: 3 },
];

// Not a cycle, although each piece is before the next one along some axis: the shelf and the low table do not meet.
export const cabinetRoom = () => [
  { id: "cabinet", u0: 2.5, v0: 1, u1: 4, v1: 2.25, z0: 0, z1: 1.75 },
  { id: "shelf", u0: 1.25, v0: 1.5, u1: 2, v1: 2.75, z0: 1.5, z1: 2 },
  { id: "low table", u0: 1.5, v0: 2.25, u1: 3, v1: 3, z0: 0, z1: 0.75 },
];
