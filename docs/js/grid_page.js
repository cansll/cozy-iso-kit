// The page of the grid converter.
import { $, complaints, copyButtons, onWidth, output, points, read, say, svg } from "./ui.js";
import { angles, floorBox, godotText, num, phaserText, tileAt, tiledText, toFloor, toScreen } from "./grid.js";

const form = $("grid-form"), picture = $("grid-picture");
let state = null, view = null;

function update() {
  const get = (id) => read($(id));
  const n = Object.fromEntries(["w", "h", "ox", "oy", "nu", "nv", "u", "v", "x", "y"].map((id) => [id, get(id)]));
  say($("problem"), complaints(form));
  const known = (...ids) => ids.every((id) => n[id] !== null);
  if (!known("w", "h", "ox", "oy", "nu", "nv")) return;
  const tile = { w: n.w, h: n.h }, origin = { x: n.ox, y: n.oy }, size = { nU: n.nu, nV: n.nv };
  $("preset").value = [...$("preset").options].some((o) => o.value === `${n.w}x${n.h}`) ? `${n.w}x${n.h}` : "";

  const xy = (p) => `(${num(p.x)}, ${num(p.y)})`;
  if (known("u", "v")) {
    const back = toScreen(n.u, n.v, tile, origin), middle = toScreen(n.u + 0.5, n.v + 0.5, tile, origin);
    say($("to-screen"), `Floor point (${num(n.u)}, ${num(n.v)}) is at pixel ${xy(back)}. The middle of the tile that starts at that point is at pixel ${xy(middle)}.`);
  }
  if (known("x", "y")) {
    const p = toFloor(n.x, n.y, tile, origin), t = tileAt(n.x, n.y, tile, origin);
    const inside = t.i >= 0 && t.j >= 0 && t.i < size.nU && t.j < size.nV;
    say($("to-tile"), `Pixel (${num(n.x)}, ${num(n.y)}) is floor point (${num(p.u)}, ${num(p.v)}), on tile (${t.i}, ${t.j})${inside ? "" : ", outside the floor"}.`);
  }
  const box = floorBox(size.nU, size.nV, tile), a = angles(tile);
  say($("facts"), `The floor is ${num(box.width)} x ${num(box.height)} px. With its top left at (0, 0), the origin is ${xy(box.origin)}. `
    + `Floor edges run at ${a.edge.toFixed(2)}° on screen${a.camera === null ? "" : `, as for an orthographic camera ${a.camera.toFixed(2)}° above the floor`}. `
    + (tile.w === 2 * tile.h ? "This is a 2:1 tile." : "This is not a 2:1 tile.")
    + (tile.w % 2 || tile.h % 2 ? " An odd width or height puts tiles on half pixels; use even numbers for pixel art." : ""));
  output("godot", godotText(tile, origin, size));
  output("tiled", tiledText(tile, origin, size));
  output("phaser", phaserText(tile, origin, size));
  state = { tile, origin, size, mark: known("x", "y") ? tileAt(n.x, n.y, tile, origin) : null };
  draw();
}

// The floor, scaled to the width of the page, with the tile of the pixel fields marked.
function draw() {
  if (!state) return;
  const { tile, origin, size, mark } = state, edge = 24;
  const width = picture.clientWidth || 480, box = floorBox(size.nU, size.nV, tile);
  const scale = Math.min((width - 2 * edge) / box.width, 360 / box.height, 4);
  const height = Math.ceil(box.height * scale) + 2 * edge;
  const start = { x: width / 2 + (box.origin.x - box.width / 2) * scale, y: edge };
  const p = (u, v) => toScreen(u, v, { w: tile.w * scale, h: tile.h * scale }, start);
  view = { scale, start, origin };
  picture.setAttribute("viewBox", `0 0 ${width} ${height}`);
  picture.setAttribute("height", height);
  const parts = [svg("polygon", { class: "ground", points: points([p(0, 0), p(size.nU, 0), p(size.nU, size.nV), p(0, size.nV)]) })];
  const line = (a, b) => parts.push(svg("line", { class: "rule", x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
  for (let i = 1; i < size.nU; i++) line(p(i, 0), p(i, size.nV));
  for (let j = 1; j < size.nV; j++) line(p(0, j), p(size.nU, j));
  if (mark && mark.i >= 0 && mark.j >= 0 && mark.i < size.nU && mark.j < size.nV) {
    parts.push(svg("polygon", { class: "mark-tile", points: points([p(mark.i, mark.j), p(mark.i + 1, mark.j), p(mark.i + 1, mark.j + 1), p(mark.i, mark.j + 1)]) }));
  }
  const u = p(size.nU / 2, 0), v = p(0, size.nV / 2);
  parts.push(svg("text", { x: u.x + 10, y: u.y - 6 }, "u"), svg("text", { x: v.x - 18, y: v.y - 6 }, "v"));
  parts.push(svg("circle", { class: "dot", cx: start.x, cy: start.y, r: 4 }));
  picture.replaceChildren(...parts);
}

picture.addEventListener("click", (e) => {
  if (!view) return;
  const r = picture.getBoundingClientRect();
  $("x").value = Math.floor((e.clientX - r.left - view.start.x) / view.scale + view.origin.x);
  $("y").value = Math.floor((e.clientY - r.top - view.start.y) / view.scale + view.origin.y);
  update();
});
$("preset").addEventListener("input", (e) => {       // before the event reaches the form, which reads the fields
  if (e.target.value) [$("w").value, $("h").value] = e.target.value.split("x");
});
form.addEventListener("input", update);
onWidth(picture, draw);
copyButtons();
update();
