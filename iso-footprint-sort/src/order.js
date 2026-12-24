// Draw order for boxes that stand on an isometric floor.
// A box is { u0, v0, u1, v1 } in tiles, u1 and v1 being the edges nearest the viewer,
// and optionally { z0, z1 }, the heights of its bottom and top. Without them it goes from the floor to the ceiling.
import { createGrid } from "./grid.js";

export const EPSILON = 1e-6;            // boxes that touch, or overlap by less than this, do not overlap

// How two boxes lie to each other, as two bits. A box is before another on an axis if it ends where the other starts,
// or earlier. If a is before b on one axis and b before a on another, their outlines do not meet on the screen.
export const OVERLAP = 0;               // apart on no axis
export const FIRST = 1;                 // a has to be drawn before b
export const LAST = 2;                  // b has to be drawn before a
export const FREE = 3;                  // both: side by side on the screen, either order is right

export function relate(a, b) {
  const az0 = a.z0 ?? 0, az1 = a.z1 ?? Infinity, bz0 = b.z0 ?? 0, bz1 = b.z1 ?? Infinity;
  return apart(a.u0, a.u1, b.u0, b.u1) | apart(a.v0, a.v1, b.v0, b.v1) | apart(az0, az1, bz0, bz1);
}

function apart(a0, a1, b0, b1) {
  const first = a1 <= b0 + EPSILON, last = b1 <= a0 + EPSILON;
  if (first === last) return 0;         // neither, or both: two flat boxes in the same place are not apart
  return first ? FIRST : LAST;
}

export function isBehind(a, b) {
  return relate(a, b) === FIRST;
}

export function overlaps(a, b) {
  return relate(a, b) === OVERLAP;
}

// How the pieces look on the screen, for the question whether two of them can cover each other at all:
// overhang: how far a sprite may stick out of its box on the left and on the right, in half tiles
// rise: a point one tile higher is drawn where the floor point `rise` tiles further back along u and v is
export function checkView({ overhang = 1, grid = createGrid() } = {}) {
  if (typeof overhang !== "number" || !(overhang >= 0)) throw new RangeError(`overhang must be 0 or more: ${overhang}`);
  const rise = grid ? grid.zHeight / grid.tileHeight : NaN;
  if (!(rise > 0 && rise < Infinity)) throw new RangeError("grid needs a tileHeight and a zHeight above 0");
  return { overhang, rise };
}

// A piece covers the screen columns from u0 - v1 to u1 - v0, in half tiles.
const columnGap = (a, b) => Math.max(a.u0 - a.v1 - b.u1 + b.v0, b.u0 - b.v1 - a.u1 + a.v0);

// The outline of a box on the screen has edges in three directions, and the overhang adds level ones. Two such outlines
// share no area exactly if a line in one of these four directions runs between them. Outlines that only touch are apart.
function outlinesMeet(a, b, { overhang, rise }) {
  return columnGap(a, b) < 2 * overhang - EPSILON && !liesBelow(a, b, overhang, rise) && !liesBelow(b, a, overhang, rise);
}

// True if a line runs between them with a below it and b above it: one along v, one along u, or a level one.
function liesBelow(a, b, overhang, rise) {
  const lift = rise * ((a.z1 ?? Infinity) - (b.z0 ?? 0)) - EPSILON;
  const du = a.u0 - b.u1, dv = a.v0 - b.v1;
  return du >= lift + overhang || dv >= lift + overhang || du + dv >= 2 * lift;
}

// Like relate, but FREE also for two pieces that cannot cover each other on the screen. All sorting goes through this.
export function relateOnScreen(a, b, view) {
  if (columnGap(a, b) > 2 * view.overhang + EPSILON) return FREE;      // the quick way out for most pairs
  const r = relate(a, b);
  return r === OVERLAP || r === FREE || outlinesMeet(a, b, view) ? r : FREE;
}

export function checkBox(box, name = "box") {
  const { u0, v0, u1, v1, z0 = 0, z1 = Infinity } = box;
  if (![u0, v0, u1, v1, z0].every(Number.isFinite) || typeof z1 !== "number" || Number.isNaN(z1)) {
    throw new TypeError(`${name}: u0, v0, u1, v1 and z0 must be finite numbers, z1 a number`);
  }
  // a flat piece may come out a hair below zero after some arithmetic
  if (u1 < u0 - EPSILON || v1 < v0 - EPSILON || z1 < z0 - EPSILON) throw new RangeError(`${name}: u1, v1 and z1 must not be smaller than u0, v0 and z0`);
  return box;
}

const label = (piece) => String(piece.id ?? "piece without an id");

export class OverlapError extends Error {
  constructor(pairs) {
    const more = pairs.length > 1 ? `, and ${pairs.length - 1} more` : "";
    super(`pieces overlap: ${label(pairs[0][0])} and ${label(pairs[0][1])}${more}`);
    this.name = "OverlapError";
    this.pairs = pairs;
  }
}

export class CycleError extends Error {
  constructor(cycle, overhang) {
    super(`no draw order with overhang ${overhang}: ${[...cycle, cycle[0]].map(label).join(" < ")}`);
    this.name = "CycleError";
    this.cycle = cycle;
    this.overhang = overhang;
  }
}

// Compares every two pieces that share screen columns once: visit(i, j, relation of i to j on the screen).
function eachPair(pieces, view, visit) {
  const lo = pieces.map((p) => p.u0 - p.v1), hi = pieces.map((p) => p.u1 - p.v0);
  const reach = 2 * view.overhang + EPSILON;
  const byLo = pieces.map((_, i) => i).sort((i, j) => lo[i] - lo[j] || i - j);
  let open = [];
  for (const j of byLo) {
    open = open.filter((i) => lo[j] <= hi[i] + reach);
    for (const i of open) visit(i, j, relateOnScreen(pieces[i], pieces[j], view));
    open.push(j);
  }
}

function graph(pieces, view) {
  const before = pieces.map(() => []);  // before[i]: the pieces that have to be drawn before piece i
  const overlapping = [];
  eachPair(pieces, view, (i, j, r) => {
    if (r === FIRST) before[j].push(i);
    else if (r === LAST) before[i].push(j);
    else if (r === OVERLAP) overlapping.push(i < j ? [i, j] : [j, i]);
  });
  overlapping.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { before, overlapping };
}

// Depth first, with its own stack: a row of thousands of pieces must not run into the call stack limit.
// Returns { order } or { cycle }, as indexes.
function walk(before) {
  const order = [], state = new Uint8Array(before.length), next = new Uint32Array(before.length);
  const OPEN = 1, DONE = 2;
  for (let start = 0; start < before.length; start++) {
    if (state[start] === DONE) continue;
    const path = [start];
    state[start] = OPEN;
    while (path.length) {
      const i = path[path.length - 1];
      if (next[i] === before[i].length) {
        state[i] = DONE;
        order.push(i);
        path.pop();
        continue;
      }
      const j = before[i][next[i]++];
      if (state[j] === OPEN) return { cycle: path.slice(path.indexOf(j)).reverse() };
      if (state[j] !== DONE) {
        state[j] = OPEN;
        path.push(j);
      }
    }
  }
  return { order };
}

// Leaves out every piece that the cycle can do without. cycle[k] has to be drawn before cycle[k + 1], the last before
// the first.
export function shorten(cycle, isBefore) {
  const n = cycle.length;
  for (let k = 0; k < n; k++) {
    for (let skip = n - 1; skip > 1; skip--) {
      if (!isBefore(cycle[k], cycle[(k + skip) % n])) continue;
      const kept = [cycle[k]];
      for (let m = skip; m < n; m++) kept.push(cycle[(k + m) % n]);
      return shorten(kept, isBefore);
    }
  }
  return cycle;
}

function prepare(pieces, options) {
  const list = Array.from(pieces);
  list.forEach((p, i) => checkBox(p, `piece ${p?.id ?? i}`));
  return { list, view: checkView(options) };
}

const cycleOf = (indexes, list, view) =>
  shorten(indexes.map((i) => list[i]), (a, b) => relateOnScreen(a, b, view) === FIRST);

// A new array with the pieces in the order to draw them, the first one first.
export function drawOrder(pieces, options = {}) {
  const { list, view } = prepare(pieces, options);
  const { before, overlapping } = graph(list, view);
  if (overlapping.length) throw new OverlapError(overlapping.map(([i, j]) => [list[i], list[j]]));
  const { order, cycle } = walk(before);
  if (cycle) throw new CycleError(cycleOf(cycle, list, view), view.overhang);
  return order.map((i) => list[i]);
}

export function findOverlaps(pieces) {
  const { list, view } = prepare(pieces, { overhang: 0 });
  return graph(list, view).overlapping.map(([i, j]) => [list[i], list[j]]);
}

// null, or pieces that each have to be drawn before the next one, and the last before the first.
export function findCycle(pieces, options = {}) {
  const { list, view } = prepare(pieces, options);
  const { cycle } = walk(graph(list, view).before);
  return cycle ? cycleOf(cycle, list, view) : null;
}
