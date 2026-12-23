// Draw order for pieces that stand on the floor and do not overlap there.

// region: behind
// A piece is { id, u0, v0, u1, v1 }: its footprint in metres.
// u1 and v1 are the edges nearest the viewer.
const EPS = 1e-6;   // tolerance for pieces that touch

// true when a has to be drawn before b.
export function isBehind(a, b) {
  const backU = a.u1 <= b.u0 + EPS;   // a ends before b starts along u
  const backV = a.v1 <= b.v0 + EPS;   // a ends before b starts along v
  const frontU = b.u1 <= a.u0 + EPS;
  const frontV = b.v1 <= a.v0 + EPS;
  // behind on one axis, in front on the other: side by side, order is free
  return (backU && !frontV) || (backV && !frontU);
}
// endregion

// region: overlap
export function overlaps(a, b) {
  return a.u0 < b.u1 - EPS && b.u0 < a.u1 - EPS
    && a.v0 < b.v1 - EPS && b.v0 < a.v1 - EPS;
}
// endregion

// region: sort
export function drawOrder(pieces) {
  pieces.forEach((a, i) => {
    for (const b of pieces.slice(i + 1))
      if (overlaps(a, b)) throw new Error(`footprints overlap: ${a.id} and ${b.id}`);
  });
  const order = [];
  const state = new Map();            // undefined, "open" or "done"
  const visit = (p) => {
    if (state.get(p) === "done") return;
    if (state.get(p) === "open") throw new Error(`no draw order around ${p.id}`);
    state.set(p, "open");
    for (const q of pieces) if (q !== p && isBehind(q, p)) visit(q);
    state.set(p, "done");
    order.push(p);
  };
  pieces.forEach(visit);
  return order;
}
// endregion
