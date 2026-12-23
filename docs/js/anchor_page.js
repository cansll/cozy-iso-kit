// The page of the anchor and footprint finder. Files are read here and go nowhere else.
import { $, complaints, copyButtons, onWidth, output, read, say } from "./ui.js";
import { footprintPolygon, godotText, isId, LIMITS, measure, nameParts, packText, phaserText, pngSize, suggest, suggestHeight } from "./anchor.js";

const canvas = $("stage-canvas"), stage = $("stage"), form = $("anchor-form");
const NUMBERS = ["ax", "ay", "left", "right", "height"];
const sprites = [];
let now = null, tileW = 80, layout = null, drag = null;

/* ---------------------------------------------------------------- files */

async function pixels(blob) {
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none" });
  const c = document.createElement("canvas");
  [c.width, c.height] = [bitmap.width, bitmap.height];
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { c, rgba: ctx.getImageData(0, 0, c.width, c.height).data };
}

async function load(file) {
  if (sprites.length >= LIMITS.files) throw new Error(`the finder holds at most ${LIMITS.files} pictures`);
  if (file.size > LIMITS.bytes) throw new Error(`the file is larger than ${LIMITS.bytes / 1024 / 1024} MB`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const size = pngSize(bytes);
  let picture;
  try { picture = await pixels(new Blob([bytes], { type: "image/png" })); } catch { throw new Error("the picture in the file is damaged"); }
  if (picture.c.width !== size.w || picture.c.height !== size.h) throw new Error("the picture in the file is damaged");
  return add(file.name, picture);
}

function add(file, { c, rgba }) {
  const found = measure(rgba, c.width, c.height);
  if (!found) throw new Error("every pixel of the picture is transparent");
  const s = { file, ...nameParts(file), w: c.width, h: c.height, picture: c, found };
  start(s);
  sprites.push(s);
  return s;
}

// `own` names the measures the user has changed. They stay when the tile changes; the others are suggested again.
function start(s) {
  Object.assign(s, suggested(s), { own: new Set() });
}
function suggested(s) {
  const { anchor, footprint } = suggest(s.found, tileW);
  return { anchor, footprint, height: suggestHeight(s.found, anchor, footprint, tileW) };
}
function followTile(s) {
  const { footprint, height } = suggested(s);       // the anchor is a pixel, whatever the tile is
  s.footprint = footprint.map((cm, i) => (s.own.has(["left", "right"][i]) ? s.footprint[i] : cm));
  if (!s.own.has("height")) s.height = height;
}

async function take(files) {
  const problems = [];
  let last = null;
  for (const f of files) {
    try { last = await load(f); } catch (e) { problems.push(`${f.name} was not loaded: ${e.message}.`); }
  }
  say($("file-problem"), problems.slice(0, 5).join(" ") + (problems.length > 5 ? ` And ${problems.length - 5} more.` : ""));
  if (sprites.includes(last)) show(last);
}

// A plain box, 1.5 x 1 tiles, to try the finder without a file.
function testBox() {
  const c = document.createElement("canvas"), t = tileW / 4, up = tileW / 2;
  [c.width, c.height] = [5 * t, 2.5 * t + up];
  const ctx = c.getContext("2d", { willReadFrequently: true }), anchor = { x: 3 * t, y: c.height };
  const face = (color, list) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of list) ctx.lineTo(anchor.x + x * t, anchor.y - y);
    ctx.fill();
  };
  face("#b98a5a", [[0, 0], [-3, 1.5 * t], [-3, 1.5 * t + up], [0, up]]);
  face("#94683f", [[0, 0], [2, t], [2, t + up], [0, up]]);
  face("#d9b384", [[0, up], [-3, 1.5 * t + up], [-1, 2.5 * t + up], [2, t + up]]);
  const box = add("test-box_sw.png", { c, rgba: ctx.getImageData(0, 0, c.width, c.height).data });
  say($("file-problem"), "");
  show(box);
}

/* ---------------------------------------------------------------- showing */

// Only here does `now` change, so that the fields always hold the numbers of the picture they are written to.
function turnTo(s) {
  now = s;
  drag = null;
  if (now) changed();
}

function show(s) {
  $("work").hidden = !s;
  $("sprite").replaceChildren(...sprites.map((x, i) => new Option(x.file, i)));
  $("sprite").value = sprites.indexOf(s);
  turnTo(s);
}

function fill() {
  const values = { ax: now.anchor.x, ay: now.anchor.y, left: now.footprint[0], right: now.footprint[1], height: now.height };
  for (const id of NUMBERS) {
    $(id).value = values[id];
    $(id).setAttribute("aria-invalid", "false");
  }
  $("object").value = now.id;
  $("view").value = now.view;
}

function result() {
  const wrong = [];
  $("object").setAttribute("aria-invalid", String(!isId(now.id)));
  for (const s of sprites) if (!isId(s.id)) wrong.push(`${s.file}: a name has lowercase letters, digits and single hyphens, such as big-crate.`);
  const seen = new Map();
  for (const s of sprites) {
    const k = `${s.id}_${s.view}`;
    if (seen.has(k)) wrong.push(`${seen.get(k)} and ${s.file} have the same name and view; pack.json holds one of each.`);
    else seen.set(k, s.file);
  }
  const fields = complaints(form);
  say($("problem"), [fields, ...wrong].filter(Boolean).join(" "));
  output("pack", wrong.length ? "" : packText(sprites, tileW));
  output("godot", godotText(now, tileW));
  output("phaser", phaserText(now, tileW));
  for (const id of ["pack", "godot", "phaser"]) document.querySelector(`[data-copy="${id}"]`).disabled = Boolean(fields) || !$(id).value;
  draw();
}

function draw() {
  if (!now || !stage.clientWidth) return;
  const width = stage.clientWidth, edge = 28, polygon = footprintPolygon(now.footprint, tileW).map((p) => ({ x: p.x + now.anchor.x, y: p.y + now.anchor.y }));
  if (!drag) {
    const xs = [0, now.w, ...polygon.map((p) => p.x)], ys = [0, now.h, ...polygon.map((p) => p.y)];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const fit = Math.min((width - 2 * edge) / (x1 - x0), 420 / (y1 - y0), 8), scale = fit >= 1 ? Math.floor(fit) : fit;
    layout = { scale, x: Math.round(width / 2 - (x0 + x1) / 2 * scale), y: Math.round(edge - y0 * scale), height: Math.ceil((y1 - y0) * scale) + 2 * edge };
  }
  const { scale, x, y, height } = layout, dpr = window.devicePixelRatio || 1;
  const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
  if (canvas.width !== w || canvas.height !== h) { [canvas.width, canvas.height] = [w, h]; canvas.style.height = `${height}px`; }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = scale < 1;
  ctx.drawImage(now.picture, x, y, now.w * scale, now.h * scale);
  const css = getComputedStyle(stage);
  const at = (p) => [x + p.x * scale, y + p.y * scale];
  ctx.beginPath();
  for (const p of polygon) ctx.lineTo(...at(p));
  ctx.closePath();
  for (const [color, wide] of [[css.getPropertyValue("--halo"), 5], [css.getPropertyValue("--mark"), 2]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = wide;
    ctx.stroke();
  }
  canvas.setAttribute("aria-label", `${now.file} with its footprint drawn over it`);
  const handle = (id, p, text) => {
    const b = $(id), [hx, hy] = at(p);
    b.style.left = `${hx}px`;
    b.style.top = `${hy}px`;
    b.setAttribute("aria-label", text);
  };
  handle("h-anchor", polygon[0], `Anchor, pixel ${now.anchor.x}, ${now.anchor.y}. Move with the arrow keys.`);
  handle("h-left", polygon[1], `Left footprint edge, ${now.footprint[0]} cm. Change with the arrow keys.`);
  handle("h-right", polygon[3], `Right footprint edge, ${now.footprint[1]} cm. Change with the arrow keys.`);
}

/* ---------------------------------------------------------------- changing */

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x)) + 0;
function setAnchor(x, y) {
  now.anchor = { x: clamp(Math.round(x), -LIMITS.side, 2 * LIMITS.side), y: clamp(Math.round(y), -LIMITS.side, 2 * LIMITS.side) };
}
function setEdge(side, cm) {
  const to = clamp(Math.round(cm / 5) * 5, 5, 6400);
  if (to === now.footprint[side]) return;
  now.own.add(side ? "right" : "left");
  now.footprint = now.footprint.map((c, i) => (i === side ? to : c));
}
function changed() {
  fill();
  result();
}

for (const [id, side] of [["h-anchor", null], ["h-left", 0], ["h-right", 1]]) {
  const b = $(id);
  b.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    b.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, anchor: now.anchor, footprint: now.footprint };
  });
  b.addEventListener("pointermove", (e) => {
    if (drag?.id !== e.pointerId) return;
    const dx = (e.clientX - drag.x) / layout.scale, dy = (e.clientY - drag.y) / layout.scale;
    if (side === null) setAnchor(drag.anchor.x + dx, drag.anchor.y + dy);
    else {
      // the part of the movement that runs along the floor edge, which goes 2 px across for 1 px up
      const across = ((side ? 2 : -2) * dx - dy) * 2 / 5;
      setEdge(side, drag.footprint[side] + across * 200 / tileW);
    }
    changed();
  });
  for (const end of ["pointerup", "pointercancel"]) b.addEventListener(end, () => { if (drag) { drag = null; draw(); } });
  b.addEventListener("keydown", (e) => {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
    if (!dx && !dy) return;
    e.preventDefault();
    const k = e.shiftKey ? 10 : 1;
    if (side === null) setAnchor(now.anchor.x + dx * k, now.anchor.y + dy * k);
    else setEdge(side, now.footprint[side] + 5 * k * (dy ? -dy : side ? dx : -dx));
    changed();
  });
}

form.addEventListener("input", (e) => {
  if (e.target.id === "sprite" || !now) return;
  const n = Object.fromEntries(NUMBERS.map((id) => [id, read($(id))])), id = e.target.id;
  if (["left", "right", "height"].includes(id) && n[id] !== null) now.own.add(id);
  if (n.ax !== null && n.ay !== null) now.anchor = { x: n.ax, y: n.ay };
  now.footprint = [n.left ?? now.footprint[0], n.right ?? now.footprint[1]];
  now.height = n.height ?? now.height;
  now.id = $("object").value.trim();
  now.view = $("view").value;
  result();
});
function readTile() {
  const w = read($("tile")), ok = w !== null && w % 4 === 0;
  $("tile").setAttribute("aria-invalid", String(!ok));
  say($("tile-problem"), ok ? "" : "The tile width is a multiple of 4 from 16 to 512. The height is half of it.");
  if (!ok) return;
  tileW = w;
  sprites.forEach(followTile);
  if (now) changed();
}
$("tile").addEventListener("input", readTile);
$("sprite").addEventListener("change", (e) => { turnTo(sprites[Number(e.target.value)]); });
$("guess").addEventListener("click", () => { start(now); changed(); });
$("remove").addEventListener("click", () => {
  sprites.splice(sprites.indexOf(now), 1);
  show(sprites[0] ?? null);
  if (!now) $("files").focus();
});
$("box").addEventListener("click", testBox);
$("files").addEventListener("change", async (e) => {
  const files = [...e.target.files];
  e.target.value = "";                             // the same file can be chosen again
  await take(files);
});
for (const type of ["dragover", "drop"]) {
  document.addEventListener(type, (e) => {
    if (![...e.dataTransfer.types].includes("Files")) return;
    e.preventDefault();                            // the browser would leave the page and open the file
    if (type === "drop") take([...e.dataTransfer.files]);
  });
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);
onWidth(stage, draw);
copyButtons();
readTile();                                        // some browsers keep the old number on a reload
