extends SceneTree
## Headless checks of the add-on. tests/run.py runs this in a scratch copy of the project, once per Godot version:
##     godot --headless --path <copy> --script res://tests/run_tests.gd
## Prints one FAIL line per wrong check, then "ISO_ROOMS_TESTS ok|FAILED checks=<n> failed=<n>".

const Box := preload("res://demo/box_texture.gd")
const TILES: Array[Vector2] = [Vector2(64, 32), Vector2(80, 40), Vector2(128, 64)]

var checks := 0
var failed := 0
var rng := RandomNumberGenerator.new()


## A character that is not part of the add-on: the README's way to bring your own.
class OwnCharacter:
	extends CharacterBody2D

	func floor_rect() -> Rect2:
		var at := (get_parent() as IsoRoom).to_tiles(position)
		return Rect2(at - Vector2(0.15, 0.15), Vector2(0.3, 0.3))


func _initialize() -> void:
	rng.seed = 20261223
	_run()


func _run() -> void:
	await process_frame
	test_projection()
	test_tile_map_floor()
	test_place_and_start()
	test_whole_pixels()
	test_footprint_change_keeps_the_near_corner()
	test_tile_size_change_keeps_the_places()
	test_mirrored()
	test_fit_anchor()
	test_random_rooms()
	test_picture_matches_depth()
	test_saved_scene_keeps_the_order()
	test_chair_pushed_under_a_table()
	test_flat_pieces_first()
	test_other_children_keep_their_place()
	test_props_on_pieces()
	test_no_right_order()
	test_can_place()
	test_piece_at()
	test_walk_around_a_long_table()
	test_walk_blocked()
	test_walk_past_a_corner()
	test_walk_no_tunnel()
	test_walk_out_of_a_piece()
	test_screen_directions()
	await test_sorting_happens_by_itself()
	await test_random_walk()
	await test_own_character()
	await test_demo()
	measure_speed()
	print("ISO_ROOMS_TESTS %s checks=%d failed=%d" % ["ok" if failed == 0 else "FAILED", checks, failed])
	quit(0 if failed == 0 else 1)


func check(what: String, ok: bool) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL ", what)


# --- helpers -------------------------------------------------------------------------------------------------------

func new_room(tile: Vector2 = Vector2(64, 32), size: Vector2 = Vector2(6, 6)) -> IsoRoom:
	var room := IsoRoom.new()
	room.tile_size = tile
	room.size = size
	room.auto_sort = false
	root.add_child(room)
	return room


func new_piece(room: Node, start: Vector2, footprint: Vector2, label: String = "piece") -> IsoRoomPiece:
	var p := IsoRoomPiece.new()
	p.name = label
	p.footprint = footprint
	room.add_child(p, true)
	p.start = start
	return p


func close(a: Vector2, b: Vector2, by: float = 0.001) -> bool:
	return absf(a.x - b.x) <= by and absf(a.y - b.y) <= by


## The rule the order is judged by, written apart from the add-on's own: for two boxes that do not overlap.
func ends_before(a: Rect2, b: Rect2) -> bool:
	return a.end.x <= b.position.x + 0.002 or a.end.y <= b.position.y + 0.002


func wrong_pairs(room: Node) -> int:
	var wrong := 0
	var nodes := room.get_children()
	for i in nodes.size():
		for j in range(i + 1, nodes.size()):
			var a: Rect2 = nodes[i].call(&"floor_rect")
			var b: Rect2 = nodes[j].call(&"floor_rect")
			if ends_before(b, a) and not ends_before(a, b):
				wrong += 1
	return wrong


## Cuts a floor into touching boxes on whole hundredths of a tile.
func cut(r: Rect2i, depth: int, out: Array[Rect2i]) -> void:
	if depth == 0 or (r.size.x < 80 and r.size.y < 80):
		out.append(r)
		return
	if r.size.x >= r.size.y:
		var at := 5 if rng.randf() < 0.3 else rng.randi_range(5, r.size.x - 5)
		cut(Rect2i(r.position, Vector2i(at, r.size.y)), depth - 1, out)
		cut(Rect2i(r.position + Vector2i(at, 0), Vector2i(r.size.x - at, r.size.y)), depth - 1, out)
	else:
		var at := 5 if rng.randf() < 0.3 else rng.randi_range(5, r.size.y - 5)
		cut(Rect2i(r.position, Vector2i(r.size.x, at)), depth - 1, out)
		cut(Rect2i(r.position + Vector2i(0, at), Vector2i(r.size.x, r.size.y - at)), depth - 1, out)


## A room full of touching boxes in random tree order; `keep` is the share of boxes that stay.
func random_room(tile: Vector2, keep: float = 1.0) -> IsoRoom:
	var boxes: Array[Rect2i] = []
	cut(Rect2i(0, 0, 500, 500), 4, boxes)
	for i in range(boxes.size() - 1, 0, -1):
		var j := rng.randi_range(0, i)
		var swap := boxes[i]
		boxes[i] = boxes[j]
		boxes[j] = swap
	var room := new_room(tile, Vector2(5, 5))
	for b in boxes:
		if rng.randf() <= keep:
			new_piece(room, Vector2(b.position) / 100.0, Vector2(b.size) / 100.0)
	return room


# --- grid ----------------------------------------------------------------------------------------------------------

func test_projection() -> void:
	check("u runs down-right", IsoRoomGrid.to_px(Vector2(1, 0), Vector2(64, 32)) == Vector2(32, 16))
	check("v runs down-left", IsoRoomGrid.to_px(Vector2(0, 1), Vector2(64, 32)) == Vector2(-32, 16))
	check("80 x 40", IsoRoomGrid.to_px(Vector2(3, 1), Vector2(80, 40)) == Vector2(80, 80))
	for tile in TILES:
		for i in 50:
			var uv := Vector2(rng.randf_range(-3, 9), rng.randf_range(-3, 9))
			check("there and back", close(IsoRoomGrid.to_tiles(IsoRoomGrid.to_px(uv, tile), tile), uv))
	check("snap", close(IsoRoomGrid.snap(Vector2(1.3, 1.2), 0.5), Vector2(1.5, 1.0)))
	check("snap step 0 changes nothing", IsoRoomGrid.snap(Vector2(1.3, 1.2), 0.0) == Vector2(1.3, 1.2))


## The README's floor: cell (u, v) of the layer is floor tile (u, v) of the room.
func test_tile_map_floor() -> void:
	for tile in TILES:
		var tiles := TileSet.new()
		tiles.tile_shape = TileSet.TILE_SHAPE_ISOMETRIC
		tiles.tile_layout = TileSet.TILE_LAYOUT_DIAMOND_DOWN
		tiles.tile_size = Vector2i(tile)
		var layer := TileMapLayer.new()
		layer.tile_set = tiles
		layer.position = Vector2(-tile.x / 2, 0)
		for cell: Vector2i in [Vector2i(0, 0), Vector2i(3, 1), Vector2i(2, 5)]:
			check("TileMapLayer cell %s" % cell, close(layer.position + layer.map_to_local(cell),
					IsoRoomGrid.to_px(Vector2(cell) + Vector2(0.5, 0.5), tile)))
		layer.free()


func test_place_and_start() -> void:
	for tile in TILES:
		var room := new_room(tile)
		var p := new_piece(room, Vector2(1, 2), Vector2(2, 1))
		check("position is the near corner", close(p.position, IsoRoomGrid.to_px(Vector2(3, 3), tile)))
		p.position += IsoRoomGrid.to_px(Vector2(0.5, -1), tile)
		check("start follows position", close(p.start, Vector2(1.5, 1)))
		check("floor_rect", close(p.floor_rect().position, Vector2(1.5, 1)) and close(p.floor_rect().size, Vector2(2, 1)))
		p.lift = 20
		check("lift keeps start", close(p.start, Vector2(1.5, 1)))
		check("the position stays on the floor", close(p.position, IsoRoomGrid.to_px(Vector2(3.5, 2), tile)))
		check("lift raises the picture", close(p.offset, Vector2(0, -20)))
		room.free()


func test_whole_pixels() -> void:
	var room := new_room()
	for i in 200:
		var p := new_piece(room, Vector2(rng.randf_range(0, 5), rng.randf_range(0, 5)), Vector2(1, 0.7))
		p.anchor = Vector2(32, 60)
		var corner := p.position + p.offset
		check("picture on whole pixels", close(corner, corner.round(), 0.002))
		check("at most half a pixel off", close(corner, p.position - p.anchor, 0.502))
		p.free()
	var snap := "rendering/2d/snap/snap_2d_transforms_to_pixel"
	ProjectSettings.set_setting(snap, true)
	var q := new_piece(room, Vector2(1.013, 1), Vector2.ONE)
	q.anchor = Vector2(32, 60)
	check("Godot rounds the position itself when the project says so", q.offset == -Vector2(32, 60))
	ProjectSettings.set_setting(snap, false)
	room.free()


func test_footprint_change_keeps_the_near_corner() -> void:
	var room := new_room()
	var p := new_piece(room, Vector2(2, 2), Vector2(1, 1))
	p.footprint = Vector2(2, 1)
	check("the picture stays where it is", close(p.position, IsoRoomGrid.to_px(Vector2(3, 3), room.tile_size)))
	check("the footprint grows to the back", close(p.start, Vector2(1, 2)))
	room.free()


func test_tile_size_change_keeps_the_places() -> void:
	var room := new_room()
	var table := new_piece(room, Vector2(1, 2), Vector2(2, 1))
	var vase := new_piece(table, Vector2(1.5, 2.5), Vector2(0.3, 0.3))
	vase.lift = 18
	var walker := IsoRoomWalker.new()
	room.add_child(walker)
	walker.at = Vector2(4, 4)
	room.tile_size = Vector2(128, 64)
	check("piece", close(table.start, Vector2(1, 2)) and close(table.position, Vector2(0, 192)))
	check("prop", close(vase.start, Vector2(1.5, 2.5)) and vase.lift == 18)
	check("walker", close(walker.at, Vector2(4, 4)))
	room.free()


func test_mirrored() -> void:
	var room := new_room()
	var p := new_piece(room, Vector2(1, 1), Vector2(2, 1))
	p.texture = Box.make(Vector2(2, 1), 20, room.tile_size, Color.RED)
	p.anchor = Box.anchor(Vector2(2, 1), 20, room.tile_size)
	check("near corner of a 2 x 1 box", p.anchor == Vector2(64, 68))
	p.mirrored = true
	check("the footprint turns", close(p.floor_rect().size, Vector2(1, 2)))
	check("the picture turns about the near corner", p.flip_h and close(p.offset, -Vector2(32, 68)))
	p.mirrored = false
	check("and back", not p.flip_h and close(p.offset, -Vector2(64, 68)))
	room.free()


func test_fit_anchor() -> void:
	var tile := Vector2(64, 32)
	var room := new_room(tile)
	for fp: Vector2 in [Vector2(1, 1), Vector2(2, 1), Vector2(0.5, 1.5)]:
		var p := new_piece(room, Vector2(1, 1), fp)
		var want := Box.anchor(fp, 24, tile)
		p.texture = Box.make(fp, 24, tile, Color.RED)
		p.fit_anchor()
		check("tight picture %s" % fp, close(p.anchor, want, 1.0))
		var img := p.texture.get_image()
		var padded := Image.create(img.get_width() + 30, img.get_height() + 20, false, Image.FORMAT_RGBA8)
		padded.blit_rect(img, Rect2i(Vector2i.ZERO, img.get_size()), Vector2i(11, 7))
		p.texture = ImageTexture.create_from_image(padded)
		p.fit_anchor()
		check("empty border %s" % fp, close(p.anchor, want + Vector2(11, 7), 1.0))
		# the same picture as the second of two frames, and as a region of a sheet
		var sheet := Image.create(img.get_width() * 2, img.get_height(), false, Image.FORMAT_RGBA8)
		sheet.blit_rect(img, Rect2i(Vector2i.ZERO, img.get_size()), Vector2i(img.get_width(), 0))
		p.texture = ImageTexture.create_from_image(sheet)
		p.hframes = 2
		p.frame = 1
		p.fit_anchor()
		check("frame %s" % fp, close(p.anchor, want, 1.0))
		p.hframes = 1
		p.region_enabled = true
		p.region_rect = Rect2(img.get_width(), 0, img.get_width(), img.get_height())
		p.fit_anchor()
		check("region %s" % fp, close(p.anchor, want, 1.0))
	var empty := new_piece(room, Vector2.ZERO, Vector2.ONE)
	empty.anchor = Vector2(3, 4)
	empty.fit_anchor()
	check("no picture: nothing changes", empty.anchor == Vector2(3, 4))
	empty.texture = ImageTexture.create_from_image(Image.create(8, 8, false, Image.FORMAT_RGBA8))
	empty.fit_anchor()
	check("empty picture: nothing changes", empty.anchor == Vector2(3, 4))
	room.free()


# --- draw order ----------------------------------------------------------------------------------------------------

func test_random_rooms() -> void:
	for tile in TILES:
		var wrong := 0
		var y_wrong := 0
		var pairs := 0
		for i in 60:
			var room := random_room(tile, 1.0 if i % 2 == 0 else 0.6)
			var count := room.get_child_count()
			pairs += count * (count - 1) / 2
			var by_y := room.get_children()
			by_y.sort_custom(func(a: Node2D, b: Node2D) -> bool: return a.position.y < b.position.y)
			for k in by_y.size():
				room.move_child(by_y[k], k)
			y_wrong += wrong_pairs(room)
			room.sort()
			check("no piece is lost", room.get_child_count() == count)
			wrong += wrong_pairs(room)
			room.free()
		check("random rooms %s: %d wrong of %d pairs" % [tile, wrong, pairs], wrong == 0)
		check("the same rooms are wrong with Y sorting", y_wrong > 0)
		print("INFO random rooms %s: pairs=%d wrong=%d, by Y wrong=%d" % [tile, pairs, wrong, y_wrong])


## Paints boxes with random heights in tree order and compares every pixel with what is nearest to the viewer there.
func test_picture_matches_depth() -> void:
	var tile := Vector2(16, 8)
	var pixels := 0
	var wrong := 0
	for i in 12:
		var room := random_room(tile, 0.8)
		var tall := {}
		for p in room.get_children():
			tall[p] = float(rng.randi_range(2, 30))
		room.sort()
		for y in range(-30, 40):
			for x in range(-40, 40):
				var uv := IsoRoomGrid.to_tiles(Vector2(x + 0.5, y + 0.5), tile)
				var painted: Node = null
				var nearest: Node = null
				var best := -INF
				for p: IsoRoomPiece in room.get_children():
					# the line of sight: `t` tiles towards the viewer along both axes is `t * tile.y` pixels up
					var r := p.floor_rect()
					var from := maxf(maxf(r.position.x - uv.x, r.position.y - uv.y), 0.0)
					var to := minf(minf(r.end.x - uv.x, r.end.y - uv.y), float(tall[p]) / tile.y)
					if to - from > 0.01:
						painted = p
						if to > best:
							best = to
							nearest = p
				if nearest != null:
					pixels += 1
					if painted != nearest:
						wrong += 1
		room.free()
	check("painted picture: %d of %d pixels wrong" % [wrong, pixels], wrong == 0 and pixels > 10000)
	print("INFO painted picture: pixels=%d wrong=%d" % [pixels, wrong])


func test_saved_scene_keeps_the_order() -> void:
	var wrong := 0
	for i in 10:
		var room := random_room(Vector2(64, 32))
		for p in room.get_children():
			p.owner = room
		var packed := PackedScene.new()
		packed.pack(room)
		var path := "user://saved_room.tscn"
		check("saved", ResourceSaver.save(packed, path) == OK)
		var again := (ResourceLoader.load(path, "", ResourceLoader.CACHE_MODE_IGNORE) as PackedScene).instantiate() as IsoRoom  # gate-ok: test writes this scene itself, two lines above
		root.add_child(again)
		again.sort()
		wrong += wrong_pairs(again)
		check("same places", close((again.get_child(0) as IsoRoomPiece).position,
				(room.get_node(NodePath(again.get_child(0).name)) as IsoRoomPiece).position, 0.01))
		again.free()
		room.free()
	check("saved and loaded: %d wrong pairs" % wrong, wrong == 0)


func test_chair_pushed_under_a_table() -> void:
	var at := Vector2(1.93, 2.07)
	var c := Vector2(0.5, 0.5)
	for t: Vector2 in [Vector2(2, 0.9), Vector2(0.9, 2)]:
		for cm in range(5, 45, 5):
			var push := cm / 100.0
			var sides := {"back u": at + Vector2(push - c.x, 0.1), "back v": at + Vector2(0.1, push - c.y),
					"front u": at + Vector2(t.x - push, 0.1), "front v": at + Vector2(0.1, t.y - push)}
			for side: String in sides:
				for chair_first: bool in [false, true]:
					var room := new_room()
					var chair: IsoRoomPiece
					var table: IsoRoomPiece
					if chair_first:
						chair = new_piece(room, sides[side], c)
						table = new_piece(room, at, t)
					else:
						table = new_piece(room, at, t)
						chair = new_piece(room, sides[side], c)
					room.sort()
					check("chair %d cm under the table, %s" % [cm, side],
							(chair.get_index() > table.get_index()) == side.begins_with("front"))
					room.free()


func test_flat_pieces_first() -> void:
	var room := new_room()
	var sofa := new_piece(room, Vector2(1, 1), Vector2(2, 1), "sofa")
	var rug := new_piece(room, Vector2(1, 1.5), Vector2(3, 2), "rug")
	var mat := new_piece(room, Vector2(1.5, 2), Vector2(1, 1), "mat")
	rug.flat = true
	mat.flat = true
	room.sort()
	check("rug, mat, sofa", rug.get_index() == 0 and mat.get_index() == 1 and sofa.get_index() == 2)
	room.free()


func test_other_children_keep_their_place() -> void:
	var room := new_room()
	var picture := Sprite2D.new()
	room.add_child(picture)
	var front := new_piece(room, Vector2(3, 3), Vector2.ONE)
	var timer := Timer.new()
	room.add_child(timer)
	var back := new_piece(room, Vector2(1, 1), Vector2.ONE)
	var light := Node2D.new()
	room.add_child(light)
	room.sort()
	check("only the pieces change places", room.get_children() == [picture, back, timer, front, light])
	room.free()


func test_props_on_pieces() -> void:
	var room := new_room()
	var table := new_piece(room, Vector2(1, 1), Vector2(3, 1), "table")
	var vase := new_piece(table, Vector2(3.4, 1.2), Vector2(0.4, 0.4), "vase")
	var cup := new_piece(table, Vector2(1.2, 1.3), Vector2(0.3, 0.3), "cup")
	vase.lift = 30
	cup.lift = 30
	check("a prop's start is a floor point of the room", close(vase.start, Vector2(3.4, 1.2)))
	check("a prop's picture is 30 px above the floor", close(vase.global_position + vase.offset,
			IsoRoomGrid.to_px(Vector2(3.8, 1.6), room.tile_size) - Vector2(0, 30), 0.502))
	var flower := new_piece(vase, Vector2(3.5, 1.3), Vector2(0.1, 0.1), "flower")
	flower.lift = 12
	check("lift counts from the piece below", close(flower.global_position + flower.offset,
			IsoRoomGrid.to_px(Vector2(3.6, 1.4), room.tile_size) - Vector2(0, 42), 0.502))
	vase.lift = 40
	check("what stands on a piece goes up with it", close(flower.global_position + flower.offset,
			IsoRoomGrid.to_px(Vector2(3.6, 1.4), room.tile_size) - Vector2(0, 52), 0.502))
	room.sort()
	check("props are sorted among themselves", cup.get_index() < vase.get_index())
	vase.reparent(room)
	check("taken off the table it lies on the floor", close(vase.start, Vector2(3.4, 1.2))
			and close(vase.position + vase.offset, vase.position - Vector2(0, 40), 0.502))
	vase.reparent(table)
	table.lift = 7
	table.remove_child(cup)
	room.add_child(cup)    # the position stays the same, only the parent is another one
	check("off the table the table's lift no longer counts", close(cup.position + cup.offset, cup.position - Vector2(0, 30), 0.502))
	table.lift = 0
	table.start = Vector2(2, 3)
	check("props go with the table", close(vase.start, Vector2(4.4, 3.2)))
	room.free()


## Three boxes of which each overlaps the next one's back: nothing can be drawn first.
func test_no_right_order() -> void:
	var stuck := IsoRoomGrid.draw_order([Rect2(0, 0, 1, 1), Rect2(2, 2, 1, 1)] as Array[Rect2])
	check("two boxes: nothing is stuck", stuck.stuck.is_empty() and stuck.order == PackedInt32Array([0, 1]))
	var found := false
	for i in 4000:
		var rects: Array[Rect2] = []
		for k in 3:
			rects.append(Rect2(rng.randf_range(0, 2), rng.randf_range(0, 2), rng.randf_range(0.3, 2), rng.randf_range(0.3, 2)))
		var r := IsoRoomGrid.draw_order(rects)
		var sorted_order := Array(r.order)
		sorted_order.sort()
		if sorted_order != [0, 1, 2]:
			check("every piece is in the order once", false)
			return
		if not r.stuck.is_empty():
			found = true
			var ring := 0
			for a in 3:
				for b in 3:
					ring += int(IsoRoomGrid.is_behind(rects[a], rects[b]))
			check("stuck only where the three form a ring", ring == 3 and r.stuck.size() == 3)
			break
	check("a ring of three overlapping boxes was tried", found)


# --- placing -------------------------------------------------------------------------------------------------------

func test_can_place() -> void:
	var room := new_room(Vector2(64, 32), Vector2(5, 4))
	var table := new_piece(room, Vector2(1, 1), Vector2(2, 1))
	var chair := new_piece(room, Vector2(4, 3), Vector2(0.5, 0.5))
	check("free floor", room.can_place(chair, Vector2(3.5, 1)))
	check("touching is allowed", room.can_place(chair, Vector2(3, 1.5)))
	check("on the table", not room.can_place(chair, Vector2(2.6, 1.5)))
	check("its own old place is free", room.can_place(table, Vector2(1.5, 1)))
	check("over the edge", not room.can_place(chair, Vector2(4.6, 1)) and not room.can_place(chair, Vector2(-0.1, 1)))
	check("the last place on the floor", room.can_place(chair, Vector2(4.5, 3.5)))
	table.solid = false
	check("not solid", room.can_place(chair, Vector2(1, 1)))
	table.solid = true
	table.flat = true
	check("a rug is no obstacle", room.can_place(chair, Vector2(1, 1)))
	table.flat = false
	chair.flat = true
	check("a rug fits under a table", room.can_place(chair, Vector2(1, 1)))
	check("a rug still has to be on the floor", not room.can_place(chair, Vector2(4.6, 1)))
	room.free()


func test_piece_at() -> void:
	var room := new_room()
	var table := new_piece(room, Vector2(1, 1), Vector2(2, 1))
	var rug := new_piece(room, Vector2(0, 0), Vector2(5, 5))
	rug.flat = true
	room.sort()
	check("the table lies over the rug", room.piece_at(Vector2(1.5, 1.5)) == table)
	check("the rug", room.piece_at(Vector2(4, 4)) == rug)
	check("nothing", room.piece_at(Vector2(5.5, 5.5)) == null)
	check("room pixels to floor", close(room.to_tiles(Vector2(0, 32)), Vector2(1, 1)))
	room.free()


# --- walking -------------------------------------------------------------------------------------------------------

func new_walker(room: IsoRoom, at: Vector2) -> IsoRoomWalker:
	var w := IsoRoomWalker.new()
	w.body = Vector2(0.4, 0.4)
	room.add_child(w)
	w.at = at
	w.use_input = false
	return w


func test_walk_around_a_long_table() -> void:
	for t: Rect2 in [Rect2(1, 2.5, 4, 1), Rect2(2.5, 1, 1, 4)]:
		var room := new_room()
		var table := new_piece(room, t.position, t.size, "table")
		var w := new_walker(room, t.position - Vector2(0.25, 0.25))
		var y_wrong := 0
		# along the back sides, then the front sides
		for i in 41:
			var f := i / 40.0
			for spot: Array in [[Vector2(lerpf(t.position.x, t.end.x, f), t.position.y - 0.25), false],
					[Vector2(t.position.x - 0.25, lerpf(t.position.y, t.end.y, f)), false],
					[Vector2(lerpf(t.position.x, t.end.x, f), t.end.y + 0.25), true],
					[Vector2(t.end.x + 0.25, lerpf(t.position.y, t.end.y, f)), true]]:
				w.at = spot[0]
				room.sort()
				check("walker at %s of table %s" % [w.at, t], (w.get_index() > table.get_index()) == spot[1])
				y_wrong += int((w.position.y > table.position.y) != spot[1])
		check("Y sorting gets some of these places wrong", y_wrong > 0)
		print("INFO table %s: 164 places, wrong with the footprint sort=0 expected, with Y sorting=%d" % [t, y_wrong])
		room.free()


func test_walk_blocked() -> void:
	var room := new_room(Vector2(64, 32), Vector2(6, 6))
	new_piece(room, Vector2(3, 0), Vector2(1, 4), "shelf")
	var w := new_walker(room, Vector2(2, 2))
	var moved := w.walk(Vector2(2, 0))
	check("stops at the shelf", close(w.at, Vector2(2.8, 2)) and close(moved, Vector2(0.8, 0)))
	moved = w.walk(Vector2(0.5, 0.5))
	check("slides along it", close(w.at, Vector2(2.8, 2.5)) and close(moved, Vector2(0, 0.5)))
	w.walk(Vector2(0, 9))
	check("stops at the edge of the floor", close(w.at, Vector2(2.8, 5.8)))
	w.walk(Vector2(2, 0))
	check("walks past the end of the shelf", close(w.at, Vector2(4.8, 5.8)))
	w.walk(Vector2(-9, -9))
	check("into the inner corner", close(w.at, Vector2(0.2, 0.2)) or close(w.at, Vector2(4.2, 0.2)))
	var rug := new_piece(room, Vector2(4, 1), Vector2(2, 2), "rug")
	rug.flat = true
	w.at = Vector2(5, 0.5)
	w.walk(Vector2(0, 1))
	check("walks over a rug", close(w.at, Vector2(5, 1.5)))
	room.size = Vector2.ZERO
	w.walk(Vector2(9, 0))
	check("floor size 0: no edge", close(w.at, Vector2(14, 1.5)))
	room.free()


func test_walk_past_a_corner() -> void:
	var room := new_room()
	new_piece(room, Vector2(3, 3), Vector2(1, 1))
	var w := new_walker(room, Vector2(2.5, 2.5))
	w.walk(Vector2(1, 1))
	check("a slanting step does not cut into a corner", close(w.at, Vector2(3.5, 2.8)))
	room.free()


func test_walk_no_tunnel() -> void:
	var room := new_room()
	new_piece(room, Vector2(3, 0), Vector2(0.05, 6), "thin wall")
	var w := new_walker(room, Vector2(1, 1))
	w.walk(Vector2(4, 0))
	check("one big step does not jump over a thin wall", close(w.at, Vector2(2.8, 1)))
	room.free()


func test_walk_out_of_a_piece() -> void:
	var room := new_room()
	new_piece(room, Vector2(2, 2), Vector2(1, 1))
	var w := new_walker(room, Vector2(2.9, 2.5))
	w.walk(Vector2(1, 0))
	check("a walker inside a piece can leave it", close(w.at, Vector2(3.9, 2.5)))
	w.walk(Vector2(-1, 0))
	check("but not come back", close(w.at, Vector2(3.2, 2.5)))
	room.free()


func test_screen_directions() -> void:
	var s := sqrt(0.5)
	for pair: Array in [[Vector2.UP, Vector2(-s, -s)], [Vector2.RIGHT, Vector2(s, -s)], [Vector2(1, 1), Vector2(1, 0)],
			[Vector2(-1, 1), Vector2(0, 1)], [Vector2.ZERO, Vector2.ZERO], [Vector2(0, 0.5), Vector2(s, s) * 0.5]]:
		check("screen %s" % pair[0], close(IsoRoomGrid.screen_to_floor(pair[0]), pair[1]))


# --- by itself, frame by frame ---------------------------------------------------------------------------------------

func test_sorting_happens_by_itself() -> void:
	var room := new_room()
	room.auto_sort = true
	room.y_sort_enabled = true
	var front := new_piece(room, Vector2(3, 3), Vector2.ONE)
	var back := new_piece(room, Vector2(1, 1), Vector2.ONE)
	var runs := [0]
	room.sorted.connect(func() -> void: runs[0] += 1)
	await process_frame
	await process_frame
	check("sorted after adding", back.get_index() < front.get_index())
	check("Y Sort is turned off, it would undo the order", not room.y_sort_enabled)
	runs[0] = 0
	back.start = Vector2(4.5, 4.5)
	await process_frame
	await process_frame
	check("sorted after a move", back.get_index() > front.get_index() and runs[0] == 1)
	back.start = Vector2(4.6, 4.5)
	await process_frame
	await process_frame
	check("no new sort while the order still holds", runs[0] == 1)
	await process_frame
	check("nothing runs while nothing moves", runs[0] == 1)
	room.auto_sort = false
	back.start = Vector2(1, 1)
	await process_frame
	await process_frame
	check("auto_sort off", back.get_index() > front.get_index())
	room.auto_sort = true
	await process_frame
	await process_frame
	check("auto_sort on sorts at once", back.get_index() < front.get_index())
	room.remove_child(back)
	room.add_child(back)
	await process_frame
	await process_frame
	check("sorted after adding a piece that does not move", back.get_index() < front.get_index())
	room.move_child(back, -1)
	await process_frame
	await process_frame
	check("sorted after the game has changed the order of the nodes", back.get_index() < front.get_index())
	root.remove_child(room)
	back.start = Vector2(5, 5)
	root.add_child(room)
	await process_frame
	await process_frame
	check("moved while the room was out of the tree", back.get_index() > front.get_index())
	front.free()
	await process_frame
	check("a freed piece is no trouble", room.get_child_count() == 1)
	room.free()


## A walker crosses random rooms; after every step no pair may be wrong, although only the walker moved.
func test_random_walk() -> void:
	var wrong := 0
	var steps := 0
	var sorts := [0]
	for i in 12:
		var room := random_room(Vector2(64, 32), 0.45)
		room.auto_sort = true
		var w := new_walker(room, Vector2(2.5, 2.5))
		w.body = Vector2(0.2, 0.2)
		await process_frame
		await process_frame
		room.sorted.connect(func() -> void: sorts[0] += 1)
		var dir := Vector2.RIGHT.rotated(rng.randf_range(0, TAU))
		for k in 60:
			var moved := w.walk(dir * 0.15)
			if moved.length() < 0.05:
				dir = Vector2.RIGHT.rotated(rng.randf_range(0, TAU))
			await process_frame
			steps += 1
			wrong += wrong_pairs(room)
		room.free()
	check("random walk: %d wrong pairs in %d steps" % [wrong, steps], wrong == 0)
	check("most steps need no new sort", sorts[0] < steps / 2)
	print("INFO random walk: steps=%d wrong=%d full sorts=%d" % [steps, wrong, sorts[0]])


func test_own_character() -> void:
	var room := new_room()
	room.auto_sort = true
	var table := new_piece(room, Vector2(1, 2), Vector2(4, 1))
	var me := OwnCharacter.new()
	room.add_child(me)
	for spot: Array in [[Vector2(4.5, 1.5), false], [Vector2(1.5, 3.5), true], [Vector2(0.5, 2.5), false]]:
		me.position = IsoRoomGrid.to_px(spot[0], room.tile_size)
		room.queue_sort(me)
		await process_frame
		await process_frame
		check("own character at %s" % spot[0], (me.get_index() > table.get_index()) == spot[1])
	room.free()


func test_demo() -> void:
	var demo: Node = (load("res://demo/room.tscn") as PackedScene).instantiate()
	root.add_child(demo)
	for i in 10:
		await process_frame
	var room := demo.get_node("Room") as IsoRoom
	check("the demo's pieces stand apart and on the floor", room.get_children().all(func(n: Node) -> bool:
		return not n is IsoRoomPiece or room.can_place(n, (n as IsoRoomPiece).start)))
	var known: Array[Node] = []
	known.assign(room.get_children().filter(func(n: Node) -> bool: return n is IsoRoomPiece and not (n as IsoRoomPiece).flat))
	check("the demo has pieces and a walker", known.size() >= 6 and room.has_node("Walker"))
	check("and draws them in order", wrong_pairs_of(known) == 0)
	demo.free()


## Prints only: times depend on the machine.
func measure_speed() -> void:
	for side: int in [5, 10]:
		var room := new_room(Vector2(64, 32), Vector2(side, side) * 2)
		for u in side:
			for v in side:
				new_piece(room, Vector2(u, v) * 2, Vector2(1, 1))
		var w := new_walker(room, Vector2(1.5, 1.5))
		var began := Time.get_ticks_usec()
		for i in 10:
			room.sort()
		var full := (Time.get_ticks_usec() - began) / 10000.0
		began = Time.get_ticks_usec()
		for i in 100:
			w.walk(Vector2(0.01, 0) if i < 50 else Vector2(-0.01, 0))
			room._in_order(w)
		var step := (Time.get_ticks_usec() - began) / 100000.0
		print("INFO speed: pieces=%d full sort=%.2f ms, one step of a walker=%.2f ms" % [side * side, full, step])
		room.free()


func wrong_pairs_of(nodes: Array[Node]) -> int:
	var wrong := 0
	for i in nodes.size():
		for j in range(i + 1, nodes.size()):
			var a: Rect2 = nodes[i].call(&"floor_rect")
			var b: Rect2 = nodes[j].call(&"floor_rect")
			wrong += int(ends_before(b, a) and not ends_before(a, b))
	return wrong
