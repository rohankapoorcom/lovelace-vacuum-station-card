import type { CalibrationPoint, MapExtractorRoom } from "../types/types";
import { CoordinatesConverter } from "../model/map_objects/coordinates-converter";
import { ROOM_DETECTION_WORKER_SOURCE } from "../model/room-detection-worker-source";
import { RoomColorDetector, type RoomColorDetection } from "../model/room-color-detector";
import type { XiaomiVacuumMapCard } from "../xiaomi-vacuum-map-card";

interface WorkerWaiter {
    readonly resolve: (detection: RoomColorDetection | undefined) => void;
    readonly reject: (error: Error) => void;
}

let sharedWorker: Worker | undefined;
let workerFailed = false;
let nextRequestId = 1;
const waiters = new Map<number, WorkerWaiter>();

function readCanvasPixels(image: HTMLCanvasElement): ImageData | undefined {
    const context = image.getContext("2d");
    if (!context || !image.width || !image.height) return undefined;
    try {
        return context.getImageData(0, 0, image.width, image.height);
    } catch {
        return undefined;
    }
}

function stopWorker(): void {
    sharedWorker?.terminate();
    sharedWorker = undefined;
    for (const waiter of waiters.values()) waiter.reject(new Error("room detection worker stopped"));
    waiters.clear();
}

function ensureWorker(): Worker | undefined {
    if (workerFailed || typeof Worker === "undefined" || typeof Blob === "undefined") return undefined;
    if (sharedWorker) return sharedWorker;
    try {
        const blob = new Blob([ROOM_DETECTION_WORKER_SOURCE], { type: "text/javascript" });
        const url =
            typeof URL.createObjectURL === "function" ? URL.createObjectURL(blob) : "blob:room-detection-worker";
        const worker = new Worker(url);
        if (typeof URL.revokeObjectURL === "function" && url.startsWith("blob:")) URL.revokeObjectURL(url);
        worker.onmessage = (event: MessageEvent<{ id: number; detection?: RoomColorDetection; error?: string }>) => {
            const waiter = waiters.get(event.data.id);
            if (!waiter) return;
            waiters.delete(event.data.id);
            if (event.data.error) waiter.reject(new Error(event.data.error));
            else waiter.resolve(event.data.detection);
        };
        worker.onerror = () => {
            workerFailed = true;
            stopWorker();
        };
        sharedWorker = worker;
        return worker;
    } catch {
        workerFailed = true;
        return undefined;
    }
}

function detectInWorker(
    imageData: ImageData,
    rooms: Record<string, MapExtractorRoom>,
    calibrationPoints: CalibrationPoint[] | undefined,
): Promise<RoomColorDetection | undefined> | undefined {
    const worker = ensureWorker();
    if (!worker) return undefined;
    const id = nextRequestId++;
    const buffer = imageData.data.slice().buffer;
    return new Promise((resolve, reject) => {
        waiters.set(id, { resolve, reject });
        try {
            worker.postMessage(
                { id, width: imageData.width, height: imageData.height, buffer, rooms, calibrationPoints },
                [buffer],
            );
        } catch (error) {
            waiters.delete(id);
            reject(error instanceof Error ? error : new Error(String(error)));
        }
    });
}

/** Whether a worker can take the trace off the main thread. */
export function canUseRoomDetectionWorker(): boolean {
    return ensureWorker() !== undefined;
}

/** The same detector the card has always run, kept as the fallback and the test path. */
export function detectRoomsSync(
    image: HTMLCanvasElement,
    rooms: Record<string, MapExtractorRoom>,
    converter: CoordinatesConverter,
): RoomColorDetection | undefined {
    return RoomColorDetector.detect(image, rooms, converter);
}

/**
 * Traces the shown canvas in a worker. A worker that cannot start or fails falls back to the
 * main-thread detector, so rooms still appear.
 */
export async function runRoomDetection(
    card: XiaomiVacuumMapCard,
    image: HTMLCanvasElement,
    rooms: Record<string, MapExtractorRoom>,
    converter: CoordinatesConverter,
): Promise<RoomColorDetection | undefined> {
    const imageData = readCanvasPixels(image);
    if (!imageData) return detectRoomsSync(image, rooms, converter);

    const pending = detectInWorker(imageData, rooms, card.calibrationPoints);
    if (!pending) return detectRoomsSync(image, rooms, converter);
    try {
        return await pending;
    } catch {
        workerFailed = true;
        stopWorker();
        return detectRoomsSync(image, rooms, converter);
    }
}

export function stopRoomDetectionWorker(): void {
    stopWorker();
    workerFailed = false;
}
