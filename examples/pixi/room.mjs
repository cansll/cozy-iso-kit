// The living room in PixiJS 8. Drag the furniture with the mouse.
// Needs the free set in examples/iso_set/ and a web server; see the guide.

// region: load
import { Application, Assets, Container, Sprite, TextureSource } from "pixi.js";
import { drawOrder, overlaps } from "../js/draw_order.mjs";
import { toFloor, toScreen } from "../js/iso.mjs";

const SET = "../iso_set/";
TextureSource.defaultOptions.scaleMode = "nearest";   // before the first texture

const app = new Application();
await app.init({ width: 480, height: 320, background: "#fcf0e0" });
document.body.append(app.canvas);

const json = async (url) => (await fetch(url)).json();
const [pack, room] = await Promise.all(
  [json(`${SET}pack.json`), json("../living_room.json")]);

// "coffee-table_sw" -> its entry in pack.json, with the loaded texture
const views = new Map();
for (const object of pack.objects)
  for (const [facing, view] of Object.entries(object.views))
    views.set(`${object.id}_${facing}`, view);
await Promise.all([...views.values()].map(async (view) => {
  view.texture = await Assets.load(SET + view.file);
}));
// endregion

// region: sprite
function makeSprite(key) {
  const view = views.get(key);
  const sprite = new Sprite(view.texture);
  sprite.label = key;      // read again for the hit area
  // anchor is a fraction of the image, so divide the pixel by the image size
  sprite.anchor.set(view.anchor_x / view.w, view.anchor_y / view.h);
  return sprite;
}
// endregion

// region: put
// A piece is a container at the floor corner nearest the viewer.
// (u, v) is the corner farthest from the viewer.
function put(layer, key, u, v) {
  const [left, right] = views.get(key).footprint_cm;
  const node = new Container();
  node.addChild(makeSprite(key));
  layer.addChild(node);
  const piece = { id: key, node, du: left / 100, dv: right / 100 };
  moveTo(piece, u, v);
  return piece;
}

function moveTo(piece, u, v) {
  Object.assign(piece, { u0: u, v0: v, u1: u + piece.du, v1: v + piece.dv });
  const { x, y } = toScreen(piece.u1, piece.v1);
  piece.node.position.set(Math.round(x), Math.round(y));
}
// endregion

// region: prop
// A prop is a child of the piece it stands on.
// It moves with that piece and is drawn right after it.
function putOn(piece, key, u, v, lift) {
  const [left, right] = views.get(key).footprint_cm;
  const { x, y } = toScreen(u + left / 100 - piece.u1, v + right / 100 - piece.v1);
  const sprite = makeSprite(key);
  sprite.position.set(Math.round(x), Math.round(y) - lift);
  piece.node.addChild(sprite);
}
// endregion

// region: room
const world = new Container({ x: 240, y: 113 });    // floor point (0, 0)
const back = new Container(), furniture = new Container();
world.addChild(back, furniture);
app.stage.addChild(world);

for (const [key, u, v] of [...room.walls, ...room.wall_details]) put(back, key, u, v);
for (let u = 0; u < room.size[0]; u++)
  for (let v = 0; v < room.size[1]; v++) put(back, room.floor, u, v);
for (const [key, u, v] of room.rugs) put(back, key, u, v);

export const pieces = room.furniture.map(([key, u, v]) => put(furniture, key, u, v));
for (const [key, u, v, on, lift] of room.props)
  putOn(pieces.find((p) => p.id === on), key, u, v, lift);
sortPieces();
// endregion

// region: sort
function sortPieces() {
  drawOrder(pieces).forEach((piece, i) => { piece.node.zIndex = i; });
}
// endregion

// region: hit
// Without this a click on the empty corner of an image would hit the piece.
const canvas = new OffscreenCanvas(1, 1);
const context = canvas.getContext("2d", { willReadFrequently: true });

function visibleArea(key) {
  const { w, h, anchor_x, anchor_y, texture } = views.get(key);
  canvas.width = w;                         // setting a size also clears the canvas
  canvas.height = h;
  context.drawImage(texture.source.resource, 0, 0);
  const { data } = context.getImageData(0, 0, w, h);
  return {
    contains(x, y) {                        // measured from the anchor
      const i = Math.floor(x) + anchor_x, j = Math.floor(y) + anchor_y;
      return i >= 0 && j >= 0 && i < w && j < h && data[(j * w + i) * 4 + 3] > 0;
    },
  };
}
// endregion

// region: drag
const snap = (metres) => Math.round(metres * 20) / 20;     // 5 cm, whole pixels

let held = null;
for (const piece of pieces) {
  piece.node.eventMode = "static";
  piece.node.cursor = "grab";
  for (const sprite of piece.node.children) sprite.hitArea = visibleArea(sprite.label);
  piece.node.on("pointerdown", (event) => {
    const p = world.toLocal(event.global), at = toFloor(p.x, p.y);
    held = { piece, du: piece.u0 - at.u, dv: piece.v0 - at.v };
  });
}

app.stage.eventMode = "static";
app.stage.hitArea = app.screen;
app.stage.on("globalpointermove", (event) => {
  if (!held) return;
  const p = world.toLocal(event.global), at = toFloor(p.x, p.y);
  tryMove(held.piece, snap(at.u + held.du), snap(at.v + held.dv));
});
for (const end of ["pointerup", "pointerupoutside"])
  app.stage.on(end, () => { held = null; });
// endregion

// region: try-move
// Moves a piece only if it stays in the room and off the other footprints.
export function tryMove(piece, u, v) {
  const box = { u0: u, v0: v, u1: u + piece.du, v1: v + piece.dv };
  const inside = u >= 0 && v >= 0 && box.u1 <= room.size[0] && box.v1 <= room.size[1];
  if (!inside || pieces.some((p) => p !== piece && overlaps(p, box))) return false;
  moveTo(piece, u, v);
  sortPieces();
  return true;
}
// endregion

export { app, world };
