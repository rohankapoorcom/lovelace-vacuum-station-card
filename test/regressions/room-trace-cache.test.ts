import { readFileSync } from "node:fs";

import { PNG } from "pngjs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { stopRoomDetectionWorker } from "../../src/card/room-detection-runner";
import { resetRoomTraceCache } from "../../src/card/room-trace-cache";
import { EVENT_ROOM_CONFIG } from "../../src/const";
import { CoordinatesConverter } from "../../src/model/map_objects/coordinates-converter";
import { RoomColorDetector, ROOM_DETECTOR_REVISION } from "../../src/model/room-color-detector";
import type { RoomConfigEventData, XiaomiVacuumMapCardConfig } from "../../src/types/types";
import { installFakeIndexedDb } from "../harness/fake-indexeddb";
import {
    fixtureConfig,
    fixtureHass,
    loadSyntheticFixture,
    mountCard,
    requestRoomConfig,
    settle,
    syntheticCalibrationPoints,
    withState,
} from "../harness";

/**
 * A complete room-colour trace is large and dies on reload. The card now keeps a complete scan in
 * IndexedDB and reuses it only when the camera, canvas size, calibration, room shapes, shown pixels
 * and detector revision all match. A miss, quota error, private mode, corrupt record or hung lookup
 * scans as today. No YAML key turns this on or off.
 */

const FIXTURE = loadSyntheticFixture();
const PNG_MAP = PNG.sync.read(readFileSync(FIXTURE.mapPngPath));
const MAP = { width: PNG_MAP.width, height: PNG_MAP.height, data: new Uint8ClampedArray(PNG_MAP.data) };

function roomsConfig(camera = FIXTURE.camera.entity_id): XiaomiVacuumMapCardConfig {
    return {
        ...fixtureConfig(FIXTURE),
        map_source: { camera },
        map_modes: [{ template: "vacuum_clean_segment" }],
        tiles: [],
        icons: [],
        persist_map_view: false,
    };
}

function mockCanvasPixels(map = MAP): void {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
        getImageData: () =>
            ({
                width: map.width,
                height: map.height,
                data: map.data,
                colorSpace: "srgb",
            }) as ImageData,
        drawImage: () => undefined,
        putImageData: () => undefined,
    } as unknown as CanvasRenderingContext2D);
}

function stubDetect(complete = true) {
    return vi.spyOn(RoomColorDetector, "detect").mockImplementation((_image, rooms, converter) => {
        const detection = RoomColorDetector.detectFromImageData(MAP, rooms, converter);
        if (!detection) return undefined;
        return { ...detection, complete };
    });
}

async function waitForDetection(card: { element: { roomDetectionPending: boolean; roomColorDetection?: unknown } }) {
    await vi.waitFor(() => {
        expect(card.element.roomDetectionPending).toBe(false);
        expect(card.element.roomColorDetection).toBeDefined();
    });
}

describe("room trace cache", () => {
    let fake: ReturnType<typeof installFakeIndexedDb> | undefined;

    afterEach(() => {
        fake?.restore();
        fake = undefined;
        resetRoomTraceCache();
        stopRoomDetectionWorker();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("writes a complete scan and restores it on reload without calling detect", async () => {
        fake = installFakeIndexedDb();
        mockCanvasPixels();
        const detect = stubDetect();
        const first = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await first.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(first);
        expect(detect).toHaveBeenCalledTimes(1);
        await vi.waitFor(() => expect(fake!.records().length).toBe(1));
        const outlines = first.element.roomColorDetection!.regions.map(region => region.outline);
        await first.cleanup();

        detect.mockClear();
        const second = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await second.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(second);
        expect(detect).not.toHaveBeenCalled();
        expect(second.element.roomColorDetection!.regions.map(region => region.outline)).toEqual(outlines);
        await second.cleanup();
    });

    it("misses and scans when one floor pixel changes", async () => {
        fake = installFakeIndexedDb();
        mockCanvasPixels();
        const detect = stubDetect();
        const first = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await first.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(first);
        await vi.waitFor(() => expect(fake!.records().length).toBe(1));
        await first.cleanup();

        const changed = { ...MAP, data: new Uint8ClampedArray(MAP.data) };
        changed.data[0] = changed.data[0] ^ 0xff;
        mockCanvasPixels(changed);
        detect.mockClear();
        const second = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await second.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(second);
        expect(detect).toHaveBeenCalledTimes(1);
        await second.cleanup();
    });

    it("misses when size, calibration, room outline, camera id or detector revision changes", async () => {
        fake = installFakeIndexedDb();
        mockCanvasPixels();
        const detect = stubDetect();
        const first = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await first.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(first);
        await vi.waitFor(() => expect(fake!.records().length).toBe(1));
        await first.cleanup();

        detect.mockClear();
        const resized = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await resized.fireMapLoad({ width: MAP.width + 1, height: MAP.height });
        await waitForDetection(resized);
        expect(detect).toHaveBeenCalled();
        await resized.cleanup();

        detect.mockClear();
        const moved = syntheticCalibrationPoints().map(point => ({
            ...point,
            map: { x: point.map.x + 1, y: point.map.y },
        }));
        const calibrated = withState(fixtureHass(FIXTURE), FIXTURE.camera.entity_id, {
            attributes: { ...FIXTURE.camera.attributes, calibration_points: moved },
        }).hass;
        const calibrationCard = await mountCard(roomsConfig(), calibrated);
        await calibrationCard.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(calibrationCard);
        expect(detect).toHaveBeenCalled();
        await calibrationCard.cleanup();

        detect.mockClear();
        const rooms = { ...(FIXTURE.camera.attributes.rooms as Record<string, { x1?: number }>) };
        const firstId = Object.keys(rooms)[0];
        rooms[firstId] = { ...rooms[firstId], x1: (rooms[firstId].x1 ?? 0) + 10 };
        const outlined = withState(fixtureHass(FIXTURE), FIXTURE.camera.entity_id, {
            attributes: { ...FIXTURE.camera.attributes, rooms },
        }).hass;
        const outlineCard = await mountCard(roomsConfig(), outlined);
        await outlineCard.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(outlineCard);
        expect(detect).toHaveBeenCalled();
        await outlineCard.cleanup();

        detect.mockClear();
        const otherCamera = "camera.other_map";
        const otherHass = fixtureHass(FIXTURE);
        otherHass.states[otherCamera] = { ...FIXTURE.camera, entity_id: otherCamera };
        const cameraCard = await mountCard(roomsConfig(otherCamera), otherHass);
        await cameraCard.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(cameraCard);
        expect(detect).toHaveBeenCalled();
        await cameraCard.cleanup();

        fake.updateRecords(record => {
            record.detectorRevision = ROOM_DETECTOR_REVISION + 1;
        });
        detect.mockClear();
        const revisionCard = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await revisionCard.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(revisionCard);
        expect(detect).toHaveBeenCalled();
        await revisionCard.cleanup();
    });

    it("does not store an incomplete scan, so a reload scans again", async () => {
        fake = installFakeIndexedDb();
        mockCanvasPixels();
        const detect = stubDetect(false);
        const first = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await first.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(first);
        await settle(first.element, 20);
        expect(fake.records()).toHaveLength(0);
        await first.cleanup();

        detect.mockClear();
        const second = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await second.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(second);
        expect(detect).toHaveBeenCalledTimes(1);
        await second.cleanup();
    });

    it("scans as today when IndexedDB is missing, throwing, quota-limited or blocked", async () => {
        mockCanvasPixels();
        const detect = stubDetect();
        const missing = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await missing.fireMapLoad({ width: MAP.width, height: MAP.height });
        expect(detect).toHaveBeenCalledTimes(1);
        expect(missing.element.roomColorDetection?.regions.length).toBeGreaterThan(0);
        await missing.cleanup();

        fake = installFakeIndexedDb({ openError: new DOMException("private", "InvalidStateError") });
        detect.mockClear();
        const blocked = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await blocked.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(blocked);
        expect(detect).toHaveBeenCalled();
        await blocked.cleanup();
        fake.restore();
        resetRoomTraceCache();

        fake = installFakeIndexedDb({ quotaOnce: true });
        detect.mockClear();
        const quota = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await quota.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(quota);
        expect(detect).toHaveBeenCalled();
        expect(quota.element.roomColorDetection?.regions.length).toBeGreaterThan(0);
        await quota.cleanup();
        fake.restore();
        resetRoomTraceCache();

        fake = installFakeIndexedDb({ hangOpen: true });
        detect.mockClear();
        const hung = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await hung.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(hung);
        expect(detect).toHaveBeenCalled();
        expect(hung.element.roomColorDetection?.regions.length).toBeGreaterThan(0);
        await hung.cleanup();
    });

    it("treats corrupt labels, a false complete flag or a truncated record as a miss", async () => {
        fake = installFakeIndexedDb();
        mockCanvasPixels();
        const detect = stubDetect();
        const first = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await first.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(first);
        await vi.waitFor(() => expect(fake!.records().length).toBe(1));
        await first.cleanup();

        fake.updateRecords(record => {
            record.complete = false;
        });
        detect.mockClear();
        const incomplete = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await incomplete.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(incomplete);
        expect(detect).toHaveBeenCalled();
        await incomplete.cleanup();

        fake.updateRecords(record => {
            record.complete = true;
            record.labels = new Int16Array(4);
        });
        detect.mockClear();
        const truncated = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await truncated.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(truncated);
        expect(detect).toHaveBeenCalled();
        await truncated.cleanup();

        fake.updateRecords(record => {
            const regions = record.regions as Array<{ outline: unknown }>;
            if (regions[0])
                regions[0].outline = [
                    [0, 0],
                    [1, 1],
                ];
        });
        detect.mockClear();
        const badOutline = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await badOutline.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(badOutline);
        expect(detect).toHaveBeenCalled();
        await badOutline.cleanup();
    });

    it("lets two cards on one origin share a hit and keeps different cameras apart", async () => {
        fake = installFakeIndexedDb();
        mockCanvasPixels();
        const detect = stubDetect();
        const first = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await first.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(first);
        await vi.waitFor(() => expect(fake!.records().length).toBe(1));

        detect.mockClear();
        const second = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await second.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(second);
        expect(detect).not.toHaveBeenCalled();
        expect(second.element.roomColorDetection?.regions.length).toBe(
            first.element.roomColorDetection?.regions.length,
        );

        const otherCamera = "camera.other_map";
        const otherHass = fixtureHass(FIXTURE);
        otherHass.states[otherCamera] = { ...FIXTURE.camera, entity_id: otherCamera };
        detect.mockClear();
        const other = await mountCard(roomsConfig(otherCamera), otherHass);
        await other.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(other);
        expect(detect).toHaveBeenCalled();
        await first.cleanup();
        await second.cleanup();
        await other.cleanup();
    });

    it("lets the editor generate from a restored complete trace and waits while lookup is pending", async () => {
        fake = installFakeIndexedDb();
        mockCanvasPixels();
        stubDetect();
        const first = await mountCard(roomsConfig(), fixtureHass(FIXTURE), { inEditorPreview: true });
        await first.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(first);
        await vi.waitFor(() => expect(fake!.records().length).toBe(1));
        await first.cleanup();

        fake.restore();
        resetRoomTraceCache();
        fake = installFakeIndexedDb({ hangGet: true });
        const detect = vi.spyOn(RoomColorDetector, "detect");
        detect.mockClear();
        const pending = await mountCard(roomsConfig(), fixtureHass(FIXTURE), { inEditorPreview: true });
        await pending.fireMapLoad({ width: MAP.width, height: MAP.height });
        expect(pending.element.roomDetectionPending).toBe(true);
        const answers: Array<RoomConfigEventData | undefined> = [];
        const listener = (event: Event): void => {
            answers.push((event as Event & { roomConfig?: RoomConfigEventData }).roomConfig);
        };
        window.addEventListener(EVENT_ROOM_CONFIG, listener);
        requestRoomConfig();
        expect(answers).toHaveLength(0);
        await vi.waitFor(() => expect(pending.element.roomDetectionPending).toBe(false), { timeout: 2000 });
        await vi.waitFor(() => expect(answers.length).toBe(1));
        expect(detect).toHaveBeenCalled();
        window.removeEventListener(EVENT_ROOM_CONFIG, listener);
        await pending.cleanup();
    });

    it("keeps the station overlay until a hit or scan finishes", async () => {
        fake = installFakeIndexedDb({ hangGet: true });
        mockCanvasPixels();
        stubDetect();
        const card = await mountCard(
            {
                ...roomsConfig(),
                station: { name: "Downstairs" },
            },
            fixtureHass(FIXTURE),
        );
        await card.fireMapLoad({ width: MAP.width, height: MAP.height });
        expect(card.element.roomDetectionPending).toBe(true);
        expect(card.element.stationMapReady).toBe(false);
        expect(card.shadowRoot.querySelector(".station-map-loading")).not.toBeNull();
        await vi.waitFor(() => expect(card.element.roomDetectionPending).toBe(false), { timeout: 2000 });
        await settle(card.element);
        expect(card.element.stationMapReady).toBe(true);
        await card.cleanup();
    });

    it("rebuilds room names from the live camera after a hit", async () => {
        fake = installFakeIndexedDb();
        mockCanvasPixels();
        stubDetect();
        const first = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await first.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(first);
        await vi.waitFor(() => expect(fake!.records().length).toBe(1));
        await first.cleanup();

        const rooms = FIXTURE.camera.attributes.rooms as Record<string, { name?: string }>;
        const renamed = withState(fixtureHass(FIXTURE), FIXTURE.camera.entity_id, {
            attributes: {
                ...FIXTURE.camera.attributes,
                rooms: { ...rooms, "0": { ...rooms["0"], name: "Pantry" } },
            },
        }).hass;
        const detect = vi.spyOn(RoomColorDetector, "detect");
        detect.mockClear();
        const second = await mountCard(roomsConfig(), renamed);
        mockCanvasPixels();
        await second.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(second);
        expect(detect).not.toHaveBeenCalled();
        expect(second.shadowRoot.querySelector(".room-0-wrapper .room-label")?.textContent?.trim()).toBe("Pantry");
        await second.cleanup();
    });

    it("skips the worker on a cache hit", async () => {
        fake = installFakeIndexedDb();
        mockCanvasPixels();
        stubDetect();
        const first = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await first.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(first);
        await vi.waitFor(() => expect(fake!.records().length).toBe(1));
        await first.cleanup();

        const posted: unknown[] = [];
        class FakeWorker {
            onmessage: ((event: MessageEvent) => void) | null = null;
            onerror: ((event: ErrorEvent) => void) | null = null;
            postMessage(data: unknown): void {
                posted.push(data);
            }
            terminate(): void {
                this.onmessage = null;
            }
        }
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:room-detection");
        vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
        const detect = vi.spyOn(RoomColorDetector, "detect");
        detect.mockClear();
        const second = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        mockCanvasPixels();
        await second.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(second);
        expect(posted).toHaveLength(0);
        expect(detect).not.toHaveBeenCalled();
        await second.cleanup();
    });

    it("keeps in-memory geometry reuse across a newer snapshot without hashing", async () => {
        fake = installFakeIndexedDb();
        mockCanvasPixels();
        const detect = stubDetect();
        const card = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await card.fireMapLoad({ width: MAP.width, height: MAP.height });
        await waitForDetection(card);
        expect(detect).toHaveBeenCalledTimes(1);

        const camera = card.hass.states[FIXTURE.camera.entity_id];
        await card.updateHass(
            withState(card.hass, FIXTURE.camera.entity_id, {
                attributes: {
                    ...camera.attributes,
                    entity_picture: `${String(camera.attributes.entity_picture)}&t=2`,
                },
                last_updated: "2026-11-01T10:00:05.000Z",
                last_changed: "2026-11-01T10:00:05.000Z",
            }).hass,
        );
        await card.fireMapLoad({ width: MAP.width, height: MAP.height });
        await settle(card.element);
        expect(detect).toHaveBeenCalledTimes(1);
        await card.cleanup();
    });
});

describe("room trace hash fallback", () => {
    it("matches SubtleCrypto for the same bytes", async () => {
        const { sha256Hex } = await import("../../src/model/sha256");
        const bytes = new TextEncoder().encode("abc");
        const subtle = await crypto.subtle.digest("SHA-256", bytes);
        const expected = [...new Uint8Array(subtle)].map(value => value.toString(16).padStart(2, "0")).join("");
        expect(sha256Hex(bytes)).toBe(expected);
        expect(new CoordinatesConverter(syntheticCalibrationPoints()).calibrated).toBe(true);
    });

    it("hashes without SubtleCrypto, as on Home Assistant over LAN HTTP", async () => {
        const { digestSha256Hex, sha256Hex } = await import("../../src/model/sha256");
        const bytes = new TextEncoder().encode("abc");
        const subtle = crypto.subtle;
        Object.defineProperty(crypto, "subtle", { configurable: true, value: undefined });
        try {
            expect(await digestSha256Hex(bytes)).toBe(sha256Hex(bytes));
            expect(sha256Hex(bytes)).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        } finally {
            Object.defineProperty(crypto, "subtle", { configurable: true, value: subtle });
        }
    });
});
