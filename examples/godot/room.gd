# region: floor
extends Node2D
## A living room from the free set: back walls, floor, rug,
## then furniture ordered by footprint.

const FLOOR := preload("res://iso_set/sprites/floor-honey-planks_sw.png")
const SIZE := Vector2i(5, 5)


func _floor() -> TileMapLayer:
	var source := TileSetAtlasSource.new()
	source.texture = FLOOR
	source.texture_region_size = Vector2i(80, 40)
	source.create_tile(Vector2i.ZERO)

	var tiles := TileSet.new()
	tiles.tile_shape = TileSet.TILE_SHAPE_ISOMETRIC
	tiles.tile_layout = TileSet.TILE_LAYOUT_DIAMOND_DOWN
	tiles.tile_size = Vector2i(80, 40)
	tiles.add_source(source, 0)

	var layer := TileMapLayer.new()
	layer.tile_set = tiles
	layer.position = Vector2(-40, 0)    # cell (0, 0) now starts at floor (0, 0)
	for i in SIZE.x:
		for j in SIZE.y:
			layer.set_cell(Vector2i(i, j), 0, Vector2i.ZERO)
	return layer
# endregion


# region: furniture
# [sprite, start]. IsoSort puts the pieces in draw order, so any order will do.
const FURNITURE := [
	[preload("res://iso_set/sprites/armchair_nw.png"), Vector2(3.95, 2.5)],
	[preload("res://iso_set/sprites/coffee-table_sw.png"), Vector2(1.95, 1.75)],
	[preload("res://iso_set/sprites/three-seat-sofa_sw.png"), Vector2(1.45, 0)],
	[preload("res://iso_set/sprites/floor-lamp-with-fabric-shade_sw.png"), Vector2(0.85, 0.1)],
	[preload("res://iso_set/sprites/monstera-in-a-clay-pot_sw.png"), Vector2(4.15, 0.1)],
	[preload("res://iso_set/sprites/tall-bookshelf_se.png"), Vector2(0, 3.35)],
	[preload("res://iso_set/sprites/brick-fireplace_se.png"), Vector2(0, 1.8)],
	[preload("res://iso_set/sprites/tall-bookshelf_se.png"), Vector2(0, 0.65)],
]
# [sprite, start, index of the piece it stands on, pixels up]
const PROPS := [
	[preload("res://iso_set/sprites/three-candles-on-a-plate_sw.png"), Vector2(0.15, 2.4), 6, 40],
	[preload("res://iso_set/sprites/teapot-with-two-cups-on-a-tray_sw.png"), Vector2(2.35, 1.85), 1, 22],
]
# endregion

# region: walls
const WALLS := [
	[preload("res://iso_set/sprites/wall-corner-cap_sw.png"), Vector2(-0.15, -0.15)],
	[preload("res://iso_set/sprites/wall-cream-plain_sw.png"), Vector2(0, -0.15)],
	[preload("res://iso_set/sprites/wall-cream-plain_sw.png"), Vector2(1, -0.15)],
	[preload("res://iso_set/sprites/wall-cream-window_sw.png"), Vector2(2, -0.15)],
	[preload("res://iso_set/sprites/wall-cream-plain_sw.png"), Vector2(3, -0.15)],
	[preload("res://iso_set/sprites/wall-cream-plain_sw.png"), Vector2(4, -0.15)],
	[preload("res://iso_set/sprites/wall-cream-plain_se.png"), Vector2(-0.15, 0)],
	[preload("res://iso_set/sprites/wall-cream-plain_se.png"), Vector2(-0.15, 1)],
	[preload("res://iso_set/sprites/wall-cream-plain_se.png"), Vector2(-0.15, 2)],
	[preload("res://iso_set/sprites/wall-cream-plain_se.png"), Vector2(-0.15, 3)],
	[preload("res://iso_set/sprites/wall-cream-plain_se.png"), Vector2(-0.15, 4)],
	[preload("res://iso_set/sprites/wall-decor-clock_se.png"), Vector2(-0.15, 2)],
	[preload("res://iso_set/sprites/wall-end_sw.png"), Vector2(5, -0.15)],
	[preload("res://iso_set/sprites/wall-end_se.png"), Vector2(-0.15, 5)],
]
const RUGS := [
	[preload("res://iso_set/sprites/plain-beige-rug-3x2_sw.png"), Vector2(1, 1.25)],
]
# endregion


# region: build
func _ready() -> void:
	scale = Vector2(2, 2)
	position = Vector2(480, 226)    # fits a window of 960 x 640 px
	_add_layer(WALLS)
	add_child(_floor())
	_add_layer(RUGS)
	var furniture := _add_layer(FURNITURE)
	for entry: Array in PROPS:
		_add_piece(furniture.get_child(entry[2]), entry[0], entry[1], entry[3])
	IsoSort.sort(furniture)


func _add_layer(list: Array) -> Node2D:
	var layer := Node2D.new()
	add_child(layer)
	for entry: Array in list:
		_add_piece(layer, entry[0], entry[1])
	return layer


func _add_piece(parent: Node, sprite: Texture2D, start: Vector2, lift := 0) -> void:
	var piece := IsoPiece.new()
	piece.name = sprite.resource_path.get_file().get_basename()
	piece.texture = sprite
	piece.start = start
	piece.lift = lift
	parent.add_child(piece, true)
# endregion
