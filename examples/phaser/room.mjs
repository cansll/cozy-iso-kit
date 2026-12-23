// The living room in Phaser 3, with a marker that walks between the furniture.
// Needs the free set in examples/iso_set/ and a web server; see the guide.

// region: load
import * as Phaser from "phaser";
import { drawOrder, overlaps } from "../js/draw_order.mjs";
import { toScreen } from "../js/iso.mjs";

const SET = "../iso_set/";
const ORIGIN = { x: 240, y: 113 };   // screen position of floor point (0, 0)

const json = async (url) => (await fetch(url)).json();
const [pack, room] = await Promise.all(
  [json(`${SET}pack.json`), json("../living_room.json")]);

// "coffee-table_sw" -> its entry in pack.json
const views = new Map(pack.objects.flatMap((o) =>
  Object.entries(o.views).map(([facing, view]) => [`${o.id}_${facing}`, view])));
// endregion

// region: scene
class Room extends Phaser.Scene {
  preload() {
    for (const [key, view] of views) this.load.image(key, SET + view.file);
  }

  create() {
    // Depth 0: walls, floor and rug, in the order they are added.
    for (const [key, u, v] of [...room.walls, ...room.wall_details])
      put(this, key, u, v);
    for (let u = 0; u < room.size[0]; u++)
      for (let v = 0; v < room.size[1]; v++) put(this, room.floor, u, v);
    for (const [key, u, v] of room.rugs) put(this, key, u, v);

    this.pieces = room.furniture.map(([key, u, v]) => put(this, key, u, v));
    for (const [key, u, v, on, lift] of room.props) {
      const table = this.pieces.find((p) => p.id === on);
      table.props.push(put(this, key, u, v, lift).image);
    }

    addWalker(this, 3.4, 4.2);
    sortPieces(this.pieces);
  }

  update(time, delta) {
    walk(this, delta / 1000);
  }
}
// endregion

// region: put
// Puts a sprite on the floor. (u, v) is its corner farthest from the viewer.
function put(scene, key, u, v, lift = 0) {
  const view = views.get(key);
  const [left, right] = view.footprint_cm;
  const u1 = u + left / 100, v1 = v + right / 100;   // the corner nearest the viewer
  const { x, y } = toScreen(u1, v1, ORIGIN);
  const image = scene.add.image(Math.round(x), Math.round(y) - lift, key)
    .setDisplayOrigin(view.anchor_x, view.anchor_y);
  return { id: key, image, props: [], u0: u, v0: v, u1, v1 };
}
// endregion

// region: turn
// Shows another view of a piece, for example "armchair_sw". Its far corner stays.
export function turn(piece, key) {
  const { anchor_x, anchor_y, footprint_cm: [left, right] } = views.get(key);
  const u1 = piece.u0 + left / 100, v1 = piece.v0 + right / 100;
  const { x, y } = toScreen(u1, v1, ORIGIN);
  piece.image.setTexture(key).setDisplayOrigin(anchor_x, anchor_y)
    .setPosition(Math.round(x), Math.round(y));
  Object.assign(piece, { id: key, u1, v1 });
}
// endregion

// region: sort
export function sortPieces(pieces) {
  drawOrder(pieces).forEach((piece, i) => {
    piece.image.setDepth(i + 1);
    for (const prop of piece.props) prop.setDepth(i + 1);   // added later, so on top
  });
}
// endregion

// region: walker
const BODY = 0.4;    // metres, a square footprint

function addWalker(scene, u, v) {
  // A plain marker. Use your character sprite, with its origin between the feet.
  const image = scene.add.rectangle(0, 0, 16, 56, 0x3a5f8a).setOrigin(0.5, 1);
  scene.walker = { id: "walker", image, props: [] };
  scene.pieces.push(scene.walker);
  scene.keys = scene.input.keyboard.createCursorKeys();
  moveWalker(scene, u, v);
}

// (u, v) is the middle of the footprint. Returns false if something is in the way.
export function moveWalker(scene, u, v) {
  const h = BODY / 2;
  const box = { u0: u - h, v0: v - h, u1: u + h, v1: v + h };
  if (box.u0 < 0 || box.v0 < 0 || box.u1 > room.size[0] || box.v1 > room.size[1])
    return false;
  if (scene.pieces.some((p) => p !== scene.walker && overlaps(p, box))) return false;
  const { x, y } = toScreen(u, v, ORIGIN);
  scene.walker.image.setPosition(Math.round(x), Math.round(y));
  Object.assign(scene.walker, box, { u, v });
  return true;
}
// endregion

// region: walk
const SPEED = 1.6;   // metres per second

function walk(scene, seconds) {
  const { keys, walker } = scene;
  const right = keys.right.isDown - keys.left.isDown;
  const down = keys.down.isDown - keys.up.isDown;
  if (!right && !down) return;
  // Right on screen is +u -v, down on screen is +u +v.
  const du = down + right, dv = down - right;
  const step = SPEED * seconds / Math.hypot(du, dv);
  const u = walker.u + du * step, v = walker.v + dv * step;
  // The whole step, or one axis of it: the walker slides along the furniture.
  if (moveWalker(scene, u, v) || moveWalker(scene, u, walker.v)
    || moveWalker(scene, walker.u, v)) sortPieces(scene.pieces);
}
// endregion

// region: game
export const game = new Phaser.Game({
  width: 480, height: 320, zoom: 2,
  pixelArt: true,    // nearest-neighbour scaling
  backgroundColor: "#fcf0e0",
  scene: Room,
});
// endregion
