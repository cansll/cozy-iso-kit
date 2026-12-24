@tool
extends RefCounted
## Draws a plain isometric box, so that the demo needs no picture files.


## The picture of a box on a footprint (in tiles), `height` pixels tall.
static func make(footprint: Vector2, height: int, tile: Vector2, color: Color) -> ImageTexture:
	var near := anchor(footprint, height, tile)
	var image := Image.create(roundi((footprint.x + footprint.y) * tile.x * 0.5), int(near.y), false, Image.FORMAT_RGBA8)
	for x in image.get_width():
		# the column's floor line at the back and at the front, in pixels above the near corner
		var d := (x + 0.5 - near.x) / (tile.x * 0.5)    # u - v, from the near corner
		var front := absf(d) * tile.y * 0.5
		var back := (minf(footprint.x * 2.0 + d, footprint.y * 2.0 - d)) * tile.y * 0.5
		var bottom := roundi(near.y - front)
		var middle := bottom - height
		var top := roundi(near.y - back) - height
		image.fill_rect(Rect2i(x, top, 1, middle - top), color.lightened(0.25))
		image.fill_rect(Rect2i(x, middle, 1, height), color if d < 0.0 else color.darkened(0.25))
	return ImageTexture.create_from_image(image)


## The pixel of that picture on the footprint's near corner.
static func anchor(footprint: Vector2, height: int, tile: Vector2) -> Vector2:
	return Vector2(roundf(footprint.x * tile.x * 0.5), roundf((footprint.x + footprint.y) * tile.y * 0.5) + height)
