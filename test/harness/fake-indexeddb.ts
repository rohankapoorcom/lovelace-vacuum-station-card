/**
 * A small IndexedDB stand-in for happy-dom, which has none. It covers open, get, put, delete and
 * getAll with structured clone, which is what the room-trace cache uses.
 */

type StoreMap = Map<string, unknown>;

interface FakeRequest {
    result: unknown;
    error: DOMException | null;
    onsuccess: ((event: Event) => void) | null;
    onerror: ((event: Event) => void) | null;
    onupgradeneeded: ((event: Event) => void) | null;
    afterSuccess?: () => void;
    afterError?: () => void;
}

export interface FakeIndexedDbOptions {
    openError?: Error;
    hangOpen?: boolean;
    hangGet?: boolean;
    putError?: Error;
    quotaOnce?: boolean;
}

function clone<T>(value: T): T {
    return structuredClone(value);
}

interface FakeTransaction {
    oncomplete: ((event: Event) => void) | null;
    onerror: ((event: Event) => void) | null;
    onabort: ((event: Event) => void) | null;
    error: DOMException | null;
    pending: number;
    finished: boolean;
}

function maybeComplete(tx: FakeTransaction): void {
    if (tx.finished || tx.pending > 0) return;
    tx.finished = true;
    tx.oncomplete?.(new Event("complete"));
}

function track(tx: FakeTransaction, request: FakeRequest): FakeRequest {
    tx.pending++;
    request.afterSuccess = () => {
        tx.pending--;
        queueMicrotask(() => maybeComplete(tx));
    };
    request.afterError = () => {
        tx.pending--;
        tx.error = request.error;
        tx.finished = true;
        tx.onerror?.(new Event("error"));
        tx.onabort?.(new Event("abort"));
    };
    return request;
}

function asyncRequest(run: () => unknown, hang = false): FakeRequest {
    const req: FakeRequest = {
        result: undefined,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
    };
    if (hang) return req;
    queueMicrotask(() => {
        try {
            req.result = run();
            req.onsuccess?.(new Event("success"));
            req.afterSuccess?.();
        } catch (error) {
            req.error = error instanceof DOMException ? error : new DOMException(String(error), "UnknownError");
            req.onerror?.(new Event("error"));
            req.afterError?.();
        }
    });
    return req;
}

export function installFakeIndexedDb(options: FakeIndexedDbOptions = {}): {
    records: () => unknown[];
    updateRecords: (mutate: (record: Record<string, unknown>) => void) => void;
    restore: () => void;
} {
    const stores = new Map<string, Map<string, StoreMap>>();
    let quotaPending = options.quotaOnce === true;
    const previous = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");

    const dbFor = (name: string) => {
        let dbStores = stores.get(name);
        if (!dbStores) {
            dbStores = new Map();
            stores.set(name, dbStores);
        }
        return {
            name,
            objectStoreNames: { contains: (store: string) => dbStores.has(store) },
            createObjectStore: (store: string) => {
                if (!dbStores.has(store)) dbStores.set(store, new Map());
            },
            transaction: (storeName: string) => {
                const store = dbStores.get(storeName);
                if (!store) throw new DOMException("missing store", "NotFoundError");
                const tx = {
                    objectStore: () => ({
                        get: (key: string) =>
                            track(
                                tx,
                                asyncRequest(
                                    () => (store.has(key) ? clone(store.get(key)) : undefined),
                                    options.hangGet,
                                ),
                            ),
                        put: (value: unknown, key: string) =>
                            track(
                                tx,
                                asyncRequest(() => {
                                    if (quotaPending) {
                                        quotaPending = false;
                                        throw new DOMException("quota", "QuotaExceededError");
                                    }
                                    if (options.putError) {
                                        throw new DOMException(options.putError.message, options.putError.name);
                                    }
                                    store.set(key, clone(value));
                                    return key;
                                }),
                            ),
                        delete: (key: string) =>
                            track(
                                tx,
                                asyncRequest(() => {
                                    store.delete(key);
                                    return undefined;
                                }),
                            ),
                        getAll: () =>
                            track(
                                tx,
                                asyncRequest(() => [...store.values()].map(value => clone(value))),
                            ),
                    }),
                    oncomplete: null as ((event: Event) => void) | null,
                    onerror: null as ((event: Event) => void) | null,
                    onabort: null as ((event: Event) => void) | null,
                    error: null as DOMException | null,
                    pending: 0,
                    finished: false,
                };
                queueMicrotask(() => maybeComplete(tx));
                return tx;
            },
            close: () => undefined,
            onclose: null as ((event: Event) => void) | null,
            onversionchange: null as ((event: Event) => void) | null,
        };
    };

    const factory = {
        open(name: string): IDBOpenDBRequest {
            const req: FakeRequest = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null,
                onupgradeneeded: null,
            };
            if (!options.hangOpen) {
                queueMicrotask(() => {
                    if (options.openError) {
                        req.error = new DOMException(options.openError.message, options.openError.name);
                        req.onerror?.(new Event("error"));
                        return;
                    }
                    const created = !stores.has(name);
                    const db = dbFor(name);
                    req.result = db;
                    if (created) req.onupgradeneeded?.(new Event("upgradeneeded"));
                    req.onsuccess?.(new Event("success"));
                });
            }
            return req as unknown as IDBOpenDBRequest;
        },
        deleteDatabase(name: string): IDBOpenDBRequest {
            stores.delete(name);
            return asyncRequest(() => undefined) as unknown as IDBOpenDBRequest;
        },
    };

    Object.defineProperty(globalThis, "indexedDB", { configurable: true, writable: true, value: factory });
    return {
        records: () => {
            const dbStores = stores.get("vacuum-station-card.room-trace");
            const traces = dbStores?.get("traces");
            return traces ? [...traces.values()].map(value => clone(value)) : [];
        },
        updateRecords: mutate => {
            const traces = stores.get("vacuum-station-card.room-trace")?.get("traces");
            if (!traces) return;
            for (const [key, value] of traces) {
                const record = clone(value) as Record<string, unknown>;
                mutate(record);
                traces.set(key, record);
            }
        },
        restore: () => {
            if (previous) Object.defineProperty(globalThis, "indexedDB", previous);
            else delete (globalThis as { indexedDB?: IDBFactory }).indexedDB;
        },
    };
}
