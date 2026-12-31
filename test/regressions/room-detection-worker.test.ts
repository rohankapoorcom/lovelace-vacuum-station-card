import { readFileSync } from "node:fs";

import { PNG } from "pngjs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { stopRoomDetectionWorker } from "../../src/card/room-detection-runner";
import { CoordinatesConverter } from "../../src/model/map_objects/coordinates-converter";
import { RoomColorDetector } from "../../src/model/room-color-detector";
import { ROOM_DETECTION_WORKER_SOURCE } from "../../src/model/room-detection-worker-source";
import type { XiaomiVacuumMapCardConfig } from "../../src/types/types";
import {
    fixtureConfig,
    fixtureHass,
    loadSyntheticFixture,
    mountCard,
    settle,
    syntheticCalibrationPoints,
    syntheticRooms,
    useHarnessClock,
} from "../harness";

const FIXTURE = loadSyntheticFixture();
const PNG_MAP = PNG.sync.read(readFileSync(FIXTURE.mapPngPath));
const MAP = { width: PNG_MAP.width, height: PNG_MAP.height, data: new Uint8ClampedArray(PNG_MAP.data) };

function mockCanvasPixels(): void {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
        getImageData: () =>
            ({
                width: MAP.width,
                height: MAP.height,
                data: MAP.data,
                colorSpace: "srgb",
            }) as ImageData,
        drawImage: () => undefined,
        putImageData: () => undefined,
    } as unknown as CanvasRenderingContext2D);
}

function roomsConfig(): XiaomiVacuumMapCardConfig {
    return {
        ...fixtureConfig(FIXTURE),
        map_modes: [{ template: "vacuum_clean_segment" }],
        tiles: [],
        icons: [],
        persist_map_view: false,
    };
}

class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: ((event: ErrorEvent) => void) | null = null;
    private readonly listeners = new Map<string, Array<(event: MessageEvent) => void>>();

    postMessage(data: {
        id: number;
        width: number;
        height: number;
        buffer: ArrayBuffer;
        rooms: ReturnType<typeof syntheticRooms>;
        calibrationPoints: ReturnType<typeof syntheticCalibrationPoints>;
    }): void {
        const converter = new CoordinatesConverter(data.calibrationPoints);
        const detection = RoomColorDetector.detectFromImageData(
            { width: data.width, height: data.height, data: new Uint8ClampedArray(data.buffer) },
            data.rooms,
            converter,
        );
        queueMicrotask(() => {
            this.onmessage?.({ data: { id: data.id, detection } } as MessageEvent);
        });
    }

    terminate(): void {
        this.onmessage = null;
    }

    addEventListener(): void {
        void this.listeners;
    }
}

afterEach(() => {
    stopRoomDetectionWorker();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("room detection worker (#6)", () => {
    it("inlines a worker bundle that can run the detector", () => {
        expect(ROOM_DETECTION_WORKER_SOURCE.length).toBeGreaterThan(1000);
        expect(ROOM_DETECTION_WORKER_SOURCE).toContain("detectFromImageData");
    });

    it("returns the same rooms as the main-thread detector", async () => {
        vi.stubGlobal("Worker", FakeWorker);
        (globalThis as unknown as { Worker: typeof FakeWorker }).Worker = FakeWorker;
        vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:room-detection");
        vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

        useHarnessClock();
        const detect = vi
            .spyOn(RoomColorDetector, "detect")
            .mockImplementation((_image, rooms, converter) =>
                RoomColorDetector.detectFromImageData(MAP, rooms, converter),
            );
        const card = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        mockCanvasPixels();
        await card.fireMapLoad({ width: MAP.width, height: MAP.height });
        await settle(card.element, 50);
        await vi.waitFor(() => {
            expect(card.element.roomDetectionPending).toBe(false);
            expect(card.element.roomColorDetection?.regions.length).toBeGreaterThan(0);
        });

        const expected = RoomColorDetector.detectFromImageData(
            MAP,
            FIXTURE.camera.attributes.rooms as ReturnType<typeof syntheticRooms>,
            new CoordinatesConverter(syntheticCalibrationPoints()),
        );
        expect(card.element.roomColorDetection?.regions.map(region => region.id).sort()).toEqual(
            expected?.regions.map(region => region.id).sort(),
        );
        expect(detect).not.toHaveBeenCalled();
        await card.cleanup();
    });

    it("ignores a worker result after a newer detection starts", async () => {
        const pending: Array<(value: unknown) => void> = [];
        class SlowWorker extends FakeWorker {
            override postMessage(data: Parameters<FakeWorker["postMessage"]>[0]): void {
                pending.push(() => super.postMessage(data));
            }
        }
        vi.stubGlobal("Worker", SlowWorker);
        (globalThis as unknown as { Worker: typeof SlowWorker }).Worker = SlowWorker;
        vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:room-detection");
        vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

        useHarnessClock();
        vi.spyOn(RoomColorDetector, "detect").mockImplementation((_image, rooms, converter) =>
            RoomColorDetector.detectFromImageData(MAP, rooms, converter),
        );
        const card = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        mockCanvasPixels();
        await card.fireMapLoad({ width: MAP.width, height: MAP.height });
        expect(card.element.roomDetectionPending).toBe(true);
        const firstGeneration = card.element.roomDetectionGeneration;

        card.element.roomDetectionGeneration++;
        pending[0]?.(undefined);
        await settle(card.element, 20);
        expect(card.element.roomDetectionGeneration).toBeGreaterThan(firstGeneration);
        expect(card.element.roomColorDetection).toBeUndefined();
        await card.cleanup();
    });

    it("falls back to the main-thread detector when the worker cannot start", async () => {
        vi.stubGlobal(
            "Worker",
            class {
                constructor() {
                    throw new Error("worker blocked");
                }
            },
        );
        useHarnessClock();
        const detect = vi
            .spyOn(RoomColorDetector, "detect")
            .mockImplementation((_image, rooms, converter) =>
                RoomColorDetector.detectFromImageData(MAP, rooms, converter),
            );
        const card = await mountCard(roomsConfig(), fixtureHass(FIXTURE));
        await card.fireMapLoad({ width: MAP.width, height: MAP.height });
        await settle(card.element);
        expect(detect).toHaveBeenCalled();
        expect(card.element.roomColorDetection?.regions.length).toBeGreaterThan(0);
        await card.cleanup();
    });
});
