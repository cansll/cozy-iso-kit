@tool
class_name IsoRoomWalker
extends Node2D
## A character that walks on the floor of an [IsoRoom], around its pieces, and is drawn in the right order with them.
##
## The node's position is the point between the feet. Add your sprite as a child, with that point at its origin. It needs
## no physics body and no collision shapes: it stops at the footprints of solid pieces and at the edge of the floor.

## Tiles of floor the character covers along u and v.
@export var body := Vector2(0.4, 0.4):
	set(value):
		body = value.max(Vector2.ZERO)
		_moved()

## Tiles per second.
@export var speed := 2.5

## Other walkers cannot walk through this one.
@export var solid := true

## Walk with the four input actions below. Off: set [member direction] from your own code, or call [method walk].
@export var use_input := true
@export var action_left := &"ui_left"
@export var action_right := &"ui_right"
@export var action_up := &"ui_up"
@export var action_down := &"ui_down"

## The floor direction to walk in, with a length up to 1. [method IsoRoomGrid.screen_to_floor] makes one from a
## direction on the screen.
var direction := Vector2.ZERO

## The point between the feet in tiles, counted from the room's back corner.
var at: Vector2:
	get:
		return IsoRoomGrid.to_tiles(position, _tile())
	set(value):
		position = IsoRoomGrid.to_px(value, _tile())


func _init() -> void:
	set_notify_local_transform(true)


func _notification(what: int) -> void:
	if what == NOTIFICATION_LOCAL_TRANSFORM_CHANGED:
		_moved()


func _physics_process(delta: float) -> void:
	if Engine.is_editor_hint():
		return
	if use_input:
		direction = IsoRoomGrid.screen_to_floor(Input.get_vector(action_left, action_right, action_up, action_down))
	if direction != Vector2.ZERO:
		walk(direction.limit_length(1.0) * speed * delta)


func _get_configuration_warnings() -> PackedStringArray:
	if get_room() == null:
		return ["Put this walker directly under an IsoRoom."]
	return []


## The room this walker is in, or null.
func get_room() -> IsoRoom:
	return get_parent() as IsoRoom


## The floor the character covers, in tiles.
func floor_rect() -> Rect2:
	return Rect2(at - body * 0.5, body)


## Walks [param motion] tiles, or as far as there is room, and slides along what is in the way. Returns the tiles walked.
func walk(motion: Vector2) -> Vector2:
	var room := get_room()
	if room == null:
		return Vector2.ZERO
	var from := at
	var blocks := room.obstacles(self)
	var rect := floor_rect()
	rect.position.x += _reach(rect, motion.x, Vector2.AXIS_X, blocks, room.size)
	rect.position.y += _reach(rect, motion.y, Vector2.AXIS_Y, blocks, room.size)
	at = rect.position + body * 0.5
	return at - from


## How far `rect` gets along one axis. Something it already overlaps, or a floor edge it is already past, does not hold it.
func _reach(rect: Rect2, by: float, axis: int, blocks: Array[Rect2], floor_size: Vector2) -> float:
	var side := 1 - axis
	var way := signf(by)
	var free := absf(by)
	for block in blocks:
		if block.end[side] <= rect.position[side] + IsoRoomGrid.EPS or block.position[side] >= rect.end[side] - IsoRoomGrid.EPS:
			continue
		var gap := block.position[axis] - rect.end[axis] if way > 0.0 else rect.position[axis] - block.end[axis]
		if gap > -IsoRoomGrid.EPS:
			free = minf(free, maxf(gap, 0.0))
	if floor_size != Vector2.ZERO:
		var gap := floor_size[axis] - rect.end[axis] if way > 0.0 else rect.position[axis]
		if gap > -IsoRoomGrid.EPS:
			free = minf(free, maxf(gap, 0.0))
	return way * free


func _moved() -> void:
	var room := get_room()
	if room != null:
		room.queue_sort(self)


func _tile() -> Vector2:
	var room := get_room()
	return room.tile_size if room != null else Vector2(64, 32)
