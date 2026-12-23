// Run with: node examples/js/examples.test.mjs
import assert from "node:assert/strict";
import { toScreen, toFloor, tileAt, tileUnderMouse, floorBox } from "./iso.mjs";
import { isBehind, drawOrder, overlaps } from "./draw_order.mjs";
import { inLane, doorSpots, reachable, hiddenDepth, hiddenFoot } from "./room_check.mjs";

// --- grid maths: the numbers used in the guide
assert.deepEqual(toScreen(0, 0), { x: 0, y: 0 });
assert.deepEqual(toScreen(1, 0), { x: 40, y: 20 });
assert.deepEqual(toScreen(0, 1), { x: -40, y: 20 });
assert.deepEqual(toScreen(3, 1), { x: 80, y: 80 });
assert.deepEqual(toFloor(80, 80), { u: 3, v: 1 });
assert.deepEqual(tileAt(0, 20), { i: 0, j: 0 });
assert.deepEqual(toFloor(-30, 5), { u: -0.25, v: 0.5 });
assert.deepEqual(tileAt(-30, 5), { i: -1, j: 0 });
assert.equal(Math.trunc(-0.25) + 0, 0);                     // truncating would pick tile 0
assert.deepEqual(tileUnderMouse({ x: 160, y: 60 }, { x: 0, y: 50 }, 2, { x: 0, y: 0 }), { i: 3, j: 1 });
assert.deepEqual(floorBox(4, 5), { width: 360, height: 180, origin: { x: 200, y: 0 } });
let n = 0;
for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) {
  for (const [fu, fv] of [[0.5, 0.5], [0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]]) {
    const p = toScreen(i + fu, j + fv, { x: 200, y: 170 });
    assert.deepEqual(tileAt(p.x, p.y, { x: 200, y: 170 }), { i, j });
    n++;
  }
}
console.log(`grid maths: ${n} points on 1681 tiles go to the screen and back to the same tile`);

// --- draw order: the counterexample in the guide (one long bench, two identical stools)
const bench = { id: "bench", u0: 0, v0: 0, u1: 3, v1: 0.5 };
const front = { id: "front stool", u0: 0, v0: 0.6, u1: 0.4, v1: 1 };
const back = { id: "back stool", u0: 2.5, v0: -0.5, u1: 2.9, v1: -0.1 };
assert.deepEqual(drawOrder([front, bench, back]).map((p) => p.id), ["back stool", "bench", "front stool"]);
const sum = (p) => [p.u0 + p.v0, (p.u0 + p.v0 + p.u1 + p.v1) / 2, p.u1 + p.v1];
sum(back).forEach((k, i) => assert.ok(k > sum(front)[i], "the back stool has the larger key"));
console.log("draw order: every one-point key puts the back stool after the front stool; the footprint order does not");

// --- draw order: overlapping footprints are reported by name; pieces that only touch are not
const table = { id: "table", u0: 1, v0: 1, u1: 2.6, v1: 1.9 };
const away = { id: "away", u0: 5, v0: 5, u1: 6, v1: 6 };
const overlapping = [
  [{ id: "a", u0: 0, v0: 0, u1: 1, v1: 1 }, { id: "b", u0: 0.5, v0: 0.5, u1: 1.5, v1: 1.5 }],
  [table, { id: "chair", u0: 1.5, v0: 0.7, u1: 1.95, v1: 1.15 }],
  [table, { ...table, id: "same place" }],
];
for (const [a, b] of overlapping) {
  assert.ok(!isBehind(a, b) && !isBehind(b, a), "the pair test alone says nothing about an overlap");
  assert.throws(() => drawOrder([away, a, b]), new Error(`footprints overlap: ${a.id} and ${b.id}`));
}
drawOrder([table, { id: "touching", u0: 2.6, v0: 1, u1: 3, v1: 1.9 }, { id: "0.1 + 0.2", u0: 0.1 + 0.2, v0: 1.9, u1: 1, v1: 2 }]);
console.log(`draw order: ${overlapping.length} overlapping pairs reported by name, touching pieces accepted`);

// --- draw order: random rooms. Every pair that needs an order gets it, and the order always exists.
let seed = 20261222;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const step = (lo, hi) => lo + Math.floor(rnd() * ((hi - lo) / 0.05 + 1)) * 0.05;
// The two footprints share screen columns, so their sprites can overlap.
const share = (a, b) => a.u0 - a.v1 < b.u1 - b.v0 - 1e-6 && b.u0 - b.v1 < a.u1 - a.v0 - 1e-6;
let rooms = 0, pairs = 0, anchorWrong = 0;
for (let r = 0; r < 20000; r++) {
  const room = [];
  for (let t = 0; t < 40 && room.length < 12; t++) {
    const w = step(0.2, 3), d = step(0.2, 1), turn = rnd() < 0.5;
    const u0 = step(0, 6), v0 = step(0, 6);
    const p = { id: `p${t}`, u0, v0, u1: u0 + (turn ? d : w), v1: v0 + (turn ? w : d) };
    if (!room.some((q) => overlaps(p, q))) room.push(p);
  }
  const order = drawOrder(room);                             // throws on an overlap or a cycle
  assert.equal(order.length, room.length);
  let bad = false;
  order.forEach((p, i) => order.slice(i + 1).forEach((q) => {
    assert.ok(!isBehind(q, p), "a piece is drawn before one that is behind it");
    if (isBehind(p, q) && share(p, q)) { pairs++; if (p.u1 + p.v1 > q.u1 + q.v1 + 1e-6) bad = true; }
  }));
  rooms++; if (bad) anchorWrong++;
}
console.log(`draw order: ${rooms} random rooms, ${pairs} pairs that share screen columns, 0 out of order, 0 cycles; `
  + `the near-corner key gets at least one of those pairs wrong in ${anchorWrong} of them`);

// --- one shared square footprint: here the near-corner key (y-sort) is enough
let squares = 0;
for (let r = 0; r < 2000; r++) {
  const s = step(0.3, 1.5), room = [];
  for (let t = 0; t < 40 && room.length < 12; t++) {
    const u0 = step(0, 6), v0 = step(0, 6), p = { id: `s${t}`, u0, v0, u1: u0 + s, v1: v0 + s };
    if (!room.some((q) => overlaps(p, q))) room.push(p);
  }
  for (const a of room) for (const b of room) {
    if (a !== b && isBehind(a, b)) { assert.ok(a.u1 + a.v1 < b.u1 + b.v1 + 1e-6); squares++; }
  }
}
console.log(`draw order: ${squares} pairs of equal square footprints, y-sort agrees with the footprint order in all of them`);

// --- room checks: a 4 x 3 room with one cupboard, then the same room cut in two by a long counter
const cupboard = { id: "cupboard", u0: 0, v0: 0, u1: 1.2, v1: 0.5 };
assert.deepEqual(inLane([cupboard], { u0: 1, v0: 0, u1: 2, v1: 1 }), [cupboard]);
assert.deepEqual(doorSpots([4, 3], [cupboard]),
  [{ wall: "right", tile: 2 }, { wall: "right", tile: 3 }, { wall: "left", tile: 1 }, { wall: "left", tile: 2 }]);
assert.equal(reachable([4, 3], [cupboard], { u: 3.5, v: 2.5 }).share, 1);
const counter = { id: "counter", u0: 2, v0: 0, u1: 2.5, v1: 2.8 };
const cut = reachable([4, 3], [counter], { u: 3.5, v: 2.5 });
assert.ok(cut.share > 0 && cut.share < 0.5, "the far half is cut off");
// what a front wall hides: compare the formula with the projection of floor points behind a wall on the edge v = 3
for (const wall of [40, 104]) {
  for (let k = 1; k <= 30; k++) {
    const d = k / 10, p = toScreen(1, 3 - d);
    const foot = toScreen(toFloor(p.x, 0).u - toFloor(p.x, 0).v + 3, 3);   // the wall's foot in the same column
    assert.ok(Math.abs(foot.x - p.x) < 1e-9);
    assert.equal(foot.y - wall < p.y - 1e-9, d < hiddenDepth(wall) - 1e-9);
    assert.ok(Math.abs(hiddenFoot(wall, d) - Math.max(0, wall - (foot.y - p.y))) < 1e-9);
  }
}
console.log("room checks: lanes, walking space and the front wall rule hold");
