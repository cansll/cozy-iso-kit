@tool
extends Node2D
## A checkered floor for the room above it. In your game this is a TileMapLayer or a picture.

const COLORS: Array[Color] = [Color("d8c3a5"), Color("ccb490")]


var _drawn := []


func _process(_delta: float) -> void:
	var room := get_parent() as IsoRoom
	if room != null and _drawn != [room.size, room.tile_size]:
		_drawn = [room.size, room.tile_size]
		queue_redraw()


func _draw() -> void:
	var room := get_parent() as IsoRoom
	if room == null:
		return
	for u in int(room.size.x):
		for v in int(room.size.y):
			draw_colored_polygon([room.to_px(Vector2(u, v)), room.to_px(Vector2(u + 1, v)), room.to_px(Vector2(u + 1, v + 1)),
					room.to_px(Vector2(u, v + 1))], COLORS[(u + v) % 2])
