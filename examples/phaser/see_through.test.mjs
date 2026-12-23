// Run with: node examples/phaser/see_through.test.mjs
import assert from "node:assert/strict";
import { hidesPoint, hiddenShare, fadeWalls, doorway, boxOrder } from "./see_through.mjs";
import { drawOrder } from "../js/draw_order.mjs";
import { hiddenDepth } from "../js/room_check.mjs";

let seed = 20261223;
const rnd = (lo, hi) => lo + (hi - lo) * ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const inside = (b, u, v, z) => u > b.u0 && u < b.u1 && v > b.v0 && v < b.v1 && z > b.z0 && z < b.z1;

// --- hidesPoint against walking along the line of sight in small steps
let hidden = 0, open = 0;
for (let n = 0; n < 20000; n++) {
  const [u0, v0, z0] = [rnd(0, 4), rnd(0, 4), rnd(0, 80)];
  const box = { u0, v0, z0, u1: u0 + rnd(0.1, 2), v1: v0 + rnd(0.1, 2), z1: z0 + rnd(5, 110) };
  const [u, v, z] = [rnd(0, 5), rnd(0, 5), rnd(0, 110)];
  let met = false;
  for (let t = 0.0005; t < 5 && !met; t += 0.001) met = inside(box, u + t, v + t, z + 40 * t);
  const said = hidesPoint(box, u, v, z);
  if (met) assert.ok(said, "a box on the line of sight hides the point");
  if (said && !met) {                                 // only a graze shorter than one step may be missed
    const t = [box.u0 - u, box.v0 - v, (box.z0 - z) / 40, 0], e = [box.u1 - u, box.v1 - v, (box.z1 - z) / 40];
    assert.ok(Math.min(...e) - Math.max(...t) < 0.0011);
  }
  if (said) hidden++; else open++;
}
console.log(`line of sight: ${hidden + open} random boxes and points, ${hidden} hidden, all as found by stepping along the line`);

// --- a full wall of 104 px: the same 2.6 m as in the room guide
const wall = { id: "wall", u0: 0, v0: 3, z0: 0, u1: 5, v1: 3.15, z1: 104 };
assert.equal(hiddenDepth(104), 2.6);
assert.ok(hidesPoint(wall, 1, 3 - 2.59, 0) && !hidesPoint(wall, 1, 3 - 2.61, 0));
const person = (u, v) => ({ id: "walker", u0: u - 0.2, v0: v - 0.2, z0: 0, u1: u + 0.2, v1: v + 0.2, z1: 70 });
assert.equal(hiddenShare([wall], person(1, 2.7)), 1);
assert.equal(hiddenShare([wall], person(1, 3.4)), 0);
const at = (d) => hiddenShare([wall], person(1.5, 3 - d));
console.log(`hidden share behind a 104 px wall: ${[0.3, 1, 1.5, 2, 2.5, 3].map((d) => `${d} m ${Math.round(at(d) * 100)}%`).join(", ")}`);

// --- the doorway: three boxes that fill the wall except for the opening
const [left, right, lintel] = doorway(wall, 2.1, 2.9, 84);
for (let n = 0; n < 5000; n++) {
  const p = [rnd(0, 5), rnd(3, 3.15), rnd(0, 104)];
  const solid = [left, right, lintel].filter((b) => inside(b, ...p)).length;
  assert.equal(solid, p[0] > 2.1 && p[0] < 2.9 && p[2] < 84 ? 0 : 1);
}

// --- draw order against the line of sight: for every sampled pixel the box drawn last is the one nearest to the viewer
const segments = [0, 1, 2, 3, 4].flatMap((i) => {
  const w = { id: `wall ${i}`, u0: i, v0: 2.4, z0: 0, u1: i + 1, v1: 2.55, z1: 104 };
  return i === 2 ? doorway(w, 2.1, 2.9, 84) : [w];
});
const shelf = { id: "shelf", u0: 0, v0: 1, z0: 0, u1: 0.35, v1: 2, z1: 79 };
const lamp = { id: "lamp on a table", u0: 3.4, v0: 3.2, z0: 22, u1: 3.7, v1: 3.5, z1: 60 };
const table = { id: "table", u0: 3, v0: 3, z0: 0, u1: 4.1, v1: 3.6, z1: 22 };
const free = (b, all) => all.every((q) => b.u1 <= q.u0 || q.u1 <= b.u0 || b.v1 <= q.v0 || q.v1 <= b.v0 || b.z1 <= q.z0 || q.z1 <= b.z0);
let places = 0, inDoor = 0, pixels = 0;
for (let n = 0; n < 3000; n++) {
  const w = n % 4 ? person(rnd(0.2, 4.8), rnd(0.2, 4.8)) : person(rnd(2.3, 2.7), rnd(2.1, 2.9));
  const boxes = [w, ...segments, shelf, table, lamp];
  if (!free(w, boxes.slice(1))) continue;
  const order = boxOrder(boxes);
  places++;
  const under = w.v0 < 2.55 && w.v1 > 2.4;
  if (under) inDoor++;
  for (let k = 0; k < 60; k++) {
    // a pixel somewhere on the walker, as the floor point it lies over
    const c = rnd(-0.2, 0.2), z = rnd(0, 70), u = (w.u0 + w.u1) / 2 + c - z / 40, v = (w.v0 + w.v1) / 2 - c - z / 40;
    const hits = boxes.map((b) => [b, Math.max(b.u0 - u, b.v0 - v, b.z0 / 40), Math.min(b.u1 - u, b.v1 - v, b.z1 / 40)])
      .filter(([, a, e]) => e - a > 1e-9);
    if (hits.length < 2) continue;
    const nearest = hits.reduce((a, b) => (b[2] > a[2] ? b : a))[0];
    assert.equal(order.filter((b) => hits.some(([h]) => h === b)).at(-1), nearest);
    pixels++;
  }
  if (under) assert.throws(() => drawOrder(boxes), /^Error: footprints overlap: walker and .*lintel$/);    // no height, no order
}
assert.ok(inDoor > 100);
console.log(`draw order: ${places} places of the walker, ${inDoor} of them in the doorway, ${pixels} pixels with two or more boxes, all right`);

// --- fading: solid to 0.3 and back
const w = person(1.5, 2.2), walls = segments.map((s) => ({ ...s }));
for (let i = 0; i < 12; i++) fadeWalls(walls, w, 1 / 60);
const faded = walls.filter((s) => s.alpha === 0.3).map((s) => s.id);
assert.ok(faded.length > 0 && faded.length < walls.length && walls.every((s) => s.alpha === 0.3 || s.alpha === 1));
for (let i = 0; i < 12; i++) fadeWalls(walls, person(1.5, 3.5), 1 / 60);
assert.ok(walls.every((s) => s.alpha === 1));
console.log(`fade: a walker behind the wall fades ${faded.join(" and ")}; in front of it nothing fades`);

// --- boxes at several heights, against the line of sight
const box = (id, u0, u1, v0, v1, z0, z1) => ({ id, u0, u1, v0, v1, z0, z1 });
const steps = (lo, hi, by) => Array.from({ length: Math.round((hi - lo) / by) + 1 }, (_, i) => lo + i * by);
const net = (lo, hi, by) => steps(lo, hi, by).flatMap((u) => steps(lo, hi, by).map((v) => [u, v]));
const fine = net(-3.013, 6, 0.03), coarse = net(-2.013, 2.5, 0.11);

// The boxes seen at the pixel of the floor point (u, v), farthest first.
const seenAt = (boxes, [u, v]) => boxes
  .map((b) => ({ b, from: Math.max(b.u0 - u, b.v0 - v, b.z0 / 40), to: Math.min(b.u1 - u, b.v1 - v, b.z1 / 40) }))
  .filter(({ from, to }) => to - from > 1e-9).sort((p, q) => p.from - q.from).map(({ b }) => b);

// Counts the pixels with two or more boxes. Each has to show them in the order they are drawn.
function inOrder(boxes, points) {
  const order = boxOrder(boxes);
  const many = points.map((p) => seenAt(boxes, p)).filter((seen) => seen.length > 1);
  for (const seen of many) assert.deepEqual(seen, order.filter((b) => seen.includes(b)));
  return many.length;
}

// Is there a circle in what the pixels show? Takes away boxes with nothing left behind them until that stops.
function circle(boxes) {
  const behind = new Map(boxes.map((b) => [b, new Set()]));
  for (const p of fine) seenAt(boxes, p).forEach((b, i, seen) => { if (i) behind.get(b).add(seen[i - 1]); });
  let left = boxes;
  for (;;) {
    const next = left.filter((b) => left.some((a) => behind.get(b).has(a)));
    if (next.length === left.length) return left.length > 0;
    left = next;
  }
}

// a desk below a wall shelf, and a cupboard beside the shelf: the shelf hangs so high that it covers no part of the desk
const [desk, board, cupboard] = [box("desk", 0, 2, 0.5, 1, 0, 40), box("wall shelf", 0, 1, 0, 0.6, 60, 70), box("cupboard", 1, 2, 0, 0.5, 0, 100)];
assert.ok(!circle([desk, board, cupboard]) && !fine.some((p) => seenAt([desk, board], p).length > 1));
for (const boxes of [[desk, board, cupboard], [board, cupboard, desk], [cupboard, desk, board], [desk, cupboard, board]])
  assert.ok(inOrder(boxes, fine) > 500);

// a canopy 60 cm deep, a cupboard 50 cm deep beside it, and a walker everywhere around them
const canopy = box("canopy", 0, 1, 0, 0.6, 84, 90);
let around = 0;
for (const u of steps(0.2, 2.5, 0.05)) for (const v of steps(0.2, 2, 0.05)) {
  const p = person(u, v);
  if (free(p, [canopy, cupboard])) { inOrder([p, canopy, cupboard], coarse); around++; }
}

// a real circle, and the same three boxes with the long one cut at the end of the table
const low = box("low table", 0.8, 2.3, 0, 0.9, 0, 23), high = box("wall cupboard", 0, 2.3, 0, 0.6, 43, 83), beside = person(0.4, 0.85);
assert.ok(free(beside, [low, high]) && circle([low, high, beside]));
assert.throws(() => boxOrder([low, high, beside]), /^Error: no draw order around /);
assert.ok(inOrder([low, { ...high, u1: 0.8 }, { ...high, u0: 0.8 }, beside], fine) > 500);

// random rooms. mulberry32, because rnd() repeats itself when it is called in groups
let state = 6;
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
const pick = (lo, hi) => lo + (hi - lo) * random();
const ROOMS = 2000;
let looks = 0, circles = 0;
for (let n = 0; n < ROOMS; n++) {
  const boxes = [];
  for (let i = 0; i < 14; i++) {
    const [u, v, z] = [pick(0, 4), pick(0, 4), random() < 0.3 ? pick(20, 80) : 0];
    const b = box(`${i}`, u, u + pick(0.3, 1.8), v, v + pick(0.3, 1.8), z, z + pick(10, 80));
    if (free(b, boxes)) boxes.push(b);
  }
  try {
    looks += inOrder(boxes, Array.from({ length: 200 }, () => [pick(-2, 5), pick(-2, 5)]));
  } catch (e) {
    if (!/^no draw order/.test(e.message)) throw e;
    assert.ok(circle(boxes), `room ${n}: an error, but the pixels show no circle`);
    circles++;
  }
}
assert.ok(circles > 0);
console.log(`heights: ${around} places around a canopy, ${ROOMS} random rooms, ${looks} pixels with two or more boxes, all right; ` +
  `an error in ${circles} rooms, each with a real circle`);
