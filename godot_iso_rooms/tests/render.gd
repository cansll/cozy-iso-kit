extends SceneTree
## Draws the demo with a real renderer and compares the frame with the same boxes painted by Image.blend_rect in drawing
## order. The argument after `--` is the PNG to write.


func _initialize() -> void:
	_run()


func _run() -> void:
	var demo: Node2D = (load("res://demo/room.tscn") as PackedScene).instantiate()
	root.add_child(demo)
	var room := demo.get_node("Room") as IsoRoom
	for i in 10:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(OS.get_cmdline_user_args()[0])

	# the comparison: no floor picture, no ghost, no text, no figure, scale 1, footprints off the pixel grid
	demo.set_process(false)
	for path: String in ["Room/Floor", "Ghost", "Info", "Room/Walker"]:
		demo.get_node(path).set(&"visible", false)
	room.scale = Vector2.ONE
	for child in room.get_children():
		if child is IsoRoomPiece:
			(child as IsoRoomPiece).start += Vector2(0.013, 0.007) * (1 + child.get_index() % 5)
	RenderingServer.set_default_clear_color(Color.WHITE)
	for i in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	var got := root.get_texture().get_image()
	got.convert(Image.FORMAT_RGBA8)
	var want := Image.create(got.get_width(), got.get_height(), false, Image.FORMAT_RGBA8)
	want.fill(Color.WHITE)
	_paint(room, room, want)
	var wrong := 0
	var painted := 0
	for y in got.get_height():
		for x in got.get_width():
			painted += int(want.get_pixel(x, y) != Color.WHITE)
			wrong += int(want.get_pixel(x, y) != got.get_pixel(x, y))
	var ok := wrong == 0 and painted > 5000
	print("ISO_ROOMS_RENDER %s painted=%d wrong=%d" % ["ok" if ok else "FAILED", painted, wrong])
	quit(0 if ok else 1)


func _paint(parent: Node, room: IsoRoom, on: Image) -> void:
	for child in parent.get_children():
		var piece := child as IsoRoomPiece
		if piece != null:
			var up := 0
			var below: Node = piece
			while below is IsoRoomPiece:
				up += (below as IsoRoomPiece).lift
				below = below.get_parent()
			var at := room.position + room.to_px(piece.floor_rect().end) - piece.anchor - Vector2(0, up)
			var image := piece.texture.get_image()
			on.blend_rect(image, Rect2i(Vector2i.ZERO, image.get_size()), Vector2i((at + Vector2(0.5001, 0.5001)).floor()))
			_paint(piece, room, on)
