// Draw order of footprints, and the pairs a y-sort gets wrong.
// A piece is { id, u0, v0, u1, v1 }: its footprint in tiles, u1 and v1 are the edges nearest the viewer.
import { drawOrder, isBehind, overlaps } from "./draw_order.js";

const EPS = 1e-6;
export const MAX_PIECES = 100;

// The point a y-sort can use. Its height on screen grows with u + v.
export const POINTS = { near: "near corner", middle: "middle", far: "far corner" };
export function key(p, point) {
  if (point === "near") return p.u1 + p.v1;
  if (point === "far") return p.u0 + p.v0;
  return (p.u0 + p.v0 + p.u1 + p.v1) / 2;
}

// Two sprites can only cover each other when their footprints share screen columns.
export const shareColumns = (a, b) => a.u0 - a.v1 < b.u1 - b.v0 - EPS && b.u0 - b.v1 < a.u1 - a.v0 - EPS;

function ySort(pieces, point) {
  const order = pieces.map((p, i) => ({ p, i, k: key(p, point) }));
  return order.sort((a, b) => (Math.abs(a.k - b.k) < EPS ? a.i - b.i : a.k - b.k)).map((x) => x.p);
}

// { overlapping: [[a, b]], order: pieces back to front or null, points: { near | middle | far: { order, wrong, ties } } }
// pairs counts the pairs that share screen columns and do not overlap; overlapping footprints have no correct order.
// wrong and ties hold pairs [back, front]: y-sort draws `back` over `front`, or cannot tell.
export function check(pieces) {
  const pairs = pieces.flatMap((a, i) => pieces.slice(i + 1).map((b) => [a, b]));
  const overlapping = pairs.filter(([a, b]) => overlaps(a, b));
  const known = pairs.filter(([a, b]) => shareColumns(a, b))
    .map(([a, b]) => (isBehind(a, b) ? [a, b] : isBehind(b, a) ? [b, a] : null)).filter(Boolean);
  const by = {};
  for (const point of Object.keys(POINTS)) {
    const gap = ([back, front]) => key(front, point) - key(back, point);
    by[point] = {
      order: ySort(pieces, point),
      wrong: known.filter((p) => gap(p) < -EPS),
      ties: known.filter((p) => Math.abs(gap(p)) <= EPS),
    };
  }
  return { overlapping, pairs: known.length, order: overlapping.length ? null : drawOrder(pieces), points: by };
}

// One piece per line: name, u, v, size along u, size along v. Returns { rows, errors }.
export function parseList(text) {
  const rows = [], errors = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const parts = line.split(/[,;\t]/).map((x) => x.trim());
    const n = parts.slice(-4).map((x) => (x === "" ? NaN : Number(x)));
    const name = parts.slice(0, -4).join(" ").slice(0, 40);
    if (parts.length < 5 || !n.every(Number.isFinite)) errors.push(`Line ${i + 1}: write name, u, v, size along u, size along v.`);
    else if (n[0] < -64 || n[1] < -64 || n[0] > 64 || n[1] > 64) errors.push(`Line ${i + 1}: u and v go from -64 to 64.`);
    else if (n[2] < 0.05 || n[3] < 0.05 || n[2] > 64 || n[3] > 64) errors.push(`Line ${i + 1}: sizes go from 0.05 to 64.`);
    else rows.push({ name, u: n[0], v: n[1], su: n[2], sv: n[3] });
  });
  if (rows.length > MAX_PIECES) errors.push(`The checker takes at most ${MAX_PIECES} pieces, the list has ${rows.length}.`);
  return { rows, errors };
}

export const formatList = (rows) => rows.map((r) => [r.name.replace(/[,;\t]/g, " "), r.u, r.v, r.su, r.sv].join(", ")).join("\n");
