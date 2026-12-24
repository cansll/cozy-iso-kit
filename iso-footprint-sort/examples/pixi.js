// PixiJS 8: the place in room.order is the zIndex of the display object.
import { Room } from "../src/index.js";
import { VIEW, byNearCorner, faces, floorTiles, grid, makePieces, makeWalk } from "./scene.js";

const { Application, Container, Graphics } = PIXI;
const onePoint = document.querySelector("#one-point");

const app = new Application();
await app.init({ ...VIEW, antialias: true });
document.querySelector("#view").append(app.canvas);

function draw(shapes) {
  const graphics = new Graphics();
  for (const { color, points } of shapes) graphics.poly(points).fill(color);
  return graphics;
}

const furniture = new Container({ sortableChildren: true });
app.stage.addChild(draw(floorTiles()), furniture);

const room = new Room(makePieces(), { grid });
for (const piece of room.order) {
  piece.view = draw(faces(piece));
  piece.view.label = piece.id;
  piece.view.position.copyFrom(grid.toScreen(piece.u0, piece.v0));
  furniture.addChild(piece.view);
}

function sortFrom(first, last) {
  for (let i = first; i <= last; i++) room.order[i].view.zIndex = i;
}
sortFrom(0, room.size - 1);

const keys = { ArrowLeft: false, ArrowRight: false, ArrowUp: false, ArrowDown: false };
for (const type of ["keydown", "keyup"]) {
  addEventListener(type, (event) => {
    if (!(event.key in keys)) return;
    keys[event.key] = type === "keydown";
    event.preventDefault();
  });
}

const walk = makeWalk(room);
let wasOnePoint = false;
app.ticker.add((ticker) => {
  const result = walk(ticker.deltaMS / 1000,
    { left: keys.ArrowLeft, right: keys.ArrowRight, up: keys.ArrowUp, down: keys.ArrowDown });
  if (result.moved) {
    const walker = room.get("walker");
    walker.view.position.copyFrom(grid.toScreen(walker.u0, walker.v0));
  }
  if (onePoint.checked) {                         // the wrong way, for comparison
    byNearCorner(room.order).forEach((piece, i) => { piece.view.zIndex = i; });
    wasOnePoint = true;
  } else if (wasOnePoint) {
    sortFrom(0, room.size - 1);
    wasOnePoint = false;
  } else {
    sortFrom(result.first, result.last);          // only the pieces that changed places
  }
});

globalThis.demo = { app, room, furniture };
