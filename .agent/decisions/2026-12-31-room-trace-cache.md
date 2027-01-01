# Complete room traces are cached in IndexedDB; no YAML key

Recorded: 2026-12-31.

A reload of the same idle map traced the rooms again, even though the worker had already made that scan. The card now stores a complete trace in IndexedDB and reuses it only when the camera, canvas size, calibration, room ids and outlines, SHA-256 of the shown pixels, and detector revision all match. Room names are rebuilt from the live camera. A miss, quota error, private mode, hash failure, `getImageData` failure or hung lookup scans as today. Incomplete scans are not stored. In-memory geometry reuse and the unused-scan skip stay as they were. No YAML key: a setting would only turn off a path that already falls back to today's scan.

This is a reload extra. It does not make the first load of a large Rooms map cheaper.

Sources: Vacuum Station Card issue #6, [room detection worker](2026-12-30-room-detection-worker.md), [skip unused room detection](2026-12-29-skip-unused-room-detection.md).
