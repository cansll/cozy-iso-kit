import test from "node:test";
import assert from "node:assert/strict";
import { createGrid } from "../src/index.js";

test("80 x 40 tiles: known points", () => {
  const g = createGrid();
  assert.deepEqual(g.toScreen(0, 0), { x: 0, y: 0 });
  assert.deepEqual(g.toScreen(1, 0), { x: 40, y: 20 });
  assert.deepEqual(g.toScreen(0, 1), { x: -40, y: 20 });
  assert.deepEqual(g.toScreen(3, 1), { x: 80, y: 80 });
  assert.deepEqual(g.toFloor(80, 80), { u: 3, v: 1 });
  assert.deepEqual(g.toFloor(-30, 5), { u: -0.25, v: 0.5 });
  assert.deepEqual(g.tileAt(-30, 5), { i: -1, j: 0 });
  assert.deepEqual(g.floorSize(4, 5), { width: 360, height: 180, originX: 200, originY: 0 });
});

test("screen and back: every tile, five points in each, three grids, three heights", () => {
  let n = 0;
  for (const options of [{}, { tileWidth: 64, originX: 200, originY: 170 }, { tileWidth: 32, tileHeight: 14, zHeight: 20 }]) {
    const g = createGrid(options);
    for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) {
      for (const [fu, fv] of [[0.5, 0.5], [0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]]) for (const z of [0, 0.75, 2]) {
        const p = g.toScreen(i + fu, j + fv, z);
        assert.deepEqual(g.tileAt(p.x, p.y, z), { i, j });
        n++;
      }
    }
  }
  assert.equal(n, 3 * 41 * 41 * 5 * 3);
});

test("the default height belongs to a camera 30 degrees above the floor", () => {
  // Turn the floor by 45 degrees, tilt the camera, and scale so that a tile is 80 px wide.
  const scale = 80 / Math.SQRT2, tilt = Math.PI / 6;
  const g = createGrid();
  assert.ok(Math.abs(scale * Math.SQRT2 * Math.sin(tilt) - g.tileHeight) < 1e-9);
  assert.ok(Math.abs(scale * Math.cos(tilt) - g.zHeight) < 1e-9);
  assert.equal(g.zHeight.toFixed(2), "48.99");
});

test("bad options are refused", () => {
  for (const o of [{ tileWidth: 0 }, { tileWidth: NaN }, { tileHeight: 80 }, { zHeight: -1 }, { originX: "a" }]) {
    assert.throws(() => createGrid(o), RangeError);
  }
});
