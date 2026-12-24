class_name IsoRoomGrid
extends RefCounted
## The arithmetic of an isometric floor, without any node.
##
## Floor points are counted in tiles: u runs down-right on the screen, v runs down-left. Pixels are counted from the
## floor's back corner, the floor point (0, 0). [param tile] is the size of one floor tile in pixels, 64 x 32 for example.

## Tiles. Two pieces nearer than this touch, they do not overlap.
const EPS := 0.001


## Floor point to pixels, not rounded.
static func to_px(uv: Vector2, tile: Vector2) -> Vector2:
	return Vector2((uv.x - uv.y) * tile.x * 0.5, (uv.x + uv.y) * tile.y * 0.5)


## Pixels to the floor point there.
static func to_tiles(px: Vector2, tile: Vector2) -> Vector2:
	var a := px.x / (tile.x * 0.5)
	var b := px.y / (tile.y * 0.5)
	return Vector2((a + b) * 0.5, (b - a) * 0.5)


## Nearest point of a grid with [param step] tiles between its lines. A step of 0 leaves the point as it is.
static func snap(uv: Vector2, step: float) -> Vector2:
	return (uv / step).round() * step if step > 0.0 else uv


## A direction on the screen (up is (0, -1)) to the floor direction that looks like it. A length up to 1, as a stick or
## [method Input.get_vector] gives it, is kept; two keys at once do not make it longer.
static func screen_to_floor(direction: Vector2) -> Vector2:
	var d := direction.limit_length(1.0)
	return Vector2(d.x + d.y, d.y - d.x).normalized() * d.length()


## Whether two footprints share floor. Footprints that only touch do not.
static func overlaps(a: Rect2, b: Rect2) -> bool:
	return _gap(a, b) < -EPS and _gap(b, a) < -EPS


## Whether [param a] has to be drawn before [param b]: it ends where [param b] begins, or before that, along one floor
## axis, and [param b] does not end before [param a] along the other. Where the two overlap, as a chair pushed under a
## table does, the one that reaches less far past the beginning of the other comes first.
static func is_behind(a: Rect2, b: Rect2) -> bool:
	return _gap(b, a) < minf(_gap(a, b), 0.0) - EPS


## The order to draw footprints in, back to front: [code]order[/code] holds the indices of [param rects]. Pieces that
## may come in either order keep the one they have. Three or more footprints that overlap can form a ring in which each
## one lies behind the next. No order is right for a ring; [code]stuck[/code] then holds the indices of the first one.
static func draw_order(rects: Array[Rect2]) -> Dictionary:
	var count := rects.size()
	var waits_for := PackedInt32Array()    # how many footprints behind this one are not drawn yet
	waits_for.resize(count)
	var in_front: Array[PackedInt32Array] = []
	for i in count:
		in_front.append(PackedInt32Array())
	for i in count:
		for j in range(i + 1, count):    # is_behind both ways at once
			var after_i := _gap(rects[i], rects[j])
			var after_j := _gap(rects[j], rects[i])
			if after_j < minf(after_i, 0.0) - EPS:
				in_front[i].append(j)
				waits_for[j] += 1
			elif after_i < minf(after_j, 0.0) - EPS:
				in_front[j].append(i)
				waits_for[i] += 1
	var order := PackedInt32Array()
	var stuck := PackedInt32Array()
	var left := range(count)
	while not left.is_empty():
		var pick := -1
		for i: int in left:
			if waits_for[i] == 0:
				pick = i
				break
		if pick < 0:
			if stuck.is_empty():
				stuck = _ring(left, in_front)
			pick = left[0]
			for i: int in left:
				if _depth(rects[i]) < _depth(rects[pick]):
					pick = i
		order.append(pick)
		left.erase(pick)
		for j in in_front[pick]:
			waits_for[j] -= 1
	return {order = order, stuck = stuck}


## Tiles of floor between the end of [param a] and the beginning of [param b], along the axis where there are more.
## Below 0: [param a] reaches that far past the beginning of [param b] along both.
static func _gap(a: Rect2, b: Rect2) -> float:
	return maxf(b.position.x - a.end.x, b.position.y - a.end.y)


static func _depth(r: Rect2) -> float:
	var middle := r.get_center()
	return middle.x + middle.y


## Everything in `left` waits for something in `left`, so walking from one to the one it waits for ends in a ring.
static func _ring(left: Array, in_front: Array[PackedInt32Array]) -> PackedInt32Array:
	var path := PackedInt32Array([left[0]])
	while true:
		for i: int in left:
			if in_front[i].has(path[-1]):
				var seen := path.find(i)
				if seen >= 0:
					return path.slice(seen)
				path.append(i)
				break
	return path
