#!/usr/bin/env python3
"""Run all checks of the add-on in a scratch copy of this project, once per Godot binary.

    python3 -B tests/run.py [--render] [--shots DIR] GODOT [GODOT ...]

Per binary: import, the headless tests (run_tests.gd), every script with GDScript's default warnings turned into errors,
and the editor with the plugin on (editor_check). --render needs xvfb-run. It adds a drawn frame compared pixel by pixel and
gives the editor a display, so that editor_check drags a piece with the mouse as well.
A step fails on a wrong check and on any ERROR or WARNING line but those of EXPECTED. This folder itself stays clean.
"""
import argparse
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

TIMEOUT = 120    # seconds per step; most of it is the editor starting on a busy machine
ROOT = Path(__file__).resolve().parent.parent
BAD = re.compile(r"\b(ERROR|WARNING|SCRIPT ERROR|Parse Error)\b")
# Engine lines that say nothing about the add-on, told by the source file in the line below them: a virtual display has no
# V-Sync and no Vulkan, and the headless editor cannot take the thumbnail of a scene it saves.
EXPECTED = re.compile(r"at: .*\((platform/linuxbsd/x11/gl_manager_x11|drivers/vulkan/|\./servers/rendering/dummy/|servers/rendering/dummy/)")


def step(name, cmd, want, log, env):
    began = time.monotonic()
    # a session of its own, so that a timeout also ends what xvfb-run has started
    run = subprocess.Popen([str(c) for c in cmd], text=True, errors="replace", stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                           env={**os.environ, **env}, start_new_session=True)
    try:
        out, code = "".join(run.communicate(timeout=TIMEOUT)), run.returncode
    except subprocess.TimeoutExpired:
        os.killpg(run.pid, signal.SIGKILL)
        out, code = "".join(run.communicate()) + "\nTIMEOUT", -1
    lines = out.splitlines() + [""]
    bad = [x for x, below in zip(lines, lines[1:]) if BAD.search(x) and not EXPECTED.search(below)]
    ok = code == 0 and not bad and (want is None or want in out)
    log.append(f"  {'ok  ' if ok else 'FAIL'} {name} ({time.monotonic() - began:.0f} s)")
    log += ["       " + x for x in out.splitlines() if re.match(r"ISO_ROOMS|INFO|FAIL", x)]
    if not ok:
        log += [f"       bad: {x}" for x in bad] + ["       | " + x for x in lines[-40:]]
    return ok


def one(godot, a):
    version = subprocess.run([godot, "--version"], text=True, capture_output=True).stdout.strip()
    log, ok = [f"Godot {version}"], True
    with tempfile.TemporaryDirectory() as tmp:
        copy = Path(tmp) / "project"
        # editor settings and user:// apart from yours and from the other binaries
        own = {f"XDG_{k}_HOME": f"{tmp}/{k.lower()}" for k in ("CONFIG", "DATA", "CACHE")}
        shutil.copytree(ROOT, copy, ignore=shutil.ignore_patterns(".godot", "*.uid", "__pycache__"))
        base = [godot, "--headless", "--path", copy]
        screen = ["xvfb-run", "-a", "-s", "-screen 0 1600x1000x24", godot, "--path", copy, "--rendering-driver", "opengl3",
                  "--audio-driver", "Dummy"]
        shots = Path(a.shots or tmp)
        minor = tuple(int(x) for x in version.split(".")[:2])
        ok &= step("import", base + ["--import"], None, log, own)
        ok &= step("headless tests", base + ["--script", "res://tests/run_tests.gd"], "ISO_ROOMS_TESTS ok", log, own)
        ok &= step("demo runs", base + ["--quit-after", "60"], None, log, own)
        if a.render:
            shot = shots / f"demo_{version.split('.stable')[0]}.png"
            ok &= step("drawn frame", [*screen, "--script", "res://tests/render.gd", "--", shot], "ISO_ROOMS_RENDER ok", log, own)
        # last, because these change the copy's project.godot
        project = (copy / "project.godot").read_text(encoding="utf-8")
        plugins = 'PackedStringArray("res://addons/iso_rooms/plugin.cfg"'
        assert plugins in project
        shutil.copytree(ROOT / "tests/editor_check", copy / "addons/editor_check")
        (copy / "project.godot").write_text(project.replace(plugins, plugins + ', "res://addons/editor_check/plugin.cfg"'), encoding="utf-8")
        editor = [*screen, "--editor"] if a.render else [*base, "--editor"]
        shot = shots / f"editor_{version.split('.stable')[0]}.png"
        ok &= step("editor with the plugin", editor, "ISO_ROOMS_EDITOR ok", log, {**own, "ISO_ROOMS_SHOT": str(shot)})
        names = subprocess.run([*map(str, base), "--script", "res://tests/warnings.gd", "--", "list"], text=True, capture_output=True).stdout
        settings = "".join(f"{n.removeprefix('debug/')}=2\n" for n in re.findall(r"^SETTING (\S+)$", names, re.M))
        (copy / "project.godot").write_text(project + "\n[debug]\n\ngdscript/warnings/exclude_addons=false\n"
                                            + "gdscript/warnings/directory_rules={}\n" * (minor >= (4, 6)) + settings, encoding="utf-8")
        scripts = sorted("res://" + p.relative_to(copy).as_posix() for d in ("addons/iso_rooms", "demo") for p in (copy / d).rglob("*.gd"))
        ok &= step(f"{len(scripts)} scripts, {settings.count('=2')} kinds of warnings as errors",
                   base + ["--script", "res://tests/warnings.gd", "--", *scripts], "ISO_ROOMS_WARNINGS ok", log, own)
    return ok, "\n".join(log)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("godot", nargs="+")
    ap.add_argument("--render", action="store_true")
    ap.add_argument("--jobs", type=int, default=2, help="binaries to check at the same time (default 2)")
    ap.add_argument("--shots", help="keep the drawn frames in this folder")
    a = ap.parse_args()
    with ThreadPoolExecutor(a.jobs) as pool:
        done = list(pool.map(lambda g: one(g, a), a.godot))
    print("\n".join(text for _, text in done))
    copies = [n for n in ("LICENSE", "README.md") if (ROOT / n).read_bytes() != (ROOT / "addons/iso_rooms" / n).read_bytes()]
    print("ok   LICENSE and README.md are the same in addons/iso_rooms" if not copies else f"FAIL differ in addons/iso_rooms: {copies}")
    return 0 if all(ok for ok, _ in done) and not copies else 1


if __name__ == "__main__":
    sys.exit(main())
