const DOCK_STATUS_LABELS: Record<string, string> = {
    idle: "Idle",
    emptying: "Emptying",
    cleaning: "Washing mops",
    drying: "Drying mops",
    pause: "Paused",
    paused: "Paused",
    error: "Error",
};

const MODE_LABELS: Record<string, string> = {
    vacuum: "Vacuum",
    mop: "Mop",
    vacuum_and_mop: "Vacuum + Mop",
    vacuum_then_mop: "Vacuum → Mop",
};

const LEVEL_LABELS: Record<string, string> = {
    off: "Off",
    min: "Min",
    low: "Low",
    medium: "Medium",
    high: "High",
    max: "Max",
};

const QUIET_ERROR_STATES = new Set(["", "unknown", "unavailable", "none", "ok", "no_error", "no error"]);

export function dockStatusLabel(state: string | undefined): string {
    if (!state) return "Idle";
    return DOCK_STATUS_LABELS[state.toLowerCase()] ?? state;
}

export function optionLabel(kind: "mode" | "fan" | "water", option: string): string {
    const key = option.toLowerCase();
    if (kind === "mode") return MODE_LABELS[key] ?? option;
    return LEVEL_LABELS[key] ?? option;
}

export function optionIcon(kind: "mode" | "fan" | "water", option: string): string {
    const key = option.toLowerCase();
    if (kind === "mode") {
        if (key === "vacuum") return "valetudo:mode-vacuum";
        if (key === "mop") return "valetudo:mode-mop";
        if (key === "vacuum_and_mop") return "valetudo:mode-vacuum-and-mop";
        if (key === "vacuum_then_mop") return "valetudo:mode-vacuum-then-mop";
        return "mdi:robot-vacuum";
    }
    if (kind === "fan") return `valetudo:fan-${key}`;
    return `valetudo:water-${key}`;
}

export function batteryIcon(state: string | undefined): string {
    const value = Number(state);
    if (!Number.isFinite(value)) return "mdi:battery";
    if (value >= 95) return "mdi:battery";
    if (value >= 85) return "mdi:battery-90";
    if (value >= 75) return "mdi:battery-80";
    if (value >= 65) return "mdi:battery-70";
    if (value >= 55) return "mdi:battery-60";
    if (value >= 45) return "mdi:battery-50";
    if (value >= 35) return "mdi:battery-40";
    if (value >= 25) return "mdi:battery-30";
    if (value >= 15) return "mdi:battery-20";
    if (value >= 5) return "mdi:battery-10";
    return "mdi:battery-outline";
}

export function vacuumPulseState(state: string | undefined): string {
    if (state === "cleaning") return "cleaning";
    if (state === "returning") return "returning";
    if (state === "paused") return "paused";
    if (state === "error") return "error";
    if (state === "docked") return "docked";
    return "idle";
}

export function vacuumStatusLabel(state: string | undefined): string {
    if (!state) return "Unknown";
    if (state === "docked") return "Docked";
    if (state === "cleaning") return "Cleaning";
    if (state === "returning") return "Returning";
    if (state === "paused") return "Paused";
    if (state === "idle") return "Idle";
    if (state === "error") return "Error";
    return state;
}

export function isActiveError(state: string | undefined): boolean {
    if (state === undefined) return false;
    return !QUIET_ERROR_STATES.has(state.toLowerCase());
}

export function remainingLabel(state: string, unit: "minutes" | "percent" | "status" | undefined): string {
    const value = Number(state);
    if (!Number.isFinite(value)) return state;
    if (unit === "percent") return `${Math.round(value)}%`;
    if (unit === "status") return state;
    const hours = value / 60;
    if (hours >= 10) return `${Math.round(hours)} h`;
    return `${hours.toFixed(1)} h`;
}

const DEFAULT_CONSUMABLE_MAX_MINUTES: Record<string, number> = {
    "main brush": 300 * 60,
    "side brush": 200 * 60,
    filter: 150 * 60,
    sensors: 30 * 60,
    wheels: 30 * 60,
    mop: 80 * 60,
};

export function consumableMax(
    name: string,
    unit: "minutes" | "percent" | "status" | undefined,
    configuredMax?: number,
): number | undefined {
    if (configuredMax !== undefined && configuredMax > 0) return configuredMax;
    if (unit === "percent") return 100;
    if (unit === "status") return undefined;
    return DEFAULT_CONSUMABLE_MAX_MINUTES[name.trim().toLowerCase()];
}

export function remainingRatio(
    state: string,
    unit: "minutes" | "percent" | "status" | undefined,
    max?: number,
): number | undefined {
    const value = Number(state);
    if (!Number.isFinite(value)) return undefined;
    if (unit === "status") return undefined;
    const scale = max ?? (unit === "percent" ? 100 : undefined);
    if (scale === undefined || scale <= 0) return undefined;
    return Math.max(0, Math.min(1, value / scale));
}

export function isConsumableDue(state: string, unit: "minutes" | "percent" | "status" | undefined): boolean {
    const value = Number(state);
    if (!Number.isFinite(value)) {
        const lowered = state.toLowerCase();
        return lowered === "replace" || lowered === "due" || lowered === "empty";
    }
    if (unit === "percent") return value <= 15;
    if (unit === "status") return false;
    return value <= 10 * 60;
}

export function windowFillPercent(state: string | undefined): number | undefined {
    if (!state) return undefined;
    const value = Number(state);
    if (Number.isFinite(value)) return Math.max(0, Math.min(100, value));
    const lowered = state.toLowerCase();
    if (["ok", "full", "clean", "installed", "attached"].includes(lowered)) return 100;
    if (["empty", "missing", "not_installed", "detached"].includes(lowered)) return 0;
    if (["low", "almost_empty"].includes(lowered)) return 20;
    return undefined;
}

export function windowStatusLabel(state: string | undefined): string {
    if (!state) return "";
    const value = Number(state);
    if (Number.isFinite(value)) return `${Math.round(value)}%`;
    const lowered = state.toLowerCase();
    if (lowered === "ok") return "OK";
    if (lowered === "full") return "Full";
    if (lowered === "empty") return "Empty";
    if (lowered === "low" || lowered === "almost_empty") return "Low";
    return state;
}

export function windowFillClass(fill: number | undefined): string {
    if (fill === undefined) return "";
    if (fill <= 0) return "empty";
    if (fill <= 20) return "low";
    return "";
}

export function lastRunKind(vacuumState: string | undefined): "This run" | "Last run" {
    if (vacuumState === "cleaning" || vacuumState === "paused") return "This run";
    return "Last run";
}

const SQUARE_METERS_PER_UNIT: Record<string, number> = {
    "m²": 1,
    m2: 1,
    "cm²": 0.0001,
    cm2: 0.0001,
    "mm²": 0.000001,
    mm2: 0.000001,
    "km²": 1_000_000,
    km2: 1_000_000,
    "in²": 0.00064516,
    in2: 0.00064516,
    "ft²": 0.09290304,
    ft2: 0.09290304,
    "yd²": 0.83612736,
    yd2: 0.83612736,
    "mi²": 2_589_988.110336,
    mi2: 2_589_988.110336,
    ac: 4046.8564224,
    ha: 10_000,
};

export function cleanedAreaLabel(state: string | undefined, unit: string | undefined): string | undefined {
    const value = Number(state);
    if (!Number.isFinite(value) || value <= 0) return undefined;
    // Valetudo publishes cm². Home Assistant may convert that to the unit system's area unit.
    const squareMetersPerUnit = SQUARE_METERS_PER_UNIT[(unit ?? "cm²").toLowerCase()] ?? 0.0001;
    const squareMeters = value * squareMetersPerUnit;
    if (squareMeters <= 0) return undefined;
    return `${Math.round(squareMeters)} m²`;
}

export function cleaningTimeLabel(state: string | undefined, unit: string | undefined): string | undefined {
    const value = Number(state);
    if (!Number.isFinite(value) || value <= 0) return undefined;
    const normalized = (unit ?? "").toLowerCase();
    const minutes = normalized === "min" || normalized === "minutes" ? value : value / 60;
    if (minutes <= 0) return undefined;
    return `${Math.round(minutes)} min`;
}

export function lastRunLabel(
    vacuumState: string | undefined,
    area: string | undefined,
    time: string | undefined,
): string | undefined {
    const parts = [area, time].filter((part): part is string => Boolean(part));
    if (parts.length === 0) return undefined;
    return `${lastRunKind(vacuumState)} · ${parts.join(" · ")}`;
}

export function mopAttachmentLabel(state: string | undefined): string | undefined {
    if (!state) return undefined;
    const lowered = state.toLowerCase();
    if (["on", "true", "attached", "installed"].includes(lowered)) return "Mop attached";
    if (["off", "false", "detached", "not_attached", "missing"].includes(lowered)) return "Mop detached";
    return state;
}
