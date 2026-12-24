import test from "node:test";
import assert from "node:assert/strict";
import { Room, CycleError, OverlapError, findCycle, findOverlaps, overlaps } from "../src/index.js";
import { beams, cabinetRoom, checkOrder, furnishedRoom, ids, needsOrder, random, randomRoom } from "./helpers.js";

test("a cat walks around a table", () => {
  const sprite = { name: "cat.png" };
  const cat = { id: "cat", u0: 0, v0: 0, u1: 0.3, v1: 0.3, sprite };
  const room = new Room([cat, { id: "table", u0: 1, v0: 1, u1: 3, v1: 2 }]);
  const { order } = room;
  assert.deepEqual(ids(order), ["cat", "table"]);
  assert.deepEqual(room.move("cat", 0.5, 0.2), { moved: true, reordered: false, first: 0, last: -1, overlaps: [], cycle: null });
  const blocked = room.move("cat", 0.8, 1.2);
  assert.deepEqual([blocked.moved, ids(blocked.overlaps)], [false, ["table"]]);
  assert.deepEqual([cat.u0, cat.v0], [0.5, 0.2], "it stays where it was");
  const passed = room.move("cat", 1.5, 2.2);
  assert.deepEqual([passed.moved, passed.reordered, passed.first, passed.last], [true, true, 0, 1]);
  assert.deepEqual(ids(order), ["table", "cat"], "room.order is the same array all the time");
  assert.equal(order, room.order);
  assert.equal(room.get("cat"), cat);
  assert.equal(cat.sprite, sprite);
  assert.deepEqual(ids(room.overlapping({ u0: 0, v0: 0, u1: 5, v1: 5 }, "cat")), ["table"]);
});

test("heights: the cat jumps on the table", () => {
  const room = new Room([{ id: "cat", u0: 1.2, v0: 0, u1: 1.5, v1: 0.3, z1: 0.4 }, { id: "table", u0: 1, v0: 1, u1: 3, v1: 2, z1: 0.75 }]);
  assert.equal(room.move("cat", 1.2, 1.2).moved, false);
  assert.equal(room.move("cat", 1.2, 1.2, 0.75).moved, true);
  assert.deepEqual(ids(room.order), ["table", "cat"]);
  assert.equal(room.get("cat").z1, 1.15);
});

test("add, remove, reshape", () => {
  const room = new Room();
  room.add({ id: 1, u0: 0, v0: 0, u1: 2, v1: 0.5 });
  assert.throws(() => room.add({ id: 1, u0: 5, v0: 5, u1: 6, v1: 6 }), /already a piece/);
  assert.throws(() => room.add({ id: 2, u0: 1, v0: 0, u1: 3, v1: 1 }), OverlapError);
  assert.throws(() => room.add({ u0: 5, v0: 5, u1: 6, v1: 6 }), /needs an id/);
  assert.deepEqual([room.size, room.has(1), room.has(2)], [1, true, false], "a refused piece is not in the room");
  room.add({ id: 2, u0: 0, v0: 1, u1: 1, v1: 2 });
  assert.deepEqual(ids(room.reshape(1, { u0: 0, v0: 0, u1: 0.5, v1: 2 }).overlaps), [2]);
  assert.equal(room.reshape(1, { u0: 1.5, v0: 0, u1: 2, v1: 2 }).moved, true);
  room.move(1, 3, 3);
  assert.deepEqual([room.get(1).u1, room.get(1).v1], [3.5, 5], "a move after a turn keeps the new size");
  assert.deepEqual([room.remove(1), room.remove(1), room.size], [true, false, 1]);
  assert.throws(() => room.move(1, 0, 0), /no piece/);
  assert.throws(() => room.move(2, NaN, 0), TypeError);
  assert.equal(room.get(2).u0, 0);
});

test("a move or a new piece that closes a cycle is refused, and names it", () => {
  const [low, high, post] = beams();
  const room = new Room([low, high]);
  assert.throws(() => room.add(post), CycleError);
  assert.deepEqual([room.size, room.has("post")], [2, false]);
  room.add({ ...post, u0: 6, u1: 6.5 });
  const { moved, overlaps: inWay, cycle } = room.move("post", post.u0, post.v0);
  assert.deepEqual([moved, inWay], [false, []]);
  assert.deepEqual(new Set(ids(cycle)), new Set(["low", "high", "post"]));
  assert.equal(room.get("post").u0, 6);
  checkOrder(room.order);
});

test("a move and a new piece are not refused for a cycle that is not there", () => {
  for (const overhang of [0, 1]) {
    for (const last of cabinetRoom()) {
      const room = new Room(cabinetRoom().filter((p) => p.id !== last.id), { overhang });
      room.add({ ...last, u0: last.u0 + 9, u1: last.u1 + 9 });
      assert.equal(room.move(last.id, last.u0, last.v0).moved, true);
      checkOrder(room.order, overhang);
      room.remove(last.id);
      room.add(last);
      checkOrder(room.order, overhang);
    }
  }
});

test("a room uses the grid that it gets", () => {
  const [cabinet, shelf, table] = cabinetRoom();
  shelf.z0 = 1; shelf.z1 = 1.5;
  const start = () => [cabinet, shelf, { ...table, v0: 9, v1: 9.75 }];
  assert.equal(new Room(start(), { overhang: 0 }).move("low table", table.u0, table.v0).cycle.length, 3);
  assert.equal(new Room(start(), { overhang: 0, grid: { tileHeight: 40, zHeight: 25 } }).move("low table", table.u0, table.v0).moved, true);
  assert.throws(() => new Room([cabinet, shelf], { overhang: 0 }).add(table), (e) => e instanceof CycleError && e.overhang === 0);
});

// Moves pieces at random and checks every result against the whole room: collisions and cycles by the functions that look
// at all pieces, the order pair by pair.
function wander(rnd, room, moves, next, seen, overhang = 1) {
  for (let m = 0; m < moves; m++) {
    const piece = room.order[Math.floor(rnd() * room.size)];
    const previous = [...room.order], place = { ...piece }, target = next(piece);
    const box = { ...piece, u0: target.u, v0: target.v, u1: target.u + piece.u1 - piece.u0, v1: target.v + piece.v1 - piece.v0 };
    if (target.z !== undefined) { box.z0 = target.z; box.z1 = target.z + piece.z1 - piece.z0; }
    const others = previous.filter((q) => q !== piece);
    const inWay = others.filter((q) => overlaps(box, q));
    const cycle = inWay.length ? null : findCycle([...others, box], { overhang });
    const result = room.move(piece.id, target.u, target.v, target.z);
    assert.equal(result.moved, !inWay.length && !cycle);
    assert.deepEqual(new Set(result.overlaps), new Set(inWay));
    if (cycle) {
      assert.ok(result.cycle.includes(piece));
      const at = (p) => (p === piece ? box : p);
      result.cycle.forEach((p, i) => assert.ok(needsOrder(at(p), at(result.cycle[(i + 1) % result.cycle.length]), overhang)));
      seen.cycles++;
    }
    if (!result.moved) assert.deepEqual({ ...piece }, place);
    checkOrder(room.order, overhang);
    const changed = room.order.flatMap((p, i) => (p === previous[i] ? [] : [i]));
    assert.equal(result.reordered, changed.length > 0);
    if (changed.length) assert.deepEqual([result.first, result.last], [changed[0], changed.at(-1)]);
    seen.moved += result.moved; seen.blocked += inWay.length > 0; seen.reordered += result.reordered;
    seen.others += changed.length > 1 && others.some((p, i) => p !== room.order.filter((q) => q !== piece)[i]);
  }
}

test("30,000 random moves on the floor give the same answers as looking at the whole room", () => {
  const rnd = random(99), seen = { moved: 0, blocked: 0, cycles: 0, reordered: 0, others: 0 };
  for (let r = 0; r < 300; r++) {
    const room = new Room(randomRoom(rnd, { count: 16, size: 8, thin: r % 4 === 0 }));
    const jump = r % 2 === 0;
    wander(rnd, room, 100, (p) => (jump ? { u: rnd.step(0, 8), v: rnd.step(0, 8) }
      : { u: p.u0 + rnd.step(-0.3, 0.3), v: p.v0 + rnd.step(-0.3, 0.3) }), seen);
    assert.deepEqual(findOverlaps(room.order), []);
  }
  assert.equal(seen.cycles, 0, "boxes on the floor never form a cycle");
  assert.ok(seen.others > 100, "the hard case, where other pieces have to change places too, is covered");
  console.log("moves on the floor:", JSON.stringify(seen));
});

test("20,000 random moves of beams with heights, cycles included", () => {
  const rnd = random(123), seen = { moved: 0, blocked: 0, cycles: 0, reordered: 0, others: 0 };
  for (let r = 0; r < 200; r++) {
    const room = new Room();
    for (let t = 0; t < 12; t++) {
      const size = [0.4, 0.4, 0.4];
      size[t % 3] = rnd.step(1, 4);
      const [u0, v0, z0] = [rnd.step(0, 5), rnd.step(0, 5), rnd.step(0, 3)];
      try { room.add({ id: t, u0, v0, z0, u1: u0 + size[0], v1: v0 + size[1], z1: z0 + size[2] }); } catch (e) {
        if (!(e instanceof OverlapError || e instanceof CycleError)) throw e;
      }
      checkOrder(room.order);
    }
    wander(rnd, room, 100, () => ({ u: rnd.step(0, 5), v: rnd.step(0, 5), z: rnd.step(0, 3) }), seen);
  }
  assert.ok(seen.cycles > 100, "cycles are covered");
  console.log("moves of beams:", JSON.stringify(seen));
});

test("almost 8,000 random moves in rooms with heights, with and without overhang", () => {
  const rnd = random(77);
  for (const overhang of [0, 1]) {
    const seen = { moved: 0, blocked: 0, cycles: 0, reordered: 0, others: 0 };
    for (let r = 0; r < 100; r++) {
      const start = furnishedRoom(rnd, { count: 18, size: 5 });
      if (findCycle(start, { overhang })) continue;
      wander(rnd, new Room(start, { overhang }), 40, () => ({ u: rnd.step(0, 5, 0.25), v: rnd.step(0, 5, 0.25) }), seen, overhang);
    }
    assert.ok(seen.cycles > 0 && seen.others > 50);
    console.log(`moves with heights, overhang ${overhang}:`, JSON.stringify(seen));
  }
});

test("a million small moves do not wear down the size of a piece", () => {
  const room = new Room([{ id: "a", u0: 0, v0: 0, u1: 0.3, v1: 0.7 }]);
  for (let i = 1; i <= 1e6; i++) room.move("a", i * 0.0137 % 10, i * 0.0071 % 10);
  const { u0, v0, u1, v1 } = room.get("a");
  assert.deepEqual([u1, v1], [u0 + 0.3, v0 + 0.7]);
});
