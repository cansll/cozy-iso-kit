@tool
class_name IsoRoomPiece
extends Sprite2D
## A sprite that stands on a footprint: a rectangle of floor, in tiles.
##
## The node's position is the footprint's near corner on the floor, the corner closest to the viewer. Put it under an
## [IsoRoom], or under the piece it stands on: a vase is a child of its table. Leave rotation and scale alone and scale
## the room instead.

## Tiles of floor the piece covers along u (down-right) and v (down-left), for the picture as drawn, not mirrored.
@export var footprint := Vector2.ONE:
	set(value):
		footprint = value.max(Vector2.ZERO)
		_moved()

## The pixel of the picture that lies on the footprint's near corner. For a box that fills its footprint this is the
## lowest corner of the picture; Fit Anchor in the toolbar finds it.
@export var anchor := Vector2.ZERO:
	set(value):
		anchor = value
		_update_offset()

## Pixels the picture is raised above the floor, or above the lift of the piece it stands on. The position stays the
## floor point below it.
@export var lift := 0:
	set(value):
		lift = value
		_update_offset()

## Show the mirror image. The footprint turns with it: 2 x 1 becomes 1 x 2.
@export var mirrored := false:
	set(value):
		mirrored = value
		flip_h = value
		_update_offset()
		_moved()

## A rug or a floor marking: drawn before all other pieces, and nothing bumps into it.
@export var flat := false:
	set(value):
		flat = value
		var room := get_room()
		if room != null:
			room.queue_sort()

## Walkers cannot enter the footprint and [method IsoRoom.can_place] keeps it free.
@export var solid := true

## The footprint's back corner in tiles, counted from the room's back corner. This is another way to read and set the
## position; the scene file stores only the position.
@export var start: Vector2:
	get:
		return _near_corner() - floor_size()
	set(value):
		_placing = true
		position = IsoRoomGrid.to_px(value + floor_size() - _carrier_corner(), _tile())
		_placing = false

var _placing := false


func _init() -> void:
	centered = false
	set_notify_local_transform(true)
	texture_changed.connect(_on_texture_changed)
	item_rect_changed.connect(_update_offset)


func _notification(what: int) -> void:
	if what == NOTIFICATION_LOCAL_TRANSFORM_CHANGED:
		if not _placing and Engine.is_editor_hint() and Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
			snap_to_grid()
		_moved()
	elif what == NOTIFICATION_READY or what == NOTIFICATION_PARENTED:
		_update_offset()


func _validate_property(property: Dictionary) -> void:
	if property.name in [&"offset", &"centered", &"flip_h"]:    # this script sets them
		property.usage = PROPERTY_USAGE_NONE
	elif property.name == &"start":
		property.usage = PROPERTY_USAGE_EDITOR    # shown, not stored


func _get_configuration_warnings() -> PackedStringArray:
	if get_room() == null:
		return ["Put this piece directly under an IsoRoom, or under the piece it stands on."]
	return []


## The room this piece is in, or null.
func get_room() -> IsoRoom:
	var up := get_parent()
	while up is IsoRoomPiece:
		up = up.get_parent()
	return up as IsoRoom


## Tiles the piece covers along u and v as it stands, the mirror image included.
func floor_size() -> Vector2:
	return Vector2(footprint.y, footprint.x) if mirrored else footprint


## The footprint where the piece stands, in tiles.
func floor_rect() -> Rect2:
	return Rect2(start, floor_size())


## Moves the piece so that its start lies on the room's grid.
func snap_to_grid() -> void:
	var room := get_room()
	if room != null and room.snap_step > 0.0:
		start = IsoRoomGrid.snap(start, room.snap_step)


## Sets [member anchor] from the opaque pixels of the picture, taking it for a box that fills its footprint. Set the
## footprint first. A picture that is narrower than its footprint needs its anchor set by hand.
func fit_anchor() -> void:
	var fitted := fitted_anchor()
	if fitted != Vector2.INF:
		anchor = fitted


## The anchor [method fit_anchor] would set, or [constant Vector2.INF] when there is nothing to go by.
func fitted_anchor() -> Vector2:
	var image := texture.get_image() if texture != null else null
	if image == null or image.is_empty() or footprint.x + footprint.y <= 0.0:
		return Vector2.INF
	if image.is_compressed() and image.decompress() != OK:
		return Vector2.INF
	var shown := region_rect if region_enabled else Rect2(Vector2.ZERO, texture.get_size())
	var cell := shown.size / Vector2(hframes, vframes)
	var used := image.get_region(Rect2i(shown.position + cell * Vector2(frame_coords), cell)).get_used_rect()
	if not used.has_area():
		return Vector2.INF
	return Vector2(roundf(used.position.x + used.size.x * footprint.x / (footprint.x + footprint.y)), used.end.y)


func _moved() -> void:
	_update_offset()
	var room := get_room()
	if room != null:
		room.queue_sort(self)


## The near corner in tiles, counted from the room's back corner.
func _near_corner() -> Vector2:
	return _carrier_corner() + IsoRoomGrid.to_tiles(position, _tile())


## The same for the piece this one stands on; (0, 0) on the floor.
func _carrier_corner() -> Vector2:
	var carrier := get_parent() as IsoRoomPiece
	return carrier._near_corner() if carrier != null else Vector2.ZERO


func _tile() -> Vector2:
	var room := get_room()
	return room.tile_size if room != null else Vector2(64, 32)


## The position is exact, so that footprints that touch keep touching. The picture is drawn on the nearest whole pixel
## of the room.
func _update_offset() -> void:
	var corner := Vector2(get_rect().size.x - anchor.x if mirrored else anchor.x, anchor.y)
	var at := Vector2.ZERO
	var up: IsoRoomPiece = self
	while up != null:
		at += up.position
		corner.y += up.lift
		up = up.get_parent() as IsoRoomPiece
	var wanted := -corner
	if not ProjectSettings.get_setting("rendering/2d/snap/snap_2d_transforms_to_pixel", false):    # then Godot rounds
		wanted += (at + Vector2(0.5001, 0.5001)).floor() - at
	if offset != wanted:
		offset = wanted
	for child in get_children():
		if child is IsoRoomPiece:
			child._update_offset()


func _on_texture_changed() -> void:
	if Engine.is_editor_hint() and is_node_ready() and anchor == Vector2.ZERO:
		fit_anchor()
	_update_offset()
