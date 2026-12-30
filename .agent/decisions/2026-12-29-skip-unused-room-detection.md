# Room detection runs only when a mode uses it; no skip option

Recorded: 2026-12-29.

A Valetudo user with a 2034 x 1709 map waited about ten seconds on every fresh load while the card traced the rooms, and asked for an option to skip the trace when outlines are configured. Their local workaround skipped the trace in a `room_source: predefined` ROOM mode, which draws its configured outlines and never reads the trace; zone and point modes never read it either. The card now traces only when some ROOM mode of the preset offers the camera's rooms or the areas drawn from them, whichever mode is selected, and on demand for the editor's generated rooms. A skip of the snapshot still on the canvas is kept across a stale camera update, so a later Rooms mode or editor request can still trace that map. No new YAML key.

Skipping wherever outlines are configured was rejected: **Generate rooms config** saves the camera's own outlines (convex hulls on Valetudo, bounding boxes elsewhere), and those setups rely on the trace for their shapes. For setups that still trace, the outline comparison (`hullAgreement`) and the reserved shapes are computed per row, and enclosed-area filling reuses its scratch maps, with the same result.

Sources: [#6](https://github.com/rohankapoorcom/lovelace-vacuum-station-card/issues/6), [fix detection instead of overriding outlines](2026-11-20-fix-detection-not-override-outlines.md).
