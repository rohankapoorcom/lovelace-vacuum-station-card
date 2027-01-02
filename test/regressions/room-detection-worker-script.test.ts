import { readFileSync } from "node:fs";

import { PNG } from "pngjs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CoordinatesConverter } from "../../src/model/map_objects/coordinates-converter";
import { RoomColorDetector } from "../../src/model/room-color-detector";
import type { RoomDetectionWorkerRequest, RoomDetectionWorkerResponse } from "../../src/model/room-detection-worker";
import "../../src/model/room-detection-worker";
import { loadSyntheticFixture, syntheticCalibrationPoints, syntheticRooms } from "../harness";

const FIXTURE = loadSyntheticFixture();
const PNG_MAP = PNG.sync.read(readFileSync(FIXTURE.mapPngPath));
const MAP = { width: PNG_MAP.width, height: PNG_MAP.height, data: new Uint8ClampedArray(PNG_MAP.data) };

interface WorkerScope {
    onmessage: ((event: MessageEvent<RoomDetectionWorkerRequest>) => void) | null;
    postMessage: (message: RoomDetectionWorkerResponse, transfer?: Transferable[]) => void;
}

const workerScope = self as unknown as WorkerScope;

function pixelBuffer(): ArrayBuffer {
    return MAP.data.slice().buffer;
}

function workerRequest(overrides: Partial<RoomDetectionWorkerRequest> = {}): RoomDetectionWorkerRequest {
    return {
        id: 1,
        width: MAP.width,
        height: MAP.height,
        buffer: pixelBuffer(),
        rooms: syntheticRooms(),
        calibrationPoints: syntheticCalibrationPoints(),
        ...overrides,
    };
}

describe("room detection worker script", () => {
    const replies: RoomDetectionWorkerResponse[] = [];
    const transfers: Array<Transferable[] | undefined> = [];
    let originalPostMessage: WorkerScope["postMessage"];

    beforeEach(() => {
        originalPostMessage = workerScope.postMessage;
        replies.length = 0;
        transfers.length = 0;
        // happy-dom exposes Window.postMessage, which treats the second argument as a target origin.
        workerScope.postMessage = (message, transfer) => {
            replies.push(message);
            transfers.push(transfer);
        };
    });

    afterEach(() => {
        workerScope.postMessage = originalPostMessage;
    });

    function dispatch(data: RoomDetectionWorkerRequest): RoomDetectionWorkerResponse {
        expect(workerScope.onmessage).toEqual(expect.any(Function));
        workerScope.onmessage?.({ data } as MessageEvent<RoomDetectionWorkerRequest>);
        expect(replies).toHaveLength(1);
        const reply = replies[0];
        if (!reply) throw new Error("worker posted no reply");
        return reply;
    }

    it("detects rooms when the request is calibrated", () => {
        const rooms = syntheticRooms();
        const calibrationPoints = syntheticCalibrationPoints();
        const expected = RoomColorDetector.detectFromImageData(MAP, rooms, new CoordinatesConverter(calibrationPoints));
        expect(expected?.regions.length).toBeGreaterThan(0);

        const reply = dispatch(workerRequest({ id: 11, rooms, calibrationPoints }));

        expect(reply).toEqual({ id: 11, detection: expected });
        expect(transfers[0]).toEqual([expected?.labels.buffer]);
    });

    it("skips detection when the request is uncalibrated", () => {
        const reply = dispatch(workerRequest({ id: 12, calibrationPoints: undefined }));

        expect(reply).toEqual({ id: 12, detection: undefined });
        expect(transfers[0]).toEqual([]);
    });

    it("replies with the error message when detection throws", () => {
        const buffer = pixelBuffer();
        structuredClone(buffer, { transfer: [buffer] });

        const reply = dispatch(workerRequest({ id: 13, buffer }));

        expect(reply.id).toBe(13);
        expect(reply.detection).toBeUndefined();
        expect(reply.error).toEqual(expect.any(String));
        expect(reply.error?.length).toBeGreaterThan(0);
    });
});
