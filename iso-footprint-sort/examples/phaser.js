// Phaser 3: the place in room.order is the depth of the game object.
import { Room } from "../src/index.js";
import { VIEW, byNearCorner, faces, floorTiles, grid, makePieces, makeWalk } from "./scene.js";

const onePoint = document.querySelector("#one-point");

function draw(graphics, shapes) {
  for (const { color, points } of shapes) graphics.fillStyle(color).fillPoints(points, true);
}

class RoomScene extends Phaser.Scene {
  create() {
    draw(this.add.graphics().setDepth(-1), floorTiles());

    this.room = new Room(makePieces(), { grid });
    for (const piece of this.room.order) {
      const { x, y } = grid.toScreen(piece.u0, piece.v0);
      piece.view = this.add.graphics({ x, y }).setName(piece.id);
      draw(piece.view, faces(piece));
    }
    this.sortFrom(0, this.room.size - 1);

    this.walk = makeWalk(this.room);
    this.keys = this.input.keyboard.createCursorKeys();
  }

  sortFrom(first, last) {
    for (let i = first; i <= last; i++) this.room.order[i].view.setDepth(i);
  }

  update(time, delta) {
    const { left, right, up, down } = this.keys;
    const result = this.walk(delta / 1000, { left: left.isDown, right: right.isDown, up: up.isDown, down: down.isDown });
    if (result.moved) {
      const walker = this.room.get("walker"), { x, y } = grid.toScreen(walker.u0, walker.v0);
      walker.view.setPosition(x, y);
    }
    if (onePoint.checked) {                       // the wrong way, for comparison
      byNearCorner(this.room.order).forEach((piece, i) => piece.view.setDepth(i));
      this.wasOnePoint = true;
    } else if (this.wasOnePoint) {
      this.sortFrom(0, this.room.size - 1);
      this.wasOnePoint = false;
    } else {
      this.sortFrom(result.first, result.last);   // only the pieces that changed places
    }
  }
}

globalThis.game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "view",
  width: VIEW.width,
  height: VIEW.height,
  backgroundColor: VIEW.background,
  scene: RoomScene,
});
