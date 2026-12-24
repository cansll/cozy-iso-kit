export interface Point { x: number; y: number; }
export interface FloorPoint { u: number; v: number; }
export interface Tile { i: number; j: number; }

export interface GridOptions {
  /** Width of one floor tile in pixels. Default 80. */
  tileWidth?: number;
  /** Height of one floor tile in pixels. Default half the width, the 2:1 grid. */
  tileHeight?: number;
  /** Pixels for a height of one tile. Default: the height that fits the angle of the tiles, 48.99 for 80 x 40. */
  zHeight?: number;
  /** Screen position of floor point (0, 0). Default 0, 0. */
  originX?: number;
  originY?: number;
}

export interface Grid extends Readonly<Required<GridOptions>> {
  /** Floor point, at height z, to screen point. */
  toScreen(u: number, v: number, z?: number): Point;
  /** Screen point to the floor point at height z (default 0, the floor). */
  toFloor(x: number, y: number, z?: number): FloorPoint;
  /** Screen point to the tile at height z. Negative tiles are correct. */
  tileAt(x: number, y: number, z?: number): Tile;
  /** Pixel size of a floor of nU x nV tiles, and the origin that puts its bounding box at (0, 0). */
  floorSize(nU: number, nV: number): { width: number; height: number; originX: number; originY: number };
}

export function createGrid(options?: GridOptions): Grid;

/** The space a piece takes, in tiles. u runs down-right on the screen, v down-left. u1 and v1 are nearest the viewer. */
export interface Box {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** Height of the bottom. Default 0, the floor. */
  z0?: number;
  /** Height of the top. Default Infinity: nothing can be above it or below it. */
  z1?: number;
}

/** A box with a name. Your own properties, such as the sprite, can be on it too. */
export interface Piece extends Box {
  id: PropertyKey;
}

export interface SortOptions {
  /**
   * How far a sprite may stick out of its box on the left and on the right, in half tiles on the screen. Default 1.
   * Two pieces that do not meet on the screen even so are not compared. With 0, a room is refused only if no order is right
   * for every two boxes that meet on the screen. With Infinity, only the height on the screen can keep two pieces apart.
   */
  overhang?: number;
  /**
   * The grid that you draw with, if its tileHeight and zHeight are not in the default proportion (40 to 48.99). It says which
   * pieces meet on the screen, so with a wrong one pieces at different heights can come out in the wrong order.
   */
  grid?: Pick<Grid, "tileHeight" | "zHeight">;
}

/** Boxes that touch, or overlap by less than this, do not overlap. */
export const EPSILON: 0.000001;

/** True if a has to be drawn before b wherever the two meet on the screen. */
export function isBehind(a: Box, b: Box): boolean;
/** True if the two boxes share space. */
export function overlaps(a: Box, b: Box): boolean;

/**
 * A new array with the pieces in the order to draw them, the first one first.
 * @throws {OverlapError} if two pieces share space
 * @throws {CycleError} if no order is right for sprites that stick out by the overhang
 */
export function drawOrder<P extends Box>(pieces: Iterable<P>, options?: SortOptions): P[];
/** Every pair of pieces that share space. */
export function findOverlaps<P extends Box>(pieces: Iterable<P>): [P, P][];
/** Pieces that each have to be drawn before the next one, and the last before the first. null if drawOrder finds an order. */
export function findCycle<P extends Box>(pieces: Iterable<P>, options?: SortOptions): P[] | null;

export class OverlapError<P extends Box = Piece> extends Error {
  constructor(pairs: [P, P][]);
  name: "OverlapError";
  pairs: [P, P][];
}

export class CycleError<P extends Box = Piece> extends Error {
  constructor(cycle: P[], overhang: number);
  name: "CycleError";
  /** The overhang of the sort. If it is above 0 and your sprites stay inside their boxes, try 0. */
  overhang: number;
  /** Each piece has to be drawn before the next one, and the last before the first. */
  cycle: P[];
}

export interface MoveResult<P extends Piece = Piece> {
  /** False if the new place overlaps something or if there is no draw order with the overhang of the room. The piece then stays where it was. */
  moved: boolean;
  /** True if the draw order changed. */
  reordered: boolean;
  /** The part of room.order that changed, both ends included. 0 and -1 if nothing changed. */
  first: number;
  last: number;
  /** The pieces in the way. */
  overlaps: P[];
  /** The pieces that would have no draw order with the overhang of the room, or null. */
  cycle: P[] | null;
}

/** Keeps pieces in draw order while they move. It uses your own objects, and writes their new place into them. */
export class Room<P extends Piece = Piece> {
  /**
   * @throws {OverlapError} if two pieces share space
   * @throws {CycleError} if no order is right for sprites that stick out by the overhang
   */
  constructor(pieces?: Iterable<P>, options?: SortOptions);
  /** The pieces in draw order. Always the same array. */
  readonly order: readonly P[];
  readonly size: number;
  has(id: P["id"]): boolean;
  get(id: P["id"]): P | undefined;
  /**
   * @throws {OverlapError} if the piece shares space with another one
   * @throws {CycleError} if no order is right with this piece, for sprites that stick out by the overhang
   */
  add(piece: P): P;
  /** True if the piece was there. */
  remove(id: P["id"]): boolean;
  /** The pieces that a box would overlap. */
  overlapping(box: Box, ignoreId?: P["id"]): P[];
  /** Puts the back corner of a piece on floor point (u, v), and its bottom on z if given. */
  move(id: P["id"], u: number, v: number, z?: number): MoveResult<P>;
  /** Gives a piece another box, for example when it turns. Heights that are left out stay as they are. */
  reshape(id: P["id"], box: Box): MoveResult<P>;
}
