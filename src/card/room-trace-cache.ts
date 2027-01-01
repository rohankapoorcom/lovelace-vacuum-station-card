import { readCameraRooms } from "../model/camera-rooms";
import { CoordinatesConverter } from "../model/map_objects/coordinates-converter";
import { ROOM_DETECTOR_REVISION, RoomColorDetector, type RoomColorDetection } from "../model/room-color-detector";
import type { DetectedRoomColor } from "../model/room-detection/shared";
import { digestSha256Hex } from "../model/sha256";
import type { MapExtractorRoom, PointType } from "../types/types";

/** Fork-specific IndexedDB database. Never written to localStorage. */
export const ROOM_TRACE_DB_NAME = "vacuum-station-card.room-trace";
const ROOM_TRACE_STORE = "traces";
const ROOM_TRACE_SCHEMA = 1;
const ROOM_TRACE_MAX_BYTES = 32 * 1024 * 1024;
const ROOM_TRACE_MAX_RECORDS = 8;
/** A hung store must not keep rooms off the map. */
export const ROOM_TRACE_LOOKUP_MS = 250;

export interface RoomTraceKey {
    readonly cameraId: string;
    readonly width: number;
    readonly height: number;
    readonly calibrated: boolean;
    readonly origin: PointType;
    readonly unitX: PointType;
    readonly unitY: PointType;
    readonly roomShapes: Array<readonly [string, PointType[]]>;
    readonly pixelHash: string;
    readonly detectorRevision: number;
    readonly geometryKey: string;
}

interface RoomTraceRecord {
    schemaVersion: number;
    detectorRevision: number;
    cameraId: string;
    width: number;
    height: number;
    calibrated: boolean;
    origin: PointType;
    unitX: PointType;
    unitY: PointType;
    roomShapes: Array<readonly [string, PointType[]]>;
    pixelHash: string;
    geometryKey: string;
    complete: boolean;
    regions: DetectedRoomColor[];
    labelRoomIds: string[];
    labels: Int16Array;
    roomIdByColor: Array<[number, string]>;
    savedAt: number;
    lastAccessedAt: number;
    byteSize: number;
}

let openDb: Promise<IDBDatabase | undefined> | undefined;

function indexedDbFactory(): IDBFactory | undefined {
    try {
        return typeof indexedDB === "undefined" ? undefined : indexedDB;
    } catch {
        return undefined;
    }
}

/** Whether a persistent lookup can even be attempted. */
export function canUseRoomTraceCache(): boolean {
    return indexedDbFactory() !== undefined;
}

function roomShapesOf(rooms: Record<string, MapExtractorRoom> | undefined): Array<readonly [string, PointType[]]> {
    return readCameraRooms(rooms)
        .map(room => [room.id, room.outline] as const)
        .sort((left, right) => (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0));
}

function samePoint(left: PointType, right: PointType): boolean {
    return left[0] === right[0] && left[1] === right[1];
}

function sameShapes(
    left: Array<readonly [string, PointType[]]>,
    right: Array<readonly [string, PointType[]]>,
): boolean {
    if (left.length !== right.length) return false;
    return left.every((entry, index) => {
        const other = right[index];
        if (entry[0] !== other[0] || entry[1].length !== other[1].length) return false;
        return entry[1].every((point, pointIndex) => samePoint(point, other[1][pointIndex]));
    });
}

function recordKey(key: RoomTraceKey | RoomTraceRecord): string {
    return JSON.stringify([
        key.cameraId,
        key.width,
        key.height,
        key.calibrated,
        key.origin,
        key.unitX,
        key.unitY,
        key.roomShapes,
        key.pixelHash,
        key.detectorRevision,
    ]);
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
    return new Promise(resolve => {
        const timer = setTimeout(() => resolve(undefined), ms);
        promise.then(
            value => {
                clearTimeout(timer);
                resolve(value);
            },
            () => {
                clearTimeout(timer);
                resolve(undefined);
            },
        );
    });
}

function rememberDatabase(db: IDBDatabase): void {
    db.onclose = () => {
        openDb = undefined;
    };
    db.onversionchange = () => {
        db.close();
        openDb = undefined;
    };
}

function openDatabase(): Promise<IDBDatabase | undefined> {
    if (openDb) return openDb;
    const factory = indexedDbFactory();
    if (!factory) return Promise.resolve(undefined);
    openDb = new Promise(resolve => {
        let settled = false;
        const finish = (db: IDBDatabase | undefined): void => {
            if (settled) {
                db?.close();
                return;
            }
            settled = true;
            clearTimeout(timer);
            if (!db) openDb = undefined;
            else rememberDatabase(db);
            resolve(db);
        };
        const timer = setTimeout(() => finish(undefined), ROOM_TRACE_LOOKUP_MS);
        try {
            const request = factory.open(ROOM_TRACE_DB_NAME, ROOM_TRACE_SCHEMA);
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(ROOM_TRACE_STORE)) db.createObjectStore(ROOM_TRACE_STORE);
            };
            request.onsuccess = () => finish(request.result);
            request.onerror = () => finish(undefined);
            request.onblocked = () => finish(undefined);
        } catch {
            finish(undefined);
        }
    });
    return openDb;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("indexedDB request failed"));
    });
}

async function withStore<T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => Promise<T> | T,
): Promise<T | undefined> {
    const db = await openDatabase();
    if (!db) return undefined;
    try {
        const tx = db.transaction(ROOM_TRACE_STORE, mode);
        return await run(tx.objectStore(ROOM_TRACE_STORE));
    } catch {
        return undefined;
    }
}

function estimateByteSize(record: Omit<RoomTraceRecord, "byteSize">): number {
    const labels = record.labels.byteLength;
    const rest = JSON.stringify({
        ...record,
        labels: undefined,
    }).length;
    return labels + rest;
}

function labelsAreValid(labels: Int16Array, width: number, height: number, labelRoomIds: string[]): boolean {
    if (labels.length !== width * height) return false;
    for (let i = 0; i < labels.length; i++) {
        const label = labels[i];
        if (label === -1) continue;
        if (!Number.isInteger(label) || label < 0 || label >= labelRoomIds.length) return false;
    }
    return true;
}

function isStrongHit(record: unknown, key: RoomTraceKey): record is RoomTraceRecord {
    if (!record || typeof record !== "object") return false;
    const value = record as Partial<RoomTraceRecord>;
    if (value.schemaVersion !== ROOM_TRACE_SCHEMA) return false;
    if (value.detectorRevision !== key.detectorRevision) return false;
    if (value.cameraId !== key.cameraId) return false;
    if (value.width !== key.width || value.height !== key.height) return false;
    if (value.pixelHash !== key.pixelHash) return false;
    if (value.calibrated !== key.calibrated) return false;
    if (!value.origin || !value.unitX || !value.unitY) return false;
    if (
        !samePoint(value.origin, key.origin) ||
        !samePoint(value.unitX, key.unitX) ||
        !samePoint(value.unitY, key.unitY)
    ) {
        return false;
    }
    if (!Array.isArray(value.roomShapes) || !sameShapes(value.roomShapes, key.roomShapes)) return false;
    if (value.geometryKey !== key.geometryKey) return false;
    if (value.complete !== true) return false;
    if (!(value.labels instanceof Int16Array) || !Array.isArray(value.labelRoomIds) || !Array.isArray(value.regions)) {
        return false;
    }
    if (!labelsAreValid(value.labels, key.width, key.height, value.labelRoomIds)) return false;
    const ids = new Set(value.labelRoomIds);
    if (
        !value.regions.every(
            region =>
                region &&
                typeof region.id === "string" &&
                ids.has(region.id) &&
                Array.isArray(region.center) &&
                region.center.length === 2 &&
                Number.isFinite(region.center[0]) &&
                Number.isFinite(region.center[1]) &&
                Array.isArray(region.outline) &&
                region.outline.length >= 3 &&
                region.outline.every(
                    point =>
                        Array.isArray(point) &&
                        point.length === 2 &&
                        Number.isFinite(point[0]) &&
                        Number.isFinite(point[1]),
                ),
        )
    ) {
        return false;
    }
    if (!Array.isArray(value.roomIdByColor)) return false;
    return true;
}

function restoreDetection(record: RoomTraceRecord): RoomColorDetection {
    return {
        width: record.width,
        height: record.height,
        regions: record.regions.map(region => ({
            id: region.id,
            colorKey: region.colorKey,
            center: [region.center[0], region.center[1]],
            outline: region.outline.map(point => [point[0], point[1]] as PointType),
        })),
        roomIdByColor: new Map(record.roomIdByColor),
        labels: new Int16Array(record.labels),
        labelRoomIds: [...record.labelRoomIds],
        geometryKey: record.geometryKey,
        complete: true,
    };
}

/** Reads the shown canvas after `transparent_background` and builds the persistent key. */
export async function buildRoomTraceKey(
    image: HTMLCanvasElement,
    cameraId: string,
    rooms: Record<string, MapExtractorRoom>,
    converter: CoordinatesConverter,
): Promise<RoomTraceKey | undefined> {
    if (!converter.calibrated || !image.width || !image.height) return undefined;
    const context = image.getContext("2d");
    if (!context) return undefined;
    let imageData: ImageData;
    try {
        imageData = context.getImageData(0, 0, image.width, image.height);
    } catch {
        return undefined;
    }
    if (imageData.width !== image.width || imageData.height !== image.height) return undefined;
    try {
        const header = new Uint8Array(8);
        const view = new DataView(header.buffer);
        view.setUint32(0, image.width, true);
        view.setUint32(4, image.height, true);
        const bytes = new Uint8Array(header.length + imageData.data.length);
        bytes.set(header, 0);
        bytes.set(imageData.data, header.length);
        const pixelHash = await digestSha256Hex(bytes);
        return {
            cameraId,
            width: image.width,
            height: image.height,
            calibrated: true,
            origin: converter.vacuumToMap(0, 0),
            unitX: converter.vacuumToMap(1000, 0),
            unitY: converter.vacuumToMap(0, 1000),
            roomShapes: roomShapesOf(rooms),
            pixelHash,
            detectorRevision: ROOM_DETECTOR_REVISION,
            geometryKey: RoomColorDetector.geometryKey(image.width, image.height, rooms, converter),
        };
    } catch {
        return undefined;
    }
}

async function deleteRecord(key: string): Promise<void> {
    await withStore("readwrite", store => requestToPromise(store.delete(key)));
}

async function touchRecord(key: string, record: RoomTraceRecord): Promise<void> {
    record.lastAccessedAt = Date.now();
    await withStore("readwrite", store => requestToPromise(store.put(record, key)));
}

/** Looks up a strong complete hit. A miss, timeout or bad record returns undefined. */
export async function lookupRoomTrace(key: RoomTraceKey): Promise<RoomColorDetection | undefined> {
    const id = recordKey(key);
    const record = await withTimeout(
        withStore("readonly", store => requestToPromise(store.get(id))),
        ROOM_TRACE_LOOKUP_MS,
    );
    if (record === undefined) return undefined;
    if (!isStrongHit(record, key)) {
        void deleteRecord(id);
        return undefined;
    }
    void touchRecord(id, record);
    return restoreDetection(record);
}

function readAllRecords(store: IDBObjectStore): Promise<Array<{ key: string; record: RoomTraceRecord }>> {
    return new Promise((resolve, reject) => {
        const keyed: Array<{ key: string; record: RoomTraceRecord }> = [];
        if (typeof store.openCursor !== "function") {
            const request = store.getAll();
            request.onsuccess = () => {
                for (const record of request.result as RoomTraceRecord[]) {
                    keyed.push({ key: recordKey(record), record });
                }
                resolve(keyed);
            };
            request.onerror = () => reject(request.error ?? new Error("getAll failed"));
            return;
        }
        const request = store.openCursor();
        request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) {
                resolve(keyed);
                return;
            }
            keyed.push({ key: String(cursor.key), record: cursor.value as RoomTraceRecord });
            cursor.continue();
        };
        request.onerror = () => reject(request.error ?? new Error("cursor failed"));
    });
}

function victimsToFit(
    keyed: Array<{ key: string; record: RoomTraceRecord }>,
    incomingBytes: number,
    incomingKey: string,
): string[] {
    const others = keyed.filter(entry => entry.key !== incomingKey);
    others.sort((left, right) => (left.record.lastAccessedAt ?? 0) - (right.record.lastAccessedAt ?? 0));
    let total = others.reduce((sum, entry) => sum + (entry.record.byteSize ?? 0), 0);
    let count = others.length;
    const victims: string[] = [];
    for (const entry of others) {
        if (count < ROOM_TRACE_MAX_RECORDS && total + incomingBytes <= ROOM_TRACE_MAX_BYTES) break;
        victims.push(entry.key);
        total -= entry.record.byteSize ?? 0;
        count--;
    }
    return victims;
}

function transactionDone(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("indexedDB transaction failed"));
        tx.onabort = () => reject(tx.error ?? new Error("indexedDB transaction aborted"));
    });
}

async function writeRecord(key: RoomTraceKey, record: RoomTraceRecord): Promise<void> {
    const id = recordKey(key);
    const db = await openDatabase();
    if (!db) return;
    const attempt = async (): Promise<void> => {
        const readTx = db.transaction(ROOM_TRACE_STORE, "readonly");
        const readDone = transactionDone(readTx);
        const existing = await readAllRecords(readTx.objectStore(ROOM_TRACE_STORE));
        await readDone;
        const victims = victimsToFit(existing, record.byteSize, id);
        const writeTx = db.transaction(ROOM_TRACE_STORE, "readwrite");
        const writeDone = transactionDone(writeTx);
        const store = writeTx.objectStore(ROOM_TRACE_STORE);
        for (const victim of victims) store.delete(victim);
        store.put(record, id);
        await writeDone;
    };
    try {
        await attempt();
    } catch (error) {
        const quota = error instanceof DOMException && error.name === "QuotaExceededError";
        if (!quota) return;
        try {
            await attempt();
        } catch {
            // The scan result already stands.
        }
    }
}

/** Stores a complete scan. Failures never delay or undo the rooms already shown. */
export async function saveRoomTrace(key: RoomTraceKey, detection: RoomColorDetection): Promise<void> {
    if (detection.complete !== true) return;
    if (detection.width !== key.width || detection.height !== key.height) return;
    if (detection.labels.length !== key.width * key.height) return;
    const now = Date.now();
    const draft: Omit<RoomTraceRecord, "byteSize"> = {
        schemaVersion: ROOM_TRACE_SCHEMA,
        detectorRevision: key.detectorRevision,
        cameraId: key.cameraId,
        width: detection.width,
        height: detection.height,
        calibrated: key.calibrated,
        origin: key.origin,
        unitX: key.unitX,
        unitY: key.unitY,
        roomShapes: key.roomShapes,
        pixelHash: key.pixelHash,
        geometryKey: detection.geometryKey ?? key.geometryKey,
        complete: true,
        regions: detection.regions.map(region => ({
            id: region.id,
            colorKey: region.colorKey,
            center: [region.center[0], region.center[1]],
            outline: region.outline.map(point => [point[0], point[1]] as PointType),
        })),
        labelRoomIds: [...detection.labelRoomIds],
        labels: new Int16Array(detection.labels),
        roomIdByColor: [...detection.roomIdByColor.entries()],
        savedAt: now,
        lastAccessedAt: now,
    };
    const record: RoomTraceRecord = { ...draft, byteSize: estimateByteSize(draft) };
    if (record.byteSize > ROOM_TRACE_MAX_BYTES) return;
    await writeRecord(key, record);
}

/** Test helper: drop the cached database handle so a new fake store can be opened. */
export function resetRoomTraceCache(): void {
    openDb = undefined;
}
