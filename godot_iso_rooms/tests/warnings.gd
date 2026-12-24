extends SceneTree
## With `list` it prints the GDScript warnings that are on by default. Otherwise it loads the scripts named after `--` in a
## project where run.py has turned those warnings into errors: a script with a warning then fails to load.


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args[0] == "list":
		for p in ProjectSettings.get_property_list():
			var key: String = p.name
			if key.begins_with("debug/gdscript/warnings/") and typeof(ProjectSettings.get_setting(key)) == TYPE_INT \
					and int(ProjectSettings.get_setting(key)) == 1:
				print("SETTING ", key)
		quit()
		return
	var bad := 0
	for path in args:
		var script := ResourceLoader.load(path, "", ResourceLoader.CACHE_MODE_IGNORE) as GDScript  # gate-ok: test, paths come from run.py
		if script == null or not script.can_instantiate():
			bad += 1
			print("FAIL ", path)
	print("ISO_ROOMS_WARNINGS %s scripts=%d" % ["ok" if bad == 0 else "FAILED", args.size()])
	quit(mini(bad, 1))
