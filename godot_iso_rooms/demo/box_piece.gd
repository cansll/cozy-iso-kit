@tool
extends IsoRoomPiece
## A piece of the demo: its picture is a box drawn by code. With your own art you use IsoRoomPiece itself and give it a
## texture.

const Box := preload("res://demo/box_texture.gd")

@export var height := 24:
	set(value):
		height = maxi(value, 0)
		_draw_box()
@export var color := Color("b98a5e"):
	set(value):
		color = value
		_draw_box()

var _drawn := []


func _ready() -> void:
	_draw_box()


func _process(_delta: float) -> void:    # the footprint or the room's tile size may have changed
	_draw_box()


func _validate_property(property: Dictionary) -> void:
	super(property)
	if property.name in [&"texture", &"anchor"]:
		property.usage = PROPERTY_USAGE_NONE    # drawn anew each time, not stored in the scene


func _draw_box() -> void:
	var room := get_room()
	if room == null:
		return
	var want := [footprint, height, room.tile_size, color]
	if want == _drawn or footprint.x <= 0.0 or footprint.y <= 0.0:
		return
	_drawn = want
	texture = Box.make(footprint, height, room.tile_size, color)
	anchor = Box.anchor(footprint, height, room.tile_size)
