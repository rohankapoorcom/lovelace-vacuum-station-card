import type { CalibrationPoint, MapExtractorRoom } from "../types/types";
import { CoordinatesConverter } from "./map_objects/coordinates-converter";
import { RoomColorDetector } from "./room-color-detector";
import type { RoomColorDetection } from "./room-detection/shared";

export interface RoomDetectionWorkerRequest {
    readonly id: number;
    readonly width: number;
    readonly height: number;
    readonly buffer: ArrayBuffer;
    readonly rooms: Record<string, MapExtractorRoom>;
    readonly calibrationPoints: CalibrationPoint[] | undefined;
}

export interface RoomDetectionWorkerResponse {
    readonly id: number;
    readonly detection?: RoomColorDetection;
    readonly error?: string;
}

const workerScope = self as unknown as {
    onmessage: ((event: MessageEvent<RoomDetectionWorkerRequest>) => void) | null;
    postMessage: (message: RoomDetectionWorkerResponse, transfer?: Transferable[]) => void;
};

workerScope.onmessage = (event: MessageEvent<RoomDetectionWorkerRequest>): void => {
    const { id, width, height, buffer, rooms, calibrationPoints } = event.data;
    try {
        const converter = new CoordinatesConverter(calibrationPoints);
        const detection = converter.calibrated
            ? RoomColorDetector.detectFromImageData(
                  { width, height, data: new Uint8ClampedArray(buffer) },
                  rooms,
                  converter,
              )
            : undefined;
        const transfer = detection?.labels.buffer instanceof ArrayBuffer ? [detection.labels.buffer] : [];
        workerScope.postMessage({ id, detection }, transfer);
    } catch (error) {
        workerScope.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
    }
};
