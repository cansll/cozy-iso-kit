// Walls, doorways and a walker: what hides what, on an 80 x 40 px grid.
// Plain functions without an engine; doorway.mjs uses them in Phaser.
//
// A box is { id, u0, v0, z0, u1, v1, z1 }: metres on the floor, pixels of height.

// region: hides-point
// A step of one metre along u and v towards the viewer is 40 px down on screen.
// 40 px of height take it back up, so all points (u + t, v + t, z + 40 * t)
// are the same pixel, and a larger t is nearer to the viewer.
const RISE = 40;

// true when the box covers the floor point (u, v) at height z.
export function hidesPoint(box, u, v, z) {
  const enter = Math.max(box.u0 - u, box.v0 - v, (box.z0 - z) / RISE, 0);
  const leave = Math.min(box.u1 - u, box.v1 - v, (box.z1 - z) / RISE);
  return enter < leave;
}
// endregion

// region: hidden-share
// Nine points: left edge, middle and right edge of the walker as it is seen,
// each near the feet, half way up and near the head.
function bodyPoints(w) {
  const h = w.z1 - w.z0;
  const middle = [(w.u0 + w.u1) / 2, (w.v0 + w.v1) / 2];
  return [[w.u0, w.v1], middle, [w.u1, w.v0]].flatMap(([u, v]) =>
    [0.1, 0.5, 0.9].map((k) => [u, v, w.z0 + h * k]));
}

// 0 when the walker is in full view, 1 when the boxes hide all nine points.
export function hiddenShare(boxes, walker) {
  const points = bodyPoints(walker);
  const hidden = points.filter((p) => boxes.some((box) => hidesPoint(box, ...p)));
  return hidden.length / points.length;
}
// endregion

// region: fade
// Call it every frame. `alpha` is kept on each box; give it to its sprite.
export function fadeWalls(walls, walker, seconds) {
  for (const wall of walls) {
    const target = hiddenShare([wall], walker) > 0 ? 0.3 : 1;
    const step = 4 * seconds;                 // from solid to faded in about 0.2 s
    const alpha = wall.alpha ?? 1;
    wall.alpha = alpha < target ? Math.min(target, alpha + step)
      : Math.max(target, alpha - step);
  }
}
// endregion

// region: doorway
// Cuts a doorway into a wall that runs along u: two posts and the lintel above.
// `from` and `to` are the sides of the opening in metres, `clear` its height in px.
export function doorway(wall, from, to, clear) {
  return [
    { ...wall, id: `${wall.id} left post`, u1: from },
    { ...wall, id: `${wall.id} right post`, u0: to },
    { ...wall, id: `${wall.id} lintel`, u0: from, u1: to, z0: clear },
  ];
}
// endregion

// region: order
const EPS = 1e-6;    // tolerance for boxes that touch

// true when a has to be drawn before b.
// near and far: the shortest and the longest step towards the viewer, in metres,
// that leads from a point of a to a point of b. Without such a step the boxes
// share no pixel, and their order is free.
export function isBehindOrBelow(a, b) {
  const near = Math.max(b.u0 - a.u1, b.v0 - a.v1, (b.z0 - a.z1) / RISE);
  const far = Math.min(b.u1 - a.u0, b.v1 - a.v0, (b.z1 - a.z0) / RISE);
  return near > -EPS && far - near > EPS;
}

// Throws an error if boxes hide one another in a circle.
export function boxOrder(boxes) {
  const order = [];
  const state = new Map();            // undefined, "open" or "done"
  const visit = (p) => {
    if (state.get(p) === "done") return;
    if (state.get(p) === "open") throw new Error(`no draw order around ${p.id}`);
    state.set(p, "open");
    for (const q of boxes) if (q !== p && isBehindOrBelow(q, p)) visit(q);
    state.set(p, "done");
    order.push(p);
  };
  boxes.forEach(visit);
  return order;
}
// endregion
