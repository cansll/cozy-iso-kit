// Checked, not run: npm run types
import { createGrid, drawOrder, findCycle, findOverlaps, overlaps, Room, CycleError, OverlapError, EPSILON } from "../src/index.js";
import type { MoveResult, Piece } from "../src/index.js";

interface Furniture extends Piece { sprite: { depth: number } }
declare const list: Furniture[];

const sorted: Furniture[] = drawOrder(list, { overhang: Infinity });
sorted[0].sprite.depth = 0;
const boxes = drawOrder([{ u0: 0, v0: 0, u1: 1, v1: 1 }]);
boxes[0].u0 satisfies number;
drawOrder(list, { overhang: 0, grid: createGrid({ zHeight: 40 }) });
new Room(list, { grid: { tileHeight: 32, zHeight: 32 } });
const pair: [Furniture, Furniture] = findOverlaps(list)[0];
const cycle: Furniture[] | null = findCycle(new Set(list));
overlaps(pair[0], { u0: 0, v0: 0, u1: 1, v1: 1, z0: 0.5 }) satisfies boolean;
EPSILON satisfies number;

const room = new Room(list);
const result: MoveResult<Furniture> = room.move("chair", 1, 2);
for (let i = result.first; i <= result.last; i++) room.order[i].sprite.depth = i;
room.reshape("chair", { u0: 0, v0: 0, u1: 1, v1: 1 }).cycle satisfies Furniture[] | null;
room.get("chair")?.sprite.depth;
new Room().add({ id: 1, u0: 0, v0: 0, u1: 1, v1: 1 });

const { x, y } = createGrid({ tileWidth: 64 }).toScreen(1, 2, 0.5);
createGrid().tileAt(x, y).i satisfies number;

try { drawOrder(list); } catch (e) { if (e instanceof OverlapError) e.pairs[0][1].id; if (e instanceof CycleError) e.overhang satisfies number; }

// @ts-expect-error the order is read only
room.order.push(list[0]);
// @ts-expect-error a piece in a room needs an id
new Room([{ u0: 0, v0: 0, u1: 1, v1: 1 }]);
// @ts-expect-error the sprite is missing
room.add({ id: "x", u0: 0, v0: 0, u1: 1, v1: 1 });
// @ts-expect-error a box needs all four edges
overlaps({ u0: 0, v0: 0, u1: 1 }, list[0]);
export { cycle };
