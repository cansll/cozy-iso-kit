// Two rooms with a wall and a doorway between them, drawn as plain boxes.
// Walk with the arrow keys: the part of the wall that hides the walker fades.
// Needs a web server, but no sprites; see the guide.
import * as Phaser from "phaser";
import { toScreen } from "../js/iso.mjs";
import { boxOrder, doorway, fadeWalls } from "./see_through.mjs";

const ORIGIN = { x: 240, y: 130 };
const SIZE = 5, WALL_H = 104, SPEED = 1.6;

// The dividing wall, one metre at a time, so that only the metre in the way fades.
const piece = (i) => ({ id: `wall ${i}`, u0: i, v0: 2.4, z0: 0, u1: i + 1, v1: 2.55, z1: WALL_H });
export const walls = [piece(0), piece(1), ...doorway(piece(2), 2.1, 2.9, 84), piece(3), piece(4)];
export const walker = { id: "walker", u0: 1.3, v0: 1.2, z0: 0, u1: 1.7, v1: 1.6, z1: 70 };

// The three faces of a box that the viewer sees, as [colour, corners].
export function faces(b, [top, left, right]) {
  const p = (u, v, z) => { const { x, y } = toScreen(u, v, ORIGIN); return new Phaser.Math.Vector2(x, y - z); };
  return [
    [left, [p(b.u0, b.v1, b.z0), p(b.u1, b.v1, b.z0), p(b.u1, b.v1, b.z1), p(b.u0, b.v1, b.z1)]],
    [right, [p(b.u1, b.v1, b.z0), p(b.u1, b.v0, b.z0), p(b.u1, b.v0, b.z1), p(b.u1, b.v1, b.z1)]],
    [top, [p(b.u0, b.v0, b.z1), p(b.u1, b.v0, b.z1), p(b.u1, b.v1, b.z1), p(b.u0, b.v1, b.z1)]],
  ];
}
export const WALL_COLOURS = [0xf4e6c8, 0xe6d0a8, 0xc9a06c];
export const WALKER_COLOURS = [0x7da3cc, 0x3a5f8a, 0x2c4a6d];

export const settings = { fade: true };

class Rooms extends Phaser.Scene {
  create() {
    const floor = this.add.graphics();
    const points = [[0, 0], [SIZE, 0], [SIZE, SIZE], [0, SIZE]].map(([u, v]) => toScreen(u, v, ORIGIN));
    floor.fillStyle(0xfff8ec).fillPoints(points, true);
    for (const box of [...walls, walker]) box.graphics = this.add.graphics();
    this.keys = this.input.keyboard.createCursorKeys();
  }

  update(time, delta) {
    this.walk(delta / 1000);
    if (settings.fade) fadeWalls(walls, walker, delta / 1000);
    boxOrder([...walls, walker]).forEach((box, i) => {
      box.graphics.clear().setDepth(i + 1).setAlpha(box.alpha ?? 1);
      for (const [colour, corners] of faces(box, box === walker ? WALKER_COLOURS : WALL_COLOURS))
        box.graphics.fillStyle(colour).fillPoints(corners, true);
    });
  }

  walk(seconds) {
    const right = this.keys.right.isDown - this.keys.left.isDown;
    const down = this.keys.down.isDown - this.keys.up.isDown;
    if (!right && !down) return;
    const du = down + right, dv = down - right;
    const step = SPEED * seconds / Math.hypot(du, dv);
    if (!moveWalker(du * step, dv * step)) moveWalker(du * step, 0) || moveWalker(0, dv * step);
  }
}

// The walker bumps into the posts and the walls, and passes below the lintel.
export function moveWalker(du, dv) {
  const next = { ...walker, u0: walker.u0 + du, v0: walker.v0 + dv, u1: walker.u1 + du, v1: walker.v1 + dv };
  if (next.u0 < 0 || next.v0 < 0 || next.u1 > SIZE || next.v1 > SIZE) return false;
  const hit = (w) => next.u0 < w.u1 && w.u0 < next.u1 && next.v0 < w.v1 && w.v0 < next.v1
    && next.z0 < w.z1 && w.z0 < next.z1;
  if (walls.some(hit)) return false;
  Object.assign(walker, next);
  return true;
}

export const game = new Phaser.Game({
  width: 480, height: 340, zoom: 2, backgroundColor: "#fcf0e0", scene: Rooms,
});
