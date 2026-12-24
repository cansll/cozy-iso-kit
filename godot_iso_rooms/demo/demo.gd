extends Node2D
## Arrow keys walk, Tab switches to Godot's own Y Sort to compare, a click puts a box down where it fits or takes it away.

const BoxPiece := preload("res://demo/box_piece.gd")

@onready var room: IsoRoom = $Room
@onready var ghost: IsoRoomPiece = $Ghost/Box
@onready var info: Label = $Info


func _process(_delta: float) -> void:
	var start := _start_under_mouse()
	ghost.start = start
	ghost.visible = _own_box_under_mouse() == null
	ghost.modulate = Color(1, 1, 1, 0.6) if room.can_place(ghost, start) else Color(1, 0.2, 0.2, 0.6)


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed(&"ui_focus_next"):
		room.auto_sort = not room.auto_sort
		room.y_sort_enabled = not room.auto_sort
		info.text = info.text.replace("footprint", "Y Sort") if room.y_sort_enabled else info.text.replace("Y Sort", "footprint")
	elif event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		var old := _own_box_under_mouse()
		if old != null:
			old.queue_free()
		elif room.can_place(ghost, _start_under_mouse()):
			var box := BoxPiece.new()
			box.footprint = ghost.footprint
			box.add_to_group(&"placed")
			room.add_child(box)
			box.start = _start_under_mouse()


func _start_under_mouse() -> Vector2:
	return IsoRoomGrid.snap(room.to_tiles(room.get_local_mouse_position()) - ghost.footprint * 0.5, room.snap_step)


func _own_box_under_mouse() -> IsoRoomPiece:
	var piece := room.piece_at(room.to_tiles(room.get_local_mouse_position()))
	return piece if piece != null and piece.is_in_group(&"placed") else null
