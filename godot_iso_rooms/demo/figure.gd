@tool
extends Node2D
## The demo's character: a post with a head. The origin is the point between the feet, as IsoRoomWalker expects.


func _draw() -> void:
	draw_circle(Vector2(0, -2), 7.0, Color("7a3b32"))
	draw_rect(Rect2(-7, -26, 14, 24), Color("b5523f"))
	draw_circle(Vector2(0, -30), 8.0, Color("f0cfa8"))
