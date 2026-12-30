# Station Zone mode keeps the add-zone control

Recorded: 2026-12-29.

The station layout hides the map card's control bar and moves Start, repeats and Locate to its own bottom bar. The `+` that adds a zone stayed in the hidden bar, so a station card's Zone mode could only clean the zone it opens with, and a deleted zone could not be added back. That was not a decision to limit Zone mode to one zone: `max_selections` and the zone payload are unchanged.

The control is **+ Zone** in the station bottom bar, between repeats and Locate, while a drawn-zone mode (`MANUAL_RECTANGLE`, `MANUAL_ROTATABLE_RECTANGLE`) is selected and the calibration is valid. It calls the same `addRectangle` as the map card's `+`. The plain map card is unchanged. The undo and clear controls of a `MANUAL_PATH` mode are still only in the hidden bar.

This change was prepared on top of the room-detection work in PR #7 (https://github.com/rohankapoorcom/lovelace-vacuum-station-card/pull/7).

See [docs/station.md](../../docs/station.md).
