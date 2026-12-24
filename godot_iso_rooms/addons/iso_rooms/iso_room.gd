@tool
class_name IsoRoom
extends Node2D
## A floor with pieces on it. Draws its pieces back to front by their footprints.
##
## The room's origin is the floor's back corner. Put [IsoRoomPiece]s and [IsoRoomWalker]s directly under this node. They
## are sorted when one of them has moved; other children, a floor for example, keep their place in the scene tree. The
## order is the order of the nodes, so Y Sort has to be off, and sorting turns it off.

## The pieces were put in a new order.
signal sorted

## Size of one floor tile in pixels. Changing it keeps every piece on its floor point.
@export var tile_size := Vector2(64, 32):
	set(value):
		value = value.max(Vector2.ONE)
		var starts := {}
		_note_places(self, starts)
		tile_size = value
		for node: Node2D in starts:    # parents come before the props on them
			node.set(&"start" if node is IsoRoomPiece else &"at", starts[node])

## Floor size in tiles. Walkers stop at its edge and [method can_place] refuses places beyond it. 0 means no edge.
@export var size := Vector2(6, 6):
	set(value):
		size = value.max(Vector2.ZERO)

## In the editor a piece dragged with the mouse jumps to a grid with this many tiles between its lines. 0 turns it off.
@export_range(0, 1, 0.05, "or_greater") var snap_step := 0.5

## Sort by itself whenever a piece has moved. Off: call [method sort].
@export var auto_sort := true:
	set(value):
		auto_sort = value
		queue_sort()

var _queued := false
var _sorting := false
var _moved := {}         # nodes that moved since the last sort
var _sort_all := false
var _stuck: Array[Node2D] = []


func _init() -> void:
	child_order_changed.connect(_on_children_changed)


func _notification(what: int) -> void:
	if what == NOTIFICATION_ENTER_TREE:
		queue_sort()


## Pixels in this node to the floor point there. For the mouse: [code]room.to_tiles(room.get_local_mouse_position())[/code].
func to_tiles(px: Vector2) -> Vector2:
	return IsoRoomGrid.to_tiles(px, tile_size)


## Floor point to pixels in this node.
func to_px(uv: Vector2) -> Vector2:
	return IsoRoomGrid.to_px(uv, tile_size)


## Whether [param piece] fits with its footprint starting at [param start]: on the floor and clear of every solid piece.
## [param piece] does not have to be in the room yet, and where it is now does not count.
func can_place(piece: IsoRoomPiece, start: Vector2) -> bool:
	var rect := Rect2(start, piece.floor_size())
	if size != Vector2.ZERO and not Rect2(Vector2.ZERO, size).grow(IsoRoomGrid.EPS).encloses(rect):
		return false
	return piece.flat or not piece.solid or obstacles(piece).all(func(r: Rect2) -> bool: return not IsoRoomGrid.overlaps(r, rect))


## The piece whose footprint covers a floor point, or null. Of several, the one drawn last.
func piece_at(uv: Vector2) -> IsoRoomPiece:
	for i in range(get_child_count() - 1, -1, -1):
		var piece := get_child(i) as IsoRoomPiece
		if piece != null and piece.floor_rect().has_point(uv):
			return piece
	return null


## Footprints a walker cannot enter: those of all solid children except [param but].
func obstacles(but: Node = null) -> Array[Rect2]:
	var list: Array[Rect2] = []
	for node in _sortable(self):
		if node != but and node.get(&"solid") != false and node.get(&"flat") != true:
			list.append(_rect(node))
	return list


## Sort soon, at the end of this frame's step, if [member auto_sort] is on. The pieces and walkers of this add-on call
## it when they move. Call it with your own node after moving that: a child of this room that has a method
## [code]floor_rect() -> Rect2[/code], its footprint in tiles, is sorted like a piece. Without a node everything is sorted.
func queue_sort(moved: Node2D = null) -> void:
	if moved == null:
		_sort_all = true
	else:
		_moved[moved.get_instance_id()] = moved
	if auto_sort and not _queued and is_inside_tree():
		_queued = true
		_sort_queued.call_deferred()


## Puts the pieces in drawing order now, and the props on each piece among themselves.
func sort() -> void:
	_moved.clear()
	_sort_all = false
	y_sort_enabled = false
	_sorting = true
	var stuck: Array[Node2D] = []
	_sort_children(self, stuck)
	_sorting = false
	if stuck != _stuck:
		_stuck = stuck
		if not stuck.is_empty():
			push_warning("IsoRoom: these pieces overlap in a ring, no drawing order is right for all of them: %s"
					% ", ".join(stuck.map(func(n: Node) -> String: return n.name)))
	sorted.emit()


func _sort_queued() -> void:
	_queued = false
	if not auto_sort or not is_inside_tree():
		return
	var needed := _sort_all
	for id: int in _moved:
		if needed:
			break
		needed = is_instance_id_valid(id) and not _in_order(_moved[id])
	if needed:
		sort()
	_moved.clear()


## Whether one node still comes after everything behind it and before everything in front of it.
func _in_order(node: Node2D) -> bool:
	if node.get_parent() == null or node.get(&"flat") == true:
		return true
	var rect := _rect(node)
	var before := true
	for other in _sortable(node.get_parent()):
		if other == node:
			before = false
		elif other.get(&"flat") != true:
			if IsoRoomGrid.is_behind(rect, _rect(other)) if before else IsoRoomGrid.is_behind(_rect(other), rect):
				return false
	return true


func _sort_children(parent: Node, stuck: Array[Node2D]) -> void:
	var nodes := _sortable(parent)
	var flat: Array[Node2D] = []
	var tall: Array[Node2D] = []
	var rects: Array[Rect2] = []
	for node in nodes:
		if node is IsoRoomPiece:
			_sort_children(node, stuck)
		if node.get(&"flat") == true:
			flat.append(node)
		else:
			tall.append(node)
			rects.append(_rect(node))
	var result := IsoRoomGrid.draw_order(rects)
	for i: int in result.stuck:
		stuck.append(tall[i])
	for i: int in result.order:
		flat.append(tall[i])
	# the sorted nodes share the places these nodes had; every other child stays where it is
	var all := parent.get_children()
	var next := 0
	for i in all.size():
		if next < nodes.size() and all[i] == nodes[next]:
			if parent.get_child(i) != flat[next]:
				parent.move_child(flat[next], i)
			next += 1


func _sortable(parent: Node) -> Array[Node2D]:
	var list: Array[Node2D] = []
	for child in parent.get_children():
		if child is Node2D and child.has_method(&"floor_rect"):
			list.append(child)
	return list


func _rect(node: Node2D) -> Rect2:
	return node.call(&"floor_rect")


func _note_places(parent: Node, places: Dictionary) -> void:
	for child in parent.get_children():
		if child is IsoRoomPiece:
			places[child] = child.start
			_note_places(child, places)
		elif child is IsoRoomWalker:
			places[child] = child.at


func _on_children_changed() -> void:
	if not _sorting:
		queue_sort()
