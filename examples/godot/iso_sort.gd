# region: behind
class_name IsoSort
## Orders the IsoPiece children of a node back to front by footprint.
## Leave Y Sort off on that node. Other children are not sorted:
## they end up after the pieces, so they are drawn on top.

const EPS := 0.0001


## True when a has to be drawn before b.
static func is_behind(a: Rect2, b: Rect2) -> bool:
	var back_u := a.end.x <= b.position.x + EPS
	var back_v := a.end.y <= b.position.y + EPS
	var front_u := b.end.x <= a.position.x + EPS
	var front_v := b.end.y <= a.position.y + EPS
	return (back_u and not front_v) or (back_v and not front_u)


## True when two footprints share floor. Pieces that only touch do not.
static func overlaps(a: Rect2, b: Rect2) -> bool:
	return a.position.x < b.end.x - EPS and b.position.x < a.end.x - EPS \
			and a.position.y < b.end.y - EPS and b.position.y < a.end.y - EPS
# endregion


# region: sort
static func sort(parent: Node) -> void:
	var pieces: Array[IsoPiece] = []
	for child in parent.get_children():
		if child is IsoPiece:
			pieces.append(child)
	for i in pieces.size():
		for j in i:
			if overlaps(_box(pieces[j]), _box(pieces[i])):
				push_warning("Footprints overlap: %s and %s"
						% [pieces[j].name, pieces[i].name])
	var order: Array[IsoPiece] = []
	for piece in pieces:
		_visit(piece, pieces, order, [])
	for i in order.size():
		parent.move_child(order[i], i)


static func _visit(piece: IsoPiece, pieces: Array[IsoPiece],
		order: Array[IsoPiece], open: Array) -> void:
	if piece in order:
		return
	if piece in open:
		push_warning("No draw order around %s" % piece.name)
		return
	open.append(piece)
	for other in pieces:
		if other != piece and is_behind(_box(other), _box(piece)):
			_visit(other, pieces, order, open)
	order.append(piece)


static func _box(piece: IsoPiece) -> Rect2:
	return Rect2(piece.start, piece.near_corner() - piece.start)
# endregion
