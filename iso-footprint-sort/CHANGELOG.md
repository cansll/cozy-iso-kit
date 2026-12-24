# Changelog

## 0.1.0 (not released)

First version.

- `createGrid`: tile, floor and screen coordinates for 2:1 grids, with heights.
- `drawOrder`: draw order by footprint, with optional heights. Overlaps and cycles are errors that name the pieces. Pieces that do not meet on the screen are not compared. Options: `overhang` for sprites that stick out sideways, `grid` for grids with another height scale.
- `findOverlaps`, `findCycle`, `overlaps`, `isBehind`.
- `Room`: keeps the order while pieces move, and refuses moves into other pieces.
- Type definitions, and examples for Phaser 3 and PixiJS 8.
