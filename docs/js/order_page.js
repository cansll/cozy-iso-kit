// The page of the draw order checker.
import { $, complaints, copyButtons, onWidth, output, points, read, say, svg } from "./ui.js";
import { toScreen } from "./grid.js";
import { check, formatList, MAX_PIECES, parseList, POINTS } from "./order.js";

const EXAMPLES = {
  bench: "bench, 0, 0.5, 3, 0.5\nfront stool, 0, 1.1, 0.4, 0.4\nback stool, 2.5, 0, 0.4, 0.4",
  table: "table, 0.6, 0.6, 1.8, 0.9\nchair 1, 0.8, 0.1, 0.45, 0.45\nchair 2, 1.7, 0.1, 0.45, 0.45\nchair 3, 0.8, 1.55, 0.45, 0.45\nchair 4, 1.7, 1.55, 0.45, 0.45",
  crates: "crate 1, 0, 0, 1, 1\ncrate 2, 1.5, 0.5, 1, 1\ncrate 3, 0.2, 1.3, 1, 1\ncrate 4, 1.4, 1.8, 1, 1",
};
const FIELDS = [["u", "u", -64, 64], ["v", "v", -64, 64], ["su", "size u", 0.05, 64], ["sv", "size v", 0.05, 64]];
const TALL = 0.35;                                  // height of the drawn boxes, in tile widths
const list = $("pieces");
let rows = [], result = null, pieces = [], drag = null;

const round = (x) => Math.round(x * 1e6) / 1e6 + 0;
const label = (p) => `${p.id} (${p.n})`;             // two pieces may have the same name
const names = (pair) => pair.map(label);

/* ---------------------------------------------------------------- the list of pieces */

function row(r) {
  const li = document.createElement("li"), fields = document.createElement("div"), name = document.createElement("input"), remove = document.createElement("button");
  Object.assign(name, { type: "text", value: r.name, maxLength: 40, autocomplete: "off", spellcheck: false });
  name.className = "name";
  name.addEventListener("input", () => { r.name = name.value; update(); });
  fields.className = "fields";
  fields.append(name);
  r.inputs = {};
  for (const [field, , min, max] of FIELDS) {
    const wrap = document.createElement("label"), input = document.createElement("input");
    Object.assign(input, { type: "number", min, max, step: "any", value: r[field] });
    input.inputMode = "decimal";
    // Arrow keys go in steps of 0.05 tile; any other number can be typed.
    input.addEventListener("keydown", (e) => {
      const step = { ArrowUp: 0.05, ArrowDown: -0.05 }[e.key];
      if (!step || !Number.isFinite(input.valueAsNumber)) return;
      e.preventDefault();
      input.value = round(Math.min(max, Math.max(min, input.valueAsNumber + step)));
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    input.addEventListener("input", () => { r[field] = read(input); update(); });
    r.inputs[field] = input;
    wrap.append(FIELDS.find((f) => f[0] === field)[1], input);
    fields.append(wrap);
  }
  remove.type = "button";
  remove.textContent = "Remove";
  remove.addEventListener("click", () => {
    const i = rows.indexOf(r);
    rows.splice(i, 1);
    li.remove();
    (list.children[Math.min(i, rows.length - 1)]?.querySelector("input") ?? $("add")).focus();
    update();
  });
  fields.append(remove);
  li.append(fields);
  Object.assign(r, { nameInput: name, remove });
  return li;
}

function show(next) {
  rows = next;
  list.replaceChildren(...rows.map(row));
  update();
}

/* ---------------------------------------------------------------- the answer */

function update() {
  rows.forEach((r, i) => {
    r.nameInput.setAttribute("aria-label", `Piece ${i + 1}, name`);
    for (const [field, text] of FIELDS) { r.inputs[field].setAttribute("aria-label", `Piece ${i + 1}, ${text}`); read(r.inputs[field]); }
    r.remove.setAttribute("aria-label", `Remove piece ${i + 1}`);
  });
  $("add").disabled = rows.length >= MAX_PIECES;
  if (document.activeElement !== $("bulk")) $("bulk").value = formatList(rows.filter((r) => FIELDS.every(([f]) => r[f] !== null)));
  const problem = complaints(list);
  say($("problem"), problem);
  if (problem) return;
  pieces = rows.map((r, i) => ({ id: r.name.trim() || "piece", n: i + 1, u0: r.u, v0: r.v, u1: r.u + r.su, v1: r.v + r.sv, row: r }));
  try { result = check(pieces); } catch (e) { say($("problem"), e.message); return; }
  answer();
  draw();
}

function answer() {
  const point = $("point").value, now = result.points[point];
  const items = (id, texts) => { $(id).replaceChildren(...texts.map((t) => Object.assign(document.createElement("li"), { textContent: t }))); $(id).hidden = !texts.length; };
  const over = result.overlapping.length;
  say($("right-text"), over
    ? `No order: ${over === 1 ? "one pair of footprints overlaps" : `${over} pairs of footprints overlap`}. Move or shrink the pieces, or draw one of them as a part of the other.`
    : pieces.length ? "Draw the pieces in this order, the first one at the back:" : "Add a piece.");
  items("right-order", over ? result.overlapping.map((p) => names(p).join(" and ")) : result.order.map(label));
  output("order-json", result.order ? JSON.stringify(result.order.map((p) => p.id)) : "");
  const count = now.wrong.length;
  const left = !over ? "" : ` Not counted: ${over === 1 ? "one pair whose footprints overlap, which has" : `${over} pairs whose footprints overlap, which have`} no correct order.`;
  say($("wrong-text"), (!result.pairs ? (over ? "No pair to check by y-sort." : "No two pieces share screen columns, so any order looks the same.")
    : !over && !count && !now.ties.length ? `Y-sort by the ${POINTS[point]} gets every pair right that can cover each other (${result.pairs} of ${result.pairs}).`
      : `Y-sort by the ${POINTS[point]}: ${count} wrong of ${result.pairs} ${result.pairs === 1 ? "pair" : "pairs"} that can cover each other.`) + left);
  items("wrong-pairs", [
    ...now.wrong.map((p) => { const [back, front] = names(p); return `${back} is drawn over ${front}, but stands behind it.`; }),
    ...now.ties.map((p) => { const [back, front] = names(p); return `${back} and ${front} have the same sort value, so y-sort cannot tell which one is behind.`; }),
  ]);
  for (const k of Object.keys(POINTS)) {
    const x = result.points[k];
    say($(`count-${k}`), `${x.wrong.length}${x.ties.length ? ` and ${x.ties.length} undecided` : ""}`);
  }
}

/* ---------------------------------------------------------------- the pictures */

function draw() {
  if (!result) return;
  const now = result.points[$("point").value];
  const bad = new Set(now.wrong.map(([, front]) => front)), clash = new Set(result.overlapping.flat());
  paint($("picture-y"), now.order, (p) => (bad.has(p) || clash.has(p) ? "bad" : ""));
  paint($("picture-right"), result.order ?? [], () => "");
  $("no-picture").hidden = Boolean(result.order);
}

function frame(width) {
  const xs = pieces.flatMap((p) => [p.u0 - p.v1, p.u1 - p.v0]), ys = pieces.flatMap((p) => [p.u0 + p.v0, p.u1 + p.v1]);
  const [x0, x1, y0, y1] = [Math.min(...xs) / 2, Math.max(...xs) / 2, Math.min(...ys) / 4 - TALL, Math.max(...ys) / 4];
  const w = Math.min((width - 24) / (x1 - x0), 300 / (y1 - y0), 110);           // width of a tile on the page
  return { w, height: Math.ceil((y1 - y0) * w) + 24, origin: { x: width / 2 - (x0 + x1) / 2 * w, y: 12 - y0 * w } };
}

function paint(picture, order, mark) {
  const width = picture.clientWidth || 320;
  if (!order.length) { picture.replaceChildren(); picture.setAttribute("height", 0); return; }
  const f = drag?.frame && drag.width === width ? drag.frame : frame(width), tile = { w: f.w, h: f.w / 2 };
  picture.frame = f;
  picture.setAttribute("viewBox", `0 0 ${width} ${f.height}`);
  picture.setAttribute("height", f.height);
  picture.replaceChildren(...order.map((p) => {
    const at = (u, v, up = 0) => { const s = toScreen(u, v, tile, f.origin); return { x: s.x, y: s.y - up * f.w }; };
    const g = svg("g", { class: `box ${mark(p)}` }), top = at((p.u0 + p.u1) / 2, (p.v0 + p.v1) / 2, TALL);
    g.append(
      svg("polygon", { class: "left", points: points([at(p.u0, p.v1), at(p.u1, p.v1), at(p.u1, p.v1, TALL), at(p.u0, p.v1, TALL)]) }),
      svg("polygon", { class: "right", points: points([at(p.u1, p.v1), at(p.u1, p.v0), at(p.u1, p.v0, TALL), at(p.u1, p.v1, TALL)]) }),
      svg("polygon", { class: "top", points: points([at(p.u0, p.v0, TALL), at(p.u1, p.v0, TALL), at(p.u1, p.v1, TALL), at(p.u0, p.v1, TALL)]) }),
      svg("text", { x: top.x, y: top.y + 5, "text-anchor": "middle" }, p.n));
    g.addEventListener("pointerdown", (e) => grab(e, p, picture, f, width));
    return g;
  }));
}

function grab(e, p, picture, f, width) {
  if (e.button) return;
  e.preventDefault();
  drag = { id: e.pointerId, row: p.row, u: p.row.u, v: p.row.v, x: e.clientX, y: e.clientY, frame: f, width };
  picture.setPointerCapture(e.pointerId);           // the pieces are drawn anew while they move, the picture stays
}
for (const picture of [$("picture-y"), $("picture-right")]) {
  // A finger on a piece moves the piece; beside the pieces it scrolls the page. touch-action does not do this for the
  // parts of an SVG in Chrome.
  picture.addEventListener("touchstart", (e) => { if (e.target.closest(".box")) e.preventDefault(); }, { passive: false });
  picture.addEventListener("pointermove", (e) => {
    if (drag?.id !== e.pointerId) return;
    const a = (e.clientX - drag.x) / (drag.frame.w / 2), b = (e.clientY - drag.y) / (drag.frame.w / 4);
    const to = (from, by) => round(Math.min(64, Math.max(-64, Math.round((from + by) * 20) / 20)));
    drag.row.inputs.u.value = drag.row.u = to(drag.u, (a + b) / 2);
    drag.row.inputs.v.value = drag.row.v = to(drag.v, (b - a) / 2);
    update();
  });
  for (const end of ["pointerup", "pointercancel"]) picture.addEventListener(end, () => { if (drag) { drag = null; draw(); } });
  onWidth(picture.parentElement, draw);
}

/* ---------------------------------------------------------------- the controls */

$("point").addEventListener("change", () => { if (result) { answer(); draw(); } });
$("add").addEventListener("click", () => {
  const front = Math.max(0, ...pieces.map((p) => p.v1));
  const r = { name: `piece ${rows.length + 1}`, u: 0, v: round(Math.min(63, Math.ceil(front * 20) / 20)), su: 1, sv: 1 };
  rows.push(r);
  list.append(row(r));
  r.nameInput.focus();
  update();
});
$("example").addEventListener("change", (e) => {
  if (EXAMPLES[e.target.value]) show(parseList(EXAMPLES[e.target.value]).rows);
});
$("use-list").addEventListener("click", () => {
  const { rows: next, errors } = parseList($("bulk").value);
  if (!errors.length && !next.length) errors.push("The list is empty.");
  say($("bulk-problem"), errors.slice(0, 5).join(" ") + (errors.length > 5 ? ` And ${errors.length - 5} more.` : ""));
  if (!errors.length) { $("example").value = ""; show(next); }
});
copyButtons();
$("example").value = "bench";                       // some browsers keep the old choice on a reload
show(parseList(EXAMPLES.bench).rows);
