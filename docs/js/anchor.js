// Anchor and footprint of a sprite that stands on a 2:1 isometric floor.
// Anchor: the pixel where the footprint's corner nearest the viewer is. Footprint: [left, right], centimetres of floor
// edge left and right of the anchor, 100 to a tile.

export const LIMITS = { side: 2048, bytes: 8 * 1024 * 1024, files: 64 };
export const VIEWS = ["sw", "se", "ne", "nw"];

// Width and height of a PNG file. Throws an Error with a sentence for the user when the file is no complete PNG.
export function pngSize(bytes) {
  if (bytes.length < 8 || [137, 80, 78, 71, 13, 10, 26, 10].some((b, i) => bytes[i] !== b)) throw new Error("this is not a PNG file");
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let size = null, picture = false;
  for (let at = 8; ;) {
    if (at + 12 > bytes.length) throw new Error("the file is cut short");
    const length = data.getUint32(at), name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (at + 12 + length > bytes.length) throw new Error("the file is cut short");
    if ((name === "IHDR") !== (at === 8) || (name === "IHDR" && length !== 13)) throw new Error("the file is damaged");
    if (name === "IHDR") size = { w: data.getUint32(at + 8), h: data.getUint32(at + 12) };
    if (name === "IDAT") picture = true;
    if (name === "IEND") break;
    at += 12 + length;
  }
  if (!picture || !size.w || !size.h) throw new Error("the file is damaged");
  if (size.w > LIMITS.side || size.h > LIMITS.side) {
    throw new Error(`the picture is ${size.w} x ${size.h} px, the finder takes up to ${LIMITS.side} x ${LIMITS.side}`);
  }
  return size;
}

// Box around the drawing and its near floor corner, from RGBA pixels. Null when every pixel is transparent.
// The two lower edges of a thing on 2:1 tiles rise 1 px for every 2 px across. Both are moved up from below until they
// touch the drawing; they meet in the corner. This also works for round and legged things, whose corner is empty.
export function measure(rgba, w, h, least = 128) {
  const box = { x0: w, y0: h, x1: 0, y1: 0 };       // x1 and y1 exclusive
  let left = -Infinity, right = -Infinity;
  for (let y = 0; y < h; y++) {
    let a = 0, b = w;
    while (a < w && rgba[(y * w + a) * 4 + 3] < least) a++;
    if (a === w) continue;
    while (rgba[(y * w + b - 1) * 4 + 3] < least) b--;
    box.x0 = Math.min(box.x0, a);
    box.y0 = Math.min(box.y0, y);
    box.x1 = Math.max(box.x1, b);
    box.y1 = y + 1;
    left = Math.max(left, y + 0.75 - (a + 0.5) / 2);
    right = Math.max(right, y + 0.75 + (b - 0.5) / 2);
  }
  if (box.y1) return { box, corner: { x: right - left, y: (left + right) / 2 } };
  return least > 1 ? measure(rgba, w, h, 1) : null;  // nothing but faint pixels: take those
}

// First values for the anchor and the footprint, for a drawing that fills its footprint. The user corrects them.
export function suggest({ box, corner }, tileW) {
  const cm = (px) => Math.min(6400, Math.max(5, Math.round(px * 200 / tileW / 5) * 5));
  return {
    anchor: { x: Math.ceil(corner.x - 0.5) + 0, y: Math.floor(corner.y) + 0 },
    footprint: [cm(corner.x - box.x0), cm(box.x1 - corner.x)],
  };
}

// Height in cm of a box that reaches from the footprint to the top of the drawing. The camera of a 2:1 view is 30
// degrees above the floor and turned 45 degrees, so 100 cm of height are cos(30) / sqrt(2) of a tile's width on screen.
export function suggestHeight({ box }, anchor, [l, r], tileW) {
  const px = anchor.y - box.y0 - (l + r) * tileW / 400;
  return Math.min(6400, Math.max(0, Math.round(px / (tileW * Math.cos(Math.PI / 6) / Math.SQRT2) * 100)));
}

// Corners of the footprint in pixels from the anchor: near, left, far, right.
export function footprintPolygon([l, r], tileW) {
  const x = tileW / 200, y = tileW / 400;
  return [{ x: 0, y: 0 }, { x: -l * x, y: -l * y }, { x: (r - l) * x, y: -(l + r) * y }, { x: r * x, y: -r * y }]
    .map((p) => ({ x: p.x + 0, y: p.y + 0 }));
}

// "Big crate_se.png" to { id: "big-crate", view: "se" }.
export function nameParts(file) {
  const stem = file.replace(/\.[^.]*$/, "");
  const m = /^(.+)[ _-](sw|se|ne|nw)$/i.exec(stem);
  const id = (m ? m[1] : stem).normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80).replace(/-$/, "");
  return { id: id || "sprite", view: m ? m[2].toLowerCase() : "sw" };
}
export const isId = (id) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) && id.length <= 80;

// sprite: { file, id, view, w, h, anchor: { x, y }, footprint: [left, right], height }
export function packText(sprites, tileW) {
  const objects = new Map();
  for (const s of sprites) {
    const [a, b] = s.view === "se" || s.view === "nw" ? [s.footprint[1], s.footprint[0]] : s.footprint;
    if (!objects.has(s.id)) objects.set(s.id, { id: s.id, name: s.id.replace(/-/g, " "), category: "custom", size_cm: [a, b, s.height], views: {} });
    objects.get(s.id).views[s.view] = {
      file: `sprites/${s.file}`, w: s.w, h: s.h, anchor_x: s.anchor.x, anchor_y: s.anchor.y, footprint_cm: [...s.footprint],
    };
  }
  const text = JSON.stringify({ name: "My sprites", version: "1.0.0", tile_px: [tileW, tileW / 2], objects: [...objects.values()] }, null, 1);
  return `${text.replace(/\[\n\s+(-?\d+),\n\s+(-?\d+)(?:,\n\s+(-?\d+))?\n\s+\]/g, (_, a, b, c) => `[${[a, b, c].filter((x) => x !== undefined).join(", ")}]`)}\n`;
}

const n = (x) => String(Math.round(x * 1e4) / 1e4 + 0);
const oneLine = (s) => s.replace(/[\r\n]+/g, " ");

export function godotText(s, tileW) {
  const polygon = footprintPolygon(s.footprint, tileW).map((p) => `Vector2(${n(p.x)}, ${n(p.y)})`).join(", ");
  return `extends Sprite2D
# ${oneLine(s.file)}, ${s.w} x ${s.h} px

const TILE := Vector2(${tileW}, ${tileW / 2})
const ANCHOR := Vector2(${s.anchor.x}, ${s.anchor.y})    # pixel of the floor corner nearest the viewer
const FOOTPRINT := Vector2(${n(s.footprint[0] / 100)}, ${n(s.footprint[1] / 100)})    # tiles left and right of the anchor

# The footprint around the node's position, for a CollisionPolygon2D.
var footprint_polygon := PackedVector2Array([${polygon}])


# Puts the far corner of the footprint on floor point uv, in tiles.
func place(uv: Vector2) -> void:
	centered = false
	offset = -ANCHOR
	var near := uv + FOOTPRINT
	position = Vector2((near.x - near.y) * TILE.x / 2, (near.x + near.y) * TILE.y / 2).round()
`;
}

export function phaserText(s, tileW) {
  const texture = JSON.stringify(s.file.replace(/\.[^.]*$/, "")).replace(/[\u2028\u2029]/g, " ");
  const [l, r] = s.footprint.map((c) => c / 100);
  const polygon = footprintPolygon(s.footprint, tileW).map((p) => `{ x: ${n(p.x)}, y: ${n(p.y)} }`).join(", ");
  return `// ${oneLine(s.file)}, ${s.w} x ${s.h} px. Puts the far corner of the footprint on floor point (u, v), in tiles.
function place(scene, u, v) {
  const nearU = u + ${n(l)}, nearV = v + ${n(r)};    // floor corner nearest the viewer
  const x = Math.round((nearU - nearV) * ${tileW / 2}), y = Math.round((nearU + nearV) * ${tileW / 4});
  return scene.add.image(x, y, ${texture}).setOrigin(${s.anchor.x} / ${s.w}, ${s.anchor.y} / ${s.h});
}

// The footprint around the position of the image.
const footprint = [${polygon}];
`;
}
