# region: fields
@tool
class_name IsoPiece
extends Sprite2D
## A sprite of the free set, placed by its footprint.

const PACK := "res://iso_set/pack.json"
const TILE := Vector2(80, 40)

## Footprint corner farthest from the viewer, in metres.
## Steps of 0.05 always land on whole pixels.
@export var start := Vector2.ZERO:
	set(value):
		start = value
		_place()

## Pixels a prop is raised to stand on a table top.
## A prop is a child of the piece it stands on.
@export var lift := 0:
	set(value):
		lift = value
		_place()

## Metres of footprint left and right of the anchor.
var footprint := Vector2.ZERO

static var _views := {}    # file name to its entry in pack.json


func _ready() -> void:
	texture_changed.connect(_place)
	_place()
# endregion


# region: floor-to-px
static func floor_to_px(uv: Vector2) -> Vector2:
	return Vector2((uv.x - uv.y) * TILE.x / 2, (uv.x + uv.y) * TILE.y / 2)
# endregion


# region: read-view
func _read_view() -> void:
	if texture == null:
		return
	if _views.is_empty():
		var pack: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(PACK))
		for object: Dictionary in pack.objects:
			for view: Dictionary in object.views.values():
				_views[view.file.get_file()] = view
	var view: Dictionary = _views.get(texture.resource_path.get_file(), {})
	if view.is_empty():
		push_warning("%s is not in pack.json" % texture.resource_path)
		return
	centered = false
	offset = -Vector2(view.anchor_x, view.anchor_y)
	footprint = Vector2(view.footprint_cm[0], view.footprint_cm[1]) / 100
# endregion


# region: near-corner
## Floor point of the anchor: the footprint corner nearest the viewer.
func near_corner() -> Vector2:
	_read_view()
	return start + footprint
# endregion


# region: place
func _place() -> void:
	var at := floor_to_px(near_corner())
	if get_parent() is IsoPiece:    # a prop: relative to its table
		at -= floor_to_px(get_parent().near_corner())
	position = at.round() - Vector2(0, lift)
# endregion
