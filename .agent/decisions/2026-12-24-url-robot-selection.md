# Station card URL robot selection

Recorded: 2026-12-24.

A Home tile could only open the Vacuums view, and the station card always started on the first robot. The card now reads `?robot=`, `#robot=` and, on view load, a bare `#name`, matching entity id then normalised robot name. Query is the documented tile form because Home Assistant keeps `location.search` across view tabs and drops the hash. A bare hash is not read live, so a same-view `#name` pop-up cannot switch robots. A tab click writes `?robot=` only when the URL already named one of that card's robots, using `replaceState` and leaving the hash alone. No new YAML key. Unknown or missing identifiers keep the current robot.

See [FORK.md](../../FORK.md#url-robot-selection) and [docs/station.md](../../docs/station.md#open-a-robot-from-the-url).
