#!/usr/bin/env python3
"""The living room in pygame, with a marker that walks between the furniture.

Save one picture, from the root folder of this repository:
    python3 examples/pygame/room.py path/to/free_set room.png

Without room.png it opens a window: move with the arrow keys, close it to stop.
Needs pygame or pygame-ce, and the unpacked free set.
"""

# region: load
import json
import os
import sys
from pathlib import Path

import pygame

SIZE = (480, 320)
ORIGIN = (240, 113)    # screen position of floor point (0, 0)
ZOOM = 2


def load_views(free_set):
    """'coffee-table_sw' -> its entry in pack.json, with the loaded image."""
    pack = json.loads((free_set / "pack.json").read_text(encoding="utf-8"))
    views = {}
    for item in pack["objects"]:
        for facing, view in item["views"].items():
            image = pygame.image.load(free_set / view["file"]).convert_alpha()
            views[f"{item['id']}_{facing}"] = {**view, "image": image}
    return views
# endregion


# region: to-screen
def to_screen(u, v):
    """Floor point in metres to pixels."""
    return ORIGIN[0] + (u - v) * 40, ORIGIN[1] + (u + v) * 20
# endregion


# region: piece
class Piece:
    """An image and the floor it covers. (u, v) is the corner farthest from the viewer."""

    def __init__(self, view, u, v, lift=0):
        self.image = view["image"]
        self.anchor = view["anchor_x"], view["anchor_y"] + lift
        self.size = [cm / 100 for cm in view["footprint_cm"]]
        self.props = []
        self.move(u, v)

    def move(self, u, v):
        self.u0, self.v0 = u, v
        self.u1, self.v1 = u + self.size[0], v + self.size[1]
        x, y = to_screen(self.u1, self.v1)
        self.topleft = round(x) - self.anchor[0], round(y) - self.anchor[1]

    def blits(self):
        """This piece, then what stands on it, as (image, position) pairs."""
        return [(p.image, p.topleft) for p in (self, *self.props)]
# endregion


# region: order
EPS = 1e-6    # tolerance for pieces that touch


def overlaps(a, b):
    return (a.u0 < b.u1 - EPS and b.u0 < a.u1 - EPS
            and a.v0 < b.v1 - EPS and b.v0 < a.v1 - EPS)


def is_behind(a, b):
    """True when a has to be drawn before b."""
    back_u, back_v = a.u1 <= b.u0 + EPS, a.v1 <= b.v0 + EPS
    front_u, front_v = b.u1 <= a.u0 + EPS, b.v1 <= a.v0 + EPS
    return (back_u and not front_v) or (back_v and not front_u)


def draw_order(pieces):
    """Back to front. Footprints that overlap have no right order: keep them apart."""
    rest, order = list(pieces), []
    while rest:
        piece = next((p for p in rest
                      if not any(is_behind(q, p) for q in rest if q is not p)), None)
        if piece is None:
            raise ValueError("no draw order")
        rest.remove(piece)
        order.append(piece)
    return order
# endregion


# region: background
def make_background(views, room):
    """Walls, floor and rug on one surface: nothing ever goes behind them."""
    background = pygame.Surface(SIZE).convert()
    background.fill("#fcf0e0")
    n_u, n_v = room["size"]
    floor = [[room["floor"], u, v] for u in range(n_u) for v in range(n_v)]
    for key, u, v in room["walls"] + room["wall_details"] + floor + room["rugs"]:
        background.blits(Piece(views[key], u, v).blits())
    return background
# endregion


# region: furniture
def make_furniture(views, room):
    furniture = [Piece(views[key], u, v) for key, u, v in room["furniture"]]
    names = [key for key, _, _ in room["furniture"]]
    for key, u, v, on, lift in room["props"]:
        furniture[names.index(on)].props.append(Piece(views[key], u, v, lift))
    return furniture
# endregion


# region: marker
def make_marker():
    """Stands in for your character: 40 x 40 cm of floor, the feet in the middle."""
    image = pygame.Surface((16, 56)).convert()
    image.fill("#3a5f8a")
    # The corner nearest the viewer is 8 px below the feet, so the anchor is too.
    view = {"image": image, "footprint_cm": [40, 40],
            "anchor_x": 8, "anchor_y": 56 + 8}
    return Piece(view, 3.2, 4)


def try_move(marker, u, v, pieces, room):
    """Move unless a wall or a piece is in the way."""
    old = marker.u0, marker.v0
    marker.move(u, v)
    if (u < 0 or v < 0 or marker.u1 > room["size"][0] or marker.v1 > room["size"][1]
            or any(overlaps(marker, p) for p in pieces)):
        marker.move(*old)
        return False
    return True
# endregion


# region: draw
def draw(screen, background, pieces):
    screen.blit(background, (0, 0))
    screen.blits([pair for piece in draw_order(pieces) for pair in piece.blits()])
# endregion


# region: main
def main():
    free_set = Path(sys.argv[1])
    room_file = Path(__file__).parent.parent / "living_room.json"
    room = json.loads(room_file.read_text(encoding="utf-8"))
    picture = sys.argv[2] if len(sys.argv) > 2 else None
    if picture:
        os.environ["SDL_VIDEODRIVER"] = "dummy"    # no window, works without a screen
    pygame.init()
    window = pygame.display.set_mode((SIZE[0] * ZOOM, SIZE[1] * ZOOM))
    views = load_views(free_set)
    background = make_background(views, room)
    furniture = make_furniture(views, room)
    canvas = pygame.Surface(SIZE).convert()

    if picture:
        draw(canvas, background, furniture)
        pygame.image.save(canvas, picture)
        print(f"wrote {picture}, {SIZE[0]} x {SIZE[1]} px")
        return

    marker, clock = make_marker(), pygame.time.Clock()
    while not any(e.type == pygame.QUIT for e in pygame.event.get()):
        seconds = clock.tick(60) / 1000
        keys = pygame.key.get_pressed()
        right = keys[pygame.K_RIGHT] - keys[pygame.K_LEFT]
        down = keys[pygame.K_DOWN] - keys[pygame.K_UP]
        if right or down:
            step = 1.6 * seconds / pygame.Vector2(down + right, down - right).length()
            u = marker.u0 + (down + right) * step
            v = marker.v0 + (down - right) * step
            (try_move(marker, u, v, furniture, room)
             or try_move(marker, u, marker.v0, furniture, room)
             or try_move(marker, marker.u0, v, furniture, room))
        draw(canvas, background, [*furniture, marker])
        pygame.transform.scale(canvas, window.get_size(), window)
        pygame.display.flip()


if __name__ == "__main__":
    main()
# endregion
