// Run with: npm run bench
// Times on your machine. "one piece" moves one piece by a small step each time, as a game does every frame.
import os from "node:os";
import { drawOrder, Room, overlaps } from "../src/index.js";
import { random } from "../test/helpers.js";

// A floor filled evenly: about one piece for every 3 tiles, whatever the size of the floor.
function floor(count, seed) {
  const rnd = random(seed), side = Math.ceil(Math.sqrt(count * 3)), cells = new Map(), pieces = [];
  while (pieces.length < count) {
    const long = rnd.step(0.4, 2), short = rnd.step(0.3, 1), turn = rnd() < 0.5;
    const u0 = rnd.step(0, side), v0 = rnd.step(0, side);
    const p = { id: pieces.length, u0, v0, u1: u0 + (turn ? short : long), v1: v0 + (turn ? long : short) };
    const near = [];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) near.push(...(cells.get(`${Math.floor(u0) + i},${Math.floor(v0) + j}`) ?? []));
    if (near.some((q) => overlaps(p, q))) continue;
    const key = `${Math.floor(u0)},${Math.floor(v0)}`;
    cells.set(key, [...(cells.get(key) ?? []), p]);
    pieces.push(p);
  }
  return pieces;
}

function median(run, times) {
  const ms = Array.from({ length: times }, () => { const t = performance.now(); run(); return performance.now() - t; });
  return ms.sort((a, b) => a - b)[times >> 1];
}

const warmUp = floor(200, 3), warmRoom = new Room(warmUp);
for (let i = 0; i < 300; i++) drawOrder(warmUp);
for (let i = 0; i < 20000; i++) warmRoom.move(i % 200, warmUp[i % 200].u0, warmUp[i % 200].v0);

console.log(`Node ${process.version}, ${os.cpus()[0]?.model.trim()}`);
console.log("pieces | drawOrder, whole room | room.move, one piece | moves that changed the order");
for (const count of [50, 200, 1000, 5000]) {
  const pieces = floor(count, count);
  drawOrder(pieces);
  const sort = median(() => drawOrder(pieces), count > 1000 ? 9 : 101);

  const room = new Room(pieces), rnd = random(1), walker = { id: "walker", u0: -1, v0: -1, u1: -0.7, v1: -0.7 };
  room.add(walker);
  const side = Math.sqrt(count * 3), steps = 20000;
  let reordered = 0, moved = 0, du = 0.03, dv = 0.02;
  const start = performance.now();
  for (let s = 0; s < steps; s++) {
    const r = room.move("walker", walker.u0 + du, walker.v0 + dv);
    if (r.moved) moved++;
    if (r.reordered) reordered++;
    if (!r.moved || walker.u0 < -1 || walker.v0 < -1 || walker.u0 > side || walker.v0 > side) {
      du = (rnd() - 0.5) * 0.08 + (walker.u0 < side / 2 ? 0.01 : -0.01);
      dv = (rnd() - 0.5) * 0.08 + (walker.v0 < side / 2 ? 0.01 : -0.01);
    }
  }
  const each = (performance.now() - start) / steps;
  console.log(`${String(count).padStart(6)} | ${sort.toFixed(2).padStart(18)} ms | ${(each * 1000).toFixed(1).padStart(17)} us | `
    + `${reordered} of ${moved}`);
}
