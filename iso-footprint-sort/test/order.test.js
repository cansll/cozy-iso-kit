import test from "node:test";
import assert from "node:assert/strict";
import { createGrid, drawOrder, findCycle, findOverlaps, isBehind, overlaps, OverlapError, CycleError } from "../src/index.js";
import {
  beams, cabinetRoom, checkOrder, depthAt, furnishedRoom, ids, mustPrecede, needsOrder, random, randomRoom, sharedPoint,
} from "./helpers.js";

test("the rule agrees with rays from the viewer through pairs of boxes", () => {
  // A ray from a point goes towards the viewer along (1, 1, k); a box it meets later is in front.
  // The rule does not know k, so it has to hold for a flat and for a steep view.
  const meets = (box, [u, v, z], k) => {
    let from = -Infinity, to = Infinity;
    for (const [lo, hi, at, speed] of [[box.u0, box.u1, u, 1], [box.v0, box.v1, v, 1], [box.z0, box.z1, z, k]]) {
      from = Math.max(from, (lo - at) / speed);
      to = Math.min(to, (hi - at) / speed);
    }
    return to - from > 1e-4 ? from : null;
  };
  const rnd = random(31);
  const box = () => {
    const [u0, v0, z0] = [rnd() * 3, rnd() * 3, rnd() * 3];
    return { u0, v0, z0, u1: u0 + 0.1 + rnd() * 2, v1: v0 + 0.1 + rnd() * 2, z1: z0 + 0.1 + rnd() * 2 };
  };
  let hits = 0;
  for (let n = 0; n < 200000; n++) {
    const a = box(), b = box(), k = [0.3, 0.8165, 3][n % 3];
    if (overlaps(a, b)) continue;
    const point = [a.u0 + rnd() * (a.u1 - a.u0), a.v0 + rnd() * (a.v1 - a.v0), a.z0 + rnd() * (a.z1 - a.z0)];
    const ta = meets(a, point, k), tb = meets(b, point, k);
    if (ta === null || tb === null) continue;
    assert.equal(isBehind(a, b), ta < tb);
    assert.equal(isBehind(b, a), tb < ta);
    hits++;
  }
  assert.ok(hits > 10000, `${hits} rays meet both boxes`);
  console.log(`rays: ${hits} meet both boxes of a pair, the rule is right for all of them`);
});

test("a bench and two equal stools: no single sort point works, the footprints do", () => {
  const bench = { id: "bench", u0: 0, v0: 0, u1: 3, v1: 0.5 };
  const front = { id: "front stool", u0: 0, v0: 0.6, u1: 0.4, v1: 1 };
  const back = { id: "back stool", u0: 2.5, v0: -0.5, u1: 2.9, v1: -0.1 };
  const list = [front, bench, back];
  assert.deepEqual(ids(drawOrder(list)), ["back stool", "bench", "front stool"]);
  assert.deepEqual(ids(list), ["front stool", "bench", "back stool"], "the input is not changed");
  for (const key of [(p) => p.u0 + p.v0, (p) => p.u0 + p.v0 + p.u1 + p.v1, (p) => p.u1 + p.v1]) {
    assert.ok(key(back) > key(front), "a sort by one point draws the back stool last");
  }
});

test("things on a table, and a rug under it", () => {
  const rug = { id: "rug", u0: 0, v0: 0, u1: 3, v1: 3, z1: 0 };
  const table = { id: "table", u0: 1, v0: 1, u1: 2.5, v1: 2, z1: 0.75 };
  const lamp = { id: "lamp", u0: 1.1, v0: 1.1, u1: 1.3, v1: 1.3, z0: 0.75 };
  const cup = { id: "cup", u0: 1.2, v0: 1.5, u1: 1.3, v1: 1.6, z0: 0.75, z1: 0.85 };
  assert.deepEqual(ids(drawOrder([cup, lamp, table, rug])), ["rug", "table", "lamp", "cup"]);
  assert.ok(overlaps(rug, { ...rug }), "two rugs in the same place overlap");
  assert.ok(overlaps(table, { ...lamp, z0: 0.5 }), "a lamp inside the table overlaps");
});

test("overlaps are named, touching pieces are fine", () => {
  const table = { id: "table", u0: 1, v0: 1, u1: 2.6, v1: 1.9 };
  const chair = { id: "chair", u0: 1.5, v0: 0.7, u1: 1.95, v1: 1.15 };
  const twin = { ...table, id: "twin" };
  const away = { id: "away", u0: 5, v0: 5, u1: 6, v1: 6 };
  assert.throws(() => drawOrder([away, table, chair]), (e) => e instanceof OverlapError
    && e.message === "pieces overlap: table and chair" && e.pairs.length === 1 && e.pairs[0][0] === table);
  assert.throws(() => drawOrder([away, table, chair, twin]), { message: "pieces overlap: table and chair, and 2 more" });
  assert.deepEqual(findOverlaps([away, table, chair, twin]).map(ids), [["table", "chair"], ["table", "twin"], ["chair", "twin"]]);
  const pole = { id: "pole", u0: 4, v0: 4, u1: 4, v1: 4 };
  assert.equal(findOverlaps([pole, { ...pole, id: "pole 2" }]).length, 1, "also without any width");
  assert.throws(() => drawOrder([pole, { ...pole, id: "pole 2" }], { overhang: 0 }), OverlapError);
  assert.deepEqual(findOverlaps([table, { id: "touching", u0: 2.6, v0: 1, u1: 3, v1: 1.9 },
    { id: "0.1 + 0.2", u0: 0.1 + 0.2, v0: 1.9, u1: 1, v1: 2 }]), []);
});

test("three beams that hold each other: the cycle is found and named", () => {
  assert.deepEqual(findOverlaps(beams()), []);
  assert.deepEqual(new Set(ids(findCycle(beams()))), new Set(["low", "high", "post"]));
  assert.throws(() => drawOrder(beams()), (e) => e instanceof CycleError && e.cycle.length === 3
    && e.cycle.every((p, i) => needsOrder(p, e.cycle[(i + 1) % 3])) && e.message.startsWith("no draw order with overhang 1: "));
  assert.throws(() => drawOrder(beams(), { overhang: 0 }), (e) => e instanceof CycleError && e.overhang === 0);
  for (const left of beams()) {
    const two = beams().filter((p) => p.id !== left.id);
    assert.equal(findCycle(two), null);
    checkOrder(drawOrder(two));
  }
  // cutting one beam in two solves it
  const [low, high, post] = beams();
  checkOrder(drawOrder([{ ...low, id: "low left", u1: 1.5 }, { ...low, id: "low right", u0: 1.5 }, high, post]));
});

test("pieces above each other on the screen that do not meet there are no cycle", () => {
  // The shelf is behind the cabinet, the cabinet is behind the low table, and the low table is under the shelf.
  // But the shelf hangs so high that no pixel belongs to both the shelf and the low table.
  const [cabinet, shelf, table] = cabinetRoom();
  assert.ok(mustPrecede(shelf, cabinet) && mustPrecede(cabinet, table) && mustPrecede(table, shelf));
  assert.equal(sharedPoint(table, shelf, 1), null);
  for (const overhang of [0, 1]) {
    checkOrder(drawOrder(cabinetRoom(), { overhang }), overhang);
    assert.equal(findCycle(cabinetRoom(), { overhang }), null);
  }
  assert.deepEqual(ids(drawOrder(cabinetRoom())), ["shelf", "cabinet", "low table"]);
  // closer together, they do hold each other
  shelf.z0 = 0.75; shelf.z1 = 1.25;
  assert.equal(findCycle([cabinet, shelf, table], { overhang: 0 }).length, 3);
});

// The sort must refuse a room exactly if no order is right. So every reported cycle gets a witness for each of its steps:
// a line of sight that meets both boxes, the first one farther away. And every order gets painted: at the middle of what
// two outlines share, the boxes there must come from far to near.
test("rooms with heights: every cycle is real, every order paints right", () => {
  const views = [createGrid(), createGrid({ zHeight: 25 }), createGrid({ tileWidth: 64, zHeight: 100 })];
  const found = views.map(() => 0), wide = views.map(() => 0);
  let steps = 0, points = 0;
  const rooms = 600, rnd = random(20270104);
  for (let r = 0; r < rooms; r++) {
    const room = furnishedRoom(rnd);
    assert.deepEqual(findOverlaps(room), []);
    views.forEach((grid, k) => {
      const cycle = findCycle(room, { overhang: 0, grid });
      if (cycle) {
        found[k]++;
        cycle.forEach((p, i) => {
          const q = cycle[(i + 1) % cycle.length], at = sharedPoint(p, q, 0, grid);
          assert.ok(at, `${p.id} and ${q.id} do not meet on the screen`);
          assert.ok(depthAt(p, at, grid) !== null && depthAt(p, at, grid) < depthAt(q, at, grid));
          steps++;
        });
        assert.throws(() => drawOrder(room, { overhang: 0, grid }), CycleError);
      }
      const wideCycle = findCycle(room, { grid });
      if (wideCycle) {
        wide[k]++;
        wideCycle.forEach((p, i) => assert.ok(needsOrder(p, wideCycle[(i + 1) % wideCycle.length], 1, grid)));
      } else {
        checkOrder(drawOrder(room, { grid }), 1, grid);
      }
      assert.ok(wideCycle || !cycle, "a wider overhang never removes a cycle");
      if (cycle) return;
      for (const order of [drawOrder(room, { overhang: 0, grid }), ...(wideCycle ? [] : [drawOrder(room, { grid })])]) {
        for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) {
          const at = sharedPoint(order[i], order[j], 0, grid);
          if (!at) continue;
          const depths = order.map((p) => depthAt(p, at, grid)).filter((d) => d !== null);
          depths.forEach((d, n) => assert.ok(n === 0 || depths[n - 1] <= d + 1e-6, `room ${r}, ${order[i].id} and ${order[j].id}`));
          points++;
        }
      }
    });
  }
  assert.ok(found.every((n) => n > 0), `cycles found: ${found}`);
  console.log(`heights: ${rooms} rooms in 3 views; no order for the boxes in ${found.join(", ")}, with overhang 1 in ${wide.join(", ")}; `
    + `${steps} steps of cycles have a witness, ${points} points painted right`);
});

test("the grid of the sort: the same room can have a cycle in one view and none in another", () => {
  const [cabinet, shelf, table] = cabinetRoom(), room = [cabinet, { ...shelf, z0: 1, z1: 1.5 }, table];
  const cycle = (grid) => findCycle(room, { overhang: 0, grid })?.length;
  assert.equal(cycle(undefined), 3, "without a grid: the default of createGrid");
  assert.equal(cycle(createGrid({ tileWidth: 32 })), 3, "the size of the tiles does not matter");
  assert.equal(cycle({ tileHeight: 40, zHeight: 25 }), undefined);
  for (const grid of [{}, { tileHeight: 40 }, { tileHeight: 0, zHeight: 40 }]) assert.throws(() => drawOrder([], { grid }), RangeError);
});

test("a reported cycle has no pieces in it that it can do without", () => {
  const rnd = random(7);
  let found = 0, longest = 0;
  for (let r = 0; r < 4000; r++) {
    const room = [];
    for (let t = 0; t < 60 && room.length < 14; t++) {
      const size = [0.4, 0.4, 0.4];
      size[Math.floor(rnd() * 3)] = rnd.step(1, 4);
      const [u0, v0, z0] = [rnd.step(0, 4), rnd.step(0, 4), rnd.step(0, 3)];
      const p = { id: t, u0, v0, z0, u1: u0 + size[0], v1: v0 + size[1], z1: z0 + size[2] };
      if (!room.some((q) => overlaps(p, q))) room.push(p);
    }
    const cycle = findCycle(room), n = cycle?.length;
    if (!cycle) { checkOrder(drawOrder(room)); continue; }
    found++;
    longest = Math.max(longest, n);
    cycle.forEach((p, i) => cycle.forEach((q, j) => {
      if (j === (i + 1) % n) assert.ok(needsOrder(p, q));
      else assert.ok(!needsOrder(p, q), "the cycle could be shorter");
    }));
    assert.throws(() => drawOrder(room), CycleError);
  }
  assert.ok(found > 100 && found < 4000, `${found} of 4000 rooms have a cycle`);
  console.log(`cycles: ${found} of 4000 rooms full of beams have one, the longest has ${longest} pieces`);
});

test("random rooms: every pair in order, never a cycle without heights", () => {
  const rnd = random(20261223);
  let pairs = 0, byCorner = 0;
  const rooms = 20000;
  for (let r = 0; r < rooms; r++) {
    const room = randomRoom(rnd, { thin: r % 4 === 0 });
    const order = drawOrder(room);
    assert.equal(new Set(order).size, room.length);
    pairs += checkOrder(order);
    const corner = [...room].sort((a, b) => a.u1 + a.v1 - b.u1 - b.v1);
    // only pairs that meet on the screen without any overhang
    if (corner.some((p, i) => corner.slice(i + 1).some((q) => needsOrder(q, p, 0)))) byCorner++;
  }
  console.log(`order: ${rooms} random rooms, ${pairs} pairs that need an order, 0 wrong; `
    + `a sort by the near corner gets at least one pair wrong in ${byCorner} of them`);
});

test("overhang: Infinity compares every pair, also far apart", () => {
  const rnd = random(5);
  for (let r = 0; r < 1000; r++) checkOrder(drawOrder(randomRoom(rnd, { size: 12 }), { overhang: Infinity }), Infinity);
  for (const overhang of [-1, NaN, "2"]) assert.throws(() => drawOrder([], { overhang }), RangeError);
});

test("equal squares: a sort by the near corner is enough", () => {
  const rnd = random(11);
  let pairs = 0;
  for (let r = 0; r < 2000; r++) {
    const s = rnd.step(0.3, 1.5), room = [];
    for (let t = 0; t < 40 && room.length < 12; t++) {
      const u0 = rnd.step(0, 6), v0 = rnd.step(0, 6), p = { id: t, u0, v0, u1: u0 + s, v1: v0 + s };
      if (!room.some((q) => overlaps(p, q))) room.push(p);
    }
    for (const a of room) for (const b of room) if (isBehind(a, b)) { assert.ok(a.u1 + a.v1 < b.u1 + b.v1 + 1e-6); pairs++; }
  }
  assert.ok(pairs > 10000);
});

test("a row of 20,000 pieces, given front to back, does not run out of stack", () => {
  const row = Array.from({ length: 20000 }, (_, i) => ({ id: i, u0: -i, v0: 0, u1: 1 - i, v1: 1 }));
  assert.deepEqual(ids(drawOrder(row)), ids(row).reverse());
});

test("bad boxes are refused", () => {
  const ok = { id: "a", u0: 0, v0: 0, u1: 1, v1: 1 };
  assert.throws(() => drawOrder([{ ...ok, u0: NaN }]), TypeError);
  assert.throws(() => drawOrder([{ ...ok, v1: undefined }]), TypeError);
  assert.throws(() => drawOrder([{ ...ok, z1: NaN }]), TypeError);
  assert.throws(() => drawOrder([{ ...ok, u1: -1 }]), RangeError);
  assert.throws(() => drawOrder([{ ...ok, z0: 1, z1: 0 }]), RangeError);
  assert.deepEqual(drawOrder([]), []);
});
