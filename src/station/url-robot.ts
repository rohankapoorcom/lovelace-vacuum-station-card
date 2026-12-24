const ROBOT_PARAM = "robot";
const MAX_IDENTIFIER_LENGTH = 255;

export interface UrlRobot {
    readonly name: string;
    readonly entity: string;
}

export interface UrlRobotReadOptions {
    /** Live navigations ignore a bare hash so a same-view `#name` pop-up cannot switch robots. */
    readonly live: boolean;
}

/** Lowercase name key used in URLs: accents stripped, punctuation collapsed to `_`. */
export function robotNameKey(name: string): string {
    return name
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, "_")
        .replace(/^_+|_+$/g, "");
}

function usableIdentifier(value: string | null | undefined): string | undefined {
    if (value === null || value === undefined) return undefined;
    const trimmed = value.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_IDENTIFIER_LENGTH) return undefined;
    return trimmed;
}

function queryIdentifier(search: string): string | undefined {
    const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    return usableIdentifier(params.get(ROBOT_PARAM));
}

function hashIdentifiers(hash: string, live: boolean): { param?: string; bare?: string } {
    const fragment = hash.startsWith("#") ? hash.slice(1) : hash;
    if (fragment.length === 0) return {};
    if (fragment.includes("=")) {
        return { param: usableIdentifier(new URLSearchParams(fragment).get(ROBOT_PARAM)) };
    }
    if (live) return {};
    let decoded = fragment;
    try {
        decoded = decodeURIComponent(fragment);
    } catch {
        decoded = fragment;
    }
    return { bare: usableIdentifier(decoded) };
}

/**
 * First identifier present in the URL, without matching it to a robot.
 * Query wins over the hash parameter, which wins over a bare hash on view load.
 */
export function readUrlRobotIdentifier(search: string, hash: string, options: UrlRobotReadOptions): string | undefined {
    return (
        queryIdentifier(search) ?? hashIdentifiers(hash, options.live).param ?? hashIdentifiers(hash, options.live).bare
    );
}

/** Entity id first (case-insensitive), then the name key. The first robot in list order wins. */
export function findRobotIndex(robots: readonly UrlRobot[], identifier: string | undefined): number | undefined {
    const value = usableIdentifier(identifier);
    if (value === undefined) return undefined;
    const entity = value.toLowerCase();
    const byEntity = robots.findIndex(robot => robot.entity.toLowerCase() === entity);
    if (byEntity >= 0) return byEntity;
    const key = robotNameKey(value);
    if (key.length === 0) return undefined;
    const byName = robots.findIndex(robot => robotNameKey(robot.name) === key);
    return byName >= 0 ? byName : undefined;
}

function identifiersInOrder(search: string, hash: string, live: boolean): string[] {
    const found: string[] = [];
    const query = queryIdentifier(search);
    if (query !== undefined) found.push(query);
    const hashed = hashIdentifiers(hash, live);
    if (hashed.param !== undefined) found.push(hashed.param);
    if (hashed.bare !== undefined) found.push(hashed.bare);
    return found;
}

/** First URL form that names one of this card's robots. */
export function resolveUrlRobotIndex(
    robots: readonly UrlRobot[],
    search: string,
    hash: string,
    options: UrlRobotReadOptions,
): number | undefined {
    if (robots.length < 2) return undefined;
    for (const identifier of identifiersInOrder(search, hash, options.live)) {
        const index = findRobotIndex(robots, identifier);
        if (index !== undefined) return index;
    }
    return undefined;
}

export function urlNamesCardRobot(
    robots: readonly UrlRobot[],
    search: string,
    hash: string,
    options: UrlRobotReadOptions,
): boolean {
    return resolveUrlRobotIndex(robots, search, hash, options) !== undefined;
}

function roundTripIdentifier(robots: readonly UrlRobot[], index: number): string | undefined {
    const robot = robots[index];
    if (!robot) return undefined;
    const key = robotNameKey(robot.name);
    if (key.length > 0 && findRobotIndex(robots, key) === index) return key;
    if (findRobotIndex(robots, robot.entity) === index) return robot.entity;
    return undefined;
}

/**
 * Writes `?robot=` for the selected robot when the current URL already names one of this card's
 * robots. Never writes the hash, never uses `pushState`, and never throws.
 */
export function writeRobotQuery(robots: readonly UrlRobot[], index: number): void {
    try {
        if (typeof window === "undefined" || robots.length < 2) return;
        if (!urlNamesCardRobot(robots, window.location.search, window.location.hash, { live: false })) return;
        const url = new URL(window.location.href);
        const identifier = roundTripIdentifier(robots, index);
        if (identifier === undefined) url.searchParams.delete(ROBOT_PARAM);
        else url.searchParams.set(ROBOT_PARAM, identifier);
        const next = `${url.pathname}${url.search}${url.hash}`;
        const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (next === current) return;
        window.history.replaceState(window.history.state, "", next);
    } catch {
        // A URL write must never blank the card.
    }
}
