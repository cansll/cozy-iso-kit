@tool
extends EditorPlugin
## Drives the add-on inside the editor: opens the demo, selects, fits an anchor, undoes it, saves, and reads the file.
## With a display it also drags a piece with the mouse and keeps a screenshot (ISO_ROOMS_SHOT=<png>).

var checks := 0
var failed := 0


func _ready() -> void:
	_run()


func check(what: String, ok: bool) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL ", what)


func frames(count: int) -> void:
	for i in count:
		OS.low_processor_usage_mode_sleep_usec = 1000    # an editor window without focus would sleep 0.1 s each frame
		await get_tree().process_frame


func _run() -> void:
	var tree := get_tree()
	while EditorInterface.get_resource_filesystem().is_scanning():
		await tree.process_frame
	await frames(20)
	EditorInterface.open_scene_from_path("res://demo/room.tscn")
	await frames(20)
	var demo := EditorInterface.get_edited_scene_root()
	var room := demo.get_node("Room") as IsoRoom
	var table := room.get_node("Table") as IsoRoomPiece
	var chair := room.get_node("ChairInFront") as IsoRoomPiece
	check("the plugin is on", EditorInterface.is_plugin_enabled("iso_rooms"))
	check("pieces show a picture in the editor", table.texture != null and table.anchor == Vector2(96, 86))
	var fit: Button = null
	for b: Button in EditorInterface.get_base_control().find_children("*", "Button", true, false):
		if b.text == "Fit Anchor":
			fit = b
	check("Fit Anchor is in the toolbar, hidden", fit != null and not fit.visible)

	EditorInterface.edit_node(chair)
	await frames(5)
	check("and shown for a piece", fit.visible)
	chair.anchor = Vector2(1, 1)
	fit.pressed.emit()
	check("Fit Anchor", chair.anchor == Vector2(16, 30))
	var history := get_undo_redo().get_history_undo_redo(get_undo_redo().get_object_history_id(chair))
	history.undo()
	check("undo", chair.anchor == Vector2(1, 1))
	history.redo()
	check("redo", chair.anchor == Vector2(16, 30))

	chair.start = Vector2(2, 2.0)
	chair.start = Vector2(1.73, 1.5)
	await frames(5)
	check("typed places are not snapped", chair.start.distance_to(Vector2(1.73, 1.5)) < 0.001)
	check("the editor sorts, too", chair.get_index() < table.get_index())
	EditorInterface.edit_node(room)
	await frames(5)
	check("hidden again for the room", not fit.visible)
	if DisplayServer.get_name() != "headless":
		await _with_mouse(room, chair, table)

	EditorInterface.save_scene()
	await frames(5)
	var text := FileAccess.get_file_as_string("res://demo/room.tscn")
	check("saved", text.contains("[node name=\"Table\"") and text.contains("footprint = Vector2(3, 1)"))
	for word: String in ["ImageTexture", "\nstart = ", "\noffset = ", "\ncentered = ", "\nflip_h = ", "\nanchor = "]:
		check("not stored: " + word.strip_edges(), not text.contains(word))
	EditorInterface.edit_node(null)
	EditorInterface.set_plugin_enabled("iso_rooms", false)
	await frames(5)
	EditorInterface.set_plugin_enabled("iso_rooms", true)
	await frames(5)
	check("off and on again", EditorInterface.is_plugin_enabled("iso_rooms"))
	print("ISO_ROOMS_EDITOR %s checks=%d failed=%d" % ["ok" if failed == 0 else "FAILED", checks, failed])
	tree.quit(0 if failed == 0 else 1)


func _mouse(at: Vector2, button: MouseButton, pressed: bool) -> void:
	var event: InputEventMouse
	if button == MOUSE_BUTTON_NONE:
		event = InputEventMouseMotion.new()
	else:
		event = InputEventMouseButton.new()
		event.button_index = button
		event.pressed = pressed
	event.button_mask = MOUSE_BUTTON_MASK_LEFT if pressed else 0
	event.position = at
	event.global_position = at
	Input.parse_input_event(event)


func _with_mouse(room: IsoRoom, chair: IsoRoomPiece, table: IsoRoomPiece) -> void:
	get_window().size = DisplayServer.screen_get_size()    # up to 4.4 the editor starts in a small window
	for dialog: Window in get_tree().root.find_children("*", "Window", true, false):
		if dialog.visible:    # Godot 4.4 offers to give an older project UIDs, and its dialog keeps the mouse
			print("INFO closed a dialog of the editor: ", dialog.title)
			dialog.hide()
	EditorInterface.set_main_screen_editor("2D")
	EditorInterface.edit_node(chair)
	await frames(30)
	var view := EditorInterface.get_editor_viewport_2d()
	var holder := view.get_parent() as Control
	var to_screen := func(node: Node2D, local: Vector2) -> Vector2:
		return holder.get_global_transform() * (node.get_viewport_transform() * node.get_global_transform() * local)
	var before := chair.position
	var from: Vector2 = to_screen.call(chair, Vector2(0, -22))
	var by: Vector2 = to_screen.call(room, room.to_px(Vector2(0.1, 2.1))) - to_screen.call(room, Vector2.ZERO)
	var in_sight := holder.get_global_rect().grow(-20)
	check("the way of the mouse is in sight", in_sight.has_point(from) and in_sight.has_point(from + by))
	_mouse(from, MOUSE_BUTTON_NONE, false)
	await frames(3)
	_mouse(from, MOUSE_BUTTON_LEFT, true)
	await frames(3)
	for i in 10:
		_mouse(from + by * (i + 1) / 10.0, MOUSE_BUTTON_NONE, true)
		await frames(2)
	var shot := OS.get_environment("ISO_ROOMS_SHOT")
	if shot != "":
		RenderingServer.force_draw()    # an editor in which nothing changes draws no frame to wait for
		EditorInterface.get_base_control().get_viewport().get_texture().get_image().save_png(shot)
	_mouse(from + by, MOUSE_BUTTON_LEFT, false)
	await frames(5)
	# the editor counts the way only from where it takes the mouse for dragging, so the goal is one of two grid points
	var dropped := chair.start
	check("dragged onto the grid: %s" % dropped, dropped.distance_to(IsoRoomGrid.snap(dropped, 0.5)) < 0.001
			and dropped.distance_to(Vector2(1.83, 3.6)) < 0.5)
	check("sorted while dragging", chair.get_index() > table.get_index())
	var undo := get_undo_redo().get_history_undo_redo(get_undo_redo().get_object_history_id(chair))
	undo.undo()
	await frames(3)
	check("undo puts it back off the grid", chair.position.distance_to(before) < 0.001)
	undo.redo()
	await frames(3)
	check("redo", chair.start.distance_to(dropped) < 0.001)
	print("INFO dragged with the mouse")
