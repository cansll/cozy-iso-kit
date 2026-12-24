@tool
extends EditorPlugin
## Shows the floor grid and the footprints while a node of this add-on is selected, and adds Fit Anchor to the 2D toolbar.

const GRID := Color(1, 1, 1, 0.25)
const EDGE := Color(0.3, 0.8, 1.0, 0.7)
const PICKED := Color(1.0, 0.8, 0.2, 1.0)
const CLASH := Color(1.0, 0.25, 0.2, 1.0)

var _node: Node2D
var _room: IsoRoom
var _fit: Button


func _enter_tree() -> void:
	_fit = Button.new()
	_fit.text = "Fit Anchor"
	_fit.tooltip_text = "Iso Rooms: put the anchor of the selected piece on the lowest corner of its picture.\nSet the footprint first."
	_fit.flat = true
	_fit.pressed.connect(_on_fit_pressed)
	_fit.hide()
	add_control_to_container(CONTAINER_CANVAS_EDITOR_MENU, _fit)


func _exit_tree() -> void:
	_edit(null)
	remove_control_from_container(CONTAINER_CANVAS_EDITOR_MENU, _fit)
	_fit.queue_free()


func _handles(object: Object) -> bool:
	return object is IsoRoom or object is IsoRoomPiece or object is IsoRoomWalker


func _edit(object: Object) -> void:
	if is_instance_valid(_room) and _room.sorted.is_connected(update_overlays):
		_room.sorted.disconnect(update_overlays)
	_node = object as Node2D
	_room = null
	if _node != null:
		_room = _node as IsoRoom if _node is IsoRoom else _node.call(&"get_room")
	if _room != null:
		_room.sorted.connect(update_overlays)
	_fit.visible = _node is IsoRoomPiece
	update_overlays()


func _make_visible(visible: bool) -> void:
	if not visible:
		_edit(null)


func _forward_canvas_draw_over_viewport(overlay: Control) -> void:
	if not is_instance_valid(_room) or not _room.is_inside_tree():
		return
	var to_view := _room.get_viewport_transform() * _room.get_global_transform()
	for u in int(_room.size.x) + 1:
		_line(overlay, to_view, Vector2(u, 0), Vector2(u, _room.size.y))
	for v in int(_room.size.y) + 1:
		_line(overlay, to_view, Vector2(0, v), Vector2(_room.size.x, v))
	for child in _room.get_children():
		if child is Node2D and child.has_method(&"floor_rect") and child != _node:
			_outline(overlay, to_view, child.call(&"floor_rect"), EDGE, 1.0)
	if is_instance_valid(_node) and _node != _room:
		var rect: Rect2 = _node.call(&"floor_rect")
		var clash := _node is IsoRoomPiece and _node.get_parent() == _room \
				and not _room.can_place(_node as IsoRoomPiece, (_node as IsoRoomPiece).start)
		_outline(overlay, to_view, rect, CLASH if clash else PICKED, 2.0)


func _line(overlay: Control, to_view: Transform2D, from: Vector2, to: Vector2) -> void:
	overlay.draw_line(to_view * _room.to_px(from), to_view * _room.to_px(to), GRID)


func _outline(overlay: Control, to_view: Transform2D, rect: Rect2, color: Color, width: float) -> void:
	var line := PackedVector2Array()
	for uv: Vector2 in [rect.position, Vector2(rect.end.x, rect.position.y), rect.end, Vector2(rect.position.x, rect.end.y), rect.position]:
		line.append(to_view * _room.to_px(uv))
	overlay.draw_polyline(line, color, width)


func _on_fit_pressed() -> void:
	var piece := _node as IsoRoomPiece
	var fitted := piece.fitted_anchor() if piece != null else Vector2.INF
	if fitted == Vector2.INF:
		return
	var undo := get_undo_redo()
	undo.create_action("Fit Anchor")
	undo.add_do_property(piece, &"anchor", fitted)
	undo.add_undo_property(piece, &"anchor", piece.anchor)
	undo.commit_action()
