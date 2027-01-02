# Persistent room-trace cache key and fail-open rules

Recorded: 2026-12-31.

`geometryKey` is not a safe persistent key: after a reload the card has no previous snapshot, so a geometry-only hit could restore a trace from a map whose floors changed while the published room shapes stayed the same. The IndexedDB key therefore also includes the camera id, the SHA-256 of the shown canvas pixels after `transparent_background`, and `ROOM_DETECTOR_REVISION`. A weak or sampled hash is not used. Home Assistant on LAN HTTP often has no SubtleCrypto, so the card carries an inlined SHA-256 fallback.

The store is `vacuum-station-card.room-trace`, not `localStorage`. Only a complete scan is written, asynchronously, after rooms are already shown. A restored hit is reused only when schema, revision, camera, size, calibration, shapes, pixel hash, `complete`, label length and label indexes all match. WebKit and the Home Assistant apps take the same fail-open path as a missing store.

Sources: [room trace cache](../decisions/2026-12-31-room-trace-cache.md).
