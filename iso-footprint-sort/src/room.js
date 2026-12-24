// A room that keeps its pieces in draw order while they move.
import {
  FIRST, LAST, OVERLAP, CycleError, OverlapError,
  checkBox, checkView, drawOrder, relate, relateOnScreen, shorten,
} from "./order.js";

const still = (overlaps = [], cycle = null) =>
  ({ moved: false, reordered: false, first: 0, last: -1, overlaps, cycle });

export class Room {
  #order;                                         // every piece, in draw order
  #sizes = new Map();                             // id -> { piece, w, d, h }: sizes are kept so moves cannot wear them down
  #view;

  constructor(pieces = [], options = {}) {
    this.#view = checkView(options);
    const list = Array.from(pieces);
    list.forEach((p) => this.#register(p));
    this.#order = drawOrder(list, options);
  }

  // The pieces in draw order. This is the room's own array and stays the same one: read it, do not change it.
  get order() { return this.#order; }
  get size() { return this.#order.length; }
  has(id) { return this.#sizes.has(id); }
  get(id) { return this.#sizes.get(id)?.piece; }

  add(piece) {
    this.#register(piece);
    const found = this.#find(piece, piece, this.#order.length);
    if (found.overlaps.length || found.cycle) {
      this.#sizes.delete(piece.id);
      if (found.cycle) throw new CycleError(found.cycle, this.#view.overhang);
      throw new OverlapError(found.overlaps.map((q) => [piece, q]));
    }
    if (found.order) this.#rewrite(found.order, 0);
    else this.#order.splice(found.at, 0, piece);
    return piece;
  }

  remove(id) {
    const piece = this.get(id);
    if (!piece) return false;
    this.#sizes.delete(id);
    this.#order.splice(this.#order.indexOf(piece), 1);
    return true;
  }

  // The pieces that a box would overlap.
  overlapping(box, ignoreId) {
    checkBox(box);
    return this.#order.filter((q) => q.id !== ignoreId && relate(box, q) === OVERLAP);
  }

  // Puts the back corner of a piece on (u, v), and its bottom on z if given.
  move(id, u, v, z) {
    const { piece, w, d, h } = this.#known(id);
    const box = { u0: u, v0: v, u1: u + w, v1: v + d, z0: piece.z0, z1: piece.z1 };
    if (z !== undefined) { box.z0 = z; box.z1 = z + h; }
    return this.#shift(piece, box);
  }

  // Gives a piece another box, for example when it turns.
  reshape(id, { u0, v0, u1, v1, z0, z1 }) {
    const known = this.#known(id);
    const box = { u0, v0, u1, v1, z0: z0 ?? known.piece.z0, z1: z1 ?? known.piece.z1 };
    const result = this.#shift(known.piece, box);
    if (result.moved) this.#measure(known.piece);
    return result;
  }

  #register(piece) {
    checkBox(piece, `piece ${piece?.id}`);
    if (piece.id === undefined || piece.id === null) throw new TypeError("a piece in a room needs an id");
    if (this.#sizes.has(piece.id)) throw new Error(`there is already a piece with the id ${String(piece.id)}`);
    this.#measure(piece);
  }

  #measure(piece) {
    const h = (piece.z1 ?? Infinity) - (piece.z0 ?? 0);
    this.#sizes.set(piece.id, { piece, w: piece.u1 - piece.u0, d: piece.v1 - piece.v0, h });
  }

  #known(id) {
    const known = this.#sizes.get(id);
    if (!known) throw new Error(`there is no piece with the id ${String(id)}`);
    return known;
  }

  #shift(piece, box) {
    checkBox(box, `piece ${String(piece.id)}`);
    const from = this.#order.indexOf(piece);
    const found = this.#find(piece, box, from);
    if (found.overlaps.length || found.cycle) return still(found.overlaps, found.cycle);
    piece.u0 = box.u0; piece.v0 = box.v0; piece.u1 = box.u1; piece.v1 = box.v1;
    if (box.z0 !== undefined) piece.z0 = box.z0;
    if (box.z1 !== undefined) piece.z1 = box.z1;
    const result = { ...still(), moved: true };
    if (found.order) {
      result.first = Math.min(from, found.first);
      result.last = Math.max(from, found.last);
      this.#rewrite(found.order, result.first);
    } else if (found.at !== from) {
      this.#order.splice(from, 1);
      this.#order.splice(found.at, 0, piece);
      result.first = Math.min(from, found.at);
      result.last = Math.max(from, found.at);
    }
    result.reordered = result.last >= result.first;
    return result;
  }

  // Always the same array, so a reference to room.order stays good.
  #rewrite(order, first) {
    for (let i = first; i < order.length; i++) this.#order[i] = order[i];
  }

  // Where the piece goes if it gets this box. The order of all the other pieces is right already, so usually the piece only
  // needs a place after everything behind it and before everything in front of it: { at }, as near to `from` as possible.
  // If something behind it is drawn after something in front of it, the part between the two is put in order: { order }.
  #find(piece, box, from) {
    const others = this.#order, overlaps = [];
    const relation = (q) => relateOnScreen(box, q, this.#view);
    let lastBehind = -1, firstInFront = Infinity, at = 0;   // `at` counts the pieces other than this one
    for (const q of others) {
      if (q === piece) continue;
      const r = relation(q);
      if (r === LAST) lastBehind = at;
      else if (r === FIRST) firstInFront = Math.min(firstInFront, at);
      else if (r === OVERLAP) overlaps.push(q);
      at++;
    }
    if (overlaps.length) return { overlaps, cycle: null };
    if (lastBehind < firstInFront) {
      return { overlaps, cycle: null, at: Math.max(lastBehind + 1, Math.min(from, firstInFront, at)) };
    }

    const list = others.filter((q) => q !== piece);
    const before = (a, b) => relateOnScreen(a, b, this.#view) === FIRST;
    const early = [], next = new Map();                     // early: must come before the piece, itself or by way of others
    for (let i = lastBehind; i >= firstInFront; i--) {
      const q = list[i], r = relation(q);
      const via = r === LAST ? piece : early.find((e) => before(q, e));
      if (!via) continue;
      next.set(q, via);
      if (r === FIRST) return { overlaps, cycle: this.#cycle(piece, box, q, next) };
      early.push(q);
    }
    early.reverse();
    const late = list.slice(firstInFront, lastBehind + 1).filter((q) => !next.has(q));
    const order = [...list.slice(0, firstInFront), ...early, piece, ...late, ...list.slice(lastBehind + 1)];
    return { overlaps, cycle: null, order, first: firstInFront, last: lastBehind + 1 };
  }

  #cycle(piece, box, start, next) {
    const cycle = [piece];
    for (let q = start; q !== piece; q = next.get(q)) cycle.push(q);
    const at = (p) => (p === piece ? box : p);
    return shorten(cycle, (a, b) => relateOnScreen(at(a), at(b), this.#view) === FIRST);
  }
}
