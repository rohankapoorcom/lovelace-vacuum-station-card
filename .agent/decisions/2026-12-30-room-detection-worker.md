# Room detection runs in an inlined worker

Recorded: 2026-12-30.

A Rooms card on a large map still froze the dashboard after unused scans were skipped and the outline comparison was cheapened. The remaining trace now runs in a Web Worker whose code is inlined in `vacuum-station-card.js`, because Home Assistant loads the card as one file. The main thread copies the canvas pixels and applies the result; a result from an older snapshot or a replaced detection is ignored. If a worker cannot start or fails, the same detector runs on the main thread, so rooms still appear. No new YAML key.

The editor waits for that trace before answering **Generate rooms config**, so generated label centres still use the traced rooms. The station map overlay stays until the trace finishes, matching the earlier load path.

Sources: [#6](https://github.com/rohankapoorcom/lovelace-vacuum-station-card/issues/6), [skip unused room detection](2026-12-29-skip-unused-room-detection.md).
